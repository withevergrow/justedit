#!/usr/bin/env node
/* Icon micro-interactions. Run: node tools/icon-motion/build.js  (writes assets/css/le-icon-motion.css)
   Every interface icon is an <svg data-icon="<name>"> (set by the renderers, or inferred from its control's label by
   assets/js/le-icon-motion.js). On hover, keyboard focus and press, the icon makes one small gesture that says what the
   control does: the download arrow drops, the bin lid lifts, the star sparkles. Rules:
   - transform and opacity only; one shot (every keyframe set starts and ends at rest), 150-450 ms, theme motion tokens
     (--icon-dur, --icon-ease, --icon-spring from tools/themes/build.py);
   - nothing at all under prefers-reduced-motion (the whole file is inside a no-preference query);
   - names without a gesture of their own get a gentle lift (the generic default). */
'use strict';
const fs = require('fs');
const path = require('path');

/* The controls an icon can sit in, and the states that play the gesture (press covers touch screens). */
const HOST = ':is(a, button, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="radio"], [role="option"], [role="switch"], summary, label)';
const ON = HOST + ':not(:disabled, [aria-disabled="true"]):is(:hover, :focus-visible, :active) svg';

const D = 'var(--icon-dur, 320ms)';
const LONG = 'calc(var(--icon-dur, 320ms) * 1.25)';
const E = 'var(--icon-ease, cubic-bezier(0.22, 1, 0.36, 1))';
const S = 'var(--icon-spring, cubic-bezier(0.34, 1.4, 0.64, 1))';

/* Keyframes. Each starts and ends at rest, so leaving a control mid-gesture never leaves an icon displaced. */
const KF = {
  'im-lift': '40% { transform: translateY(-1.5px) scale(1.06); }',
  'im-drop': '35% { transform: translateY(3.5px); } 65% { transform: translateY(-0.75px); }',
  'im-rise': '35% { transform: translateY(-3.5px); } 65% { transform: translateY(0.75px); }',
  'im-sparkle': '30% { transform: scale(1.2) rotate(-14deg); } 62% { transform: scale(0.95) rotate(7deg); }',
  'im-twinkle': '30% { transform: scale(0.62) rotate(-25deg); opacity: 0.45; } 65% { transform: scale(1.18) rotate(8deg); opacity: 1; }',
  'im-beat': '16% { transform: scale(1.2); } 32% { transform: scale(0.94); } 50% { transform: scale(1.12); } 72% { transform: scale(1); }',
  'im-lid': '40% { transform: translateY(-2.4px) rotate(-12deg); } 72% { transform: translateY(-0.6px) rotate(-3deg); }',
  'im-turn': 'from { transform: rotate(0); } to { transform: rotate(180deg); }',
  'im-spin': 'from { transform: rotate(0); } to { transform: rotate(360deg); }',
  'im-spin-back': 'from { transform: rotate(0); } to { transform: rotate(-360deg); }',
  'im-half': 'from { transform: rotate(0); } to { transform: rotate(180deg); }',
  'im-tilt': '40% { transform: rotate(-16deg) scale(1.08); } 72% { transform: rotate(4deg) scale(1); }',
  'im-write': '25% { transform: translate(-1px, 1px) rotate(-10deg); } 50% { transform: translate(1px, 0) rotate(5deg); } 75% { transform: translate(-0.5px, 0.5px) rotate(-5deg); }',
  'im-rub': '25% { transform: translateX(-1.5px) rotate(-4deg); } 50% { transform: translateX(1.5px) rotate(3deg); } 75% { transform: translateX(-1px); }',
  'im-blink': '38% { transform: scaleY(1); } 50% { transform: scaleY(0.08); } 62% { transform: scaleY(1); }',
  'im-shackle': '40% { transform: translateY(-3.2px); } 70% { transform: translateY(-0.4px); }',
  'im-ring': '14% { transform: rotate(15deg); } 30% { transform: rotate(-12deg); } 46% { transform: rotate(8deg); } 62% { transform: rotate(-5deg); } 78% { transform: rotate(2deg); }',
  'im-quarter': 'from { transform: rotate(0); } to { transform: rotate(90deg); }',
  'im-nudge-r': '45% { transform: translateX(2.5px); }',
  'im-nudge-l': '45% { transform: translateX(-2.5px); }',
  'im-nudge-d': '45% { transform: translateY(2.5px); }',
  'im-nudge-u': '45% { transform: translateY(-2.5px); }',
  'im-undo': '45% { transform: rotate(-24deg); } 75% { transform: rotate(5deg); }',
  'im-redo': '45% { transform: rotate(24deg); } 75% { transform: rotate(-5deg); }',
  'im-pop': '40% { transform: scale(1.18) translateY(-1px); } 70% { transform: scale(0.97); }',
  'im-up': '45% { transform: translateY(-2.2px); }',
  'im-down': '45% { transform: translateY(2.2px); }',
  'im-out-tl': '45% { transform: translate(-1.6px, -1.6px); }',
  'im-out-br': '45% { transform: translate(1.6px, 1.6px); }',
  'im-out-bl': '45% { transform: translate(-1.6px, 1.6px); }',
  'im-out-tr': '45% { transform: translate(1.6px, -1.6px); }',
  'im-out-l': '45% { transform: translateX(-1.6px); }',
  'im-out-r': '45% { transform: translateX(1.6px); }',
  'im-cursor': '18% { opacity: 0.15; } 40% { opacity: 1; } 62% { opacity: 0.15; } 84% { opacity: 1; }',
  'im-wave': '25% { transform: rotate(-14deg); } 52% { transform: rotate(10deg); } 78% { transform: rotate(-4deg); }',
  'im-wobble': '25% { transform: rotate(-10deg); } 55% { transform: rotate(7deg); } 80% { transform: rotate(-3deg); }',
  'im-slide-l': '45% { transform: translateX(-3px); }',
  'im-slide-r': '45% { transform: translateX(3px); }',
  'im-grow': '0% { transform: scaleY(1); } 35% { transform: scaleY(0.45); } 75% { transform: scaleY(1.08); }',
  'im-flip-x': '50% { transform: scaleX(-1); }',
  'im-flip-y': '50% { transform: scaleY(-1); }',
  'im-press': '40% { transform: translateY(1.5px) scale(0.94); } 75% { transform: translateY(-0.5px); }',
  'im-float': '45% { transform: translateY(-2.2px); }',
  'im-moon': '45% { transform: rotate(-24deg) scale(1.04); } 78% { transform: rotate(4deg); }',
  'im-expand': '45% { transform: scale(1.16); } 75% { transform: scale(0.98); }',
  'im-squeeze': '45% { transform: scaleX(0.78); } 75% { transform: scaleX(1.04); }',
  'im-tick': '45% { transform: scale(1.22) rotate(-6deg); } 75% { transform: scale(0.96); }',
  'im-magnet': '30% { transform: translateY(-2px); } 50% { transform: translateY(-2px) rotate(-6deg); } 70% { transform: translateY(-1px) rotate(5deg); }'
};

/* name aliases -> gesture. `parts` animate children (selectors relative to the svg); `whole` animates the svg itself. */
const GROUPS = [
  { names: ['download', 'export', 'install'], parts: [['> :first-child', 'im-drop', D, S]], note: 'the arrow drops (the tray stays)' },
  { names: ['upload', 'uploads', 'import'], parts: [['> :first-child', 'im-rise', D, S]], note: 'the arrow rises' },
  { names: ['share'], parts: [['> :first-child', 'im-rise', D, S]], whole: ['im-pop', D, S], note: 'pops and sends the arrow up' },
  { names: ['star', 'brand', 'favourite', 'favorite'], whole: ['im-sparkle', D, S], note: 'sparkles' },
  { names: ['sparkle', 'sparkles', 'magic', 'ai', 'effect'], parts: [['> :nth-child(1)', 'im-twinkle', D, S], ['> :nth-child(2)', 'im-twinkle', D, S, '70ms'], ['> :nth-child(n+3)', 'im-twinkle', D, S, '120ms']], note: 'each star twinkles in turn' },
  { names: ['wand'], whole: ['im-wave', D, E], origin: '20% 85%', note: 'the wand flicks' },
  { names: ['heart', 'like', 'love'], whole: ['im-beat', LONG, E], note: 'beats' },
  { names: ['trash', 'delete', 'bin'], parts: [['> :first-child', 'im-lid', D, S, '', '0% 100%']], note: 'the lid lifts' },
  { names: ['gear', 'settings', 'cog'], whole: ['im-turn', LONG, E], note: 'turns' },
  { names: ['gauge', 'performance'], parts: [['> path[d^="M12 13"], > path[d^="m12 14"]', 'im-wobble', D, S, '', '0% 100%']], note: 'the needle swings' },
  { names: ['refresh', 'reload', 'rotate', 'rotR', 'sync'], whole: ['im-spin', LONG, E], note: 'spins once' },
  { names: ['reset', 'rotL', 'history', 'restore'], whole: ['im-spin-back', LONG, E], note: 'spins back once' },
  { names: ['swap', 'replace', 'convert', 'reverse', 'shuffle'], whole: ['im-half', D, E], note: 'swaps over' },
  { names: ['search', 'zoomIn', 'zoomOut', 'find'], whole: ['im-tilt', D, S], origin: '45% 45%', note: 'the lens tilts' },
  { names: ['pen', 'draw', 'edit', 'marker', 'highlighter', 'highlight', 'brush', 'sign', 'pdfstudio', 'write'], whole: ['im-write', LONG, E], origin: '15% 85%', note: 'writes' },
  { names: ['pipette', 'dropper'], whole: ['im-wobble', D, E], origin: '15% 85%', note: 'dips' },
  { names: ['eraser', 'whiteout'], whole: ['im-rub', D, E], note: 'rubs out' },
  { names: ['eye', 'eyeOff', 'view', 'preview', 'show', 'hide'], whole: ['im-blink', D, E], note: 'blinks' },
  { names: ['lock', 'unlock', 'private', 'protect'], parts: [['> path', 'im-shackle', D, S]], note: 'the shackle lifts' },
  { names: ['bell', 'notifications', 'alert-bell'], whole: ['im-ring', LONG, E], origin: '50% 8%', note: 'rings' },
  { names: ['plus', 'add', 'x', 'close', 'cross', 'dismiss'], whole: ['im-quarter', D, S], note: 'turns a quarter' },
  { names: ['right', 'next', 'forward', 'chevron-right', 'arrow-right'], whole: ['im-nudge-r', D, E], note: 'nudges forward' },
  { names: ['back', 'left', 'previous', 'chevron-left'], whole: ['im-nudge-l', D, E], note: 'nudges back' },
  { names: ['chev', 'down', 'chevron-down', 'expand'], whole: ['im-nudge-d', D, E], note: 'nudges down' },
  { names: ['up', 'chevron-up', 'collapse'], whole: ['im-nudge-u', D, E], note: 'nudges up' },
  { names: ['undo'], whole: ['im-undo', D, S], note: 'swings back' },
  { names: ['redo'], whole: ['im-redo', D, S], note: 'swings forward' },
  { names: ['layers', 'to-back', 'to-front', 'front', 'back2', 'stack', 'arrange'], parts: [['> :first-child', 'im-up', D, S], ['> :last-child:not(:first-child)', 'im-down', D, S]], note: 'the layers separate' },
  { names: ['crop'], parts: [['> :nth-child(1)', 'im-out-tr', D, S], ['> :nth-child(2)', 'im-out-bl', D, S]], note: 'the corners pull apart' },
  { names: ['text', 'type', 'font', 'upper', 'cursor'], whole: ['im-cursor', LONG, 'linear'], note: 'blinks like a text cursor' },
  { names: ['copy', 'duplicate', 'batch', 'pages', 'images', 'allPages', 'merge'], parts: [['> :first-child', 'im-out-br', D, S], ['> :nth-child(2)', 'im-out-tl', D, S]], note: 'the copies fan out' },
  { names: ['image', 'background', 'photo', 'picture'], parts: [['> circle', 'im-up', D, S]], whole: ['im-lift', D, E], note: 'the sun rises' },
  { names: ['filters'], parts: [['> circle:nth-of-type(1)', 'im-out-tl', D, S], ['> circle:nth-of-type(2)', 'im-out-tr', D, S], ['> circle:nth-of-type(3)', 'im-down', D, S]], note: 'the colour circles spread' },
  { names: ['adjust', 'tools', 'sliders'], parts: [['> circle:nth-of-type(1)', 'im-slide-l', D, S], ['> circle:nth-of-type(2)', 'im-slide-r', D, S], ['> circle:nth-of-type(3)', 'im-slide-l', D, S]], note: 'the slider knobs slide' },
  { names: ['design', 'elements', 'apps', 'grid', 'collage', 'shapes', 'qr', 'sheet', 'sizes', 'strip'], parts: [['> :nth-child(1)', 'im-pop', D, S], ['> :nth-child(2)', 'im-pop', D, S, '50ms'], ['> :nth-child(3)', 'im-pop', D, S, '100ms'], ['> :nth-child(n+4)', 'im-pop', D, S, '150ms']], note: 'the tiles pop in turn' },
  { names: ['file', 'pdf', 'recipes', 'note', 'forms', 'projects', 'folder', 'clip', 'blank', 'fitP', 'metadata', 'filePlus', 'document', 'calendar', 'checklist', 'bookmark'], whole: ['im-lift', D, S], note: 'lifts off the page' },
  { names: ['more', 'dots'], parts: [['> :nth-child(1)', 'im-up', D, S], ['> :nth-child(2)', 'im-up', D, S, '60ms'], ['> :nth-child(3)', 'im-up', D, S, '120ms']], note: 'the dots wave' },
  { names: ['menu', 'office', 'list', 'alignL', 'alignC', 'alignR'], whole: ['im-squeeze', D, S], note: 'the lines tighten' },
  { names: ['moon', 'theme', 'appearance', 'dark'], whole: ['im-moon', D, S], note: 'the moon rocks' },
  { names: ['sun', 'light'], whole: ['im-quarter', LONG, E], note: 'the sun turns' },
  { names: ['check', 'select', 'shield', 'ok', 'done', 'verify'], whole: ['im-tick', D, S], note: 'ticks' },
  { names: ['info', 'help', 'alert', 'unknown', 'limited'], whole: ['im-wobble', D, S], note: 'tilts, curious' },
  { names: ['keyboard', 'stamp', 'save', 'print'], whole: ['im-press', D, S], note: 'presses' },
  { names: ['resize', 'fit', 'fitW', 'upscale', 'compress', 'spacing', 'ruler', 'fullscreen', 'position'], whole: ['im-expand', D, S], note: 'stretches' },
  { names: ['chart', 'stats'], parts: [['> rect:nth-of-type(1)', 'im-grow', D, S, '', '50% 100%'], ['> rect:nth-of-type(2)', 'im-grow', D, S, '60ms', '50% 100%'], ['> rect:nth-of-type(3)', 'im-grow', D, S, '120ms', '50% 100%']], note: 'the bars grow' },
  { names: ['cloud', 'cloudOff', 'storage', 'offline'], whole: ['im-float', D, S], note: 'floats' },
  { names: ['hand', 'emoji', 'smile', 'meme'], whole: ['im-wave', LONG, E], origin: '50% 90%', note: 'waves' },
  { names: ['palette', 'drop', 'opacity', 'color', 'colour'], whole: ['im-wobble', D, E], note: 'wobbles like paint' },
  { names: ['magnet', 'snap'], whole: ['im-magnet', D, E], note: 'pulls' },
  { names: ['flip'], whole: ['im-flip-x', LONG, E], note: 'flips' },
  { names: ['flipV'], whole: ['im-flip-y', LONG, E], note: 'flips' },
  { names: ['home', 'studio', 'shop', 'school', 'briefcase', 'device', 'browser', 'dock', 'link', 'frame', 'line', 'arrow', 'pointer', 'square', 'circle', 'hash', 'clock', 'compare', 'group', 'ungroup', 'scissors', 'redact', 'hlbox', 'dot', 'gift'], whole: ['im-lift', D, S], note: 'lifts' }
];

/* One trigger rule plays whatever gesture an element names in its custom properties (--im-n name, --im-d duration,
   --im-e easing, --im-dl delay), so each icon group below is a short declaration instead of a long selector. */
const isNames = (names) => names.length === 1 ? '[data-icon="' + names[0] + '"]' : ':is(' + names.map((n) => '[data-icon="' + n + '"]').join(', ') + ')';
const decl = (a, origin) => '--im-n: ' + a[0] + '; --im-d: ' + a[1] + '; --im-e: ' + a[2] + ';' + (a[3] ? ' --im-dl: ' + a[3] + ';' : '') + (origin ? ' transform-origin: ' + origin + ';' : '');
const known = [];
let css = '/* Generated by tools/icon-motion/build.js. Do not edit by hand. Loaded after first paint by app.js (never blocking).\n   One small gesture per icon on hover, keyboard focus and press; transform and opacity only; nothing under reduced motion. */\n';
/* Each theme's icon timing (docs/DESIGN.md, "Icons"): kept here, not in app.css, so it costs nothing on the first paint. */
const TIMING = {
  clear: ['320ms', 'cubic-bezier(0.32, 0.72, 0, 1)', 'cubic-bezier(0.34, 1.4, 0.64, 1)'],
  lapis: ['340ms', 'cubic-bezier(0.16, 1, 0.3, 1)', 'cubic-bezier(0.34, 1.4, 0.64, 1)'],
  graphite: ['220ms', 'cubic-bezier(0.2, 0, 0, 1)', 'cubic-bezier(0.2, 0, 0, 1)'],
  paper: ['360ms', 'cubic-bezier(0.32, 0.72, 0, 1)', 'cubic-bezier(0.3, 1.25, 0.6, 1)'],
  contrast: ['260ms', 'cubic-bezier(0.25, 0.1, 0.25, 1)', 'cubic-bezier(0.25, 0.1, 0.25, 1)'],
  lumen: ['340ms', 'cubic-bezier(0.22, 1, 0.36, 1)', 'cubic-bezier(0.3, 1.45, 0.5, 1)'],
  folio: ['280ms', 'cubic-bezier(0.16, 1, 0.3, 1)', 'cubic-bezier(0.34, 1.3, 0.64, 1)']
};
for (const k of Object.keys(TIMING)) {
  css += (k === 'clear' ? ':root' : ':root[data-skin="' + k + '"]') + ' { --icon-dur: ' + TIMING[k][0] + '; --icon-ease: ' + TIMING[k][1] + '; --icon-spring: ' + TIMING[k][2] + '; }\n';
}
css += '@media (prefers-reduced-motion: no-preference) {\n';
css += 'svg[data-icon] { overflow: visible; --im-n: im-lift; --im-d: ' + D + '; --im-e: ' + S + '; --im-dl: 0s; }\n';
css += 'svg[data-icon], svg[data-icon] > * { transform-box: fill-box; transform-origin: 50% 50%; }\n';
css += 'svg[data-icon] > * { --im-n: none; --im-dl: 0s; }\n';
css += ON + '[data-icon], ' + ON + '[data-icon] > * { animation-name: var(--im-n); animation-duration: var(--im-d); animation-timing-function: var(--im-e); animation-delay: var(--im-dl); animation-fill-mode: both; }\n';
for (const g of GROUPS) {
  known.push(...g.names);
  css += '/* ' + g.names[0] + ': ' + g.note + ' */\n';
  css += 'svg' + isNames(g.names) + ' { ' + (g.whole ? decl(g.whole, g.origin) : '--im-n: none;') + ' }\n';
  for (const p of g.parts || []) {
    css += p[0].split(/,\s*/).map((t) => 'svg' + isNames(g.names) + ' ' + t).join(', ') + ' { ' + decl([p[1], p[2], p[3], p[4]], p[5]) + ' }\n';
  }
}
for (const k of Object.keys(KF)) css += '@keyframes ' + k + ' { ' + KF[k] + ' }\n';
css += '}\n';
const out = path.join(__dirname, '..', '..', 'assets', 'css', 'le-icon-motion.css');
fs.writeFileSync(out, css);
console.log('wrote', path.relative(process.cwd(), out), css.length, 'bytes,', known.length, 'names');
