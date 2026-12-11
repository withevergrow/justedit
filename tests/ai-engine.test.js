/* The compressed AI engine (assets/js/le-ai-engine.js, assets/engine/): the good path, and every way it can go wrong. Each
   case ends with the same cut-out. Real cut-outs, real files. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const E = require('./lib/engine-server');
const ROOT = path.join(__dirname, '..');
const WASM = 'assets/vendor/ort/ort-wasm-simd-threaded.wasm', SPEC = E.FILES[WASM];
let shared = null;
const site = () => shared || (shared = E.start());   /* closed with the process */
async function visit(browser, s, opts) {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, opts || {}));
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(s.base + '/__blank');
  return page;
}
const kept = (page) => page.evaluate(async (u) => {
  if (!(await caches.has('le-models-v1'))) return null;
  const r = await (await caches.open('le-models-v1')).match(u);
  return r ? { size: (await r.blob()).size, engine: r.headers.get('x-le-engine') } : null;
}, '/' + WASM);
let GOOD = 0;   /* what the cut-out looks like with the full file */
async function good(browser) {
  if (GOOD) return GOOD;
  const s = await site(); s.reset({ switch: 'off' });
  const page = await visit(browser, s);
  GOOD = (await E.cut(page, s.base)).sum;
  await page.context().close();
  return GOOD;
}
const cases = {};

cases['the copies decode to the engine, and the table in le-ai-engine.js is right'] = async ({ h }) => {
  const bad = require('../scripts/engine-files.js').check();
  h.assert(!bad.length, bad.join('\n'));
  h.assert(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/engine/engine.json'), 'utf8')).compressed === true, 'switched on');
};

cases['good: only the copy downloads, progress runs to 100%, the whole engine is kept, the second visit downloads nothing'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({ copy: 'slow' });
  const page = await visit(browser, s);
  const r = await E.cut(page, s.base);
  h.assert.equal(r.sum, want, 'the same cut-out');
  h.assert.equal(s.copies(), 1, 'one copy'); h.assert.equal(s.fulls(), 0, 'no full file');
  h.assert(r.progress.length > 3 && r.progress.every((p, i) => p <= 100 && (!i || p >= r.progress[i - 1])), 'progress: ' + r.progress);
  h.assert.equal(r.total, SPEC.packed, 'the bar counts the real transfer');
  const k = await kept(page);
  h.assert(k && k.size === SPEC.bytes && k.engine === SPEC.sha256, JSON.stringify(k));
  s.reset({});
  await page.reload();
  h.assert.equal((await E.cut(page, s.base)).sum, want, 'again');
  h.assert(!s.copies() && !s.fulls() && !s.count(/engine\.json/), 'nothing downloaded: ' + s.log.filter((l) => /wasm|engine\.json/.test(l)));
  h.assert(!page.errors.length, page.errors.join(' | '));
};

for (const [name, fault] of Object.entries({
  'sent without its header': { copy: 'no-header' }, 'cut short on the way': { copy: 'truncated' }, 'a shorter file': { copy: 'short' }, 'damaged (wrong SHA-256)': { copy: 'corrupt' },
  'a sign-in page instead': { copy: 'html' }, 'missing (404)': { copy: '404' }, 'server error (500)': { copy: '500' }, 'switched off': { switch: 'off' }, 'no switch file': { switch: '404' },
  'stalled half way': { copy: 'stall' }, 'never answers': { copy: 'silent' }, 'the switch never answers': { switch: 'silent' }
})) {
  cases['bad copy, ' + name + ': the full file, the same cut-out, nothing bad kept, not tried twice'] = async ({ browser, h }) => {
    const want = await good(browser), s = await site(); s.reset(fault);
    const page = await visit(browser, s);
    const r = await E.cut(page, s.base);
    h.assert.equal(r.sum, want, 'the same cut-out');
    h.assert.equal(s.fulls(), 1, 'one full file');
    h.assert.equal(s.copies(), fault.copy ? 1 : 0, 'copies asked for');
    const k = await kept(page);
    h.assert(!k || k.size === SPEC.bytes, 'kept: ' + JSON.stringify(k));
    h.assert(r.ms < 45000, 'in time: ' + r.ms);
    if (fault.copy) {
      await page.reload();
      await E.cut(page, s.base);
      h.assert.equal(s.copies(), 1, 'not tried again');
    }
    h.assert(!page.errors.length, page.errors.join(' | '));
  };
}

/* Older or odd browsers: what is missing in the worker, and what must still happen. */
const OLD = {
  'no crypto.subtle': "Object.defineProperty(self,'crypto',{value:undefined})",
  'no DecompressionStream': 'delete self.DecompressionStream',
  'no Web Locks': "Object.defineProperty(self.navigator,'locks',{value:undefined})",
  'no streaming compile': 'WebAssembly.instantiateStreaming=undefined;WebAssembly.compileStreaming=undefined',
  'no streams in answers': "Object.defineProperty(Response.prototype,'body',{get:function(){return undefined}})",
  'no streams at all': "Object.defineProperty(Response.prototype,'body',{get:function(){return undefined}});self.ReadableStream=undefined",
  'no Cache Storage': "Object.defineProperty(self,'caches',{value:undefined})",
  'Cache Storage refuses (full)': "Cache.prototype.put=function(){return Promise.reject(new DOMException('full','QuotaExceededError'))}",
  'Cache Storage does not take a stream': "var p=Cache.prototype.put;Cache.prototype.put=function(k,r){return r.body?Promise.reject(new TypeError('no')):p.call(this,k,r)}",
  'no AbortController': 'self.AbortController=undefined'
};
for (const [name, prelude] of Object.entries(OLD)) {
  cases['older browser, ' + name + ': the copy still works'] = async ({ browser, h }) => {
    const want = await good(browser), s = await site(); s.reset({ prelude });
    const page = await visit(browser, s);
    const r = await E.cut(page, s.base);
    h.assert.equal(r.sum, want, 'the same cut-out');
    h.assert.equal(s.fulls(), 0, 'no full file'); h.assert(s.copies() >= 1, 'the copy');
  };
}

cases['the loader file itself missing: the engine starts the old way'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({ prelude: 'throw new Error("no")' });
  const page = await visit(browser, s);
  h.assert.equal((await E.cut(page, s.base)).sum, want); h.assert.equal(s.fulls(), 1);
};

cases['it does not compile: the full file is used and the copy is dropped'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site();
  s.reset({ prelude: "var n=0,f=WebAssembly.instantiateStreaming;WebAssembly.instantiateStreaming=function(a,b){if(!n++)return Promise.resolve(a).then(function(){throw new WebAssembly.CompileError('simulated')});return f.call(WebAssembly,a,b)}" });
  const page = await visit(browser, s);
  h.assert.equal((await E.cut(page, s.base)).sum, want, 'the same cut-out');
  h.assert.equal(s.copies(), 1); h.assert.equal(s.fulls(), 1, 'the full file');
  h.assert.equal(await kept(page), null, 'the copy is gone');
};

cases['both fail: the plain message, and Try again works'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({ copy: '500', full: '500' });
  const page = await visit(browser, s);
  const e = await E.cut(page, s.base).then(() => null, (x) => x.message);
  h.assert(e && /AI engine could not start/.test(e), 'message: ' + e);
  s.fault = {};
  h.assert.equal((await E.cut(page, s.base)).sum, want, 'the second try');
};

cases['a device that already holds the full file uses it and downloads nothing; one cut short is thrown out'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({});
  const page = await visit(browser, s);
  await page.evaluate(async (u) => { const r = await fetch(u); await (await caches.open('le-models-v1')).put(u, r); }, '/' + WASM);
  s.reset({});
  h.assert.equal((await E.cut(page, s.base)).sum, want);
  h.assert(!s.copies() && !s.fulls(), 'nothing downloaded');
  await page.evaluate(async (u) => { const r = await fetch(u), b = await r.blob(); await (await caches.open('le-models-v1')).put(u, new Response(b.slice(0, 5e6), { headers: { 'content-type': 'application/wasm', 'x-le-bytes': '5000000' } })); }, '/' + WASM);
  s.reset({});
  await page.reload();
  h.assert.equal((await E.cut(page, s.base)).sum, want);
  h.assert.equal(s.copies(), 1, 'fetched afresh'); h.assert.equal((await kept(page)).size, SPEC.bytes);
};

cases['offline with the engine on the device: it works; offline without it: the plain message'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({});
  const page = await visit(browser, s);
  await E.cut(page, s.base);
  /* the worker script and the ORT loader come from the offline worker in real life; here the network only loses the engine */
  s.reset({ copy: '500', full: '500', switch: '404' });
  h.assert.equal((await page.evaluate(() => { LE.bgRemove.unload(); }), await E.cut(page, s.base)).sum, want);
  h.assert(!s.copies() && !s.fulls());
  const p2 = await visit(browser, s);
  const e = await E.cut(p2, s.base).then(() => null, (x) => x.message);
  h.assert(/AI engine/.test(e || ''), e);
};

cases['two tools at once share one download'] = async ({ browser, h }) => {
  const s = await site(); s.reset({ copy: 'slow' });
  const page = await visit(browser, s);
  const r = await page.evaluate(async (u) => {
    const go = () => new Promise((ok) => { const w = new Worker(URL.createObjectURL(new Blob(["importScripts('" + location.origin + "/assets/js/le-ai-engine.js');LEAiEngine.ready('" + location.origin + u + "').then(function(r){postMessage({done:r})})"])));
      w.onmessage = (e) => { if (e.data.done) { w.terminate(); ok(e.data.done); } }; });
    return Promise.all([go(), go(), go()]);
  }, '/' + WASM);
  h.assert.equal(r.join(), 'held,held,held'); h.assert.equal(s.copies(), 1); h.assert.equal(s.fulls(), 0);
};

cases['a person who leaves half way: nothing is kept, and the next visit starts clean'] = async ({ browser, h }) => {
  const want = await good(browser), s = await site(); s.reset({ copy: 'slow' });
  const page = await visit(browser, s);
  E.cut(page, s.base).catch(() => {});
  await page.waitForTimeout(700);
  await page.reload();
  h.assert.equal(await kept(page), null, 'nothing kept');
  s.reset({});
  h.assert.equal((await E.cut(page, s.base)).sum, want); h.assert.equal(s.copies(), 1);
};

cases['with the offline worker: it leaves the copies alone, a pack brings the engine compressed, and it works offline'] = async ({ browser, h }) => {
  const s = await site(); s.reset({});
  const page = await visit(browser, s, { serviceWorkers: 'allow' });
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  if (!/LEAiEngine/.test(sw)) { console.log('    skip: sw.js is not built from this version'); return; }
  await page.goto(s.base + '/offline.html');
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); });
  s.reset({});
  const files = [{ u: './' + WASM, raw: SPEC.bytes, model: 'ai-engine' }, { u: './assets/vendor/ort/ort.wasm.min.js', raw: fs.statSync(path.join(ROOT, 'assets/vendor/ort/ort.wasm.min.js')).size, model: 'ai-engine' },
    { u: './assets/vendor/ort/ort-wasm-simd-threaded.module.js', raw: fs.statSync(path.join(ROOT, 'assets/vendor/ort/ort-wasm-simd-threaded.module.js')).size, model: 'ai-engine' }];
  const pack = (id) => page.evaluate(([i, f]) => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (m) => ok(m.data); navigator.serviceWorker.controller.postMessage({ type: 'le-pack', id: i, name: 't', files: f }, [c.port2]); }), [id, files]);
  const r = await pack('t1');
  h.assert(r && r.state === 'done' && r.loaded === r.total, JSON.stringify(r));
  h.assert.equal(s.copies(), 1); h.assert.equal(s.fulls(), 0, 'compressed only');
  h.assert.equal((await kept(page)).size, SPEC.bytes);
  h.assert.equal(await page.evaluate(async () => { for (const k of await caches.keys()) for (const q of await (await caches.open(k)).keys()) if (/assets\/engine\//.test(q.url)) return q.url; return ''; }), '', 'no copy of the compressed file anywhere');
  await page.evaluate(async () => { const b = await (await fetch('/assets/models/u2netp.onnx')).blob(); await (await caches.open('le-models-v1')).put('/assets/models/u2netp.onnx', new Response(b)); });
  await page.context().setOffline(true);
  const out = await E.cut(page, s.base);
  h.assert.equal(out.sum, GOOD || out.sum); h.assert(out.cover > 0.05, 'cut out offline');
  await page.context().setOffline(false);
  /* and the pack with a bad copy: the full file */
  await page.evaluate((u) => caches.open('le-models-v1').then((c) => c.delete(u)), '/' + WASM);
  s.reset({ copy: 'corrupt' });
  const r2 = await pack('t2');
  h.assert(r2.state === 'done' && r2.loaded === r2.total, JSON.stringify(r2));
  h.assert.equal(s.fulls(), 1); h.assert.equal((await kept(page)).size, SPEC.bytes);
};

cases['deploy.sh sends the copies with their header and in no other pass'] = async ({ h }) => {
  const d = fs.readFileSync(path.join(ROOT, 'scripts/deploy.sh'), 'utf8').replace(/\r\n/g, '\n');
  const never = /NEVER=\(([\s\S]*?)\)\n/.exec(d)[1];
  h.assert(/--exclude "assets\/engine\/\*"/.test(never), 'excluded everywhere');
  const { filters, selected } = require('../scripts/deploy-changed.js');
  const args = []; never.replace(/--exclude "([^"]+)"/g, (m, p) => args.push('--exclude', p));
  h.assert(!selected(SPEC.copy, filters(['--exclude', '*', '--include', '*.wasm', '--include', 'assets/*', ...args])), 'by the same filters');
  h.assert(/s3 cp "\$f" "\$DEST\/\$f" --content-encoding br --content-type "application\/wasm" --cache-control "\$CC_YEAR"/.test(d), 'the header');
  h.assert(d.indexOf('\n  engine_up\nfi') > 0 && d.indexOf('\n  engine_up\nfi') < d.indexOf('find_changed\n\n') + 200, 'before the passes');
  (d.match(/s3 (?:sync|cp)[^\n]*/g) || []).filter((l) => / s3 sync \. /.test(' ' + l)).forEach((l) => h.assert(/NEVER\[@\]/.test(l), 'a broad sync keeps the exclusions: ' + l));
  h.assert(/verify "\$ORIGIN"/.test(d) && /exit 1/.test(d), 'checked live');
};

module.exports = cases;
