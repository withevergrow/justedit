#!/usr/bin/env node
/* JustEdit's own stock photo library, generated with PAID image models via OpenRouter.

   node scripts/gen-stock.mjs prices                    current per-model prices from OpenRouter (no key needed)
   node scripts/gen-stock.mjs gen [--cats a,b] [--limit N] [--orig DIR] [--conc 3] [--retry-failed]
       generates every planned image that is not finished yet (resumable), encodes WebP as it goes
       and rewrites assets/data/stock-local.json atomically after each batch.
   node scripts/gen-stock.mjs encode [--orig DIR]      (re)encodes originals that have no WebP yet
   node scripts/gen-stock.mjs manifest                  rewrites the manifest from the progress file
   node scripts/gen-stock.mjs status                    counts per category and model, requests and cost

   Plan: scripts/stock-plan.json. Each image names its model (plan.models lists the allowed ids and the
   per-image estimate used for budgeting). To regenerate one image bump its "rev".
   Progress: scripts/.gen-stock-progress.json (never re-requests a finished id+rev+model).
   Key: secrets/openrouter.key.json ({ apiKey | OPENROUTER_API_KEY | key }). Never printed; redacted from errors.
   Hard limits: 18 requests per minute; spending stops once the billed total (usage.cost, or the
   generation stats when a response has none) plus the estimates of requests in flight would pass
   --stop (default $4.85). The owner's ceiling is $5.00.
   Encoding needs Python 3 with Pillow (py -3 / python3).

   OpenAI direct (GPT Image): give a plan image a model "openai/<id>" (e.g. "openai/gpt-image-2"); plan.models must list
   it with params { quality, output_format, output_compression, background, moderation, sizes } and, for exact
   billing, pricing { input_per_million, image_input_per_million, output_per_million } (else its "estimate" per image).
   Key: secrets/openai.key.json ({ apiKey | OPENAI_API_KEY | key }); secrets/ is git-ignored, the key is never
   printed and is redacted from errors. Nothing is sent to OpenAI unless BOTH caps are given for the run:
     node scripts/gen-stock.mjs gen --openai-only --openai-max-calls 50 --openai-stop 3.00 [--openai-per-min 5]
   OpenAI spending is counted separately from OpenRouter (status shows both). */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLAN = path.join(ROOT, 'scripts', 'stock-plan.json');
const PROGRESS = path.join(ROOT, 'scripts', '.gen-stock-progress.json');
const OUT = path.join(ROOT, 'assets', 'photos', 'stock');
const MANIFEST = path.join(ROOT, 'assets', 'data', 'stock-local.json');
const KEYFILE = path.join(ROOT, 'secrets', 'openrouter.key.json');
const API = 'https://openrouter.ai/api/v1';
/* OpenAI direct (models named "openai/<id>" in the plan): own key file, own budget, own rate limit. */
const OPENAI_KEYFILE = path.join(ROOT, 'secrets', 'openai.key.json');
const OPENAI_API = 'https://api.openai.com/v1';
const isOpenAI = (model) => /^openai\//.test(model);
const PER_MIN = 18;
const MAX_REQUESTS = 640;
const HARD_CEILING = 6.30;   /* owner: $5.00 + $1.30 added 2026-11-18 */

const args = process.argv.slice(2);
const cmd = args[0] || 'status';
function opt(name, def) { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; }
const ORIG = path.resolve(opt('orig', process.env.STOCK_ORIG_DIR || path.join(os.tmpdir(), 'le-stock-orig')));
const STOP_AT = Math.min(HARD_CEILING, Number(opt('stop', 4.85)));

function readJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } }
function writeAtomic(f, data) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data, null, 1) + '\n');
  /* Windows refuses the rename while another process (a reader, an indexer) has the target open: retry briefly. */
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, f); return; } catch (e) {
      if (i >= 40 || (e.code !== 'EPERM' && e.code !== 'EBUSY' && e.code !== 'EACCES')) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let KEY = '';
let OPENAI_KEY = '';
function redact(s) {
  s = String(s == null ? '' : s);
  if (KEY) s = s.split(KEY).join('[redacted]');
  if (OPENAI_KEY) s = s.split(OPENAI_KEY).join('[redacted]');
  return s;
}
function loadKey() {
  const j = readJson(KEYFILE, null);
  KEY = j && (j.apiKey || j.OPENROUTER_API_KEY || j.key) || process.env.OPENROUTER_API_KEY || '';
  if (!KEY) throw new Error('no OpenRouter key in secrets/openrouter.key.json');
}
/* The OpenAI key file is read only here, at call time; its contents are never printed or logged. */
function loadOpenAIKey() {
  const j = readJson(OPENAI_KEYFILE, null);
  OPENAI_KEY = j && (j.apiKey || j.OPENAI_API_KEY || j.key) || process.env.OPENAI_API_KEY || '';
  if (!OPENAI_KEY) throw new Error('no OpenAI key in secrets/openai.key.json (field apiKey, OPENAI_API_KEY or key)');
  OPENAI_KEY = String(OPENAI_KEY).trim();
}
/* OpenAI spending caps: both must be given on the command line for any OpenAI request to be sent. */
const OPENAI_MAX_CALLS = Number(opt('openai-max-calls', 0));
const OPENAI_STOP = Number(opt('openai-stop', 0));
const OPENAI_PER_MIN = Math.max(1, Math.min(30, Number(opt('openai-per-min', 5))));

const plan = readJson(PLAN, { models: {}, categories: [], images: [] });
const MODELS = plan.models || {};
const prog = readJson(PROGRESS, { requests: 0, cost: 0, estimated: 0, log: [], items: {} });
prog.cost = prog.cost || 0; prog.estimated = prog.estimated || 0;
prog.openai = prog.openai || { requests: 0, cost: 0, estimated: 0, runRequests: 0, runCost: 0 };
/* Per-run OpenAI counters: the caps given on this command line apply to this run. */
prog.openai.runRequests = 0; prog.openai.runCost = 0;
function saveProgress() { writeAtomic(PROGRESS, prog); }
const modelOf = (im) => im.model || plan.defaultModel;
const keyOf = (im) => im.id + '@' + (im.rev || 0) + '@' + modelOf(im);
const estimate = (model) => (MODELS[model] && MODELS[model].estimate) || 0.05;
const money = (n) => '$' + n.toFixed(4);

/* ---- rate limiter: at most PER_MIN request starts in any 60 s window, spaced >= 60/PER_MIN s ---- */
const starts = [];
let inflight = 0;
const oaStarts = [];
let oaInflight = 0;
async function slotOpenAI(model) {
  for (;;) {
    const o = prog.openai;
    if (!(OPENAI_MAX_CALLS > 0) || !(OPENAI_STOP > 0)) throw new Error('OPENAI_CAPS');
    if (o.runRequests >= OPENAI_MAX_CALLS) throw new Error('BUDGET');
    if (o.runCost + oaInflight + estimate(model) > OPENAI_STOP) throw new Error('BUDGET');
    const now = Date.now();
    while (oaStarts.length && now - oaStarts[0] > 61000) oaStarts.shift();
    const last = oaStarts[oaStarts.length - 1] || 0;
    const gap = Math.ceil(60000 / OPENAI_PER_MIN) + 150;
    if (oaStarts.length < OPENAI_PER_MIN && now - last >= gap) { oaStarts.push(now); o.requests++; o.runRequests++; return; }
    await sleep(Math.max(50, oaStarts.length >= OPENAI_PER_MIN ? 61000 - (now - oaStarts[0]) + 50 : gap - (now - last)));
  }
}
/* The key's own usage and limit (GET /api/v1/key) are the source of truth. Note: OpenRouter also places temporary
   holds for requests in flight, so running several image requests at once can hit the key limit before the real
   charges do; run with --conc 1 near the limit. Checked before the first request and every 5 requests; stops when the key's
   remaining credit would drop under the margin. */
let keyInfo = null, sinceKeyCheck = 99;
const KEY_MARGIN = Number(opt('key-margin', 0.15));
async function keyRemaining() {
  if (sinceKeyCheck < 5 && keyInfo) { sinceKeyCheck++; return keyInfo; }
  sinceKeyCheck = 0;
  try {
    const r = await fetch(API + '/key', { headers: { Authorization: 'Bearer ' + KEY } });
    const j = await r.json(); const d = j && j.data;
    if (d) keyInfo = { usage: Number(d.usage) || 0, limit: d.limit == null ? null : Number(d.limit), remaining: d.limit_remaining == null ? null : Number(d.limit_remaining) };
  } catch (e) { /* keep the last answer */ }
  return keyInfo;
}
async function slot(model) {
  if (isOpenAI(model)) return slotOpenAI(model);
  const k = await keyRemaining();
  if (k && k.remaining != null && k.remaining - inflight - estimate(model) * 3 < KEY_MARGIN) {
    console.log('key stop: OpenRouter reports $' + (k.usage || 0).toFixed(2) + ' used of $' + (k.limit || 0).toFixed(2));
    throw new Error('BUDGET');
  }
  for (;;) {
    if (prog.requests >= MAX_REQUESTS) throw new Error('BUDGET');
    if (prog.cost + inflight + estimate(model) > STOP_AT) throw new Error('BUDGET');
    const now = Date.now();
    while (starts.length && now - starts[0] > 61000) starts.shift();
    const last = starts[starts.length - 1] || 0;
    const gap = Math.ceil(60000 / PER_MIN) + 150;
    if (starts.length < PER_MIN && now - last >= gap) { starts.push(now); prog.requests++; return; }
    await sleep(Math.max(50, starts.length >= PER_MIN ? 61000 - (now - starts[0]) + 50 : gap - (now - last)));
  }
}

function fullPrompt(im) {
  const cat = plan.categories.find((c) => c.slug === im.cat) || {};
  const ms = MODELS[modelOf(im)] || {};
  return [im.prompt, cat.style, ms.style, plan.suffix].filter(Boolean).join(' ');
}
/* Each model takes a slightly different parameter set (see /api/v1/images/models). */
function body(im) {
  const model = modelOf(im);
  const b = { model: model, prompt: fullPrompt(im), n: 1 };
  let a = im.aspect;
  if (/riverflow/.test(model)) {
    a = { '4:5': '3:4', '5:4': '4:3', '2:1': '16:9', '1:2': '9:16' }[a] || a;
    b.resolution = '1K'; b.output_format = 'jpeg';
  } else if (/mai-image/.test(model)) {
    /* MAI-Image: 1:1 4:3 3:4 16:9 9:16 3:2 2:3 only. */
    a = { '4:5': '3:4', '5:4': '4:3', '2:1': '16:9', '1:2': '9:16' }[a] || a;
    b.background = 'opaque';
  } else if (/flux-3-image/.test(model)) {
    b.resolution = im.res || '1K'; b.output_format = 'jpeg';
  } else if (/flux/.test(model)) {
    a = { '5:4': '4:3', '2:1': '16:9', '1:2': '9:16' }[a] || a;
    b.output_format = 'jpeg';
  }
  b.aspect_ratio = a;
  return b;
}

/* Billed cost: usage.cost when present, otherwise the generation stats; the estimate only as a last resort. */
async function billed(j, model) {
  if (j.usage && typeof j.usage.cost === 'number') return { cost: j.usage.cost, src: 'usage' };
  if (j.id) {
    for (let i = 0; i < 4; i++) {
      await sleep(1500 * (i + 1));
      try {
        const r = await fetch(API + '/generation?id=' + encodeURIComponent(j.id), { headers: { Authorization: 'Bearer ' + KEY } });
        if (r.ok) { const g = await r.json(); const c = g.data && (g.data.total_cost != null ? g.data.total_cost : g.data.usage); if (typeof c === 'number') return { cost: c, src: 'generation' }; }
      } catch (e) { /* try again */ }
    }
  }
  return { cost: estimate(model), src: 'estimate' };
}

/* OpenAI Images API (POST /v1/images/generations). Parameters come from plan.models["openai/<id>"].params:
   { quality, output_format, output_compression, background, moderation, sizes: { "1:1": "1024x1024", ... } }.
   Cost: from the response's usage tokens and plan.models[...].pricing { input_per_million, output_per_million,
   image_input_per_million } when given, else the model's per-image estimate (counted separately as estimated). */
const OA_SIZES = { '1:1': '1024x1024', '3:2': '1536x1024', '16:9': '1536x1024', '4:3': '1536x1024', '5:4': '1536x1024', '2:1': '1536x1024',
  '2:3': '1024x1536', '4:5': '1024x1536', '3:4': '1024x1536', '9:16': '1024x1536', '1:2': '1024x1536' };
function openaiBody(im) {
  const model = modelOf(im), ms = MODELS[model] || {}, pr = ms.params || {};
  const sizes = Object.assign({}, OA_SIZES, pr.sizes || {});
  const b = { model: model.replace(/^openai\//, ''), prompt: fullPrompt(im), n: 1, size: im.size || sizes[im.aspect] || 'auto' };
  ['quality', 'output_format', 'output_compression', 'background', 'moderation'].forEach((k) => { if (pr[k] != null) b[k] = pr[k]; });
  if (im.quality) b.quality = im.quality;
  return b;
}
function openaiCost(j, model) {
  const ms = MODELS[model] || {}, p = ms.pricing, u = j && j.usage;
  if (p && u && (u.input_tokens != null || u.output_tokens != null)) {
    const det = u.input_tokens_details || {};
    const imgIn = det.image_tokens || 0, txtIn = (u.input_tokens || 0) - imgIn;
    const c = txtIn * (p.input_per_million || 0) / 1e6 + imgIn * (p.image_input_per_million || p.input_per_million || 0) / 1e6
      + (u.output_tokens || 0) * (p.output_per_million || 0) / 1e6;
    return { cost: c, src: 'tokens' };
  }
  return { cost: estimate(model), src: 'estimate' };
}
async function requestOpenAI(im) {
  const model = modelOf(im);
  let backoff = 20000;
  for (let attempt = 0; attempt < 4; attempt++) {
    await slot(model);
    oaInflight += estimate(model);
    let res, text;
    try {
      res = await fetch(OPENAI_API + '/images/generations', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + OPENAI_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(openaiBody(im)),
        signal: AbortSignal.timeout(300000)
      });
      text = await res.text();
    } catch (e) {
      oaInflight -= estimate(model);
      prog.log.push({ id: im.id, t: Date.now(), provider: 'openai', err: redact(e.message).slice(0, 200) });
      await sleep(backoff); backoff *= 2; continue;
    }
    oaInflight -= estimate(model);
    if (res.status === 429 || res.status >= 500) {
      prog.log.push({ id: im.id, t: Date.now(), provider: 'openai', status: res.status, err: redact(text).slice(0, 200) });
      /* A quota or billing error will not clear by waiting. */
      if (/insufficient_quota|billing_hard_limit|billing/i.test(text)) return { error: res.status + ' ' + redact(text).slice(0, 300) };
      const ra = Number(res.headers.get('retry-after')) * 1000;
      await sleep(Math.max(backoff, ra || 0)); backoff *= 2; continue;
    }
    let j = null; try { j = JSON.parse(text); } catch (e) { /* not json */ }
    if (!res.ok) return { error: res.status + ' ' + redact(text).slice(0, 300) };
    const bill = openaiCost(j, model);
    prog.openai.cost += bill.cost; prog.openai.runCost += bill.cost;
    if (bill.src === 'estimate') prog.openai.estimated += bill.cost;
    const d = j && j.data && j.data[0];
    if (!d || !d.b64_json) return { error: 'no image ' + redact(text).slice(0, 200), cost: bill.cost };
    const fmt = (j.output_format || (MODELS[model] && MODELS[model].params && MODELS[model].params.output_format) || 'png').toLowerCase();
    return { b64: d.b64_json, type: 'image/' + (fmt === 'jpg' ? 'jpeg' : fmt), cost: bill.cost, costSrc: bill.src };
  }
  return { error: 'gave up after retries' };
}

async function request(im) {
  const model = modelOf(im);
  if (isOpenAI(model)) return requestOpenAI(im);
  let backoff = 15000;
  for (let attempt = 0; attempt < 4; attempt++) {
    await slot(model);
    inflight += estimate(model);
    let res, text;
    try {
      res = await fetch(API + '/images', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', 'X-Title': 'JustEdit stock library' },
        body: JSON.stringify(body(im)),
        signal: AbortSignal.timeout(240000)
      });
      text = await res.text();
    } catch (e) {
      inflight -= estimate(model);
      prog.log.push({ id: im.id, t: Date.now(), err: redact(e.message).slice(0, 200) });
      await sleep(backoff); backoff *= 2; continue;
    }
    if (res.status === 429 || res.status >= 500) {
      inflight -= estimate(model);
      prog.log.push({ id: im.id, t: Date.now(), status: res.status, err: redact(text).slice(0, 200) });
      const ra = Number(res.headers.get('retry-after')) * 1000;
      await sleep(Math.max(backoff, ra || 0)); backoff *= 2; continue;
    }
    let j = null; try { j = JSON.parse(text); } catch (e) { /* not json */ }
    const bill = j && res.ok ? await billed(j, model) : { cost: 0, src: 'none' };
    inflight -= estimate(model);
    prog.cost += bill.cost;
    if (bill.src === 'estimate') prog.estimated += bill.cost;
    if (!res.ok) return { error: res.status + ' ' + redact(text).slice(0, 300) };
    const d = j && j.data && j.data[0];
    if (!d || !d.b64_json) return { error: 'no image ' + redact(text).slice(0, 200), cost: bill.cost };
    return { b64: d.b64_json, type: d.media_type || 'image/png', cost: bill.cost, costSrc: bill.src };
  }
  return { error: 'gave up after retries' };
}

/* ---- encoding (Python + Pillow, inline so the repo has one script) ---- */
const PY = String.raw`
import sys, json, os
from PIL import Image, ImageFilter
jobs = json.load(sys.stdin)
out = []
def save(img, path, q, lo, hi, qmin, qmax):
    img.save(path, 'WEBP', quality=q, method=6)
    n = os.path.getsize(path)
    while n > hi and q > qmin:
        q -= 6; img.save(path, 'WEBP', quality=q, method=6); n = os.path.getsize(path)
    while n < lo and q < qmax:
        q += 4; img.save(path, 'WEBP', quality=q, method=6); n = os.path.getsize(path)
    return n, q
for j in jobs:
    try:
        im = Image.open(j['src']); im.load()
        im = im.convert('RGB')
        w, h = im.size
        def fit(L, up=False):
            s = L / float(max(w, h))
            if s >= 1 and not up: return im.copy()
            s = min(s, 1.6)
            r = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
            return r.filter(ImageFilter.UnsharpMask(radius=1.2, percent=35, threshold=2)) if s > 1 else r
        os.makedirs(os.path.dirname(j['file']), exist_ok=True)
        full = fit(1400, True)
        n, q = save(full, j['file'], 82, 75000, 165000, 44, 92)
        th = fit(400)
        tn, tq = save(th, j['thumb'], 84, 12000, 30000, 50, 92)
        # Full size for editing, as JPEG: the editor keeps JPEG bytes as they are, PDF export embeds them directly, and a
        # re-saved photo is JPEG anyway. A JPEG original at native size (FLUX) is copied byte for byte (no second
        # compression); anything else (Recraft WebP, or larger than 2048 px) is encoded at quality 95 with full colour
        # detail (4:4:4) so grading, filters and cut-outs have no compression blocks to reveal. Never upscaled.
        big = fit(2048)
        src_fmt = (Image.open(j['src']).format or '').upper()
        if src_fmt == 'JPEG' and big.size == (w, h):
            with open(j['src'], 'rb') as a, open(j['fullfile'], 'wb') as b: b.write(a.read())
        else:
            big.save(j['fullfile'], 'JPEG', quality=95, subsampling=0, optimize=True, progressive=True)
        out.append({'key': j['key'], 'w': full.size[0], 'h': full.size[1], 'bytes': n, 'q': q, 'tbytes': tn, 'ow': w, 'oh': h,
                    'fw': big.size[0], 'fh': big.size[1], 'fbytes': os.path.getsize(j['fullfile'])})
    except Exception as e:
        out.append({'key': j['key'], 'error': str(e)})
print(json.dumps(out))
`;
function python() {
  for (const c of [['py', ['-3.13']], ['py', ['-3']], ['python3', []], ['python', []]]) {
    const r = spawnSync(c[0], c[1].concat(['-c', 'import PIL']), { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  throw new Error('Python with Pillow not found (pip install pillow)');
}
function encodePending() {
  const jobs = [];
  for (const im of plan.images) {
    const p = prog.items[keyOf(im)];
    if (!p || !p.orig || (p.w && p.fw)) continue;
    if (!fs.existsSync(path.join(ORIG, p.orig))) continue;
    jobs.push({ key: keyOf(im), src: path.join(ORIG, p.orig),
      file: path.join(OUT, im.cat, im.id + '.webp'), thumb: path.join(OUT, im.cat, im.id + '-t.webp'),
      fullfile: path.join(OUT, im.cat, im.id + '-full.jpg') });
  }
  if (!jobs.length) return 0;
  const py = python();
  const r = spawnSync(py[0], py[1].concat(['-c', PY]), { input: JSON.stringify(jobs), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error('encoder failed: ' + r.stderr);
  for (const o of JSON.parse(r.stdout)) {
    const p = prog.items[o.key];
    if (o.error) { p.encErr = o.error; continue; }
    Object.assign(p, { w: o.w, h: o.h, bytes: o.bytes, q: o.q, tbytes: o.tbytes, ow: o.ow, oh: o.oh, fw: o.fw, fh: o.fh, fbytes: o.fbytes });
    delete p.encErr;
  }
  saveProgress();
  return jobs.length;
}

function writeManifest() {
  const images = [];
  for (const im of plan.images) {
    const p = prog.items[keyOf(im)];
    if (!p || !p.w || im.reject) continue;
    images.push({ id: im.id, cat: im.cat, file: 'assets/photos/stock/' + im.cat + '/' + im.id + '.webp',
      thumb: 'assets/photos/stock/' + im.cat + '/' + im.id + '-t.webp', w: p.w, h: p.h, alt: im.alt, tags: im.tags || [],
      model: modelOf(im),
      featured: im.featured || undefined,
      /* Full size: native pixels, visually lossless, fetched only when the person asks for it. */
      full: p.fw ? 'assets/photos/stock/' + im.cat + '/' + im.id + '-full.jpg' : undefined,
      fw: p.fw || undefined, fh: p.fh || undefined, fbytes: p.fbytes || undefined });
  }
  /* Keep rows the plan does not own (Pixabay photos from scripts/fetch-pixabay-*.mjs, cut-outs made in the studio). */
  const planned = new Set(plan.images.map((im) => im.id));
  const old = readJson(MANIFEST, { images: [] });
  (old.images || []).forEach((row) => { if (!planned.has(row.id) && !images.some((x) => x.id === row.id)) images.push(row); });
  /* One image per line: small to fetch, still diff-friendly. */
  const head = '{"version":1,"generator":' + JSON.stringify({ via: 'OpenRouter', models: Object.keys(MODELS) }) + ',"images":[\n';
  writeAtomic(MANIFEST, head + images.map((im) => JSON.stringify(im)).join(',\n') + '\n]}\n');
  return images.length;
}

function status(quiet) {
  const by = {};
  for (const im of plan.images) {
    const k = im.cat + ' ' + modelOf(im).split('/')[1];
    const b = by[k] = by[k] || { planned: 0, done: 0, failed: 0 };
    b.planned++;
    const p = prog.items[keyOf(im)];
    if (p && p.w) b.done++; else if (p && p.error) b.failed++;
  }
  let bytes = 0;
  for (const k in prog.items) bytes += (prog.items[k].bytes || 0) + (prog.items[k].tbytes || 0);
  const s = { requests: prog.requests, cost: +prog.cost.toFixed(4), estimatedPart: +prog.estimated.toFixed(4), stopAt: STOP_AT, mb: +(bytes / 1048576).toFixed(1),
    openai: { requests: prog.openai.requests, cost: +prog.openai.cost.toFixed(4), estimatedPart: +prog.openai.estimated.toFixed(4) } };
  if (!quiet) s.by = by;
  console.log(JSON.stringify(s, null, 1));
}

async function prices() {
  const r = await fetch(API + '/models?output_modalities=image');
  const j = await r.json();
  console.log('model'.padEnd(36), 'price per image_output unit', 'plan estimate per image');
  for (const id of Object.keys(MODELS)) {
    const m = (j.data || []).find((x) => x.id === id);
    console.log(id.padEnd(36), m ? m.pricing.image_output : 'NOT LISTED', money(estimate(id)));
  }
}

async function gen() {
  const wanted = plan.images.filter((im) => !im.reject);
  const needsOR = wanted.some((im) => !isOpenAI(modelOf(im)));
  const needsOA = wanted.some((im) => isOpenAI(modelOf(im)));
  const onlyOA = args.includes('--openai-only');
  if (needsOR && !onlyOA) { loadKey(); await prices(); }
  if (needsOA) {
    if (!(OPENAI_MAX_CALLS > 0) || !(OPENAI_STOP > 0)) console.log('OpenAI images are skipped: give --openai-max-calls N and --openai-stop DOLLARS to allow them.');
    else { loadOpenAIKey(); console.log('OpenAI: at most', OPENAI_MAX_CALLS, 'calls and', money(OPENAI_STOP), 'this run,', OPENAI_PER_MIN, 'per minute'); }
  }
  fs.mkdirSync(ORIG, { recursive: true });
  const cats = opt('cats', '') ? opt('cats').split(',') : null;
  const only = opt('ids', '') ? opt('ids').split(',') : null;
  const limit = Number(opt('limit', 1e9));
  const conc = Math.max(1, Math.min(3, Number(opt('conc', 3))));
  const retryFailed = args.includes('--retry-failed');
  const queue = plan.images.filter((im) => {
    if (cats && cats.indexOf(im.cat) < 0) return false;
    if (only && only.indexOf(im.id) < 0) return false;
    if (im.reject) return false;
    if (!MODELS[modelOf(im)]) throw new Error('model not in plan.models: ' + modelOf(im));
    if (isOpenAI(modelOf(im)) && !(OPENAI_MAX_CALLS > 0 && OPENAI_STOP > 0)) return false;
    if (!isOpenAI(modelOf(im)) && onlyOA) return false;
    const p = prog.items[keyOf(im)];
    if (p && p.orig) return false;
    if (p && p.error && !retryFailed) return false;
    return true;
  }).slice(0, limit);
  const need = queue.reduce((s, im) => s + estimate(modelOf(im)), 0);
  console.log('queue', queue.length, 'estimated', money(need), 'spent', money(prog.cost), 'stop at', money(STOP_AT));
  let done = 0, sinceEncode = 0, stop = false;
  async function worker() {
    while (queue.length && !stop) {
      const im = queue.shift();
      let r;
      try { r = await request(im); } catch (e) {
        if (e.message === 'BUDGET' || e.message === 'OPENAI_CAPS') { stop = true; console.log('budget stop: OpenRouter', money(prog.cost), '| OpenAI this run', money(prog.openai.runCost), 'in', prog.openai.runRequests, 'calls'); return; }
        throw e;
      }
      const key = keyOf(im);
      if (r.error) {
        prog.items[key] = { error: r.error, t: Date.now(), cost: r.cost || 0 };
        console.log('FAIL', im.id, r.error.slice(0, 160), 'total', money(prog.cost));
      } else {
        const ext = /webp/.test(r.type) ? '.webp' : /jpe?g/.test(r.type) ? '.jpg' : '.png';
        const rel = im.cat + '/' + im.id + '-r' + (im.rev || 0) + '-' + modelOf(im).split('/')[1].replace(/[^\w.-]/g, '') + ext;
        fs.mkdirSync(path.join(ORIG, im.cat), { recursive: true });
        fs.writeFileSync(path.join(ORIG, rel), Buffer.from(r.b64, 'base64'));
        prog.items[key] = { orig: rel, t: Date.now(), cost: r.cost, costSrc: r.costSrc };
        done++; sinceEncode++;
        console.log('ok', im.id, modelOf(im).split('/')[1], money(r.cost), '(' + r.costSrc + ')', 'total', money(prog.cost), 'requests', prog.requests);
      }
      saveProgress();
      if (sinceEncode >= 12) { sinceEncode = 0; try { encodePending(); writeManifest(); } catch (e) { console.log('encode error', e.message); } }
    }
  }
  await Promise.all(Array.from({ length: conc }, worker));
  encodePending();
  console.log('manifest images', writeManifest());
  status(true);
}

(async () => {
  try {
    if (cmd === 'gen') await gen();
    else if (cmd === 'prices') await prices();
    else if (cmd === 'key') { loadKey(); sinceKeyCheck = 99; const k = await keyRemaining(); console.log(k ? ('OpenRouter key: ' + money(k.usage) + ' used of ' + (k.limit == null ? 'no limit' : money(k.limit)) + (k.remaining == null ? '' : ', ' + money(k.remaining) + ' left')) : 'key info unavailable'); }
    else if (cmd === 'encode') { console.log('encoded', encodePending()); console.log('manifest images', writeManifest()); }
    else if (cmd === 'manifest') console.log('manifest images', writeManifest());
    else status();
  } catch (e) {
    saveProgress();
    console.error(redact(e.stack || e.message));
    process.exit(1);
  }
})();
