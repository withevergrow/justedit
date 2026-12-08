/* JustEdit 3D objects: every model, built from code (our own art, released with the app). scripts/build-3d.js turns
   each one into assets/data/3d/models/<id>.glb plus a thumbnail. Conventions:
   - y is up, the front faces +z, about 2 units across (the build normalises to the unit sphere).
   - Material names are roles: main and accent take the person's colours; detail, white and ink keep their colour but
     follow the finish (glossy, matte, clay); gold and silver are metal; glass is always glass. Colour = the default. */
export function library(THREE, X) {
  const { RoundedBoxGeometry } = X;   /* X.mergeVertices too */
  const D = Math.PI / 180;
  const C = {
    yellow: '#FFC53A', orange: '#FF8A3D', coral: '#FF5E62', red: '#EE3B4C', pink: '#FF78B2', rose: '#FFB8D2', purple: '#7B5CFF',
    lilac: '#B6A2FF', blue: '#3B7BFF', sky: '#5CC6FF', teal: '#1FC2A7', mint: '#86E3C8', green: '#35C46A', leaf: '#4DB84A',
    lime: '#B5E15A', ink: '#24212F', white: '#F5F5F8', grey: '#C7CBD6', gold: '#F1B23B', brown: '#9A5A33', choc: '#6A3A22',
    cream: '#FFE5BD', tan: '#E6B276', silver: '#D6DAE3', cloud: '#EEF3FF', navy: '#2B3A8C'
  };
  const mats = {};
  function m(role, color) { const k = role + color; if (!mats[k]) { mats[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color) }); mats[k].name = role; } return mats[k]; }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function mesh(geo, mat, o = {}) {
    let obj;
    if (Array.isArray(geo)) { obj = new THREE.Group(); geo.forEach((g) => obj.add(new THREE.Mesh(g, mat))); } else obj = new THREE.Mesh(geo, mat);
    if (o.p) obj.position.set(o.p[0], o.p[1], o.p[2]);
    if (o.r) obj.rotation.set(o.r[0] * D, o.r[1] * D, o.r[2] * D, o.o || 'XYZ');
    if (o.s != null) { if (typeof o.s === 'number') obj.scale.setScalar(o.s); else obj.scale.set(o.s[0], o.s[1], o.s[2]); }
    return obj;
  }
  function grp(list, o = {}) { const g = new THREE.Group(); list.flat(4).forEach((c) => c && g.add(c)); return place(g, o); }
  function place(obj, o) {
    if (o.p) obj.position.set(o.p[0], o.p[1], o.p[2]);
    if (o.r) obj.rotation.set(o.r[0] * D, o.r[1] * D, o.r[2] * D, o.o || 'XYZ');
    if (o.s != null) { if (typeof o.s === 'number') obj.scale.setScalar(o.s); else obj.scale.set(o.s[0], o.s[1], o.s[2]); }
    return obj;
  }

  /* ---------- geometry helpers ---------- */
  const sphere = (r = 1, w = 48, h = 32) => new THREE.SphereGeometry(r, w, h);
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  const torus = (R, r, rs = 20, ts = 64, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rs, ts, arc);
  function arc(cx, cy, r, a0, a1, n) { const out = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * D; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out; }
  function lathe(pts, seg = 56, phi0 = 0, phiL = Math.PI * 2) { return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p[0]), p[1])), seg, phi0, phiL); }
  /* A cylinder with rounded rims (lathe), axis y. */
  function rcyl(r, h, b, seg = 56) {
    b = Math.min(b, r * 0.95, h / 2);
    return lathe([[0, -h / 2]].concat(arc(r - b, -h / 2 + b, b, -90, 0, 5), arc(r - b, h / 2 - b, b, 0, 90, 5), [[0, h / 2]]), seg);
  }
  /* A smooth profile through points (Catmull-Rom), for lathes. */
  function smooth(pts, n = 40) { const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(p[0], p[1]))); return c.getPoints(n).map((v) => [v.x, v.y]); }
  function ex(shape, depth = 0.36, bev = 0.12, o = {}) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bev > 0, bevelThickness: o.bt != null ? o.bt : bev, bevelSize: bev, bevelSegments: o.bs || 5, curveSegments: o.cs || 8, steps: 1 });
    g.translate(0, 0, -depth / 2);
    if (bev > 0 && !o.hard) return smoothNormals(g);
    return g;
  }
  /* Extrusions come with a normal per face; welding the corners and averaging gives the soft, moulded look. */
  function smoothNormals(g) {
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const w = X.mergeVertices(g, 1e-4);
    w.computeVertexNormals();
    return w;
  }
  function tube(pts, r, o = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2] || 0)), !!o.closed, o.type || 'catmullrom', o.tension != null ? o.tension : 0.5);
    const g = new THREE.TubeGeometry(curve, o.seg || 64, r, o.rs || 14, !!o.closed);
    if (o.closed || o.open) return g;
    const a = new THREE.SphereGeometry(r, 14, 10), b = new THREE.SphereGeometry(r, 14, 10);
    const p0 = curve.getPoint(0), p1 = curve.getPoint(1);
    a.translate(p0.x, p0.y, p0.z); b.translate(p1.x, p1.y, p1.z);
    return [g, a, b];
  }
  function arc3(cx, cy, r, a0, a1, n, z = 0) { return arc(cx, cy, r, a0, a1, n).map((p) => [p[0], p[1], z]); }
  /* A closed polygon with rounded corners (one radius, or one per corner). */
  function roundPoly(pts, rad) {
    const sh = new THREE.Shape(), n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const r = Math.min(Array.isArray(rad) ? rad[i] : rad, da / 2, db / 2);
      const p1 = [p[0] + (a[0] - p[0]) * r / da, p[1] + (a[1] - p[1]) * r / da], p2 = [p[0] + (b[0] - p[0]) * r / db, p[1] + (b[1] - p[1]) * r / db];
      if (i === 0) sh.moveTo(p1[0], p1[1]); else sh.lineTo(p1[0], p1[1]);
      sh.quadraticCurveTo(p[0], p[1], p2[0], p2[1]);
    }
    sh.closePath();
    return sh;
  }
  function circle(r, x = 0, y = 0) { const s = new THREE.Shape(); s.absarc(x, y, r, 0, Math.PI * 2, false); return s; }
  function hole(r, x = 0, y = 0, n = 0) { const s = new THREE.Path(); if (!n) { s.absarc(x, y, r, 0, Math.PI * 2, true); return s; } for (let i = 0; i <= n; i++) { const a = -i / n * Math.PI * 2; if (i) s.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else s.moveTo(x + r, y); } return s; }
  function starPts(n, R, r, rot = 90) { const out = []; for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * D, q = i % 2 ? r : R; out.push([Math.cos(a) * q, Math.sin(a) * q]); } return out; }
  function heart(s = 1) {
    const h = new THREE.Shape();
    h.moveTo(0, -0.95 * s);
    h.bezierCurveTo(-0.3 * s, -0.68 * s, -1.02 * s, -0.3 * s, -1.02 * s, 0.22 * s);
    h.bezierCurveTo(-1.02 * s, 0.72 * s, -0.42 * s, 0.98 * s, 0, 0.5 * s);
    h.bezierCurveTo(0.42 * s, 0.98 * s, 1.02 * s, 0.72 * s, 1.02 * s, 0.22 * s);
    h.bezierCurveTo(1.02 * s, -0.3 * s, 0.3 * s, -0.68 * s, 0, -0.95 * s);
    return h;
  }
  function leafShape(s = 1) { const h = new THREE.Shape(); h.moveTo(0, -1 * s); h.bezierCurveTo(0.95 * s, -0.55 * s, 0.75 * s, 0.6 * s, 0, 1 * s); h.bezierCurveTo(-0.75 * s, 0.6 * s, -0.95 * s, -0.55 * s, 0, -1 * s); return h; }
  function sparkleShape(s = 1, k = 0.14) { const h = new THREE.Shape(); h.moveTo(0, s); h.quadraticCurveTo(k * s, k * s, s, 0); h.quadraticCurveTo(k * s, -k * s, 0, -s); h.quadraticCurveTo(-k * s, -k * s, -s, 0); h.quadraticCurveTo(-k * s, k * s, 0, s); return h; }
  function sector(r, a0, a1) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(Math.cos(a0 * D) * r, Math.sin(a0 * D) * r); s.absarc(0, 0, r, a0 * D, a1 * D, false); s.lineTo(0, 0); return s; }
  function teardrop(R = 0.72, cy = 0.32, tip = -1.12, holeR = 0) {
    const d = cy - tip, phi = Math.asin(R / d) / D, a0 = -90 + (90 - phi), a1 = 270 - (90 - phi);
    const s = new THREE.Shape();
    s.moveTo(0, tip); s.lineTo(Math.cos(a0 * D) * R, cy + Math.sin(a0 * D) * R); s.absarc(0, cy, R, a0 * D, a1 * D, false); s.lineTo(0, tip);
    if (holeR) s.holes.push(hole(holeR, 0, cy));
    return s;
  }
  function crescent(R = 1, cx = 0.56, cy = 0.3, r = 0.78) {
    const d = Math.hypot(cx, cy), a = (R * R - r * r + d * d) / (2 * d), al = Math.acos(a / R), be = Math.atan2(cy, cx);
    const s = new THREE.Shape(), n = 64;
    const a0 = be + al, a1 = be - al + Math.PI * 2;
    for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, x = Math.cos(t) * R, y = Math.sin(t) * R; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
    const I2 = [Math.cos(a1) * R, Math.sin(a1) * R], I1 = [Math.cos(a0) * R, Math.sin(a0) * R];
    let f2 = Math.atan2(I2[1] - cy, I2[0] - cx), f1 = Math.atan2(I1[1] - cy, I1[0] - cx);
    const mid = (u, v) => (u + v) / 2;
    let e1 = f1; while (e1 > f2) e1 -= Math.PI * 2;   /* going down from f2 to e1 */
    const mx = cx + Math.cos(mid(f2, e1)) * r, my = cy + Math.sin(mid(f2, e1)) * r;
    if (Math.hypot(mx, my) > R) { e1 = f1; while (e1 < f2) e1 += Math.PI * 2; }
    for (let i = 1; i <= n; i++) { const t = f2 + (e1 - f2) * i / n; s.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); }
    return s;
  }
  /* Bake flat facets (for gems and pencils). */
  function facets(g) { g = g.toNonIndexed(); g.computeVertexNormals(); return g; }
  /* A small part sitting on a sphere of radius R at screen offset (x, y), facing out. */
  function onSphere(obj, x, y, R = 1, lift = 0) {
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const n = V(x, y, z).normalize();
    obj.position.copy(n.clone().multiplyScalar(R + lift));
    obj.lookAt(n.clone().multiplyScalar(10));
    return obj;
  }
  function surfCurve(pts, R = 1, lift = 0.01) { return pts.map((p) => { const z = Math.sqrt(Math.max(0, R * R - p[0] * p[0] - p[1] * p[1])); const n = V(p[0], p[1], z).normalize().multiplyScalar(R + lift); return [n.x, n.y, n.z]; }); }
  function smileCurve(w, y, depth, n = 12) { const out = []; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n; out.push([t * w, y - depth * (1 - t * t)]); } return out; }
  function frownCurve(w, y, h, n = 12) { const out = []; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n; out.push([t * w, y + h * (1 - t * t)]); } return out; }

  /* ---------- reusable parts ---------- */
  const ink = () => m('ink', C.ink), white = () => m('white', C.white), gold = () => m('gold', C.gold), silver = () => m('silver', C.silver), glass = (c) => m('glass', c || '#CFE9FF');
  function faceBase(color) { return mesh(sphere(1, 56, 40), m('main', color || C.yellow)); }
  function eye(x, y, sx = 0.12, sy = 0.17) { return onSphere(mesh(sphere(1, 24, 16), ink(), { s: [sx, sy, 0.07] }), x, y, 1, -0.01); }
  function cheek(x, y) { return onSphere(mesh(sphere(1, 24, 16), m('accent', C.rose), { s: [0.16, 0.1, 0.04] }), x, y, 1, -0.012); }
  function mouthLine(pts, r = 0.05) { return mesh(tube(surfCurve(pts), r, { seg: 40, rs: 10 }), ink()); }
  function stickTo(x, y) { return surfCurve([[x, y]])[0]; }
  function eyeArc(x, y, up = true) { return mouthLine((up ? frownCurve : smileCurve)(0.13, y, 0.08, 8).map((p) => [p[0] + x, p[1]]), 0.045); }
  function heartEye(x, y) { return onSphere(mesh(ex(heart(0.16), 0.05, 0.03, { bs: 3 }), m('detail', C.red)), x, y, 1, 0.04); }
  function starEye(x, y) { return onSphere(mesh(ex(roundPoly(starPts(5, 0.2, 0.09), 0.025), 0.05, 0.03, { bs: 3 }), m('detail', C.gold)), x, y, 1, 0.045); }
  function coinDisc(r, h, color) { return [mesh(rcyl(r, h, h * 0.35, 64), m('main', color || C.gold)), mesh(torus(r * 0.78, h * 0.12, 10, 64), m('accent', '#E39A22'), { p: [0, h / 2 - h * 0.05, 0], r: [90, 0, 0] })]; }
  function legs(list, r, h, mat) { return list.map((p) => mesh(rcyl(r, h, r * 0.5, 24), mat, { p })); }

  /* ---------- the catalogue ---------- */
  const L = [];
  function add(cat, id, name, tags, main, accent, make, view) { L.push({ cat, id, name, tags, main, accent, make, view }); }

  /* Shapes */
  add('shapes', 'sphere', 'Sphere', 'ball round orb', C.blue, null, () => mesh(sphere(1, 64, 40), m('main', C.blue)));
  add('shapes', 'cube', 'Cube', 'box block square', C.purple, null, () => mesh(rbox(1.5, 1.5, 1.5, 0.26), m('main', C.purple)));
  add('shapes', 'torus', 'Ring', 'donut torus loop', C.pink, null, () => mesh(torus(0.72, 0.34, 32, 96), m('main', C.pink), { r: [-18, 0, 0] }));
  add('shapes', 'cone', 'Cone', 'cone triangle', C.orange, null, () => mesh(lathe([[0, -0.85]].concat(arc(0.78, -0.73, 0.12, -90, 0, 5), smooth([[0.9, -0.6], [0.5, 0.2], [0.06, 0.95]], 20), [[0, 1.0]]), 64), m('main', C.orange)));
  add('shapes', 'cylinder', 'Cylinder', 'tube can column', C.teal, null, () => mesh(rcyl(0.78, 1.6, 0.2, 72), m('main', C.teal)));
  add('shapes', 'capsule', 'Capsule', 'pill capsule', C.yellow, C.coral, () => grp([mesh(lathe(arc(0, 0, 0.5, -90, 0, 14).concat([[0.5, 0.42]]), 56), m('main', C.yellow), { p: [0, -0.42, 0] }),
    mesh(lathe([[0.5, -0.42]].concat(arc(0, 0, 0.5, 0, 90, 14)), 56), m('accent', C.coral), { p: [0, 0.42, 0] })], { r: [0, 0, -35] }));
  add('shapes', 'pyramid', 'Pyramid', 'pyramid triangle', C.coral, null, () => mesh(facets(new THREE.ConeGeometry(1.05, 1.5, 4, 1)), m('main', C.coral), { r: [0, 45, 0] }));
  add('shapes', 'gem', 'Gem', 'diamond jewel crystal', C.sky, null, () => mesh(facets(lathe([[0, -1], [0.95, 0.15], [0.62, 0.55], [0, 0.55]], 10)), m('main', C.sky)));
  add('shapes', 'knot', 'Knot', 'knot twist abstract', C.lilac, null, () => mesh(new THREE.TorusKnotGeometry(0.58, 0.2, 180, 20), m('main', C.lilac)));
  add('shapes', 'spring', 'Spring', 'coil spiral helix', C.mint, null, () => { const p = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 4; p.push([Math.cos(a) * 0.62, -1 + t * 2, Math.sin(a) * 0.62]); } return mesh(tube(p, 0.13, { seg: 260, rs: 14 }), m('main', C.mint)); });

  /* Faces */
  add('faces', 'face-smile', 'Smiling face', 'emoji smile happy face', C.yellow, C.rose, () => grp([faceBase(), eye(-0.32, 0.22), eye(0.32, 0.22), cheek(-0.55, -0.12), cheek(0.55, -0.12), mouthLine(smileCurve(0.36, -0.2, 0.18))]));
  add('faces', 'face-laugh', 'Laughing face', 'emoji laugh joy grin', C.yellow, C.coral, () => {
    const mouth = new THREE.Shape(); mouth.moveTo(-0.42, 0); mouth.lineTo(0.42, 0); mouth.absarc(0, 0, 0.42, 0, -Math.PI, true);
    return grp([faceBase(), eyeArc(-0.32, 0.22), eyeArc(0.32, 0.22), onSphere(mesh(ex(mouth, 0.04, 0.03, { bs: 3, cs: 20 }), ink()), 0, -0.18, 1, -0.02),
      onSphere(mesh(ex(circle(0.17), 0.04, 0.03, { bs: 3 }), m('accent', C.coral), { s: [1, 0.6, 1] }), 0, -0.47, 1, 0.0), cheek(-0.6, -0.08), cheek(0.6, -0.08)]);
  });
  add('faces', 'face-wink', 'Winking face', 'emoji wink playful', C.yellow, C.rose, () => grp([faceBase(), eye(-0.32, 0.22), eyeArc(0.32, 0.2, true), cheek(-0.55, -0.12), cheek(0.55, -0.12), mouthLine(smileCurve(0.3, -0.24, 0.14).map((p) => [p[0] + 0.05, p[1]]))]));
  add('faces', 'face-love', 'Heart eyes', 'emoji love heart eyes crush', C.yellow, C.rose, () => grp([faceBase(), heartEye(-0.33, 0.2), heartEye(0.33, 0.2), cheek(-0.58, -0.15), cheek(0.58, -0.15), mouthLine(smileCurve(0.34, -0.25, 0.16))]));
  add('faces', 'face-cool', 'Cool face', 'emoji sunglasses cool', C.yellow, C.ink, () => {
    const lens = (x) => onSphere(mesh(ex(roundPoly([[-0.24, 0.14], [0.24, 0.14], [0.2, -0.13], [-0.2, -0.13]], 0.09), 0.06, 0.03, { bs: 3 }), m('accent', C.ink)), x, 0.2, 1, 0.04);
    return grp([faceBase(), lens(-0.3), lens(0.3), mesh(tube(surfCurve([[-0.1, 0.27], [0, 0.29], [0.1, 0.27]], 1, 0.05), 0.035, { seg: 12 }), m('accent', C.ink)), mouthLine(smileCurve(0.26, -0.3, 0.1).map((p) => [p[0] + 0.06, p[1] + p[0] * 0.15]))]);
  });
  add('faces', 'face-wow', 'Surprised face', 'emoji wow surprised shock', C.yellow, C.rose, () => grp([faceBase(), eye(-0.32, 0.25, 0.13, 0.19), eye(0.32, 0.25, 0.13, 0.19), onSphere(mesh(sphere(1, 24, 16), ink(), { s: [0.17, 0.22, 0.06] }), 0, -0.36, 1, -0.01),
    mouthLine(frownCurve(0.12, 0.52, 0.04, 6).map((p) => [p[0] - 0.32, p[1]]), 0.035), mouthLine(frownCurve(0.12, 0.52, 0.04, 6).map((p) => [p[0] + 0.32, p[1]]), 0.035)]));
  add('faces', 'face-star', 'Star-struck face', 'emoji star struck amazed', C.yellow, C.coral, () => {
    const mouth = new THREE.Shape(); mouth.moveTo(-0.36, 0); mouth.lineTo(0.36, 0); mouth.absarc(0, 0, 0.36, 0, -Math.PI, true);
    return grp([faceBase(), starEye(-0.33, 0.2), starEye(0.33, 0.2), onSphere(mesh(ex(mouth, 0.04, 0.03, { bs: 3, cs: 20 }), ink()), 0, -0.2, 1, -0.02), cheek(-0.6, -0.12), cheek(0.6, -0.12)]);
  });
  add('faces', 'face-blob', 'Happy blob', 'cute character blob mascot', C.mint, C.rose, () => {
    const body = lathe(smooth([[0, -0.82], [0.85, -0.72], [1.02, -0.2], [0.8, 0.55], [0.3, 0.95], [0, 1.0]], 40), 64);
    return grp([mesh(body, m('main', C.mint)), mesh(sphere(1, 20, 14), ink(), { p: [-0.28, 0.25, 0.83], s: [0.1, 0.14, 0.06] }), mesh(sphere(1, 20, 14), ink(), { p: [0.28, 0.25, 0.83], s: [0.1, 0.14, 0.06] }),
      mesh(sphere(1, 20, 14), m('accent', C.rose), { p: [-0.52, 0.02, 0.76], s: [0.14, 0.08, 0.04], r: [0, -30, 0] }), mesh(sphere(1, 20, 14), m('accent', C.rose), { p: [0.52, 0.02, 0.76], s: [0.14, 0.08, 0.04], r: [0, 30, 0] }),
      mesh(tube([[-0.18, 0.02, 0.9], [0, -0.1, 0.93], [0.18, 0.02, 0.9]], 0.04, { seg: 20 }), ink())]);
  });

  /* Hearts & stars */
  add('love', 'heart', 'Heart', 'love heart like valentine', C.red, null, () => mesh(ex(heart(1), 0.5, 0.22, { bs: 6, cs: 28 }), m('main', C.red)));
  add('love', 'star', 'Star', 'star rating favourite', C.yellow, null, () => mesh(ex(roundPoly(starPts(5, 1.05, 0.48), 0.14), 0.45, 0.18, { bs: 7 }), m('main', C.yellow)));
  add('love', 'sparkle', 'Sparkle', 'sparkle shine magic twinkle', C.lilac, C.yellow, () => grp([mesh(ex(sparkleShape(1), 0.3, 0.12, { bs: 5, cs: 20 }), m('main', C.lilac)), mesh(ex(sparkleShape(0.42), 0.2, 0.08, { bs: 5 }), m('accent', C.yellow), { p: [0.82, 0.78, 0.1] })]));
  add('love', 'hearts', 'Two hearts', 'love hearts couple', C.pink, C.red, () => grp([mesh(ex(heart(0.82), 0.42, 0.18, { bs: 6, cs: 24 }), m('main', C.pink), { p: [-0.32, 0.18, -0.1], r: [0, 0, 14] }), mesh(ex(heart(0.62), 0.38, 0.16, { bs: 6, cs: 24 }), m('accent', C.red), { p: [0.5, -0.36, 0.3], r: [0, 0, -16] })]));
  add('love', 'star-badge', 'Star badge', 'badge award star rating', C.blue, C.yellow, () => grp([mesh(ex(roundPoly(starPts(12, 1.05, 0.88), 0.05), 0.24, 0.08, { bs: 4 }), m('main', C.blue)), mesh(ex(roundPoly(starPts(5, 0.58, 0.26), 0.08), 0.18, 0.08, { bs: 4 }), m('accent', C.yellow), { p: [0, 0, 0.18] })]));
  add('love', 'heart-bubble', 'Heart message', 'love message chat heart', C.pink, C.white, () => grp([mesh(ex(roundPoly([[-1, 0.75], [1, 0.75], [1, -0.45], [-0.15, -0.45], [-0.55, -0.95], [-0.5, -0.45], [-1, -0.45]], [0.32, 0.32, 0.32, 0.06, 0.06, 0.06, 0.32]), 0.36, 0.14), m('main', C.pink)), mesh(ex(heart(0.36), 0.12, 0.06, { bs: 4 }), m('accent', C.white), { p: [0, 0.16, 0.28] })]));
  add('love', 'crown', 'Crown', 'crown king queen royal', C.gold, C.red, () => {
    const parts = [mesh(lathe([[0.82, -0.55], [0.86, -0.5], [0.86, -0.08], [0.82, -0.03]], 64), m('main', C.gold)), mesh(torus(0.86, 0.07, 12, 72), m('main', C.gold), { p: [0, -0.5, 0], r: [90, 0, 0] })];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * 0.74, z = Math.sin(a) * 0.74; parts.push(mesh(lathe([[0.3, 0], [0.04, 0.62], [0, 0.62]], 24), m('main', C.gold), { p: [x, -0.1, z] }), mesh(sphere(0.11, 20, 14), m('accent', C.red), { p: [x * 0.99, 0.56, z * 0.99] })); }
    parts.push(mesh(sphere(0.12, 20, 14), m('accent', C.red), { p: [0, -0.3, 0.88], s: [1, 1, 0.6] }));
    return grp(parts, { r: [8, 0, 0] });
  });
  add('love', 'shooting-star', 'Shooting star', 'star wish magic fast', C.yellow, C.lilac, () => grp([mesh(ex(roundPoly(starPts(5, 0.62, 0.28), 0.09), 0.3, 0.12, { bs: 6 }), m('main', C.yellow), { p: [0.45, 0.45, 0], r: [0, 0, -12] }),
    mesh(tube([[-1.0, -0.9, -0.05], [-0.4, -0.3, -0.03], [0.1, 0.12, 0]], 0.09, { seg: 30 }), m('accent', C.lilac)), mesh(tube([[-0.75, -1.0, -0.05], [-0.3, -0.55, -0.03]], 0.06, { seg: 16 }), m('accent', C.lilac)), mesh(tube([[-1.05, -0.6, -0.05], [-0.6, -0.2, -0.03]], 0.06, { seg: 16 }), m('accent', C.lilac))]));

  /* Celebration */
  add('party', 'gift', 'Gift box', 'present gift birthday surprise', C.coral, C.yellow, () => {
    const loop = (s) => mesh(torus(0.3, 0.09, 14, 48), m('accent', C.yellow), { p: [s * 0.28, 0.83, 0], r: [0, 0, s * 30], s: [1, 0.75, 0.6] });
    return grp([mesh(rbox(1.5, 1.05, 1.5, 0.1), m('main', C.coral), { p: [0, -0.3, 0] }), mesh(rbox(1.66, 0.36, 1.66, 0.1), m('main', C.coral), { p: [0, 0.38, 0] }),
      mesh(rbox(0.3, 1.1, 1.54, 0.04), m('accent', C.yellow), { p: [0, -0.3, 0] }), mesh(rbox(1.54, 1.1, 0.3, 0.04), m('accent', C.yellow), { p: [0, -0.3, 0] }),
      mesh(rbox(0.32, 0.4, 1.7, 0.05), m('accent', C.yellow), { p: [0, 0.38, 0] }), mesh(rbox(1.7, 0.4, 0.32, 0.05), m('accent', C.yellow), { p: [0, 0.38, 0] }), loop(-1), loop(1), mesh(sphere(0.13, 20, 14), m('accent', C.yellow), { p: [0, 0.62, 0] })]);
  });
  add('party', 'balloon', 'Balloon', 'balloon party birthday', C.red, C.grey, () => grp([mesh(lathe(smooth([[0, -0.72], [0.45, -0.6], [0.72, -0.05], [0.66, 0.5], [0.32, 0.9], [0, 0.96]], 40), 64), m('main', C.red), { p: [0, 0.2, 0] }),
    mesh(lathe([[0, -0.66], [0.12, -0.64], [0.05, -0.52], [0, -0.5]], 24), m('main', C.red), { p: [0, 0.0, 0] }), mesh(tube([[0, -0.6, 0], [0.1, -0.8, 0.02], [-0.08, -1.0, 0.04], [0.05, -1.2, 0.02]], 0.018, { seg: 40, rs: 6 }), m('accent', C.grey))]));
  add('party', 'party-hat', 'Party hat', 'party hat birthday celebration', C.purple, C.yellow, () => {
    const stripes = []; for (let i = 0; i < 3; i++) { const y = -0.55 + i * 0.45, r = 0.78 * (1 - (y + 0.75) / 1.75); stripes.push(mesh(torus(r + 0.01, 0.045, 10, 64), m('accent', C.yellow), { p: [0, y, 0], r: [90, 0, 0] })); }
    return grp([mesh(lathe([[0, -0.75], [0.78, -0.75], [0.04, 0.98], [0, 1.0]], 64), m('main', C.purple)), mesh(torus(0.78, 0.09, 14, 72), m('accent', C.yellow), { p: [0, -0.75, 0], r: [90, 0, 0] }), mesh(sphere(0.2, 24, 16), m('accent', C.yellow), { p: [0, 1.02, 0] })].concat(stripes), { r: [0, 0, -10] });
  });
  add('party', 'trophy', 'Trophy', 'trophy winner cup award prize', C.gold, C.ink, () => grp([mesh(lathe(smooth([[0, -0.05], [0.25, -0.08], [0.6, 0.12], [0.72, 0.6], [0.74, 0.95]], 30).concat([[0.66, 0.97], [0, 0.97]]), 64), m('main', C.gold)),
    mesh(torus(0.26, 0.06, 12, 40, Math.PI * 1.1), m('main', C.gold), { p: [-0.72, 0.58, 0], r: [0, 0, 90] }), mesh(torus(0.26, 0.06, 12, 40, Math.PI * 1.1), m('main', C.gold), { p: [0.72, 0.58, 0], r: [0, 180, 90] }),
    mesh(rcyl(0.1, 0.4, 0.03, 24), m('main', C.gold), { p: [0, -0.25, 0] }), mesh(rcyl(0.36, 0.12, 0.05, 40), m('main', C.gold), { p: [0, -0.48, 0] }), mesh(rbox(1.0, 0.42, 0.7, 0.08), m('accent', C.ink), { p: [0, -0.75, 0] }),
    mesh(ex(roundPoly(starPts(5, 0.22, 0.1), 0.03), 0.05, 0.03, { bs: 3 }), m('detail', C.white), { p: [0, 0.55, 0.76], r: [-10, 0, 0] })]));
  add('party', 'cake', 'Birthday cake', 'cake birthday party candle', C.pink, C.white, () => {
    const parts = [mesh(rcyl(1.0, 0.62, 0.1, 72), m('main', C.pink), { p: [0, -0.52, 0] }), mesh(rcyl(0.7, 0.5, 0.09, 72), m('main', C.pink), { p: [0, 0.04, 0] }), mesh(rcyl(1.15, 0.06, 0.03, 72), m('detail', C.white), { p: [0, -0.86, 0] })];
    [[1.0, -0.22], [0.7, 0.28]].forEach(([r, y]) => { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; parts.push(mesh(sphere(0.1, 14, 10), m('accent', C.white), { p: [Math.cos(a) * r, y, Math.sin(a) * r] })); } });
    parts.push(mesh(rcyl(0.06, 0.42, 0.03, 16), m('detail', C.sky), { p: [0, 0.5, 0] }), mesh(lathe(smooth([[0, 0], [0.09, 0.08], [0.05, 0.2], [0, 0.28]], 16), 24), m('detail', C.orange), { p: [0, 0.73, 0] }));
    return grp(parts);
  });
  add('party', 'popper', 'Party popper', 'party popper confetti celebrate', C.blue, C.yellow, () => {
    const parts = [grp([mesh(lathe([[0, 0], [0.05, 0.0], [0.46, 1.2], [0.44, 1.24], [0, 1.24]], 48), m('main', C.blue)), mesh(torus(0.45, 0.06, 12, 48), m('accent', C.yellow), { p: [0, 1.22, 0], r: [90, 0, 0] }),
      mesh(torus(0.3, 0.035, 10, 40), m('accent', C.yellow), { p: [0, 0.8, 0], r: [90, 0, 0] }), mesh(torus(0.17, 0.03, 10, 32), m('accent', C.yellow), { p: [0, 0.42, 0], r: [90, 0, 0] })], { p: [-0.75, -0.95, 0], r: [0, 0, -42] })];
    const cols = [C.pink, C.yellow, C.mint, C.coral, C.lilac, C.sky];
    const spots = [[0.45, 0.55], [0.95, 0.25], [0.15, 0.95], [0.75, 0.85], [1.0, -0.2], [0.55, 0.15], [-0.15, 0.55], [0.4, 1.0], [0.95, 0.65]];
    spots.forEach((p, i) => parts.push(i % 2 ? mesh(ex(roundPoly(starPts(5, 0.14, 0.06), 0.02), 0.04, 0.03, { bs: 3 }), m('c' + i, cols[i % cols.length]), { p: [p[0], p[1], 0.05 * i], r: [i * 20, i * 33, i * 17] }) : mesh(rbox(0.07, 0.24, 0.04, 0.02), m('c' + i, cols[i % cols.length]), { p: [p[0], p[1], -0.1 + 0.04 * i], r: [i * 25, 0, i * 40] })));
    return grp(parts);
  });
  add('party', 'medal', 'Medal', 'medal winner first prize sport', C.gold, C.blue, () => grp([grp(coinDisc(0.6, 0.16), { p: [0, -0.3, 0], r: [90, 0, 0] }), mesh(ex(roundPoly(starPts(5, 0.3, 0.13), 0.04), 0.06, 0.04, { bs: 3 }), m('detail', C.white), { p: [0, -0.3, 0.1] })]
    .concat([mesh(ex(roundPoly([[-0.62, 1.05], [-0.26, 1.05], [0.05, 0.25], [-0.25, 0.25]], 0.04), 0.06, 0.02, { bs: 2 }), m('accent', C.blue), { p: [0, 0, -0.06] }), mesh(ex(roundPoly([[0.62, 1.05], [0.26, 1.05], [-0.05, 0.25], [0.25, 0.25]], 0.04), 0.06, 0.02, { bs: 2 }), m('accent', C.coral), { p: [0, 0, -0.1] })])));

  /* Tech */
  add('tech', 'phone', 'Smartphone', 'phone mobile smartphone app', C.blue, C.ink, () => grp([mesh(rbox(1.0, 2.0, 0.14, 0.13), m('main', C.blue)), mesh(rbox(0.88, 1.86, 0.03, 0.1), m('accent', C.ink), { p: [0, 0, 0.065] }), mesh(rbox(0.26, 0.07, 0.02, 0.035), m('detail', '#3A3747'), { p: [0, 0.82, 0.085] }),
    mesh(rbox(0.38, 0.38, 0.06, 0.1), m('main', C.blue), { p: [-0.22, 0.7, -0.08] }), mesh(rcyl(0.07, 0.04, 0.015, 24), glass('#1C2233'), { p: [-0.3, 0.78, -0.12], r: [90, 0, 0] }), mesh(rcyl(0.07, 0.04, 0.015, 24), glass('#1C2233'), { p: [-0.14, 0.62, -0.12], r: [90, 0, 0] })]));
  add('tech', 'laptop', 'Laptop', 'laptop computer work notebook', C.silver, C.ink, () => grp([mesh(rbox(2.0, 0.08, 1.35, 0.04), m('main', C.silver), { p: [0, -0.45, 0.2] }), mesh(rbox(1.7, 0.02, 0.6, 0.01), m('detail', '#9EA3B0'), { p: [0, -0.4, 0.05] }), mesh(rbox(0.6, 0.02, 0.32, 0.01), m('detail', '#B6BAC6'), { p: [0, -0.4, 0.62] }),
    grp([mesh(rbox(2.0, 1.3, 0.06, 0.05), m('main', C.silver), { p: [0, 0.65, 0] }), mesh(rbox(1.84, 1.14, 0.02, 0.03), m('accent', C.ink), { p: [0, 0.65, 0.035] })], { p: [0, -0.45, -0.46], r: [-14, 0, 0] })]));
  add('tech', 'headphones', 'Headphones', 'headphones music audio listen', C.purple, C.ink, () => {
    const band = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI; band.push([Math.cos(a) * 0.86, Math.sin(a) * 0.95 - 0.05, 0]); }
    const cup = (s) => grp([mesh(rcyl(0.38, 0.32, 0.12, 48), m('main', C.purple), { r: [0, 0, 90] }), mesh(torus(0.3, 0.1, 14, 48), m('accent', C.ink), { p: [-s * 0.18, 0, 0], r: [0, 90, 0] })], { p: [s * 0.86, -0.32, 0] });
    return grp([mesh(tube(band, 0.075, { seg: 60 }), m('main', C.purple)), mesh(tube(band.map((p) => [p[0] * 0.97, p[1] * 0.97 + 0.0, 0]).slice(6, 25), 0.06, { seg: 40 }), m('accent', C.ink), { p: [0, -0.02, 0] }), cup(-1), cup(1), mesh(rcyl(0.06, 0.4, 0.02, 16), m('accent', C.ink), { p: [-0.86, 0.02, 0] }), mesh(rcyl(0.06, 0.4, 0.02, 16), m('accent', C.ink), { p: [0.86, 0.02, 0] })], { r: [0, 0, 0] });
  });
  add('tech', 'bulb', 'Light bulb', 'idea light bulb creative think', C.yellow, C.silver, () => grp([mesh(lathe(smooth([[0.3, -0.5], [0.34, -0.3], [0.62, 0.0], [0.74, 0.42], [0.55, 0.92], [0, 1.08]], 40), 64), m('main', C.yellow)),
    mesh(rcyl(0.34, 0.42, 0.05, 40), m('silver', C.silver), { p: [0, -0.7, 0] }), mesh(torus(0.345, 0.035, 8, 40), m('silver', C.silver), { p: [0, -0.6, 0], r: [90, 0, 0] }), mesh(torus(0.345, 0.035, 8, 40), m('silver', C.silver), { p: [0, -0.74, 0], r: [90, 0, 0] }), mesh(lathe([[0, -0.2], [0.18, -0.08], [0.22, 0], [0, 0]], 32), m('accent', C.ink), { p: [0, -0.91, 0] })]));
  add('tech', 'gear', 'Gear', 'gear settings cog engineering', C.grey, null, () => {
    const pts = []; const n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * 360; [[-11, 0.78], [-6, 1.0], [6, 1.0], [11, 0.78], [18, 0.78]].forEach(([d, r]) => pts.push([Math.cos((a + d) * D) * r, Math.sin((a + d) * D) * r])); }
    const s = roundPoly(pts, 0.05); s.holes.push(hole(0.32, 0, 0, 40));
    return mesh(ex(s, 0.32, 0.08, { bs: 4, cs: 2, hard: true }), m('main', '#8E9AB4'));
  });
  add('tech', 'chat', 'Chat bubble', 'chat message talk comment speech', C.blue, C.white, () => grp([mesh(ex(roundPoly([[-1, 0.7], [1, 0.7], [1, -0.45], [-0.15, -0.45], [-0.6, -0.95], [-0.52, -0.45], [-1, -0.45]], [0.4, 0.4, 0.4, 0.06, 0.06, 0.06, 0.4]), 0.36, 0.14), m('main', C.blue)),
    ...[-0.42, 0, 0.42].map((x) => mesh(sphere(0.12, 24, 16), m('accent', C.white), { p: [x, 0.12, 0.27], s: [1, 1, 0.55] }))]));
  add('tech', 'camera', 'Camera', 'camera photo picture photography', C.coral, C.ink, () => grp([mesh(rbox(2.0, 1.32, 0.72, 0.2), m('main', C.coral)), mesh(rbox(0.6, 0.3, 0.5, 0.08), m('main', C.coral), { p: [-0.45, 0.72, 0] }),
    mesh(rcyl(0.5, 0.36, 0.08, 56), m('accent', C.ink), { p: [0, -0.04, 0.42], r: [90, 0, 0] }), mesh(torus(0.4, 0.04, 10, 48), m('silver', C.silver), { p: [0, -0.04, 0.6] }), mesh(sphere(0.34, 40, 24), glass('#5D86C9'), { p: [0, -0.04, 0.48], s: [1, 1, 0.45] }),
    mesh(rbox(0.3, 0.16, 0.06, 0.04), m('white', C.white), { p: [0.65, 0.42, 0.36] }), mesh(rcyl(0.13, 0.12, 0.04, 24), m('accent', C.ink), { p: [0.62, 0.72, 0] })]));
  add('tech', 'rocket', 'Rocket', 'rocket launch startup space', C.white, C.coral, () => {
    const fin = (a) => mesh(ex(roundPoly([[0, 0.25], [0.5, -0.35], [0.5, -0.7], [0, -0.4]], 0.06), 0.08, 0.03, { bs: 3 }), m('accent', C.coral), { p: [Math.sin(a * D) * 0.36, -0.42, Math.cos(a * D) * 0.36], r: [0, a - 90, 0] });
    return grp([mesh(lathe(smooth([[0.3, -0.85], [0.42, -0.4], [0.44, 0.1], [0.38, 0.45]], 24).concat([[0.37, 0.47], [0, 0.47]]), 56), m('main', C.white)),
      mesh(lathe(smooth([[0.38, 0.45], [0.3, 0.75], [0.12, 1.0], [0, 1.08]], 24), 56), m('accent', C.coral)), fin(0), fin(120), fin(240),
      mesh(torus(0.17, 0.045, 10, 40), m('silver', C.silver), { p: [0, 0.12, 0.42] }), mesh(sphere(0.16, 32, 20), glass('#6CC4FF'), { p: [0, 0.12, 0.38], s: [1, 1, 0.5] }),
      mesh(lathe([[0, -0.0], [0.24, -0.02], [0.12, -0.3], [0, -0.45]], 32), m('detail', C.orange), { p: [0, -0.85, 0] }), mesh(lathe([[0, 0], [0.14, -0.02], [0.06, -0.18], [0, -0.26]], 24), m('detail', C.yellow), { p: [0, -0.9, 0] })], { r: [0, 0, -30] });
  });
  add('tech', 'gamepad', 'Game controller', 'game controller gaming play', C.purple, C.ink, () => grp([mesh(lathe(arc(0, 0, 0.55, -90, 90, 16), 48), m('main', C.purple), { p: [-0.55, 0, 0], s: [1, 1, 0.55] }), mesh(lathe(arc(0, 0, 0.55, -90, 90, 16), 48), m('main', C.purple), { p: [0.55, 0, 0], s: [1, 1, 0.55] }), mesh(rbox(1.1, 0.9, 0.56, 0.25), m('main', C.purple), { p: [0, 0.08, 0] }),
    mesh(rbox(0.38, 0.12, 0.08, 0.04), m('accent', C.ink), { p: [-0.55, 0.05, 0.3] }), mesh(rbox(0.12, 0.38, 0.08, 0.04), m('accent', C.ink), { p: [-0.55, 0.05, 0.3] }),
    ...[[0.55, 0.2, C.yellow], [0.55, -0.1, C.green], [0.4, 0.05, C.sky], [0.7, 0.05, C.coral]].map((b, i) => mesh(sphere(0.075, 20, 14), m('c' + i, b[2]), { p: [b[0], b[1], 0.3], s: [1, 1, 0.6] }))]));

  /* Office */
  add('office', 'folder', 'Folder', 'folder files documents organise', C.sky, C.blue, () => grp([mesh(rbox(2.0, 1.45, 0.1, 0.07), m('accent', C.blue), { p: [0, 0, -0.12] }), mesh(rbox(0.8, 0.3, 0.1, 0.07), m('accent', C.blue), { p: [-0.6, 0.72, -0.12] }),
    mesh(rbox(1.7, 1.25, 0.03, 0.02), m('white', C.white), { p: [0.05, 0.12, -0.05], r: [0, 0, -3] }), mesh(rbox(2.0, 1.25, 0.1, 0.07), m('main', C.sky), { p: [0, -0.12, 0.04], r: [-10, 0, 0] })]));
  add('office', 'pencil', 'Pencil', 'pencil write edit draw', C.yellow, C.pink, () => grp([mesh(facets(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 6)), m('main', C.yellow)), mesh(facets(new THREE.ConeGeometry(0.2, 0.42, 6)), m('detail', C.tan), { p: [0, -0.96, 0], r: [180, 0, 0] }),
    mesh(new THREE.ConeGeometry(0.075, 0.16, 16), m('ink', C.ink), { p: [0, -1.1, 0], r: [180, 0, 0] }), mesh(rcyl(0.21, 0.22, 0.03, 32), m('silver', C.silver), { p: [0, 0.85, 0] }), mesh(rcyl(0.2, 0.26, 0.09, 32), m('accent', C.pink), { p: [0, 1.06, 0] })], { r: [0, 0, -45] }));
  add('office', 'calendar', 'Calendar', 'calendar date schedule event plan', C.red, C.white, () => {
    const parts = [mesh(rbox(1.8, 1.7, 0.2, 0.14), m('accent', C.white), { p: [0, -0.08, 0] }), mesh(rbox(1.8, 0.5, 0.24, 0.14), m('main', C.red), { p: [0, 0.66, 0] }),
      mesh(torus(0.13, 0.045, 10, 32), m('silver', C.silver), { p: [-0.45, 0.9, 0] , r: [0, 90, 0] }), mesh(torus(0.13, 0.045, 10, 32), m('silver', C.silver), { p: [0.45, 0.9, 0], r: [0, 90, 0] })];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) parts.push(mesh(rbox(0.26, 0.22, 0.05, 0.05), r === 1 && c === 2 ? m('main', C.red) : m('detail', '#DADDE6'), { p: [-0.54 + c * 0.36, 0.12 - r * 0.32, 0.11] }));
    return grp(parts);
  });
  add('office', 'envelope', 'Envelope', 'mail email letter message send', C.white, C.sky, () => grp([mesh(rbox(2.0, 1.3, 0.16, 0.08), m('main', C.white)), mesh(ex(roundPoly([[-0.96, 0.62], [0.96, 0.62], [0, -0.1]], [0.05, 0.05, 0.14]), 0.03, 0.03, { bs: 3 }), m('accent', C.sky), { p: [0, 0, 0.1] }),
    mesh(ex(heart(0.17), 0.05, 0.03, { bs: 3 }), m('detail', C.red), { p: [0, -0.05, 0.16] })]));
  add('office', 'briefcase', 'Briefcase', 'briefcase business work job career', C.brown, C.ink, () => {
    const h = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; h.push([Math.cos(a) * 0.36, 0.7 + Math.sin(a) * 0.28, 0]); }
    return grp([mesh(rbox(2.0, 1.35, 0.62, 0.16), m('main', C.brown)), mesh(tube(h, 0.07, { seg: 30 }), m('accent', C.ink)), mesh(rbox(2.02, 0.06, 0.64, 0.02), m('accent', C.choc), { p: [0, 0.2, 0] }),
      mesh(rbox(0.3, 0.22, 0.08, 0.04), m('gold', C.gold), { p: [0, 0.2, 0.32] }), mesh(rbox(0.08, 1.37, 0.64, 0.02), m('accent', C.choc), { p: [-0.6, 0, 0] }), mesh(rbox(0.08, 1.37, 0.64, 0.02), m('accent', C.choc), { p: [0.6, 0, 0] })]);
  });
  add('office', 'magnifier', 'Magnifying glass', 'search find magnifier zoom look', C.blue, C.ink, () => grp([mesh(torus(0.58, 0.11, 18, 64), m('main', C.blue), { p: [-0.25, 0.25, 0] }), mesh(rcyl(0.56, 0.06, 0.02, 48), glass('#BFE6FF'), { p: [-0.25, 0.25, 0], r: [90, 0, 0] }),
    mesh(new THREE.CapsuleGeometry(0.13, 0.65, 10, 24), m('accent', C.ink), { p: [0.5, -0.5, 0], r: [0, 0, 45] }), mesh(rcyl(0.11, 0.2, 0.03, 24), m('main', C.blue), { p: [0.21, -0.21, 0], r: [0, 0, 45] })]));
  add('office', 'clock', 'Clock', 'clock time hour deadline', C.teal, C.ink, () => {
    const parts = [mesh(rcyl(1.0, 0.36, 0.13, 72), m('main', C.teal), { r: [90, 0, 0] }), mesh(rcyl(0.82, 0.06, 0.02, 64), m('white', C.white), { p: [0, 0, 0.17], r: [90, 0, 0] })];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; parts.push(mesh(sphere(i % 3 ? 0.035 : 0.055, 12, 8), m('ink', C.ink), { p: [Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0.21] })); }
    parts.push(mesh(rbox(0.07, 0.48, 0.04, 0.03), m('ink', C.ink), { p: [0, 0.2, 0.23] }), mesh(rbox(0.07, 0.36, 0.04, 0.03), m('ink', C.ink), { p: [0.13, -0.08, 0.25], r: [0, 0, 60] }), mesh(sphere(0.07, 16, 12), m('accent', C.coral), { p: [0, 0, 0.26] }));
    return grp(parts);
  });
  add('office', 'paperclip', 'Paper clip', 'paperclip attach attachment', '#7C8CFF', null, () => {
    const p = [];
    const seg = (a, b, n) => { for (let i = 0; i < n; i++) p.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, 0]); };
    seg([-0.15, -0.35], [-0.15, 0.55], 8); arc3(0.08, 0.55, 0.23, 180, 0, 12).forEach((q) => p.push(q)); seg([0.31, 0.55], [0.31, -0.7], 10);
    arc3(-0.04, -0.7, 0.35, 0, -180, 14).forEach((q) => p.push(q)); seg([-0.39, -0.7], [-0.39, 0.75], 12); arc3(0.04, 0.75, 0.43, 180, 0, 14).forEach((q) => p.push(q)); seg([0.47, 0.75], [0.47, 0.1], 6); p.push([0.47, 0.1, 0]);
    return mesh(tube(p, 0.06, { seg: 220, rs: 12, type: 'centripetal' }), m('main', '#7C8CFF'), { r: [0, 0, -20] });
  });
  add('office', 'clipboard', 'Clipboard', 'clipboard checklist task todo', C.brown, C.green, () => grp([mesh(rbox(1.5, 2.0, 0.1, 0.12), m('main', C.tan)), mesh(rbox(1.25, 1.65, 0.03, 0.03), m('white', C.white), { p: [0, -0.1, 0.06] }), mesh(rbox(0.7, 0.26, 0.14, 0.07), m('silver', C.silver), { p: [0, 0.92, 0.05] }),
    ...[0.35, 0.0, -0.35, -0.7].map((y, i) => mesh(rbox(0.6, 0.07, 0.03, 0.02), m('detail', '#C9CDD8'), { p: [0.15, y, 0.085] })),
    ...[0.35, 0.0, -0.35].map((y) => mesh(tube([[-0.47, y, 0.09], [-0.38, y - 0.08, 0.09], [-0.22, y + 0.1, 0.09]], 0.03, { seg: 12, tension: 0, type: 'catmullrom' }), m('accent', C.green)))]));

  /* Money */
  add('money', 'coin', 'Coin', 'coin money cash gold pay', C.gold, null, () => grp([...coinDisc(1.0, 0.26), mesh(ex(roundPoly(starPts(5, 0.42, 0.19), 0.05), 0.08, 0.04, { bs: 3 }), m('main', C.gold), { p: [0, 0.13, 0], r: [-90, 0, 0] })], { r: [90, 0, 0] }));
  add('money', 'coins', 'Coin stack', 'coins money savings cash', C.gold, null, () => grp([0, 1, 2, 3].map((i) => grp(coinDisc(0.66, 0.18), { p: [i % 2 ? 0.04 : -0.03, -0.75 + i * 0.19, i % 2 ? -0.03 : 0.02] })).concat([grp(coinDisc(0.62, 0.17), { p: [0.55, -0.32, 0.55], r: [90, 0, -18] })])));
  add('money', 'card', 'Credit card', 'card payment credit debit bank', C.blue, C.gold, () => grp([mesh(rbox(2.0, 1.28, 0.06, 0.12), m('main', C.blue)), mesh(rbox(2.0, 0.24, 0.07, 0.01), m('detail', C.ink), { p: [0, 0.32, 0] }), mesh(rbox(0.36, 0.28, 0.08, 0.05), m('accent', C.gold), { p: [-0.6, -0.08, 0] }),
    mesh(rcyl(0.17, 0.08, 0.02, 32), m('c1', C.coral), { p: [0.55, -0.38, 0], r: [90, 0, 0] }), mesh(rcyl(0.17, 0.08, 0.02, 32), m('c2', C.yellow), { p: [0.75, -0.38, 0.005], r: [90, 0, 0] })], { r: [0, 0, 8] }));
  add('money', 'wallet', 'Wallet', 'wallet money purse pay', C.brown, C.choc, () => grp([mesh(rbox(1.2, 0.8, 0.04, 0.05), m('detail', C.sky), { p: [-0.15, 0.62, -0.05], r: [0, 0, 8] }), mesh(rbox(2.0, 1.35, 0.45, 0.2), m('main', C.brown)),
    mesh(rbox(0.75, 0.55, 0.5, 0.18), m('accent', C.choc), { p: [0.7, 0.0, 0.02] }), mesh(sphere(0.09, 20, 14), m('gold', C.gold), { p: [0.82, 0, 0.27], s: [1, 1, 0.6] })]));
  add('money', 'piggy', 'Piggy bank', 'piggy bank savings money save', C.pink, C.rose, () => {
    const tail = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 3.2; tail.push([-1.08 - i * 0.012, 0.15 + Math.sin(a) * 0.1, Math.cos(a) * 0.1]); }
    return grp([mesh(sphere(1, 64, 40), m('main', C.pink), { s: [1.05, 0.88, 0.85] }), mesh(rcyl(0.3, 0.28, 0.1, 40), m('accent', C.rose), { p: [1.05, -0.02, 0], r: [0, 0, 90] }),
      mesh(sphere(0.06, 12, 8), m('ink', C.ink), { p: [1.2, 0.0, 0.1], s: [0.6, 1, 1] }), mesh(sphere(0.06, 12, 8), m('ink', C.ink), { p: [1.2, 0.0, -0.1], s: [0.6, 1, 1] }),
      mesh(sphere(0.08, 16, 10), m('ink', C.ink), { p: [0.72, 0.32, 0.5] }), mesh(sphere(0.08, 16, 10), m('ink', C.ink), { p: [0.72, 0.32, -0.5] }),
      mesh(lathe([[0, 0], [0.2, 0.02], [0.02, 0.32], [0, 0.32]], 24), m('main', C.pink), { p: [0.4, 0.68, 0.32], r: [-20, 0, -15] }), mesh(lathe([[0, 0], [0.2, 0.02], [0.02, 0.32], [0, 0.32]], 24), m('main', C.pink), { p: [0.4, 0.68, -0.32], r: [20, 0, -15] }),
      ...legs([[0.5, -0.78, 0.38], [0.5, -0.78, -0.38], [-0.5, -0.78, 0.38], [-0.5, -0.78, -0.38]], 0.17, 0.32, m('main', C.pink)),
      mesh(rbox(0.5, 0.1, 0.1, 0.04), m('ink', C.ink), { p: [-0.05, 0.86, 0] }), mesh(tube(tail, 0.035, { seg: 40 }), m('main', C.pink)), grp(coinDisc(0.3, 0.08), { p: [-0.05, 1.12, 0], r: [90, 0, 0] })], { s: 0.95 });
  });
  add('money', 'money-bag', 'Money bag', 'money bag cash savings rich', C.tan, C.choc, () => grp([mesh(lathe(smooth([[0, -1], [0.75, -0.92], [1.0, -0.4], [0.82, 0.2], [0.32, 0.5], [0.26, 0.6]], 40), 64), m('main', C.tan)),
    mesh(lathe(smooth([[0.26, 0.6], [0.5, 0.82], [0.4, 0.98], [0, 1.0]], 20), 48), m('main', C.tan)), mesh(torus(0.3, 0.07, 12, 40), m('accent', C.choc), { p: [0, 0.6, 0], r: [90, 0, 0] }),
    mesh(ex(roundPoly(starPts(5, 0.34, 0.15), 0.04), 0.06, 0.03, { bs: 3 }), m('gold', C.gold), { p: [0, -0.32, 1.0], r: [-8, 0, 0] })]));
  add('money', 'bar-chart', 'Bar chart', 'chart graph growth statistics data', C.blue, C.teal, () => grp([mesh(rbox(2.0, 0.12, 0.9, 0.05), m('detail', C.grey), { p: [0, -0.86, 0] }),
    ...[[-0.68, 0.7, 'accent', C.teal], [-0.22, 1.05, 'main', C.blue], [0.24, 1.45, 'accent', C.teal], [0.7, 1.8, 'main', C.blue]].map(([x, h, r, c]) => mesh(rbox(0.36, h, 0.5, 0.08), m(r, c), { p: [x, -0.8 + h / 2, 0] }))]));
  add('money', 'pie-chart', 'Pie chart', 'pie chart share report data', C.purple, C.yellow, () => grp([mesh(ex(sector(1, 100, 330), 0.4, 0.06, { bs: 4, cs: 48 }), m('main', C.purple)), mesh(ex(sector(1, 330, 405), 0.4, 0.06, { bs: 4, cs: 20 }), m('detail', C.sky), { p: [0.1, 0.02, 0] }),
    mesh(ex(sector(1, 45, 100), 0.4, 0.06, { bs: 4, cs: 16 }), m('accent', C.yellow), { p: [0.1, 0.2, 0.12] })]));

  /* Food */
  add('food', 'donut', 'Donut', 'donut doughnut sweet snack', C.tan, C.pink, () => {
    const parts = [mesh(torus(0.66, 0.36, 28, 72), m('main', C.tan), { r: [90, 0, 0] }), mesh(torus(0.66, 0.37, 28, 72), m('accent', C.pink), { p: [0, 0.1, 0], r: [90, 0, 0], s: [1, 1, 0.78] })];
    const cols = [C.white, C.yellow, C.sky, C.mint, C.lilac];
    for (let i = 0; i < 26; i++) { const a = i * 2.39996, rr = 0.42 + ((i * 37) % 10) / 10 * 0.48, y = 0.1 + 0.37 * 0.78 * Math.sqrt(Math.max(0, 1 - Math.pow((rr - 0.66) / 0.37, 2))); parts.push(mesh(new THREE.CapsuleGeometry(0.025, 0.07, 4, 8), m('c' + (i % 5), cols[i % 5]), { p: [Math.cos(a) * rr, y + 0.005, Math.sin(a) * rr], r: [90, 0, i * 47], o: 'XYZ' })); }
    return grp(parts, { r: [30, 0, 0] });
  });
  add('food', 'ice-cream', 'Ice cream', 'ice cream cone dessert summer', C.pink, C.tan, () => {
    const cone = lathe([[0, -1.15], [0.07, -1.12], [0.52, 0.2], [0.55, 0.25], [0, 0.25]], 48);
    return grp([mesh(cone, m('accent', C.tan)), mesh(torus(0.53, 0.07, 12, 56), m('accent', C.tan), { p: [0, 0.24, 0], r: [90, 0, 0] }), mesh(sphere(0.58, 48, 32), m('main', C.pink), { p: [0, 0.65, 0] }), mesh(torus(0.5, 0.12, 14, 48), m('main', C.pink), { p: [0, 0.36, 0], r: [90, 0, 0] }),
      mesh(sphere(0.14, 24, 16), m('detail', C.red), { p: [0.05, 1.28, 0.05] }), mesh(tube([[0.05, 1.38, 0.05], [0.12, 1.5, 0.0], [0.25, 1.56, -0.02]], 0.018, { seg: 12 }), m('detail', C.choc))]);
  });
  add('food', 'coffee', 'Coffee cup', 'coffee takeaway drink cafe latte', C.white, C.brown, () => grp([mesh(lathe([[0, -1.0], [0.5, -1.0], [0.52, -0.97], [0.68, 0.6], [0, 0.6]], 56), m('main', C.white)), mesh(lathe([[0.57, -0.42], [0.6, -0.42], [0.66, 0.2], [0.63, 0.2]], 56), m('accent', C.brown)),
    mesh(rcyl(0.74, 0.14, 0.05, 56), m('detail', C.ink), { p: [0, 0.66, 0] }), mesh(lathe(smooth([[0.66, 0], [0.6, 0.12], [0.3, 0.2], [0, 0.21]], 16), 56), m('detail', C.ink), { p: [0, 0.72, 0] })]));
  add('food', 'cupcake', 'Cupcake', 'cupcake muffin dessert sweet', C.pink, C.sky, () => {
    const w = new THREE.CylinderGeometry(0.66, 0.48, 0.7, 64, 1); const pos = w.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z); if (r > 0.01) { const k = 1 + 0.05 * Math.cos(16 * a); pos.setX(i, x * k); pos.setZ(i, z * k); } } w.computeVertexNormals();
    return grp([mesh(w, m('accent', C.sky), { p: [0, -0.65, 0] }), mesh(torus(0.58, 0.18, 18, 56), m('main', C.pink), { p: [0, -0.18, 0], r: [90, 0, 0] }), mesh(torus(0.42, 0.17, 18, 56), m('main', C.pink), { p: [0, 0.08, 0], r: [90, 0, 0] }),
      mesh(torus(0.24, 0.15, 18, 48), m('main', C.pink), { p: [0, 0.32, 0], r: [90, 0, 0] }), mesh(sphere(0.2, 32, 20), m('main', C.pink), { p: [0, 0.46, 0] }), mesh(sphere(0.15, 24, 16), m('detail', C.red), { p: [0, 0.7, 0] })]);
  });
  add('food', 'apple', 'Apple', 'apple fruit healthy teacher', C.red, C.leaf, () => grp([mesh(lathe(smooth([[0, -0.78], [0.42, -0.86], [0.86, -0.48], [0.98, 0.08], [0.82, 0.6], [0.4, 0.74], [0.12, 0.6], [0, 0.48]], 50), 64), m('main', C.red)),
    mesh(tube([[0, 0.5, 0], [0.02, 0.75, 0], [0.1, 0.92, 0]], 0.045, { seg: 12 }), m('detail', C.choc)), mesh(ex(leafShape(0.32), 0.04, 0.03, { bs: 3 }), m('accent', C.leaf), { p: [0.3, 0.85, 0], r: [10, 0, -60] })]));
  add('food', 'burger', 'Burger', 'burger hamburger fast food', C.tan, C.leaf, () => {
    const parts = [mesh(rcyl(0.95, 0.32, 0.14, 64), m('main', C.tan), { p: [0, -0.68, 0] }), mesh(rcyl(1.0, 0.28, 0.12, 64), m('detail', C.choc), { p: [0, -0.4, 0] }), mesh(rbox(1.75, 0.06, 1.75, 0.03), m('detail', C.yellow), { p: [0, -0.24, 0], r: [0, 45, 0] })];
    const lt = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; lt.push([Math.cos(a) * 0.95, -0.14 + Math.sin(a * 9) * 0.04, Math.sin(a) * 0.95]); }
    parts.push(mesh(tube(lt, 0.09, { seg: 160, closed: true }), m('accent', C.leaf)), mesh(lathe(smooth([[0.98, -0.08], [1.0, 0.08], [0.82, 0.48], [0.4, 0.68], [0, 0.72]], 30).concat([[0, 0.72]]).reverse().concat([[0, -0.08]]).reverse(), 64), m('main', C.tan), { p: [0, 0.0, 0] }));
    for (let i = 0; i < 14; i++) { const a = i * 2.4, rr = 0.2 + (i % 5) * 0.13, y = 0.72 * Math.sqrt(Math.max(0.02, 1 - Math.pow(rr / 1.02, 2))) - 0.02; parts.push(mesh(new THREE.CapsuleGeometry(0.03, 0.05, 4, 8), m('white', C.cream), { p: [Math.cos(a) * rr, y, Math.sin(a) * rr], r: [90, 0, a * 57], o: 'XYZ' })); }
    return grp(parts);
  });
  add('food', 'pizza', 'Pizza slice', 'pizza slice food italian', C.yellow, C.red, () => {
    const parts = [mesh(ex(roundPoly([[-0.8, 0.75], [0.8, 0.75], [0, -1.05]], [0.12, 0.12, 0.1]), 0.12, 0.06, { bs: 4 }), m('main', C.yellow)), mesh(tube([[-0.86, 0.8, 0], [0, 0.88, 0], [0.86, 0.8, 0]], 0.13, { seg: 30 }), m('detail', C.tan))];
    [[-0.3, 0.4], [0.28, 0.35], [0, -0.05], [-0.06, -0.55], [0.38, 0.05]].forEach(([x, y], i) => parts.push(mesh(rcyl(0.15 - (i === 3) * 0.04, 0.06, 0.02, 32), m('accent', C.red), { p: [x, y, 0.1], r: [90, 0, 0] })));
    return grp(parts, { r: [-20, 0, 0] });
  });
  add('food', 'watermelon', 'Watermelon', 'watermelon fruit summer fresh', C.coral, C.green, () => {
    const half = (r) => { const s = new THREE.Shape(); s.moveTo(-r, 0); s.absarc(0, 0, r, Math.PI, Math.PI * 2, false); s.lineTo(-r, 0); return s; };
    const parts = [mesh(ex(half(1.0), 0.3, 0.06, { bs: 4, cs: 36 }), m('accent', C.green), { p: [0, 0.4, 0] }), mesh(ex(half(0.9), 0.34, 0.05, { bs: 4, cs: 36 }), m('white', '#EAF7D7'), { p: [0, 0.4, 0] }), mesh(ex(half(0.82), 0.38, 0.05, { bs: 4, cs: 36 }), m('main', C.coral), { p: [0, 0.4, 0] })];
    [[-0.4, 0.15], [0, 0.0], [0.4, 0.15], [-0.2, -0.2], [0.2, -0.2]].forEach(([x, y]) => parts.push(mesh(sphere(0.05, 12, 8), m('ink', C.ink), { p: [x, y, 0.24], s: [0.8, 1.3, 0.5] })));
    return grp(parts, { r: [0, 0, 0] });
  });

  /* Travel */
  add('travel', 'plane', 'Aeroplane', 'plane flight travel trip airplane', C.white, C.blue, () => grp([mesh(new THREE.CapsuleGeometry(0.22, 1.5, 16, 40), m('main', C.white), { r: [0, 0, 90] }),
    mesh(ex(roundPoly([[-0.25, 0], [0.25, 0], [0.05, 1.05], [-0.18, 1.05]], 0.06), 0.05, 0.03, { bs: 3 }), m('accent', C.blue), { p: [0, 0, 0], r: [90, 0, 0] }), mesh(ex(roundPoly([[-0.25, 0], [0.25, 0], [0.05, -1.05], [-0.18, -1.05]], 0.06), 0.05, 0.03, { bs: 3 }), m('accent', C.blue), { r: [90, 0, 0] }),
    mesh(ex(roundPoly([[-0.98, 0.1], [-0.72, 0.1], [-0.95, 0.55], [-1.08, 0.55]], 0.04), 0.04, 0.02, { bs: 2 }), m('accent', C.blue)), mesh(ex(roundPoly([[-0.98, 0], [-0.78, 0], [-1.0, 0.35], [-1.06, 0.35]], 0.03), 0.04, 0.02, { bs: 2 }), m('accent', C.blue), { r: [90, 0, 0] }), mesh(ex(roundPoly([[-0.98, 0], [-0.78, 0], [-1.0, -0.35], [-1.06, -0.35]], 0.03), 0.04, 0.02, { bs: 2 }), m('accent', C.blue), { r: [90, 0, 0] }),
    ...[0.6, 0.4, 0.2, 0, -0.2].map((x) => mesh(sphere(0.05, 12, 8), m('detail', C.sky), { p: [x, 0.07, 0.2], s: [1, 1, 0.5] }))], { r: [0, -20, 18] }));
  add('travel', 'globe', 'Globe', 'globe world earth international web', C.blue, C.sky, () => {
    const parts = [mesh(sphere(0.86, 64, 40), m('main', C.blue))];
    for (let i = 0; i < 4; i++) parts.push(mesh(torus(0.87, 0.025, 8, 80), m('accent', C.sky), { r: [0, i * 45, 0] }));
    [-0.5, 0, 0.5].forEach((y) => parts.push(mesh(torus(Math.sqrt(0.87 * 0.87 - y * y), 0.025, 8, 72), m('accent', C.sky), { p: [0, y, 0], r: [90, 0, 0] })));
    parts.push(mesh(torus(1.0, 0.05, 10, 72, Math.PI * 1.2), m('gold', C.gold), { r: [0, 0, -126] }), mesh(rcyl(0.06, 0.25, 0.02, 16), m('gold', C.gold), { p: [0, -1.1, 0] }), mesh(rcyl(0.45, 0.12, 0.05, 48), m('detail', C.ink), { p: [0, -1.2, 0] }));
    return grp(parts, { r: [0, 0, 12] });
  });
  add('travel', 'pin', 'Map pin', 'location pin map place marker', C.coral, C.white, () => grp([mesh(ex(teardrop(0.78, 0.3, -1.15, 0), 0.5, 0.2, { bs: 6, cs: 40 }), m('main', C.coral)), mesh(sphere(0.3, 32, 20), m('accent', C.white), { p: [0, 0.3, 0.42], s: [1, 1, 0.4] })]));
  add('travel', 'suitcase', 'Suitcase', 'suitcase luggage travel trip holiday', C.teal, C.ink, () => {
    const h = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; h.push([Math.cos(a) * 0.3, 0.95 + Math.sin(a) * 0.2, 0]); }
    return grp([mesh(rbox(1.4, 1.9, 0.75, 0.22), m('main', C.teal)), mesh(tube(h, 0.06, { seg: 30 }), m('accent', C.ink)), ...[-0.38, 0, 0.38].map((x) => mesh(rbox(0.1, 1.92, 0.78, 0.04), m('detail', '#16A08A'), { p: [x, 0, 0] })),
      ...[-0.5, 0.5].map((x) => mesh(rcyl(0.1, 0.12, 0.04, 20), m('accent', C.ink), { p: [x, -1.02, 0.2], r: [0, 0, 90] })), ...[-0.5, 0.5].map((x) => mesh(rcyl(0.1, 0.12, 0.04, 20), m('accent', C.ink), { p: [x, -1.02, -0.2], r: [0, 0, 90] }))]);
  });
  add('travel', 'compass', 'Compass', 'compass direction navigate explore', C.gold, C.red, () => grp([mesh(rcyl(1.0, 0.3, 0.12, 72), m('main', C.gold), { r: [90, 0, 0] }), mesh(rcyl(0.84, 0.05, 0.02, 64), m('white', C.white), { p: [0, 0, 0.14], r: [90, 0, 0] }),
    mesh(ex(roundPoly([[0, 0.72], [0.16, 0], [-0.16, 0]], 0.03), 0.06, 0.03, { bs: 3 }), m('accent', C.red), { p: [0, 0, 0.2], r: [0, 0, -30] }), mesh(ex(roundPoly([[0, -0.72], [0.16, 0], [-0.16, 0]], 0.03), 0.06, 0.03, { bs: 3 }), m('detail', C.navy), { p: [0, 0, 0.2], r: [0, 0, -30] }),
    mesh(sphere(0.07, 16, 12), m('gold', C.gold), { p: [0, 0, 0.25] }), mesh(torus(0.13, 0.04, 10, 32), m('main', C.gold), { p: [0, 1.08, 0] })]));
  add('travel', 'hot-air-balloon', 'Hot-air balloon', 'balloon adventure travel sky', C.coral, C.yellow, () => {
    const prof = smooth([[0.2, -0.45], [0.55, -0.1], [0.85, 0.45], [0.75, 0.95], [0.4, 1.2], [0, 1.25]], 30);
    const parts = []; for (let i = 0; i < 10; i++) parts.push(mesh(lathe(prof, 6, i / 10 * Math.PI * 2, Math.PI * 2 / 10), m(i % 2 ? 'accent' : 'main', i % 2 ? C.yellow : C.coral)));
    [[0.18, 0.18], [-0.18, 0.18], [0.18, -0.18], [-0.18, -0.18]].forEach(([x, z]) => parts.push(mesh(tube([[x * 1.1, -0.45, z * 1.1], [x, -0.9, z]], 0.012, { seg: 4, rs: 6 }), m('detail', C.choc))));
    parts.push(mesh(rbox(0.46, 0.34, 0.46, 0.06), m('detail', C.brown), { p: [0, -1.06, 0] }));
    return grp(parts, { p: [0, -0.1, 0] });
  });
  add('travel', 'parasol', 'Beach umbrella', 'beach umbrella summer holiday sun', C.sky, C.white, () => {
    const prof = smooth([[1.05, -0.05], [0.7, 0.28], [0.3, 0.42], [0, 0.46]], 20);
    const parts = []; for (let i = 0; i < 8; i++) parts.push(mesh(lathe(prof, 6, i / 8 * Math.PI * 2, Math.PI * 2 / 8), m(i % 2 ? 'accent' : 'main', i % 2 ? C.white : C.sky)));
    parts.push(mesh(rcyl(0.04, 1.6, 0.02, 16), m('detail', C.tan), { p: [0, -0.5, 0] }), mesh(sphere(0.07, 16, 12), m('detail', C.tan), { p: [0, 0.5, 0] }));
    return grp(parts, { r: [0, 0, 18] });
  });

  /* Nature */
  add('nature', 'tree', 'Tree', 'tree nature eco green forest', C.green, C.brown, () => grp([mesh(rcyl(0.17, 0.9, 0.05, 24), m('accent', C.brown), { p: [0, -0.62, 0] }), ...[[0, 0.35, 0, 0.62], [-0.42, 0.05, 0.1, 0.45], [0.45, 0.1, 0.05, 0.48], [0.1, 0.0, 0.38, 0.42], [-0.1, 0.62, -0.1, 0.4]].map(([x, y, z, r]) => mesh(sphere(r, 40, 28), m('main', C.green), { p: [x, y, z] }))]));
  add('nature', 'pine', 'Pine tree', 'pine tree christmas forest winter', C.leaf, C.brown, () => grp([mesh(rcyl(0.14, 0.5, 0.04, 20), m('accent', C.brown), { p: [0, -0.85, 0] }), ...[[-0.62, 0.85, 0.62], [-0.12, 0.66, 0.55], [0.32, 0.46, 0.5]].map(([y, r, h]) => mesh(lathe([[0, 0]].concat(arc(r - 0.08, 0.08, 0.08, -90, 0, 4), [[0.03, h], [0, h + 0.02]]), 56), m('main', C.leaf), { p: [0, y, 0] }))]));
  add('nature', 'leaf', 'Leaf', 'leaf nature eco plant organic', C.leaf, C.lime, () => grp([mesh(ex(leafShape(1), 0.14, 0.1, { bs: 5, cs: 24 }), m('main', C.leaf)), mesh(tube([[0, -1.25, 0.12], [0, -0.5, 0.15], [0.02, 0.6, 0.12]], 0.04, { seg: 30 }), m('accent', C.lime)),
    ...[-0.5, -0.1, 0.3].map((y) => mesh(tube([[0, y, 0.15], [0.32, y + 0.25, 0.13]], 0.025, { seg: 8 }), m('accent', C.lime))), ...[-0.5, -0.1, 0.3].map((y) => mesh(tube([[0, y, 0.15], [-0.32, y + 0.25, 0.13]], 0.025, { seg: 8 }), m('accent', C.lime)))], { r: [0, 0, -30] }));
  add('nature', 'flower', 'Flower', 'flower spring bloom garden', C.pink, C.yellow, () => {
    const parts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push(mesh(sphere(1, 32, 20), m('main', C.pink), { p: [Math.cos(a) * 0.45, 0.35 + Math.sin(a) * 0.45, 0], r: [0, 0, a / D], s: [0.42, 0.3, 0.14] })); }
    parts.push(mesh(sphere(0.26, 32, 20), m('accent', C.yellow), { p: [0, 0.35, 0.08], s: [1, 1, 0.7] }), mesh(tube([[0, -0.1, -0.02], [0.05, -0.6, 0], [-0.02, -1.1, 0]], 0.05, { seg: 20 }), m('detail', C.leaf)), mesh(ex(leafShape(0.28), 0.04, 0.03, { bs: 3 }), m('detail', C.leaf), { p: [0.24, -0.62, 0], r: [0, 0, -55] }));
    return grp(parts);
  });
  add('nature', 'sun', 'Sun', 'sun summer sunny weather bright', C.yellow, C.orange, () => {
    const parts = [mesh(sphere(0.62, 56, 40), m('main', C.yellow))];
    for (let i = 0; i < 10; i++) { const a = i / 10 * 360; parts.push(mesh(new THREE.CapsuleGeometry(0.08, 0.22, 8, 16), m('accent', C.orange), { p: [Math.cos(a * D) * 0.92, Math.sin(a * D) * 0.92, 0], r: [0, 0, a - 90] })); }
    return grp(parts);
  });
  add('nature', 'moon', 'Moon', 'moon night sleep crescent', C.lilac, C.yellow, () => grp([mesh(ex(crescent(), 0.4, 0.18, { bs: 7 }), m('main', C.lilac), { r: [0, 0, 25] }), mesh(ex(roundPoly(starPts(4, 0.22, 0.07), 0.02), 0.06, 0.04, { bs: 3 }), m('accent', C.yellow), { p: [0.55, 0.45, 0.1] }), mesh(ex(roundPoly(starPts(4, 0.14, 0.05), 0.02), 0.05, 0.03, { bs: 3 }), m('accent', C.yellow), { p: [0.75, -0.15, 0.05] })]));
  add('nature', 'cloud', 'Cloud', 'cloud weather sky storage', C.cloud, null, () => grp([[-0.62, -0.12, 0, 0.45], [0.0, 0.18, 0, 0.62], [0.6, -0.05, 0, 0.5], [-0.2, -0.28, 0.12, 0.45], [0.3, -0.3, 0.1, 0.42]].map(([x, y, z, r]) => mesh(sphere(r, 40, 28), m('main', C.cloud), { p: [x, y, z], s: [1, 1, 0.8] }))));
  add('nature', 'lightning', 'Lightning', 'lightning bolt energy power flash fast', C.yellow, null, () => mesh(ex(roundPoly([[0.22, 1.05], [-0.6, -0.08], [-0.05, -0.08], [-0.28, -1.05], [0.62, 0.18], [0.06, 0.18]], 0.08), 0.32, 0.12, { bs: 6 }), m('main', C.yellow)));
  add('nature', 'rainbow', 'Rainbow', 'rainbow pride colourful hope weather', C.red, C.yellow, () => grp([mesh(torus(0.95, 0.12, 18, 72, Math.PI), m('main', C.red)), mesh(torus(0.72, 0.12, 18, 64, Math.PI), m('accent', C.yellow)), mesh(torus(0.49, 0.12, 18, 56, Math.PI), m('detail', C.sky)),
    ...[-0.72, 0.72].map((x) => grp([[-0.2, 0, 0.22], [0.05, 0.08, 0.27], [0.28, -0.02, 0.2]].map(([dx, dy, r]) => mesh(sphere(r, 28, 18), m('white', C.white), { p: [x + dx, dy - 0.05, 0.1] }))))], { p: [0, -0.3, 0] }));
  add('nature', 'mushroom', 'Mushroom', 'mushroom forest fairy nature', C.red, C.cream, () => {
    const parts = [mesh(lathe(smooth([[0, -1.0], [0.3, -0.98], [0.33, -0.6], [0.24, -0.1], [0.26, 0.15]], 24).concat([[0, 0.15]]), 40), m('accent', C.cream)),
      mesh(lathe(smooth([[0, 0.05], [0.7, 0.08], [1.0, 0.12], [0.9, 0.55], [0.5, 0.85], [0, 0.92]], 40), 64), m('main', C.red))];
    [[0.0, 0.88], [0.45, 0.62], [-0.45, 0.62], [0.72, 0.32], [-0.72, 0.32], [0.25, 0.45]].forEach(([x, y], i) => { const z = Math.sqrt(Math.max(0, 0.8 - x * x)) * 0.75 + 0.05; parts.push(mesh(sphere(0.11 - (i % 3) * 0.02, 16, 12), m('white', C.white), { p: [x, y, i === 0 ? 0 : z], s: [1, 1, 0.5] })); });
    return grp(parts);
  });

  /* Learning */
  add('learn', 'book', 'Book', 'book read study library education', C.blue, C.white, () => grp([mesh(rbox(1.5, 2.0, 0.36, 0.06), m('main', C.blue)), mesh(rbox(1.42, 1.88, 0.27, 0.02), m('accent', C.white), { p: [0.07, 0, 0] }),
    mesh(rbox(0.12, 0.5, 0.02, 0.01), m('detail', C.coral), { p: [0.3, -1.1, 0.12] }), mesh(rbox(0.9, 0.12, 0.02, 0.02), m('detail', C.yellow), { p: [0, 0.4, 0.19] })], { r: [0, -12, 0] }));
  add('learn', 'books', 'Stack of books', 'books stack library study school', C.coral, C.teal, () => grp([[C.coral, 'main', 0, -0.6, 0], [C.teal, 'accent', 0.08, -0.2, 8], [C.yellow, 'detail', -0.05, 0.2, -6]].map(([c, r, dx, y, a]) => grp([mesh(rbox(1.9, 0.36, 1.25, 0.05), m(r, c)), mesh(rbox(1.82, 0.27, 1.2, 0.02), m('white', C.white), { p: [0, 0, 0.04] })], { p: [dx, y, 0], r: [0, a, 0] }))));
  add('learn', 'grad-cap', 'Graduation cap', 'graduation cap school university degree', C.ink, C.gold, () => grp([mesh(rbox(1.9, 0.08, 1.9, 0.04), m('main', C.ink), { p: [0, 0.3, 0], r: [0, 45, 0] }), mesh(lathe([[0, -0.3], [0.62, -0.3], [0.66, 0.0], [0.6, 0.28], [0, 0.28]], 56), m('main', C.ink)),
    mesh(sphere(0.08, 16, 12), m('accent', C.gold), { p: [0, 0.37, 0] }), mesh(tube([[0, 0.37, 0], [0.6, 0.36, 0.55], [0.9, 0.3, 0.75], [0.95, -0.1, 0.8]], 0.025, { seg: 20, type: 'centripetal' }), m('accent', C.gold)),
    mesh(lathe([[0, 0], [0.07, -0.02], [0.09, -0.3], [0, -0.32]], 20), m('accent', C.gold), { p: [0.95, -0.1, 0.8] })], { r: [12, 0, 0] }));
  add('learn', 'atom', 'Atom', 'atom science physics chemistry', C.sky, C.purple, () => {
    const parts = [mesh(sphere(0.24, 40, 28), m('accent', C.purple))];
    [0, 60, -60].forEach((a, i) => { const ring = grp([mesh(torus(0.95, 0.045, 12, 96), m('main', C.sky)), mesh(sphere(0.09, 20, 14), m('accent', C.purple), { p: [Math.cos(i * 2) * 0.95, Math.sin(i * 2) * 0.95, 0] })], { s: [1, 0.38, 1] }); const g = grp([ring], { r: [0, 0, a] }); parts.push(g); });
    return grp(parts, { r: [15, 0, 0] });
  });
  add('learn', 'flask', 'Flask', 'flask science lab chemistry experiment', C.lime, C.purple, () => grp([mesh(lathe([[0, -1.0], [0.82, -1.0], [0.86, -0.9], [0.24, 0.35], [0.24, 0.85], [0.3, 0.9], [0.3, 0.95], [0, 0.95]], 56), glass('#CFEAFF')),
    mesh(lathe([[0, -0.95], [0.76, -0.95], [0.8, -0.86], [0.5, -0.25], [0, -0.25]], 56), m('main', C.lime)), mesh(sphere(0.07, 16, 12), m('white', C.white), { p: [0.1, 0.05, 0.05] }), mesh(sphere(0.05, 16, 12), m('white', C.white), { p: [-0.05, 0.3, 0.02] }),
    mesh(rcyl(0.28, 0.16, 0.04, 32), m('accent', C.purple), { p: [0, 1.0, 0] })]));
  add('learn', 'backpack', 'Backpack', 'backpack school bag hiking', C.orange, C.ink, () => grp([mesh(rbox(1.4, 1.8, 0.75, 0.38), m('main', C.orange)), mesh(rbox(1.0, 0.8, 0.3, 0.16), m('accent', C.choc), { p: [0, -0.35, 0.42] }),
    mesh(tube([[-0.3, 0.88, 0], [0, 1.12, 0], [0.3, 0.88, 0]], 0.06, { seg: 16 }), m('detail', C.ink)), mesh(tube([[-0.42, -0.05, 0.58], [0.42, -0.05, 0.58]], 0.02, { seg: 6 }), m('detail', C.ink)), mesh(rbox(0.12, 0.2, 0.06, 0.03), m('silver', C.silver), { p: [0.3, -0.08, 0.58] })]));

  /* Arrows & symbols */
  add('symbols', 'arrow-right', 'Arrow', 'arrow right next forward direction', C.blue, null, () => mesh(ex(roundPoly([[-1, -0.28], [0.15, -0.28], [0.15, -0.7], [1, 0], [0.15, 0.7], [0.15, 0.28], [-1, 0.28]], 0.12), 0.38, 0.14, { bs: 6 }), m('main', C.blue)));
  add('symbols', 'arrow-curved', 'Curved arrow', 'arrow curved redo turn loop', C.purple, null, () => { const p = arc3(0, -0.1, 0.78, 200, -20, 30); const end = p[p.length - 1]; return grp([mesh(tube(p, 0.16, { seg: 60, rs: 18 }), m('main', C.purple)), mesh(lathe([[0, 0], [0.36, 0.0], [0, 0.55]], 40), m('main', C.purple), { p: [end[0] + 0.05, end[1] + 0.1, 0], r: [0, 0, 160] })]); });
  add('symbols', 'trend-up', 'Growth arrow', 'growth up trend profit success', C.green, null, () => { const p = [[-1.0, -0.75, 0], [-0.4, -0.15, 0], [0.0, -0.45, 0], [0.62, 0.3, 0]]; return grp([mesh(tube(p, 0.13, { seg: 60, tension: 0, type: 'catmullrom', rs: 16 }), m('main', C.green)), mesh(lathe([[0, 0], [0.32, 0], [0, 0.5]], 40), m('main', C.green), { p: [0.6, 0.27, 0], r: [0, 0, -50] })]); });
  add('symbols', 'check', 'Check mark', 'check tick done yes approve correct', C.green, C.white, () => grp([mesh(rcyl(1.0, 0.36, 0.14, 72), m('main', C.green), { r: [90, 0, 0] }), mesh(tube([[-0.45, 0.02, 0.24], [-0.12, -0.32, 0.24], [0.5, 0.36, 0.24]], 0.1, { seg: 20, tension: 0 }), m('accent', C.white))]));
  add('symbols', 'cross', 'Cross mark', 'cross close no wrong cancel delete', C.red, null, () => grp([mesh(rbox(0.5, 2.0, 0.5, 0.25), m('main', C.red), { r: [0, 0, 45] }), mesh(rbox(0.5, 2.0, 0.5, 0.25), m('main', C.red), { r: [0, 0, -45] })]));
  add('symbols', 'plus', 'Plus', 'plus add new more positive', C.teal, null, () => grp([mesh(rbox(0.56, 1.9, 0.56, 0.28), m('main', C.teal)), mesh(rbox(1.9, 0.56, 0.56, 0.28), m('main', C.teal))]));
  add('symbols', 'lock', 'Padlock', 'lock secure private password safe', C.gold, C.silver, () => { const u = arc3(0, 0.3, 0.42, 180, 0, 20); u.unshift([-0.42, -0.1, 0]); u.push([0.42, -0.1, 0]); return grp([mesh(tube(u, 0.11, { seg: 50, rs: 16 }), m('accent', C.silver)), mesh(rbox(1.4, 1.1, 0.55, 0.18), m('main', C.gold), { p: [0, -0.45, 0] }),
    mesh(rcyl(0.13, 0.1, 0.02, 24), m('ink', C.ink), { p: [0, -0.35, 0.28], r: [90, 0, 0] }), mesh(rbox(0.1, 0.26, 0.1, 0.03), m('ink', C.ink), { p: [0, -0.52, 0.29] })]); });
  add('symbols', 'shield', 'Shield', 'shield security protect safe verified', C.blue, C.white, () => grp([mesh(ex(roundPoly([[-0.85, 0.78], [0, 1.02], [0.85, 0.78], [0.8, -0.1], [0, -1.02], [-0.8, -0.1]], [0.2, 0.15, 0.2, 0.4, 0.15, 0.4]), 0.36, 0.14, { bs: 6 }), m('main', C.blue)),
    mesh(tube([[-0.32, 0.02, 0.28], [-0.06, -0.24, 0.28], [0.36, 0.3, 0.28]], 0.08, { seg: 20, tension: 0 }), m('accent', C.white))]));
  add('symbols', 'bell', 'Bell', 'bell notification alert reminder', C.yellow, C.orange, () => grp([mesh(lathe(smooth([[0.95, -0.55], [0.82, -0.4], [0.7, 0.1], [0.55, 0.55], [0.25, 0.75], [0, 0.78]], 30), 64), m('main', C.yellow)), mesh(torus(0.92, 0.07, 12, 72), m('main', C.yellow), { p: [0, -0.56, 0], r: [90, 0, 0] }),
    mesh(sphere(0.2, 24, 16), m('accent', C.orange), { p: [0, -0.72, 0] }), mesh(torus(0.13, 0.05, 10, 32), m('main', C.yellow), { p: [0, 0.88, 0] })], { r: [0, 0, 14] }));
  add('symbols', 'target', 'Target', 'target goal aim focus objective', C.red, C.white, () => grp([mesh(rcyl(1.0, 0.24, 0.08, 72), m('main', C.red), { r: [90, 0, 0] }), mesh(rcyl(0.74, 0.26, 0.06, 64), m('accent', C.white), { r: [90, 0, 0] }), mesh(rcyl(0.5, 0.28, 0.05, 56), m('main', C.red), { r: [90, 0, 0] }), mesh(rcyl(0.26, 0.3, 0.04, 40), m('accent', C.white), { r: [90, 0, 0] }),
    grp([mesh(rcyl(0.035, 1.0, 0.01, 12), m('ink', C.ink), { p: [0, 0.5, 0] }), mesh(lathe([[0, 0], [0.06, 0.02], [0, 0.18]], 16), m('ink', C.ink), { p: [0, -0.15, 0] }), ...[0, 120, 240].map((a) => mesh(ex(roundPoly([[0, 0], [0.18, 0.1], [0.18, 0.3], [0, 0.22]], 0.02), 0.01, 0.01, { bs: 1 }), m('detail', C.yellow), { p: [0, 0.82, 0], r: [0, a, 0] }))], { p: [0.05, 0.05, 0.2], r: [-55, 0, -30] })]));
  add('symbols', 'question', 'Question mark', 'question help faq ask support', C.purple, null, () => { const p = arc3(0, 0.38, 0.42, 160, -60, 24); p.push([0.05, -0.12, 0], [0, -0.35, 0]); return grp([mesh(tube(p, 0.15, { seg: 60, rs: 16 }), m('main', C.purple)), mesh(sphere(0.17, 32, 20), m('main', C.purple), { p: [0, -0.8, 0] })]); });
  add('symbols', 'exclamation', 'Exclamation mark', 'exclamation alert warning important', C.orange, null, () => grp([mesh(lathe(smooth([[0, -0.3], [0.12, -0.28], [0.2, 0.3], [0.22, 0.85], [0.15, 1.05], [0, 1.08]], 24), 48), m('main', C.orange), { p: [0, -0.15, 0] }), mesh(sphere(0.19, 32, 20), m('main', C.orange), { p: [0, -0.85, 0] })]));

  return L;
}

export const CATEGORIES = [
  ['shapes', 'Shapes'], ['faces', 'Faces'], ['love', 'Hearts & stars'], ['party', 'Celebration'], ['tech', 'Tech'], ['office', 'Office'],
  ['money', 'Money'], ['food', 'Food'], ['travel', 'Travel'], ['nature', 'Nature'], ['learn', 'Learning'], ['symbols', 'Arrows & symbols']
];
