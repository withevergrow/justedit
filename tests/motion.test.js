'use strict';
/* Motion rules of the studios (docs/UI-CRAFT.md section 4; assets/js/le-motion.js, assets/css/le-motion.css):
 * - only transform and opacity move: no transition or keyframe in the studio stylesheets lists a layout or paint property,
 *   and no element in either studio computes one;
 * - the phone sheet follows the finger with one transform write per frame: no layout of the page, no root variable per
 *   move, the canvas untouched; it settles by a transition that can be caught mid-flight, and rests with one layout;
 * - loading shapes sweep by transform, pause off screen and stay still under reduced motion;
 * - nothing travels under reduced motion or when the last input was the keyboard. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const cases = {};

const OWNED = ['studio', 'studio-shell', 'pdf-studio', 'le-panelkit', 'le-studio-home', 'recipes', 'convert', 'expert', 'le-icon-motion', 'le-motion', 'le-feedback'];
/* What may be eased. Colours are paint on one element and never move anything; visibility only times a hide. */
const ALLOWED = /^(none|transform|scale|translate|rotate|opacity|color|background-color|border-color|border-(top|right|bottom|left)-color|outline-color|text-decoration-color|fill|stroke|visibility)$/;
/* Named exceptions in the owned files, each with its reason. */
const EXCEPT = [
  { file: 'recipes.css', sel: /\.rx-tile-art img\.is-after/, prop: 'clip-path', why: 'the before/after reveal on a look tile: paint only, on one picture, while the pointer is over it' },
  { file: 'convert.css', sel: /\.cv-tabs-on\.is-moving/, prop: 'clip-path', why: 'the tab highlight is a clipped copy of the tab row: paint only, 200 ms, on a tap' }
];
/* Keyframes that are not movement: a one-shot ring that draws attention to one control. */
const KEYFRAME_EXCEPT = { 'sx-attn': 'box-shadow', 'ps-mark-flash': 'background,box-shadow', 'xp-flash': 'box-shadow', 'sx-shimmer': 'background-position', 'sh-shimmer': 'background-position', 'ps-shimmer': 'background-position', 'rx-shimmer': 'background-position' };

function splitTop(list) { const out = []; let depth = 0, cur = ''; for (const ch of list) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
function strip(css) { return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')); }

cases['stylesheets: no transition in the studio files lists a layout or paint property'] = async ({ h }) => {
  const bad = [];
  let seen = 0;
  for (const name of OWNED) {
    const file = name + '.css';
    const css = strip(fs.readFileSync(path.join(ROOT, 'assets', 'css', file), 'utf8'));
    h.assert(!/transition\s*:\s*all\b/.test(css), file + ': transition: all');
    const re = /([^{}]*)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css))) {
      const sel = m[1].trim(), body = m[2];
      const tr = /(?:^|[;\s])transition(?:-property)?\s*:\s*([^;]+)/g;
      let t;
      while ((t = tr.exec(body))) {
        seen++;
        for (const part of splitTop(t[1])) {
          const prop = part.split(/\s+/)[0];
          if (/^[\d.]|^var\(|^cubic-bezier|^ease|^linear|^step|^inherit$|^initial$|^unset$/.test(prop)) continue;   /* a time or curve with no property named: "all" */
          if (ALLOWED.test(prop)) continue;
          if (EXCEPT.some((x) => x.file === file && x.prop === prop && x.sel.test(sel))) continue;
          bad.push(file + ' { ' + sel.slice(-70) + ' } ' + prop);
        }
        /* a list with only times in it means "all": not allowed either */
        const named = splitTop(t[1]).some((part) => /^[a-z-]+$/i.test(part.split(/\s+/)[0]) && !/^(ease|linear|inherit|initial|unset)/.test(part.split(/\s+/)[0]));
        if (!named && !/^\s*var\(/.test(t[1])) bad.push(file + ' { ' + sel.slice(-70) + ' } no property named (all): ' + t[1].trim());
      }
    }
  }
  h.assert(seen > 150, 'the scan found the transitions: ' + seen);
  h.assert.equal(bad.length, 0, 'transitions on layout or paint properties:\n  ' + bad.join('\n  '));
};

cases['stylesheets: keyframes in the studio files move with transform and opacity only'] = async ({ h }) => {
  const bad = [];
  let seen = 0;
  for (const name of OWNED) {
    const file = name + '.css';
    const css = strip(fs.readFileSync(path.join(ROOT, 'assets', 'css', file), 'utf8'));
    const re = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g;
    let m;
    while ((m = re.exec(css))) {
      seen++;
      const props = {};
      m[2].replace(/\{([^{}]*)\}/g, (x, body) => { body.split(';').forEach((d) => { const p = d.split(':')[0].trim(); if (p) props[p] = 1; }); return x; });
      const off = Object.keys(props).filter((p) => !/^(transform|opacity|visibility|stroke-dashoffset|stroke-dasharray|color|background-color|border-color|fill|stroke|animation-timing-function|translate|scale|rotate|offset-distance|transform-origin)$/.test(p));
      if (off.length && KEYFRAME_EXCEPT[m[1]] !== off.sort().join(',')) bad.push(file + ' @keyframes ' + m[1] + ': ' + off.join(', '));
    }
    /* a shimmer is a layer that slides, never a moving background */
    const uses = css.match(/animation(?:-name)?\s*:[^;}]*\b(sx-shimmer|sh-shimmer|ps-shimmer|ps-sheen|rx-shimmer|sx-photo-wait)\b(?!-)/g);
    if (uses) bad.push(file + ' still animates a background: ' + uses.join(' | '));
  }
  h.assert(seen > 30, 'the scan found the keyframes: ' + seen);
  h.assert.equal(bad.length, 0, 'keyframes on layout or paint properties:\n  ' + bad.join('\n  '));
};

/* Every element (and its ::before / ::after) on the page: the computed transition list. A property outside the allowed set
   fails when a rule in one of the studio files put it there; rules from other files are reported. */
function scanTransitions(page) {
  return page.evaluate(({ owned, allowed, except }) => {
    const ok = new RegExp(allowed);
    const rules = [];
    function walk(list, href) {
      for (const r of list) {
        if (r.cssRules && r.type !== 1) { walk(r.cssRules, href); continue; }
        if (r.type !== 1) continue;
        const tp = r.style.transitionProperty;
        if (tp) rules.push({ sel: r.selectorText, props: tp.split(',').map((s) => s.trim()), href });
        if (r.cssRules && r.cssRules.length) walk(r.cssRules, href);
      }
    }
    for (const s of document.styleSheets) { try { walk(s.cssRules, (s.href || 'inline').split('/').pop().split('?')[0]); } catch (e) {} }
    const mine = [], foreign = {};
    let count = 0;
    function check(el, pseudo) {
      const cs = getComputedStyle(el, pseudo);
      if (pseudo && cs.content === 'none') return;
      const props = cs.transitionProperty.split(',').map((s) => s.trim());
      const durs = cs.transitionDuration.split(',').map((s) => parseFloat(s));
      props.forEach((p, i) => {
        if ((durs[i % durs.length] || 0) === 0 || ok.test(p)) return;
        let from = null;
        for (const r of rules) {
          if (r.props.indexOf(p) < 0 && !(p === 'all' && r.props.indexOf('all') >= 0)) continue;
          const sels = pseudo ? r.sel.split(',').filter((s) => s.indexOf(pseudo) >= 0 || s.indexOf(pseudo.slice(1)) >= 0).map((s) => s.replace(/::?(before|after)\s*$/, '')) : r.sel.split(',').filter((s) => !/::?(before|after)\s*$/.test(s));
          let hit = false;
          for (const s of sels) { try { if (s.trim() && el.matches(s.trim())) { hit = true; break; } } catch (e) {} }
          if (hit) from = r;
        }
        const tag = (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && el.className.baseVal === undefined ? '.' + String(el.className).trim().split(/\s+/).slice(0, 2).join('.') : '')) + (pseudo || '');
        const file = from ? from.href : 'unknown';
        if (except.some((x) => x.file === file && x.prop === p)) return;
        if (owned.indexOf(file.replace(/\.css$/, '')) >= 0) mine.push(file + ' { ' + from.sel.slice(-60) + ' } ' + p + ' on ' + tag);
        else { const k = file + ': ' + p + (file === 'unknown' ? ' (' + tag + ')' : ''); foreign[k] = (foreign[k] || 0) + 1; }
      });
    }
    document.querySelectorAll('body *').forEach((el) => { count++; check(el, null); check(el, '::before'); check(el, '::after'); });
    return { count, mine: mine.filter((x, i, a) => a.indexOf(x) === i), foreign };
  }, { owned: OWNED, allowed: ALLOWED.source, except: EXCEPT.map((x) => ({ file: x.file, prop: x.prop })) });
}
function report(label, r) {
  const f = Object.keys(r.foreign);
  if (f.length) console.log('    [' + label + '] from other stylesheets (not failing here): ' + f.map((k) => k + ' x' + r.foreign[k]).join('; '));
}
for (const vp of ['desktop', 'phone']) {
  cases[vp + ': nothing in the Design Studio eases a layout or paint property (start, canvas, panels open)'] = async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, vp);
    for (const id of ['text', 'elements', 'layers', 'export']) {
      await page.evaluate((p) => window.LEStudio.openPanel(p), id);
      await page.waitForTimeout(500);
      const r = await scanTransitions(page);
      h.assert(r.count > 200, 'elements scanned: ' + r.count);
      report(vp + ' ' + id, r);
      h.assert.equal(r.mine.length, 0, id + ' panel: eased layout or paint properties:\n  ' + r.mine.slice(0, 30).join('\n  '));
    }
    h.assert.noErrors(page);
  };
}
cases['desktop: nothing on the studio start screen eases a layout or paint property'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && document.querySelector('.sh, .sx-start, #sx-start'));
  await page.waitForTimeout(600);
  const r = await scanTransitions(page);
  report('start', r);
  h.assert.equal(r.mine.length, 0, 'start screen:\n  ' + r.mine.slice(0, 30).join('\n  '));
};

const SAMPLE = path.join(ROOT, 'scripts', 'fixtures', 'sample.pdf');
async function pdfStudio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp);
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  await page.evaluate(async (b) => {
    await LE.pdf.ready();
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForFunction(() => PS.S.pages.length >= 1);
  await page.waitForTimeout(400);
  return page;
}
for (const vp of ['desktop', 'phone']) {
  cases[vp + ': nothing in the PDF Studio eases a layout or paint property (pages, edit and sign panels)'] = async ({ browser, base, h }) => {
    const page = await pdfStudio(h, browser, base, vp);
    for (const id of ['pages', 'edit', 'sign']) {
      await page.evaluate((p) => window.PS.openPanel(p), id);
      await page.waitForTimeout(700);
      const r = await scanTransitions(page);
      report('pdf ' + vp + ' ' + id, r);
      h.assert.equal(r.mine.length, 0, id + ' panel: eased layout or paint properties:\n  ' + r.mine.slice(0, 30).join('\n  '));
    }
    h.assert.noErrors(page);
  };
}

/* ---------- The sheet driver ---------- */
async function withMotion(page) {
  if (!(await page.evaluate(() => !!(window.LE && window.LE.motion)))) await page.addScriptTag({ path: path.join(ROOT, 'assets', 'js', 'le-motion.js') });
  if (!(await page.evaluate(() => [].some.call(document.styleSheets, (s) => /le-motion\.css/.test(s.href || ''))))) await page.addStyleTag({ path: path.join(ROOT, 'assets', 'css', 'le-motion.css') });
}
/* A phone studio with a panel open as a sheet, and its driver: the studio's own (LE.motion.sheet returns the one a sheet
   already has), else one made here on the same element with the same root variable. */
async function sheetPage(h, browser, base, opts) {
  const page = await h.studioWithSample(browser, base, 'phone', opts);
  await withMotion(page);
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const root = document.getElementById('sx'), p = document.getElementById('sx-panel');
    const tabs = document.querySelector('.sx-tabs'), head = document.querySelector('.sx-head');
    const avail = innerHeight - (tabs.offsetHeight || 64) - (head.offsetHeight || 52);
    const snaps = { peek: Math.round(Math.min(avail * 0.3, 148)) + tabs.offsetHeight, half: Math.min(Math.round(avail * 0.56) + tabs.offsetHeight, innerHeight - head.offsetHeight - document.querySelector('.sx-tool').offsetHeight - Math.ceil(innerHeight * 0.4)), full: innerHeight - 8 };   /* the studio's own full size: the whole screen but a sliver (le-studio.js sheetSnaps) */
    window.__snaps = snaps;
    window.__rests = [];
    window.__own = !!p._leSheet;
    window.__sh = LE.motion.sheet(p, { root, prop: '--sheet-h', max: () => snaps.full });
    p.addEventListener('le-sheet-rest', (e) => window.__rests.push(e.detail.px));
    window.__sh.jump(snaps.half);
    window.__rests.length = 0;
  });
  return page;
}

cases['phone: the sheet follows the finger by transform alone: no page layout, no root variable, the canvas untouched'] = async ({ browser, base, h }) => {
  const page = await sheetPage(h, browser, base);
  const r = await page.evaluate(() => new Promise((res) => {
    const root = document.getElementById('sx'), p = document.getElementById('sx-panel'), cv = document.querySelector('#sx-scene canvas.le-view');
    const sh = window.__sh, s = window.__snaps;
    let rootWrites = 0, heightWrites = 0, lastH = p.style.height;
    const mo = new MutationObserver((list) => { list.forEach((m) => { if (m.target === root) rootWrites++; else if (p.style.height !== lastH) { heightWrites++; lastH = p.style.height; } }); });
    mo.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
    mo.observe(p, { attributes: true, attributeFilter: ['style'] });
    const cw = cv.width, ch = cv.height, main = document.querySelector('.sx-main').getBoundingClientRect().height;
    const gaps = [], tops = [], shifts = 0;
    let n = 0, last = performance.now(), layoutShift = 0;
    try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => { layoutShift += e.value; }); }).observe({ type: 'layout-shift', buffered: false }); } catch (e) {}
    /* 20 moves down to below peek, then 40 up past the tallest size */
    function tick(now) {
      gaps.push(now - last); last = now;
      const px = n < 20 ? s.half - n * 12 : (s.half - 240) + (n - 20) * 22;
      sh.follow(px);
      requestAnimationFrame(() => { tops.push(Math.round(p.getBoundingClientRect().top)); });
      if (++n < 60) requestAnimationFrame(tick);
      else requestAnimationFrame(() => requestAnimationFrame(() => {
        mo.takeRecords().forEach(() => {});
        const g = gaps.slice(2).sort((a, b) => a - b);
        res({ rootWrites, heightWrites, canvas: cv.width === cw && cv.height === ch, main: document.querySelector('.sx-main').getBoundingClientRect().height === main,
          p50: g[Math.floor(g.length / 2)], p95: g[Math.floor(g.length * 0.95)], dropped: g.filter((x) => x > 25).length, tops, layoutShift,
          moving: p.classList.contains('le-moving'), will: p.style.willChange, visible: sh.visible(), full: s.full, half: s.half, blur: getComputedStyle(p).backdropFilter });
      }));
    }
    requestAnimationFrame(tick);
  }));
  h.assert.equal(r.rootWrites, 0, 'the root element is not written while the finger moves: ' + r.rootWrites);
  h.assert(r.heightWrites <= 1, 'the sheet\'s box changes height at most once in a drag (when it first goes above its rest size): ' + r.heightWrites);
  h.assert(r.canvas && r.main, 'the canvas and the canvas area keep their size during the drag');
  const distinct = r.tops.filter((t, i, a) => a.indexOf(t) === i).length;
  h.assert(distinct > 45, 'the sheet moved on every frame: ' + distinct + ' positions in 60 frames');
  h.assert(r.moving && r.will === 'transform', 'will-change is on only while it moves: ' + JSON.stringify([r.moving, r.will]));
  h.assert(r.blur === 'none', 'no backdrop blur while it moves: ' + r.blur);
  h.assert(r.visible > r.full && r.visible < r.full + 90, 'past its tallest size it slows down, it does not stop dead: ' + r.visible + ' vs ' + r.full);
  /* the strict budget (p95 17 ms at 4x CPU) is the bench's; here the suite shares the machine, so: mostly on time, no long stall */
  h.assert(r.p50 <= 34, 'frames while dragging (ms): ' + JSON.stringify({ p50: r.p50, p95: r.p95, over25: r.dropped }));
  h.assert.noErrors(page);
};

cases['phone: the sheet settles by a transform transition, rests with one write of the height, and leaves nothing behind'] = async ({ browser, base, h }) => {
  const page = await sheetPage(h, browser, base);
  const r = await page.evaluate(() => new Promise((res) => {
    const root = document.getElementById('sx'), p = document.getElementById('sx-panel'), sh = window.__sh, s = window.__snaps;
    let rootWrites = 0;
    new MutationObserver((l) => { rootWrites += l.length; }).observe(root, { attributes: true, attributeFilter: ['style'] });
    const frames = [], gaps = [];
    let last = performance.now();
    sh.snap(s.full);
    const tr = getComputedStyle(p).transitionProperty, boxAtStart = p.offsetHeight;
    (function tick(now) {
      gaps.push(now - last); last = now;
      frames.push({ top: Math.round(p.getBoundingClientRect().top), box: p.offsetHeight, moving: p.classList.contains('le-moving') });
      if (window.__rests.length && !p.classList.contains('le-moving')) {
        const g = gaps.slice(2).sort((a, b) => a - b);
        return res({ tr, boxAtStart, frames, rootWrites, rests: window.__rests.slice(), h: root.style.getPropertyValue('--sheet-h'), inline: [p.style.transform, p.style.height, p.style.willChange, p.style.transition],
          rect: Math.round(p.getBoundingClientRect().height), full: s.full, p50: g[Math.floor(g.length / 2)], p95: g[Math.floor(g.length * 0.95)], over25: g.filter((x) => x > 25).length, n: g.length });
      }
      requestAnimationFrame(tick);
    })(last);
  }));
  h.assert(/^transform(, visibility)?$/.test(r.tr), 'the settle is a transition on transform: ' + r.tr);
  h.assert.equal(r.boxAtStart, r.full, 'the box takes its new height once, before it moves');
  const mid = r.frames.filter((f) => f.moving);
  h.assert(mid.length >= 4, 'it travels over several frames: ' + mid.length);
  h.assert(mid.every((f) => f.box === r.full), 'the box height does not change while it travels');
  const tops = mid.map((f) => f.top);
  h.assert(tops.every((t, i) => i === 0 || t <= tops[i - 1]) && tops[0] - tops[tops.length - 1] > 100, 'it rises smoothly: ' + tops.join(','));
  h.assert.equal(r.rootWrites, 1, 'the root variable is written once, at rest');
  h.assert.equal(r.h, r.full + 'px', 'to the height at rest');
  h.assert.equal(JSON.stringify(r.rests), JSON.stringify([r.full]), 'onRest runs once');
  h.assert.equal(r.inline.join('|'), '|||', 'no inline transform, height, will-change or transition left: ' + r.inline.join('|'));
  h.assert.equal(r.rect, r.full, 'the sheet is its rest height');
  h.assert(r.n < 10 || r.p50 <= 34, 'frames while settling (ms): ' + JSON.stringify({ p50: r.p50, p95: r.p95, over25: r.over25, n: r.n }));
  h.assert.noErrors(page);
};

cases['phone: a settle can be caught mid-flight and turned around from where it is; a flick down closes it'] = async ({ browser, base, h }) => {
  const page = await sheetPage(h, browser, base);
  const r = await page.evaluate(() => new Promise((res) => {
    const p = document.getElementById('sx-panel'), sh = window.__sh, s = window.__snaps, root = document.getElementById('sx');
    const top = () => p.getBoundingClientRect().top;
    sh.snap(s.full);
    (function wait() {
      if (sh.visible() < s.half + 40) return requestAnimationFrame(wait);   /* on its way up */
      const before = top(), visBefore = sh.visible();
      sh.snap(s.peek);                      /* turned around */
      const after = top();
      setTimeout(() => {
        const mid2 = top();
        sh.follow(sh.visible());            /* caught by a finger */
        const caught = top();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const held = top();
          let done = 0;
          const t0 = performance.now();
          sh.snap(0, { velocity: 1.4, done: () => { done++; p.hidden = true; } });
          const wait = setInterval(() => {
            if (!done && performance.now() - t0 < 1500) return;
            clearInterval(wait);
            res({ before, after, visBefore, full: s.full, half: s.half, mid2, caught, held, done, ms: performance.now() - t0, h: root.style.getPropertyValue('--sheet-h'), rests: window.__rests.slice(), moving: p.classList.contains('le-moving'), inline: p.style.transform + p.style.height + p.style.willChange });
          }, 16);
        }));
      }, 90);
    })();
  }));
  h.assert(r.visBefore > r.half + 10 && r.visBefore < r.full - 10, 'caught on the way up: ' + r.visBefore);
  h.assert(Math.abs(r.before - r.after) < 3, 'turning around starts from where it is, no jump: ' + r.before + ' to ' + r.after);
  h.assert(r.mid2 > r.after + 4, 'and heads back down: ' + r.after + ' to ' + r.mid2);
  h.assert(Math.abs(r.mid2 - r.caught) < 4 && Math.abs(r.caught - r.held) < 2, 'a finger catches it and it stays under the finger: ' + [r.mid2, r.caught, r.held].join(','));
  h.assert.equal(r.done, 1, 'the flick closes it, once');
  h.assert(r.ms >= 150 && r.ms < 520, 'a flick settles fast, but not at once: ' + Math.round(r.ms) + ' ms');
  h.assert.equal(r.h, '0px', 'the canvas gets the room back at rest');
  h.assert.equal(JSON.stringify(r.rests), '[0]', 'one rest (the caught motions never rested): ' + JSON.stringify(r.rests));
  h.assert(!r.moving && r.inline === '', 'nothing left on the sheet: ' + r.inline);
  h.assert.noErrors(page);
};

cases['phone: reduced motion and keyboard input change the sheet at once, with no travel'] = async ({ browser, base, h }) => {
  const page = await sheetPage(h, browser, base);
  const sync = () => page.evaluate(() => {
    const p = document.getElementById('sx-panel'), sh = window.__sh, s = window.__snaps;
    const to = Math.abs(sh.rest() - s.full) < 2 ? s.half : s.full;
    sh.snap(to);
    return { moving: p.classList.contains('le-moving'), rect: Math.round(p.getBoundingClientRect().height), to, h: document.getElementById('sx').style.getPropertyValue('--sheet-h'), still: LE.motion.still() };
  });
  let r = await sync();
  h.assert(r.moving && !r.still, 'with a pointer it travels');
  await page.waitForTimeout(600);
  await page.keyboard.press('ArrowDown');
  r = await sync();
  h.assert(r.still && !r.moving && r.rect === r.to && r.h === r.to + 'px', 'after a key press the sheet changes at once: ' + JSON.stringify(r));
  h.assert(await page.evaluate(() => document.documentElement.classList.contains('le-kbd')), 'the page knows the keyboard is in use');
  await page.touchscreen.tap(195, 120);
  h.assert(!(await page.evaluate(() => LE.motion.still())), 'a touch brings motion back');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  r = await sync();
  h.assert(r.still && !r.moving && r.rect === r.to && r.h === r.to + 'px', 'under reduced motion the sheet changes at once: ' + JSON.stringify(r));
  const anim = await page.evaluate(() => { const p = document.getElementById('sx-panel'); return document.getAnimations().filter((a) => a.playState === 'running' && p.contains(a.effect.target)).length; });
  h.assert.equal(anim, 0, 'nothing in the sheet animates under reduced motion');
  h.assert.noErrors(page);
};

cases['phone: the sheet stylesheet moves by transform and never eases the canvas area'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const p = document.getElementById('sx-panel'), m = document.querySelector('.sx-main');
    const cs = getComputedStyle(p), ms = getComputedStyle(m);
    const out = { panel: cs.transitionProperty, main: ms.transitionProperty, mainDur: ms.transitionDuration, atRest: cs.transform, will: cs.willChange };
    const root = document.getElementById('sx');
    root.classList.add('sheet-drag');   /* under the finger: not eased */
    p.style.setProperty('--sheet-y', '120px');
    out.seam = getComputedStyle(p).transform;
    p.style.removeProperty('--sheet-y');
    root.classList.remove('sheet-drag');
    return out;
  });
  h.assert(/^transform/.test(r.panel) && !/height|padding|top|bottom/.test(r.panel), 'the sheet eases transform only: ' + r.panel);
  h.assert(!/padding|height/.test(r.main) || /^0s/.test(r.mainDur), 'the canvas area is not eased: ' + r.main + ' ' + r.mainDur);
  h.assert(r.will === 'auto', 'no will-change at rest: ' + r.will);
  h.assert(/matrix\(1, 0, 0, 1, 0, 120\)|matrix3d\(.*, 0, 120, 0, 1\)/.test(r.seam), '--sheet-y on the panel moves it by transform: ' + r.seam);
};

/* ---------- PDF Studio sheet ---------- */
cases['pdf phone: the sheet slides in and out by transform, stays visible until it has left, and changes size by a slide'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base, 'phone');
  await withMotion(page);
  await page.evaluate(() => window.PS.openPanel('pages'));
  await page.waitForTimeout(700);
  const css = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('ps-panel')); return { tr: cs.transitionProperty, vis: cs.visibility }; });
  h.assert.equal(css.tr, 'transform, visibility', 'transform (and visibility for the hide), no height: ' + css.tr);
  h.assert.equal(css.vis, 'visible', 'open');
  /* half to full through the driver's flip: one change of height, then a slide */
  const r = await page.evaluate(() => new Promise((res) => {
    const p = document.getElementById('ps-panel');
    const sh = window.__psh = (window.__psh || LE.motion.sheet(p, { max: () => innerHeight * 0.9 }));
    const top0 = p.getBoundingClientRect().top, h0 = p.offsetHeight;
    sh.flip(() => p.setAttribute('data-snap', 'full'));
    const top1 = p.getBoundingClientRect().top, h1 = p.offsetHeight, frames = [];
    (function tick() {
      frames.push({ top: Math.round(p.getBoundingClientRect().top), box: p.offsetHeight });
      if (p.classList.contains('le-moving') && frames.length < 90) return requestAnimationFrame(tick);
      res({ top0, h0, top1, h1, frames, inline: p.style.transform + p.style.height + p.style.willChange + p.style.transition, end: Math.round(p.getBoundingClientRect().top), endH: p.offsetHeight });
    })();
  }));
  h.assert(r.h1 > r.h0 + 50, 'full is taller than half: ' + r.h0 + ' to ' + r.h1);
  h.assert(Math.abs(r.top1 - r.top0) < 2, 'the change of height does not show: what is on screen starts where it was (' + r.top0 + ', ' + r.top1 + ')');
  h.assert(r.frames.length >= 4 && r.frames.every((f) => f.box === r.h1), 'one height while it slides');
  h.assert(r.end < r.top0 - 50 && r.inline === '' && r.endH === r.h1, 'it ends at full with nothing left inline: ' + JSON.stringify([r.end, r.inline]));
  /* closing: still visible while it slides out, hidden after */
  const c = await page.evaluate(() => new Promise((res) => {
    const p = document.getElementById('ps-panel');
    window.PS.setSheet('closed');
    const now = getComputedStyle(p).visibility, top = p.getBoundingClientRect().top;
    setTimeout(() => { const midTop = p.getBoundingClientRect().top; setTimeout(() => res({ now, top, midTop, after: getComputedStyle(p).visibility }), 500); }, 120);
  }));
  h.assert.equal(c.now, 'visible', 'a closing sheet stays in view while it leaves');
  h.assert(c.midTop > c.top + 20, 'and slides down: ' + c.top + ' to ' + c.midTop);
  h.assert.equal(c.after, 'hidden', 'then it is hidden');
  h.assert.noErrors(page);
};

/* ---------- Loading shapes ---------- */
cases['loading shapes: the size of what arrives, a sweep on transform, paused off screen, still under reduced motion'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await withMotion(page);
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(400);
  const r = await page.evaluate(async () => {
    const body = document.getElementById('sx-panel-body');
    const host = document.createElement('div');
    body.insertBefore(host, body.firstChild);
    const out = {};
    for (const kind of ['rows', 'cards', 'tiles', 'thumbs', 'pages', 'start']) {
      const n = LE.motion.skeleton(kind, 4);
      host.appendChild(n);
      const sk = n.querySelector('.le-sk');
      const an = sk.getAnimations({ subtree: true })[0];
      const kf = an ? an.effect.getKeyframes() : [];
      out[kind] = { role: n.getAttribute('role'), busy: n.getAttribute('aria-busy'), n: n.children.length, h: Math.round(n.getBoundingClientRect().height), anim: an && an.animationName,
        props: kf.reduce((a, k) => a.concat(Object.keys(k).filter((p) => !/^(offset|easing|composite|computedOffset)$/.test(p))), []).filter((p, i, a) => a.indexOf(p) === i), bg: getComputedStyle(sk).backgroundImage };
    }
    out.rowH = Math.round(host.querySelector('.le-skel-row').getBoundingClientRect().height);
    out.cardRatio = (() => { const a = host.querySelector('.le-sk-art').getBoundingClientRect(); return +(a.width / a.height).toFixed(2); })();
    /* pushed off screen: the sweep pauses */
    const far = LE.motion.skeleton('rows', 2);
    far.style.cssText = 'position:fixed;top:300vh;left:0;width:200px';
    document.body.appendChild(far);
    await new Promise((res) => setTimeout(res, 250));
    out.off = far.classList.contains('is-off');
    out.offState = getComputedStyle(far.querySelector('.le-sk'), '::after').animationPlayState;
    out.onState = getComputedStyle(host.querySelector('.le-sk'), '::after').animationPlayState;
    /* content arrives: swapped in place, a short fade and no movement */
    const real = document.createElement('div'); real.textContent = 'Real rows'; real.style.height = '56px';
    const first = host.firstChild;
    LE.motion.arrive(first, real);
    const ra = real.getAnimations()[0];
    out.arrive = { there: real.parentNode === host, gone: !first.isConnected, cls: real.classList.contains('le-reveal'), dur: ra && ra.effect.getTiming().duration, props: ra ? ra.effect.getKeyframes().reduce((a, k) => a.concat(Object.keys(k)), []).filter((p) => /transform|opacity/.test(p)).filter((p, i, a) => a.indexOf(p) === i) : [] };
    /* the studio's own placeholders */
    const sx = document.createElement('i'); sx.className = 'sx-skel'; sx.style.cssText = 'height:40px;width:120px'; host.appendChild(sx);
    const sa = sx.getAnimations({ subtree: true })[0];
    out.sx = { bg: getComputedStyle(sx).backgroundImage, anim: sa && sa.animationName, props: sa ? Object.keys(sa.effect.getKeyframes()[1] || sa.effect.getKeyframes()[0]).filter((p) => /transform|background/.test(p)) : [] };
    return out;
  });
  for (const kind of ['rows', 'cards', 'tiles', 'thumbs', 'pages', 'start']) {
    const k = r[kind];
    h.assert(k.role === 'status' && k.busy === 'true' && k.n >= 2 && k.h > 20, kind + ': a status region with shapes in it: ' + JSON.stringify(k));
    h.assert(k.anim === 'le-sweep' && k.props.join() === 'transform' && k.bg === 'none', kind + ': the sweep is a transform, not a moving background: ' + JSON.stringify(k));
  }
  h.assert.equal(r.rowH, 56, 'a row placeholder is as tall as a panel row');
  h.assert(Math.abs(r.cardRatio - 0.8) < 0.03, 'a card placeholder has the card ratio (4:5): ' + r.cardRatio);
  h.assert(r.off && r.offState === 'paused' && r.onState === 'running', 'the sweep pauses off screen: ' + JSON.stringify([r.off, r.offState, r.onState]));
  h.assert(r.arrive.there && r.arrive.gone && r.arrive.cls && r.arrive.dur <= 150 && r.arrive.props.join() === 'opacity', 'content fades in over 120 ms with no movement: ' + JSON.stringify(r.arrive));
  h.assert(r.sx.bg === 'none' && r.sx.anim === 'sx-sweep' && r.sx.props.join() === 'transform', 'the studio placeholder sweeps by transform: ' + JSON.stringify(r.sx));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await page.evaluate(() => document.getAnimations().filter((a) => /sweep/.test(a.animationName || '') && a.playState === 'running').length);
  h.assert.equal(still, 0, 'no sweep runs under reduced motion');
  h.assert.noErrors(page);
};

cases['progress fills move by transform while the script sets a width'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => window.LEStudio.openPanel('text'));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => new Promise((res) => {
    const body = document.getElementById('sx-panel-body');
    const bar = document.createElement('div'); bar.className = 'sx-progress'; bar.innerHTML = '<i style="width:10%"></i>';
    body.insertBefore(bar, body.firstChild);
    const i = bar.firstChild, w = bar.getBoundingClientRect().width;
    const edge = () => { const m = new DOMMatrixReadOnly(getComputedStyle(i, '::before').transform); return Math.round(parseFloat(getComputedStyle(i, '::before').width) + m.m41); };
    const start = edge();
    requestAnimationFrame(() => {
      i.style.width = '80%';
      const tr = getComputedStyle(i).transitionProperty + '/' + getComputedStyle(i).transitionDuration, ptr = getComputedStyle(i, '::before').transitionProperty;
      const seen = [], t0 = performance.now();
      (function tick() { seen.push(edge()); if (performance.now() - t0 < 600) return requestAnimationFrame(tick); const end = edge(); res({ w, start, mid: seen.filter((x) => x > start + 2 && x < end - 2)[0] || start, end, tr, ptr }); })();
    });
  }));
  h.assert.equal(r.ptr, 'transform', 'the fill eases transform: ' + r.ptr);
  h.assert(!/width/.test(r.tr.split('/')[0]) || /^0s/.test(r.tr.split('/')[1]), 'width itself is not eased: ' + r.tr);
  h.assert(Math.abs(r.start - r.w * 0.1) < 2 && Math.abs(r.end - r.w * 0.8) < 2, 'the fill shows the width that was set: ' + JSON.stringify(r));
  h.assert(r.mid > r.start + 2 && r.mid < r.end - 2, 'and gets there over time: ' + JSON.stringify([r.start, r.mid, r.end]));
};

/* ---------- Panel and sheet motion, frame by frame (the UX review after the speed round) ---------- */
cases['desktop: a closing panel slides out in its own place: its box does not jump and nothing in it reflows; it opens with its contents on its first frame'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.mouse.click(700, 880);   /* a pointer was the last input (a key would turn the motion off) */
  await page.evaluate(() => { if (window.LEStudio.S.panel) window.LEStudio.closePanel(); });
  await page.waitForTimeout(400);
  /* open: on the first frame the frame shows (part way in) with its contents, and they do not fade in a second time */
  const first = await page.evaluate(() => new Promise((res) => {
    window.LEStudio.openPanel('layers');
    requestAnimationFrame(() => {
      const p = document.getElementById('sx-panel'), b = document.getElementById('sx-panel-body');
      const kid = b.firstElementChild;
      res({ opacity: +getComputedStyle(p).opacity, kids: b.children.length, kidAnim: kid ? kid.getAnimations().length : -1, kidOpacity: kid ? +getComputedStyle(kid).opacity : 0 });
    });
  }));
  h.assert(first.kids > 0 && first.opacity > 0.25, 'the first frame shows the panel with its contents: ' + JSON.stringify(first));
  h.assert(first.kidAnim === 0 && first.kidOpacity === 1, 'the contents do not fade in again inside the frame: ' + JSON.stringify(first));
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => new Promise((res) => {
    const p = document.getElementById('sx-panel'), b = document.getElementById('sx-panel-body');
    const tx = (n) => { const t = getComputedStyle(n).transform; const m = /matrix\(([^)]+)\)/.exec(t); return m ? parseFloat(m[1].split(',')[4]) : 0; };
    const box = () => { const q = p.getBoundingClientRect(); return { x: Math.round((q.left - tx(p)) * 10) / 10, vx: Math.round(q.left * 10) / 10, y: Math.round(q.top * 10) / 10, w: Math.round(q.width), h: Math.round(q.height), kid: b.firstElementChild ? Math.round(b.firstElementChild.getBoundingClientRect().width) : 0, o: +getComputedStyle(p).opacity }; };
    const start = box(), frames = [];
    window.LEStudio.closePanel();
    (function tick() {
      if (p.hidden) return res({ start, frames });
      frames.push(box());
      requestAnimationFrame(tick);
    })();
  }));
  const moving = r.frames.filter((f) => f.o < 1);
  h.assert(moving.length >= 2, 'it fades out over several frames: ' + JSON.stringify(r.frames));
  const bad = r.frames.filter((f) => Math.abs(f.x - r.start.x) > 0.5 || Math.abs(f.y - r.start.y) > 0.5 || f.w !== r.start.w || f.h !== r.start.h || f.kid !== r.start.kid);
  h.assert.equal(bad.length, 0, 'the panel box stays in its cell (left, top, size) and its contents keep their width: start ' + JSON.stringify(r.start) + ', off: ' + JSON.stringify(bad.slice(0, 3)));
  h.assert(r.frames.every((f) => f.vx <= r.start.vx + 0.5 && f.vx >= r.start.vx - 13), 'it only slides back by its 12 px: ' + JSON.stringify(r.frames.map((f) => f.vx)));
  h.assert.noErrors(page);
};

/* Pointer events on the sheet's grip, one every 16 ms, as a finger sends them. */
function fling(page, dy, steps, gap, pause) {
  return page.evaluate(([dy, steps, gap, pause]) => new Promise((res) => {
    const el = document.querySelector('.sx-sheet-grip'), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y0 = r.top + r.height / 2;
    const ev = (t, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    ev('pointerdown', y0);
    let i = 0;
    const id = setInterval(() => {
      i++;
      ev('pointermove', y0 + dy * i / steps);
      if (i < steps) return;
      clearInterval(id);
      setTimeout(() => { ev('pointerup', y0 + dy); res(); }, pause || 0);
    }, gap);
  }), [dy, steps, gap, pause]);
}

cases['phone: a hard flick down from half closes the sheet in one go; a slow drag still snaps; a flick up goes to full'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  const half = async () => {
    await page.evaluate(() => { if (!window.LEStudio.S.panel) window.LEStudio.openPanel('layers'); });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.LEStudio.sheet('half'));
    await page.waitForTimeout(600);
    h.assert.equal(await page.evaluate(() => window.LEStudio.sheet()), 'half', 'starts at half');
  };
  const state = () => page.evaluate(() => ({ panel: window.LEStudio.S.panel, sheet: window.LEStudio.sheet(), hidden: document.getElementById('sx-panel').hidden }));
  /* the same 132 px, slowly with a stop before letting go: friction and snapping as before (to the nearest size, peek) */
  await half();
  await fling(page, 132, 6, 90, 160);
  await page.waitForTimeout(700);
  let s = await state();
  h.assert(s.panel && !s.hidden && s.sheet === 'peek', 'a slow drag snaps to the nearest size: ' + JSON.stringify(s));
  /* a flick up goes to full */
  await half();
  await fling(page, -90, 5, 16);
  await page.waitForTimeout(700);
  s = await state();
  h.assert(s.panel && s.sheet === 'full', 'a flick up goes to full: ' + JSON.stringify(s));
  /* a hard flick down (132 px in about 100 ms) closes it from half, not just to the small size */
  await half();
  await fling(page, 132, 6, 16);
  await page.waitForTimeout(800);
  s = await state();
  h.assert(!s.panel && s.hidden, 'a hard flick down closes it in one go: ' + JSON.stringify(s));
  h.assert.noErrors(page);
};

cases['phone: the tool strip travels with the sheet and is in place when it rests (no jump at rest, none when it closes)'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  /* frames while the sheet moves and the first ones after: the strip's top, the sheet's top, moving or not */
  const watch = (act) => page.evaluate((act) => new Promise((res) => {
    const p = document.getElementById('sx-panel'), t = document.getElementById('sx-tool'), out = [];
    const snap = () => { const a = t.getBoundingClientRect(), b = p.getBoundingClientRect(); return { tool: Math.round(a.top), toolB: Math.round(a.bottom), sheet: p.hidden ? null : Math.round(b.top), moving: p.classList.contains('le-moving') }; };
    out.push(snap());
    if (act === 'open') window.LEStudio.openPanel('layers');
    else if (act === 'close') window.LEStudio.closePanel();
    else window.LEStudio.sheet(act);
    let still = 0;
    (function tick() {
      out.push(snap());
      const f = out[out.length - 1];
      if (!f.moving && out.length > 3) still++;
      if (still > 4 || out.length > 120) return res({ frames: out, inline: t.style.transform + t.style.translate + t.style.transition + t.style.willChange });
      requestAnimationFrame(tick);
    })();
  }), act);
  const steps = (fr) => fr.slice(1).map((f, i) => Math.abs(f.tool - fr[i].tool));
  const check = (r, what, total) => {
    const fr = r.frames, moving = fr.filter((f) => f.moving), rest = fr[fr.length - 1];
    h.assert(moving.length >= 3, what + ': the sheet moved over several frames: ' + moving.length);
    const travelled = moving.filter((f) => f.tool !== fr[0].tool).length;
    h.assert(travelled >= 2, what + ': the strip moves while the sheet does: ' + JSON.stringify(fr.map((f) => f.tool)));
    const big = Math.max(...steps(fr));
    h.assert(big < Math.max(40, total * 0.6), what + ': no jump (largest step ' + big + ' px of ' + total + '): ' + JSON.stringify(fr.map((f) => f.tool)));
    h.assert.equal(r.inline, '', what + ': nothing left on the strip at rest');
    return rest;
  };
  let r = await watch('open');
  let rest = check(r, 'open', Math.abs(r.frames[0].tool - r.frames[r.frames.length - 1].tool));
  h.assert(Math.abs(rest.toolB - rest.sheet) <= 1, 'open: at rest the strip sits on the sheet: ' + JSON.stringify(rest));
  await page.waitForTimeout(300);
  /* between sizes the strip stays on the sheet's edge on every frame */
  r = await watch('full');
  rest = check(r, 'to full', Math.abs(r.frames[0].tool - r.frames[r.frames.length - 1].tool));
  const off = r.frames.filter((f) => f.moving && f.sheet != null && Math.abs(f.toolB - f.sheet) > 3);
  h.assert.equal(off.length, 0, 'to full: the strip rides the sheet edge on every frame: ' + JSON.stringify(off.slice(0, 4)));
  await page.waitForTimeout(300);
  r = await watch('half');
  check(r, 'to half', Math.abs(r.frames[0].tool - r.frames[r.frames.length - 1].tool));
  /* At full the sheet is the whole screen and the strip waits under the header, behind it: it joins the edge once the
     edge has come down to it. */
  const under = rest.toolB;
  const off2 = r.frames.filter((f) => f.moving && f.sheet != null && f.sheet > under && Math.abs(f.toolB - f.sheet) > 3);
  h.assert.equal(off2.length, 0, 'to half (the room is given back mid-flight): the strip rides the sheet edge: ' + JSON.stringify(off2.slice(0, 4)));
  await page.waitForTimeout(300);
  r = await watch('close');
  const startTop = r.frames[0].tool;
  check(r, 'close', Math.abs(startTop - r.frames[r.frames.length - 1].tool));
  h.assert(r.frames[1].tool <= startTop + 2, 'close: the strip does not drop to the bottom at once: ' + JSON.stringify(r.frames.slice(0, 4)));
  h.assert.noErrors(page);
};

module.exports = cases;
