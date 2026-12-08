/* A tiny mini app for developing and testing the studio (docs/MINIAPPS.md). Not shipped, not in the catalogue: it
   registers with dev: true. It uses every control type, a flowing list that runs over several pages, and a photo. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;
  var CSS = '.mp-fixture .fx-head{display:flex;justify-content:space-between;align-items:flex-end;gap:6mm;border-bottom:0.6mm solid var(--mp-accent);padding-bottom:3mm;margin-bottom:4mm}' +
    '.mp-fixture .fx-title{font-size:20pt;font-weight:700;line-height:1.1;max-height:18mm;overflow:hidden;flex:1;min-width:0}' +
    '.mp-fixture .fx-date{color:var(--mp-muted);font-size:9pt;white-space:nowrap}' +
    '.mp-fixture .fx-pic{width:100%;height:40mm;object-fit:cover;border-radius:2mm;margin-bottom:4mm}' +
    '.mp-fixture .fx-item{display:flex;gap:3mm;padding:2.5mm 0;border-bottom:0.2mm solid var(--mp-line)}' +
    '.mp-fixture .fx-n{flex:none;width:8mm;font-weight:700;color:var(--mp-accent)}' +
    '.mp-fixture .fx-text{flex:1;min-width:0}' +
    '.mp-fixture .fx-marks{flex:none;color:var(--mp-muted)}' +
    '.mp-fixture .fx-tag{display:inline-block;margin:0 2mm 2mm 0;padding:1mm 2.5mm;border-radius:99mm;background:var(--mp-soft);font-size:9pt}' +
    '.mp-fixture .fx-h{font-weight:700;margin:3mm 0 1mm;text-transform:uppercase;font-size:9pt;letter-spacing:.06em;color:var(--mp-muted)}';
  var style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);

  var ITEMS = ['Read chapter four and note three new words', 'Finish the fractions sheet', 'Water the class plants', 'Bring a leaf for the science table', 'Practise the seven times table', 'Draw a map of your street'];
  function items(n) { var out = []; for (var i = 0; i < n; i++) out.push({ text: ITEMS[i % ITEMS.length], marks: 1 + i % 5, star: i % 4 === 0 }); return out; }

  M.define({
    id: 'fixture', dev: true, name: 'Fixture maker',
    defaults: { paper: 'a4', orientation: 'portrait', accent: '#3D4DB7', font: 'Inter', title: 'Homework list', date: '2027-01-11', photo: '', size: 11, gap: 3, numbered: true, style: 'lines', seed: 7,
      tags: ['Maths', 'Reading', 'Science'], items: items(8) },
    shapes: { items: { text: '', marks: 1, star: false } },
    fonts: function (s) { return [[s.font, 400], [s.font, 700]]; },
    templates: [
      { id: 'short-list', name: 'Short list', group: 'Lists', note: 'Eight lines on one page', spec: {} },
      { id: 'long-list', name: 'Long list', group: 'Lists', note: 'Runs over three pages', spec: { title: 'Term revision list', items: items(70) } },
      { id: 'with-photo', name: 'With a photo', group: 'Lists', spec: { photo: 'sample:nature-01', accent: '#0F766E' } },
      { id: 'landscape', name: 'Sideways sheet', group: 'Lists', spec: { orientation: 'landscape', accent: '#B45309' } },
      { id: 'big-type', name: 'Big type', group: 'Looks', spec: { size: 16, gap: 5 } },
      { id: 'boxes', name: 'Tick boxes', group: 'Looks', spec: { style: 'boxes', numbered: false } },
      { id: 'serif', name: 'Serif', group: 'Looks', spec: { font: 'Fraunces', accent: '#7C2D12' } },
      { id: 'letter', name: 'US Letter', group: 'Looks', spec: { paper: 'letter' } }
    ],
    controls: function (s) {
      return [
        { id: 'title', type: 'text', label: 'Title', group: 'Content', max: 200, placeholder: 'Homework list' },
        { id: 'date', type: 'date', label: 'Date', group: 'Content' },
        { id: 'tags', type: 'lines', label: 'Subjects', group: 'Content', max: 12, rows: 3, help: 'One per line.' },
        { id: 'items', type: 'rows', label: 'Tasks', group: 'Content', max: 200, addLabel: 'Add a task', blank: { text: '', marks: 1, star: false },
          itemLabel: function (it, i) { return (i + 1) + '. ' + (it.text || 'New task'); },
          fields: [{ id: 'text', type: 'text', label: 'Task', rows: 2, max: 400 }, { id: 'marks', type: 'number', label: 'Marks', min: 0, max: 100, step: 1 }, { id: 'star', type: 'toggle', label: 'Star this task' }] },
        { id: 'fill', type: 'action', label: 'Add ten sample tasks', group: 'Content', run: function (spec) { return { items: spec.items.concat(items(10)) }; } },
        { id: 'photo', type: 'image', label: 'Photo at the top', group: 'Look', samples: ['nature-01', 'books-02', 'sky-03'] },
        { id: 'style', type: 'select', label: 'Row style', group: 'Look', options: [['lines', 'Lines'], ['boxes', 'Tick boxes']] },
        { id: 'numbered', type: 'toggle', label: 'Number the tasks', group: 'Look', when: function (x) { return x.style === 'lines'; } },
        { id: 'size', type: 'range', label: 'Text size', group: 'Look', min: 8, max: 18, step: 0.5, unit: 'pt' },
        { id: 'gap', type: 'number', label: 'Space between rows', group: 'Look', min: 1, max: 8, step: 0.5 },
        { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: ['#3D4DB7', '#0F766E', '#B45309', '#BE123C', '#16131C'] },
        { id: 'font', type: 'font', label: 'Font', group: 'Look', options: ['Inter', 'Fraunces', 'Nunito'] },
        { id: 'seed', type: 'seed', label: 'Shuffle the order', group: 'Look' },
        { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5']] },
        { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
      ];
    },
    title: function (s) { return s.title || 'Fixture'; },
    render: function (s, env) {
      var list = s.seed === 7 ? s.items : M.shuffle(s.items, env.rng('order'));
      var blocks = [];
      if (s.tags.length) { var t = env.el('div', 'fx-tags'); s.tags.forEach(function (x) { if (x) t.appendChild(env.el('span', 'fx-tag', x)); }); blocks.push(t); }
      var h = env.el('div', 'fx-h', 'Tasks'); h.setAttribute('data-keep-next', ''); blocks.push(h);
      list.forEach(function (it, i) {
        var row = env.el('div', 'fx-item');
        row.style.padding = (s.gap / 2 + 1) + 'mm 0';
        row.appendChild(env.el('span', 'fx-n', s.style === 'boxes' ? '☐' : (s.numbered ? (i + 1) + '.' : '•')));
        row.appendChild(env.el('span', 'fx-text', (it.star ? '★ ' : '') + it.text));
        row.appendChild(env.el('span', 'fx-marks', it.marks ? '[' + it.marks + ']' : ''));
        blocks.push(row);
        if (env.thumb && i > 14) return;
      });
      var pages = env.flow({ blocks: blocks, make: function (n) {
        var pg = env.page({ pad: 14 });
        pg.style.fontFamily = '"' + s.font + '", var(--mp-font)';
        pg.style.fontSize = s.size + 'pt';
        if (n === 0) {
          var head = env.el('div', 'fx-head'), ti = env.el('div', 'fx-title', s.title);
          head.appendChild(ti); head.appendChild(env.el('div', 'fx-date', s.date));
          pg.appendChild(head);
          var url = s.photo && env.image(s.photo);
          if (url) { var im = env.el('img', 'fx-pic'); im.alt = ''; im.src = url; pg.appendChild(im); }
        }
        var body = env.body(pg);
        pg.appendChild(env.el('div', 'mp-foot'));
        return { page: pg, body: body };
      } });
      pages.forEach(function (pg, i) { var f = pg.querySelector('.mp-foot'); f.appendChild(env.el('span', '', s.title.slice(0, 60))); f.appendChild(env.el('span', '', 'Page ' + (i + 1) + ' of ' + pages.length)); });
      return pages;
    }
  });
})();
