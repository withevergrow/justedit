/* Find your way: the tool search, the right-hand menu with its Apps list, and the Tools page. */
'use strict';
module.exports = {
  kind: 'clip',
  posterAt: 0.55,
  async run(p, base, t) {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await t.pause(1000);
    await p.mouse.move(640, 420);
    t.mark('start');
    await t.pause(500);
    /* 1. Search: open it from the header, type a few words, see the matches. */
    await t.tap(p.getByRole('button', { name: 'Search tools' }));
    await t.pause(500);
    await t.type(p.locator('.le-dialog.le-sx input').first(), 'shrink pdf', 70);
    await t.pause(1500);
    await p.keyboard.press('Escape');   /* the first Escape clears the words, the second closes the search */
    await t.pause(250);
    await p.keyboard.press('Escape');
    await t.pause(500);
    /* 2. The menu on the right, with every tool and mini app listed by category. */
    await t.tap(p.locator('button[aria-label="Open menu"]'));
    await t.pause(1000);
    await p.mouse.move(1100, 420, { steps: 8 });
    for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 100); await t.pause(70); }
    await t.pause(500);
    await t.tap(p.locator('.le-side details.le-cat summary').first());
    await t.pause(900);
    for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 100); await t.pause(120); }
    await t.pause(1100);
    for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -100); await t.pause(120); }
    await t.pause(300);
    await t.type(p.locator('.le-side input[data-le-apps-q]').first(), 'cut out', 70);
    await t.pause(1500);
    await t.tap(p.locator('.le-side button[data-menu-close]'));
    await t.pause(400);
    /* 3. The Tools page. */
    await t.tap(p.locator('.le-top').getByRole('link', { name: 'Tools', exact: true }));
    await p.waitForLoadState('networkidle');
    await t.pause(1500);
    t.mark('end');
  }
};
