/* A first job: open the studio in agent mode from the For AI agents page, turn it on, and watch an agent build a poster. */
'use strict';
const { BATCHES } = require('./_poster.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.8,
  async run(p, base, t) {
    await p.goto(base + '/ai-agents/', { waitUntil: 'networkidle' });
    await t.pause(900);
    await p.mouse.move(640, 420);
    t.mark('start');
    await t.pause(700);
    await t.tap(p.getByRole('link', { name: /Open the studio in agent mode/ }).first());
    await p.waitForSelector('.sxa-ask [data-yes]');
    await t.pause(2200);
    await t.tap(p.locator('.sxa-ask [data-yes]'));
    await t.pause(1200);
    /* The agent starts its session and edits. At this speed the person can follow each change. */
    const job = p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('slow');
      for (const b of B) await LEAgent.apply(b.ops, { label: b.label });
      await LEAgent.end({ summary: 'Made a bake sale poster. Add your photo to the empty slot.' });
    }, BATCHES);
    await job;
    await t.pause(2200);
    t.mark('end');
  }
};
