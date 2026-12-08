/* Shared steps for the Create many captures. */
'use strict';

const CSV = ['name,role,company,event',
  'Asha Rao,Owner,Maple Street Bakery,Open Day',
  'Ben Carter,Head baker,Maple Street Bakery,Open Day',
  'Mina Shah,Course tutor,Maple Street Bakery,Open Day',
  'Leo Fernandes,Guest,Riverside School,Open Day'].join('\n');

const body = (p) => p.locator('#sx-panel-body');
/* Opens Apps, Fill from a list, a ready template, then Create many. */
async function openCreateMany(p, t, tpl) {
  await t.studio('/studio/?new=1080x1080');
  await t.pause(1500);
  await t.panel('apps');
  await p.locator('.sxm-app').filter({ hasText: 'Fill from a list' }).first().click();
  await t.pause(1500);
  await p.locator('.vx-tpl', { hasText: tpl }).click();
  await p.waitForSelector('#sx-panel-body .vx-go', { timeout: 30000 });
  await t.pause(2000);
}
async function goCreateMany(p, t) {
  await body(p).locator('.vx-go').click();
  await p.waitForSelector('#sx-panel-body .vx-paste, #sx-panel-body textarea.vx-paste', { timeout: 30000 });
  await t.pause(1200);
}
async function paste(p, text) {
  const ta = body(p).locator('textarea.vx-paste:visible').first();
  await ta.click();
  await p.keyboard.press('Control+A');
  await p.keyboard.insertText(text);
  await ta.evaluate((e) => e.dispatchEvent(new Event('input', { bubbles: true })));
  await p.waitForTimeout(700);
}
/* Waits for the primary button to read like `re`, then clicks it (visibly if `t` is given). */
async function next(p, t, re, after) {
  await p.waitForFunction((r) => { const e = [...document.querySelectorAll('#sx-panel-body button.vx-next')].find((x) => x.offsetParent); return e && new RegExp(r, 'i').test(e.textContent); }, re.source, { timeout: 30000 });
  const b = body(p).locator('button.vx-next:visible').first();
  if (t) await t.tap(b, 12); else await b.click();
  await p.waitForTimeout(after || 700);
}
/* The dialog about big runs or the example toast must not sit over a picture. */
module.exports = { CSV, body, openCreateMany, goCreateMany, paste, next };
