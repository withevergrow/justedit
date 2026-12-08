/* JustEdit's own stock library: resolver for the generated photos in assets/photos/stock/.
   Manifest: assets/data/stock-local.json { version, images: [{ id, cat, file, thumb, w, h, alt, tags }] }.

   LE.stockLocal.load()            -> Promise<manifest> (never rejects; an empty manifest when the file is missing)
   LE.stockLocal.pick(cat, n)      -> image: the n-th image (0-based, wraps around, negative counts from the end)
                                      of a category, as { id, cat, file, thumb, w, h, alt, tags, url, thumbUrl }.
                                      Before load() has finished, or when the category is missing, it falls back to
                                      the bundled collage pool (assets/photos/collage/*.jpg, fallback: true).
   LE.stockLocal.resolve(src)      -> URL string for "stock:<cat>", "stock:<cat>#<n>" or "stock:<cat>.<n>";
                                      any other src is returned unchanged.
   LE.stockLocal.resolveAsync(src) -> Promise<URL string>, the same after load().
   LE.stockLocal.reload()          -> Promise<manifest>, fetched past any cached copy (once per page).
   LE.stockLocal.list(cat)         -> images of one category (or all), categories() -> slugs, ready() -> loaded?
   URLs are relative to the page's data-root, like every other asset path in the app. No outside requests. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.stockLocal) return;

  var MANIFEST = 'assets/data/stock-local.json';
  var CATS = ['portrait-business', 'portrait-lifestyle', 'product-beauty', 'product-tech', 'product-luxury', 'fashion',
    'food', 'drinks-coffee', 'interiors', 'architecture', 'real-estate', 'travel-landscape', 'nature-botanical',
    'wellness-fitness', 'events-celebration', 'wedding', 'kids-family', 'education', 'business-office',
    'abstract-gradient', 'texture-paper-marble', 'luxury-backdrop', 'seasonal-holiday', 'automotive', 'pets'];

  /* Fallback: the collage sample pool that ships with the app (ids from assets/data/collages/photos.json). */
  var POOL_SIZE = {
    'arch-01': [480, 640], 'arch-02': [480, 640], 'arch-03': [422, 640], 'arch-04': [639, 288],
    'books-01': [640, 480], 'books-02': [640, 480], 'books-03': [640, 480], 'books-04': [640, 427],
    'garden-01': [639, 276], 'garden-02': [640, 427], 'garden-03': [433, 640], 'garden-04': [640, 396],
    'garden-05': [640, 428], 'garden-06': [640, 427], 'nature-01': [640, 360], 'nature-02': [640, 360],
    'paper-01': [454, 640], 'paper-02': [476, 640], 'people-01': [640, 415], 'people-02': [639, 414],
    'people-03': [423, 640], 'people-04': [409, 639], 'people-05': [640, 640], 'people-06': [640, 590],
    'people-07': [960, 640], 'people-08': [960, 640], 'screen-01': [1280, 800], 'sky-01': [640, 427], 'sky-02': [640, 427],
    'sky-03': [640, 430], 'sky-04': [427, 639], 'soft-01': [640, 398], 'soft-02': [639, 457], 'still-01': [640, 427],
    'still-02': [640, 427], 'still-03': [640, 606], 'still-04': [531, 639], 'street-01': [444, 640],
    'street-02': [639, 422], 'street-03': [640, 427], 'street-04': [640, 427], 'travel-01': [524, 408],
    'travel-02': [640, 456], 'travel-03': [640, 427], 'travel-04': [500, 375], 'travel-05': [453, 640],
    'travel-06': [640, 356], 'travel-07': [640, 425], 'travel-08': [640, 427]
  };
  function seq(p, a, b) { var o = []; for (var i = a; i <= b; i++) o.push(p + '-0' + i); return o; }
  var PEOPLE = seq('people', 1, 8), STILL = seq('still', 1, 4), TRAVEL = seq('travel', 1, 8), ARCH = seq('arch', 1, 4);
  var GARDEN = seq('garden', 1, 6), SKY = seq('sky', 1, 4), SOFT = seq('soft', 1, 2), PAPER = seq('paper', 1, 2);
  var BOOKS = seq('books', 1, 4), STREET = seq('street', 1, 4), NATURE = seq('nature', 1, 2);
  var POOL = {
    'portrait-business': PEOPLE, 'portrait-lifestyle': PEOPLE.slice(4).concat(PEOPLE.slice(0, 4)),
    'product-beauty': STILL.concat(SOFT), 'product-tech': ['screen-01'].concat(STILL), 'product-luxury': STILL.concat(SOFT),
    fashion: STREET.concat(PEOPLE), food: STILL, 'drinks-coffee': ['still-01', 'still-02'], interiors: BOOKS.concat(STILL),
    architecture: ARCH, 'real-estate': ['garden-05', 'garden-06'].concat(ARCH), 'travel-landscape': TRAVEL,
    'nature-botanical': GARDEN.concat(NATURE), 'wellness-fitness': NATURE.concat(PEOPLE),
    'events-celebration': PEOPLE.slice(4).concat(SOFT), wedding: SOFT.concat(GARDEN), 'kids-family': PEOPLE.slice(4),
    education: BOOKS, 'business-office': ['screen-01'].concat(BOOKS, PEOPLE.slice(0, 4)), 'abstract-gradient': SKY.concat(SOFT),
    'texture-paper-marble': PAPER, 'luxury-backdrop': SOFT.concat(PAPER, STILL), 'seasonal-holiday': GARDEN.concat(SOFT),
    automotive: STREET, pets: NATURE.concat(GARDEN)
  };
  var ALL_POOL = Object.keys(POOL_SIZE);

  var manifest = null;
  var flight = null;
  var byCat = {};

  function root() {
    var d = global.document;
    var r = (d && d.documentElement && d.documentElement.getAttribute('data-root')) || '';
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    return r;
  }
  function index(m) {
    byCat = {};
    (m.images || []).forEach(function (im) {
      if (!im || typeof im.cat !== 'string' || typeof im.file !== 'string') return;
      (byCat[im.cat] = byCat[im.cat] || []).push(im);
    });
  }
  function clean(m) {
    var ok = m && typeof m === 'object' && Array.isArray(m.images);
    return ok ? m : { version: 1, images: [] };
  }

  /* reload(): the manifest again from the network (an installed app may hold an older copy that names photos a later
     release removed or renumbered). Offline it keeps the copy it has. */
  var reloaded = null;
  function reload() {
    if (reloaded) return reloaded;
    if (typeof global.fetch !== 'function') return load();
    reloaded = global.fetch(root() + MANIFEST + '?fresh=' + Date.now(), { cache: 'reload' }).then(function (r) {
      if (!r.ok) throw new Error('stock library missing');
      return r.json();
    }).then(function (m) {
      m = clean(m);
      if (m.images.length) { manifest = m; index(manifest); }
      return load();
    }, function () { return load(); });
    return reloaded;
  }

  function load() {
    if (manifest) return Promise.resolve(manifest);
    if (flight) return flight;
    if (typeof global.fetch !== 'function') { manifest = { version: 1, images: [], missing: true }; return Promise.resolve(manifest); }
    flight = global.fetch(root() + MANIFEST).then(function (r) {
      if (!r.ok) throw new Error('stock library missing');
      return r.json();
    }).then(function (m) {
      manifest = clean(m);
      index(manifest);
      flight = null;
      return manifest;
    }, function () {
      manifest = { version: 1, images: [], missing: true };
      index(manifest);
      flight = null;
      return manifest;
    });
    return flight;
  }

  function wrap(n, len) {
    n = Math.floor(Number(n) || 0);
    return ((n % len) + len) % len;
  }
  function withUrls(im) {
    var o = {};
    for (var k in im) if (Object.prototype.hasOwnProperty.call(im, k)) o[k] = im[k];
    o.tags = (im.tags || []).slice();
    o.url = root() + im.file;
    o.thumbUrl = root() + (im.thumb || im.file);
    return o;
  }
  function poolImage(cat, n) {
    var ids = POOL[cat] || ALL_POOL;
    var id = ids[wrap(n, ids.length)];
    var size = POOL_SIZE[id] || [0, 0];
    var file = 'assets/photos/collage/' + id + '.jpg';
    return withUrls({ id: 'pool-' + id, cat: cat, file: file, thumb: file, w: size[0], h: size[1], alt: '', tags: [], fallback: true });
  }

  function pick(cat, n) {
    cat = String(cat || '');
    var list = byCat[cat];
    if (!list || !list.length) return poolImage(cat, n);
    return withUrls(list[wrap(n, list.length)]);
  }

  /* "stock:<cat>#<n>" is the contract; "stock:<cat>.<n>" is accepted too (shipped maker samples use it). */
  var REF = /^stock:([a-z0-9-]{1,48})(?:[#.](-?\d{1,6}))?$/;
  function parse(src) {
    var m = REF.exec(String(src == null ? '' : src).trim());
    return m ? { cat: m[1], n: m[2] ? parseInt(m[2], 10) : 0 } : null;
  }
  function resolve(src) {
    var ref = parse(src);
    return ref ? pick(ref.cat, ref.n).url : src;
  }
  function resolveAsync(src) {
    if (!parse(src)) return Promise.resolve(src);
    return load().then(function () { return resolve(src); });
  }
  function list(cat) {
    if (cat == null) return (manifest && manifest.images || []).map(withUrls);
    return (byCat[String(cat)] || []).map(withUrls);
  }

  LE.stockLocal = {
    load: load,
    reload: reload,
    pick: pick,
    resolve: resolve,
    resolveAsync: resolveAsync,
    parse: parse,
    list: list,
    categories: function () { return CATS.slice(); },
    ready: function () { return !!manifest; }
  };
})(typeof window !== 'undefined' ? window : this);
