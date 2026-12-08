'use strict';
/* Background removal for agents on the command line and MCP: `justedit cutout`, image.cutout and text.behind
   without a mask (the engine runs the studio's own remover), the cut-out report, the fix loop (an issue's ready
   operation, replayed through --ops), cut-out edits in a file (cutout.shape / brush / clean in the engine) and the
   mask kept in the saved file. The model cases skip when the cut-out model files are not on disk. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const PHOTO = path.join(ROOT, 'assets', 'img', 'home', 'people-08.webp');
const MODELS = ['u2netp.onnx', 'u2net_human_seg-int8.onnx'].map((f) => path.join(ROOT, 'assets', 'models', f));
const cases = {};

function workdir(tag) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'le-cut-' + tag + '-'));
  fs.mkdirSync(path.join(d, 'tmp'));
  fs.copyFileSync(PHOTO, path.join(d, 'person.webp'));
  return d;
}
function run(args, cwd, timeout) {
  const env = Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), LE_NO_OPEN: '1', LE_RUNTIME_DIR: path.join(cwd, 'tmp', 'run') }, require('./lib/procs').tempEnv(path.join(cwd, 'tmp')));
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, [BIN].concat(args, ['--json']), { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [], err = [];
    c.stdout.on('data', (d) => out.push(d)); c.stderr.on('data', (d) => err.push(d));
    const timer = setTimeout(() => { c.kill('SIGKILL'); reject(new Error('justedit ' + args.join(' ') + ' timed out')); }, timeout || 180000);
    c.on('close', (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(out).toString('utf8');
      let json = null; try { json = JSON.parse(stdout); } catch (e) { /* not JSON */ }
      resolve({ code, stdout, stderr: Buffer.concat(err).toString('utf8'), json });
    });
  });
}
function haveModels() {
  const gone = MODELS.filter((f) => !fs.existsSync(f));
  if (gone.length) { console.log('skip: cut-out model files not on disk: ' + gone.map((f) => path.basename(f)).join(', ')); return false; }
  return true;
}
/* Share of fully see-through and fully kept pixels in a PNG, read in a page (no image library in Node here). */
async function alphaShare(browser, file) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  try {
    return await pg.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob(), { premultiplyAlpha: 'none' });
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let clear = 0, solid = 0;
      for (let i = 3; i < d.length; i += 4) { if (d[i] === 0) clear++; else if (d[i] === 255) solid++; }
      return { clear: clear / (d.length / 4), solid: solid / (d.length / 4), w: c.width, h: c.height };
    }, fs.readFileSync(file).toString('base64'));
  } finally { await ctx.close(); }
}

cases['cutout writes a see-through PNG with a report, and an issue\'s operation replays through --ops'] = async ({ browser, h }) => {
  if (!haveModels()) return;
  const dir = workdir('cmd');
  let r = await run(['cutout', 'person.webp', '-o', 'cut'], dir);
  h.assert(r.code === 0 && r.json && r.json.ok, r.stdout + r.stderr);
  const f = r.json.files[0];
  h.assert(/person\.png$/.test(f.file) && fs.existsSync(f.file), 'a PNG under its own name: ' + f.file);
  const c = f.cutout;
  h.assert(c && c.model === 'u2netp' && c.coverage > 0.15 && c.coverage < 0.8 && /^(good|check|poor|fix)$/.test(c.verdict) && Array.isArray(c.issues) && typeof c.next === 'string', 'the report: ' + JSON.stringify(c).slice(0, 400));
  const a = await alphaShare(browser, f.file);
  h.assert(a.clear > 0.2 && a.solid > 0.15 && a.w === 960, 'see-through background, solid subject: ' + JSON.stringify(a));
  /* plain model names, the people model, and its issue's ready operation run again */
  r = await run(['cutout', 'person.webp', '-o', 'cut', '--model', 'people', '--overwrite'], dir);
  h.assert(r.code === 0 && r.json.files[0].cutout.model === 'u2net_human_seg-int8', r.stdout.slice(0, 400));
  const first = r.json.files[0].cutout;
  const fix = first.issues.map((q) => q.op).filter(Boolean)[0];
  if (fix) {
    fs.writeFileSync(path.join(dir, 'fix.json'), JSON.stringify([fix]));
    r = await run(['cutout', 'person.webp', '-o', 'cut', '--model', 'people', '--ops', 'fix.json', '--overwrite'], dir);
    h.assert(r.code === 0 && r.json.files[0].cutout.after, 'the verdict is on the final cut-out: ' + r.stdout.slice(0, 400));
    h.assert(r.json.files[0].cutout.issues.length < first.issues.length || r.json.files[0].cutout.verdict === 'good', 'the fix helps: ' + JSON.stringify(first.issues.map((q) => q.issue)) + ' → ' + JSON.stringify(r.json.files[0].cutout));
  }
  /* on a colour, as a JPG: no transparency warning */
  r = await run(['cutout', 'person.webp', '-o', 'jpg', '--background', '#2a9d5c', '--format', 'jpg'], dir);
  h.assert(r.code === 0 && /person\.jpg$/.test(r.json.files[0].file) && !r.json.files[0].warning, r.stdout.slice(0, 300));
  r = await run(['cutout', 'person.webp', '-o', 'jpg2', '--format', 'jpg'], dir);
  h.assert(r.code === 0 && /no transparency/.test(r.json.files[0].warning || ''), 'a JPG without a background warns: ' + r.stdout.slice(0, 300));
  /* wrong input: a clear answer */
  r = await run(['cutout', 'person.webp', '-o', 'x', '--model', 'nope'], dir);
  h.assert(r.code === 1 && /u2netp \(Quick\)/.test(r.stdout), r.stdout.slice(0, 300));
  r = await run(['cutout', 'person.webp', '-o', 'x', '--background', 'green'], dir);
  h.assert(r.code !== 0 && /#FFFFFF/.test(r.stdout + r.stderr), r.stdout + r.stderr);
  /* batch with image.cutout in --ops: PNG by default */
  r = await run(['batch', 'person.webp', '-o', 'b', '--ops', '[{"op":"image.cutout","id":"photo"}]'], dir);
  h.assert(r.code === 0 && /person\.png$/.test(r.json.files[0].file) && r.json.files[0].cutout, r.stdout.slice(0, 300));
};

cases['apply cuts out without a mask, keeps the mask in the file, and edits it with cutout.brush and cutout.clean'] = async ({ h }) => {
  if (!haveModels()) return;
  const dir = workdir('apply');
  const ok = async (args) => { const r = await run(args, dir); h.assert(r.code === 0 && r.json && r.json.ok !== false, args.join(' ') + ': ' + r.stdout.slice(0, 600) + r.stderr); return r.json; };
  await ok(['new', 'd.jedesign.json', '--size', '960x640']);
  await ok(['apply', 'd.jedesign.json', '[{"op":"add","layer":{"id":"p","type":"image","src":"person.webp","x":0,"y":0,"w":960,"h":640}},{"op":"add","layer":{"id":"t","type":"text","text":"SUMMER","size":200,"x":60,"y":120,"w":840}}]']);
  let r = await ok(['apply', 'd.jedesign.json', '[{"op":"image.cutout","id":"p","model":"people"}]']);
  const res = r.results[0];
  h.assert(res.cutout === 'model' && res.model === 'u2net_human_seg-int8' && res.coverage > 0.15 && res.feedback && res.feedback.verdict, JSON.stringify(res).slice(0, 400));
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'd.jedesign.json'), 'utf8'));
  const p = doc.pages[0].layers.find((l) => l.id === 'p');
  h.assert(/^data:image\/png;base64,/.test(p.cutout && p.cutout.src), 'the mask is in the file, not a bare asset id: ' + String(p.cutout && p.cutout.src).slice(0, 80));
  r = await run(['check', 'd.jedesign.json'], dir);
  h.assert(!/missing-image/.test(r.stdout), 'the mask is found on the next open: ' + r.stdout.slice(0, 300));
  r = await ok(['apply', 'd.jedesign.json', '[{"op":"cutout.brush","id":"p","units":"photo","strokes":[{"mode":"erase","size":0.12,"points":[[0.5,0.5]]}]},{"op":"cutout.clean","id":"p"}]']);
  h.assert(r.results[0].ok !== false && r.results[0].kept < res.coverage && r.results[0].kept > res.coverage - 0.05, 'the brush edits the saved mask: ' + res.coverage + ' → ' + r.results[0].kept);
  r = await ok(['apply', 'd.jedesign.json', '[{"op":"cutout.shape","id":"p","units":"photo","points":[[0.1,0.1],[0.4,0.1],[0.4,0.4],[0.1,0.4]],"combine":"add"}]']);
  h.assert(r.results[0].ok !== false && r.results[0].kept > res.coverage, JSON.stringify(r.results[0]).slice(0, 300));
  /* text behind the subject, no mask given */
  r = await ok(['apply', 'd.jedesign.json', '[{"op":"text.behind","id":"t","photo":"p","model":"people"}]']);
  h.assert(r.results[0].cutout === 'model', JSON.stringify(r.results[0]).slice(0, 300));
};

cases['the touch-ups that look at the photo (colour, hints, hair, decontaminate) run in the engine'] = async ({ h }) => {
  if (!haveModels()) return;
  const dir = workdir('pixels');
  const ok = async (args) => { const r = await run(args, dir); h.assert(r.code === 0 && r.json && r.json.ok !== false, args.join(' ') + ': ' + r.stdout.slice(0, 600) + r.stderr); return r.json; };
  const at = (r, i) => (r.results || []).find((x) => x && x.index === i) || {};
  await ok(['new', 'd.ledesign.json', '--size', '960x640']);
  await ok(['apply', 'd.ledesign.json', '[{"op":"add","layer":{"id":"p","type":"image","src":"person.webp","x":0,"y":0,"w":960,"h":640}}]']);
  /* a box run without its own model keeps the batch's model */
  let r = await ok(['apply', 'd.ledesign.json', '[{"op":"image.cutout","id":"p","model":"people"},{"op":"cutout.points","id":"p","box":{"x":60,"y":0,"w":800,"h":640}}]']);
  h.assert(at(r, 1).cutout === 'model' && at(r, 1).model === 'u2net_human_seg-int8', 'the box run uses the people model: ' + JSON.stringify(at(r, 1)).slice(0, 300));
  const kept0 = at(r, 1).coverage;
  r = await ok(['apply', 'd.ledesign.json', '[{"op":"cutout.color","id":"p","at":[5,5],"tolerance":14},{"op":"cutout.points","id":"p","negative":[[470,180]],"radius":40}]']);
  h.assert(/^#[0-9A-F]{6}$/.test(at(r, 0).color), 'cutout.color sampled the photo: ' + JSON.stringify(at(r, 0)).slice(0, 300));
  h.assert(at(r, 1).ok !== false && at(r, 1).kept < kept0, 'the negative hint erased a disc: ' + kept0 + ' → ' + at(r, 1).kept);
  r = await ok(['apply', 'd.ledesign.json', '[{"op":"cutout.refine","id":"p","matte":true,"decontaminate":true}]']);
  h.assert(at(r, 0).ok !== false && at(r, 0).photo === 'decontaminated' && at(r, 0).band > 0, JSON.stringify(at(r, 0)).slice(0, 300));
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'd.ledesign.json'), 'utf8'));
  const p = doc.pages[0].layers.find((l) => l.id === 'p');
  h.assert(p.src !== 'person.webp' && /^data:image\/png;base64,/.test(p.cutout.src), 'the cleaned photo and the mask are in the file: ' + String(p.src).slice(0, 60));
  r = await run(['check', 'd.ledesign.json'], dir);
  h.assert(!/missing-image/.test(r.stdout), r.stdout.slice(0, 300));
  /* the same through `cutout --ops`: one run, the report judges the final cut-out */
  r = await ok(['cutout', 'person.webp', '-o', 'cut', '--model', 'people', '--ops', '[{"op":"cutout.refine","id":"photo","matte":true,"decontaminate":true},{"op":"cutout.clean","id":"photo"}]']);
  h.assert(r.files[0].cutout && r.files[0].cutout.after && r.files[0].cutout.verdict, JSON.stringify(r.files[0].cutout).slice(0, 300));
  h.assert(!/u2net-human for people/.test(r.files[0].cutout.next), 'the advice does not suggest the model that ran: ' + r.files[0].cutout.next);
  /* a reader without the photo's pixels (Node) still refuses, and says where it works */
  const K = require(path.join(ROOT, 'assets', 'js', 'le-cutout-kit.js'));
  let msg = '';
  try { K.fileOp('cutout.color', { id: 'p', type: 'image', src: 'x.png', x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: 10 }, { op: 'cutout.color', id: 'p', at: [1, 1] }, '/ops/0', (c, m) => Object.assign(new Error(m), { code: c })); } catch (e) { msg = e.message; }
  h.assert(/justedit/.test(msg) && /photos_cutout/.test(msg), msg);
};

cases['a missing cut-out model answers model-missing with the command that fetches it, and changes nothing'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.LE_AGENT_HEADLESS = true; window.LE_LOAD_NO_WARM = true; });
  const pg = await ctx.newPage();
  try {
    await pg.goto(base + '/studio/?agent=headless');
    await pg.waitForFunction(() => window.LE && window.LE.design && window.LE.link && window.LE.project && window.LEStudio && window.LEStudio.scene);
    await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'tools', 'le-cli', 'lib', 'page-adapter.js'), 'utf8') });
    const r = await pg.evaluate(async (b64) => {
      await LE.lazy('/assets/js/le-bgremove.js');
      LE.bgRemove.cutout = () => Promise.reject(Object.assign(new Error('not here'), { code: 'download' }));
      const text = JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 960, height: 640, layers: [{ id: 'p', type: 'image', src: 'p.webp', x: 0, y: 0, w: 960, h: 640 }] }] });
      const l = await window.__lecli.load({ text, files: { 'p.webp': b64 } });
      if (!l.ok) return { load: l };
      const a = await window.__lecli.apply({ ops: [{ op: 'image.cutout', id: 'p' }] });
      return { a };
    }, fs.readFileSync(PHOTO).toString('base64'));
    h.assert(r.a && r.a.ok === false && r.a.code === 'model-missing', JSON.stringify(r).slice(0, 400));
    h.assert(/justedit models pull --for bgremove/.test(r.a.errors[0].message) && /models_pull/.test(r.a.errors[0].message) && /Nothing was changed/.test(r.a.errors[0].message), r.a.errors[0].message);
  } finally { await ctx.close(); }
};

module.exports = cases;
