'use strict';
const M = require('./_maker.js');
const PASTE = 'Breads\nSourdough loaf\t4.50\tSlow risen, crisp crust\nRye loaf\t4.80\tDark and dense\nCakes\nLemon drizzle slice\t2.60\tWith a sugar crust\nCarrot cake slice\t2.90\tCream cheese frosting\nDrinks\nFlat white\t3.20\nHot chocolate\t3.50\tMade with whole milk';
module.exports = { kind: 'shots', timeout: 240000, async run(p, base, t) {
  await M.story(p, t, { id: 'menu', result: 'menu-result', steps: [
    { name: 'menu-form', ring: ['.mk-modes'] },
    { do: async () => { await M.openFolds(p);
        await M.fill(p, 'business', 'Maple Street Bakery'); await M.fill(p, 'title', "Today's menu"); await M.fill(p, 'tagline', 'Baked fresh every morning'); await M.idle(p); },
      top: true, pause: 1500, name: 'menu-words', ring: ['#mk-business', '.mk-field[data-key="title"]'] },
    { do: async () => { await p.locator('.mkm-bar button').filter({ hasText: 'Paste rows' }).click(); await p.locator('#mkm-paste-ta').fill(PASTE); await t.pause(400); },
      reveal: '.mkm', gap: 6, name: 'menu-paste', ring: ['.mkm-bar', '#mkm-paste-ta'] },
    { do: async () => { await p.locator('.mkm-replace').click(); await M.idle(p); await t.pause(800); }, reveal: '.mkm', gap: 6, pause: 1500, name: 'menu-items', ring: ['.mkm-secs'] },
    { do: async () => { await M.fill(p, 'address', '14 Maple Street'); await M.fill(p, 'phone', '020 7946 0000'); await M.fill(p, 'wifi', 'Maple Guest'); await M.fill(p, 'wifiPass', 'sample-password-123');
        await M.fill(p, 'orderUrl', 'https://example.com/order'); await M.fill(p, 'social', 'hello@example.com'); await M.fill(p, 'hours', 'Mon to Sat, 7 am to 5 pm');
        const sp = M.field(p, 'specials'); for (let i = 0; i < 6; i++) { const b = sp.locator('.mk-row button').first(); if (!(await b.count())) break; await b.click(); await p.waitForTimeout(150); } await M.idle(p); },
      reveal: '.mk-field[data-key="orderUrl"]', gap: 6, name: 'menu-footer', ring: ['.mk-field[data-key="orderUrl"]', '.mk-field[data-key="wifi"]', '.mk-field[data-key="hours"]'] },
    { reveal: '.mk-field[data-key="currency"]', gap: 6, name: 'menu-currency', ring: ['.mk-field[data-key="currency"]', '.mk-field[data-key="decimals"]'] },
    { reveal: '.mk-stylebox', gap: 4, wait: true, pause: 1200, name: 'menu-styles', ring: ['.mk-stylebox .mk-style-head'] },
    { do: async () => { await M.style(p, 'Bistro'); }, reveal: '.mk-sizebox', gap: 6, pause: 1400, name: 'menu-size', ring: ['.mk-sizebox'] }
  ] });
} };
