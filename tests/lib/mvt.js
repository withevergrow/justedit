'use strict';
/* A tiny Mapbox Vector Tile (MVT 2.1) writer for the maps tests: one made-up tile in the OpenMapTiles schema (water, a park,
   a neighbourhood, buildings, roads, a town label), served for every z/x/y so MapLibre has something to draw without any
   real map server. No real map data. */
function varint(n, out) { n = Math.floor(n); while (n > 127) { out.push((n & 127) | 128); n = Math.floor(n / 128); } out.push(n); }
function zz(n) { return (n << 1) ^ (n >> 31); }
function key(field, type, out) { varint((field << 3) | type, out); }
function bytes(field, buf, out) { key(field, 2, out); varint(buf.length, out); for (let i = 0; i < buf.length; i++) out.push(buf[i]); }
function str(field, s, out) { bytes(field, Buffer.from(s, 'utf8'), out); }
function uint(field, n, out) { key(field, 0, out); varint(n, out); }
function packed(field, list, out) { const b = []; list.forEach((n) => varint(n, b)); bytes(field, b, out); }
/* geometry: [[x, y], ...] rings or lines; type 1 point, 2 line, 3 polygon */
function geom(type, parts) {
  const cmds = []; let cx = 0, cy = 0;
  parts.forEach((pts) => {
    const move = (pts.length && type === 1) ? pts.length : 1;
    cmds.push((1 & 7) | (move << 3));
    const first = type === 1 ? pts : [pts[0]];
    first.forEach((p) => { cmds.push(zz(p[0] - cx), zz(p[1] - cy)); cx = p[0]; cy = p[1]; });
    if (type === 1) return;
    const rest = pts.slice(1, type === 3 ? pts.length : undefined);
    if (rest.length) { cmds.push((2 & 7) | (rest.length << 3)); rest.forEach((p) => { cmds.push(zz(p[0] - cx), zz(p[1] - cy)); cx = p[0]; cy = p[1]; }); }
    if (type === 3) cmds.push(7 | (1 << 3));
  });
  return cmds;
}
function layer(name, feats) {
  const keys = [], vals = [], kIdx = {}, vIdx = {};
  const fbufs = feats.map((f, i) => {
    const tags = [];
    Object.keys(f.props || {}).forEach((k) => {
      if (kIdx[k] == null) { kIdx[k] = keys.length; keys.push(k); }
      const v = f.props[k], vk = typeof v + ':' + v;
      if (vIdx[vk] == null) { vIdx[vk] = vals.length; vals.push(v); }
      tags.push(kIdx[k], vIdx[vk]);
    });
    const b = [];
    uint(1, i + 1, b);
    if (tags.length) packed(2, tags, b);
    uint(3, f.type, b);
    packed(4, geom(f.type, f.parts), b);
    return b;
  });
  const out = [];
  uint(15, 2, out);
  str(1, name, out);
  fbufs.forEach((b) => bytes(2, b, out));
  keys.forEach((k) => str(3, k, out));
  vals.forEach((v) => { const b = []; if (typeof v === 'number') uint(4, v, b); else str(1, String(v), b); bytes(4, b, out); });
  uint(5, 4096, out);
  return out;
}
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function sampleTile() {
  const out = [];
  const L = [
    layer('water', [{ type: 3, props: { class: 'ocean' }, parts: [rect(0, 2700, 4096, 4096)] }]),
    layer('landuse', [{ type: 3, props: { class: 'residential' }, parts: [rect(200, 200, 2400, 2500)] }]),
    layer('park', [{ type: 3, props: { class: 'park', name: 'Test Park' }, parts: [rect(2600, 300, 3800, 1500)] }]),
    layer('building', [{ type: 3, props: {}, parts: [rect(400, 400, 800, 700)] }, { type: 3, props: {}, parts: [rect(1000, 450, 1300, 900)] }]),
    layer('transportation', [
      { type: 2, props: { class: 'primary' }, parts: [[[0, 2000], [4096, 1900]]] },
      { type: 2, props: { class: 'minor' }, parts: [[[1200, 0], [1250, 4096]]] },
      { type: 2, props: { class: 'motorway' }, parts: [[[0, 0], [4096, 2600]]] }
    ]),
    layer('transportation_name', [{ type: 2, props: { class: 'primary', name: 'Main Street' }, parts: [[[0, 2000], [4096, 1900]]] }]),
    layer('place', [{ type: 1, props: { class: 'town', name: 'Testville' }, parts: [[[1500, 1100]]] }])
  ];
  L.forEach((b) => bytes(3, b, out));
  return Buffer.from(out);
}
module.exports = { sampleTile };
