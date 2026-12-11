// One picture per tool and feature card (hub listings, the every-tool page, search, "More in").
// Each card is a real stock photo or texture from the app's own library with a small drawing of what that tool does,
// rendered in a browser at 2x and saved as assets/photos/pages/card/<id>.webp (960 x 600, shown at 480 x 300).
// No two cards share a photo. node scripts/gen-media/card-pics.js [id ...]
// Needs the worktree served on 8766: node scripts/serve.js 8766
const { chromium } = require(require.resolve('playwright', { paths: [__dirname + '/../../tests/lib', __dirname + '/../..'] }));
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const BASE = process.env.CARD_BASE || 'http://127.0.0.1:8766/';
const OUT = path.join(ROOT, 'assets/photos/pages/card');
const TMP = path.join(ROOT, '.benchtmp/card');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

const S = (id) => { const cat = id.replace(/-\d+$/, ''); return 'assets/photos/stock/' + cat + '/' + id + '.webp'; };
const L = (f) => 'assets/photos/landing/' + f;
const H = 'assets/img/home/';
const ICON = {
  lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="10" rx="2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  wand: '<path d="M4 20L16 8M14 4v3M18 6h3M19 10v2M10 3h2"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  zip: '<path d="M6 3h9l4 4v14H6z"/><path d="M11 3v2M11 7v2M11 11v2"/><rect x="9.5" y="14" width="3" height="4" rx="1"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
};
const ic = (n, cls) => `<svg class="${cls || 'ic'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ''}</svg>`;
const img = (src, cls, style) => `<img class="${cls || ''}" src="${BASE}${src}" style="${style || ''}">`;
const slider = (l, v, p) => `<div class="sl"><span>${l}</span><b>${v}</b><i style="--p:${p}%"></i></div>`;
/* A QR-like code: three finder squares and a fixed pseudo-random fill. */
function qr() {
  let s = 7, cells = '';
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const fin = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) if (!fin(x, y) && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  const f = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#111"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#111"/>`;
  return `<svg class="qrc" viewBox="-1 -1 23 23" shape-rendering="crispEdges"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/><g fill="#111">${cells}</g>${f(0, 0)}${f(14, 0)}${f(0, 14)}<rect x="8.5" y="8.5" width="4" height="4" rx="1" fill="#C86B4A" stroke="#fff" stroke-width=".6"/></svg>`;
}
const lines = (n, w) => Array.from({ length: n }, (_, i) => `<i class="ln" style="width:${(w && w[i % w.length]) || [92, 78, 86, 64, 88, 70][i % 6]}%"></i>`).join('');

/* A paper page: a heading and lines, plus one detail that says what the tool does. */
function page(o) {
  return `<div class="pg ${o.cls || ''}" style="${o.style || ''}">${o.head === false ? '' : `<b class="pg-h">${o.title || ''}</b>`}${o.pre || ''}${lines(o.n == null ? 13 : o.n >= 5 ? 13 : o.n, o.w)}${o.post || ''}${/\bbill\b/.test(o.cls || '') ? '<i class="gapl"></i>' + lines(5, [60, 84, 72, 50, 66]) : ''}</div>`;
}
const table = (rows, cls) => `<div class="tb ${cls || ''}">${rows.map((r) => `<div class="tr">${r.map((c) => `<span>${c}</span>`).join('')}</div>`).join('')}</div>`;

/* ---------- Scenes ---------- */
const SC = {
  // Photo with a glass panel of sliders; the photo can carry a filter so the change shows.
  adjust: (o) => `${img(o.p, 'bg', o.f ? `filter:${o.f}` : '')}<div class="glass panel r">${o.t ? `<p class="ph">${o.t}</p>` : ''}${o.s.map((s) => slider(...s)).join('')}</div>`,
  // Before and after: the left part is the plain photo, the right part the result.
  split: (o) => `${img(o.p, 'bg', `filter:${o.a || 'none'}`)}<div class="after" style="clip-path:inset(0 0 0 ${o.at || 48}%)">${img(o.p, 'bg', `filter:${o.b || 'none'}`)}</div><span class="handle" style="left:${o.at || 48}%"><i></i></span><span class="tag l">${o.l || 'Before'}</span><span class="tag r">${o.r || 'After'}</span>${o.extra || ''}`,
  // A cut-out lifted off its photo onto a colour, with the checkerboard showing what was removed.
  /* Photo to art (docs/ART.md): the photo on the left, the same photo drawn by the real engine (le-art.js) on the right. */
  art: (o) => `${img(o.p, 'bg', `object-position:${o.pos || '50% 50%'}`)}<div class="after" style="clip-path:inset(0 0 0 ${o.at || 46}%)"><canvas class="bg" style="object-position:${o.pos || '50% 50%'}" data-wait></canvas></div><span class="handle" style="left:${o.at || 46}%"><i></i></span><span class="tag l">Photo</span><span class="tag r">${o.r}</span><script src="${BASE}assets/js/le-art.js"></script><script>(function(){var im=new Image();im.onload=function(){LE.art.open(im).then(function(s){return s.preview(${JSON.stringify(o.o)},{size:960});}).then(function(d){var c=document.querySelector('canvas');c.width=d.width;c.height=d.height;c.getContext('2d').putImageData(d,0,0);c.removeAttribute('data-wait');});};im.src=${JSON.stringify(BASE + o.p)};})();</script>`,
  cutout: (o) => `<div class="bg" style="background:${o.bg}"></div><div class="checker" style="clip-path:inset(0 ${100 - (o.at || 42)}% 0 0)"></div>${img(o.c, 'cut', o.cs || '')}<span class="handle" style="left:${o.at || 42}%"><i></i></span>${o.extra || ''}`,
  text: (o) => `${img(o.p, 'bg', o.f ? `filter:${o.f}` : '')}<div class="shade"></div><div class="ttl" style="${o.ts || ''}"><span class="${o.serif === false ? 'sans' : 'serif'}">${o.t}</span>${o.sub ? `<small>${o.sub}</small>` : ''}</div>${o.chips ? `<div class="chips">${o.chips.map((c, i) => `<span class="${i === 0 ? 'on' : ''}" style="font-family:${c[1]}">${c[0]}</span>`).join('')}</div>` : ''}`,
  sizes: (o) => `<div class="bg" style="background:${o.bg}"></div><div class="sizes">${o.r.map((r) => `<figure style="aspect-ratio:${r[0]};--h:${r[3] || 100}%">${img(o.p, '', `object-position:${r[2] || '50% 40%'}`)}<figcaption>${r[1]}</figcaption></figure>`).join('')}</div>${o.extra || ''}`,
  grid: (o) => `<div class="bg" style="background:${o.bg}"></div><div class="grid g${o.ps.length}" style="${o.gs || ''}">${o.ps.map((p) => `<span>${img(p)}</span>`).join('')}</div>${o.extra || ''}`,
  photo: (o) => `${img(o.p, 'bg', o.f ? `filter:${o.f}` : '')}${o.extra || ''}`,
  paper: (o) => `${o.p ? img(o.p, 'bg', o.f ? `filter:${o.f}` : '') : `<div class="bg" style="background:${o.bg}"></div>`}${o.extra || ''}`,
};

/* ---------- Every card. p = a photo from assets/photos/stock (never repeated), the rest is the drawing. ---------- */
const PDFBG = (n) => L(['gg-pdf.webp', 'gg-text.webp', 'gg-violet.webp', 'gg-aurora.webp', 'gg-fluted.webp', 'gg-dev.webp', 'gg-studios.webp', 'gg-image.webp'][n % 8]);
const SPECS = {
  // ---- Design Studio ----
  'photo-editor': { k: 'adjust', p: S('travel-landscape-004'), f: 'saturate(1.25) contrast(1.06)', t: 'Adjust', s: [['Light', '+18', 62], ['Warmth', '+12', 58], ['Contrast', '+9', 55]] },
  'photo-backgrounds': { k: 'photo', p: S('nature-botanical-024'), f: 'blur(5px) brightness(.85)', extra: `<div class="card-t"><span class="serif">Sunday</span><em class="serif">market</em><small>9 am · the old square</small></div><div class="glass panel r sm">${slider('Blur', '40', 40)}${slider('Dim', '28', 28)}</div>` },
  'text-on-photos': { k: 'text', p: S('travel-landscape-009'), t: 'Long light,<br><em>good friends.</em>', chips: [['Instrument Serif', 'Instrument Serif'], ['Jakarta', 'Jakarta']] },
  'collage-maker': { k: 'grid', bg: '#F3EEE6', ps: [S('people-photo-20'), S('travel-landscape-002'), S('food-037'), S('pets-004')] },
  'social-sizes': { k: 'sizes', p: S('fashion-015'), bg: 'linear-gradient(135deg,#FFE7D6,#FBD3E9)', r: [['1/1', '1080 × 1080', 0, 58], ['4/5', '1080 × 1350', 0, 74], ['9/16', '1080 × 1920', 0, 100]] },
  'background-remover': { k: 'cutout', c: H + 'people-08-cut.webp', bg: 'linear-gradient(135deg,#FFD9C2,#FFB38A)', at: 40, extra: `<span class="pill tl">${ic('wand')}Remove background</span>` },
  'font-library': { k: 'paper', bg: 'linear-gradient(135deg,#1F2340,#3A2E6B)', extra: `<div class="fonts"><span style="font-family:'Instrument Serif'">Aa</span><span style="font-family:Jakarta;font-weight:800">Aa</span><span style="font-family:Georgia;font-style:italic">Aa</span><span style="font-family:'Courier New'">Aa</span><span style="font-family:Impact">Aa</span><span style="font-family:'Segoe Script',cursive">Aa</span></div><span class="pill bl dark">257 families · 20 originals</span>` },
  'brand-kit': { k: 'photo', p: S('product-beauty-028'), extra: `<div class="glass brand"><p class="ph">Brand kit</p><div class="sw"><i style="background:#1C1B1A"></i><i style="background:#C86B4A"></i><i style="background:#F2E8DA"></i><i style="background:#7C8F6A"></i></div><div class="aa"><span class="serif">Aa</span><span>Aa</span></div><div class="logo"><b>MOSS</b><small>& CO</small></div></div>` },
  'batch-edit': { k: 'grid', bg: 'linear-gradient(135deg,#EDE6FF,#D8F0FF)', ps: [S('wedding-203'), S('wedding-205'), S('wedding-212'), S('wedding-209'), S('wedding-204'), S('wedding-213')], gs: 'filter:sepia(.25) saturate(1.2) contrast(1.05)', extra: `<span class="pill bl">${ic('bolt')}One look → 6 photos</span>` },
  'thumbnail-maker': { k: 'photo', p: S('people-photo-14'), extra: `<div class="yt"><b>WE TRIED<br>EVERYTHING</b></div>` },
  'quick-makers': { k: 'paper', bg: 'linear-gradient(135deg,#FFF1E0,#FFE0EC)', extra: `<div class="form glass"><p class="ph">Quote card</p><label>Quote<i>Be where your feet are.</i></label><label>Name<i>Maya R.</i></label></div><span class="arrow">${ic('arrow')}</span>${img('assets/img/makers/quote.webp', 'mk')}` },
  'export-every-size': { k: 'sizes', p: S('drinks-coffee-004'), bg: 'linear-gradient(135deg,#DDF3EA,#CFE6FF)', r: [['16/9', 'YouTube', 0, 38], ['1/1', 'Post', 0, 54], ['9/16', 'Story', 0, 96]], extra: `<span class="pill br">${ic('zip')}sizes.zip</span>` },
  'template-gallery': { k: 'grid', bg: 'linear-gradient(135deg,#FBE6D4,#F6D6E4)', ps: ['assets/img/makers/flyer.webp', 'assets/img/makers/menu.webp', 'assets/img/makers/movieposter.webp', 'assets/img/makers/zine.webp'], gs: '--fit:contain' },
  'invitation-maker': { k: 'photo', p: S('events-celebration-027'), f: 'brightness(.8)', extra: `<div class="inv"><small>You are invited</small><span class="serif">Nora turns 30</span><i></i><small>Saturday · 7 pm · The Glasshouse</small></div>` },
  'wedding-invitations': { k: 'photo', p: S('wedding-206'), extra: `<div class="inv wed"><small>Together with their families</small><span class="serif">Asha &amp; Daniel</span><i></i><small>12 · 04 · 2027 · Udaipur</small></div>` },
  'birthday-invitations': { k: 'photo', p: S('events-celebration-006'), extra: `<div class="inv bday"><b>Leo is 5!</b><small>Come play · Sunday 3 pm</small></div>` },
  'photo-to-sketch': { k: 'art', p: S('portrait-lifestyle-010'), o: { style: 'pencil' }, r: 'Pencil sketch', at: 18, pos: '50% 12%' },
  'photo-to-painting': { k: 'art', p: S('people-photo-09'), o: { style: 'oil' }, r: 'Oil painting', at: 30 },
  'photo-to-cartoon': { k: 'art', p: S('pets-003'), o: { style: 'cartoon' }, r: 'Cartoon', at: 30 },
  'upscale-image': { k: 'split', p: S('pets-006'), a: 'blur(2.2px) contrast(.9)', b: 'contrast(1.06) saturate(1.1)', l: 'Original', r: '4× AI', at: 50 },
  'photo-enhancer': { k: 'split', p: S('people-photo-25'), a: 'blur(2px) brightness(.62) saturate(.55) contrast(.9)', b: 'contrast(1.05) saturate(1.08)', l: 'Before', r: 'Enhanced', at: 50 },
  'object-remover': { k: 'photo', p: S('travel-landscape-035'), extra: '<svg class="warp" viewBox="0 0 480 300" style="opacity:1"><rect x="212" y="118" width="50" height="104" rx="25" fill="rgba(26,115,232,.5)" stroke="#fff" stroke-width="2" stroke-dasharray="5 5"/></svg><span class="pill tl">' + ic('wand') + 'Remove objects</span>' },
  expert: { k: 'adjust', p: S('portrait-lifestyle-030'), f: 'contrast(1.1) saturate(1.15)', t: 'Develop', s: [['Curves', 'S', 64], ['Shadows', '−14', 38], ['Teal / orange', '62', 62]] },
  'colour-grading': { k: 'photo', p: S('travel-landscape-020'), f: 'saturate(1.4) hue-rotate(-12deg) contrast(1.1)', extra: `<div class="glass wheels"><p class="ph">Colour wheels</p><div><span><i style="--x:30%;--y:62%"></i></span><span><i style="--x:52%;--y:48%"></i></span><span><i style="--x:66%;--y:34%"></i></span></div><small><b>Shadows</b><b>Mid</b><b>Highlights</b></small></div>` },
  'creative-effects': { k: 'photo', p: S('people-photo-10'), f: 'sepia(.35) saturate(1.3) contrast(1.05)', extra: '<div class="leak"></div><div class="grain"></div><div class="film"></div><span class="pill bl dark">Film · grain · light leak</span>' },
  'portrait-retouching': { k: 'split', p: S('portrait-business-037'), a: 'contrast(1.12) saturate(.95)', b: 'contrast(.98) saturate(1.05) brightness(1.04) blur(.3px)', l: 'Before', r: 'Retouched', at: 52, extra: '<span class="brush" style="left:66%;top:38%"></span>' },
  'raw-develop': { k: 'photo', p: S('travel-landscape-001'), f: 'contrast(1.08) saturate(1.2)', extra: `<span class="pill tl dark">RAW · CR3</span><div class="glass histo"><svg viewBox="0 0 120 40" preserveAspectRatio="none"><path d="M0 40 C10 38 14 20 24 22 S40 6 52 14 S70 30 82 18 S100 4 120 30 V40Z" fill="rgba(90,110,255,.45)"/><path d="M0 40 C12 36 20 26 30 28 S48 12 60 20 S80 34 92 24 S108 12 120 36 V40Z" fill="rgba(255,120,90,.45)"/></svg>${slider('Exposure', '+0.4', 58)}</div>` },
  'hdr-merge': { k: 'paper', bg: 'linear-gradient(135deg,#0F1830,#273C6E)', extra: `<div class="stack3">${img(S('real-estate-101'), '', 'filter:brightness(.45)')}${img(S('real-estate-101'), '', 'filter:brightness(1.6) contrast(.8)')}${img(S('real-estate-101'), '', 'filter:brightness(1)')}</div><span class="arrow lt">${ic('arrow')}</span><div class="hdr-out">${img(S('real-estate-101'), '', 'filter:contrast(1.15) saturate(1.3) brightness(1.08)')}<b>HDR</b></div>` },
  'product-shadows': { k: 'paper', bg: 'linear-gradient(160deg,#F6E3CF,#E9C9A8)', extra: `${img(S('product-beauty-001'), 'prod')}<span class="pshadow"></span><span class="pill tl">Soft shadow · 42%</span>` },
  'carousel-maker': { k: 'paper', bg: 'linear-gradient(135deg,#E6F0FF,#F5E6FF)', extra: `<div class="caro">${[0, 1, 2].map((i) => `<span>${img(S('travel-landscape-010'), '', `object-position:${i * 50}% 50%;width:300%;margin-left:-${i * 100}%`)}</span>`).join('')}</div><div class="dots"><i class="on"></i><i></i><i></i></div>` },
  'process-replay': { k: 'photo', p: S('food-024'), extra: `<span class="play">${ic('play')}</span><div class="glass tl-bar"><i style="--p:62%"></i><small>0:09 / 0:15</small></div>` },
  'template-links': { k: 'paper', bg: 'linear-gradient(135deg,#E8F7F0,#DDEBFF)', extra: `${img('assets/img/makers/linkcard.webp', 'mk l')}<div class="glass linkbox">${ic('link')}<span>justedit.io/t#k=Rk9…</span><b>Copy</b></div><span class="pill br">Photos stay home</span>` },
  'embed-design': { k: 'paper', bg: 'linear-gradient(135deg,#F4F1EA,#E5ECF6)', extra: `<div class="browser"><div class="bar"><i></i><i></i><i></i><span>yourblog.com/post</span></div><div class="bd">${lines(2, [70, 50])}<div class="emb">${img('assets/img/makers/review.webp')}<b>Edit in JustEdit</b></div>${lines(2, [80, 60])}</div></div>` },
  'open-design-format': { k: 'paper', bg: 'linear-gradient(135deg,#101828,#1F2A44)', extra: `<pre class="code">{ <em>"page"</em>: { <em>"w"</em>: 1080, <em>"h"</em>: 1350 },\n  <em>"layers"</em>: [\n    { <em>"type"</em>: <s>"text"</s>,\n      <em>"text"</em>: <s>"Hello"</s> } ] }</pre>${img('assets/img/makers/quote.webp', 'mk r')}<span class="pill bl dark">.jedesign.json</span>` },
  meme: { k: 'photo', p: S('pets-003'), extra: '<b class="meme t">WHEN THE PDF</b><b class="meme b">IS UNDER 100 KB</b>' },
  frames: { k: 'paper', bg: 'linear-gradient(135deg,#F7D9C4,#E8B4A0)', extra: `<div class="framed">${img(S('nature-botanical-005'))}</div><div class="glass panel r sm">${slider('Border', '24', 48)}${slider('Corners', '18', 36)}</div>` },
  upscale: { k: 'split', p: S('nature-botanical-001'), a: 'blur(2.5px)', b: 'contrast(1.12) saturate(1.1)', l: '1×', r: 'Sharpened 2×', at: 46 },
  compare: { k: 'paper', bg: '#F1EEE8', extra: `<div class="bna"><figure>${img(S('real-estate-009'), '', 'filter:brightness(.78) saturate(.7) contrast(.9)')}<figcaption>Before</figcaption></figure><figure>${img(S('real-estate-009'), '', 'filter:brightness(1.08) saturate(1.15)')}<figcaption>After</figcaption></figure></div>` },
  'redact-photo': { k: 'photo', p: S('portrait-business-013'), extra: '<span class="pix" style="left:28%;top:14%;width:18%;height:30%"></span><span class="pix" style="left:56%;top:12%;width:17%;height:30%"></span><span class="pill bl dark">2 faces blurred</span>' },
  metadata: { k: 'photo', p: S('travel-landscape-034'), extra: `<div class="glass meta"><p class="ph">Hidden in this photo</p><div><span>Date taken</span><em>Found</em></div><div><span>Phone model</span><em>Found</em></div><div><span>GPS location</span><em>Found</em></div><b>Drop camera data</b></div>` },
  liquify: { k: 'photo', p: S('fashion-002'), extra: '<svg class="warp" viewBox="0 0 480 300"><g fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1"><path d="M0 60 Q240 20 480 60M0 110 Q240 60 480 110M0 160 Q250 110 480 160M0 210 Q240 170 480 210M0 260 Q240 230 480 260"/><path d="M80 0 Q60 150 80 300M160 0 Q130 150 160 300M240 0 Q250 150 240 300M320 0 Q350 150 320 300M400 0 Q420 150 400 300"/></g><circle cx="250" cy="120" r="42" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/></svg><span class="pill bl dark">Push · bloat · pucker</span>' },
  relight: { k: 'photo', p: S('portrait-lifestyle-012'), f: 'brightness(.8)', extra: '<div class="rays"></div><span class="lamp" style="left:70%;top:18%"></span><span class="pill bl dark">Rim light · rays · depth fog</span>' },
  compositing: { k: 'photo', p: S('travel-landscape-011'), extra: `${img(S('fashion-009'), 'blend', 'mix-blend-mode:screen;opacity:.85')}<div class="glass panel r sm"><p class="ph">Blend</p><div class="sel">Screen</div>${slider('Opacity', '85', 85)}</div>` },
  'sneak-peek-kit': { k: 'grid', bg: 'linear-gradient(135deg,#F9EDE3,#F2DCE6)', ps: [S('wedding-201'), S('wedding-202'), S('wedding-207')], extra: '<span class="wm">© Lumen Studio</span><span class="pill bl">Same-day sneak peek</span>' },
  'bulk-create': { k: 'paper', bg: 'linear-gradient(135deg,#E5F4EC,#E7EEFF)', extra: `${table([['Name', 'Role'], ['Ana', 'Design'], ['Ravi', 'Sales'], ['Mei', 'Ops']], 'sheet')}<span class="arrow">${ic('arrow')}</span><div class="fan">${img('assets/img/makers/idbadge.webp')}${img('assets/img/makers/idbadge.webp')}${img('assets/img/makers/idbadge.webp')}</div>` },
  'chart-maker': { k: 'paper', bg: 'linear-gradient(135deg,#FFF4E2,#FFE3E3)', extra: '<div class="chart glass"><p class="ph">Sales by month</p><div class="bars"><i style="--h:40%"></i><i style="--h:58%"></i><i style="--h:46%"></i><i style="--h:72%"></i><i style="--h:64%"></i><i style="--h:88%"></i></div></div>' },
  'qr-posters': { k: 'paper', bg: 'linear-gradient(135deg,#FFF0E0,#E8F0FF)', extra: `<div class="fan">${img('assets/img/makers/payposter.webp')}${img('assets/img/makers/qrinvite.webp')}${img('assets/img/makers/wifisign.webp')}</div><div class="qr glass" style="left:30px;right:auto">${qr()}<b>Scan to pay</b></div>` },
  printables: { k: 'paper', bg: 'linear-gradient(135deg,#F7EEDF,#E9F1E6)', extra: `<div class="grid g4" style="--fit:contain">${['calendar', 'labels', 'stickers', 'photobook'].map((m) => `<span>${img('assets/img/makers/' + m + '.webp')}</span>`).join('')}</div><span class="pill bl">Print at home · A4 or Letter</span>` },
  'bulk-certificates': { k: 'paper', bg: 'linear-gradient(135deg,#EAF1FF,#FFF3E3)', extra: `${table([['Name'], ['Amara Okafor'], ['Leo Park'], ['Sara Ali'], ['Tom Reyes']], 'sheet')}<span class="arrow">${ic('arrow')}</span><div class="fan">${img('assets/img/makers/certificate.webp', '', 'height:124px;top:40px')}${img('assets/img/makers/certificate.webp', '', 'height:124px;top:40px')}${img('assets/img/makers/certificate.webp', '', 'height:124px;top:40px')}</div><span class="pill br">4 certificates</span>` },
  'qr-code-maker': { k: 'photo', p: S('drinks-coffee-001'), extra: `<div class="qr glass">${qr()}<b>Scan the menu</b></div>` },

  // ---- PDF ----
  'pdf-editor': { k: 'paper', p: S('business-office-015'), extra: page({ title: 'Services agreement', cls: 'c tilt', post: '<div class="sign"><svg viewBox="0 0 160 48"><path d="M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10" fill="none" stroke="#223E90" stroke-width="2.6" stroke-linecap="round"/></svg><small>Signed here</small></div>' }) },
  'word-to-pdf': { k: 'paper', bg: 'linear-gradient(135deg,#E3ECFF,#EFE3FF)', extra: `<div class="files"><span class="doc w"><b>DOCX</b>Report</span><span class="doc x"><b>XLSX</b>Budget</span><span class="doc p"><b>PPTX</b>Slides</span></div><span class="arrow">${ic('arrow')}</span>${page({ title: 'Report', cls: 'r sm', post: '<span class="badge red">PDF</span>' })}` },
  'camera-scan': { k: 'paper', p: S('texture-paper-marble-010'), extra: `<div class="phone"><div class="scr">${page({ title: 'Receipt', cls: 'in', n: 5 })}<span class="corners"></span></div></div>${page({ title: 'Receipt', cls: 'r sm flat', n: 6, post: '<span class="badge">PDF · straightened</span>' })}` },
  'searchable-scans': { k: 'paper', p: S('texture-paper-marble-003'), extra: page({ title: 'Lease, page 3', cls: 'c scan', pre: '<span class="hl" style="top:44%;left:10%;width:52%">security deposit</span>', post: `<span class="find glass">${ic('search')}deposit · 3 found</span>` }) },
  'my-details': { k: 'paper', bg: 'linear-gradient(135deg,#E8F4FF,#EAE6FF)', extra: `<div class="glass vault"><p class="ph">My details</p><div><span>Name</span><b>Priya Shah</b></div><div><span>PAN</span><b>ABCPS••••K</b></div><div><span>Address</span><b>12 Lake Rd</b></div></div><span class="arrow">${ic('arrow')}</span>${page({ title: 'Application form', cls: 'r sm fform', n: 0, post: '<span class="fld on">Priya Shah</span><span class="fld on">ABCPS••••K</span><span class="fld on">12 Lake Rd</span>' })}` },
  'invoice-maker': { k: 'paper', p: S('business-office-008'), f: 'blur(3px) brightness(.9)', extra: page({ title: 'Tax invoice', cls: 'c bill', n: 2, post: table([['Item', 'Qty', 'Amount'], ['Design', '2', '24,000'], ['Print', '1', '6,500']], 'mini') + '<div class="tot"><span>Total</span><b>₹ 35,990</b></div>' }) },
  'pdf-tables-to-excel': { k: 'paper', bg: 'linear-gradient(135deg,#E2F5EA,#E6EEFF)', extra: `${page({ title: 'Annual report', cls: 'l sm', n: 2, post: table([['Q1', '4.2'], ['Q2', '5.1'], ['Q3', '6.0']], 'mini hlt') })}<span class="arrow">${ic('arrow')}</span><div class="xls">${table([['A', 'B', 'C'], ['Q1', '4.2', '+8%'], ['Q2', '5.1', '+21%'], ['Q3', '6.0', '+18%']])}<span class="badge green">XLSX</span></div>` },
  'pdf-reveal': { k: 'paper', bg: 'linear-gradient(135deg,#1B1F3A,#3B2B5E)', extra: `${page({ title: 'Contract', cls: 'l sm', n: 6 })}<div class="glass meta dark"><p class="ph">This PDF reveals</p><div><span>Author</span><em>R. Mehta</em></div><div><span>Comments</span><em>3</em></div><div><span>Hidden text</span><em>1 layer</em></div><div><span>Attachments</span><em>1</em></div></div>` },
  'pdf-safety': { k: 'paper', bg: 'linear-gradient(135deg,#DFF7EC,#D8ECFF)', extra: `${page({ title: 'Invoice_0425.pdf', cls: 'l', n: 7 })}<div class="glass verdict">${ic('shield', 'big')}<b>Safe to open</b><small>No scripts · no auto actions · no programs</small></div>` },
  'pdf-redaction': { k: 'paper', p: S('texture-paper-marble-027'), extra: page({ title: 'Settlement', cls: 'c', n: 7, pre: '<span class="bar" style="top:34%;width:46%"></span><span class="bar" style="top:58%;left:30%;width:38%"></span><span class="bar" style="top:78%;width:28%"></span>', post: `<span class="badge green">${ic('check')}Verified: text removed</span>` }) },
  'find-sensitive': { k: 'paper', bg: 'linear-gradient(135deg,#FFF1E6,#FFE3EA)', extra: page({ title: 'HR file', cls: 'c', n: 7, pre: '<span class="hl red" style="top:30%;left:12%;width:44%">priya@mail.com</span><span class="hl red" style="top:52%;left:40%;width:40%">+91 98•• •••• 21</span><span class="hl red" style="top:72%;left:12%;width:34%">PAN ABCP••••K</span>', post: '<span class="find glass">3 found · Redact all</span>' }) },
  'safe-to-send': { k: 'paper', p: S('business-office-004'), f: 'blur(3px) brightness(.85)', extra: `${page({ title: 'Proposal', cls: 'c', n: 6 })}<div class="glass steps"><span>${ic('check')}Metadata removed</span><span>${ic('check')}Comments flattened</span><span>${ic('check')}Hidden text cleared</span></div>` },
  'pdf-password': { k: 'paper', bg: 'linear-gradient(135deg,#1D2B53,#3B4E8C)', extra: `${page({ title: 'Salary statement', cls: 'c blur', n: 7 })}<div class="lockbox">${ic('lock', 'big')}<span>••••••••</span></div>` },
  'compare-pdfs': { k: 'paper', bg: 'linear-gradient(135deg,#ECEFFF,#FFEDE4)', extra: `${page({ title: 'Lease v1', cls: 'l', n: 6, pre: '<span class="hl red" style="top:46%;left:12%;width:40%">₹ 24,000</span>' })}${page({ title: 'Lease v2', cls: 'r', n: 6, pre: '<span class="hl green" style="top:46%;left:12%;width:40%">₹ 26,500</span>' })}<span class="pill bc">3 changes</span>` },
  'pdf-bundle': { k: 'paper', bg: 'linear-gradient(135deg,#F1E7DA,#E3E9F4)', extra: `<div class="pack">${page({ title: 'Annexure C', cls: 'p3', n: 5 })}${page({ title: 'Annexure B', cls: 'p2', n: 5 })}<div class="pg cover"><small>Case bundle</small><b>Contents</b>${['Cover', 'Plaint', 'Annexure A', 'Annexure B'].map((t, i) => `<span><em>${t}</em><i>${i + 1}</i></span>`).join('')}</div></div>` },
  'pdf-stamps': { k: 'paper', p: S('texture-paper-marble-009'), extra: page({ title: 'Purchase request', cls: 'c', n: 7, post: '<span class="stamp">APPROVED<small>A. Rao · 22 Nov</small></span>' }) },
  'fingerprint-receipt': { k: 'paper', bg: 'linear-gradient(135deg,#E6F6F2,#E9E6FF)', extra: `${page({ title: 'Final contract', cls: 'l', n: 7 })}<div class="glass receipt"><p class="ph">Fingerprint</p><code>9F2C·77A1·0B4E·D3C8</code><span>${ic('check')}This copy is unchanged</span></div>` },
  'pdf-workflows': { k: 'paper', bg: 'linear-gradient(135deg,#EAF0FF,#F3E8FF)', extra: `<div class="flow">${['Number', 'Watermark', 'Compress', 'Protect'].map((t, i) => `<span style="--i:${i}"><b>${i + 1}</b>${t}</span>`).join('')}</div><span class="pill bl">${ic('play')}Run on 24 files</span>` },
  'mail-merge': { k: 'paper', bg: 'linear-gradient(135deg,#E5F5EC,#FFF0DE)', extra: `${table([['Name', 'City'], ['Ana Silva', 'Pune'], ['Ravi K.', 'Delhi'], ['Mei Lin', 'Goa']], 'sheet')}<span class="arrow">${ic('arrow')}</span><div class="fanp">${['Mei Lin', 'Ravi K.', 'Ana Silva'].map((n) => page({ title: 'Dear ' + n + ',', n: 4 })).join('')}</div>` },
  'split-by-text': { k: 'paper', bg: 'linear-gradient(135deg,#EEF3FF,#E7F7F2)', extra: `${page({ title: 'All payslips', cls: 'l tall', n: 8 })}<span class="arrow">${ic('arrow')}</span><div class="files v">${['Ana.pdf', 'Ravi.pdf', 'Mei.pdf', 'Tom.pdf'].map((n) => `<span class="doc p"><b>PDF</b>${n}</span>`).join('')}</div>` },
  'bulk-watermarks': { k: 'paper', bg: 'linear-gradient(135deg,#FCEFE6,#EDE8FF)', extra: `<div class="fanp">${['For: Ravi K.', 'For: Mei Lin', 'For: Ana Silva'].map((n) => page({ title: 'Board pack', n: 5, post: `<span class="wmk">${n}</span>` })).join('')}</div>` },
  'compress-to-size': { k: 'paper', bg: 'linear-gradient(135deg,#E4F1FF,#E9FFF2)', extra: `${page({ title: 'Passport scan', cls: 'l', n: 6 })}<div class="glass gauge"><svg viewBox="0 0 120 70"><path d="M10 64a50 50 0 0 1 100 0" fill="none" stroke="rgba(0,0,0,.1)" stroke-width="10" stroke-linecap="round"/><path d="M10 64a50 50 0 0 1 74-44" fill="none" stroke="#1FA971" stroke-width="10" stroke-linecap="round"/></svg><b>1.8 MB</b><small>Target: under 2 MB</small></div>` },
  'gst-invoice': { k: 'paper', p: S('texture-paper-marble-004'), extra: page({ title: 'Tax invoice · GSTIN 27AB…', cls: 'c bill', n: 1, post: table([['Item', 'Amt'], ['Taxable', '20,000'], ['CGST 9%', '1,800'], ['SGST 9%', '1,800']], 'mini') + '<div class="tot"><span>Total</span><b>₹ 23,600</b></div>' }) },
  quotation: { k: 'paper', p: S('interiors-005'), f: 'blur(2px) brightness(.9)', extra: page({ title: 'Quotation #Q-118', cls: 'c bill', n: 1, post: table([['Kitchen fit-out', '1,80,000'], ['Lighting', '42,000']], 'mini') + '<div class="tot"><span>Valid until 30 Dec</span><b>₹ 2,22,000</b></div><span class="accept">Accept ✓</span>' }) },
  'delivery-challan': { k: 'paper', bg: 'linear-gradient(135deg,#FFF0DA,#F6E7D8)', extra: `<div class="pack3">${['Triplicate', 'Duplicate', 'Original'].map((t) => page({ title: 'Delivery challan', n: 3, post: table([['Cartons', '12'], ['Weight', '84 kg']], 'mini') + `<span class="copy">${t}</span>` })).join('')}</div>` },
  'uk-vat-invoice': { k: 'paper', p: S('drinks-coffee-017'), f: 'blur(2px) brightness(.92)', extra: page({ title: 'VAT invoice · GB 123 4567 89', cls: 'c bill', n: 1, post: table([['Net', '£1,200.00'], ['VAT 20%', '£240.00']], 'mini') + '<div class="tot"><span>Total</span><b>£1,440.00</b></div>' }) },
  'proforma-invoice': { k: 'paper', bg: 'linear-gradient(135deg,#E8EEFF,#FBE9F0)', extra: page({ title: 'Proforma invoice', cls: 'c bill', n: 2, post: table([['Advance 50%', '$4,800']], 'mini') + '<div class="tot"><span>Due before dispatch</span><b>$4,800</b></div><span class="stamp blue">PROFORMA</span>' }) },
  'purchase-order': { k: 'paper', p: S('business-office-007'), f: 'blur(3px) brightness(.85)', extra: page({ title: 'Purchase order PO-2291', cls: 'c bill', n: 1, post: table([['Steel brackets', '400'], ['Bolts M8', '1,600']], 'mini') + '<div class="tot"><span>Deliver by</span><b>5 Jan 2027</b></div>' }) },
  'packing-list': { k: 'paper', bg: 'linear-gradient(135deg,#F2E6D6,#E5EEE6)', extra: `<div class="boxes"><i></i><i></i><i></i></div>${page({ title: 'Packing list', cls: 'r', n: 1, post: table([['Box', 'kg', 'cm'], ['1', '12.4', '60×40'], ['2', '9.8', '50×40'], ['3', '14.1', '60×50']], 'mini') })}` },
  payslip: { k: 'paper', bg: 'linear-gradient(135deg,#E6F7F0,#EAF0FF)', extra: page({ title: 'Payslip · November', cls: 'c bill', n: 1, post: table([['Basic', '32,000'], ['HRA', '12,800'], ['PF', '−3,840']], 'mini') + '<div class="tot"><span>Net pay</span><b>₹ 40,960</b></div>' }) },
  'rent-receipt': { k: 'paper', p: S('real-estate-024'), f: 'blur(2px) brightness(.9)', extra: `<div class="pack3">${['Oct', 'Nov', 'Dec'].map((m) => page({ title: 'Rent receipt · ' + m, n: 3, post: '<div class="tot"><span>Received</span><b>₹ 18,000</b></div>' })).join('')}</div>` },
  'compress-pdf-100kb': { k: 'paper', bg: 'linear-gradient(135deg,#FFE9E0,#FFF6DA)', extra: `${page({ title: 'Marksheet', cls: 'l', n: 6 })}<div class="big-n"><b>98</b><span>KB</span><small>was 1.4 MB</small></div>` },
  'compress-pdf-200kb': { k: 'paper', bg: 'linear-gradient(135deg,#E3F1FF,#E9E4FF)', extra: `${page({ title: 'Resume', cls: 'l', n: 6 })}<div class="big-n"><b>186</b><span>KB</span><small>was 2.1 MB</small></div>` },
  'compress-pdf-500kb': { k: 'paper', bg: 'linear-gradient(135deg,#E2F6EC,#E2F0FF)', extra: `${page({ title: 'Bank statement', cls: 'l', n: 6 })}<div class="big-n"><b>472</b><span>KB</span><small>was 4.8 MB</small></div>` },
  'compress-pdf-1mb': { k: 'paper', bg: 'linear-gradient(135deg,#F4E8FF,#FFE6EF)', extra: `${page({ title: 'Visa documents', cls: 'l', n: 6 })}<div class="big-n"><b>0.94</b><span>MB</span><small>was 7.2 MB</small></div>` },
  'compress-pdf-2mb': { k: 'paper', bg: 'linear-gradient(135deg,#FFF1DC,#E8F3E6)', extra: `${page({ title: 'Project report', cls: 'l', n: 6 })}<div class="big-n"><b>1.9</b><span>MB</span><small>was 16 MB</small></div>` },
  'hra-proof-pack': { k: 'paper', bg: 'linear-gradient(135deg,#E7F2FF,#FFF0E5)', extra: `<div class="pack">${page({ title: 'Rent agreement', cls: 'p3', n: 5 })}${page({ title: 'Receipts × 12', cls: 'p2', n: 5 })}<div class="pg cover"><small>HRA proofs</small><b>FY 2026–27</b>${lines(4)}<span class="badge green">1.8 MB · under limit</span></div></div>` },
  'edit-pdf-text': { k: 'paper', p: S('texture-paper-marble-019'), extra: page({ title: 'Cover letter', cls: 'c', n: 6, pre: '<span class="edit" style="top:42%">Dear Ms. <u>Fernandes</u>,<i></i></span>' }) },
  'fillable-pdf-forms': { k: 'paper', bg: 'linear-gradient(135deg,#E6EEFF,#E6F8F1)', extra: page({ title: 'Field trip form', cls: 'c fform', n: 0, post: '<span class="fld">Student name</span><span class="fld">Class</span><span class="tick"><em>✓</em>Packed lunch</span><span class="tick"><em></em>Needs a ride</span><span class="fld sig">Sign here</span>' }) },
  'bates-numbering': { k: 'paper', bg: 'linear-gradient(135deg,#EFE9DF,#DCE4F0)', extra: `<div class="pack3 wide">${['ACME000124', 'ACME000125', 'ACME000126'].map((b) => page({ title: 'Exhibit', n: 5, post: `<span class="bates">${b}</span>` })).join('')}</div>` },
  'legal-pdf-pack': { k: 'paper', p: S('interiors-002'), f: 'brightness(.75)', extra: `<div class="pack">${page({ title: 'Reply', cls: 'p3', n: 5 })}${page({ title: 'Plaint', cls: 'p2', n: 5, pre: '<span class="bar" style="top:50%;width:40%"></span>' })}<div class="pg cover"><small>Filing</small><b>Index</b>${['Plaint', 'Reply', 'Exhibits'].map((t, i) => `<span><em>${t}</em><i>${i * 4 + 1}</i></span>`).join('')}<span class="bates">LEX000001</span></div></div>` },
  'it-teams': { k: 'paper', bg: 'linear-gradient(135deg,#0E1A2B,#1D3557)', extra: `<pre class="code">Content-Security-Policy:\n  default-src 'self';\n  connect-src 'self'\n<em># force-install</em>\nExtensionInstallForcelist</pre><div class="glass kit">${ic('zip', 'big')}<b>IT kit</b><small>Domains · headers · self-host</small></div>` },
  'storage-manager': { k: 'paper', bg: 'linear-gradient(135deg,#ECF2FF,#F3ECFF)', extra: '<div class="glass store"><p class="ph">Stored on this device</p><div><span>Saved designs</span><b>14 MB</b><em>Clear</em></div><div><span>Offline app</span><b>9 MB</b><em>Clear</em></div><div><span>Fonts</span><b>3 MB</b><em>Clear</em></div><div class="meter"><i style="--p:38%"></i></div></div>' },
  'install-offline': { k: 'paper', p: S('travel-landscape-005'), f: 'brightness(.9)', extra: '<div class="phone home"><div class="scr"><span class="app a1"></span><span class="app a2"></span><span class="app le"><b></b><small>JustEdit</small></span><span class="app a3"></span></div></div><span class="pill br">✈ Works offline</span>' },
  themes: { k: 'paper', bg: 'linear-gradient(135deg,#F6F1E8,#E6ECF7)', extra: '<div class="themes"><span style="--a:#0369DA;--b:#E8F1FF">Clear</span><span style="--a:#0A8F8F;--b:#DDF6F4">Aqua</span><span style="--a:#2B3E9A;--b:#E3E8FF">Lapis</span><span style="--a:#3C3C3C;--b:#ECECEC">Graphite</span><span style="--a:#6C5CE7;--b:#F0EDFF">Lumen</span><span style="--a:#8B5E34;--b:#F7EFE4">Folio</span></div>' },
  licences: { k: 'paper', bg: 'linear-gradient(135deg,#EEF1F5,#F6EFE6)', extra: `<div class="glass lic"><p class="ph">Open-source licences</p>${['pdf.js · Apache-2.0', 'ONNX Runtime · MIT', 'Tesseract · Apache-2.0', 'Jakarta Sans · OFL'].map((t) => `<div><span>${t.split(' · ')[0]}</span><em>${t.split(' · ')[1]}</em></div>`).join('')}</div>` },
  'privacy-proof': { k: 'photo', p: S('portrait-lifestyle-001'), f: 'brightness(.9)', extra: '<div class="glass counter"><small>Requests while you edit</small><b>0</b><span>files uploaded</span></div>' },
  'agent-mode': { k: 'paper', bg: 'linear-gradient(135deg,#141A33,#2A2160)', extra: `${img('assets/img/makers/flyer.webp', 'mk l')}<div class="glass chat dark"><p><b>Agent</b> Making the title larger and warmer…</p><span class="cursor"></span><em>Step in</em></div>` },
  'agent-cli': { k: 'paper', bg: 'linear-gradient(135deg,#0B1220,#1B2741)', extra: '<pre class="code term"><s>$</s> justedit make poster \\\n   --title "Open day" --size story\n<em>✓ poster.jedesign.json</em>\n<s>$</s> justedit render poster --png\n<em>✓ poster.png  1080×1920</em></pre>' },
  'doc-agent-guide': { k: 'paper', bg: 'linear-gradient(135deg,#F4EFE6,#E8EEF8)', extra: page({ title: 'AGENT-GUIDE.md', cls: 'c md', n: 6, pre: '<span class="mdh"># Drive the studio</span>' }) },
  'doc-llms': { k: 'paper', bg: 'linear-gradient(135deg,#EAF6EF,#EEF0FA)', extra: '<pre class="code light">llms.txt\n\n# JustEdit\n&gt; Private, offline photo and\n&gt; PDF Studio in the browser.\n\n## Tools\n- Merge PDF: /merge-pdf/</pre>' },
  'doc-agent-kit': { k: 'paper', bg: 'linear-gradient(135deg,#FFF2E4,#F1E8FF)', extra: '<div class="files v tree"><span class="dir">agent-kit/</span><span>CLAUDE.md</span><span>AGENTS.md</span><span>.cursor/rules</span><span>mcp/README.md</span></div>' },
  'doc-design-schema': { k: 'paper', bg: 'linear-gradient(135deg,#0F172A,#1E293B)', extra: '<pre class="code">{ <em>"$schema"</em>: <s>"…/design-1.json"</s>,\n  <em>"type"</em>: <s>"object"</s>,\n  <em>"required"</em>: [<s>"page"</s>, <s>"layers"</s>],\n  <em>"properties"</em>: { … } }</pre><span class="badge green br">Valid ✓</span>' },
  'doc-design-format': { k: 'paper', bg: 'linear-gradient(135deg,#EEF4FF,#FFF0F3)', extra: `${page({ title: 'FORMAT-DESIGN.md', cls: 'l md', n: 6, pre: '<span class="mdh">## layers[]</span>' })}${img('assets/img/makers/quote.webp', 'mk r')}` },
  'doc-workflow-formats': { k: 'paper', bg: 'linear-gradient(135deg,#E9F7F3,#FFF4E3)', extra: '<pre class="code light">{ "recipe": "Warm film",\n  "steps": [\n    { "warmth": 14 },\n    { "grain": 0.2 } ] }</pre><div class="flow sm"><span><b>1</b>Warmth</span><span><b>2</b>Grain</span></div>' },
  'brand-file': { k: 'paper', bg: 'linear-gradient(135deg,#F3ECE4,#E9EEF5)', extra: '<pre class="code light">brand.json\n{ "colors": ["#1C1B1A",\n   "#C86B4A", "#F2E8DA"],\n  "fonts": ["Instrument Serif"] }</pre><div class="sw big r"><i style="background:#1C1B1A"></i><i style="background:#C86B4A"></i><i style="background:#F2E8DA"></i></div>' },
  'design-as-code': { k: 'paper', bg: 'linear-gradient(135deg,#0D1117,#1F2937)', extra: '<pre class="code diff"><s>-</s>  "size": 64,\n<em>+</em>  "size": 80,\n<s>-</s>  "color": "#222"\n<em>+</em>  "color": "#C86B4A"</pre><span class="pill br dark">✓ check passed</span>' },
};

/* ---------- Cards for the pages that had none (size presets, format converters, documents, the shape and recipe studios,
   the fonts, embed and terms pages). Files are named by the page's site.json id, or by its address with / as - when it
   has no entry (scripts/build-apps.js looks for those). ---------- */
/* One photo shrunk to a target size: the photo, a gauge with the result under the target. */
const kb = (p, got, target, f) => ({ k: 'photo', p, f: f || '', extra: `<div class="glass gauge"><svg viewBox="0 0 120 70"><path d="M10 64a50 50 0 0 1 100 0" fill="none" stroke="rgba(0,0,0,.1)" stroke-width="10" stroke-linecap="round"/><path d="M10 64a50 50 0 0 1 ${got[1]}" fill="none" stroke="#1FA971" stroke-width="10" stroke-linecap="round"/></svg><b>${got[0]}</b><small>Target: under ${target}</small></div>` });
/* One photo, two files: the same picture before and after a format change. PNG shows its see-through corner. */
const conv = (p, from, to, bg, cut) => ({ k: 'paper', bg, extra: `<figure class="cv a${cut ? ' alpha' : ''}">${img(p)}<b>${from}</b></figure><span class="arrow">${ic('arrow')}</span><figure class="cv b${cut ? ' white' : ''}">${img(p)}<b class="to">${to}</b></figure>` });
/* A PDF page turning into an Office file. */
const pdfTo = (title, kind, label, name, bg, extra) => ({ k: 'paper', bg, extra: `${page({ title, cls: 'l sm', n: 6, post: '<span class="badge red">PDF</span>' })}<span class="arrow">${ic('arrow')}</span><div class="files v"><span class="doc ${kind}"><b>${label}</b>${name}</span>${extra || ''}</div>` });
const pdfKb = (title, got, target, bg) => ({ k: 'paper', bg, extra: `${page({ title, cls: 'l', n: 6 })}<div class="glass gauge"><svg viewBox="0 0 120 70"><path d="M10 64a50 50 0 0 1 100 0" fill="none" stroke="rgba(0,0,0,.1)" stroke-width="10" stroke-linecap="round"/><path d="M10 64a50 50 0 0 1 ${got[1]}" fill="none" stroke="#1FA971" stroke-width="10" stroke-linecap="round"/></svg><b>${got[0]}</b><small>Target: under ${target}</small></div>` });
/* Shapes from maths, drawn the way the shape generator draws them. */
function squircle(n, r) { const pts = []; for (let i = 0; i < 64; i++) { const t = i / 64 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pts.push([50 + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), 50 + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]); } return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z'; }
function spiral(turns) { let d = 'M50 50'; for (let i = 1; i <= turns * 40; i++) { const t = i / 40 * Math.PI * 2, r = i / (turns * 40) * 42; d += 'L' + (50 + r * Math.cos(t)).toFixed(1) + ' ' + (50 + r * Math.sin(t)).toFixed(1); } return d; }
function rose(k) { let d = ''; for (let i = 0; i <= 360; i++) { const t = i / 360 * Math.PI * 2, r = 40 * Math.cos(k * t); d += (i ? 'L' : 'M') + (50 + r * Math.cos(t)).toFixed(1) + ' ' + (50 + r * Math.sin(t)).toFixed(1); } return d + 'Z'; }
function wave(a, n) { let d = 'M0 100L0 60'; for (let x = 0; x <= 100; x += 2) d += 'L' + x + ' ' + (60 + a * Math.sin(x / 100 * Math.PI * 2 * n)).toFixed(1); return d + 'L100 100Z'; }
const tile = (bg, body) => `<span style="background:${bg}"><svg viewBox="0 0 100 100">${body}</svg></span>`;
const BAUHAUS = '<rect width="50" height="50" fill="#1D3557"/><circle cx="50" cy="50" r="50" fill="#E63946" clip-path="inset(0 50% 50% 0)"/><path d="M50 0h50v50a50 50 0 0 1-50-50z" fill="#F4A261"/><rect x="50" y="50" width="50" height="50" fill="#2A9D8F"/><circle cx="25" cy="75" r="22" fill="#F1FAEE"/>';
const SHAPE_TILES = [
  tile('#FFF1E6', `<path d="${squircle(4, 40)}" fill="#E76F51"/>`),
  tile('#1D2340', `<path d="${spiral(4)}" fill="none" stroke="#FFD166" stroke-width="3" stroke-linecap="round"/>`),
  tile('#E8F4FF', `<path d="${wave(10, 2)}" fill="#3A86FF"/><path d="${wave(7, 3)}" fill="#8EC5FF" opacity=".7" transform="translate(0 14)"/>`),
  tile('#F1FAEE', BAUHAUS),
  tile('#F6ECFF', `<path d="${rose(3)}" fill="#8338EC" opacity=".85"/>`),
  tile('#E9FBF1', `<path d="${squircle(1.4, 38)}" fill="none" stroke="#06A77D" stroke-width="7"/><path d="${squircle(1.4, 20)}" fill="#06A77D"/>`),
];
const SIGN = '<svg class="signa" viewBox="0 0 280 120"><path d="M14 86c18-30 34-62 44-60 9 2-12 58-6 60 8 2 22-40 30-38 7 2-4 30 2 32 9 2 18-22 26-20 7 2 1 18 9 18 10 0 18-14 30-12 8 1 6 10 14 10 12 0 30-12 56-10 20 2 30 8 46 6" fill="none" stroke="#1B2A6B" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M60 98c50-8 120-10 190-6" fill="none" stroke="#1B2A6B" stroke-width="2" stroke-linecap="round"/></svg>';
const ORIG = [['butterleaf', 'Butterleaf'], ['blimpwell', 'Blimpwell', 20], ['razorquill', 'Razorquill'], ['slabhouse', 'Slabhouse', 17], ['puffpop', 'Puffpop'], ['northwall', 'Northwall']];
const NEW_SPECS = {
  'compress-image-to-10kb': kb(S('pets-002'), ['9.6 KB', '74-44'], '10 KB'),
  'compress-image-to-20kb': kb(S('people-photo-01'), ['18.9 KB', '80-40'], '20 KB'),
  'compress-image-to-50kb': kb(S('food-002'), ['47 KB', '86-36'], '50 KB'),
  'compress-image-to-100kb': kb(S('architecture-001'), ['94 KB', '84-38'], '100 KB'),
  'compress-image-to-200kb': kb(S('wedding-001'), ['186 KB', '78-42'], '200 KB'),
  'jpg-to-png': conv(S('drinks-coffee-002'), 'JPG', 'PNG', 'linear-gradient(135deg,#FFF1E3,#E7F0FF)'),
  'jpg-to-webp': conv(S('nature-botanical-002'), 'JPG', 'WEBP', 'linear-gradient(135deg,#E6F7EE,#EAF0FF)'),
  'png-to-jpg': conv(H + 'people-08-cut.webp', 'PNG', 'JPG', 'linear-gradient(135deg,#F2E9FF,#FFEFE4)', true),
  'png-to-webp': conv(S('product-beauty-002'), 'PNG', 'WEBP', 'linear-gradient(135deg,#FFE9F0,#EAF4FF)'),
  'webp-to-jpg': conv(S('interiors-001'), 'WEBP', 'JPG', 'linear-gradient(135deg,#F4EEE6,#E6EEF6)'),
  'webp-to-png': conv(S('product-luxury-003'), 'WEBP', 'PNG', 'linear-gradient(135deg,#1D2238,#3A3366)'),
  'avif-to-jpg': conv(S('automotive-003'), 'AVIF', 'JPG', 'linear-gradient(135deg,#E3EEFF,#FFF0E0)'),
  'pdf-to-word': pdfTo('Cover letter', 'w', 'DOCX', 'Cover letter', 'linear-gradient(135deg,#E3ECFF,#F1EAFF)', '<span class="doc w faint"><b>DOCX</b>Editable text</span>'),
  'pdf-to-ppt': pdfTo('Q3 review', 'p', 'PPTX', 'Q3 review', 'linear-gradient(135deg,#FFEDE4,#FFF6E0)', '<span class="slides"><i></i><i></i><i></i></span>'),
  'pdf-to-excel': pdfTo('Statement', 'x', 'XLSX', 'Statement', 'linear-gradient(135deg,#E2F5EA,#EEF5E6)', table([['Date', 'Amt'], ['01/11', '4,200'], ['08/11', '1,150']], 'mini xs')),
  'compress-pdf-300kb': pdfKb('Admit card', ['286 KB', '82-40'], '300 KB', 'linear-gradient(135deg,#EAF0FF,#E8FBF3)'),
  'compress-pdf-50kb': pdfKb('Aadhaar copy', ['48 KB', '88-34'], '50 KB', 'linear-gradient(135deg,#FFF0E6,#F0EAFF)'),
  'credit-note-format': { k: 'paper', bg: 'linear-gradient(135deg,#FFEFEA,#F3EEFF)', extra: page({ title: 'Credit note CN-0042', cls: 'c bill', n: 1, post: table([['Against', 'INV-1187'], ['Returned', '2 units'], ['GST 18%', '−540']], 'mini') + '<div class="tot"><span>Credit</span><b>−₹ 3,540</b></div>' }) },
  'gst-bill-format': { k: 'paper', p: S('luxury-backdrop-001'), f: 'blur(2px) brightness(.9)', extra: page({ title: 'Bill of supply · GSTIN 29XY…', cls: 'c bill', n: 1, post: table([['Item', 'Amt'], ['Rice 10 kg', '640'], ['Dal 2 kg', '310'], ['IGST 5%', '47.50']], 'mini') + '<div class="tot"><span>Total</span><b>₹ 997.50</b></div>' }) },
  'salary-slip-format': { k: 'paper', p: S('education-006'), f: 'blur(3px) brightness(.88)', extra: page({ title: 'Salary slip · October', cls: 'c bill', n: 1, post: table([['Basic', '28,000'], ['DA', '5,600'], ['TDS', '−2,100']], 'mini') + '<div class="tot"><span>Take home</span><b>₹ 31,500</b></div>' }) },
  'social-media-templates': { k: 'paper', bg: 'linear-gradient(135deg,#FFE7EF,#E6EEFF)', extra: `<div class="sizes">${[['16/9', 'LinkedIn', 'linkcard', 34], ['9/16', 'Story', 'recap', 90], ['1/1', 'Post', 'review', 50]].map((r) => `<figure style="aspect-ratio:${r[0]};--h:${r[3]}%">${img('assets/img/makers/' + r[2] + '.webp')}<figcaption>${r[1]}</figcaption></figure>`).join('')}</div>` },
  'resume-builder': { k: 'paper', p: S('portrait-lifestyle-002'), f: 'blur(3px) brightness(.85)', extra: `${img('assets/img/makers/resume.webp', 'mk')}<div class="glass form"><p class="ph">Resume</p><label>Name<i>Priya Nair</i></label><label>Role<i>Product designer</i></label><label>Years<i>6</i></label></div>` },
  'passport-size-photo-maker': { k: 'paper', bg: 'linear-gradient(135deg,#E9EEF5,#F6F2EA)', extra: `<div class="sheet">${Array.from({ length: 8 }, () => `<span>${img(S('portrait-business-001'))}</span>`).join('')}</div><span class="pill br">35 × 45 mm · 8 on a 6 × 4 print</span>` },
  embed: { k: 'paper', bg: 'linear-gradient(135deg,#EEF2F7,#F7EFE8)', extra: `<div class="browser"><div class="bar"><i></i><i></i><i></i><span>justedit.io/embed/#design</span></div><div class="bd viewer">${img('assets/img/makers/flyer.webp')}<div class="vbar"><span>‹</span><b>Page 1 of 3</b><span>›</span><em>Open in the studio</em></div></div></div>` },
  fonts: { k: 'paper', bg: 'linear-gradient(135deg,#FBF4E8,#EDE6F7)', extra: `<div class="orig">${ORIG.map((f, i) => `<span style="font-family:'o-${f[0]}'${i % 2 ? ';font-weight:700' : ''}${f[2] ? ';font-size:' + f[2] + 'px' : ''}">${f[1]}</span>`).join('')}</div><span class="pill br">20 originals · free to use</span>` },
  'svg-shape-generator': { k: 'paper', bg: 'linear-gradient(135deg,#F7F3EC,#ECEFF8)', extra: `<div class="shapes">${SHAPE_TILES.join('')}</div><span class="pill bc">SVG · squircles, spirals, waves, Bauhaus</span>` },
  'svg-shape-generator-studio': { k: 'paper', bg: 'linear-gradient(135deg,#141A33,#2B2160)', extra: `<svg class="bigshape" viewBox="0 0 100 100"><path d="${rose(5)}" fill="#FF7A59" opacity=".9"/><path d="${squircle(3, 18)}" fill="#FFD166"/></svg><div class="glass panel r dark">${[['Family', 'Rose', 70], ['Petals', '5', 42], ['Layers', '2', 30], ['Grain', '12%', 18]].map((s) => slider(...s)).join('')}</div>` },
  'recipes-studio': { k: 'split', p: S('wellness-fitness-001'), a: 'none', b: 'sepia(.25) saturate(1.3) contrast(1.08) brightness(1.04)', l: 'Original', r: 'Warm film', at: 38, extra: `<div class="glass steps"><p class="ph">Recipe steps</p>${[['Warmth', '+12', true], ['Fade', '20%', true], ['Grain', '8%', false], ['Vignette', '−15', true]].map((s) => `<div class="${s[2] ? 'on' : ''}"><i></i><span>${s[0]}</span><b>${s[1]}</b></div>`).join('')}</div>` },
  terms: { k: 'paper', bg: 'linear-gradient(135deg,#EEF1F5,#F3EEE6)', extra: `${page({ title: 'Terms of Use', cls: 'c', n: 9 })}<span class="pill bl">Plain English · free for personal and commercial work</span>` },
};
/* Resize signature: a scanned signature on paper, cropped to a clean small file. */
NEW_SPECS['resize-signature'] = { k: 'paper', p: S('texture-paper-marble-001'), f: 'brightness(1.02)', extra: `<div class="sigcard">${SIGN}</div><span class="pill br">140 × 60 px · JPG · 14 KB</span>` };
Object.assign(SPECS, NEW_SPECS);
const CSS2 = ORIG.map((f) => `@font-face{font-family:'o-${f[0]}';src:url(${BASE}assets/fonts/originals/${f[0]}/${f[0]}-400.woff2) format('woff2');font-weight:400}@font-face{font-family:'o-${f[0]}';src:url(${BASE}assets/fonts/originals/${f[0]}/${f[0]}-700.woff2) format('woff2');font-weight:700}`).join('') + `
.cv{position:absolute;top:50%;width:150px;height:196px;margin:0;border-radius:12px;overflow:hidden;background:#fff;box-shadow:0 20px 40px -14px rgba(20,24,40,.45)}
.cv.a{left:46px;transform:translateY(-50%) rotate(-4deg)}.cv.b{right:46px;transform:translateY(-50%) rotate(3deg)}
.cv img{width:100%;height:100%;object-fit:cover;display:block}
.cv.alpha{background-color:#fff;background-image:linear-gradient(45deg,#E6E8EE 25%,transparent 25%,transparent 75%,#E6E8EE 75%),linear-gradient(45deg,#E6E8EE 25%,transparent 25%,transparent 75%,#E6E8EE 75%);background-size:14px 14px;background-position:0 0,7px 7px}
.cv.alpha img,.cv.white img{object-fit:contain}.cv.white{background:#fff}
.cv b{position:absolute;left:8px;top:8px;font-size:11px;font-weight:800;padding:4px 8px;border-radius:6px;background:rgba(255,255,255,.94);color:#1A1C22}
.cv b.to{background:#1FA971;color:#fff}
.doc.faint{opacity:.55}
.slides{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:150px}.slides i{height:44px;border-radius:6px;background:#fff;box-shadow:0 8px 18px -8px rgba(0,0,0,.3);border-top:6px solid #E5322D}
.tb.xs{width:150px;font-size:9px}
.sheet{position:absolute;width:max-content;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-2deg);display:grid;grid-template-columns:repeat(4,64px);gap:8px;padding:12px;background:#fff;border-radius:6px;box-shadow:0 22px 40px -14px rgba(20,24,40,.45)}
.sheet span{height:82px;overflow:hidden;background:#EEF3F8}.sheet img{width:100%;height:100%;object-fit:cover;object-position:50% 20%;display:block}
.sigcard{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) rotate(-2deg);width:300px;height:130px;background:#fff;border-radius:8px;box-shadow:0 20px 40px -14px rgba(0,0,0,.4);outline:2px dashed #3F51D6;outline-offset:6px;display:grid;place-items:center}
.signa{width:270px}
.viewer{position:relative;padding:10px 0 0;text-align:center;background:#F6F7F9;height:206px}.viewer img{height:160px;border-radius:4px;box-shadow:0 10px 24px -10px rgba(0,0,0,.35)}
.vbar{display:flex;align-items:center;justify-content:center;gap:10px;font-size:10px;margin-top:8px}.vbar span{width:18px;height:18px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 1px 3px rgba(0,0,0,.2)}.vbar em{font-style:normal;font-weight:700;color:#fff;background:#3F51D6;padding:4px 9px;border-radius:99px;margin-left:8px}
.orig{position:absolute;inset:26px 30px 62px;display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.orig span{display:flex;align-items:center;padding:0 16px;font-size:30px;line-height:1;background:#fff;border-radius:12px;box-shadow:0 10px 24px -12px rgba(0,0,0,.25);white-space:nowrap;overflow:hidden}
.orig span:nth-child(1){background:#1F2340;color:#FFE8C7}.orig span:nth-child(4){background:#C86B4A;color:#fff}
.shapes{position:absolute;inset:22px 26px 62px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.shapes span{border-radius:14px;overflow:hidden;box-shadow:0 10px 24px -12px rgba(0,0,0,.3);display:grid;place-items:center}.shapes svg{width:78%;height:78%}
.bigshape{position:absolute;left:36px;top:50%;transform:translateY(-50%);width:230px;height:230px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.4))}
.steps{right:22px;top:50%;transform:translateY(-50%);width:170px;padding:12px 14px}
.steps div{display:flex;align-items:center;gap:8px;font-size:11px;padding:5px 0;opacity:.45}.steps div.on{opacity:1}
.steps i{width:22px;height:12px;border-radius:99px;background:#C9CDD6;position:relative}.steps .on i{background:#1FA971}
.steps i::after{content:"";position:absolute;top:2px;left:2px;width:8px;height:8px;border-radius:50%;background:#fff}.steps .on i::after{left:12px}
.steps span{flex:1}.steps b{font-size:10px}
`;

const CSS = `
@font-face{font-family:Jakarta;src:url(${BASE}assets/fonts/jakarta-latin.woff2) format('woff2');font-weight:200 800}
@font-face{font-family:'Instrument Serif';src:url(${BASE}assets/fonts/instrument-serif.woff2) format('woff2')}
@font-face{font-family:'Instrument Serif';font-style:italic;src:url(${BASE}assets/fonts/instrument-serif-italic.woff2) format('woff2')}
*{box-sizing:border-box;margin:0}
html,body{width:480px;height:300px;overflow:hidden;font-family:Jakarta,system-ui,sans-serif;color:#1A1C22;-webkit-font-smoothing:antialiased}
#c{position:relative;width:480px;height:300px;overflow:hidden;background:#EEE}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.after{position:absolute;inset:0}
.serif{font-family:'Instrument Serif',Georgia,serif}
.ic{width:14px;height:14px;flex:none}
.big{width:30px;height:30px}
.glass{position:absolute;background:rgba(255,255,255,.82);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.7);border-radius:14px;box-shadow:0 18px 40px -14px rgba(20,24,40,.35),0 2px 6px rgba(20,24,40,.08)}
.glass.dark{background:rgba(20,22,40,.72);color:#fff;border-color:rgba(255,255,255,.14)}
.ph{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#5B6070;margin-bottom:8px}
.dark .ph{color:#B9BEE0}
.panel{width:168px;padding:13px 14px;top:50%;transform:translateY(-50%)}
.panel.r{right:16px}.panel.sm{width:150px}
.sl{display:grid;grid-template-columns:1fr auto;gap:5px 6px;font-size:11px;font-weight:600;margin:6px 0 10px}
.sl b{font-weight:800;color:#3F51D6;font-variant-numeric:tabular-nums}
.sl i{grid-column:1/-1;height:5px;border-radius:9px;background:rgba(0,0,0,.09);position:relative}
.sl i::before{content:"";position:absolute;inset:0 calc(100% - var(--p)) 0 0;border-radius:9px;background:linear-gradient(90deg,#6E8BFF,#3F51D6)}
.sl i::after{content:"";position:absolute;left:var(--p);top:50%;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.3);transform:translate(-50%,-50%)}
.handle{position:absolute;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.08)}
.handle i{position:absolute;top:50%;left:50%;width:30px;height:30px;border-radius:50%;background:#fff;transform:translate(-50%,-50%);box-shadow:0 4px 14px rgba(0,0,0,.25)}
.handle i::before{content:"‹ ›";position:absolute;inset:0;display:grid;place-items:center;font-size:13px;font-weight:800;color:#333;letter-spacing:2px}
.tag{position:absolute;top:14px;font-size:10px;font-weight:800;letter-spacing:.04em;padding:5px 9px;border-radius:99px;background:rgba(15,18,30,.6);color:#fff;backdrop-filter:blur(6px)}
.tag.l{left:14px}.tag.r{right:14px;background:rgba(255,255,255,.88);color:#1A1C22}
.pill{position:absolute;display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;padding:7px 11px;border-radius:99px;background:rgba(255,255,255,.9);box-shadow:0 8px 22px -8px rgba(0,0,0,.3);backdrop-filter:blur(8px)}
.pill.dark{background:rgba(16,18,32,.72);color:#fff}
.pill.tl{top:16px;left:16px}.pill.bl{bottom:16px;left:16px}.pill.br{bottom:16px;right:16px}.pill.bc{bottom:16px;left:50%;transform:translateX(-50%)}
.checker{position:absolute;inset:0;background:repeating-conic-gradient(#E4E6EA 0 25%,#fff 0 50%) 0 0/18px 18px}
.cut{position:absolute;bottom:0;left:50%;height:96%;transform:translateX(-50%);filter:drop-shadow(0 14px 18px rgba(0,0,0,.22))}
.shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.55),rgba(0,0,0,0) 65%)}
.ttl{position:absolute;left:24px;bottom:58px;color:#fff;line-height:.95}
.ttl span{font-size:46px;display:block;text-shadow:0 2px 16px rgba(0,0,0,.25)}
.ttl em{font-style:italic}
.ttl small{display:block;font-size:12px;margin-top:6px;opacity:.9}
.chips{position:absolute;left:24px;bottom:18px;display:flex;gap:6px}
.chips span{font-size:11px;padding:5px 10px;border-radius:99px;background:rgba(255,255,255,.22);color:#fff;backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.35)}
.chips span.on{background:#fff;color:#111}
.sizes{position:absolute;inset:24px 26px 26px;display:flex;gap:14px;align-items:flex-end;justify-content:center}
.sizes figure{height:var(--h,100%);position:relative;border-radius:10px;overflow:hidden;box-shadow:0 14px 30px -12px rgba(0,0,0,.35);background:#fff;flex:none}
.grid.g4{grid-template-columns:1.3fr 1fr 1fr}
.sizes img{width:100%;height:100%;object-fit:cover;display:block}
.sizes figcaption{position:absolute;left:6px;bottom:6px;font-size:9px;font-weight:800;padding:3px 6px;border-radius:6px;background:rgba(255,255,255,.92)}
.grid{position:absolute;inset:18px;display:grid;gap:8px;grid-template-columns:1.3fr 1fr;grid-template-rows:1fr 1fr}
.grid span{border-radius:12px;overflow:hidden;box-shadow:0 8px 20px -10px rgba(0,0,0,.3);background:#fff}
.grid img{width:100%;height:100%;object-fit:var(--fit,cover);display:block}
.grid.g4 span:first-child{grid-row:1/3}
.grid.g4 span:nth-child(2){grid-column:2/4}
.grid.g3 span:first-child{grid-row:1/3}
.grid.g6{grid-template-columns:repeat(3,1fr)}
.grid.g4[style*="contain"]{grid-template-columns:repeat(4,1fr);grid-template-rows:1fr}
.grid.g4[style*="contain"] span:first-child{grid-row:auto}
.grid.g4[style*="contain"] span:nth-child(2){grid-column:auto}
.grid.g4[style*="contain"] span{background:transparent;box-shadow:none}
.grid.g4[style*="contain"] img{filter:drop-shadow(0 10px 16px rgba(0,0,0,.25))}
.card-t{position:absolute;left:34px;top:50%;transform:translateY(-50%);background:#FBF6EC;border-radius:14px;padding:18px 22px;box-shadow:0 18px 40px -12px rgba(0,0,0,.4)}
.card-t span,.card-t em{display:block;font-size:34px;line-height:1}.card-t em{font-style:italic;color:#B5532F}
.card-t small{font-size:10px;color:#6B6155;margin-top:8px;display:block}
.fonts{position:absolute;inset:34px 40px 64px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.fonts span{display:grid;place-items:center;font-size:44px;color:#fff;border-radius:14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.fonts span:first-child{background:#fff;color:#1F2340}
.brand{left:50%;top:50%;transform:translate(-50%,-50%);width:220px;padding:14px 16px}
.sw{display:flex;gap:7px;margin-bottom:10px}.sw i{flex:none;width:30px;height:30px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}
.sw.big{position:absolute;right:30px;bottom:30px}.sw.big i{width:42px;height:42px;margin-left:-10px;border:3px solid #fff}
.aa{display:flex;gap:14px;font-size:30px;margin-bottom:8px}.aa span:last-child{font-weight:800}
.logo b{font-weight:800;letter-spacing:.2em;font-size:13px}.logo small{font-size:9px;margin-left:4px;color:#666}
.yt{position:absolute;left:18px;bottom:18px}
.yt b{display:block;font-size:30px;font-weight:800;line-height:.98;color:#fff;background:#E2342D;padding:8px 12px;border-radius:8px;transform:rotate(-2deg);box-shadow:0 10px 24px rgba(0,0,0,.35)}
.yt span{position:absolute;right:-310px;bottom:-2px;font-size:10px;font-weight:700;background:rgba(0,0,0,.8);color:#fff;padding:3px 6px;border-radius:4px}
.form{left:22px;top:50%;transform:translateY(-50%);width:170px;padding:12px 14px}
.form label{display:block;font-size:9px;font-weight:700;color:#666;margin-top:7px}
.form label i{display:block;font-style:normal;font-size:11px;color:#111;background:#fff;border:1px solid #E2E4EA;border-radius:7px;padding:6px 8px;margin-top:3px}
.arrow{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.18);color:#3F51D6;z-index:3}
.arrow.lt{left:44%}
.mk{position:absolute;right:26px;top:50%;transform:translateY(-50%) rotate(3deg);height:84%;border-radius:8px;box-shadow:0 18px 34px -12px rgba(0,0,0,.4)}
.mk.l{left:28px;right:auto;transform:translateY(-50%) rotate(-3deg)}
.mk.r{right:22px;height:70%}
.inv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;text-align:center;padding:22px 18px;background:rgba(252,248,240,.94);border-radius:6px;box-shadow:0 20px 40px -12px rgba(0,0,0,.45);color:#3B2F25}
.inv small{display:block;font-size:9px;letter-spacing:.12em;text-transform:uppercase}
.inv span{display:block;font-size:32px;line-height:1.05;margin:8px 0}
.inv i{display:block;width:40px;height:1px;background:#B08A5B;margin:8px auto}
.inv.wed{background:rgba(255,255,255,.9)}
.inv.bday{background:#FFD84D;color:#1E1E1E;border-radius:16px;transform:translate(-50%,-50%) rotate(-3deg);left:70%}
.inv.bday b{font-size:30px;font-weight:800;display:block}
.wheels{left:16px;bottom:16px;padding:12px 14px;width:236px}
.wheels>div{display:flex;gap:10px}
.wheels span{width:62px;height:62px;border-radius:50%;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);position:relative;box-shadow:inset 0 0 0 3px #fff}
.wheels span::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(#fff 0,rgba(255,255,255,0) 70%)}
.wheels i{position:absolute;left:var(--x);top:var(--y);width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid #222;z-index:2;transform:translate(-50%,-50%)}
.wheels small{display:flex;gap:10px;font-size:9px;margin-top:6px}.wheels small b{width:62px;text-align:center}
.leak{position:absolute;inset:0;background:radial-gradient(60% 80% at 100% 0,rgba(255,120,40,.55),transparent 60%),radial-gradient(40% 60% at 0 100%,rgba(255,60,90,.35),transparent 60%);mix-blend-mode:screen}
.grain{position:absolute;inset:0;background:url(${BASE}assets/photos/landing/grain.webp);opacity:.35;mix-blend-mode:overlay}
.film{position:absolute;inset:0;border-top:14px solid #111;border-bottom:14px solid #111}
.film::before,.film::after{content:"";position:absolute;left:0;right:0;height:6px;background:repeating-linear-gradient(90deg,#EEE 0 8px,transparent 8px 18px);opacity:.85}
.film::before{top:-10px}.film::after{bottom:-10px}
.brush{position:absolute;width:44px;height:44px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.2),inset 0 0 0 9px rgba(255,255,255,.18);transform:translate(-50%,-50%)}
.histo{right:16px;bottom:16px;width:170px;padding:10px 12px}
.histo svg{width:100%;height:46px;display:block;margin-bottom:4px}
.stack3{position:absolute;left:26px;top:40px;width:150px;height:220px}
.stack3 img{position:absolute;width:150px;height:100px;object-fit:cover;border-radius:8px;border:3px solid #fff;box-shadow:0 10px 20px rgba(0,0,0,.35)}
.stack3 img:nth-child(1){top:0;transform:rotate(-5deg)}.stack3 img:nth-child(2){top:62px;left:14px;transform:rotate(3deg)}.stack3 img:nth-child(3){top:122px;transform:rotate(-2deg)}
.hdr-out{position:absolute;right:24px;top:50%;transform:translateY(-50%);width:220px}
.hdr-out img{width:100%;height:160px;object-fit:cover;border-radius:12px;border:4px solid #fff;box-shadow:0 18px 40px rgba(0,0,0,.45);display:block}
.hdr-out b{position:absolute;top:-10px;right:-8px;font-size:11px;background:#FFC83D;color:#222;padding:5px 9px;border-radius:99px}
.prod{position:absolute;left:50%;bottom:52px;height:200px;transform:translateX(-50%);border-radius:12px;object-fit:cover;width:150px;z-index:2}
.pshadow{position:absolute;left:50%;bottom:40px;width:200px;height:30px;transform:translateX(-40%);background:radial-gradient(closest-side,rgba(60,30,10,.45),transparent);filter:blur(4px)}
.caro{position:absolute;inset:40px 26px 52px;display:flex;gap:6px}
.caro span{flex:1;overflow:hidden;border-radius:10px;box-shadow:0 12px 24px -10px rgba(0,0,0,.35);position:relative}
.caro img{height:100%;object-fit:cover;display:block}
.dots{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);display:flex;gap:6px}.dots i{width:7px;height:7px;border-radius:50%;background:rgba(0,0,0,.2)}.dots i.on{background:#3F51D6;width:18px;border-radius:9px}
.play{position:absolute;left:50%;top:42%;width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.92);display:grid;place-items:center;transform:translate(-50%,-50%);color:#111;box-shadow:0 10px 30px rgba(0,0,0,.3)}
.play .ic{width:24px;height:24px;margin-left:4px}
.tl-bar{left:20px;right:20px;bottom:18px;padding:10px 12px;display:flex;align-items:center;gap:10px}
.tl-bar i{flex:1;height:5px;border-radius:9px;background:linear-gradient(90deg,#3F51D6 var(--p),rgba(0,0,0,.12) var(--p))}
.tl-bar small{font-size:10px;font-weight:700}
.linkbox{right:22px;top:40%;display:flex;align-items:center;gap:8px;padding:10px 12px;font-size:11px;width:220px}
.linkbox span{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#555}
.linkbox b{font-size:10px;background:#3F51D6;color:#fff;padding:5px 8px;border-radius:7px}
.browser{position:absolute;inset:22px 34px;background:#fff;border-radius:12px;box-shadow:0 20px 40px -14px rgba(0,0,0,.35);overflow:hidden}
.browser .bar{display:flex;align-items:center;gap:5px;padding:8px 10px;background:#F1F2F5;font-size:9px;color:#777}
.browser .bar i{width:8px;height:8px;border-radius:50%;background:#DADCE2}.browser .bar span{margin-left:10px;background:#fff;padding:3px 10px;border-radius:6px;flex:1}
.browser .bd{padding:12px 18px}
.emb{display:flex;align-items:center;gap:12px;padding:8px;border:1px solid #E6E8EE;border-radius:10px;margin:8px 0}
.emb img{height:96px;border-radius:6px}.emb b{font-size:10px;background:#111;color:#fff;padding:6px 9px;border-radius:8px}
.ln{display:block;height:5px;border-radius:4px;background:#E3E5EA;margin:7px 0}
.code{position:absolute;left:24px;top:50%;transform:translateY(-50%);font:12px/1.6 'Cascadia Code',Consolas,monospace;color:#D7DEEA;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);padding:14px 16px;border-radius:12px;white-space:pre}
.code em{color:#7DD3FC;font-style:normal}.code s{color:#FCA5A5;text-decoration:none}
.code.light{color:#273043;background:#fff;border-color:#E3E6ED;box-shadow:0 16px 34px -14px rgba(0,0,0,.25)}
.code.light em{color:#2563EB}
.code.term s{color:#86EFAC}
.code.diff s{color:#F87171}.code.diff em{color:#4ADE80}
.meme{position:absolute;left:0;right:0;text-align:center;font:900 30px/1 Impact,'Arial Black',sans-serif;color:#fff;-webkit-text-stroke:2px #000;letter-spacing:.02em}
.meme.t{top:14px}.meme.b{bottom:14px}
.framed{position:absolute;left:30px;top:30px;width:240px;height:240px;background:#fff;padding:18px;border-radius:22px;box-shadow:0 20px 40px -14px rgba(0,0,0,.4)}
.framed img{width:100%;height:100%;object-fit:cover;border-radius:14px;display:block}
.bna{position:absolute;inset:26px;display:flex;gap:10px}
.bna figure{flex:1;position:relative;border-radius:12px;overflow:hidden;box-shadow:0 14px 28px -12px rgba(0,0,0,.35)}
.bna img{width:100%;height:100%;object-fit:cover;display:block}
.bna figcaption{position:absolute;left:10px;top:10px;font-size:10px;font-weight:800;padding:4px 8px;border-radius:99px;background:rgba(255,255,255,.92)}
.pix{position:absolute;border-radius:10px;backdrop-filter:blur(9px);background:rgba(255,255,255,.08);border:2px dashed rgba(255,255,255,.8)}
.meta{right:16px;top:50%;transform:translateY(-50%);width:196px;padding:13px 14px}
.meta div{display:flex;justify-content:space-between;font-size:11px;padding:6px 0;border-top:1px solid rgba(0,0,0,.06)}
.meta.dark div{border-color:rgba(255,255,255,.1)}
.meta em{font-style:normal;font-weight:800;color:#D9480F;font-size:10px}
.meta.dark em{color:#FFB46B}
.meta b{display:block;margin-top:8px;text-align:center;font-size:11px;background:#1A1C22;color:#fff;border-radius:8px;padding:7px}
.warp{position:absolute;inset:0;width:100%;height:100%}
.rays{position:absolute;inset:0;background:conic-gradient(from 200deg at 72% 16%,transparent 0 10deg,rgba(255,230,170,.35) 14deg,transparent 22deg,rgba(255,230,170,.28) 30deg,transparent 40deg,rgba(255,230,170,.3) 48deg,transparent 60deg);mix-blend-mode:screen}
.lamp{position:absolute;width:30px;height:30px;border-radius:50%;background:radial-gradient(#FFF8D9,#FFC94D);box-shadow:0 0 40px 18px rgba(255,210,110,.6);transform:translate(-50%,-50%)}
.blend{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sel{font-size:11px;font-weight:700;border:1px solid #DDE0E8;border-radius:8px;padding:6px 8px;margin-bottom:8px;background:#fff}
.wm{position:absolute;right:26px;bottom:24px;font-family:'Instrument Serif',serif;font-size:20px;color:rgba(255,255,255,.92);text-shadow:0 1px 8px rgba(0,0,0,.4)}
.tb{display:grid;font-size:10px;border-radius:8px;overflow:hidden;border:1px solid #E1E4EA;background:#fff}
.tr{display:grid;grid-auto-flow:column;grid-auto-columns:1fr}
.tr span{padding:5px 7px;border-top:1px solid #EEF0F4;white-space:nowrap}
.tr:first-child span{font-weight:800;background:#F4F6FA;border-top:0}
.sheet{position:absolute;width:max-content;left:24px;top:50%;transform:translateY(-50%);width:156px;box-shadow:0 14px 30px -12px rgba(0,0,0,.3)}
.sheet .tr:first-child span{background:#1F9D57;color:#fff}
.fan{position:absolute;right:24px;top:50%;width:170px;height:220px;transform:translateY(-50%)}
.fan img{position:absolute;top:0;height:210px;border-radius:8px;box-shadow:0 14px 28px -10px rgba(0,0,0,.4)}
.fan img:nth-child(1){left:0;transform:rotate(-8deg)}.fan img:nth-child(2){left:24px;transform:rotate(-1deg)}.fan img:nth-child(3){left:48px;transform:rotate(6deg)}
.chart{left:50%;top:50%;transform:translate(-50%,-50%);width:300px;padding:14px 16px}
.bars{display:flex;align-items:flex-end;gap:12px;height:150px;border-bottom:1px solid #DDE0E8}
.bars i{flex:1;height:var(--h);border-radius:8px 8px 2px 2px;background:linear-gradient(180deg,#FF8A5B,#E2533A)}
.bars i:nth-child(even){background:linear-gradient(180deg,#7C8CFF,#4F5BD5)}
.qr{right:26px;top:50%;transform:translateY(-50%);width:150px;padding:14px;text-align:center}
.qrc{display:block;width:120px;height:120px;margin:0 auto 8px}
.qr b{font-size:11px}
/* paper pages */
.pg{position:absolute;width:190px;background:#fff;border-radius:6px;padding:16px 16px 18px;box-shadow:0 22px 40px -14px rgba(20,24,40,.45),0 1px 3px rgba(0,0,0,.08)}
.pg-h{display:block;font-size:12px;font-weight:800;margin-bottom:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg.c{left:50%;top:22px;transform:translateX(-50%);width:230px;min-height:300px}
.pg.c.tilt{transform:translateX(-50%) rotate(-3deg);top:30px}
.pg.l{left:30px;top:30px;min-height:290px}
.pg.r{right:30px;top:30px;min-height:290px}
.pg.sm{width:160px}
.pg.tall{min-height:300px}
.pg.blur{filter:blur(2.5px)}
.pg.in{position:static;width:auto;box-shadow:none;padding:10px;min-height:0}
.pg.flat{transform:none}
.badge{position:absolute;right:12px;bottom:14px;display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:800;padding:5px 9px;border-radius:7px;background:#EEF1FF;color:#3F51D6}
.badge.red{background:#E5322D;color:#fff;font-size:12px}
.badge.green{background:#E3F7EC;color:#167A47}
.badge.br{right:24px;bottom:24px}
.sign{margin-top:10px;border-top:1px dashed #CBD0DA;padding-top:4px}.sign svg{width:150px;height:44px;display:block}.sign small{font-size:9px;color:#888}
.files{position:absolute;left:26px;top:50%;transform:translateY(-50%);display:grid;gap:10px}
.files.v{left:auto;right:30px}
.doc{display:flex;align-items:center;gap:10px;width:150px;background:#fff;border-radius:10px;padding:9px 11px;font-size:11px;font-weight:600;box-shadow:0 10px 24px -10px rgba(0,0,0,.3)}
.doc b{font-size:9px;color:#fff;padding:4px 5px;border-radius:5px;background:#2B579A}
.doc.x b{background:#1F7244}.doc.p b{background:#E5322D}
.files.v .doc.p b{background:#E5322D}
.tree span{display:block;width:170px;background:#fff;border-radius:8px;padding:7px 12px;font:11px Consolas,monospace;box-shadow:0 6px 14px -8px rgba(0,0,0,.3);margin-left:18px}
.tree span.dir{margin-left:0;font-weight:800;background:#1F2340;color:#fff}
.phone{position:absolute;left:34px;top:22px;width:150px;height:290px;border-radius:26px;background:#111;padding:9px;box-shadow:0 24px 40px -12px rgba(0,0,0,.5)}
.phone .scr{position:relative;width:100%;height:100%;border-radius:18px;background:#3A3F48;padding:24px 12px;overflow:hidden}
.phone .corners{position:absolute;inset:18px 8px;border:2px solid #4ADE80;border-radius:6px}
.phone.home{left:50%;transform:translateX(-50%)}
.phone.home .scr{background:linear-gradient(160deg,#8EC5FC,#E0C3FC);display:grid;grid-template-columns:1fr 1fr;gap:14px;align-content:start;padding:30px 18px}
.app{height:50px;border-radius:14px;background:rgba(255,255,255,.55)}
.app.le{background:none;display:grid;justify-items:center;gap:4px}.app.le b{width:50px;height:50px;border-radius:14px;background:#0369DA;box-shadow:0 0 0 3px #fff}.app.le small{font-size:8px;font-weight:700}
.hl{position:absolute;height:14px;border-radius:3px;background:rgba(255,214,0,.5);font-size:9px;font-weight:700;padding:1px 4px;color:#3B3000;white-space:nowrap}
.hl.red{background:rgba(255,90,90,.22);color:#9B1C1C;outline:1.5px solid rgba(220,40,40,.6)}
.hl.green{background:rgba(40,200,120,.22);color:#0F6B3B;outline:1.5px solid rgba(20,150,80,.6)}
.find{position:absolute;right:14px;top:34px;padding:7px 10px;font-size:10px;font-weight:700;display:flex;gap:6px;align-items:center}
.scan{background:#F7F3EA;filter:contrast(.96)}
.vault{left:24px;top:50%;transform:translateY(-50%);width:168px;padding:12px 14px}
.vault div{font-size:10px;margin:6px 0}.vault span{display:block;color:#777;font-size:9px}.vault b{font-size:11px}
.fld{display:block;font-size:10px;border:1.5px solid #CBD3F0;border-radius:6px;padding:6px 8px;margin:8px 0;color:#9AA2B8}
.fld.on{border-color:#3F51D6;color:#1A1C22;background:#F3F5FF;font-weight:700}
.fld.sig{height:40px;border-style:dashed;color:#3F51D6}
.tick{display:flex;align-items:center;gap:7px;font-size:10px;margin:8px 0}.tick em{width:15px;height:15px;border-radius:4px;border:1.5px solid #3F51D6;display:grid;place-items:center;font-style:normal;font-size:10px;color:#fff}.tick em:not(:empty){background:#3F51D6}
.mini{margin:8px 0;font-size:9.5px}
.bill .tb{margin-top:6px}
.tot{display:flex;justify-content:space-between;align-items:baseline;margin-top:10px;padding-top:8px;border-top:2px solid #1A1C22;font-size:10px}
.tot b{font-size:15px;font-weight:800}
.gapl{display:block;height:12px}
.accept{position:absolute;right:14px;bottom:-12px;font-size:10px;font-weight:800;background:#1FA971;color:#fff;padding:7px 11px;border-radius:99px;box-shadow:0 8px 18px -6px rgba(31,169,113,.6)}
.hlt .tr:not(:first-child) span{background:rgba(31,169,113,.12)}
.xls{position:absolute;right:26px;top:50%;transform:translateY(-50%);width:170px}
.xls .tb{box-shadow:0 18px 34px -12px rgba(0,0,0,.35)}
.xls .tr:first-child span{background:#1F7244;color:#fff}
.xls .badge{bottom:-14px;right:-8px}
.verdict{right:22px;top:50%;transform:translateY(-50%);width:180px;padding:16px;text-align:center;color:#167A47}
.verdict b{display:block;font-size:16px;margin:6px 0 4px;color:#1A1C22}.verdict small{font-size:10px;color:#555}
.bar{position:absolute;left:16px;height:11px;background:#111;border-radius:2px}
.steps{right:18px;bottom:22px;padding:10px 12px;display:grid;gap:6px}
.steps span{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:600}.steps .ic{color:#1FA971}
.lockbox{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:150px;padding:18px;border-radius:18px;background:rgba(18,26,58,.82);backdrop-filter:blur(8px);color:#fff;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,.4)}
.lockbox span{display:block;margin-top:8px;font-size:18px;letter-spacing:.2em}
.pack{position:absolute;left:50%;top:22px;width:230px;height:300px;transform:translateX(-50%)}
.pack .pg{width:200px;min-height:260px}
.pack .p3{left:40px;top:0;transform:rotate(6deg)}.pack .p2{left:22px;top:6px;transform:rotate(2deg)}
.pack .cover{left:0;top:14px;transform:rotate(-3deg)}
.cover small{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:#888}.cover b{display:block;font-size:17px;margin:4px 0 10px}
.cover span{display:flex;justify-content:space-between;font-size:10px;padding:5px 0;border-bottom:1px dotted #CCD}.cover em{font-style:normal}.cover i{font-style:normal;color:#888}
.stamp{position:absolute;right:10px;bottom:40px;transform:rotate(-12deg);border:3px solid #D9480F;color:#D9480F;font-weight:900;font-size:18px;letter-spacing:.08em;padding:6px 12px 4px;border-radius:8px;text-align:center;background:rgba(255,255,255,.6)}
.stamp small{display:block;font-size:8px;letter-spacing:.02em;font-weight:700}
.stamp.blue{border-color:#3F51D6;color:#3F51D6;bottom:auto;top:20px}
.receipt{right:22px;top:50%;transform:translateY(-50%);width:190px;padding:14px}
.receipt code{display:block;font:700 13px Consolas,monospace;letter-spacing:.04em;background:#F2F4F8;border-radius:8px;padding:8px;margin-bottom:8px}
.receipt span{display:flex;gap:6px;align-items:center;font-size:11px;color:#167A47;font-weight:700}
.flow{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;padding:0 20px 20px}
.flow span{width:96px;height:112px;background:#fff;border-radius:14px;box-shadow:0 14px 28px -12px rgba(0,0,0,.3);display:grid;place-items:center;align-content:center;gap:8px;font-size:12px;font-weight:700;transform:translateY(calc(var(--i) * 6px - 9px))}
.flow b{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#3F51D6;color:#fff;font-size:13px}
.flow.sm{inset:auto 20px 20px auto;width:auto;padding:0}.flow.sm span{width:80px;height:70px;transform:none;font-size:10px}
.fanp{position:absolute;right:26px;top:24px;width:200px;height:260px}
.fanp .pg{width:170px;min-height:230px;padding:14px}
.fanp .pg:nth-child(1){left:30px;top:0;transform:rotate(7deg)}.fanp .pg:nth-child(2){left:15px;top:6px;transform:rotate(2deg)}.fanp .pg:nth-child(3){left:0;top:14px;transform:rotate(-4deg)}
.wmk{position:absolute;left:50%;top:55%;transform:translate(-50%,-50%) rotate(-28deg);font-size:15px;font-weight:800;color:rgba(229,50,45,.45);white-space:nowrap}
.gauge{right:26px;top:50%;transform:translateY(-50%);width:180px;padding:16px;text-align:center}
.gauge svg{width:140px;height:80px}.gauge b{display:block;font-size:26px;font-weight:800;margin-top:-26px}.gauge small{font-size:10px;color:#666}
.pack3{position:absolute;left:50%;top:26px;width:260px;height:290px;transform:translateX(-50%)}
.pack3 .pg{width:200px;min-height:230px;padding:14px}
.pack3 .pg:nth-child(1){left:60px;top:0;transform:rotate(5deg)}.pack3 .pg:nth-child(2){left:30px;top:12px;transform:rotate(1deg)}.pack3 .pg:nth-child(3){left:0;top:26px;transform:rotate(-3deg)}
.pack3.wide{width:300px}
.copy{position:absolute;right:10px;top:12px;font-size:8px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:#B5532F}
.bates{position:absolute;right:12px;bottom:10px;font:700 10px Consolas,monospace;color:#1A1C22;background:#FFF4C2;padding:2px 6px;border-radius:3px}
.boxes{position:absolute;left:34px;bottom:40px;width:170px;height:200px}
.boxes i{position:absolute;background:linear-gradient(135deg,#D8B88E,#B88E5E);border-radius:6px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08),0 10px 20px -8px rgba(0,0,0,.35)}
.boxes i::after{content:"";position:absolute;left:46%;top:0;bottom:0;width:10px;background:rgba(255,255,255,.35)}
.boxes i:nth-child(1){left:0;bottom:0;width:110px;height:90px}.boxes i:nth-child(2){left:90px;bottom:0;width:80px;height:70px}.boxes i:nth-child(3){left:20px;bottom:90px;width:90px;height:72px}
.big-n{position:absolute;right:34px;top:50%;transform:translateY(-50%);text-align:right;line-height:.9}
.big-n b{font-size:86px;font-weight:800;letter-spacing:-.04em;background:linear-gradient(180deg,#1A1C22,#3F51D6);-webkit-background-clip:text;color:transparent}
.big-n span{display:block;font-size:22px;font-weight:800;color:#3F51D6}
.big-n small{display:inline-block;margin-top:12px;font-size:11px;font-weight:700;background:#fff;padding:6px 10px;border-radius:99px;box-shadow:0 6px 16px -6px rgba(0,0,0,.25)}
.edit{position:absolute;left:16px;right:16px;font-size:12px;padding:6px 8px;border:1.5px solid #3F51D6;border-radius:6px;background:#F3F5FF}
.edit u{text-decoration:none;background:rgba(63,81,214,.2)}
.edit i{display:inline-block;width:1.5px;height:13px;background:#3F51D6;vertical-align:middle;margin-left:1px}
.kit{right:28px;top:50%;transform:translateY(-50%);width:150px;padding:18px;text-align:center;color:#1D3557}
.kit b{display:block;font-size:16px;margin-top:6px}.kit small{font-size:10px;color:#555}
.store{left:50%;top:50%;transform:translate(-50%,-50%);width:280px;padding:14px 16px}
.store div{display:grid;grid-template-columns:1fr auto auto;gap:12px;font-size:11px;padding:7px 0;border-top:1px solid rgba(0,0,0,.06)}
.store b{font-weight:700;color:#555}.store em{font-style:normal;font-weight:800;color:#D9480F;font-size:10px}
.store .meter{display:block;border:0}.store .meter i{display:block;height:7px;border-radius:9px;background:linear-gradient(90deg,#3F51D6 var(--p),rgba(0,0,0,.08) var(--p))}
.themes{position:absolute;inset:30px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.themes span{border-radius:14px;background:var(--b);box-shadow:0 10px 22px -12px rgba(0,0,0,.35);position:relative;padding:12px;font-size:11px;font-weight:800;color:var(--a);display:flex;align-items:flex-end}
.themes span::before{content:"";position:absolute;left:12px;top:12px;width:40%;height:8px;border-radius:6px;background:var(--a)}
.themes span::after{content:"";position:absolute;right:12px;top:12px;width:22px;height:22px;border-radius:50%;background:var(--a);opacity:.35}
.lic{left:50%;top:50%;transform:translate(-50%,-50%);width:290px;padding:14px 16px}
.lic div{display:flex;justify-content:space-between;font-size:11px;padding:7px 0;border-top:1px solid rgba(0,0,0,.06)}.lic em{font-style:normal;font-weight:800;font-size:10px;color:#3F51D6;background:#EEF1FF;padding:2px 7px;border-radius:99px}
.counter{right:22px;top:50%;transform:translateY(-50%);width:170px;padding:16px;text-align:center}
.counter small{font-size:10px;color:#555;font-weight:700}.counter b{display:block;font-size:64px;font-weight:800;line-height:1;color:#1FA971}.counter span{font-size:11px;font-weight:700}
.chat{right:22px;bottom:26px;width:220px;padding:12px 14px;font-size:11px}
.chat p{line-height:1.4}.chat b{color:#A5B4FC;margin-right:4px}
.chat em{display:inline-block;margin-top:10px;font-style:normal;font-weight:800;font-size:10px;background:#fff;color:#111;padding:5px 9px;border-radius:7px}
.cursor{position:absolute;left:-90px;top:-80px;width:16px;height:16px;background:#A5B4FC;clip-path:polygon(0 0,100% 60%,55% 62%,35% 100%)}
.md{font-family:Consolas,monospace}.mdh{display:block;font:800 12px Consolas,monospace;color:#3F51D6;margin-bottom:6px}
`;

function html(spec) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}${CSS2}</style></head><body><div id="c">${SC[spec.k](spec)}</div></body></html>`;
}

(async () => {
  const only = process.argv.slice(2);
  const ids = Object.keys(SPECS).filter((id) => !only.length || only.includes(id));
  // No photo twice: the drawing can reuse a maker picture, but a stock photo belongs to one card.
  const seen = new Map();
  for (const id of Object.keys(SPECS)) {
    const s = SPECS[id];
    for (const p of [s.p].concat(s.ps || [])) { if (!p || !p.includes('/stock/')) continue; if (seen.has(p) && !(s.k === 'paper' && id === 'hdr-merge')) console.log('WARN photo reused', p, seen.get(p), id); seen.set(p, id); }
  }
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 480, height: 300 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  await p.goto(BASE + 'assets/data/site.json');
  p.on('requestfailed', (r) => console.log('missing', r.url()));
  p.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  for (const id of ids) {
    await p.setContent(html(SPECS[id]), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    await p.waitForFunction(() => !document.querySelector('[data-wait]'), null, { timeout: 60000 });   /* a card that draws itself (photo to art) */
    await p.screenshot({ path: path.join(TMP, id + '.png'), clip: { x: 0, y: 0, width: 480, height: 300 } });
    process.stdout.write(id + ' ');
  }
  await b.close();
  // Save as WebP (Pillow; quality 80 keeps text crisp at 2x and each card near 25 KB).
  require('child_process').execFileSync('python', ['-c', `
import sys,os
from PIL import Image
for i in sys.argv[3:]:
  Image.open(os.path.join(sys.argv[1], i + '.png')).convert('RGB').save(os.path.join(sys.argv[2], i + '.webp'), 'WEBP', quality=80, method=6)
`, TMP, OUT].concat(ids), { stdio: 'inherit' });
  console.log('\nrendered', ids.length);
})().catch((e) => { console.error(e); process.exit(1); });

module.exports = { SPECS };
