'use strict';
/* Free vectors online: Iconify (no key, permissive icon sets only) next to Openverse SVG and Pixabay vectors; SVG results come
   in as editable SVG layers that keep their credit (le-stock.js importHit { as: 'svg' }, le-studio-stock.js addSvgHit).
   Every online host is mocked; the real APIs are never asked. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-expose-headers': 'X-Ratelimit-Limit, X-Ratelimit-Remaining, Retry-After'
};
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2 2 22h20z"/></svg>';
const EVIL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.__pwned=1"><script>window.__pwned=2</script><rect width="10" height="10" fill="#e33"/></svg>';
const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#2a6"/><circle cx="100" cy="50" r="30" fill="#fd0"/></svg>';

function iconifySearch(start, limit) {
  const icons = [];
  for (let i = 0; i < limit; i++) icons.push('mdi:star-' + (start + i));
  icons.splice(1, 0, 'gplset:bad-icon', 'ncset:other-icon', 'logos:color-logo');
  return {
    icons: icons.slice(0, limit), total: limit, limit, start,
    collections: {
      mdi: { name: 'Material Design Icons', total: 7000, author: { name: 'Pictogrammers', url: 'https://github.com/Templarian/MaterialDesign' }, license: { title: 'Apache 2.0', spdx: 'Apache-2.0', url: 'https://github.com/Templarian/MaterialDesign/blob/master/LICENSE' }, palette: false },
      gplset: { name: 'GPL Set', author: { name: 'X' }, license: { title: 'GPL 3.0', spdx: 'GPL-3.0' }, palette: false },
      ncset: { name: 'NC Set', author: { name: 'Y' }, license: { title: 'CC BY-NC 4.0', spdx: 'CC-BY-NC-4.0' }, palette: false },
      logos: { name: 'SVG Logos', author: { name: 'Gil Barbara' }, license: { title: 'CC0', spdx: 'CC0-1.0' }, palette: true }
    }
  };
}

/* The studio with the sample scene and every library mocked; cfg.consent '' = not asked yet (default "allow"). */
async function setup(browser, base, h, cfg) {
  cfg = cfg || {};
  const page = await h.open(browser, base, '/404-not-a-page', 'desktop');
  const st = { calls: [] };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|images\.pexels\.com|api\.unsplash\.com|api\.iconify\.design|upload\.wikimedia\.org)\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    st.calls.push({ host: url.hostname, path: url.pathname, q: url.searchParams });
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: CORS });
    const svg = (body) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body, headers: CORS });
    if (url.hostname === 'api.iconify.design' && url.pathname === '/search') return json(iconifySearch(Number(url.searchParams.get('start') || 0), Number(url.searchParams.get('limit') || 32)));
    if (url.hostname === 'api.iconify.design') return svg(ICON);
    if (url.hostname === 'upload.wikimedia.org' && /\.svg$/.test(url.pathname)) return svg(/evil/.test(url.pathname) ? EVIL : WIDE);
    if (url.pathname === '/v1/images/') {
      const results = url.searchParams.get('extension') === 'svg' ? [
        { id: 'ov-svg-1', title: 'Green field', url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Field.svg', filetype: 'svg', filesize: 2000, thumbnail: 'https://api.openverse.org/v1/images/ov-svg-1/thumb/', creator: 'Wiki Artist', license: 'cc0', foreign_landing_url: 'https://commons.wikimedia.org/wiki/File:Field.svg' },
        { id: 'ov-svg-2', title: 'Evil', url: 'https://upload.wikimedia.org/wikipedia/commons/e/ee/evil.svg', filetype: 'svg', filesize: 2000, thumbnail: 'https://api.openverse.org/v1/images/ov-svg-2/thumb/', creator: 'Someone', license: 'pdm', foreign_landing_url: 'https://commons.wikimedia.org/wiki/File:evil.svg' }
      ] : [];
      return json({ result_count: results.length, page: 1, results });
    }
    if (url.hostname === 'pixabay.com' && url.pathname === '/api/') {
      return json({ total: 2, totalHits: 2, hits: [
        { id: 42, webformatURL: 'https://pixabay.com/get/v.png', largeImageURL: 'https://pixabay.com/get/vl.png', imageWidth: 640, imageHeight: 640, user: 'Vec Person', pageURL: 'https://pixabay.com/vectors/42/' },
        { id: 43, webformatURL: 'https://pixabay.com/get/w.png', largeImageURL: 'https://pixabay.com/get/wl.png', vectorURL: 'https://pixabay.com/get/full.svg', imageWidth: 640, imageHeight: 640, user: 'Full Access', pageURL: 'https://pixabay.com/vectors/43/' }
      ] });
    }
    if (url.hostname === 'api.pexels.com' || url.hostname === 'api.unsplash.com') return json({ photos: [], results: [] });
    return route.fulfill({ status: 200, contentType: 'image/png', body: png, headers: CORS });
  });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate((c) => {
    localStorage.setItem('le-stock-sources', '{}');
    if (c.consent === '') localStorage.removeItem('le-online-libs'); else localStorage.setItem('le-online-libs', JSON.stringify('allow'));
  }, cfg);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.need(page, ['stock']);
  await page.evaluate((k) => { LE.stock.setKeys({ pixabay: k || '', pexels: '', unsplash: '' }); if (LE.stock._tune) LE.stock._tune({ reset: true }); }, cfg.pixabay);
  return { page, st };
}
const iconCalls = (st) => st.calls.filter((c) => c.host === 'api.iconify.design' && c.path === '/search');

module.exports = {
  'providers: Iconify joins vector searches only; Pexels and Unsplash say plainly they have no vectors': async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h);
    const r = await page.evaluate(() => ({
      photo: LE.stock.providers().map((p) => p.id),
      vector: LE.stock.providers({ kind: 'vector' }).filter((p) => p.supports.vector).map((p) => p.id),
      iconify: LE.stock.providers({ kind: 'all' }).find((p) => p.id === 'iconify'),
      pexels: LE.stock.providers().find((p) => p.id === 'pexels').kindNote
    }));
    h.assert.equal(r.photo.join(), 'pixabay,pexels,openverse,unsplash', 'the photo libraries are unchanged');
    h.assert.equal(r.vector.join(), 'pixabay,openverse,iconify');
    h.assert(r.iconify && !r.iconify.needsKey && r.iconify.supports.photo === false && r.iconify.status === 'ok', JSON.stringify(r.iconify));
    h.assert(/no vectors/i.test(r.pexels), r.pexels);
    const err = await page.evaluate(() => Promise.all([
      LE.stock.search('cat', { provider: 'pexels', kind: 'vector' }).then(() => null, (e) => e.unsupported + '|' + e.message),
      LE.stock.search('cat', { provider: 'iconify', kind: 'illustration' }).then(() => null, (e) => e.unsupported + '|' + e.message)
    ]));
    h.assert(/^true\|Pexels has photos and videos only/.test(err[0]), err[0]);
    h.assert(/^true\|/.test(err[1]), 'Iconify has no illustrations: ' + err[1]);
    h.assert.noErrors(page);
  },

  'Iconify: no key, permissive sets only, one-colour sets tintable; the SVG file link is kept': async ({ browser, base, h }) => {
    const { page, st } = await setup(browser, base, h);
    const r = await page.evaluate(() => LE.stock.search('star', { provider: 'iconify', perPage: 12 }));
    const call = iconCalls(st)[0];
    h.assert(call && call.q.get('query') === 'star' && call.q.get('start') === '0' && Number(call.q.get('limit')) >= 32, 'Iconify asks at least 32 (its minimum)');
    h.assert.equal(r.hits.length, 12, 'trimmed to the page size asked');
    const ids = r.hits.map((x) => x.id);
    h.assert(ids.indexOf('gplset:bad-icon') < 0 && ids.indexOf('ncset:other-icon') < 0, 'GPL and NC sets dropped: ' + ids);
    h.assert(ids.indexOf('logos:color-logo') >= 0, 'CC0 set kept');
    const mdi = r.hits[0];
    h.assert.equal(mdi.svgUrl, 'https://api.iconify.design/mdi/star-0.svg');
    h.assert(mdi.mono === true && /Apache 2\.0/.test(mdi.license) && /Pictogrammers/.test(mdi.attribution) && mdi.kind === 'vector', JSON.stringify(mdi));
    h.assert(r.hits.find((x) => x.id === 'logos:color-logo').mono === false, 'palette sets are multicolour');
    h.assert(r.total > r.hits.length, 'a full page means more to load');
    /* The same search again is answered from memory. */
    await page.evaluate(() => LE.stock.search('star', { provider: 'iconify', perPage: 12 }));
    h.assert.equal(iconCalls(st).length, 1, 'asked once');
    h.assert.noErrors(page);
  },

  'Openverse and Pixabay vectors: svgUrl only for a real SVG file; importHit sanitises, or draws a PNG': async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h, { pixabay: 'PIXKEY-test-1234' });
    const r = await page.evaluate(async () => {
      const ov = await LE.stock.search('field', { provider: 'openverse', kind: 'vector' });
      const px = await LE.stock.search('field', { provider: 'pixabay', kind: 'vector' });
      const good = await LE.stock.importHit(ov.hits[0], { as: 'svg' });
      const evil = await LE.stock.importHit(ov.hits[1], { as: 'svg' });
      const img = await LE.stock.importHit(ov.hits[0]);
      return {
        ov: ov.hits.map((x) => x.svgUrl || ''), px: px.hits.map((x) => x.svgUrl || ''),
        good: [good.width, good.height, good.source.provider, good.source.license], evil: evil.svg, pwned: window.__pwned || 0,
        img: [img.type, img.width > img.height, img.file instanceof File, !!img.source]
      };
    });
    h.assert(r.ov.every((u) => /^https:\/\/upload\.wikimedia\.org\/.+\.svg$/.test(u)), 'Openverse SVG files: ' + r.ov);
    h.assert.equal(r.px.join(), ',https://pixabay.com/get/full.svg', 'Pixabay: only a full-access vectorURL on pixabay.com');
    h.assert.equal(r.good.join(), '200,100,openverse,cc0');
    h.assert(!/script|onload/i.test(r.evil) && /<rect/.test(r.evil), 'scripts and handlers removed: ' + r.evil);
    h.assert.equal(r.pwned, 0);
    h.assert.equal(r.img.join(), 'image/png,true,true,true', 'without as: svg, a PNG with its credit');
    h.assert.noErrors(page);
  },

  'Elements › Illustrations: Iconify in Free vectors online; a click adds an editable, tintable SVG with its credit': async ({ browser, base, h }) => {
    const { page, st } = await setup(browser, base, h);
    await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'illustrations' }));
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .el-search input', { timeout: 25000 });
    await page.fill('#sx-panel-body .pk-page.is-top .el-search input', 'star');
    await page.waitForSelector('#sx-panel-body .il-online [data-group="vectors"] .ph-item[data-key^="iconify:"]', { timeout: 20000 });
    h.assert(iconCalls(st).some((c) => c.q.get('query') === 'star'), 'Iconify asked');
    const desc = await page.textContent('#sx-panel-body .il-online [data-group="vectors"]');
    h.assert(/Iconify/.test(desc) && /editable/.test(desc), 'names Iconify and says SVGs stay editable: ' + desc.slice(0, 200));
    const before = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.click('#sx-panel-body .il-online .ph-item[data-key="iconify:mdi:star-0"] .ph-cell');
    await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, before, { timeout: 15000 });
    const l = await page.evaluate(() => { const c = window.LEStudio; const id = c.scene.selection ? c.scene.selection()[0] : null; const ls = c.scene.layers(); return JSON.parse(JSON.stringify(ls.find((x) => x.id === id) || ls[ls.length - 1])); });
    h.assert.equal(l.type, 'svg');
    h.assert(/<path/.test(l.svg) && l.color === '#17131F', 'a one-colour icon gets a colour: ' + l.color);
    h.assert(l.source && l.source.provider === 'iconify' && /Apache/.test(l.source.license) && /Pictogrammers/.test(l.source.attribution), JSON.stringify(l.source));
    /* The credit bar and Credits name it; the project keeps it. */
    await page.waitForSelector('.sx-attr:not([hidden])', { timeout: 5000 });
    h.assert(/Pictogrammers/.test(await page.textContent('.sx-attr')), 'credit bar');
    const saved = await page.evaluate(() => { window.LEStudio.syncProject(); return JSON.stringify(window.LEStudio.S.project).indexOf('Pictogrammers') >= 0; });
    h.assert(saved, 'credit in the saved project');
    await page.click('.sx-attr .sx-attr-btn');
    await page.waitForSelector('.sx-credits-text');
    h.assert(/star 0.+Material Design Icons.+Pictogrammers/.test(await page.inputValue('.sx-credits-text')), 'Credits lists the icon');
    h.assert.noErrors(page);
  },

  'privacy: nothing goes to Iconify before the one question is answered, and never for a photo search': async ({ browser, base, h }) => {
    const { page, st } = await setup(browser, base, h, { consent: '' });
    await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'illustrations' }));
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .el-search input', { timeout: 25000 });
    await page.fill('#sx-panel-body .pk-page.is-top .el-search input', 'star');
    await page.waitForSelector('#sx-panel-body .il-online .lsg-setup-line', { timeout: 20000 });
    await page.waitForTimeout(600);
    h.assert.equal(iconCalls(st).length, 0, 'nothing sent before an answer');
    /* Allowed: a photo search asks the photo libraries, never Iconify. */
    /* (the open panel searches its vectors again once allowed: that is the search the person typed) */
    await page.evaluate(() => LE.stock.setConsent('allow'));
    await h.need(page, ['stockui']);
    await page.waitForTimeout(800);
    const n0 = iconCalls(st).length;
    await page.evaluate(() => window.LEStudioStock.findOnline('moon'));
    h.assert.equal(iconCalls(st).length, n0, 'a photo search never asks Iconify');
    await page.evaluate(() => window.LEStudioStock.findOnline('moon', { kind: 'vector' }));
    h.assert.equal(iconCalls(st).filter((c) => c.q.get('query') === 'moon').length, 1, 'a vector search does');
    h.assert.noErrors(page);
  }
};
