'use strict';
/* PaddleOCR engine core (assets/js/le-ocr-paddle.js + le-ocr-paddle-worker.js; spec 2026-11-23 sections 2-3, contract C1).
 * Pure parts on LE.ocrPaddle._internals: CTC decode on a fixed tensor, corner order on tilted rectangles, unclip, word
 * boxes from time steps, XY-cut reading order, the route table. Then the real thing on scripts/fixtures/scanned.pdf when
 * the model files are on disk (node scripts/fetch-paddle-ocr.js small); without them those cases say so and pass.
 * Hugging Face and the backup host are blocked here, so model bytes come from this site's copy. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const build = require('../scripts/build.js');
const cases = {};

const ROOT = path.resolve(__dirname, '..');
const CAT = 'assets/js/le-ocr-paddle.js';
const MODEL_RE = /\/models\/ocr\/paddle\/|\/vendor\/ort\/|le-ocr-paddle-worker|le-model-fetch/;
const haveModels = (ids) => ids.every((id) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/paddle', id + '.onnx')));
function skip(why) { console.log('       skip: ' + why + ' (node scripts/fetch-paddle-ocr.js small)'); }

async function lab(h, browser, base) {
  const page = await h.open(browser, base, '/labs/pdf-ocr/');
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.addScriptTag({ url: base + '/assets/js/le-ocr-paddle.js' });
  await page.waitForFunction(() => !!(window.LE && LE.ocrPaddle));
  return page;
}
async function engineRequests(page) {
  return page.evaluate((re) => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => new RegExp(re).test(u)), MODEL_RE.source);
}
/* Renders pages of scripts/fixtures/scanned.pdf at 200 dpi into window.__pages (canvases). */
async function renderScan(h, page, pages) {
  const b64 = fs.readFileSync(h.FIXTURE('scanned.pdf')).toString('base64');
  await page.evaluate(async ({ b64, pages }) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    pdfjsLib.GlobalWorkerOptions.workerSrc = '../../assets/vendor/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: u, isEvalSupported: false }).promise;
    window.__pages = [];
    for (const n of pages) {
      const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 200 / 72 });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      window.__pages.push(c);
    }
  }, { b64, pages });
}

cases['catalogue: every model and dictionary is pinned, sourced and on the licence list'] = async ({ h }) => {
  const src = fs.readFileSync(path.join(ROOT, CAT), 'utf8');
  h.assert(build.MODEL_CATALOGUES.includes(CAT), 'le-ocr-paddle.js is not a model catalogue');
  const es = build.scanModelCatalogue(CAT, src);
  const want = ['ppocr6-small-det', 'ppocr6-small-rec', 'ppocr6-medium-det', 'ppocr6-medium-rec', 'ppocr5-devanagari-rec', 'ppocr5-korean-rec', 'ppocr5-arabic-rec', 'ppocr-textline-ori'];
  const json = build.modelCatalogue({ warn() {} });
  for (const id of want) {
    const on = es.find((e) => e.key === 'assets/models/ocr/paddle/' + id + '.onnx');
    h.assert(on, id + ' missing');
    h.assert(/^https:\/\/huggingface\.co\/PaddlePaddle\/[\w.-]+\/resolve\/[0-9a-f]{40}\/inference\.onnx$/.test(on.sources[0].url), id + ': first source is not a pinned Hugging Face file: ' + on.sources[0].url);
    h.assert.equal(on.sources[1].url, on.key, id + ' site copy');
    h.assert.equal(on.sources[2].url, 'https://agents.justedit.io/models/' + on.sha256 + '/' + id + '.onnx', id + ' backup');
    h.assert.equal(on.sources.length, 3, id + ' sources');
    h.assert(/^Apache-2\.0/.test(on.licence), id + ' licence ' + on.licence);
    h.assert.equal(json.models.find((m) => m.key === on.key).id, id, id + ' id in models.json');
    if (/rec$/.test(id)) {
      const d = es.find((e) => e.key === 'assets/models/ocr/paddle/' + id + '.dict.txt');
      h.assert(d, id + ' dictionary entry missing');
      const buf = fs.readFileSync(path.join(ROOT, d.key));
      h.assert.equal(buf.length, d.bytes, id + ' dictionary bytes');
      h.assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), d.sha256, id + ' dictionary sha256');
      h.assert.equal(JSON.stringify(d.sources), JSON.stringify([{ host: 'site', url: d.key }]), id + ' dictionary sources (committed, this site only)');
      const lines = buf.toString('utf8').split('\n');
      h.assert.equal(lines.pop(), '', id + ' dictionary ends with a newline');
      h.assert(lines.every((l) => l.length > 0), id + ' dictionary has a blank entry');
      h.assert.equal(json.models.find((m) => m.key === d.key).id, id + '-dict');
    }
    const f = path.join(ROOT, on.key);
    if (fs.existsSync(f)) h.assert.equal(fs.statSync(f).size, on.bytes, id + ' size on disk');
  }
  /* the v6 dictionary holds the letters the reader was trained on: 18,708 entries (+ blank + space = 18,710 classes) */
  h.assert.equal(fs.readFileSync(path.join(ROOT, 'assets/models/ocr/paddle/ppocr6-small-rec.dict.txt'), 'utf8').split('\n').length - 1, 18708);
  h.assert(/PaddleOCR/.test(fs.readFileSync(path.join(ROOT, 'assets/vendor/LICENSES.md'), 'utf8')), 'no LICENSES.md row');
  h.assert(/Apache License/.test(fs.readFileSync(path.join(ROOT, 'assets/vendor/licenses/paddleocr-LICENSE.txt'), 'utf8')), 'no licence text');
  h.assert(/\/assets\/models\/ocr\/paddle\/\*\.onnx/.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')), 'model files are not git-ignored');
  /* the dictionary converter: quoting, the ideographic space, and the end of the list */
  const fp = require('../scripts/fetch-paddle-ocr.js');
  const d = fp.parseDict("PostProcess:\n  name: CTCLabelDecode\n  character_dict:\n  - '!'\n  - ''''\n  - a\n  - \u3000\n  - \"\\u00e9\"\n  - '#'\nOther: 1\n");
  h.assert.equal(JSON.stringify(d), JSON.stringify(['!', "'", 'a', '\u3000', '\u00e9', '#']));
};

cases['CTC decode on a fixed tensor keeps each letter\'s first and last time step'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, dict = ['a', 'b', 'c'], C = 5, T = 10;
    /* classes: 0 blank, 1 a, 2 b, 3 c, 4 space. Sequence: a a _ b b ' ' c _ a a  ->  "ab ca" (a repeated after a blank is a new letter) */
    const seq = [1, 1, 0, 2, 2, 4, 3, 0, 1, 1], p = [0.9, 0.8, 0.99, 0.7, 0.95, 0.6, 0.85, 0.99, 0.5, 0.75];
    const probs = new Float32Array(T * C), logits = new Float32Array(T * C);
    seq.forEach((k, t) => { for (let c = 0; c < C; c++) probs[t * C + c] = c === k ? p[t] : (1 - p[t]) / (C - 1); });
    for (let i = 0; i < probs.length; i++) logits[i] = Math.log(probs[i]) + 3;   /* not probabilities: softmax restores them */
    const a = I.ctcGreedy(probs, T, C, dict), b = I.ctcGreedy(logits, T, C, dict);
    /* the same letter twice in a row without a blank collapses (CTC rule) */
    const c = I.ctcDecode(Int32Array.from([1, 1, 1, 0, 0]), Float32Array.from([0.5, 0.9, 0.7, 1, 1]), dict);
    const off = new Float32Array(2 * T * C); off.set(probs, T * C);
    const d = I.ctcGreedy(off, T, C, dict, T * C);
    return { a, b: { text: b.text, chars: b.chars.map((x) => [x.t0, x.t1, +x.p.toFixed(3)]) }, c, d: d.text };
  });
  h.assert.equal(r.a.text, 'ab ca');
  h.assert.equal(JSON.stringify(r.a.chars.map((x) => [x.ch, x.t0, x.t1])), JSON.stringify([['a', 0, 1], ['b', 3, 4], [' ', 5, 5], ['c', 6, 6], ['a', 8, 9]]));
  h.assert(Math.abs(r.a.chars[0].p - 0.9) < 1e-6 && Math.abs(r.a.chars[4].p - 0.75) < 1e-6, 'best probability per letter');
  h.assert(Math.abs(r.a.score - (0.9 + 0.95 + 0.6 + 0.85 + 0.75) / 5) < 1e-6, 'score is the mean of the kept letters: ' + r.a.score);
  h.assert.equal(r.b.text, 'ab ca', 'logits decode');
  h.assert(Math.abs(r.b.chars[0][2] - 0.9) < 1e-3, 'softmax of logits gives the probability back: ' + r.b.chars[0][2]);
  h.assert.equal(r.c.text, 'a');
  h.assert.equal(r.c.chars[0].t1, 2);
  h.assert.equal(r.d, 'ab ca', 'batch offset');
};

cases['corners come from the angle: TL, TR, BR, BL on rectangles tilted -40 to 40 degrees'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const res = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, out = [], W = 500, H = 400;
    for (let deg = -40; deg <= 40; deg += 5) {
      const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), cx = 250, cy = 200, hw = 120, hh = 18;
      const prob = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * ux + dy * uy, v = -dx * uy + dy * ux;
        if (Math.abs(u) <= hw && Math.abs(v) <= hh) prob[y * W + x] = 230;
      }
      const boxes = I.dbBoxes(prob, W, H, { unclip: 0.0001 });
      const q = boxes[0] && boxes[0].quad;
      const exp = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [cx + u * ux - v * uy, cy + u * uy + v * ux]);
      const err = q ? Math.max.apply(null, q.map((p, i) => Math.hypot(p[0] - exp[i][0], p[1] - exp[i][1]))) : 999;
      const ang = q ? Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180 / Math.PI : 999;
      out.push({ deg, n: boxes.length, err: +err.toFixed(2), ang: +ang.toFixed(2), score: boxes[0] && +boxes[0].score.toFixed(2) });
    }
    /* direct: the same rectangle written with a quarter-turned angle gives the same corners */
    const r1 = I.rectCorners({ cx: 0, cy: 0, w: 100, h: 20, angle: 30 }), r2 = I.rectCorners({ cx: 0, cy: 0, w: 20, h: 100, angle: -60 });
    const same = r1.every((p, i) => Math.hypot(p[0] - r2[i][0], p[1] - r2[i][1]) < 1e-6);
    /* a vertical column (CJK) starts at its top: TR, BR, BL, TL of the upright box */
    const v = I.rectCorners({ cx: 0, cy: 0, w: 20, h: 100, angle: 0 }, true);
    return { out, same, v };
  });
  res.out.forEach((o) => {
    h.assert.equal(o.n, 1, o.deg + ' deg: boxes ' + o.n);
    h.assert(o.err < 3, o.deg + ' deg: a corner is off by ' + o.err + ' px');
    h.assert(Math.abs(o.ang - o.deg) < 1.5, o.deg + ' deg: TL->TR runs at ' + o.ang);
    h.assert(o.score > 0.85, o.deg + ' deg: score ' + o.score);
  });
  h.assert(res.same, 'a quarter-turned description changes the corners');
  h.assert.equal(JSON.stringify(res.v.map((p) => p.map(Math.round))), JSON.stringify([[10, -50], [10, 50], [-10, 50], [-10, -50]]));
};

cases['unclip grows a box by area x 1.4 / perimeter on each side; low scores and specks are dropped'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals;
    const u = I.unclipRect({ cx: 50, cy: 10, w: 100, h: 20, angle: 0 }, 1.4);
    const W = 300, H = 120, prob = new Uint8Array(W * H);
    const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) prob[y * W + x] = v; };
    fill(20, 20, 120, 40, 240);   /* a line: kept */
    fill(150, 20, 250, 40, 90);   /* faint (0.35 < box threshold 0.45): dropped */
    fill(20, 80, 22, 82, 255);    /* a speck: dropped */
    const b = I.dbBoxes(prob, W, H);
    return { u, n: b.length, q: b[0] && b[0].quad, rect: b[0] && b[0].rect };
  });
  const d = 100 * 20 * 1.4 / 240;
  h.assert(Math.abs(r.u.w - (100 + 2 * d)) < 1e-9 && Math.abs(r.u.h - (20 + 2 * d)) < 1e-9, 'unclip ' + JSON.stringify(r.u));
  h.assert.equal(r.n, 1, 'boxes kept: ' + r.n);
  h.assert(Math.abs(r.rect.w - (100 + 2 * d)) < 1.5 && Math.abs(r.rect.h - (20 + 2 * d)) < 1.5, 'unclipped line ' + JSON.stringify(r.rect));
  h.assert(Math.abs(r.q[0][0] - (20 - d)) < 1 && Math.abs(r.q[0][1] - (20 - d)) < 1, 'TL ' + JSON.stringify(r.q[0]));
};

cases['word boxes from time steps map back through the line\'s affine'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, step = 8;
    /* "Hi you" over 20 time steps */
    const dec = [{ ch: 'H', t0: 1, t1: 2, p: 0.9 }, { ch: 'i', t0: 4, t1: 4, p: 0.8 }, { ch: ' ', t0: 6, t1: 6, p: 1 }, { ch: 'y', t0: 9, t1: 10, p: 0.7 }, { ch: 'o', t0: 12, t1: 12, p: 0.9 }, { ch: 'u', t0: 14, t1: 15, p: 0.95 }];
    const chars = dec.map((c) => Object.assign({}, c, { x0: c.t0 * step, x1: (c.t1 + 1) * step }));
    const words = I.wordsFromChars(chars, { pad: 0, maxX: 160 });
    /* the strip of a line tilted 20 degrees: strip x maps along TL->TR */
    const a = 20 * Math.PI / 180, L = 400, Hh = 48, q = [[100, 100], [100 + L * Math.cos(a), 100 + L * Math.sin(a)]];
    q.push([q[1][0] - Hh * Math.sin(a), q[1][1] + Hh * Math.cos(a)], [100 - Hh * Math.sin(a), 100 + Hh * Math.cos(a)]);
    const W = I.stripWidth(q, 48), aff = I.quadAffine(q, W, 48), inv = I.invAffine(aff);
    const p = I.applyAffine(aff, words[1].x0, 0), back = I.applyAffine(inv, p[0], p[1]);
    const cjk = I.wordsFromChars('你好，世界'.split('').map((ch, i) => ({ ch, p: 1, x0: i * 10, x1: i * 10 + 10 })), { cjk: true });
    /* dropped spaces come back from blank columns: not inside a number for a narrow figure, not before punctuation or a vowel sign */
    const col = new Uint16Array(200).fill(5), blank = (a, b) => { for (let u = a; u < b; u++) col[u] = 0; };
    blank(30, 42); blank(60, 63); blank(80, 89); blank(110, 122); blank(140, 152);
    const C = (ch, x) => ({ ch, p: 1, x0: x - 4, x1: x + 4 });
    const sp = I.addSpaces([C('2', 20), C('0', 25), C('7', 50), C('9', 70), C('1', 75), C('3', 95), C('4', 105), C(',', 130), C('म', 135), C('े', 160)], col, 8, 11);
    /* a strip with a table rule along its top and a vertical rule at its right end: rules are not ink */
    const Wd = 120, Hd = 48, g = new Uint8Array(Wd * Hd).fill(255);
    for (let x = 0; x < Wd; x++) g[2 * Wd + x] = 0;
    for (let y = 0; y < Hd; y++) g[y * Wd + 115] = 0;
    for (let y = 14; y < 34; y++) for (let x = 20; x < 60; x++) g[y * Wd + x] = 20;
    const ink = I.stripInk([{ off: 0, W: Wd, g }], Wd, Hd), box = I.inkRect(ink, 0, Wd);
    return { words: words.map((w) => [w.text, w.x0, w.x1, +w.p.toFixed(3)]), W, p, back, dist: Math.hypot(p[0] - 100, p[1] - 100), cjk: cjk.map((w) => w.text),
      sp: sp.map((c) => c.ch).join(''), ink: { top: ink.top, bottom: ink.bottom, base: ink.base }, box };
  });
  h.assert.equal(r.sp, '20 79134,मे', 'spaces: ' + r.sp);
  h.assert.equal(JSON.stringify(r.box), JSON.stringify({ u0: 20, u1: 60, v0: 14, v1: 34 }), 'ink box ignores table rules: ' + JSON.stringify(r.box));
  h.assert(r.ink.top === 14 && r.ink.bottom === 34 && r.ink.base === 34, 'text band ' + JSON.stringify(r.ink));
  h.assert.equal(JSON.stringify(r.words), JSON.stringify([['Hi', 8, 40, 0.85], ['you', 72, 128, 0.85]]));
  h.assert.equal(r.W, 400);
  h.assert(Math.abs(r.dist - 72) < 1e-6, 'strip x 72 is 72 px along the tilted top edge: ' + r.dist);
  h.assert(Math.abs(r.back[0] - 72) < 1e-6 && Math.abs(r.back[1]) < 1e-6, 'inverse affine');
  h.assert.equal(JSON.stringify(r.cjk), JSON.stringify(['你好，', '世界']), 'Chinese runs between punctuation are words');
};

cases['light text on a dark band: the ink is the light letters, so no spaces appear inside words'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, Wd = 200, Hd = 48;
    /* two words, letters 6 px wide with 3 px gaps, 30 px between the words: dark ink on white, then the same in reverse */
    const draw = (bg, fg) => {
      const g = new Uint8Array(Wd * Hd).fill(bg);
      [[10, 5], [100, 6]].forEach(([x0, n]) => { for (let k = 0; k < n; k++) for (let y = 14; y < 34; y++) for (let x = 0; x < 6; x++) g[y * Wd + x0 + k * 9 + x] = fg; });
      return g;
    };
    const out = {};
    [['dark', 255, 30], ['light', 40, 235]].forEach(([name, bg, fg]) => {
      const ink = I.stripInk([{ off: 0, W: Wd, g: draw(bg, fg) }], Wd, Hd);
      const chars = []; [[10, 5], [100, 6]].forEach(([x0, n]) => { for (let k = 0; k < n; k++) chars.push({ ch: 'a', p: 1, x0: x0 + k * 9, x1: x0 + k * 9 + 6 }); });
      out[name] = { text: I.addSpaces(chars, ink.col, 12, 14).map((c) => c.ch).join(''), box: I.inkRect(ink, 0, 60), band: [ink.top, ink.bottom] };
    });
    return out;
  });
  h.assert.equal(r.dark.text, 'aaaaa aaaaaa', 'dark ink: ' + r.dark.text);
  h.assert.equal(r.light.text, 'aaaaa aaaaaa', 'light ink on a dark band: ' + r.light.text);
  h.assert.equal(JSON.stringify(r.light.box), JSON.stringify(r.dark.box), 'same word box either way: ' + JSON.stringify(r));
  h.assert.equal(JSON.stringify(r.light.band), JSON.stringify([14, 34]), 'text band: ' + JSON.stringify(r.light.band));
};

cases['ink the first reader left unread sends a line to the other script\'s reader'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, col = new Uint16Array(1000);
    for (let u = 20; u < 980; u++) if (u % 12 < 9) col[u] = 4;   /* a strip inked from 20 to 980 */
    const C = (x) => ({ ch: '8', p: 1, x0: x, x1: x + 8 });
    /* the Latin reader wrote "1 88213" at the left end of an Arabic line; and a full reading of the same strip */
    const few = [C(24), C(60), C(72), C(84), C(96), C(108)].concat([]);
    const full = []; for (let x = 20; x < 980; x += 12) full.push(C(x));
    return { few: I.unreadInk({ chars: few, ink: { col } }, 8), full: I.unreadInk({ chars: full, ink: { col } }, 8), none: I.unreadInk({ chars: few }, 8) };
  });
  h.assert(r.few > 0.8, 'most ink unread: ' + r.few);
  h.assert(r.full < 0.05, 'all ink read: ' + r.full);
  h.assert.equal(r.none, 0, 'no ink measure: 0');
};

cases['Hindi and Arabic: the classic reading wins when it has letters of the script'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, ara = { tessFirst: true, script: 'Arabic' }, lat = { script: 'Latin' };
    const P = (text, cal, group) => ({ engine: 'paddle', text, cal, group }), T = (text, cal, group) => ({ engine: 'tesseract', text, cal, group });
    return {
      ara: I.pick([P('مرحبا x', 0.97, ara), T('مرحبا', 0.81, ara)]).engine,
      empty: I.pick([P('مرحبا', 0.97, ara), T('', 0, ara)]).engine,
      latin: I.pick([P('Bonjour', 0.97, lat), T('مر', 0.6, ara)]).engine,
      noScript: I.pick([P('1 88213', 0.4, lat), T('1 88213', 0.9, ara)]).engine,
      plain: I.pick([P('Hello', 0.6, lat), T('Hel1o', 0.7, lat)]).engine,
      route: LE.ocrPaddle.route(['hin'], 'small').groups.map((g) => [g.rec, g.always, g.tessFirst])
    };
  });
  h.assert.equal(r.ara, 'tesseract', 'Arabic line: classic reading wins');
  h.assert.equal(r.empty, 'paddle', 'no classic reading: the v5 reading stays');
  h.assert.equal(r.latin, 'tesseract', 'an Arabic classic reading of a line wins over a Latin reading');
  h.assert.equal(r.noScript, 'tesseract', 'no Arabic letters: the higher score decides');
  h.assert.equal(r.plain, 'tesseract', 'other routes: the higher score decides');
  h.assert.equal(JSON.stringify(r.route), JSON.stringify([['ppocr5-devanagari-rec', true, true]]), 'Hindi route');
};

cases['a decimal point between digits takes the digit bar, so 16.16 stays one number'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, col = new Uint16Array(200).fill(5), blank = (a, b) => { for (let u = a; u < b; u++) col[u] = 0; };
    /* "16.16": a 9 column blank after the point (a narrow 1 follows); "end. Next": 9 columns too, after a letter */
    blank(36, 45); blank(136, 145);
    const C = (ch, x) => ({ ch, p: 1, x0: x - 3, x1: x + 3 });
    const num = I.addSpaces([C('1', 10), C('6', 22), C('.', 32), C('1', 48), C('6', 60)], col, 8, 11).map((c) => c.ch).join('');
    const txt = I.addSpaces([C('d', 110), C('e', 120), C('.', 132), C('N', 148), C('e', 160)], col, 8, 11).map((c) => c.ch).join('');
    return { num, txt };
  });
  h.assert.equal(r.num, '16.16', 'decimal number: ' + r.num);
  h.assert.equal(r.txt, 'de. Ne', 'after a sentence the space comes back: ' + r.txt);
};

cases['a table rule along part of a cell strip is not the text band (no spaces between letters in small table cells)'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, Wd = 180, Hd = 48, g = new Uint8Array(Wd * Hd).fill(250);
    /* 5 letters 10 px wide, 4 px apart, rows 14-33; a cell rule 3 rows thick under them from x 77 to the end */
    const chars = [];
    for (let k = 0; k < 5; k++) { const x0 = 16 + k * 14; chars.push({ ch: 'a', p: 1, x0, x1: x0 + 10 }); for (let y = 14; y < 34; y++) for (let x = x0; x < x0 + 10; x++) g[y * Wd + x] = 30; }
    for (let y = 44; y < 47; y++) for (let x = 77; x < Wd; x++) g[y * Wd + x] = 20;
    const ink = I.stripInk([{ off: 0, W: Wd, g }], Wd, Hd);
    const hgt = ink.base - ink.top;
    return { band: [ink.top, ink.bottom], text: I.addSpaces(chars, ink.col, Math.max(3, Math.round(0.33 * hgt)), Math.max(3, Math.round(0.4 * hgt))).map((c) => c.ch).join('') };
  });
  h.assert.equal(JSON.stringify(r.band), JSON.stringify([14, 34]), 'text band, not the rule: ' + JSON.stringify(r.band));
  h.assert.equal(r.text, 'aaaaa', 'no spaces inside the word: ' + r.text);
};

cases['XY-cut reading order: heading, then each column; right to left for Arabic'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, B = (x0, y0, x1, y1, rtl) => ({ x0, y0, x1, y1, rtl });
    /* 0 heading across both columns, then two columns whose lines sit on the same rows (1,3,5 left; 2,4,6 right) */
    const two = [B(100, 50, 900, 90), B(100, 110, 480, 140), B(560, 110, 900, 140), B(100, 150, 480, 180), B(560, 150, 900, 180), B(100, 190, 480, 220), B(560, 190, 900, 220)];
    const a = I.xyCut(two);
    /* a paragraph gap splits blocks in one column */
    const one = [B(100, 100, 800, 130), B(100, 138, 760, 168), B(100, 220, 800, 250), B(100, 258, 500, 288)];
    const b = I.xyCut(one);
    /* the same two columns in Arabic: the right column is read first */
    const c = I.xyCut(two.slice(1).map((x) => Object.assign({}, x, { rtl: true })));
    /* two pieces of one row in a block: left to right (or right to left) */
    const row = I.orderRows([B(500, 10, 600, 40), B(100, 12, 300, 42)], [0, 1], false);
    const rowR = I.orderRows([B(100, 12, 300, 42), B(500, 10, 600, 40)], [0, 1], true);
    return { a: a.map((x) => x.lines), b: b.map((x) => x.lines), c: c.map((x) => [x.lines, x.dir]), row, rowR };
  });
  h.assert.equal(JSON.stringify(r.a), JSON.stringify([[0], [1, 3, 5], [2, 4, 6]]), 'two columns: ' + JSON.stringify(r.a));
  h.assert.equal(JSON.stringify(r.b), JSON.stringify([[0, 1], [2, 3]]), 'paragraphs: ' + JSON.stringify(r.b));
  h.assert.equal(JSON.stringify(r.c), JSON.stringify([[[1, 3, 5], 'rtl'], [[0, 2, 4], 'rtl']]), 'rtl columns: ' + JSON.stringify(r.c));
  h.assert.equal(JSON.stringify(r.row), '[1,0]');
  h.assert.equal(JSON.stringify(r.rowR), '[1,0]');
};

cases['XY-cut on a newspaper: columns whose baselines line up read column by column, around a page header, headline and caption'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, B = (x0, y0, x1, y1, words) => ({ x0, y0, x1, y1, words });
    /* 0, 1: a page header with a piece at each side; 2: a headline; then three justified columns 230 wide with 20 px
       gutters (one line height) on one line grid, 8 rows each; last: a caption across all three */
    const three = [B(100, 20, 300, 40, 3), B(760, 20, 830, 40, 2), B(100, 80, 830, 110, 8)];
    const colX = [[100, 330], [350, 580], [600, 830]];
    colX.forEach(([a, b]) => { for (let i = 0; i < 8; i++) three.push(B(a, 130 + i * 25, b, 150 + i * 25, 6)); });
    three.push(B(100, 335, 830, 355, 14));
    const a = I.xyCut(three).map((x) => x.lines);
    /* two columns whose paragraphs start on the same rows (a full-width gap between them), a footer across both */
    const two = [];
    [[100, 450], [480, 830]].forEach(([x0, x1]) => [0, 1, 2, 3, 6, 7, 8].forEach((i) => two.push(B(x0, 100 + i * 25, x1, 120 + i * 25, 7))));
    two.push(B(100, 330, 830, 350, 12));
    const b = I.xyCut(two).map((x) => x.lines);
    /* a narrow sidebar of short lines (photo credits) beside two text columns: still columns, not a table */
    const side = [];
    [[100, 400, 7], [420, 720, 7], [740, 860, 2]].forEach(([x0, x1, w]) => { for (let i = 0; i < 6; i++) side.push(B(x0, 100 + i * 25, x1, 120 + i * 25, w)); });
    const c = I.xyCut(side).map((x) => x.lines);
    return { a, b, c };
  });
  const flat = (x) => [].concat.apply([], x);
  const col = (k) => Array.from({ length: 8 }, (_, i) => 3 + k * 8 + i);
  h.assert.equal(JSON.stringify(flat(r.a)), JSON.stringify([0, 1, 2].concat(col(0), col(1), col(2), [27])), 'three columns: ' + JSON.stringify(r.a));
  h.assert.equal(JSON.stringify(flat(r.b)), JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]), 'paragraphs on shared rows: ' + JSON.stringify(r.b));
  h.assert.equal(JSON.stringify(r.c.map((x) => x.length)), '[6,6,6]', 'sidebar is its own block: ' + JSON.stringify(r.c));
};

cases['XY-cut: a table and a form still read row by row'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, B = (x0, y0, x1, y1, words) => ({ x0, y0, x1, y1, words });
    /* 4 columns x 5 rows of short cells, no rules */
    const t = [];
    for (let i = 0; i < 5; i++) [[100, 260, 2], [330, 420, 1], [480, 560, 1], [620, 680, 1]].forEach(([a, b, w]) => t.push(B(a, 100 + i * 30, b, 122 + i * 30, w)));
    /* a form: label and value on each row */
    const f = [];
    for (let i = 0; i < 4; i++) { f.push(B(100, 100 + i * 30, 220, 122 + i * 30, 1)); f.push(B(300, 100 + i * 30, 520, 122 + i * 30, 3)); }
    const flat = (x) => [].concat.apply([], x.map((b) => b.lines));
    return { t: flat(I.xyCut(t)), f: flat(I.xyCut(f)) };
  });
  h.assert.equal(JSON.stringify(r.t), JSON.stringify(Array.from({ length: 20 }, (_, i) => i)), 'table rows: ' + JSON.stringify(r.t));
  h.assert.equal(JSON.stringify(r.f), JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7]), 'form rows: ' + JSON.stringify(r.f));
};

cases['XY-cut: hanging-indent lists, definition lists, forms with wrapped values and Chinese columns keep their order'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, B = (x0, y0, x1, y1, words) => ({ x0, y0, x1, y1, words });
    const flat = (x) => [].concat.apply([], I.xyCut(x).map((b) => b.lines));
    /* item k: a short marker (or term, or label) beside the first of two lines of text, 60 px apart, line height 20 */
    const stack = (n, m, t) => { const o = []; for (let i = 0; i < n; i++) { const y = 100 + i * 60; o.push(B(m[0], y, m[1], y + 20, 1)); o.push(B(t[0], y, t[1], y + 20, 9)); o.push(B(t[0], y + 25, t[2], y + 45, 7)); } return o; };
    /* three Chinese columns 200 px wide (10 line heights) on shared rows; the reader splits Chinese words only at
       punctuation, so the word count is not passed */
    const cjk = [];
    [0, 1, 2].forEach((c) => { for (let k = 0; k < 6; k++) cjk.push(B(100 + c * 260, 100 + k * 30, 300 + c * 260, 120 + k * 30, null)); });
    return { list: flat(stack(4, [100, 118], [140, 700, 700])), dl: flat(stack(4, [100, 200], [240, 700, 600])), form: flat(stack(3, [100, 220], [300, 700, 500])),
      cjk: flat(cjk) };
  });
  const seq = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => i));
  h.assert.equal(JSON.stringify(r.list), seq(12), 'numbered list, each number then its text: ' + JSON.stringify(r.list));
  h.assert.equal(JSON.stringify(r.dl), seq(12), 'definition list: ' + JSON.stringify(r.dl));
  h.assert.equal(JSON.stringify(r.form), seq(9), 'form with wrapped values: ' + JSON.stringify(r.form));
  const col = (c) => Array.from({ length: 6 }, (_, k) => c * 6 + k);
  h.assert.equal(JSON.stringify(r.cjk), JSON.stringify(col(0).concat(col(1), col(2))), 'Chinese columns one after the other: ' + JSON.stringify(r.cjk));
};

cases['words cut off at the picture\'s edge are read last; a column set against the edge is not'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
    const boxes = [];
    for (let i = 0; i < 6; i++) boxes.push(B(0, 100 + i * 40, 600, 138 + i * 40));        /* a column against the left edge */
    boxes.push(B(0, 340, 90, 378));                                                        /* its short last line */
    for (let i = 0; i < 5; i++) boxes.push(B(1230, 100 + i * 40, 1276, 138 + i * 40));    /* "fac", "loo", ... at the right edge */
    const two = [B(1230, 100, 1276, 138), B(1230, 140, 1276, 178)];
    /* a receipt cropped close to its text: prices against the right edge, each on its item's row */
    const receipt = [];
    for (let i = 0; i < 6; i++) { receipt.push(Object.assign(B(4, 100 + i * 30, 300, 120 + i * 30), { words: 2 })); receipt.push(Object.assign(B(545, 100 + i * 30, 599, 120 + i * 30), { words: 1 })); }
    return { a: I.edgeFragments(boxes, 1276), b: I.edgeFragments(two, 1276), receipt: I.edgeFragments(receipt, 600) };
  });
  h.assert.equal(JSON.stringify(r.a), '[7,8,9,10,11]', 'right edge fragments: ' + JSON.stringify(r.a));
  h.assert.equal(JSON.stringify(r.b), '[]', 'two are not enough');
  h.assert.equal(JSON.stringify(r.receipt), '[]', 'prices on their items\' rows stay in place: ' + JSON.stringify(r.receipt));
};

cases['a line the line finder ran across a column gutter is cut there; a river of word spaces is not'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, H = 48;
    /* a strip 1000 wide at y: letters 12 px with 3 px gaps, a word space of `sp` every 5 letters, and a blank of `gw` at
       490 (the gutter) */
    const line = (y, gw, sp) => {
      const col = new Uint16Array(1000), chars = [];
      let x = 10, n = 0;
      while (x < 990) {
        if (gw && x >= 490 - gw / 2 && x < 490 + gw / 2) { chars.push({ ch: ' ', p: 1, x0: x, x1: x + 1 }); x = 490 + gw / 2; continue; }
        for (let u = x; u < Math.min(1000, x + 12); u++) col[u] = 5;
        chars.push({ ch: String.fromCharCode(97 + (n % 26)), p: 0.9, x0: x, x1: x + 12 });
        x += 15; n++;
        if (n % 5 === 0) { chars.push({ ch: ' ', p: 1, x0: x, x1: x + 1 }); x += sp; }
      }
      return { cand: { engine: 'paddle', chars, text: chars.map((c) => c.ch).join(''), W: 1000, ink: { col, top: 10, base: 40, pieces: [] }, score: 0.9 }, quad: [[0, y], [1000, y], [1000, y + H], [0, y + H]] };
    };
    const merged = [0, 1, 2, 3].map((i) => line(i * 50, 40, 8));
    const river = [0, 1, 2].map((i) => line(i * 50, 30, 26));
    const out = (items) => I.splitAtGutters(items).map((it) => [Math.round(it.quad[0][0]), Math.round(it.quad[1][0]), it.cand.text.split(' ')[0].length ? it.cand.text.length : 0]);
    return { merged: out(merged), river: out(river).length, one: out([line(0, 40, 8)]).length };
  });
  h.assert.equal(r.merged.length, 8, 'four lines, each cut in two: ' + JSON.stringify(r.merged));
  h.assert(r.merged.every((m, i) => i % 2 ? m[0] > 490 : m[1] < 490), 'left part ends before the gutter, right part starts after it: ' + JSON.stringify(r.merged));
  h.assert.equal(r.river, 3, 'spaces as wide as the rest of the line are a river, not a gutter');
  h.assert.equal(r.one, 1, 'one line alone is not a gutter');
};

cases['the shared reader writes only the picked languages\' letters; digits read as letters inside numbers come back'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, test = (langs, s) => Array.from(s).filter((c) => I.allowedChars(langs)(c)).join('');
    /* argmax with a mask: the best class (2, a Chinese character) is skipped for the next allowed one */
    const dict = ['a', '空', 'b'], data = new Float32Array([0.05, 0.1, 0.6, 0.2, 0.05]);
    const m = I.allowMask(dict, ['eng']);
    const fix = (s) => I.fixDigits(Array.from(s).map((ch) => ({ ch }))).map((c) => c.ch).join('');
    return {
      eng: test(['eng'], 'aZé★—€空品歌ŠÍáß9?'), names: test(['eng'], 'Sánchez López São Kraków Søren'), sci: test(['eng'], 'CO₂ 10⁻⁶ α = 0.05 Δπμ'), zhSci: test(['chi_sim'], 'α₂'), fra: test(['fra'], 'çÇœÉ空'), zh: test(['chi_sim'], '空品é'), ell: test(['ell', 'eng'], 'αβZ'),
      mask: Array.from(m), pick: I.argmaxRows(data, 1, 5, 0, m).idx[0], free: I.argmaxRows(data, 1, 5, 0).idx[0],
      digits: ['Mixed Up (199o) on', 'the \'8os, on', 'in 1984.', '10l of', 'Io and lo', '19l4', '4oo pages'].map(fix),
      keep: ['O2 levels', 'ozone O3', 'cell O12', 'O123', '1o andar', '2o14'].map(fix),
      /* another language's letter (á) only when the reader is sure of it: at 0.95 it is written, at 0.6 the next allowed
         letter (a) is */
      sure: (() => { const dd = ['a', 'á'], mm = I.allowMask(dd, ['eng']); const pick = (p) => I.argmaxRows(new Float32Array([0.02, 0.98 - p, p, 0]), 1, 4, 0, mm).idx[0];
        return { mask: Array.from(mm), hi: pick(0.95), lo: pick(0.6) }; })(),
      /* a step where the mask took away a letter the reader was sure of (空 at 0.8) leaves a blank; the next letter
         carries that doubt, so the line's score falls instead of the letter vanishing unnoticed */
      lost: (() => { const d = new Float32Array([0.1, 0.05, 0.8, 0.05, 0, 0.9, 0.05, 0, 0.05, 0, 0.05, 0.9, 0, 0.05, 0]); const a = I.argmaxRows(d, 3, 5, 0, m); return I.ctcDecode(a.idx, a.prob, dict).chars.map((c) => [c.ch, Math.round(c.p * 100)]); })()
    };
  });
  h.assert.equal(r.eng, 'aZé★—€Íáß9?', 'English: ' + r.eng);
  h.assert.equal(r.names, 'Sánchez López São Kraków Søren', 'Latin-1 letters in names: ' + r.names);
  h.assert.equal(r.sci, 'CO₂ 10⁻⁶ α = 0.05 Δπμ', 'Greek letters and super/subscripts: ' + r.sci);
  h.assert.equal(r.zhSci, 'α₂', 'Chinese pages keep them too: ' + r.zhSci);
  h.assert.equal(JSON.stringify(r.keep), JSON.stringify(['O2 levels', 'ozone O3', 'cell O12', 'O123', '1o andar', '2014']), 'formulas, cells and ordinals: ' + JSON.stringify(r.keep));
  h.assert.equal(JSON.stringify(r.lost), JSON.stringify([['a', 20]]), 'a masked-out letter lowers the next letter: ' + JSON.stringify(r.lost));
  h.assert.equal(JSON.stringify(r.sure), JSON.stringify({ mask: [1, 1, 2, 1], hi: 2, lo: 1 }), 'other languages\' letters only when sure: ' + JSON.stringify(r.sure));
  h.assert.equal(r.fra, 'çÇœÉ', 'French: ' + r.fra);
  h.assert.equal(r.zh, '空品é', 'Chinese keeps its characters: ' + r.zh);
  h.assert.equal(r.ell, 'αβZ', 'Greek: ' + r.ell);
  h.assert.equal(JSON.stringify(r.mask), '[1,1,0,1,1]', 'mask: blank, a, not 空, b, space');
  h.assert.equal(r.free, 2, 'without a mask the Chinese character wins');
  h.assert.equal(r.pick, 3, 'with it the next allowed class does');
  h.assert.equal(JSON.stringify(r.digits), JSON.stringify(['Mixed Up (1990) on', 'the \'80s, on', 'in 1984.', '10l of', 'Io and lo', '1914', '4oo pages']), 'digits: ' + JSON.stringify(r.digits));
};

cases['spaces: none before a line\'s last letter or hyphen; one after punctuation before a word, on the right side of a quote'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals;
    /* letters 8 wide; `gaps` gives the blank after each letter (0 = 2 px, the usual gap inside a word) */
    const make = (s, gaps) => {
      const col = new Uint16Array(400), chars = [];
      let x = 4;
      Array.from(s).forEach((ch, i) => { for (let u = x; u < x + 8; u++) col[u] = 5; chars.push({ ch, p: 1, x0: x, x1: x + 8 }); x += 8 + (gaps[i] || 2); });
      return { chars, col };
    };
    const run = (s, gaps, o) => { const m = make(s, gaps); return I.addSpaces(m.chars, m.col, 9, 11, o).map((c) => c.ch).join(''); };
    return {
      /* "still": a blank of 10 before the last letter (the reader places it late) */
      end: run('still', { 3: 10 }, { endRun: 14 }), endOld: run('still', { 3: 10 }, {}), endWide: run('stilla', { 4: 16 }, { endRun: 14 }),
      hyphen: run('self-', { 3: 12 }, { endRun: 14 }),
      q: run('You?A', { 3: 4 }, { punct: true }), qOff: run('You?A', { 3: 4 }, {}),
      open: run("more,'right", { 4: 7, 5: 3 }, { punct: true }), close: run('wear,"he', { 4: 2, 5: 6 }, { punct: true }),
      stop: run('end.The', { 3: 3 }, { punct: true }), abbr: run('A.I.F.', { 1: 3, 3: 3 }, { punct: true }), num: run('1,250', { 1: 3 }, { punct: true }),
      /* letters 2 px apart (no real blank): links, chemical names, code and maths keep their punctuation tight */
      tight: ['youtube.com/watch?v=abc', 'N,N-dimethyl', 'f(a,b)', 'java.util.List', "Inc.'s"].map((s) => run(s, {}, { punct: true })),
      /* even with a wide blank after the ? of a link */
      url: run('watch?v=abc', { 5: 6 }, { punct: true })
    };
  });
  h.assert.equal(r.end, 'still', 'last letter: ' + r.end);
  h.assert.equal(r.endOld, 'stil l', 'without the end bar the old reading came back: ' + r.endOld);
  h.assert.equal(r.endWide, 'still a', 'a full space before the last letter is kept: ' + r.endWide);
  h.assert.equal(r.hyphen, 'self-', 'hyphen at the line end: ' + r.hyphen);
  h.assert.equal(r.q, 'You? A', 'after a question mark: ' + r.q);
  h.assert.equal(r.qOff, 'You?A', 'only where the language writes spaces after punctuation');
  h.assert.equal(r.open, "more, 'right", 'opening quote: ' + r.open);
  h.assert.equal(r.close, 'wear," he', 'closing quote: ' + r.close);
  h.assert.equal(r.stop, 'end. The', 'full stop after a word: ' + r.stop);
  h.assert.equal(r.abbr, 'A.I.F.', 'initials stay together: ' + r.abbr);
  h.assert.equal(r.num, '1,250', 'digits stay together: ' + r.num);
  h.assert.equal(JSON.stringify(r.tight), JSON.stringify(['youtube.com/watch?v=abc', 'N,N-dimethyl', 'f(a,b)', 'java.util.List', "Inc.'s"]), 'no space without a blank: ' + JSON.stringify(r.tight));
  h.assert.equal(r.url, 'watch?v=abc', 'no space inside a link: ' + r.url);
};

cases['a newspaper page on the real reader: header, headline, caption, then each column and the boxed sidebar'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const id of ['en-news3', 'en-news2']) {
      const img = new Image(); img.src = '../../tests/fixtures/ocr-bench/' + id + (id === 'en-news2' ? '.jpg' : '.png'); await img.decode();
      out[id] = (await LE.ocrPaddle.recognize(img, { langs: ['eng'], tier: 'small' })).text;
    }
    return out;
  });
  const order = (text, marks) => marks.map((m) => text.indexOf(m));
  const a = order(r['en-news3'], ['The Harbour Courier', 'Night ferry returns', 'The restored ferry', 'The night ferry between', 'The council bought', 'Crews will run', 'Not everyone is pleased', 'The captain, Owen', 'FERRY TIMES']);
  h.assert(a.every((v, i) => v >= 0 && (!i || v > a[i - 1])), 'three columns in order: ' + JSON.stringify(a));
  const b = order(r['en-news2'], ['Letters to the editor', 'The night ferry between', 'Crews will run', 'The captain, Owen', 'The council bought', 'Not everyone is pleased', 'Letters may be shortened']);
  h.assert(b.every((v, i) => v >= 0 && (!i || v > b[i - 1])), 'two columns in order: ' + JSON.stringify(b));
  h.assert(/1990s," said/.test(r['en-news3']) && /'80s," said/.test(r['en-news3']), 'decades and the quotes after them');
};

cases['route table: the language picks the reader'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const R = LE.ocrPaddle.route, s = (x) => ({ engine: x.engine, det: x.det, rec: x.rec, tess: x.tess, primary: x.primary, rtl: x.rtl, groups: x.groups.map((g) => [g.rec, g.below, g.always]) });
    return {
      eng: s(R(['eng'], 'small')), spa: s(R('spa', 'small')), fraAra: s(R(['fra', 'ara'], 'small')), hin: s(R(['hin'], 'small')),
      kor: s(R(['kor'], 'small')), jpn: s(R(['jpn'], 'medium')), araMed: s(R(['ara'], 'medium')), ben: s(R(['ben'], 'small')),
      fast: s(R(['eng'], 'fast')), engHin: s(R('eng+hin', 'small')), four: R(['eng', 'fra', 'deu', 'spa']).langs.length, unknown: s(R(['xyz'], 'small')),
      rev: LE.ocrPaddle._internals.reverseRtl('\u0645\u0631\u062d\u0628\u0627 123'), script: [LE.ocrPaddle._internals.scriptOf('Hello'), LE.ocrPaddle._internals.scriptOf('\u3053\u3093\u306b\u3061\u306f\u4e16\u754c'), LE.ocrPaddle._internals.scriptOf('\u0645\u0631\u062d\u0628\u0627')],
      files: LE.ocrPaddle.files(['eng'], 'small').map((f) => f.id), bytes: LE.ocrPaddle.files(['eng'], 'small').reduce((a, f) => a + f.bytes, 0)
    };
  });
  h.assert.equal(JSON.stringify(r.eng), JSON.stringify({ engine: 'paddle', det: 'ppocr6-small-det', rec: ['ppocr6-small-rec'], tess: ['eng'], primary: 'ppocr6-small-rec', rtl: false, groups: [['ppocr6-small-rec', 0.5, false]] }));
  h.assert.equal(r.spa.primary, 'ppocr6-small-rec', 'Spanish shares the v6 reader');
  h.assert.equal(JSON.stringify(r.fraAra.rec), JSON.stringify(['ppocr6-small-rec', 'ppocr5-arabic-rec']), 'French + Arabic: ' + JSON.stringify(r.fraAra));
  h.assert(r.fraAra.engine === 'hybrid' && r.fraAra.primary === 'ppocr6-small-rec' && r.fraAra.det === 'ppocr6-small-det' && r.fraAra.rtl, 'French + Arabic route');
  /* benchmark B: every Hindi line is also read by the classic reader, whose reading wins (tessFirst) */
  h.assert.equal(JSON.stringify(r.hin.groups), JSON.stringify([['ppocr5-devanagari-rec', null, true]]), 'Hindi: ' + JSON.stringify(r.hin));
  h.assert.equal(r.hin.engine, 'hybrid', 'Hindi is a hybrid route');
  h.assert.equal(r.kor.primary, 'ppocr5-korean-rec');
  h.assert.equal(JSON.stringify(r.kor.groups), JSON.stringify([['ppocr5-korean-rec', null, false]]), 'Korean has no hybrid');
  h.assert(r.jpn.det === 'ppocr6-medium-det' && r.jpn.primary === 'ppocr6-medium-rec' && r.jpn.groups[0][1] === null, 'Japanese, high accuracy: ' + JSON.stringify(r.jpn));
  h.assert(r.araMed.det === 'ppocr6-medium-det' && r.araMed.primary === 'ppocr5-arabic-rec' && r.araMed.engine === 'hybrid' && r.araMed.groups[0][2] === true, 'Arabic, high accuracy: ' + JSON.stringify(r.araMed));
  h.assert(r.ben.primary === null && r.ben.engine === 'hybrid' && r.ben.det === 'ppocr6-small-det' && r.ben.tess[0] === 'ben', 'Bengali: line finder + classic reader: ' + JSON.stringify(r.ben));
  h.assert(r.fast.engine === 'tesseract' && r.fast.det === null, 'fast tier is the classic reader');
  h.assert(r.engHin.primary === 'ppocr6-small-rec' && r.engHin.rec.includes('ppocr5-devanagari-rec'), 'English + Hindi');
  h.assert.equal(r.four, 3, 'at most three languages');
  h.assert(r.unknown.primary === null && r.unknown.engine === 'hybrid', 'a language without a reader goes to the classic reader per line');
  h.assert.equal(r.rev, ' 123\u0627\u0628\u062d\u0631\u0645', 'visual order to reading order (PaddleOCR pred_reverse: letters reversed, the digit run kept whole)');
  h.assert.equal(JSON.stringify(r.script), JSON.stringify(['Latin', 'Japanese', 'Arabic']));
  h.assert.equal(JSON.stringify(r.files), JSON.stringify(['ppocr6-small-det', 'ppocr6-small-rec', 'ppocr6-small-rec-dict']));
  h.assert(r.bytes > 30e6 && r.bytes < 32e6, 'standard tier about 31 MB: ' + r.bytes);
};

cases['nothing is fetched or stored before the person starts; plan() only looks'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  await page.waitForTimeout(300);
  h.assert.equal((await engineRequests(page)).length, 0, 'fetched before start: ' + (await engineRequests(page)).join(', '));
  h.assert.equal(await page.evaluate(() => LE.ocrPaddle.isLoaded()), null);
  const p = await page.evaluate(() => LE.ocrPaddle.plan({ langs: ['fra', 'ara'], tier: 'small' }));
  h.assert.equal(p.engine, 'hybrid');
  h.assert.equal(JSON.stringify(p.files.map((f) => f.id)), JSON.stringify(['ppocr6-small-det', 'ppocr6-small-rec', 'ppocr6-small-rec-dict', 'ppocr5-arabic-rec', 'ppocr5-arabic-rec-dict', 'ai-engine']));
  h.assert(p.files.every((f) => f.cached === false) && p.notCached === p.bytes && p.bytes > 40e6, 'plan sizes: ' + JSON.stringify(p));
  const m = await page.evaluate(() => LE.ocrPaddle.plan({ langs: ['eng'], tier: 'medium', webgpu: true }));
  h.assert(m.bytes > 139e6 && m.bytes < 170e6, 'high accuracy about 139 MB + engine: ' + m.bytes);
  h.assert.equal((await engineRequests(page)).length, 0, 'plan() fetched something');
  h.assert.equal(await page.evaluate(() => caches.has('le-models-v1')), false, 'plan() created the model cache');
  h.assert.noErrors(page);
};

cases['a real scan: the standard reader finds the words, in reading order, with boxes on the page'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  const foreign = [];
  page.on('request', (rq) => { const u = new URL(rq.url()); if (u.origin !== new URL(base).origin) foreign.push(u.host); });
  await renderScan(h, page, [1, 2]);
  const r = await page.evaluate(async () => {
    const out = [], stages = [];
    for (const c of window.__pages) {
      const res = await LE.ocrPaddle.recognize(c, { langs: ['eng'], tier: 'small', onProgress: (p) => stages.push(p.stage) });
      const inPage = res.words.every((w) => w.bbox.x0 >= -2 && w.bbox.y0 >= -2 && w.bbox.x1 <= c.width + 2 && w.bbox.y1 <= c.height + 2 && w.quad.length === 4 && w.chars && w.chars.length);
      out.push({ text: res.text, engine: res.engine, tier: res.tier, blocks: res.blocks.length, lines: res.lines.length, words: res.words.length, conf: res.confidence, inPage,
        width: res.width, w: c.width, lineKeys: Object.keys(res.lines[0]).sort().join(','), lineIdx: res.words.every((w) => res.lines[w.line].words.includes(w)),
        order: res.lines.map((l) => Math.round(l.bbox.y0)), wordShape: Object.keys(res.words[0]).sort().join(','), angle: res.lines.map((l) => +l.angle.toFixed(1)) });
    }
    return { out, stages: Array.from(new Set(stages)), loaded: LE.ocrPaddle.isLoaded() };
  });
  const all = r.out.map((o) => o.text).join('\n');
  ['Invoice', '4471', 'anna.berg@example.com', 'Northwind', 'Leeds', '88213', 'Delivery note', '1,250.00'].forEach((w) => h.assert(all.indexOf(w) >= 0, 'the reader missed "' + w + '"'));
  r.out.forEach((o, i) => {
    h.assert(o.engine === 'paddle' && o.tier === 'small', 'engine ' + o.engine);
    h.assert(o.words >= 25 && o.conf > 90, 'page ' + (i + 1) + ': words ' + o.words + ', confidence ' + o.conf);
    h.assert(o.inPage, 'page ' + (i + 1) + ': a word box is off the page or has no quad/letters');
    h.assert.equal(o.width, o.w, 'source pixels');
    h.assert(o.lineIdx, 'words[].line points at its line');
    h.assert(/angle/.test(o.lineKeys) && /quad/.test(o.lineKeys) && /dir/.test(o.lineKeys) && /script/.test(o.lineKeys) && /engine/.test(o.lineKeys) && /baseline/.test(o.lineKeys), 'line fields: ' + o.lineKeys);
    h.assert(/base/.test(o.wordShape) && /bbox/.test(o.wordShape) && /confidence/.test(o.wordShape) && /size/.test(o.wordShape), 'word fields: ' + o.wordShape);
    h.assert(o.order.every((y, k) => !k || y >= o.order[k - 1] - 5), 'lines not top to bottom: ' + o.order);
  });
  h.assert(r.out[1].angle.every((a) => a > 0.3 && a < 3), 'the second page is scanned at a slight tilt: ' + r.out[1].angle);
  h.assert(r.stages.includes('find') && r.stages.includes('read'), 'progress stages: ' + r.stages);
  h.assert(Array.isArray(r.loaded) && r.loaded.includes('ppocr6-small-det'), 'worker holds the sessions');
  /* only the pinned Hugging Face source was tried (and blocked here); nothing else left this site */
  h.assert(foreign.every((x) => x === 'huggingface.co'), 'requests to other hosts went out: ' + foreign.join(', '));
  /* the classic reader lent for line reads: a language with no standard reader reads every found line through it */
  const t = await page.evaluate(async () => {
    const calls = [];
    const res = await LE.ocrPaddle.recognize(window.__pages[0], { langs: ['ben'], tier: 'small', lineReader: async (c, o) => { calls.push([o.lang, o.psm, c.height]); return { text: 'line' + calls.length, confidence: 88, words: [{ text: 'line' + calls.length, bbox: { x0: 12, y0: 12, x1: c.width - 12, y1: c.height - 12 }, confidence: 88 }] }; } });
    return { calls, engine: res.engine, lines: res.lines.map((l) => [l.text, l.engine]), w: res.words[0] && res.words[0].bbox };
  });
  h.assert(t.calls.length >= 6 && t.calls.every((c) => c[0] === 'ben' && c[1] === '7' && c[2] === 64 + 24), 'line reads: ' + JSON.stringify(t.calls));
  h.assert(t.engine === 'tesseract' && t.lines.every((l) => l[1] === 'tesseract'), 'engine: ' + t.engine);
  h.assert(t.w && t.w.x1 - t.w.x0 > 200, 'line read word box mapped back to the page: ' + JSON.stringify(t.w));
  /* a weak standard reading is re-read and the better score wins (English, under 0.5) */
  const hy = await page.evaluate(async () => {
    const calls = [];
    const c = window.__pages[0], small = document.createElement('canvas'); small.width = 300; small.height = Math.round(300 * c.height / c.width);
    small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);   /* tiny print: the standard reader is unsure on some lines */
    /* every standard reading scored under the Latin threshold (0.5): each line is read again and the higher score wins */
    const cal = LE.ocrPaddle.CAL.paddle, a0 = cal.a;
    cal.a = 0.45;
    let res;
    try { res = await LE.ocrPaddle.recognize(small, { langs: ['eng'], tier: 'small', lineReader: async () => { calls.push(1); return { text: 'better', confidence: 99, words: [] }; } }); } finally { cal.a = a0; }
    return { calls: calls.length, lines: res.lines.length, engines: res.lines.map((l) => l.engine), engine: res.engine };
  });
  h.assert(hy.calls > 0 && hy.calls >= hy.lines, 'every weak line went to the classic reader: ' + JSON.stringify(hy));
  h.assert(hy.engines.includes('tesseract') && (hy.engine === 'hybrid' || hy.engine === 'tesseract'), 'weak lines re-read: ' + JSON.stringify(hy));
  h.assert.noErrors(page, [/ERR_FAILED/]);   /* the blocked Hugging Face request */
};

cases['cancel stops the reader and frees the worker; the next read starts again'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  await renderScan(h, page, [1]);
  const r = await page.evaluate(async () => {
    const ctl = new AbortController();
    let err = null, stage = null;
    const p = LE.ocrPaddle.recognize(window.__pages[0], { langs: ['eng'], signal: ctl.signal, onProgress: (x) => { if (x.stage === 'find' && !stage) { stage = x.stage; ctl.abort(); } } });
    try { await p; } catch (e) { err = e.name; }
    const after = LE.ocrPaddle.isLoaded();
    const again = await LE.ocrPaddle.recognize(window.__pages[0], { langs: ['eng'] });
    const pre = new AbortController(); pre.abort();
    let preErr = null;
    try { await LE.ocrPaddle.recognize(window.__pages[0], { signal: pre.signal }); } catch (e) { preErr = e.name; }
    LE.ocrPaddle.unload();
    return { err, stage, after, again: again.text.indexOf('Invoice') >= 0, preErr, unloaded: LE.ocrPaddle.isLoaded() };
  });
  h.assert.equal(r.stage, 'find');
  h.assert.equal(r.err, 'AbortError', 'cancel did not stop the read');
  h.assert.equal(r.after, null, 'the worker is still alive after cancel');
  h.assert(r.again, 'the next read after a cancel failed');
  h.assert.equal(r.preErr, 'AbortError');
  h.assert.equal(r.unloaded, null);
  h.assert.noErrors(page, [/ERR_FAILED/]);
};

/* Review fixes (R1, R3, R5, R6, R7) */
const BENCH = (n) => fs.readFileSync(path.join(ROOT, 'tests/fixtures/ocr-bench', n)).toString('base64');
async function benchCanvas(page, name) {
  const mime = /\.jpg$/.test(name) ? 'image/jpeg' : 'image/png';
  await page.evaluate(async ({ b64, mime }) => {
    const img = new Image(); img.src = 'data:' + mime + ';base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
    window.__bench = c;
  }, { b64: BENCH(name), mime });
}

cases['route flags do not depend on the order of the picks'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const R = LE.ocrPaddle.route, s = (rt) => ({ engine: rt.engine, cjk: rt.cjk, groups: rt.groups.map((g) => [g.rec, g.always, g.tessFirst, g.join, g.rtl, g.cjk, g.cjkAll].join()).sort() });
    return { hm: s(R(['hin', 'mar'], 'small')), mh: s(R(['mar', 'hin'], 'small')), af: s(R(['ara', 'fas'], 'small')), fa: s(R(['fas', 'ara'], 'small')),
      ej: s(R(['eng', 'jpn'], 'small')), je: s(R(['jpn', 'eng'], 'small')), jo: s(R(['jpn'], 'small')),
      er: R(['eng', 'rus'], 'small').groups.map((g) => [g.rec, g.tess.join('+')]) };
  });
  h.assert.equal(JSON.stringify(r.hm), JSON.stringify(r.mh), 'Hindi + Marathi in either order: ' + JSON.stringify([r.hm, r.mh]));
  h.assert(r.mh.engine === 'hybrid' && /,true,true,/.test(r.mh.groups[0]), 'Marathi + Hindi keeps the Hindi classic reading: ' + JSON.stringify(r.mh));
  h.assert.equal(JSON.stringify(r.af), JSON.stringify(r.fa), 'Arabic + Persian in either order');
  h.assert.equal(JSON.stringify(r.ej), JSON.stringify(r.je), 'English + Japanese in either order');
  h.assert(r.ej.cjk === true, 'English + Japanese finds vertical columns');
  h.assert(/true,false$/.test(r.ej.groups[0]) && /true,true$/.test(r.jo.groups[0]), 'mixed group: spaces decided line by line: ' + JSON.stringify([r.ej, r.jo]));
  h.assert.equal(JSON.stringify(r.er), JSON.stringify([['ppocr6-small-rec', 'eng'], [null, 'rus+eng']]), 'Russian line reads also know English: ' + JSON.stringify(r.er));
};

cases['a group with no standard reader: its classic reading wins on letters the standard reader cannot write'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const I = LE.ocrPaddle._internals, lat = { script: 'Latin', rec: 'x' }, rus = { script: 'Cyrillic', rec: null };
    const P = (text, cal) => ({ engine: 'paddle', text, cal, group: lat });
    const T = (text, cal, first) => { const t = { engine: 'tesseract', text, cal, group: rus }; t.owns = I.ownsLine(t, first, null); return t; };
    const p1 = P('MOCKBA TEATP', 0.99), p2 = P(', .', 0.99);
    return { homo: I.pick([p1, T('МОСКВА ТЕАТР', 0.85, p1)]).engine, punct: I.pick([p2, T('привет мир', 0.8, p2)]).engine };
  });
  h.assert.equal(r.homo, 'tesseract', 'a Latin look-alike reading of a Russian line loses');
  h.assert.equal(r.punct, 'tesseract', 'a standard reading with no letters loses');
};

cases['English + Russian on the real reader: Russian lines keep their Cyrillic reading'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 400;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; x.font = '40px Arial';
    x.fillText('The quick brown fox jumps over', 40, 70);
    x.fillText('МОСКВА ТЕАТР КАФЕ МЕТРО ВОКЗАЛ', 40, 160);
    x.fillText('привет как дела сегодня', 40, 250);
    x.fillText('спасибо до свидания друг', 40, 340);
    const calls = [];
    const res = await LE.ocrPaddle.recognize(c, { langs: ['eng', 'rus'], tier: 'small', lineReader: async (cv, o) => {
      calls.push(o.lang);
      /* a stand-in classic reader: English for the first line, Russian for the others */
      return calls.length === 1 ? { text: 'The quick brown fox jumps over', confidence: 80, words: [] } : { text: 'РУССКИЙ ТЕКСТ', confidence: 85, words: [] };
    } });
    return { calls, lines: res.lines.map((l) => [l.text, l.engine]) };
  });
  h.assert(r.calls.length >= 4 && r.calls.every((l) => l === 'rus+eng'), 'every line read by the classic reader with both languages: ' + JSON.stringify(r.calls));
  const cyr = r.lines.filter((l) => /[Ѐ-ӿ]/.test(l[0]));
  h.assert(cyr.length >= 3 && cyr.every((l) => l[1] === 'tesseract'), 'Russian lines: ' + JSON.stringify(r.lines));
  h.assert(r.lines.some((l) => /quick/.test(l[0]) && l[1] === 'paddle'), 'the English line keeps the standard reading: ' + JSON.stringify(r.lines));
};

cases['English + Japanese: Japanese lines get no added spaces'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  await benchCanvas(page, 'ja-clean.png');
  const r = await page.evaluate(async () => {
    const a = await LE.ocrPaddle.recognize(window.__bench, { langs: ['jpn'], tier: 'small' });
    const b = await LE.ocrPaddle.recognize(window.__bench, { langs: ['eng', 'jpn'], tier: 'small' });
    return { a: a.text, b: b.text };
  });
  h.assert.equal(r.b, r.a, 'English + Japanese reads Japanese as Japanese alone does');
};

cases['block boxes are in source pixels on a tilted scan'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  await benchCanvas(page, 'en-skew7.png');
  const bad = await page.evaluate(async () => {
    const res = await LE.ocrPaddle.recognize(window.__bench, { langs: ['eng'], tier: 'small' }), out = [];
    res.blocks.forEach((b, bi) => b.lines.forEach((li) => { const l = res.lines[li].bbox; if (l.x0 < b.bbox.x0 - 1 || l.y0 < b.bbox.y0 - 1 || l.x1 > b.bbox.x1 + 1 || l.y1 > b.bbox.y1 + 1) out.push([bi, b.bbox, l]); }));
    return out;
  });
  h.assert.equal(bad.length, 0, 'a line lies outside its block: ' + JSON.stringify(bad[0]));
};

cases['the idle release: armed after a failed read, stopped while a read runs'] = async ({ browser, base, h }) => {
  if (!haveModels(['ppocr6-small-det', 'ppocr6-small-rec'])) return skip('PP-OCRv6 small files are not in assets/models/ocr/paddle/');
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const I = LE.ocrPaddle._internals, c = document.createElement('canvas'); c.width = 600; c.height = 120;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 120); x.fillStyle = '#000'; x.font = '40px Arial'; x.fillText('Hello there', 20, 70);
    await LE.ocrPaddle.recognize(c, { langs: ['eng'], tier: 'small' });
    const afterOk = I.idleArmed();
    let during = null;
    await LE.ocrPaddle.recognize(c, { langs: ['eng'], tier: 'small', onProgress: (p) => { if (p.stage === 'find' && during === null) during = I.idleArmed(); } });
    const bad = document.createElement('canvas'); bad.width = 0; bad.height = 0;
    let code = null;
    try { await LE.ocrPaddle.recognize(bad, { langs: ['eng'], tier: 'small' }); } catch (e) { code = e.code || e.message; }
    return { afterOk, during, code, afterFail: I.idleArmed(), loaded: !!LE.ocrPaddle.isLoaded() };
  });
  h.assert(r.afterOk, 'armed after a read');
  h.assert.equal(r.during, false, 'not armed while a read runs');
  h.assert(r.code, 'the empty canvas fails');
  h.assert(r.afterFail && r.loaded, 'armed after a failed read: ' + JSON.stringify(r));
};

cases['the download question counts the classic data and the engine, and fails closed'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const asked = [];
    window.LE.downloads = { request: async (o) => { asked.push({ id: o.id, bytes: o.bytes }); return { ok: false, why: 'ask' }; } };
    const files = LE.ocrPaddle.files(['hin'], 'small').reduce((a, f) => a + f.bytes, 0);
    let e1 = null; try { await LE.ocrPaddle.load({ langs: ['hin'], tier: 'small', extraBytes: 5e6 }); } catch (e) { e1 = e.code; }
    window.LE.downloads = { request: async () => { throw new Error('sheet broke'); } };
    let e2 = null; try { await LE.ocrPaddle.load({ langs: ['eng'], tier: 'small' }); } catch (e) { e2 = e.code; }
    delete window.LE.downloads;
    let e3 = null; try { await LE.ocrPaddle.load({ langs: ['eng'], tier: 'medium' }); } catch (e) { e3 = e.code; }
    return { asked, files, e1, e2, e3, cache: (await caches.has('le-models-v1')) ? (await (await caches.open('le-models-v1')).keys()).length : 0 };
  });
  h.assert.equal(r.e1, 'needs-download');
  h.assert.equal(r.asked[0].id, 'ocr-small-hin', 'the question id names the tier and languages');
  h.assert(r.asked[0].bytes >= r.files + 5e6 + 11210254 - 1, 'models + engine + classic data: ' + JSON.stringify(r));
  h.assert.equal(r.e2, 'needs-download', 'a failing question downloads nothing');
  h.assert.equal(r.e3, 'needs-download', 'no download manager: High accuracy (over 60 MB) is asked, not fetched');
  h.assert.equal(r.cache, 0, 'nothing was stored');
};

module.exports = cases;
