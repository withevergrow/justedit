/* LinkedIn banners (1584 × 396) for the most common job roles. Each is its own composition: bold type with skill chips,
   cut-out people on colour blocks (scripts/build-people-cutouts.js), circles, arches, stars and arrows, stat blocks, tool
   rows, editorial serif pairs and soft gradients. LinkedIn lays the round profile photo over the bottom left (about
   x 0–460, y 150–396 here), so that corner only ever holds background: words, faces and chips start at x 480 or sit above
   y 150. Every word is a text layer and every person a photo slot. Names, companies and numbers are invented. */
'use strict';
const B = require('./_banner-lib');
const { L, CUT, MONO, CHIP, CHIPS, ICHIPS, TILE, RING, STAR, SPARK, ARCH, ARROW, RICH, STAT, AWARD, tw } = B;
const { T, R, RR, E, LINE, VLINE, FRAME, ICON, IMG, shape, lin, rad } = L;
const STK = require('./_campaign-lib').STK;

const P = (n) => 'people-photo-' + n;
function addB(t) {
  t.size = t.size || 'li-banner';
  t.ownPhotos = true;
  t.tags = Array.from(new Set((t.tags || []).concat(['linkedin banner', 'linkedin cover', 'profile banner', 'job role', 'career'])));
  return L.add(t);
}
/* A raw SVG graphic (sanitised by the reader like any SVG layer). */
function SVG(id, name, markup, x, y, w, h, o) {
  const l = { id, name, type: 'svg', svg: markup, x: B.r(x), y: B.r(y), w: B.r(w), h: B.r(h) };
  if (o && o.rot) l.rotation = o.rot;
  if (o && o.op != null) l.opacity = o.op;
  return l;
}
const CURSOR = (fill, ink) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4.5 2.5 19.5 11l-6.6 1.9-3.3 6.6z" fill="' + fill + '" stroke="' + ink + '" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const X0 = 480;   /* where words may start below the profile photo line */

/* ================= 1. Content creator: lime pop ================= */
addB({ id: 'lib-content-creator-lime', name: 'Content creator, lime pop', style: 'playful', cats: ['personal'], brand: '',
  tags: ['content creator', 'seo writer', 'copywriter', 'blogger', 'lime', 'starburst', 'arch', 'cut-out'],
  build: (W, H) => {
    const ink = '#13200E', hs = 62, f = 'Bricolage Grotesque';
    const l2 = 'actually ', w2 = tw(f, 800, l2, hs);
    return { bg: '#D3F23A', layers: [
      STAR('burst', 470, -70, 230, '#FFFFFF', { points: 12, inner: 0.5, rot: 8 }),
      RING('ring-pink', 140, 250, 300, '#F09AD9', 34),
      STAR('outline-star', 1360, -90, 300, null, { points: 12, inner: 0.62, stroke: { width: 4, color: ink } }),
      ARCH('arch', 1080, 40, 330, 420, '#F4F1E8'),
      RING('ring-white', 1430, 200, 120, '#FFFFFF', 16),
      CUT('photo', P(46), 0, 0, 350, { cx: 1245, bottom: H, crop: { y0: 0, y1: 0.72 } }),
      E('eye-bg', 1440, 70, 96, 64, '#FFFFFF', { name: 'Eye', stroke: { width: 3, color: ink } }), E('eye-dot', 1474, 86, 32, 32, ink, { name: 'Eye' }),
      T('headline', 'Words people\n' + l2, 560, 70, 560, { s: hs, f, wt: 800, c: ink, lh: 1.0 }),
      CHIP('accent', 'read', 560 + w2, 70 + hs * 1.0 + 2, { s: hs, f, wt: 800, bg: ink, c: '#D3F23A', px: 18, py: 4, name: 'Accent word' }),
      T('sub', 'Blog posts, newsletters and pages\nthat rank and read well.', 562, 232, 400, { s: 21, f: 'Inter', wt: 500, c: ink, lh: 1.35 }),
      shape('ellipse', 'tag-bg', 990, 196, 170, 104, '#F09AD9', { stroke: { width: 3, color: ink }, rot: -12, name: 'Name tag' }),
      T('tag', 'MAYA\nROSS', 1000, 211, 150, { s: 26, f: 'Caveat', wt: 700, c: ink, al: 'center', lh: 1.0, rot: -12, name: 'Name' })] };
  } });

/* ================= 2. Consultant: navy with bright circles ================= */
addB({ id: 'lib-consultant-circles', name: 'Consultant, blue circles', style: 'corporate', cats: ['personal', 'corporate', 'finance'], brand: 'Northstar',
  tags: ['consultant', 'advisor', 'strategy', 'executive', 'navy', 'circles', 'awards', 'cut-out'],
  build: (W, H) => ({ bg: { type: 'gradient', kind: 'linear', colors: ['#0B2C61', '#081733'], angle: 0 }, layers: [
    E('c1', 1150, -170, 420, 420, '#1E9BFF', { name: 'Circle' }),
    E('c2', 1430, 170, 300, 300, '#1E9BFF', { name: 'Circle' }),
    shape('ring', 'donut', 190, -170, 300, 300, '#1E9BFF', { params: { innerRatio: 0.42 }, name: 'Ring' }),
    E('c3', -90, 260, 220, 220, '#1E9BFF', { name: 'Circle', op: 0.9 }),
    CUT('photo', P(50), 0, 0, 380, { cx: 1290, bottom: H, crop: { y0: 0, y1: 0.66 }, adjust: { saturation: -100, contrast: 12 } }),
    ICON('logo-mark', 'lucide:sparkles', 56, 42, 30, '#FFFFFF', { sw: 2.2 }),
    T('logo', 'NORTHSTAR', 94, 44, 220, { s: 22, f: 'Inter Tight', wt: 800, c: '#FFFFFF', ls: 0.14, name: 'Brand' }),
    T('headline', 'Clear strategy,\nsteady execution', X0 + 40, 62, 620, { s: 46, f: 'Plus Jakarta Sans', wt: 800, c: '#FFFFFF', lh: 1.08 }),
    T('sub', 'Helping leadership teams turn strategy into\nresults, with clear plans and steady hands.', X0 + 40, 180, 620, { s: 20, f: 'Inter', wt: 500, c: '#B9CBEA', lh: 1.4 }),
    AWARD('a1', 'Top advisor', '2026', X0 + 40, 290, '#FFFFFF'), AWARD('a2', 'Speaker', '40+ events', X0 + 230, 290, '#FFFFFF'), AWARD('a3', '20 years', 'in practice', X0 + 420, 290, '#FFFFFF')] }) });

/* ================= 3. Recruiter: fluted glass, serif and glass chips ================= */
addB({ id: 'lib-recruiter-glass', name: 'Recruiter, fluted glass', style: 'editorial', cats: ['personal', 'hiring', 'corporate'], brand: '',
  tags: ['recruiter', 'hr', 'talent', 'people', 'hiring', 'serif', 'glass', 'chips', 'blue', 'cut-out'],
  build: (W, H) => {
    const flutes = [];
    for (let i = 0; i < 28; i++) flutes.push(R('flute-' + i, i * 58, 0, 58, H, lin(['rgba(255,255,255,0.20)', 'rgba(255,255,255,0)', 'rgba(8,30,90,0.25)'], 0), { name: 'Flute' }));
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#EAF2FB', '#5EA2E8', '#1857B8'], angle: 0 }, layers: flutes.concat([
      R('fade', 0, 0, 640, H, lin(['rgba(247,250,255,1)', 'rgba(247,250,255,0.9)', 'rgba(247,250,255,0)'], 0), { name: 'Light' }),
      T('name1', 'Ines', 60, 30, 300, { s: 44, f: 'Instrument Serif', c: '#14213D', lh: 1 }),
      T('name2', 'Marlowe', 100, 72, 300, { s: 44, f: 'Instrument Serif', it: true, c: '#14213D', lh: 1 }),
      CUT('photo', P(48), 0, 0, 370, { cx: 760, bottom: H, crop: { y0: 0, y1: 0.7 } }),
      T('headline', 'Matching great people', 1010, 56, 540, { s: 46, f: 'Instrument Serif', c: '#FFFFFF', lh: 1.05 }),
      T('headline2', 'with work they love', 1010, 106, 540, { s: 46, f: 'Instrument Serif', it: true, c: '#FFFFFF', lh: 1.05 }),
      CHIPS('skill', ['Talent acquisition', 'Employer brand', 'Interviewing', 'Onboarding'], 1012, 196, { s: 19, bg: 'rgba(255,255,255,0.18)', c: '#FFFFFF', maxW: 520, gap: 12, f: 'Inter Tight', wt: 600 }).layers,
      T('cta', 'Hiring across product and engineering · DM me', 1012, 322, 540, { s: 17, f: 'Inter', wt: 500, c: '#DDE9FB' })]) };
  } });

/* ================= 4. Project manager: teal, tool chips, arrow block ================= */
addB({ id: 'lib-project-manager-teal', name: 'Project manager, teal tools', style: 'bold', cats: ['personal', 'corporate'], brand: '',
  tags: ['project manager', 'pm', 'agile', 'scrum', 'delivery', 'teal', 'tools', 'chips', 'arrow', 'cut-out'],
  build: (W, H) => ({ bg: '#2B7C78', layers: [
    E('circle', 1210, -180, 640, 640, '#246966', { name: 'Circle' }),
    TILE('arrow', 'lucide:arrow-up-left', 488, 32, 86, '#D9F84A', '#123634', { sw: 2.6, radius: 4 }),
    CUT('photo', P(43), 0, 0, 380, { cx: 640, bottom: H, crop: { y0: 0, y1: 0.62 } }),
    T('headline', 'Project Manager', 830, 66, 720, { s: 66, f: 'Bricolage Grotesque', wt: 800, c: '#FFFFFF', al: 'center', lh: 1 }),
    T('sub', 'Keeping teams aligned, scope honest\nand launches on schedule.', 830, 152, 720, { s: 21, f: 'Inter', wt: 500, c: '#D5ECEA', al: 'center', lh: 1.4 }),
    (function () { const row = ICHIPS('tool', [['lucide:kanban', 'Roadmaps'], ['lucide:calendar', 'Sprints'], ['lucide:users', 'Stakeholders'], ['lucide:chart-line', 'Reporting']], 0, 0, { s: 18, h: 44, bg: '#FFFFFF', c: '#123634', ic: '#2B7C78' });
      return ICHIPS('tool', [['lucide:kanban', 'Roadmaps'], ['lucide:calendar', 'Sprints'], ['lucide:users', 'Stakeholders'], ['lucide:chart-line', 'Reporting']], 1190 - row.w / 2, 262, { s: 18, h: 44, bg: '#FFFFFF', c: '#123634', ic: '#2B7C78' }).layers; })(),
    RING('ring', 1470, 300, 140, '#D9F84A', 10)] }) });

/* ================= 5. Sales: orange frame, mono cut-out, years block ================= */
addB({ id: 'lib-sales-orange-frame', name: 'Sales leader, orange frame', style: 'bold', cats: ['personal', 'corporate'], brand: '',
  tags: ['sales', 'account executive', 'business development', 'orange', 'experience', 'arrow', 'black and white', 'cut-out'],
  build: (W, H) => ({ bg: '#FF7A1A', layers: [
    R('panel', 36, 34, W - 72, H - 68, '#FFFFFF', { name: 'Panel' }),
    CUT('photo', P(47), 0, 0, 392, { cx: 870, bottom: H, crop: { y0: 0, y1: 0.7 }, adjust: MONO }),
    T('kicker', 'Quota carried since 2018', X0 + 10, 92, 330, { s: 19, f: 'Inter', wt: 500, c: '#3A3A3A' }),
    T('headline', 'Long-term clients,\nnot one-off deals', X0 + 10, 120, 330, { s: 34, f: 'Inter Tight', wt: 800, c: '#151515', lh: 1.08 }),
    T('exp-label', 'Quota attained', 1080, 104, 200, { s: 19, f: 'Inter', wt: 500, c: '#3A3A3A' }),
    T('exp', '112%', 1040, 124, 300, { s: 108, f: 'Inter Tight', wt: 800, c: '#151515', lh: 1, ls: -0.04 }),
    R('arrow-box', 1340, 66, 170, 264, '#2B2B2B', { name: 'Block' }),
    ARROW('arrow', 1356, 150, 150, 92, '#FFFFFF', { rot: -45 })] }) });

/* ================= 6. Consultant: green light streaks, name right ================= */
addB({ id: 'lib-senior-consultant-streaks', name: 'Senior consultant, light streaks', style: 'minimal', cats: ['personal', 'corporate'], brand: '',
  tags: ['consultant', 'name', 'minimal', 'dark', 'green', 'gradient', 'abstract', 'blur', 'no photo'],
  build: (W, H) => ({ bg: '#121417', layers: [
    R('streaks', 0, 0, 1100, H, RICH('stripes', ['#0C1511', '#2C8C69', '#A6F2CF', '#1B5A44', '#0C1511', '#58C79B'], { angle: 90, spread: 0.75, soft: 0.5, scale: 2.2, seed: 31, warp: 0.35 }), { name: 'Light' }),
    R('fade', 700, 0, 400, H, lin(['rgba(18,20,23,0)', 'rgba(18,20,23,1)'], 0), { name: 'Fade' }),
    T('name', 'Daniel Okafor', 860, 96, 670, { s: 64, f: 'Inter Tight', wt: 400, c: '#FFFFFF', al: 'right', ls: -0.01 }),
    LINE('rule', 1080, 186, 450, 'rgba(255,255,255,0.55)', 1.5),
    T('role', 'Senior Consultant', 1080, 204, 450, { s: 26, f: 'Inter Tight', wt: 400, c: '#E2E8E5', al: 'right' }),
    T('url', 'danielokafor.co', 1180, 326, 350, { s: 19, f: 'Inter Tight', wt: 600, c: '#FFFFFF', al: 'right' })] }) });

/* ================= 7. Marketing manager: cream, stats panel ================= */
addB({ id: 'lib-marketing-stats', name: 'Marketing manager, stats panel', style: 'bold', cats: ['personal', 'corporate'], brand: '',
  tags: ['marketing manager', 'digital marketing', 'growth', 'agency', 'stats', 'numbers', 'cream', 'cut-out'],
  build: (W, H) => ({ bg: '#F1EAD8', layers: [
    CHIP('agency', 'Agency  ↗', 56, 40, { s: 20, bg: '#1D1D1B', c: '#FFFFFF', px: 20, py: 10 }),
    ICON('drive-ic', 'lucide:circle-arrow-right', X0 + 10, 70, 22, '#1D1D1B', { sw: 2 }),
    T('kicker', 'Book a 20-minute audit', X0 + 40, 70, 300, { s: 18, f: 'Inter', wt: 600, c: '#1D1D1B' }),
    T('headline', 'Brands that\nget noticed,', X0 + 10, 104, 360, { s: 50, f: 'Inter Tight', wt: 400, c: '#1D1D1B', lh: 1.0 }),
    T('headline2', 'then chosen', X0 + 10, 204, 360, { s: 50, f: 'Inter Tight', wt: 800, c: '#1D1D1B', lh: 1.0 }),
    CUT('photo', P(45), 0, 0, 350, { cx: 930, bottom: H, crop: { y0: 0, y1: 0.8 } }),
    RR('panel', 1100, 34, 448, 328, 30, '#1D1D1B', { name: 'Panel' }),
    STAT('s1', '140+', 'Brands\nlaunched', 1140, 76, { c: '#FFFFFF', s: 70, ls: 18, w: 180 }),
    STAT('s2', '3.2×', 'Average return\non ad spend', 1340, 76, { c: '#FFFFFF', s: 70, ls: 18, w: 180 }),
    CHIPS('tag', ['Brand', 'Paid social', 'SEO'], 1140, 274, { s: 18, bg: '#3A3A37', c: '#FFFFFF', gap: 10 }).layers] }) });

/* ================= 8. UI/UX designer: white, red pill, pointer ================= */
addB({ id: 'lib-uiux-red-pill', name: 'UI/UX designer, red pill', style: 'swiss', cats: ['personal', 'tech'], brand: '',
  tags: ['ui designer', 'ux designer', 'product design', 'design systems', 'red', 'white', 'cursor', 'pointer', 'cut-out'],
  build: (W, H) => ({ bg: '#FFFFFF', layers: [
    RING('arc1', 1080, -300, 700, '#EEEEEE', 26), RING('arc2', 1240, -140, 520, '#F4F4F4', 18),
    E('logo-bg', 56, 44, 34, 34, '#FF3B30', { name: 'Logo' }), ICON('logo', 'lucide:play', 64, 52, 18, '#FFFFFF', { sw: 3 }),
    T('name', 'Sam\nRivera', 102, 40, 200, { s: 20, f: 'Inter Tight', wt: 800, c: '#151515', lh: 1.05 }),
    CHIP('level', '10 years in', X0 + 20, 40, { s: 22, bg: '#151515', c: '#FFFFFF', px: 16, py: 7, rot: -3 }),
    CHIP('role', 'UI/UX Designer', X0 + 10, 84, { s: 56, f: 'Inter Tight', wt: 600, bg: '#FF3B30', c: '#FFFFFF', px: 30, py: 14 }),
    ICON('a1', 'lucide:arrow-up-right', X0 + 14, 214, 26, '#151515', { sw: 2 }), T('l1', 'Research to launch', X0 + 60, 214, 420, { s: 21, f: 'Inter', wt: 500, c: '#151515', al: 'right' }), LINE('r1', X0 + 14, 252, 466, '#151515', 1.5),
    ICON('a2', 'lucide:arrow-up-right', X0 + 14, 276, 26, '#151515', { sw: 2 }), T('l2', 'Accessible interfaces', X0 + 60, 276, 420, { s: 21, f: 'Inter', wt: 500, c: '#151515', al: 'right' }), LINE('r2', X0 + 14, 314, 466, '#151515', 1.5),
    T('url', 'samrivera.design', 1180, 40, 360, { s: 18, f: 'Inter', wt: 500, c: '#FF3B30', al: 'right' }),
    CUT('photo', P(41), 0, 0, 340, { cx: 1250, bottom: H, crop: { y0: 0, y1: 0.62 } }),
    SVG('pointer', 'Pointer', CURSOR('#FFFFFF', '#151515'), 1010, 120, 96, 96, { rot: -8 })] }) });

/* ================= 9. Product designer: dark, grey type, tool bar ================= */
addB({ id: 'lib-product-designer-dark', name: 'Product designer, dark toolbar', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['product designer', 'ux', 'ui', 'open to work', 'dark', 'toolbar', 'cursor', 'no photo'],
  build: (W, H) => {
    const bar = [], bx = 1048, by = 282;
    bar.push(RR('bar', bx, by, 500, 84, 18, '#18181A', { name: 'Toolbar', stroke: { width: 1.5, color: '#3A3A3E' } }));
    [['lucide:mouse-pointer-2', true], ['lucide:hash'], ['lucide:circle'], ['lucide:pen-tool'], ['lucide:type']].forEach((t, i) => {
      const x = bx + 22 + i * 96;
      if (t[1]) bar.push(RR('tool-on', x - 8, by + 14, 56, 56, 12, '#4A4A50', { name: 'Active tool' }));
      bar.push(ICON('tool-' + i, t[0], x + 6, by + 28, 28, '#FFFFFF', { sw: 2 }));
      bar.push(ICON('chev-' + i, 'lucide:chevron-down', x + 54, by + 34, 16, '#9A9AA0', { sw: 2.4 }));
    });
    return { bg: '#232325', layers: [
      RING('arc1', 1190, -420, 760, 'rgba(255,255,255,0.06)', 40), RING('arc2', -260, 180, 640, 'rgba(255,255,255,0.05)', 30),
      E('logo-bg', 56, 44, 34, 34, '#FF7A1A', { name: 'Logo' }), ICON('logo', 'lucide:chevrons-right', 63, 51, 20, '#FFFFFF', { sw: 3 }),
      T('name', 'Kenji\nAlvarez', 102, 40, 200, { s: 20, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.05 }),
      T('kicker', 'Now taking freelance projects', X0 + 20, 48, 520, { s: 26, f: 'Inter Tight', wt: 600, c: '#FFFFFF' }),
      T('headline', 'Product Design', X0 + 14, 82, 760, { s: 100, f: 'Inter Tight', wt: 800, c: '#77777C', lh: 1, ls: -0.03 }),
      RR('xp-box', X0 + 20, 220, 470, 66, 14, null, { stroke: { width: 1.5, color: '#77777C' }, name: 'Box' }),
      RR('xp-ic-bg', X0 + 28, 228, 72, 50, 10, '#5A5A60', { name: 'Box' }), ICON('xp-ic', 'lucide:chevrons-right', X0 + 46, 235, 36, '#FFFFFF', { sw: 2.6 }),
      T('xp', 'Shipped 40+ features for\nfintech and health apps', X0 + 116, 226, 360, { s: 19, f: 'Inter', wt: 500, c: '#D2D2D6', lh: 1.25 }),
      T('url', 'kenjialvarez.design', 1160, 40, 380, { s: 18, f: 'Inter', wt: 500, c: '#D2D2D6', al: 'right' }),
      SVG('pointer', 'Pointer', CURSOR('#FFFFFF', '#111111'), 1196, 118, 110, 110, { rot: -10 })].concat(bar) };
  } });

/* ================= 10. Software developer: big type, vertical tool rail ================= */
addB({ id: 'lib-developer-big-type', name: 'Developer, big type', style: 'swiss', cats: ['personal', 'tech'], brand: '',
  tags: ['software developer', 'software engineer', 'full stack', 'programmer', 'coder', 'white', 'blue', 'skills', 'no photo'],
  build: (W, H) => ({ bg: '#FFFFFF', layers: [
    RING('arc', 1220, 160, 560, '#F1F1F1', 22), RING('arc2', -200, -260, 520, '#F3F6FF', 30),
    CHIP('hello', 'Hi there, I’m', 56, 34, { s: 18, bg: '#2F6BFF', c: '#FFFFFF', px: 16, py: 6 }),
    T('name', 'Arjun Mehta', 56, 74, 360, { s: 30, f: 'Inter Tight', wt: 800, c: '#111111' }),
    RR('rail', X0, 26, 66, 344, 33, '#1E1E22', { name: 'Tool rail' }),
    RR('rail-on', X0 + 9, 38, 48, 48, 14, '#2F6BFF', { name: 'Active tool' }),
    ICON('rail-1', 'lucide:send', X0 + 20, 49, 26, '#FFFFFF', { sw: 2 }), ICON('rail-2', 'lucide:code', X0 + 20, 120, 26, '#FFFFFF', { sw: 2 }),
    ICON('rail-3', 'lucide:git-branch', X0 + 20, 190, 26, '#FFFFFF', { sw: 2 }), ICON('rail-4', 'lucide:terminal', X0 + 20, 260, 26, '#FFFFFF', { sw: 2 }), ICON('rail-5', 'lucide:circle', X0 + 22, 326, 22, '#FFFFFF', { sw: 2 }),
    T('headline1', 'Full-stack', X0 + 110, 38, 640, { s: 64, f: 'Inter Tight', wt: 800, c: '#111111', lh: 1, ls: -0.02 }),
    T('headline2', 'Developer', X0 + 104, 92, 720, { s: 150, f: 'Inter Tight', wt: 800, c: '#111111', lh: 1, ls: -0.04 }),
    CHIPS('tag', ['6+ years', 'Open source'], X0 + 112, 284, { s: 19, bg: '#EEF1F8', c: '#111111', gap: 12 }).layers,
    T('url', 'github.com/arjunmehta', 1200, 36, 340, { s: 18, f: 'Inter', wt: 500, c: '#2F6BFF', al: 'right' }),
    CHIP('skills-h', 'Core skills', 1290, 128, { s: 20, bg: '#111111', c: '#FFFFFF', radius: 4, px: 14, py: 6 }),
    shape('diamond', 'd1', 1294, 186, 14, 14, '#2F6BFF', { name: 'Bullet' }), T('k1', 'APIs & services', 1320, 178, 240, { s: 20, f: 'Inter', wt: 500, c: '#111111' }),
    shape('diamond', 'd2', 1294, 226, 14, 14, '#2F6BFF', { name: 'Bullet' }), T('k2', 'Cloud & DevOps', 1320, 218, 240, { s: 20, f: 'Inter', wt: 500, c: '#111111' }),
    shape('diamond', 'd3', 1294, 266, 14, 14, '#2F6BFF', { name: 'Bullet' }), T('k3', 'Testing & CI', 1320, 258, 240, { s: 20, f: 'Inter', wt: 500, c: '#111111' })] }) });

/* ================= 11. Teacher: green, serif quote, framed ================= */
addB({ id: 'lib-teacher-quote', name: 'Teacher, serif quote', style: 'serif', cats: ['personal', 'education'], brand: '',
  tags: ['teacher', 'educator', 'tutor', 'quote', 'green', 'serif', 'school', 'cut-out'],
  build: (W, H) => ({ bg: '#38574A', layers: [
    E('glow', 1080, -120, 640, 640, rad(['rgba(220,240,226,0.55)', 'rgba(220,240,226,0)']), { name: 'Light' }),
    FRAME('frame', X0 - 6, 26, W - X0 - 20, H - 52, 'rgba(232,244,236,0.35)', 2),
    T('mark', '“', X0 + 30, 22, 120, { s: 150, f: 'Instrument Serif', c: '#A9D1B5', lh: 1 }),
    T('quote', 'Every student can\nlearn. My job is to\nshow them how.', X0 + 40, 96, 620, { s: 46, f: 'Instrument Serif', c: '#F2F7F3', lh: 1.08 }),
    T('who', 'Nora Ellis · Secondary school science teacher', X0 + 42, 300, 620, { s: 19, f: 'Inter', wt: 500, c: '#CFE3D6' }),
    CUT('photo', P(55), 0, 0, 380, { cx: 1250, bottom: H, crop: { y0: 0, y1: 0.62 }, adjust: { saturation: -100, contrast: 10, brightness: 6 } }),
    T('name', 'NORA ELLIS', 1290, 44, 250, { s: 26, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'right', ls: 0.12 })] }) });

/* ================= 12. Accountant: lavender, big name ================= */
addB({ id: 'lib-accountant-lavender', name: 'Accountant, lavender name', style: 'corporate', cats: ['personal', 'finance'], brand: 'Hart & Lowe',
  tags: ['accountant', 'finance', 'cpa', 'bookkeeping', 'tax', 'lavender', 'purple', 'name', 'cut-out'],
  build: (W, H) => {
    const lines = [];
    for (let i = 0; i < 9; i++) lines.push(LINE('ln-' + i, 0, 30 + i * 44, W, 'rgba(255,255,255,0.07)', 2));
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#9A92C6', '#7C73AE'], angle: 0 }, layers: lines.concat([
      CUT('photo', P(51), 0, 0, 390, { cx: 1340, bottom: H, crop: { y0: 0, y1: 0.58 }, adjust: { saturation: -55, contrast: 6 } }),
      T('name', 'Elena Marsh', X0 + 40, 104, 760, { s: 84, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1, ls: -0.02 }),
      T('role', 'Senior Accountant', X0 + 44, 204, 600, { s: 30, f: 'Inter Tight', wt: 600, c: '#EDEAFB' }),
      T('firm', 'Hart & Lowe Partners', X0 + 44, 250, 600, { s: 26, f: 'Instrument Serif', it: true, c: '#E3DFF7' }),
      CHIPS('tag', ['Tax planning', 'Audit', 'Small business'], X0 + 44, 308, { s: 17, bg: 'rgba(255,255,255,0.2)', c: '#FFFFFF', gap: 10 }).layers]) };
  } });

/* ================= 13. Photographer: giant name behind the subject ================= */
addB({ id: 'lib-photographer-big-name', name: 'Photographer, name behind subject', style: 'editorial', cats: ['personal', 'travel'], brand: '',
  tags: ['photographer', 'photography', 'freelance', 'camera', 'big name', 'text behind subject', 'blue', 'cut-out'],
  build: (W, H) => ({ bg: '#E3E5EA', layers: [
    C_BIG('name', 'NINA VALE', X0 + 10, 64, W - X0 - 50, '#2A46D6'),
    CUT('photo', P(57), 0, 0, 388, { cx: 985, bottom: H, crop: { y0: 0, y1: 0.75 } }),
    T('role', 'FREELANCE PHOTOGRAPHER', X0 + 14, 344, 360, { s: 17, f: 'Inter Tight', wt: 800, c: '#2A46D6', ls: 0.18 }),
    T('url', 'NINAVALE.STUDIO', 1250, 344, 290, { s: 17, f: 'Inter Tight', wt: 800, c: '#2A46D6', ls: 0.18, al: 'right' }),
    T('kick', 'Portraits · weddings · brands', 56, 44, 330, { s: 17, f: 'Inter', wt: 600, c: '#4A4F5C' })] }) });

/* ================= 14. SEO specialist: navy glow, highlighted words, client row ================= */
addB({ id: 'lib-seo-navy-glow', name: 'SEO specialist, navy glow', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['seo', 'sea', 'digital marketing', 'search', 'agency', 'navy', 'glow', 'clients', 'no photo'],
  build: (W, H) => ({ bg: '#0B1340', layers: [
    E('glow', -200, -40, 760, 520, rad(['rgba(120,90,255,0.55)', 'rgba(120,90,255,0)']), { name: 'Light' }),
    E('glow2', 1260, 220, 520, 360, rad(['rgba(60,140,255,0.35)', 'rgba(60,140,255,0)']), { name: 'Light' }),
    ICON('mark', 'lucide:asterisk', 56, 44, 34, '#FFFFFF', { sw: 2.6 }),
    T('h1', 'Rank higher, ', 1540 - tw('Inter Tight', 800, 'sell more.', 50) - tw('Inter Tight', 800, 'Rank higher, ', 50) - 10, 70, tw('Inter Tight', 800, 'Rank higher, ', 50) + 20, { s: 50, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.05 }),
    T('h1b', 'sell more.', 1540 - tw('Inter Tight', 800, 'sell more.', 50) - 10, 70, tw('Inter Tight', 800, 'sell more.', 50) + 20, { s: 50, f: 'Inter Tight', wt: 800, c: '#5B8CFF', lh: 1.05, name: 'Accent words' }),
    T('h2', 'Search and content for start-ups.', 700, 126, 840, { s: 50, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'right', lh: 1.05 }),
    CHIP('trust', 'Trusted by 50+ startups', 1290, 212, { s: 17, bg: '#4E7BFF', c: '#FFFFFF', radius: 6, px: 12, py: 6 }),
    RR('search', X0 + 30, 236, 420, 64, 32, '#FFFFFF', { name: 'Search bar', shadow: { color: 'rgba(0,0,0,.35)', blur: 30, x: 0, y: 10 } }),
    ICON('search-ic', 'lucide:search', X0 + 54, 254, 28, '#4E7BFF', { sw: 2.4 }),
    T('search-t', 'best seo partner for startups', X0 + 96, 254, 340, { s: 20, f: 'Inter', wt: 500, c: '#3A3F5C', name: 'Search words' }),
    SVG('pointer', 'Pointer', CURSOR('#FFFFFF', '#0B1340'), X0 + 400, 276, 56, 56, { rot: -6 }),
    T('logos', 'fernway      kite&co      NORTHBEAM      orbitly', 760, 318, 780, { s: 24, f: 'Inter Tight', wt: 800, c: '#9AA4CC', al: 'right', ls: 0.02, name: 'Client names' })] }) });

/* ================= 15. Sales development: light, green words ================= */
addB({ id: 'lib-sales-revenue-green', name: 'Sales development, green words', style: 'minimal', cats: ['personal', 'corporate', 'finance'], brand: '',
  tags: ['sales development', 'bdr', 'sdr', 'b2b sales', 'revenue', 'growth', 'light', 'green', 'cut-out'],
  build: (W, H) => ({ bg: '#F4F5F1', layers: [
    E('glow', 1060, -80, 600, 560, rad(['rgba(150,230,170,0.65)', 'rgba(150,230,170,0)']), { name: 'Light' }),
    ICON('spark', 'lucide:sparkle', 1150, 300, 26, '#2FAE6E', { sw: 2 }),
    T('kick', 'Practical outbound tips, every weekday', X0 + 40, 58, 520, { s: 18, f: 'Inter', wt: 500, c: '#4B4F47' }),
    T('h1', 'Turning cold lists', X0 + 40, 96, 700, { s: 46, f: 'Inter Tight', wt: 800, c: '#2FAE6E', lh: 1.06 }),
    T('h2', 'into warm pipelines\nthat keep growing.', X0 + 40, 146, 700, { s: 46, f: 'Inter Tight', wt: 800, c: '#151A14', lh: 1.06 }),
    CHIP('follow', '+ Follow', X0 + 52 + tw('Inter', 500, 'Practical outbound tips, every weekday', 18), 50, { s: 16, bg: '#151A14', c: '#FFFFFF', px: 14, py: 6 }),
    CUT('photo', P(75), 0, 0, 370, { cx: 1350, bottom: H, crop: { y0: 0, y1: 0.6 } })] }) });

/* ================= 16. Video creator: black and yellow, circle behind ================= */
addB({ id: 'lib-video-creator-yellow', name: 'Video creator, yellow circle', style: 'bold', cats: ['personal'], brand: '',
  tags: ['video creator', 'content creator', 'actor', 'storyteller', 'black', 'yellow', 'circle', 'brands', 'cut-out'],
  build: (W, H) => ({ bg: '#0E0E0E', layers: [
    E('sun', 540, 40, 340, 340, '#F5C518', { name: 'Circle' }),
    T('mark', 'OV', 56, 40, 120, { s: 34, f: 'Unbounded', wt: 800, c: '#FFFFFF', ls: -0.04, name: 'Brand' }),
    CUT('photo', P(66), 0, 0, 380, { cx: 710, bottom: H, crop: { y0: 0, y1: 0.62 } }),
    T('h1', 'Stories made for the scroll,\ncut to stay with you.', 930, 76, 610, { s: 32, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1.15 }),
    T('h2', 'Omar Vale · video creator\nShort films and brand stories', 930, 166, 610, { s: 24, f: 'Inter Tight', wt: 600, c: '#F5C518', lh: 1.3 }),
    T('logos', 'NORTHWAVE    Fieldhouse    BRIGHTLINE    studio kite', 930, 300, 620, { s: 19, f: 'Inter Tight', wt: 800, c: '#BDBDBD', ls: 0.02, name: 'Brand names' })] }) });

/* ================= 17. Nurse: lilac and yellow ribbons, flowers ================= */
addB({ id: 'lib-nurse-lilac-ribbon', name: 'Nurse, lilac ribbon', style: 'playful', cats: ['personal', 'wellness'], brand: '',
  tags: ['nurse', 'healthcare', 'paediatric', 'health', 'care', 'lilac', 'purple', 'yellow', 'flowers', 'cut-out'],
  build: (W, H) => ({ bg: '#F7F5FB', layers: [
    SVG('ribbon', 'Ribbon', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1584 396"><path d="M-40 330C120 250 260 380 420 300S620 60 820 120 1000 360 1180 300 1380 40 1640 110" fill="none" stroke="#F6D64A" stroke-width="30" stroke-linecap="round"/><path d="M-40 70C160 20 300 140 460 90" fill="none" stroke="#E7E3EF" stroke-width="22" stroke-linecap="round"/></svg>', 0, 0, W, H),
    RR('block', 800, 34, 330, 380, 36, '#B9A2F0', { name: 'Block' }),
    CUT('photo', P(54), 0, 0, 370, { cx: 965, bottom: H, crop: { y0: 0, y1: 0.64 } }),
    STK('f1', 'flower-daisy', 760, 250, 110, ['#F6D64A', '#7A4BC2']), STK('f2', 'flower-daisy', 1080, 20, 90, ['#8E63D6', '#F6D64A']),
    T('h1', 'Caring', X0 + 20, 82, 330, { s: 64, f: 'Plus Jakarta Sans', wt: 800, c: '#6E6A78', lh: 1 }),
    T('h2', 'every day', X0 + 34, 146, 330, { s: 60, f: 'Pacifico', c: '#9B6CE6', lh: 1.2 }),
    T('who', 'Grace Adeyemi, RN · Paediatrics', X0 + 22, 252, 300, { s: 18, f: 'Inter', wt: 600, c: '#6E6A78' }),
    RR('card1', 1200, 40, 340, 170, 22, '#C9B3F7', { name: 'Card' }),
    T('c1', 'Registered nurse helping\nfamilies feel at home\nin hospital.', 1222, 62, 300, { s: 21, f: 'Plus Jakarta Sans', wt: 700, c: '#3E2A6E', lh: 1.25 }),
    RR('card2', 1200, 228, 340, 120, 22, '#F6D64A', { name: 'Card' }),
    T('c2', 'Ask me about\nchild health & safety', 1222, 250, 300, { s: 20, f: 'Plus Jakarta Sans', wt: 700, c: '#3E2A6E', lh: 1.25 })] }) });

/* ================= 18. Software engineer: dark code window ================= */
addB({ id: 'lib-software-engineer-code', name: 'Software engineer, code window', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['software engineer', 'developer', 'backend', 'programmer', 'code', 'dark', 'terminal', 'cut-out'],
  build: (W, H) => {
    return { bg: '#0D1117', layers: [
      E('glow', 900, -200, 700, 600, rad(['rgba(46,160,67,0.25)', 'rgba(46,160,67,0)']), { name: 'Light' }),
      T('h1', 'Software Engineer', X0 + 20, 58, 600, { s: 54, f: 'Space Grotesk', wt: 700, c: '#FFFFFF', lh: 1 }),
      T('sub', 'Building fast, reliable systems\nfor millions of people.', X0 + 22, 128, 520, { s: 22, f: 'Inter', wt: 500, c: '#9BA6B2', lh: 1.4 }),
      CHIPS('tag', ['Backend', 'Distributed systems', 'Cloud'], X0 + 22, 232, { s: 17, bg: 'rgba(63,185,80,0.16)', c: '#7EE787', gap: 10, f: 'Space Grotesk', wt: 700, maxW: 330 }).layers,
      CUT('photo', P(40), 0, 0, 262, { cx: 1010, bottom: H, crop: { y0: 0, y1: 0.85 } }),
      RR('win', 1140, 50, 410, 296, 18, '#161B22', { name: 'Code window', stroke: { width: 1.5, color: '#30363D' }, shadow: { color: 'rgba(0,0,0,.5)', blur: 30, x: 0, y: 12 } }),
      E('dot1', 1162, 68, 12, 12, '#FF5F57', { name: 'Dot' }), E('dot2', 1182, 68, 12, 12, '#FEBC2E', { name: 'Dot' }), E('dot3', 1202, 68, 12, 12, '#28C840', { name: 'Dot' }),
      T('code1', 'const engineer = {', 1164, 104, 370, { s: 18, f: 'JetBrains Mono', wt: 500, c: '#FF7B72', name: 'Code' }),
      T('code2', '  name: "Leo Hart",\n  stack: ["Go", "SQL"],\n  loves: "clean APIs",\n  shipping: true,', 1164, 136, 370, { s: 18, f: 'JetBrains Mono', wt: 500, c: '#A5D6FF', lh: 1.5, name: 'Code' }),
      T('code3', '};', 1164, 262, 370, { s: 18, f: 'JetBrains Mono', wt: 500, c: '#FF7B72', name: 'Code' }),
      T('code4', '$ deploy --prod  ✓', 1164, 300, 370, { s: 16, f: 'JetBrains Mono', wt: 500, c: '#7EE787', name: 'Code' })] };
  } });

/* ================= 19. Data scientist: cream, serif, charts ================= */
addB({ id: 'lib-data-scientist-charts', name: 'Data scientist, charts', style: 'editorial', cats: ['personal', 'tech'], brand: '',
  tags: ['data scientist', 'data analyst', 'analytics', 'machine learning', 'charts', 'cream', 'serif', 'teal', 'cut-out'],
  build: (W, H) => {
    const bars = [];
    [70, 110, 92, 150, 186, 236].forEach((h, i) => bars.push(RR('bar-' + i, 1250 + i * 48, 330 - h, 32, h, 8, i === 5 ? '#0F8B8D' : '#9ED2CB', { name: 'Bar' })));
    return { bg: '#F6F1E7', layers: [
      E('circle', 850, 40, 320, 320, '#CFE7E2', { name: 'Circle' }),
      CUT('photo', P(44), 0, 0, 360, { cx: 1010, bottom: H, crop: { y0: 0, y1: 0.6 } }),
      T('kick', 'DATA SCIENTIST · ML', X0 + 20, 52, 300, { s: 16, f: 'Inter Tight', wt: 800, c: '#0F8B8D', ls: 0.16 }),
      T('h1', 'Turning data', X0 + 18, 80, 340, { s: 50, f: 'Fraunces', wt: 800, c: '#13213C', lh: 1.02 }),
      T('h2', 'into decisions.', X0 + 18, 132, 340, { s: 50, f: 'Fraunces', wt: 400, it: true, c: '#0F8B8D', lh: 1.02 }),
      CHIPS('tag', ['Python', 'SQL', 'Forecasting'], X0 + 20, 220, { s: 16, bg: '#13213C', c: '#FFFFFF', gap: 8 }).layers,
      T('stat', '120+ dashboards shipped', X0 + 20, 276, 300, { s: 17, f: 'Inter', wt: 600, c: '#13213C', op: 0.8 }),
      RR('card', 1210, 40, 340, 316, 24, '#FFFFFF', { name: 'Card', shadow: { color: 'rgba(19,33,60,.10)', blur: 30, x: 0, y: 10 } }),
      T('card-h', 'Forecast accuracy', 1236, 60, 300, { s: 17, f: 'Inter', wt: 600, c: '#5D6677' }),
      T('card-n', '+38%', 1236, 84, 300, { s: 44, f: 'Inter Tight', wt: 800, c: '#13213C', lh: 1 }),
      SVG('line', 'Trend line', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120"><path d="M6 100 60 78 110 88 160 50 210 58 294 10" fill="none" stroke="#F28C28" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="294" cy="10" r="8" fill="#F28C28"/></svg>', 1240, 140, 290, 116, { op: 0.95 })].concat(bars) };
  } });

/* ================= 20. DevOps engineer: pipeline ================= */
addB({ id: 'lib-devops-pipeline', name: 'DevOps engineer, pipeline', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['devops', 'cloud engineer', 'sre', 'platform', 'ci cd', 'pipeline', 'navy', 'cut-out'],
  build: (W, H) => {
    const steps = [['lucide:git-branch', 'Commit'], ['lucide:flask-conical', 'Test'], ['lucide:package', 'Build'], ['lucide:rocket', 'Deploy'], ['lucide:activity', 'Monitor']];
    const out = [];
    steps.forEach((s, i) => {
      const x = X0 + 30 + i * 150, y = 236;
      if (i) out.push(LINE('link-' + i, x - 86, y + 34, 82, 'rgba(126,231,255,0.5)', 3));
      out.push(...TILE('step-' + i, s[0], x, y, 70, i === 3 ? '#38E1FF' : '#16244A', i === 3 ? '#06122E' : '#7EE7FF', { radius: 20, stroke: i === 3 ? null : { width: 1.5, color: '#2C4580' } }));
      out.push(T('step-l-' + i, s[1], x - 20, y + 82, 110, { s: 16, f: 'Inter', wt: 600, c: '#B7C6E8', al: 'center' }));
    });
    return { bg: { type: 'gradient', kind: 'linear', colors: ['#0A1736', '#06102A'], angle: 0 }, layers: [
      E('glow', 1150, -100, 600, 600, rad(['rgba(56,225,255,0.25)', 'rgba(56,225,255,0)']), { name: 'Light' }),
      T('h1', 'DevOps & Cloud Engineer', X0 + 30, 52, 700, { s: 48, f: 'Inter Tight', wt: 800, c: '#FFFFFF', lh: 1 }),
      T('sub', 'Automating the path from commit to production.', X0 + 32, 116, 700, { s: 22, f: 'Inter', wt: 500, c: '#9FB2DA' }),
      CHIPS('tag', ['Kubernetes', 'Terraform', 'Observability'], X0 + 32, 160, { s: 16, bg: 'rgba(56,225,255,0.14)', c: '#7EE7FF', gap: 10 }).layers,
      CUT('photo', P(59), 0, 0, 370, { cx: 1360, bottom: H, crop: { y0: 0, y1: 0.66 } }),
      R('edge', 1196, 0, 150, H, lin(['rgba(7,19,48,1)', 'rgba(7,19,48,0)'], 0), { name: 'Fade' })].concat(out) };
  } });

/* ================= 21. Cybersecurity: black, green grid, shield ================= */
addB({ id: 'lib-cybersecurity-grid', name: 'Cybersecurity, green grid', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['cybersecurity', 'security engineer', 'infosec', 'analyst', 'shield', 'black', 'green', 'grid', 'cut-out'],
  build: (W, H) => {
    const grid = [];
    for (let i = 0; i < 20; i++) grid.push(VLINE('gv-' + i, i * 84, 0, H, 'rgba(57,255,136,0.07)', 1.5));
    for (let j = 0; j < 6; j++) grid.push(LINE('gh-' + j, 0, j * 84, W, 'rgba(57,255,136,0.07)', 1.5));
    return { bg: '#05080A', layers: grid.concat([
      E('glow', 760, -60, 520, 520, rad(['rgba(57,255,136,0.30)', 'rgba(57,255,136,0)']), { name: 'Light' }),
      ICON('shield', 'lucide:shield-check', 1250, 40, 300, 'rgba(57,255,136,0.85)', { sw: 1.2 }),
      CUT('photo', P(60), 0, 0, 380, { cx: 1010, bottom: H, crop: { y0: 0, y1: 0.6 }, adjust: { saturation: -100, contrast: 18, brightness: -4 } }),
      T('term', '$ access granted_', X0 + 22, 46, 400, { s: 18, f: 'JetBrains Mono', wt: 500, c: '#39FF88', name: 'Terminal' }),
      T('h1', 'Securing what', X0 + 20, 80, 420, { s: 50, f: 'Space Grotesk', wt: 700, c: '#FFFFFF', lh: 1.04 }),
      T('h2', 'matters most.', X0 + 20, 134, 420, { s: 50, f: 'Space Grotesk', wt: 700, c: '#39FF88', lh: 1.04 }),
      T('role', 'Security engineer · threat hunter', X0 + 22, 204, 420, { s: 19, f: 'Inter', wt: 500, c: '#A7B3AE' }),
      CHIPS('tag', ['Threat detection', 'Cloud security', 'Incident response'], X0 + 22, 252, { s: 16, bg: 'rgba(57,255,136,0.14)', c: '#39FF88', gap: 8, maxW: 420 }).layers]) };
  } });

/* ================= 22. Customer success: chat bubbles and stars ================= */
addB({ id: 'lib-customer-success-chat', name: 'Customer success, chat bubbles', style: 'playful', cats: ['personal', 'corporate'], brand: '',
  tags: ['customer success', 'customer support', 'account manager', 'client', 'chat', 'reviews', 'stars', 'blue', 'cut-out'],
  build: (W, H) => ({ bg: '#EAF0FF', layers: [
    shape('blob', 'blob', 820, 10, 380, 380, '#C9D8FF', { name: 'Blob', rot: 20 }),
    CUT('photo', P(61), 0, 0, 370, { cx: 1000, bottom: H, crop: { y0: 0, y1: 0.62 } }),
    T('h1', 'Customer success', X0 + 20, 70, 340, { s: 40, f: 'Inter Tight', wt: 800, c: '#13235B', lh: 1.04 }),
    T('h2', 'that customers\nactually notice.', X0 + 20, 114, 340, { s: 40, f: 'Inter Tight', wt: 400, c: '#13235B', lh: 1.04 }),
    CHIP('stat', '98% CSAT · 4 years', X0 + 22, 236, { s: 18, bg: '#13235B', c: '#FFFFFF', px: 16, py: 8 }),
    RR('b1', 1196, 46, 350, 92, 26, '#FFFFFF', { name: 'Bubble', shadow: { color: 'rgba(19,35,91,.12)', blur: 24, x: 0, y: 8 } }),
    T('b1-t', 'Thanks for the quick help!\nYou saved our launch.', 1220, 62, 310, { s: 19, f: 'Inter', wt: 600, c: '#13235B', lh: 1.3 }),
    RR('b2', 1236, 160, 310, 72, 26, '#3D63F5', { name: 'Bubble' }),
    T('b2-t', 'Happy to help, anytime 🙂', 1258, 183, 280, { s: 19, f: 'Inter', wt: 600, c: '#FFFFFF' }),
    RR('rate', 1196, 260, 350, 84, 22, '#FFFFFF', { name: 'Card' }),
    STK('stars', 'stars-5', 1214, 282, 160, ['#FFB800']),
    T('rate-t', '4.9 from 300+\nclient reviews', 1392, 274, 150, { s: 16, f: 'Inter', wt: 600, c: '#13235B', lh: 1.25 })] }) });

/* ================= 23. Operations: kanban board ================= */
addB({ id: 'lib-operations-kanban', name: 'Operations lead, kanban', style: 'minimal', cats: ['personal', 'corporate'], brand: '',
  tags: ['operations', 'operations manager', 'coo', 'process', 'kanban', 'board', 'cream', 'cut-out'],
  build: (W, H) => {
    const cols = [['To do', '#F6C445'], ['Doing', '#5B8CFF'], ['Done', '#2FBF71']], out = [];
    cols.forEach((c, i) => {
      const x = 1080 + i * 160;
      out.push(RR('col-' + i, x, 40, 148, 316, 18, '#FFFFFF', { name: 'Column', shadow: { color: 'rgba(0,0,0,.06)', blur: 18, x: 0, y: 6 } }));
      out.push(E('col-dot-' + i, x + 16, 62, 12, 12, c[1], { name: 'Dot' }));
      out.push(T('col-t-' + i, c[0], x + 36, 56, 100, { s: 16, f: 'Inter Tight', wt: 800, c: '#22211D' }));
      [0, 1, 2].slice(0, 3 - (i === 2 ? 0 : i)).forEach((k) => {
        out.push(RR('card-' + i + '-' + k, x + 12, 92 + k * 84, 124, 70, 12, '#F5F3EE', { name: 'Card' }));
        out.push(RR('card-tag-' + i + '-' + k, x + 22, 104 + k * 84, 44, 10, 5, c[1], { name: 'Tag' }));
        out.push(RR('card-l1-' + i + '-' + k, x + 22, 124 + k * 84, 100, 8, 4, '#D9D5CB', { name: 'Line' }));
        out.push(RR('card-l2-' + i + '-' + k, x + 22, 140 + k * 84, 70, 8, 4, '#D9D5CB', { name: 'Line' }));
      });
    });
    return { bg: '#F3EFE6', layers: [
      E('circle', 800, 30, 330, 330, '#E5DCC9', { name: 'Circle' }),
      CUT('photo', P(62), 0, 0, 360, { cx: 965, bottom: H, crop: { y0: 0, y1: 0.75 } }),
      T('kick', 'OPERATIONS LEAD', X0 + 20, 60, 300, { s: 16, f: 'Inter Tight', wt: 800, c: '#B07A12', ls: 0.18 }),
      T('h1', 'I make complex\nteams run simply.', X0 + 18, 88, 330, { s: 40, f: 'Inter Tight', wt: 800, c: '#22211D', lh: 1.08 }),
      T('sub', 'Process, people and planning\nfor fast-growing companies.', X0 + 20, 196, 330, { s: 18, f: 'Inter', wt: 500, c: '#5C574B', lh: 1.4 }),
      CHIPS('tag', ['Scale-ups', 'OKRs'], X0 + 20, 276, { s: 16, bg: '#22211D', c: '#FFFFFF', gap: 8 }).layers].concat(out) };
  } });

/* ================= 24. Student / new grad: yellow, open to work ================= */
addB({ id: 'lib-new-grad-open-to-work', name: 'New grad, open to work', style: 'playful', cats: ['personal', 'education', 'hiring'], brand: '',
  tags: ['student', 'new grad', 'graduate', 'internship', 'open to work', 'job seeker', 'yellow', 'confetti', 'cut-out'],
  build: (W, H) => {
    const conf = [];
    let s = 9; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 26; i++) { const x = rnd() * W, y = rnd() * H, z = 8 + rnd() * 12; conf.push(i % 3 ? R('cf-' + i, x, y, z * 0.5, z * 1.4, ['#2F6BFF', '#FF5A8A', '#1B1B1B'][i % 3], { name: 'Confetti', rot: Math.round(rnd() * 180) }) : E('cf-' + i, x, y, z, z, '#FFFFFF', { name: 'Confetti' })); }
    return { bg: '#FFE45C', layers: conf.concat([
      ARCH('arch', 1150, 30, 330, 420, '#FFFFFF'),
      CUT('photo', P(63), 0, 0, 362, { cx: 1315, bottom: H, crop: { y0: 0, y1: 0.68 } }),
      shape('burst', 'badge', 970, 140, 190, 190, '#2FBF71', { params: { points: 18, innerRatio: 0.84 }, name: 'Badge', rot: -10 }),
      T('badge-t', '#OPEN\nTO WORK', 975, 196, 180, { s: 26, f: 'Anton', c: '#FFFFFF', al: 'center', lh: 1.02, rot: -10 }),
      T('kick', 'Class of 2027 · Computer Science', X0 + 20, 58, 460, { s: 18, f: 'Inter', wt: 700, c: '#1B1B1B' }),
      T('h1', 'New grad,\nbig appetite\nto learn.', X0 + 18, 88, 460, { s: 48, f: 'Bricolage Grotesque', wt: 800, c: '#1B1B1B', lh: 0.98 }),
      CHIPS('tag', ['Internships', 'Junior roles', 'Remote or hybrid'], X0 + 20, 262, { s: 16, bg: '#1B1B1B', c: '#FFE45C', gap: 8, maxW: 470 }).layers]) };
  } });

/* ================= 25. Speaker and coach: plum spotlight ================= */
addB({ id: 'lib-speaker-coach-spotlight', name: 'Speaker and coach, spotlight', style: 'luxury', cats: ['personal', 'education'], brand: '',
  tags: ['keynote speaker', 'coach', 'leadership coach', 'trainer', 'mentor', 'spotlight', 'plum', 'serif', 'cut-out'],
  build: (W, H) => ({ bg: '#1D0F27', layers: [
    E('beam', 1000, -160, 620, 620, rad(['rgba(255,190,140,0.42)', 'rgba(255,190,140,0)']), { name: 'Spotlight' }),
    CUT('photo', P(64), 0, 0, 380, { cx: 1320, bottom: H, crop: { y0: 0, y1: 0.6 } }),
    R('edge', 1080, 0, 160, H, lin(['rgba(29,15,39,1)', 'rgba(29,15,39,0)'], 0), { name: 'Fade' }),
    T('kick', 'KEYNOTES · WORKSHOPS · 1:1 COACHING', X0 + 22, 56, 520, { s: 15, f: 'Inter Tight', wt: 800, c: '#F2B880', ls: 0.2 }),
    T('h1', 'Keynote speaker &', X0 + 20, 84, 640, { s: 50, f: 'Fraunces', wt: 800, c: '#FFFFFF', lh: 1.06 }),
    T('h2', 'leadership coach', X0 + 20, 138, 640, { s: 50, f: 'Fraunces', wt: 400, it: true, c: '#F2B880', lh: 1.06 }),
    STAT('s1', '120+', 'talks on\nfour continents', X0 + 22, 222, { c: '#FFFFFF', s: 42, ls: 15, w: 160 }),
    STAT('s2', '9k', 'leaders\ncoached', X0 + 202, 222, { c: '#FFFFFF', s: 42, ls: 15, w: 160 }),
    CHIP('book', 'Booking 2027 talks', X0 + 400, 236, { s: 17, bg: '#F2B880', c: '#1D0F27', px: 16, py: 8 })] }) });

/* ================= 26. Writer: paper, big serif, swoosh ================= */
addB({ id: 'lib-writer-editorial', name: 'Writer, editorial paper', style: 'serif', cats: ['personal', 'education'], brand: '',
  tags: ['writer', 'author', 'editor', 'copywriter', 'ghostwriter', 'journalist', 'paper', 'serif', 'cut-out'],
  build: (W, H) => ({ bg: '#F4EEE2', layers: [
    IMG('paper', L.S('texture-paper-marble-003'), 0, 0, W, H, { name: 'Paper', op: 0.7 }),
    T('kick', 'WRITER · EDITOR · GHOSTWRITER', X0 + 22, 52, 500, { s: 16, f: 'Space Mono', wt: 700, c: '#7A4E2D', ls: 0.12 }),
    T('h1', 'Words that', X0 + 20, 80, 640, { s: 76, f: 'Instrument Serif', c: '#1E1A16', lh: 1 }),
    T('h2', 'move people.', X0 + 20, 152, 640, { s: 76, f: 'Instrument Serif', it: true, c: '#B4532A', lh: 1 }),
    STK('swoosh', 'underline', X0 + 20, 236, 360, ['#B4532A']),
    T('sub', 'Essays, books and brand stories · 2 bestsellers', X0 + 22, 290, 520, { s: 18, f: 'Inter', wt: 500, c: '#4A4038' }),
    E('circle', 1150, 30, 340, 340, '#E6D7BF', { name: 'Circle' }),
    CUT('photo', P(65), 0, 0, 372, { cx: 1320, bottom: H, crop: { y0: 0, y1: 0.6 } })] }) });

/* ================= 27. Real estate agent: navy, gold, home photo ================= */
addB({ id: 'lib-real-estate-agent', name: 'Real estate agent, home photo', style: 'luxury', cats: ['personal', 'real-estate'], brand: 'Keystone Homes',
  tags: ['real estate agent', 'realtor', 'property', 'homes', 'broker', 'navy', 'gold', 'house', 'cut-out'],
  build: (W, H) => ({ bg: '#0F2238', layers: [
    IMG('home', L.S('real-estate-101'), 1040, 0, 544, H, { name: 'Home photo' }),
    R('fade', 980, 0, 240, H, lin(['rgba(15,34,56,1)', 'rgba(15,34,56,0)'], 0), { name: 'Fade' }),
    E('ring', 840, 46, 300, 300, '#C9A45C', { name: 'Circle' }),
    CUT('photo', P(56), 0, 0, 360, { cx: 990, bottom: H, crop: { y0: 0, y1: 0.62 } }),
    T('kick', 'KEYSTONE HOMES · LICENSED AGENT', X0 + 22, 56, 360, { s: 15, f: 'Inter Tight', wt: 800, c: '#C9A45C', ls: 0.16 }),
    T('h1', 'Helping families\nfind homes\nthey love.', X0 + 20, 86, 340, { s: 42, f: 'Fraunces', wt: 700, c: '#FFFFFF', lh: 1.05 }),
    T('phone', '555 0142 · keystonehomes.com', X0 + 22, 300, 360, { s: 17, f: 'Inter', wt: 600, c: '#C9D4E2' }),
    CHIPS('tag', ['Buying', 'Selling', 'Valuations'], 1180, 316, { s: 16, bg: 'rgba(15,34,56,0.82)', c: '#FFFFFF', gap: 8 }).layers] }) });

/* ================= 28. Architect: blueprint ================= */
addB({ id: 'lib-architect-blueprint', name: 'Architect, blueprint', style: 'swiss', cats: ['personal', 'real-estate'], brand: 'Studio Linea',
  tags: ['architect', 'architecture', 'interior architect', 'blueprint', 'drawing', 'blue', 'grid', 'no photo'],
  build: (W, H) => {
    const g = [];
    for (let i = 0; i < 40; i++) g.push(VLINE('gv-' + i, i * 40, 0, H, 'rgba(255,255,255,0.08)', 1));
    for (let j = 0; j < 10; j++) g.push(LINE('gh-' + j, 0, j * 40, W, 'rgba(255,255,255,0.08)', 1));
    return { bg: '#1C3F8E', layers: g.concat([
      SVG('drawing', 'House drawing', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 300" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"><path d="M20 290H500M60 290V150L200 60 340 150V290M340 190H480V290M200 60 240 34 380 124 340 150"/><path d="M110 290V210H170V290M240 180H300V230H240ZM380 220H440V260H380Z"/><path d="M20 20H120M20 14V26M120 14V26" stroke-width="1.5" opacity=".7"/><path d="M490 40V140M484 40H496M484 140H496" stroke-width="1.5" opacity=".7"/><circle cx="270" cy="205" r="3" fill="#fff"/></svg>', 1000, 40, 520, 300, { op: 0.92 }),
      T('kick', 'PRINCIPAL ARCHITECT · STUDIO LINEA', X0 + 22, 56, 500, { s: 15, f: 'Space Mono', wt: 700, c: '#BFD3FF', ls: 0.1 }),
      T('h1', 'Designing spaces', X0 + 20, 92, 520, { s: 56, f: 'Cormorant Garamond', wt: 600, c: '#FFFFFF', lh: 1 }),
      T('h2', 'that feel like home.', X0 + 20, 150, 520, { s: 56, f: 'Cormorant Garamond', wt: 600, it: true, c: '#BFD3FF', lh: 1 }),
      T('sub', 'Residential · adaptive reuse · passive house', X0 + 22, 240, 500, { s: 18, f: 'Inter', wt: 500, c: '#DCE6FF' }),
      T('scale', 'SCALE 1:100   ·   SHEET A-01', 1000, 352, 520, { s: 13, f: 'Space Mono', wt: 700, c: '#BFD3FF', al: 'right', ls: 0.12, name: 'Note' })]) };
  } });

/* ================= 29. Lawyer: navy and gold, serif ================= */
addB({ id: 'lib-lawyer-navy-gold', name: 'Lawyer, navy and gold', style: 'luxury', cats: ['personal', 'corporate'], brand: 'Hale & Morrow',
  tags: ['lawyer', 'attorney', 'solicitor', 'legal', 'law firm', 'partner', 'navy', 'gold', 'serif', 'cut-out'],
  build: (W, H) => ({ bg: '#0E1A2B', layers: [
    FRAME('frame', 22, 22, W - 44, H - 44, '#B8975A', 1.5),
    E('circle', 1150, 40, 340, 340, '#1B2C46', { name: 'Circle', stroke: { width: 2, color: '#B8975A' } }),
    CUT('photo', P(52), 0, 0, 372, { cx: 1320, bottom: H - 1, crop: { y0: 0, y1: 0.55 }, adjust: { saturation: -100, contrast: 12 } }),
    ICON('scale', 'lucide:scale', X0 + 22, 50, 34, '#B8975A', { sw: 1.6 }),
    T('kick', 'PARTNER · HALE & MORROW LLP', X0 + 70, 56, 420, { s: 15, f: 'Inter Tight', wt: 800, c: '#B8975A', ls: 0.18 }),
    T('h1', 'Corporate &\ncommercial law', X0 + 20, 100, 560, { s: 48, f: 'Playfair Display', wt: 600, c: '#FFFFFF', lh: 1.08 }),
    T('h2', 'Clear advice. Strong outcomes.', X0 + 22, 222, 560, { s: 26, f: 'Playfair Display', wt: 400, it: true, c: '#D9C08E' }),
    T('areas', 'M&A  ·  Contracts  ·  Disputes  ·  Start-ups', X0 + 22, 290, 560, { s: 17, f: 'Inter', wt: 600, c: '#9FB0C8', ls: 0.04 })] }) });

/* ================= 30. Doctor: clinic white and teal ================= */
addB({ id: 'lib-doctor-clinic', name: 'Doctor, clinic teal', style: 'corporate', cats: ['personal', 'wellness'], brand: '',
  tags: ['doctor', 'physician', 'gp', 'medical', 'clinic', 'health', 'healthcare', 'teal', 'cut-out'],
  build: (W, H) => ({ bg: '#FFFFFF', layers: [
    R('block', 1110, 0, 474, H, '#11A39A', { name: 'Block' }),
    shape('plus', 'cross', 1430, 40, 90, 90, 'rgba(255,255,255,0.22)', { name: 'Cross' }),
    ARCH('arch', 1150, 50, 320, 400, '#0C8078'),
    CUT('photo', P(53), 0, 0, 350, { cx: 1310, bottom: H, crop: { y0: 0, y1: 0.6 } }),
    T('h1', 'Dr. Rohan Raman', X0 + 20, 64, 600, { s: 52, f: 'Inter Tight', wt: 800, c: '#0F2A3A', lh: 1 }),
    T('sub', 'Family physician · 12 years in practice', X0 + 22, 132, 600, { s: 22, f: 'Inter', wt: 500, c: '#4E6470' }),
    ICHIPS('care', [['lucide:heart-pulse', 'Preventive care'], ['lucide:stethoscope', 'Check-ups'], ['lucide:video', 'Video visits']], X0 + 20, 200, { s: 17, h: 46, bg: '#E8F6F5', c: '#0F2A3A', ic: '#11A39A' }).layers,
    T('book', 'Book at harbourclinic.health', X0 + 22, 290, 600, { s: 18, f: 'Inter', wt: 700, c: '#11A39A' })] }) });

/* ================= 31. Graphic designer: swatches ================= */
addB({ id: 'lib-graphic-designer-swatches', name: 'Graphic designer, colour swatches', style: 'playful', cats: ['personal'], brand: '',
  tags: ['graphic designer', 'brand designer', 'illustrator', 'art director', 'colour', 'swatches', 'creative', 'cut-out'],
  build: (W, H) => {
    const sw = [['#FF5A5F', 'CORAL 0217', -12], ['#FFC93C', 'SUN 1102', 4], ['#3D5AFE', 'COBALT 0410', 14]], out = [];
    sw.forEach((s, i) => { const x = 1236 + i * 100, y = 60 + (i % 2) * 30;
      out.push(RR('sw-' + i, x, y, 140, 206, 10, '#FFFFFF', { name: 'Swatch card', rot: s[2], shadow: { color: 'rgba(0,0,0,.14)', blur: 24, x: 0, y: 10 } }));
      out.push(RR('sw-c-' + i, x + 11, y + 11, 118, 140, 6, s[0], { name: 'Swatch', rot: s[2] }));
      out.push(T('sw-t-' + i, s[1], x + 13, y + 160, 118, { s: 13, f: 'Inter Tight', wt: 800, c: '#1A1A1A', rot: s[2], name: 'Swatch name' })); });
    return { bg: '#FFF7EC', layers: [
      shape('blob', 'blob', 850, 20, 340, 360, '#FFD9E1', { name: 'Blob', rot: -10 }),
      CUT('photo', P(58), 0, 0, 356, { cx: 1020, bottom: H, crop: { y0: 0, y1: 0.62 } }),
      T('h1', 'Graphic\ndesigner', X0 + 18, 52, 300, { s: 44, f: 'Syne', wt: 800, c: '#1A1A1A', lh: 1.0 }),
      T('h2', 'who is serious\nabout colour.', X0 + 18, 150, 300, { s: 40, f: 'Instrument Serif', it: true, c: '#E4405F', lh: 1.04 }),
      CHIPS('tag', ['Branding', 'Packaging', 'Illustration'], X0 + 20, 250, { s: 16, bg: '#1A1A1A', c: '#FFFFFF', gap: 8, maxW: 300 }).layers].concat(out) };
  } });

/* ================= 32. Video editor: timeline ================= */
addB({ id: 'lib-video-editor-timeline', name: 'Video editor, timeline', style: 'tech', cats: ['personal', 'tech'], brand: '',
  tags: ['video editor', 'editor', 'motion designer', 'filmmaker', 'youtube editor', 'timeline', 'dark', 'purple', 'cut-out'],
  build: (W, H) => {
    const tr = [], rows = [[['#7C5CFF', 0, 180], ['#7C5CFF', 190, 120], ['#B49CFF', 320, 160]], [['#FF8A3D', 40, 230], ['#FF8A3D', 280, 200]], [['#2FD3A7', 0, 120], ['#2FD3A7', 130, 260], ['#2FD3A7', 400, 80]]];
    rows.forEach((row, j) => row.forEach((c, i) => tr.push(RR('clip-' + j + '-' + i, 1040 + c[1], 222 + j * 46, c[2], 36, 8, c[0], { name: 'Clip', op: 0.92 }))));
    return { bg: '#121214', layers: [
      E('glow', 520, -120, 600, 600, rad(['rgba(124,92,255,0.35)', 'rgba(124,92,255,0)']), { name: 'Light' }),
      T('h1', 'Video editor', X0 + 20, 64, 560, { s: 60, f: 'Unbounded', wt: 800, c: '#FFFFFF', lh: 1 }),
      T('h2', 'Cuts that keep people watching.', X0 + 22, 146, 560, { s: 24, f: 'Inter', wt: 500, c: '#B9B4CC' }),
      ICHIPS('k', [['lucide:clapperboard', 'Long-form'], ['lucide:smartphone', 'Shorts & reels']], X0 + 20, 210, { s: 16, h: 42, bg: '#232329', c: '#FFFFFF', ic: '#B49CFF' }).layers,
      T('stat', '300M+ views edited', X0 + 22, 290, 400, { s: 18, f: 'Inter', wt: 700, c: '#B49CFF' }),
      RR('panel', 1020, 40, 530, 322, 18, '#1C1C21', { name: 'Panel', stroke: { width: 1.5, color: '#2C2C33' } }),
      CUT('photo', P(69), 0, 0, 180, { cx: 1180, bottom: 206, crop: { y0: 0, y1: 0.52 } }),
      T('tc', '00:04:12:08', 1380, 60, 150, { s: 16, f: 'JetBrains Mono', wt: 500, c: '#FFFFFF', al: 'right', name: 'Timecode' }),
      ICON('play', 'lucide:play', 1490, 150, 30, '#FFFFFF', { sw: 2.4 }),
      R('head', 1272, 212, 3, 150, '#FF3B5C', { name: 'Playhead' }), E('head-dot', 1265, 204, 17, 17, '#FF3B5C', { name: 'Playhead' })].concat(tr) };
  } });

/* ================= 33. Founder: black, lime marker ================= */
addB({ id: 'lib-founder-bold', name: 'Founder, bold black', style: 'brutalist', cats: ['personal', 'finance', 'tech'], brand: 'Ledgerline',
  tags: ['founder', 'ceo', 'co-founder', 'startup', 'entrepreneur', 'black', 'lime', 'marker', 'cut-out'],
  build: (W, H) => {
    const hl = T('h2', 'small business banking.', X0 + 20, 126, 700, { s: 50, f: 'Inter Tight', wt: 900, c: '#0B0B0B', lh: 1.1 });
    hl.background = { color: '#C8F94A', radius: 4, padding: 10, padY: 2, shape: 'line' };
    return { bg: '#0B0B0B', layers: [
      E('c', 1120, 20, 420, 420, '#1A1A1A', { name: 'Circle' }),
      CUT('photo', P(49), 0, 0, 380, { cx: 1300, bottom: H, crop: { y0: 0, y1: 0.55 } }),
      T('kick', 'FOUNDER & CEO, LEDGERLINE', X0 + 22, 46, 500, { s: 16, f: 'Inter Tight', wt: 800, c: '#C8F94A', ls: 0.18 }),
      T('h1', 'Building the future of', X0 + 20, 72, 700, { s: 50, f: 'Inter Tight', wt: 900, c: '#FFFFFF', lh: 1.1 }),
      hl,
      STAT('s1', '$12M', 'raised', X0 + 22, 232, { c: '#FFFFFF', s: 40, ls: 16, w: 160 }),
      STAT('s2', '40', 'people', X0 + 192, 232, { c: '#FFFFFF', s: 40, ls: 16, w: 160 }),
      STAT('s3', '9k', 'customers', X0 + 322, 232, { c: '#FFFFFF', s: 40, ls: 16, w: 160 }),
      CHIP('hiring', 'We’re hiring ↗', 1040, 316, { s: 17, bg: '#C8F94A', c: '#0B0B0B', px: 16, py: 8 })] };
  } });

/* ================= 34. Product manager: violet gradient, roadmap ================= */
addB({ id: 'lib-product-manager-roadmap', name: 'Product manager, roadmap', style: 'tech', cats: ['personal', 'tech', 'corporate'], brand: '',
  tags: ['product manager', 'product owner', 'roadmap', 'strategy', 'saas', 'gradient', 'violet', 'cut-out'],
  build: (W, H) => {
    const ms = [['Q1', 'Discover'], ['Q2', 'Beta'], ['Q3', 'Launch'], ['Q4', 'Scale']], out = [];
    out.push(LINE('track', 1120, 300, 410, 'rgba(255,255,255,0.45)', 3));
    ms.forEach((m, i) => { const x = 1130 + i * 132;
      out.push(E('ms-' + i, x - 12, 288, 26, 26, i === 2 ? '#FFD84D' : '#FFFFFF', { name: 'Milestone' }));
      out.push(T('ms-q-' + i, m[0], x - 40, 248, 80, { s: 16, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'center' }));
      out.push(T('ms-l-' + i, m[1], x - 60, 324, 120, { s: 16, f: 'Inter', wt: 500, c: '#EADFFF', al: 'center' })); });
    return { bg: RICHBG_PM(), layers: [
      CUT('photo', P(42), 0, 0, 340, { cx: 915, bottom: H, crop: { y0: 0, y1: 0.55 } }),
      T('kick', 'SENIOR PRODUCT MANAGER', X0 + 22, 58, 360, { s: 16, f: 'Inter Tight', wt: 800, c: '#FFD84D', ls: 0.18 }),
      T('h1', 'Shipping things\npeople love.', X0 + 20, 86, 330, { s: 40, f: 'Plus Jakarta Sans', wt: 800, c: '#FFFFFF', lh: 1.06 }),
      T('sub', 'B2B SaaS · 0 to 1 and scale', X0 + 22, 194, 300, { s: 19, f: 'Inter', wt: 500, c: '#EADFFF' }),
      RR('card', 1110, 48, 430, 168, 22, 'rgba(255,255,255,0.14)', { name: 'Card', stroke: { width: 1.5, color: 'rgba(255,255,255,0.3)' } }),
      T('card-t', 'Now building', 1136, 70, 300, { s: 16, f: 'Inter', wt: 600, c: '#EADFFF' }),
      T('card-h', 'Payments for\nindependent clinics', 1136, 96, 390, { s: 30, f: 'Plus Jakarta Sans', wt: 800, c: '#FFFFFF', lh: 1.1 })].concat(out) };
  } });
function RICHBG_PM() { return { type: 'gradient', kind: 'linear', colors: ['#3A1C9C', '#7B2FF7', '#F15BB5'], angle: 0, spec: B.RICH('mesh', ['#2A137A', '#6A2BEA', '#B14CF0', '#F15BB5'], { seed: 12, soft: 0.8, grain: 0.05 }).gradient }; }

/* A one-line word sized to fill a width (Anton, tight). */
function C_BIG(id, text, x, y, w, color) {
  const s = w / Math.max(0.1, require('./_campaign-lib').em('Anton', 400, text, 0)) * 0.98;
  return T(id, text, x, y, w, { s, f: 'Anton', wt: 400, c: color, lh: 1, al: 'center', name: 'Name' });
}
