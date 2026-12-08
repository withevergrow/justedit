// OpenAI Images for the redesign (default gpt-image-1.5; gpt-image-1 is retired; OA_MODEL to change). node scripts/gen-media/oa-gen.mjs <jobs.json>
// jobs: [{ id, prompt, size, quality, transparent, force }]. Key never printed. Hard stop at $8 (ledger .benchtmp/oa/ledger.json).
import fs from 'node:fs';
import path from 'node:path';
const KEYFILE = new URL('../../secrets/openai.key.json', import.meta.url);
const OUT = path.resolve(process.env.OA_OUT || '.benchtmp/oa');
const CAP = Number(process.env.OA_CAP || 8.0); // a run can set its own, lower cap and ledger (OA_CAP, OA_OUT)
const PRICE = { in: Number(process.env.OA_PRICE_IN || 10) / 1e6, out: Number(process.env.OA_PRICE_OUT || 40) / 1e6 }; // gpt-image-1 image-token prices; text input is cheaper, so this overestimates
const EST = { low: 0.02, medium: 0.07, high: 0.25 };
fs.mkdirSync(OUT, { recursive: true });
const LEDGER = path.join(OUT, 'ledger.json');
const led = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { spent: 0, calls: [] };
const j = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
const KEY = String(j.apiKey || j.OPENAI_API_KEY || j.key || '').trim();
const redact = (s) => String(s).split(KEY).join('[redacted]');
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const MODEL = process.env.OA_MODEL || 'gpt-image-1.5';
async function one(job) {
  const file = path.join(OUT, job.id + '.png');
  if (fs.existsSync(file) && !job.force) return console.log('skip', job.id);
  const q = job.quality || 'medium';
  if (led.spent + EST[q] > CAP) return console.log('BUDGET STOP before', job.id, led.spent.toFixed(3));
  const body = { model: MODEL, prompt: job.prompt, n: 1, size: job.size || '1024x1024', quality: q, output_format: 'png' };
  if (job.transparent) body.background = 'transparent';
  const res = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
  const text = await res.text();
  if (!res.ok) return console.log('ERR', job.id, res.status, redact(text).slice(0, 300));
  const r = JSON.parse(text);
  const u = r.usage || {};
  const cost = u.input_tokens != null ? u.input_tokens * PRICE.in + u.output_tokens * PRICE.out : EST[q];
  led.spent += cost; led.calls.push({ id: job.id, model: MODEL, q, size: body.size, cost: +cost.toFixed(4), t: Date.now() });
  fs.writeFileSync(LEDGER, JSON.stringify(led, null, 1));
  fs.writeFileSync(file, Buffer.from(r.data[0].b64_json, 'base64'));
  console.log('ok', job.id, '$' + cost.toFixed(3), 'total $' + led.spent.toFixed(3));
}
const conc = Number(process.env.OA_CONC || 4);
let i = 0;
await Promise.all(Array.from({ length: conc }, async () => { while (i < jobs.length) await one(jobs[i++]).catch((e) => console.log('ERR', redact(e.message))); }));
console.log('spent $' + led.spent.toFixed(3));
