#!/usr/bin/env node
/* The still pictures of README.md: real templates, recipes and screens, composed by scenes/readme.html.
     node scripts/gen-media/readme.js [hero walls recipes expert example credits]      (default: all)
   Writes docs/readme/*.webp at twice the size they are shown. docs/ is never uploaded with the site or packed for npm.
   The GIFs come from readme-gifs.py. Needs Playwright (tests/README.md) and ffmpeg. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const h = require('../../tests/lib/harness');
const recipes = require('./recipes-landing.js');

const ROOT = h.ROOT;
const OUT = path.join(ROOT, 'docs', 'readme');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'je-readme-'));
const only = process.argv.slice(2);
const want = (name) => !only.length || only.includes(name);

/* Each wall is two halves: side by side on a computer, one above the other on a phone (its own picture, <name>-phone.webp).
   In a row, the widths follow the designs. */
const WALLS = {
  posters: [
    [['cp-quiet-confidence', 'layered-night-botanica'], ['sig-marigold-riviera'], ['cp-cold-brew', 'shp-bauhaus-talks']],
    [['cp-sun-sorted', 'igp-autumn-table'], ['pc-lisbon'], ['layered-ink-tides', 'a4-kantgrid-symposium']]
  ],
  invitations: [
    [['wed-trad-hindu-south-temple', 'wed-trad-chinese-banquet'], ['party-graduation', 'wed-black-tie']],
    [['wed-trad-muslim-nikah', 'wed-trad-buddhist-lotus'], ['party-diwali', 'xmas-card-ivory']]
  ]
};
const HERO = [
  { id: 'st-wander-cover', css: 'left:602px;top:40px;width:190px;transform:rotate(2deg)' },
  { id: 'igp-record-fair', css: 'left:430px;top:170px;width:158px;transform:rotate(-5deg)' }
];
/* Recipe and how its photo is framed. The pictures are the ones on /recipes/ (recipe-afters.js applies the real recipe). */
const PAIRS = { 'autumn-ember': '50% 40%', 'colour-fix': '50% 75%', 'teal-dream': '35% 50%', 'amber-glow': '50% 25%' };
/* The groups of "Built on open source": a Lucide icon from the app's own set on a coloured tile. The same marks stand in the
   banner and beside each group's heading (mark-<name>.svg). */
const MARKS = {
  pdf: ['file-text', '#C2185B', '#E8663A'], convert: ['repeat', '#E8663A', '#F2A03D'], ai: ['wand-sparkles', '#5B3FA8', '#B0447E'], scan: ['scan-text', '#2C6E8F', '#3FA39A'],
  space: ['box', '#3A4FA3', '#4E8FC7'], fonts: ['type', '#3A3163', '#8A5F94'], icons: ['shapes', '#2F7D5B', '#7DAE4C'], art: ['flower-2', '#B0114F', '#D9587A']
};
const mark = (name) => {
  const [icon, a, b] = MARKS[name];
  const body = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/lucide.json'), 'utf8')).icons[icon].body;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><defs><linearGradient id="${name}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="56" height="56" rx="14" fill="url(#${name})"/><rect x=".5" y=".5" width="55" height="55" rx="13.5" fill="none" stroke="#fff" stroke-opacity=".22"/><g color="#fff" transform="translate(13 13) scale(1.25)">${body}</g></svg>`;
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const save = (png, name, q) => {
    const f = path.join(TMP, name + '.png');
    fs.writeFileSync(f, png);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-c:v', 'libwebp', '-pix_fmt', 'yuva420p', '-quality', String(q || 86), '-compression_level', '6', path.join(OUT, name + '.webp')]);
    console.log(name + '.webp', Math.round(fs.statSync(path.join(OUT, name + '.webp')).size / 1024) + ' KB');
  };
  try {
    /* Templates, drawn by the studio's own engine. */
    const art = {};
    const ids = [].concat(want('hero') ? HERO.map((c) => c.id) : [], want('walls') ? Object.values(WALLS).flat(3) : []);
    if (ids.length) {
      const studio = await h.open(browser, base, '/studio/', 'desktop');
      await studio.waitForFunction(() => window.LEStudio && window.LE && window.LE.modules);
      await studio.evaluate(() => window.LE.modules.needAll(['templates', 'design']));
      for (const id of ids) {
        art[id] = await studio.evaluate(async (t) => {
          const blob = await window.LE.templates.render(t, 1200, 'image/png');
          return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
        }, id);
      }
      await studio.close();
    }

    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 900, height: 1200 } });
    const page = await ctx.newPage();
    await page.goto(base + '/scripts/gen-media/scenes/readme.html');
    const shoot = async (html, name, q) => {
      await page.evaluate(async (s) => {
        const stage = document.getElementById('stage');
        stage.innerHTML = s;
        await Promise.all([...stage.querySelectorAll('img')].map((i) => i.decode()));
        stage.querySelectorAll('.wall .row').forEach((row) => {           // widths so that a row's designs share one height
          const a = [...row.querySelectorAll('img')].map((i) => i.naturalWidth / i.naturalHeight), sum = a.reduce((x, y) => x + y, 0);
          row.style.height = (row.clientWidth - 12 * (a.length - 1)) / sum + 'px';
          [...row.children].forEach((d, i) => { d.style.flexGrow = a[i]; });
        });
        await document.fonts.ready;
      }, html);
      await page.waitForTimeout(150);
      save(await page.locator('#stage > *').screenshot({ omitBackground: true }), name, q);
    };

    if (want('hero')) {
      for (const mode of ['light', 'dark']) {
        await shoot(`<div class="hero ${mode}"><svg width="830" height="420"><defs><pattern id="s" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M10 6l1.1 3L14 10l-2.9 1L10 14l-1-3L6 10l3-1z" fill="var(--star)"/><circle cx="29" cy="29" r="1" fill="var(--line)"/></pattern></defs><rect width="830" height="420" fill="url(#s)"/></svg>
          <div class="frame"></div><div class="brand"><img src="/assets/icons/icon-large.svg" alt=""><span>justedit<i></i></span></div>
          <h1>The Design<br>Studio that<br>stays on your<br><em>device</em></h1>${HERO.map((c) => `<img class="card" src="${art[c.id]}" style="${c.css}" alt="">`).join('')}</div>`, 'hero-' + mode, 90);
      }
    }
    const both = async (parts, name) => {
      await shoot(`<div class="sheet">${parts.join('')}</div>`, name);
      await shoot(`<div class="sheet phone">${parts.join('')}</div>`, name + '-phone');
    };
    if (want('walls')) {
      for (const [name, halves] of Object.entries(WALLS)) {
        await both(halves.map((rows) => `<div class="wall">${rows.map((r) => `<div class="row">${r.map((id) => `<div><img src="${art[id]}" alt=""></div>`).join('')}</div>`).join('')}</div>`), name);
      }
    }
    if (want('credits')) {
      const names = Object.keys(MARKS);
      names.forEach((n) => fs.writeFileSync(path.join(OUT, 'mark-' + n + '.svg'), mark(n)));
      for (const mode of ['light', 'dark']) {
        for (const size of ['', '-phone']) {
          await shoot(`<div class="hero thanks ${mode} ${size.slice(1)}"><svg width="830" height="420"><defs><pattern id="s" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M10 6l1.1 3L14 10l-2.9 1L10 14l-1-3L6 10l3-1z" fill="var(--star)"/><circle cx="29" cy="29" r="1" fill="var(--line)"/></pattern></defs><rect width="830" height="420" fill="url(#s)"/></svg>
            <div class="frame"></div><h1>Made possible<br>by <em>many hands</em></h1><div class="marks">${names.map((n) => `<i>${mark(n)}</i>`).join('')}</div></div>`, 'credits-' + mode + size, 90);
        }
      }
    }
    if (want('recipes')) {
      const looks = recipes.data().signature;
      await both(Object.entries(PAIRS).map(([id, at]) => {
        const src = '/assets/photos/pages/recipes/sig-' + id;
        return `<div class="pair"><div><img src="${src}.webp" style="object-position:${at}" alt=""><span>Before</span></div><div><img src="${src}-after.webp" style="object-position:${at}" alt=""><span>${looks.find((l) => l.metadata.id === id).metadata.name}</span></div></div>`;
      }), 'before-after');
    }
    if (want('expert')) {
      const c2 = await browser.newContext({ deviceScaleFactor: 1.5, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
      const p = await c2.newPage();
      await p.goto(base + '/studio/', { waitUntil: 'networkidle' });
      await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await p.evaluate(async () => {
        const b = await (await fetch('/assets/photos/stock/campaign-drinks/campaign-drinks-05.webp')).blob();
        await window.LEStudio.newFromPhoto(new File([b], 'Picnic.webp', { type: 'image/webp' }));
      });
      await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
      await p.evaluate(() => window.LEStudio.mode('expert'));
      await p.waitForFunction(() => window.LE.expert && window.LE.expert.active());
      await p.evaluate(() => window.LE.fxBoot.load());
      await p.waitForTimeout(2500);
      const layers = p.locator('#xp-right button.xp-pane-tog[aria-expanded="true"]', { hasText: 'Layers' }).first();
      if (await layers.count()) await layers.click();
      await p.evaluate(() => {
        const id = window.LEStudio.targetImage().id;
        window.LE.expert.doc.addFx(id, 'curves', { p: { curve: { master: [[0, 0], [0.25, 0.16], [0.75, 0.86], [1, 1]], b: [[0, 0], [0.5, 0.44], [1, 1]] } } }, 'readme');
        window.LEStudio.scene.select([]);
      });
      await p.waitForTimeout(1500);
      await p.evaluate(() => window.LE.expert.workspace.components().develop.reveal('curves', true));
      await p.waitForTimeout(800);
      await p.evaluate(() => document.querySelector('#xp-right [data-card="curves"] .xp-curve-svg').scrollIntoView({ block: 'end' }));
      await p.locator('#xp-right [data-xp-cmp="split"]').first().click();
      await p.mouse.move(640, 770);
      await p.waitForTimeout(1500);
      const shot = 'data:image/png;base64,' + (await p.screenshot()).toString('base64');
      await c2.close();
      await shoot(`<div class="shot"><img src="${shot}" alt=""></div>`, 'expert', 88);
    }
    if (want('example')) {                                    /* the commands printed in README.md, run as they stand */
      const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').split('\r').join('');
      const ops = readme.match(/apply coat\.jedesign\.json '(\[[\s\S]*?\n\])'/)[1];
      const run = (...a) => execFileSync(process.execPath, [path.join(ROOT, 'tools/le-cli/bin/justedit.js'), ...a], { cwd: TMP, stdio: 'inherit' });
      run('new', 'coat.jedesign.json', '--size', '1600x800');
      run('apply', 'coat.jedesign.json', ops, '--render', 'coat.png');
      run('check', 'coat.jedesign.json');
      const png = 'data:image/png;base64,' + fs.readFileSync(path.join(TMP, 'coat.png')).toString('base64');
      await shoot(`<div class="shot"><img src="${png}" alt=""></div>`, 'agent-coat', 88);
    }
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
