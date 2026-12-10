'use strict';
/* Renders /licenses/ ("Open-source licences") in the site's page-kit design (le-kit.css, pages.css, the shared hero and
 * contents list in assets/css/le-page-nav.css + assets/js/le-page-nav.js, then assets/css/legal.css, assets/js/le-legal.js). Input: the section HTML build.js makes from assets/vendor/LICENSES.md (the intro paragraph, then
 * <section class="card" id="..."> blocks with h2/h3/p/ul and <div class="tbl"> tables) and the shared footer block to keep.
 * Every table row becomes one row of the new tables and every paragraph and link is kept; long notes fold into <details>.
 *   const { render } = require('./render'); const out = render(sectionsHtml, footerBlock); // out.html, out.rowCount
 */
const P = {
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-3.5-3.5"/>',
  code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
  type: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
  map: '<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  package: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  scale: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="m14.3 8 5.7 9.9M9.7 8h11.4M7.4 12l5.7-9.9M9.7 16 4 6.1M14.3 16H2.9M16.6 12l-5.7 9.9"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5 2.5 2.5 0 0 0 6.5 24"/><path d="M8 7h8M8 11h6"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  cube: '<path d="M21 16V8l-9-5-9 5v8l9 5z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'
};
function icon(name, extra) {
  return '<svg data-icon="' + name + '"' + (extra ? ' ' + extra : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + '</svg>';
}
const THEME_INIT = `<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}</script>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Section ids already published under a shorter name keep it (the markdown heading's slug is longer). */
const ID_ALIAS = { 'map-data-online-not-bundled': 'map-data' };

function render(main, footer) {
/* ---- parse ---- */
const intro = (main.match(/<p>([\s\S]*?)<\/p>\s*<section/) || [])[1];
if (!intro) throw new Error('intro paragraph not found');
const sections = [];
const secRe = /<section class="card([^"]*)" id="([^"]+)">([\s\S]*?)<\/section>/g;
let s;
while ((s = secRe.exec(main))) {
  const sec = { cls: s[1].trim(), id: ID_ALIAS[s[2]] || s[2], blocks: [] };
  const tok = /<h2>([\s\S]*?)<\/h2>|<h3( id="[^"]+")?>([\s\S]*?)<\/h3>|<p( class="[^"]+")?>([\s\S]*?)<\/p>|<div class="tbl">([\s\S]*?)<\/div>|<ul>([\s\S]*?)<\/ul>/g;
  let t;
  while ((t = tok.exec(s[3]))) {
    if (t[1] != null) sec.title = t[1].trim();
    else if (t[3] != null) sec.blocks.push({ k: 'h3', id: (t[2] || '').replace(/^ id="|"$/g, ''), html: t[3].trim() });
    else if (t[5] != null) sec.blocks.push({ k: 'p', cls: (t[4] || '').replace(/^ class="|"$/g, ''), html: t[5].trim() });
    else if (t[6] != null) {
      const th = [...t[6].matchAll(/<th>([\s\S]*?)<\/th>/g)].map((x) => x[1]);
      const rows = [...t[6].matchAll(/<tr>(<td>[\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((x) => x[1]));
      sec.blocks.push({ k: 'table', th, rows });
    } else if (t[7] != null) sec.blocks.push({ k: 'ul', html: t[7] });
  }
  sections.push(sec);
}
const rowCount = sections.reduce((n, x) => n + x.blocks.filter((b) => b.k === 'table').reduce((a, b) => a + b.rows.length, 0), 0);

/* ---- licence families ---- */
const FAM = [
  ['mit', 'MIT', /\bMIT\b/], ['apache', 'Apache-2.0', /Apache/], ['bsd', 'BSD', /BSD/], ['isc', 'ISC', /\bISC\b/],
  ['ofl', 'OFL-1.1', /OFL|Open Font License/], ['cc0', 'CC0', /CC0/], ['ccbysa', 'CC BY-SA', /CC BY-SA/], ['odbl', 'ODbL', /ODbL|Open Database/],
  ['lgpl', 'LGPL', /LGPL/], ['pixabay', 'Pixabay', /Pixabay Content License/], ['pexels', 'Pexels', /Pexels License/], ['own', 'Own work', /^(Own work|JustEdit|same terms|original artwork)/i]
];
const LABEL = Object.fromEntries(FAM.map((f) => [f[0], f[1]]));
function primary(text) {
  const plain = text.replace(/<[^>]+>/g, '');
  if (/LGPL/.test(plain)) return 'lgpl';
  if (/^(Own work|JustEdit|same terms|original artwork)/i.test(plain)) return 'own';
  let best = null, at = Infinity;
  FAM.forEach(([k, , r]) => { const m = plain.match(r); if (m && m.index < at) { at = m.index; best = k; } });
  if (!best) throw new Error('no family for ' + plain);
  return best;
}
/* Sections without a table are one item each; their families are stated by the section text. */
const SEC_FAM = { '3d-objects': ['cc0', 'own'], 'map-data': ['odbl'], 'editor-font-library': ['ofl', 'apache'], 'raw-and-hdr-research-code-our-own-no-third-party-code': ['own'] };

/* ---- groups ---- */
const GROUPS = [
  { id: 'g-code', name: 'Code libraries', ic: 'code', secs: ['javascript', 'colour-profile-pdf-a-output-intent', 'raw-and-hdr-research-code-our-own-no-third-party-code'] },
  { id: 'g-fonts', name: 'Fonts', ic: 'type', secs: ['ui-fonts-site-chrome', 'editor-font-library'] },
  { id: 'g-models', name: 'AI models and language data', ic: 'cpu', secs: ['models'] },
  { id: 'g-art', name: 'Icons, illustrations and 3D', ic: 'image', secs: ['icons-emoji-stickers', 'illustrations', '3d-objects'] },
  { id: 'g-online', name: 'Online data', ic: 'map', secs: ['map-data'] },
  { id: 'g-optional', name: 'Optional modules', ic: 'package', secs: ['libraw', 'libheif', 'lensfun'] }
];
const byId = Object.fromEntries(sections.map((x) => [x.id, x]));
const used = new Set(GROUPS.flatMap((g) => g.secs));
sections.forEach((x) => { if (!used.has(x.id)) throw new Error('section not grouped: ' + x.id); });
GROUPS.forEach((g) => g.secs.forEach((id) => { if (!byId[id]) throw new Error('missing section ' + id); }));
const SHORT = { 'raw-and-hdr-research-code-our-own-no-third-party-code': 'RAW and HDR research code', 'colour-profile-pdf-a-output-intent': 'Colour profile (PDF/A)', 'libraw': 'Camera RAW support (LibRaw)', 'libheif': 'HEIC photo support (libheif)', 'lensfun': 'Lens correction database (lensfun)', 'map-data': 'Map data', 'ui-fonts-site-chrome': 'UI fonts', 'models': 'Models' };
/* One icon per contents item (the shared contents list gives every item a number and an icon). */
const ITEM_IC = { javascript: 'code', 'colour-profile-pdf-a-output-intent': 'palette', 'raw-and-hdr-research-code-our-own-no-third-party-code': 'aperture', 'ui-fonts-site-chrome': 'type', 'editor-font-library': 'book', models: 'cpu', 'icons-emoji-stickers': 'smile', illustrations: 'image', '3d-objects': 'cube', 'map-data': 'map', libraw: 'camera', libheif: 'image', lensfun: 'aperture' };
const itemCount = (x) => { const r = x.blocks.filter((b) => b.k === 'table').reduce((a, b) => a + b.rows.length, 0); return r || 1; };

/* ---- counts ---- */
const famCount = {};
sections.forEach((x) => {
  const tabs = x.blocks.filter((b) => b.k === 'table');
  if (!tabs.length) (SEC_FAM[x.id] || []).forEach((f) => { famCount[f] = (famCount[f] || 0) + 1; });
  tabs.forEach((b) => b.rows.forEach((r) => { const col = b.th.findIndex((h) => /^Licen[cs]e$/i.test(h)); const f = primary(r[col]); famCount[f] = (famCount[f] || 0) + 1; }));
});
const totalItems = sections.reduce((n, x) => n + itemCount(x), 0);

/* ---- render ---- */
const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
/* ---- file facts: sizes and sha256 fingerprints ----
 * LICENSES.md writes a file's size and fingerprint inline, in the name ("(..., 15,737,423 bytes, sha256 `...`)") and again
 * for the upstream file in the source ("Source fp32 `x.onnx` (99,060,839 bytes, sha256 `...`)"). On the page each fact is
 * shown once: the name cell keeps a clean name plus a short descriptor, the shipped file's size and fingerprint sit on one
 * quiet mono line under it, and the upstream files' fingerprints move into "Files and notes". Nothing is dropped. */
const HEX = /^[0-9a-f]{64}$/;
const mb = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
function hashHtml(h) {
  if (!HEX.test(h)) return `<code class="lg-hash lg-hash--part" title="Shortened in the source list">${esc(h)}</code>`;
  return `<button type="button" class="lg-hash" data-lg-copy="${h}" title="sha256 ${h}" aria-label="Copy the full sha256 fingerprint">` +
    `<span>${h.slice(0, 8)}…${h.slice(-6)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg></button>`;
}
function factsHtml(f, cls) {
  const bits = [];
  if (f.size) bits.push(`<span${f.bytes ? ` title="${f.bytes.toLocaleString('en-GB')} bytes"` : ''}>${esc(f.size)}</span>`);
  if (f.file) bits.push(`<span class="lg-facts-file">${f.file}</span>`);
  if (f.sha) bits.push(`<span class="lg-facts-sha"><span class="lg-facts-k">sha256</span> ${hashHtml(f.sha)}</span>`);
  return bits.length ? `<span class="${cls}">${bits.join('<i aria-hidden="true">·</i>')}</span>` : '';
}
/* Drops separators left behind when facts are lifted out; entities (&quot; &amp;) are shielded so their ";" survives. */
function tidy(s) {
  const ent = [];
  s = s.replace(/&#?\w+;/g, (e) => '\u0001' + (ent.push(e) - 1) + '\u0002');
  s = s.replace(/\s*([,;])(\s*[,;])+/g, '$1').replace(/^[\s,;]+|[\s,;]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  return s.replace(/\u0001(\d+)\u0002/g, (x, i) => ent[+i]);
}
/* The last bracketed group that closes the string, brackets inside it allowed ("Depth map (finer)"). */
function trailingParen(html) {
  const t = html.replace(/\s+$/, '');
  if (!t.endsWith(')')) return null;
  let d = 0;
  for (let i = t.length - 1; i >= 0; i--) {
    if (t[i] === ')') d++;
    else if (t[i] === '(' && --d === 0) return [t.slice(0, i).trim(), t.slice(i + 1, -1)];
  }
  return null;
}
/* Name cell: a trailing "(...)" that carries a size or fingerprint is split into a descriptor and file facts. */
function splitName(html) {
  const p = trailingParen(html);
  if (!p || !/\d bytes|sha256 <code>|\d MB\b/.test(p[1])) return { name: html, desc: '', facts: null };
  const m = [null, p[0], p[1]];
  let c = m[2].replace(/&quot;(.*?)&quot;/g, '“$1”'); const f = {};
  c = c.replace(/([\d,]+) bytes/, (x, n) => { f.bytes = +n.replace(/,/g, ''); f.size = mb(f.bytes); return ''; });
  c = c.replace(/sha256 <code>([^<]+)<\/code>/, (x, h) => { f.sha = h; return ''; });
  if (!f.bytes) c = c.replace(/((?:[\d.]+(?: MB)?(?:, | and | \+ ))*[\d.]+ MB)(?: ONNX(?: export)?)?/, (x, s) => { f.size = s; return ''; });
  c = c.replace(/<code>([^<]+\.(?:onnx|tflite|pth|task))<\/code>/, (x) => { f.file = x; return ''; });
  c = tidy(c).replace(/(^|[,;]\s*)ONNX$/, '');
  return { name: m[1].trim(), desc: tidy(c), facts: f };
}
/* Source cell: every "(... bytes, sha256 ...)" moves to the upstream list; any other words in the brackets stay. */
function splitSource(html) {
  const up = [];
  const out = html.replace(/(<code>[^<]+<\/code>)?\s*\(([^()]*(?:bytes|sha256)[^()]*)\)/g, (x, file, c) => {
    const f = { file: file || '' };
    c = c.replace(/([\d,]+) bytes/, (y, n) => { f.bytes = +n.replace(/,/g, ''); f.size = mb(f.bytes); return ''; });
    c = c.replace(/sha256 <code>([^<]+)<\/code>/, (y, h) => { f.sha = h; return ''; });
    up.push(f);
    const rest = tidy(c);
    return (file ? file : '') + (rest ? ' (' + rest + ')' : '');
  });
  return { html: out, up };
}

function renderTable(b, secId) {
  const col = (re) => b.th.findIndex((h) => re.test(h));
  const cName = 0, cVer = col(/^Version$/), cLic = col(/^Licen[cs]e$/i), cFiles = col(/^Files$/), cSrc = col(/^Source$/);
  const nameHead = b.th[0];
  const rows = b.rows.map((r) => {
    const fam = primary(r[cLic]);
    const licTxt = strip(r[cLic]);
    const pillOnly = licTxt === LABEL[fam] || licTxt === 'Apache-2.0' || licTxt === 'MIT' || licTxt === 'ISC' || licTxt === 'SIL Open Font License 1.1' || licTxt === 'BSD-3-Clause' || licTxt === 'BSD-2-Clause' || licTxt === 'CC0 1.0';
    const pillText = /^BSD-[23]-Clause$/.test(licTxt) ? licTxt : LABEL[fam];
    const nm = splitName(r[cName]);
    const src = splitSource(cSrc >= 0 ? r[cSrc] : '');
    const ver = cVer >= 0 && strip(r[cVer]) ? `<span class="lg-ver">${/^\d/.test(strip(r[cVer])) ? 'v' + r[cVer] : r[cVer]}</span>` : '';
    const desc = nm.desc ? `<span class="lg-desc">${nm.desc}</span>` : '';
    const facts = nm.facts ? factsHtml(nm.facts, 'lg-facts') : '';
    const upstream = src.up.length ? `<p class="lg-up-h">Upstream files</p><ul class="lg-up">${src.up.map((f) => `<li>${factsHtml(f, 'lg-facts')}</li>`).join('')}</ul>` : '';
    const filesTxt = cFiles >= 0 && strip(r[cFiles]) ? `<p>${r[cFiles]}</p>` : '';
    const files = filesTxt || upstream ? `<details class="lg-files"><summary>Files and notes</summary><div>${filesTxt}${upstream}</div></details>` : '';
    return `<tr data-lic="${fam}"><th scope="row"><span class="lg-name">${nm.name}</span>${desc}${ver}${facts}${files}</th>` +
      `<td data-label="Licence"><span class="lg-pill" data-lic="${fam}">${esc(pillText)}</span>${pillOnly ? '' : `<span class="lg-lic-full">${r[cLic]}</span>`}</td>` +
      `<td data-label="Source" class="lg-src">${src.html}</td></tr>`;
  }).join('\n');
  return `<div class="lg-table-wrap"><table class="lg-table lg-ltable">
                <thead><tr><th scope="col">${nameHead === 'Name' ? 'Component' : nameHead}</th><th scope="col">Licence</th><th scope="col">Source</th></tr></thead>
                <tbody>
${rows}
                </tbody>
              </table></div>`;
}
function renderSection(x, g) {
  const tabs = x.blocks.filter((b) => b.k === 'table');
  const isRaw = x.id === 'libraw' || x.id === 'libheif' || x.id === 'lensfun';
  const fams = tabs.length ? '' : ` data-lic="${(SEC_FAM[x.id] || []).join(' ')}"`;
  let out = '', firstP = true, notes = [];
  const flushNotes = () => {
    if (!notes.length) return;
    out += `              <details class="lg-more"><summary>${notes.length === 1 ? 'More detail' : 'More detail (' + notes.length + ' notes)'}</summary><div>\n${notes.join('\n')}\n              </div></details>\n`;
    notes = [];
  };
  x.blocks.forEach((b, i) => {
    if (b.k === 'table') { flushNotes(); out += '              ' + renderTable(b, x.id) + '\n'; return; }
    if (b.k === 'h3') { flushNotes(); out += `              <h3${b.id ? ' id="' + b.id + '"' : ''}${b.id ? '' : ' class="lg-h3"'}>${b.html}</h3>\n`; firstP = true; return; }
    if (b.k === 'ul') { flushNotes(); out += `              <ul class="lg-list lg-offer">${b.html}</ul>\n`; return; }
    /* paragraphs: the first after a heading stays in view; long notes after it fold away (not in the RAW section: its wording is the licence notice). */
    const html = `                <p${b.cls ? ' class="' + b.cls + '"' : ''}>${b.html}</p>`;
    if (firstP || isRaw || !tabs.length || strip(b.html).length < 160) { flushNotes(); out += html.replace(/^ {16}/, '              ') + '\n'; firstP = false; }
    else notes.push(html);
  });
  flushNotes();
  const n = itemCount(x);
  return `
            <section class="lg-sec lg-lic${isRaw ? ' lg-lic--exception' : ''}" id="${x.id}" aria-labelledby="${x.id}-title" data-lg-sec${fams}>
              <div class="lg-sec-head"><p class="lg-num">${esc(g.name)}</p><span class="lg-count" data-lg-count>${n} ${n === 1 ? 'entry' : 'entries'}</span></div>
              <h2 id="${x.id}-title">${x.title}</h2>
${out}            </section>`;
}

const URL = 'https://justedit.io/licenses/';
const DESC = 'Every third-party library, font, AI model, icon set and illustration JustEdit includes, with its licence and source, and the source offer for the optional Camera RAW module.';
const ld = { '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebPage', '@id': URL, url: URL, name: 'Open-source licences', description: DESC, inLanguage: 'en', dateModified: '2026-11-23',
    isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: 'https://justedit.io/' }, breadcrumb: { '@id': URL + '#breadcrumb' },
    about: { '@type': 'WebApplication', name: 'JustEdit', url: 'https://justedit.io/', applicationCategory: 'DesignApplication', operatingSystem: 'Any' } },
  { '@type': 'BreadcrumbList', '@id': URL + '#breadcrumb', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://justedit.io/' },
    { '@type': 'ListItem', position: 2, name: 'Privacy tools', item: 'https://justedit.io/privacy-tools/' },
    { '@type': 'ListItem', position: 3, name: 'Open-source licences', item: URL } ] }
] };

/* Hero picture: a self-hosted Pexels photo (credited in LICENSES.md and assets/photos/pages/credits.json), shared with /about/.
   The hero and contents list are the shared parts in assets/css/le-page-nav.css and assets/js/le-page-nav.js. */
const PIC = '../assets/photos/pages/hub/legal-hero-leaves-';
const HERO_MEDIA = `<div class="le-fullhero-media" aria-hidden="true"><picture><source type="image/avif" srcset="${PIC}960.avif 960w, ${PIC}1920.avif 1920w" sizes="100vw"><img src="${PIC}1920.webp" srcset="${PIC}960.webp 960w, ${PIC}1920.webp 1920w" sizes="100vw" width="1920" height="1080" alt="" decoding="async" fetchpriority="high"></picture><span class="le-fullhero-drift"></span></div>`;
const HERO_CREDIT = '<p class="le-fullhero-credit">Photo: <a href="https://www.pexels.com/photo/shadow-of-leaves-on-a-cream-wall-nature-s-art-33351396/" rel="noopener">Bruno Casttro</a> on Pexels</p>';
const famOrder = ['mit', 'apache', 'bsd', 'isc', 'ofl', 'cc0', 'pixabay', 'pexels', 'odbl', 'ccbysa', 'own', 'lgpl'].filter((f) => famCount[f]);
const OPEN = famOrder.filter((f) => ['mit', 'apache', 'bsd', 'isc', 'ofl', 'cc0'].includes(f));
const chips = `<button type="button" class="k-chip" aria-pressed="true" data-lg-fam="">All <span>${totalItems}</span></button>` +
  famOrder.map((f) => `<button type="button" class="k-chip" aria-pressed="false" data-lg-fam="${f}"><i class="lg-dot" data-lic="${f}" aria-hidden="true"></i>${LABEL[f]} <span>${famCount[f]}</span></button>`).join('');
let tocN = 0;
const TOC = GROUPS.map((g, gi) => `<div class="le-toc-group" data-le-toc-group>
                <button type="button" class="le-toc-g" aria-expanded="true" aria-controls="toc-${g.id}">${icon(g.ic)}<span class="le-toc-gt">${esc(g.name)}</span><span class="le-toc-count">${g.secs.reduce((n, id) => n + itemCount(byId[id]), 0)}</span></button>
                <div class="le-toc-fold" id="toc-${g.id}"><ol class="le-toc-list">
${g.secs.map((id) => `                  <li><a href="#${id}"><span class="le-toc-num" aria-hidden="true">${String(++tocN).padStart(2, '0')}</span>${icon(ITEM_IC[id] || g.ic)}<span class="le-toc-t">${SHORT[id] || byId[id].title.replace(/<[^>]+>/g, '')}</span><span class="le-toc-count">${itemCount(byId[id])}</span></a></li>`).join('\n')}
                </ol></div>
              </div>`).join('\n              ');

const body = `
<main id="main" class="le-content">
      <section class="le-fullhero" aria-labelledby="pg-title">
        ${HERO_MEDIA}
        <div class="le-fullhero-inner">
          <nav class="pg-crumbs" aria-label="Breadcrumb"><ol><li><a href="../">Home</a></li><li><a href="../privacy-tools/">Privacy tools</a></li><li aria-current="page">Open-source licences</li></ol></nav>
          <p class="k-label le-fullhero-eyebrow">Open-source licences</p>
          <h1 class="k-display" id="pg-title">Built on open source, <em>credited in full.</em></h1>
          <p class="le-fullhero-answer">JustEdit is built from open-source parts that are copied into the site, so it works offline and nothing is loaded from other servers. Here is every one of them, with its licence.</p>
          <div class="k-actions le-fullhero-cta">
            <a class="btn btn-gold btn-lg" href="#lg-browse">Browse the list${icon('arrow')}</a>
            <a class="btn btn-ghost btn-lg" href="#libraw">Camera RAW source offer</a>
          </div>
        </div>
        ${HERO_CREDIT}
        <dl class="le-fullhero-glance" aria-label="At a glance">
          <div><dt>${totalItems}</dt><dd>components, fonts, models and art sets</dd></div>
          <div><dt>257</dt><dd>font families, all OFL-1.1 or Apache-2.0</dd></div>
          <div><dt>${OPEN.length}</dt><dd>permissive licences: ${OPEN.map((f) => LABEL[f]).join(', ')}</dd></div>
          <div class="is-warn"><dt>2</dt><dd>optional LGPL modules, fetched only for camera RAW and iPhone HEIC files</dd></div>
        </dl>
      </section>
      <div class="pg">
        <div class="lg-layout">
          <nav class="le-toc" aria-label="Sections" data-le-toc>
            <details class="le-toc-box" open data-le-toc-box>
              <summary class="le-toc-bar"><span class="le-toc-label">Sections</span><span class="le-toc-now" data-le-toc-now></span></summary>
              <div class="le-toc-panel">
              ${TOC}
              </div>
            </details>
          </nav>

          <div class="lg-doc">
            <section class="lg-sec lg-summary" id="lg-browse" aria-labelledby="lg-browse-title">
              <h2 id="lg-browse-title" class="lg-vh">Find a component</h2>
              <p class="lg-rule">${intro.trim()} <span class="lg-gen">This page is generated from <code>assets/vendor/LICENSES.md</code>.</span></p>
              <div class="lg-filter" data-lg-filter hidden>
                <label class="lg-search" for="lg-q">${icon('search')}<span class="lg-vh">Search the licences</span><input id="lg-q" type="search" placeholder="Search by name, licence or file, like pdf.js or OFL" autocomplete="off" spellcheck="false" data-lg-q></label>
                <div class="lg-chips" role="group" aria-label="Filter by licence">${chips}</div>
                <p class="lg-result" aria-live="polite" data-lg-result></p>
              </div>
            </section>
${GROUPS.map((g) => g.secs.map((id) => renderSection(byId[id], g)).join('\n')).join('\n')}
            <p class="lg-empty" data-lg-empty hidden>Nothing matches. Try a shorter word, or <button type="button" class="lg-linkbtn" data-lg-clear>show everything</button>.</p>
          </div>
        </div>
      </div>
        ${footer}
    </main>`;

const html = `<!doctype html>
<html lang="en" data-root="../">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Open-source licences | JustEdit</title>
<meta name="description" content="${esc(DESC)}">
<link rel="canonical" href="${URL}">
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#FAFAFA">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/icons/icon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="Open-source licences | JustEdit">
<meta property="og:description" content="${esc(DESC)}">
<meta property="og:url" content="${URL}">
<meta property="og:image" content="https://justedit.io/assets/icons/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../assets/css/app.css">
<link rel="stylesheet" href="../assets/css/le-skins.css">
<link rel="stylesheet" href="../assets/css/le-kit.css">
<link rel="stylesheet" href="../assets/css/pages.css">
<link rel="stylesheet" href="../assets/css/le-footer.css">
<link rel="stylesheet" href="../assets/css/le-page-nav.css">
<link rel="stylesheet" href="../assets/css/legal.css">
${THEME_INIT}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body class="le-built pg-body pg-kit lg-page">
<a class="skip" href="#main">Skip to content</a>
<div class="le-app">
  <aside class="le-side" data-fill aria-label="Menu"></aside>
  <div class="le-main">
    <header class="le-top" data-fill></header>
    ${body.trim()}
  </div>
</div>
<script src="../assets/js/app.js"></script>
<script src="../assets/js/le-footer.js" defer></script>
<script src="../assets/js/le-page-nav.js" defer></script>
<script src="../assets/js/le-legal.js" defer></script>
</body>
</html>
`;
return { html, rowCount, totalItems, famCount };
}

module.exports = { render };
