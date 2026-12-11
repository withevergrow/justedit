/* PDF Studio viewer speed (speed plan WS3: P1, P2, E5 for pages, the sheet seam). What these cases hold in place:
   1. page positions come from arithmetic and match the page (no offsetTop per page);
   2. a ctrl+wheel or pinch step is one transform on the stack: no page changes size until the gesture rests, and the
      point under the pointer stays under it, during and after;
   3. the first page of a file is drawn before pdf-lib and fontkit are parsed; both are in soon after, and a locked file is
      still told apart (the writer's own check has the last word);
   4. page canvases are kept near the viewport only, and a canvas drawn for another zoom is given back;
   5. a fast scroll draws nothing on the way and the page it lands on is drawn;
   6. the phone sheet opens and follows the finger by transform, with no height written per move;
   7. a plain wheel is left to the browser, and ctrl+wheel (which is also how a trackpad pinch arrives, with no key
      press before it) zooms the document from the very first event, never the browser page. */
'use strict';
const fs = require('fs');
const path = require('path');

const LONG = path.join(__dirname, 'fixtures', 'pdf-bulk', 'payslips-30.pdf');
const FORM = path.join(__dirname, 'fixtures', 'pdf-bulk', 'form-template.pdf');

async function studio(h, browser, base, viewport, file, before) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles);
  if (before) await before(page);
  const b64 = fs.readFileSync(file || LONG).toString('base64');
  await page.evaluate(async (b) => {
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    await PS.addFiles([new File([bin], 'Long.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForFunction(() => PS.S.pages.length > 0 && [...document.querySelectorAll('#ps-viewer .pv-img')].some((c) => c.width > 50));
  return page;
}
const drawn = () => [...document.querySelectorAll('#pv-stack > .pv-page')].map((p) => (p.querySelector('.pv-img').width > 50 ? 1 : 0));
const viewerMid = (page) => page.evaluate(() => { const r = document.getElementById('ps-viewer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height }; });
/* The page under a screen point, and where in it (0..1): what must stay put while zooming on that point. */
const under = (page, pt) => page.evaluate(([x, y]) => {
  const ps = [...document.querySelectorAll('#pv-stack > .pv-page')];
  for (let i = 0; i < ps.length; i++) {
    const r = ps[i].getBoundingClientRect();
    if (y >= r.top && y <= r.bottom) return { i, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
  }
  return null;
}, [pt.x, pt.y]);
const tall = (page) => page.evaluate(() => { const p = document.querySelector('#pv-stack > .pv-page'); return { style: p.style.width, w: Math.round(p.getBoundingClientRect().width), transform: document.getElementById('pv-stack').style.transform, zoom: PS.S.zoom }; });

const cases = {};

for (const vp of ['desktop', 'phone']) {
  cases[vp + ': page positions are computed, and match where the pages are (after open, zoom and rotate)'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, vp);
    const check = async (when) => {
      const r = await page.evaluate(() => ({
        calc: PS.pageTops().map(Math.round),
        real: [...document.querySelectorAll('#pv-stack > .pv-page')].map((p) => p.offsetTop)
      }));
      h.assert.equal(r.calc.length, 30, when + ': 30 page tops');
      const off = r.calc.map((v, i) => Math.abs(v - r.real[i]));
      h.assert(Math.max.apply(null, off) <= 1, when + ': computed tops match offsetTop (worst ' + Math.max.apply(null, off) + ' px): ' + r.calc.slice(0, 4) + ' / ' + r.real.slice(0, 4));
    };
    await check('open');
    await page.evaluate(() => PS.setZoom(PS.S.zoom * 1.37));
    await check('zoomed');
    await page.evaluate(() => { PS.rotatePages && PS.rotatePages([PS.S.pages[1].uid], 90); });
    await page.waitForTimeout(100);
    await check('rotated');
    await page.evaluate(() => PS.fitTo('width'));
    await check('fit');
    h.assert.noErrors(page);
  };
}

cases['desktop: a ctrl+wheel step moves one transform; pages take their size once, at rest, and the point under the mouse stays'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => PS.goTo(6, true));
  await page.waitForTimeout(300);
  const m = await viewerMid(page);
  const pt = { x: m.x + 120, y: m.y - 60 };
  await page.mouse.move(pt.x, pt.y);
  const a = await tall(page), ua = await under(page, pt);
  h.assert(ua, 'a page is under the mouse');
  await page.waitForFunction((i) => document.querySelectorAll('#pv-stack > .pv-page')[i].querySelector('.pv-img').width > 50, ua.i, { timeout: 8000 });
  const cw0 = await page.evaluate((i) => document.querySelectorAll('#pv-stack > .pv-page')[i].querySelector('.pv-img').width, ua.i);
  await page.evaluate(() => { window.__lay = 0; new PerformanceObserver((l) => { window.__lay += l.getEntries().length; }).observe({ type: 'layout-shift' }); });
  await page.keyboard.down('Control');
  for (let i = 0; i < 2; i++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(16); }
  const b = await tall(page), ub = await under(page, pt);
  h.assert(b.zoom > a.zoom * 1.5, 'the zoom changed at once: ' + a.zoom + ' to ' + b.zoom);
  h.assert.equal(b.style, a.style, 'no page was resized during the gesture');
  h.assert(/scale\(/.test(b.transform), 'the stack is shown by a transform: ' + b.transform);
  h.assert(b.w > a.w * 1.5, 'and it looks bigger: ' + a.w + ' to ' + b.w);
  h.assert(await page.evaluate(() => document.getElementById('ps-viewer').classList.contains('is-zooming')), 'the viewer says it is zooming (a class for CSS)');
  h.assert(ub && ub.i === ua.i && Math.abs(ub.fx - ua.fx) < 0.01 && Math.abs(ub.fy - ua.fy) < 0.01, 'during the gesture the point under the mouse stays: ' + JSON.stringify([ua, ub]));
  await page.keyboard.up('Control');
  await page.waitForFunction(() => !document.getElementById('pv-stack').style.transform, null, { timeout: 3000 });
  const c = await tall(page), uc = await under(page, pt);
  h.assert.equal(c.transform, '', 'at rest the transform is gone');
  h.assert(Math.abs(c.w - b.w) <= 2, 'the pages have the size the preview showed: ' + b.w + ' / ' + c.w);
  h.assert.equal(c.style, c.w + 'px', 'as a real width');
  h.assert(uc && uc.i === ua.i && Math.abs(uc.fx - ua.fx) < 0.01 && Math.abs(uc.fy - ua.fy) < 0.01, 'at rest the same point is still under the mouse: ' + JSON.stringify([ua, uc]));
  h.assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pv-stack')).getPropertyValue('--z').trim()), String(c.zoom), '--z follows');
  /* sharp again at the new zoom */
  await page.waitForFunction(([i, w]) => document.querySelectorAll('#pv-stack > .pv-page')[i].querySelector('.pv-img').width > w * 1.15, [ua.i, cw0], { timeout: 8000 });
  /* zooming far out: the pages end centred, and the preview had already put them there (no jump at rest) */
  await page.keyboard.down('Control');
  for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
  const pre = await page.evaluate(() => { const r = document.querySelector('#pv-stack > .pv-page').getBoundingClientRect(); return r.left + r.width / 2; });
  await page.keyboard.up('Control');
  await page.waitForFunction(() => !document.getElementById('pv-stack').style.transform, null, { timeout: 3000 });
  const post = await page.evaluate(() => { const r = document.querySelector('#pv-stack > .pv-page').getBoundingClientRect(); const v = document.getElementById('ps-viewer').getBoundingClientRect(); return { mid: r.left + r.width / 2, view: v.left + document.getElementById('ps-viewer').clientWidth / 2 }; });
  h.assert(Math.abs(post.mid - post.view) <= 1.5, 'zoomed out, the pages are centred: ' + JSON.stringify(post));
  h.assert(Math.abs(pre - post.mid) <= 12, 'and the preview had them there already: ' + pre + ' / ' + post.mid);
  /* the buttons and other modules still get a laid-out page when setZoom returns */
  const sync = await page.evaluate(() => { PS.setZoom(1); const p = document.querySelector('#pv-stack > .pv-page'); return { w: p.offsetWidth, want: Math.round(PS.refSize(PS.S.pages[0]).w), t: document.getElementById('pv-stack').style.transform }; });
  h.assert.equal(sync.w, sync.want, 'setZoom lays the pages out before it returns');
  h.assert.equal(sync.t, '', 'with no transform left');
  h.assert.noErrors(page);
};

cases['phone: a pinch moves one transform and lands on real sizes when the fingers lift; a tap after it hits the right page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => PS.goTo(3, true));
  await page.waitForTimeout(300);
  const m = await viewerMid(page);
  const a = await tall(page), ua = await under(page, m);
  const cdp = await page.context().newCDPSession(page);
  const pts = (d) => [{ x: m.x - d, y: m.y, id: 1 }, { x: m.x + d, y: m.y, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(40) });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(40 + i * 8) }); await page.waitForTimeout(16); }
  const b = await tall(page), ub = await under(page, m);
  h.assert(b.zoom > a.zoom * 1.8, 'pinched in: ' + a.zoom + ' to ' + b.zoom);
  h.assert.equal(b.style, a.style, 'no page was resized under the fingers');
  h.assert(/scale\(/.test(b.transform), 'a transform shows it: ' + b.transform);
  h.assert(ub && ub.i === ua.i && Math.abs(ub.fx - ua.fx) < 0.02 && Math.abs(ub.fy - ua.fy) < 0.02, 'the point between the fingers stays: ' + JSON.stringify([ua, ub]));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(60);
  const c = await tall(page), uc = await under(page, m);
  h.assert.equal(c.transform, '', 'fingers up: the transform is gone at once');
  h.assert(Math.abs(c.w - b.w) <= 2, 'and the pages have that size: ' + b.w + ' / ' + c.w);
  h.assert(uc && uc.i === ua.i && Math.abs(uc.fx - ua.fx) < 0.02 && Math.abs(uc.fy - ua.fy) < 0.02, 'with the same point in the middle: ' + JSON.stringify([ua, uc]));
  h.assert.equal(await page.evaluate(() => PS.S.fit), null, 'a pinch leaves fit-to-width');
  h.assert.noErrors(page);
};

cases['open: the first page is drawn before pdf-lib and fontkit are parsed; both follow by themselves; saving still works'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', LONG, async (p) => {
    await p.evaluate(() => {
      window.__atFirst = null;
      const look = () => {
        if (window.__atFirst) return;
        const c = [...document.querySelectorAll('#ps-viewer .pv-img')].some((x) => x.width > 50);
        if (c) window.__atFirst = { pdflib: !!window.PDFLib, fontkit: !!window.fontkit, pdfjs: !!window.pdfjsLib };
        else requestAnimationFrame(look);
      };
      new MutationObserver(look).observe(document.getElementById('pv-stack'), { childList: true, subtree: true });
    });
  });
  await page.waitForFunction(() => window.__atFirst);
  const at = await page.evaluate(() => window.__atFirst);
  h.assert(at.pdfjs && !at.pdflib && !at.fontkit, 'only the reader was needed for the first page: ' + JSON.stringify(at));
  await page.waitForFunction(() => window.PDFLib && window.fontkit, null, { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const doc = PS.S.docs[Object.keys(PS.S.docs)[0]];
    await LE.pdf.ready();
    await doc.checked();
    const out = await PS.buildPdf({}).catch((e) => ({ err: String(e) }));
    const bytes = out && (out.bytes || out);
    return { encrypted: doc.encrypted, bytes: bytes && bytes.length || 0, err: out && out.err };
  });
  h.assert.equal(r.encrypted, false, 'a plain file is not called locked');
  h.assert(!r.err && r.bytes > 1000, 'and it builds: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['open: a locked PDF is still told apart when the writer loads late (the same answer as a full open)'] = async ({ browser, base, h }) => {
  /* make a locked copy on one page, where everything is loaded ... */
  const PW = 'harbour-lamp-27';
  const maker = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await h.need(maker, ['bulk']);
  await maker.waitForFunction(() => window.LE && LE.pdfBulk);
  const made = await maker.evaluate(async ([src, pw]) => {
    const bin = Uint8Array.from(atob(src), (c) => c.charCodeAt(0));
    const enc = await LE.pdfBulk.protect(bin, { userPassword: pw });
    let s = ''; for (let i = 0; i < enc.length; i += 0x8000) s += String.fromCharCode.apply(null, enc.subarray(i, i + 0x8000));
    const full = await LE.pdf.open(enc.slice(0), { name: 'x.pdf', password: pw });
    const plain = await LE.pdf.open(bin.slice(0), { name: 'y.pdf', deferCheck: true });   /* pdf-lib is in: nothing is put off */
    return { b: btoa(s), full: full.encrypted, plain: plain.encrypted, plainSame: (await plain.checked()) === plain };
  }, [fs.readFileSync(FORM).toString('base64'), PW]);
  await maker.close();
  h.assert.equal(made.full, true, 'the full open calls it locked');
  h.assert(made.plain === false && made.plainSame, 'a plain file with the writer already in: checked at once');
  /* ... and open it in a fresh studio, where pdf-lib is not in yet: the password box, then the page */
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles);
  h.assert(!(await page.evaluate(() => !!window.PDFLib)), 'pdf-lib is not loaded before a file is');
  await page.evaluate((b) => {
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    window.__adding = PS.addFiles([new File([bin], 'Locked.pdf', { type: 'application/pdf' })]);
  }, made.b);
  await page.waitForSelector('#ps-dialog[open] input[type=password]', { timeout: 10000 });
  await page.fill('#ps-dialog[open] input[type=password]', PW);
  await page.keyboard.press('Enter');
  const r = await page.evaluate(async () => {
    await window.__adding;
    const doc = PS.S.docs[Object.keys(PS.S.docs)[0]];
    const early = doc && doc.encrypted;
    await LE.pdf.ready();
    return { pages: PS.S.pages.length, early, after: doc && doc.encrypted, settled: doc && (await doc.settled) === doc, lib: !!window.PDFLib };
  });
  h.assert(r.pages >= 1, 'the locked file opened with its password: ' + JSON.stringify(r));
  h.assert.equal(r.early, true, 'the reader already says it is locked');
  h.assert(r.after === true && r.lib, 'and the writer agrees once it is in');
  h.assert(r.settled, 'doc.settled resolves with the document');
  await page.waitForFunction(() => /encrypted/i.test(document.body.innerText), null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['memory: page canvases are kept near the viewport only, and a canvas drawn for another zoom is given back'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const mp = () => page.evaluate(() => Math.round([...document.querySelectorAll('#ps-viewer canvas')].reduce((s, c) => s + c.width * c.height, 0) / 1e4) / 100);
  await page.waitForTimeout(1500);
  const open = await mp();
  /* walk to the end, a page at a time (slow enough that every page is drawn) */
  for (let i = 1; i < 30; i += 2) { await page.evaluate((n) => PS.goTo(n, true), i); await page.waitForTimeout(260); }
  await page.waitForTimeout(1200);
  const end = await page.evaluate(drawn);
  const kept = end.reduce((s, x) => s + x, 0);
  h.assert(end[29] === 1, 'the last page is drawn');
  h.assert(end[0] === 0 && end[10] === 0, 'pages far behind gave their canvas back: ' + end.join(''));
  h.assert(kept <= 9, 'at most the pages near the screen keep a canvas: ' + kept + ' (' + end.join('') + ')');
  /* zoom far in, then back: the big canvases do not stay */
  await page.evaluate(() => PS.setZoom(5));
  await page.waitForTimeout(1500);
  const big = await mp();
  await page.evaluate(() => PS.fitTo('width'));
  await page.waitForFunction(() => [...document.querySelectorAll('#pv-stack > .pv-page')].every((p) => { const c = p.querySelector('.pv-img'); return c.width <= 1 || c.width <= p.offsetWidth * 1.05; }), null, { timeout: 10000 });
  const back = await mp();
  h.assert(big > 0 && back <= open * 1.5, 'megapixels after scrolling and zooming stay near the count after open: ' + open + ' at open, ' + big + ' zoomed in, ' + back + ' after');
  /* and a page that was let go is drawn again when it comes back */
  await page.evaluate(() => PS.goTo(0, true));
  await page.waitForFunction(() => document.querySelector('#pv-stack > .pv-page .pv-img').width > 50, null, { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['scroll: a flight draws nothing on the way; the page it lands on is drawn; reading speed draws as it goes'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.waitForTimeout(800);
  const m = await viewerMid(page);
  await page.mouse.move(m.x, m.y);
  /* 60 wheel steps of 240 px in about a second: far past reading speed */
  let sawFlight = false;
  for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(16); if (i % 10 === 9) sawFlight = sawFlight || await page.evaluate(() => PS.flying()); }
  h.assert(sawFlight, 'the viewer knows it is flying');
  const mid = await page.evaluate(drawn);
  h.assert(mid.slice(6, 26).reduce((s, x) => s + x, 0) <= 4, 'pages passed in flight were not drawn: ' + mid.join(''));
  await page.waitForFunction(() => !PS.flying(), null, { timeout: 3000 });
  await page.waitForFunction(() => { const v = document.getElementById('ps-viewer').getBoundingClientRect(); return [...document.querySelectorAll('#pv-stack > .pv-page')].filter((p) => { const r = p.getBoundingClientRect(); return r.bottom > v.top && r.top < v.bottom; }).every((p) => p.querySelector('.pv-img').width > 50); }, null, { timeout: 8000 });
  const st = await page.evaluate(() => ({ cur: PS.S.current, top: document.getElementById('ps-viewer').scrollTop, label: document.getElementById('ps-page-input').value }));
  h.assert(st.top > 5000 && st.cur >= 5, 'it scrolled, and the page number followed: ' + JSON.stringify(st));
  h.assert.equal(st.label, String(st.cur + 1), 'the page box shows the page');
  /* a slow scroll back (one notch every 120 ms) is a read, not a flight */
  let flew = false;
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(120); flew = flew || await page.evaluate(() => PS.flying()); }
  h.assert(!flew, 'reading speed is not a flight');
  h.assert.noErrors(page);
};

cases['wheel: a plain wheel is left to the browser; ctrl+wheel zooms the document from the first event, never the browser page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const m = await viewerMid(page);
  await page.mouse.move(m.x, m.y);
  await page.evaluate(() => {
    window.__w = [];
    document.addEventListener('wheel', (e) => { window.__w.push({ ctrl: e.ctrlKey, prevented: e.defaultPrevented }); }, { passive: true });
  });
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(200);
  /* a trackpad pinch arrives as ctrl+wheel with no key press before it: it must be caught from the very first event */
  const cdp = await page.context().newCDPSession(page);
  const z0 = await page.evaluate(() => PS.S.zoom);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: m.x, y: m.y, deltaX: 0, deltaY: -100, modifiers: 2 });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ w: window.__w, zoom: PS.S.zoom, top: document.getElementById('ps-viewer').scrollTop, vv: window.visualViewport ? window.visualViewport.scale : 1 }));
  h.assert(r.w.length >= 1 && r.w[0].ctrl === false && r.w[0].prevented === false, 'a plain wheel is left to the browser: ' + JSON.stringify(r.w));
  h.assert(r.top > 100, 'and the viewer scrolled: ' + r.top);
  h.assert(r.zoom > z0, 'ctrl+wheel zoomed the document: ' + z0 + ' to ' + r.zoom);
  h.assert.equal(r.vv, 1, 'not the browser page');
  h.assert.noErrors(page);
};

cases['phone sheet: opens by transform, the grip follows the finger with no height written per move, and closes'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => PS.openPanel('edit'));
  await page.waitForFunction(() => document.getElementById('ps-panel').getAttribute('data-snap') === 'half');
  await page.waitForTimeout(500);
  const a = await page.evaluate(() => { const p = document.getElementById('ps-panel'); const r = p.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), inlineH: p.style.height, vis: getComputedStyle(p).visibility, motion: !!(window.LE.motion && window.LE.motion.sheet), tp: getComputedStyle(p).transitionProperty }; });
  h.assert.equal(a.vis, 'visible', 'the sheet is open');
  h.assert(a.top > 100 && a.top < 700, 'at half height: ' + JSON.stringify(a));
  h.assert(!/height/.test(a.tp), 'the sheet has no height transition: ' + a.tp);
  /* drag the grip up: every move is a transform; style.height is written at most once (the box is lifted once) */
  const g = await page.evaluate(() => { const r = document.getElementById('ps-sheet-handle').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.evaluate(() => {
    const p = document.getElementById('ps-panel');
    window.__hw = 0; window.__tw = 0; let lastH = p.style.height, lastT = p.style.transform;
    window.__mo = new MutationObserver(() => { if (p.style.height !== lastH) { lastH = p.style.height; window.__hw++; } if (p.style.transform !== lastT) { lastT = p.style.transform; window.__tw++; } });
    window.__mo.observe(p, { attributes: true, attributeFilter: ['style'] });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y }] });
  for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: g.x, y: g.y - i * 12 }] }); await page.waitForTimeout(18); }
  const mid = await page.evaluate(() => ({ top: Math.round(document.getElementById('ps-panel').getBoundingClientRect().top), hw: window.__hw, tw: window.__tw }));
  if (a.motion) {
    h.assert(mid.top < a.top - 100, 'the sheet followed the finger up: ' + a.top + ' to ' + mid.top);
    h.assert(mid.hw <= 1, 'height was written at most once during the drag (the lift), not per move: ' + mid.hw);
    h.assert(mid.tw >= 5, 'the moves were transforms: ' + mid.tw);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => document.getElementById('ps-panel').getAttribute('data-snap') === 'full', null, { timeout: 3000 });
  await page.waitForTimeout(600);
  const full = await page.evaluate(() => { const p = document.getElementById('ps-panel'); return { top: Math.round(p.getBoundingClientRect().top), inlineH: p.style.height, inlineT: p.style.transform, moving: p.classList.contains('le-moving') }; });
  h.assert(full.top < a.top - 60, 'released high: the sheet is full: ' + JSON.stringify(full));
  h.assert(!full.inlineH && !full.inlineT && !full.moving, 'at rest nothing is left inline: ' + JSON.stringify(full));
  await page.evaluate(() => PS.setSheet('closed'));
  await page.waitForTimeout(700);
  const closed = await page.evaluate(() => { const p = document.getElementById('ps-panel'); return { snap: p.getAttribute('data-snap'), panel: PS.S.panel, vis: getComputedStyle(p).visibility, open: document.body.classList.contains('ps-sheet-open') }; });
  h.assert.equal(closed.snap, 'closed');
  h.assert.equal(closed.panel, '', 'closing the sheet closes its panel');
  h.assert(closed.vis === 'hidden' && !closed.open, 'and it is out of the way: ' + JSON.stringify(closed));
  h.assert.noErrors(page);
};

for (const url of ['/convert-pdf/', '/convert-to-pdf/']) {
  cases['convert pages: the tab switcher asks for no layout while the page starts (' + url + '), and still lands on the right tab'] = async ({ browser, base, h }) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    /* Count layout reads on the tab bar made while DOMContentLoaded handlers run (the page's scripts starting). */
    await page.addInitScript(() => {
      window.__reads = { starting: 0, later: 0 };
      let starting = true, observing = false;
      /* A ResizeObserver reports after the browser's own layout, so a read there costs nothing; on a busy machine it can come before the scripts are all done. */
      const RO = window.ResizeObserver;
      window.ResizeObserver = class extends RO { constructor(fn) { super((l, o) => { observing = true; try { fn(l, o); } finally { observing = false; } }); } };
      document.addEventListener('DOMContentLoaded', () => { setTimeout(() => { starting = false; }, 0); });
      ['clientWidth', 'offsetWidth', 'offsetLeft'].forEach((k) => {
        const proto = k === 'clientWidth' ? Element.prototype : HTMLElement.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, k);
        Object.defineProperty(proto, k, { configurable: true, get() {
          if (this.closest && this.closest('[data-cv-tabs]')) { if (starting && !observing) window.__reads.starting++; else window.__reads.later++; }
          return desc.get.call(this);
        } });
      });
    });
    await page.goto(base + url);
    await page.waitForSelector('[data-cv-tabs].is-live', { timeout: 10000 });
    const r = await page.evaluate(() => {
      const nav = document.querySelector('[data-cv-tabs]');
      const cur = nav.querySelector('a.cv-tab[aria-current="page"]');
      const m = /inset\(0px (\d+(?:\.\d+)?)px 0px (\d+(?:\.\d+)?)px/.exec(getComputedStyle(nav.querySelector('.cv-tabs-on')).clipPath) || [];
      return { reads: window.__reads, left: +m[2], right: +m[1], want: { left: cur.offsetLeft, right: nav.clientWidth - cur.offsetLeft - cur.offsetWidth } };
    });
    h.assert.equal(r.reads.starting, 0, 'no layout read on the tabs while the scripts start: ' + JSON.stringify(r.reads));
    h.assert(r.reads.later > 0, 'the highlight was measured after the first layout: ' + JSON.stringify(r.reads));
    h.assert(Math.abs(r.left - r.want.left) <= 1 && Math.abs(r.right - r.want.right) <= 1, 'the highlight sits on the current tab: ' + JSON.stringify(r));
    h.assert(!errors.length, 'no errors: ' + errors.join(' | '));
    await ctx.close();
  };
}

module.exports = cases;
