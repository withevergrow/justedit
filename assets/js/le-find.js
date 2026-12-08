/* Forgiving app search for the header search and the drawer's Apps list (assets/js/app.js loads it on first use).
   Data: assets/data/apps.json (scripts/build-apps.js): every app in its category, the hubs, and a table of everyday words.
   A query is read as a few "concepts": a phrase from the word table ("cut out", "make smaller") stands for every phrase in its
   group, other words stand for themselves. An app matches when every concept matches one of its words, allowing plurals,
   British or American spelling, a word still being typed, and a typo or two. No network beyond the one data file.
   window.LEFind = { load(base), index(data), search(index, query, opts) }; in Node, module.exports is the same object. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LEFind = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STOP = ' a an the to my me i of for in on at by with and or from into is it its this that these those please online free app apps tool tools how do does can could want need make makes making create get some your you use using way best easy quick quickly simple new file files online ';
  var SAME = {};

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b(\d+)\s+(kb|mb)\b/g, '$1$2').trim();
  }
  function stem(w) {
    if (SAME[w]) return SAME[w];
    var n = w.length;
    if (n > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (n > 4 && /(ss|sh|ch|x)es$/.test(w)) w = w.slice(0, -2);
    else if (n > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
    else if (n > 6 && /ing$/.test(w)) w = w.slice(0, -3);
    return SAME[w] || w;
  }
  function words(s) { var t = norm(s); return t ? t.split(' ').map(stem) : []; }

  /* Edit distance with adjacent swaps, stopping once it passes max. */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev2 = null, prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var low = i;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v;
        if (v < low) low = v;
      }
      if (low > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  /* How well a typed word q fits a word w of an app: 1 the same, .8 the start of it (still typing), .6 a typo away. */
  function fit(q, w) {
    if (q === w) return 1;
    if (q.length >= 3 && w.length > q.length && w.indexOf(q) === 0) return 0.8;
    if (/\d/.test(q) || /\d/.test(w)) return 0;
    if (q.length >= 4 && w.length >= 4) {
      var max = q.length >= 8 ? 2 : 1;
      if (q[0] !== w[0] && max === 1) return 0;   /* a single slip rarely hits the first letter */
      if (dist(q, w, max) <= max) return 0.6;
      /* a typo inside a word still being typed: "backgrou" for "background" */
      if (q.length >= 5 && w.length > q.length && dist(q, w.slice(0, q.length), 1) <= 1) return 0.5;
    }
    return 0;
  }

  /* ---------- Index ---------- */
  function entry(t, kind, cat) {
    var e = { name: t[0], href: t[1], desc: t[2] || '', kind: kind, pic: t[4] || '', cat: cat ? cat.id : '', catName: cat ? cat.name : (t[5] || '') };
    e.nameW = words(t[0]);
    e.otherW = words([t[2], t[3], t[1].replace(/[?=&/_-]+/g, ' '), cat ? cat.name : (t[5] || '')].join(' '));
    return e;
  }
  function index(data) {
    SAME = (data && data.same) || {};
    var list = [], cats = [];
    (data.solo || []).forEach(function (t) { list.push(entry(t, 'studio')); });
    (data.cats || []).forEach(function (c) {
      var ce = entry([c.name, c.href || '', c.desc, c.k], 'cat');
      ce.cat = c.id; ce.count = c.items.length; ce.icon = c.icon; ce.items = [];
      cats.push(ce);
      c.items.forEach(function (t) { var e = entry(t, 'app', c); ce.items.push(e); list.push(e); });
    });
    (data.hubs || []).forEach(function (t) { list.push(entry(t, 'hub')); });
    (data.guides || []).forEach(function (t) { list.push(entry(t, 'guide')); });
    /* The word table: each phrase as stemmed words, and the groups each phrase belongs to. */
    var groups = (data.words || []).map(function (g) { return g.map(words).filter(function (p) { return p.length; }); });
    var phrases = [];
    groups.forEach(function (g, gi) { g.forEach(function (p) { phrases.push({ w: p, g: gi }); }); });
    phrases.sort(function (a, b) { return b.w.length - a.w.length; });
    var vocab = {};
    list.concat(cats).forEach(function (e) { e.nameW.concat(e.otherW).forEach(function (w) { vocab[w] = 1; }); });
    var prefer = {};
    Object.keys(data.prefer || {}).forEach(function (k) { prefer[words(k).join(' ')] = data.prefer[k]; });
    var fold = (data && data.fold) || {}, byHref = {};
    list.forEach(function (e) { byHref[e.href] = e; });
    /* The sizes a main tool also comes in ("50 KB", "1 MB"), smallest first. */
    var sizes = {};
    Object.keys(fold).forEach(function (h) {
      var m = /-to-(\d+)(kb|mb)\/$/.exec(h), p = byHref[fold[h]];
      if (m && p) (sizes[fold[h]] = sizes[fold[h]] || []).push({ n: +m[1] * (m[2] === 'mb' ? 1000 : 1), t: m[1] + ' ' + m[2].toUpperCase() });
    });
    Object.keys(sizes).forEach(function (h) { byHref[h].variants = sizes[h].sort(function (a, b) { return a.n - b.n; }).map(function (z) { return z.t; }); });
    return { fold: fold, byHref: byHref, list: list, cats: cats, groups: groups, phrases: phrases, prefer: prefer, vocab: Object.keys(vocab), fits: {}, total: list.length };
  }

  /* Every word of the index that q fits, with how well: { word: score }. Cached per word. */
  function fitsOf(ix, q) {
    if (ix.fits[q]) return ix.fits[q];
    var m = {};
    for (var i = 0; i < ix.vocab.length; i++) { var f = fit(q, ix.vocab[i]); if (f) m[ix.vocab[i]] = f; }
    ix.fits[q] = m;
    return m;
  }
  /* 3 the same word, 2 the start of it (still typing), 1 a typo away, 0 different. */
  function closeness(a, b) {
    if (a === b) return 3;
    if (a.length >= 4 && b.length > a.length && b.indexOf(a) === 0) return 2;
    return same(a, b) ? 1 : 0;
  }
  function same(a, b) { return a === b || (a.length >= 5 && b.length >= 5 && a[0] === b[0] && dist(a, b, 1) <= 1); }

  /* The query as concepts: each a list of alternatives, each alternative a list of words (all must match). */
  function concepts(ix, q) {
    var w = words(q), out = [], i = 0;
    while (i < w.length) {
      var hit = null, hitQ = 0;
      /* The best phrase here: spelled right beats a word still being typed beats a typo ("compres" is compress, not compare). */
      for (var p = 0; p < ix.phrases.length; p++) {
        var ph = ix.phrases[p].w;
        if (i + ph.length > w.length || (ph.length === 1 && STOP.indexOf(' ' + ph[0] + ' ') >= 0)) continue;
        var q = 3;
        for (var k = 0; k < ph.length && q; k++) q = Math.min(q, closeness(w[i + k], ph[k]));
        if (q > hitQ || (q === hitQ && q && hit && ph.length > hit.length)) { hit = ph; hitQ = q; }
      }
      if (hit) {
        var own = w.slice(i, i + hit.length), alts = [{ w: own, k: 1 }], seen = {};
        seen[own.join(' ')] = 1;
        ix.phrases.forEach(function (x) {
          if (x.w.join(' ') !== hit.join(' ')) return;
          ix.groups[x.g].forEach(function (alt) { var key = alt.join(' '); if (!seen[key]) { seen[key] = 1; alts.push({ w: alt, k: 0.85 }); } });
        });
        var pref = [];
        alts.forEach(function (a) { (ix.prefer[a.w.join(' ')] || []).forEach(function (h) { if (pref.indexOf(h) < 0) pref.push(h); }); });
        if (pref.length) alts.prefer = pref;
        out.push(alts);
        i += hit.length;
      } else {
        if (STOP.indexOf(' ' + w[i] + ' ') < 0) { var one = [{ w: [w[i]], k: 1 }]; if (ix.prefer[w[i]]) one.prefer = ix.prefer[w[i]]; out.push(one); }
        i++;
      }
    }
    /* A query of only small words ("how to"): search for them as typed. */
    if (!out.length && w.length) out = w.map(function (x) { return [{ w: [x], k: 1 }]; });
    return out;
  }

  function wordScore(ix, q, e) {
    var m = fitsOf(ix, q), best = 0, i, f;
    for (i = 0; i < e.nameW.length; i++) { f = m[e.nameW[i]]; if (f && f * 3 > best) best = f * 3; }
    if (best >= 3) return best;
    for (i = 0; i < e.otherW.length; i++) { f = m[e.otherW[i]]; if (f && f * 1.5 > best) best = f * 1.5; }
    return best;
  }
  function conceptScore(ix, c, e) {
    var best = 0;
    for (var a = 0; a < c.length; a++) {
      var alt = c[a], sum = 0, ok = true;
      for (var j = 0; j < alt.w.length && ok; j++) { var s = wordScore(ix, alt.w[j], e); if (!s) ok = false; sum += s; }
      if (ok) { var v = (sum / alt.w.length) * alt.k * (alt.w.length > 1 ? 1.15 : 1); if (v > best) best = v; }
    }
    return best;
  }
  var KIND = { studio: 1.1, app: 1, cat: 1.05, hub: 0.8, guide: 0.6 };
  function scoreOf(ix, cs, e, qn) {
    var sum = 0, got = 0;
    for (var i = 0; i < cs.length; i++) { var s = conceptScore(ix, cs[i], e); if (s) { got++; sum += s; } }
    if (!got) return { s: 0, got: 0 };
    /* The words in the order typed: "word to pdf" before "PDF to Word". */
    var name = e.nameS || (e.nameS = words(e.name).join(' ')), slug = e.slugS || (e.slugS = words(e.href).join(' '));
    if (name === qn) sum += 4; else if (name.indexOf(qn) === 0) sum += 2; else if (qn.length > 3 && name.indexOf(qn) > 0) sum += 1;
    if (qn.length > 3 && qn.indexOf(' ') > 0 && slug.indexOf(qn) >= 0) sum += 3;
    var size = /(\d+(?:kb|mb))\b/.exec(qn);
    if (size && (' ' + slug + ' ').indexOf(' ' + size[1] + ' ') >= 0) sum += 5;   /* "100kb": the page made for that size */
    /* The app a word usually means ("logo": the brand kit, "shrink": the compressors). */
    for (i = 0; i < cs.length; i++) if (cs[i].prefer && cs[i].prefer.indexOf(e.href) >= 0) sum += 3;
    return { s: sum * (KIND[e.kind] || 1), got: got };
  }

  /* "Compress PDF to 100 KB" and its sisters become one result: the main tool, which lists the sizes (e.variants) and
     takes the best score of the group. A main tool that did not match itself is brought in. */
  function foldVariants(ix, list) {
    var out = [], at = {}, found = {};
    list.forEach(function (x) {
      var parent = ix.fold[x.e.href];
      if (!parent || !ix.byHref[parent]) { if (!Object.prototype.hasOwnProperty.call(at, x.e.href)) { at[x.e.href] = out.length; out.push(x); } return; }
      (found[parent] = found[parent] || []).push(x);
    });
    Object.keys(found).forEach(function (parent) {
      var p = ix.byHref[parent], kids = found[parent], best = kids[0], row;
      if (Object.prototype.hasOwnProperty.call(at, parent)) row = out[at[parent]];
      else { row = { e: p, s: best.s, got: best.got }; at[parent] = out.length; out.push(row); }
      row.s = Math.max(row.s, best.s);
    });
    out.sort(function (a, b) { return b.s - a.s || a.e.name.length - b.e.name.length; });
    return out;
  }

  /* Results, best first: { items: [entry...], cats: [category entry...], close: true when nothing matched every word }. */
  function search(ix, q, opts) {
    opts = opts || {};
    var qn = words(q).join(' ');
    if (!qn) return { items: [], cats: [], close: false };
    var cs = concepts(ix, q), n = cs.length, all = [], cats = [];
    ix.list.forEach(function (e) { var r = scoreOf(ix, cs, e, qn); if (r.got) all.push({ e: e, s: r.s, got: r.got }); });
    ix.cats.forEach(function (c) { var r = scoreOf(ix, cs, c, qn); if (r.got === n) cats.push({ e: c, s: r.s }); });
    var full = all.filter(function (x) { return x.got === n; }), close = false;
    /* A category that matches by name brings its apps along ("pdf", "makers"). */
    var have = {};
    full.forEach(function (x) { have[x.e.href] = 1; });
    cats.forEach(function (c) {
      if (c.s < 2.5 * n) return;
      c.e.items.forEach(function (e) { if (!have[e.href]) { have[e.href] = 1; full.push({ e: e, s: c.s * 0.35, got: n }); } });
    });
    if (!full.length && n > 1) {
      close = true;
      var need = Math.max(1, Math.ceil(n / 2));
      full = all.filter(function (x) { return x.got >= need; }).map(function (x) { return { e: x.e, s: x.s * x.got / n, got: x.got }; });
    }
    full.sort(function (a, b) { return b.s - a.s || a.e.name.length - b.e.name.length; });
    if (!/\d(kb|mb)\b/.test(qn)) full = foldVariants(ix, full);   /* a size in the query asks for that size's own page */
    cats.sort(function (a, b) { return b.s - a.s; });
    var lim = opts.limit || 60;
    return { items: full.slice(0, lim).map(function (x) { return x.e; }), cats: cats.map(function (x) { return x.e; }), close: close, concepts: cs };
  }

  var ready = null;
  function load(base) {
    if (ready) return ready;
    ready = fetch((base || '') + 'assets/data/apps.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('apps.json ' + r.status); return r.json(); })
      .then(function (j) { var ix = index(j); ix.data = j; return ix; })
      .catch(function (e) { ready = null; throw e; });
    return ready;
  }

  return { load: load, index: index, search: search, norm: norm, stem: stem, dist: dist };
});
