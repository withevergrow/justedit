'use strict';
/* The Photos panel and Elements › Photos (le-studio-photos.js): one search over your photos, the JustEdit collection and,
   for a typed search only, the connected online libraries; grouped results with See all pages (LE.pk.drill, Back); Add photos
   and the drop zone always visible; collection chips with pictures; one click adds or fills the selected frame; drag places
   or fills; hover credit; the ⋯ menu's Use as background; Elements › Photos tile, home row and search group.
   The manifest is mocked over the committed sample photos; every online host is mocked. */
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const POOL = ['arch-01', 'arch-02', 'books-01', 'books-02', 'garden-01', 'garden-02', 'still-01', 'still-02', 'sky-01', 'soft-01'];
function library() {
  const images = [];
  const kinds = [
    ['food', 'Espresso and croissant on marble', ['coffee', 'breakfast', 'cafe']],
    ['nature-botanical', 'Fern leaves in soft morning light', ['fern', 'green', 'plant']],
    ['texture-paper-marble', 'White marble with grey veins', ['marble', 'stone', 'texture']],
    ['pets', 'Golden retriever on a linen sofa', ['dog', 'sofa', 'pet']]
  ];
  for (let i = 0; i < 48; i++) {
    const k = kinds[i % kinds.length];
    const f = 'assets/photos/collage/' + POOL[i % POOL.length] + '.jpg';
    images.push({ id: k[0] + '-' + String(i).padStart(3, '0'), cat: k[0], file: f, thumb: f, w: 1200, h: i % 2 ? 900 : 1500, alt: k[1] + ' ' + i, tags: k[2] });
  }
  return JSON.stringify({ version: 1, images });
}
async function jpeg(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 240;
    const x = c.getContext('2d'); x.fillStyle = '#4a7fb5'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#f0c040'; x.fillRect(60, 50, 150, 110);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}
/* The studio with the sample scene, our library mocked, Openverse mocked (it needs no key and is on unless switched off). */
async function setup(browser, base, h, vp, cfg) {
  cfg = cfg || {};
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: library() }));
  const st = { calls: [] };
  const img = await jpeg(page);
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|images\.pexels\.com|api\.unsplash\.com|upload\.wikimedia\.org|api\.iconify\.design)\//, async (route) => {
    const req = route.request();
    /* cfg.slowOpenverse: Openverse takes this long to answer a search (it can take 20 s on a new word). */
    if (cfg.slowOpenverse && new URL(req.url()).pathname === '/v1/images/') await new Promise((r) => setTimeout(r, cfg.slowOpenverse));
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    /* Iconify (vector searches): no icons here; tests/stock-vector.test.js covers it. */
    if (url.hostname === 'api.iconify.design') {
      st.calls.push({ host: url.hostname, path: url.pathname, q: url.searchParams.get('query') });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ icons: [], total: 0, limit: 32, start: 0, collections: {} }), headers: CORS });
    }
    st.calls.push({ host: url.hostname, path: url.pathname, q: url.searchParams.get('q'), ext: url.searchParams.get('extension'), license: url.searchParams.get('license'), type: url.searchParams.get('image_type') });
    if (url.hostname === 'pixabay.com' && url.pathname === '/api/') {
      const hits = [];
      for (let i = 0; i < 4; i++) hits.push({ id: 700 + i, pageURL: 'https://pixabay.com/vectors/v-' + i + '/', previewURL: 'https://pixabay.com/get/p' + i + '.png', webformatURL: 'https://pixabay.com/get/w' + i + '.png', largeImageURL: 'https://pixabay.com/get/l' + i + '.png', imageWidth: 1280, imageHeight: 1280, user: 'Drawer ' + i, tags: 'cat, vector, cartoon' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ total: 4, totalHits: 4, hits }), headers: CORS });
    }
    if (url.pathname === '/v1/images/') {
      const results = [];
      /* Vectors are SVG files on Wikimedia (Openverse cannot draw SVG thumbnails: the app uses Wikimedia's PNG rendering). */
      if (url.searchParams.get('extension') === 'svg') {
        for (let i = 0; i < 6; i++) results.push({ id: 'ov-' + i, title: 'Map ' + i, url: 'https://upload.wikimedia.org/wikipedia/commons/a/a' + i + '/Map_' + i + '.svg', thumbnail: 'https://api.openverse.org/v1/images/ov-' + i + '/thumb/', creator: 'Mapper ' + i, license: 'cc0', width: 800, height: 600, filesize: 3000000, foreign_landing_url: 'https://example.org/' + i });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result_count: 6, page: 1, results }), headers: CORS });
      }
      for (let i = 0; i < 6; i++) results.push({ id: 'ov-' + i, title: 'Old map ' + i, url: 'https://api.openverse.org/img/' + i + '.jpg', thumbnail: 'https://api.openverse.org/thumb/' + i + '.jpg', creator: 'Archive ' + i, license: 'by', width: 800, height: 600, foreign_landing_url: 'https://example.org/' + i, attribution: '"Old map ' + i + '" by Archive ' + i + ' is licensed under CC BY 2.0.' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result_count: 6, page: 1, results }), headers: CORS });
    }
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: img, headers: CORS });
  });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate((c) => { localStorage.removeItem('le-stock-favs'); localStorage.removeItem('le-stock-recent'); localStorage.setItem('le-stock-sources', JSON.stringify(c.sources || {})); if (c.consent === '') localStorage.removeItem('le-online-libs'); else localStorage.setItem('le-online-libs', JSON.stringify(c.consent || 'allow')); }, cfg);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.waitForTimeout(300);
  return { page, st };
}
/* A photo of this device, kept in the library under a name. */
async function ownPhoto(page, name, color) {
  return page.evaluate(async ([n, col]) => {
    const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300;
    const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 400, 300); x.fillStyle = '#fff'; x.fillRect(60, 60, 200, 150);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const meta = await window.LEStudio.ingest(new File([blob], n, { type: 'image/png' }));
    return meta.id;
  }, [name, color || '#c33']);
}
async function openPhotos(page, h, opts) {
  await h.openPanel(page, 'photos', opts);
  await page.waitForSelector('#sx-panel-body .ph-results [data-group="free"] .ph-cell img', { timeout: 20000 });
}
const freeCount = (page) => page.locator('#sx-panel-body .ph-results [data-group="free"] .ph-item').count();
const imageCount = (page) => page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length);
/* A drag from a panel cell to a point on the page (HTML drag and drop, as the browser fires it). */
function dropAt(page, cellSel, at) {
  return page.evaluate(([sel, p]) => {
    const cell = document.querySelector(sel);
    const dt = new DataTransfer();
    cell.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const stage = document.getElementById('sx-stage');
    ['dragenter', 'dragover', 'drop'].forEach((t) => stage.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, dataTransfer: dt })));
    return dt.types.slice();
  }, [cellSel, at]);
}

const cases = {};

cases['one search at the top, Add photos and the drop zone, chips with pictures, both groups before typing; nothing leaves the device'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h);
  await ownPhoto(page, 'beach-day.png');
  await openPhotos(page, h);
  const r = await page.evaluate(() => {
    const b = document.getElementById('sx-panel-body');
    const sticky = b.querySelector(':scope > .pk-sticky');
    return {
      searches: b.querySelectorAll('input[type=search]').length, inSticky: !!sticky.querySelector('.ph-search input'),
      placeholder: sticky.querySelector('.ph-search input').placeholder,
      add: !!b.querySelector('.ph-drop .ph-add.btn-secondary'), filled: b.querySelectorAll('.btn-primary, .btn-gold').length,
      dropText: (b.querySelector('.ph-drop-t') || {}).textContent || '',
      tabs: b.querySelectorAll('[role=tab]').length,
      groups: [...b.querySelectorAll('.ph-results .ph-group:not([hidden])')].map((g) => g.querySelector('h3').textContent),
      more: [...b.querySelectorAll('.ph-results .pk-more')].map((m) => m.textContent)
    };
  });
  h.assert.equal(r.searches, 1, 'one search box');
  h.assert(r.inSticky && /your photos and free photos/i.test(r.placeholder), 'it searches both: ' + r.placeholder);
  h.assert(r.add && r.filled === 0, 'a grey Add photos button, no filled one');
  h.assert(/drop/i.test(r.dropText), 'the drop zone says so');
  h.assert.equal(r.tabs, 0, 'no tabs to switch');
  h.assert.equal(r.groups.join('|'), 'Your photos|Free photos', 'grouped: ' + r.groups);
  h.assert(r.more.some((m) => /All 48/.test(m)), 'See all on the free photos: ' + r.more);
  await page.waitForSelector('#sx-panel-body .ph-chiprow .pk-chip .ph-chip-pv');
  const chips = await page.$$eval('#sx-panel-body .ph-chiprow .pk-chip', (b) => b.map((x) => x.textContent.trim()));
  h.assert.equal(chips.slice(0, 3).join(), 'Nature,Food,Textures', 'most asked-for collections first: ' + chips);
  h.assert.equal(st.calls.length, 0, 'nothing sent before a typed search');
  h.assert.noErrors(page);
};

cases['typing searches your photos and the free photos in one go; Openverse joins only then; See all drills in with Back'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h);
  await ownPhoto(page, 'coffee-shop-front.png', '#663');
  await ownPhoto(page, 'holiday.png', '#336');
  await openPhotos(page, h);
  await page.fill('#sx-panel-body .ph-search input', 'coffee');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body [data-group="mine"] .ph-item').length === 1, null, { timeout: 10000 });
  h.assert.equal(await page.getAttribute('#sx-panel-body [data-group="mine"] .ph-item', 'data-key').then((k) => /^mine:/.test(k)), true, 'your photo by name');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')].some((n) => /^le:food-/.test(n.dataset.key)));
  /* the online library joins after the pause, under our own photos, in the same group */
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 10000 });
  const keys = await page.$$eval('#sx-panel-body [data-group="free"] .ph-item', (n) => n.map((x) => x.dataset.key));
  h.assert(/^le:/.test(keys[0]) && keys.some((k) => /^openverse:/.test(k)), 'ours first, then Openverse: ' + keys.slice(0, 3));
  h.assert(st.calls.some((c) => c.host === 'api.openverse.org' && c.q === 'coffee'), 'Openverse asked for the typed words');
  /* the credit on hover (author and licence) */
  const ov = '#sx-panel-body .ph-item[data-key^="openverse:"] .ph-cell';
  h.assert(/Archive/.test(await page.getAttribute(ov, 'title')), 'credit in the hover title');
  await page.hover(ov);
  await page.waitForTimeout(250);
  h.assert(await page.evaluate((s) => getComputedStyle(document.querySelector(s).querySelector('.ph-credit')).opacity === '1', ov), 'credit line shows on hover');
  /* See all: a page with Back and its own search, already holding the words */
  await page.click('#sx-panel-body [data-group="free"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .lsg-tile', { timeout: 15000 });
  h.assert(await page.isVisible('#sx-panel-head .pk-back'), 'Back on the page');
  h.assert.equal(await page.inputValue('#sx-panel-body .pk-page.is-top .pk-search input'), 'coffee', 'the page keeps the search');
  await page.click('#sx-panel-head .pk-back');
  await page.waitForSelector('#sx-panel-body .pk-page', { state: 'detached' });
  h.assert.equal(await page.inputValue('#sx-panel-body .ph-search input'), 'coffee', 'back where it was');
  /* a chip narrows to one collection, with a line that says so */
  await page.fill('#sx-panel-body .ph-search input', '');
  await page.locator('#sx-panel-body .ph-chiprow .pk-chip', { hasText: 'Textures' }).click();
  await page.waitForFunction(() => { const k = [...document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')].map((n) => n.dataset.key); return k.length > 0 && k.every((x) => /^le:texture-/.test(x)); });
  h.assert(/Textures/.test(await page.textContent('#sx-panel-body [data-group="free"] .pk-sec-d')), 'the collection is named');
  h.assert.noErrors(page);
};

cases['a slow Openverse never holds back Pixabay: each library shows as soon as it answers'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { slowOpenverse: 7000 });
  await openPhotos(page, h);
  await page.evaluate(() => LE.stock.setKeys({ pixabay: 'PIXKEY-test-1234' }));
  const t0 = Date.now();
  await page.fill('#sx-panel-body .ph-search input', 'coffee');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 5000 });
  h.assert(Date.now() - t0 < 5000, 'Pixabay shows within seconds');
  h.assert.equal(await page.locator('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]').count(), 0, 'Openverse still answering');
  h.assert(/Openverse/.test(await page.textContent('#sx-panel-body .ph-online')) && !/Pixabay/.test(await page.textContent('#sx-panel-body .ph-online')), 'the line names only the library still searching');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 15000 });
  h.assert.equal(await page.locator('#sx-panel-body .ph-online').count(), 0, 'the line goes when every library answered');
  /* See all: the gallery shows Pixabay while Openverse is still answering, too. */
  await page.fill('#sx-panel-body .ph-search input', 'tea');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="pixabay:"]', { timeout: 5000 });
  await page.click('#sx-panel-body [data-group="free"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .lsg-tile', { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['one click adds; with a frame selected it fills the frame; Use as background from the menu; each one undo step'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await openPhotos(page, h);
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body [data-group="free"] .ph-cell >> nth=0');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  const added = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; return { sel: c.scene.selection()[0] === l.id, src: (c.mem[l.src].meta.source || {}).provider }; });
  h.assert(added.sel && added.src === 'justedit', 'added, selected, with its source: ' + JSON.stringify(added));
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n, n0);
  /* a frame (a masked photo) selected: the click fills it instead of adding */
  const frame = await page.evaluate(() => {
    const c = window.LEStudio, src = c.scene.layers().find((l) => l.type === 'image').src;
    const l = c.scene.add({ type: 'image', src, x: 100, y: 100, w: 300, h: 300, mask: 'ellipse', name: 'Frame' });
    const id = (l && l.id) || c.scene.layers().slice(-1)[0].id;
    c.scene.select([id]);
    return { id, src };
  });
  await page.waitForTimeout(300);
  await openPhotos(page, h);
  const n1 = await imageCount(page);
  await page.click('#sx-panel-body [data-group="free"] .ph-cell >> nth=1');
  await page.waitForFunction((f) => { const l = window.LEStudio.scene.layer(f.id); return l && l.src !== f.src; }, frame, { timeout: 10000 });
  const filled = await page.evaluate((id) => window.LEStudio.scene.layer(id), frame.id);
  h.assert.equal(await imageCount(page), n1, 'no new layer');
  h.assert(filled.mask === 'ellipse' && filled.w === 300, 'the frame keeps its shape and size');
  /* the ⋯ menu: Use as background */
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.hover('#sx-panel-body [data-group="free"] .ph-item >> nth=2');
  await page.click('#sx-panel-body [data-group="free"] .ph-item >> nth=2 >> .ph-more');
  await page.waitForSelector('.pk-pop.is-on .pk-menu-row');
  h.assert(/JustEdit collection/.test(await page.textContent('.pk-pop .ph-menu-credit')), 'the menu carries the credit');
  await page.locator('.pk-pop .pk-menu-row', { hasText: 'Use as background' }).click();
  await page.waitForFunction(() => { const bg = window.LEStudio.doc().background; return bg && bg.type === 'image'; }, null, { timeout: 10000 });
  h.assert.noErrors(page);
};

cases['after adding, the toast and the ⋯ menu\'s Add and edit open Edit photo on the new photo; your own photos too'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  const mine = await ownPhoto(page, 'my-cat.png', '#933');
  await openPhotos(page, h);
  /* One click adds and keeps Photos open; the toast is the one tap to every photo tool. */
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body [data-group="free"] .ph-cell >> nth=0');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'uploads', 'Photos stays open for the next photo');
  await page.waitForSelector('#sx-toast .sx-toast-act');
  h.assert.equal((await page.textContent('#sx-toast .sx-toast-act')).trim(), 'Edit photo');
  await page.click('#sx-toast .sx-toast-act');
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  /* The ⋯ menu: Add and edit, in one step. */
  await openPhotos(page, h);
  const n1 = await imageCount(page);
  await page.hover('#sx-panel-body [data-group="free"] .ph-item >> nth=1');
  await page.click('#sx-panel-body [data-group="free"] .ph-item >> nth=1 >> .ph-more');
  await page.waitForSelector('.pk-pop.is-on .pk-menu-row');
  await page.locator('.pk-pop .pk-menu-row', { hasText: 'Add and edit' }).click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n1, { timeout: 10000 });
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  let s = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; return { sel: c.scene.selection()[0] === l.id, src: (c.S.project.assets[l.src].source || {}).provider }; });
  h.assert(s.sel && s.src === 'justedit', 'the new photo, with its source, in Edit photo: ' + JSON.stringify(s));
  /* A photo of your own: the same. */
  await openPhotos(page, h);
  const n2 = await imageCount(page);
  const cell = '#sx-panel-body .ph-item[data-key="mine:' + mine + '"]';
  await page.waitForSelector(cell);
  await page.hover(cell);
  await page.click(cell + ' .ph-more');
  await page.waitForSelector('.pk-pop.is-on .pk-menu-row');
  await page.locator('.pk-pop .pk-menu-row', { hasText: 'Add and edit' }).click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n2, { timeout: 10000 });
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  s = await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().slice(-1)[0]; return { sel: c.scene.selection()[0] === l.id, panel: c.S.panel }; });
  h.assert(s.sel && /^(photo|edit)$/.test(s.panel), 'your photo in Edit photo: ' + JSON.stringify(s));
  h.assert.noErrors(page);
};

cases['drag onto the page places the photo where it is released; drag onto a frame fills it; your own photos too'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  const mine = await ownPhoto(page, 'my-dog.png', '#393');
  await openPhotos(page, h);
  const n0 = await imageCount(page);
  const types = await dropAt(page, '#sx-panel-body [data-group="free"] .ph-cell', await page.evaluate(() => { const r = document.getElementById('sx-scene').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.3 }; }));
  h.assert(types.includes('text/x-le-el'), 'the cell drags as a studio element: ' + types);
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  const placed = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().slice(-1)[0], d = c.doc(); return { cx: (l.x + l.w / 2) / d.width, cy: (l.y + l.h / 2) / d.height }; });
  h.assert(Math.abs(placed.cx - 0.3) < 0.08 && Math.abs(placed.cy - 0.3) < 0.08, 'placed where it was dropped: ' + JSON.stringify(placed));
  /* onto a frame */
  const frame = await page.evaluate(() => {
    const c = window.LEStudio, d = c.doc(), src = c.scene.layers().find((l) => l.type === 'image').src;
    const l = c.scene.add({ type: 'image', src, x: d.width * 0.55, y: d.height * 0.55, w: d.width * 0.3, h: d.width * 0.3, mask: 'heart', name: 'Frame' });
    return { id: (l && l.id) || c.scene.layers().slice(-1)[0].id, src };
  });
  await page.evaluate(() => window.LEStudio.scene.select([]));
  const at = await h.centerOf(page, frame.id);
  const n1 = await imageCount(page);
  await dropAt(page, '#sx-panel-body [data-group="mine"] .ph-cell', at);
  await page.waitForFunction((f) => window.LEStudio.scene.layer(f.id).src !== f.src, frame, { timeout: 10000 });
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).src, frame.id), mine, 'your photo fills the frame');
  h.assert.equal(await imageCount(page), n1, 'no extra layer');
  h.assert.noErrors(page);
};

cases['Elements: a Photos tile with the same search, a row of photos on the home, photos in the Elements search'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .ph-shelf .ph-shelf-all', { timeout: 20000 });
  await page.waitForSelector('#sx-panel-body .ph-shelf .ph-item .ph-cell img', { timeout: 20000 });
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body .ph-shelf .ph-cell >> nth=0');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  /* the home row's See all opens Photos inside Elements, with its search */
  await h.openPanel(page, 'elements');
  await page.click('#sx-panel-body .ph-shelf .ph-shelf-all');
  await page.waitForSelector('#sx-panel-body .el-view .ph-results [data-group="free"] .ph-cell img', { timeout: 20000 });
  h.assert(await page.isVisible('#sx-panel-body .el-view .ph-drop .ph-add'), 'Add photos is there too');
  await page.fill('#sx-panel-body .pk-page.is-top .el-head input[type=search]', 'marble');
  await page.waitForFunction(() => { const k = [...document.querySelectorAll('#sx-panel-body .el-view [data-group="free"] .ph-item')].map((n) => n.dataset.key); return k.length > 0 && k.every((x) => /^le:texture-/.test(x)); }, null, { timeout: 10000 });
  /* the Elements home search has a Photos group */
  await page.click('#sx-panel-head .pk-back');
  await page.waitForSelector('#sx-panel-body .el-cat');
  await page.fill('#sx-panel-body .el-head input[type=search]', 'fern');
  await page.waitForSelector('#sx-panel-body .el-group[data-group="photos"]:not([hidden]) .el-item img', { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['deep link to free photos opens the gallery page, Back returns to the panel'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { sources: { openverse: false } });
  await h.openPanel(page, 'photos', { tab: 'free' });
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .lsg.is-inline .lsg-tile', { timeout: 20000 });
  await page.click('#sx-panel-head .pk-back');
  await page.waitForSelector('#sx-panel-body .ph-results [data-group="free"] .ph-cell');
  h.assert.noErrors(page);
};

const consentOf = (page) => page.evaluate(() => localStorage.getItem('le-online-libs'));
const searchCalls = (st) => st.calls.filter((c) => /\/v1\/images\/$|\/api\/$/.test(c.path) || c.host === 'api.iconify.design');

cases['online libraries are asked once (the first step of the setup): a typed search offers Set up, nothing goes before Continue, Not now is remembered everywhere, Settings changes it'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { consent: '' });
  await openPhotos(page, h);
  await page.fill('#sx-panel-body .ph-search input', 'coffee');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .lsg-setup-line', { timeout: 10000 });
  await page.waitForTimeout(800);
  h.assert.equal(searchCalls(st).length, 0, 'nothing sent before an answer');
  await page.click('#sx-panel-body .lsg-setup-line button');
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 10000 });
  const text = await page.textContent('.pls-ov');
  h.assert(/Only the words you search for are sent/.test(text) && /Openverse/.test(text) && /Nothing else leaves this device/.test(text), 'says what is sent and to whom: ' + text.slice(0, 200));
  h.assert(await page.locator('.pls-ov button', { hasText: 'Continue' }).count() === 1 && await page.locator('.pls-ov button', { hasText: 'Not now' }).count() === 1, 'Continue and Not now');
  await page.click('.pls-ov button:has-text("Not now")');
  h.assert.equal(await consentOf(page), '"deny"', 'remembered on this device');
  await page.fill('#sx-panel-body .ph-search input', 'marble');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')].some((n) => /^le:texture-/.test(n.dataset.key)));
  await page.waitForTimeout(800);
  h.assert.equal(await page.locator('#sx-panel-body .lsg-setup-line, .pls-ov').count(), 0, 'not asked again');
  /* Elements › Photos and the large gallery follow the same answer */
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'photos', q: 'fern' }));
  await page.waitForSelector('#sx-panel-body .el-view [data-group="free"] .ph-cell', { timeout: 15000 });
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.fill('.lsg-bigsearch input', 'dog');
  await page.waitForSelector('.lsg-ov .lsg-libs-off', { timeout: 10000 });
  h.assert.equal(await page.locator('.lsg-setup-line, .pls-ov').count(), 0, 'not asked anywhere once answered');
  await page.waitForTimeout(800);
  h.assert.equal(searchCalls(st).length, 0, 'still nothing sent');
  await page.evaluate(() => LEStudioStock.close());
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  /* Settings: On */
  await h.openPanel(page, 'settings');
  await page.waitForSelector('#sx-panel-body .sx-online-libs');
  await page.locator('#sx-panel-body .sx-online-libs button', { hasText: 'On' }).first().click();
  h.assert.equal(await consentOf(page), '"allow"', 'turned on in Settings');
  await openPhotos(page, h);
  await page.fill('#sx-panel-body .ph-search input', 'cookies');
  await page.waitForFunction(() => document.querySelector('#sx-panel-body .ph-search input').value === 'cookies');
  await page.waitForTimeout(1200);
  h.assert(searchCalls(st).some((c) => c.host === 'api.openverse.org' && c.q === 'cookies'), 'now the typed search goes to Openverse');
  h.assert.noErrors(page);
};

cases['Continue in the setup searches at once and is never asked again'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { consent: '' });
  await openPhotos(page, h);
  await page.fill('#sx-panel-body .ph-search input', 'coffee');
  await page.click('#sx-panel-body .lsg-setup-line button');
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 10000 });
  await page.click('.pls-ov .pls-switchrow');   /* Openverse starts off: turn it on */
  await page.click('.pls-ov .pls-continue');
  await page.click('.pls-ov .pls-close');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 10000 });
  h.assert.equal(await consentOf(page), '"allow"', 'remembered');
  await page.fill('#sx-panel-body .ph-search input', 'tea');
  await page.waitForTimeout(1000);
  h.assert.equal(await page.locator('.lsg-setup-line, .pls-ov').count(), 0, 'not asked again');
  h.assert(searchCalls(st).some((c) => c.q === 'tea'), 'searches go out');
  h.assert.noErrors(page);
};

cases['vectors: Illustrations search adds Free vectors online after ours (Openverse SVG CC0/PDM, Pixabay vectors with a key); click adds with credit; Elements search group'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', {});
  await h.need(page, ['stock']);
  await page.evaluate(() => LE.stock.setKeys({ pixabay: 'PIXKEY-test-1234' }));
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'illustrations' }));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .el-search input', { timeout: 25000 });
  await page.fill('#sx-panel-body .pk-page.is-top .el-search input', 'party');
  await page.waitForSelector('#sx-panel-body .il-online [data-group="vectors"] .ph-item', { timeout: 20000 });
  const order = await page.evaluate(() => { const w = document.querySelector('#sx-panel-body .pk-page.is-top .el-view'); const kids = [...w.children]; return kids.indexOf(w.querySelector('.il-online')) > kids.indexOf(w.querySelector('.el-igrid')); });
  h.assert(order, 'after the bundled illustrations');
  const ov = searchCalls(st).find((c) => c.host === 'api.openverse.org' && c.q === 'party');
  const px = searchCalls(st).find((c) => c.host === 'pixabay.com' && c.q === 'party');
  h.assert(ov && ov.ext === 'svg' && ov.license === 'cc0,pdm', 'Openverse: SVG, CC0 and public domain only: ' + JSON.stringify(ov));
  h.assert(px && px.type === 'vector', 'Pixabay: vector search: ' + JSON.stringify(px));
  const keys = await page.$$eval('#sx-panel-body .il-online .ph-item', (n) => n.map((x) => x.dataset.key));
  h.assert(keys.some((k) => /^openverse:/.test(k)) && keys.some((k) => /^pixabay:/.test(k)), 'both libraries: ' + keys);
  h.assert(/Pixabay/.test(await page.getAttribute('#sx-panel-body .il-online .ph-item[data-key^="pixabay:"] .ph-cell', 'title')), 'credit on hover');
  const ovSrc = await page.$$eval('#sx-panel-body .il-online .ph-item[data-key^="openverse:"] img', (n) => n.map((x) => x.getAttribute('src') || x.dataset.src || ''));
  h.assert(ovSrc.length && ovSrc.every((u) => !u || /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/a\/a\d\/Map_\d\.svg\/250px-Map_\d\.svg\.png$/.test(u) || /^blob:/.test(u)), 'SVG thumbnails come from Wikimedia, never the Openverse thumb that fails for SVG: ' + ovSrc.slice(0, 2));
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body .il-online .ph-item[data-key^="pixabay:"] .ph-cell');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 15000 });
  const src = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().slice(-1)[0]; return (c.mem[l.src].meta.source || {}); });
  h.assert(src.provider === 'pixabay' && /Pixabay/.test(src.license), 'the credit travels with it: ' + JSON.stringify(src));
  /* the Elements home search: a group of its own, no tile */
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'all' }));
  await page.waitForSelector('#sx-panel-body .el-cat');
  h.assert.equal(await page.locator('#sx-panel-body .el-cat[data-cat="vectors"]').count(), 0, 'no tile for it');
  await page.fill('#sx-panel-body .el-head input[type=search]', 'party');
  await page.waitForSelector('#sx-panel-body .el-group[data-group="vectors"]:not([hidden]) .el-item', { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['vectors before an answer: the same Set up line, saying vectors; nothing sent'] = async ({ browser, base, h }) => {
  const { page, st } = await setup(browser, base, h, 'desktop', { consent: '' });
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'illustrations' }));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .el-search input', { timeout: 25000 });
  await page.fill('#sx-panel-body .pk-page.is-top .el-search input', 'party');
  await page.waitForSelector('#sx-panel-body .il-online .lsg-setup-line', { timeout: 20000 });
  h.assert(/free vectors/.test(await page.textContent('#sx-panel-body .il-online .lsg-setup-line')), 'it says vectors');
  await page.waitForTimeout(600);
  h.assert.equal(searchCalls(st).length, 0, 'nothing sent');
  /* the Elements home search never asks and sends nothing */
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'all' }));
  await page.fill('#sx-panel-body .el-head input[type=search]', 'party');
  await page.waitForTimeout(1500);
  h.assert.equal(await page.locator('#sx-panel-body .lsg-setup-line, .pls-ov').count(), 0, 'nothing asked in the Elements search');
  h.assert.equal(searchCalls(st).length, 0, 'still nothing sent');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  cases['phone ' + vp + ': no sideways scroll, 44 px targets, the menu reachable without hover'] = async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h, vp, { sources: { openverse: false } });
    await ownPhoto(page, 'trip.png');
    await openPhotos(page, h);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    const wide = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body *')].filter((n) => !n.closest('.pk-chips') && n.getBoundingClientRect().right > window.innerWidth + 1).map((n) => n.className).slice(0, 3));
    h.assert.equal(wide.length, 0, 'nothing past the edge: ' + wide);
    const t = await page.evaluate(() => {
      const r = (s) => { const n = document.querySelector(s); const b = n.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), getComputedStyle(n).opacity]; };
      return { add: r('#sx-panel-body .ph-add'), more: r('#sx-panel-body [data-group="free"] .ph-more'), chip: r('#sx-panel-body .ph-chiprow .pk-chip') };
    });
    h.assert(t.add[1] >= 44 && t.more[0] >= 44 && t.more[1] >= 44 && t.more[2] === '1', '44 px targets, ⋯ visible: ' + JSON.stringify(t));
    await page.click('#sx-panel-body [data-group="free"] .ph-more >> nth=0');
    await page.waitForSelector('.pk-pop.is-on .pk-menu-row');
    h.assert(await page.evaluate(() => { const r = document.querySelector('.pk-pop').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }), 'the menu fits');
    await page.keyboard.press('Escape');
    await page.click('#sx-panel-body [data-group="free"] .pk-more');
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .lsg-tile', { timeout: 15000 });
    h.assert(await h.noOverflow(page), 'See all page: no sideways scroll');
    h.assert.noErrors(page);
  };
});

module.exports = cases;
