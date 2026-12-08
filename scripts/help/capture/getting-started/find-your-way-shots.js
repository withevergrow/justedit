/* Find your way: pictures of the home page, the search, the menu and the Tools page. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1500);
    await p.mouse.move(640, 760);
    await t.shot('find-home', { ring: ['.le-top .le-search', 'button[aria-label="Open menu"]'], ringPad: 4 });

    /* Search with nothing typed: studios and "browse by need". */
    await p.keyboard.press('/');
    await t.pause(1200);
    await t.shot('find-search-empty');
    await t.type(p.locator('.le-dialog.le-sx input').first(), 'shrink pdf', 20);
    await t.pause(1500);
    await t.shot('find-search-results');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await t.pause(500);

    /* The menu on the right. */
    await p.click('button[aria-label="Open menu"]');
    await t.pause(1500);
    await t.shot('find-menu', { ring: '.le-side .le-apps-find', ringPad: 4 });
    await p.mouse.move(1100, 420);
    for (let i = 0; i < 4; i++) await p.mouse.wheel(0, 100);
    await t.pause(500);
    await p.locator('.le-side details.le-cat summary').first().click();
    await p.mouse.wheel(0, 150);
    await t.pause(900);
    await t.shot('find-menu-apps');
    await p.click('.le-side button[data-menu-close]');
    await t.pause(500);

    /* The Tools page. */
    await p.goto(base + '/tools/', { waitUntil: 'networkidle' });
    await t.pause(1500);
    await t.shot('find-tools-top', { ring: 'main input[type=search], main input[type=text]', ringPad: 4 });
    await p.mouse.wheel(0, 1250);
    await t.pause(1200);
    await t.shot('find-tools-list');
  }
};
