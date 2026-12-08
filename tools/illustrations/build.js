#!/usr/bin/env node
/* JustEdit: builds assets/data/illustrations/ from the downloaded source packs. Never runs anything it reads: the
   source SVGs are parsed as text and rewritten (docs/licenses/illustrations.md says where each pack comes from).

     node tools/illustrations/build.js <downloads-dir>

   <downloads-dir> holds one folder per pack: illl/ (realvjy/illlustrations, MIT), cool/ (realvjy/coolshap.es public/shapes/svg,
   MIT), doodles/ (opendoodles.com, CC0), peeps/ (openpeeps.com, CC0).

   Each file is sanitised (only svg, g, path, rect, circle, ellipse, line, polyline, polygon, defs, gradients and clipPath survive;
   no script, style sheet, text, image, filter, mask, foreignObject, use, event handler or external reference), its CSS classes are
   inlined, numbers are rounded, and every fill/stroke colour is mapped to a colour role (primary, accent, ink, skin). An element
   that takes part in a role carries class="f3" (fill) and/or class="s1" (stroke); the root's data-k lists  key:role:shade  where
   shade is the lightness offset in percent from the role's base colour, and data-roles lists role:#base. le-illustrations.js reads
   both to recolour: new colour = the picked colour's hue and saturation with the original shade offset. */
'use strict';
const fs = require('fs');
const path = require('path');
const { measure, I } = require('./geom');

const MAIN = require.main === module;   /* build-flowers.js requires this file for convert() and friends */
const SRC = process.argv[2];
if (MAIN && !SRC) { console.error('usage: node tools/illustrations/build.js <downloads-dir>'); process.exit(1); }
const OUT = path.join(__dirname, '..', '..', 'assets', 'data', 'illustrations');

/* ---------------------------------------------------------------- tiny XML parser (text only) */
function parseXml(src) {
  src = src.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  const root = { name: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[2]) {
      if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
      const attrs = {};
      m[3].replace(/([^\s=\/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (_, k, a, b) => { attrs[k] = a !== undefined ? a : b; return ''; });
      const el = { name: m[2], attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      if (!m[4]) stack.push(el);
    } else {
      const t = m[5] !== undefined ? m[5] : m[6];
      if (t && t.trim()) stack[stack.length - 1].children.push({ name: '#text', text: t });
    }
  }
  return root.children.find(c => c.name === 'svg') || null;
}

/* ---------------------------------------------------------------- colours */
const NAMED = { white: '#ffffff', black: '#000000', gray: '#808080', grey: '#808080', red: '#ff0000', blue: '#0000ff', green: '#008000', yellow: '#ffff00', orange: '#ffa500', silver: '#c0c0c0' };
function parseColor(v) {
  if (v == null) return null;
  v = String(v).trim().toLowerCase();
  if (!v || v === 'none' || v === 'transparent') return { none: true };
  if (v === 'currentcolor') return { hex: '#000000' };
  if (/^url\(/.test(v)) return { url: v };
  if (NAMED[v]) return { hex: NAMED[v] };
  let m = /^#([0-9a-f]{3,8})$/.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length === 6) return { hex: '#' + h };
    if (h.length === 8) return { hex: '#' + h.slice(0, 6), alpha: parseInt(h.slice(6), 16) / 255 };
    return null;
  }
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:[\s,\/]+([\d.]+%?))?\s*\)$/.exec(v);
  if (m) {
    const c = [m[1], m[2], m[3]].map(x => Math.max(0, Math.min(255, Math.round(/%$/.test(x) ? parseFloat(x) * 2.55 : parseFloat(x)))));
    return { hex: '#' + c.map(x => x.toString(16).padStart(2, '0')).join('') };
  }
  return null;
}
function hsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

/* ---------------------------------------------------------------- sanitise + inline CSS */
const KEEP_TAGS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath']);
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const KEEP_ATTRS = new Set(['d', 'points', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'fill-rule', 'clip-rule', 'opacity', 'fill-opacity', 'stroke-opacity', 'stop-color', 'stop-opacity', 'offset', 'id', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'fx', 'fy', 'clip-path', 'viewBox', 'xmlns', 'class']);
const PRES = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'fill-rule', 'clip-rule', 'opacity', 'fill-opacity', 'stroke-opacity', 'stop-color', 'stop-opacity'];
const DEFAULTS = { 'fill-rule': 'nonzero', 'clip-rule': 'nonzero', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', opacity: '1', 'fill-opacity': '1', 'stroke-opacity': '1', 'stop-opacity': '1', 'stroke-width': '1', 'stroke-dashoffset': '0' };

function cssRules(el, out) {
  if (el.name === 'style') {
    const css = el.children.map(c => c.text || '').join('').replace(/\/\*[\s\S]*?\*\//g, '');
    css.replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => {
      const decls = parseDecls(body);
      sel.split(',').forEach(s => { s = s.trim(); const m = /^\.([\w-]+)$/.exec(s); if (m) out[m[1]] = Object.assign(out[m[1]] || {}, decls); });
      return '';
    });
  }
  el.children.forEach(c => c.name !== '#text' && cssRules(c, out));
}
function parseDecls(body) {
  const o = {};
  String(body).split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) o[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim(); });
  return o;
}

let FLAGS;   /* per file: things the sanitiser had to drop that change the picture */
function clean(el, rules) {
  if (el.name === '#text') return null;
  if (!KEEP_TAGS.has(el.name)) {
    if (['filter', 'mask', 'text', 'image', 'use', 'foreignObject', 'pattern', 'script', 'switch', 'symbol'].includes(el.name)) FLAGS[el.name] = (FLAGS[el.name] || 0) + 1;
    return null;
  }
  const a = {};
  /* attribute < class rule < inline style */
  Object.keys(el.attrs).forEach(k => { if (KEEP_ATTRS.has(k)) a[k] = el.attrs[k]; });
  (el.attrs.class || '').split(/\s+/).forEach(c => { if (rules[c]) Object.keys(rules[c]).forEach(k => { if (PRES.includes(k)) a[k] = rules[c][k]; }); });
  if (el.attrs.style) { const d = parseDecls(el.attrs.style); Object.keys(d).forEach(k => { if (PRES.includes(k)) a[k] = d[k]; }); }
  delete a.class;
  if (a.filter) { FLAGS.filterAttr = 1; }
  ['transform', 'clip-path', 'fill', 'stroke', 'stop-color', 'd', 'points'].forEach(k => { if (a[k] && /(javascript|data:|https?:)/i.test(a[k])) delete a[k]; });
  if (a['clip-path'] && !/^url\(#[\w.:-]+\)$/.test(a['clip-path'].trim())) delete a['clip-path'];
  const node = { name: el.name, attrs: a, children: [] };
  el.children.forEach(c => { const k = clean(c, rules); if (k) node.children.push(k); });
  return node;
}

/* ---------------------------------------------------------------- numbers */
function num(n, dp) {
  let s = (Math.round(n * Math.pow(10, dp)) / Math.pow(10, dp)).toString();
  if (s === '-0') s = '0';
  s = s.replace(/^(-?)0\./, '$1.');
  return s;
}
function roundNums(str, dp) {
  return str.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, m => num(parseFloat(m), dp));
}
function packPath(d, dp) {
  if (/[aA]\s*[-.\d]+[\s,]+[-.\d]+[\s,]+[-.\d]+[\s,]*[01][01]/.test(d) || /[aA][^a-zA-Z]*[01][01]\d/.test(d)) return roundNums(d, dp + 1).replace(/\s+/g, ' ').trim();   /* arcs with packed flags: keep precision */
  let out = roundNums(d, dp);
  out = out.replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').replace(/\s*([a-zA-Z])\s*/g, '$1').trim();
  out = out.replace(/(\d) (-)/g, '$1$2').replace(/(\.\d+) (\.)/g, '$1$2');
  return out;
}

/* ---------------------------------------------------------------- tree helpers */
function walk(n, fn, parent) { fn(n, parent); n.children.forEach(c => walk(c, fn, n)); }

/* push fill / stroke down so every shape states its own colours, then drop them from groups */
function resolveInherit(n, inh) {
  const cur = Object.assign({}, inh);
  ['fill', 'stroke'].forEach(k => { if (n.attrs[k] !== undefined) cur[k] = n.attrs[k]; });
  if (SHAPES.has(n.name)) {
    if (n.attrs.fill === undefined) n.attrs.fill = cur.fill !== undefined ? cur.fill : '#000000';
    if (n.attrs.stroke === undefined && cur.stroke !== undefined) n.attrs.stroke = cur.stroke;
    ['stroke-width', 'stroke-linecap', 'stroke-linejoin'].forEach(k => { /* inherited line settings only matter when stroked */ });
  } else if (n.name === 'g') {
    ['fill', 'stroke'].forEach(k => { delete n.attrs[k]; });
  }
  /* line settings stay on the group (they inherit by themselves) */
  n.children.forEach(c => resolveInherit(c, cur));
}

function areaWeight(n, vbArea) {
  const a = n.attrs;
  if (n.name === 'path' || n.name === 'polygon' || n.name === 'polyline') return 1 + String(a.d || a.points || '').length / 120;
  if (n.name === 'rect') { const w = parseFloat(a.width) || 0, h = parseFloat(a.height) || 0; return 1 + Math.min(60, w * h / vbArea * 60); }
  if (n.name === 'circle') { const r = parseFloat(a.r) || 0; return 1 + Math.min(60, Math.PI * r * r / vbArea * 60); }
  if (n.name === 'ellipse') { const rx = parseFloat(a.rx) || 0, ry = parseFloat(a.ry) || 0; return 1 + Math.min(60, Math.PI * rx * ry / vbArea * 60); }
  return 1;
}

/* ---------------------------------------------------------------- role assignment */
function assignRoles(svg, opts) {
  const vb = (svg.attrs.viewBox || '0 0 100 100').trim().split(/[\s,]+/).map(Number);
  const vbArea = Math.max(1, vb[2] * vb[3]);
  const wt = new Map();   /* hex -> weight */
  const add = (hex, w) => wt.set(hex, (wt.get(hex) || 0) + w);
  walk(svg, n => {
    if (n.name === 'stop') { const c = parseColor(n.attrs['stop-color'] !== undefined ? n.attrs['stop-color'] : '#000000'); if (c && c.hex) add(c.hex, 1.5); return; }
    if (!SHAPES.has(n.name)) return;
    const w = areaWeight(n, vbArea);
    const f = parseColor(n.attrs.fill); if (f && f.hex) add(f.hex, w);
    const s = parseColor(n.attrs.stroke); if (s && s.hex) add(s.hex, Math.min(w, 3 + (parseFloat(n.attrs['stroke-width']) || 1) / 2));
  });
  const total = [...wt.values()].reduce((a, b) => a + b, 0) || 1;
  const info = [...wt.entries()].map(([hex, w]) => Object.assign({ hex, w }, hsl(hex))).sort((a, b) => b.w - a.w);
  const role = new Map();   /* hex -> role */
  const isNeutral = c => c.s < 0.14 || c.l < 0.1 || c.l > 0.97;
  const isSkin = c => opts.skin && c.h >= 8 && c.h <= 38 && c.s >= 0.22 && c.s <= 0.75 && c.l >= 0.5 && c.l <= 0.86;
  /* ink: dark and mid neutrals (light neutrals stay, they are highlights and paper) */
  info.forEach(c => { if (isNeutral(c) && (opts.whiteIsPrimary ? c.l < 0.5 : c.l <= 0.82)) role.set(c.hex, 'ink'); });
  if (opts.whiteIsPrimary) info.forEach(c => { if (isNeutral(c) && c.l >= 0.5) role.set(c.hex, 'primary'); });
  info.forEach(c => { if (!role.has(c.hex) && isSkin(c)) role.set(c.hex, 'skin'); });
  /* chromatic colours: the heaviest hue group is primary, the next distinct one accent */
  const chroma = info.filter(c => !role.has(c.hex) && !isNeutral(c));
  const hd = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const groups = [];
  chroma.forEach(c => {
    const g = groups.find(g => hd(g.h, c.h) <= 32);
    if (g) { g.w += c.w; g.members.push(c); } else groups.push({ h: c.h, w: c.w, members: [c] });
  });
  groups.sort((a, b) => b.w - a.w);
  const names = opts.whiteIsPrimary ? ['accent'] : ['primary', 'accent'];
  groups.slice(0, names.length).forEach((g, i) => g.members.forEach(c => role.set(c.hex, names[i])));
  /* a role has to matter: under 3% of the picture, leave the colours alone */
  const roleW = {};
  role.forEach((r, hex) => { roleW[r] = (roleW[r] || 0) + wt.get(hex); });
  Object.keys(roleW).forEach(r => { if (roleW[r] / total < 0.03) [...role.entries()].forEach(([h, rr]) => { if (rr === r) role.delete(h); }); });
  /* base colour of each role: its heaviest colour (primary and accent: the mid-lightness one among the heavy ones) */
  const base = {};
  info.forEach(c => { const r = role.get(c.hex); if (r && !base[r]) base[r] = c; });
  return { role, base, wt };
}

function applyRoles(svg, ra) {
  const keys = new Map();   /* "role:shade" -> key */
  const keyOf = (hex) => {
    const r = ra.role.get(hex);
    if (!r) return null;
    const shade = Math.round((hsl(hex).l - hsl(ra.base[r].hex).l) * 100);
    const id = r + ':' + shade;
    if (!keys.has(id)) keys.set(id, keys.size + 1);
    return keys.get(id);
  };
  walk(svg, n => {
    const cls = [];
    if (n.name === 'stop') {
      const c = parseColor(n.attrs['stop-color'] !== undefined ? n.attrs['stop-color'] : '#000000');
      if (c && c.hex) { n.attrs['stop-color'] = c.hex; const k = keyOf(c.hex); if (k) cls.push('f' + k); }
    }
    if (SHAPES.has(n.name)) {
      const f = parseColor(n.attrs.fill), s = parseColor(n.attrs.stroke);
      if (f && f.hex) { n.attrs.fill = f.hex; if (f.alpha != null && f.alpha < 1) n.attrs['fill-opacity'] = num(f.alpha, 2); const k = keyOf(f.hex); if (k) cls.push('f' + k); }
      else if (f && f.none) n.attrs.fill = 'none';
      if (s && s.hex) { n.attrs.stroke = s.hex; const k = keyOf(s.hex); if (k) cls.push('s' + k); }
      else if (s && s.none) delete n.attrs.stroke;
    }
    if (cls.length) n.attrs.class = cls.join(' ');
  });
  const k = [...keys.entries()].map(([id, key]) => key + ':' + id).join(' ');
  const roles = Object.keys(ra.base).map(r => r + ':' + ra.base[r].hex).join(' ');
  return { k, roles, baseColors: Object.fromEntries(Object.keys(ra.base).map(r => [r, ra.base[r].hex])) };
}

/* ---------------------------------------------------------------- optimise + serialise */
function renameIds(svg) {
  const map = {}; let n = 0;
  walk(svg, e => { if (e.attrs.id) { map[e.attrs.id] = 'a' + (++n).toString(36); } });
  const used = new Set();
  walk(svg, e => {
    ['fill', 'stroke', 'clip-path'].forEach(k => {
      const v = e.attrs[k];
      if (v && /^url\(#/.test(v)) { const id = v.slice(5, -1); if (map[id]) { e.attrs[k] = 'url(#' + map[id] + ')'; used.add(map[id]); } else { e.attrs[k] = k === 'fill' ? 'none' : undefined; if (e.attrs[k] === undefined) delete e.attrs[k]; } }
    });
  });
  walk(svg, e => { if (e.attrs.id) { e.attrs.id = map[e.attrs.id]; if (!used.has(e.attrs.id)) delete e.attrs.id; } });
}
function prune(n) {
  n.children = n.children.map(prune).filter(Boolean);
  if (n.name === 'defs' && !n.children.length) return null;
  if ((n.name === 'g') && !n.children.length) return null;
  if (n.name === 'clipPath' && !n.children.length) return null;
  if ((n.name === 'linearGradient' || n.name === 'radialGradient') && !n.children.length) return null;
  return n;
}
function flatten(n) {
  /* an attribute-less group adds nothing */
  const out = [];
  n.children.forEach(c => {
    flatten(c);
    if (c.name === 'g' && !Object.keys(c.attrs).length) c.children.forEach(x => out.push(x)); else out.push(c);
  });
  n.children = out;
}
function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
function ser(n, dp) {
  const a = Object.assign({}, n.attrs);
  Object.keys(DEFAULTS).forEach(k => { if (a[k] === DEFAULTS[k] || (a[k] !== undefined && /^[\d.]+$/.test(a[k]) && a[k] !== '' && DEFAULTS[k] === String(parseFloat(a[k])))) delete a[k]; });
  if (a.fill === 'none' && !SHAPES.has(n.name)) delete a.fill;
  if (a.d) a.d = packPath(a.d, dp);
  if (a.points) a.points = roundNums(a.points, dp).replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim();
  if (a.transform) a.transform = roundNums(a.transform, dp + 1).replace(/\s+/g, ' ');
  ['x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'fx', 'fy', 'stroke-width', 'offset', 'stroke-miterlimit'].forEach(k => {
    if (a[k] !== undefined && /^-?[\d.]+(px)?$/.test(a[k])) a[k] = num(parseFloat(a[k]), dp + 1);
  });
  const order = ['class', 'id'];
  const keys = Object.keys(a).sort((x, y) => (order.indexOf(y) + 1) - (order.indexOf(x) + 1) || (x < y ? -1 : 1));
  const attrs = keys.map(k => ' ' + k + '="' + esc(a[k]) + '"').join('');
  const kids = n.children.map(c => ser(c, dp)).join('');
  return kids || n.name === 'svg' ? '<' + n.name + attrs + '>' + kids + '</' + n.name + '>' : '<' + n.name + attrs + '/>';
}

/* ---------------------------------------------------------------- per file */
function convert(srcText, opts) {
  FLAGS = {};
  const raw = parseXml(srcText);
  if (!raw) return { skip: 'no svg root' };
  const rules = {};
  cssRules(raw, rules);
  const svg = clean(raw, rules);
  if (!svg) return { skip: 'root dropped' };
  if (FLAGS.text || FLAGS.image || FLAGS.use || FLAGS.pattern || FLAGS.symbol || (FLAGS.filter && !opts.dropFilters) || (FLAGS.mask && !opts.dropFilters)) return { skip: 'needs ' + Object.keys(FLAGS).join('+') };
  let vb = (svg.attrs.viewBox || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(isNaN)) {
    const w = parseFloat(raw.attrs.width), h = parseFloat(raw.attrs.height);
    if (!w || !h) return { skip: 'no viewBox' };
    vb = [0, 0, w, h];
  }
  svg.attrs.viewBox = vb.map(v => num(v, 2)).join(' ');
  /* Illustrator exports the whole artboard as a background rectangle sometimes: keep, the artist drew it */
  Object.keys(svg.attrs).forEach(k => { if (!['viewBox', 'xmlns'].includes(k)) delete svg.attrs[k]; });
  svg.attrs.xmlns = 'http://www.w3.org/2000/svg';
  resolveInherit(svg, {});
  if (opts.recolorWhite) walk(svg, n => { if (SHAPES.has(n.name)) { const f = parseColor(n.attrs.fill); if (f && f.hex === '#ffffff') n.attrs.fill = opts.recolorWhite; } });
  if (opts.crop) {
    const vbw = vb[2], vbh = vb[3];
    measure(svg, I, false);
    const drop = [];
    walk(svg, (n, parent) => {
      const b = n._bb;
      if (!b || !parent) return;
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      if (n.name === 'rect' && w >= vbw * 0.97 && h >= vbh * 0.97) drop.push([parent, n]);   /* the artist's full-bleed background */
      else if (b.y0 >= vb[1] + vbh * 0.9 && w < vbw * 0.3 && h < vbh * 0.04) drop.push([parent, n]);   /* the caption and logo line along the bottom */
    });
    drop.forEach(([p, n]) => { p.children = p.children.filter(c => c !== n); });
    prune(svg);
    const hasClip = (function f(n) { return n.name === 'clipPath' || n.children.some(f); })(svg);
    const boxes = []; walk(svg, n => { if (n._bb && drop.every(d => d[1] !== n)) boxes.push(n._bb); });
    if (boxes.length && !hasClip) {
      const x0 = Math.min(...boxes.map(b => b.x0)), y0 = Math.min(...boxes.map(b => b.y0)), x1 = Math.max(...boxes.map(b => b.x1)), y1 = Math.max(...boxes.map(b => b.y1));
      const pad = Math.max(x1 - x0, y1 - y0) * 0.02;
      const nx = Math.max(vb[0], x0 - pad), ny = Math.max(vb[1], y0 - pad), nw = Math.min(vb[0] + vbw, x1 + pad) - nx, nh = Math.min(vb[1] + vbh, y1 + pad) - ny;
      if (nw > 0 && nh > 0 && (nw < vbw * 0.96 || nh < vbh * 0.96)) { vb = [nx, ny, nw, nh]; svg.attrs.viewBox = vb.map(v => num(v, 1)).join(' '); }
    }
  }
  const ra = assignRoles(svg, opts);
  const info = applyRoles(svg, ra);
  renameIds(svg);
  prune(svg);
  flatten(svg);
  if (info.k) { svg.attrs['data-k'] = info.k; svg.attrs['data-roles'] = info.roles; }
  const dp = opts.dp != null ? opts.dp : vb[2] >= 500 ? 1 : 2;   /* opts.dp: fewer decimals for very detailed art on a large canvas (Transhumans: 0) */
  const text = ser(svg, dp);
  if (/<script|foreignObject|\son\w+=|javascript:|https?:|<style/i.test(text.replace('http://www.w3.org/2000/svg', ''))) return { skip: 'unsafe after clean' };
  const shapes = (text.match(/<(path|rect|circle|ellipse|line|polyline|polygon)\b/g) || []).length;
  if (!shapes) return { skip: 'empty' };
  return { text, w: vb[2], h: vb[3], roles: info.baseColors, dropped: FLAGS };
}

/* ---------------------------------------------------------------- catalogue: titles, groups, tags */
const PACKS = [
  { id: 'illlustrations', short: 'ill', dir: 'illl', title: 'Illlustrations', author: 'Vijay Verma (realvjy)', licence: 'MIT', source: 'https://github.com/realvjy/illlustrations', credit: 'Illlustrations by Vijay Verma, MIT licence.' },
  { id: 'doodles', short: 'doo', dir: 'doodles', title: 'Open Doodles', author: 'Pablo Stanley', licence: 'CC0-1.0', source: 'https://www.opendoodles.com', credit: 'Open Doodles by Pablo Stanley, CC0.' },
  { id: 'peeps', short: 'pep', dir: 'peeps', title: 'Open Peeps', author: 'Pablo Stanley', licence: 'CC0-1.0', source: 'https://www.openpeeps.com', credit: 'Open Peeps by Pablo Stanley, CC0.' },
  { id: 'coolshapes', short: 'cs', dir: 'cool', title: 'Coolshapes', author: 'Vijay Verma (realvjy)', licence: 'MIT', source: 'https://github.com/realvjy/coolshap.es', credit: 'Coolshapes by Vijay Verma, MIT licence.' }
];

const FIX = { temprature: 'temperature', selfi: 'selfie', knief: 'knife', chritmas: 'christmas', auntum: 'autumn', programing: 'programming', polariod: 'polaroid', megdrive: 'mega drive', stationary: 'stationery', lantern: 'lantern', hdd: 'hard drive', ram: 'memory', gpu: 'graphics card', ati: 'ATI', pc: 'PC', ui: 'UI', ux: 'UX', imac: 'iMac', macbook: 'MacBook', macintosh: 'Macintosh', ipod: 'iPod', covid: 'COVID', 'e': 'E', wacom: 'Wacom', it: 'IT' };
function humanise(slug) {
  return slug.replace(/^(day\d+|\d+)-?/i, '').split(/[-_]+/).filter(Boolean).map(w => FIX[w.toLowerCase()] || w).join(' ').replace(/^./, c => c.toUpperCase()).replace(/\bE Scooter\b/, 'E-scooter').replace(/\bUI UX\b/, 'UI/UX').replace(/\bPowerbook 100\b/, 'PowerBook 100').trim();
}
const SCENE_RE = /gym-guy|gym-cycle|gym-time|freelancer|italy|forget-password|map-location|installing|workstation|^\d+-working|work-from-home|wash-hand|namaste|sick|forehead|wear-mask|it-girl|selfi|cafe|sweet-home|experiment-lab|chemistry-lab|medical-lab|farm|building|interior|tv-room|reading-room|bedroom|kitchen|bathroom|followers|city-road|travel$|santa|merry|freelancing|programing|ui-ux|app-development|camping|boat|healthy|living-room/i;
const PEOPLE_RE = /guy|girl|boy|selfi|freelanc|working|work-from-home|namaste|sick|forehead|wear-mask|wash-hand|santa|ironman|gym|healthy|programing|ui-ux|app-development|camping|travel$|cafe|frankenstein/i;
/* word -> extra search words (the runtime adds a synonym table on top) */
const TAG_WORDS = {
  gym: 'fitness workout exercise health sport training', cycle: 'bike bicycle spinning', dumbbell: 'weights lifting fitness strength', freelancer: 'work remote job laptop desk business self employed', italy: 'travel europe pisa tower landmark country', healthy: 'food salad vegetables diet nutrition wellness',
  password: 'security lock login account privacy safe', map: 'travel navigation gps pin directions place location', location: 'pin place navigation gps', sega: 'retro game console gaming video vintage', coding: 'developer programming laptop code tech software', programming: 'developer code software tech laptop',
  installing: 'download software progress update loading tech', workstation: 'desk office computer work setup', tv: 'television retro vintage screen', eiffel: 'paris france travel landmark tower', gameboy: 'retro game handheld gaming nintendo', ironman: 'superhero hero character comic', macbook: 'laptop computer tech apple notebook',
  working: 'work office job laptop business', pen: 'writing write stationery school education', home: 'house remote stay', temperature: 'health thermometer fever medical covid', meter: 'gauge measure', sanitizer: 'hygiene covid health clean germs', wash: 'hygiene clean covid health', hand: 'hygiene',
  namaste: 'greeting hello india respect covid', sick: 'health flu cold ill covid', sneezing: 'flu cold health', forehead: 'health covid medical thermometer scan', mask: 'health covid safety protect', virus: 'health medical covid germs disease',
  ipod: 'music player gadget retro apple', canvas: 'art painting artist easel', stand: 'easel art', blackboard: 'school education classroom teaching chalk learn', bed: 'sleep bedroom rest furniture', girl: 'woman person female', forklift: 'warehouse industry logistics truck', color: 'colour paint design art palette', tool: 'design art', retro: 'vintage old classic', cassette: 'music tape audio vintage', walkie: 'radio communication talkie', talkie: 'radio communication', floppy: 'disk save storage retro computer', apple: 'watch gadget', watch: 'wearable gadget time', gaming: 'game play video console', console: 'game gaming video', rocket: 'space launch startup growth fast', lantern: 'light lamp camping', owl: 'bird animal night', radio: 'music audio retro broadcast', scooter: 'transport ride vehicle travel', sport: 'exercise fitness', bicycle: 'bike cycle transport sport', rainbow: 'weather colourful sky pride', robot: 'ai tech machine automation android', selfie: 'phone photo camera person portrait', boy: 'man person male', cafe: 'coffee shop restaurant drink food', sweet: 'house building real estate', frankenstein: 'halloween monster spooky horror', pumpkin: 'halloween autumn fall spooky', ticket: 'event entry cinema concert admission', firework: 'celebration party new year festival', abacus: 'maths counting calculate education school', calculator: 'maths finance accounting numbers', macintosh: 'computer retro apple vintage', pc: 'computer desktop tech', powerbook: 'laptop retro apple', desktop: 'computer monitor tech', imac: 'computer apple monitor', memory: 'ram computer hardware chip', hard: 'drive disk storage computer', graphics: 'gpu card computer gaming hardware', gpu: 'graphics card computer hardware', ati: 'graphics card computer hardware',
  experiment: 'science laboratory research chemistry', lab: 'science research laboratory', chemistry: 'science lab flask', medical: 'health hospital doctor', angler: 'fish sea ocean deep animal', fish: 'sea ocean animal water', piranha: 'fish animal water', pirahna: 'fish animal water', whale: 'sea ocean animal', autumn: 'fall season leaves nature', farm: 'agriculture countryside barn nature', building: 'city office architecture', living: 'room home interior sofa', interior: 'home room decor', room: 'home interior', reading: 'book study education', bedroom: 'home interior sleep', kitchen: 'cooking home interior food', bathroom: 'home interior', bag: 'luggage travel carry', travel: 'trip holiday journey vacation', office: 'work business', school: 'education student', followers: 'social media audience fans community', city: 'urban town street', road: 'street traffic', dog: 'pet animal puppy', cat: 'pet animal kitten', happy: 'smile joy', notebook: 'journal diary planner', dotted: 'bullet journal', designer: 'design creative', wacom: 'tablet drawing digital art', essential: 'kit set', war: 'tools battle', writing: 'author blog text', stationery: 'office supplies pens pencils school', set: 'collection kit', spectacle: 'glasses eyewear', knife: 'tool swiss camping', wallet: 'money payment cash', coffee: 'drink cafe cup hot', tea: 'drink cup hot', ice: 'dessert cold summer', cream: 'dessert sweet', burger: 'food fast meal lunch', snowman: 'winter christmas snow', reindeer: 'christmas winter holiday animal', socks: 'christmas winter clothing', candle: 'light christmas flame', christmas: 'holiday winter festive xmas', ball: 'decoration ornament', jingle: 'bell christmas', bell: 'ring', gift: 'present box surprise', santa: 'christmas winter holiday claus', merry: 'christmas greeting holiday', freelancing: 'work remote job laptop', ui: 'design interface app', ux: 'design user experience', app: 'mobile phone software', development: 'developer software', camping: 'tent outdoors nature travel', champagne: 'celebration party drink new year toast', junk: 'chinese ship sailing', boat: 'ship sea sail water travel', pirate: 'ship sea treasure adventure', polaroid: 'photo camera instant picture', vault: 'safe security money bank', open: '', printer: 'office print paper document', toolbox: 'repair tools diy fix', camera: 'photo photography picture', vintage: 'retro old', gaming_mouse: 'computer', mouse: 'computer pc gaming peripheral'
};
const DOODLE_TAGS = { ballet: 'dance ballerina dancer exercise performance', bikini: 'summer beach swim holiday', chilling: 'relax lounge calm rest', clumsy: 'fall oops accident mistake', coffee: 'drink cafe break morning', dancing: 'dance music party fun', 'dog-jump': 'pet animal dog play', doggie: 'pet animal dog puppy', float: 'swim pool relax water', groovy: 'music dance funky', 'ice-cream': 'dessert summer food sweet', jumping: 'jump celebrate joy happy', laying: 'lie relax rest sleep', levitate: 'meditate float calm', loving: 'love heart romance valentine', meditating: 'yoga calm mindfulness wellbeing zen', moshing: 'music rock concert metal', petting: 'pet dog animal love', plant: 'gardening nature leaf green', 'reading-side': 'book study education learn', reading: 'book study education learn', 'roller-skating': 'sport skate fun', rolling: 'roll tumble play', running: 'run sport fitness jog', selfie: 'phone photo camera', 'sitting-reading': 'book study education learn', sitting: 'sit relax chair', sleek: 'cool confident stylish', sprinting: 'run fast sport race', strolling: 'walk stroll relax', swinging: 'swing play fun playground', unboxing: 'package box delivery shopping gift', zombieing: 'zombie halloween spooky scary' };
const SHAPE_TAGS = { ellipse: 'circle oval round blob', flower: 'petal bloom floral nature', misc: 'abstract decor decoration', moon: 'crescent night space lunar', polygon: 'hexagon geometric angular', star: 'sparkle burst shine rating', triangle: 'pyramid geometric', wheel: 'circle gear spin sun radial' };

function tagsFor(pack, slug, extra, aspect) {
  const set = new Set();
  const add = s => String(s || '').toLowerCase().split(/[\s,]+/).filter(Boolean).forEach(t => set.add(t));
  if (pack.id === 'illlustrations') {
    add(humanise(slug));
    slug.replace(/^(day\d+|\d+)-?/i, '').split('-').forEach(w => { add(w); if (TAG_WORDS[w.toLowerCase()]) add(TAG_WORDS[w.toLowerCase()]); });
    add('illustration vector flat');
  } else if (pack.id === 'doodles') {
    add(humanise(slug)); add(DOODLE_TAGS[slug.toLowerCase()] || ''); add('doodle hand drawn sketch person character playful');
  } else if (pack.id === 'peeps') {
    add('person people portrait character avatar team customer user profile hand drawn sketch ink');
    add(aspect > 1.15 ? 'standing full body' : 'sitting bust');
  } else {
    const fam = slug.replace(/_\d+$/, '');
    add(fam); add(SHAPE_TAGS[fam] || ''); add('shape abstract geometric graphic decoration background blob');
  }
  if (extra) add(extra);
  return [...set];
}

/* ---------------------------------------------------------------- main */
function main() {
const items = [], skipped = [];
let totalBytes = 0;
PACKS.forEach(p => fs.rmSync(path.join(OUT, p.id), { recursive: true, force: true }));   /* LICENSES.txt stays (written by hand) */
PACKS.forEach(pack => {
  const dir = path.join(SRC, pack.dir);
  const files = fs.readdirSync(dir).filter(f => /\.svg$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  fs.mkdirSync(path.join(OUT, pack.id), { recursive: true });
  files.forEach(f => {
    const slug = f.replace(/\.svg$/i, '');
    if (pack.id === 'coolshapes' && /^star_/.test(slug)) { skipped.push(pack.id + '/' + f + ': blurred colour-blend art, needs filters'); return; }
    const opts = { skin: pack.id === 'illlustrations' && PEOPLE_RE.test(slug), whiteIsPrimary: pack.id === 'peeps', dropFilters: pack.id === 'coolshapes', crop: pack.id !== 'coolshapes', recolorWhite: pack.id === 'coolshapes' ? '#7457f0' : null };
    const r = convert(fs.readFileSync(path.join(dir, f), 'utf8'), opts);
    if (r.skip) { skipped.push(pack.id + '/' + f + ': ' + r.skip); return; }
    const id = pack.short + '-' + slug.toLowerCase().replace(/^peep-/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const bytes = Buffer.byteLength(r.text);
    fs.writeFileSync(path.join(OUT, pack.id, id + '.svg'), r.text);
    totalBytes += bytes;
    let group = pack.id === 'doodles' ? 'doodles' : pack.id === 'peeps' ? 'people' : pack.id === 'coolshapes' ? 'shapes' : (SCENE_RE.test(slug) ? 'scenes' : 'objects');
    const title = pack.id === 'peeps' ? 'Person ' + slug.replace(/\D+/, '') : pack.id === 'coolshapes' ? slug.replace(/_(\d+)$/, ' $1').replace(/^./, c => c.toUpperCase()) : humanise(slug);
    const tags = tagsFor(pack, slug, group === 'scenes' ? 'scene people' : '', r.h ? r.h / r.w : 1);
    items.push({ id, pack: pack.id, group, title, tags, roles: r.roles, w: Math.round(r.w), h: Math.round(r.h), licence: pack.licence, bytes });
  });
});
const manifest = {
  version: 1,
  note: 'Built by tools/illustrations/build.js. Files: <pack>/<id>.svg. Roles: base colour per role; see le-illustrations.js.',
  licences: { MIT: 'MIT licence', 'CC0-1.0': 'Creative Commons Zero 1.0, public domain' },
  groups: [['scenes', 'People & scenes'], ['people', 'Open Peeps'], ['objects', 'Objects'], ['doodles', 'Doodles'], ['shapes', 'Shapes']],
  packs: PACKS.map(p => ({ id: p.id, title: p.title, author: p.author, licence: p.licence, source: p.source, credit: p.credit, count: items.filter(i => i.pack === p.id).length })),
  items
};
/* The Flowers set is built by build-flowers.js; keep what it put in the index. */
try {
  const old = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'));
  const keepItems = old.items.filter(i => i.group === 'flowers');
  if (keepItems.length) {
    manifest.items = manifest.items.concat(keepItems);
    manifest.packs = manifest.packs.concat(old.packs.filter(p => p.group === 'flowers'));
    manifest.groups.push(['flowers', 'Flowers']);
    manifest.kinds = old.kinds;
    Object.assign(manifest.licences, old.licences);
  }
} catch (e) { /* first build: no index yet */ }
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(manifest));
console.log('items', items.length, 'bytes', totalBytes, '(' + (totalBytes / 1048576).toFixed(2) + ' MB)', 'index', fs.statSync(path.join(OUT, 'index.json')).size);
console.log('skipped', skipped.length); skipped.forEach(s => console.log('  ' + s));
const by = {}; items.forEach(i => { by[i.pack] = (by[i.pack] || 0) + 1; }); console.log(by);
}
if (MAIN) main();
module.exports = { convert, hsl, num };
