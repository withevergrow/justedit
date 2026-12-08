/* YouTube channel banners (2560 × 1440). YouTube shows the whole picture only on TVs; computers show the middle strip
   (full width, y 508–932) and phones the middle 1546 × 423 (x 507–2053). So the channel name, the face and every word sit
   inside that safe box, and the rest of the picture is background that can be cut without loss. People are cut-outs
   (scripts/build-people-cutouts.js) in ordinary photo slots. Channel names and schedules are invented. */
'use strict';
const B = require('./_banner-lib');
const { L, CUT, MONO, CHIP, CHIPS, ICHIPS, TILE, RING, STAR, SPARK, ARCH, RICH, STAT, tw } = B;
const { T, R, RR, E, LINE, VLINE, ICON, IMG, shape, lin, rad } = L;
const STK = require('./_campaign-lib').STK;

const P = (n) => 'people-photo-' + n;
/* The safe box. */
const SX = 507, SY = 508, SW = 1546, SH = 424, SB = SY + SH;
function addY(t) {
  t.size = 'yt-banner';
  t.ownPhotos = true;
  t.tags = Array.from(new Set((t.tags || []).concat(['youtube banner', 'channel art', 'youtube cover', 'channel banner', 'creator'])));
  return L.add(t);
}
/* A tab: rounded top, flat bottom, so a cut-out that ends on its bottom edge looks seated, not sliced. */
const TAB = (id, x, y, w, h, rr, fill, o) => shape('rounded-top', id, x, y, w, h, fill, Object.assign({ params: { radius: rr }, name: 'Tab' }, o || {}));
function SVG(id, name, markup, x, y, w, h, o) {
  const l = { id, name, type: 'svg', svg: markup, x: B.r(x), y: B.r(y), w: B.r(w), h: B.r(h) };
  if (o && o.op != null) l.opacity = o.op;
  if (o && o.rot) l.rotation = o.rot;
  return l;
}

/* ================= Cooking ================= */
addY({ id: 'ytb-cooking-chef', name: 'Cooking channel, chef', style: 'serif', cats: ['food', 'personal'], brand: '',
  tags: ['cooking', 'recipes', 'chef', 'kitchen', 'food channel', 'dinner', 'dessert', 'berries', 'terracotta', 'cut-out'],
  build: (W, H) => {
    const plates = [['food-002', 90, 560], ['food-028', 700, 40], ['food-037', 1500, 60], ['food-024', 2150, 560], ['food-016', 280, 1080], ['food-005', 1150, 1060], ['food-028', 1900, 1080], ['food-037', 120, 60], ['food-016', 2300, 40]];
    const out = [];
    plates.forEach((p, i) => { out.push(E('plate-bg-' + i, p[1] - 20, p[2] - 20, 360, 360, '#B4462F', { name: 'Plate' })); out.push(IMG('dish-' + i, L.S(p[0]), p[1], p[2], 320, 320, { name: 'Dish photo', mask: 'ellipse' })); });
    return { bg: '#C8553D', layers: out.concat([
      TAB('tab', 1580, SY + 20, 440, SH - 20, 220, '#E9A36A'),
      CUT('photo', P(67), 0, 0, 430, { cx: 1790, bottom: SB, crop: { y0: 0, y1: 0.62 } }),
      T('kick', 'WEEKNIGHT RECIPES · NEW EVERY SUNDAY', SX + 40, SY + 60, 900, { s: 30, f: 'Inter Tight', wt: 800, c: '#FCE3C4', ls: 0.16 }),
      T('name', 'Kitchen\nwith Marco', SX + 36, SY + 104, 980, { s: 120, f: 'Fraunces', wt: 900, c: '#FFF6EA', lh: 0.95 }),
      CHIP('cta', 'Subscribe for 20-minute dinners', SX + 40, SY + 352, { s: 26, bg: '#2B140D', c: '#FFF6EA', px: 24, py: 10 })]) };
  } });

/* ================= Fitness ================= */
addY({ id: 'ytb-fitness-neon', name: 'Fitness channel, neon lime', style: 'bold', cats: ['fitness', 'personal'], brand: '',
  tags: ['fitness', 'workout', 'gym', 'training', 'hiit', 'black', 'lime', 'neon', 'cut-out'],
  build: (W, H) => {
    const st = [];
    for (let i = 0; i < 9; i++) st.push(R('stripe-' + i, -400 + i * 380, -200, 90, 1900, i % 3 === 0 ? '#C6FF00' : '#1A1A1A', { name: 'Stripe', rot: 24, op: i % 3 === 0 ? 0.9 : 1 }));
    return { bg: '#0D0D0D', layers: st.concat([
      R('strip', 0, SY - 20, W, SH + 40, '#0D0D0D', { name: 'Band' }),
      E('glow', 1560, SY - 120, 620, 620, rad(['rgba(198,255,0,0.35)', 'rgba(198,255,0,0)']), { name: 'Light' }),
      CUT('photo', P(77), 0, 0, 420, { cx: 1850, bottom: SB }),
      T('kick', 'NO GYM NEEDED', SX + 40, SY + 36, 700, { s: 32, f: 'Space Grotesk', wt: 700, c: '#C6FF00', ls: 0.2 }),
      T('name', 'TRAIN WITH JADE', SX + 34, SY + 96, 1240, { s: 176, f: 'Anton', c: '#FFFFFF', lh: 1, ls: 0.005 }),
      CHIPS('days', ['Mon', 'Wed', 'Fri', '20-min workouts'], SX + 40, SY + 320, { s: 30, bg: '#C6FF00', c: '#0D0D0D', gap: 14, f: 'Space Grotesk', wt: 700 }).layers]) };
  } });

/* ================= Gaming ================= */
addY({ id: 'ytb-gaming-neon', name: 'Gaming channel, neon', style: 'tech', cats: ['tech', 'personal'], brand: '',
  tags: ['gaming', 'gamer', 'streamer', 'live stream', 'esports', 'neon', 'purple', 'gradient', 'cut-out'],
  build: (W, H) => {
    const pads = [];
    [[200, 160, -14], [2200, 200, 18], [420, 1100, 12], [2050, 1080, -10], [1250, 120, 6]].forEach((p, i) => pads.push(ICON('pad-' + i, 'lucide:gamepad-2', p[0], p[1], 260, 'rgba(255,255,255,0.16)', { sw: 1.4, rot: p[2] })));
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#12052E', '#3B0F7A', '#0B5AA8'], angle: 0, spec: RICH('mesh', ['#0E0428', '#3A0E7C', '#B0269E', '#0F6BCB', '#0E0428'], { seed: 44, soft: 0.85, grain: 0.06 }).gradient }, layers: pads.concat([
      RR('panel', SX + 10, SY + 10, 1000, SH - 20, 40, 'rgba(10,4,30,0.55)', { name: 'Panel', stroke: { width: 3, color: 'rgba(255,255,255,0.18)' } }),
      TAB('tab', 1610, SY + 20, 480, SH - 20, 240, lin(['#3DF2FF', '#7B2FF7'], 90)),
      CUT('photo', P(69), 0, 0, 430, { cx: 1850, bottom: SB, crop: { y0: 0, y1: 0.6 } }),
      CHIP('live', '● LIVE EVERY NIGHT · 8 PM', SX + 60, SY + 56, { s: 28, bg: '#FF2E6E', c: '#FFFFFF', px: 22, py: 9, f: 'Inter Tight', wt: 800 }),
      Object.assign(T('name', 'PIXELFORGE', SX + 56, SY + 130, 940, { s: 132, f: 'Unbounded', wt: 800, c: '#FFFFFF', lh: 1, ls: -0.02 }), { fill: lin(['#FFFFFF', '#9DEBFF'], 90) }),
      T('sub', 'Co-op chaos, speedruns and the occasional win.', SX + 60, SY + 300, 920, { s: 34, f: 'Inter', wt: 600, c: '#D9D1FF' })]) };
  } });

/* ================= Tech review ================= */
addY({ id: 'ytb-tech-review', name: 'Tech review channel', style: 'minimal', cats: ['tech', 'personal'], brand: '',
  tags: ['tech review', 'gadgets', 'phones', 'unboxing', 'tech channel', 'white', 'blue', 'cut-out'],
  build: (W, H) => {
    const g = [];
    for (let i = 0; i < 33; i++) g.push(VLINE('gv-' + i, i * 80, 0, H, '#E6ECF7', 2));
    for (let j = 0; j < 19; j++) g.push(LINE('gh-' + j, 0, j * 80, W, '#E6ECF7', 2));
    return { bg: '#F7F9FD', layers: g.concat([
      TAB('tab', 1590, SY + 10, 460, SH - 10, 60, '#2F6BFF'),
      CUT('photo', P(74), 0, 0, 440, { cx: 1820, bottom: SB, crop: { y0: 0, y1: 0.7 } }),
      T('name', 'Tech, explained.', SX + 40, SY + 70, 1050, { s: 128, f: 'Inter Tight', wt: 800, c: '#0E1630', lh: 1, ls: -0.03 }),
      T('sub', 'Honest reviews of the phones, laptops and\nheadphones you are thinking of buying.', SX + 44, SY + 210, 1000, { s: 36, f: 'Inter', wt: 500, c: '#46506A', lh: 1.35 }),
      ICHIPS('k', [['lucide:smartphone', 'Phones'], ['lucide:laptop', 'Laptops'], ['lucide:headphones', 'Audio'], ['lucide:watch', 'Wearables']], SX + 40, SY + 330, { s: 26, h: 62, bg: '#FFFFFF', c: '#0E1630', ic: '#2F6BFF', stroke: { width: 2, color: '#DCE3F2' } }).layers]) };
  } });

/* ================= Travel ================= */
addY({ id: 'ytb-travel-vlog', name: 'Travel vlog channel', style: 'editorial', cats: ['travel', 'personal'], brand: '',
  tags: ['travel', 'vlog', 'travel vlog', 'adventure', 'ocean', 'photo', 'serif', 'no person'],
  build: (W, H) => ({ bg: '#1D3557', layers: [
    IMG('photo', L.S('travel-landscape-020'), 0, 0, W, H, { name: 'Photo' }),
    R('shade', 0, 0, W, H, rad(['rgba(10,20,40,0.15)', 'rgba(10,20,40,0.6)']), { name: 'Shade' }),
    T('kick', 'A NEW PLACE EVERY FRIDAY', SX, SY + 60, SW, { s: 34, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'center', ls: 0.3 }),
    T('name', 'Wander Weekly', SX, SY + 100, SW, { s: 190, f: 'Instrument Serif', it: true, c: '#FFFFFF', al: 'center', lh: 1, shadow: { color: 'rgba(0,0,0,.25)', blur: 40, x: 0, y: 6 } }),
    (function () { const list = ['Lisbon', 'Kyoto', 'Patagonia', 'Marrakesh']; const probe = ICHIPS('pin', list.map((x) => ['lucide:map-pin', x]), 0, 0, { s: 28, h: 64 }); return ICHIPS('pin', list.map((x) => ['lucide:map-pin', x]), SX + SW / 2 - probe.w / 2, SY + 320, { s: 28, h: 64, bg: 'rgba(255,255,255,0.92)', c: '#1D3557', ic: '#E76F51' }).layers; })()] }) });

/* ================= Beauty ================= */
addY({ id: 'ytb-beauty-glow', name: 'Beauty channel, blush glow', style: 'luxury', cats: ['beauty', 'personal'], brand: '',
  tags: ['beauty', 'skincare', 'makeup', 'glow', 'blush', 'pink', 'sparkles', 'cut-out'],
  build: (W, H) => {
    const sp = [];
    [[300, 300, 90], [2250, 260, 120], [600, 1120, 70], [2000, 1150, 90], [1150, 220, 60], [1400, 1240, 80], [SX + 1000, SY + 40, 50]].forEach((p, i) => sp.push(SPARK('sp-' + i, p[0], p[1], p[2], '#FFFFFF', { op: 0.85 })));
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#FBD3DC', '#F6A9C0', '#E88AA9'], angle: 0, spec: RICH('mesh', ['#FDE2E8', '#F7B6C8', '#EE8FB0', '#F9D3C4'], { seed: 3, soft: 0.9, grain: 0.05 }).gradient }, layers: sp.concat([
      ARCH('arch', 1600, SY - 10, 440, SH + 10, '#FFF1F4'),
      CUT('photo', P(45), 0, 0, 440, { cx: 1820, bottom: SB, crop: { y0: 0, y1: 0.75 } }),
      T('name', 'Glow Notes', SX + 40, SY + 70, 1000, { s: 150, f: 'Instrument Serif', c: '#5A1F33', lh: 1 }),
      T('with', 'with Emma', SX + 560, SY + 196, 600, { s: 74, f: 'Pacifico', c: '#C2416C', lh: 1.3 }),
      T('sub', 'Skincare that works · honest reviews · new video Tuesdays', SX + 44, SY + 330, 1050, { s: 32, f: 'Inter', wt: 600, c: '#5A1F33' })]) };
  } });

/* ================= Personal finance ================= */
addY({ id: 'ytb-finance-simple', name: 'Finance channel, money simply', style: 'corporate', cats: ['finance', 'education', 'personal'], brand: '',
  tags: ['personal finance', 'investing', 'money', 'budget', 'finance channel', 'navy', 'green', 'chart', 'cut-out'],
  build: (W, H) => ({ bg: '#0B1B33', layers: [
    SVG('chart', 'Chart line', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2560 1440"><path d="M0 1180 260 1120 480 1150 720 1010 940 1060 1180 880 1420 930 1660 720 1900 760 2140 540 2560 380" fill="none" stroke="#2BD47D" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/><path d="M0 1180 260 1120 480 1150 720 1010 940 1060 1180 880 1420 930 1660 720 1900 760 2140 540 2560 380V1440H0Z" fill="#2BD47D" opacity=".08"/></svg>', 0, 0, W, H),
    TAB('tab', 1615, SY + 20, 460, SH - 20, 230, '#13325C', { stroke: { width: 4, color: '#2BD47D' } }),
    CUT('photo', P(75), 0, 0, 440, { cx: 1845, bottom: SB, crop: { y0: 0, y1: 0.62 } }),
    T('kick', 'INVESTING BASICS · NO JARGON', SX + 40, SY + 64, 900, { s: 30, f: 'Inter Tight', wt: 800, c: '#2BD47D', ls: 0.18 }),
    T('name', 'Money, simply.', SX + 36, SY + 104, 1100, { s: 136, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1, ls: -0.03 }),
    T('sub', 'Budgets, index funds and retirement, explained in plain words.', SX + 40, SY + 256, 1050, { s: 32, f: 'Inter', wt: 500, c: '#B4C3DA' }),
    CHIP('cta', 'New videos Tuesday & Thursday', SX + 40, SY + 330, { s: 28, bg: '#2BD47D', c: '#0B1B33', px: 22, py: 10, f: 'Inter Tight', wt: 800 })] }) });

/* ================= Podcast, two hosts ================= */
addY({ id: 'ytb-podcast-two-hosts', name: 'Podcast channel, two hosts', style: 'bold', cats: ['personal', 'education'], brand: '',
  tags: ['podcast', 'talk show', 'interview', 'hosts', 'microphone', 'dark', 'orange', 'cut-out'],
  build: (W, H) => ({ bg: '#141210', layers: [
    E('glow', 1300, 300, 1100, 900, rad(['rgba(255,122,40,0.35)', 'rgba(255,122,40,0)']), { name: 'Light' }),
    ICON('mic-bg', 'lucide:mic', 160, 260, 420, 'rgba(255,255,255,0.06)', { sw: 1.2 }),
    RR('stage', 1360, SY + 40, 700, SH - 40, 40, '#FF7A28', { name: 'Block' }),
    CUT('host-a', P(62), 0, 0, 380, { cx: 1560, bottom: SB, crop: { y0: 0, y1: 0.8 }, name: 'Photo' }),
    CUT('host-b', P(66), 0, 0, 400, { cx: 1880, bottom: SB, crop: { y0: 0, y1: 0.66 }, name: 'Photo' }),
    CHIP('tag', 'PODCAST', SX + 40, SY + 54, { s: 30, bg: '#FF7A28', c: '#141210', px: 22, py: 9, f: 'Inter Tight', wt: 800, ls: 0.12 }),
    T('name', 'The Late Draft', SX + 34, SY + 120, 860, { s: 124, f: 'Bricolage Grotesque', wt: 800, c: '#FFFFFF', lh: 1 }),
    T('sub', 'Two friends, one mic, and the ideas\nthat keep founders up at night.', SX + 40, SY + 262, 820, { s: 34, f: 'Inter', wt: 500, c: '#CFC6BD', lh: 1.35 }),
    T('when', 'New episode every Wednesday', SX + 40, SY + 366, 820, { s: 28, f: 'Inter Tight', wt: 800, c: '#FF7A28' })] }) });

/* ================= Coding tutorials ================= */
addY({ id: 'ytb-coding-dark', name: 'Coding channel, editor dark', style: 'tech', cats: ['tech', 'education'], brand: '',
  tags: ['coding', 'programming', 'web development', 'tutorials', 'developer', 'dark', 'code', 'cut-out'],
  build: (W, H) => {
    const code = [];
    const lines = ['import { build } from "./project";', 'const ideas = await fetchIdeas();', 'for (const idea of ideas) {', '  ship(idea, { tests: true });', '}', 'export default function App() {', '  return <Dashboard live />;', '}', 'git commit -m "one project at a time"'];
    for (let i = 0; i < 16; i++) code.push(T('bgcode-' + i, lines[i % lines.length].replace(/[<>]/g, ''), 60 + (i % 3) * 40, 40 + i * 88, 1400, { s: 40, f: 'JetBrains Mono', wt: 500, c: i % 4 === 0 ? 'rgba(255,123,114,0.16)' : 'rgba(165,214,255,0.12)', name: 'Code' }));
    return { bg: '#0D1117', layers: code.concat([
      R('strip', SX - 60, SY, SW + 120, SH, lin(['rgba(13,17,23,0)', 'rgba(13,17,23,0.9)', 'rgba(13,17,23,0.9)', 'rgba(13,17,23,0)'], 0), { name: 'Band' }),
      E('glow', 1560, SY - 100, 640, 640, rad(['rgba(126,231,135,0.28)', 'rgba(126,231,135,0)']), { name: 'Light' }),
      TAB('tab', 1630, SY + 30, 420, SH - 30, 36, '#161B22', { stroke: { width: 3, color: '#30363D' } }),
      CUT('photo', P(40), 0, 0, 400, { cx: 1840, bottom: SB, crop: { y0: 0, y1: 0.85 } }),
      T('prompt', '$ npm run learn', SX + 40, SY + 60, 700, { s: 32, f: 'JetBrains Mono', wt: 500, c: '#7EE787' }),
      T('name', 'Code with Leo', SX + 36, SY + 108, 1100, { s: 136, f: 'Space Grotesk', wt: 700, c: '#FFFFFF', lh: 1, ls: -0.02 }),
      T('sub', 'Web development, one real project at a time.', SX + 40, SY + 258, 1000, { s: 34, f: 'Inter', wt: 500, c: '#9BA6B2' }),
      CHIPS('k', ['Projects', 'Interview prep', 'Live builds'], SX + 40, SY + 330, { s: 26, bg: 'rgba(63,185,80,0.18)', c: '#7EE787', gap: 14, f: 'Space Grotesk', wt: 700 }).layers]) };
  } });

/* ================= Lifestyle vlog ================= */
addY({ id: 'ytb-lifestyle-vlog', name: 'Lifestyle vlog, pastel', style: 'playful', cats: ['personal'], brand: '',
  tags: ['lifestyle', 'vlog', 'daily vlog', 'influencer', 'pastel', 'rings', 'stars', 'cut-out'],
  build: (W, H) => ({ bg: { type: 'gradient', kind: 'linear', colors: ['#CFE6FF', '#FFE1D2'], angle: 0 }, layers: [
    RING('r1', 120, 100, 520, '#FFFFFF', 40), RING('r2', 2080, 900, 560, '#FFB79A', 46), STAR('s1', 2150, 120, 300, '#FFD86B', { points: 8, inner: 0.45 }), STAR('s2', 320, 1050, 240, '#9CC7FF', { points: 8, inner: 0.45 }),
    ARCH('arch', 1600, SY + 10, 460, SH - 10, '#FFFFFF'),
    CUT('photo', P(46), 0, 0, 440, { cx: 1830, bottom: SB, crop: { y0: 0, y1: 0.72 } }),
    T('name', 'Life with Mia', SX + 36, SY + 80, 1100, { s: 150, f: 'Bricolage Grotesque', wt: 800, c: '#1F2A44', lh: 1, ls: -0.02 }),
    T('sub', 'Slow mornings, city days and honest chats.', SX + 40, SY + 240, 1000, { s: 36, f: 'Inter', wt: 500, c: '#3B4766' }),
    CHIP('cta', 'New vlog every Saturday ✦', SX + 40, SY + 318, { s: 30, bg: '#1F2A44', c: '#FFFFFF', px: 24, py: 11 })] }) });

/* ================= Study ================= */
addY({ id: 'ytb-study-notebook', name: 'Study channel, notebook', style: 'playful', cats: ['education', 'personal'], brand: '',
  tags: ['study', 'study with me', 'exam tips', 'student', 'notebook', 'paper', 'doodles', 'cut-out'],
  build: (W, H) => {
    const ln = [];
    for (let j = 0; j < 24; j++) ln.push(LINE('ln-' + j, 0, 60 + j * 60, W, '#BFD7F2', 3));
    return { bg: '#FFFDF6', layers: ln.concat([
      VLINE('margin', 300, 0, H, '#F28B8B', 4),
      STK('doodle-1', 'sparkles-3', 2140, 180, 220, ['#2F6BFF']), STK('doodle-2', 'circle-scribble', 260, 1080, 420, ['#F28B8B']), STK('doodle-3', 'arrow-scribble', 2150, 980, 300, ['#1F2A44']),
      TAB('note', 1600, SY + 20, 420, SH - 20, 24, '#FFE86B'),
      CUT('photo', P(63), 0, 0, 440, { cx: 1810, bottom: SB, crop: { y0: 0, y1: 0.72 } }),
      T('name', 'Study Smarter', SX + 36, SY + 70, 1080, { s: 140, f: 'Bricolage Grotesque', wt: 800, c: '#1F2A44', lh: 1, ls: -0.02 }),
      T('hand', 'with Amara', SX + 760, SY + 196, 400, { s: 76, f: 'Caveat', wt: 700, c: '#2F6BFF', rot: -4 }),
      T('sub', 'Exam tips, study plans and late-night focus sessions.', SX + 40, SY + 296, 1050, { s: 34, f: 'Inter', wt: 500, c: '#3B4766' }),
      T('when', 'New videos Sunday & Wednesday', SX + 40, SY + 352, 900, { s: 30, f: 'Inter Tight', wt: 800, c: '#F2665E' })]) };
  } });

/* ================= Lo-fi music ================= */
addY({ id: 'ytb-lofi-music', name: 'Lo-fi music channel', style: 'retro', cats: ['personal', 'party'], brand: '',
  tags: ['music', 'lofi', 'lo-fi', 'beats', 'study music', 'live stream', 'purple', 'equalizer', 'no person'],
  build: (W, H) => {
    const bars = [];
    let s = 5; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 64; i++) { const h = 80 + rnd() * 340 + Math.sin(i / 5) * 60; bars.push(RR('bar-' + i, i * 40 + 6, H - h, 26, h + 20, 13, i % 2 ? '#7B5CFF' : '#FF7AC6', { name: 'Bar', op: 0.75 })); }
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#1A1036', '#2E1B5E', '#0F0A22'], angle: 90 }, layers: bars.concat([
      shape('moon', 'moon', 2060, 140, 260, 260, '#FFE6A8', { name: 'Moon' }),
      STAR('st-1', 400, 160, 60, '#FFFFFF', { points: 4, inner: 0.3 }), STAR('st-2', 1400, 240, 40, '#FFFFFF', { points: 4, inner: 0.3 }), STAR('st-3', 1800, 120, 50, '#FFFFFF', { points: 4, inner: 0.3 }),
      RR('panel', SX + 160, SY + 20, SW - 320, SH - 40, 48, 'rgba(15,10,34,0.72)', { name: 'Panel', stroke: { width: 3, color: 'rgba(255,255,255,0.14)' } }),
      CHIP('live', '● LIVE 24/7', SX + SW / 2 - 120, SY + 64, { s: 30, bg: '#FF4D6D', c: '#FFFFFF', px: 22, py: 9, f: 'Inter Tight', wt: 800 }),
      T('name', 'Lo-fi Room', SX, SY + 130, SW, { s: 150, f: 'Unbounded', wt: 800, c: '#FFFFFF', al: 'center', lh: 1, ls: -0.02 }),
      T('sub', 'Beats to study, work and slow down to.', SX, SY + 300, SW, { s: 38, f: 'Inter', wt: 500, c: '#CFC4FF', al: 'center' })]) };
  } });
