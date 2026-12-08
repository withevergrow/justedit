/* Geometry for tools/illustrations/build.js: transforms and rough bounding boxes (control points count, which over-estimates a little). */
'use strict';
const I = [1, 0, 0, 1, 0, 0];
function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
function parseTransform(s) {
  let m = I;
  String(s || '').replace(/(\w+)\s*\(([^)]*)\)/g, (_, fn, args) => {
    const a = args.split(/[\s,]+/).filter(Boolean).map(Number);
    let t = I;
    if (fn === 'translate') t = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (fn === 'scale') t = [a[0], 0, 0, a.length > 1 ? a[1] : a[0], 0, 0];
    else if (fn === 'rotate') { const r = (a[0] || 0) * Math.PI / 180, c = Math.cos(r), s2 = Math.sin(r); t = [c, s2, -s2, c, 0, 0]; if (a.length > 2) t = mul(mul([1, 0, 0, 1, a[1], a[2]], t), [1, 0, 0, 1, -a[1], -a[2]]); }
    else if (fn === 'matrix') t = a.slice(0, 6);
    else if (fn === 'skewX') t = [1, 0, Math.tan((a[0] || 0) * Math.PI / 180), 1, 0, 0];
    else if (fn === 'skewY') t = [1, Math.tan((a[0] || 0) * Math.PI / 180), 0, 1, 0, 0];
    m = mul(m, t);
    return '';
  });
  return m;
}
function pt(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function pathPoints(d) {
  const pts = [];
  const toks = String(d).match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  const n = () => parseFloat(toks[i++]);
  const need = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const c = cmd.toLowerCase(), rel = cmd === c;
    if (c === 'z') { x = sx; y = sy; if (i < toks.length && !/[a-zA-Z]/.test(toks[i])) break; continue; }
    if (!(c in need)) break;
    const a = []; for (let k = 0; k < need[c]; k++) a.push(n());
    if (a.some(isNaN)) break;
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (c === 'm') { x = ox + a[0]; y = oy + a[1]; sx = x; sy = y; pts.push([x, y]); cmd = rel ? 'l' : 'L'; }
    else if (c === 'l' || c === 't') { x = ox + a[0]; y = oy + a[1]; pts.push([x, y]); }
    else if (c === 'h') { x = ox + a[0]; pts.push([x, y]); }
    else if (c === 'v') { y = oy + a[0]; pts.push([x, y]); }
    else if (c === 'c') { pts.push([ox + a[0], oy + a[1]], [ox + a[2], oy + a[3]]); x = ox + a[4]; y = oy + a[5]; pts.push([x, y]); }
    else if (c === 's' || c === 'q') { pts.push([ox + a[0], oy + a[1]]); x = ox + a[2]; y = oy + a[3]; pts.push([x, y]); }
    else if (c === 'a') { x = ox + a[5]; y = oy + a[6]; pts.push([x, y]); }
  }
  return pts;
}
/* local points of a shape element (before its own transform) */
function shapePoints(n) {
  const a = n.attrs, f = k => parseFloat(a[k]) || 0;
  if (n.name === 'path') return pathPoints(a.d || '');
  if (n.name === 'rect') return [[f('x'), f('y')], [f('x') + f('width'), f('y') + f('height')]];
  if (n.name === 'circle') return [[f('cx') - f('r'), f('cy') - f('r')], [f('cx') + f('r'), f('cy') + f('r')]];
  if (n.name === 'ellipse') return [[f('cx') - f('rx'), f('cy') - f('ry')], [f('cx') + f('rx'), f('cy') + f('ry')]];
  if (n.name === 'line') return [[f('x1'), f('y1')], [f('x2'), f('y2')]];
  if (n.name === 'polyline' || n.name === 'polygon') { const v = String(a.points || '').split(/[\s,]+/).filter(Boolean).map(Number); const o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push([v[i], v[i + 1]]); return o; }
  return [];
}
const SHAPE = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
/* sets node._bb = {x0,y0,x1,y1} (root space) on every drawn shape; returns the count */
function measure(n, m, inDefs) {
  const mm = n.attrs && n.attrs.transform ? mul(m, parseTransform(n.attrs.transform)) : m;
  let count = 0;
  if (SHAPE.has(n.name) && !inDefs) {
    const pts = shapePoints(n).map(p => pt(mm, p[0], p[1]));
    if (pts.length) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const sw = (n.attrs.stroke && n.attrs.stroke !== 'none' ? (parseFloat(n.attrs['stroke-width']) || 1) : 0) / 2;
      n._bb = { x0: Math.min(...xs) - sw, y0: Math.min(...ys) - sw, x1: Math.max(...xs) + sw, y1: Math.max(...ys) + sw };
      count++;
    }
  }
  const defs = inDefs || n.name === 'defs' || n.name === 'clipPath' || n.name === 'linearGradient' || n.name === 'radialGradient';
  n.children.forEach(c => { count += measure(c, mm, defs); });
  return count;
}
module.exports = { measure, parseTransform, mul, I };
