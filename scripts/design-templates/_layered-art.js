/* Original cut-paper, print and textile artwork. Each factory supplies one named canvas layer. */
'use strict';

const pack = require('../../assets/data/withicons/line.json');
const series = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const svg = (body, box = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="none">${body}</svg>`;
const path = (d, fill, paint = '') => `<path d="${d}" fill="${fill}" ${paint}/>`;
const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const line = (d, color, width = 1) => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);

function icon(name, color) {
  if (!Object.hasOwn(pack.icons, name)) throw new Error('Unknown withicons icon ' + name);
  return svg(`<g fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${pack.icons[name].replaceAll('currentColor', color)}</g>`, '0 0 24 24');
}

function grain(color, kind) {
  const rand = (i, mult) => ((i * mult + i * i * 17) % 1999) / 19.99;
  const body = kind === 'knit' ? series(26, y => series(21, x => line(`M${x * 4.9} ${y * 3.9}l2.05 2 2.05-2`, color, .33))) :
    series(1050, i => dot(rand(i, 256), rand(i, 841), i % 13 === 0 ? .21 : .09, color));
  return svg(body);
}

function paper(fill, rule, holes = false) {
  return svg(path('M1 1H99V96L96 98 91 96 87 99 83 97 78 100 74 97 68 99 60 97 52 100 48 97 40 99 32 97 24 99 16 96 8 98 1 96Z', fill) +
    series(11, i => line(`M3 ${12 + i * 7.4}H97`, rule, .24)) + line('M16 4V95', rule, .48) +
    (holes ? series(7, i => dot(7, 12 + 12 * i, 1.7, '#61433E')) : ''));
}

function tape(type, color = '#123D34', accent = '#D24443') {
  if (type === 'stripe') return svg(rect(0, 0, 100, 100, color) + series(9, i => path(`M${i * 13} 0h5l-9 100h-5z`, accent)), '0 0 100 100');
  return svg(rect(0, 0, 100, 100, color) + series(5, i => rect(i * 22, 0, 6, 100, accent) + rect(i * 22 + 9, 0, 1.3, 100, '#D8AF69')) +
    series(4, i => rect(0, i * 32, 100, 9, accent) + rect(0, i * 32 + 15, 100, 2.2, '#E4B96E')));
}

function sprig(color, pale, berry) {
  return svg(line('M7 94Q38 71 85 12', pale, 1.9) + series(7, i => {
    const x = 17 + i * 10, y = 83 - i * 10;
    return `<g transform="translate(${x} ${y}) rotate(${i * 4 - 14})">${path('M0 2Q-17-3-14-16Q-3-16 0 2Q11-10 16-4Q13 6 0 2Z', color)}${line('M-11 -12L0 2 12-3', pale, .65)}</g>`;
  }) + (berry ? dot(64, 44, 5, berry) + dot(71, 39, 4.8, berry) + dot(65, 34, 4, berry) + dot(64, 32.5, 1.1, '#FFF4BD') : ''));
}

function flower(color, shadow, center, petals, kind) {
  return svg(line('M52 91C44 65 57 57 51 40', '#8FA16A', 1.35) + path('M53 75Q68 57 76 62Q63 77 53 75M51 83Q36 64 31 70Q39 83 51 83', '#5F8158') +
    series(petals, i => `<g transform="rotate(${i * 360 / petals} 50 39)">${path(kind === 'pointed' ? 'M50 41Q38 28 44 20L53 6Q63 18 57 32Z' : 'M50 45C35 34 31 15 45 11C64 5 68 21 57 38Z', color)}${line('M51 40Q49 28 53 17', shadow, 1.05)}</g>`) +
    dot(50, 39, petals > 6 ? 8 : 6, center) + series(9, i => dot(50 + Math.cos(i * 3) * (i % 5), 39 + Math.sin(i * 3) * (i % 5), .75, shadow)));
}

function moth(color, dark) {
  return svg(path('M49 49C39 8 8 4 8 29C6 45 24 49 34 50C9 53 14 83 31 76Q46 69 49 57C57 86 81 87 85 64Q88 52 65 48C83 43 99 17 79 13Q63 8 49 49Z', color, `stroke="${dark}" stroke-width="2"`) + line('M50 65L51 41Q52 33 44 25M51 40Q58 29 61 27M21 28Q39 33 49 49Q67 31 79 26M24 66L48 52 74 68', dark, 2.1) +
    dot(23, 29, 5, dark) + dot(77, 28, 5, dark) + dot(29, 64, 3, dark) + dot(73, 65, 3, dark));
}

function star(color, inset = 21) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 5 - .5) * Math.PI, r = i % 2 ? inset : 48;
    return `${Math.round(50 + Math.cos(a) * r)},${Math.round(50 + Math.sin(a) * r)}`;
  });
  return svg(`<polygon points="${points.join(' ')}" fill="${color}"/>`);
}

function bird(ink, paper, mirrored = false) {
  const body = path('M2 56Q22 62 36 45C43 38 54 37 58 28C61 17 69 12 78 14Q89 16 90 28L99 32 89 37C90 50 83 67 68 74Q57 81 44 78L37 92 31 90 36 77C25 74 12 84 4 80L18 69Q7 66 2 56Z', ink) +
    dot(79, 25, 2.8, paper) + line('M30 64Q43 78 61 64M38 59Q50 70 63 58M46 54Q57 62 67 52', paper, 2.5) +
    path('M66 43q8-7 14-6q-3 7-13 10Zm-2 7q6-4 11-2q-4 5-10 5Z', paper) + dot(58, 71, 1.4, paper);
  return svg(mirrored ? `<g transform="translate(100 0) scale(-1 1)">${body}</g>` : body);
}

function folkTree(ink, paper) {
  return svg(path('M50 2Q57 17 72 26Q66 30 60 28Q69 42 85 48Q78 54 68 52Q81 68 98 76Q86 83 73 81L83 88Q71 90 58 85L56 99H44L43 85Q30 90 17 88L27 81Q14 84 2 76Q19 66 31 52Q23 54 15 48Q32 40 40 28Q34 30 28 26Q43 15 50 2Z', ink) +
    line('M35 43Q50 50 65 43M23 68Q50 81 77 68', paper, 1.7) +
    [[50,20,2.6], [44,34,1.8], [57,37,2.1], [38,55,2.3], [50,59,2.9], [62,55,2.3], [30,76,1.9], [43,79,1.8], [58,80,1.7], [70,76,1.8]].map(([x,y,s]) => dot(x,y,s,paper)).join(''));
}

function folkBough(ink, paper, mirrored = false) {
  const leaves = [[16,80,-29,.84], [25,71,12,.81], [34,60,-15,.9], [39,48,27,.9], [52,40,5,.85], [64,30,42,.79], [76,24,54,.65]];
  const body = line('M5 97C32 84 33 51 54 37Q70 24 94 18', ink, 3.4) + leaves.map(([x,y,a,s]) =>
    `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${path('M0 1C-19-2-28-18-22-26Q-11-30 0 1C7-16 30-20 27-7Q23 3 0 1Z', ink)}${line('M-2-1Q-10-8-18-19M3 0Q14-2 20-8', paper, 1)}</g>`).join('') +
    line('M74 26Q85 29 89 38M78 24Q84 12 86 7', ink, 2.3) + dot(91, 39, 4.8, ink) + dot(87, 7, 4.3, ink) + dot(95, 17, 4.5, ink);
  return svg(mirrored ? `<g transform="translate(100 0) scale(-1 1)">${body}</g>` : body);
}

function folkRosette(ink, paper, pointed = false) {
  const petal = pointed ? 'M50 55L38 29 43 29 50 4 58 29 63 28Z' : 'M50 57C34 48 29 22 40 15Q48 9 51 24Q59 8 66 19C74 33 61 50 50 57Z';
  return svg(series(8, i => `<g transform="rotate(${i * 45} 50 50)">${path(petal, ink)}${path('M50 44Q44 34 50 25Q56 34 50 44Z', paper)}</g>`) +
    dot(50, 50, 12, ink) + dot(50, 50, 6, paper) + dot(50, 50, 3, ink));
}

function folkSnow(ink) {
  return svg(series(6, i => `<g transform="rotate(${i * 60} 50 50)">${line('M50 50V7M50 26L39 16M50 26L61 16M50 38L33 27M50 38L67 27', ink, 3.4)}${path('M50 5L54 10 50 13 46 10Z', ink)}</g>`) + dot(50, 50, 6.7, ink));
}

function folkBauble(ink, paper) {
  return svg(line('M48 19C34 10 43 2 50 3Q62 4 53 19', ink, 3.6) +
    path('M39 16H61L64 28Q97 37 90 62Q87 77 69 88Q55 96 50 100Q45 96 31 88Q12 77 10 62Q3 38 36 28Z', ink) +
    line('M39 22H60M21 53Q50 43 79 53M26 74Q50 84 74 74', paper, 2) +
    series(8, i => `<g transform="rotate(${i * 45} 50 64)">${path('M50 65Q43 61 50 52Q56 61 50 65Z', paper)}</g>`) + dot(50, 64, 2, ink));
}

function folkRibbon(ink, paper, mirrored = false) {
  const body = path('M58 46C50 24 30 8 15 19C-2 31 18 54 48 51C26 64 24 80 9 95L30 86 38 94C38 77 52 67 60 57C75 67 82 82 97 87L86 73 97 69C82 66 72 54 66 49C84 45 96 37 94 25C91 8 69 13 58 46Z', ink) +
    path('M51 44C40 24 16 18 20 31Q25 43 51 44ZM63 44Q81 39 86 28C83 19 70 29 63 44Z', paper) +
    line('M48 58Q38 70 33 81M70 54Q75 62 85 70', paper, 1.4) + line('M55 46Q61 43 64 48', paper, 1.2);
  return svg(mirrored ? `<g transform="translate(100 0) scale(-1 1)">${body}</g>` : body);
}

function folkMoon(ink, paper) {
  return svg(path('M73 5C35-3 8 21 8 52C8 86 43 108 79 87Q86 83 91 74C70 82 46 70 40 53C34 35 44 15 73 5Z', ink) +
    line('M30 23Q16 41 21 57', paper, 1.2) + [[28,39], [28,54], [34,68], [43,77], [57,83], [25,65], [47,88], [68,82], [35,25]].map(([x,y], i) => dot(x,y,i % 3 ? 1.5 : 2.1,paper)).join(''));
}

function bow(main, shade, highlight) {
  return svg(path('M50 48C28 15 1 12 6 35Q11 56 43 51Q14 57 6 79L25 72 31 90Q37 65 50 55Q61 65 76 86L81 68 98 76Q83 56 57 50C85 49 101 33 93 19Q79 6 50 48Z', main, `stroke="${shade}" stroke-width="2.5"`) + line('M49 46Q23 20 13 27Q15 42 42 47M53 46Q75 17 86 22Q85 36 59 45M44 54Q32 61 26 73M56 55L77 69', highlight, 2.1) + path('M44 40Q51 36 58 42L59 52 53 59 44 56Z', shade) + line('M47 43Q49 44 50 51', highlight, 1.5));
}

function bauble(main, glow, filigree = false) {
  return svg(`<defs><radialGradient id="shine" cx="32%" cy="25%" r="75%"><stop offset="0" stop-color="${glow}"/><stop offset=".55" stop-color="${main}"/><stop offset="1" stop-color="#542628"/></radialGradient></defs>` +
    line('M48 18Q37 2 50 3Q60 4 53 18', '#BF9D5E', 2) + rect(42, 14, 15, 11, '#C79C57') + dot(50, 58, 39, 'url(#shine)') +
    (filigree ? series(6, i => `<g transform="rotate(${i * 60} 50 58)">${line('M50 58q-16-10-8-26q7-12 11-7q10 10-2 28', glow, 1.55)}</g>`) : series(80, i => {
      const r = 37 * Math.sqrt(i / 80), a = i * 2.39996;
      return dot((50 + r * Math.sin(a)).toFixed(1), (58 + r * Math.cos(a)).toFixed(1), i % 4 ? .33 : .7, i % 3 ? glow : '#845A3B');
    })));
}

function seal() {
  return svg(dot(50, 50, 48, '#9A693E') + dot(49, 46, 45, '#E3BA7A') + dot(50, 49, 38, '#A57542') + dot(48, 46, 36, '#D3A364') + path('M50 20L61 38H56L66 53H60L70 66H55V76H45V66H28L40 53H34L44 38H39Z', '#916237') + line('M48 24L41 36H46L37 51H42L32 64H47V73', '#F5D598', 1.8) + dot(51, 18, 3, '#F5D598'));
}

function doily(paper, bg) {
  return svg(series(44, i => {
    const a = i * Math.PI / 22;
    return dot((50 + 43 * Math.cos(a)).toFixed(2), (50 + 43 * Math.sin(a)).toFixed(2), 5.6, paper);
  }) + dot(50, 50, 44, paper) + series(16, i => `<g transform="rotate(${i * 22.5} 50 50)">${path('M50 22Q43 15 50 10Q57 15 50 22M43 22Q35 18 40 14Q46 17 43 22M57 22Q65 18 60 14Q54 17 57 22', bg)}${dot(50, 6.8, 1.3, bg)}${dot(46, 25.5, 1.1, bg)}${dot(54, 25.5, 1.1, bg)}</g>`));
}

function knit(grid, ink, contrast = ink) {
  const row = grid.split('/'), w = Math.max(...row.map(s => s.length));
  return svg(row.map((cells, y) => Array.from(cells, (c, x) => c === '.' ? '' : line(`M${x + .12} ${y + .12}l.76 .76m-.76 0l.76-.76`, c === '2' ? contrast : ink, .27)).join('')).join(''), `0 0 ${w} ${row.length}`);
}

function engraving() {
  const ink = '#262E3B', paper = '#F0DDBA';
  return svg(path('M2 86H98V90H2ZM8 31H91V83H8ZM1 22H99V27H1ZM11 15H87V22H11ZM19 9H83L89 15H11Z', paper, `stroke="${ink}" stroke-width="1.3"`) +
    series(9, i => line(`M${5 + i % 2} ${24 + i * .75}H${97 - i % 2}`, ink, .5)) +
    path('M30 85V56C30 29 70 29 70 56V85H63V57C63 37 37 37 37 57V85Z', ink) +
    series(16, i => `<g transform="rotate(${i * 12 - 90} 50 56)">${line('M50 29V35M48 30V36', paper, .41)}</g>`) +
    [12, 24, 76, 88].map(x => rect(x - 2.8, 30, 5.6, 52, '#E4C99F') + line(`M${x - 3} 31v51m2-51v51m2-51v51m2-51v51`, ink, .49)).join('') +
    series(46, i => { const x = 8 + i * 2.06, y = 39 + i * 17 % 54; return x > 29 && x < 71 && y < 84 ? '' : line(`M${x.toFixed(1)} ${y}l-3 3m5-1-3 3`, ink, .36); }) +
    series(7, i => line(`M${9 - i * 1.45} ${87 + i * 1.65}h${82 + i * 2.9}`, ink, .72)));
}

module.exports = { svg, path, dot, rect, line, series, icon, grain, paper, tape, sprig, flower, moth, star, bird, folkTree, folkBough, folkRosette, folkSnow, folkBauble, folkRibbon, folkMoon, bow, bauble, seal, doily, knit, engraving };
