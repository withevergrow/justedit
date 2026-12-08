/* Recipes: open the recipe studio, open a recipe, try it on your own photo, change the strength and a step, download. */
'use strict';

module.exports = {
  kind: 'clip',
  posterAt: 0.85,
  async run(p, base, t) {
    await p.goto(base + '/recipes/studio/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#rx-grid .rx-card');
    await t.pause(3500);
    await p.evaluate(() => window.scrollTo(0, document.getElementById('rx-grid').getBoundingClientRect().top + scrollY - 150));
    await p.waitForFunction(() => [...document.querySelectorAll('#rx-grid .rx-card img')].slice(0, 8).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 }).catch(() => {});
    await t.pause(800);
    p.on('download', (d) => d.cancel().catch(() => {}));
    await p.mouse.move(900, 400);
    t.mark('start');
    await t.pause(900);
    const card = p.locator('#rx-grid .rx-card', { hasText: 'Cinematic Portrait' }).first();
    await card.scrollIntoViewIfNeeded();
    await t.pause(500);
    await t.tap(card, 18);
    await p.waitForSelector('#rx-detail:not([hidden]) .rx-dialog');
    await t.pause(1500);
    const use = p.locator('#rx-detail .rx-filebtn');
    await t.to(use, 16);
    await t.pause(250);
    await p.mouse.down(); await p.mouse.up();
    await p.locator('#rx-d-file').setInputFiles(t.sample.file('assets/photos/collage/people-07.jpg'));
    await t.pause(1800);
    /* Strength slider, then switch the vignette step off. */
    const strength = p.locator('#rx-d-strength');
    await t.slide(strength, 40, 16);
    await t.pause(900);
    const step = p.locator('#rx-steps li:nth-child(5) input[type=checkbox]');
    await t.to(step, 16);
    await t.pause(200);
    await step.evaluate((e) => e.click());
    await t.pause(1000);
    await t.tap(p.getByRole('button', { name: /Download (preview|result)/ }), 16);
    await t.pause(1500);
    t.mark('end');
  }
};
