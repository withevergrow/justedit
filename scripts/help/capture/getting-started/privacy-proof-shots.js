/* Privacy proof: the page, the live counter, an edit while counting, the self-check button, and the page noticing the connection is off. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/privacy-proof/', { waitUntil: 'networkidle' });
    await t.pause(1500);
    await t.shot('proof-top');
    await p.locator('.lt-proof').scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollTo(0, 640));
    await t.pause(900);
    await t.shot('proof-counter', { ring: '.lt-proof-meter .lt-stats, .lt-proof-meter', ringPad: 4 });

    /* Edit the photo and change the caption: the counter of other sites stays at zero. */
    const cap = p.locator('.lt-proof input[data-k="t"]');
    await cap.fill('Maple Street Bakery');
    await t.slide(p.locator('.lt-proof input[data-k="b"]'), 28, 8);
    await t.pause(900);
    await t.shot('proof-edit', { ring: ['.lt-proof input[data-k="b"]', '.lt-proof input[data-k="t"]'], ringPad: 6 });

    /* The self-check button. */
    await p.locator('[data-lt-test]').click();
    await t.pause(1200);
    await p.locator('.lt-proof-meter details summary').click();
    await t.pause(900);
    await t.shot('proof-check', { ring: ['[data-lt-test]', '.lt-proof-meter details'], ringPad: 4 });

    /* The connection goes off. */
    await p.context().setOffline(true);
    await p.evaluate(() => window.dispatchEvent(new Event('offline')));
    await t.pause(900);
    await p.locator('.lt-online').scrollIntoViewIfNeeded();
    await t.pause(600);
    await t.shot('proof-offline', { ring: '.lt-online', ringPad: 4 });
    await p.context().setOffline(false);
  }
};
