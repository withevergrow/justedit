'use strict';
const L = require('./_lib.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?tool=templates&cat=invitations');
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(2500);
    await t.shot('invitation-open', { ring: '#sx-panel-body .tpg-chip.is-on, #sx-panel-body .tpg-chip[aria-pressed="true"], #sx-panel-body .tpg-chip[aria-selected="true"]' });
    await p.evaluate(() => { const h = [...document.querySelectorAll('#sx-panel-body .tpg-sec')].find(s => /5 × 7/.test(s.textContent)); h.scrollIntoView({ block: 'start' }); });
    await t.pause(1200);
    await t.shot('invitation-cards');
    await t.tap(p.locator('#sx-panel-body .tpg-sec', { hasText: 'Invitation & card 5 × 7' }).locator('.tpg-card').first());
    await p.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length > 2, null, { timeout: 25000 });
    await t.pause(3500);
    await t.shot('invitation-applied');
    /* the reply card with a code */
    await L.applyTemplate(p, t, 'party-rsvp-whatsapp');
    await L.closePanel(p);
    await t.pause(500);
    const q = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'svg')[0]; const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.mouse.click(q.x, q.y);
    await t.pause(1500);
    await t.shot('invitation-qr', { ring: p.getByRole('button', { name: 'Edit QR' }) });
    await p.getByRole('button', { name: 'Edit QR' }).click();
    await t.pause(1800);
    await t.shot('invitation-qr-edit');
  }
};
