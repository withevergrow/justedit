// OpenRouter key usage and limit. Spends nothing. node scripts/gen-media/or-check.mjs [--models]
import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync(new URL('../../secrets/openrouter.key.json', import.meta.url), 'utf8'));
const KEY = String(j.apiKey || j.OPENROUTER_API_KEY || j.key || '').trim();
const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + KEY } });
const d = ((await r.json().catch(() => ({}))).data) || {};
console.log('key status', r.status, 'usage', d.usage, 'limit', d.limit, 'limit_remaining', d.limit_remaining);
if (process.argv.includes('--models')) {
  const m = await (await fetch('https://openrouter.ai/api/v1/models')).json();
  console.log(m.data.filter((x) => ((x.architecture || {}).output_modalities || []).includes('image')).map((x) => x.id + ' ' + JSON.stringify(x.pricing)).join('\n'));
}
