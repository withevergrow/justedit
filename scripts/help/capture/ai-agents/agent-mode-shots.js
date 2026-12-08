/* Agent mode in the Design Studio: the sheet, the banner, pause, the activity list, notes, the console and Connect. */
'use strict';
const { BATCHES } = require('./_poster.js');
const { ringIn, unringIn } = require('./_ring.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?agent=1');
    await t.pause(1500);
    /* The sheet the person sees first. */
    await ringIn(p, '.sxa-ask', ['.sxa-ask [data-yes]'], 5);
    await t.shot('am-consent');
    await unringIn(p);
    await p.click('.sxa-ask [data-yes]');
    await t.pause(1200);
    await t.shot('am-waiting');

    /* An agent (here a short script, the way a browser-driving agent would) asks to start and edits. */
    await p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('instant');
      for (const b of B.slice(0, 3)) await LEAgent.apply(b.ops, { label: b.label });
    }, BATCHES);
    await t.pause(1500);
    await t.shot('am-editing', { ring: ['.sxa-bar [data-act="pause"]', '.sxa-bar [data-act="stop"]', '.sxa-bar [data-act="takeover"]'], ringPad: 4 });

    /* Pause. */
    await p.click('.sxa-bar [data-act="pause"]');
    await t.pause(800);
    await t.shot('am-paused', { ring: '.sxa-bar [data-act="resume"]', ringPad: 4 });
    await p.click('.sxa-bar [data-act="resume"]');
    await t.pause(500);
    await p.evaluate(async (B) => { await LEAgent.apply(B[3].ops, { label: B[3].label }); }, BATCHES);
    await t.pause(1200);

    /* The activity list. */
    await t.shot('am-activity', { ring: ['.sxa-feedhead .btn', '.sxa-feedhead + * [data-undo]'], ringPad: 4 });
    const det = p.locator('[data-details], .sxa-feedhead ~ * button:has-text("Details")').first();
    if (await det.count()) { await det.click(); await t.pause(900); await t.shot('am-details'); }

    /* A quick note to the assistant from the banner. */
    await p.click('.sxa-bar [data-act="more"]');
    await t.pause(600);
    await t.type(p.locator('#sxa-quick'), 'Make the title warmer', 25);
    await t.shot('am-more', { ring: ['#sxa-quick', '.sxa-bar [data-act="undolast"]', '.sxa-bar [data-act="pinnote"]', '.sxa-bar [data-act="off"]'], ringPad: 4 });
    await p.keyboard.press('Enter');
    await t.pause(700);
    await p.getByRole('tab', { name: /^Notes/ }).click();
    await t.pause(800);
    await t.shot('am-notes', { ring: '.sxa-notes', ringPad: 6 });
    await p.getByRole('tab', { name: 'Console' }).click();
    await t.pause(800);
    await t.type(p.locator('#sxa-cmd'), '{"op":"check"}', 25);
    await p.click('#sxa-run');
    await t.pause(1500);
    await t.shot('am-console', { ring: ['#sxa-cmd', '#sxa-run'], ringPad: 5 });
    await p.getByRole('tab', { name: 'Connect' }).click();
    await t.pause(1800);
    await t.shot('am-connect');
  }
};
