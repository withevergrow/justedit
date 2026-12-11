'use strict';
/* Element editors that live in their own panel (Blurry blobs, Waves & shapes): "All ..." always goes to the list and stays
   there while the same thing is still selected; the header has Back to Elements; when the thing being edited stops being the
   selection (a click on the empty page, Escape, another layer, Delete, Undo) the panel returns to the list, at the place it
   was scrolled to; selecting one opens its editor again. And the blob editor's head: Randomise is whole, notes are not cut,
   a switch's help "i" sits beside its title. Desktop and phone. */
const cases = {};

const view = (page, kind) => page.evaluate((k) => {
  const c = window.LEStudio, body = document.getElementById('sx-panel-body');
  const ed = k === 'blobs' ? '.sxb-ed-top' : '.sxw-ed-top', list = k === 'blobs' ? '.sxb-intro' : '.sxw-grid';
  return { panel: c.S.panel, view: body.querySelector(ed) ? 'edit' : body.querySelector(list) ? 'list' : '?', back: !!document.querySelector('#sx-panel-head [data-cmd="panelBack"]'), sel: (c.one() || {}).id || null, scroll: Math.round(body.scrollTop) };
}, kind);
const isKind = (kind) => kind === 'blobs' ? 'blob' : null;

[['blobs', 'blurry-blobs', 'Blurry blobs'], ['generate', 'waves', 'Waves & shapes']].forEach(([panel, tab, name]) => {
  ['desktop', 'phone'].forEach((vp) => {
    cases[vp + ' ' + name + ': All goes to the list and stays; deselecting leaves the editor; Back returns to Elements'] = async ({ browser, base, h }) => {
      const page = await h.studioWithSample(browser, base, vp);
      await h.settle(page);
      await h.need(page, [panel === 'generate' ? 'generators' : panel]);
      const kind = panel;
      /* the panel as Elements opens it */
      await page.evaluate(([p, t]) => window.LEStudio.openPanel(p, { back: 'elements', backOpts: { tab: t } }), [panel, tab]);
      await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'));
      await page.waitForTimeout(400);
      let s = await view(page, kind);
      h.assert(s.view === 'list' && s.back, 'the list, with Back in the header: ' + JSON.stringify(s));
      /* scroll the list, then add one from it */
      await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 420; });
      await page.waitForTimeout(150);
      const at = (await view(page, kind)).scroll;   /* (a short list on a tall screen does not scroll: 0) */
      if (kind === 'blobs') h.assert(at > 100, 'the list scrolls (' + at + ')');
      const before = await page.evaluate(() => window.LEStudio.scene.layers().length);
      await page.evaluate((k) => {
        const body = document.getElementById('sx-panel-body'), top = body.getBoundingClientRect().top + 60;
        const tiles = [...body.querySelectorAll(k === 'blobs' ? '.sxb-panel button' : '.sxw-grid button')].filter((b) => b.querySelector('img') && b.getBoundingClientRect().top > top);
        tiles[0].click();
      }, kind);
      await page.waitForFunction((k) => !!document.querySelector(k === 'blobs' ? '.sxb-ed-top' : '.sxw-ed-top'), kind, { timeout: 15000 });
      await page.waitForTimeout(300);
      s = await view(page, kind);
      h.assert.equal(s.view, 'edit', 'picking one opens its editor');
      h.assert(s.scroll < 40, 'the editor opens at its top: ' + s.scroll);
      const made = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.gen)[0]; return l ? { id: l.id, selected: (c.one() || {}).id === l.id, role: l.gen.role || '' } : null; });
      h.assert(made, 'it is on the page');
      if (!made.selected) await page.evaluate((id) => window.LEStudio.scene.select([id]), made.id);
      if (made.role === 'bg') { await page.context().close(); return; }   /* (a page background is not a selection: covered by its Edit button) */
      await page.waitForTimeout(300);
      /* "All ...": the list, though the thing is still selected */
      await page.locator(kind === 'blobs' ? '.sxb-back' : '.sxg-back').click();
      await page.waitForTimeout(400);
      s = await view(page, kind);
      h.assert(s.view === 'list' && s.sel === made.id, 'All goes to the list while it is still selected: ' + JSON.stringify(s));
      h.assert(Math.abs(s.scroll - at) <= 40, 'the list is where it was left (' + s.scroll + ' of ' + at + ')');
      h.assert(s.back, 'Back to Elements is in the header');
      /* the same selection again (a redraw) does not reopen it; a new selection does */
      await page.evaluate(() => window.LEStudio.renderPanel(true));
      await page.waitForTimeout(200);
      h.assert.equal((await view(page, kind)).view, 'list', 'the list holds while the selection is the same');
      await page.evaluate(() => window.LEStudio.scene.select([]));
      await page.waitForTimeout(300);
      h.assert.equal((await view(page, kind)).view, 'list', 'still the list with nothing selected');
      await page.evaluate((id) => window.LEStudio.scene.select([id]), made.id);
      await page.waitForTimeout(400);
      s = await view(page, kind);
      h.assert(s.panel === panel && s.view === 'edit', 'selecting it opens its editor again: ' + JSON.stringify(s));
      /* each way of losing the selection returns to the list */
      const leave = {
        'a click on nothing': () => page.evaluate(() => window.LEStudio.scene.select([])),
        'Escape': async () => { await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await page.keyboard.press('Escape'); },
        'another layer': () => page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers().filter((l) => !l.gen)[0].id]); })
      };
      for (const how of Object.keys(leave)) {
        await page.evaluate((id) => window.LEStudio.scene.select([id]), made.id);
        await page.waitForTimeout(350);
        await page.evaluate(([p, t]) => { const c = window.LEStudio; if (c.S.panel !== p) c.openPanel(p, { back: 'elements', backOpts: { tab: t } }); }, [panel, tab]);
        await page.waitForTimeout(350);
        h.assert.equal((await view(page, kind)).view, 'edit', 'editing before: ' + how);
        await leave[how]();
        await page.waitForTimeout(450);
        s = await view(page, kind);
        h.assert(s.panel !== panel || s.view === 'list', how + ' leaves the editor: ' + JSON.stringify(s));
      }
      /* deleted, and added back by Undo and taken away again by Undo */
      await page.evaluate(([p, t, id]) => { const c = window.LEStudio; c.scene.select([id]); c.openPanel(p, { back: 'elements', backOpts: { tab: t } }); }, [panel, tab, made.id]);
      await page.waitForTimeout(400);
      await page.evaluate((id) => { window.LEStudio.scene.remove ? window.LEStudio.scene.remove([id]) : window.LEStudio.cmd('delete'); }, made.id);
      await page.waitForTimeout(450);
      s = await view(page, kind);
      h.assert(s.panel !== panel || s.view === 'list', 'Delete leaves the editor: ' + JSON.stringify(s));
      h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), before, 'and the page is as before');
      /* Undo of the add takes the thing away while its editor is open: back to the list */
      await page.evaluate(([p, t]) => window.LEStudio.openPanel(p, { back: 'elements', backOpts: { tab: t } }), [panel, tab]);
      await page.waitForTimeout(400);
      await page.evaluate((k) => {
        const body = document.getElementById('sx-panel-body');
        [...body.querySelectorAll(k === 'blobs' ? '.sxb-panel button' : '.sxw-grid button')].filter((b) => b.querySelector('img'))[0].click();
      }, kind);
      await page.waitForFunction((k) => !!document.querySelector(k === 'blobs' ? '.sxb-ed-top' : '.sxw-ed-top'), kind, { timeout: 15000 });
      await page.waitForTimeout(400);
      const mid = await page.evaluate(() => window.LEStudio.scene.layers().length);
      if (mid > before) {
        for (let i = 0; i < 6 && await page.evaluate(() => window.LEStudio.scene.layers().length) > before; i++) { await page.evaluate(() => window.LEStudio.cmd('undo')); await page.waitForTimeout(350); }
        await page.waitForTimeout(300);
        s = await view(page, kind);
        h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), before, 'Undo took it off the page');
        h.assert(s.panel !== panel || s.view === 'list', 'Undo leaves the editor: ' + JSON.stringify(s));
      }
      /* Back in the header returns to Elements */
      await page.evaluate(([p, t]) => window.LEStudio.openPanel(p, { back: 'elements', backOpts: { tab: t } }), [panel, tab]);
      await page.waitForTimeout(300);
      await page.locator('#sx-panel-head [data-cmd="panelBack"]').click();
      await page.waitForFunction(() => window.LEStudio.S.panel === 'elements', null, { timeout: 5000 });
      h.assert.noErrors(page, [/status of 404/]);
      await page.context().close();
    };
  });
});

cases['blob editor: Randomise is whole, the notes are not cut, and a switch\'s help "i" sits beside its title'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.studioWithSample(browser, base, vp);
    await h.settle(page);
    await h.need(page, ['blobs']);
    await page.evaluate(() => window.LEStudio.openPanel('blobs', { back: 'elements', backOpts: { tab: 'blurry-blobs' } }));
    await page.waitForSelector('.sxb-rand-new');
    await page.locator('.sxb-rand-new').click();
    await page.waitForSelector('.sxb-randomise');
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const cut = (e) => e.scrollWidth > e.clientWidth + 1;
      const body = document.getElementById('sx-panel-body'), rb = document.querySelector('.sxb-randomise'), label = rb.querySelector('span') || rb;
      const t = document.querySelector('.sxb-keeps .sx-toggle'), span = t.querySelector('span'), b = span.querySelector('b');
      /* the help "i" as le-panelux.js adds it: a button at the end of the title span */
      const i = document.createElement('button'); i.type = 'button'; i.className = 'le-help-i'; i.style.cssText = 'width:16px;height:16px;padding:0;border:0';
      span.appendChild(i);
      const ib = i.getBoundingClientRect(), bb = b.getBoundingClientRect(), sm = span.querySelector('small').getBoundingClientRect();
      i.remove();
      const h2 = document.querySelector('#sx-panel-head h2');
      return {
        rand: rb.textContent.trim(), randCut: cut(rb) || cut(label), randW: Math.round(rb.getBoundingClientRect().width),
        notes: [...document.querySelectorAll('.sxb-keeps small')].map((s) => [s.textContent, cut(s)]),
        iBesideTitle: ib.top < sm.top && Math.abs((ib.top + ib.height / 2) - (bb.top + bb.height / 2)) < 8 && ib.left >= bb.left,
        title: h2.textContent, titleCut: h2.scrollWidth > h2.clientWidth + 1 || h2.scrollHeight > h2.clientHeight + 2,
        side: body.scrollWidth - body.clientWidth
      };
    });
    h.assert(r.rand === 'Randomise' && !r.randCut && r.randW >= 120, vp + ': Randomise shows whole: ' + JSON.stringify(r));
    h.assert(r.notes.every((n) => !n[1] && !/\.\.\.|…|—/.test(n[0])), vp + ': the notes are whole: ' + JSON.stringify(r.notes));
    h.assert(r.iBesideTitle, vp + ': the help "i" sits on the title\'s line');
    h.assert(r.title === 'Blurry blobs' && !r.titleCut, vp + ': the panel title is whole: ' + JSON.stringify([r.title, r.titleCut]));
    h.assert(r.side <= 1, vp + ': no sideways scroll in the panel');
    await page.context().close();
  }
};

cases['Gradients and Patterns opened from Elements have Back to Elements; the rail\'s Background has none'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.studioWithSample(browser, base, vp);
    await h.settle(page);
    for (const id of ['gradients', 'patterns']) {
      await page.evaluate(() => window.LEStudio.openPanel('elements'));
      await page.waitForFunction((k) => (window.LE.elementsCategories || []).some((x) => x.id === k), id, { timeout: 20000 });
      await page.evaluate((k) => window.LE.elementsCategories.filter((x) => x.id === k)[0].open(window.LEStudio), id);
      await page.waitForFunction((k) => window.LEStudio.S.panel === 'background' && (window.LEStudio.S.panelOpts || {}).tab === k, id);
      h.assert(await page.locator('#sx-panel-head [data-cmd="panelBack"]').count(), vp + ' ' + id + ': Back is in the header');
      await page.evaluate(() => document.querySelector('#sx-panel-head [data-cmd="panelBack"]').click());
      await page.waitForFunction(() => window.LEStudio.S.panel === 'elements', null, { timeout: 5000 });
    }
    await page.evaluate(() => window.LEStudio.openPanel('background'));
    await page.waitForTimeout(300);
    h.assert.equal(await page.locator('#sx-panel-head [data-cmd="panelBack"]').count(), 0, vp + ': Background from the rail has no Back');
    await page.context().close();
  }
};

cases['3D objects: the editor of a new object has Back to 3D objects, and clearing the selection returns there'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.studioWithSample(browser, base, vp);
    await h.settle(page);
    await page.evaluate(() => window.LEStudio.openPanel('elements'));
    await page.waitForFunction(() => (window.LE.elementsCategories || []).some((x) => x.id === '3d'), null, { timeout: 20000 });
    const add = async () => {
      await page.evaluate(() => window.LE.elementsCategories.filter((x) => x.id === '3d')[0].open(window.LEStudio));
      await page.waitForFunction(() => window.LEStudio.S.panel === 'threed' && [...document.querySelectorAll('#sx-panel-body button')].some((b) => b.querySelector('img') && b.getBoundingClientRect().width > 50), null, { timeout: 30000 });
      const n = await page.evaluate(() => window.LEStudio.scene.layers().length);
      await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body button')].filter((b) => b.querySelector('img') && !b.classList.contains('le-help-i') && b.getBoundingClientRect().width > 50)[0].click());
      await page.waitForFunction((k) => window.LEStudio.scene.layers().length > k && window.LEStudio.S.panel === 'edit', n, { timeout: 30000 });
      await page.waitForTimeout(400);
    };
    await add();
    h.assert(await page.locator('#sx-panel-head [data-cmd="panelBack"]').count(), vp + ': the 3D editor has Back in its header');
    await page.evaluate(() => document.querySelector('#sx-panel-head [data-cmd="panelBack"]').click());
    await page.waitForFunction(() => window.LEStudio.S.panel === 'threed', null, { timeout: 5000 });
    h.assert(await page.locator('#sx-panel-head [data-cmd="panelBack"]').count(), vp + ': and 3D objects still has Back to Elements');
    /* a click on the empty part of the canvas clears the selection: back to 3D objects */
    await add();
    const spot = await page.evaluate(() => { const st = document.getElementById('sx-stage').getBoundingClientRect(), pg = document.querySelector('#sx-stage canvas').getBoundingClientRect(); const c = window.LEStudio, l = c.one(); return { x: Math.round(st.left + 6), y: Math.round(Math.min(st.bottom - 6, Math.max(st.top + 6, pg.top - 12))), st: [st.left, st.top, st.width, st.height] }; });
    if (vp === 'phone') await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y);
    await page.waitForFunction(() => !window.LEStudio.one(), null, { timeout: 5000 });
    await page.waitForFunction(() => window.LEStudio.S.panel === 'threed', null, { timeout: 5000 }).catch(() => {});
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'threed', vp + ': clearing the selection returns to 3D objects');
    h.assert.noErrors(page, [/status of 404/, /WebGL/]);
    await page.context().close();
  }
};

/* A table added from Elements opens the chart and table editor: it has Back to the Tables list, and clearing the
   selection on the canvas returns there (it used to leave the editor with no way back). */
cases['Tables: the editor of a new table has Back to Tables, and clearing the selection returns there'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.studioWithSample(browser, base, vp);
    await h.settle(page);
    const add = async () => {
      await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'tables', sheet: 'full' }));
      await page.waitForFunction(() => !!document.querySelector('#sx-panel-body [data-table] canvas'), null, { timeout: 30000 });
      const n = await page.evaluate(() => window.LEStudio.scene.layers().length);
      await page.evaluate(() => document.querySelector('#sx-panel-body [data-table]').click());
      await page.waitForFunction((k) => window.LEStudio.scene.layers().length > k && window.LEStudio.S.panel === 'chart', n, { timeout: 30000 });
      await page.waitForTimeout(500);
    };
    await add();
    h.assert(await page.locator('#sx-panel-head [data-cmd="panelBack"]').count(), vp + ': the table editor has Back in its header');
    await page.evaluate(() => document.querySelector('#sx-panel-head [data-cmd="panelBack"]').click());
    await page.waitForFunction(() => window.LEStudio.S.panel === 'elements', null, { timeout: 5000 });
    h.assert.equal(await page.evaluate(() => (window.LEStudio.S.panelOpts || {}).tab), 'tables', vp + ': Back goes to the Tables list');
    if (vp === 'desktop') {
      await add();
    const spot = await page.evaluate(() => { const st = document.getElementById('sx-stage').getBoundingClientRect(), pg = document.querySelector('#sx-stage canvas').getBoundingClientRect(); const c = window.LEStudio, l = c.one(); return { x: Math.round(st.left + 6), y: Math.round(Math.min(st.bottom - 6, Math.max(st.top + 6, pg.top - 12))), st: [st.left, st.top, st.width, st.height] }; });
      await page.mouse.click(spot.x, spot.y);
      await page.waitForFunction(() => !window.LEStudio.one(), null, { timeout: 5000 });
      await page.waitForFunction(() => window.LEStudio.S.panel === 'elements', null, { timeout: 5000 }).catch(() => {});
      h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'elements', vp + ': clearing the selection returns to Elements');
    }
    h.assert.noErrors(page, [/status of 404/]);
    await page.context().close();
  }
};

module.exports = cases;
