/* The panel model test (docs/PANELS.md): a seeded random walk over everything that opens, closes, switches or moves a
   studio panel, with faults put in on purpose, checking the panel invariants after every step.

     const walk = require('./lib/panel-walk');
     const res = await walk.run(page, { seed: 7, steps: 60, faults: true });   // { steps, failures: [{ step, action, problems }] }

   It reads the page from outside (the DOM and LEStudio.S), so it judges any build of the studio the same way; where the
   studio offers its own check (LEStudio.panels.check, le-studio.js) those findings are added.
   Works in Chromium and in WebKit: taps on real controls are real touches (page.touchscreen); drags are pointer events
   made in the page (WebKit has no touch-drag API), which is also how a lost pointerup or a pointercancel is made. */
'use strict';

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- in the page ---------- */
/* What is wrong with the panel shell right now (an empty list: nothing). `rest`: the page is expected to be at rest
   (no finger down, no motion due), so leftovers of a motion count too. */
function pageCheck(rest) {
  var c = window.LEStudio, out = [];
  if (!c || !c.S) return ['no studio'];
  var S = c.S, root = document.getElementById('sx'), panel = document.getElementById('sx-panel'), body = document.getElementById('sx-panel-body');
  var tabs = document.getElementById('sx-tabs'), rail = document.getElementById('sx-rail'), phone = c.isPhone();
  var open = !!S.panel;
  function vis(n) { return !!n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden'; }
  /* one source of truth: what the state says is what shows */
  if ((root.getAttribute('data-panel') || '') !== (S.panel || '')) out.push('data-panel "' + root.getAttribute('data-panel') + '" but the open panel is ' + S.panel);
  if (root.classList.contains('has-panel') !== open) out.push('has-panel ' + root.classList.contains('has-panel') + ' but open ' + open);
  if (open && panel.hidden) out.push('panel ' + S.panel + ' is open but its frame is hidden');
  if (rest && !open && !panel.hidden) out.push('no panel is open but the frame still shows');
  /* highlights: the open panel's home, and only that */
  var host = phone ? tabs : rail;
  var pressed = [].slice.call(host.querySelectorAll('[data-panel-btn][aria-pressed="true"]')).map(function (b) { return b.getAttribute('data-panel-btn'); });
  var home = root.getAttribute('data-home') || '';
  if (!open && pressed.length) out.push('nothing is open but ' + pressed.join(',') + ' is highlighted');
  if (open) {
    var ids = [].slice.call(host.querySelectorAll('[data-panel-btn]')).map(function (b) { return b.getAttribute('data-panel-btn'); });
    var want = ids.indexOf(S.panel) >= 0 ? S.panel : ids.indexOf(home) >= 0 ? home : phone ? 'more' : null;
    if (phone && (pressed.length !== 1 || pressed[0] !== want)) out.push('open ' + S.panel + ' (home ' + home + '): highlighted [' + pressed.join(',') + '], expected [' + want + ']');
    if (!phone && want && pressed.indexOf(want) < 0) out.push('open ' + S.panel + ': rail highlights [' + pressed.join(',') + '], expected ' + want);
  }
  /* the phone sheet shows if and only if a panel is open */
  if (phone) {
    var so = root.classList.contains('sheet-open');
    if (so !== open) out.push('sheet-open ' + so + ' but open ' + open);
    var ds = root.getAttribute('data-sheet');
    if (open && ['peek', 'half', 'full'].indexOf(ds) < 0) out.push('open but data-sheet is ' + ds);
    if (open && ds !== S.sheet) out.push('data-sheet ' + ds + ' but the sheet state is ' + S.sheet);
    if (!open && ds) out.push('closed but data-sheet is ' + ds);
    if (rest) {
      if (root.classList.contains('sheet-drag')) out.push('sheet-drag left on at rest');
      if (root.classList.contains('is-scrubbing')) out.push('is-scrubbing left on at rest');
      if (panel.classList.contains('le-moving')) out.push('the sheet is still marked moving at rest');
      if (panel.style.transform || panel.style.willChange) out.push('the sheet keeps an inline transform at rest: "' + panel.style.transform + '"');
      if (open && !panel.hidden) {
        var r = panel.getBoundingClientRect(), room = parseFloat(root.style.getPropertyValue('--sheet-h')) || 0, shown = Math.round(window.innerHeight - r.top);
        if (room < 40) out.push('open but the sheet has no room (--sheet-h ' + root.style.getPropertyValue('--sheet-h') + ')');
        else if (Math.abs(shown - room) > 3 && !S.scrub) out.push('the sheet shows ' + shown + 'px but its room is ' + room + 'px');
        if (r.bottom < window.innerHeight - 2) out.push('the sheet floats above the bottom edge');
      }
    }
  }
  /* an open panel shows its own name and something inside it */
  if (open && !panel.hidden) {
    var h2 = panel.querySelector('#sx-panel-head h2');
    if (!h2 || !h2.textContent.trim()) out.push('open ' + S.panel + ' has no title');
    if (!body.firstElementChild) out.push('open ' + S.panel + ' is empty');
    var built = body.getAttribute('data-built');
    if (built != null && built !== S.panel) out.push('the panel body was built for ' + built + ' but ' + S.panel + ' is open');
  }
  if (rest) {
    /* nothing left that eats touches */
    if (S.pointer) out.push('S.pointer left on');
    if (S.scrub) out.push('S.scrub left on');
    if (S.panelDrag) out.push('S.panelDrag left on');
    if (S.panelOut || S.sheetOut) out.push('a closing panel never finished (panelOut/sheetOut)');
    [root, panel, body, tabs, document.body, document.documentElement].forEach(function (n) {
      if (n.hasAttribute('inert')) out.push('inert left on ' + (n.id || n.tagName));
      if (getComputedStyle(n).pointerEvents === 'none' && !(n === panel && panel.hidden)) out.push('pointer-events: none on ' + (n.id || n.tagName));
    });
    if (panel.classList.contains('is-closing')) out.push('is-closing left on');
    var pop = document.getElementById('sx-pop'), modal = document.getElementById('sx-modal');
    if (pop && !pop.hidden && !pop.firstElementChild) out.push('an empty popover is showing');
    if (modal && !modal.hidden && !modal.firstElementChild) out.push('an empty dialog is showing');
    /* every tab can be touched: what is under its centre is the tab (unless a dialog, a menu or a full sheet covers the bar on purpose) */
    var covered = (pop && !pop.hidden) || (modal && !modal.hidden) || document.querySelector('dialog[open], .pk-sheet.is-on, .pk-pop.is-on') || root.classList.contains('is-start');
    if (phone && !covered && vis(tabs)) {
      [].slice.call(tabs.querySelectorAll('[data-panel-btn]')).forEach(function (b) {
        var q = b.getBoundingClientRect();
        if (!q.width || q.bottom > window.innerHeight + 1) { out.push('tab ' + b.getAttribute('data-panel-btn') + ' is off screen'); return; }
        var top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        if (!top || !(top === b || b.contains(top))) out.push('tab ' + b.getAttribute('data-panel-btn') + ' is covered by ' + (top ? (top.id || top.className || top.tagName) : 'nothing'));
      });
    }
    if (phone && open && !covered && root.getAttribute('data-sheet') !== 'full' && !vis(tabs)) out.push('the tab bar is hidden though the sheet is not full');
  }
  if (c.panels && typeof c.panels.check === 'function') { try { [].push.apply(out, (c.panels.check(rest) || []).map(function (x) { return 'studio: ' + x; })); } catch (e) { out.push('studio check threw: ' + e.message); } }
  /* (the same finding from both checks is said once) */
  return out.filter(function (x, i) { return out.indexOf(x) === i; });
}

/* A drag made of pointer events, on the element under (x, y) or on `sel`. how: 'up' | 'cancel' | 'lost' (no end at all). */
function pageDrag(a) {
  var el = a.sel ? document.querySelector(a.sel) : document.elementFromPoint(a.x, a.y);
  if (!el) return 'no target';
  var r = el.getBoundingClientRect(), x = a.x != null ? a.x : r.left + r.width / 2, y0 = a.y != null ? a.y : r.top + Math.min(r.height / 2, 12);
  var id = a.id || 7001 + Math.floor(Math.random() * 1000), t0 = performance.now();
  function ev(type, y) { return new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1, clientX: x, clientY: y }); }
  return new Promise(function (res) {
    el.dispatchEvent(ev('pointerdown', y0));
    var n = a.steps || 6, i = 0;
    (function step() {
      i++;
      var y = y0 + a.dy * i / n, target = el.isConnected ? el : document.body;
      target.dispatchEvent(ev('pointermove', y));
      if (i < n) return setTimeout(step, a.gap == null ? 16 : a.gap);
      if (a.how === 'lost') return res('lost after ' + Math.round(performance.now() - t0) + 'ms');
      setTimeout(function () { target.dispatchEvent(ev(a.how === 'cancel' ? 'pointercancel' : 'pointerup', y)); res(a.how || 'up'); }, a.hold || 0);
    })();
  });
}

/* ---------- the walk ---------- */
const PANELS_SAFE = ['design', 'elements', 'text', 'uploads', 'background', 'photo', 'adjust', 'filters', 'effects', 'layers', 'apps', 'export', 'more', 'draw', 'cutout', 'ai', 'projects', 'settings', 'fonts', 'recipes', 'edit'];
const OPTS = { background: [{}, { tab: 'gradients' }, { tab: 'colors' }, { tab: 'patterns' }], design: [{}, { tab: 'sizes' }], layers: [{}, { tab: 'arrange' }], uploads: [{}, { tab: 'stock' }] };
const MODULE_RE = /\/assets\/(js|css)\/(le-studio-|studio-|le-grad|le-gradients|le-generators|le-fonts|le-assets|le-stock)[^/]*\.(js|css)(\?|$)/;

async function run(page, o) {
  o = Object.assign({ seed: 1, steps: 60, faults: true, settleMs: 2600, loadLimitMs: 20000, loadTimeoutMs: 3000, log: null, cutout: false }, o || {});
  const R = rng(o.seed), pick = (a) => a[Math.floor(R() * a.length)], chance = (p) => R() < p;
  const failures = [], trail = [];
  const say = (s) => { if (o.log) o.log(s); };
  const vp0 = page.viewportSize();
  let fault = { module: 'ok', noEnd: false };
  const held = [];
  /* module files: as they are, late, refused, or never answered (released at the end) */
  if (o.faults) await page.route(MODULE_RE, async (route) => {
    const m = fault.module;
    try {
      if (m === 'fail') return await route.abort('failed');
      if (m === 'hang') { held.push(route); return; }
      if (m === 'slow') await new Promise((r) => setTimeout(r, 700 + Math.floor(R() * 900)));
      await route.continue();
    } catch (e) { /* the page moved on */ }
  });
  /* a file that never answers is given up on sooner than the 20 s of real use (le-load.js) */
  await page.evaluate((ms) => { window.LE_LOAD_TIMEOUT_MS = ms; }, o.loadTimeoutMs);
  await page.evaluate(() => {
    if (window.__pw) return;
    window.__pw = { noEnd: false, lt: [] };
    /* a transition or animation whose end is never told (a busy or backgrounded phone drops them) */
    ['transitionend', 'animationend', 'transitioncancel', 'animationcancel'].forEach((n) => window.addEventListener(n, (e) => { if (window.__pw.noEnd) e.stopImmediatePropagation(); }, true));
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__pw.lt.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); } catch (e) { /* WebKit */ }
  });
  /* a finger where the page has touch, the mouse where it has not (the desktop walk) */
  let hasTouch = true;
  const tapAt = async (x, y) => {
    if (hasTouch) { try { return await page.touchscreen.tap(x, y); } catch (e) { if (!/hasTouch/.test(String(e && e.message))) throw e; hasTouch = false; } }
    return page.mouse.click(x, y);
  };
  const state = () => page.evaluate(() => ({ panel: LEStudio.S.panel, sheet: LEStudio.S.sheet, phone: LEStudio.isPhone(), loading: (function () { /* the whole panel is still a skeleton (a section inside a drawn panel may wait longer by itself) */ var b = document.getElementById('sx-panel-body'); return !!b.querySelector(':scope > .le-load-wait') && [].every.call(b.children, function (n) { return n.classList.contains('le-load-wait') || n.classList.contains('sx-photo-tabs'); }); })(), failed: !!document.querySelector('#sx-panel-body .le-load-error'), retry: !!document.querySelector('#sx-panel-body .le-load-error button, #sx-panel-body [data-panel-retry]') }));
  const check = (rest) => page.evaluate(pageCheck, rest);
  async function tapEl(sel, text) {
    const pt = await page.evaluate(([sel, text]) => {
      const e = [].slice.call(document.querySelectorAll(sel)).filter((n) => (!text || (n.textContent || '').indexOf(text) >= 0) && n.getClientRects().length)[0];
      if (!e) return null;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return { x, y, hit: !!top && (top === e || e.contains(top)) };
    }, [sel, text || '']);
    tapEl.why = !pt ? 'not on the page' : pt.hit ? '' : 'covered';
    if (!pt || !pt.hit) return false;
    await tapAt(pt.x, pt.y);
    return true;
  }
  const covered = () => page.evaluate(() => { const pop = document.getElementById('sx-pop'), modal = document.getElementById('sx-modal'); return !!((pop && !pop.hidden) || (modal && !modal.hidden) || document.querySelector('dialog[open], .pk-sheet.is-on, .pk-pop.is-on') || document.getElementById('sx').classList.contains('is-start')); });
  /* Waits for rest: the check is clean, or time is up. A panel still downloading its code may take loadLimitMs, after
     which it must be showing the panel or plain words with Try again. */
  async function settle(label, expect) {
    const t0 = Date.now();
    let problems = [], st = null;
    for (;;) {
      st = await state();
      problems = await check(true);
      if (expect) { const e = await expect(st); if (e) problems.push(e); }
      if (st.loading && Date.now() - t0 < o.loadLimitMs) { await page.waitForTimeout(150); continue; }
      if (st.loading) problems.push('still "Opening…" after ' + Math.round((Date.now() - t0) / 1000) + ' s: no panel, no error, no Try again');
      if (st.failed && !st.retry) problems.push('the panel failed without a Try again');
      if (!problems.length || Date.now() - t0 > o.settleMs) break;
      await page.waitForTimeout(90);
    }
    return { problems, ms: Date.now() - t0, st };
  }

  /* After a drag whose end was lost, the person's next touch lands somewhere harmless (the page title). From then on
     the sheet must be at rest again and take a new drag. */
  async function nextPress() {
    await page.waitForTimeout(120);
    await page.evaluate(() => {
      const el = document.getElementById('sx-head'), r = el.getBoundingClientRect(), id = 9000 + Math.floor(Math.random() * 900);
      ['pointerdown', 'pointerup'].forEach((t) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: true, clientX: r.left + 4, clientY: r.top + 4 })));
    });
  }
  const tabsOf = () => page.evaluate(() => [].slice.call(document.querySelectorAll('#sx-tabs [data-panel-btn]')).map((b) => b.getAttribute('data-panel-btn')));
  const actions = [
    ['tapTab', 16, async () => {
      const st = await state();
      if (!st.phone || st.sheet === 'full' && st.panel || await covered()) return 'skip';
      /* (a tab is touched once the page is at rest: mid-motion the bar may be on its way in or out) */
      await settle('before a tap');
      if ((await state()).sheet === 'full' && (await state()).panel) return 'skip';
      const id = pick(await tabsOf());
      const before = await page.evaluate(() => ({ p: LEStudio.S.panel, home: document.getElementById('sx').getAttribute('data-home') }));
      if (!(await tapEl('#sx-tabs [data-panel-btn="' + id + '"]'))) return 'the ' + id + ' tab cannot be touched (' + tapEl.why + ')';
      /* the tab that is open closes its panel; any other tab opens its own */
      const closes = before.p === id || (id !== 'more' && before.home === id);
      return { note: id, expect: async () => { const now = await page.evaluate(() => ({ p: LEStudio.S.panel, home: document.getElementById('sx').getAttribute('data-home') })); if (closes) return now.p ? 'tapped the open tab ' + id + ' but ' + now.p + ' is open' : ''; return now.p === id || now.home === id ? '' : 'tapped tab ' + id + ' but the open panel is ' + now.p + ' (home ' + now.home + ')'; } };
    }],
    ['moreItem', 8, async () => {
      const st = await state();
      if (!st.phone) return 'skip';
      await page.evaluate(() => LEStudio.openPanel('more'));
      await page.waitForTimeout(520);
      const ids = await page.evaluate(() => [].slice.call(document.querySelectorAll('#sx-panel-body .sx-more-item[data-panel-btn]')).map((b) => b.getAttribute('data-panel-btn')));
      if (!ids.length) return 'the More sheet has no items';
      const id = pick(ids.filter((x) => x !== 'export' && x !== 'animate'));
      await page.evaluate((id) => document.querySelector('#sx-panel-body .sx-more-item[data-panel-btn="' + id + '"]').scrollIntoView({ block: 'nearest' }), id);
      if (!(await tapEl('#sx-panel-body .sx-more-item[data-panel-btn="' + id + '"]'))) return { note: id + ' (not touchable yet)' };
      return { note: id, expect: async () => { const now = await page.evaluate(() => ({ p: LEStudio.S.panel, home: document.getElementById('sx').getAttribute('data-home') })); return now.p === id || now.home === id ? '' : 'picked ' + id + ' in More but the open panel is ' + now.p; } };
    }],
    ['open', 18, async () => {
      const id = pick(PANELS_SAFE), opts = pick(OPTS[id] || [{}]);
      const ok = await page.evaluate(([id, opts]) => { const P = window.LEStudioPanels || {}; if (!P[id] && ['photo', 'templates', 'photos'].indexOf(id) < 0) return false; LEStudio.openPanel(id, opts); return true; }, [id, opts]);
      return ok ? { note: id + JSON.stringify(opts) } : 'skip';
    }],
    ['burst', 8, async () => {
      /* several requests with no time between them: only the last one may win */
      const ids = [pick(PANELS_SAFE), pick(PANELS_SAFE), pick(PANELS_SAFE)];
      const last = await page.evaluate((ids) => { const P = window.LEStudioPanels || {}; let last = null; ids.forEach((id, i) => { if (!P[id] && id !== 'photo') return; if (i === 1 && LEStudio.S.panel) LEStudio.closePanel(); LEStudio.openPanel(id); last = LEStudio.S.panel; }); return last; }, ids);
      return { note: ids.join('>'), expect: async (st) => (!last || st.panel === last ? '' : 'after a burst ending in ' + last + ' the open panel is ' + st.panel) };
    }],
    ['close', 8, async () => { await page.evaluate(() => LEStudio.closePanel()); return { expect: async (st) => (st.panel ? 'closed, but ' + st.panel + ' is open' : '') }; }],
    ['tapClose', 6, async () => {
      const st = await state();
      if (!st.panel) return 'skip';
      if (!(await tapEl('#sx-panel-head [data-cmd="closePanel"]'))) return { note: 'Close not touchable (in motion)' };
      return { expect: async (s) => (s.panel ? 'tapped Close, but ' + s.panel + ' is open' : '') };
    }],
    ['reopenQuick', 6, async () => {
      /* closed and opened again before the sheet has left */
      const id = pick(['text', 'elements', 'background', 'adjust']);
      await page.evaluate((id) => { LEStudio.openPanel(id); }, id);
      await page.waitForTimeout(pick([0, 60, 200, 400]));
      await page.evaluate(() => LEStudio.closePanel());
      await page.waitForTimeout(pick([0, 30, 90, 180, 330]));
      await page.evaluate((id) => { LEStudio.openPanel(id); }, id);
      return { note: id, expect: async (st) => (st.panel === id || (id === 'adjust' && st.panel) ? '' : 'reopened ' + id + ' but the open panel is ' + st.panel) };
    }],
    ['dragSheet', 10, async () => {
      const st = await state();
      if (!st.phone || !st.panel) return 'skip';
      const how = !o.faults ? 'up' : pick(['up', 'up', 'up', 'cancel', 'lost']);
      const dy = pick([-260, -120, 90, 180, 420]);
      const r = await page.evaluate(pageDrag, { sel: '#sx-grip', dy, how, steps: pick([3, 6, 10]), gap: pick([0, 8, 16]) });
      if (how === 'lost') await nextPress();
      return { note: dy + ' ' + r };
    }],
    ['dragBody', 6, async () => {
      const st = await state();
      if (!st.phone || !st.panel) return 'skip';
      const how = !o.faults ? 'up' : pick(['up', 'up', 'cancel', 'lost']);
      const pt = await page.evaluate(() => { const r = document.getElementById('sx-panel-body').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(40, r.height / 2) }; });
      const r = await page.evaluate(pageDrag, { x: pt.x, y: pt.y, dy: pick([-200, -60, 60, 220]), how, steps: 6, gap: 12 });
      if (how === 'lost') await nextPress();
      return { note: r };
    }],
    ['sheetSize', 5, async () => {
      const st = await state();
      if (!st.phone || !st.panel) return 'skip';
      const n = pick(['peek', 'half', 'full']);
      await page.evaluate((n) => LEStudio.sheet(n), n);
      return { note: n };
    }],
    ['select', 8, async () => {
      const how = pick(['one', 'none', 'tap']);
      if (how === 'tap') {
        const pt = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], r = l && LEStudio.scene.screenRect(l.id); return r ? { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60) } : null; });
        if (!pt) return 'skip';
        const top = await page.evaluate((p) => { const e = document.elementFromPoint(p.x, p.y); return !!e && !!e.closest('#sx-stage'); }, pt);
        if (!top) return { note: 'canvas covered' };
        await tapAt(pt.x, pt.y);
        return { note: 'tap canvas' };
      }
      await page.evaluate((how) => { const s = LEStudio.scene, l = s.layers()[0]; s.select(how === 'one' && l ? [l.id] : []); }, how);
      return { note: how };
    }],
    ['back', 4, async () => { const ok = await tapEl('#sx-panel-head [data-cmd="panelBack"]'); return ok ? {} : 'skip'; }],
    ['drill', 6, async () => {
      /* a view inside the Background panel (Colour, Gradient, Pattern…) */
      const st = await state();
      if (st.panel !== 'background') return 'skip';
      const n = await page.evaluate(() => document.querySelectorAll('#sx-panel-body .pk-tile[data-id]').length);
      if (!n) return 'skip';
      const i = Math.floor(R() * Math.min(n, 6));
      const sel = '#sx-panel-body .pk-tile[data-id]';
      const pt = await page.evaluate(([sel, i]) => { const e = document.querySelectorAll(sel)[i]; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, hit: !!top && e.contains(top), id: e.getAttribute('data-id') }; }, [sel, i]);
      if (!pt.hit) return { note: 'tile covered' };
      await tapAt(pt.x, pt.y);
      return { note: pt.id };
    }],
    ['rotate', 3, async () => {
      const vp = page.viewportSize();
      await page.setViewportSize({ width: vp.height, height: vp.width });
      await page.waitForTimeout(pick([40, 260]));
      if (chance(0.7)) await page.setViewportSize(vp0);
      return { note: vp.height + 'x' + vp.width };
    }],
    ['away', 4, async () => {
      /* the app switched away and back: hidden, pagehide, then shown again (a page kept in the back-forward cache too) */
      const persisted = chance(0.4);
      await page.evaluate((persisted) => {
        const set = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
        set(true);
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted }));
        if (window.__pwAway) clearTimeout(window.__pwAway);
        window.__pwBack = () => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted })); set(false); delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); };
      }, persisted);
      /* something is asked for while the page is away */
      if (chance(0.6)) await page.evaluate((id) => { if (LEStudio.S.panel && Math.random() < 0.5) LEStudio.closePanel(); else LEStudio.openPanel(id); }, pick(['text', 'elements', 'background']));
      await page.waitForTimeout(pick([30, 300]));
      await page.evaluate(() => window.__pwBack());
      return { note: persisted ? 'bfcache' : 'hidden' };
    }],
    ['typing', 3, async () => {
      /* the keyboard up: a field in the sheet has the focus while something else is asked for */
      const st = await state();
      if (!st.panel) return 'skip';
      const ok = await page.evaluate(() => { const i = document.querySelector('#sx-panel-body input[type="search"], #sx-panel-body input[type="text"]'); if (!i) return false; i.focus(); return document.activeElement === i; });
      if (!ok) return 'skip';
      await page.evaluate((id) => LEStudio.openPanel(id), pick(['text', 'background', 'elements']));
      return {};
    }],
    ['blockMain', 4, async () => {
      /* a request, then the main thread is held for a while (a slow phone drawing a big panel) */
      const id = pick(PANELS_SAFE);
      await page.evaluate(([id, ms]) => { const P = window.LEStudioPanels || {}; if (P[id]) LEStudio.openPanel(id); setTimeout(() => { const t = performance.now(); while (performance.now() - t < ms); }, 0); }, [id, pick([200, 450, 900])]);
      return { note: id };
    }],
    ['fault', o.faults ? 10 : 0, async () => {
      const k = pick(['module:slow', 'module:fail', 'module:hang', 'module:ok', 'module:ok', 'noEnd:on', 'noEnd:off', 'noEnd:off']);
      const [what, v] = k.split(':');
      if (what === 'module') { fault.module = v; if (v !== 'hang') { held.splice(0).forEach((r) => r.continue().catch(() => {})); } }
      else { fault.noEnd = v === 'on'; await page.evaluate((on) => { window.__pw.noEnd = on; }, fault.noEnd); }
      return { note: k, quiet: true };
    }],
    ['retry', 5, async () => {
      const st = await state();
      if (!st.failed) return 'skip';
      fault.module = 'ok';
      held.splice(0).forEach((r) => r.continue().catch(() => {}));
      if (!(await tapEl('#sx-panel-body .le-load-retry, #sx-panel-body [data-panel-retry]'))) return 'Try again is not touchable';
      return { note: 'Try again', expect: async (s) => (s.failed ? 'Try again with the network back still shows the failure' : '') };
    }],
    ['cutout', o.cutout ? 3 : 0, async () => {
      /* background removal starts; later steps switch panels while it works, or stop it */
      const r = await page.evaluate(async () => {
        const c = LEStudio, l = c.scene.layers().filter((x) => x.type === 'image')[0];
        if (!l || !window.LEStudioCutout || !LEStudioCutout.run) return 'none';
        if (LEStudioCutout.state().running) { LEStudioCutout.cancel(); return 'cancel'; }
        c.scene.select([l.id]); c.openPanel('cutout');
        LEStudioCutout.run(l.id, { model: 'u2netp', quiet: true });
        return 'run';
      });
      return { note: r };
    }]
  ];
  const total = actions.reduce((s, a) => s + a[1], 0);
  function next() { let x = R() * total; for (const a of actions) { x -= a[1]; if (x < 0) return a; } return actions[0]; }

  for (let i = 0; i < o.steps; i++) {
    const a = next();
    let res;
    try { res = await a[2](); } catch (e) { res = 'threw: ' + String(e.message || e).split('\n')[0]; }
    if (res === 'skip') { i--; if (trail.length > o.steps * 20) break; trail.push('skip'); continue; }
    const label = a[0] + (res && res.note ? ' ' + res.note : '');
    trail.push(label);
    if (typeof res === 'string') { failures.push({ step: i, action: label, problems: [res] }); say('#' + i + ' ' + label + '  FAIL ' + res); continue; }
    if (res && res.quiet) { say('#' + i + ' ' + label); continue; }
    /* sometimes the next request comes before this one has settled */
    if (chance(0.25)) { say('#' + i + ' ' + label + '  (no wait)'); continue; }
    const s = await settle(label, res && res.expect);
    if (s.problems.length) { failures.push({ step: i, action: label, problems: s.problems, last: trail.filter((x) => x !== 'skip').slice(-6) }); say('#' + i + ' ' + label + '  FAIL ' + s.problems.join(' | ')); }
    else say('#' + i + ' ' + label + '  ok ' + s.ms + 'ms');
    if (failures.length >= (o.maxFailures || 12)) break;
  }
  /* the end: faults off, everything released, and the studio must come to rest and answer a tap */
  fault = { module: 'ok', noEnd: false };
  held.splice(0).forEach((r) => r.continue().catch(() => {}));
  await page.evaluate(() => { window.__pw.noEnd = false; if (window.__pwBack) window.__pwBack(); });
  await page.setViewportSize(vp0);
  await page.evaluate(() => { try { LEStudio.closePop(); LEStudio.closeModal(); } catch (e) { /* none open */ } LEStudio.closePanel(); });
  let end = await settle('end', async (st) => (st.panel ? 'closed at the end, but ' + st.panel + ' is open' : ''));
  if (end.problems.length) failures.push({ step: 'end', action: 'close everything', problems: end.problems });
  const phone = (await state()).phone;
  if (phone) {
    const ok = await tapEl('#sx-tabs [data-panel-btn="text"]');
    end = await settle('end tap', async (st) => (st.panel === 'text' ? '' : 'a tap on Text at the end opened ' + st.panel));
    if (!ok) end.problems.unshift('the Text tab cannot be touched at the end');
    if (end.problems.length) failures.push({ step: 'end', action: 'tap Text', problems: end.problems });
  }
  if (o.faults) await page.unroute(MODULE_RE).catch(() => {});
  /* what the studio itself counted: requests, repairs (a repair is a bug caught), how long each request took to rest */
  const studio = await page.evaluate(() => (window.LEStudio && LEStudio.panels && LEStudio.panels.state ? LEStudio.panels.state() : null));
  if (studio && studio.repairs && !o.faults) failures.push({ step: 'end', action: 'repairs', problems: ['the studio had to put its panels right ' + studio.repairs + ' time(s): ' + studio.log.filter((l) => l.kind === 'repair').map((l) => l.what).join(' || ')] });
  return { steps: trail.filter((x) => x !== 'skip').length, failures, trail: trail.filter((x) => x !== 'skip'), studio };
}

module.exports = { run, pageCheck, pageDrag, rng };
