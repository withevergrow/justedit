/* The guided form (wizard) and the full form of every maker: importance metadata, the generated steps, prefill from
   the profile, last time's values and the sample, what the business needs, the remembered mode, phones. */
'use strict';
const cases = {};

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers);
  await page.evaluate(() => LE.makers.ready());
  /* The harness opens forms in the full form; a first visit starts with the guided form. */
  await page.evaluate(() => { localStorage.removeItem('le-makers-mode'); localStorage.removeItem('le-makers-recent'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); });
  return page;
}
const rendered = (page) => page.waitForFunction(() => document.querySelector('.mk-render'), null, { timeout: 30000 });

cases['importance metadata: explicit for the most-used makers, inferred for the rest, at most six steps'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const M = LE.makers;
    const cert = M.wizardPlan(M.get('certificate'));
    const quote = M.wizardPlan(M.get('quote'));
    const qm = M.inputMeta(M.get('quote'));
    const explicit = ['certificate', 'businesscard', 'flyer', 'resume', 'greetingcard', 'qrinvite', 'eventkit', 'weddingsuite', 'payposter', 'paycounter', 'voucher', 'idbadge', 'letterhead', 'catalogue']
      .filter((id) => M.get(id)).map((id) => id + ':' + M.inputMeta(M.get(id)).filter((x) => x.priority === 'essential' || x.step).every((x) => x.source === 'explicit') + ':' + M.wizardPlan(M.get(id)).steps.every((s) => s.look || s.title.length > 3));
    const longest = M.list().map((m) => [m.id, M.wizardPlan(M.get(m.id)).steps.length]).sort((a, b) => b[1] - a[1])[0];
    const stub = M.inputMeta(M.get('businesscard'), { needs: (k) => (k === 'site' ? 'hidden' : k === 'address' ? 'required' : k === 'name' ? 'hidden' : null) });
    const broken = M.inputMeta(M.get('businesscard'), { needs: () => { throw new Error('x'); } });
    return {
      cert: cert.steps.map((s) => s.id + '=' + s.keys.join('+')).join(' '), certFirst: cert.steps[0].title, certLast: cert.steps[cert.steps.length - 1].look,
      quote: quote.steps.map((s) => s.keys.join('+') || 'look').join(' '), quoteSrc: qm.map((x) => x.key + ':' + x.priority + ':' + x.source).join(' '),
      explicit, longest, site: stub.find((x) => x.key === 'site').hidden, name: stub.find((x) => x.key === 'name').hidden, address: stub.find((x) => x.key === 'address').priority,
      sitePlan: M.wizardPlan(M.get('businesscard'), { meta: stub }).keys.indexOf('site'), broken: broken.length === M.get('businesscard').inputs.length && broken.every((x) => !x.hidden),
      numberStep: M.get('paycounter').inputs.find((i) => i.key === 'amount').step
    };
  });
  h.assert.equal(r.cert, 'kind=kind who=name why=reason+date from=issuer+sig1name+sig1role logo=logo look=', 'certificate steps');
  h.assert.equal(r.certFirst, 'What kind of certificate is it?');
  h.assert(r.certLast, 'the look is the last step');
  h.assert.equal(r.quote, 'quote author source photo look', 'inferred: the text essentials, then the first photo, then the look');
  h.assert(/quote:essential:inferred/.test(r.quoteSrc) && /photo:common:inferred/.test(r.quoteSrc) && /accent:common:inferred/.test(r.quoteSrc), r.quoteSrc);
  h.assert(r.explicit.length >= 14 && r.explicit.every((x) => /:true:true$/.test(x)), 'explicit metadata: ' + r.explicit.filter((x) => !/:true:true$/.test(x)).join());
  h.assert(r.longest[1] <= 6, 'every maker has at most six steps: ' + r.longest.join('='));
  h.assert(r.site === true && r.name === false, 'needs() hides a field, never a required one');
  h.assert.equal(r.address, 'essential', 'needs() "required" makes a field essential');
  h.assert.equal(r.sitePlan, -1, 'a hidden field is not asked');
  h.assert(r.broken, 'a needs() that throws changes nothing');
  h.assert.equal(typeof r.numberStep, 'number','a number input keeps its own step');
  h.assert.noErrors(page);
};

cases['guided form: the start, one question a screen, skipping everything makes the full sample, the mode is remembered'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => LEStudioMakers.open('certificate'));
  await rendered(page);
  let st = await page.evaluate(() => ({ mode: LEStudioMakers.mode(), step: LEStudioMakers.step(), intro: !!document.querySelector('.mk-wiz-intro'), choices: document.querySelectorAll('.mk-wiz-choice').length,
    sample: !!document.querySelector('.mk-fillbar:not([hidden])'), help: [...document.querySelectorAll('.mk-sheet [data-le-help]')].map((n) => n.getAttribute('data-le-help')) }));
  h.assert(st.mode === 'wizard' && st.step === -1 && st.intro && st.choices === 2, 'a first visit starts with the choice: ' + JSON.stringify(st));
  h.assert(st.sample, 'the sample is marked, with one tap to clear');
  await page.click('.mk-wiz-choice.is-main');
  await page.waitForFunction(() => LEStudioMakers.step() === 0 && document.querySelector('.mk-wiz-step .mk-opt'));
  h.assert.equal(await page.evaluate(() => document.querySelector('.mk-wiz-q').textContent), 'What kind of certificate is it?');
  await page.click('.mk-opt[data-v="completion"]');
  await page.click('.mk-wnext');
  await page.waitForFunction(() => LEStudioMakers.step() === 1);
  /* A required answer left empty stops Next with a note under the field. */
  await page.fill('#mk-name', '');
  await page.click('.mk-wnext');
  await page.waitForFunction(() => document.querySelector('.mk-field[data-key="name"] .mk-err:not([hidden])'));
  h.assert.equal(await page.evaluate(() => LEStudioMakers.step()), 1, 'stays on the question');
  await page.fill('#mk-name', 'Zanele Mbeki');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => LEStudioMakers.step() === 2);
  await page.click('.mk-wback');
  await page.waitForFunction(() => LEStudioMakers.step() === 1 && document.querySelector('#mk-name').value === 'Zanele Mbeki');
  await page.click('.mk-wiz-skipall');
  await page.waitForFunction(() => LEStudioMakers.step() === LEStudioMakers.form().plan.steps.length - 1 && document.querySelector('.mk-wiz .mk-stylebox') && document.querySelector('.mk-sizebox'));
  await page.waitForFunction(() => document.querySelectorAll('.mk-wiz .mk-style-thumb.is-ready').length >= 2, null, { timeout: 60000 });
  const shown = await page.evaluate(() => ({ make: getComputedStyle(document.querySelector('.mk-make')).display !== 'none', next: getComputedStyle(document.querySelector('.mk-wnext')).display === 'none',
    v: LEStudioMakers.form().values, values: LE.makers.get('certificate').sample.values }));
  h.assert(shown.make && shown.next, 'the last screen offers Make it');
  h.assert.equal(shown.v.kind, 'completion');
  h.assert.equal(shown.v.reason, shown.values.reason, 'skipped answers keep the sample');
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => !LEStudioMakers.form() && LEStudio.scene.toJSON().maker);
  const made = await page.evaluate(() => LEStudio.scene.toJSON().maker);
  h.assert.equal(made.values.name, 'Zanele Mbeki');
  h.assert.equal(made.values.issuer, (await page.evaluate(() => LE.makers.get('certificate').sample.values.issuer)), 'the full sample design was made');
  /* The guided form is remembered for this maker: the next one starts at the first question. */
  await page.evaluate(() => LEStudioMakers.open('certificate'));
  await rendered(page);
  st = await page.evaluate(() => ({ mode: LEStudioMakers.mode(), step: LEStudioMakers.step(), pref: JSON.parse(localStorage.getItem('le-makers-mode')) }));
  h.assert(st.mode === 'wizard' && st.step === 0 && st.pref.certificate === 'wizard', 'remembered: ' + JSON.stringify(st));
  /* Switch to All fields from the header: the full form, remembered too. */
  await page.click('.mk-modes button[data-v="full"]');
  await page.waitForFunction(() => LEStudioMakers.mode() === 'full' && document.querySelector('.mk-form .mk-stylebox'));
  st = await page.evaluate(() => ({
    tiers: [...document.querySelectorAll('details.mk-tier')].map((d) => d.getAttribute('data-tier') + ':' + d.open + ':' + !!d.getAttribute('data-le-fold-desc')),
    essentials: [...document.querySelectorAll('.mk-form > .mk-field[data-key]')].map((n) => n.getAttribute('data-key')),
    common: [...document.querySelectorAll('details.mk-tier[data-tier="common"] .mk-field[data-key]')].map((n) => n.getAttribute('data-key')),
    pref: JSON.parse(localStorage.getItem('le-makers-mode')).certificate
  }));
  /* The advanced fold is there unless the business profile's needs() hid every advanced field behind "Show N fields". */
  const hiddenBtn = await page.evaluate(() => !!document.querySelector('.mk-hidden-btn'));
  /* The profile rules can mark advanced fields "suggested", which lifts them into More details; every fold stays closed
     with a description either way. */
  h.assert(st.tiers[0] === 'common:false:true' && st.tiers.every((t) => /:false:true$/.test(t)), 'closed folds with a description: ' + st.tiers.join() + ' hidden button ' + hiddenBtn);
  h.assert.equal(st.essentials.join(), 'kind,name,reason,date,issuer');
  h.assert(st.common.includes('logo') && st.common.includes('seal'), 'common: ' + st.common);
  h.assert.equal(st.pref, 'full');
  await page.evaluate(() => LEStudioMakers.close());
  await page.evaluate(() => LEStudioMakers.open('certificate'));
  await rendered(page);
  h.assert.equal(await page.evaluate(() => LEStudioMakers.mode()), 'full', 'full form remembered');
  await page.evaluate(() => LEStudioMakers.close());
  /* An inferred maker gets a guided form too (the last choice carries over to makers not opened yet). */
  await page.evaluate(() => { localStorage.setItem('le-makers-mode', '{}'); return LEStudioMakers.open('quote'); });
  await rendered(page);
  await page.click('.mk-wiz-choice.is-main');
  await page.waitForFunction(() => LEStudioMakers.step() === 0);
  const q = await page.evaluate(() => ({ title: document.querySelector('.mk-wiz-q').textContent, field: !!document.querySelector('.mk-wiz-step textarea#mk-quote'), n: LEStudioMakers.form().plan.steps.length }));
  h.assert(q.title === 'Quote' && q.field && q.n === 5, 'inferred steps: ' + JSON.stringify(q));
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
};

cases['previous values prefill the next form and one tap clears the sample'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => LEStudioMakers.open('quote', { mode: 'full' }));
  await rendered(page);
  const tag = await page.evaluate(() => !!document.querySelector('.mk-field[data-key="author"] .mk-tag'));
  h.assert(tag, 'sample fields are tagged');
  await page.fill('#mk-author', 'Grace Hopper');
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => !LEStudioMakers.form() && LEStudio.scene.toJSON().maker);
  /* Kept through the business profile's recent store when it is there, else on this device under le-makers-recent. */
  const kept = await page.evaluate(() => { const r = LE.profile && LE.profile.recent ? LE.profile.recent('maker.quote')[0] : null; return r ? { values: r } : JSON.parse(localStorage.getItem('le-makers-recent') || '{}').quote; });
  h.assert(kept && kept.values.author === 'Grace Hopper' && !('quote' in kept.values) && !('photo' in kept.values), 'only typed words are kept: ' + JSON.stringify(kept));
  await page.evaluate(() => LEStudioMakers.open('quote', { mode: 'full' }));
  await rendered(page);
  let st = await page.evaluate(() => ({ author: LEStudioMakers.form().values.author, last: !!document.querySelector('.mk-field[data-key="author"] .mk-from-last'), quote: LEStudioMakers.form().values.quote, sample: LE.makers.get('quote').sample.values.quote }));
  h.assert(st.author === 'Grace Hopper' && st.last, 'last time\'s words come back, marked: ' + JSON.stringify(st));
  h.assert.equal(st.quote, st.sample, 'the rest is the sample');
  await page.click('.mk-fillbar .mk-clear');
  st = await page.evaluate(() => ({ v: LEStudioMakers.form().values, tags: document.querySelectorAll('.mk-tag, .mk-from-last').length }));
  h.assert(!st.v.quote && !st.v.author && !st.v.photo && st.tags === 0, 'cleared: ' + JSON.stringify(st));
  await page.waitForFunction(() => document.querySelector('.mk-render'));
  await page.evaluate(() => LEStudioMakers.close());
  /* The profile's recent()/remember() take over when the profile offers them. */
  const viaProfile = await page.evaluate(async () => {
    const store = {};
    LE.profile.recent = (k) => store[k] || null;
    LE.profile.remember = (k, v) => { store[k] = { values: v }; };
    await LEStudioMakers.open('quote', { mode: 'full' });
    LEStudioMakers.form().values.source = 'Lecture, 1982';
    LEStudioMakers.form().typed.source = 1;
    await LEStudioMakers.make();
    await LEStudioMakers.open('quote', { mode: 'full' });
    const out = { stored: store['maker.quote'] && store['maker.quote'].values.source, back: LEStudioMakers.form().values.source };
    LEStudioMakers.close();
    delete LE.profile.recent; delete LE.profile.remember;
    return out;
  });
  h.assert(viaProfile.stored === 'Lecture, 1982' && viaProfile.back === 'Lecture, 1982', 'profile recent/remember: ' + JSON.stringify(viaProfile));
  h.assert.noErrors(page);
};

cases['what the business needs hides fields (stubbed); without the API the metadata decides; the switcher mounts'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    if (!LE.profile) { await LEStudioMakers.open('quote', { mode: 'full' }); LEStudioMakers.close(); }
    LE.profile.needs = (k) => (k === 'site' || k === 'tagline' ? 'hidden' : k === 'address' ? 'required' : null);
    LE.profile.mountSwitcher = (host) => { host.innerHTML = '<button type="button" class="btn btn-sm">Northwind Studio</button>'; return { el: host, update() {}, destroy() { window.__switchOff = 1; } }; };
  });
  await page.evaluate(() => LEStudioMakers.open('businesscard', { mode: 'full' }));
  await rendered(page);
  let st = await page.evaluate(() => ({
    site: !!document.querySelector('.mk-field[data-key="site"]'), tagline: LEStudioMakers.form().values.tagline,
    address: !!document.querySelector('.mk-form > .mk-field[data-key="address"]'), more: (document.querySelector('.mk-hidden-btn') || {}).textContent || '',
    chip: !!document.querySelector('.mk-head .mk-switch button')
  }));
  h.assert(!st.site && st.address && /Show 2 fields/.test(st.more), 'hidden and required: ' + JSON.stringify(st));
  h.assert(st.tagline == null, 'a hidden field no longer shows the sample in the design');
  h.assert(st.chip, 'the business switcher sits in the header');
  await page.click('.mk-hidden-btn');
  h.assert(await page.evaluate(() => !!document.querySelector('details.mk-tier[data-tier="advanced"][open] .mk-field[data-key="site"]')), 'shown on request');
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.equal(await page.evaluate(() => window.__switchOff), 1, 'the switcher is cleaned up');
  await page.evaluate(() => { delete LE.profile.needs; delete LE.profile.mountSwitcher; });
  await page.evaluate(() => LEStudioMakers.open('businesscard', { mode: 'full' }));
  await rendered(page);
  st = await page.evaluate(() => ({ site: !!document.querySelector('details.mk-tier[data-tier="common"] .mk-field[data-key="site"]'), hiddenBtn: !!document.querySelector('.mk-hidden-btn'), chip: !!document.querySelector('.mk-switch') }));
  h.assert(st.site && !st.hiddenBtn && !st.chip, 'falls back to the metadata: ' + JSON.stringify(st));
  await page.evaluate(() => LEStudioMakers.close());
  h.assert.noErrors(page);
};

cases['phones: the guided form and the full form fit at 390 and 360 px with 44 px targets'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await studio(h, browser, base, vp);
    const check = async (what) => {
      h.assert(await h.noOverflow(page), vp + ' ' + what + ': sideways scroll');
      const r = await page.evaluate(() => {
        const W = window.innerWidth;
        const wide = [...document.querySelectorAll('.mk-sheet *')].filter((n) => n.offsetParent && n.getBoundingClientRect().right > W + 1 && !n.closest('.is-scroll,.qrs-picker,.le-wave')).map((n) => n.className).slice(0, 3);
        const small = [...document.querySelectorAll('.mk-sheet button, .mk-sheet input:not([type=checkbox]), .mk-sheet select')]
          .filter((n) => n.offsetParent && Math.round(n.getBoundingClientRect().height) < 40 && !n.classList.contains('mk-ph-x')).map((n) => n.className || n.tagName).slice(0, 3);
        return { wide, small };
      });
      h.assert(!r.wide.length, vp + ' ' + what + ' wider than the screen: ' + r.wide.join());
      h.assert(!r.small.length, vp + ' ' + what + ' small targets: ' + r.small.join());
    };
    await page.evaluate(() => LEStudioMakers.open('flyer'));
    await rendered(page);
    await check('start');
    await page.click('.mk-wiz-choice.is-main');
    await page.waitForFunction(() => LEStudioMakers.step() === 0);
    await check('first question');
    await page.evaluate(() => LEStudioMakers.step(1));
    await check('a list question');
    await page.click('.mk-wiz-skipall');
    await page.waitForFunction(() => document.querySelector('.mk-wiz .mk-stylebox'));
    await check('the look');
    await page.click('.mk-modes button[data-v="full"]');
    await page.waitForFunction(() => LEStudioMakers.mode() === 'full');
    await page.evaluate(() => document.querySelectorAll('details.mk-tier').forEach((d) => { d.open = true; }));
    await check('the full form');
    const fits = await page.evaluate(() => { const c = document.querySelector('.mk-render').getBoundingClientRect(), p = document.querySelector('.mk-preview').getBoundingClientRect(); return c.bottom <= p.bottom + 1 && c.right <= p.right + 1; });
    h.assert(fits, 'preview stays in its box');
    await page.evaluate(() => LEStudioMakers.close());
    h.assert.noErrors(page);
  }
};

cases['the start screen counts steps the same way the progress does'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => LEStudioMakers.open('certificate'));
  await rendered(page);
  const n = await page.evaluate(() => LEStudioMakers.form().plan.steps.length);
  const intro = await page.evaluate(() => document.querySelector('.mk-wiz-intro').textContent);
  h.assert(intro.indexOf(n + ' short steps') >= 0, 'the start says ' + n + ' steps: ' + intro);
  h.assert(!/quick question/.test(intro), 'no separate question count');
  await page.click('.mk-wiz-choice.is-main');
  await page.waitForFunction(() => LEStudioMakers.step() === 0);
  h.assert.equal(await page.evaluate(() => document.querySelector('.mk-wiz-count').textContent), 'Step 1 of ' + n);
  h.assert.noErrors(page);
};

cases['name and file name follow the recipient: Edit details renames the design and the download, a hand-picked name stays, the file name shows in the title and the Download panel, sample details are flagged'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const make = async () => { await page.evaluate(() => LEStudioMakers.make()); await page.waitForFunction(() => !LEStudioMakers.form() && LEStudio.scene.toJSON().maker); };
  const state = () => page.evaluate(() => ({ name: LEStudio.S.project.name, file: LEStudioMakers.fileName(), input: document.getElementById('sx-name').value, head: (document.querySelector('.mk-fname') || {}).textContent || '' }));
  await page.evaluate(() => LEStudioMakers.open('certificate'));
  await rendered(page);
  await make();
  let r = await state();
  h.assert.equal(r.name, 'Certificate - Amara Okafor', 'seeded with a hyphen, no em dash');
  h.assert(!/—/.test(r.name), 'no em dash in the name');
  h.assert.equal(r.file, 'certificate-amara-okafor.pdf');
  h.assert.equal(r.head, 'Saves as certificate-amara-okafor.pdf', 'the title area shows the file name');
  /* the Download panel: the file name and the sample warning */
  await page.evaluate(() => LEStudio.openPanel('export'));
  await page.waitForSelector('.mk-sample-warn');
  const w = await page.evaluate(() => ({ warn: document.querySelector('.mk-sample-warn').textContent, note: document.querySelector('.mk-fname-note b').textContent, dl: !!document.querySelector('.sxe-actions .btn, [data-le-help="export.name"]') }));
  h.assert(/still has sample details/.test(w.warn) && /Amara Okafor/.test(w.warn), 'the warning names the sample: ' + w.warn);
  h.assert.equal(w.note, 'certificate-amara-okafor.pdf', 'the Download panel shows the file name');
  await page.evaluate(() => LEStudio.closePanel());
  /* Edit details with a new recipient renames the design and the file */
  await page.evaluate(() => LEStudioMakers.edit());
  await rendered(page);
  await page.evaluate(() => { LEStudioMakers.form().values.name = 'Priya Sharma'; });
  await make();
  r = await state();
  h.assert.equal(r.name, 'Certificate - Priya Sharma', 'the design follows the recipient');
  h.assert.equal(r.input, 'Certificate - Priya Sharma', 'the name box in the header follows too');
  h.assert.equal(r.file, 'certificate-priya-sharma.pdf', 'and the file name');
  await page.waitForFunction(() => (document.querySelector('.mk-fname') || {}).textContent === 'Saves as certificate-priya-sharma.pdf');
  await page.evaluate(() => LEStudio.openPanel('export'));
  await page.waitForSelector('.mk-fname-note');
  h.assert.equal(await page.evaluate(() => document.querySelector('.mk-fname-note b').textContent), 'certificate-priya-sharma.pdf');
  h.assert.equal(await page.evaluate(() => document.querySelector('.sx-field[data-le-help="export.name"] input').value), 'certificate-priya-sharma', 'the file name box is seeded from the new name');
  const left = await page.evaluate(() => (document.querySelector('.mk-sample-warn') || {}).textContent || '');
  h.assert(!/Amara Okafor/.test(left), 'the recipient is no longer sample: ' + left);
  await page.evaluate(() => LEStudio.closePanel());
  /* a name the person chose stays theirs */
  await page.evaluate(() => { LEStudio.S.project.name = 'Year 6 award'; });
  await page.evaluate(() => LEStudioMakers.edit());
  await rendered(page);
  await page.evaluate(() => { LEStudioMakers.form().values.name = 'Leo Fernandes'; });
  await make();
  r = await state();
  h.assert.equal(r.name, 'Year 6 award', 'a hand-picked name is kept');
  h.assert.equal(r.file, 'year-6-award.pdf');
  h.assert.noErrors(page);
};

module.exports = cases;
