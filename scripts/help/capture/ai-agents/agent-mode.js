/* Agent mode: the agent edits, the person pauses, sends a note, the agent answers it, and one change is undone. */
'use strict';
const { BATCHES } = require('./_poster.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.7,
  async run(p, base, t) {
    await t.studio('/studio/?agent=1');
    await p.waitForSelector('.sxa-ask [data-yes]');
    await p.mouse.move(640, 420);
    t.mark('start');
    await t.pause(600);
    await t.tap(p.locator('.sxa-ask [data-yes]'));
    await t.pause(900);
    await p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('slow');
      await LEAgent.apply(B[0].ops, { label: B[0].label });
      await LEAgent.apply(B[1].ops, { label: B[1].label });
    }, BATCHES);
    await t.pause(500);
    /* The person pauses. The agent's next batch waits. */
    await t.tap(p.locator('.sxa-bar [data-act="pause"]'));
    await t.pause(700);
    const next = p.evaluate(async (B) => { const r = await LEAgent.apply(B[2].ops, { label: B[2].label }); window.__r = r; }, BATCHES);
    await t.pause(1500);
    await t.tap(p.locator('.sxa-bar [data-act="resume"]'));
    await next;
    await t.pause(900);
    /* A note from the person, read and answered by the agent. */
    await t.tap(p.locator('.sxa-bar [data-act="more"]'));
    await t.pause(400);
    await t.tap(p.locator('#sxa-quick'));
    await t.type(p.locator('#sxa-quick'), 'Add the bakery name at the bottom', 40);
    await p.keyboard.press('Enter');
    await t.pause(900);
    await p.evaluate(async (B) => {
      const s = await LEAgent.state();
      await LEAgent.apply(B[3].ops, { label: B[3].label });
      for (const n of s.notes || []) await LEAgent.resolveNote(n.id, 'Added Maple Street Bakery at the bottom.');
    }, BATCHES);
    await t.pause(1400);
    /* The person undoes one change from the list. */
    await t.tap(p.locator('.sxa-bar [data-act="more"]'));
    await t.pause(500);
    await t.tap(p.locator('[data-undo]').nth(1));
    await t.pause(1800);
    t.mark('end');
  }
};
