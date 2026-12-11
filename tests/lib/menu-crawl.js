/* The menu crawl: every menu, sheet, dialog, popover, drawer, dropdown, accordion and tab on a page, opened by a real
   touch and judged by what is on the screen (tests/qa/menu-crawl.js runs it over the site, tests/menus.test.js over a few
   pages). Nothing here asks the page whether it thinks it is open: a surface counts as shown when hiding it changes the
   pixels where it lies, as on top when a touch at its points would land in it, and as scrollable when a finger dragged
   from nine points moves it to its end and back.

   What one opening goes through (depth 'open' stops after 3; 'full' does all):
     1 tap the opener (touchscreen), wait for the page to rest
     2 find what came up: a dialog, a popover, a new layer, the region the opener controls, a details body, a tab's panel
     3 pixels: shown, whole, on top, first row and close button in view, opens at its top; then close it and compare the
       page with how it was (locks, inert, focus, scroll position, classes left behind)
     4 nine fingers (3 x 3) drag up from its scroller: each must scroll it or lift the sheet; one goes on to the very end
       and back; the page behind must not move. In every engine the same points are also read for touch-action
     5 a field: 16 px type (iOS zooms the page under that), still in view with the keyboard's room taken away, takes text
     6 closes by its button, the backdrop, Escape and Back; opened and closed five times fast it still shows
     7 the phone is turned while it is open, and turned back
   WebKit has no touch drag in Playwright: step 4 there is the reading of touch-action only. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

/* ---------- in the page ---------- */
function install() {
  if (window.__mc) return;
  var gen = 0;
  function vis(e) {
    if (!e || !e.isConnected) return false;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(e);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  function rectOf(e) { var r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }
  function name(e) {
    if (!e) return '-';
    var c = typeof e.className === 'string' ? e.className : (e.className && e.className.baseVal) || '';
    return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (c ? '.' + c.trim().split(/\s+/).slice(0, 2).join('.') : '');
  }
  function label(e) {
    var t = (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.value || '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 40) || name(e);
  }
  function isLayer(e, cs) {
    if (e.tagName === 'DIALOG') return e.open;
    if (e.hasAttribute('popover')) { try { return e.matches(':popover-open'); } catch (err) { return false; } }
    var role = e.getAttribute('role');
    if (role === 'dialog' || role === 'menu' || role === 'listbox' || role === 'alertdialog') return true;
    if (cs.position === 'fixed') return true;
    if (cs.position === 'absolute' && cs.zIndex !== 'auto' && +cs.zIndex >= 2) return true;
    return false;
  }
  function layers() {
    var out = [], all = document.body.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.tagName === 'svg' || e.tagName === 'path') continue;
      var cs = getComputedStyle(e);
      if (cs.display === 'none') continue;
      if (!isLayer(e, cs)) continue;
      var r = e.getBoundingClientRect();
      var shown = cs.visibility !== 'hidden' && r.width >= 120 && r.height >= 40 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      out.push([e, shown]);
    }
    return out;
  }
  function chainOpacity(e) { var o = 1; for (; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return Math.round(o * 100) / 100; }
  function scrollerIn(s) {
    var best = null, bestRoom = 8, list = [s].concat([].slice.call(s.getElementsByTagName('*')));
    for (var i = 0; i < list.length; i++) {
      var e = list[i], room = e.scrollHeight - e.clientHeight;
      if (room <= bestRoom || e.clientHeight < 60) continue;
      var oy = getComputedStyle(e).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && vis(e)) { best = e; bestRoom = room; }
    }
    return best;
  }
  function inside(a, b) { return !!(a && b && (a === b || b.contains(a))); }
  function hits(e, x, y) { var t = document.elementFromPoint(x, y); return inside(t, e) || inside(e, t); }
  function clearMarks(all) {
    ['data-mc-first', 'data-mc-close', 'data-mc-sc', 'data-mc-field'].concat(all ? ['data-mc-s'] : []).forEach(function (k) { [].forEach.call(document.querySelectorAll('[' + k + ']'), function (n) { n.removeAttribute(k); }); });
  }
  window.__mc = {
    /* everything that might open something, one or two of a kind */
    openers: function (max, per) {
      var sel = 'button, [role="button"], summary, [role="tab"], [aria-haspopup], [aria-expanded], [popovertarget], [data-menu], [data-search]';
      var seen = {}, out = [], all = document.querySelectorAll(sel), n = 0;
      for (var i = 0; i < all.length && out.length < max; i++) {
        var e = all[i];
        if (!vis(e) || e.disabled || e.closest('[inert]') || e.closest('dialog[open]')) continue;
        if (e.tagName === 'A' && !e.hasAttribute('aria-haspopup') && !e.hasAttribute('aria-expanded')) continue;
        if (e.type === 'submit' || e.closest('label') && e.closest('label').querySelector('input[type=file]')) continue;
        if (e.querySelector && e.querySelector('input[type=file]')) continue;
        var strong = e.matches('summary, [role="tab"], [aria-haspopup], [aria-expanded], [popovertarget], [data-menu], [data-search], [aria-controls]');
        var c = typeof e.className === 'string' ? e.className.replace(/\b(is-[\w-]+|active|on|open|selected|current)\b/g, '').trim() : '';
        var sig = e.tagName + '.' + c + (strong ? '!' : '') + (c ? '' : ':' + label(e));
        seen[sig] = (seen[sig] || 0) + 1;
        if (seen[sig] > per) continue;
        e.setAttribute('data-mc', String(++n));
        out.push({ id: n, sig: sig, label: label(e), strong: strong, name: name(e) });
      }
      return out;
    },
    /* bring an opener into reach; say where to touch it */
    aim: function (id) {
      var e = document.querySelector('[data-mc="' + id + '"]');
      if (!e || !vis(e)) return null;
      var r = e.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight - 20) { e.scrollIntoView({ block: 'center', inline: 'nearest' }); r = e.getBoundingClientRect(); }
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return null;
      return { x: Math.round(x), y: Math.round(y), reach: hits(e, x, y), over: name(document.elementFromPoint(x, y)) };
    },
    /* before the tap: what is on screen now */
    snap: function (id) {
      gen++;
      layers().forEach(function (p) { p[0].__mcVis = p[1] ? gen : 0; p[0].__mcSeen = gen; });
      var e = document.querySelector('[data-mc="' + id + '"]');
      window.__mcBefore = e ? { exp: e.getAttribute('aria-expanded'), sel: e.getAttribute('aria-selected'), pressed: e.getAttribute('aria-pressed') } : {};
      clearMarks(true);
      return gen;
    },
    /* after the tap: what came up */
    found: function (id) {
      var e = document.querySelector('[data-mc="' + id + '"]'), fresh = [], s = null, kind = '';
      layers().forEach(function (p) { if (p[1] && p[0].__mcVis !== gen && !p[0].closest('.toast, .le-fb, .le-fb-note, [data-fb-layer], .le-wave, [role="status"], [role="tooltip"], .pv-ov, .ps-page, .pv-page, canvas') && !/le-fb|toast|tooltip|le-orb|le-wave/.test(p[0].className)) fresh.push(p[0]); });
      fresh = fresh.filter(function (a) { return !fresh.some(function (b) { return b !== a && b.contains(a); }); });
      var top = fresh.filter(function (a) { return a.tagName === 'DIALOG' || a.hasAttribute('popover'); })[0];
      if (top) { s = top; kind = top.tagName === 'DIALOG' ? 'dialog' : 'popover'; }
      if (!s && fresh.length) {
        fresh.sort(function (a, b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return rb.width * rb.height - ra.width * ra.height; });
        /* a scrim comes up with its sheet: the sheet is the one with things in it */
        s = fresh.filter(function (a) { return a.querySelector('button, a, input, li, p, h2, h3'); })[0] || fresh[0];
        kind = 'layer';
      }
      var b = window.__mcBefore || {};
      if (!s && e) {
        if (e.tagName === 'SUMMARY' && e.parentElement.open) { s = e.parentElement; kind = 'details'; }
        var ctl = e.getAttribute('aria-controls'), tgt = ctl && document.getElementById(ctl);
        if (!s && tgt && vis(tgt) && (e.getAttribute('aria-expanded') === 'true' || e.getAttribute('aria-selected') === 'true') && (b.exp !== e.getAttribute('aria-expanded') || b.sel !== e.getAttribute('aria-selected'))) { s = tgt; kind = e.getAttribute('role') === 'tab' ? 'tab' : 'region'; }
      }
      var said = e && ((e.getAttribute('aria-expanded') === 'true' && b.exp !== 'true') ? 'expanded' : (e.getAttribute('aria-selected') === 'true' && b.sel !== 'true') ? 'selected' : '');
      if (!s) return { none: true, said: said, url: location.href };
      s.setAttribute('data-mc-s', '1');
      return { kind: kind, name: name(s), said: said, modal: s.tagName === 'DIALOG' && s.matches(':modal'), url: location.href };
    },
    /* the surface, measured */
    measure: function () {
      var s = document.querySelector('[data-mc-s]');
      if (!s || !vis(s)) return { gone: true };
      clearMarks(false);
      var r = s.getBoundingClientRect(), cs = getComputedStyle(s), vw = innerWidth, vh = innerHeight;
      var layer = s.tagName === 'DIALOG' || s.hasAttribute('popover') || cs.position === 'fixed' || cs.position === 'absolute';
      var out = { rect: rectOf(s), layer: layer, opacity: chainOpacity(s), vw: vw, vh: vh, scrollY: Math.round(scrollY) };
      out.cut = layer && (r.top < -1 || r.left < -1 || r.bottom > vh + 1 || r.right > vw + 1) ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(',') : '';
      /* on top: five points of the part in view */
      var x0 = Math.max(0, r.left), x1 = Math.min(vw, r.right), y0 = Math.max(0, r.top), y1 = Math.min(vh, r.bottom), under = [];
      [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.8], [0.8, 0.8]].forEach(function (p) {
        var x = x0 + (x1 - x0) * p[0], y = y0 + (y1 - y0) * p[1], t = document.elementFromPoint(x, y);
        if (!inside(t, s)) under.push(name(t));
      });
      out.covered = under;
      /* the first thing in it, and the way out */
      var first = null, list = s.querySelectorAll('h1, h2, h3, [role="heading"], input:not([type=hidden]), button, a[href], li, label, p, summary');
      for (var i = 0; i < list.length; i++) if (vis(list[i]) && chainOpacity(list[i]) > 0.1) { first = list[i]; break; }
      if (first) { var fr = first.getBoundingClientRect(); first.setAttribute('data-mc-first', '1'); out.first = { name: name(first), rect: rectOf(first), inView: fr.top >= -1 && fr.bottom <= vh + 1 && fr.left >= -1 && fr.right <= vw + 1, reach: hits(first, fr.left + fr.width / 2, fr.top + Math.min(fr.height / 2, 20)) }; }
      var close = null, bs = s.querySelectorAll('button, [role="button"], a');
      for (i = 0; i < bs.length && !close; i++) {
        var b = bs[i], t = ((b.getAttribute('aria-label') || '') + ' ' + (b.innerText || '') + ' ' + (b.getAttribute('title') || '')).trim();
        if (vis(b) && (/^(close|done|cancel|dismiss|not now|no thanks|got it|ok|back)\b/i.test(t) || b.hasAttribute('data-close') || /\bclose\b/i.test(b.getAttribute('aria-label') || '') || /(^|[\s-_])close($|[\s-_])/.test(typeof b.className === 'string' ? b.className : ''))) close = b;
      }
      if (close) { var cr = close.getBoundingClientRect(); close.setAttribute('data-mc-close', '1'); out.close = { name: name(close), label: label(close), rect: rectOf(close), inView: cr.top >= -1 && cr.bottom <= vh + 1 && cr.left >= -1 && cr.right <= vw + 1, reach: hits(close, cr.left + cr.width / 2, cr.top + cr.height / 2), x: Math.round(cr.left + cr.width / 2), y: Math.round(cr.top + cr.height / 2) }; }
      /* opens at its top */
      var mid = [];
      [s].concat([].slice.call(s.getElementsByTagName('*'))).forEach(function (n) { if (n.scrollTop > 2 && n.scrollHeight > n.clientHeight + 4 && vis(n)) mid.push(name(n) + ' at ' + Math.round(n.scrollTop)); });
      out.midway = mid;
      var sc = scrollerIn(s);
      if (sc) { sc.setAttribute('data-mc-sc', '1'); var q = sc.getBoundingClientRect(); out.scroller = { name: name(sc), rect: rectOf(sc), room: sc.scrollHeight - sc.clientHeight, top: Math.round(sc.scrollTop), contain: getComputedStyle(sc).overscrollBehaviorY }; }
      var f = null, fs = s.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([type=button]):not([type=submit]), textarea');
      for (i = 0; i < fs.length && !f; i++) if (vis(fs[i]) && !fs[i].disabled && !fs[i].readOnly) f = fs[i];
      if (f) { f.setAttribute('data-mc-field', '1'); var q2 = f.getBoundingClientRect(); out.field = { name: name(f), rect: rectOf(f), font: parseFloat(getComputedStyle(f).fontSize), x: Math.round(q2.left + q2.width / 2), y: Math.round(q2.top + q2.height / 2) }; }
      return out;
    },
    /* a point in the scroller: what is under a finger there, and may it scroll */
    point: function (x, y) {
      var sc = document.querySelector('[data-mc-sc]'), s = document.querySelector('[data-mc-s]'), t = document.elementFromPoint(x, y);
      if (!t || !s || !inside(t, s)) return { out: true, name: name(t) };
      var dead = '', n = t;
      for (; n && n.nodeType === 1; n = n.parentElement) {
        var ta = getComputedStyle(n).touchAction;
        if (ta === 'none' || (/pan-x/.test(ta) && !/pan-y/.test(ta))) { var r = n.getBoundingClientRect(); dead = name(n) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' touch-action:' + ta; break; }
        if (n === s) break;
      }
      return { name: name(t), range: t.tagName === 'INPUT' && t.type === 'range', dead: dead, small: dead && n ? (function () { var r = n.getBoundingClientRect(); return r.width * r.height <= 72 * 72 || /grip|handle|thumb|knob|grab/.test(String(n.className)); })() : false };
    },
    at: function () {
      var sc = document.querySelector('[data-mc-sc]'), s = document.querySelector('[data-mc-s]');
      if (!s || !vis(s)) return { gone: true, scrollY: Math.round(scrollY) };
      var r = s.getBoundingClientRect();
      return { top: Math.round(r.top), h: Math.round(r.height), st: sc ? Math.round(sc.scrollTop) : 0, room: sc ? sc.scrollHeight - sc.clientHeight : 0, scrollY: Math.round(scrollY) };
    },
    rewind: function () { var sc = document.querySelector('[data-mc-sc]'); if (sc) sc.scrollTop = 0; },
    hide: function (what, on) {
      var e = document.querySelector(what === 'surface' ? '[data-mc-s]' : what === 'first' ? '[data-mc-first]' : '[data-mc-close]');
      if (e) { if (on) e.style.setProperty('visibility', 'hidden', 'important'); else e.style.removeProperty('visibility'); }
    },
    /* the page as a whole: what an open thing may leave behind */
    state: function (id) {
      var e = id ? document.querySelector('[data-mc="' + id + '"]') : null, h = document.documentElement, b = document.body, a = document.activeElement;
      var open = 0;
      try { open = [].filter.call(document.querySelectorAll(':popover-open'), function (n) { return !/le-fb|le-orb|le-wave|toast/.test(String(n.className)); }).length; } catch (err) {}
      return {
        dialogs: document.querySelectorAll('dialog[open]').length, pops: open, inert: [].filter.call(document.querySelectorAll('[inert]'), function (n) { var r = n.getBoundingClientRect(); return r.width * r.height > 12000; }).length,
        hidden: document.querySelectorAll('main[aria-hidden="true"], header[aria-hidden="true"], .le-app[aria-hidden="true"], .le-main[aria-hidden="true"]').length,
        lock: getComputedStyle(h).overflowY + '/' + getComputedStyle(b).overflowY + '/' + getComputedStyle(b).position + '/' + (b.style.top || '') + '/' + getComputedStyle(b).touchAction,
        /* classes that say where the page is scrolled to or how it was last touched are not left-overs */
        cls: (h.className + ' ' + b.className).split(/\s+/).filter(function (c) { return c && !/^(le-kbd|lh-still|lh-marquee-on|hp-hero-on|rl-cta-on|le-panelux|[a-z]+-hero-on|le-scrolled|is-scrolled|le-touch|le-mouse)$/.test(c); }).sort().join(' '), scrollY: Math.round(scrollY),
        top: e && vis(e) ? Math.round(e.getBoundingClientRect().top) : null,
        focus: e ? inside(a, e) : false, active: name(a), surface: !!(document.querySelector('[data-mc-s]') && vis(document.querySelector('[data-mc-s]'))),
        reach: e && vis(e) ? (function () { var r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight ? true : hits(e, r.left + r.width / 2, r.top + r.height / 2); })() : true
      };
    },
    outside: function () {
      /* a point of the screen that is not the surface: where a tap on the backdrop goes */
      var s = document.querySelector('[data-mc-s]');
      if (!s) return null;
      var r = s.getBoundingClientRect(), pts = [[innerWidth / 2, 12], [12, innerHeight / 2], [innerWidth - 12, innerHeight / 2], [innerWidth / 2, innerHeight - 12], [12, 12]];
      for (var i = 0; i < pts.length; i++) { var x = pts[i][0], y = pts[i][1]; if (x < r.left - 6 || x > r.right + 6 || y < r.top - 6 || y > r.bottom + 6) return { x: Math.round(x), y: Math.round(y) }; }
      return null;
    }
  };
}

/* ---------- pixels (a page of the lab browser does the counting) ---------- */
async function lab(chromium) {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<canvas id="a"></canvas><canvas id="b"></canvas>');
  async function diff(bufA, bufB, rect) {
    return p.evaluate(async ([a, b, r]) => {
      async function px(src, id) { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + src)).blob()); const c = document.getElementById(id); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return { x, w: im.width, h: im.height }; }
      const A = await px(a, 'a'), B = await px(b, 'b');
      const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(A.w, r.x + r.w), y1 = Math.min(A.h, r.y + r.h);
      if (x1 - x0 < 2 || y1 - y0 < 2) return { share: 0, area: 0 };
      const da = A.x.getImageData(x0, y0, x1 - x0, y1 - y0).data, db = B.x.getImageData(x0, y0, x1 - x0, y1 - y0).data;
      let n = 0;
      for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) > 10 || Math.abs(da[i + 1] - db[i + 1]) > 10 || Math.abs(da[i + 2] - db[i + 2]) > 10) n++;
      return { share: n / (da.length / 4), area: (x1 - x0) * (y1 - y0) };
    }, [bufA.toString('base64'), bufB.toString('base64'), rect]);
  }
  return { diff, close: () => b.close() };
}

/* ---------- fingers ---------- */
async function drag(page, from, to, opts) {
  opts = opts || {};
  const cdp = await page.context().newCDPSession(page);
  const pt = (p) => [{ x: Math.round(p.x), y: Math.round(p.y), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  const n = opts.steps || 8;
  for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n }) }); await page.waitForTimeout(12); }
  await page.waitForTimeout(opts.hold == null ? 160 : opts.hold);   /* the finger rests before it lifts: no fling, so the next tap is a tap */
  const seen = opts.probe ? await opts.probe() : null;   /* what the screen shows with the finger still down */
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(opts.rest == null ? 380 : opts.rest);
  return seen;
}

const slug = (s) => String(s).replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 48) || 'home';

/* A file for a page that works on one: its first file field gets a photo or a PDF, by what it accepts. */
async function giveFile(page) {
  const inp = await page.$('main input[type=file], body input[type=file]');
  if (!inp) return false;
  const acc = (await inp.getAttribute('accept')) || '';
  const pdf = path.join(ROOT, 'scripts', 'fixtures', 'sample.pdf');
  const photo = path.join(ROOT, 'assets', 'photos', 'collage', 'arch-01.jpg');
  const f = /pdf/.test(acc) && !/image|jpe?g|png/.test(acc) ? pdf : photo;
  if (!fs.existsSync(f)) return false;
  try { await inp.setInputFiles(f); } catch (e) { return false; }
  await page.waitForTimeout(2500);
  return true;
}

/* Pages whose menus only exist with work open: how to get there. */
const PREP = {
  '/pdf-studio/': async (page) => {
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles, null, { timeout: 60000 });
    const b64 = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'pdf-bulk', 'form-template.pdf')).toString('base64');
    await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await window.PS.addFiles([new File([bin], 'Form.pdf', { type: 'application/pdf' })]); }, b64);
    await page.waitForSelector('.ps-page canvas, .ps-pages canvas, canvas', { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
  },
  '/recipes/studio/': async (page) => {
    await page.waitForSelector('#rx-samples button', { timeout: 20000 });
    await page.tap('#rx-samples button');
    await page.waitForTimeout(2500);
    const tiles = await page.$$('.rx-tile');
    if (tiles[1]) { await tiles[1].tap(); await page.waitForTimeout(2000); }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
};

/* ---------- one page ---------- */
async function crawlPage(o) {
  /* o: { browser, engine, base, url, size: [w, h], theme, depth, lab, out, max, per, file, prep, log } */
  const [w, h] = o.size, engine = o.engine || 'chromium', full = o.depth === 'full';
  const ctx = await o.browser.newContext({
    viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: o.theme === 'dark' ? 'dark' : 'light', reducedMotion: 'no-preference',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
  });
  await ctx.addInitScript((t) => { try { localStorage.setItem('le-theme', t); localStorage.setItem('it-theme', t); localStorage.setItem('le-welcome-seen', '1'); } catch (e) {} }, o.theme === 'dark' ? 'dark' : 'light');
  const res = { url: o.url, size: w + 'x' + h, theme: o.theme || 'light', engine, surfaces: [], faults: [], notes: [], errors: [], taps: 0 };
  const tag = slug(o.url) + (o.file ? '+file' : '') + '__' + w + 'x' + h + '-' + (o.theme === 'dark' ? 'dark' : 'light') + '-' + engine;
  const fault = (s, what, detail) => { res.faults.push({ surface: s, what, detail: detail || '' }); if (o.log) o.log('    FAULT ' + s + ': ' + what + (detail ? ' (' + detail + ')' : '')); };
  const note = (s, what) => res.notes.push({ surface: s, what });
  let page;
  const load = async () => {
    if (page) await page.close().catch(() => {});
    page = await ctx.newPage();
    page.on('pageerror', (e) => res.errors.push(String(e.message).slice(0, 160)));
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    await page.goto(o.base + o.url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(900);
    if (o.prep) await o.prep(page);
    if (o.file) { if (PREP[o.url]) await PREP[o.url](page).catch((e) => res.errors.push('prep: ' + String(e.message).slice(0, 120))); else await giveFile(page); }
    await page.evaluate(install);
  };
  const shot = async (name) => { const buf = await page.screenshot({ animations: 'disabled', caret: 'hide' }).catch(() => null); if (buf && name && o.out) fs.writeFileSync(path.join(o.out, name + '.png'), buf); return buf; };
  const state = (id) => page.evaluate((i) => window.__mc.state(i), id);
  const tap = async (x, y) => { await page.touchscreen.tap(x, y); res.taps++; };
  const settle = (ms) => page.waitForTimeout(ms || 520);
  let lastTop = null;
  const openIt = async (id) => {
    const a = await page.evaluate((i) => window.__mc.aim(i), id);
    if (!a || !a.reach) return { skip: a ? 'covered by ' + a.over : 'out of reach' };
    await page.waitForTimeout(80);
    const a2 = await page.evaluate((i) => window.__mc.aim(i), id);
    if (!a2) return { skip: 'moved away' };
    await page.evaluate((i) => window.__mc.snap(i), id);
    lastTop = (await state(id)).top;
    await tap(a2.x, a2.y);
    await settle();
    if (!page.url().startsWith(o.base + o.url.split('#')[0].split('?')[0]) || await page.evaluate(() => !window.__mc).catch(() => true)) return { left: true };
    return page.evaluate((i) => window.__mc.found(i), id);
  };
  const closeAll = async () => {
    for (let i = 0; i < 3; i++) {
      const s = await state();
      if (!s.dialogs && !s.pops && !s.surface) return true;
      await page.keyboard.press('Escape'); await settle(380);
    }
    const s = await state();
    return !s.dialogs && !s.pops && !s.surface;
  };

  try {
    await load();
    const base0 = await state();
    const ops = await page.evaluate(([m, p]) => window.__mc.openers(m, p), [o.max || 30, o.per || 2]);
    if (o.log) o.log('  ' + o.url + (o.file ? ' (with a file)' : '') + ' ' + res.size + ' ' + res.theme + ' ' + engine + ': ' + ops.length + ' controls');
    for (const op of ops) {
      let relabel = false;
      const before = await state(op.id);
      let f, aimed = null;
      try { f = await openIt(op.id); aimed = lastTop; } catch (e) { f = { left: true }; }
      if (f.left) { await load(); await page.evaluate(([m, p]) => window.__mc.openers(m, p), [o.max || 30, o.per || 2]); continue; }
      if (f.skip) { if (op.strong) note(op.label, 'not tapped: ' + f.skip); continue; }
      if (f.none) {
        if (f.said === 'expanded') note(op.label, 'says expanded, nothing new found on screen');
        const s1 = await state(op.id);
        if (s1.cls !== before.cls || s1.lock !== before.lock) { await closeAll(); }
        continue;
      }
      const sname = op.label + ' -> ' + f.kind + ' ' + f.name;
      const rec = { opener: op.label, kind: f.kind, name: f.name, checks: {} };
      res.surfaces.push(rec);
      if (o.log) o.log('    ' + sname);
      let m = await page.evaluate(() => window.__mc.measure());
      /* an entrance still running (a dialog whose script had to be fetched first opens late) is given 1.5 s to end */
      for (let i = 0; i < 10 && !m.gone && m.opacity < 0.99; i++) { await page.waitForTimeout(150); m = await page.evaluate(() => window.__mc.measure()); }
      if (m.gone) { fault(sname, 'opened and went away at once'); continue; }
      /* --- pixels --- */
      const A = await shot(tag + '__' + String(res.surfaces.length).padStart(2, '0') + '-' + slug(op.label));
      await page.evaluate(() => window.__mc.hide('surface', true));
      const B = await shot();
      await page.evaluate(() => window.__mc.hide('surface', false));
      if (A && B && o.lab) {
        const d = await o.lab.diff(A, B, m.rect);
        rec.checks.drawn = Math.round(d.share * 1000) / 10;
        if (d.area > 0 && d.share < 0.004) fault(sname, 'not on screen: hiding it changes ' + rec.checks.drawn + '% of its pixels', 'opacity ' + m.opacity + ', rect ' + JSON.stringify(m.rect));
      }
      if (m.opacity < 0.99) fault(sname, 'rests at opacity ' + m.opacity);
      if (m.cut) fault(sname, 'cut by the screen', 'box ' + m.cut + ' in ' + m.vw + 'x' + m.vh);
      if (m.covered.length >= 3 && (m.layer || (m.rect.y >= 0 && m.rect.y + m.rect.h <= h))) fault(sname, 'not on top: a touch on it lands on ' + m.covered.slice(0, 2).join(', '));
      if (m.first && m.layer && (!m.first.inView || !m.first.reach)) fault(sname, 'its first row is ' + (!m.first.inView ? 'out of view' : 'under something'), m.first.name + ' ' + JSON.stringify(m.first.rect));
      if (m.close && m.layer && (!m.close.inView || !m.close.reach)) fault(sname, 'its close button is ' + (!m.close.inView ? 'out of view' : 'under something'), m.close.name + ' ' + JSON.stringify(m.close.rect));
      if (m.midway.length) fault(sname, 'opens scrolled, not at its top', m.midway.join('; '));
      if (m.close && A && o.lab) {
        await page.evaluate(() => window.__mc.hide('close', true));
        const C = await shot();
        await page.evaluate(() => window.__mc.hide('close', false));
        if (C) { const d = await o.lab.diff(A, C, m.close.rect); if (d.area > 0 && d.share < 0.01 && m.close.inView) fault(sname, 'its close button cannot be seen', m.close.name); }
      }
      /* by where the opener is on the screen: a page that is still loading pictures changes scrollY without moving */
      const mid = await state(op.id);
      if (m.layer && mid.top != null && aimed != null && Math.abs(mid.top - aimed) > 3) fault(sname, 'the page behind jumped when it opened', 'its opener went from ' + aimed + ' to ' + mid.top);
      rec.rect = m.rect; rec.scroller = m.scroller ? m.scroller.name + ' +' + m.scroller.room : '';

      /* --- nine fingers --- */
      if (m.scroller && m.layer) {
        const q = m.scroller.rect, x0 = Math.max(0, q.x), x1 = Math.min(w, q.x + q.w), y0 = Math.max(0, q.y), y1 = Math.min(h, q.y + q.h);
        const dead = [], idle = [];
        for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
          const x = Math.round(x0 + (x1 - x0) * (0.14 + 0.36 * gx)), y = Math.round(y0 + (y1 - y0) * (0.3 + 0.3 * gy));
          const pt = await page.evaluate(([x, y]) => window.__mc.point(x, y), [x, y]);
          if (pt.out) continue;
          if (pt.dead) { (pt.small ? rec : rec).checks.handles = (rec.checks.handles || 0) + (pt.small ? 1 : 0); if (!pt.small) dead.push(x + ',' + y + ' ' + pt.dead); continue; }
          if (!full || engine !== 'chromium') continue;
          await page.evaluate(() => window.__mc.rewind());
          const a0 = await page.evaluate(() => window.__mc.at());
          if (a0.gone) break;
          const dist = Math.max(60, Math.min(170, y - y0 - 6, (y1 - y0) * 0.6));
          /* judged with the finger still down: a short pull on a sheet is let go back to where it was, and that is right */
          const held = await drag(page, { x, y }, { x: x + 3, y: y - dist }, { probe: () => page.evaluate(() => window.__mc.at()) });
          const a1 = await page.evaluate(() => window.__mc.at());
          if (a1.gone) { idle.push(x + ',' + y + ' ' + pt.name + ': the drag closed it'); await openIt(op.id); continue; }
          const moved = a1.st > a0.st + 12 || a1.top < a0.top - 12 || a1.h > a0.h + 12 || (held && !held.gone && (held.st > a0.st + 12 || held.top < a0.top - 12 || held.h > a0.h + 12));
          if (!moved) idle.push(x + ',' + y + ' on ' + pt.name);
          if (Math.abs(a1.scrollY - a0.scrollY) > 2) fault(sname, 'a drag on it moved the page behind', a0.scrollY + ' to ' + a1.scrollY + ' from ' + pt.name);
        }
        if (dead.length) fault(sname, 'a finger here cannot scroll it (touch-action)', dead.slice(0, 3).join(' | '));
        if (idle.length) fault(sname, 'a drag from ' + idle.length + ' of 9 points moved nothing', idle.slice(0, 4).join(' | '));
        rec.checks.points = 9 - idle.length - dead.length;
        if (full && engine === 'chromium' && !(await page.evaluate(() => window.__mc.at())).gone) {
          /* on to the very end, and back */
          const cx = Math.round((x0 + x1) / 2), cy = Math.round(y0 + (y1 - y0) * 0.7);
          let a = await page.evaluate(() => window.__mc.at()), n = 0;
          for (; n < 40; n++) {
            const m2 = await page.evaluate(() => { const sc = document.querySelector('[data-mc-sc]'); const r = sc.getBoundingClientRect(); return { y0: Math.max(0, r.top), y1: Math.min(innerHeight, r.bottom) }; });
            const yy = Math.round(m2.y0 + (m2.y1 - m2.y0) * 0.8), d2 = Math.max(60, (m2.y1 - m2.y0) * 0.62);
            await drag(page, { x: cx, y: yy }, { x: cx + 3, y: yy - d2 }, { rest: 260 });
            const b = await page.evaluate(() => window.__mc.at());
            if (b.gone || (b.st <= a.st && b.top >= a.top && b.h <= a.h)) { a = b; break; }
            a = b;
          }
          if (a.gone) fault(sname, 'dragging to its end closed it');
          else {
            if (a.st < a.room - 3) fault(sname, 'does not scroll to its end by touch', 'stops at ' + a.st + ' of ' + a.room);
            const y0p = a.scrollY;
            for (n = 0; n < 40 && a.st > 0; n++) {
              const m2 = await page.evaluate(() => { const sc = document.querySelector('[data-mc-sc]'); const r = sc.getBoundingClientRect(); return { y0: Math.max(0, r.top), y1: Math.min(innerHeight, r.bottom) }; });
              const yy = Math.round(m2.y0 + (m2.y1 - m2.y0) * 0.25), d2 = Math.max(60, (m2.y1 - m2.y0) * 0.6);
              await drag(page, { x: cx, y: yy }, { x: cx + 3, y: yy + d2 }, { rest: 260 });
              const b = await page.evaluate(() => window.__mc.at());
              if (b.gone) { a = b; break; }
              if (b.st >= a.st) { a = b; break; }
              a = b;
            }
            if (!a.gone && a.st > 0) fault(sname, 'does not scroll back to its top by touch', 'stays at ' + a.st);
            if (!a.gone && Math.abs(a.scrollY - y0p) > 2) fault(sname, 'scrolling it moved the page behind');
            rec.checks.end = true;
          }
          if ((await page.evaluate(() => window.__mc.at())).gone) { await closeAll(); await openIt(op.id).catch(() => {}); }
          await page.evaluate(() => window.__mc && window.__mc.rewind());
        }
      }

      /* --- a finger beside it: the page behind stays where it is --- */
      if (full && engine === 'chromium' && (f.kind === 'dialog' || f.kind === 'popover' || f.kind === 'layer') && !(await page.evaluate(() => window.__mc.measure())).gone) {
        const pt = await page.evaluate(() => window.__mc.outside());
        if (pt) {
          const t0 = (await state(op.id)).top, y0s = await page.evaluate(() => Math.round(scrollY));
          const dy = pt.y > h / 2 ? -160 : 160;
          await drag(page, pt, { x: pt.x + 2, y: pt.y + dy });
          const t1 = (await state(op.id)).top, y1s = await page.evaluate(() => Math.round(scrollY));
          if (t0 != null && t1 != null ? Math.abs(t1 - t0) > 3 : Math.abs(y1s - y0s) > 3) fault(sname, 'a drag beside it scrolls the page behind', 'by ' + (t0 != null && t1 != null ? t1 - t0 : y1s - y0s) + ' px');
          if ((await page.evaluate(() => window.__mc.measure())).gone) { await closeAll(); await openIt(op.id).catch(() => {}); }
        }
      }

      /* --- a field --- */
      const m3 = full ? await page.evaluate(() => window.__mc.measure()) : m;
      if (m3.field && !m3.gone) {
        if (m3.field.font < 16 && !(await page.evaluate(() => { const v = document.querySelector('meta[name="viewport"]'); return !!v && /maximum-scale=1/.test(v.content); }))) fault(sname, 'a field with ' + m3.field.font + 'px type: iOS zooms the page when it is touched', m3.field.name);
        if (full) {
          await tap(m3.field.x, m3.field.y); await settle(300);
          const word = await page.evaluate(() => { const f = document.querySelector('[data-mc-field]'); return f && (f.type === 'number' || f.inputMode === 'numeric' || f.inputMode === 'decimal' || /^[\d\s.,-]+$/.test(f.value || '')) ? '7' : 'pdf'; });
          await page.keyboard.type(word); await settle(200);
          const val = await page.evaluate(() => { const f = document.querySelector('[data-mc-field]'); return f ? f.value : null; });
          if (val !== null && val.indexOf(word) < 0) fault(sname, 'its field takes no typing', m3.field.name);
          /* the keyboard takes the lower 300 px: is the field still above it, or can it be brought there */
          await page.setViewportSize({ width: w, height: Math.max(260, h - 300) }); await settle(400);
          const kb = await page.evaluate(() => { const f = document.querySelector('[data-mc-field]'); if (!f) return null; f.scrollIntoView({ block: 'nearest' }); const r = f.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, reach: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === f }; });
          if (kb && (kb.top < 0 || kb.bottom > kb.vh)) fault(sname, 'with the keyboard up its field is out of view', JSON.stringify(kb));
          await shot(tag + '__' + String(res.surfaces.length).padStart(2, '0') + '-' + slug(op.label) + '-kb');
          await page.setViewportSize({ width: w, height: h }); await settle(300);
          await page.evaluate(() => { const f = document.querySelector('[data-mc-field]'); if (f && typeof f.value === 'string') { f.value = ''; f.dispatchEvent(new Event('input', { bubbles: true })); } });
        }
      }

      /* --- turned while open --- */
      if (full && m.layer) {
        await page.setViewportSize({ width: h, height: w }); await settle(600);
        const t = await page.evaluate(() => window.__mc.measure());
        await shot(tag + '__' + String(res.surfaces.length).padStart(2, '0') + '-' + slug(op.label) + '-turned');
        if (t.gone) note(sname, 'closes when the phone is turned');
        else {
          if (t.cut) fault(sname, 'turned: cut by the screen', 'box ' + t.cut + ' in ' + t.vw + 'x' + t.vh);
          if (t.close && (!t.close.inView || !t.close.reach)) fault(sname, 'turned: its close button is out of reach', JSON.stringify(t.close.rect));
          if (t.first && !t.first.inView && !t.scroller) fault(sname, 'turned: its first row is out of view and it does not scroll');
        }
        await page.setViewportSize({ width: w, height: h }); await settle(600);
        const t2 = await page.evaluate(() => window.__mc.measure());
        if (!t.gone && !t2.gone && t2.cut) fault(sname, 'turned back: cut by the screen', 'box ' + t2.cut);
        if (t.gone || t2.gone) { await closeAll(); await openIt(op.id).catch(() => {}); }
      }

      /* --- ways out --- */
      /* (turning the phone moves a long page: from here the opener's place is the one it has now) */
      if (full) { const now = await state(op.id); if (now.top != null) lastTop = now.top; }
      const closedOk = async (how) => {
        const s = await state(op.id), bad = [];
        if (s.surface && f.kind !== 'tab' && f.kind !== 'details' && f.kind !== 'region') return 'still open';
        if (s.dialogs > before.dialogs) bad.push('a dialog is still open');
        if (s.pops > before.pops) bad.push('a popover is still open');
        if (s.inert > before.inert) bad.push('something is left inert');
        if (s.hidden > before.hidden) bad.push('the page is left aria-hidden');
        if (s.lock !== before.lock) bad.push('scroll lock left on: ' + s.lock + ' was ' + before.lock);
        /* only classes that say something is open or locked: a page may well be in another state after a button */
        const left = s.cls.split(' ').filter((c) => before.cls.split(' ').indexOf(c) < 0 && /open|lock|modal|cover|menu|sheet|scroll|drawer|dialog|busy|drag/.test(c));
        if (left.length && f.kind !== 'tab') bad.push('classes left on the page: ' + left.join(' '));
        if (s.top != null && lastTop != null && Math.abs(s.top - lastTop) > 3 && f.kind !== 'tab' && f.kind !== 'details' && f.kind !== 'region') bad.push('the page moved: its opener is at ' + s.top + ', was at ' + lastTop);
        if (!s.reach) bad.push('its opener cannot be touched any more');
        if (bad.length) fault(sname, 'after closing by ' + how + ': ' + bad.join('; '));
        else if (!s.focus && (f.kind === 'dialog' || f.kind === 'popover')) note(sname, 'focus is on ' + s.active + ' after closing by ' + how);
        return bad.length ? 'dirty' : '';
      };
      const reopen = async () => { const r = await openIt(op.id).catch(() => ({ none: true })); return !(r.none || r.skip || r.left); };
      const layerish = f.kind === 'dialog' || f.kind === 'popover' || f.kind === 'layer';
      if (!layerish) {
        /* an accordion or a tab: tap again, it must not break the page */
        if (f.kind === 'details' || f.kind === 'region') { const a = await page.evaluate((i) => window.__mc.aim(i), op.id); if (a && a.reach) { await tap(a.x, a.y); await settle(380); } }
        await closedOk('a second tap');
        continue;
      }
      /* Escape */
      await page.keyboard.press('Escape'); await settle(420);
      let r = await closedOk('Escape');
      rec.checks.esc = r === '';
      if (r === 'still open') { note(sname, 'Escape does not close it'); }
      let open = r === 'still open';
      if (full || r === 'still open') {
        /* its own button */
        if (!open) open = await reopen();
        if (open) {
          const mm = await page.evaluate(() => window.__mc.measure());
          if (mm.close && mm.close.reach) {
            await tap(mm.close.x, mm.close.y); await settle(460);
            r = await closedOk('its button "' + mm.close.label + '"');
            rec.checks.button = r === '';
            if (r === 'still open') fault(sname, 'its close button does not close it', mm.close.label);
            open = r === 'still open';
          } else if (!mm.gone && !mm.close) note(sname, 'has no close button');
        }
        /* the backdrop */
        if (!open) open = await reopen();
        if (open) {
          const pt = await page.evaluate(() => window.__mc.outside());
          if (pt) {
            await tap(pt.x, pt.y); await settle(460);
            r = await closedOk('a tap beside it');
            rec.checks.backdrop = r === '';
            if (r === 'still open') note(sname, 'a tap beside it does not close it');
            open = r === 'still open';
          }
        }
      }
      if (open) { const ok = await closeAll(); if (!ok) { fault(sname, 'cannot be closed: not by Escape, its button or a tap beside it'); await load(); await page.evaluate(([m, p]) => window.__mc.openers(m, p), [o.max || 30, o.per || 2]); relabel = true; } }
      if (full && !relabel) {
        /* five times fast, then once more: it must still show */
        for (let i = 0; i < 5; i++) {
          const a = await page.evaluate((i) => window.__mc.aim(i), op.id);
          if (!a) break;
          await tap(a.x, a.y); await page.waitForTimeout(70);
          await page.keyboard.press('Escape'); await page.waitForTimeout(70);
        }
        await settle(500); await closeAll();
        if (await reopen()) {
          const mm = await page.evaluate(() => window.__mc.measure());
          const A2 = await shot(tag + '__' + String(res.surfaces.length).padStart(2, '0') + '-' + slug(op.label) + '-again');
          await page.evaluate(() => window.__mc.hide('surface', true));
          const B2 = await shot();
          await page.evaluate(() => window.__mc.hide('surface', false));
          if (mm.gone) fault(sname, 'after five fast openings it no longer opens');
          else if (A2 && B2 && o.lab) { const d = await o.lab.diff(A2, B2, mm.rect); if (d.area > 0 && d.share < 0.004) fault(sname, 'after five fast openings it is not on screen', 'opacity ' + mm.opacity); else if (mm.opacity < 0.99) fault(sname, 'after five fast openings it rests at opacity ' + mm.opacity); if (mm.cut) fault(sname, 'after five fast openings it is cut', mm.cut); }
          /* Back */
          const u0 = page.url();
          await page.goBack({ timeout: 4000, waitUntil: 'commit' }).catch(() => {});
          await settle(500);
          const here = page.url() === u0 || page.url().split('#')[0] === u0.split('#')[0];
          if (here && await page.evaluate(() => !!window.__mc).catch(() => false)) {
            const s = await state(op.id);
            rec.checks.back = !s.surface;
            if (s.surface) { note(sname, 'Back does not close it'); await closeAll(); } else await closedOk('Back');
          } else {
            rec.checks.back = false;
            note(sname, 'Back leaves the page instead of closing it');
            await load(); await page.evaluate(([m, p]) => window.__mc.openers(m, p), [o.max || 30, o.per || 2]);
          }
        } else fault(sname, 'after five fast openings it no longer opens');
        await closeAll();
      }
      const end = await state(op.id);
      if (end.dialogs || end.pops || end.lock !== base0.lock) { await load(); await page.evaluate(([m, p]) => window.__mc.openers(m, p), [o.max || 30, o.per || 2]); }
    }
    res.openers = ops.length;
  } catch (e) {
    res.errors.push('crawl: ' + String(e && e.message).slice(0, 200));
  }
  await ctx.close().catch(() => {});
  return res;
}

/* One of each kind of page: the sitemap grouped by the scripts and stylesheets a page loads. */
function kinds() {
  const sm = path.join(ROOT, 'sitemap.xml');
  const urls = fs.existsSync(sm) ? [...fs.readFileSync(sm, 'utf8').matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]) : [];
  const by = {};
  urls.forEach((u) => {
    const f = path.join(ROOT, u, u.endsWith('/') ? 'index.html' : '');
    if (!fs.existsSync(f)) return;
    const t = fs.readFileSync(f, 'utf8');
    const sig = [...t.matchAll(/(?:src|href)="[^"]*assets\/(?:js|css)\/([^"?]+)"/g)].map((m) => m[1]).filter((x) => !/^(app|le-skins|le-footer|le-motion)\.(js|css)$/.test(x)).sort().join(',');
    (by[sig] = by[sig] || []).push(u);
  });
  return { urls, kinds: Object.keys(by).map((k) => by[k]) };
}

module.exports = { install, lab, drag, crawlPage, kinds, giveFile, slug, ROOT, PREP };
