/* Texture backgrounds pictures. */
'use strict';
const L = require('./_lib.js');
const P = '#sx-panel-body';
module.exports = {
  kind: 'shots',
  timeout: 150000,
  async run(p, base, t) {
    await L.blank(p, t);
    await t.panel('apps');
    await t.pause(500);
    const row = L.appRow(p, 'Texture backgrounds');
    await row.scrollIntoViewIfNeeded();
    await t.pause(400);
    await t.shot('textures-apps', { ring: row });
    await row.click();
    await t.pause(3000);
    await p.mouse.move(1200, 120);
    /* Paper is the base colour and Ink is the colour of the grain: set both, then pick a texture. */
    const setColour = async (name, hex) => {
      await p.locator(P).getByRole('button', { name, exact: true }).click();
      await t.pause(700);
      const h = p.getByRole('textbox', { name: 'Hex colour' });
      await h.fill(hex);
      await h.press('Enter');
      await t.pause(600);
      await p.keyboard.press('Escape');
      await t.pause(500);
    };
    await setColour('Paper', '#E9DCC3');
    await setColour('Ink', '#5B3A1C');
    await p.mouse.move(1200, 120);
    await t.pause(800);
    await t.shot('textures-colours', { ring: [p.locator(P).getByRole('button', { name: 'Ink', exact: true }), p.locator(P).getByRole('button', { name: 'Paper', exact: true })] });
    await p.locator(P).getByText('Canvas', { exact: true }).first().click();
    await t.pause(2500);
    await p.mouse.move(1200, 120);
    await t.shot('textures-picked', { ring: p.locator(P).getByText('Canvas', { exact: true }).first() });
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.cmd('fit'); });
    await t.pause(1500);
    await t.shot('textures-result');
  }
};
