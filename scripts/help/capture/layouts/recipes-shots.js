/* Recipes pictures: the recipes page, the library, a recipe open on your own photo, its steps, share, import. */
'use strict';

module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await p.goto(base + '/recipes/', { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('recipes-landing', { ring: p.getByRole('link', { name: /Open the recipe studio/ }).first() });

    await p.goto(base + '/recipes/studio/', { waitUntil: 'networkidle' });
    await p.waitForSelector('#rx-grid .rx-card');
    await t.pause(1500);
    await t.shot('recipes-library', { ring: ['#rx-cats', '.rx-search'], ringPad: 4 });
    await p.locator('#rx-q').fill('wedding');
    await t.pause(1500);
    await t.shot('recipes-search', { ring: '.rx-search', ringPad: 4 });
    await p.locator('#rx-q').fill('');
    await t.pause(800);
    await p.locator('#rx-grid .rx-card', { hasText: 'Cinematic Portrait' }).first().click();
    await p.waitForSelector('#rx-detail:not([hidden]) .rx-dialog');
    await p.locator('#rx-d-file').setInputFiles(t.sample.file('assets/photos/collage/people-07.jpg'));
    await t.pause(2500);
    await t.shot('recipes-detail', { ring: ['#rx-d-strength', '.rx-filebtn', '.rx-seg'], ringPad: 6 });
    await p.locator('#rx-steps li:nth-child(5) input[type=checkbox]').evaluate((e) => e.click());
    await p.locator('#rx-steps').scrollIntoViewIfNeeded();
    await t.pause(1200);
    await t.shot('recipes-steps', { ring: '#rx-steps li:nth-child(5)', ringPad: 4 });
    await p.locator('#rx-d-saveas').scrollIntoViewIfNeeded().catch(() => {});
    console.log('BTNS:' + await p.evaluate(() => [...document.querySelectorAll('#rx-detail button')].map((b) => b.textContent.trim()).filter(Boolean).join(' | ')));
    await p.locator('#rx-detail .rx-dialog').evaluate((e) => { e.scrollTop = 0; });
    await p.getByRole('button', { name: 'Share' }).first().click();
    await t.pause(1200);
    await t.shot('recipes-share');
    await p.keyboard.press('Escape');
    await t.pause(500);
    await p.evaluate(() => document.querySelector('#rx-detail [data-close]').click());
    await t.pause(600);
    await p.getByRole('button', { name: 'Import a recipe' }).first().click();
    await p.waitForSelector('#rx-import:not([hidden]) .rx-dialog');
    await t.pause(900);
    await t.shot('recipes-import', { ring: ['#rx-import-text', '#rx-import-go'], ringPad: 4 });
  }
};
