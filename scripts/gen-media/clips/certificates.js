/* Certificate maker: Make one for each row of a list, five names pasted in Your list, then Match, Check, Preview and Create make five certificates. */
'use strict';
const { tap, to } = require('./_util');

const NAMES = ['Priya Nair', 'Tom Becker', 'Lucía Fernández', 'Kwame Mensah', 'Hana Sato'];

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 40, y: 0 },
  about: 'Screen recording: a list of five names is pasted into the certificate maker and five certificates, one for each name, are made.',
  async run(p, base, mark) {
    await p.goto(base + '/studio/?make=certificate', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => document.querySelector('.mk-foot .mk-many'));
    await p.waitForTimeout(1800);
    await p.locator('.mk-foot .mk-many').click();
    await p.waitForFunction(() => document.querySelector('.vx-map'), null, { timeout: 30000 });
    /* The example-list toast would sit over the page for the whole clip. */
    await p.evaluate(() => { const t = [...document.querySelectorAll('body *')].find((e) => e.children.length === 0 && /example list is loaded/.test(e.textContent)); let n = t; while (n && n.parentElement && n.parentElement !== document.body) n = n.parentElement; if (n) n.style.display = 'none'; });
    const body = p.locator('#sx-panel-body');
    await body.locator('button:visible:has-text("Your list")').first().click();
    const ta = body.locator('textarea.vx-paste:visible').first();
    await ta.waitFor();
    await p.mouse.move(700, 600);
    await p.waitForTimeout(1500);
    mark('start');
    const T0 = Date.now(), log = (k) => { if (process.env.CLIP_DEBUG) console.log(k, Date.now() - T0); };
    await tap(p, ta, 14);
    await p.keyboard.press('Control+A');
    await p.keyboard.insertText(['name'].concat(NAMES).join('\n'));
    await ta.evaluate((e) => e.dispatchEvent(new Event('input', { bubbles: true })));
    await p.waitForTimeout(600);
    const next = async (re, after) => {
      const b = body.locator('button.vx-next:visible').first();
      await p.waitForFunction((r) => { const e = [...document.querySelectorAll('#sx-panel-body button.vx-next')].find((x) => x.offsetParent); return e && new RegExp(r, 'i').test(e.textContent); }, re.source);
      log('ready ' + re.source);
      await tap(p, b, 12);
      await p.waitForTimeout(after || 380);
    };
    await next(/which column/);
    await next(/check/);
    await next(/preview/, 1000);
    await next(/create/);
    await tap(p, body.locator('button:visible:has-text("Add as pages")').first(), 12);
    await p.waitForTimeout(250);
    await next(/Create 5/, 10);
    await p.waitForFunction(() => LEStudio.S.project && LEStudio.S.project.pages.length >= 6, null, { timeout: 30000 });
    log('made');
    await p.waitForTimeout(250);
    await tap(p, p.locator('.sx-tb[data-cmd="pagesPanel"]:visible').first(), 16);
    await p.waitForTimeout(800);
    /* Open the first certificate made from the list. */
    const thumbs = p.locator('#sx-panel-body canvas:visible, #sx-panel-body img:visible');
    await tap(p, thumbs.nth(1), 14);
    await p.waitForTimeout(1100);
    log('end');
    mark('end');
  }
};
