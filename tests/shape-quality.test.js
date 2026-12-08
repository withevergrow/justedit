'use strict';
/* SVG shape generator: the shared quality gate (LE.shapes.quality) and Randomise.
   Runs on the real studio page, so the real engine with Cool shapes is used.
   SHAPE_SEEDS=n changes how many random designs are drawn per family (default 200; heavy families 24). */
const cases = {};
const STUDIO = '/svg-shape-generator/studio/';
const SEEDS = Number(process.env.SHAPE_SEEDS || 0);

async function openStudio(browser, base, h) {
  const page = await h.open(browser, base, STUDIO, 'desktop');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.LEShapeLab && document.getElementById('ss').getAttribute('data-state') === 'ready');
  return page;
}
const fmt = (f) => f.map((x) => x.label + ' [' + x.fails.join('; ') + ']').join(' | ');

cases['every preset and style mix passes the quality gate'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(() => {
    const S = LE.shapes, bad = [];
    let n = 0;
    const chk = (label, x) => { n++; const q = S.quality(x); if (!q.ok) bad.push({ label, fails: q.fails }); };
    S.presets.forEach((p) => chk('preset ' + p.id, S.presetSpec(p)));
    S.mixes.forEach((m) => chk('mix ' + m.id, m.mix));
    return { n, bad };
  });
  h.assert(r.n > 70, 'checked ' + r.n);
  h.assert.equal(r.bad.length, 0, r.bad.length + ' of ' + r.n + ' fail: ' + fmt(r.bad.slice(0, 15)));
};

cases['Randomise only gives designs that pass, for every family'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const fams = await page.evaluate(() => LE.shapes.families.map((F) => ({ id: F.id, heavy: !!F.heavy, multi: !!F.multi })));
  const all = [];
  for (const F of fams) {
    const count = SEEDS || (F.heavy ? 24 : 200), chunk = F.heavy ? 6 : 50;
    for (let from = 1; from <= count; from += chunk) {
      const bad = await page.evaluate((a) => {
        const S = LE.shapes, out = [];
        for (let seed = a.from; seed < a.from + a.chunk && seed <= a.count; seed++) {
          const pal = S.palettes[seed % S.palettes.length];
          const style = { palette: pal.id };
          if (a.multi && seed % 2) style.fill = 'palette';
          const r = S.random(S.spec(a.id, { style }), S.rng(seed));
          const q = S.quality(r);
          if (!q.ok) out.push({ label: a.id + ' seed ' + seed + ' ' + pal.id + (style.fill ? '/palette' : '') + ' p=' + JSON.stringify(r.p), fails: q.fails });
        }
        return out;
      }, { id: F.id, multi: F.multi, from, chunk, count });
      all.push.apply(all, bad);
    }
  }
  h.assert.equal(all.length, 0, all.length + ' fail. First 10: ' + fmt(all.slice(0, 10)));
};

cases['the reported bug cannot come back'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const bad = await page.evaluate(() => {
    const S = LE.shapes, out = [];
    for (let seed = 1; seed <= 300; seed++) {
      const x = S.spec('tiles', { p: { cols: 3, rows: 3, set: 'all' }, seed, style: { palette: 'cobalt' } });
      const q = S.quality(x);
      if (!q.ok) out.push({ label: 'seed ' + seed, fails: q.fails });
    }
    return out;
  });
  h.assert.equal(bad.length, 0, bad.length + ' of 300 fail. First 10: ' + fmt(bad.slice(0, 10)));
};

cases['the gate rejects blank and absurd drawings'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(() => {
    const S = LE.shapes, out = {};
    const q = (k, x) => { const v = S.quality(x); out[k] = { ok: v.ok, fails: v.fails }; };
    const colors = ['#1A3DB8', '#1A3DB8', '#1A3DB8', '#1A3DB8'];
    q('star on its own colour', S.spec('star', { style: { colors, bg: '#1A3DB8', bgOn: true, fill: 'solid', strokeOn: false } }));
    q('sparse tiles in the backdrop colour', S.spec('tiles', { p: { cols: 3, rows: 3, density: 0.2, backs: 0 }, style: { colors, bg: '#1A3DB8', bgOn: true } }));
    q('moire at max with fat lines', S.spec('moire', { p: { density: 999 }, style: { sw: 40, strokeOn: true } }));
    const base = S.spec('star', { style: { palette: 'cobalt', bgOn: false } });
    q('a one percent dot', { kind: 'mix', name: 'dot', w: 1000, h: 1000, bg: '#FFFFFF', bgOn: true,
      layers: [{ spec: base, x: 0.495, y: 0.495, w: 0.01, h: 0.01, fit: 'meet', opacity: 1, blend: 'normal', turn: 0 }] });
    return out;
  });
  const good = Object.keys(r).filter((k) => !r[k].ok), missed = Object.keys(r).filter((k) => r[k].ok);
  h.assert(missed.length === 0, 'the gate accepted: ' + missed.join(', ') + ' (rejected ' + good.map((k) => k + ' [' + r[k].fails.join('; ') + ']').join(', ') + ')');
};

cases['Randomise in the studio UI shows a passing design'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const fams = await page.evaluate(() => LE.shapes.families.map((F) => F.id));
  const pick = ['tiles', 'flower', 'blob', 'pieces', 'topo'].filter((f) => fams.indexOf(f) >= 0);
  const bad = [];
  let cur = '';
  for (let i = 0; i < 15; i++) {
    const f = pick[i % pick.length];
    if (i < pick.length) cur = f;
    if (i < pick.length) {
      await page.click('#ss-fam-open');
      await page.locator('.ss-fam[data-f="' + f + '"]').click();
      h.assert(await page.isHidden('#ss-famsheet'), 'picking a family closes the picker');
    }
    await page.click('#ss-rand');
    const r = await page.evaluate(() => { const s = LEShapeLab.get(); const q = LE.shapes.quality(s); return { fam: s.family, ok: q.ok, fails: q.fails, svg: !!document.querySelector('#ss-art svg') }; });
    if (r.fam !== cur) bad.push({ label: 'click ' + (i + 1) + ' family ' + r.fam + ' is not ' + cur, fails: [] });
    if (!r.ok) bad.push({ label: 'click ' + (i + 1) + ' ' + r.fam, fails: r.fails });
    if (!r.svg) bad.push({ label: 'click ' + (i + 1) + ' no svg drawn', fails: [] });
  }
  h.assert.equal(bad.length, 0, fmt(bad));
  h.assert.noErrors(page);
};

module.exports = cases;
