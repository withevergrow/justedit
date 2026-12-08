/* JustEdit mockups (docs/MOCKUPS.md): LE.mockup puts a design onto the screen, poster or card of a scene photo.

   A scene is a photo (assets/photos/mockups/<id>.webp) with one or more surfaces. Each surface has four corners
   (`quad`, in scene pixels: top-left, top-right, bottom-right, bottom-left), its real proportions (`aspect`) and a mask
   picture (<id>-m<n>.webp): alpha is how much of each pixel belongs to the surface (rounded corners, a thumb over the
   glass), colour is the light that falls on it. The design is drawn flat at the surface's proportions, bent into the
   four corners (WebGL; a triangle mesh on a plain canvas where WebGL is missing), shaded, given a reflection and cut
   by the mask. Nothing here touches the network except the scene files, same origin.

   Light (docs/MOCKUPS.md, "Light and look"): the scene itself can be relit (`relight`): a scene with coloured light of
   its own (`scene.glow`, the hue of that light) has the hue turned to the colour asked for; any other scene is washed
   in that colour, as a gel over the lamp would. A design takes the light around its surface (`shade`, read from the
   photo next to each corner, so it follows a relit scene), a screen spills light onto what is near it (`glow`), and
   the finished picture can be graded (`grade`) and given effects (`fx`). All of it is plain canvas work.

   LE.mockup.manifest()                       -> Promise<{ collections, scenes }>
   LE.mockup.load(scene)                      -> Promise<loaded>   (the photo and its masks, decoded)
   LE.mockup.render(loaded, fills, opts)      -> canvas
       fills[surfaceId] = { image, fit: 'cover'|'contain'|'stretch', zoom, x, y, turn, bg }
       opts = { scale, frame, gl, into,
                light, glare, shade, glow,                       (the design: light -1..1, the rest 0..1)
                relight: { color: '#rrggbb', amount: 0..1 },     (the scene's light)
                grade: { exposure, contrast, saturation, temperature, tint, highlights, shadows },   (each -1..1)
                grain, fx: { vignette, fringe, pixels, dots, dither, glitch } }                      (each 0..1)
   LE.mockup.dominant(image)                  -> '#rrggbb' | null   (the strongest colour of a design)
   LE.mockup.frame(scene, aspectId)           -> { id, w, h, x, y, pad }   (the part of the scene a shape shows)
   LE.mockup.homography(from4, to4)           -> [9]   and project(h, x, y) -> [x, y]
   No DOM beyond canvases; no studio. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var M = LE.mockup = LE.mockup || {};
  var doc = global.document;

  M.ASPECTS = [
    { id: 'original', name: 'Original' }, { id: '1:1', name: 'Square', r: 1 }, { id: '4:5', name: 'Portrait 4:5', r: 0.8 },
    { id: '4:3', name: 'Classic 4:3', r: 4 / 3 }, { id: '3:4', name: 'Portrait 3:4', r: 3 / 4 },
    { id: '16:9', name: 'Wide 16:9', r: 16 / 9 }, { id: '9:16', name: 'Story 9:16', r: 9 / 16 }
  ];
  M.DEFAULTS = { screen: { glare: 0.22, shade: 0.2, light: 0, glow: 0.15 }, print: { glare: 0, shade: 0.45, light: 0, glow: 0 } };
  M.GRADE = ['exposure', 'contrast', 'saturation', 'temperature', 'tint', 'highlights', 'shadows'];
  M.FX = ['vignette', 'fringe', 'pixels', 'dots', 'dither', 'glitch'];

  function root() { return (doc && doc.documentElement.getAttribute('data-root')) || ''; }
  M.url = function (scene, what) {
    var base = root() + 'assets/photos/mockups/' + scene.id;
    if (what === 'thumb') return base + '-t.webp';
    if (typeof what === 'number') return base + '-m' + (what + 1) + '.webp';
    return base + '.webp';
  };

  /* ---------- manifest and files ---------- */
  var manifestP = null;
  M.manifest = function () {
    if (!manifestP) {
      manifestP = fetch(root() + 'assets/data/mockups.json').then(function (r) {
        if (!r.ok) throw new Error('The mockup scenes could not be loaded.');
        return r.json();
      }).then(clean).catch(function (e) { manifestP = null; throw e; });
    }
    return manifestP;
  };
  /* the manifest is our own file, but it is still read defensively: ids become part of file paths */
  function clean(m) {
    var out = { collections: [], scenes: [] };
    (m && m.collections || []).forEach(function (c) {
      if (c && /^[a-z][a-z0-9-]{0,39}$/.test(c.id)) out.collections.push({ id: c.id, name: String(c.name || c.id).slice(0, 60), note: String(c.note || '').slice(0, 120), sample: (c.sample || []).filter(function (x) { return /^#[0-9a-f]{6}$/i.test(x); }).slice(0, 6) });
    });
    (m && m.scenes || []).forEach(function (s) {
      if (!s || !/^[a-z][a-z0-9-]{0,39}$/.test(s.id) || !(s.w > 0) || !(s.h > 0) || !Array.isArray(s.surfaces)) return;
      var su = s.surfaces.filter(function (q) {
        return q && /^[a-z0-9-]{1,12}$/.test(q.id) && Array.isArray(q.quad) && q.quad.length === 4 && q.quad.every(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }) && q.aspect > 0;
      }).slice(0, 4).map(function (q) { return { id: q.id, kind: q.kind === 'print' ? 'print' : 'screen', aspect: +q.aspect, quad: q.quad.map(function (p) { return [+p[0], +p[1]]; }) }; });
      if (!su.length) return;
      out.scenes.push({ id: s.id, name: String(s.name || s.id).slice(0, 60), collection: String(s.collection || ''), device: String(s.device || '').slice(0, 30), w: Math.round(s.w), h: Math.round(s.h), surfaces: su, tags: (s.tags || []).map(String).slice(0, 12), glow: typeof s.glow === 'number' && isFinite(s.glow) ? ((s.glow % 360) + 360) % 360 : null });
    });
    return out;
  }
  M._clean = clean;
  /* which of the four sample designs suits a surface: wide or tall for a screen; for print a poster, a business card,
     or the wide one for a billboard */
  M.sampleFor = function (scene, su) {
    if (su.kind !== 'print') return su.aspect >= 1 ? 'wide' : 'tall';
    if (su.aspect <= 1.2) return 'poster';
    return scene && scene.device === 'business card' ? 'card' : 'wide';
  };

  function loadImg(url) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('A picture of this scene could not be loaded. Check your connection and try again.')); };
      im.src = url;
    });
  }
  var cache = [];   /* the three scenes used last stay decoded */
  M.load = function (scene) {
    for (var i = 0; i < cache.length; i++) if (cache[i].id === scene.id) { var hit = cache.splice(i, 1)[0]; cache.push(hit); return hit.p; }
    var p = Promise.all([loadImg(M.url(scene))].concat(scene.surfaces.map(function (_, k) { return loadImg(M.url(scene, k)); }))).then(function (a) {
      return { scene: scene, photo: a[0], masks: a.slice(1) };
    });
    cache.push({ id: scene.id, p: p });
    p.catch(function () { cache = cache.filter(function (c) { return c.p !== p; }); });
    while (cache.length > 3) cache.shift();
    return p;
  };
  /* a scene made in memory (tests, a person's own photo later): { scene, photo: canvas|image, masks: [canvas|image] } */
  M.loaded = function (scene, photo, masks) { return { scene: scene, photo: photo, masks: masks }; };

  /* ---------- geometry ---------- */
  function solve(A, b) {
    var n = b.length, i, j, k;
    for (i = 0; i < n; i++) {
      var p = i;
      for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      var t = A[i]; A[i] = A[p]; A[p] = t; var tb = b[i]; b[i] = b[p]; b[p] = tb;
      if (Math.abs(A[i][i]) < 1e-12) return null;
      for (j = i + 1; j < n; j++) {
        var f = A[j][i] / A[i][i];
        for (k = i; k < n; k++) A[j][k] -= f * A[i][k];
        b[j] -= f * b[i];
      }
    }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var s = b[i];
      for (j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / A[i][i];
    }
    return x;
  }
  /* the 3 x 3 matrix (row by row) that takes each `from` corner to its `to` corner */
  M.homography = function (from, to) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = from[i][0], y = from[i][1], u = to[i][0], v = to[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var h = solve(A, b);
    return h ? h.concat([1]) : null;
  };
  M.project = function (h, x, y) {
    var w = h[6] * x + h[7] * y + h[8];
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };
  function bounds(q) {
    var xs = q.map(function (p) { return p[0]; }), ys = q.map(function (p) { return p[1]; });
    return { x0: Math.min.apply(0, xs), y0: Math.min.apply(0, ys), x1: Math.max.apply(0, xs), y1: Math.max.apply(0, ys) };
  }
  function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }

  /* The part of the scene a shape shows. A shape the scene can hold with its surfaces inside is a plain crop, centred
     on them. One it cannot (a tall story from a wide laptop photo) keeps the whole scene and pads it with a blurred
     copy, so the device is never cut. */
  M.frame = function (scene, id) {
    var a = null, i;
    for (i = 0; i < M.ASPECTS.length; i++) if (M.ASPECTS[i].id === id) a = M.ASPECTS[i];
    if (!a || !a.r) return { id: 'original', x: 0, y: 0, w: scene.w, h: scene.h, pad: false, r: scene.w / scene.h };
    var r = a.r, w = Math.min(scene.w, scene.h * r), h = w / r;
    var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    scene.surfaces.forEach(function (s) { var q = bounds(s.quad); b.x0 = Math.min(b.x0, q.x0); b.y0 = Math.min(b.y0, q.y0); b.x1 = Math.max(b.x1, q.x1); b.y1 = Math.max(b.y1, q.y1); });
    var mx = (b.x1 - b.x0) * 0.16, my = (b.y1 - b.y0) * 0.16;
    if (b.x1 - b.x0 + 2 * mx > w || b.y1 - b.y0 + 2 * my > h) return { id: a.id, x: 0, y: 0, w: scene.w, h: scene.h, pad: true, r: r };
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var x = Math.max(0, Math.min(scene.w - w, cx - w / 2)), y = Math.max(0, Math.min(scene.h - h, cy - h / 2));
    return { id: a.id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), pad: false, r: r };
  };
  /* output size in pixels for a frame at a scale (1 = the photo's own pixels) */
  M.size = function (scene, fr, scale) {
    scale = scale || 1;
    if (!fr.pad) return { w: Math.round(fr.w * scale), h: Math.round(fr.h * scale) };
    var long = Math.max(scene.w, scene.h) * scale;
    return fr.r >= 1 ? { w: Math.round(long), h: Math.round(long / fr.r) } : { w: Math.round(long * fr.r), h: Math.round(long) };
  };

  /* ---------- the flat design ---------- */
  function canvas(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function pot(n) { var p = 64; while (p < n && p < 4096) p *= 2; return p; }
  function imgSize(im) { return { w: im.naturalWidth || im.videoWidth || im.width, h: im.naturalHeight || im.videoHeight || im.height }; }

  /* The design as the surface sees it, stretched onto a power-of-two canvas (so WebGL 1 can mip-map it). */
  function flat(surface, fill, pxW, pxH, light, cast, shade) {
    var w = pot(pxW), h = pot(pxH), c = canvas(w, h), x = c.getContext('2d');
    var a = surface.aspect, vw = 1000 * (a >= 1 ? 1 : a), vh = 1000 * (a >= 1 ? 1 / a : 1);   /* a virtual surface with true proportions */
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.setTransform(w / vw, 0, 0, h / vh, 0, 0);
    var kind = surface.kind;
    x.fillStyle = fill && fill.image ? (fill.bg || (kind === 'print' ? '#FFFFFF' : '#0B0B0D')) : '#FFFFFF';
    x.fillRect(0, 0, vw, vh);
    if (fill && fill.image) {
      var s = imgSize(fill.image), turn = ((Math.round((fill.turn || 0) / 90) % 4) + 4) % 4;
      var iw = turn % 2 ? s.h : s.w, ih = turn % 2 ? s.w : s.h, zoom = Math.max(0.2, Math.min(8, fill.zoom || 1));
      var fit = fill.fit || 'cover', dw, dh;
      if (fit === 'stretch') { dw = vw * zoom; dh = vh * zoom; }
      else { var k = (fit === 'contain' ? Math.min(vw / iw, vh / ih) : Math.max(vw / iw, vh / ih)) * zoom; dw = iw * k; dh = ih * k; }
      var ox = (vw - dw) / 2 + (fill.x || 0) * Math.abs(vw - dw) / 2, oy = (vh - dh) / 2 + (fill.y || 0) * Math.abs(vh - dh) / 2;
      x.save();
      x.beginPath(); x.rect(0, 0, vw, vh); x.clip();
      x.translate(ox + dw / 2, oy + dh / 2);
      x.rotate(turn * Math.PI / 2);
      if (turn % 2) x.drawImage(fill.image, -dh / 2, -dw / 2, dh, dw); else x.drawImage(fill.image, -dw / 2, -dh / 2, dw, dh);
      x.restore();
      if (light) {   /* brighter: screened with white; dimmer: black laid over */
        x.globalCompositeOperation = light > 0 ? 'screen' : 'source-over';
        x.fillStyle = light > 0 ? 'rgba(255,255,255,' + Math.min(0.6, light * 0.6) + ')' : 'rgba(0,0,0,' + Math.min(0.7, -light * 0.7) + ')';
        x.fillRect(0, 0, vw, vh);
        x.globalCompositeOperation = 'source-over';
      }
      if (cast && shade > 0) {   /* the light of the scene, corner by corner */
        x.globalCompositeOperation = 'multiply';
        x.drawImage(castCanvas(cast, Math.min(1, shade)), 0, 0, vw, vh);
        x.globalCompositeOperation = 'source-over';
      }
    }
    return c;
  }

  /* ---------- the warp ---------- */
  var glState = null;
  function glInit() {
    if (glState !== null) return glState;
    glState = false;
    try {
      var c = canvas(16, 16), gl = c.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }) || c.getContext('experimental-webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
      if (!gl) return false;
      var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!hp || hp.precision < 23) return false;
      var vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
      var fs = 'precision highp float;uniform sampler2D t;uniform mat3 h;uniform float H;void main(){vec3 q=h*vec3(gl_FragCoord.x,H-gl_FragCoord.y,1.);' +
        'if(q.z<=0.){gl_FragColor=vec4(0.);return;}vec2 uv=clamp(q.xy/q.z,0.,1.);gl_FragColor=vec4(texture2D(t,uv).rgb,1.);}';
      var mk = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader'); return s; };
      var pr = gl.createProgram();
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(pr, 'p');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      var ani = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      c.addEventListener('webglcontextlost', function () { glState = null; });
      glState = { c: c, gl: gl, uh: gl.getUniformLocation(pr, 'h'), uH: gl.getUniformLocation(pr, 'H'), ani: ani, max: Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), (gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096])[0]) };
    } catch (e) { glState = false; }
    return glState;
  }
  /* `src` drawn into `quad` (pixels of a w x h canvas). Returns a canvas of that size, or null when WebGL cannot. */
  function warpGL(src, quad, w, h) {
    var g = glInit();
    if (!g || w > g.max || h > g.max) return null;
    var gl = g.gl, hm = M.homography(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    if (!hm) return null;
    try {
      if (g.c.width !== w || g.c.height !== h) { g.c.width = w; g.c.height = h; }
      gl.viewport(0, 0, w, h);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (g.ani) gl.texParameterf(gl.TEXTURE_2D, g.ani.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(g.ani.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
      /* GLSL matrices are column by column */
      gl.uniformMatrix3fv(g.uh, false, new Float32Array([hm[0], hm[3], hm[6], hm[1], hm[4], hm[7], hm[2], hm[5], hm[8]]));
      gl.uniform1f(g.uH, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) return null;
      return g.c;
    } catch (e) { return null; }
  }
  /* The same on a plain canvas: the surface cut into small triangles, each drawn with its own straight transform. */
  function warpMesh(src, quad, w, h) {
    var out = canvas(w, h), x = out.getContext('2d'), n = 28, hm = M.homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad);
    if (!hm) return out;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    var sw = src.width, sh = src.height, i, j, P = [];
    for (j = 0; j <= n; j++) { P.push([]); for (i = 0; i <= n; i++) P[j].push(M.project(hm, i / n, j / n)); }
    function tri(a, b, c, sa, sb, sc) {
      /* grow the triangle a little so neighbours overlap and no seam shows */
      var cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
      function g(p) { var dx = p[0] - cx, dy = p[1] - cy, d = Math.sqrt(dx * dx + dy * dy) || 1; return [p[0] + dx / d * 0.8, p[1] + dy / d * 0.8]; }
      var A = g(a), B = g(b), C = g(c);
      var den = (sa[0] * (sb[1] - sc[1]) + sb[0] * (sc[1] - sa[1]) + sc[0] * (sa[1] - sb[1]));
      if (Math.abs(den) < 1e-9) return;
      var m11 = (a[0] * (sb[1] - sc[1]) + b[0] * (sc[1] - sa[1]) + c[0] * (sa[1] - sb[1])) / den;
      var m12 = (a[0] * (sc[0] - sb[0]) + b[0] * (sa[0] - sc[0]) + c[0] * (sb[0] - sa[0])) / den;
      var m21 = (a[1] * (sb[1] - sc[1]) + b[1] * (sc[1] - sa[1]) + c[1] * (sa[1] - sb[1])) / den;
      var m22 = (a[1] * (sc[0] - sb[0]) + b[1] * (sa[0] - sc[0]) + c[1] * (sb[0] - sa[0])) / den;
      var dx = a[0] - m11 * sa[0] - m12 * sa[1], dy = a[1] - m21 * sa[0] - m22 * sa[1];
      x.save();
      x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(C[0], C[1]); x.closePath(); x.clip();
      x.setTransform(m11, m21, m12, m22, dx, dy);
      x.drawImage(src, 0, 0);
      x.restore();
    }
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var s00 = [i / n * sw, j / n * sh], s10 = [(i + 1) / n * sw, j / n * sh], s11 = [(i + 1) / n * sw, (j + 1) / n * sh], s01 = [i / n * sw, (j + 1) / n * sh];
      tri(P[j][i], P[j][i + 1], P[j + 1][i + 1], s00, s10, s11);
      tri(P[j][i], P[j + 1][i + 1], P[j + 1][i], s00, s11, s01);
    }
    return out;
  }
  M.webgl = function () { return !!glInit(); };

  /* ---------- colour ---------- */
  function clamp(v, lo, hi) { v = +v; return v > lo ? (v < hi ? v : hi) : lo; }   /* not a number becomes lo */
  function amt(v) { return clamp(v, 0, 1); }
  function rgbOf(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hexOf(r, g, b) { return '#' + [r, g, b].map(function (v) { v = Math.round(clamp(v, 0, 255)).toString(16); return v.length < 2 ? '0' + v : v; }).join(''); }
  function toHsl(r, g, b) {   /* 0..255 in, each of [h, s, l] 0..1 out */
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
    }
    return [h, s, l];
  }
  function hue2(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
  function fromHsl(h, s, l) { var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [hue2(p, q, h + 1 / 3) * 255, hue2(p, q, h) * 255, hue2(p, q, h - 1 / 3) * 255]; }

  /* The strongest colour of a picture, for "match my design": the fullest hue, as a clear mid-bright colour.
     null when the picture is grey all over. */
  M.dominant = function (image) {
    try {
      var n = 24, c = canvas(n, n), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(image, 0, 0, n, n);
      var d = x.getImageData(0, 0, n, n).data, bins = [], i, k, best = 0, bw = -1;
      for (k = 0; k < 24; k++) bins.push([0, 0, 0, 0]);
      for (i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        var t = toHsl(d[i], d[i + 1], d[i + 2]), w = t[1] * (1 - Math.abs(2 * t[2] - 1)), b = bins[Math.floor(t[0] * 24) % 24];
        b[0] += w; b[1] += d[i] * w; b[2] += d[i + 1] * w; b[3] += d[i + 2] * w;
      }
      for (k = 0; k < 24; k++) { var sum = bins[(k + 23) % 24][0] + 2 * bins[k][0] + bins[(k + 1) % 24][0]; if (sum > bw) { bw = sum; best = k; } }
      if (bins[best][0] < 6) return null;
      var m = bins[best], hs = toHsl(m[1] / m[0], m[2] / m[0], m[3] / m[0]), out = fromHsl(hs[0], Math.max(0.62, hs[1]), clamp(hs[2], 0.46, 0.62));
      return hexOf(out[0], out[1], out[2]);
    } catch (e) { return null; }
  };

  /* ---------- the scene's light ---------- */
  /* What to do to the photo for a light colour: turn the hue of a scene that has coloured light of its own, wash any
     other scene in the colour. null when there is nothing to do. */
  function relightPlan(scene, re) {
    var c = re && rgbOf(re.color), a = re ? amt(re.amount == null ? 0.8 : re.amount) : 0;
    if (!c || !(a > 0)) return null;
    var t = toHsl(c[0], c[1], c[2]);
    if (scene.glow != null) {
      var dh = t[1] < 0.03 ? 0 : t[0] - scene.glow / 360;
      dh -= Math.floor(dh);
      return { mode: 'hue', dh: dh, ks: Math.min(1.15, t[1] / 0.85), a: Math.min(1, a * 1.25), key: 'h' + c.join(',') + '|' + a.toFixed(3) };
    }
    var top = Math.max(c[0], c[1], c[2]);
    if (top < 8) return null;
    var k = a * 0.7, m = c.map(function (v) { return 1 + (v / top - 1) * k; }), gain = 1 / (0.4 + 0.6 * (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]));
    return { mode: 'wash', m: m.map(function (v) { return v * gain; }), key: 'w' + c.join(',') + '|' + a.toFixed(3) };
  }
  function relightPixels(d, plan) {
    var i, n = d.length;
    if (plan.mode === 'wash') {
      var lr = new Uint8ClampedArray(256), lg = new Uint8ClampedArray(256), lb = new Uint8ClampedArray(256);
      for (i = 0; i < 256; i++) { lr[i] = i * plan.m[0]; lg[i] = i * plan.m[1]; lb[i] = i * plan.m[2]; }
      for (i = 0; i < n; i += 4) { d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]]; }
      return;
    }
    var dh = plan.dh, ks = plan.ks, a = plan.a;
    for (i = 0; i < n; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b), dd = mx - mn;
      if (dd < 4) continue;   /* grey stays grey */
      var sum = mx + mn, l = sum / 510, s = sum > 255 ? dd / (510 - sum) : dd / sum, h;
      if (mx === r) h = (g - b) / dd + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / dd + 2; else h = (r - g) / dd + 4;
      h = h / 6 + dh; if (h >= 1) h -= 1;
      s *= ks; if (s > 1) s = 1;
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
      d[i] = r + (hue2(p, q, h + 1 / 3) * 255 - r) * a;
      d[i + 1] = g + (hue2(p, q, h) * 255 - g) * a;
      d[i + 2] = b + (hue2(p, q, h - 1 / 3) * 255 - b) * a;
    }
  }
  /* the photo in its new light, at the width it will be drawn (never more than its own); the last one is kept */
  function relit(loaded, plan, w) {
    var s = imgSize(loaded.photo);
    w = Math.max(16, Math.min(s.w, Math.round(w)));
    var h = Math.max(1, Math.round(w * s.h / s.w)), key = plan.key + '|' + w, hit = loaded._relit;
    if (hit && hit.key === key) return hit.c;
    var c = hit ? hit.c : doc.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(loaded.photo, 0, 0, w, h);
    var id = x.getImageData(0, 0, w, h);
    relightPixels(id.data, plan);
    x.putImageData(id, 0, 0);
    loaded._relit = { key: key, c: c };
    return c;
  }
  /* a small copy of the photo as drawn, to read the light around a surface from */
  function ambientOf(loaded, photo, key) {
    var hit = loaded._amb;
    if (hit && hit.key === key) return hit;
    var s = loaded.scene, w = 96, h = Math.max(8, Math.round(96 * s.h / s.w)), c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(photo, 0, 0, w, h);
    return (loaded._amb = { key: key, w: w, h: h, d: x.getImageData(0, 0, w, h).data });
  }
  /* The light next to each corner of a surface (top-left, top-right, bottom-right, bottom-left), each channel 0..1
     against the brightest of the four: a design multiplied by it is darker and tinted where the scene is. */
  function castOf(amb, scene, su) {
    var q = su.quad, cx = 0, cy = 0, ref = 60, cols = [];
    q.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
    q.forEach(function (p) {
      var px = Math.round(clamp((p[0] + (p[0] - cx) * 0.4) / scene.w * amb.w, 1, amb.w - 2)), py = Math.round(clamp((p[1] + (p[1] - cy) * 0.4) / scene.h * amb.h, 1, amb.h - 2));
      var r = 0, g = 0, b = 0, i, j, o;
      for (j = -1; j <= 1; j++) for (i = -1; i <= 1; i++) { o = ((py + j) * amb.w + px + i) * 4; r += amb.d[o]; g += amb.d[o + 1]; b += amb.d[o + 2]; }
      cols.push([r / 9, g / 9, b / 9]); ref = Math.max(ref, r / 9, g / 9, b / 9);
    });
    return cols.map(function (c) { return c.map(function (v) { return Math.sqrt(Math.min(1, v / ref)); }); });
  }
  function castCanvas(cast, amount) {
    var n = 8, c = canvas(n, n), x = c.getContext('2d'), id = x.createImageData(n, n), d = id.data, i, j, k;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var u = i / (n - 1), v = j / (n - 1), o = (j * n + i) * 4;
      for (k = 0; k < 3; k++) {
        var top = cast[0][k] + (cast[1][k] - cast[0][k]) * u, bot = cast[3][k] + (cast[2][k] - cast[3][k]) * u;
        d[o + k] = 255 * (1 + (top + (bot - top) * v - 1) * amount);
      }
      d[o + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  /* A screen lights what is near it: the surface's shape, blurred, in the design's average colour, screened onto the
     picture underneath. A shadow drawn far off to one side is the blur every browser has. */
  function spill(x, layer, bx, by, src, amount) {
    if (!(amount > 0)) return;
    var one = canvas(1, 1), ox = one.getContext('2d', { willReadFrequently: true });
    ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
    ox.drawImage(src, 0, 0, 1, 1);
    var c = ox.getImageData(0, 0, 1, 1).data, far = 20000;
    x.save();
    x.globalCompositeOperation = 'screen';
    x.shadowColor = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.min(1, amount * 0.95).toFixed(3) + ')';
    x.shadowBlur = Math.max(layer.width, layer.height) * 0.22;
    x.shadowOffsetX = far;
    x.drawImage(layer, bx - far, by);
    x.restore();
  }

  /* ---------- reflection and grain ---------- */
  function glare(x, quad, amount) {
    if (!(amount > 0)) return;
    var hm = M.homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad);
    if (!hm) return;
    function P(u, v) { return M.project(hm, u, v); }
    var a = P(0, 0), b = P(1, 1), g = x.createLinearGradient(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.62 * amount) + ')');
    g.addColorStop(0.55, 'rgba(255,255,255,' + (0.16 * amount) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.save();
    /* glass falls off away from the light: without this a reflection cannot show on a white design */
    var far = x.createLinearGradient(a[0], a[1], b[0], b[1]);
    far.addColorStop(0.25, 'rgba(0,0,0,0)');
    far.addColorStop(1, 'rgba(0,0,0,' + (0.2 * amount) + ')');
    x.fillStyle = far;
    x.beginPath(); [P(0, 0), P(1, 0), P(1, 1), P(0, 1)].forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); x.fill();
    x.globalCompositeOperation = 'screen';
    x.fillStyle = g;
    x.beginPath(); [P(0, 0), P(1, 0), P(1, 1), P(0, 1)].forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); x.fill();
    /* a slanted sheen, as from a window */
    var band = [P(0.5, 0), P(0.82, 0), P(0.38, 1), P(0.06, 1)];
    x.fillStyle = 'rgba(255,255,255,' + (0.2 * amount) + ')';
    x.beginPath(); band.forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); x.fill();
    x.restore();
  }
  var grainTile = null;
  function grain(x, w, h, amount) {
    if (!(amount > 0)) return;
    if (!grainTile) {
      grainTile = canvas(192, 192);
      var gx = grainTile.getContext('2d'), d = gx.createImageData(192, 192), s = 12345, i;
      for (i = 0; i < d.data.length; i += 4) { s = (s * 1664525 + 1013904223) >>> 0; var v = 48 + ((s >>> 24) / 255) * 160; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      gx.putImageData(d, 0, 0);
    }
    var p = x.createPattern(grainTile, 'repeat'), u = Math.max(w, h) / 1536;
    try { if (u > 1.2 && p.setTransform && global.DOMMatrix) p.setTransform(new global.DOMMatrix().scale(u)); } catch (e) {}
    x.save();
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = Math.min(1, amount) * 0.6;
    x.fillStyle = p;
    x.fillRect(0, 0, w, h);
    x.restore();
  }

  /* ---------- the finished picture: grade and effects ---------- */
  /* one curve per colour channel: exposure, warmth and tint, contrast, then highlights and shadows */
  function curves(g) {
    var e = clamp(g.exposure || 0, -1, 1), c = clamp(g.contrast || 0, -1, 1), t = clamp(g.temperature || 0, -1, 1), ti = clamp(g.tint || 0, -1, 1), hi = clamp(g.highlights || 0, -1, 1), sh = clamp(g.shadows || 0, -1, 1);
    if (!e && !c && !t && !ti && !hi && !sh) return null;
    var ex = Math.pow(2, e * 1.3), cc = c >= 0 ? 1 + c * 0.9 : 1 + c * 0.6;
    var gain = [ex * (1 + 0.2 * t + 0.1 * ti), ex * (1 + 0.02 * t - 0.12 * ti), ex * (1 - 0.2 * t + 0.1 * ti)];
    return gain.map(function (k) {
      var lut = new Uint8ClampedArray(256), i, v;
      for (i = 0; i < 256; i++) {
        v = clamp((i / 255 * k - 0.5) * cc + 0.5, 0, 1);
        v += 0.24 * 4 * (hi * v * v * (1 - v) + sh * v * (1 - v) * (1 - v));
        lut[i] = v * 255;
      }
      return lut;
    });
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  /* colours pulled apart towards the edges (fringe), and bands knocked sideways (glitch) */
  function channelFx(x, W, H, fringe, glitch) {
    var src = canvas(W, H), sx = src.getContext('2d');
    sx.drawImage(x.canvas, 0, 0);
    x.save();
    if (fringe > 0) {
      var ch = canvas(W, H), cx = ch.getContext('2d'), e = fringe * 0.014;
      x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      [['#ff0000', 1 + 2 * e], ['#00ff00', 1 + e], ['#0000ff', 1]].forEach(function (c) {
        cx.globalCompositeOperation = 'source-over'; cx.drawImage(src, 0, 0);
        cx.globalCompositeOperation = 'multiply'; cx.fillStyle = c[0]; cx.fillRect(0, 0, W, H);
        x.globalCompositeOperation = 'lighter';
        x.drawImage(ch, (W - W * c[1]) / 2, (H - H * c[1]) / 2, W * c[1], H * c[1]);
      });
      if (glitch > 0) { sx.globalCompositeOperation = 'copy'; sx.drawImage(x.canvas, 0, 0); sx.globalCompositeOperation = 'source-over'; }
    }
    if (glitch > 0) {
      var rnd = rng(20261128), n = 4 + Math.round(glitch * 10), k, band = canvas(W, 8), bx = band.getContext('2d');
      for (k = 0; k < n; k++) {
        var y = Math.floor(rnd() * H), h = Math.max(2, Math.floor((0.012 + rnd() * 0.07) * H)), dx = Math.round((rnd() - 0.5) * 2 * glitch * 0.09 * W) || 2, o = Math.max(1, Math.round(glitch * 0.012 * W));
        if (y + h > H) h = H - y;
        x.globalCompositeOperation = 'source-over';
        if (k % 2) {   /* a plain band, wrapped round */
          x.drawImage(src, 0, y, W, h, dx, y, W, h);
          x.drawImage(src, 0, y, W, h, dx + (dx > 0 ? -W : W), y, W, h);
          continue;
        }
        x.fillStyle = '#000'; x.fillRect(0, y, W, h);   /* a band with its red pushed one way and the rest the other */
        [['#ff0000', dx + o], ['#00ffff', dx - o]].forEach(function (c) {
          band.width = W; band.height = h;
          bx.drawImage(src, 0, y, W, h, 0, 0, W, h);
          bx.globalCompositeOperation = 'multiply'; bx.fillStyle = c[0]; bx.fillRect(0, 0, W, h);
          x.globalCompositeOperation = 'lighter';
          x.drawImage(band, c[1], y); x.drawImage(band, c[1] + (c[1] > 0 ? -W : W), y);
        });
      }
    }
    x.restore();
  }
  function pixelate(x, W, H, block) {
    var sw = Math.max(4, Math.round(W / block)), sh = Math.max(4, Math.round(H / block)), c = canvas(sw, sh), cx = c.getContext('2d');
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
    cx.drawImage(x.canvas, 0, 0, sw, sh);
    x.save(); x.globalCompositeOperation = 'copy'; x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, W, H); x.restore();
    return { sw: sw, sh: sh };
  }
  /* Sizes follow the picture (u is 1 at 1536 pixels on the long side), so a larger export looks like the preview. */
  function finish(x, W, H, opts) {
    var g = opts.grade || {}, f = opts.fx || {}, u = Math.max(W, H) / 1536;
    var fringe = amt(f.fringe), glitch = amt(f.glitch), pixels = amt(f.pixels), dither = amt(f.dither), dots = amt(f.dots), vig = amt(f.vignette);
    if (fringe || glitch) channelFx(x, W, H, fringe, glitch);
    var cell = dither ? Math.max(1, Math.round(u * (1 + 2 * dither))) : 0, block = pixels ? u * (3 + 37 * pixels) : 0, grid = null;
    if (cell > 1 && block < cell) block = cell;
    if (block > 1.01) grid = pixelate(x, W, H, block);
    var lut = curves(g), sat = clamp(g.saturation || 0, -1, 1);
    if (lut || sat || dither || dots || vig) {
      var id = x.getImageData(0, 0, W, H), d = id.data, i = 0, xx, y, r, gg, b, l, sf = 1 + sat;
      var LR = lut && lut[0], LG = lut && lut[1], LB = lut && lut[2];
      var DX = null, DY = null, levels = Math.round(8 - 6 * dither), VX = null, VY = null, VT = null, dc = u * (5 + 19 * dots), dm = Math.min(1, dots * 2.5);
      if (dither) {
        DX = new Uint8Array(W); DY = new Uint8Array(H);
        for (xx = 0; xx < W; xx++) DX[xx] = (grid ? Math.floor(xx * grid.sw / W) : xx) & 3;
        for (y = 0; y < H; y++) DY[y] = ((grid ? Math.floor(y * grid.sh / H) : y) & 3) * 4;
      }
      if (vig) {
        VX = new Float32Array(W); VY = new Float32Array(H); VT = new Float32Array(1025);
        for (xx = 0; xx < W; xx++) { l = (xx + 0.5) / W * 2 - 1; VX[xx] = l * l; }
        for (y = 0; y < H; y++) { l = (y + 0.5) / H * 2 - 1; VY[y] = l * l; }
        for (xx = 0; xx <= 1024; xx++) { l = clamp((Math.sqrt(xx / 512) - 0.5) / 0.85, 0, 1); VT[xx] = 1 - vig * 0.8 * l * l * (3 - 2 * l); }
      }
      for (y = 0; y < H; y++) {
        for (xx = 0; xx < W; xx++, i += 4) {
          r = d[i]; gg = d[i + 1]; b = d[i + 2];
          if (lut) { r = LR[r]; gg = LG[gg]; b = LB[b]; }
          if (sat) {
            l = 0.299 * r + 0.587 * gg + 0.114 * b;
            r = l + (r - l) * sf; gg = l + (gg - l) * sf; b = l + (b - l) * sf;
            r = r < 0 ? 0 : r > 255 ? 255 : r; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; b = b < 0 ? 0 : b > 255 ? 255 : b;
          }
          if (dither) {
            l = (BAYER[DY[y] + DX[xx]] + 0.5) / 16;
            r = Math.min(levels - 1, Math.floor(r / 255 * (levels - 1) + l)) * 255 / (levels - 1);
            gg = Math.min(levels - 1, Math.floor(gg / 255 * (levels - 1) + l)) * 255 / (levels - 1);
            b = Math.min(levels - 1, Math.floor(b / 255 * (levels - 1) + l)) * 255 / (levels - 1);
          }
          if (dots) {   /* a dot screen at 45 degrees: dots grow with the light until they join */
            var xr = (xx + y) * 0.70710678 / dc, yr = (xx - y) * 0.70710678 / dc;
            xr -= Math.floor(xr) + 0.5; yr -= Math.floor(yr) + 0.5;
            l = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;
            l = clamp((0.2 + 0.9 * Math.sqrt(l) - Math.sqrt(xr * xr + yr * yr) * 1.41421356) * dc * 0.5 + 0.5, 0, 1);
            l = 1 + (0.4 + 0.95 * l - 1) * dm;
            r *= l; gg *= l; b *= l;
          }
          if (vig) { l = VT[Math.floor((VX[xx] + VY[y]) * 512)]; r *= l; gg *= l; b *= l; }
          d[i] = r; d[i + 1] = gg; d[i + 2] = b;
        }
      }
      x.putImageData(id, 0, 0);
    }
    grain(x, W, H, opts.grain || 0);
  }
  /* a soft copy of the photo behind a padded frame: shrunk small and stretched back, which blurs on every browser */
  function backdrop(x, photo, W, H) {
    var s = imgSize(photo), k = Math.max(W / s.w, H / s.h) * 1.12, t = canvas(48, Math.max(8, Math.round(48 * H / W))), tx = t.getContext('2d');
    tx.imageSmoothingQuality = 'high';
    var dw = s.w * k, dh = s.h * k;
    tx.drawImage(photo, (W - dw) / 2 * t.width / W, (H - dh) / 2 * t.height / H, dw * t.width / W, dh * t.height / H);
    var t2 = canvas(t.width * 4, t.height * 4), t2x = t2.getContext('2d');
    t2x.imageSmoothingQuality = 'high'; t2x.drawImage(t, 0, 0, t2.width, t2.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(t2, 0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 0, W, H);
  }

  /* ---------- render ---------- */
  M.render = function (loaded, fills, opts) {
    opts = opts || {}; fills = fills || {};
    var scene = loaded.scene, fr = opts.frame || M.frame(scene, 'original'), size = M.size(scene, fr, opts.scale || 1);
    var W = size.w, H = size.h, out = opts.into || canvas(W, H);
    if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
    var x = out.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    /* k: output pixels per scene pixel; (ox, oy): where the scene's corner lands */
    var k, ox, oy;
    if (fr.pad) { k = Math.min(W / scene.w, H / scene.h) * 0.92; ox = (W - scene.w * k) / 2; oy = (H - scene.h * k) / 2; }
    else { k = W / fr.w; ox = -fr.x * k; oy = -fr.y * k; }
    var plan = relightPlan(scene, opts.relight), photo = plan ? relit(loaded, plan, Math.ceil(scene.w * k)) : loaded.photo;
    var amb = ambientOf(loaded, photo, plan ? plan.key : 'base');
    if (fr.pad) {
      backdrop(x, photo, W, H);
      x.save(); x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = 40 * k * (scene.w / 1500); x.shadowOffsetY = 12 * k;
      x.fillStyle = '#000'; x.fillRect(ox, oy, scene.w * k, scene.h * k); x.restore();
    }
    x.drawImage(photo, ox, oy, scene.w * k, scene.h * k);
    scene.surfaces.forEach(function (su, i) {
      var fill = fills[su.id], def = M.DEFAULTS[su.kind] || M.DEFAULTS.screen;
      var q = su.quad.map(function (p) { return [p[0] * k + ox, p[1] * k + oy]; }), b = bounds(q);
      var pad = 3, bx = Math.floor(b.x0) - pad, by = Math.floor(b.y0) - pad, bw = Math.ceil(b.x1) + pad - bx, bh = Math.ceil(b.y1) + pad - by;
      if (bw < 2 || bh < 2) return;
      var lq = q.map(function (p) { return [p[0] - bx, p[1] - by]; });
      var top = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), side = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
      var has = !!(fill && fill.image), shade = opts.shade != null ? amt(opts.shade) : def.shade;
      var src = flat(su, fill, top * 1.5, side * 1.5, has ? (opts.light != null ? opts.light : def.light) : 0, has && shade > 0 ? castOf(amb, scene, su) : null, shade);
      var layer = canvas(bw, bh), lx = layer.getContext('2d');
      lx.imageSmoothingEnabled = true; lx.imageSmoothingQuality = 'high';
      var warped = opts.gl === false ? null : warpGL(src, lq, bw, bh);
      lx.drawImage(warped || warpMesh(src, lq, bw, bh), 0, 0);
      var mask = loaded.masks[i], mw = scene.w * k, mh = scene.h * k, mxo = ox - bx, myo = oy - by;
      if (mask && shade > 0) {   /* any shading the mask itself carries (a fold, a shadow across the surface) */
        lx.globalCompositeOperation = 'multiply'; lx.globalAlpha = Math.min(1, shade * 2);
        lx.drawImage(mask, mxo, myo, mw, mh);
        lx.globalAlpha = 1; lx.globalCompositeOperation = 'source-over';
      }
      if (has) glare(lx, lq, opts.glare != null ? amt(opts.glare) : def.glare);
      if (mask) { lx.globalCompositeOperation = 'destination-in'; lx.drawImage(mask, mxo, myo, mw, mh); lx.globalCompositeOperation = 'source-over'; }
      if (has) spill(x, layer, bx, by, src, opts.glow != null ? amt(opts.glow) : def.glow);
      x.drawImage(layer, bx, by);
    });
    finish(x, W, H, opts);
    return out;
  };

  /* where each surface sits in a rendered frame, as fractions of the output (for the studio's click targets) */
  M.layout = function (scene, fr) {
    fr = fr || M.frame(scene, 'original');
    var s = M.size(scene, fr, 1), k, ox, oy;
    if (fr.pad) { k = Math.min(s.w / scene.w, s.h / scene.h) * 0.92; ox = (s.w - scene.w * k) / 2; oy = (s.h - scene.h * k) / 2; }
    else { k = s.w / fr.w; ox = -fr.x * k; oy = -fr.y * k; }
    return scene.surfaces.map(function (su) { return { id: su.id, kind: su.kind, quad: su.quad.map(function (p) { return [(p[0] * k + ox) / s.w, (p[1] * k + oy) / s.h]; }) }; });
  };

  M.toBlob = function (c, type, quality) {
    return new Promise(function (res, rej) {
      c.toBlob(function (b) { if (b) res(b); else rej(new Error('This picture could not be saved. Try a smaller size.')); }, type || 'image/png', quality);
    });
  };
})(window);
