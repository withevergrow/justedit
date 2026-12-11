/* JustEdit Gallery: G.thumbs. Thumbnails and photo details, made in a small worker pool and kept in IndexedDB.
   docs/GALLERY.md has the contract. The aim is a budget phone scrolling thousands of photos: nothing is decoded on the
   main thread while workers exist, IndexedDB reads are batched per frame, and what is on screen always goes first. */
(function () {
  'use strict';
  var G = window.LEGallery;
  if (!G || G.thumbs) return;

  var MAX = 320, TYPE = 'image/webp';
  var KEEP = 48;                 /* waiting jobs kept beside the ones in focus; older ones are set aside */
  var JOB_TIMEOUT = 45000;       /* a decode that never answers must not hold a worker for ever */
  var FAIL_AGE = 7 * 86400000;   /* a failure may have been a full memory, so it is tried again after a week */
  var REASONS = { heic: 1, raw: 1, bad: 1, big: 1 };
  var cs = document.currentScript, src = (cs && cs.src) || '';
  var WORKER_URL = /gallery-thumbs\.js/.test(src) ? src.replace('gallery-thumbs.js', 'gallery-thumbs-worker.js') : '/assets/js/gallery/gallery-thumbs-worker.js';

  var T = { max: 800, background: true };
  var urls = new Map();          /* key -> { url, sig, tw, th }; Map order is least recently used first */
  var fails = new Map();         /* key -> { sig, reason } */
  var jobs = new Map();          /* key -> job, in any state ('db' | 'queued' | 'running') */
  var queued = new Map();        /* key -> job waiting for a worker */
  var parked = new Map();        /* key -> job set aside while far off screen; back when focus or load names it */
  var stack = [], dbWant = [], dbTimer = false;
  var focusList = [], focusSet = new Set(), focused = false, lastFocus = -1e9, lastAsk = -1e9, pausedUntil = 0;
  var slots = null, mode = '', wantWorkers = 0, seq = 0, running = 0, started = false;
  var st = { made: 0, hits: 0, dropped: 0, failed: 0, ms: 0, bytes: 0 };
  var detailQ = [], detailSeen = new Set(), detailTotal = 0, detailDone = 0, detailRunning = 0, detailWaiters = [], progTimer = 0;
  var detailKeys = [], detailTimer = 0;
  var writes = [], pending = new Map(), writeTimer = 0;
  var fill = { items: null, asked: null, i: 0, running: 0, done: false }, dbKeys = null, dbKeysLoading = false, idleTimer = 0, wake = 0;
  var corePromise = null, mainChain = Promise.resolve();

  function now() { return performance.now(); }
  function sigOf(item) { return item.size + ':' + item.mtime; }
  function live(item) { return (G.index && G.index.get && G.index.get(item.key)) || item; }
  function safe(fn, a, b) { try { fn(a, b); } catch (e) { setTimeout(function () { throw e; }); } }
  /* rAF groups one frame's requests; it never fires in a hidden tab, so a timer backs it up. */
  function frame(fn) {
    var done = false, go = function () { if (done) return; done = true; fn(); };
    if (!document.hidden && window.requestAnimationFrame) requestAnimationFrame(go);
    setTimeout(go, 60);
  }
  /* Runs fn over a list in slices of a few milliseconds, so a burst of 500 answers never makes one long task. */
  function sliced(list, fn, end) {
    var i = 0;
    (function step() {
      var t = now();
      while (i < list.length) { fn(list[i], i); i++; if (now() - t > 6) break; }
      if (i < list.length) setTimeout(step, 0); else if (end) end();
    })();
  }

  /* ---------- object URLs in memory ---------- */
  function dropUrl(key) {
    var e = urls.get(key);
    if (!e) return;
    urls.delete(key);
    try { URL.revokeObjectURL(e.url); } catch (err) {}
  }
  function setUrl(key, blob, sig, tw, th) {
    dropUrl(key);
    var e = { url: URL.createObjectURL(blob), sig: sig, tw: tw, th: th };
    urls.set(key, e);
    if (urls.size > T.max) {
      /* Oldest first, but never one in focus: its tile may be about to load it. */
      var it = urls.keys(), over = urls.size - T.max, k;
      while (over > 0 && !(k = it.next()).done) { if (focusSet.has(k.value)) continue; dropUrl(k.value); over--; }
    }
    return e.url;
  }
  function cached(key) {
    var e = urls.get(key);
    if (!e) return null;
    urls.delete(key); urls.set(key, e);
    return e.url;
  }
  function fire(job, url, reason) {
    var cbs = job.cbs;
    job.cbs = [];
    for (var i = 0; i < cbs.length; i++) if (cbs[i].fn) safe(cbs[i].fn, url, reason);
  }

  /* ---------- asking for a thumbnail ---------- */
  function load(item, cb) {
    var ent = { fn: cb, job: null }, key = item.key, sig = sigOf(item);
    function cancel() {
      ent.fn = null;
      var j = ent.job;
      if (!j) return;
      var i = j.cbs.indexOf(ent);
      if (i >= 0) j.cbs.splice(i, 1);
      if (!j.cbs.length && parked.get(j.key) === j) parked.delete(j.key);
    }
    var e = urls.get(key);
    if (e) {
      if (e.sig === sig) {
        urls.delete(key); urls.set(key, e);
        Promise.resolve().then(function () { if (ent.fn) safe(ent.fn, e.url); });
        return cancel;
      }
      dropUrl(key);
    }
    var f = fails.get(key);
    if (f) {
      if (f.sig === sig) { Promise.resolve().then(function () { if (ent.fn) safe(ent.fn, null, f.reason); }); return cancel; }
      fails.delete(key);
    }
    started = true; lastAsk = now();
    var job = jobs.get(key);
    if (!job && parked.has(key)) { job = parked.get(key); parked.delete(key); jobs.set(key, job); enqueue(job); }
    if (job) {
      if (job.sig !== sig) { job.item = item; if (job.state === 'running') job.redo = true; else job.sig = sig; }
    } else {
      job = { key: key, item: item, sig: sig, cbs: [], state: 'db', redo: false, dead: false };
      jobs.set(key, job);
      dbWant.push(job);
      if (!dbTimer) { dbTimer = true; frame(flushDb); }
    }
    ent.job = job;
    job.cbs.push(ent);
    return cancel;
  }

  /* Every tile that asked in this frame is read from IndexedDB in one transaction. */
  function flushDb() {
    dbTimer = false;
    var batch = dbWant;
    dbWant = [];
    if (!batch.length) return;
    var recs = new Array(batch.length);
    function settle() { sliced(batch, function (job, i) { resolveDb(job, recs[i]); }, pump); }
    G.db.open().then(function (d) {
      var t = d.transaction('thumbs'), s = t.objectStore('thumbs');
      batch.forEach(function (job, i) { var r = s.get(job.key); r.onsuccess = function () { recs[i] = r.result; }; });
      t.oncomplete = settle;
      t.onabort = t.onerror = function () { settle(); };
    }).catch(settle);
  }
  function resolveDb(job, rec) {
    if (job.dead || job.state !== 'db') return;
    var key = job.key;
    if (!job.cbs.length && !focusSet.has(key)) { jobs.delete(key); return; }   /* cancelled before the read came back */
    rec = pending.get(key) || rec;
    if (rec && rec.sig === job.sig) {
      if (rec.blob) { st.hits++; jobs.delete(key); fire(job, setUrl(key, rec.blob, rec.sig, rec.tw, rec.th)); return; }
      if (rec.reason && Date.now() - rec.at < FAIL_AGE) {
        jobs.delete(key); fails.set(key, { sig: rec.sig, reason: rec.reason }); fire(job, null, rec.reason); return;
      }
    }
    enqueue(job);
  }
  function enqueue(job) {
    job.state = 'queued';
    queued.set(job.key, job);
    stack.push(job.key);
    if (stack.length > 2048 && stack.length > queued.size * 4) stack = Array.from(queued.keys());
  }

  /* ---------- what runs next ---------- */
  function take(job) { queued.delete(job.key); job.state = 'running'; return { want: 'thumb', job: job, item: job.item }; }
  function wanted(job) {
    if (job.cbs.length || focusSet.has(job.key)) return true;
    queued.delete(job.key); jobs.delete(job.key); st.dropped++;   /* every caller cancelled and it is off screen */
    return false;
  }
  function pickVisible() {
    var i, job;
    for (i = 0; i < focusList.length; i++) { job = queued.get(focusList[i]); if (job) return take(job); }
    if (!queued.size) return null;
    if (focused) {
      /* Not in focus: the latest asked is nearest to where the person is now. */
      while (stack.length) { job = queued.get(stack.pop()); if (job && wanted(job)) return take(job); }
    }
    var it = queued.values(), n;
    while (!(n = it.next()).done) { if (wanted(n.value)) return take(n.value); }
    return null;
  }
  function nextDetail() {
    while (detailQ.length) {
      var cur = live(detailQ.shift());
      if (cur.details) { detailDone++; continue; }   /* a thumbnail job read it meanwhile */
      detailRunning++;
      return { want: 'details', item: cur };
    }
    detailsEnd();
    return null;
  }
  function held() { var t = now(); return t < pausedUntil || t - lastFocus < 400 || t - lastAsk < 800; }
  function nextFill() {
    if (!fill.items || fill.running) return null;
    if (held()) { if (!wake) wake = setTimeout(function () { wake = 0; pump(); }, 450); return null; }
    if (!dbKeys) { loadDbKeys(); return null; }
    while (fill.i < fill.items.length) {
      var it = fill.items[fill.i++], k = it && it.key;
      if (!k || dbKeys.has(k) || jobs.has(k) || fails.has(k) || urls.has(k) || parked.has(k)) continue;
      var job = { key: k, item: it, sig: sigOf(it), cbs: [], state: 'running', redo: false, dead: false };
      jobs.set(k, job);
      fill.running++;
      return { want: 'thumb', job: job, item: it, bg: true };
    }
    fill.items = null; fill.done = true;
    return null;
  }
  function loadDbKeys() {
    if (dbKeysLoading) return;
    dbKeysLoading = true;
    G.db.open().then(function (d) {
      return new Promise(function (res, rej) {
        var r = d.transaction('thumbs').objectStore('thumbs').getAllKeys();
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error || new Error('The gallery data could not be read.')); };
      });
    }).then(function (keys) { dbKeys = new Set(keys); }, function () { dbKeys = new Set(); }).then(function () { dbKeysLoading = false; pump(); });
  }
  function fillStart() {
    if (fill.items || fill.done) return;
    var items = fill.asked || (T.background && G.index && G.index.all ? G.index.all() : null);
    fill.asked = null; fill.i = 0;
    if (items && items.length) fill.items = items; else fill.done = true;
  }
  function next() {
    var d = pickVisible();
    if (d) return d;
    if (document.hidden) return null;   /* nobody is looking: details and the rest wait */
    return nextDetail() || nextFill();
  }
  function pump() {
    setup();
    for (var i = 0; i < slots.length; i++) {
      if (slots[i].desc) continue;
      var d = next();
      if (!d) break;
      start(slots[i], d);
    }
    /* Once what was asked for is done, the rest of the library is made quietly. */
    if (started && !fill.items && !fill.done && !idleTimer) {
      idleTimer = setTimeout(function () { idleTimer = 0; fillStart(); pump(); }, fill.asked ? 0 : 2000);
    }
  }

  /* ---------- workers ---------- */
  function setup() {
    if (slots) return;
    var caps = G.caps();
    if (!(caps.worker && caps.offscreen)) { toMain(); return; }
    mode = 'worker';
    var hc = navigator.hardwareConcurrency || 4, dm = navigator.deviceMemory || 4;
    var n = wantWorkers || ((hc <= 4 || dm <= 2) ? 1 : hc <= 8 ? 2 : 3);
    slots = [];
    for (var i = 0; i < n; i++) slots.push({ w: null, desc: null, timer: 0, answered: false, main: false });
  }
  function toMain() { mode = 'main'; slots = [{ w: null, desc: null, timer: 0, answered: false, main: true }]; }
  /* The worker file also runs as a plain script: same parser, <img> and canvas for the picture. */
  function core() {
    if (G._thumbCore) return Promise.resolve(G._thumbCore);
    if (!corePromise) {
      corePromise = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = WORKER_URL;
        s.onload = function () { if (G._thumbCore) res(G._thumbCore); else rej(new Error('core')); };
        s.onerror = function () { corePromise = null; rej(new Error('core')); };
        document.head.appendChild(s);
      });
    }
    return corePromise;
  }
  /* One at a time on the page, with a breath after each so input and scrolling get in. */
  function runMain(msg) {
    var p = mainChain.then(function () { return core(); }).then(function (c) { return c.run(msg); });
    mainChain = p.then(function () { return new Promise(function (r) { setTimeout(r, 4); }); }, function () {});
    return p;
  }
  function message(d, file) {
    var it = d.item;
    return { id: ++seq, file: file, want: d.want, max: MAX, type: TYPE, name: it.name, raw: !!G.util.RAW_EXT[it.ext || G.util.ext(it.name)] };
  }
  function start(slot, d) {
    slot.desc = d; running++;
    d.t0 = now();
    Promise.resolve().then(function () { return G.files.get(d.item); }).then(function (file) {
      if (slot.desc !== d) return;
      var msg = message(d, file);
      d.id = msg.id;
      if (slot.main) {
        return runMain(msg).then(function (res) { setTimeout(function () { if (slot.desc === d) finish(slot, d, res); }, 4); });
      }
      if (!slot.w) {
        slot.w = new Worker(WORKER_URL);
        slot.w.onmessage = function (e) { onMessage(slot, e.data); };
        slot.w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); onError(slot, false); };
      }
      slot.timer = setTimeout(function () { onError(slot, true); }, JOB_TIMEOUT);
      slot.w.postMessage(msg);
    }).catch(function () {
      /* The file is gone or access was taken away: say so now, but do not remember it as a broken photo. */
      if (slot.desc === d) finish(slot, d, { ok: false, reason: 'bad', gone: true });
    });
  }
  function onMessage(slot, res) {
    var d = slot.desc;
    if (!d || !res || res.id !== d.id) return;
    slot.answered = true;
    finish(slot, d, res);
  }
  function onError(slot, timedOut) {
    var d = slot.desc;
    clearTimeout(slot.timer);
    if (slot.w) { try { slot.w.terminate(); } catch (e) {} slot.w = null; }
    if (!slot.answered && !timedOut) { fallbackMain(); return; }   /* the worker never ran (blocked or missing file) */
    slot.answered = false;
    if (d) finish(slot, d, { ok: false, reason: 'bad', gone: true });
  }
  function fallbackMain() {
    var old = slots || [];
    toMain();
    old.forEach(function (s) {
      var d = s.desc;
      clearTimeout(s.timer);
      if (s.w) { try { s.w.terminate(); } catch (e) {} s.w = null; }
      s.desc = null;
      if (!d) return;
      running--;
      if (d.want === 'details') { detailRunning--; detailQ.unshift(d.item); }
      else if (d.bg) { fill.running--; jobs.delete(d.job.key); }
      else enqueue(d.job);
    });
    pump();
  }
  function finish(slot, d, res) {
    clearTimeout(slot.timer);
    slot.desc = null; running--;
    if (res.reason === 'main' && !slot.main && d.want === 'thumb') {
      /* Rare (SVG): the worker cannot draw it, the page can. */
      Promise.resolve().then(function () { return G.files.get(d.item); }).then(function (file) { return runMain(message(d, file)); })
        .then(function (r2) { complete(d, r2); }, function () { complete(d, { ok: false, reason: 'bad', gone: true }); });
    } else complete(d, res);
    pump();
  }
  function complete(d, res) {
    if (d.want === 'details') {
      detailRunning--; detailDone++;
      if (res.ok) patch(d.item, res);
      progress(); detailsEnd();
      return;
    }
    var job = d.job, key = job.key;
    if (d.bg) fill.running--;
    if (job.dead) { if (jobs.get(key) === job) jobs.delete(key); return; }
    if (job.redo) {
      /* The file changed while it was being made: what came back is of the old file. */
      job.redo = false; job.item = live(job.item); job.sig = sigOf(job.item);
      if (job.cbs.length) enqueue(job); else jobs.delete(key);
      return;
    }
    jobs.delete(key);
    if (res.ok && res.blob) {
      st.made++; st.ms += now() - d.t0; st.bytes += res.blob.size;
      save({ key: key, sig: job.sig, blob: res.blob, tw: res.tw, th: res.th, at: Date.now() });
      patch(job.item, res, '');
      /* Background thumbs stay on disk only: an object URL nobody shows is wasted memory. */
      if (job.cbs.length || focusSet.has(key)) fire(job, setUrl(key, res.blob, job.sig, res.tw, res.th));
      return;
    }
    var reason = REASONS[res.reason] ? res.reason : 'bad';
    st.failed++;
    if (!res.gone) {
      fails.set(key, { sig: job.sig, reason: reason });
      save({ key: key, sig: job.sig, blob: null, reason: reason, tw: 0, th: 0, at: Date.now() });
      patch(job.item, res, reason);
    }
    fire(job, null, reason);
  }

  /* ---------- what was learned goes to the index ---------- */
  function patch(item, res, reason) {
    if (!G.index || !G.index.patch) return;
    var cur = live(item), f = {}, any = false;
    if (!cur.details) {
      /* taken 0 and exif null are real answers ("no date in the file"), so `details: 1` marks that it was read. */
      f.w = res.w || cur.w || 0; f.h = res.h || cur.h || 0; f.taken = res.taken || cur.taken || 0; f.exif = res.exif || null; f.details = 1;
      any = true;
    } else if (res.w && res.h && !(cur.w && cur.h)) { f.w = res.w; f.h = res.h; any = true; }
    if (res.mime && res.mime !== cur.type) { f.type = res.mime; any = true; }
    if (reason !== undefined && (cur.bad || '') !== reason) { f.bad = reason; any = true; }
    if (!any) return;
    try { G.index.patch(cur.key, f); } catch (e) {}
    detailKeys.push(cur.key);
    if (!detailTimer) detailTimer = setTimeout(function () {
      detailTimer = 0;
      var keys = detailKeys; detailKeys = [];
      G.emit('details', { keys: keys });
    }, 250);
  }
  function save(rec) {
    writes.push({ store: 'thumbs', put: rec });
    pending.set(rec.key, rec);
    if (dbKeys) dbKeys.add(rec.key);
    if (writes.length >= 16) flushWrites();
    else if (!writeTimer) writeTimer = setTimeout(flushWrites, 400);
  }
  function flushWrites() {
    clearTimeout(writeTimer); writeTimer = 0;
    if (!writes.length) return;
    var ops = writes;
    writes = [];
    function clear() { ops.forEach(function (o) { if (pending.get(o.put.key) === o.put) pending.delete(o.put.key); }); }
    /* A full disk only means the thumbnail is made again next time. */
    G.db.batch(ops).then(clear, clear);
  }

  /* ---------- details pass ---------- */
  function details(items) {
    var add = (items || []).filter(function (it) { return it && it.key && !it.details && !detailSeen.has(it.key); });
    add.forEach(function (it) { detailSeen.add(it.key); detailQ.push(it); });
    detailTotal += add.length;
    if (!detailQ.length && !detailRunning) return Promise.resolve();
    var p = new Promise(function (res) { detailWaiters.push(res); });
    pump();
    return p;
  }
  function progress() {
    if (progTimer) return;
    progTimer = setTimeout(function () { progTimer = 0; G.emit('details-progress', { done: detailDone, total: detailTotal }); }, 250);
  }
  function detailsEnd() {
    if (detailQ.length || detailRunning || !detailTotal) return;
    clearTimeout(progTimer); progTimer = 0;
    var total = detailTotal, w = detailWaiters;
    detailTotal = 0; detailDone = 0; detailWaiters = [];
    G.emit('details-progress', { done: total, total: total });
    w.forEach(function (res) { res(); });
  }

  /* ---------- focus, pause, forget ---------- */
  function focus(keys) {
    focusList = keys ? Array.prototype.slice.call(keys) : [];
    focusSet = new Set(focusList);
    focused = true; lastFocus = now();
    var i, job;
    for (i = 0; i < focusList.length; i++) {
      job = parked.get(focusList[i]);
      if (job) { parked.delete(job.key); jobs.set(job.key, job); enqueue(job); }
    }
    /* Far jobs are set aside, not lost: their callers hear back if the photo comes into focus or is asked again. */
    var extra = -KEEP, far = [];
    queued.forEach(function (j, k) { if (!focusSet.has(k)) { extra++; far.push(j); } });
    for (i = 0; i < extra; i++) {
      job = far[i];
      queued.delete(job.key); jobs.delete(job.key); st.dropped++;
      if (job.cbs.length) { job.state = 'parked'; parked.set(job.key, job); }
    }
    pump();
  }
  function pause(ms) { pausedUntil = now() + (ms > 0 ? ms : 5000); }
  function resume() { pausedUntil = 0; pump(); }

  function forget(keys, gone) {
    keys = keys || [];
    if (!keys.length) return;
    var set = new Set(keys), dels = [];
    keys.forEach(function (k) {
      dropUrl(k); fails.delete(k); detailSeen.delete(k); pending.delete(k);
      if (dbKeys) dbKeys.delete(k);
      dels.push({ store: 'thumbs', del: k });
      var job = jobs.get(k);
      if (job) {
        if (gone) { job.dead = true; job.cbs = []; queued.delete(k); if (job.state !== 'running') jobs.delete(k); }
        else if (job.state === 'running') job.redo = true;
        else { job.item = live(job.item); job.sig = sigOf(job.item); }
      }
      if (gone) parked.delete(k);
    });
    writes = writes.filter(function (o) { return !set.has(o.put.key); });
    G.db.batch(dels).catch(function () {});
  }
  /* A renamed or moved file keeps its thumbnail: G.files moves the stored record, this moves what is in memory. */
  function move(from, to) {
    var e = urls.get(from);
    if (e) { urls.delete(from); urls.set(to, e); }
    var f = fails.get(from);
    if (f) { fails.delete(from); fails.set(to, f); }
    if (dbKeys && dbKeys.delete(from)) dbKeys.add(to);
    if (detailSeen.delete(from)) detailSeen.add(to);
    var p = pending.get(from);
    if (p) { pending.delete(from); p.key = to; pending.set(to, p); }
    [jobs, queued, parked].forEach(function (m) {
      var job = m.get(from);
      if (!job) return;
      m.delete(from);
      job.key = to;
      var it = G.index && G.index.get && G.index.get(to);
      if (it) job.item = it;
      m.set(to, job);
      if (m === queued) stack.push(to);
    });
  }
  G.on('items', function (d) {
    d = d || {};
    if (d.changed && d.changed.length) forget(d.changed);
    if (d.removed && d.removed.length) forget(d.removed, true);
    (d.moved || []).forEach(function (p) { if (p && p[0] !== p[1]) move(p[0], p[1]); });
    fill.items = null; fill.done = false; fill.i = 0;
    if (started) pump();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushWrites(); else if (slots) pump(); });
  window.addEventListener('pagehide', flushWrites);

  T.cached = cached;
  T.load = load;
  T.focus = focus;
  T.details = details;
  T.forget = function (keys) { forget(keys, false); };
  T.pause = pause;
  T.resume = resume;
  /* Make thumbnails for these items in the background (the default source is the whole index). */
  T.fill = function (items) { fill.asked = items || null; fill.items = null; fill.done = false; started = true; pump(); };
  /* Before the first job only: tests and low-power settings pick the pool size. */
  T.setWorkers = function (n) { if (!slots) wantWorkers = Math.max(1, Math.min(4, n | 0)); };
  T.stats = function () {
    return { queued: queued.size + dbWant.length, running: running, made: st.made, cached: urls.size,
      hits: st.hits, dropped: st.dropped, parked: parked.size, failed: st.failed, mode: mode, workers: slots ? slots.length : 0,
      details: detailQ.length + detailRunning, avgMs: st.made ? Math.round(st.ms / st.made) : 0, avgBytes: st.made ? Math.round(st.bytes / st.made) : 0 };
  };
  G.thumbs = T;
})();
