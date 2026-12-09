/* JustEdit: the "working on this device" overlay for on-device AI and slow renders. Loaded on demand, the first time
   something is busy (the Design Studio's loader map, module "aishimmer"; the recipe studio through LE.lazy).

     var h = LE.aiShimmer.attach(target, opts);   ->  { setProgress(0..1 | null), setText(text), stop() }

   A hexagonal grid of small round dots over the picture. Each dot's size and brightness follow three travelling waves
   whose directions drift slowly and at random (smooth noise on each angle), so the pattern never just runs left to right.
   A broad, softly bent band of light sweeps across in a new direction each time (ease in and out), the dots pick up a soft
   iridescent tint across the field, and the photo stays visible underneath (a light veil, the dots in "screen").

   opts:
     text      pill text, e.g. "Applying the look on this device" (no pill when absent); "… 40%" is added by setProgress
     delay     ms before it appears (default 0); a stop() before then shows nothing, so quick jobs never flicker
     rect      function () -> a client rect ({ left, top, width, height }) to cover instead of the whole target: a layer on
               the Design Studio canvas. It is read every frame, so the overlay follows zoom and pan
     before    an element of the target to insert the overlay before (stacking under the target's own busy box)
     spacing   dot spacing in CSS pixels (default: from the size, 6 to 11)

   Drawing: one WebGL fragment shader (the whole pattern is per-pixel maths, so the CPU only sets a few numbers per
   frame), a 2D canvas when WebGL is not there. At most 30 frames a second, at most 1024 canvas pixels on the long side,
   paused while the tab is hidden or the overlay is off-screen. prefers-reduced-motion: one still frame of the dots and a
   slow fade in and out, nothing moves. LE.aiShimmer.stats() reports the frame cost. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.aiShimmer) return;

  var still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FRAME_MS = 1000 / 30;
  var MAX_PX = 1024;
  var live = [];
  var stats = { frames: 0, ms: 0, max: 0, mode: '' };

  /* The stylesheet sits next to this script; the studio's loader may have added it already. */
  (function css() {
    if (document.querySelector('link[href*="le-ai-shimmer.css"]')) return;
    var me = document.currentScript || document.querySelector('script[src*="le-ai-shimmer.js"]');
    if (!me || !me.src) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = me.src.replace(/js\/le-ai-shimmer\.js.*$/, 'css/le-ai-shimmer.css');
    document.head.appendChild(l);
  })();

  /* ---------- Smooth 1D noise (cosine-interpolated value noise), for drifting angles ---------- */
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function noise(x) {
    var i = Math.floor(x), f = x - i, u = (1 - Math.cos(f * Math.PI)) / 2;
    return hash(i) * (1 - u) + hash(i + 1) * u;
  }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  /* ---------- The pattern's numbers at time t (seconds), shared by both renderers ---------- */
  function field(s, t) {
    var a = [], i;
    for (i = 0; i < 3; i++) a.push(s.base[i] + (noise(t * 0.16 + s.seed[i]) - 0.5) * 3.2);
    /* The light band: one sweep in a random direction, eased in and out, then a new direction. */
    var SWEEP = 3.2;
    var k = Math.floor(t / SWEEP), f = (t / SWEEP) - k;
    if (k !== s.sweepK) { s.sweepK = k; s.sweepA = hash(k * 3.7 + s.seed[0]) * Math.PI * 2; }
    var pos = -0.95 + 1.9 * ease(f);
    return {
      ang: a, k: [9.5, 13.0, 21.0], w: [1.1, 1.6, 2.3],
      band: [Math.cos(s.sweepA), Math.sin(s.sweepA), pos, 0.22], hue: (t * 0.035 + s.seed[1]) % 1
    };
  }

  /* ---------- WebGL ---------- */
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision mediump float;',
    'uniform vec2 uRes;uniform float uPx;uniform float uT;uniform vec3 uAng;uniform vec3 uK;uniform vec3 uW;',
    'uniform vec4 uBand;uniform float uSp;uniform float uHue;uniform float uAmt;',
    'void main(){',
    '  vec2 css=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uPx;',
    '  vec2 q=css/uSp;',
    '  vec2 r=vec2(1.,1.7320508);vec2 h=r*.5;',
    '  vec2 a=mod(q,r)-h;vec2 b=mod(q-h,r)-h;',
    '  vec2 g=dot(a,a)<dot(b,b)?a:b;',
    '  float m=max(uRes.x,uRes.y)/uPx;',
    '  vec2 uv=(q-g)*uSp/m;',
    '  float w=sin(dot(uv,vec2(cos(uAng.x),sin(uAng.x)))*uK.x-uT*uW.x)',
    '         +sin(dot(uv,vec2(cos(uAng.y),sin(uAng.y)))*uK.y-uT*uW.y+1.7)',
    '         +.6*sin(dot(uv,vec2(cos(uAng.z),sin(uAng.z)))*uK.z-uT*uW.z+4.1);',
    '  w/=2.6;',
    '  vec2 bd=uBand.xy;vec2 bp=vec2(-bd.y,bd.x);',
    '  vec2 c=uv-vec2(.5*uRes.x,.5*uRes.y)/max(uRes.x,uRes.y);',
    '  float al=dot(c,bd)+.09*sin(dot(c,bp)*5.5+uT*.8);',
    '  float band=exp(-pow((al-uBand.z)/uBand.w,2.));',
    '  float v=clamp(.5+.5*w,0.,1.);v=v*v*(3.-2.*v);',
    '  float lum=clamp(.1+.62*v+.8*band,0.,1.);',
    '  float rad=.05+.31*v+.12*band;',
    '  float aa=.9/(uSp*uPx);',
    '  float da=1.-smoothstep(rad-aa,rad+aa,length(g));',
    '  vec3 iri=.5+.5*cos(6.2831853*(uHue+uv.x*.5-uv.y*.3+w*.1+vec3(0.,.33,.67)));',
    '  vec3 col=mix(vec3(1.),iri,.6);',
    '  float A=da*lum*uAmt;',
    '  float sh=band*.12*uAmt;',
    '  gl_FragColor=vec4(col*A+vec3(1.,.97,.93)*sh,clamp(A+sh,0.,1.));',
    '}'
  ].join('\n');

  function glRenderer(cv) {
    var gl = null;
    try { gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return null;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    var pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {};
    ['uRes', 'uPx', 'uT', 'uAng', 'uK', 'uW', 'uBand', 'uSp', 'uHue', 'uAmt'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    return {
      mode: 'webgl',
      draw: function (s, t, px, sp) {
        var f = field(s, t);
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.uRes, cv.width, cv.height);
        gl.uniform1f(U.uPx, px); gl.uniform1f(U.uT, t); gl.uniform1f(U.uSp, sp); gl.uniform1f(U.uHue, f.hue); gl.uniform1f(U.uAmt, 1);
        gl.uniform3f(U.uAng, f.ang[0], f.ang[1], f.ang[2]);
        gl.uniform3f(U.uK, f.k[0], f.k[1], f.k[2]);
        gl.uniform3f(U.uW, f.w[0], f.w[1], f.w[2]);
        gl.uniform4f(U.uBand, f.band[0], f.band[1], f.band[2], f.band[3]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (LE.aiShimmer.measure) gl.finish();
      },
      free: function () { try { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* ignore */ } }
    };
  }

  /* ---------- 2D canvas: the same field, dots grouped by brightness into a few paths ---------- */
  function cvRenderer(cv) {
    var x = cv.getContext('2d');
    if (!x) return null;
    var LEVELS = 6;
    return {
      mode: '2d',
      draw: function (s, t, px, sp) {
        var f = field(s, t), W = cv.width, H = cv.height, step = sp * px, m = Math.max(W, H);
        x.globalCompositeOperation = 'source-over';
        x.clearRect(0, 0, W, H);
        var d = [], i;
        for (i = 0; i < 3; i++) d.push([Math.cos(f.ang[i]), Math.sin(f.ang[i])]);
        var bd = f.band, paths = [];
        for (i = 0; i < LEVELS; i++) paths.push(new Path2D());
        var rowH = step * 0.8660254, row = 0;
        for (var y = 0; y < H + rowH; y += rowH, row++) {
          for (var x0 = (row & 1) ? step / 2 : 0; x0 < W + step; x0 += step) {
            var u = x0 / m, v = y / m;
            var w = (Math.sin((u * d[0][0] + v * d[0][1]) * f.k[0] - t * f.w[0]) + Math.sin((u * d[1][0] + v * d[1][1]) * f.k[1] - t * f.w[1] + 1.7) +
              0.6 * Math.sin((u * d[2][0] + v * d[2][1]) * f.k[2] - t * f.w[2] + 4.1)) / 2.6;
            var cu = u - 0.5 * W / m, cv2 = v - 0.5 * H / m;
            var al = cu * bd[0] + cv2 * bd[1] + 0.09 * Math.sin((-cu * bd[1] + cv2 * bd[0]) * 5.5 + t * 0.8);
            var band = Math.exp(-Math.pow((al - bd[2]) / bd[3], 2));
            var q = Math.max(0, Math.min(1, 0.5 + 0.5 * w)); q = q * q * (3 - 2 * q);
            var lum = Math.min(1, 0.1 + 0.62 * q + 0.8 * band);
            var r = (0.05 + 0.31 * q + 0.12 * band) * step;
            var lv = Math.min(LEVELS - 1, Math.floor(lum * LEVELS));
            paths[lv].moveTo(x0 + r, y);
            paths[lv].arc(x0, y, r, 0, 6.2832);
          }
        }
        x.fillStyle = '#fff';
        for (i = 0; i < LEVELS; i++) { x.globalAlpha = (i + 0.5) / LEVELS; x.fill(paths[i]); }
        x.globalAlpha = 0.6;
        x.globalCompositeOperation = 'source-atop';
        var hue = f.hue * 360, g = x.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, 'hsl(' + hue + ',90%,72%)');
        g.addColorStop(0.5, 'hsl(' + (hue + 120) + ',90%,72%)');
        g.addColorStop(1, 'hsl(' + (hue + 240) + ',90%,72%)');
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.globalAlpha = 1;
        x.globalCompositeOperation = 'source-over';
      },
      free: function () { cv.width = 0; cv.height = 0; }
    };
  }

  /* ---------- One overlay ---------- */
  function attach(target, opts) {
    opts = opts || {};
    if (!target) return { setProgress: function () {}, setText: function () {}, stop: function () {} };
    var host = document.createElement('div');
    host.className = 'le-shim' + (opts.rect ? ' is-rect' : '') + (still ? ' is-still' : '');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('data-le-shimmer', '1');
    var veil = document.createElement('i');
    veil.className = 'le-shim-veil';
    var cv = document.createElement('canvas');
    cv.className = 'le-shim-cv';
    host.appendChild(veil); host.appendChild(cv);
    var pill = null, label = opts.text || '', frac = null;
    if (label) {
      pill = document.createElement('div');
      pill.className = 'le-shim-pill';
      pill.setAttribute('role', 'status');
      pill.innerHTML = '<span class="le-shim-dot" aria-hidden="true"></span><span class="le-shim-t"></span>';
      host.appendChild(pill);
      host.removeAttribute('aria-hidden');
    }
    function paintPill() {
      if (!pill) return;
      var t = label + '…' + (frac != null ? ' ' + Math.round(frac * 100) + '%' : '');
      var n = pill.lastChild;
      if (n.textContent !== t) n.textContent = t;
    }
    paintPill();
    if (opts.rect && getComputedStyle(target).position === 'static') target.style.position = 'relative';

    var s = { base: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28], seed: [Math.random() * 50, Math.random() * 50, Math.random() * 50], sweepK: -1, sweepA: 0 };
    var R = null, dead = false, shown = false, raf = 0, last = 0, t0 = 0, cssW = 0, cssH = 0, px = 1, sp = 8;
    var visible = true, io = null;
    var me = { host: host };

    function size() {
      var w, h;
      if (opts.rect) {
        var r = opts.rect(), tr = target.getBoundingClientRect();
        if (!r || !(r.width > 1) || !(r.height > 1)) { host.style.visibility = 'hidden'; return false; }
        host.style.visibility = '';
        var L = Math.round(r.left - tr.left + target.scrollLeft), T = Math.round(r.top - tr.top + target.scrollTop);
        host.style.left = L + 'px'; host.style.top = T + 'px';
        w = Math.round(r.width); h = Math.round(r.height);
        host.style.width = w + 'px'; host.style.height = h + 'px';
      } else {
        w = host.clientWidth; h = host.clientHeight;
      }
      if (!(w > 1 && h > 1)) return false;
      if (w !== cssW || h !== cssH) {
        cssW = w; cssH = h;
        px = Math.min(window.devicePixelRatio || 1, 1.5);
        if (Math.max(w, h) * px > MAX_PX) px = MAX_PX / Math.max(w, h);
        if (R && R.mode === '2d') px = Math.min(px, 640 / Math.max(w, h), 1);
        cv.width = Math.max(1, Math.round(w * px)); cv.height = Math.max(1, Math.round(h * px));
        sp = opts.spacing || Math.max(6, Math.min(11, Math.max(w, h) / 80));
        return 'resized';
      }
      return true;
    }
    function frame(now) {
      raf = 0;
      if (dead) return;
      var ok = size();
      if (ok && visible && document.visibilityState !== 'hidden') {
        if (ok === 'resized' || (!still && now - last >= FRAME_MS - 2)) {
          last = now;
          var a = performance.now();
          R.draw(s, still ? 1.4 : (now - t0) / 1000, px, sp);
          var ms = performance.now() - a;
          stats.frames++; stats.ms += ms; if (ms > stats.max) stats.max = ms; stats.mode = R.mode;
        }
      }
      if (!still || opts.rect) loop();
    }
    function loop() { if (!raf && !dead && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame); }
    function onVis() { if (document.visibilityState !== 'hidden') loop(); }

    function show() {
      if (dead || shown) return;
      shown = true;
      if (opts.before && opts.before.parentNode === target) target.insertBefore(host, opts.before); else target.appendChild(host);
      R = glRenderer(cv) || cvRenderer(cv);
      if (!R) { host.remove(); return; }
      host.setAttribute('data-mode', R.mode);
      t0 = performance.now() - (still ? 1400 : 0);
      size();
      if (still) R.draw(s, 1.4, px, sp);
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; if (visible) loop(); });
        io.observe(host);
      }
      document.addEventListener('visibilitychange', onVis);
      loop();
      /* Next frame: fade in (CSS, ease-out 250 ms). */
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (!dead) host.classList.add('is-on'); }); });
    }
    var timer = opts.delay ? setTimeout(show, opts.delay) : 0;
    if (!opts.delay) show();

    me.setProgress = function (f) { frac = f == null || !isFinite(f) ? null : Math.max(0, Math.min(1, f)); paintPill(); };
    me.setText = function (t) { label = t || label; paintPill(); };
    me.stop = function () {
      if (dead) return;
      dead = true;
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      var i = live.indexOf(me);
      if (i >= 0) live.splice(i, 1);
      if (!shown) return;
      function gone() { if (R) R.free(); R = null; if (host.parentNode) host.parentNode.removeChild(host); }
      if (!host.classList.contains('is-on') || still) { gone(); return; }
      host.classList.remove('is-on');
      host.classList.add('is-off');
      setTimeout(gone, 220);   /* the fade out is 200 ms */
    };
    live.push(me);
    return me;
  }

  LE.aiShimmer = {
    attach: attach,
    /* Draw cost per frame on this device, in ms (CPU; with measure = true the GPU work is waited for too). */
    stats: function () { return { frames: stats.frames, avg: stats.frames ? stats.ms / stats.frames : 0, max: stats.max, mode: stats.mode }; },
    resetStats: function () { stats.frames = 0; stats.ms = 0; stats.max = 0; },
    count: function () { return live.length; },
    measure: false
  };
})();
