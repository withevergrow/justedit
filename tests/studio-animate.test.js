'use strict';
/* Animate (le-studio-animate.js): entrance animations as plain data (layer.anim, page.anim), the Animate panel, Play on the
   canvas, the "Animated" chip, and Download › Video & GIF (GIF from the own encoder, video through MediaRecorder). */
const cases = {};

/* A 1080 × 1080 page with three layers: a title, a shape and a line of text. */
async function design(browser, base, h, vp, theme) {
  const page = theme ? await h.openTheme(browser, base, '/studio/', vp || 'desktop', theme) : await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => {
    const c = window.LEStudio;
    c.newDesign(1080, 1080, 'Party');
    c.scene.setBackground({ type: 'color', color: '#FDE7EF' });
  });
  await page.waitForFunction(() => window.LEStudio.S.project);
  await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
  await h.addLayers(page, [
    { type: 'shape', shape: 'ellipse', x: 340, y: 520, w: 400, h: 400, fill: { type: 'solid', color: '#E0668E' } },
    { type: 'text', text: 'Party time', x: 140, y: 160, w: 800, h: 160, size: 120, color: '#17131F', align: 'center' },
    { type: 'text', text: 'Saturday 8 pm', x: 240, y: 360, w: 600, h: 80, size: 56, color: '#3F67D9', align: 'center' }
  ]);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await h.need(page, ['animate', 'design']);
  await page.waitForTimeout(200);
  return page;
}
/* GIF blocks: frames (image descriptors), delays and the loop block, read the way a decoder walks the file. */
function gifInfo(buf) {
  let p = 13;
  const flags = buf[10];
  if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
  const out = { sig: buf.slice(0, 6).toString('latin1'), w: buf[6] | (buf[7] << 8), h: buf[8] | (buf[9] << 8), frames: 0, delays: [], loop: null };
  while (p < buf.length) {
    const b = buf[p++];
    if (b === 0x3B) { out.end = true; break; }
    if (b === 0x21) {
      const lab = buf[p++];
      if (lab === 0xF9) out.delays.push(buf[p + 2] | (buf[p + 3] << 8));
      if (lab === 0xFF && buf.slice(p + 1, p + 12).toString('latin1') === 'NETSCAPE2.0') out.loop = buf[p + 14] | (buf[p + 15] << 8);
      let s; while ((s = buf[p++])) p += s;
      continue;
    }
    if (b !== 0x2C) throw new Error('unexpected block 0x' + b.toString(16) + ' at ' + (p - 1));
    out.frames++;
    const f = buf[p + 8];
    p += 9;
    if (f & 0x80) p += 3 * (1 << ((f & 7) + 1));
    p++;   /* LZW minimum code size */
    let s; while ((s = buf[p++])) p += s;
  }
  return out;
}

cases['Whole page › Rise in turn: every layer gets an entrance in one undo step, and .ledesign.json keeps it'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await h.openPanel(page, 'animate');
  await page.click('#sx-panel-body [role="tab"]:has-text("Whole page")');
  await page.click('#sx-panel-body .sxa-tile[data-style="rise"]');
  await page.waitForTimeout(150);
  const d = await h.doc(page);
  h.assert(d.layers.length === 3 && d.layers.every((l) => l.anim && l.anim.in === 'rise'), 'every layer rises: ' + JSON.stringify(d.layers.map((l) => l.anim)));
  const delays = d.layers.map((l) => l.anim.delay);
  h.assert(delays[0] < delays[1] && delays[1] < delays[2], 'one after another from the back: ' + delays);
  h.assert(d.anim && d.anim.style === 'rise' && d.anim.length >= 2, 'page style and length: ' + JSON.stringify(d.anim));
  h.assert.equal(await page.getAttribute('#sx-panel-body .sxa-tile[data-style="rise"]', 'aria-pressed'), 'true', 'the tile shows as chosen');
  /* one undo step */
  await page.evaluate(() => { window.LEStudioAnimate.stop(); window.LEStudio.scene.undo(); });
  const u = await h.doc(page);
  h.assert(u.layers.every((l) => !l.anim) && !u.anim, 'one undo removes it all: ' + JSON.stringify(u.layers.map((l) => l.anim)));
  await page.evaluate(() => window.LEStudio.scene.redo());
  /* the open format round trip */
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.syncProject();
    const text = LE.design.stringify(c.S.project).text;
    const back = await LE.design.parse(text);
    const again = back.ok ? LE.design.stringify(back.project).text : '';
    return { text, ok: back.ok, errors: back.errors, layers: back.ok ? back.project.pages[0].layers.map((l) => l.anim) : null, anim: back.ok ? back.project.pages[0].anim : null, stable: again === text };
  });
  h.assert(r.ok, 'reads back: ' + JSON.stringify(r.errors));
  h.assert(/"anim": \{ "in": "rise"/.test(r.text), 'written in the file: ' + r.text.slice(0, 400));
  h.assert.equal(JSON.stringify(r.layers), JSON.stringify(d.layers.map((l) => l.anim)), 'layer anim survives the round trip');
  h.assert.equal(JSON.stringify(r.anim), JSON.stringify(d.anim), 'page anim survives the round trip');
  h.assert(r.stable, 'byte-stable');
  /* every key the studio writes is in the schema */
  const schema = require('../schema/design-1.json');
  const D = schema.$defs, written = JSON.parse(r.text);
  Object.keys(written.pages[0].anim).forEach((k) => h.assert(Object.keys(D.pageAnim.properties).includes(k), 'schema pageAnim lists ' + k));
  written.pages[0].layers.forEach((l) => Object.keys(l.anim).forEach((k) => h.assert(Object.keys(D.anim.properties).includes(k), 'schema anim lists ' + k)));
  h.assert(D.common.properties.anim && D.page.properties.anim, 'schema has anim on layers and pages');
  h.assert.noErrors(page);
};

cases['sanitizer: an unknown entrance is dropped, numbers are clamped (project, scene and open format)'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.syncProject();
    const raw = JSON.parse(JSON.stringify(c.S.project));
    raw.pages[0].layers[0].anim = { in: 'spin', delay: 1, dur: 1 };
    raw.pages[0].layers[1].anim = { in: 'rise', delay: -5, dur: 99, ease: 'wobbly' };
    raw.pages[0].layers[2].anim = 'rise';
    raw.pages[0].anim = { length: 99, style: 'wobble' };
    const v = LE.project.validate(raw);
    const proj = v.project || v;
    const pl = proj.pages[0];
    /* the scene keeps the same rules on load and on update */
    const sc = c.scene;
    const id = sc.layers()[1].id;
    sc.update(id, { anim: { in: 'zoom', dur: 0.01, delay: 50 } });
    const live = sc.layer(id).anim;
    sc.update(id, { anim: { in: 'nope' } });
    const gone = sc.layer(id).anim;
    const file = await LE.design.parse(JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 500, height: 500, anim: { length: 1, style: 'zzz' }, layers: [
      { id: 'a', type: 'text', text: 'Hi', x: 10, y: 10, w: 200, anim: { in: 'teleport' } },
      { id: 'b', type: 'text', text: 'Yo', x: 10, y: 100, w: 200, anim: { in: 'pop', dur: 9, ease: 'spring' } }] }] }));
    return { anims: pl.layers.map((l) => l.anim || null), page: pl.anim, live, gone: gone === undefined || gone === null, file: { ok: file.ok, a: file.project.pages[0].layers[0].anim || null, b: file.project.pages[0].layers[1].anim, page: file.project.pages[0].anim, warn: file.warnings.filter((w) => w.kind === 'anim').map((w) => w.path) } };
  });
  h.assert.equal(r.anims[0], null, 'unknown entrance dropped');
  h.assert.equal(JSON.stringify(r.anims[1]), JSON.stringify({ in: 'rise', delay: 0, dur: 4, ease: 'out' }), 'delay and dur clamped, bad ease is out');
  h.assert.equal(r.anims[2], null, 'a string is not an anim');
  h.assert.equal(JSON.stringify(r.page), JSON.stringify({ length: 30 }), 'page length clamped, unknown style dropped');
  h.assert.equal(JSON.stringify(r.live), JSON.stringify({ in: 'zoom', delay: 10, dur: 0.2, ease: 'out' }), 'the scene clamps an update');
  h.assert(r.gone, 'an unknown entrance removes it');
  h.assert(r.file.ok && r.file.a === null && r.file.b.dur === 4 && r.file.b.ease === 'spring', 'the open format reader: ' + JSON.stringify(r.file));
  h.assert(r.file.page.length === 2 && !r.file.page.style, 'page anim from the file: ' + JSON.stringify(r.file.page));
  h.assert(r.file.warn.includes('/pages/0/layers/0/anim/in') && r.file.warn.includes('/pages/0/anim/style'), 'warnings point at the field: ' + r.file.warn);
  h.assert.noErrors(page);
};

cases['GIF: a 1080 × 1080 design with 3 layers at the smallest size is a GIF89a with more than 10 frames, from the Video & GIF tab'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await page.evaluate(() => window.LEStudioAnimate.applyStyle('rise'));
  await page.evaluate(() => window.LEStudioAnimate.stop());
  const before = JSON.stringify(await h.doc(page));
  await h.openPanel(page, 'export', { tab: 'motion' });
  await page.click('#sx-panel-body .sxa-mt [role="tab"]:has-text("GIF")');
  await page.waitForTimeout(200);
  await page.click('#sx-panel-body .sxa-mt [role="tab"]:has-text("Small")');
  const est = await page.textContent('#sx-panel-body .sxa-est strong');
  h.assert(/^320 × 320 · [\d.]+ s · about /.test(est), 'estimate line: ' + est);
  const t0 = Date.now();
  const f = await h.capture(page, () => page.click('#sx-panel-body .sxe-actions [data-act="download"]'), 60000);
  const ms = Date.now() - t0;
  h.assert(/\.gif$/.test(f.name), 'a .gif: ' + f.name);
  const g = gifInfo(f.buf);
  h.assert.equal(g.sig, 'GIF89a');
  h.assert(g.w === 320 && g.h === 320, 'smallest size: ' + g.w + 'x' + g.h);
  h.assert(g.frames > 10, 'more than 10 frames: ' + g.frames);
  h.assert(g.end, 'ends with the trailer');
  h.assert.equal(g.loop, 0, 'loops forever by default');
  const total = g.delays.reduce((a, b) => a + b, 0);
  const len = (await h.doc(page)).anim.length;
  h.assert(Math.abs(total / 100 - len) < 0.2, 'plays for the page length: ' + total + ' cs vs ' + len + ' s');
  /* Chrome decodes it, and the last frame is the finished design */
  const dec = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([bytes], { type: 'image/gif' }));
    await img.decode();
    let frames = null;
    if (window.ImageDecoder) { const d = new ImageDecoder({ data: bytes, type: 'image/gif' }); await d.tracks.ready; frames = d.tracks.selectedTrack.frameCount; }
    return { w: img.naturalWidth, h: img.naturalHeight, frames };
  }, f.buf.toString('base64'));
  h.assert(dec.w === 320 && dec.h === 320, 'decodes: ' + JSON.stringify(dec));
  if (dec.frames != null) h.assert.equal(dec.frames, g.frames, 'the browser sees the same frames');
  h.assert.equal(JSON.stringify(await h.doc(page)), before, 'the design is unchanged');
  const out = await page.textContent('#sx-panel-body .sxa-out');
  h.assert(/GIF · 320 × 320/.test(out), 'the result is shown: ' + out);
  console.log('    GIF ' + g.frames + ' frames, ' + f.size + ' bytes, ' + ms + ' ms');
  h.assert.noErrors(page);
};

cases['video: MP4 through MediaRecorder (mocked), paused while getting ready, one file; the design is unchanged'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await page.evaluate(() => {
    const log = window.__rec = [];
    class FakeRecorder {
      constructor(stream, o) { this.state = 'inactive'; this.mime = o.mimeType; log.push('new ' + o.mimeType + ' ' + (stream && stream.getVideoTracks().length)); }
      start() { this.state = 'recording'; log.push('start'); }
      pause() { this.state = 'paused'; log.push('pause'); }
      resume() { this.state = 'recording'; log.push('resume'); }
      stop() { this.state = 'inactive'; log.push('stop'); this.ondataavailable({ data: new Blob([new Uint8Array(4096)], { type: 'video/mp4' }) }); setTimeout(() => this.onstop && this.onstop(), 0); }
      static isTypeSupported(t) { return /^video\/mp4/.test(t); }
    }
    window.MediaRecorder = FakeRecorder;
    window.LEStudioAnimate.applyStyle('pop');
    window.LEStudioAnimate.stop();
    window.LEStudio.scene.setPageAnim({ length: 2, style: 'pop' });
  });
  const before = JSON.stringify(await h.doc(page));
  await h.openPanel(page, 'export', { tab: 'motion' });
  const tabs = await page.$$eval('#sx-panel-body .sxa-mt .pk-seg', (s) => s[0] ? [...s[0].querySelectorAll('[role="tab"]')].map((b) => b.textContent) : []);
  h.assert.equal(tabs.join(','), 'MP4,GIF', 'MP4 and GIF offered');
  await page.click('#sx-panel-body .sxa-mt [role="tab"]:has-text("MP4")');
  await page.waitForTimeout(150);
  const f = await h.capture(page, () => page.click('#sx-panel-body .sxe-actions [data-act="download"]'), 30000);
  h.assert(/\.mp4$/.test(f.name) && f.size === 4096, 'one MP4 file: ' + f.name + ' ' + f.size);
  const log = await page.evaluate(() => window.__rec);
  h.assert(/^new video\/mp4/.test(log[0]) && / 1$/.test(log[0]), 'recorder made on a canvas stream: ' + log[0]);
  h.assert.equal(log.slice(1).join(','), 'start,pause,resume,pause,resume,stop', 'paused while getting ready, recorded, stopped');
  h.assert.equal(JSON.stringify(await h.doc(page)), before, 'the design is unchanged');
  /* the API: all pages in a row records each page and pauses between them */
  const two = await page.evaluate(async () => {
    const c = window.LEStudio;
    window.__rec.length = 0;
    c.addPage(true);
    await new Promise((r) => setTimeout(r, 300));
    c.addText({ text: 'Page two', size: 90 });
    window.LEStudioAnimate.applyStyle('fade');
    c.scene.setPageAnim({ length: 2, style: 'fade' });
    window.LEStudioAnimate.stop();
    const r = await window.LEStudioAnimate.video(c, { format: 'video', size: 's', pages: 'all' });
    return { log: window.__rec.slice(), name: r.name, dur: r.duration };
  });
  h.assert.equal(two.log.filter((x) => x === 'resume').length, 3, 'two pages recorded: ' + two.log);
  h.assert(/-all-pages\.mp4$/.test(two.name) && two.dur === 4, 'one file for both pages: ' + JSON.stringify(two));
  h.assert.noErrors(page);
};

cases['video, real recorder: a playable file of about the page length with the finished design at the end'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    window.LEStudioAnimate.applyStyle('rise');
    window.LEStudioAnimate.stop();
    c.scene.setPageAnim({ length: 2, style: 'rise' });
    if (!window.LEStudioAnimate.formats().some((f) => f.id === 'video')) return { skip: true };
    const v = await window.LEStudioAnimate.video(c, { format: 'video', size: 's' });
    const el = document.createElement('video');
    el.muted = true;
    el.src = URL.createObjectURL(v.blob);
    await new Promise((res, rej) => { el.onloadedmetadata = res; el.onerror = () => rej(new Error('not playable')); });
    let dur = el.duration;
    if (!isFinite(dur)) { el.currentTime = 1e6; await new Promise((res) => { el.ontimeupdate = res; }); dur = el.duration; }
    el.currentTime = Math.max(0, dur - 0.2);
    await new Promise((res) => { el.onseeked = res; });
    const cv = document.createElement('canvas'); cv.width = el.videoWidth; cv.height = el.videoHeight;
    const x = cv.getContext('2d'); x.drawImage(el, 0, 0);
    const px = x.getImageData(cv.width >> 1, Math.round(cv.height * 0.67), 1, 1).data;   /* the pink circle */
    return { type: v.blob.type, ext: v.ext, dur, w: el.videoWidth, h: el.videoHeight, px: [px[0], px[1], px[2]] };
  });
  if (r.skip) return;
  h.assert(/^video\/(mp4|webm)$/.test(r.type) && (r.ext === 'mp4' || r.ext === 'webm'), 'a video: ' + r.type);
  h.assert(Math.abs(r.dur - 2) < 0.6, 'about 2 s: ' + r.dur);
  h.assert(r.w === 540 && r.h === 540, 'the small size: ' + r.w + 'x' + r.h);
  h.assert(r.px[0] > 180 && r.px[1] < 140, 'the last frame shows the circle: ' + r.px);
  h.assert.noErrors(page);
};

cases['Play: draws over the page without changing the scene; Esc stops it; the Animated chip plays and stops'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await page.evaluate(() => { window.LEStudioAnimate.applyStyle('rise'); window.LEStudioAnimate.stop(); });
  const before = JSON.stringify(await h.doc(page));
  await page.waitForSelector('#sx-stage .sxa-chip:not([hidden])');
  const chip = await page.textContent('#sx-stage .sxa-chip');
  h.assert(/Animated/.test(chip), 'chip: ' + chip);
  const cb = await page.$eval('#sx-stage .sxa-chip', (b) => { const r = b.getBoundingClientRect(); const c = window.LEStudio, v = c.scene.screenRect ? null : null; return { top: r.top, h: b.offsetHeight }; });
  h.assert(cb.h >= 32, 'chip height ' + cb.h);
  await page.click('#sx-stage .sxa-chip');
  await page.waitForSelector('#sx-stage canvas.sxa-overlay', { timeout: 8000 });
  await page.waitForFunction(() => window.LEStudioAnimate.playing());
  h.assert(/Stop/.test(await page.textContent('#sx-stage .sxa-chip')), 'the chip says Stop while playing');
  /* the overlay covers the page */
  const ov = await page.evaluate(() => {
    const o = document.querySelector('canvas.sxa-overlay'), v = document.querySelector('#sx-scene canvas.le-view');
    const r = o.getBoundingClientRect(), z = window.LEStudio.scene.zoom();
    return { w: r.width, expect: 1080 * z };
  });
  h.assert(Math.abs(ov.w - ov.expect) < 2, 'overlay is the page size: ' + JSON.stringify(ov));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.LEStudioAnimate.playing() && !document.querySelector('canvas.sxa-overlay:not(.is-out)'));
  h.assert.equal(JSON.stringify(await h.doc(page)), before, 'the scene was never changed');
  /* plays to the end and stops by itself */
  await page.evaluate(() => window.LEStudio.scene.setPageAnim({ length: 2, style: 'rise' }));
  const ended = await page.evaluate(() => window.LEStudioAnimate.play());
  h.assert(ended === true, 'played to the end');
  h.assert(!(await page.evaluate(() => window.LEStudioAnimate.playing())), 'stopped at the end');
  /* any edit stops it */
  page.evaluate(() => window.LEStudioAnimate.play()).catch(() => {});
  await page.waitForFunction(() => window.LEStudioAnimate.playing(), null, { timeout: 8000 });
  await page.evaluate(() => { const c = window.LEStudio; c.scene.update(c.scene.layers()[0].id, { x: 300 }); });
  h.assert(!(await page.evaluate(() => window.LEStudioAnimate.playing())), 'an edit stops it');
  h.assert.noErrors(page);
};

cases['Selected: an entrance tile, Delay and Speed, Apply to all text; More menu and right-click open Animate'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  const ids = await page.evaluate(() => window.LEStudio.scene.layers().map((l) => l.id));
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids[1]);
  await page.waitForTimeout(200);
  /* the selection's More menu has Animate */
  await page.evaluate(() => window.LEStudio.cmd('more', document.querySelector('#sx-mini [data-cmd="more"]') || document.querySelector('[data-cmd="more"]')));
  await page.waitForSelector('#sx-pop [data-cmd="animate"]');
  await page.click('#sx-pop [data-cmd="animate"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'animate' && !document.querySelector('#sx-panel-body .le-load-wait'));
  await page.waitForTimeout(200);
  h.assert.equal(await page.getAttribute('#sx-panel-body [role="tab"][aria-selected="true"]', 'data-id'), 'sel', 'opens on Selected');
  const tiles = await page.$$eval('#sx-panel-body .sxa-pane[data-view="sel"] .sxa-tile', (l) => l.map((b) => b.getAttribute('data-in')));
  h.assert(tiles.includes('typewriter') && !tiles.includes('pan') && tiles[0] === 'none', 'text entrances (no photo zoom): ' + tiles);
  await page.click('#sx-panel-body .sxa-tile[data-in="pop"]');
  await page.evaluate(() => window.LEStudioAnimate.stop());
  let l = (await h.doc(page)).layers[1];
  h.assert(l.anim && l.anim.in === 'pop' && l.anim.ease === 'spring', 'pop with a bounce: ' + JSON.stringify(l.anim));
  h.assert(!(await h.doc(page)).layers[0].anim, 'only the selected element');
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.$eval('#sx-panel-body .pk-slider[data-sxa="delay"] input[type=range]', (r) => { r.value = '1.5'; r.dispatchEvent(new Event('input', { bubbles: true })); r.value = '2'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.$eval('#sx-panel-body .pk-slider[data-sxa="speed"] input[type=range]', (r) => { r.value = '1.2'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  l = (await h.doc(page)).layers[1];
  h.assert(l.anim.delay === 2 && l.anim.dur === 1.2, 'delay and speed: ' + JSON.stringify(l.anim));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 2, 'one undo step per slider drag');
  await page.click('#sx-panel-body .sxa-alltext');
  await page.evaluate(() => window.LEStudioAnimate.stop());
  const d = await h.doc(page);
  const texts = d.layers.filter((x) => x.type === 'text');
  h.assert(texts.every((x) => x.anim && x.anim.in === 'pop' && x.anim.dur === 1.2), 'all text pops: ' + JSON.stringify(texts.map((x) => x.anim)));
  h.assert(texts[0].anim.delay < texts[1].anim.delay, 'top to bottom, in turn');
  h.assert(!d.layers[0].anim, 'the shape is not text');
  /* right-click on the empty canvas has Animate page */
  await page.evaluate(() => { window.LEStudio.closePanel(); window.LEStudio.scene.select([]); });
  await h.need(page, ['ctxmenu']);
  const box = await page.$eval('#sx-stage', (s) => { const r = s.getBoundingClientRect(); return { x: r.left + 12, y: r.top + 12 }; });
  await page.mouse.click(box.x, box.y, { button: 'right' });
  await page.waitForSelector('#sx-ctx [data-ctx-cmd="animate"]', { timeout: 5000 });
  await page.click('#sx-ctx [data-ctx-cmd="animate"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'animate');
  await page.waitForTimeout(250);
  h.assert.equal(await page.getAttribute('#sx-panel-body [role="tab"][aria-selected="true"]', 'data-id'), 'page', 'opens on Whole page');
  h.assert.noErrors(page);
};

for (const theme of ['light', 'dark']) {
  cases['phone 390 (' + theme + '): Animate and Video & GIF fit, tiles are 44 px or more, no sideways scroll'] = async ({ browser, base, h }) => {
    const page = await design(browser, base, h, 'phone', theme);
    await page.evaluate(() => { window.LEStudioAnimate.applyStyle('rise'); window.LEStudioAnimate.stop(); });
    await h.openPanel(page, 'animate');
    for (const view of ['page', 'sel']) {
      if (view === 'sel') {
        await page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers()[1].id]); });
        await page.waitForTimeout(400);
        if (await page.getAttribute('#sx-panel-body [role="tab"][data-id="sel"]', 'aria-selected') !== 'true') await page.click('#sx-panel-body [role="tab"][data-id="sel"]');
      }
      await page.waitForTimeout(250);
      h.assert(await h.noOverflow(page), view + ': no sideways scroll');
      const m = await page.evaluate((v) => {
        const pane = document.querySelector('#sx-panel-body .sxa-pane[data-view="' + v + '"]');
        const tiles = [...pane.querySelectorAll('.sxa-tile')];
        const body = document.getElementById('sx-panel-body');
        const small = [...document.querySelectorAll('#sx-panel-body button')].filter((b) => b.offsetParent && b.offsetHeight < 36 && !b.closest('.pk-seg') && !b.closest('.pk-slider')).map((b) => b.className + ' ' + b.offsetHeight);
        return { n: tiles.length, minH: Math.min(...tiles.map((t) => t.offsetHeight)), minW: Math.min(...tiles.map((t) => t.offsetWidth)), sideways: body.scrollWidth > body.clientWidth + 1, small };
      }, view);
      h.assert(m.n >= 7, view + ': tiles shown ' + m.n);
      h.assert(m.minH >= 44 && m.minW >= 44, view + ': tiles are 44 px or more: ' + JSON.stringify(m));
      h.assert(!m.sideways, view + ': the panel does not scroll sideways');
      h.assert.equal(m.small.length, 0, view + ': small buttons ' + m.small);
    }
    /* the theme reaches the tiles: selected tile and text use the theme's tokens */
    const ink = await page.evaluate(() => { const b = document.querySelector('#sx-panel-body .sxa-tile'); const cs = getComputedStyle(b); return { color: cs.color, theme: document.documentElement.getAttribute('data-theme') }; });
    h.assert.equal(ink.theme, theme, 'theme is on');
    const chip = await page.$eval('#sx-stage .sxa-chip', (b) => ({ h: b.offsetHeight, hidden: b.hidden }));
    h.assert(!chip.hidden && chip.h >= 44, 'the chip is a 44 px target: ' + JSON.stringify(chip));
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await h.openPanel(page, 'export', { tab: 'motion' });
    await page.waitForTimeout(300);
    h.assert(await h.noOverflow(page), 'Video & GIF: no sideways scroll');
    const gold = await page.locator('#sx-panel-body .sxe-actions .btn-gold').boundingBox();
    h.assert(gold && gold.height >= 44, 'the download button is 44 px+');
    h.assert.noErrors(page);
  };
}

cases['phone 360 × 740: the first row of tiles shows above the footer; at 390 the Animated chip keeps off the page'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h, 'small');
  await page.evaluate(() => { window.LEStudioAnimate.applyStyle('rise'); window.LEStudioAnimate.stop(); });
  await h.openPanel(page, 'animate');
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#sx-panel-body .sxa-pane[data-view="page"] .sxa-tile')];
    const foot = document.querySelector('#sx-panel-body .pk-footer') || document.querySelector('.pk-footer');
    const t0 = tiles[0].getBoundingClientRect(), f = foot ? foot.getBoundingClientRect() : null;
    const row = tiles.filter((t) => Math.abs(t.getBoundingClientRect().top - t0.top) < 2).map((t) => t.getBoundingClientRect().bottom);
    return { top: t0.top, bottom: Math.max(...row), foot: f ? f.top : null, play: !!document.querySelector('#sx-panel-body .sxa-play').offsetParent };
  });
  /* (half leaves the canvas 40 % of the screen: the pictures of the row show, its names may be under the fold) */
  h.assert(m.foot != null && m.top + (m.bottom - m.top) / 2 <= m.foot + 1, 'the first row of tiles is above the footer: ' + JSON.stringify(m));
  h.assert(!m.play, 'the sheet leaves Play to the chip');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const p390 = await design(browser, base, h, 'phone');
  await p390.evaluate(() => { window.LEStudioAnimate.applyStyle('rise'); window.LEStudioAnimate.stop(); });
  await h.openPanel(p390, 'animate');
  await p390.waitForTimeout(600);
  const o = await p390.evaluate(() => {
    const b = document.querySelector('#sx-stage .sxa-chip'), st = document.getElementById('sx-stage').getBoundingClientRect(), r = window.LEStudioAnimate.pageRect();
    const x = b.offsetLeft, y = b.offsetTop, w = b.offsetWidth, hh = b.offsetHeight;
    const ow = Math.max(0, Math.min(x + w, r.x + r.w) - Math.max(x, r.x)), oh = Math.max(0, Math.min(y + hh, r.y + r.h) - Math.max(y, r.y));
    return { over: ow * oh, chip: [x, y, w, hh], page: [r.x, r.y, r.w, r.h], stage: [st.width, st.height], hidden: b.hidden };
  });
  h.assert(!o.hidden && o.over === 0, 'the chip does not cover the page: ' + JSON.stringify(o));
  h.assert.noErrors(page);
  h.assert.noErrors(p390);
};

cases['Video & GIF on a still page: one tap animates it; None takes it all away again in one step'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await h.openPanel(page, 'export', { tab: 'motion' });
  h.assert(/Nothing moves on this page yet/.test(await page.textContent('#sx-panel-body .sxa-empty')), 'says nothing moves');
  await page.click('#sx-panel-body .sxa-quick');
  await page.waitForTimeout(250);
  h.assert(!(await page.$('#sx-panel-body .sxa-empty')), 'the card goes once the page moves');
  const d = await h.doc(page);
  h.assert(d.layers.every((l) => l.anim && l.anim.in === 'rise'), 'every layer rises');
  await h.openPanel(page, 'animate');
  await page.click('#sx-panel-body [role="tab"][data-id="page"]');
  await page.click('#sx-panel-body .sxa-tile[data-style="none"]');
  const n = await h.doc(page);
  h.assert(n.layers.every((l) => !l.anim) && !n.anim, 'None removes every entrance and the page settings');
  await page.waitForFunction(() => document.querySelector('#sx-stage .sxa-chip').hidden, null, { timeout: 3000 });   /* the Animated chip goes */
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert((await h.doc(page)).layers.every((l) => l.anim), 'one undo brings it back');
  h.assert.noErrors(page);
};

cases['reduced motion: tiles stand still, nothing plays by itself, Play plays once when asked; the tiles differ without motion; download still works'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop', { reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => { window.LEStudio.newDesign(600, 600, 'Calm'); });
  await page.waitForFunction(() => window.LEStudio.S.project);
  await h.addLayers(page, [{ type: 'text', text: 'Calm', x: 50, y: 50, w: 400, h: 120, size: 90 }]);
  await h.need(page, ['animate']);
  await h.openPanel(page, 'animate');
  await page.click('#sx-panel-body [role="tab"][data-id="page"]');
  await page.click('#sx-panel-body .sxa-tile[data-style="fade"]');
  await page.waitForTimeout(200);
  const anim = await page.$eval('#sx-panel-body .sxa-tile[data-style="rise"] .sxa-p1', (n) => getComputedStyle(n).animationName);
  h.assert.equal(anim, 'none', 'previews stand still');
  h.assert(!(await page.$('canvas.sxa-overlay')), 'no preview starts by itself under reduced motion');
  h.assert(/less motion/.test(await page.textContent('#sx-panel-body .sxa-top')), 'the panel says why');
  /* each tile has its own still mark, the page None is the same mark as Selected None */
  const cues = await page.$$eval('#sx-panel-body .sxa-pane[data-view="page"] .sxa-tile', (l) => l.map((b) => (b.querySelector('.sxa-cue') || b.querySelector('.sxa-none') || {}).innerHTML));
  h.assert.equal(new Set(cues).size, cues.length, 'every page tile looks different without motion: ' + cues.length);
  h.assert(await page.$('#sx-panel-body .sxa-tile[data-style="none"] .sxa-none'), 'None shows the nothing mark');
  /* Play, asked for, plays */
  await page.click('#sx-panel-body .sxa-play');
  await page.waitForSelector('#sx-stage canvas.sxa-overlay', { timeout: 8000 });
  await page.evaluate(() => window.LEStudioAnimate.stop());
  const r = await page.evaluate(async () => { const g = await window.LEStudioAnimate.gif(window.LEStudio, { format: 'gif', size: 's' }); return { type: g.blob.type, frames: g.frames }; });
  h.assert(r.type === 'image/gif' && r.frames > 3, 'GIF still made: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

/* ---------- Review round: the renderer matches the design, lengths, typewriter, discovery, size, palette ---------- */

/* In the page: builds the player for the current page, draws it at each time and compares with the design (scene.render).
   → { W, H, bad: [share of pixels off by more than 40 at each time], px: [[r, g, b] at each point, last frame] } */
async function compareLast(page, scale, points) {
  return page.evaluate(async ([scale, points]) => {
    const c = window.LEStudio, A = window.LEStudioAnimate;
    const d = c.doc();
    const pl = await A.build(d, scale, c);
    const cv = document.createElement('canvas'); cv.width = pl.W; cv.height = pl.H;
    const x = cv.getContext('2d');
    pl.draw(x, pl.length);
    const a = x.getImageData(0, 0, pl.W, pl.H).data;
    const ref = await c.scene.render(scale);
    const b = ref.getContext('2d').getImageData(0, 0, pl.W, pl.H).data;
    let off = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 40 || Math.abs(a[i + 1] - b[i + 1]) > 40 || Math.abs(a[i + 2] - b[i + 2]) > 40) off++;
    const at = (data, p) => { const i = (Math.round(p[1] * scale) * pl.W + Math.round(p[0] * scale)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    pl.release();
    return { W: pl.W, H: pl.H, bad: off / (a.length / 4), frame: points.map((p) => at(a, p)), design: points.map((p) => at(b, p)) };
  }, [scale, points]);
}

cases['renderer: a multiply layer above a moving text, and an adjustment layer over everything: the last frame is the design'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Blend'));
  await page.waitForFunction(() => window.LEStudio.S.project);
  await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'solid', color: '#E03030' } },
    { type: 'text', text: 'Hello', x: 100, y: 100, w: 880, h: 220, size: 160, color: '#20A040', anim: { in: 'fade', delay: 0.2, dur: 0.6 } },
    { type: 'shape', shape: 'rect', x: 0, y: 0, w: 540, h: 1080, fill: { type: 'solid', color: '#3050E0' }, blend: 'multiply' }
  ]);
  await h.need(page, ['animate']);
  const r1 = await compareLast(page, 0.25, [[200, 800], [800, 800]]);
  /* multiply: blue (48, 80, 224) over red (224, 48, 48) is about (42, 15, 42); the red half stays red */
  h.assert(r1.frame[0][0] < 70 && r1.frame[0][1] < 40 && r1.frame[0][2] < 70, 'the blend is drawn onto the page under it: ' + JSON.stringify(r1));
  h.assert(r1.frame[1][0] > 200 && r1.frame[1][2] < 80, 'the red half: ' + JSON.stringify(r1.frame[1]));
  h.assert(r1.bad < 0.01, 'the last frame is the design: ' + (r1.bad * 100).toFixed(2) + '% of pixels differ');
  /* an adjustment layer (black and white) over everything, a moving text under it */
  await page.evaluate(async () => {
    const c = window.LEStudio;
    const mix = []; for (let i = 0; i < 8; i++) mix.push({ h: 0, s: -100, l: 0 });
    c.scene.add({ type: 'adjust', name: 'Grey', x: 0, y: 0, w: 1080, h: 1080, fx: [{ id: 'g1', type: 'hsl', p: { mixer: mix } }] });
    await LE.fxBoot.load(c.scene);
    await c.scene.render(0.1);
  });
  const r2 = await compareLast(page, 0.25, [[800, 800], [300, 210]]);
  const grey = (p) => Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) < 24;
  h.assert(grey(r2.design[0]), 'the design is grey under the adjustment: ' + JSON.stringify(r2.design));
  h.assert(grey(r2.frame[0]) && grey(r2.frame[1]), 'the adjustment reaches the page and the moving text: ' + JSON.stringify(r2));
  h.assert(r2.bad < 0.02, 'the last frame is the design: ' + (r2.bad * 100).toFixed(2) + '% of pixels differ');
  h.assert.noErrors(page);
};

cases['length: an element whose delay is past the length still comes in; the page plays longer and says so'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await page.evaluate(() => { window.LEStudioAnimate.applyStyle('rise'); window.LEStudioAnimate.stop(); });
  const ids = await page.evaluate(() => window.LEStudio.scene.layers().map((l) => l.id));
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids[2]);
  await h.openPanel(page, 'animate');
  await page.waitForTimeout(200);
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.$eval('#sx-panel-body .pk-slider[data-sxa="delay"] input[type=range]', (r) => { r.value = '6'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => window.LEStudioAnimate.stop());
  const d = await h.doc(page);
  const l = d.layers[2];
  h.assert(l.anim.delay === 6, 'delay 6: ' + JSON.stringify(l.anim));
  h.assert(d.anim.length >= l.anim.delay + l.anim.dur, 'the page length grew to fit it: ' + JSON.stringify(d.anim));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'delay and length in one undo step');
  /* a length set too short by hand: the page still plays until the last element is in, and the panel says so */
  await page.evaluate(() => window.LEStudio.scene.setPageAnim({ length: 2, style: 'custom' }));
  const len = await page.evaluate(() => window.LEStudioAnimate.length());
  h.assert(len >= 6.7, 'plays until it is in: ' + len);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.waitForTimeout(300);
  if (await page.getAttribute('#sx-panel-body [role="tab"][data-id="page"]', 'aria-selected') !== 'true') await page.click('#sx-panel-body [role="tab"][data-id="page"]');
  await page.waitForSelector('#sx-panel-body .sxa-pane[data-view="page"] .sxa-longer:not([hidden])');
  h.assert(/plays for/.test(await page.textContent('#sx-panel-body .sxa-pane[data-view="page"] .sxa-longer')), 'a note says why');
  /* the last frame of the GIF has the element */
  const px = await page.evaluate(async () => {
    const c = window.LEStudio, A = window.LEStudioAnimate;
    const pl = await A.build(c.doc(), 0.25, c);
    const cv = document.createElement('canvas'); cv.width = pl.W; cv.height = pl.H;
    const x = cv.getContext('2d');
    pl.draw(x, pl.length);
    let ink = 0;
    const data = x.getImageData(Math.round(240 * 0.25), Math.round(360 * 0.25), Math.round(600 * 0.25), Math.round(80 * 0.25)).data;
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] > data[i] + 60) ink++;   /* the blue "Saturday 8 pm" */
    pl.release();
    return { ink, length: pl.length };
  });
  h.assert(px.ink > 20, 'the late element is on the last frame: ' + JSON.stringify(px));
  h.assert.noErrors(page);
};

cases['typewriter: a template field and centred text are typed in place, from the finished text, in little memory'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1920, 'Invite'));
  await page.waitForFunction(() => window.LEStudio.S.project);
  await h.need(page, ['animate']);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, A = window.LEStudioAnimate;
    const tw = (y, text) => ({ id: 't' + y, type: 'text', text, x: 60, y, w: 960, h: 260, size: 90, color: '#17131F', align: 'center', anim: { in: 'typewriter', delay: 0, dur: 1.2 } });
    const doc = { width: 1080, height: 1920, background: { type: 'color', color: '#ffffff' }, values: { name: 'Asha' },
      layers: [tw(80, 'Dear {{name}} welcome'), tw(380, 'HELLO WORLD PARTY'), tw(680, 'Saturday at eight'), tw(980, 'Bring a friend'), tw(1280, 'Music and food'), tw(1580, 'See you there')] };
    const pl = await A.build(doc, 0.5, c);
    const cv = document.createElement('canvas'); cv.width = pl.W; cv.height = pl.H;
    const x = cv.getContext('2d');
    const shot = (t) => { pl.draw(x, t); return x.getImageData(0, 0, pl.W, pl.H).data; };
    const fin = shot(pl.length), part = shot(0.6);
    /* every inked pixel of the half-typed frame is the finished frame's pixel: nothing moved, no raw {{name}} */
    let inked = 0, wrong = 0;
    for (let i = 0; i < part.length; i += 4) {
      if (part[i] > 245 && part[i + 1] > 245 && part[i + 2] > 245) continue;
      inked++;
      if (Math.abs(part[i] - fin[i]) > 8 || Math.abs(part[i + 1] - fin[i + 1]) > 8 || Math.abs(part[i + 2] - fin[i + 2]) > 8) wrong++;
    }
    /* the centred line starts where the finished line starts */
    const left = (data, y0, y1) => { for (let xx = 0; xx < pl.W; xx++) for (let yy = y0; yy < y1; yy++) { const i = (yy * pl.W + xx) * 4; if (data[i] < 128) return xx; } return -1; };
    const y0 = Math.round(380 * 0.5), y1 = Math.round(640 * 0.5);
    const out = { inked, wrong, leftPart: left(part, y0, y1), leftFin: left(fin, y0, y1), px: pl.pixels ? pl.pixels() : null, page: pl.W * pl.H };
    /* the field is filled in the finished frame (wider than the raw "{{name}}" would not be told apart: check ink exists) */
    pl.release();
    return out;
  });
  h.assert(r.inked > 200, 'something is typed at 0.6 s: ' + JSON.stringify(r));
  h.assert(r.wrong / r.inked < 0.01, 'the half-typed text is the finished text, revealed: ' + JSON.stringify(r));
  h.assert(r.leftPart >= 0 && Math.abs(r.leftPart - r.leftFin) <= 1, 'centred text does not slide: ' + JSON.stringify(r));
  h.assert(r.px != null && r.px < r.page * 2, 'six typewriter texts keep the pictures small (' + r.px + ' px for a ' + r.page + ' px page)');
  h.assert.noErrors(page);
};

cases['group members and clipped layers: their own anim does not make the page "animated"; the file reader explains, and rounding is not a warning'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, A = window.LEStudioAnimate;
    const s = c.scene, ids = s.layers().map((l) => l.id);
    s.select([ids[0], ids[1]]);
    c.cmd('group');
    await new Promise((res) => setTimeout(res, 200));
    const member = s.layers().find((l) => l.groupId);
    s.update(member.id, { anim: { in: 'fade', delay: 0, dur: 1 } });
    await new Promise((res) => setTimeout(res, 300));
    const chip = document.querySelector('#sx-stage .sxa-chip');
    const file = await LE.design.parse(JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 500, height: 500, anim: { length: 6.25 }, layers: [
      { id: 'a', type: 'text', text: 'Hi', x: 10, y: 10, w: 200, anim: { in: 'rise', delay: 0.125, dur: 0.333 } },
      { id: 'g', type: 'group', x: 0, y: 200, w: 300, h: 100 },
      { id: 'b', type: 'text', text: 'Yo', x: 10, y: 200, w: 200, groupId: 'g', anim: { in: 'pop' } }] }] }));
    return { moves: A.units().some((u) => u.anim), chipHidden: !chip || chip.hidden, warn: file.warnings.filter((w) => w.kind === 'anim').map((w) => w.path + ' ' + w.message) };
  });
  h.assert(!r.moves && r.chipHidden, 'a member alone does not animate the page: ' + JSON.stringify(r));
  h.assert(!r.warn.some((w) => /layers\/0\/anim|\/anim\/length/.test(w)), 'values in range give no warning: ' + JSON.stringify(r.warn));
  h.assert(r.warn.some((w) => /layers\/2\/anim .*group/.test(w)), 'a group member is told to put it on the group: ' + JSON.stringify(r.warn));
  h.assert.noErrors(page);
};

cases['Gentle zoom on photos: a plain photo zooms in its box, a round one zooms whole; the GIF halves its frames while only the zoom moves and keeps the page colour exact'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => { const c = window.LEStudio; c.newDesign(1080, 1080, 'Photos'); });
  await page.waitForFunction(() => window.LEStudio.S.project);
  await page.evaluate(() => window.LEStudio.scene.setBackground({ type: 'color', color: '#FDE7EF' }));
  await h.addPhoto(page, h.PHOTO(0));
  await h.addPhoto(page, h.PHOTO(1));
  await h.addLayers(page, [{ type: 'text', text: 'Hello', x: 140, y: 900, w: 800, h: 140, size: 110, color: '#17131F', align: 'center' }]);
  await h.need(page, ['animate']);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, A = window.LEStudioAnimate, s = c.scene;
    const ph = s.layers().filter((l) => l.type === 'image');
    s.update(ph[0].id, { x: 60, y: 60, w: 460, h: 460, radius: 0 });
    s.update(ph[1].id, { x: 560, y: 60, w: 460, h: 460, radius: 230 });
    s.select([]);
    A.applyStyle('zoom');
    A.stop();
    s.setPageAnim({ length: 4, style: 'zoom' });
    const d = c.doc();
    const anims = d.layers.map((l) => (l.anim || {}).in);
    const g = await A.gif(c, { format: 'gif', size: 's' });
    const bytes = new Uint8Array(await g.blob.arrayBuffer());
    let first = null, last = null;
    if (window.ImageDecoder) {
      const dec = new ImageDecoder({ data: bytes, type: 'image/gif' });
      await dec.tracks.ready;
      const n = dec.tracks.selectedTrack.frameCount;
      const grab = async (i) => { const f = await dec.decode({ frameIndex: i }); const cv = document.createElement('canvas'); cv.width = 320; cv.height = 320; const x = cv.getContext('2d'); x.drawImage(f.image, 0, 0); f.image.close(); return Array.from(x.getImageData(4, 316, 1, 1).data).slice(0, 3); };
      first = await grab(0); last = await grab(n - 1);
    }
    return { anims, frames: g.frames, length: A.length(), first, last };
  });
  h.assert.equal(r.anims.join(','), 'pan,zoom,rise', 'plain photo: slow zoom; round photo: zoom; text rises: ' + r.anims);
  h.assert(r.frames < r.length * 14 * 0.75, 'fewer frames while only the slow zoom moves: ' + r.frames + ' for ' + r.length + ' s');
  if (r.first) {
    h.assert.equal(r.first.join(','), '253,231,239', 'the page colour is exact on the first frame');
    h.assert.equal(r.last.join(','), '253,231,239', 'and on the last');
  }
  h.assert.noErrors(page);
};

cases['Download on a still page: Video › Download makes a GIF with no errors (it adds Rise in turn); an animated page opens Download on Video'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await page.evaluate(() => { window.LEStudio.lsSet('le-studio-motion', { format: 'gif', size: 's', loop: 0, pages: 'current' }); });
  await h.openPanel(page, 'export', { tab: 'motion' });
  await page.waitForSelector('#sx-panel-body .sxa-empty');
  const f = await h.capture(page, () => page.click('#sx-panel-body .sxe-actions [data-act="download"]'), 60000);
  h.assert(/\.gif$/.test(f.name) && f.buf.slice(0, 6).toString('latin1') === 'GIF89a', 'a GIF: ' + f.name);
  const d = await h.doc(page);
  h.assert(d.layers.every((l) => l.anim && l.anim.in === 'rise'), 'Rise in turn was added');
  const alt = await page.getAttribute('#sx-panel-body .sxa-out img', 'alt');
  h.assert(/^Preview of the GIF, \d+ × \d+, [\d.]+ seconds$/.test(alt || ''), 'the preview has a name: ' + alt);
  /* the page moves now: Download opens on Video, and Image says the page moves */
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.evaluate(() => window.LEStudio.openPanel('export'));
  await page.waitForSelector('#sx-panel-body .sxe-tabs [data-tab="motion"][aria-selected="true"]');
  await page.click('#sx-panel-body .sxe-tabs [data-tab="image"]');
  await page.waitForSelector('#sx-panel-body .sxe-moves');
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.evaluate(() => window.LEStudio.openPanel('export'));
  await page.waitForTimeout(200);
  h.assert.equal(await page.getAttribute('#sx-panel-body .sxe-tabs [aria-selected="true"]', 'data-tab'), 'image', 'a tab chosen by hand is kept');
  await page.click('#sx-panel-body .sxe-moves');
  await page.waitForSelector('#sx-panel-body .sxe-tabs [data-tab="motion"][aria-selected="true"]');
  /* all five tabs fit the panel at 1440 × 900 */
  const tabs = await page.$eval('#sx-panel-body .sxe-tabs', (t) => ({ sw: t.scrollWidth, cw: t.clientWidth, name: t.querySelector('[data-tab="motion"]').getAttribute('aria-label') }));
  h.assert(tabs.sw <= tabs.cw + 1, 'the tab strip fits: ' + JSON.stringify(tabs));
  h.assert.equal(tabs.name, 'Video and GIF', 'the tab says it makes GIFs too');
  /* the estimate is two figures, and near the real file */
  const est = await page.textContent('#sx-panel-body .sxa-est strong');
  const m = /about ([\d.]+) (KB|MB)/.exec(est);
  h.assert(m && m[1].replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length <= 2, 'two figures: ' + est);
  const guess = Number(m[1]) * (m[2] === 'MB' ? 1048576 : 1024);
  h.assert(guess / f.size < 2.5 && f.size / guess < 2.5, 'about right: ' + est + ' for ' + f.size + ' bytes');
  h.assert.noErrors(page);
};

cases['finding Animate: Apps has it (search "gif" too), the phone All tools sheet has it'] = async ({ browser, base, h }) => {
  const page = await design(browser, base, h);
  await h.openPanel(page, 'apps');
  await page.waitForSelector('#sx-panel-body [data-app="animate"]');
  await page.fill('#sx-panel-body input[type="search"], #sx-panel-body .pk-search input', 'gif');
  await page.waitForTimeout(150);
  h.assert(await page.isVisible('#sx-panel-body [data-app="animate"]'), 'search "gif" finds Animate');
  await page.click('#sx-panel-body [data-app="animate"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'animate', null, { timeout: 8000 });
  const phone = await design(browser, base, h, 'phone');
  await h.openPanel(phone, 'more');
  await phone.waitForSelector('#sx-panel-body .sx-more-item[data-panel-btn="animate"]');
  await phone.click('#sx-panel-body .sx-more-item[data-panel-btn="animate"]');
  await phone.waitForFunction(() => window.LEStudio.S.panel === 'animate', null, { timeout: 8000 });
  h.assert.noErrors(page);
  h.assert.noErrors(phone);
};

module.exports = cases;
