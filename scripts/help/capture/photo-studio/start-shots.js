/* Start a design: the start screen, the size picker, a custom size, a photo, a template and search. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    const home = async () => { await p.evaluate(() => { try { localStorage.removeItem('le-studio-last'); } catch (e) {} }); await t.studio('/studio/'); await t.pause(1200); };
    const card = (re) => p.locator('.sx-start-inner button').filter({ hasText: re }).first();
    await home();
    await t.pause(1500);
    await t.shot('start-cards', { ring: [card(/Open a photo/), card(/Social post/), card(/Custom size/)], ringPad: 4 });

    /* Social post: the size picker, then a size. */
    await t.tap(card(/Social post/), 10);
    await p.mouse.move(640, 790);
    await t.pause(1500);
    await t.shot('start-size-picker');
    await p.locator('.sx-modal.is-on button', { hasText: /Instagram post/ }).first().click();
    await t.pause(2500);
    await p.mouse.move(760, 600);
    await t.shot('start-blank');

    /* Custom size. */
    await home();
    await t.pause(1000);
    await t.tap(card(/Custom size/), 10);
    await p.mouse.move(640, 700);
    await t.pause(1200);
    const w = p.locator('.sx-modal.is-on input').first(), h = p.locator('.sx-modal.is-on input').nth(1);
    await w.fill('1200'); await h.fill('628');
    await t.shot('start-custom-size', { ring: '.sx-modal.is-on button[type=submit], .sx-modal.is-on .btn-gold', ringPad: 4 });
    await p.locator('.sx-modal.is-on button[type=submit], .sx-modal.is-on .btn-gold').first().click();
    await t.pause(2000);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await p.mouse.move(760, 600);
    await t.pause(700);
    await t.shot('start-custom-made', { ring: '#sx-dims', ringPad: 6 });

    /* A photo from this computer. */
    await home();
    await t.pause(1000);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), card(/Open a photo/).click()]);
    await fc.setFiles(t.sample.photo(0));
    await p.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 15000 });
    await t.pause(1500);
    await p.evaluate(() => { const c = window.LEStudio; if (c.coach) c.coach('off'); if (c.S.panel) c.closePanel(); c.scene.select([]); c.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await p.mouse.move(760, 600);
    await t.pause(800);
    await t.shot('start-photo');

    /* A template. */
    await home();
    await t.pause(1500);
    const row = p.locator('.sx-start-inner button[aria-label*=" by "]').first();
    await t.shot('start-templates', { ring: row, ringPad: 4 });
    await t.tap(row, 12);
    await t.pause(4000);
    await p.evaluate(() => { const c = window.LEStudio; if (c.coach) c.coach('off'); c.scene.select([]); c.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await p.mouse.move(760, 780);
    await t.pause(1000);
    await t.shot('start-template-opened');

    /* Search from the start screen. */
    await home();
    await t.pause(1000);
    await t.type('.sx-start-inner input', 'flyer');
    await t.pause(1500);
    await p.mouse.move(1100, 700);
    await t.shot('start-search');

    /* Menu: New design and What are you making. */
    await L.photoDesign(p, t, {});
    await t.tap(p.locator('[data-cmd=fileMenu]'), 10);
    await p.mouse.move(640, 640);
    await t.pause(800);
    await t.shot('start-menu-new', { ring: ['.sx-pop-app [data-cmd=newDesign]', '.sx-pop-app [data-cmd=startChooser]', '.sx-pop-app [data-cmd=openPhoto]'], ringPad: 3 });
  }
};
