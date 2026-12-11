/* JustEdit Design Studio: AI tools, one place for every tool that runs a model on this device.
 * Loaded on demand ("aitools" in le-studio-lazy.js): the rail's AI tools item on desktop, the More sheet on a phone.
 *
 * The panel lists real tools only, grouped by what people want to do (Photos, People, Design, Text), never by the
 * technology. Each card: a verb-first name, one line about the result, a small before/after picture of the selected photo
 * (or an icon) and one status chip: Ready (the model is on this device), Download N MB once, Needs a photo, or Done.
 *   - A photo is selected: the photo tools act on it in one tap.
 *   - Nothing (or not a photo) is selected: a photo tool asks for a photo first (one in the design, or from the device),
 *     then runs.
 *   - A running tool shows its progress on its own card (download in MB, then "Working on this device"), with Cancel.
 *     The result is ordinary undo history; a toast offers Undo for all of it at once.
 * The tools themselves live in their modules: le-studio-cutout.js (LEStudioCutout: run, putOn, refine, editor),
 * le-studio-eraser.js (eraseObjects), le-studio-enhance.js (enhancePhoto), le-studio-photo.js (photoTextBehind, which opens the Text behind dialog), le-studio-upscale.js (Apps > Upscale), le-studio-panels.js (auto-enhance),
 * le-recommend.js (suggestFor), Expert mode (Light tool, face-aware liquify) and the PDF Studio's Scan panel.
 *
 * window.LEStudioAI: { tools() -> [{ id, name, group, status }], run(toolId, layerId?) -> Promise, cancel(), state() }
 */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels;
  if (!P || window.LEStudioAI) return;
  var H = P._hooks = P._hooks || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function M() { return LE.modules; }
  function need(id) { var m = M(); return window.LEStudioCutout && id === 'cutout' ? Promise.resolve() : m && m.need ? m.need(id) : Promise.resolve(); }

  /* ---------- Model files: [path, bytes] from assets/data/models.json (tests/ai-tools.test.js checks they match) ---------- */
  var FILES = {
    'u2net-int8': ['assets/models/u2net-int8.onnx', 44212603],
    'u2netp': ['assets/models/u2netp.onnx', 4574861],
    'u2net_human_seg-int8': ['assets/models/u2net_human_seg-int8.onnx', 44212602],
    'birefnet-lite-1024-fp16': ['assets/models/pro/birefnet-lite-1024-fp16.onnx', 108834041],
    'ben2-1024-fp16': ['assets/models/pro/ben2-1024-fp16.onnx', 222932053],
    'birefnet-1024-fp16': ['assets/models/pro/birefnet-1024-fp16.onnx', 480500583],
    'yolos_tiny_q8': ['assets/models/pro/detect/yolos_tiny_q8.onnx', 9661148],
    'realesr-general-x4v3': ['assets/models/upscale/realesr-general-x4v3.onnx', 4866420],
    'depth_anything_v2_small_q4': ['assets/models/maps/depth_anything_v2_small_q4.onnx', 15737423],
    'migan-512': ['assets/models/inpaint/migan-512.onnx', 28079181],
    'lama-512': ['assets/models/inpaint/lama-512.onnx', 208044816],
    'face_detector': ['assets/models/maps/face_detector.onnx', 228409],
    'face_landmarks': ['assets/models/maps/face_landmarks.onnx', 2557688],
    'face_blendshapes': ['assets/models/maps/face_blendshapes.onnx', 992811]
  };
  /* The engine every model runs on, downloaded once and shared: [path, bytes]. Upscale and enhance use the graphics card's own
     engine when the browser offers WebGPU. The sizes are what downloads: the compressed copies (le-ai-engine.js). */
  var ENGINES = { wasm: ['assets/vendor/ort/ort-wasm-simd-threaded.wasm', 1801878], gpu: ['assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', 4182412] };
  /* Any background-remover model will do; the first is what a first run usually downloads (le-studio-cutout.js autoPick), the
     small one where the larger is experimental or the line is metered (cutFirst). */
  var CUT = ['u2net-int8', 'u2netp', 'u2net_human_seg-int8', 'birefnet-lite-1024-fp16', 'ben2-1024-fp16', 'birefnet-1024-fp16'];
  /* Where the cut-out's own module keeps the run's model id: its bytes give the download line in MB. */
  var BY_MODEL = { 'u2net-int8': 'u2net-int8', u2netp: 'u2netp', 'u2net_human_seg-int8': 'u2net_human_seg-int8' };

  var GROUPS = [['photos', 'Photos'], ['people', 'People'], ['design', 'Design'], ['text', 'Text']];
  /* need: a list of groups; a group is met when any of its models is on this device. */
  var TOOLS = [
    { id: 'removebg', group: 'photos', name: 'Remove background', desc: 'Keep the subject and lose the background.', icon: 'wand', art: 'cut', photo: true, need: [CUT],
      kw: 'cut out cutout erase background transparent png subject product sticker', run: runCut },
    { id: 'blurbg', group: 'photos', name: 'Blur the background', desc: 'The subject stays sharp, everything behind it goes soft.', icon: 'sparkle', art: 'blur', photo: true, need: [CUT],
      kw: 'portrait bokeh depth focus soft blur', run: runBlur },
    { id: 'textbehind', group: 'photos', name: 'Put text behind the subject', desc: 'A big headline that sits behind the person or object.', icon: 'text', art: 'text', photo: true, need: [CUT], opens: true,
      kw: 'text behind headline poster magazine cover depth word', run: runTextBehind },
    { id: 'pick', group: 'photos', name: 'Choose what to keep', desc: 'Finds people, pets and objects. Keep the ones you want.', icon: 'grid', art: 'pick', photo: true, need: [['yolos_tiny_q8'], CUT], opens: true,
      kw: 'detect objects subjects select magic several people pets keep remove', run: openPick },
    { id: 'erase', group: 'photos', name: 'Remove objects', desc: 'Paint over a person, sign or mark and it is gone.', icon: 'eraser', art: 'icon', photo: true, need: [['migan-512', 'lama-512']], opens: true,
      kw: 'object remover erase eraser people person photobomber text date stamp wire blemish clean up inpaint delete magic', run: function (c) { c.cmd('eraseObjects'); return Promise.resolve({ opened: true }); } },
    { id: 'photofix', group: 'photos', name: 'Enhance a photo', desc: 'Clears up dark, grainy, blurry and old photos.', icon: 'wand', art: 'enhance', photo: true, gpu: true, need: [['realesr-general-x4v3']], opens: true,
      kw: 'enhance enhancer improve quality sharpen unblur deblur denoise noise grain restore old face clear dark', run: function (c) { c.cmd('enhancePhoto'); return Promise.resolve({ opened: true }); } },
    { id: 'upscale', group: 'photos', name: 'Make it bigger and sharper', desc: 'Up to 4 times the pixels, for print or a large screen.', icon: 'upscale', art: 'up', photo: true, gpu: true, need: [['realesr-general-x4v3']], opens: true,
      kw: 'upscale enlarge resolution sharpen hd bigger quality print', run: openUpscale },
    { id: 'enhance', group: 'photos', name: 'Fix light and colour', desc: 'One tap evens out a dark or dull photo.', icon: 'adjust', art: 'enhance', photo: true, need: null,
      kw: 'auto enhance brighten fix exposure colour color dull dark improve', run: runEnhance },
    { id: 'art', group: 'photos', name: 'Turn into art', desc: 'A sketch, a painting or a cartoon from your photo. No download.', icon: 'sparkle', art: 'icon', need: null, opens: true,
      kw: 'art sketch drawing pencil painting oil watercolour watercolor cartoon comic anime avatar caricature line art colouring coloring page', run: function (c) { c.cmd('art'); return Promise.resolve({ opened: true }); } },
    { id: 'person', group: 'people', name: 'Cut out a person', desc: 'Tuned for selfies, portraits and groups of people.', icon: 'wand', art: 'cut', photo: true, need: [['u2net_human_seg-int8']],
      kw: 'person people portrait selfie human hair cut out background', run: runPerson },
    { id: 'light', group: 'people', name: 'Add light', desc: 'Light a face or subject from any side. Opens Expert mode.', icon: 'sun', art: 'light', photo: true, expert: true, opens: true, need: [['depth_anything_v2_small_q4']],
      kw: 'relight light lamp sun glow shadow depth expert', run: function (c, id) { return expert(c, id, { tool: 'light' }); } },
    { id: 'face', group: 'people', name: 'Reshape a face', desc: 'Gentle sliders for jaw, eyes, nose and smile. Opens Expert mode.', icon: 'effect', art: 'face', photo: true, expert: true, opens: true,
      need: [['face_detector'], ['face_landmarks'], ['face_blendshapes']], kw: 'face liquify retouch slim jaw eyes smile portrait expert', run: function (c, id) { return expert(c, id, { add: 'face-liquify' }); } },
    { id: 'suggest', group: 'design', name: 'Suggest graphics', desc: 'Icons, stickers and shapes that suit this design.', icon: 'elements', art: 'icon', need: null, opens: true,
      kw: 'suggest recommend ideas elements stickers icons shapes', run: function (c) { c.cmd('suggestFor'); return Promise.resolve(); } },
    { id: 'readtext', group: 'text', name: 'Read text from a scan', desc: 'Make a scanned page searchable and copyable. Opens PDF Studio.', icon: 'file', art: 'icon', need: null, opens: true,
      kw: 'ocr read text scan pdf copy searchable document paper', run: function () { window.open('../pdf-studio/?panel=scan', '_blank', 'noopener'); return Promise.resolve(); } }
  ];
  function tool(id) { for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].id === id) return TOOLS[i]; return null; }

  var ST = { have: null, haveAt: 0, job: null, pick: null, pending: null, before: null, q: '', err: {}, timer: 0 };

  /* ---------- What is on this device (Cache Storage le-models-v1, never created here) ---------- */
  function survey() {
    if (ST.have && Date.now() - ST.haveAt < 3000) return Promise.resolve(ST.have);
    if (!window.caches || !caches.has) return Promise.resolve(ST.have = {});
    return caches.has('le-models-v1').then(function (yes) {
      if (!yes) return [];
      return caches.open('le-models-v1').then(function (ca) { return ca.keys(); });
    }).then(function (keys) {
      var paths = (keys || []).map(function (r) { try { return new URL(r.url).pathname; } catch (e) { return ''; } });
      var have = {};
      Object.keys(FILES).forEach(function (id) { var p = FILES[id][0]; have[id] = paths.some(function (x) { return x.slice(-p.length) === p; }); });
      Object.keys(ENGINES).forEach(function (k) { var p = ENGINES[k][0]; have['engine-' + k] = paths.some(function (x) { return x.slice(-p.length) === p; }); });
      ST.have = have; ST.haveAt = Date.now();
      return have;
    }, function () { return (ST.have = {}); });
  }
  /* Bytes still to download for a tool, or 0 when it is ready. */
  function cutFirst() {
    var S = LE.support, gb = S && S.memoryGB ? S.memoryGB() : null, cores = S && S.cpuCores ? S.cpuCores() : null, cn = navigator.connection;
    var small = gb != null ? gb < 4 : !!(S && S.env && S.env().mobile);
    var metered = !!(cn && (cn.saveData || cn.type === 'cellular' || /(^|-)2g$|^3g$/.test(cn.effectiveType || '')));
    return small || metered || (cores != null && cores < 4) ? 'u2netp' : CUT[0];
  }
  function missing(t) {
    if (!t.need) return 0;
    var have = ST.have || {}, sum = 0, eng = t.gpu && LE.support && LE.support.has && LE.support.has('webgpu') === true ? 'gpu' : 'wasm';
    t.need.forEach(function (g) { if (!g.some(function (id) { return have[id]; })) sum += FILES[g === CUT ? cutFirst() : g[0]][1]; });
    if (sum && !have['engine-' + eng]) sum += ENGINES[eng][1];
    return sum;
  }
  function mb(bytes) { return Math.max(1, Math.round(bytes / 1e6)) + ' MB'; }

  /* ---------- Context ---------- */
  function photoOf(c) { var l = c.one && c.one(); return l && l.type === 'image' && l.src && !l.redact ? l : null; }
  function photos(c) { return (c.scene.layers() || []).filter(function (x) { return x.type === 'image' && x.src && x.visible !== false && !x.redact; }); }
  function hasCut(l) { return !!(l && l.cutout && l.cutout.enabled !== false && l.cutout.asset); }
  function histLen(c) { var hh = c.scene && c.scene._hist; return hh && hh.undo ? hh.undo.length : 0; }
  function phone(c) { try { return !!c.isPhone(); } catch (e) { return false; } }
  function list(c) { return TOOLS.filter(function (t) { return !t.expert || !phone(c); }); }
  function status(c, t, l) {
    if (t.photo && !l) return { cls: 'is-need', text: 'Needs a photo' };
    if ((t.id === 'removebg' || t.id === 'person') && hasCut(l)) return { cls: 'is-done', text: 'Done' };
    var b = missing(t);
    return b ? { cls: 'is-dl', text: 'Download ' + mb(b) + ' once' } : { cls: 'is-ready', text: 'Ready' };
  }

  /* ---------- Running ---------- */
  var ERR = {
    'no-subject': 'No clear subject found. Nothing changed.',
    memory: 'This device ran out of memory. Close other tabs and try again.',
    quota: 'Not enough free space for the download.',
    offline: 'You are offline. Connect once to download it, then it works offline.',
    download: 'The download did not finish. Check your connection and try again.',
    unsupported: 'This browser cannot run it.',
    engine: 'Something went wrong. Nothing changed.'
  };
  function cutFailed(c) {
    var S = window.LEStudioCutout, st = S && S.state();
    if (c.S.panel === 'cutout') return { quiet: true };   /* the cut-out panel took over: it asks before a large download */
    if (st && st.error) return { error: ERR[st.error.code] || ERR.engine };
    return { error: 'Cancelled. Nothing changed.' };
  }
  function cut(c, id, o) {
    return need('cutout').then(function () {
      return window.LEStudioCutout.run(id, Object.assign({ quiet: true, download: true, auto: true }, o || {}));
    });
  }
  function runCut(c, id) {
    var l = c.L(id);
    if (hasCut(l)) { return need('cutout').then(function () { window.LEStudioCutout.refine(id); return { opened: true }; }); }
    return cut(c, id).then(function (res) { return res ? { ok: 'Background removed' } : cutFailed(c); });
  }
  function runPerson(c, id) {
    if (hasCut(c.L(id))) { return need('cutout').then(function () { window.LEStudioCutout.refine(id); return { opened: true }; }); }
    return cut(c, id, { model: 'u2net_human_seg-int8' }).then(function (res) { return res ? { ok: 'Person cut out' } : cutFailed(c); });
  }
  function runBlur(c, id) {
    var first = hasCut(c.L(id)) ? need('cutout').then(function () { return true; }) : cut(c, id);
    return first.then(function (res) {
      if (!res) return cutFailed(c);
      window.LEStudioCutout.putOn(id, 'blur');
      return { ok: 'Background blurred' };
    });
  }
  /* Text behind the subject opens its own dialog (le-studio-textfx.js): words, font and placement are choices to make. */
  function runTextBehind(c, id) { c.cmd('photoTextBehind:' + id); return Promise.resolve({ opened: true }); }
  function runEnhance(c, id) {
    var u = P._u || {};
    if (typeof u.autoEnhance !== 'function') return Promise.resolve({ error: 'Open Edit photo and use Auto.' });
    u.autoEnhance(c, id);
    return Promise.resolve({ ok: 'Light and colour fixed' });
  }
  function openPick(c, id) { return need('cutout').then(function () { window.LEStudioCutout.editor({ layer: id }); return { opened: true }; }); }
  function openUpscale(c) { c.cmd('tool:upscale'); return Promise.resolve({ opened: true }); }
  function expert(c, id, link) {
    c.scene.select([id]);
    return Promise.resolve(typeof c.mode === 'function' ? c.mode('expert') : c.cmd('mode:expert')).then(function () {
      if (LE.expert && LE.expert.links) LE.expert.links(link);
      return { opened: true };
    });
  }

  function undoN(c, n) { for (var i = 0; i < n; i++) c.scene.undo(); }
  function start(c, t, id) {
    if (ST.job) { c.toast('One moment: ' + tool(ST.job.tool).name.toLowerCase() + ' is still working.'); return Promise.resolve(null); }
    var l = c.L(id);
    if (!l || l.type !== 'image') return Promise.resolve(null);
    if (!c.mem[l.src] || !c.mem[l.src].canvas) { c.toast('This photo is still loading. Try again in a moment.'); return Promise.resolve(null); }
    ST.pick = null; ST.pending = null; delete ST.err[t.id];
    if (!(c.one() && c.one().id === id)) c.scene.select([id]);
    if (t.opens) return t.run(c, id);
    var job = ST.job = { tool: t.id, id: id, h0: histLen(c), t0: Date.now() };
    paintJobs(c);
    clearInterval(ST.timer);
    ST.timer = setInterval(function () { paintJobs(c); }, 160);
    /* Every one-tap job lays the wave over its photo (docs/FEEDBACK.md), unless the tool has put its own there. */
    var wave = null, waveT = setTimeout(function () {
      if (ST.job === job && LE.aiWorkingLayer && !document.querySelector('.le-wave.is-own, .le-shim')) wave = LE.aiWorkingLayer(c, id, { text: t.name });
    }, 400);
    var end = function (r) {
      clearInterval(ST.timer);
      clearTimeout(waveT);
      if (wave) wave[r && r.ok ? 'done' : 'stop']();
      if (ST.job !== job) return r;
      ST.job = null;
      ST.have = null;
      var steps = histLen(c) - job.h0;
      /* a cut-out on the plain page: the cut-out bar says it, with Undo and the backgrounds to add (le-studio-lazy.js) */
      var barSays = r && r.ok && steps === 1 && /^(Background removed|Person cut out)$/.test(r.ok) && c.scene.cutBarNote && c.scene.cutBarNote();
      if (r && r.ok && steps > 0 && !barSays) c.toast(r.ok, { action: { label: 'Undo', fn: function () { undoN(c, steps); } } });
      else if (r && r.error) ST.err[t.id] = r.error;
      if (c.S.panel === 'ai') c.renderPanel(true);
      return r;
    };
    return t.run(c, id, job).then(end, function (e) { return end({ error: (e && e.message) || ERR.engine }); });
  }
  function cancel() {
    if (!ST.job) return;
    if (window.LEStudioCutout) window.LEStudioCutout.cancel();
  }

  /* ---------- Progress on the card ---------- */
  function progress() {
    var S = window.LEStudioCutout, st = S && S.state();
    if (!st || !st.running) return { text: 'Getting ready…', f: null };
    var stage = st.stage || '';
    var file = FILES[BY_MODEL[st.model] || st.model];
    if (/%/.test(stage) && st.fraction > 0 && st.fraction < 1 && file) {
      return { text: 'Downloading ' + Math.round(st.fraction * file[1] / 1e6) + ' of ' + mb(file[1]) + ', once', f: st.fraction };
    }
    if (/Finding|subject|minute/i.test(stage)) return { text: 'Working on this device…', f: null };
    return { text: 'Getting ready…', f: null };
  }
  function paintJobs(c) {
    var body = c.E && c.E.panelBody;
    if (!body || c.S.panel !== 'ai') return;
    [].forEach.call(body.querySelectorAll('.ai-card'), function (card) {
      var busy = !!(ST.job && ST.job.tool === card.getAttribute('data-tool'));
      card.classList.toggle('is-busy', busy);
      var go = card.querySelector('.ai-go'), pr = card.querySelector('.ai-prog');
      if (go) { go.setAttribute('aria-busy', busy ? 'true' : 'false'); go.disabled = busy; }
      if (!pr) return;
      pr.hidden = !busy;
      if (!busy) return;
      var p = progress();
      var tx = pr.querySelector('.ai-prog-t');
      if (tx.textContent !== p.text) tx.textContent = p.text;
      var bar = pr.querySelector('.ai-bar');
      bar.classList.toggle('is-busy', p.f == null);
      bar.firstChild.style.width = p.f == null ? '' : Math.round(p.f * 100) + '%';
    });
  }

  /* ---------- The panel ---------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function pk() { return LE.pk || {}; }
  function artFor(c, t, l) {
    var art = el('span', 'ai-art ai-art--' + t.art);
    art.setAttribute('aria-hidden', 'true');
    if (l && t.photo && c.thumbUrl) {
      art.classList.add('has-photo');
      var a = el('img', 'ai-a'), b = el('img', 'ai-b');
      a.alt = ''; b.alt = '';
      art.appendChild(a); art.appendChild(b);
      art.appendChild(el('i', 'ai-split'));
      c.thumbUrl(l.src).then(function (u) { if (u && art.isConnected !== false) { a.src = u; b.src = u; } }, function () {});
    }
    var badge = el('span', 'ai-ic');
    badge.innerHTML = c.ic(t.icon);
    art.appendChild(badge);
    return art;
  }
  function card(c, t, l) {
    var box = el('div', 'ai-card');
    box.setAttribute('data-tool', t.id);
    box.setAttribute('data-kw', (t.name + ' ' + t.desc + ' ' + t.kw).toLowerCase());
    var go = el('button', 'ai-go');
    go.type = 'button';
    var cutDone = (t.id === 'removebg' || t.id === 'person') && hasCut(l);
    var name = cutDone && t.id === 'removebg' ? 'Touch up the cut-out' : t.name, desc = cutDone ? 'Already cut out. Fix hair and edges with a brush.' : t.desc;
    go.appendChild(artFor(c, t, l));
    var tx = el('span', 'ai-tx');
    tx.appendChild(el('strong', null, name));
    tx.appendChild(el('small', null, desc));
    var s = status(c, t, l);
    tx.appendChild(el('span', 'ai-chip ' + s.cls, s.text));
    go.appendChild(tx);
    go.setAttribute('aria-label', name + '. ' + desc + ' ' + s.text + '.');
    /* opening a tool can keep the page busy: one frame of the wait is painted first (LE.fb.run, docs/FEEDBACK.md) */
    go.onclick = function () { if (LE.fb && LE.fb.run) LE.fb.run(go, function () { return tap(c, t); }); else tap(c, t); };
    box.appendChild(go);
    var pr = el('div', 'ai-prog');
    pr.hidden = true;
    pr.setAttribute('role', 'status');
    pr.setAttribute('aria-live', 'polite');
    pr.innerHTML = '<span class="ai-prog-t"></span><span class="ai-bar"><i></i></span>';
    /* the thinking orb beside the words (docs/FEEDBACK.md) */
    if (LE.fb && LE.fb.think) LE.fb.think(pr.insertBefore(el('span', 'ai-orb'), pr.firstChild), '', 20);
    var x = el('button', 'btn btn-ghost btn-sm ai-cancel', 'Cancel');
    x.type = 'button';
    x.onclick = function () { cancel(); };
    pr.appendChild(x);
    box.appendChild(pr);
    if (ST.err[t.id]) { var e = el('p', 'ai-err', ST.err[t.id]); e.setAttribute('role', 'alert'); box.appendChild(e); }
    return box;
  }
  function tap(c, t) {
    var l = photoOf(c);
    if (!t.photo) { t.run(c, null); return; }
    if (l) { start(c, t, l.id); return; }
    ST.pick = t.id;
    c.renderPanel(true);
  }
  function keys(listEl) {
    listEl.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var bs = [].filter.call(listEl.querySelectorAll('.ai-go, .ai-ph'), function (b) { return b.offsetParent !== null; });
      var i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) n.focus();
    });
  }
  function filter(host, q) {
    ST.q = q || '';
    var words = ST.q.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
    [].forEach.call(host.querySelectorAll('.ai-card'), function (cd) {
      var kw = cd.getAttribute('data-kw') || '';
      var hit = words.every(function (w) { return kw.indexOf(w) >= 0; });
      cd.hidden = !hit;
      if (hit) shown++;
    });
    [].forEach.call(host.querySelectorAll('.ai-group'), function (g) { g.hidden = !g.querySelector('.ai-card:not([hidden])'); });
    var none = host.querySelector('.ai-none');
    if (none) none.hidden = shown > 0;
  }

  function renderList(c, body) {
    var l = photoOf(c);
    var sticky = pk().sticky ? pk().sticky(body) : body;
    var host = el('div', 'ai');
    var lead = el('p', 'ai-lead', 'Runs on this device. Nothing is uploaded.');
    host.appendChild(lead);
    if (l) {
      var strip = el('div', 'ai-for');
      var im = el('img');
      im.alt = '';
      if (c.thumbUrl) c.thumbUrl(l.src).then(function (u) { if (u) im.src = u; }, function () {});
      strip.appendChild(im);
      strip.appendChild(el('span', null, 'Photo tools work on the selected photo.'));
      host.appendChild(strip);
    }
    var groupsEl = el('div', 'ai-list');
    GROUPS.forEach(function (g) {
      var ts = list(c).filter(function (t) { return t.group === g[0]; });
      if (!ts.length) return;
      var sec = el('section', 'ai-group');
      sec.setAttribute('aria-label', g[1]);
      sec.appendChild(el('h3', 'ai-gh', g[1]));
      ts.forEach(function (t) { sec.appendChild(card(c, t, l)); });
      groupsEl.appendChild(sec);
    });
    host.appendChild(groupsEl);
    var none = el('p', 'ai-none', 'No AI tool matches that. Try background, blur or text.');
    none.hidden = true;
    host.appendChild(none);
    keys(groupsEl);
    var s = pk().search ? pk().search(sticky, { placeholder: 'Search AI tools', label: 'Search AI tools', value: ST.q, onInput: function (q) { filter(host, q); }, debounce: 60 }) : null;
    if (s && s.input) s.input.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown') return;
      var first = host.querySelector('.ai-card:not([hidden]) .ai-go');
      if (first) { e.preventDefault(); first.focus(); }
    });
    body.appendChild(host);
    if (ST.q) filter(host, ST.q);
    paintJobs(c);
    survey().then(function (have) {
      if (!host.isConnected) return;
      [].forEach.call(host.querySelectorAll('.ai-card'), function (cd) {
        var t = tool(cd.getAttribute('data-tool')), chip = cd.querySelector('.ai-chip');
        if (!t || !chip) return;
        var st = status(c, t, photoOf(c));
        if (chip.textContent !== st.text) { chip.textContent = st.text; chip.className = 'ai-chip ' + st.cls; }
      });
    });
  }

  /* Pick a photo for a photo tool: one in the design, or one from this device (it runs as soon as the photo is in). */
  function renderPick(c, body, t) {
    var host = el('div', 'ai ai-pickview');
    var back = el('button', 'btn btn-ghost btn-sm ai-back');
    back.type = 'button';
    back.innerHTML = c.ic('back') + '<span>All AI tools</span>';
    back.onclick = function () { ST.pick = null; ST.pending = null; c.renderPanel(true); };
    host.appendChild(back);
    host.appendChild(el('h3', 'ai-pick-h', 'Pick a photo to ' + t.name.charAt(0).toLowerCase() + t.name.slice(1)));
    var b = missing(t);
    host.appendChild(el('p', 'ai-lead', b ? 'The first time it downloads ' + mb(b) + ', then it works offline. Runs on this device. Nothing is uploaded.' : 'Runs on this device. Nothing is uploaded.'));
    var ps = photos(c);
    if (ps.length) {
      var grid = el('div', 'ai-photos');
      grid.setAttribute('role', 'list');
      grid.setAttribute('aria-label', 'Photos in this design');
      ps.slice(-12).reverse().forEach(function (ph, i) {
        var pb = el('button', 'ai-ph');
        pb.type = 'button';
        pb.setAttribute('role', 'listitem');
        pb.setAttribute('data-layer', ph.id);
        pb.setAttribute('aria-label', (ph.name || 'Photo ' + (i + 1)) + '. ' + t.name);
        var im = el('img');
        im.alt = '';
        if (c.thumbUrl) c.thumbUrl(ph.src).then(function (u) { if (u) im.src = u; }, function () {});
        pb.appendChild(im);
        pb.onclick = function () { start(c, t, ph.id); };
        grid.appendChild(pb);
      });
      host.appendChild(el('p', 'ai-sub', 'In this design'));
      host.appendChild(grid);
      keys(grid);
    }
    var dev = el('button', 'btn btn-primary sx-block ai-device');
    dev.type = 'button';
    dev.innerHTML = c.ic('image') + '<span>Choose a photo from this device</span>';
    dev.onclick = function () {
      ST.pending = t.id;
      ST.before = photos(c).map(function (x) { return x.id; });
      c.pickFiles('add');
    };
    host.appendChild(dev);
    body.appendChild(host);
    setTimeout(function () { var f = host.querySelector('.ai-ph') || dev; if (f && host.isConnected) try { f.focus({ preventScroll: true }); } catch (e) {} }, 0);
  }

  /* A photo added from the device while a tool waits for it: run that tool on it. */
  function pendingCheck(c) {
    if (!ST.pending) return;
    var l = photoOf(c);
    if (!l || (ST.before || []).indexOf(l.id) >= 0) return;
    var t = tool(ST.pending);
    ST.pending = null; ST.pick = null;
    if (c.S.panel === 'ai') setTimeout(function () { c.renderPanel(true); }, 0);
    var tries = 0;
    (function wait() {
      var cur = c.L(l.id);
      if (!cur) return;
      if (c.mem[cur.src] && c.mem[cur.src].canvas) { if (c.S.panel !== 'ai') c.openPanel('ai'); start(c, t, cur.id); return; }
      if (tries++ < 100) setTimeout(wait, 100);
    })();
  }
  hook('select', function (c) { pendingCheck(c); });
  hook('change', function (c) { pendingCheck(c); });

  P.ai = {
    title: 'AI tools', eyebrow: 'On this device', select: true, sheet: 'half',
    render: function (c, body) {
      if (P._u && P._u.needProject && P._u.needProject(c, body)) return;
      var t = ST.pick && tool(ST.pick);
      /* a photo selected on the canvas while the chooser shows: run on it (a photo from the device runs from pendingCheck) */
      if (t && !ST.pending && photoOf(c) && !ST.job) { var pid = photoOf(c).id; ST.pick = null; setTimeout(function () { start(c, t, pid); }, 0); t = null; }
      if (t) renderPick(c, body, t); else renderList(c, body);
    },
    close: function () { ST.pick = null; }
  };

  window.LEStudioAI = {
    tools: function () {
      var c = window.LEStudio, l = c && photoOf(c);
      return list(c).map(function (t) { return { id: t.id, name: t.name, group: t.group, status: status(c, t, l).text }; });
    },
    files: FILES,
    run: function (id, layerId) {
      var c = window.LEStudio, t = tool(id);
      if (!t) return Promise.resolve(null);
      var l = layerId ? c.L(layerId) : photoOf(c);
      if (!t.photo) return t.run(c, null);
      return l ? start(c, t, l.id) : Promise.resolve(null);
    },
    cancel: cancel,
    state: function () { return { job: ST.job ? { tool: ST.job.tool, layerId: ST.job.id } : null, pick: ST.pick, errors: Object.assign({}, ST.err) }; },
    refresh: function () { ST.have = null; return survey(); }
  };
})();
