'use strict';
/* Quick makers and the full-screen apps on a phone (Dec 2026 stability pass): a failure is said where the person is
   looking, the preview never goes blank, the keyboard leaves the field and Make it on screen, nothing typed is lost, and
   nothing covers what has to be tapped. Real touches throughout. */
const cases = {};

async function maker(h, browser, base, id, vp) {
  const page = await h.open(browser, base, '/studio/?make=' + id, vp || 'phone');
  page.setDefaultTimeout(30000);
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form() && LEStudioMakers.form().canvas.querySelector('canvas'), null, { timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('.mk-busy').hidden);
  await page.waitForTimeout(300);
  return page;
}
/* A real tap on the centre of a selector, scrolled to the bottom of its scroller first (the preview is sticky at the top). */
async function tap(page, sel) {
  const pt = await page.evaluate((s) => { const e = document.querySelector(s); e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
  await page.waitForTimeout(120);
  if (page.viewportSize().width > 899) await page.click(sel); else await page.touchscreen.tap(pt[0], pt[1]);
}
/* Is the element what a finger at its centre would hit, and is it inside the window? */
function reach(page, sel) {
  return page.evaluate((s) => {
    const e = document.querySelector(s); if (!e) return { missing: true };
    const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hit: !!top && (top === e || e.contains(top)), seen: r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.width > 0, over: top ? String(top.className).slice(0, 40) : null, top: Math.round(r.top), bottom: Math.round(r.bottom) };
  }, sel);
}
function toastOnTop(page) {
  return page.evaluate(() => {
    const t = document.getElementById('sx-toast'), r = t.getBoundingClientRect();
    /* over the maker sheet the bar lets taps through (pointer-events: none): judged here by what is painted on top */
    const was = t.style.pointerEvents; t.style.pointerEvents = 'auto';
    const top = r.width ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
    t.style.pointerEvents = was;
    return { text: t.hidden ? '' : t.textContent, onTop: !!top && (top === t || t.contains(top)), over: top ? top.tagName + '.' + String(top.className).slice(0, 30) : null };
  });
}

cases['390x844 Make it that fails says so above the button, keeps the form, and Try again makes the design'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'quote');
  await page.fill('.mk-field[data-key="quote"] textarea', 'Measure twice, cut once.');
  await page.evaluate(() => { const M = LE.makers, real = M.build; window.__fail = true; M.build = function () { return window.__fail ? Promise.reject(new Error('')) : real.apply(M, arguments); }; });
  await tap(page, '.mk-make');
  await page.waitForFunction(() => document.querySelector('.mk-foot .mk-fail'), null, { timeout: 8000 });
  const s = await page.evaluate(() => { const f = document.querySelector('.mk-foot .mk-fail'), b = document.querySelector('.mk-make'); return { text: f.textContent, role: f.getAttribute('role'), btn: b.textContent, disabled: b.disabled, typed: document.querySelector('.mk-field[data-key="quote"] textarea').value }; });
  h.assert(/could not be made/i.test(s.text) && /Nothing you typed is lost/.test(s.text), 'the sheet says what happened: ' + s.text);
  h.assert.equal(s.role, 'alert', 'it is announced');
  h.assert(s.btn === 'Try again' && !s.disabled, 'the button offers another go: ' + JSON.stringify(s));
  h.assert.equal(s.typed, 'Measure twice, cut once.', 'the words are still in the form');
  const f = await reach(page, '.mk-foot .mk-fail');
  h.assert(f.hit && f.seen, 'the message is on screen and not covered: ' + JSON.stringify(f));
  h.assert(!/—/.test(s.text), 'no em dash');
  await page.evaluate(() => { window.__fail = false; });
  await tap(page, '.mk-make');
  await page.waitForFunction(() => !document.querySelector('.mk-sheet') && LEStudio.scene.layers().length > 0, null, { timeout: 20000 });
  h.assert(/Measure twice/.test(JSON.stringify(await h.doc(page))), 'the second try made the design with the typed words');
};

cases['390x844 a preview that cannot be drawn keeps the last picture, says so with Try again, and "Updating" shows with the tap'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'certificate');
  await page.evaluate(() => { const M = LE.makers; window.__rp = M.renderPage; M.renderPage = function () { return new Promise((res, rej) => setTimeout(() => rej(new Error('Canvas area exceeds the maximum limit')), 400)); }; });
  await tap(page, '.mk-style:not([aria-pressed="true"])');
  await page.waitForTimeout(100);   /* inside the 150 ms a busy state has to show in */
  h.assert(await page.evaluate(() => !document.querySelector('.mk-busy').hidden), 'the preview says it is updating within 150 ms of the tap');
  h.assert(await page.evaluate(() => !!LEStudioMakers.form().canvas.querySelector('canvas')), 'the old picture stays while the new one is made');
  await page.waitForFunction(() => document.querySelector('.mk-preview .mk-pfail'), null, { timeout: 8000 });
  const s = await page.evaluate(() => ({ text: document.querySelector('.mk-pfail span').textContent, canvas: !!LEStudioMakers.form().canvas.querySelector('canvas'), busy: !document.querySelector('.mk-busy').hidden }));
  h.assert(/preview could not be updated/i.test(s.text), 'the preview says it could not update: ' + s.text);
  h.assert(s.canvas && !s.busy, 'the last good picture is still there and nothing spins for ever');
  const mk = await reach(page, '.mk-make');
  h.assert(mk.hit && mk.seen, 'Make it still works from here: ' + JSON.stringify(mk));
  await page.evaluate(() => { LE.makers.renderPage = window.__rp; });
  await page.touchscreen.tap(...(await page.evaluate(() => { const r = document.querySelector('.mk-pfail .mk-retry').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })));
  await page.waitForFunction(() => !document.querySelector('.mk-pfail') && document.querySelector('.mk-busy').hidden, null, { timeout: 15000 });
  h.assert(await page.evaluate(() => !!LEStudioMakers.form().canvas.querySelector('canvas')), 'Try again drew it');
};

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';
  cases[tag + ' with the keyboard up the field being typed in and Make it are both on screen'] = async ({ browser, base, h }) => {
    const page = await maker(h, browser, base, 'businesscard', vp);
    const size = page.viewportSize();
    await tap(page, '.mk-field[data-key="name"] input');
    await page.waitForFunction(() => document.activeElement && document.activeElement.tagName === 'INPUT');
    /* Android Chrome (interactive-widget=resizes-content): the window gets shorter by the keyboard */
    await page.setViewportSize({ width: size.width, height: size.height - (vp === 'phone' ? 336 : 300) });
    await page.waitForFunction(() => document.querySelector('.mk-sheet.is-kbd'), null, { timeout: 5000 });
    await page.waitForFunction(() => { const a = document.activeElement.getBoundingClientRect(), ft = document.querySelector('.mk-foot').getBoundingClientRect(); return a.bottom <= ft.top + 1; }, null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => {
      const a = document.activeElement.getBoundingClientRect(), pv = document.querySelector('.mk-preview').getBoundingClientRect(), ft = document.querySelector('.mk-foot').getBoundingClientRect(), mk = document.querySelector('.mk-make').getBoundingClientRect();
      return { field: [Math.round(a.top), Math.round(a.bottom)], preview: Math.round(pv.bottom), previewH: Math.round(pv.height), foot: Math.round(ft.top), make: Math.round(mk.bottom), h: window.innerHeight, picture: !!document.querySelector('.mk-canvas canvas') };
    });
    h.assert(s.field[0] >= s.preview - 1 && s.field[1] <= s.foot + 1, 'the field is between the preview and the buttons: ' + JSON.stringify(s));
    h.assert(s.foot - s.preview >= 150, 'there is room to see what is typed: ' + JSON.stringify(s));
    h.assert(s.make <= s.h + 1, 'Make it is above the keyboard: ' + JSON.stringify(s));
    h.assert(s.picture && s.previewH >= 80, 'the preview is still there, smaller: ' + JSON.stringify(s));
    /* the keyboard goes: the big preview is back */
    await page.evaluate(() => document.activeElement.blur());
    await page.setViewportSize(size);
    await page.waitForFunction(() => !document.querySelector('.mk-sheet.is-kbd'), null, { timeout: 5000 });
    h.assert(await page.evaluate(() => document.querySelector('.mk-preview').getBoundingClientRect().height >= 200), 'the preview is large again');
    h.assert.noErrors(page);
  };

  cases[tag + ' business makers: the business chip does not cover Guided or All fields, and both can be tapped'] = async ({ browser, base, h }) => {
    const page = await maker(h, browser, base, 'businesscard', vp);
    await page.waitForFunction(() => document.querySelector('.mk-switch .bp-chip'), null, { timeout: 10000 });
    for (const v of ['wizard', 'full']) {
      const r = await reach(page, '.mk-modes button[data-v="' + v + '"]');
      h.assert(r.hit && r.seen, v + ' can be tapped: ' + JSON.stringify(r));
    }
    const chip = await reach(page, '.mk-switch .bp-chip');
    h.assert(chip.hit && chip.seen, 'the chip can be tapped: ' + JSON.stringify(chip));
    h.assert(await page.evaluate(() => { const c = document.querySelector('.mk-switch .bp-chip').getBoundingClientRect(), m = document.querySelector('.mk-modes').getBoundingClientRect(); return c.right <= window.innerWidth + 1 && (c.bottom <= m.top + 1 || c.right <= m.left + 1); }), 'the chip and the switch do not overlap');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
  };
});

cases['390x844 what scrolls under the sticky preview stays under it (help marks, the set-up card)'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'catalogue');
  await page.waitForTimeout(2500);   /* the help marks arrive with the panel helper, after idle */
  const bad = await page.evaluate(async () => {
    const body = document.querySelector('.mk-body'), pv = document.querySelector('.mk-preview'), out = [];
    for (let y = 0; y <= body.scrollHeight - body.clientHeight; y += 90) {
      body.scrollTop = y;
      await new Promise((r) => requestAnimationFrame(r));
      const r = pv.getBoundingClientRect();
      for (let px = r.left + 8; px < r.right; px += 24) for (let py = r.top + 8; py < r.bottom; py += 24) {
        const e = document.elementFromPoint(px, py);
        if (e && !pv.contains(e)) { out.push((e.className || e.tagName) + '@' + y); if (out.length > 3) return out; }
      }
    }
    return out;
  });
  h.assert.equal(bad.length, 0, 'nothing is drawn over the preview: ' + bad.join(', '));
};

cases['390x844 a make of several pages previews at a readable height and scrolls sideways'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'catalogue');
  const s = await page.evaluate(() => { const F = LEStudioMakers.form(), c = F.canvas.querySelector('canvas').getBoundingClientRect(), b = F.canvas.getBoundingClientRect(); return { h: Math.round(c.height), w: Math.round(c.width), box: [Math.round(b.width), Math.round(b.height)], scroll: F.canvas.scrollWidth > F.canvas.clientWidth + 4, note: (document.querySelector('.mk-pages') || {}).textContent }; });
  h.assert(s.h >= s.box[1] * 0.6, 'the pages use the height of the preview: ' + JSON.stringify(s));
  h.assert(s.scroll, 'the strip scrolls sideways to the other pages: ' + JSON.stringify(s));
  h.assert(/pages/.test(s.note || ''), 'the page count is said: ' + s.note);
  h.assert(await h.noOverflow(page), 'the page itself does not scroll sideways');
  /* one page still fits whole */
  await page.evaluate(() => { LEStudioMakers.open('quote'); });
  await page.waitForFunction(() => LEStudioMakers.form() && LEStudioMakers.form().m.id === 'quote' && LEStudioMakers.form().canvas.querySelector('canvas'));
  await page.waitForFunction(() => document.querySelector('.mk-busy').hidden);
  h.assert(await page.evaluate(() => { const F = LEStudioMakers.form(); return !F.canvas.classList.contains('is-strip') && F.canvas.scrollWidth <= F.canvas.clientWidth + 1; }), 'a single page is shown whole');
};

cases['a phone on its side: the form is beside the preview, a field can be reached and Make it is in view'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'certificate');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => {
    const pv = document.querySelector('.mk-preview').getBoundingClientRect(), f = document.querySelector('.mk-form').getBoundingClientRect(), cv = document.querySelector('.mk-canvas canvas').getBoundingClientRect();
    return { preview: [Math.round(pv.left), Math.round(pv.width), Math.round(pv.height)], form: [Math.round(f.left), Math.round(f.width), Math.round(f.height)], canvas: [Math.round(cv.width), Math.round(cv.height)] };
  });
  h.assert(s.form[0] >= s.preview[0] + s.preview[1] - 1, 'the form is to the right of the preview: ' + JSON.stringify(s));
  h.assert(s.form[2] >= 140, 'the form has room: ' + JSON.stringify(s));
  h.assert(s.canvas[1] >= 120, 'the preview is a readable size: ' + JSON.stringify(s));
  const mk = await reach(page, '.mk-make');
  h.assert(mk.hit && mk.seen, 'Make it is in view: ' + JSON.stringify(mk));
  await page.evaluate(() => document.querySelector('.mk-field[data-key] input').scrollIntoView({ block: 'center' }));
  const fld = await reach(page, '.mk-field[data-key] input');
  h.assert(fld.hit && fld.seen, 'a field can be tapped: ' + JSON.stringify(fld));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  /* and back upright */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  h.assert(await page.evaluate(() => { const c = document.querySelector('.mk-canvas canvas').getBoundingClientRect(); return c.width > 150 && c.height > 100 && c.top >= 0; }), 'upright again the preview is back to its size');
  h.assert.noErrors(page);
};

cases['iPhone keyboard (the window keeps its size, visualViewport shrinks): the sheet ends where the keyboard starts'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'quote');
  await tap(page, '.mk-field[data-key="quote"] textarea');
  await page.waitForFunction(() => document.activeElement && document.activeElement.tagName === 'TEXTAREA');
  await page.evaluate(() => {
    const vv = window.visualViewport;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => 508 });
    Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
    vv.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(() => document.querySelector('.mk-sheet.is-kbd'), null, { timeout: 5000 });
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => { const mk = document.querySelector('.mk-make').getBoundingClientRect(), a = document.activeElement.getBoundingClientRect(), pv = document.querySelector('.mk-preview').getBoundingClientRect(); return { make: Math.round(mk.bottom), field: [Math.round(a.top), Math.round(a.bottom)], preview: Math.round(pv.bottom), sheet: Math.round(document.querySelector('.mk-sheet').getBoundingClientRect().height) }; });
  h.assert(s.sheet <= 509 && s.make <= 508, 'Make it sits above the keyboard: ' + JSON.stringify(s));
  h.assert(s.field[0] >= s.preview - 1 && s.field[1] <= 508, 'the field is on screen: ' + JSON.stringify(s));
  /* the keyboard closes */
  await page.evaluate(() => { const vv = window.visualViewport; delete vv.height; delete vv.offsetTop; document.activeElement.blur(); vv.dispatchEvent(new Event('resize')); });
  await page.waitForFunction(() => !document.querySelector('.mk-sheet.is-kbd') && !document.querySelector('.mk-sheet').style.height, null, { timeout: 5000 });
};

cases['390x844 words typed into a maker come back after Close ("From last time")'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'quote');
  await page.fill('.mk-field[data-key="quote"] textarea', 'Small steps, every day.');
  await page.waitForTimeout(200);
  await tap(page, '.mk-close');
  await page.waitForFunction(() => !document.querySelector('.mk-sheet'));
  await page.evaluate(() => { LEStudioMakers.open('quote'); });
  await page.waitForFunction(() => LEStudioMakers.form() && document.querySelector('.mk-field[data-key="quote"] textarea'));
  h.assert.equal(await page.inputValue('.mk-field[data-key="quote"] textarea'), 'Small steps, every day.', 'the typed quote is back');
  /* a reload too */
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form() && document.querySelector('.mk-field[data-key="quote"] textarea'), null, { timeout: 60000 });
  h.assert.equal(await page.inputValue('.mk-field[data-key="quote"] textarea'), 'Small steps, every day.', 'and after a reload');
};

cases['390x844 a message while the maker sheet is open shows above it'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'quote');
  await page.waitForTimeout(600);
  await page.evaluate(() => { LEStudio.toast('Could not read that photo.'); });
  await page.waitForTimeout(450);
  const t = await toastOnTop(page);
  h.assert(t.onTop && /Could not read/.test(t.text), 'the message is on top of the sheet: ' + JSON.stringify(t));
  for (const sel of ['.mk-make', '.mk-cancel']) { const r = await reach(page, sel); h.assert(r.hit && r.seen, 'the message does not cover ' + sel + ': ' + JSON.stringify(r)); }
};

['phone', 'desktop'].forEach((vp) => {
  cases[vp + ': Invitation with QR, each occasion starts with its own sample words and typed words stay'] = async ({ browser, base, h }) => {
    const page = await maker(h, browser, base, 'qrinvite', vp);
    const vals = () => page.evaluate(() => { const F = LEStudioMakers.form(); return { message: F.values.message, rsvp: F.values.rsvp, names: F.values.names, venue: F.values.venue, dom: document.querySelector('.mk-field[data-key="message"] textarea').value }; });
    let v = await vals();
    h.assert(/Dinner and dancing/.test(v.message), 'the wedding look starts with the wedding words');
    await tap(page, '.mk-style[data-style="birthday"]');
    await page.waitForFunction(() => document.querySelector('.mk-busy').hidden);
    v = await vals();
    h.assert(!/Dinner and dancing/.test(v.message) && !/Asha/.test(v.names), 'a birthday invitation does not promise dinner and dancing: ' + JSON.stringify(v));
    h.assert.equal(v.dom, v.message, 'the form shows the same words as the design');
    /* typed words survive a change of look; untouched samples follow it */
    await page.fill('.mk-field[data-key="venue"] input', 'Our back garden');
    await tap(page, '.mk-style[data-style="babyshower"]');
    await page.waitForFunction(() => document.querySelector('.mk-busy').hidden);
    v = await vals();
    h.assert.equal(v.venue, 'Our back garden', 'what was typed stays');
    h.assert(/Brunch/.test(v.message), 'the untouched message follows the look: ' + v.message);
    if (vp === 'phone') {
      const left = await page.evaluate(() => { const e = document.querySelector('.mk-rsvp-tools'); return e ? Math.round(e.getBoundingClientRect().left) : -1; });
      h.assert(left >= 12, 'RSVP and calendar is not against the edge of the screen: ' + left);
    }
    h.assert.noErrors(page);
  };

  cases[vp + ': Menu, the section editor is there the first time (Guided, then All fields) and after every redraw'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/404.html', vp);
    page.setDefaultTimeout(30000);
    await page.evaluate(() => { localStorage.removeItem('le-makers-mode'); localStorage.setItem('le-makers-mode', '{"*":"wizard"}'); });
    await page.goto(base + '/studio/?make=menu', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form() && LEStudioMakers.form().canvas.querySelector('canvas'), null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    h.assert.equal(await page.evaluate(() => LEStudioMakers.form().mode), 'wizard', 'the first open is the guided form');
    await page.evaluate(() => document.querySelector('.mk-modes button[data-v="full"]').click());
    await page.waitForFunction(() => document.querySelector('.mk-field[data-key="items"] .mkm .mkm-name'), null, { timeout: 10000 });
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.mk-field[data-key="items"] .mk-table')).display), 'none', 'the plain table is replaced by the editor');
    await page.evaluate(() => { document.querySelector('.mk-modes button[data-v="wizard"]').click(); document.querySelector('.mk-modes button[data-v="full"]').click(); });
    await page.waitForFunction(() => document.querySelectorAll('.mk-field[data-key="items"] .mkm').length === 1, null, { timeout: 10000 });
    /* typing in it still reaches the design */
    await page.fill('.mkm .mkm-name', 'Cardamom bun');
    await page.waitForTimeout(400);
    h.assert(/Cardamom bun/.test(JSON.stringify(await page.evaluate(() => LEStudioMakers.form().values.items))), 'the editor writes the menu');
    h.assert.noErrors(page);
  };
});

cases['Menu: a long word is never cut in the middle (Art Deco) and a long name clears the red square (Swiss)'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'menu', 'desktop');
  const built = await page.evaluate(async () => {
    const F = LEStudioMakers.form(), M = LE.makers, out = {};
    const items = [['Tea', '2', '', 'Drinks'], ['Flat white', '3.40', ''], ['Slow-roasted heritage tomato and burrata salad, basil oil', '12.50', 'Sourdough croutons']];
    await document.fonts.ready;
    for (const st of ['deco', 'swiss']) {
      F.values.items = items; F.values.business = 'The Old Harbour Lane Bakery and Roasters';
      document.querySelector('.mk-style[data-style="' + st + '"]').click();
      await new Promise((r) => setTimeout(r, 300));
      for (let i = 0; i < 100 && !document.querySelector('.mk-busy').hidden; i++) await new Promise((r) => setTimeout(r, 100));
      const res = await M.build('menu', Object.assign({}, F.values), { size: F.size, style: st, images: {} });
      out[st] = res.pages[0].layers.filter((l) => l.type === 'text').map((l) => ({ id: l.id, name: l.name, text: l.text, x: l.x, y: l.y, w: l.w, h: l.h, size: l.size, font: l.fontFamily || l.font, weight: l.fontWeight || l.weight, tracking: l.letterSpacing || l.tracking || 0, upper: !!(l.uppercase || l.textTransform === 'uppercase') }));
      out[st + 'W'] = res.pages[0].w || res.pages[0].width;
    }
    return out;
  });
  /* The dish with the long word gets the full width of the column (its price moves below), so the word is not cut:
     before, it had the same narrow width as "Tea" beside its price and broke as "SLOW-ROASTE / D". */
  const dish = built.deco.find((l) => /^Slow-roasted/i.test(l.text)), tea = built.deco.find((l) => /^Tea$/i.test(l.text));
  h.assert(dish && tea, 'the dishes are on the page');
  h.assert(dish.w > tea.w + 20, 'the long name has more room than a short one beside its price: ' + Math.round(dish.w) + ' vs ' + Math.round(tea.w));
  /* Art Deco: the footer keeps between the stepped corners of the border (they reach 21.4 units in) */
  const DW = built.decoW, lim = 21.4 * (DW / 100), foot = built.deco.filter((l) => /Mon|Harbour Lane, Bristol|ORDER|Order here/i.test(l.text));
  h.assert(foot.length >= 1, 'the Art Deco footer was found');
  foot.forEach((l) => h.assert(l.x >= lim - 1 && l.x <= DW - lim, '“' + l.text.slice(0, 24) + '” starts clear of the corner ornaments: ' + Math.round(l.x) + ' (limit ' + Math.round(lim) + ')'));
  const W = built.swissW, sq = W - 22 * (W / 100);
  const head = built.swiss.filter((l) => l.y < 16 * (W / 100) && /Harbour|menu/i.test(l.text));
  h.assert(head.length >= 1, 'the Swiss header was found');
  head.forEach((l) => h.assert(l.x + l.w <= sq + 1, '“' + l.text.slice(0, 30) + '” stops before the red square: ' + Math.round(l.x + l.w) + ' vs ' + Math.round(sq)));
};

['phone', 'desktop'].forEach((vp) => {
  cases[vp + ': messages show above the sneak peek kit, the batch wizard and the Remove objects workspace'] = async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, vp);
    page.setDefaultTimeout(30000);
    /* sneak peek: Make with no photos */
    await page.evaluate(() => { LEStudio.openPanel('apps', { app: 'sneak' }); });
    await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body button')].some((b) => /Open the sneak peek kit/.test(b.textContent)));
    await page.evaluate(() => { [...document.querySelectorAll('#sx-panel-body button')].find((b) => /Open the sneak peek kit/.test(b.textContent)).click(); });
    await page.waitForFunction(() => { const d = document.querySelector('dialog.wfk'); return d && d.open; });
    await page.evaluate(() => { [...document.querySelectorAll('dialog.wfk button')].find((b) => /Make the sneak peek/.test(b.textContent)).click(); });
    await page.waitForTimeout(500);
    let t = await toastOnTop(page);
    h.assert(t.onTop && /Choose photos first/.test(t.text), 'sneak peek says "Choose photos first" where it can be seen: ' + JSON.stringify(t));
    await page.evaluate(() => document.querySelector('dialog.wfk').close());
    await page.waitForTimeout(300);
    h.assert(await page.evaluate(() => !document.getElementById('sx-toast').closest('dialog')), 'the message bar goes back to the page when the kit closes');
    /* batch wizard */
    await page.evaluate(() => { LEStudio.openPanel('apps', { app: 'batch' }); });
    await page.waitForFunction(() => { const d = document.querySelector('dialog.bw'); return d && d.open; });
    await page.evaluate(() => { LEStudio.toast('The batch could not start.'); });
    await page.waitForTimeout(450);
    t = await toastOnTop(page);
    h.assert(t.onTop, 'the batch wizard shows messages: ' + JSON.stringify(t));
    await page.evaluate(() => document.querySelector('dialog.bw').close());
    await page.waitForTimeout(300);
    /* the workspace of Remove objects and Enhance photo */
    await page.evaluate(() => { const c = LEStudio, im = c.scene.layers().filter((l) => l.type === 'image')[0]; c.scene.select([im.id]); c.cmd('eraseObjects'); });
    await page.waitForFunction(() => document.querySelector('.bench'), null, { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => { LEStudio.toast('This photo is still loading. Try again in a moment.'); });
    await page.waitForTimeout(450);
    t = await toastOnTop(page);
    h.assert(t.onTop, 'the workspace shows messages: ' + JSON.stringify(t));
  };
});

cases['320x568 (a small iPhone): the form has room under the preview, Cancel sits beside Make it, a message does not block taps'] = async ({ browser, base, h }) => {
  const page = await maker(h, browser, base, 'catalogue', 'phone');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => { const pv = document.querySelector('.mk-preview').getBoundingClientRect(), ft = document.querySelector('.mk-foot').getBoundingClientRect(), cv = document.querySelector('.mk-canvas canvas').getBoundingClientRect(), mk = document.querySelector('.mk-make').getBoundingClientRect(), cc = document.querySelector('.mk-cancel').getBoundingClientRect(); return { room: Math.round(ft.top - pv.bottom), canvasH: Math.round(cv.height), sameRow: Math.abs(mk.top - cc.top) < 4, makeH: Math.round(mk.height), makeW: Math.round(mk.width) }; });
  h.assert(s.room >= 150, 'at least 150px of form shows between the preview and the buttons: ' + JSON.stringify(s));
  h.assert(s.canvasH >= 90, 'the preview is still readable: ' + JSON.stringify(s));
  h.assert(s.sameRow && s.makeH >= 44 && s.makeW >= 150, 'Cancel and Make it share one row with a full-size target: ' + JSON.stringify(s));
  await page.evaluate(() => { LEStudio.toast('Saved on this device'); });
  await page.waitForTimeout(450);
  const through = await page.evaluate(() => { const t = document.getElementById('sx-toast'), r = t.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && top !== t && !t.contains(top); });
  h.assert(through, 'a tap where the message shows reaches the form under it');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;
