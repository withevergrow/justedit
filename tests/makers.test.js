'use strict';
/* Quick makers: every maker × style × size builds clean, determinism, validation, doc.maker round trips,
   edit details, ?make= links, date maths and phone layout. Asserts on documents first, pixels never. */

const PHOTOS = ['travel-08', 'still-02', 'people-07', 'travel-07', 'people-08'];

async function studio(h, browser, base, vp, url) {
  const page = await h.open(browser, base, url || '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers);
  await page.evaluate(() => LE.makers.ready());
  return page;
}
/* Loads sample photos as canvases keyed sample:<name>. */
const loadImages = (page) => page.evaluate(async (list) => {
  window.__imgs = {};
  for (const p of list) {
    const b = await (await fetch('/assets/photos/collage/' + p + '.jpg')).blob();
    const bm = await createImageBitmap(b);
    const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0);
    window.__imgs['sample:' + p] = c;
  }
}, PHOTOS);

const cases = {};

/* Every maker × style × size × {sample, minimal, worst}, every page, in groups so each case stays well inside the
   case timeout. A maker in no named group (a new one) lands in the last group, so it is always covered. */
const BUILD_GROUPS = [
  ['first set and print set', ['palette', 'chart', 'stickers']],
  /* Makers with 30+ styles each get their own case; multi-page ones split by every n-th style. */
  ['film camera', ['film']],
  ['mini zine', ['zine']],
  ['album cover', ['albumcover']],
  ['movie poster', ['movieposter']],
  ['front page', ['frontpage']],
  ['recap', ['recap']],
  ['photo book 1/3', ['photobook'], [0, 3]],
  ['photo book 2/3', ['photobook'], [1, 3]],
  ['photo book 3/3', ['photobook'], [2, 3]],
  ['quote', ['quote']],
  ['review', ['review']],
  ['receipt', ['receipt']],
  ['milestone', ['milestone']],
  ['link card', ['linkcard']],
  ['payment poster', ['payposter']],
  ['catalogue 1/4', ['catalogue'], [0, 4]],
  ['catalogue 2/4', ['catalogue'], [1, 4]],
  ['catalogue 3/4', ['catalogue'], [2, 4]],
  ['catalogue 4/4', ['catalogue'], [3, 4]],
  /* The makers with the 30+ look style pack (LE.makers.lux) each get their own group: every look, size and case. */
  ['flyer looks', ['flyer']], ['CV looks', ['resume']], ['greeting card looks', ['greetingcard']], ['event kit looks, first half', ['eventkit'], [0, 2]], ['event kit looks, second half', ['eventkit'], [1, 2]],
  ['invitation looks, first half', ['qrinvite'], [0, 2]], ['invitation looks, second half', ['qrinvite'], [1, 2]], ['Wi-Fi sign looks', ['wifisign']], ['label looks', ['labels']], ['calendar looks', ['calendar']],
  /* The print and identity makers carry 30+ styles each (docs/MAKERS.md, "Luxury looks"): one group per maker and
     half of its styles, so each case stays well inside the timeout. */
  ...['certificate', 'businesscard', 'idbadge', 'letterhead', 'loyaltycard', 'voucher', 'ticket'].reduce((a, id) => a.concat([[id + ' styles 1', [id], [0, 2]], [id + ' styles 2', [id], [1, 2]]]), []),
  /* The shop payment displays (paycounter): 15 designs at five print sizes, in thirds. */
  ['payment displays 1/3', ['paycounter'], [0, 3]], ['payment displays 2/3', ['paycounter'], [1, 3]], ['payment displays 3/3', ['paycounter'], [2, 3]],
  /* The wedding suite (15 traditions; makers-wedding.test.js covers every one): the default tradition, in halves. */
  ['wedding suite 1/2', ['weddingsuite'], [0, 2]], ['wedding suite 2/2', ['weddingsuite'], [1, 2]],
  /* Menus: 34 styles at twelve sizes (pages, folds, tents, boards, posts), worst case 120 long rows, in eighths. */
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['menus ' + (i + 1) + '/8', ['menu'], [i, 8]]),
  ['everything else', null]
];
/* part: [i, n] builds every n-th look starting at i, so a maker with many looks and pages splits across cases. */
async function buildsClean({ browser, base, h }, only, named, part) {
  const page = await studio(h, browser, base);
  await loadImages(page);
  const res = await page.evaluate(async ([photos, only, named, part]) => {
    const out = { builds: 0, problems: [], makers: 0 };
    const fonts = LE.fonts.list().map((f) => f.family);
    for (const m of LE.makers.list().filter((x) => only ? only.indexOf(x.id) >= 0 : named.indexOf(x.id) < 0)) {
      out.makers++;
      h: for (const st of m.styles.filter((s, i) => !part || i % part[1] === part[0])) {
        for (const sz of m.sizes) {
          const cs = LE.makers.cases(m.id, photos.map((p) => 'sample:' + p));
          for (const cn of ['sample', 'minimal', 'worst']) {
            let r;
            try { r = await LE.makers.build(m.id, cs[cn], { style: st.id, size: sz.id, images: window.__imgs, today: '2026-11-12' }); }
            catch (e) { out.problems.push(m.id + '/' + st.id + '/' + sz.id + '/' + cn + ' threw ' + e.message); continue; }
            out.builds++;
            /* Every page of every make: the first has the chosen size; pages with their own size keep it. */
            if (r.pages[0].width !== sz.w || r.pages[0].height !== sz.h) out.problems.push(m.id + ' wrong size');
            r.pages.forEach((pg, pi) => {
              const chosen = pg.width === sz.w && pg.height === sz.h;
              if (!(pg.width > 0 && pg.height > 0) || 'ownSize' in pg || 'ownPrint' in pg) out.problems.push(m.id + ' page size');
              if (!pg.maker || pg.maker.id !== m.id || pg.maker.style !== st.id || pg.maker.size !== sz.id) out.problems.push(m.id + ' maker meta missing');
              if (chosen && sz.print && !(pg.print && pg.print.paper === sz.print.paper)) out.problems.push(m.id + ' print meta missing');
              if (pg.print && !(pg.print.w > 0 && pg.print.h > 0 && Math.abs(pg.width / pg.height - pg.print.w / pg.print.h) < 0.01)) out.problems.push(m.id + ' print meta does not match the page shape');
              LE.makers.check(pg).forEach((p) => out.problems.push(m.id + '/' + st.id + '/' + sz.id + '/' + cn + '/p' + (pi + 1) + ' ' + p.kind + ': ' + p.message));
              pg.layers.forEach((l) => {
                if (l.type === 'text' && fonts.indexOf(l.font) < 0) out.problems.push(m.id + ' font ' + l.font);
                if (['text', 'image', 'shape', 'svg', 'group'].indexOf(l.type) < 0) out.problems.push(m.id + ' layer type ' + l.type);
                if (l.type === 'image' && !l.slot) out.problems.push(m.id + ' photo without slot');
                if (l.groupId && !pg.layers.some((g) => g.id === l.groupId && g.type === 'group')) out.problems.push(m.id + ' orphan group member');
              });
            });
          }
        }
      }
    }
    return out;
  }, [PHOTOS, only, named, part]);
  h.assert(res.makers >= (only ? only.length : 1), 'makers covered: ' + res.makers);   /* "everything else" shrank as makers got their own groups (4 on 18 Nov) */
  h.assert(res.builds >= res.makers * (part ? 2 : 4) * 2 * 3, 'built ' + res.builds);
  h.assert(!res.problems.length, res.problems.slice(0, 6).join(' | '));
  h.assert.noErrors(page);
}
BUILD_GROUPS.forEach(([label, ids, part]) => {
  const named = [].concat.apply([], BUILD_GROUPS.map((g) => g[1] || []));
  cases['every maker, style and size builds clean with sample, minimal and worst-case values (' + label + ')'] = (ctx) => buildsClean(ctx, ids, named, part);
});

const PACK = ['flyer', 'resume', 'greetingcard', 'eventkit', 'qrinvite', 'wifisign', 'labels', 'calendar'];
cases['the style-pack makers offer 30+ looks: their own first, ten luxury looks, then the established styles'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const res = await page.evaluate((ids) => ids.map((id) => {
    const m = LE.makers.get(id), lux = LE.makers.lux.LUX;
    const sids = m.styles.map((s) => s.id);
    return { id, n: sids.length, unique: new Set(sids).size === sids.length, lux: lux.every((l) => sids.indexOf(l) >= 0),
      grouped: m.styles.some((s) => 'group' in s) ? m.styles.filter((s) => s.group === 'luxury').map((s) => s.id).join() === lux.join() : true,
      first: sids[0], names: m.styles.every((s) => s.name && s.name.length <= 24) };
  }), PACK);
  const own = { flyer: 'clean', resume: 'classic', greetingcard: 'simple', eventkit: 'modern', qrinvite: 'wedding', wifisign: 'cafe', labels: 'clean', calendar: 'clean' };
  res.forEach((r) => {
    h.assert(r.n >= 30, r.id + ' has ' + r.n + ' looks');
    h.assert(r.unique && r.names, r.id + ' style ids unique, names short');
    h.assert(r.lux && r.grouped, r.id + ' ten luxury looks');
    h.assert.equal(r.first, own[r.id], r.id + ' keeps its default look');
  });
  /* The CV stays readable by applicant tracking systems in every pack look: real text, one column, top to bottom.
     (The four original looks keep their side columns.) */
  const cv = await page.evaluate(async () => {
    const out = [];
    for (const s of LE.makers.get('resume').styles.filter((x) => ['classic', 'modern', 'compact', 'accent'].indexOf(x.id) < 0)) {
      const r = await LE.makers.build('resume', LE.makers.get('resume').sample.values, { style: s.id, size: 'a4', today: '2026-11-12' });
      const txt = r.pages[0].layers.filter((l) => l.type === 'text');
      const at = (re) => { const l = txt.find((x) => re.test(x.id)); return l ? l.y : -1; };
      const order = [at(/^name$/), at(/^summary$/), at(/^role-1$/), at(/^course-1$/), at(/^skills?(-1)?$/)];
      out.push({ id: s.id, ok: order.every((y) => y >= 0) && order.every((y, i) => !i || y > order[i - 1]), order });
    }
    return out;
  });
  cv.forEach((c) => h.assert(c.ok, 'CV ' + c.id + ' reads in order ' + c.order.join(',')));
  h.assert.noErrors(page);
};

cases['each maker offers 4–6 styles; social makers square, 4:5 and 9:16; print makers paper sizes; the rest their own'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const list = await page.evaluate(() => LE.makers.list().map((m) => ({ id: m.id, category: m.category, styles: m.styles.length, sizes: m.sizes.map((s) => s.w + 'x' + s.h), print: m.sizes.every((s) => s.print && s.print.dpi === 300), anyPrint: m.sizes.filter((s) => s.print).map((s) => s.print.dpi) })));
  const ids = list.map((m) => m.id);
  h.assert.equal(ids.slice(0, 6).join(','), 'quote,review,receipt,milestone,palette,film');
  ['calendar', 'chart', 'labels', 'stickers', 'photobook', 'zine', 'catalogue', 'payposter', 'wifisign', 'qrinvite', 'eventkit', 'movieposter', 'albumcover', 'frontpage', 'appshots', 'linkcard'].forEach((id) => h.assert(ids.indexOf(id) >= 0, id + ' registered'));
  /* The first set offers every social size; the second set picks the sizes its formats need (and may print). */
  const social = ['quote', 'review', 'receipt', 'milestone', 'palette', 'film'];
  list.forEach((m) => {
    h.assert(m.styles >= 4 && m.styles <= (PACK.indexOf(m.id) >= 0 || WIDE[m.id] || STYLED[m.id] || ['certificate', 'businesscard', 'idbadge', 'letterhead', 'loyaltycard', 'voucher', 'ticket', 'paycounter', 'weddingsuite', 'menu'].indexOf(m.id) >= 0 ? 48 : 8), m.id + ' styles');
    if (m.category === 'Print') { h.assert(m.print, m.id + ' print sizes'); return; }
    if (social.indexOf(m.id) >= 0) { ['1080x1080', '1080x1350', '1080x1920'].forEach((s) => h.assert(m.sizes.indexOf(s) >= 0, m.id + ' ' + s)); return; }
    /* The menu offers twelve formats in a grouped size menu; its A3 poster is 240 dpi to stay under the 4096 px edge. */
    if (m.id === 'menu') { h.assert(m.sizes.length === 12 && m.anyPrint.every((d) => d === 300 || d === 240), 'menu sizes'); return; }
    h.assert(m.sizes.length >= 1 && m.sizes.length <= 5, m.id + ' sizes');
    h.assert(m.anyPrint.every((d) => d === 300), m.id + ' print sizes at 300 dpi');
  });
};

/* The gallery pass: these makers offer at least 30 looks, ten of them flagged as the luxury group, and keep every
   style id they had before. */
const WIDE = {
  albumcover: ['photo', 'type', 'duotone', 'classical', 'handmade'],
  movieposter: ['blockbuster', 'thriller', 'indie', 'retro', 'swiss'],
  recap: ['clean', 'bold', 'rows', 'prints', 'film'],
  frontpage: ['broadsheet', 'tabloid', 'vintage', 'modern'],
  zine: ['classic', 'bold', 'journal', 'ink'],
  photobook: ['classic', 'modern', 'journal', 'dark'],
  film: ['35mm', 'instant', 'disposable', 'strip']
};
cases['wide-style makers: 30+ looks, ten luxury, the first styles kept'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate((ids) => ids.map((id) => {
    const m = LE.makers.get(id);
    return { id, ids: m.styles.map((s) => s.id), lux: m.styles.filter((s) => s.group === 'luxury').length, grouped: m.styles.some((s) => 'group' in s) };
  }), Object.keys(WIDE));
  r.forEach((m) => {
    h.assert(m.ids.length >= 30, m.id + ' has ' + m.ids.length + ' styles');
    h.assert.equal(m.ids.slice(0, WIDE[m.id].length).join(','), WIDE[m.id].join(','), m.id + ' first styles');
    h.assert.equal(new Set(m.ids).size, m.ids.length, m.id + ' unique style ids');
    /* The registry passes group through once the picker reads it; until then it is dropped on registration. */
    if (m.grouped) h.assert(m.lux >= 10, m.id + ' luxury looks: ' + m.lux);
  });
};

cases['same values make the same document'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await loadImages(page);
  const same = await page.evaluate(async () => {
    const out = [];
    for (const m of LE.makers.list()) {
      const v = m.sample.values;
      const a = await LE.makers.build(m.id, v, { style: m.styles[1].id, size: 'portrait', images: window.__imgs, today: '2026-11-12' });
      const b = await LE.makers.build(m.id, JSON.parse(JSON.stringify(v)), { style: m.styles[1].id, size: 'portrait', images: window.__imgs, today: '2026-11-12' });
      out.push(JSON.stringify(a) === JSON.stringify(b));
    }
    return out;
  });
  h.assert(same.every(Boolean), 'deterministic ' + same.join(','));
};

cases['validation rejects bad values and keeps script-like text as plain text'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const V = LE.makers.validate;
    const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
    const built = await LE.makers.build('quote', { quote: evil, author: '"><svg onload=alert(1)>' }, { style: 'minimal' });
    const q = built.pages[0].layers.find((l) => l.id === 'quote');
    await LEStudioMakers.open('quote', { values: { quote: evil } });
    await new Promise((res) => setTimeout(res, 600));
    const ta = document.querySelector('.mk-sheet textarea');
    const out = {
      tooLong: V('quote', { quote: 'x'.repeat(421) }).ok,
      wrongType: V('quote', { quote: 42, author: { a: 1 } }).ok,
      unknown: V('quote', { quote: 'ok', __proto__x: 1, extra: 2 }).ok,
      badDate: V('milestone', { start: '2025-02-29' }).ok,
      leapDate: V('milestone', { start: '2024-02-29' }).ok,
      badPhoto: V('film', { photos: ['../../etc/passwd'] }).ok,
      badColor: V('quote', { quote: 'a', accent: 'red; background:url(x)' }).ok,
      badChoice: V('palette', { photo: 'a1', count: '12' }).ok,
      tooManyRows: V('receipt', { title: 'a', items: new Array(16).fill(['a', '1']) }).ok,
      rating: V('review', { review: 'a', name: 'b', rating: 7 }).ok,
      missing: V('quote', {}).errors.map((e) => e.key).join(','),
      script: V('quote', { quote: evil }).ok,
      plainText: q && q.text === evil.replace(/[\s"“”„«»'‘’]+$/, '') && q.type === 'text',
      textarea: ta && ta.value === evil,
      injected: !!document.querySelector('img[src="x"]') || window.__pwned != null
    };
    LEStudioMakers.close();
    return out;
  });
  ['tooLong', 'wrongType', 'unknown', 'badDate', 'badPhoto', 'badColor', 'badChoice', 'tooManyRows', 'rating'].forEach((k) => h.assert(r[k] === false, k + ' should be rejected'));
  h.assert(r.leapDate === true, '29 Feb 2024 is a real date');
  h.assert.equal(r.missing, 'quote', 'missing required');
  h.assert(r.script === true && r.plainText, 'script-like text is accepted as plain text');
  h.assert(r.textarea, 'form shows the raw text');
  h.assert(r.injected === false, 'nothing injected or executed');
  h.assert.noErrors(page);
};

cases['milestone date maths across month ends and leap years'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.makers.date;
    const d = (a, b) => { const x = D.diff(a, b); return [x.years, x.months, x.days].join('/'); };
    const el = (v) => LE.makers.milestoneElapsed(v, { today: '2026-11-12', date: D });
    return {
      janEnd: d('2024-01-31', '2024-02-29'),
      janEnd2: d('2023-01-31', '2023-02-28'),
      janEndMar: d('2023-01-31', '2023-03-01'),
      leapYear: d('2024-02-29', '2025-02-28'),
      leapYear2: d('2024-02-29', '2025-03-01'),
      fourYears: d('2024-02-29', '2028-02-29'),
      sameDay: d('2026-05-12', '2026-05-12'),
      backwards: D.diff('2026-05-12', '2026-01-01').sign,
      six: el({ kind: 'baby', start: '2026-05-12', asOf: '2026-11-12' }),
      mixed: el({ kind: 'couple', start: '2024-08-01', asOf: '2026-11-12' }),
      sober: el({ kind: 'sober', start: '2025-11-12', asOf: '2026-11-12' }),
      weeks: el({ kind: 'pet', start: '2026-10-22', asOf: '2026-11-12' }),
      yearExact: el({ kind: 'work', start: '2021-11-12', asOf: '2026-11-12' }),
      describe: D.describe('2024-08-01', '2026-11-12'),
      fmt: D.format('2026-11-12', "dddd, D MMMM YYYY · 'YY MM DD")
    };
  });
  h.assert.equal(r.janEnd, '0/1/0');
  h.assert.equal(r.janEnd2, '0/1/0');
  h.assert.equal(r.janEndMar, '0/1/1');
  h.assert.equal(r.leapYear, '1/0/0');
  h.assert.equal(r.leapYear2, '1/0/1');
  h.assert.equal(r.fourYears, '4/0/0');
  h.assert.equal(r.sameDay, '0/0/0');
  h.assert.equal(r.backwards, -1);
  h.assert.equal(r.six.num + ' ' + r.six.unit, '6 months today');
  h.assert.equal(r.mixed.line, '2 years, 3 months together');
  h.assert.equal(r.sober.num + ' ' + r.sober.unit, '365 days sober');
  h.assert.equal(r.weeks.line, '3 weeks with us');
  h.assert.equal(r.yearExact.line, '5 years today');
  h.assert.equal(r.describe, '2 years, 3 months');
  h.assert.equal(r.fmt, "Thursday, 12 November 2026 · '26 11 12");
};

async function makeQuote(page, style) {
  await page.evaluate((s) => LEStudioMakers.open('quote', { style: s || 'editorial' }), style);
  await page.waitForTimeout(400);
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => !LEStudioMakers.form() && LEStudio.scene.toJSON().maker);
  await page.waitForTimeout(300);
}

cases['a made design is ordinary editable layers with doc.maker, through undo, redo and .leproject'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makeQuote(page);
  let d = await h.doc(page);
  h.assert(d.maker && d.maker.id === 'quote' && d.maker.style === 'editorial' && d.maker.size === 'square', 'maker meta');
  h.assert.equal(d.maker.values.author, 'J. R. R. Tolkien');
  h.assert(/^asset|^a|^[\w-]+$/.test(d.maker.values.photo) && !/^sample:/.test(d.maker.values.photo), 'sample photo became a real asset: ' + d.maker.values.photo);
  const photo = d.layers.find((l) => l.type === 'image');
  h.assert(photo && photo.src === d.maker.values.photo && photo.slot, 'photo slot filled');
  const q = d.layers.find((l) => l.type === 'text' && /wander/.test(l.text));
  const x0 = q.x;
  await page.evaluate((id) => LEStudio.scene.update(id, { x: 40 }), q.id);
  d = await h.doc(page);
  h.assert.equal(d.layers.find((l) => l.id === q.id).x, 40, 'text layer moves');
  h.assert(d.maker, 'meta kept after an edit');
  await page.evaluate(() => LEStudio.scene.undo());
  d = await h.doc(page);
  h.assert(d.maker && d.layers.find((l) => l.id === q.id).x === x0, 'undo keeps meta');
  await page.evaluate(() => LEStudio.scene.redo());
  d = await h.doc(page);
  h.assert(d.maker && d.layers.find((l) => l.id === q.id).x === 40, 'redo keeps meta');
  const rt = await page.evaluate(async () => {
    const c = LEStudio;
    c.syncProject();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'x.leproject'));
    return p.pages[0].maker;
  });
  h.assert(rt && rt.id === 'quote' && rt.values.quote === 'Not all those who wander are lost.' && rt.sig === d.maker.sig, '.leproject round trip');
  h.assert.noErrors(page);
};

cases['a second make goes on a new page, and edit details remakes in one undo step'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await makeQuote(page);
  await page.evaluate(() => LEStudioMakers.open('review'));
  await page.waitForTimeout(300);
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => LEStudio.scene.toJSON().maker && LEStudio.scene.toJSON().maker.id === 'review');
  const pages = await page.evaluate(() => LEStudio.S.project.pages.length);
  h.assert.equal(pages, 2, 'new page, nothing overwritten');
  const before = await h.doc(page);
  await page.evaluate(() => LEStudioMakers.edit());
  await page.waitForTimeout(300);
  const warn1 = await page.evaluate(() => !document.querySelector('.mk-warn').hidden);
  h.assert(!warn1, 'no warning without hand edits');
  await page.evaluate(() => { const F = LEStudioMakers.form(); F.values.name = 'Dev Patel'; F.style = 'dark'; });
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => LEStudio.scene.toJSON().maker.values.name === 'Dev Patel');
  const after = await h.doc(page);
  h.assert(after.layers.some((l) => l.text === 'Dev Patel'), 'remade with the new name');
  h.assert.equal(after.maker.style, 'dark');
  await page.evaluate(() => LEStudio.scene.undo());
  const undone = await h.doc(page);
  h.assert.equal(JSON.stringify(undone.layers), JSON.stringify(before.layers), 'one undo restores the page');
  h.assert.equal(undone.maker.values.name, 'Priya Sharma');
  /* Hand edit, then edit details warns. */
  const t = undone.layers.find((l) => l.type === 'text');
  await page.evaluate((id) => LEStudio.scene.update(id, { text: 'Changed by hand' }), t.id);
  await page.evaluate(() => LEStudioMakers.edit());
  await page.waitForTimeout(300);
  const warn2 = await page.evaluate(() => { const w = document.querySelector('.mk-warn'); return !w.hidden && /by hand/.test(w.textContent); });
  h.assert(warn2, 'warns that hand edits will be replaced');
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
};

cases['?make= opens the form; a tampered &v= is rejected safely'] = async ({ browser, base, h }) => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const good = enc({ title: 'Trip to Goa', items: [['Beaches', '6'], ['Sunsets', '9']], total: '1 tan' });
  let page = await studio(h, browser, base, 'desktop', '/studio/?make=receipt&style=ticket&v=' + good);
  await page.waitForFunction(() => window.LEStudioMakers.form());
  await page.waitForTimeout(800);
  const f = await page.evaluate(() => { const F = LEStudioMakers.form(); return { id: F.m.id, style: F.style, title: F.values.title, rows: F.values.items.length, canvas: !!document.querySelector('.mk-render') }; });
  h.assert.equal(f.id, 'receipt');
  h.assert.equal(f.style, 'ticket');
  h.assert.equal(f.title, 'Trip to Goa');
  h.assert.equal(f.rows, 2);
  h.assert(f.canvas, 'live preview rendered');
  h.assert.noErrors(page);
  const bad = [enc({ title: 'x'.repeat(500) }), enc({ title: 'a', __proto__: { polluted: 1 }, constructor: 1 }), 'not*base64', enc({ title: 'a', items: 'oops' }), enc([1, 2])];
  for (const b of bad) {
    page = await studio(h, browser, base, 'desktop', '/studio/?make=receipt&v=' + encodeURIComponent(b));
    await page.waitForFunction(() => window.LEStudioMakers.form());
    const r = await page.evaluate(() => ({ title: LEStudioMakers.form().values.title, toast: (document.getElementById('sx-toast') || {}).textContent || '', polluted: ({}).polluted }));
    h.assert.equal(r.title, 'My 2026', 'falls back to the sample');
    h.assert(/could not be used/.test(r.toast), 'tells the person');
    h.assert(r.polluted === undefined, 'no prototype pollution');
    h.assert.noErrors(page);
  }
  page = await studio(h, browser, base, 'desktop', '/studio/?make=<script>');
  await page.waitForTimeout(500);
  h.assert(!(await page.evaluate(() => LEStudioMakers.form())), 'unknown maker opens nothing');
};

cases['gallery and form at phone size: no sideways scroll, 44px targets'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await studio(h, browser, base, vp);
    await page.waitForTimeout(400);
    h.assert(await page.evaluate(() => !!document.querySelector('.mk-start .mk-card')), 'start screen row');
    await page.evaluate(() => LEStudio.openPanel('apps', { app: 'make' }));
    await page.waitForFunction(() => document.querySelectorAll('.mk-grid .mk-card').length === LE.makers.list().length);
    h.assert(await h.noOverflow(page), vp + ' gallery overflow');
    await page.evaluate(() => { const i = document.querySelector('.mk-search input'); i.value = 'receipt list'; i.dispatchEvent(new Event('input')); });
    await page.waitForTimeout(300);
    h.assert.equal(await page.evaluate(() => document.querySelectorAll('.mk-grid .mk-card').length), 1, 'search');
    await page.click('.mk-grid .mk-card');
    await page.waitForFunction(() => document.querySelector('.mk-render'));
    h.assert(await h.noOverflow(page), vp + ' form overflow');
    const small = await page.evaluate(() => [...document.querySelectorAll('.mk-sheet button, .mk-sheet input:not([type=checkbox]), .mk-sheet select')]
      .filter((n) => n.offsetParent && n.getBoundingClientRect().height < 40).map((n) => n.className || n.tagName));
    h.assert(!small.length, 'small targets: ' + small.slice(0, 4).join(','));
    const fits = await page.evaluate(() => { const c = document.querySelector('.mk-render').getBoundingClientRect(), p = document.querySelector('.mk-preview').getBoundingClientRect(); return c.bottom <= p.bottom + 1 && c.right <= p.right + 1; });
    h.assert(fits, 'preview stays in its box');
    h.assert.noErrors(page);
  }
};

cases['text the shipped fonts cannot draw falls back to a system-backed family'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const a = await LE.makers.build('quote', { quote: '千里之行，始于足下', author: 'Laozi' }, { style: 'handwritten' });
    const b = await LE.makers.build('quote', { quote: 'Café déjà vu — naïve ✨', author: 'Zoë' }, { style: 'handwritten' });
    const f = (d, id) => d.pages[0].layers.find((l) => l.id === id).font;
    return { cjk: f(a, 'quote'), latinAuthor: f(a, 'author'), accents: f(b, 'quote'), problems: LE.makers.check(a.pages[0]).length };
  });
  h.assert.equal(r.cjk, 'Inter', 'CJK falls back');
  h.assert.equal(r.latinAuthor, 'Caveat', 'Latin keeps the style font');
  h.assert.equal(r.accents, 'Caveat', 'accents and emoji keep the style font');
  h.assert.equal(r.problems, 0);
};

/* ---------- QR makers: exact payloads, read back from the rendered page with a decoder vendored for tests ---------- */
const path = require('path');
async function withDecoder(page) {
  await page.addScriptTag({ path: path.join(__dirname, 'lib', 'jsqr.js') });
  await page.evaluate(() => {
    window.__readQR = async (doc) => {
      const c = await LE.makers.renderPage(doc, { maxEdge: 1400 });
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const r = window.jsQR(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      return r ? r.data : null;
    };
  });
}

cases['UPI and Wi-Fi payloads are exact, escaped, and never invented'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const P = LE.makers.payPayload, F = LE.makers.wifiPayload, V = LE.makers.validate;
    return {
      full: P({ mode: 'upi', upiId: 'asha.kitchen@okbank', payee: 'Asha’s Kitchen & Café', amount: 250, note: 'Table 4' }),
      plain: P({ mode: 'upi', upiId: 'shop-1@ybl', payee: 'Ravi Stores' }),
      cents: P({ mode: 'upi', upiId: 'shop-1@ybl', payee: 'R', amount: 99.5 }),
      noName: P({ mode: 'upi', upiId: 'shop-1@ybl' }),
      noId: P({ mode: 'upi', payee: 'Ravi' }),
      link: P({ mode: 'link', link: 'https://pay.example.com/c/123?x=1' }),
      badLink: P({ mode: 'link', link: 'javascript:alert(1)' }),
      badId: V('payposter', { upiId: 'not an id' }).ok,
      badId2: V('payposter', { upiId: '@bank' }).ok,
      goodId: V('payposter', { upiId: '9876543210@ybl' }).ok,
      badLinkV: V('payposter', { link: 'ftp://x.example/a' }).ok,
      wpa: F({ ssid: 'My;Net,"x"', password: 'p:a\\ss;', security: 'WPA', hidden: true }),
      open: F({ ssid: 'Café Guests', security: 'nopass' }),
      wep: F({ ssid: 'Old', password: 'abcde', security: 'WEP' }),
      noPw: F({ ssid: 'Home', security: 'WPA' })
    };
  });
  h.assert.equal(r.full, 'upi://pay?pa=asha.kitchen@okbank&pn=Asha%E2%80%99s%20Kitchen%20%26%20Caf%C3%A9&am=250.00&cu=INR&tn=Table%204');
  h.assert.equal(r.plain, 'upi://pay?pa=shop-1@ybl&pn=Ravi%20Stores&cu=INR');
  h.assert.equal(r.cents, 'upi://pay?pa=shop-1@ybl&pn=R&am=99.50&cu=INR');
  h.assert.equal(r.noName, '', 'no code without the payee name');
  h.assert.equal(r.noId, '', 'no code without the UPI ID');
  h.assert.equal(r.link, 'https://pay.example.com/c/123?x=1');
  h.assert.equal(r.badLink, '');
  h.assert(r.badId === false && r.badId2 === false && r.badLinkV === false, 'bad IDs and links are rejected');
  h.assert(r.goodId === true, 'phone-number UPI IDs are fine');
  h.assert.equal(r.wpa, 'WIFI:T:WPA;S:My\\;Net\\,\\"x\\";P:p\\:a\\\\ss\\;;H:true;;');
  h.assert.equal(r.open, 'WIFI:T:nopass;S:Café Guests;;');
  h.assert.equal(r.wep, 'WIFI:T:WEP;S:Old;P:abcde;;');
  h.assert.equal(r.noPw, '', 'no code for a secured network without its password');
};

/* One case per job (and per half of the payment poster's 30 styles) so each stays well inside the case timeout. */
[['payment poster, UPI', 0, [0, 15]], ['payment poster, UPI, more styles', 0, [15, 99]], ['payment poster, link', 1, [0, 15]], ['payment poster, link, more styles', 1, [15, 99]], ['Wi-Fi sign', 2], ['invitation', 3]].forEach(([label, job, range]) => {
cases['QR codes on the posters, signs and invitations scan back to their exact payloads (' + label + ')'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await withDecoder(page);
  const r = await page.evaluate(async ([job, range]) => {
    const out = [];
    const jobs = [
      ['payposter', { mode: 'upi', upiId: 'asha.kitchen@okbank', payee: 'Asha’s Kitchen', amount: 250, note: 'Table 4' }, LE.makers.payPayload],
      ['payposter', { mode: 'link', link: 'https://pay.example.com/checkout/abc?ref=poster' }, LE.makers.payPayload],
      ['wifisign', { ssid: 'My;Net,"x"', password: 'p:a\\ss;', security: 'WPA' }, LE.makers.wifiPayload],
      ['qrinvite', { names: 'Asha & Rohan', link: 'https://example.com/rsvp?id=42&lang=en' }, (v) => v.link]
    ].slice(job, job + 1);
    for (const [id, values, payload] of jobs) {
      const m = LE.makers.get(id);
      for (const st of (range ? m.styles.slice(range[0], range[1]) : m.styles)) {
        for (const sz of m.sizes) {
          const b = await LE.makers.build(id, values, { style: st.id, size: sz.id });
          const pg = b.pages[0];
          const q = pg.layers.find((l) => /^qr(-\d+)?$/.test(l.id));
          const got = await window.__readQR(pg);
          out.push({ key: id + '/' + st.id + '/' + sz.id, ok: got === payload(values), got, share: q ? q.w / pg.width : 0, square: !!q && Math.abs(q.w - q.h) < 1 });
        }
      }
    }
    return out;
  }, [job, range || null]);
  h.assert(r.length > 0, 'codes checked');
  r.forEach((x) => {
    h.assert(x.ok, x.key + ' read back ' + JSON.stringify(x.got));
    h.assert(x.square && x.share >= 0.22, x.key + ' code is large enough: ' + x.share.toFixed(2));
  });
  h.assert.noErrors(page);
};
});

cases['a long invitation link warns in the form; the payment form says to check the code'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => LEStudioMakers.open('qrinvite', { values: { names: 'Asha', link: 'https://example.com/' + 'x'.repeat(300) } }));
  await page.waitForFunction(() => document.querySelector('.mk-field[data-key="link"] .mk-note'));
  const t = await page.evaluate(() => document.querySelector('.mk-field[data-key="link"] .mk-note').textContent);
  h.assert(/long/.test(t), t);
  await page.evaluate(() => { const i = document.querySelector('.mk-field[data-key="link"] input'); i.value = 'https://example.com/r'; i.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => !document.querySelector('.mk-field[data-key="link"] .mk-note'));
  await page.evaluate(() => LEStudioMakers.open('payposter'));
  await page.waitForTimeout(300);
  const payHint = await page.evaluate(() => document.querySelector('.mk-sheet').textContent);
  h.assert(/Check the code with your own payment app before printing\./.test(payHint), 'payment form tells the person to check the code');
  /* Multi-page previews say how many pages; long runs draw only the first six. */
  await page.evaluate(() => LEStudioMakers.open('eventkit'));
  await page.waitForFunction(() => document.querySelector('.mk-pages'));
  h.assert.equal(await page.evaluate(() => document.querySelector('.mk-pages').textContent), '4 pages');
  await page.evaluate(() => LEStudioMakers.open('eventkit', { values: { event: 'Big day', names: new Array(24).fill('Name') } }));
  await page.waitForFunction(() => /^6 pages/.test((document.querySelector('.mk-pages') || {}).textContent || ''));
  await page.evaluate(() => LEStudioMakers.open('appshots', { values: { shots: [['One', ''], ['Two', '']] } }));
  await page.waitForFunction(() => (document.querySelector('.mk-pages') || {}).textContent === '2 pages');
  await page.evaluate(() => LEStudioMakers.open('quote'));
  await page.waitForFunction(() => document.querySelector('.mk-render') && !document.querySelector('.mk-pages'));
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
};

/* ---------- Event kit: several pages of their own sizes, name-tag sheets, one-step remake ---------- */
cases['event kit builds invitation, story, banner and name-tag sheets'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const names = ['Meera', 'Arjun', 'Lena', 'Kofi', 'Sam', 'Ana', 'Ivo', 'Zoë', 'Noor'];
    const a = await LE.makers.build('eventkit', { event: 'Supper Club', names: names }, { style: 'modern', size: 'a4' });
    const b = await LE.makers.build('eventkit', { event: 'Supper Club', banner: 'header' }, { style: 'party', size: 'letter' });
    const tags = (pg) => pg.layers.filter((l) => l.id.indexOf('tag-band') === 0 || l.id.indexOf('tag-bar') === 0);
    const sheet = a.pages[3];
    const boxes = tags(sheet).map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h }));
    const overlap = boxes.some((p, i) => boxes.some((q, j) => i < j && p.x < q.x + q.w - 1 && q.x < p.x + p.w - 1 && p.y < q.y + q.h - 1 && q.y < p.y + p.h - 1));
    return {
      sizes: a.pages.map((p) => p.width + 'x' + p.height).join(','),
      sizesB: b.pages.map((p) => p.width + 'x' + p.height).join(','),
      metas: a.pages.every((p) => p.maker && p.maker.id === 'eventkit' && p.maker.values.event === 'Supper Club'),
      tagsPerSheet: tags(a.pages[3]).length + '/' + tags(a.pages[4]).length,
      names1: a.pages[3].layers.filter((l) => /^tag-name/.test(l.id)).map((l) => l.text).join(','),
      names2: a.pages[4].layers.filter((l) => /^tag-name/.test(l.id)).map((l) => l.text).join(','),
      blankLines: b.pages[3].layers.filter((l) => /^tag-line/.test(l.id)).length,
      guides: !!sheet.layers.find((l) => l.id === 'cut-marks' && l.type === 'group'),
      prints: a.pages.map((p) => p.print ? p.print.paper : '-').join(',') + '/' + b.pages.map((p) => p.print ? p.print.paper : '-').join(','),
      inside: boxes.every((p) => p.x >= 0 && p.y >= 0 && p.x + p.w <= sheet.width && p.y + p.h <= sheet.height),
      overlap,
      problems: a.pages.concat(b.pages).reduce((n, p) => n + LE.makers.check(p).length, 0)
    };
  });
  h.assert.equal(r.sizes, '1080x1350,1080x1920,1920x1080,2480x3508,2480x3508');
  h.assert.equal(r.sizesB, '1080x1350,1080x1920,1500x500,2550x3300');
  h.assert.equal(r.prints, '-,-,-,a4,a4/-,-,-,letter', 'tag sheets carry doc.print, screen pages do not');
  h.assert(r.metas, 'every page carries doc.maker');
  h.assert.equal(r.tagsPerSheet, '8/8');
  h.assert.equal(r.names1, 'Meera,Arjun,Lena,Kofi,Sam,Ana,Ivo,Zoë');
  h.assert.equal(r.names2, 'Noor');
  h.assert.equal(r.blankLines, 8, 'blank tags to write on');
  h.assert(r.guides && r.inside && !r.overlap, 'tags sit inside the sheet without overlapping, with cut guides');
  h.assert.equal(r.problems, 0);
};

cases['event kit: make adds every page; edit details remakes all of them in one undo step'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const snap = () => page.evaluate(() => { const c = LEStudio; c.syncProject(); return c.S.project.pages.map((p) => ({ w: p.width, h: p.height, ev: p.maker && p.maker.values.event, text: (p.layers.find((l) => /^(event|tag-event)(-\d+)?$/.test(l.id)) || {}).text })); });
  await page.evaluate(() => LEStudioMakers.open('eventkit', { values: { event: 'Supper Club', names: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] } }));
  await page.waitForTimeout(400);
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.project.pages.length === 5);
  let s = await snap();
  h.assert.equal(s.map((p) => p.w + 'x' + p.h).join(','), '1080x1350,1080x1920,1920x1080,2480x3508,2480x3508');
  h.assert(s.every((p) => p.ev === 'Supper Club' && p.text === 'Supper Club'), 'all pages made');
  h.assert.equal(await page.evaluate(() => LEStudio.S.project.activePage), 0, 'the invitation is shown');
  /* Edit from the second tag sheet, and shorten the list so the kit loses a page. */
  await page.evaluate(() => LEStudio.switchPage(4));
  await page.evaluate(() => LEStudioMakers.edit());
  await page.waitForTimeout(300);
  await page.evaluate(() => { const F = LEStudioMakers.form(); F.values.event = 'Rooftop Social'; F.values.names = ['A', 'B']; });
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => LEStudio.scene.toJSON().maker.values.event === 'Rooftop Social');
  s = await snap();
  h.assert.equal(s.length, 4, 'one tag sheet now');
  h.assert(s.every((p) => p.ev === 'Rooftop Social' && p.text === 'Rooftop Social'), 'every page remade: ' + JSON.stringify(s.map((p) => p.text)));
  h.assert.equal(await page.evaluate(() => LEStudio.S.project.activePage), 3, 'still on the tag sheet');
  await page.evaluate(() => LEStudio.scene.undo());
  s = await snap();
  h.assert.equal(s.length, 5, 'one undo brings back every page');
  h.assert(s.every((p) => p.ev === 'Supper Club' && p.text === 'Supper Club'), 'all pages restored: ' + JSON.stringify(s.map((p) => p.text)));
  await page.evaluate(() => LEStudio.scene.redo());
  s = await snap();
  h.assert(s.length === 4 && s.every((p) => p.ev === 'Rooftop Social'), 'redo remakes them again');
  /* PDF: screen pages at their pixel size (96 dpi, 0.75 pt a px), the tag sheet at A4 in points. */
  const dl = await h.capture(page, () => page.evaluate(() => LEStudio.exportImage({ format: 'pdf', pages: 'all', name: 'kit' })), 60000);
  const info = await h.pdfRead(browser, base, dl.buf);
  h.assert.equal(info.pages, 4);
  h.assert.equal(info.sizes.map((x) => x.join('x')).join(','), '810x1013,810x1440,1440x810,595x842');
  h.assert.noErrors(page);
};

/* The styled sets (catalogue, review, quote, link card, receipt, payment poster, milestone): at least 30 styles each,
   unique ids, the original ids kept first, ten flagged luxury when the registry keeps the flag, and every style renders
   its sample to pixels without an error. */
const STYLED = { catalogue: ['clean', 'warm', 'dark', 'bold', 'ink'], review: ['card', 'dark', 'chat', 'product', 'statement'], quote: ['editorial', 'bold', 'handwritten', 'minimal', 'photo'], linkcard: ['dark', 'mesh', 'grid', 'terminal', 'editorial'], receipt: ['receipt', 'bright', 'ticket', 'ledger'], payposter: ['counter', 'bold', 'minimal', 'kraft', 'dark'], milestone: ['soft', 'bold', 'polaroid', 'badge', 'minimal'] };
Object.keys(STYLED).forEach((id) => {
  cases['styled set: every ' + id + ' style renders, the original ids stay first, ten are luxury'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base);
    await loadImages(page);
    const r = await page.evaluate(async (id) => {
      const m = LE.makers.get(id), out = { ids: m.styles.map((s) => s.id), hints: m.styles.filter((s) => s.hint).length, groups: m.styles.filter((s) => 'group' in s).length, lux: m.styles.filter((s) => s.group === 'luxury').length, problems: [] };
      const cs = LE.makers.cases(id, ['sample:still-02', 'sample:travel-08']);
      for (const st of m.styles) {
        try {
          const b = await LE.makers.build(id, cs.sample, { style: st.id, size: m.sizes[0].id, images: window.__imgs, today: '2026-11-12' });
          const pg = b.pages[Math.min(1, b.pages.length - 1)];
          const c = await LE.makers.renderPage(pg, { images: window.__imgs, maxEdge: 240 });
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let lo = 255, hi = 0;
          for (let i = 0; i < d.length; i += 97 * 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); }
          if (!(c.width > 0) || hi - lo < 20) out.problems.push(st.id + ' rendered blank');
        } catch (e) { out.problems.push(st.id + ' threw ' + e.message); }
      }
      return out;
    }, id);
    h.assert(r.ids.length >= 30, id + ' has ' + r.ids.length + ' styles');
    h.assert.equal(new Set(r.ids).size, r.ids.length, 'unique style ids');
    h.assert.equal(r.ids.slice(0, STYLED[id].length).join(), STYLED[id].join(), 'original styles keep their ids and order');
    h.assert.equal(r.hints, r.ids.length, 'every style has a hint');
    if (r.groups) h.assert.equal(r.lux, 10, 'ten luxury styles');
    h.assert(!r.problems.length, r.problems.slice(0, 5).join(' | '));
    h.assert.noErrors(page);
  };
});

/* ---------- The style picker: thumbnails drawn by the maker, Luxury first, the rest folded ---------- */
cases['style picker: real thumbnails of each style with the form’s values, Luxury first, folds, choosing a style'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const meta = await page.evaluate(() => {
    const ids = ['certificate', 'businesscard', 'idbadge', 'letterhead', 'loyaltycard', 'voucher', 'ticket'];
    return ids.map((id) => { const st = LE.makers.get(id).styles; return id + ':' + st.length + ':' + st.filter((s) => s.group === 'luxury').length + ':' + new Set(st.map((s) => s.id)).size; });
  });
  meta.forEach((m) => { const [id, n, lux, uniq] = m.split(':'); h.assert(+n >= 30 && +lux === 10 && +uniq === +n, id + ' has 30+ unique styles, 10 of them luxury: ' + m); });
  await page.evaluate(() => LEStudioMakers.open('certificate', { values: { name: 'Zanele Mbeki-Thompson' } }));
  await page.waitForFunction(() => document.querySelectorAll('.mk-style-thumb.is-ready img').length >= 6, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const box = document.querySelector('.mk-stylebox');
    const heads = [...box.querySelectorAll('.mk-style-head')].map((n) => n.textContent.trim());
    const folds = [...box.querySelectorAll('details.le-fold')];
    const first = box.querySelector('.mk-style-grid');
    const img = box.querySelector('.mk-style-thumb.is-ready img');
    return {
      heads, folds: folds.length, foldIds: folds.every((d) => /^mk-styles-certificate-/.test(d.getAttribute('data-le-fold'))),
      openFold: folds.filter((d) => d.open).map((d) => d.querySelector('summary').textContent.trim()),
      firstLux: [...first.querySelectorAll('.mk-style')].map((b) => b.getAttribute('data-style')).slice(0, 2).join(','),
      pressed: [...box.querySelectorAll('.mk-style[aria-pressed="true"]')].map((b) => b.getAttribute('data-style')),
      help: [...box.querySelectorAll('.mk-style')].every((b) => /^mk-style-certificate-[\w-]+$/.test(b.getAttribute('data-le-help'))) && box.getAttribute('data-le-help') === 'maker-style-picker',
      img: img && /^data:image\/jpeg/.test(img.src) && img.naturalWidth > 60,
      total: box.querySelectorAll('.mk-style').length
    };
  });
  h.assert(/^Luxury/.test(r.heads.filter((x) => !/^Your brand/.test(x))[0]), 'Luxury comes first after Your brand: ' + r.heads.join(' | '));
  h.assert.equal(r.firstLux, 'noir-gilt,private-bank');
  h.assert(r.folds >= 1 && r.foldIds, 'the rest fold away');
  h.assert(r.openFold.length === 1 && /^Essentials/.test(r.openFold[0]), 'the fold with the chosen style is open: ' + r.openFold);
  h.assert.equal(r.pressed.join(), 'classic', 'the default style is chosen');
  h.assert(r.help, 'every style card has its help id');
  h.assert(r.img, 'thumbnails are rendered pictures');
  h.assert(r.total >= 30, 'every style is offered');
  /* Choosing a luxury style makes it the form's style and redraws the preview. */
  await page.click('.mk-style[data-style="private-bank"]');
  await page.waitForFunction(() => LEStudioMakers.form().style === 'private-bank' && document.querySelector('.mk-style[data-style="private-bank"]').getAttribute('aria-pressed') === 'true');
  /* Opening a fold draws its thumbnails on demand. */
  await page.evaluate(() => { const d = [...document.querySelectorAll('.mk-stylebox details.le-fold')].find((x) => !x.open); d.open = true; d.scrollIntoView(); });
  await page.waitForFunction(() => [...document.querySelectorAll('.mk-stylebox details.le-fold')].every((d) => !d.open || d.querySelector('.mk-style-thumb.is-ready')), null, { timeout: 60000 });
  /* A new size redraws the cards in that shape. */
  await page.evaluate(() => { const b = [...document.querySelectorAll('.mk-sheet .sx-seg button')].find((x) => /A4 tall/.test(x.textContent)); b.click(); });
  await page.waitForFunction(() => LEStudioMakers.form().size === 'a4' && parseFloat(document.querySelector('.mk-style-thumb').style.aspectRatio) < 1);
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
  /* Phones: no sideways scroll, every card a 44 px target. */
  for (const vp of ['phone', 'small']) {
    const p2 = await studio(h, browser, base, vp);
    await p2.evaluate(() => LEStudioMakers.open('businesscard'));
    await p2.waitForFunction(() => document.querySelectorAll('.mk-style-thumb.is-ready').length >= 2, null, { timeout: 60000 });
    await p2.waitForTimeout(350);
    h.assert(await h.noOverflow(p2), vp + ' picker overflow');
    const small = await p2.evaluate(() => [...document.querySelectorAll('.mk-style')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length);
    h.assert.equal(small, 0, vp + ' style cards are 44 px or taller');
    h.assert.noErrors(p2);
  }
};

/* Ready-made card pictures (scripts/maker-thumbs.js): every one named in THUMBS exists, its name matches its maker, and
   every maker has one (run `node scripts/maker-thumbs.js` after adding a maker or changing its name or sample). */
cases['card pictures: one per maker, names in step (run scripts/maker-thumbs.js after changing a maker)'] = async ({ browser, base, h }) => {
  const fs = require('fs');
  const path = require('path');
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.evaluate(() => window.LE.modules.need('makers'));
  const r = await page.evaluate(() => window.LE.makers.ready().then((list) => ({ list: list.map((m) => [m.id, m.name]), thumbs: window.LEStudioMakers.thumbs() })));
  const missing = r.list.filter(([id]) => !r.thumbs[id]).map(([id]) => id);
  h.assert(!missing.length, 'makers without a card picture: ' + missing.join(', ') + ' (run node scripts/maker-thumbs.js)');
  const renamed = r.list.filter(([id, name]) => r.thumbs[id] && r.thumbs[id][1] !== name).map(([id, name]) => id + ': ' + r.thumbs[id][1] + ' -> ' + name);
  h.assert(!renamed.length, 'names out of step: ' + renamed.join('; ') + ' (run node scripts/maker-thumbs.js)');
  const files = Object.keys(r.thumbs).filter((id) => !fs.existsSync(path.join(h.ROOT, 'assets/img/makers', id + '.webp')));
  h.assert(!files.length, 'pictures missing on disk: ' + files.join(', '));
  /* A picture is drawn from its maker's file and the helpers it reads: when any of them changed, draw it again. */
  const { makerSrcHash } = require('../scripts/maker-src');
  const deps = await page.evaluate((ids) => { const o = {}; ids.forEach((id) => { o[id] = window.LE.makers.deps(id); }); return o; }, Object.keys(r.thumbs));
  const stale = Object.keys(r.thumbs).filter((id) => r.thumbs[id][2] !== makerSrcHash(h.ROOT, id, deps[id]));
  h.assert(!stale.length, 'card pictures older than their makers: ' + stale.join(', ') + ' (run node scripts/maker-thumbs.js --only=' + stale.join(',') + ')');
  /* The start screen's search reads the makers' words from assets/data/makers-index.json (same script). */
  const ix = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets/data/makers-index.json'), 'utf8'));
  const live = await page.evaluate(() => window.LE.makers.list().map((m) => JSON.stringify({ id: m.id, name: m.name, category: m.category, summary: m.summary, keywords: m.keywords })));
  h.assert.equal(ix.map((m) => JSON.stringify(m)).join('\n'), live.join('\n'), 'assets/data/makers-index.json is out of step with the makers (run node scripts/maker-thumbs.js)');
  /* The gallery shows them straight away. */
  await page.evaluate(() => window.LEStudio.openPanel('apps', { app: 'make' }));
  await page.waitForFunction(() => document.querySelectorAll('.mk-grid .mk-card').length > 20 && document.querySelectorAll('.mk-grid .mk-thumb.is-ready').length >= 6, null, { timeout: 20000 });
  h.assert.noErrors(page);
  await page.context().close();
};

/* A maker downloads on its own (a card, Edit details, a design file, LE.makers.build): LE.makers.ready([id]) brings the
   helper files it reads (DEPS in le-makers.js). Each maker, in a fresh page, must register and build every style exactly
   as it does once every maker has loaded (a missing optional helper drops layers silently: the menu's border, for one). */
cases['each maker loads on its own with its helpers, and builds every style as it does with all makers loaded'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.LE_LOAD_NO_WARM = true; });
  const first = await ctx.newPage();
  await first.goto(base + '/studio/', { waitUntil: 'load' });
  await first.waitForFunction(() => window.LE && window.LE.modules);
  await first.evaluate(() => window.LE.modules.need('makers'));
  const ids = await first.evaluate(() => window.LE.makers.ready().then((l) => l.map((m) => m.id)));
  await first.close();
  h.assert(ids.length > 30, 'makers listed: ' + ids.length);
  const bad = [];
  const one = async (page, id) => {
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && window.LE.modules);
    return page.evaluate(async (id) => {
      await window.LE.modules.need('makers');
      const M = window.LE.makers;
      if (M.list().length) return id + ': other makers were already loaded (' + M.list().map((m) => m.id).join(',') + ')';
      await M.ready([id]);
      const m = M.get(id);
      if (!m) return id + ': does not register when loaded on its own';
      const styles = (m.styles || []).map((s) => s.id);
      const sig = async () => {
        const out = {};
        for (const st of styles.length ? styles : ['']) {
          try { const r = await M.build(id, {}, { style: st || undefined, today: '2026-11-12' }); out[st] = r.pages.map((p) => p.layers.map((l) => l.name).join('|')).join(' / '); } catch (e) { out[st] = 'error: ' + e.message; }
        }
        return out;
      };
      const alone = await sig();
      await M.ready();
      const all = await sig();
      const diff = Object.keys(all).filter((k) => alone[k] !== all[k]);
      return diff.length ? id + ' (' + diff.length + ' styles differ), ' + diff[0] + ': [' + alone[diff[0]] + '] alone, [' + all[diff[0]] + '] with all' : '';
    }, id);
  };
  const pages = await Promise.all([0, 1, 2, 3].map(() => ctx.newPage()));
  const q = ids.slice();
  await Promise.all(pages.map(async (p) => { while (q.length) { const r = await one(p, q.shift()); if (r) bad.push(r); } }));
  h.assert(!bad.length, 'makers that need a helper not in DEPS (assets/js/le-makers.js): ' + bad.join('; '));
  await ctx.close();
};

/* The same rule read from the code: a maker that mentions a helper's object must list the file that provides it. */
cases['DEPS names the helper file for every helper a maker reads'] = async ({ browser, base, h }) => {
  const fs = require('fs');
  const path = require('path');
  const PROVIDERS = [[/\b(?:M|LE\.makers)\.kit\b/, 'printkit'], [/\b(?:M|LE\.makers)\.luxe\b/, 'luxe'], [/\b(?:M|LE\.makers)\.lux\b/, 'flyer'], [/\b(?:M|LE\.makers)\.rsvp\b/, 'rsvpkit']];
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['makers']);
  const r = await page.evaluate(() => { const o = {}; window.LE.makers.FILES.forEach((id) => { o[id] = window.LE.makers.deps(id); }); return o; });
  const missing = [];
  Object.keys(r).forEach((id) => {
    const src = fs.readFileSync(path.join(h.ROOT, 'assets/js/makers', id + '.js'), 'utf8');
    PROVIDERS.forEach(([re, file]) => { if (file !== id && re.test(src) && r[id].indexOf(file) < 0) missing.push(id + ' needs ' + file); });
  });
  h.assert(!missing.length, 'add these to DEPS in assets/js/le-makers.js: ' + missing.join('; '));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['desktop: the live preview keeps its room when a maker adds an extra bar or block to the form'] = async ({ browser, base, h }) => {
  for (const id of ['beautify', 'photobooth', 'recap', 'qrinvite', 'eventkit', 'weddingsuite', 'flyer']) {
    const page = await studio(h, browser, base, 'desktop', '/studio/?make=' + id);
    await page.waitForFunction(() => window.LEStudioMakers.form());
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, x: b.left }; };
      const p = box(document.querySelector('.mk-preview')), f = box(document.querySelector('.mk-form'));
      return { p, f, vw: innerWidth };
    });
    h.assert(r.vw >= 900, id + ' ran at desktop width');
    h.assert(r.p.h >= 200, id + ' preview is ' + Math.round(r.p.h) + 'px tall, needs at least 200');
    h.assert(r.f.x > r.p.x, id + ' form sits in the right column');
    await page.context().close();
  }
};

module.exports = cases;
