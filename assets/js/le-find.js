/* Forgiving app search for the header search and the drawer's Apps list (assets/js/app.js loads it on first use).
   Data: assets/data/apps.json (scripts/build-apps.js): every app in its category, the hubs, and a table of everyday words.
   A query is read as a few "concepts": a phrase from the word table ("cut out", "make smaller") stands for every phrase in its
   group, other words stand for themselves. An app matches when every concept matches one of its words, allowing plurals,
   British or American spelling, a word still being typed, and a typo or two. No network beyond the one data file.
   Speed: index() builds an inverted index (each word of the data, and the entries that carry it in the name or elsewhere),
   so a search only touches the entries its words can reach. Scores per typed word and per concept are cached.
   Results are ranked in steps: the exact name, then what the words usually mean (the "prefer" table and names that match
   a known phrase), then other name matches, then keywords and descriptions. Expert mode features are entries of kind
   'feature'; "pins" are shortcuts shown above the results ("gradient": Open Gradient maker).
   window.LEFind = { load(base), index(data), search(index, query, opts) }; in Node, module.exports is the same object. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LEFind = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STOP = ' a an the to my me i of for in on at by with and or from into is it its this that these those please online free app apps tool tools how why what whats so do does can could want need make makes making create get some your you use using way best easy quick quickly simple new file files online ';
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

  /* How well a phrase from the word table fits a word of an app. The table is spelled right, so no typos here: a typo
     match of a synonym only brings noise ("fade" is not "face"). The last line covers the stemmer's loose end
     ("remove" in the table, "remov" from "removing" in the data). */
  function altFit(q, w) {
    if (q === w) return 1;
    if (q.length >= 3 && w.length > q.length && w.indexOf(q) === 0) return 0.8;
    if (w.length >= 4 && q.length === w.length + 1 && q[w.length] === 'e' && q.indexOf(w) === 0) return 0.8;
    return 0;
  }

  /* ---------- Index ---------- */
  function entry(t, kind, cat) {
    var e = { name: t[0], href: t[1], desc: t[2] || '', kind: kind, pic: t[4] || '', cat: cat ? cat.id : '', catName: cat ? cat.name : (t[5] || '') };
    e.nameW = words(t[0]);
    /* An address names the page ("word-to-pdf/"); an Expert link ("studio/?mode=expert&add=texture") is settings, not words. */
    e.otherW = words([t[2], t[3], kind === 'feature' ? '' : t[1].replace(/[?=&/_-]+/g, ' '), cat ? cat.name : (t[5] || '')].join(' '));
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
    (data.guides || []).forEach(function (t) { var e = entry(t, 'guide'); e.meta = t[6] || ''; list.push(e); });
    /* Expert mode: tools, panels and every photo effect. Their section ("Light", "Retouch tools") is the label. */
    (data.features || []).forEach(function (t) { list.push(entry(t, 'feature')); });

    /* The inverted index: for each word, the entries that carry it, as entry number * 2 (+ 1 when it is in the name).
       Categories sit after the list so one pass scores both. */
    var all = list.concat(cats), vocab = [], vid = Object.create(null), post = [];
    function put(w, code) {
      var v = vid[w];
      if (v === undefined) { v = vid[w] = vocab.length; vocab.push(w); post.push([]); }
      post[v].push(code);
    }
    all.forEach(function (e, i) {
      var seen = Object.create(null), k, w;
      e.i = i;
      for (k = 0; k < e.nameW.length; k++) { w = e.nameW[k]; if (!seen[w]) { seen[w] = 1; put(w, i * 2 + 1); } }
      for (k = 0; k < e.otherW.length; k++) { w = e.otherW[k]; if (!seen[w]) { seen[w] = 1; put(w, i * 2); } }
    });

    /* The word table: each phrase as stemmed words with the groups it belongs to, looked up by its first word. */
    var groups = (data.words || []).map(function (g) { return g.map(words).filter(function (p) { return p.length; }); });
    var flat = [];
    groups.forEach(function (g, gi) { g.forEach(function (p) { flat.push({ w: p, g: gi }); }); });
    flat.sort(function (a, b) { return b.w.length - a.w.length; });
    var phrases = [], byKey = Object.create(null), first = Object.create(null), firsts = [];
    flat.forEach(function (x) {
      if (x.w.length === 1 && STOP.indexOf(' ' + x.w[0] + ' ') >= 0) return;
      var key = x.w.join(' '), ph = byKey[key];
      if (!ph) {
        ph = byKey[key] = { w: x.w, key: key, gs: [], n: phrases.length };
        phrases.push(ph);
        if (!first[x.w[0]]) { first[x.w[0]] = []; firsts.push(x.w[0]); }
        first[x.w[0]].push(ph);
      }
      if (ph.gs.indexOf(x.g) < 0) ph.gs.push(x.g);
    });
    var byFirst = Object.create(null), firstsBy = Object.create(null);
    vocab.forEach(function (v, i) { (byFirst[v.charAt(0)] = byFirst[v.charAt(0)] || []).push(i); });
    firsts.forEach(function (v) { (firstsBy[v.charAt(0)] = firstsBy[v.charAt(0)] || []).push(v); });
    var prefer = {};
    Object.keys(data.prefer || {}).forEach(function (k) { prefer[words(k).join(' ')] = data.prefer[k]; });
    var fold = (data && data.fold) || {}, byHref = {};
    list.forEach(function (e) { if (!byHref[e.href]) byHref[e.href] = e; });
    /* The sizes a main tool also comes in ("50 KB", "1 MB"), smallest first. */
    var sizes = {};
    Object.keys(fold).forEach(function (h) {
      var m = /-to-(\d+)(kb|mb)\/$/.exec(h), p = byHref[fold[h]];
      if (m && p) (sizes[fold[h]] = sizes[fold[h]] || []).push({ n: +m[1] * (m[2] === 'mb' ? 1000 : 1), t: m[1] + ' ' + m[2].toUpperCase() });
    });
    Object.keys(sizes).forEach(function (h) { byHref[h].variants = sizes[h].sort(function (a, b) { return a.n - b.n; }).map(function (z) { return z.t; }); });
    /* Pins: shortcuts shown above the results when the query names them. */
    var pins = (data.pins || []).map(function (p) {
      return { pin: p, ph: (p.words || []).map(words).filter(function (x) { return x.length; }) };
    });
    /* Leads: for a job people name in their own words ("aadhaar", "4k"), the pages that do it, put first. */
    var leads = (data.leads || []).map(function (l) {
      return { to: l.to, not: (l.not || []).map(function (x) { return words(x)[0]; }), ph: (l.words || []).map(function (x) { return leadWords(words(x)); }).filter(function (x) { return x.length; }) };
    });
    return {
      leads: leads, fold: fold, byHref: byHref, list: list, cats: cats, all: all, n: all.length, groups: groups, phrases: phrases,
      first: first, firsts: firsts, prefer: prefer, vocab: vocab, vid: vid, byFirst: byFirst, firstsBy: firstsBy, post: post, pins: pins,
      fits: Object.create(null), cons: Object.create(null), near: Object.create(null), kept: 0, total: list.length
    };
  }

  /* The caches hold one small table per word ever typed; a long session of typing starts them afresh. */
  function keep(ix) {
    if (++ix.kept > 1500) { ix.fits = Object.create(null); ix.cons = Object.create(null); ix.near = Object.create(null); ix.kept = 1; }
  }

  /* One word against every entry, through the inverted index: sc[i] is 3 x the fit for a word of the name, 1.5 x for a
     word elsewhere (0 no match), nm[i] says the name matched (spelled right or still being typed), ids lists the entries that matched. Cached per word.
     typed: the user's own word, so typos count; a word from the word table matches exactly or as the start of a word. */
  function fitsOf(ix, q, typed, whole) {
    /* whole: in a query of several words, a typed word that is a word of its own means itself ("instagram post" is not
       a poster, "add text" not a texture): longer words and near spellings still count, but only as keywords. */
    var exact = whole && ix.vid[q] !== undefined;
    var key = (typed ? '~' : '=') + (exact ? '!' : '') + q, hit = ix.fits[key];
    if (hit) return hit;
    var sc = new Float64Array(ix.n), nm = new Uint8Array(ix.n), ids = [], vocab = ix.vocab;
    /* Only words with the same first letter can match, except a long typed word, whose two slips may include it. */
    var look = typed && q.length >= 8 ? null : ix.byFirst[q.charAt(0)] || [];
    for (var o = 0, end = look ? look.length : vocab.length; o < end; o++) {
      var i = look ? look[o] : o;
      var f = typed ? fit(q, vocab[i]) : altFit(q, vocab[i]);
      if (!f) continue;
      if (exact && f < 1) f = 0.5;
      var p = ix.post[i];
      for (var j = 0; j < p.length; j++) {
        var e = p[j] >> 1, s = (p[j] & 1) ? f * 3 : f * 1.5;
        if (!sc[e]) ids.push(e);
        if (s > sc[e]) sc[e] = s;
        if ((p[j] & 1) && f >= 0.8) nm[e] = 1;   /* a typo in the name scores, but does not rank as a name match */
      }
    }
    keep(ix);
    return (ix.fits[key] = { sc: sc, nm: nm, ids: ids });
  }
  /* 3 the same word, 2 the start of it (still typing), 1 a typo away, 0 different. */
  function closeness(a, b) {
    if (a === b) return 3;
    if (a.length >= 4 && b.length > a.length && b.indexOf(a) === 0) return 2;
    return same(a, b) ? 1 : 0;
  }
  function same(a, b) { return a === b || (a.length >= 5 && b.length >= 5 && a[0] === b[0] && dist(a, b, 1) <= 1); }

  /* The phrases of the word table that could start with this typed word, with how close the first word is. Cached. */
  function nearPhrases(ix, w) {
    var hit = ix.near[w];
    if (hit) return hit;
    hit = [];
    var fs = ix.firstsBy[w.charAt(0)] || [];   /* closeness needs the same first letter */
    for (var i = 0; i < fs.length; i++) {
      var c = closeness(w, fs[i]);
      if (!c) continue;
      var ps = ix.first[fs[i]];
      for (var j = 0; j < ps.length; j++) hit.push({ p: ps[j], q: c });
    }
    keep(ix);
    return (ix.near[w] = hit);
  }

  /* The query (as stemmed words) as concepts: each a list of alternatives, each alternative a list of words (all must
     match). The first alternative is what was typed. grp: the concept is a phrase of the word table; prefer: the pages
     it usually means; key: its name in the cache. */
  function concepts(ix, w) {
    var out = [], i = 0, one, single = false;
    while (i < w.length) {
      var hit = null, hitQ = 0, cand = nearPhrases(ix, w[i]);
      /* The best phrase here: spelled right beats a word still being typed beats a typo ("compres" is compress, not
         compare); then the longer phrase. */
      for (var p = 0; p < cand.length; p++) {
        var ph = cand[p].p, c = cand[p].q;
        if (i + ph.w.length > w.length || (single && ph.w.length > 1)) continue;
        for (var k = 1; k < ph.w.length && c; k++) c = Math.min(c, closeness(w[i + k], ph.w[k]));
        if (c && (c > hitQ || (c === hitQ && (ph.w.length > hit.w.length || (ph.w.length === hit.w.length && ph.n < hit.n))))) { hit = ph; hitQ = c; }
      }
      /* A phrase made of words that each name pages of their own ("gradient background") is read word by word, so the
         pages for both words are found, not only the pages for the phrase's group. */
      if (hit && hit.w.length > 1 && !single) {
        var each = true;
        for (var m = 0; m < hit.w.length; m++) if (!ix.prefer[hit.w[m]]) each = false;
        if (each) { single = true; continue; }
      }
      single = false;
      if (hit) {
        var own = w.slice(i, i + hit.w.length), alts = [{ w: own, k: 1 }], seen = {}, pref = [];
        seen[own.join(' ')] = 1;
        for (var g = 0; g < hit.gs.length; g++) {
          var grp = ix.groups[hit.gs[g]];
          for (var a = 0; a < grp.length; a++) { var key = grp[a].join(' '); if (!seen[key]) { seen[key] = 1; alts.push({ w: grp[a], k: 0.85 }); } }
        }
        for (a = 0; a < alts.length; a++) {
          var hs = ix.prefer[alts[a].w.join(' ')] || [];
          for (var h = 0; h < hs.length; h++) if (pref.indexOf(hs[h]) < 0) pref.push(hs[h]);
        }
        if (pref.length) alts.prefer = pref;
        alts.grp = true;
        alts.key = own.join(' ') + '>' + hit.key;
        out.push(alts);
        i += hit.w.length;
      } else {
        if (STOP.indexOf(' ' + w[i] + ' ') < 0) {
          one = [{ w: [w[i]], k: 1 }];
          if (ix.prefer[w[i]]) one.prefer = ix.prefer[w[i]];
          one.key = w[i];
          out.push(one);
        }
        i++;
      }
    }
    /* A query of only small words ("how to"): search for them as typed. */
    if (!out.length && w.length) out = w.map(function (x) { var c = [{ w: [x], k: 1 }]; c.key = x; return c; });
    if (w.length > 1) out.forEach(function (c) { c.whole = true; c.key += '|w'; });
    return out;
  }

  /* One concept against every entry: sc[i] the best alternative's score, lv[i] how it matched (1 keywords or
     description, 2 every word in the name, 3 the page this concept usually means), ids the entries reached. Cached. */
  function conceptVec(ix, c) {
    var hit = ix.cons[c.key];
    if (hit) return hit;
    var sc = new Float64Array(ix.n), lv = new Uint8Array(ix.n), ids = [], a, j, e;
    for (a = 0; a < c.length; a++) {
      var alt = c[a], vs = [], len = alt.w.length, least = 0;
      for (j = 0; j < len; j++) { vs.push(fitsOf(ix, alt.w[j], a === 0, c.whole)); if (vs[j].ids.length < vs[least].ids.length) least = j; }
      var from = vs[least].ids, mult = alt.k * (len > 1 ? 1.15 : 1) / len;
      for (var x = 0; x < from.length; x++) {
        e = from[x];
        var sum = 0, inName = 1;
        for (j = 0; j < len; j++) { var s = vs[j].sc[e]; if (!s) { sum = 0; break; } sum += s; if (!vs[j].nm[e]) inName = 0; }
        if (!sum) continue;
        var v = sum * mult;
        if (!sc[e]) ids.push(e);
        if (v > sc[e]) sc[e] = v;
        if (inName) lv[e] = 2; else if (!lv[e]) lv[e] = 1;
      }
    }
    /* The pages a word usually means are results even when they never use the word ("background": the Shape Studio). */
    var pref = c.prefer || [];
    for (j = 0; j < pref.length; j++) {
      var pe = ix.byHref[pref[j]];
      if (!pe) continue;
      e = pe.i;
      if (!sc[e]) ids.push(e);
      if (sc[e] < 1.5) sc[e] = 1.5;
      lv[e] = 3;
    }
    keep(ix);
    return (ix.cons[c.key] = { sc: sc, lv: lv, ids: ids });
  }

  /* What the query asks for: 'question' ("how do I ...", "what is ...", "...?"), 'action' (a verb and its object:
     "remove background", "convert jpg to pdf") or ''. A question may want a guide as much as a tool; an action wants
     the tool, so its guides go below. */
  var ASK = ' how hows why what whats where when which who whose can could should would will does do did is are am ';
  var FILL = ' please pls i id we want wanna need needs to lets let me us just help would like gotta have trying try ';
  var VERB = ' remove make create convert blur add compress resize crop merge split rotate edit sign cut erase delete change turn reduce shrink combine join fill scan protect lock unlock encrypt extract fix enhance sharpen upscale enlarge draw generate build write type put flip mirror straighten redact hide watermark compare open save export download print replace swap count organize organise reorder rearrange trim paste copy insert apply heal brighten darken lighten colorize colourize invert pixelate censor stamp number duplicate overlay stitch shorten optimize optimise minimize decrease increase scale stretch unblur deblur denoise vectorize trace frame view read share get clean restore retouch smooth whiten straighten recolor recolour annotate highlight flatten repair translate transform move set center centre align group mask select paint clone dodge burn develop grade tone relight design ';
  function intentOf(q) {
    var raw = String(q || ''), t = norm(raw).split(' '), i = 0;
    if (!t[0]) return '';
    if (/\?\s*$/.test(raw) || ASK.indexOf(' ' + t[0] + ' ') >= 0) return 'question';
    while (i < t.length && FILL.indexOf(' ' + t[i] + ' ') >= 0) i++;
    if (i < t.length - 1 && VERB.indexOf(' ' + t[i] + ' ') >= 0) return 'action';
    return '';
  }

  /* The pins whose words the query names: the same word, its plural, a typo, or the last word while still being typed. */
  function pinsFor(ix, w) {
    var out = [];
    for (var p = 0; p < ix.pins.length; p++) {
      var phs = ix.pins[p].ph, found = false;
      for (var a = 0; a < phs.length && !found; a++) {
        var ph = phs[a];
        for (var i = 0; i + ph.length <= w.length && !found; i++) {
          var ok = true;
          for (var k = 0; k < ph.length && ok; k++) {
            var c = closeness(w[i + k], ph[k]);
            if (!c || (c === 2 && i + k < w.length - 1)) ok = false;   /* only the last word can be half typed */
          }
          found = ok;
        }
      }
      if (found) out.push(ix.pins[p].pin);
    }
    return out;
  }

  /* A query as the leads read it: pictures, pics and images are all photos, and the small words go. */
  var PHOTO = ' photo picture pic image img photograph snap ';
  function leadWords(w) {
    return w.filter(function (x) { return x === 'no' || STOP.indexOf(' ' + x + ' ') < 0; }).map(function (x) { return PHOTO.indexOf(' ' + x + ' ') >= 0 ? 'photo' : x; });
  }
  /* The pages the query's leads name, best first. A phrase matches as a run of the query's words; the last one may be
     half typed from four letters on. */
  function leadsFor(ix, w) {
    var t = leadWords(w), out = [];
    if (!t.length) return out;
    ix.leads.forEach(function (l) {
      if (l.not.some(function (x) { return t.indexOf(x) >= 0; })) return;
      var hit = l.ph.some(function (ph) {
        for (var i = 0; i + ph.length <= t.length; i++) {
          var ok = true;
          for (var k = 0; k < ph.length && ok; k++) {
            var c = closeness(t[i + k], ph[k]);
            if (!c || (c === 2 && i + k < t.length - 1)) ok = false;
          }
          if (ok) return true;
        }
        return false;
      });
      if (hit) l.to.forEach(function (h) { var e = ix.byHref[h]; if (e && out.indexOf(e) < 0) out.push(e); });
    });
    return out;
  }
  /* "free picture of a beach", "stock photos", "beach images": the search is for a photo, so this is its subject ("" for
     any photo, null when the query is about something else). weak: the query only might be ("beach photo"). */
  function photoSubject(q, weak) {
    var t = norm(q).split(' ').filter(Boolean), i, at = -1;
    for (i = 0; i < t.length; i++) if (/^(photos?|pictures?|pics?|images?|photographs?|wallpapers?)$/.test(t[i])) { at = i; break; }
    if (at < 0) return null;
    var free = t.some(function (x) { return /^(free|stock|royalty)$/.test(x); });
    var of = /^(of|with|showing)$/.test(t[at + 1] || '');
    var verb = t.some(function (x) { return VERB.indexOf(' ' + x + ' ') >= 0 && !/^(find|search|view|get|save|download|open|use)$/.test(x); });
    var mine = t.some(function (x) { return /^(passport|id|visa|my|me|profile|pdf|jpg|png|editor|maker|frame|tool|app)$/.test(x); });
    if (verb || mine || !(free || of || weak)) return null;
    var rest = t.filter(function (x, k) { return k !== at && !/^(free|stock|royalty|of|with|showing|a|an|the|some|any|find|search|get|for|me|download|high|quality|hd|nice|good|beautiful|online|and|to|use|i|need|want|from|internet|photos?|pictures?|images?|pics?)$/.test(x); }).join(' ');
    return weak && !free && !of && !rest ? null : rest;
  }
  function photoPin(subject) {
    return { id: 'photos', name: subject ? 'Find free photos of ' + subject : 'Find free photos', href: 'studio/?tool=free-photos' + (subject ? '&q=' + encodeURIComponent(subject) : ''), desc: 'Pick one and use it in your design. Free, no sign-up.' };
  }

  /* How much each kind of result counts. Features (Expert mode) sit just under apps. */
  var KIND = { studio: 1.1, app: 1, feature: 0.97, cat: 1.05, hub: 0.8, guide: 0.6 };
  var KIND_ASK = { studio: 1.1, app: 1, feature: 0.97, cat: 1.05, hub: 0.85, guide: 0.95 };
  var KIND_DO = { studio: 1.1, app: 1, feature: 0.97, cat: 1.05, hub: 0.7, guide: 0.5 };

  /* Best first: for an action the tools before the guides; then the step (4 exact name, 3 what the words usually mean,
     2 the name, 1 keywords); then the score; then the shorter name. */
  function byRank(a, b) { return a.g - b.g || b.t - a.t || b.s - a.s || a.e.name.length - b.e.name.length; }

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
      else { row = { e: p, s: best.s, got: best.got, t: best.t, g: best.g }; at[parent] = out.length; out.push(row); }
      kids.forEach(function (k) { if (k.s > row.s) row.s = k.s; if (k.t > row.t) row.t = k.t; });
    });
    out.sort(byRank);
    return out;
  }

  /* The query is a result's exact name: nothing goes above it. */
  function name0(items, qn) { return items.some(function (e) { return e.kind !== 'guide' && e.nameW.join(' ') === qn; }); }

  /* Results, best first: { items: [entry...], cats: [category entry...], close: true when nothing matched every word,
     pins: [pin...] shortcuts the query names, intent: 'action' | 'question' | '' }. */
  function search(ix, q, opts) {
    opts = opts || {};
    var w = words(q), qn = w.join(' ');
    if (!qn) return { items: [], cats: [], close: false, pins: [], intent: '' };
    var intent = intentOf(q), doing = intent === 'action';
    var kind = doing ? KIND_DO : intent === 'question' ? KIND_ASK : KIND;
    var cs = concepts(ix, w), n = cs.length, N = ix.n, L = ix.list.length;
    /* Add up the concepts over the entries they reach: the score, how many matched, the weakest step, the "usually means" hits. */
    var sum = new Float64Array(N), got = new Uint8Array(N), low = new Uint8Array(N), pf = new Uint8Array(N), hot = [], i, j, e;
    for (i = 0; i < n; i++) {
      var v = conceptVec(ix, cs[i]), nameStep = cs[i].grp ? 3 : 2;
      for (j = 0; j < v.ids.length; j++) {
        e = v.ids[j];
        var step = v.lv[e] === 3 ? 3 : v.lv[e] === 2 ? nameStep : 1;
        if (!got[e]) { hot.push(e); low[e] = step; } else if (step < low[e]) low[e] = step;
        got[e]++; sum[e] += v.sc[e];
        if (v.lv[e] === 3) pf[e]++;
      }
    }
    var size = /(\d+(?:kb|mb))\b/.exec(qn), phrase = qn.length > 3 && qn.indexOf(' ') > 0, all = [], cats = [];
    for (j = 0; j < hot.length; j++) {
      var en = ix.all[hot[j]], s = sum[hot[j]], t = pf[hot[j]] ? 3 : low[hot[j]];
      /* The words in the order typed: "word to pdf" before "PDF to Word". */
      var name = en.nameS || (en.nameS = en.nameW.join(' ')), slug = en.slugS || (en.slugS = words(en.href).join(' '));
      if (name === qn) { s += 4; t = 4; }
      else if (name.indexOf(qn) === 0) s += 2;
      else if (qn.length > 3 && name.indexOf(qn) > 0) s += en.kind === 'studio' && name.slice(-qn.length) === qn ? 2 : 1;   /* "studio": the studios, named "... Studio" */
      else if (phrase && en.nameW.length > 1 && (' ' + qn + ' ').indexOf(' ' + name + ' ') >= 0) {
        /* "convert jpg to pdf" names "JPG to PDF" in full: for a tool that is as good as its exact name. */
        s += 2;
        if (en.kind !== 'guide' && en.kind !== 'hub') t = 4;
      }
      /* A page whose address is the query was made for it ("word to pdf" is word-to-pdf/, named "Convert to PDF"). */
      if (phrase && slug.indexOf(qn) >= 0) { s += 3; if (slug === qn) t = 4; else if (t < 3) t = 3; }
      if (size && (' ' + slug + ' ').indexOf(' ' + size[1] + ' ') >= 0) s += 5;   /* "100kb": the page made for that size */
      /* The app a word usually means ("logo": the brand kit, "shrink": the compressors). */
      s = (s + 3 * pf[hot[j]]) * (kind[en.kind] || 1);
      if (hot[j] >= L) { if (got[hot[j]] === n) cats.push({ e: en, s: s }); }
      else all.push({ e: en, s: s, got: got[hot[j]], t: t, g: doing && (en.kind === 'guide' || en.kind === 'hub') ? 1 : 0, pf: pf[hot[j]] });
    }
    var full = all.filter(function (x) { return x.got === n; }), close = false;
    /* A category that matches by name brings its apps along ("pdf", "makers"), ranked with the name matches. */
    var have = {};
    full.forEach(function (x) { have[x.e.href] = x; });
    cats.forEach(function (c) {
      if (c.s < 2.5 * n) return;
      c.e.items.forEach(function (it) {
        var x = have[it.href], s = c.s * 0.35;
        if (!x) { have[it.href] = x = { e: it, s: s, got: n, t: 2, g: 0 }; full.push(x); }
        else { if (x.t < 2) x.t = 2; if (x.s < s) x.s = s; }   /* found by a keyword only: its category's name lifts it */
      });
    });
    if (n > 1) {
      var need = Math.max(1, Math.ceil(n / 2));
      var part = all.filter(function (x) { return x.got < n && x.got >= need && !have[x.e.href]; });
      /* Every word names pages of its own ("gradient background"): the query joins two wishes, and a page for either
         is wanted as it stands. */
      var joined = true;
      for (i = 0; i < n; i++) if (!cs[i].prefer) joined = false;
      part.forEach(function (x) { if (!(joined && x.pf)) x.s = x.s * x.got / n; });
      if (!full.length) { close = true; full = part; }
      else {
        /* The page a word usually means stays in when another word misses ("menu card": the menu maker; "rotate pdf":
           the image rotator, ranked as a keyword match). When little matches every word, the closest partial matches follow. */
        var few = full.length < 6;
        part.forEach(function (x) {
          if (x.pf) { x.t = joined ? 3 : 1; full.push(x); }
          else if (few) { x.g += 2; full.push(x); }
        });
      }
    }
    full.sort(byRank);
    if (!/\d(kb|mb)\b/.test(qn)) full = foldVariants(ix, full);   /* a size in the query asks for that size's own page */
    cats.sort(function (a, b) { return b.s - a.s; });
    var lim = opts.limit || 60, items = full.map(function (x) { return x.e; }), pins = pinsFor(ix, w);
    var lead = name0(items, qn) ? [] : leadsFor(ix, w);
    if (lead.length) { items = lead.concat(items.filter(function (x) { return lead.indexOf(x) < 0; })); close = false; }
    var subject = photoSubject(q, close && !lead.length);
    if (subject != null) { pins = [photoPin(subject)].concat(pins); close = false; }
    return { items: items.slice(0, lim), cats: cats.map(function (x) { return x.e; }), close: close, concepts: cs, pins: pins, intent: intent };
  }

  /* While the page is idle, a few everyday searches run once so the first keystrokes find the code compiled and their
     words already scored (a phone at a quarter speed otherwise spends tens of milliseconds on the first ones). */
  function warm(ix) {
    var list = ['pdf', 'photo', 'image', 'background', 'remove background', 'compress pdf', 'resize image', 'gradient', 'merge pdf', 'convert', 'make', 'sign', 'curves'];
    var idle = typeof requestIdleCallback === 'function' ? requestIdleCallback : function (f) { return setTimeout(f, 30); };
    var next = function () { if (!list.length) return; search(ix, list.shift(), { limit: 12 }); idle(next); };
    if (typeof window === 'object') idle(next);
  }

  var ready = null;
  function load(base) {
    if (ready) return ready;
    ready = fetch((base || '') + 'assets/data/apps.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('apps.json ' + r.status); return r.json(); })
      .then(function (j) { var ix = index(j); ix.data = j; warm(ix); return ix; })
      .catch(function (e) { ready = null; throw e; });
    return ready;
  }

  return { load: load, index: index, search: search, norm: norm, stem: stem, dist: dist };
});
