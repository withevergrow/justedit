// OpenRouter image generation. node scripts/gen-media/or-gen.mjs <jobs.json>   jobs: [{ id, prompt, model, force }]
// Stops once this source has spent $0.50 in total, measured from the key's usage (ledger .benchtmp/gm/or-ledger.json).
import fs from 'node:fs';
import path from 'node:path';
const j = JSON.parse(fs.readFileSync(new URL('../../secrets/openrouter.key.json', import.meta.url), 'utf8'));
const KEY = String(j.apiKey || j.OPENROUTER_API_KEY || j.key || '').trim();
const redact = (s) => String(s).split(KEY).join('[redacted]');
const OUT = path.resolve('.benchtmp/gm/or'); fs.mkdirSync(OUT, { recursive: true });
const LEDGER = path.resolve('.benchtmp/gm/or-ledger.json');
const CAP = 0.50;
const usage = async () => (((await (await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + KEY } })).json()).data) || {}).usage;
const led = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { startUsage: await usage(), calls: [] };
for (const job of JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))) {
  const file = path.join(OUT, job.id + '.png');
  if (fs.existsSync(file) && !job.force) { console.log('skip', job.id); continue; }
  const spent = (await usage()) - led.startUsage;
  if (spent + 0.05 > CAP) { console.log('BUDGET STOP before', job.id, 'spent $' + spent.toFixed(3)); break; }
  const model = job.model || 'google/gemini-2.5-flash-image';
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, modalities: ['image', 'text'], messages: [{ role: 'user', content: job.prompt }] }) });
  const t = await res.text();
  if (!res.ok) { console.log('ERR', job.id, res.status, redact(t).slice(0, 300)); continue; }
  const img = (((JSON.parse(t).choices || [])[0] || {}).message || {}).images;
  if (!img || !img[0]) { console.log('no image', job.id, t.slice(0, 200)); continue; }
  fs.writeFileSync(file, Buffer.from(img[0].image_url.url.split(',')[1], 'base64'));
  led.calls.push({ id: job.id, model, t: Date.now() });
  fs.writeFileSync(LEDGER, JSON.stringify(led, null, 1));
  console.log('ok', job.id);
}
led.spent = (await usage()) - led.startUsage; fs.writeFileSync(LEDGER, JSON.stringify(led, null, 1));
console.log('spent on this source $' + led.spent.toFixed(3));
