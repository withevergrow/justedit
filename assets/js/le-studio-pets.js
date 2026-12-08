/* JustEdit Design Studio: a pet companion. Opt-in only: this file loads when a pet was adopted (localStorage le-pet2)
   or the person picks one (first-visit welcome, Settings › Pet companion). See le-studio-lazy.js.
   ONE pet (our own SVG art) lives in the header's empty strip. It wanders, naps after 10 s without input, follows the
   pointer, purrs when stroked (each kind has its own trick), eats when fed, checks the design after edits settle
   (LE.design.lintRendered) and answers "how do I…" from the built-in help. Answers use keywords on this device; with
   "Smarter answers" on, a small sentence model (le-pet-brain.js, 23 MB once, on the person's click) understands
   paraphrases. Nothing here polls: hooks, observers and one re-armed timer drive it. */
(function () {
  'use strict';
  var P = window.LEStudioPanels;
  if (!P || window.LEStudioPets) return;
  var LE = window.LE || {};
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var KEY = 'le-pet2';
  var NAP_MS = 10000;
  var PETS = [
    { id: 'cat', name: 'Miso', kind: 'cat', fur: '#F6B66E', dark: '#D9893F', inner: '#FFD9DE', ears: 'cat', tail: 'long', trick: 'purr', word: 'prrr…', food: 'fish', skill: 'purrs and kneads' },
    { id: 'puppy', name: 'Biscuit', kind: 'puppy', fur: '#E9C9A0', dark: '#9C6B43', inner: '#C99067', ears: 'flop', tail: 'short', trick: 'roll', word: 'woof!', food: 'bone', skill: 'rolls over' },
    { id: 'bunny', name: 'Mochi', kind: 'bunny', fur: '#F7F1F4', dark: '#E3D3DC', inner: '#FFC4D3', ears: 'bunny', tail: 'puff', trick: 'binky', word: 'boing!', food: 'carrot', skill: 'does a happy hop' },
    { id: 'panda', name: 'Bao', kind: 'panda', fur: '#FBFBFB', dark: '#2E2E38', inner: '#2E2E38', ears: 'round', tail: 'puff', patches: 1, trick: 'flip', word: 'wheee!', food: 'bamboo', skill: 'does a somersault' },
    { id: 'fox', name: 'Kit', kind: 'fox', fur: '#F28C45', dark: '#C9592A', inner: '#FFF4E8', ears: 'fox', tail: 'fox', muzzle: 1, trick: 'pounce', word: 'yip!', food: 'berries', skill: 'pounces' }
  ];
  function byId(id) { for (var i = 0; i < PETS.length; i++) if (PETS[i].id === id) return PETS[i]; return null; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  var st = load();
  if (!byId(st.pet)) st.pet = null;
  if (typeof st.x !== 'number' || !(st.x >= 0 && st.x <= 1)) st.x = 0.5;
  function c() { return window.LEStudio; }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function pet() { return byId(st.pet); }
  function nm() { var p = pet(); return (st.names && st.names[st.pet]) || (p ? p.name : ''); }
  function now() { return Date.now(); }

  /* ---------- Art: one kawaii body plan, ears and tail vary ---------- */
  function ears(p) {
    var f = p.ears === 'round' ? p.dark : p.fur, i = p.inner;
    switch (p.ears) {
      case 'cat': return '<path d="M26 40 L30 14 L46 30Z" fill="' + f + '"/><path d="M74 40 L70 14 L54 30Z" fill="' + f + '"/><path d="M31 33 L32 21 L41 30Z" fill="' + i + '"/><path d="M69 33 L68 21 L59 30Z" fill="' + i + '"/>';
      case 'fox': return '<path d="M24 42 L26 10 L48 30Z" fill="' + f + '"/><path d="M76 42 L74 10 L52 30Z" fill="' + f + '"/><path d="M30 34 L29 18 L41 30Z" fill="#3A2A24"/><path d="M70 34 L71 18 L59 30Z" fill="#3A2A24"/>';
      case 'bunny': return '<g class="pt-ear"><ellipse cx="38" cy="18" rx="7" ry="18" fill="' + f + '"/><ellipse cx="38" cy="19" rx="3.5" ry="13" fill="' + i + '"/></g><g class="pt-ear pt-ear-r"><ellipse cx="62" cy="18" rx="7" ry="18" fill="' + f + '"/><ellipse cx="62" cy="19" rx="3.5" ry="13" fill="' + i + '"/></g>';
      case 'round': return '<circle cx="28" cy="30" r="9" fill="' + f + '"/><circle cx="72" cy="30" r="9" fill="' + f + '"/>';
      default: return '<g class="pt-ear"><ellipse cx="24" cy="46" rx="9" ry="16" fill="' + p.dark + '" transform="rotate(18 24 46)"/></g><g class="pt-ear pt-ear-r"><ellipse cx="76" cy="46" rx="9" ry="16" fill="' + p.dark + '" transform="rotate(-18 76 46)"/></g>';
    }
  }
  function tail(p) {
    if (p.tail === 'puff') return '<circle cx="77" cy="80" r="7" fill="' + (p.patches ? p.fur : p.dark) + '"/>';
    if (p.tail === 'short') return '<path d="M72 78 q12 -4 12 -16" stroke="' + p.dark + '" stroke-width="6" fill="none" stroke-linecap="round"/>';
    if (p.tail === 'fox') return '<path d="M70 82 q22 4 20 -22 q-8 8 -22 10Z" fill="' + p.fur + '"/><path d="M90 60 q-2 8 -8 10 q6 -1 9 -8Z" fill="#FFF4E8"/>';
    return '<path d="M72 80 q18 0 14 -22" stroke="' + p.fur + '" stroke-width="6" fill="none" stroke-linecap="round"/>';
  }
  function art(p) {
    var patch = p.patches ? '<ellipse cx="38" cy="52" rx="7" ry="9" fill="#2E2E38" transform="rotate(-20 38 52)"/><ellipse cx="62" cy="52" rx="7" ry="9" fill="#2E2E38" transform="rotate(20 62 52)"/>' : '';
    var eye = p.patches ? '#fff' : '#2B2230', glint = p.patches ? '#2E2E38' : '#fff';
    var muzzle = p.muzzle ? '<path d="M30 58 Q50 80 70 58 Q60 70 50 70 Q40 70 30 58Z" fill="#FFF4E8"/>' : '';
    var feet = p.patches ? '#2E2E38' : p.fur, line = 'stroke="' + eye + '" stroke-width="1.8" fill="none" stroke-linecap="round"';
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<ellipse cx="50" cy="95" rx="26" ry="3.5" class="pt-shadow"/>' +
      '<g class="pt-tail">' + tail(p) + '</g>' +
      '<g class="pt-body"><ellipse cx="50" cy="80" rx="23" ry="15" fill="' + p.fur + '"/><ellipse cx="50" cy="84" rx="13" ry="9" fill="#fff" opacity=".55"/>' +
      '<g class="pt-feet"><ellipse class="pt-foot" cx="38" cy="92" rx="6" ry="4" fill="' + feet + '"/><ellipse class="pt-foot pt-foot-r" cx="62" cy="92" rx="6" ry="4" fill="' + feet + '"/></g></g>' +
      '<g class="pt-head">' + ears(p) + '<ellipse cx="50" cy="52" rx="28" ry="24" fill="' + p.fur + '"/>' + muzzle + patch +
      '<g class="pt-eyes"><g class="pt-look"><ellipse cx="39" cy="53" rx="3.6" ry="4.4" fill="' + eye + '"/><ellipse cx="61" cy="53" rx="3.6" ry="4.4" fill="' + eye + '"/>' +
      '<circle cx="40.2" cy="51.4" r="1.3" fill="' + glint + '"/><circle cx="62.2" cy="51.4" r="1.3" fill="' + glint + '"/></g></g>' +
      '<g class="pt-shut"><path d="M35 54 q4 3 8 0" ' + line + '/><path d="M57 54 q4 3 8 0" ' + line + '/></g>' +
      '<g class="pt-joy"><path d="M35 55 q4 -4.5 8 0" ' + line + '/><path d="M57 55 q4 -4.5 8 0" ' + line + '/></g>' +
      '<ellipse class="pt-blush" cx="31" cy="61" rx="4.5" ry="2.6" fill="#FF8FA8" opacity=".55"/><ellipse class="pt-blush" cx="69" cy="61" rx="4.5" ry="2.6" fill="#FF8FA8" opacity=".55"/>' +
      '<path d="M48 59 h4 l-2 2.4Z" fill="#5A3A3A"/><path class="pt-mouth" d="M46 62.5 q2 2.5 4 0 q2 2.5 4 0" stroke="#5A3A3A" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
      '<ellipse class="pt-chomp" cx="50" cy="64.5" rx="3.2" ry="2.6" fill="#7A3140"/>' + hat() + '</g></svg>';
  }
  /* Seasonal hats (and a nightcap late at night): one small group on the head, picked by today's date. */
  var HATS = {
    santa: '<g class="pt-hat"><path d="M33 33 Q48 2 75 13 L67 33Z" fill="#E23B3B"/><rect x="30" y="28" width="40" height="7" rx="3.5" fill="#fff"/><circle cx="76" cy="13" r="4.5" fill="#fff"/></g>',
    party: '<g class="pt-hat"><path d="M40 32 L50 5 L60 32Z" fill="#7C5CFF"/><path d="M43.5 24 L56.5 24 M46.5 16 L53.5 16" stroke="#FFD43B" stroke-width="2.4"/><circle cx="50" cy="5" r="3.6" fill="#FFD43B"/></g>',
    witch: '<g class="pt-hat"><ellipse cx="50" cy="31" rx="23" ry="4.2" fill="#3B2A4A"/><path d="M38 31 L55 3 L62 31Z" fill="#3B2A4A"/><rect x="39.5" y="25" width="21.5" height="3.6" fill="#F28C28"/></g>',
    night: '<g class="pt-hat"><path d="M33 33 Q46 6 80 22 L67 33Z" fill="#5B7BD5"/><path d="M47 18l1.2 2.6 2.8.2-2.2 1.8.7 2.7-2.5-1.5-2.4 1.5.7-2.7-2.2-1.8 2.8-.2z" fill="#FFE27A"/><rect x="30" y="28" width="40" height="6.5" rx="3.2" fill="#DDE6FF"/><circle cx="81" cy="22" r="4" fill="#DDE6FF"/></g>'
  };
  function hatId(t) {
    t = t || (window.LE_PET_DATE ? new Date(window.LE_PET_DATE) : new Date());
    var m = t.getMonth(), d = t.getDate(), h = t.getHours();
    if ((m === 11 && d === 31) || (m === 0 && d === 1)) return 'party';
    if (m === 11) return 'santa';
    if (m === 9 && d >= 24) return 'witch';
    if (h >= 23 || h < 5) return 'night';
    return '';
  }
  function hat() { return HATS[hatId()] || ''; }
  var BALL = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="#FF6B8B"/><path d="M2.5 8.5c4 2 11 2 15 0M4 14c3.5-2 8.5-2 12 0" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
  var FOOD = {
    fish: '<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M4 12c6-9 20-9 26 0-6 9-20 9-26 0z" fill="#6FB7E9"/><path d="M29 12l9-7v14z" fill="#4E97CC"/><circle cx="10" cy="10.5" r="1.6" fill="#21364A"/></svg>',
    bone: '<svg viewBox="0 0 40 24" aria-hidden="true"><g fill="#F6EEDC" stroke="#C9B48F" stroke-width="1.4"><rect x="9" y="9" width="22" height="6" rx="3"/><circle cx="8" cy="8.5" r="4"/><circle cx="8" cy="15.5" r="4"/><circle cx="32" cy="8.5" r="4"/><circle cx="32" cy="15.5" r="4"/></g></svg>',
    carrot: '<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M8 12 L32 6 L32 18Z" fill="#F28C28"/><path d="M14 11l3 1M20 13l3-1M25 10l2 1" stroke="#C86A12" stroke-width="1.2"/><path d="M32 12l6-6M32 12l7 0M32 12l6 6" stroke="#4CAF50" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bamboo: '<svg viewBox="0 0 40 24" aria-hidden="true"><rect x="4" y="9" width="30" height="6" rx="2" fill="#7CC46A"/><path d="M14 9v6M24 9v6" stroke="#4E9A3F" stroke-width="1.6"/><path d="M30 9c3-6 7-6 8-6-1 3-4 6-8 6z" fill="#5DB24A"/></svg>',
    berries: '<svg viewBox="0 0 40 24" aria-hidden="true"><circle cx="15" cy="15" r="5" fill="#6C4BC8"/><circle cx="24" cy="15" r="5" fill="#7D5BDB"/><circle cx="19.5" cy="8.5" r="5" fill="#5E3FB5"/><path d="M20 4c3-3 7-2 9-1-3 1-5 2-9 1z" fill="#4CAF50"/></svg>'
  };

  /* ---------- What the pet knows how to point at ---------- */
  function openP(id, o) { return function (cx) { cx.openPanel(id, o || {}); }; }
  /* Open Effects and bring one section into view (Poster type is lazy, so poll briefly for it). */
  function editSection(title) {
    return function (cx) {
      cx.openPanel('effects', {});
      var tries = 0;
      (function look() {
        var heads = document.querySelectorAll('.sx-sec-head h3'), hit = null;
        for (var i = 0; i < heads.length; i++) if (heads[i].textContent.trim().indexOf(title) === 0 && heads[i].offsetParent) { hit = heads[i].closest('.sx-sec'); break; }
        if (!hit) { if (++tries < 40) setTimeout(look, 75); return; }
        hit.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
        var f = hit.querySelector('.sx-sec-body button, .sx-sec-body input, .sx-sec-body [tabindex="0"]');
        if (f) f.focus({ preventScroll: true });
        hit.classList.add('pt-flash'); setTimeout(function () { hit.classList.remove('pt-flash'); }, 1300);
      })();
    };
  }
  function selectThen(id, fn) { return function (cx) { try { cx.scene.select([id]); } catch (e) {} if (fn) fn(cx); }; }
  /* say: the full line for the big bubble (opened by a click). w: the one-line whisper for when the pet speaks up by
     itself; its first action rides along as a single chip. */
  var TIPS = {
    text: { w: 'Make these words pop?', say: 'Ooh, words! Want them to pop?', acts: [['Poster type', editSection('Poster type')], ['Highlight', editSection('Highlight behind text')], ['Text styles', openP('text')]] },
    photo: { w: 'Lift the background off?', say: 'Pretty photo! I can lift the background off for you.', acts: [['Remove background', openP('cutout')], ['Filters', openP('filters')]] },
    many: { w: 'Line them up neatly?', say: 'You picked a few things. Line them up neatly?', acts: [['Arrange', openP('edit')]] },
    thing: { w: 'A new colour, maybe?', say: 'Nice pick! Try a new colour or effect.', acts: [['Edit', openP('edit')]] },
    empty: { w: 'Start from a template?', say: 'A blank page! Shall we start from a template?', acts: [['Templates', openP('design', { tab: 'templates' })], ['Add text', openP('text')]] },
    none: { w: 'A heading or a photo next?', say: 'Looking good! Add a heading or a photo?', acts: [['Add text', openP('text')], ['Photos', openP('uploads')]] },
    export: { w: 'Ready to share!', say: 'Yay, ready to share! PNG for sharp, JPG for small.', acts: [] }
  };
  /* Undo gets a thought cloud, never a box: half the time a ponder, half the time shy. */
  var UNDO_THOUGHTS = [['hmm…', 'ponder'], ['oops?', 'shy'], ['…', 'ponder'], ['I saw nothing', 'shy'], ['let me think…', 'ponder'], ['eep!', 'shy']];
  /* "How do I…" intents. k: stable key (the brain index names intents by it). w: keyword stems; on a tie the earlier
     (more specific) intent wins. ex: plain questions people ask, embedded by scripts/build-pet-brain.js. */
  var INTENTS = [
    { k: 'cutout', w: ['remov background', 'cut out', 'cutout', 'eras background', 'transparent', 'no background'], ex: ['remove the background from my photo', 'cut out the person', 'make the background transparent', 'get rid of what is behind me', 'isolate the product'], say: 'I can lift the background off a photo. Select the photo, then:', acts: [['Remove background', openP('cutout')]] },
    { k: 'templates', w: ['templat', 'start', 'design idea', 'layout'], ex: ['show me templates', 'I need a design idea', 'start from a ready-made layout', 'make a poster quickly'], say: 'Templates are a quick start. Pick one and swap in your words.', acts: [['Templates', openP('design', { tab: 'templates' })]] },
    { k: 'highlight', w: ['highlight', 'readabl', 'read', 'legibl', 'stand out'], ex: ['make my text easier to read', 'words are hard to see on the photo', 'text does not stand out', 'put a box behind the text'], say: 'A highlight behind text makes it easy to read over busy photos.', acts: [['Highlight', editSection('Highlight behind text')]] },
    { k: 'text', w: ['add text', 'head', 'titl', 'word', 'write', 'type'], ex: ['add some text', 'write a heading', 'put a title on it', 'type words on the picture'], say: 'Words live in the Text panel. Headings, body text and ready-made styles.', acts: [['Text', openP('text')]] },
    { k: 'fonts', w: ['font', 'typefac'], ex: ['change the font', 'use a different typeface', 'fancier lettering', 'handwriting style letters'], say: 'Pick a font from the font list in the bar above the canvas, or browse them all:', acts: [['Fonts', openP('fonts')]] },
    { k: 'photos', w: ['photo', 'pictur', 'imag', 'upload', 'stock'], ex: ['add a photo', 'upload my picture', 'find a free stock image', 'insert an image'], say: 'Photos: upload your own or use the free stock ones.', acts: [['Photos', openP('uploads')]] },
    { k: 'filters', w: ['filter', 'look', 'vintag', 'black white', 'grade'], ex: ['apply a filter', 'make it look vintage', 'black and white photo', 'give it a moody colour grade'], say: 'Filters change the mood of a photo in one tap.', acts: [['Filters', openP('filters')]] },
    { k: 'adjust', w: ['bright', 'contrast', 'exposur', 'saturat', 'adjust', 'sharpen'], ex: ['make the photo brighter', 'the picture is too dark', 'more vivid colours', 'sharpen my photo'], say: 'Brightness, contrast and friends are in Edit photo.', acts: [['Edit photo', openP('adjust')]] },
    { k: 'elements', w: ['shape', 'sticker', 'icon', 'element', 'illustr', 'emoji'], ex: ['add a shape', 'put a sticker on it', 'insert an icon', 'add an arrow or a circle'], say: 'Shapes, icons and stickers are in Elements.', acts: [['Elements', openP('elements')]] },
    { k: 'background', w: ['background colour', 'background color', 'backdrop', 'gradient'], ex: ['change the background colour', 'make the page blue', 'add a gradient behind everything'], say: 'Change the page colour or add a gradient in Background.', acts: [['Background', openP('background')]] },
    { k: 'draw', w: ['draw', 'pen', 'brush', 'sketch', 'doodl'], ex: ['draw on the picture', 'scribble with a pen', 'freehand doodle'], say: 'Grab a pen in Draw.', acts: [['Draw', openP('draw')]] },
    { k: 'export', w: ['download', 'export', 'save png', 'save jpg', 'pdf', 'save imag'], ex: ['download my design', 'save it as a picture', 'export to pdf', 'how do I save this'], say: 'Download as PNG, JPG or PDF. It never leaves your device.', acts: [['Download', function (cx) { cx.openPanel('export', {}); }]] },
    { k: 'resize', w: ['resiz', 'size', 'instagram', 'story', 'dimens'], ex: ['resize for instagram', 'change the page size', 'make it a story size'], say: 'You can change the page size from the design name menu at the top.', acts: [] },
    { k: 'effects', w: ['shadow', 'glow', 'outlin', 'effect', 'curv', 'neon', 'pop'], ex: ['add a drop shadow', 'make the text glow', 'curve my text', 'outline the letters'], say: 'Shadows, outlines, curved and poster type are in Effects.', acts: [['Effects', openP('effects')]] },
    { k: 'undo', w: ['undo', 'go back', 'revert'], ex: ['undo that', 'I made a mistake', 'go back a step'], say: 'Ctrl+Z undoes, Ctrl+Shift+Z redoes. The arrows at the top do the same.', acts: [] },
    { k: 'layers', w: ['layer', 'order', 'front', 'behind', 'back'], ex: ['bring this to the front', 'send it behind', 'see all layers'], say: 'Layers shows everything on the page; drag to change what sits in front.', acts: [['Layers', openP('layers')]] },
    { k: 'check', w: ['check', 'problem', 'mistak', 'review', 'anything wrong'], ex: ['check my design', 'is anything wrong', 'review my poster for problems'], say: '', check: true, acts: [] }
  ];
  function intentByKey(k) { for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i].k === k) return INTENTS[i]; return null; }

  /* ---------- Words: tiny on-device understanding (stems, synonyms, idf-weighted help search) ---------- */
  var STOP = ' a an the i to of in on for is it my me how do can you make with and or this that what where please want would like be get some your am are at by from up so just change add use turn new put set'.split(' ').reduce(function (o, w) { o[w] = 1; return o; }, {});
  var SYN = { pic: 'photo', pics: 'photo', picture: 'photo', image: 'photo', img: 'photo', colour: 'color', bg: 'background', backgrounds: 'background', erase: 'remove', delete: 'remove', bigger: 'size', smaller: 'size', larger: 'size', words: 'text', writing: 'text', letters: 'text', heading: 'text', save: 'download', brighter: 'brightness', darker: 'brightness', sticker: 'element', stickers: 'element' };
  function stem(w) { w = SYN[w] || w; return w.length > 4 ? w.replace(/(ing|ers|ed|es|s|e|y)$/, '') : w; }
  function words(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (w) { return w && !STOP[w]; }).map(stem); }
  function intentFor(q) {
    var t = ' ' + words(q).join(' ') + ' ', best = null, bs = 0;
    INTENTS.forEach(function (it) {
      var s = 0;
      it.w.forEach(function (k) { var kk = ' ' + words(k).join(' ') + ' '; if (kk.trim() && t.indexOf(kk) >= 0) s += kk.split(' ').length - 2; });
      if (s > bs) { bs = s; best = it; }
    });
    return bs ? { it: best, score: bs } : null;
  }
  var OTHER = /^(pdf|docs-|edittext-|legal|profile-|mk-style-|maker-|menu-|qr-|ws-|rsvp-|printshop|theme-|trust)/;   /* other tools' help, not this studio */
  var index = null;
  function helpIndex() {
    if (index) return Promise.resolve(index);
    var need = LE.panelux || !(LE.modules && LE.modules.need) ? Promise.resolve() : LE.modules.need('panelux').catch(function () {});
    var ux;
    return need.then(function () {
      ux = LE.panelux;
      if (!ux || !ux.ready) throw new Error('no help');
      return ux.ready();
    }).then(function () {
      var byHelp = {};
      var docs = ux.entries().filter(function (id) { return !OTHER.test(id); }).map(function (id) {
        var e = ux.entry(id) || {};
        var d = { id: id, e: e, t: words(e.title), s: words(e.short), l: words(e.long) };
        byHelp[id] = d;
        return d;
      }).filter(function (d) { return d.e.title && d.e.short; });
      var df = {};
      docs.forEach(function (d) { var seen = {}; d.t.concat(d.s, d.l).forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } }); });
      index = { docs: docs, by: byHelp, idf: function (w) { return Math.log(1 + docs.length / (1 + (df[w] || 0))); } };
      return index;
    }).catch(function () { return null; });
  }
  function searchHelp(q) {
    return helpIndex().then(function (ix) {
      if (!ix) return [];
      var qs = words(q);
      if (!qs.length) return [];
      return ix.docs.map(function (d) {
        var s = 0;
        qs.forEach(function (w) {
          var f = ix.idf(w);
          if (d.t.indexOf(w) >= 0) s += 3 * f; else if (d.s.indexOf(w) >= 0) s += 1.6 * f; else if (d.l.indexOf(w) >= 0) s += 0.7 * f;
        });
        return { d: d, s: s / Math.sqrt(qs.length) };
      }).filter(function (r) { return r.s > 1.2; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
    });
  }

  /* ---------- Smarter answers (opt-in): le-pet-brain.js, loaded on first use of the Ask box once switched on ---------- */
  var brainJs = null;
  function brainUrl() {
    var base = SELF || ((document.querySelector('script[src*="le-studio-pets.js"]') || {}).src) || new URL('../assets/js/le-studio-pets.js', location.href).href;
    return new URL('le-pet-brain.js', base).href;
  }
  function loadBrain() {
    if (LE.petBrain) return Promise.resolve(LE.petBrain);
    if (brainJs) return brainJs;
    brainJs = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = brainUrl(); s.async = true;
      s.onload = function () { if (LE.petBrain) resolve(LE.petBrain); else reject(new Error('pet brain missing')); };
      s.onerror = function () { brainJs = null; reject(new Error('pet brain did not load')); };
      document.head.appendChild(s);
    });
    return brainJs;
  }
  function brainReady() { return !!(st.brain && LE.petBrain && LE.petBrain.state() === 'ready'); }
  /* Start quietly when the model is already on this device (the Ask box got focus); never downloads by itself. */
  function warmBrain() {
    if (!st.brain || (LE.petBrain && LE.petBrain.state() !== 'off')) return;
    loadBrain().then(function (B) { return B.cached().then(function (has) { if (has) return B.start(); }); }).catch(function () {});
  }
  function enableBrain() {
    st.brain = 1; save();
    var bar = progress('Getting smarter… 0%');
    return loadBrain().then(function (B) {
      return B.start({ onProgress: function (f) { bar(f >= 1 ? 'Almost there…' : 'Getting smarter… ' + Math.round(f * 100) + '%'); } });
    }).then(function () {
      hop('is-hop'); hearts();
      say({ say: 'Done! I understand questions much better now, and it all runs on this device. Try me.', acts: [] }, { keep: 1, focusAsk: 1 });
    }, function (e) {
      st.brain = 0; save();
      say({ say: 'Hmm, that did not work: ' + (e && e.message || 'download failed') + ' I will keep using my keyword smarts.', acts: [['Try again', function () { enableBrain(); }]] }, { keep: 1 });
    });
  }
  function disableBrain() { st.brain = 0; save(); if (LE.petBrain) LE.petBrain.stop(); }
  function offerBrain() {
    say({ say: 'Want me to understand questions in your own words? I can learn from a small language model: a one-time 23 MB download from Hugging Face. After that it runs on this device, and your questions never leave it.', acts: [['Download 23 MB', function () { enableBrain(); }], ['Not now', function () { sprite.focus(); }]] }, { keep: 1 });
  }
  /* Semantic answer: intents and help entries ranked by meaning. Returns false when nothing is close enough. */
  function askBrain(text) {
    return Promise.all([LE.petBrain.search(text, 8), helpIndex()]).then(function (r) {
      var hits = r[0], ix = r[1];
      if (!hits.length || hits[0].score < 0.36) return false;
      var intent = null, helps = [];
      hits.forEach(function (h) {
        if (h.id.indexOf('i:') === 0) { if (!intent && h.score >= 0.42) intent = { it: intentByKey(h.id.slice(2)), score: h.score }; }
        else if (ix && ix.by[h.id.slice(2)] && h.score >= 0.36) helps.push({ d: ix.by[h.id.slice(2)], score: h.score });
      });
      if (intent && intent.it && intent.it.check) { checkNow(true); return true; }
      if (intent && intent.it && (!helps.length || intent.score >= helps[0].score - 0.04)) {
        var acts = intent.it.acts.slice();
        if (helps[0] && helps[0].score >= 0.52) acts.push(['More: ' + helps[0].d.e.title, function () { explain(helps[0].d); }]);
        say({ say: intent.it.say, acts: acts }, { keep: 1, focusAsk: 1 });
        return true;
      }
      if (helps.length) { explain(helps[0].d, helps.slice(1, 3).map(function (h) { return { d: h.d }; }), intent && intent.it ? intent.it.acts : null); return true; }
      return false;
    }).catch(function () { return false; });
  }

  /* ---------- Design checks: the same lint the agent uses, on the current page only ---------- */
  var KINDS = { overflow: 1, clipped: 1, 'off-page': 1, 'low-contrast': 1, 'missing-image': 1 };
  var seenProblems = {};
  function needDesign() { return LE.design && LE.design.lintRendered ? Promise.resolve() : LE.modules && LE.modules.need ? LE.modules.need('design').catch(function () {}) : Promise.resolve(); }
  function pageProblems() {
    var cx = c();
    if (!cx || !cx.S || !cx.S.project || cx.S.preview) return Promise.resolve([]);
    return needDesign().then(function () {
      if (!LE.design || !LE.design.lintRendered) return [];
      try { cx.syncProject(); } catch (e) {}
      var p = cx.S.project, pg = p.pages[p.activePage || 0];
      if (!pg) return [];
      var one = { pages: [pg], assets: p.assets, meta: p.meta };
      return LE.design.lintRendered(one).then(function (list) {
        return (list || []).filter(function (w) { return KINDS[w.kind] && w.layer; });
      });
    }).catch(function () { return []; });
  }
  function problemTip(w) {
    var id = w.layer, show = ['Show me', selectThen(id)];
    if (w.kind === 'low-contrast') return { w: 'Some text is hard to read', say: 'Psst, some text is hard to read over what is behind it. A highlight or shadow would help.', acts: [['Add highlight', selectThen(id, editSection('Highlight behind text'))], show], worry: 1 };
    if (w.kind === 'overflow') return { w: 'Some text does not fit its box', say: 'Some text does not fit its box, so part of it may be cut off.', acts: [['Show me', selectThen(id, openP('edit'))]], worry: 1 };
    if (w.kind === 'clipped') return { w: 'Text runs off the page', say: 'Some text runs past the edge of the page. Want to pull it back in?', acts: [show], worry: 1 };
    if (w.kind === 'off-page') return { w: 'Something is off the page', say: 'Something is hiding completely off the page. Was that on purpose?', acts: [show], worry: 1 };
    return { w: 'A photo is missing', say: 'A photo in this design is missing. Try adding it again.', acts: [show], worry: 1 };
  }

  /* ---------- DOM ---------- */
  var gone = false, hidden = false, home, picker, sprite, bubble, hideT, walkT, faceL = false, x = st.x, lastInput = now(), pendingHello = false;
  function btn(cls, label, html) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = html || ''; return b; }
  function build() {
    home = document.createElement('div');
    home.className = 'pt-home';
    home.setAttribute('role', 'region');
    home.setAttribute('aria-label', 'Pet companion');
    sprite = btn('pt-pet', '', '');
    sprite.hidden = true;
    bindSprite(sprite);
    bubble = document.createElement('div'); bubble.className = 'pt-bubble'; bubble.hidden = true;
    bubble.setAttribute('role', 'status'); bubble.setAttribute('aria-live', 'polite');
    picker = document.createElement('div'); picker.className = 'pt-picker'; picker.hidden = true;
    picker.setAttribute('role', 'dialog'); picker.setAttribute('aria-label', 'Pick a pet companion');
    home.appendChild(sprite);
    wh = document.createElement('div'); wh.className = 'pt-whisper'; wh.hidden = true;
    wh.setAttribute('role', 'status'); wh.setAttribute('aria-live', 'polite');
    wh.addEventListener('pointerenter', function () { clearTimeout(whT); });
    wh.addEventListener('pointerleave', function () { clearTimeout(whT); whT = setTimeout(hideWhisper, 2500); });
    wh.addEventListener('focusin', function () { clearTimeout(whT); });
    wh.addEventListener('focusout', function () { clearTimeout(whT); whT = setTimeout(hideWhisper, 2500); });
    cloud = document.createElement('div'); cloud.className = 'pt-cloud'; cloud.hidden = true; cloud.setAttribute('aria-hidden', 'true');
    home.appendChild(wh); home.appendChild(cloud);
    document.body.appendChild(home); document.body.appendChild(bubble); document.body.appendChild(picker);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!picker.hidden) { e.stopPropagation(); closePicker(true); }
      else if (!bubble.hidden && (bubble.contains(document.activeElement) || document.activeElement === sprite)) { e.stopPropagation(); closeBubble(); sprite.focus(); }
      else if (wh && !wh.hidden && (wh.contains(document.activeElement) || document.activeElement === sprite)) { e.stopPropagation(); hideWhisper(); sprite.focus(); }
    }, true);
    document.addEventListener('pointerdown', function (e) {
      if (!picker.hidden && !picker.contains(e.target)) closePicker();
    }, true);
    /* The strip changes size when the header re-renders, the start screen closes or the title grows: watch the
       header and its .sx-grow (re-bound whenever renderHead replaces it). */
    var head = document.getElementById('sx-head');
    var ro = window.ResizeObserver ? new ResizeObserver(function () { requestAnimationFrame(place); }) : null, grow = null;
    function bindGrow() { var g = head && head.querySelector('.sx-grow'); if (ro && g && g !== grow) { if (grow) ro.unobserve(grow); grow = g; ro.observe(g); } }
    if (ro && head) { ro.observe(head); bindGrow(); }
    if (head && window.MutationObserver) new MutationObserver(function () { bindGrow(); requestAnimationFrame(place); }).observe(head, { childList: true });
    window.addEventListener('resize', function () { requestAnimationFrame(place); });
    /* Light or dark theme switched: re-check how the pet stands out. */
    if (window.MutationObserver) new MutationObserver(function () { requestAnimationFrame(tone); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (window.matchMedia) { var mq = matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', tone); }
    /* Panels opening and closing (no polling): the panel head re-renders on every open. */
    var ph = document.getElementById('sx-panel-head') || document.getElementById('sx-panel');
    if (ph && window.MutationObserver) new MutationObserver(function () { requestAnimationFrame(onPanel); }).observe(ph, { childList: true, subtree: false });
    document.addEventListener('visibilitychange', live);
    paint();
    place();
  }
  /* The strip: the header's empty middle (.sx-grow). Too narrow there (phones) → the top-left of the canvas area. */
  var strip = { l: 0, t: 0, w: 0, h: 0, inHead: true, room: 0 };
  function startScreen() { var cx = c(); return !!(document.querySelector('.is-start #sx-head') || (cx && cx.S && !cx.S.project)); }
  function place() {
    if (!home) return;
    var g = document.querySelector('#sx-head .sx-grow'), head = document.getElementById('sx-head');
    var gr = g && g.getBoundingClientRect(), hr = head && head.getBoundingClientRect();
    if (gr && hr && gr.width >= 96) strip = { l: gr.left + 8, t: hr.top, w: gr.width - 16, h: hr.height, inHead: true, room: gr.width - 16 };
    else {
      var cx = c(), sg = (cx && cx.E && cx.E.stage) || document.querySelector('.sx-stage');
      var sr = sg ? sg.getBoundingClientRect() : { left: 0, top: hr ? hr.bottom : 0, width: innerWidth };
      strip = { l: sr.left + 8, t: sr.top + 6, w: Math.min(220, sr.width - 16), h: 50, inHead: false, room: sr.width - 16 };   /* whispers may use the canvas width */
    }
    home.style.left = Math.round(strip.l) + 'px'; home.style.top = Math.round(strip.t) + 'px';
    home.style.width = Math.max(0, Math.round(strip.w)) + 'px'; home.style.height = Math.round(strip.h) + 'px';
    home.classList.toggle('is-stage', !strip.inHead);
    var was = hidden;
    hidden = startScreen() || gone;
    home.classList.toggle('is-start', startScreen());
    setX(x, true);
    tone();
    live();
    if (!bubble.hidden) { if (hidden) closeBubble(); else aim(bubble); }
    if (!picker.hidden) aim(picker);
    if (hidden) { hideWhisper(); hideCloud(); } else { if (wh && !wh.hidden) beside(wh); if (cloud && !cloud.hidden) beside(cloud); }
    if (was && !hidden && pendingHello && pet()) { pendingHello = false; setTimeout(hello, 400); }
  }
  function petW() { return sprite.offsetWidth || 44; }
  function setX(v, instant) {
    x = Math.max(0, Math.min(1, v));
    var px = Math.round(x * Math.max(0, strip.w - petW()));
    if (instant) sprite.style.transition = 'none';
    sprite.style.transform = 'translateX(' + px + 'px)';
    if (instant) { void sprite.offsetWidth; sprite.style.transition = ''; }
  }
  function face(left) { faceL = !!left; sprite.classList.toggle('is-left', faceL); }
  function paint() {
    var p = pet();
    home.classList.toggle('has-pet', !!p);
    sprite.hidden = !p;
    if (p) {
      sprite.innerHTML = art(p) + '<span class="pt-zz" aria-hidden="true">z<i>z</i><i>z</i></span><span class="pt-alert" aria-hidden="true">!</span>';
      sprite.setAttribute('aria-label', nm() + ' the ' + p.kind + ': tips, design check and questions. P to pet, F to feed, B to play, arrows to move.');
      sprite.title = nm() + ' the ' + p.kind + ' · stroke for a trick: ' + nm() + ' ' + p.skill;
      sprite.dataset.pet = p.id;
      setX(x, true);
      tone();
    }
    live();
  }

  /* ---------- Standing out: a rim when the fur is close to what is behind it ---------- */
  function rgb(s) {
    var m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(s || '');
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    m = /^#([0-9a-f]{6})$/i.exec(s || '');
    if (m) { var n = parseInt(m[1], 16); return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255, a: 1 }; }
    return null;
  }
  function lum(c0) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c0.r) + 0.7152 * f(c0.g) + 0.0722 * f(c0.b); }
  function ratio(a, b) { var x1 = lum(a), x2 = lum(b); return (Math.max(x1, x2) + 0.05) / (Math.min(x1, x2) + 0.05); }
  function behind() {
    var n = strip.inHead ? document.getElementById('sx-head') : ((c() && c().E && c().E.stage) || document.querySelector('.sx-stage'));
    for (var i = 0; n && i < 6; i++, n = n.parentElement) { var col = rgb(getComputedStyle(n).backgroundColor); if (col && col.a > 0.5) return col; }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  var toneKey = '';
  function tone() {
    var p = pet(); if (!p || !home) return;
    var bg = behind(), fur = rgb(p.fur), k = p.id + bg.r + ',' + bg.g + ',' + bg.b;
    if (k === toneKey) return;
    toneKey = k;
    var r = ratio(fur, bg), light = lum(bg) > 0.4;
    /* Below 1.6:1 the outline is easy to lose (white bunny on a white bar, panda on a dark one): add a rim of the
       opposite tone. Above that, a faint one still lifts the pet off the bar. */
    home.style.setProperty('--pt-rim', light ? 'rgba(43, 34, 48, ' + (r < 1.6 ? 0.7 : 0.22) + ')' : 'rgba(255, 255, 255, ' + (r < 1.6 ? 0.85 : 0.3) + ')');
    home.classList.toggle('is-lowc', r < 1.6);
  }

  /* Bubbles and the picker hang below the strip, pointing at the pet; with no pet in view, the picker is centred. */
  function aim(box, at) {
    at = at || sprite;
    var r = at && at.offsetParent !== null ? at.getBoundingClientRect() : null, bw = box.offsetWidth || 300;
    if (!r || !r.width) {
      box.style.left = Math.round(Math.max(8, (innerWidth - bw) / 2)) + 'px'; box.style.top = '72px';
      box.style.setProperty('--pt-tip', '-100px');
      return;
    }
    var left = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2));
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(r.bottom + 10) + 'px';
    box.style.setProperty('--pt-tip', Math.round(r.left + r.width / 2 - left) + 'px');
  }

  /* ---------- Picker ---------- */
  var pickFrom = null;
  function openPicker() {
    pickFrom = document.activeElement;
    closeBubble();
    picker.innerHTML = '';
    var h = document.createElement('p'); h.className = 'pt-pick-h'; h.textContent = st.pet ? 'Switch your companion' : 'Pick a companion';
    var sub = document.createElement('p'); sub.className = 'pt-pick-sub';
    sub.textContent = 'It sits in the top bar, checks your design and answers questions. Stroke it, feed it, or send it home any time. Runs on this device.';
    var grid = document.createElement('div'); grid.className = 'pt-pick-grid';
    PETS.forEach(function (p) {
      var b = btn('pt-pick', p.name + ' the ' + p.kind + ', ' + p.skill, art(p) + '<span>' + p.name + '</span>');
      b.dataset.pet = p.id;
      if (p.id === st.pet) b.setAttribute('aria-current', 'true');
      b.onclick = function () { closePicker(); adopt(p.id); };
      grid.appendChild(b);
    });
    picker.appendChild(h); picker.appendChild(sub); picker.appendChild(grid);
    var row = document.createElement('div'); row.className = 'pt-pick-foot';
    if (st.pet) {
      var home2 = document.createElement('button'); home2.type = 'button'; home2.className = 'pt-link'; home2.textContent = 'Send ' + nm() + ' home';
      home2.onclick = function () { closePicker(); release(); };
      row.appendChild(home2);
    }
    var no = document.createElement('button'); no.type = 'button'; no.className = 'pt-link'; no.textContent = st.pet ? 'Cancel' : 'No pet, thanks';
    no.onclick = function () { closePicker(true); };
    row.appendChild(no);
    picker.appendChild(row);
    picker.hidden = false;
    aim(picker);
    var first = picker.querySelector('.pt-pick[aria-current]') || picker.querySelector('.pt-pick');
    if (first) first.focus();
  }
  function closePicker(refocus) {
    if (!picker || picker.hidden) return;
    picker.hidden = true;
    if (refocus) { var t = st.pet && !hidden ? sprite : pickFrom; try { if (t && t.focus) t.focus(); } catch (e) {} }
  }
  function adopt(id) {
    var first = !st.pet;
    st.pet = id; save(); paint(); place();
    seenProblems = {}; shown = {};
    needDesign();
    try { window.dispatchEvent(new CustomEvent('le-pet', { detail: { pet: id } })); } catch (e) {}
    if (hidden) { pendingHello = true; announce(nm() + ' will join you when a design is open.'); return; }
    if (first && !reduced()) { setX(1, true); face(true); requestAnimationFrame(function () { walkTo(0.55); }); }
    sprite.focus();
    hello();
  }
  function touchy() { return !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches); }
  function hello() {
    hop('is-hop');
    whisper({ w: 'Hi, I am ' + nm() + '! ' + (touchy() ? 'Double-tap' : 'Click') + ' me for help', say: 'Hi, I am ' + nm() + '! I keep an eye on your design. ' + (touchy() ? 'Double-tap' : 'Click') + ' me for tips or ask me anything. Stroke me for a trick, feed me, or throw me a ball!', acts: [] }, { ms: 7000 });
  }
  function release() {
    var name = pet() ? nm() : 'Your pet';
    closeBubble(); clearFood(); putAway(); hideWhisper(); hideCloud();
    st.pet = null; save(); paint();
    announce(name + ' went home. Settings › Pet companion brings a pet back.');
    try { window.dispatchEvent(new CustomEvent('le-pet', { detail: { pet: null } })); } catch (e) {}
  }
  var srLive;
  function announce(t) {
    if (!srLive) { srLive = document.createElement('div'); srLive.className = 'pt-sr'; srLive.setAttribute('role', 'status'); document.body.appendChild(srLive); }
    srLive.textContent = ''; setTimeout(function () { srLive.textContent = t; }, 30);
  }

  /* ---------- Life: one re-armed timer for naps and wandering; animations run only while the pet is seen and awake ---------- */
  function live() {
    if (!home) return;
    var on = !!pet() && !hidden && !document.hidden;
    home.classList.toggle('is-live', on && !asleep());
    if (on) arm(); else { clearTimeout(lifeT); lifeT = 0; }
  }
  var lifeT = 0, nextWander = 0, yawned = false;
  function arm(ms) {
    clearTimeout(lifeT);
    lifeT = setTimeout(tick, ms == null ? 1000 : ms);
  }
  function tick() {
    lifeT = 0;
    if (!home || !pet() || hidden || document.hidden) return;
    var t = now(), still = t - lastInput;
    if (busy()) { arm(1500); return; }
    if (still >= NAP_MS) { if (!asleep()) nap(); return; }   /* asleep: nothing runs until input wakes it */
    if (still >= NAP_MS - 1800) { if (!yawned) { yawned = true; hop('is-yawn'); } } else yawned = false;
    if (!reduced() && t >= nextWander) {
      nextWander = t + 3000 + Math.random() * 4000;
      var r = Math.random();
      if (r < 0.55) walkTo(Math.random());
      else if (r < 0.75) hop('is-wiggle');
      else if (r < 0.85) hop('is-groom');
      else if (r < 0.9) hop('is-spin');   /* chases its own tail, now and then */
    }
    var due = still < NAP_MS - 1800 ? NAP_MS - 1800 - still + 20 : NAP_MS - still + 30;
    arm(Math.min(due, Math.max(200, nextWander - t)));
  }
  function busy() { return dragging || eating || tricking || playing || !bubble.hidden || !picker.hidden || (wh && !wh.hidden) || (cloud && !cloud.hidden); }
  function asleep() { return !!(sprite && sprite.classList.contains('is-sleep')); }
  function nap() { sprite.classList.add('is-sleep'); closeBubble(); hideWhisper(); hideCloud(); home.classList.remove('is-live'); }
  function wake() { if (!asleep()) return; sprite.classList.remove('is-sleep'); hop('is-stretch'); live(); }
  function onInput() {
    lastInput = now();
    if (!home || !pet()) return;
    if (asleep()) wake(); else if (!lifeT && !hidden) arm();
  }
  ['pointerdown', 'keydown', 'wheel'].forEach(function (t) { document.addEventListener(t, onInput, { capture: true, passive: true }); });
  function hop(cls) { if (!pet()) return; cls = cls || 'is-hop'; sprite.classList.remove(cls); void sprite.offsetWidth; sprite.classList.add(cls); setTimeout(function () { sprite.classList.remove(cls); }, 900); }
  function walkTo(v, done) {
    if (!pet()) return;
    v = Math.max(0, Math.min(1, v));
    var dist = Math.abs(v - x) * Math.max(0, strip.w - petW());
    if (dist < 4) { if (done) done(); return; }
    face(v < x);
    var ms = reduced() ? 0 : Math.max(450, dist * 8);
    sprite.style.setProperty('--pt-walk', ms + 'ms');
    sprite.classList.add('is-walk');
    setX(v);
    clearTimeout(walkT);
    walkT = setTimeout(function () { sprite.classList.remove('is-walk'); if (done) done(); }, ms + 30);
  }
  /* Eyes follow the pointer (a few SVG units at most). Moving the pointer counts as being here. */
  var look = null, lookRaf = 0, lastChase = 0;
  document.addEventListener('pointermove', function (e) {
    if (!home || !pet() || hidden) return;
    lastInput = now();
    if (asleep()) { wake(); return; }
    if (!lifeT) arm();
    if (reduced()) return;
    /* Curious: the pointer wandering into the pet's empty strip makes it trot over (not while it is busy). */
    if (now() - lastChase > 1400 && e.clientY >= strip.t && e.clientY <= strip.t + strip.h && e.clientX >= strip.l && e.clientX <= strip.l + strip.w && !busy()) {
      var dxp = e.clientX - (strip.l + petCenter());
      if (Math.abs(dxp) > 70) { lastChase = now(); walkTo((e.clientX - strip.l - petW() / 2 - (dxp > 0 ? 34 : -34)) / Math.max(1, strip.w - petW())); }
    }
    look = [e.clientX, e.clientY];
    if (lookRaf) return;
    lookRaf = requestAnimationFrame(function () {
      lookRaf = 0;
      var g = sprite.querySelector('.pt-look'); if (!g || !look) return;
      var r = sprite.getBoundingClientRect(), dx = look[0] - (r.left + r.width / 2), dy = look[1] - (r.top + r.height * 0.5), d = Math.sqrt(dx * dx + dy * dy) || 1;
      var k = Math.min(1, d / 160), ox = dx / d * 2.4 * k * (faceL ? -1 : 1), oy = dy / d * 2 * k;
      g.setAttribute('transform', 'translate(' + ox.toFixed(2) + ' ' + oy.toFixed(2) + ')');
    });
  }, { passive: true });
  function turnToSelection(cx) {
    try {
      var ids = cx.sel ? cx.sel() : [];
      var r = ids.length && cx.scene.screenRect ? cx.scene.screenRect(ids[0]) : null;
      var sr = sprite.getBoundingClientRect();
      if (r && r.width) face(r.left + r.width / 2 < sr.left + sr.width / 2);
    } catch (e) {}
  }

  /* ---------- Petting: hover makes it happy; strokes (back and forth over it) make it purr; enough strokes, a trick ---------- */
  var strokes = 0, strokeT = 0, lastDir = 0, run = 0, lastPX = null, tricking = false, trickAt = 0;
  function word(t) {
    if (reduced()) return;
    var n = document.createElement('span'); n.className = 'pt-word'; n.setAttribute('aria-hidden', 'true'); n.textContent = t;
    sprite.appendChild(n); setTimeout(function () { n.remove(); }, 1300);
  }
  function stroke() {
    strokes++;
    clearTimeout(strokeT); strokeT = setTimeout(function () { strokes = 0; sprite.classList.remove('is-purr'); }, 1400);
    sprite.classList.add('is-purr', 'is-happy');
    if (strokes % 2 === 0) hearts();
    if (strokes >= 5) { strokes = 0; trick(); }
  }
  function trick() {
    var p = pet(); if (!p || tricking || now() - trickAt < 2500) return;
    tricking = true; trickAt = now();
    wake();
    sprite.classList.remove('is-purr');
    hop('is-trick-' + p.trick);
    word(p.word); hearts(); love(1);
    announce(nm() + ' ' + p.skill + '.');
    setTimeout(function () { tricking = false; }, 1100);
  }
  function petIt() { onInput(); sprite.classList.add('is-happy'); hearts(); word(pet().word); setTimeout(function () { sprite.classList.remove('is-happy'); }, 1200); stroke(); stroke(); }

  /* ---------- Feeding: food drops beside the pet, it walks over and eats in three bites ---------- */
  var eating = false, food = null, lastFed = 0;
  function clearFood() { if (food) { food.remove(); food = null; } eating = false; sprite && sprite.classList.remove('is-eat'); }
  function feed() {
    var p = pet(); if (!p || hidden || eating) return;
    wake(); closeBubble(); hideWhisper(); putAway();
    if (now() - lastFed < 20000) { hop('is-no'); thought('so full…', 'shy', 1800); return; }
    eating = true;
    food = document.createElement('span'); food.className = 'pt-food'; food.setAttribute('aria-hidden', 'true'); food.innerHTML = FOOD[p.food] || FOOD.fish;
    var span = Math.max(1, strip.w - petW()), at = x < 0.5 ? Math.min(1, x + 0.25 + Math.random() * 0.2) : Math.max(0, x - 0.25 - Math.random() * 0.2);
    var fx = Math.round(at * span + petW() / 2 - 14);
    food.style.left = fx + 'px';
    home.appendChild(food);
    var land = reduced() ? 0 : 520;
    setTimeout(function () {
      if (!food) return;
      /* Stand beside the food, facing it. */
      var side = at > x ? -1 : 1, target = (fx + 14 - petW() / 2 + side * petW() * 0.55) / span;
      walkTo(target, function () {
        if (!food) return;
        face(fx + 14 < sprite.getBoundingClientRect().left - home.getBoundingClientRect().left + petW() / 2);
        sprite.classList.add('is-eat');
        var bites = 0;
        (function bite() {
          if (!food) return;
          bites++;
          food.dataset.bite = String(bites);
          crumbs();
          if (bites < 3) { setTimeout(bite, reduced() ? 150 : 520); return; }
          setTimeout(function () {
            clearFood(); lastFed = now();
            hop('is-hop'); hearts(); word('yum!'); love(2);
            announce(nm() + ' ate the ' + p.food + '. Yum!');
          }, reduced() ? 100 : 420);
        })();
      });
    }, land);
  }
  function crumbs() {
    if (reduced() || !food) return;
    var n = document.createElement('span'); n.className = 'pt-crumbs'; n.setAttribute('aria-hidden', 'true'); n.innerHTML = '<i></i><i></i><i></i>';
    food.appendChild(n); setTimeout(function () { n.remove(); }, 600);
  }

  /* ---------- Drag along the strip; click to talk; keys: arrows move, P pets, F feeds ---------- */
  var dragging = false;
  function bindSprite(b) {
    var sx0 = 0, x0 = 0, moved = false, id = null, holdT = 0, held = false, lastType = '', lastTap = 0;
    b.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') { b.classList.add('is-happy'); lastPX = null; } });
    b.addEventListener('pointerleave', function () { if (!strokes) b.classList.remove('is-happy'); lastPX = null; run = 0; });
    b.addEventListener('pointerdown', function (e) {
      lastType = e.pointerType || '';
      if (e.button !== 0) return;
      id = e.pointerId; sx0 = e.clientX; x0 = x; moved = false; held = false;
      try { b.setPointerCapture(id); } catch (er) {}
      /* Touch: press and hold to pet (a drag still moves the pet). */
      if (e.pointerType === 'touch') { clearTimeout(holdT); holdT = setTimeout(function () { if (!moved) { held = true; petIt(); } }, 520); }
    });
    b.addEventListener('pointermove', function (e) {
      if (id === e.pointerId && e.buttons) {
        var dx = e.clientX - sx0;
        if (!moved && Math.abs(dx) < 6) return;
        if (!moved) { moved = true; clearTimeout(holdT); dragging = true; b.classList.add('is-held'); closeBubble(); hideWhisper(); hideCloud(); }
        var span = Math.max(1, strip.w - petW());
        face(dx < 0);
        setX(x0 + dx / span, true);
        return;
      }
      /* Mouse over the pet with no button: strokes are direction changes after a few pixels of travel. */
      if (e.pointerType === 'touch' || asleep() || eating) return;
      if (lastPX != null) {
        var d = e.clientX - lastPX, dir = d > 0 ? 1 : d < 0 ? -1 : 0;
        if (dir) {
          if (dir !== lastDir && run > 7) { stroke(); run = 0; }
          if (dir !== lastDir) run = 0;
          run += Math.abs(d); lastDir = dir;
        }
      }
      lastPX = e.clientX;
    });
    function end(e) {
      if (id !== e.pointerId) return;
      id = null; clearTimeout(holdT);
      if (moved) { dragging = false; b.classList.remove('is-held'); hop('is-land'); st.x = x; save(); }
    }
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('click', function (e) {
      if (moved || held) { moved = false; held = false; e.preventDefault(); return; }
      var type = lastType; lastType = '';
      wake();
      /* Touch: one tap is a hello and a one-line tip; a double tap opens the big bubble. Mouse and keyboard: a click. */
      if (type === 'touch') {
        if (now() - lastTap < 400) { lastTap = 0; hideWhisper(); hop('is-hop'); talk(); return; }
        lastTap = now();
        if (!bubble.hidden) { closeBubble(); return; }
        hop('is-hop'); hearts();
        var k = kindOf(c()), tip = TIPS[k] || TIPS.none;
        if (!touchHinted) { touchHinted = true; tip = { w: 'Double-tap me for help', say: tip.say, acts: tip.acts }; }
        whisper(tip);
        return;
      }
      if (!bubble.hidden) { closeBubble(); return; }
      hideWhisper(); hop('is-hop'); hearts();
      talk();
    });
    b.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); walkTo(x + (k === 'ArrowLeft' ? -0.08 : 0.08)); st.x = Math.max(0, Math.min(1, x)); save(); }
      else if (k === 'p' || k === 'P') { e.preventDefault(); e.stopPropagation(); petIt(); }
      else if (k === 'f' || k === 'F') { e.preventDefault(); e.stopPropagation(); feed(); }
      else if (k === 'b' || k === 'B') { e.preventDefault(); e.stopPropagation(); play(); }
    });
  }
  function hearts() {
    if (reduced() || !sprite) return;
    var n = document.createElement('span'); n.className = 'pt-hearts'; n.setAttribute('aria-hidden', 'true');
    n.innerHTML = '<i>♥</i><i>♥</i><i>♥</i>';
    sprite.appendChild(n); setTimeout(function () { n.remove(); }, 1200);
  }

  /* ---------- Speaking up by itself: a one-line whisper beside the pet, or a thought cloud. The big bubble opens only
     when the person clicks the pet (double-taps on touch) or the whisper's text. ---------- */
  var wh, cloud, whT = 0, cloudT = 0, touchHinted = false;
  function petCenter() { return x * Math.max(0, strip.w - petW()) + petW() / 2; }
  /* Beside the pet on the side with more room (right first when it has enough); below it only when neither side fits. */
  function beside(el) {
    var span = Math.max(0, strip.w - petW()), pl = Math.round(x * span), pw = petW();
    var right = strip.room - (pl + pw) - 8, left = pl - 8;
    var side = right >= 160 || right >= left ? 'r' : 'l', room = side === 'r' ? right : left;
    el.style.left = ''; el.style.right = '';
    if (room < 120) {
      el.style.maxWidth = Math.max(150, Math.min(strip.room, 300)) + 'px';
      el.style.left = Math.max(0, Math.min(pl - 16, strip.room - 170)) + 'px';
      el.dataset.side = 'b';
      return 'b';
    }
    el.style.maxWidth = Math.min(room, 340) + 'px';
    if (side === 'r') el.style.left = (pl + pw + 6) + 'px'; else el.style.right = (strip.w - pl + 6) + 'px';
    el.dataset.side = side;
    return side;
  }
  function whisper(tip, o) {
    o = o || {};
    if (!home || !pet() || hidden || !bubble.hidden || !picker.hidden || dragging) return false;
    wh.innerHTML = '';
    var t = document.createElement('button'); t.type = 'button'; t.className = 'pt-w-t'; t.textContent = tip.w || tip.say;
    t.title = 'More from ' + nm();
    t.onclick = function () { hideWhisper(); say(tip, { keep: 1 }); };
    wh.appendChild(t);
    var a = tip.acts && tip.acts[0];
    if (a) {
      var ch = document.createElement('button'); ch.type = 'button'; ch.className = 'pt-w-act'; ch.textContent = a[0];
      ch.onclick = function () { hideWhisper(); try { a[1](c()); } catch (e) { console.error(e); } };
      wh.appendChild(ch);
    }
    wh.classList.toggle('is-worry', !!tip.worry);
    sprite.classList.toggle('is-worry', !!tip.worry);
    hideCloud();
    wh.hidden = false;
    var side = beside(wh);
    if (side !== 'b') face(side === 'l');
    wh.classList.remove('is-in'); void wh.offsetWidth; wh.classList.add('is-in');
    hop(tip.worry ? 'is-hop' : 'is-talk');
    clearTimeout(whT);
    whT = setTimeout(hideWhisper, o.ms || (tip.worry ? 9000 : 6000));
    return true;
  }
  function hideWhisper() { if (!wh) return; clearTimeout(whT); if (wh.contains(document.activeElement) && sprite) sprite.focus(); wh.hidden = true; if (bubble && bubble.hidden && sprite) sprite.classList.remove('is-worry'); }
  function thought(text, mood, ms) {
    if (!home || !pet() || hidden || !bubble.hidden) return;
    hideWhisper();
    cloud.innerHTML = '';
    var sp = document.createElement('span'); sp.textContent = text; cloud.appendChild(sp);
    cloud.appendChild(document.createElement('i')); cloud.appendChild(document.createElement('i'));
    cloud.hidden = false;
    var side = beside(cloud);
    if (side !== 'b') face(side === 'l');
    cloud.classList.remove('is-in'); void cloud.offsetWidth; cloud.classList.add('is-in');
    sprite.classList.remove('is-shy', 'is-ponder'); sprite.classList.add(mood === 'shy' ? 'is-shy' : 'is-ponder');
    clearTimeout(cloudT);
    cloudT = setTimeout(hideCloud, ms || 2200);
  }
  function hideCloud() { if (!cloud) return; clearTimeout(cloudT); cloud.hidden = true; if (sprite) sprite.classList.remove('is-shy', 'is-ponder'); }
  function ponder() { var t = UNDO_THOUGHTS[Math.floor(Math.random() * UNDO_THOUGHTS.length)]; wake(); thought(t[0], t[1]); }

  /* ---------- Fun: friendship, a name of its own, a ball, confetti ---------- */
  function lvl(n) { return Math.min(5, Math.floor(Math.sqrt((n || 0) / 3))); }
  function love(n, quiet) {
    var before = lvl(st.love);
    st.love = (st.love || 0) + n; save();
    var after = lvl(st.love);
    if (after > before && !quiet) { hearts(); setTimeout(function () { whisper({ w: nm() + ' loves you a little more ♥', say: nm() + ' loves you a little more. Friendship ' + after + ' of 5: stroke, feed and play to grow it.', acts: [] }); }, 1000); }
  }
  function renameIn(who, nb) {
    var inp = document.createElement('input'); inp.className = 'pt-rename'; inp.maxLength = 20; inp.value = nm(); inp.setAttribute('aria-label', 'New name');
    who.replaceChild(inp, nb); inp.focus(); inp.select();
    var done = false;
    function finish(ok) {
      if (done) return; done = true;
      var v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 20);
      if (ok && v) { st.names = st.names || {}; st.names[st.pet] = v; save(); paint(); hop('is-hop'); hearts(); }
      nb.textContent = nm(); nb.title = 'Rename ' + nm();
      if (inp.parentNode) who.replaceChild(nb, inp);
      nb.focus();
    }
    inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    inp.addEventListener('blur', function () { finish(true); });
  }
  function confetti() {
    if (reduced() || !sprite) return;
    var n = document.createElement('span'); n.className = 'pt-confetti'; n.setAttribute('aria-hidden', 'true');
    var cols = ['#FF5C8A', '#FFD43B', '#4DABF7', '#69DB7C', '#B197FC', '#FF922B'], h = '';
    for (var i = 0; i < 14; i++) { var a = (i / 14) * Math.PI * 2, r = 26 + Math.random() * 18; h += '<i style="--dx:' + Math.round(Math.cos(a) * r) + 'px;--dy:' + Math.round(Math.sin(a) * r - 14) + 'px;--rot:' + Math.round(Math.random() * 360) + 'deg;background:' + cols[i % cols.length] + '"></i>'; }
    n.innerHTML = h; sprite.appendChild(n); setTimeout(function () { n.remove(); }, 1200);
  }
  /* A ball: the pet chases and bats it a few times; click the ball to throw it again. Put away after 20 s. */
  var ball = null, ballT = 0, playing = false;
  function ballX() { return ball ? parseFloat(ball.style.left) || 0 : 0; }
  function rollBall(px) {
    var max = Math.max(0, strip.w - 20); px = Math.max(0, Math.min(max, px));
    ball.style.setProperty('--pt-roll', Math.round((px - ballX()) * 5) + 'deg');
    ball.style.left = Math.round(px) + 'px';
  }
  function putAway() { clearTimeout(ballT); if (ball) { ball.remove(); ball = null; } playing = false; }
  function play(rounds) {
    if (!pet() || hidden || eating) return;
    wake(); closeBubble(); hideWhisper(); hideCloud();
    if (!ball) {
      ball = btn('pt-ball', 'Throw the ball', BALL);
      ball.onclick = function () {
        if (playing) return;
        clearTimeout(ballT); wake();
        var pc = petCenter(), d = 70 + Math.random() * 120, to = ballX() + 10 > pc ? ballX() + d : ballX() - d;
        if (to < 0 || to > strip.w - 20) to = ballX() + (to < 0 ? d : -d);
        rollBall(to);
        setTimeout(function () { chase(2); }, 450);
      };
      var pc0 = petCenter(), start0 = pc0 + (pc0 < strip.w / 2 ? 80 : -100);
      ball.style.left = Math.max(0, Math.min(strip.w - 20, start0)) + 'px';
      home.appendChild(ball);
      ball.classList.add('is-drop');
    }
    setTimeout(function () { chase(rounds || 3); }, reduced() ? 0 : 450);
  }
  function chase(n) {
    if (!ball) return;
    playing = true; clearTimeout(ballT);
    var bx = ballX() + 10, span = Math.max(1, strip.w - petW()), side = bx > petCenter() ? -1 : 1;
    walkTo((bx - petW() / 2 + side * petW() * 0.45) / span, function () {
      if (!ball) { playing = false; return; }
      face(bx < petCenter());
      hop('is-bat');
      setTimeout(function () {
        if (!ball) { playing = false; return; }
        var dir = bx > petCenter() ? 1 : -1, d = 60 + Math.random() * 130, to = bx - 10 + dir * d;
        if (to < 0 || to > strip.w - 20) to = bx - 10 - dir * d;
        rollBall(to);
        if (n > 1) setTimeout(function () { chase(n - 1); }, reduced() ? 50 : 600);
        else { playing = false; word('again!'); love(1); ballT = setTimeout(putAway, 20000); }
      }, reduced() ? 20 : 240);
    });
  }

  /* ---------- Talking ---------- */
  function closeBubble() { if (bubble) bubble.hidden = true; clearTimeout(hideT); if (sprite) sprite.classList.remove('is-worry'); }
  function link(text, fn, title) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pt-link'; b.textContent = text; if (title) b.title = title; b.onclick = fn; return b; }
  function say(tip, o) {
    o = o || {};
    if (!home || !pet() || hidden) return;
    hideWhisper(); hideCloud();
    bubble.innerHTML = '';
    var who = document.createElement('p'); who.className = 'pt-who';
    var nb = document.createElement('button'); nb.type = 'button'; nb.className = 'pt-name'; nb.textContent = nm(); nb.title = 'Rename ' + nm();
    nb.onclick = function () { renameIn(who, nb); };
    who.appendChild(nb);
    var lv = lvl(st.love);
    if (lv) { var hs = document.createElement('span'); hs.className = 'pt-love'; hs.textContent = new Array(lv + 1).join('♥'); hs.title = 'Friendship ' + lv + ' of 5'; who.appendChild(hs); }
    if (brainReady()) who.appendChild(document.createTextNode(' · smart'));
    var p = document.createElement('p'); p.className = 'pt-say'; p.textContent = tip.say;
    bubble.appendChild(who); bubble.appendChild(p);
    if (tip.more) { var m = document.createElement('p'); m.className = 'pt-more'; m.textContent = tip.more; bubble.appendChild(m); }
    if (tip.bar) bubble.appendChild(tip.bar);
    var row = document.createElement('div'); row.className = 'pt-acts';
    (tip.acts || []).forEach(function (a) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pt-act'; b.textContent = a[0];
      b.onclick = function () { closeBubble(); try { a[1](c()); } catch (e) { console.error(e); } };
      row.appendChild(b);
    });
    if (row.children.length) bubble.appendChild(row);
    if (!tip.bar) {
      /* Ask box: keyword understanding on this device; with Smarter answers on, the small model. */
      var f = document.createElement('form'); f.className = 'pt-ask';
      var lab = document.createElement('label'); lab.className = 'pt-sr'; lab.textContent = 'Ask ' + nm(); lab.htmlFor = 'pt-q';
      var q = document.createElement('input'); q.id = 'pt-q'; q.type = 'text'; q.autocomplete = 'off'; q.maxLength = 160; q.placeholder = 'Ask ' + nm() + ', e.g. “make my text pop”';
      var go = btn('pt-go', 'Ask', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>');
      go.type = 'submit';
      f.appendChild(lab); f.appendChild(q); f.appendChild(go);
      f.addEventListener('submit', function (e) { e.preventDefault(); ask(q.value); });
      q.addEventListener('keydown', function (e) { e.stopPropagation(); });   /* typing here never fires studio shortcuts */
      q.addEventListener('focus', warmBrain);
      bubble.appendChild(f);
      var foot = document.createElement('div'); foot.className = 'pt-foot';
      foot.appendChild(link('Check design', function () { checkNow(true); }));
      foot.appendChild(link('Feed', function () { feed(); }, 'Give ' + nm() + ' a treat (F)'));
      foot.appendChild(link('Play', function () { play(); }, 'Throw a ball (B)'));
      if (!st.brain) foot.appendChild(link('Smarter answers', offerBrain, 'Understands questions in your own words: a one-time 23 MB download'));
      foot.appendChild(link('More', function () { openPicker(); }, 'Switch pet or send it home'));
      var cl = btn('pt-x', 'Close', '×'); cl.onclick = function () { closeBubble(); sprite.focus(); };
      foot.appendChild(cl);
      bubble.appendChild(foot);
    }
    bubble.hidden = false;
    aim(bubble);
    sprite.classList.toggle('is-worry', !!tip.worry);
    if (tip.worry) hop('is-hop'); else hop('is-talk');
    clearTimeout(hideT);
    if (!o.keep) hideT = setTimeout(function () { if (!bubble.contains(document.activeElement)) closeBubble(); }, tip.worry ? 14000 : 9000);
    if (o.focusAsk && q) q.focus();
  }
  function progress(text) {
    var wrap = document.createElement('div'); wrap.className = 'pt-prog';
    var bar = document.createElement('i'); wrap.appendChild(bar);
    say({ say: text, acts: [], bar: wrap }, { keep: 1 });
    sprite.classList.add('is-think');
    return function (t) {
      var sayEl = bubble.querySelector('.pt-say'); if (sayEl) sayEl.textContent = t;
      var m = /(\d+)%/.exec(t); bar.style.width = (m ? m[1] : 100) + '%';
      if (!/%/.test(t)) sprite.classList.remove('is-think');
    };
  }
  function ask(text) {
    text = String(text || '').trim();
    if (!text) return;
    if (/^(go )?(home|away|bye|goodbye)\b|send (you )?home/i.test(text)) { release(); return; }
    if (/^(hi|hello|hey|yo)\b/i.test(text)) { say({ say: 'Hi! I am ' + nm() + '. Ask me how to do something, like “add a shadow” or “make text easier to read”.', acts: [] }, { keep: 1, focusAsk: 1 }); return; }
    if (/\b(feed|food|hungry|treat|snack|eat)\b/i.test(text)) { feed(); return; }
    if (/(good (boy|girl|pet)|cute|love you|pat|pet you)/i.test(text) && text.length < 30) { petIt(); say({ say: 'Aww, thank you! ♥', acts: [] }, { keep: 1, focusAsk: 1 }); return; }
    sprite.classList.add('is-think');
    var smart = brainReady() ? askBrain(text) : Promise.resolve(false);
    smart.then(function (done) {
      if (done) { sprite.classList.remove('is-think'); return; }
      var hit = intentFor(text);
      if (hit && hit.it.check) { sprite.classList.remove('is-think'); checkNow(true); return; }
      return searchHelp(text).then(function (rs) {
        sprite.classList.remove('is-think');
        /* A help entry whose title covers the whole question ("blur background" → Blur background) beats a broad
           intent; otherwise the intent answers, with the help entry as "More" only when its title is on topic. */
        var qs = words(text), top = rs[0], cover = top && qs.length ? qs.filter(function (w) { return top.d.t.indexOf(w) >= 0; }).length / qs.length : 0;
        if (top && cover === 1 && qs.length > 1) { explain(top.d, rs.slice(1), hit && hit.it.acts); return; }
        if (hit) {
          var acts = hit.it.acts.slice();
          if (top && cover >= 0.5) acts.push(['More: ' + top.d.e.title, function () { explain(top.d); }]);
          say({ say: hit.it.say, acts: acts }, { keep: 1, focusAsk: 1 });
          return;
        }
        if (rs.length) { explain(rs[0].d, rs.slice(1)); return; }
        var acts2 = st.brain ? [] : [['Smarter answers', offerBrain]];
        say({ say: 'Hmm, I do not know that one yet. Try a few words, like “blur background”, “curved text” or “download PDF”.', acts: acts2 }, { keep: 1, focusAsk: 1 });
      });
    });
  }
  function explain(d, also, lead) {
    var acts = (lead || []).slice();
    var host = document.querySelector('[data-le-help="' + (window.CSS && CSS.escape ? CSS.escape(d.id) : d.id) + '"]');
    if (host && host.offsetParent && LE.panelux) acts.push(['Show me', function () { LE.panelux.open(d.id); }]);
    (also || []).forEach(function (r) { acts.push([r.d.e.title, function () { explain(r.d); }]); });
    say({ say: d.e.title + ': ' + d.e.short, more: d.e.long || '', acts: acts }, { keep: 1, focusAsk: 1 });
  }

  /* ---------- Watching the work ---------- */
  function kindOf(cx) {
    var ids = cx.sel ? cx.sel() : [];
    if (ids.length > 1) return 'many';
    if (ids.length === 1) { var l = cx.L && cx.L(ids[0]); if (l) return l.type === 'text' ? 'text' : l.type === 'image' ? 'photo' : 'thing'; }
    var ls = cx.scene && cx.scene.layers ? cx.scene.layers() : [];
    return ls.filter(function (l) { return !l.background && !l.locked; }).length ? 'none' : 'empty';
  }
  function typing() { var a = document.activeElement; return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !(bubble && bubble.contains(a))); }
  var shown = {};
  function talk() {
    var cx = c(); if (!cx) return;
    var k = kindOf(cx);
    pageProblems().then(function (list) {
      if (list.length) { say(problemTip(list[0])); seenProblems[list[0].layer + list[0].kind] = 1; return; }
      say(TIPS[k], { keep: 1 });
    });
  }
  function suggest(force) {
    var cx = c(); if (!cx || !pet() || hidden) return;
    if (force) { talk(); return; }
    if (st.quiet || typing() || !bubble.hidden || asleep()) return;
    var k = kindOf(cx);
    if (shown[k]) return;   /* each kind of tip once per visit: helpful, never nagging */
    shown[k] = 1;
    whisper(TIPS[k]);
  }
  function checkNow(manual) {
    if (!pet()) return Promise.resolve([]);
    if (manual) { sprite.classList.add('is-think'); say({ say: 'Sniffing around your design…', acts: [] }, { keep: 1 }); }
    return pageProblems().then(function (list) {
      sprite.classList.remove('is-think');
      if (manual) {
        if (!list.length) { hearts(); say({ say: 'All clear! Text fits, nothing is off the page and the words are easy to read.', acts: [] }, { keep: 1 }); }
        else { var t = problemTip(list[0]); if (list.length > 1) t.more = 'I found ' + list.length + ' things to look at. This is the first.'; say(t, { keep: 1 }); list.forEach(function (w) { seenProblems[w.layer + w.kind] = 1; }); }
        return list;
      }
      var fresh = list.filter(function (w) { return !seenProblems[w.layer + w.kind]; });
      list.forEach(function (w) { seenProblems[w.layer + w.kind] = 1; });
      if (fresh.length && bubble.hidden && !typing() && !dragging) { wake(); whisper(problemTip(fresh[0])); }
      return list;
    });
  }
  /* After edits settle: a quiet look for new problems (each problem is mentioned once). */
  var settleT = 0, lastCheck = 0;
  function settle() {
    if (!pet() || hidden) return;
    clearTimeout(settleT);
    settleT = setTimeout(function () {
      if (document.hidden || typing()) { settle(); return; }
      if (now() - lastCheck < 5000) return;
      lastCheck = now();
      checkNow(false);
    }, 3500);
  }
  var wasExport = false;
  function onPanel() {
    var cx = c(); if (!cx || !home || !cx.S) return;
    var g = !!(cx.isPhone && cx.isPhone() && cx.S.panel);   /* phone sheet open: keep the canvas clear */
    if (g !== gone) { gone = g; if (gone) { closeBubble(); closePicker(); } place(); }
    var on = cx.S.panel === 'export';
    if (on && !wasExport && pet() && !hidden) { wake(); hop('is-hop'); hearts(); confetti(); if (bubble.hidden && !st.quiet) whisper(TIPS.export); }
    wasExport = on;
  }

  var hook = function (name, fn) { (P._hooks[name] = P._hooks[name] || []).push(fn); };
  var selT;
  hook('select', function (cx) {
    if (!pet()) return;
    turnToSelection(cx || c());
    clearTimeout(selT); selT = setTimeout(function () { suggest(false); }, 700);
  });
  hook('panel-close', function () { requestAnimationFrame(onPanel); });
  var undoAt = 0;
  function markUndo() { undoAt = now(); }
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) markUndo(); }, true);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-cmd="undo"]')) markUndo(); }, true);
  hook('history', function () {
    if (!pet()) return;
    if (now() - undoAt < 600) { undoAt = 0; if (bubble.hidden) ponder(); }
    settle();
    if (hidden) requestAnimationFrame(place);   /* a design opening from the start screen */
  });
  var edits = 0;
  hook('change', function () {
    if (!pet()) return;
    if (!asleep() && Math.random() < 0.2) hop('is-wiggle');
    if (++edits === 40 && !hidden) { confetti(); whisper({ w: 'You are on a roll!', say: 'Forty edits and counting. You are on a roll!', acts: [] }); }
    settle();
  });
  /* Deleting something: a little wave goodbye. */
  document.addEventListener('keydown', function (e) {
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || e.ctrlKey || e.metaKey || typing() || !pet()) return;
    var cx = c(); if (!cx || !cx.sel || !cx.sel().length) return;
    setTimeout(function () { thought(['bye-bye!', 'poof!', 'see ya!'][Math.floor(Math.random() * 3)], 'shy', 1600); }, 60);
  }, true);

  function start() {
    if (home) return;
    build();
    var day = new Date().toDateString();
    if (st.pet && st.day !== day) { st.day = day; love(1, true); }   /* a visit a day counts a little */
    if (st.pet && hatId() === 'night') setTimeout(function () { whisper({ w: 'Burning the midnight oil?', say: 'Burning the midnight oil? I put my nightcap on. Do not forget to rest!', acts: [] }); }, 2500);
  }
  if (window.LEStudio && window.LEStudio.scene) start(); else hook('ready', start);
  window.LEStudioPets = {
    pets: PETS.map(function (p) { return { id: p.id, name: p.name, kind: p.kind, skill: p.skill }; }),
    choose: function (id) { if (!home) start(); if (byId(id)) adopt(id); },
    release: function () { if (home) release(); else { st.pet = null; save(); } },
    pick: function () { if (!home) start(); openPicker(); },
    suggest: function () { suggest(true); },
    ask: function (q) { ask(q); },
    check: function () { return checkNow(true); },
    feed: function () { feed(); },
    play: function () { play(); },
    rename: function (v) { if (!pet()) return; st.names = st.names || {}; st.names[st.pet] = String(v || '').trim().slice(0, 20) || undefined; save(); paint(); },
    whisper: function (t) { return whisper({ w: t, say: t, acts: [] }); },
    undo: function () { if (pet()) ponder(); },
    pet: function () { if (pet()) petIt(); },
    trick: function () { if (pet()) trick(); },
    nap: function () { if (pet()) { lastInput = 0; nap(); } },
    brain: function (on) { if (on) return enableBrain(); disableBrain(); return Promise.resolve(); },
    offerBrain: function () { offerBrain(); },
    state: function () { return { pet: st.pet, quiet: !!st.quiet, brain: !!st.brain, brainState: LE.petBrain ? LE.petBrain.state() : 'off', x: x, asleep: asleep(), eating: eating, love: st.love || 0, level: lvl(st.love), name: nm(), hat: hatId(), whisper: wh && !wh.hidden ? wh.textContent : '', cloud: cloud && !cloud.hidden ? cloud.textContent : '', tip: bubble && !bubble.hidden ? (bubble.querySelector('.pt-say') || {}).textContent || '' : '' }; },
    _intents: function () { return INTENTS.map(function (i) { return { k: i.k, ex: i.ex.concat(i.say ? [i.say] : []) }; }); },
    _helpDocs: function () { return helpIndex().then(function (ix) { return ix ? ix.docs.map(function (d) { return { id: d.id, text: d.e.title + '. ' + d.e.short }; }) : []; }); }
  };
})();
