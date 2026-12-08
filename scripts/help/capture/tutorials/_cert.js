/* Steps shared by the certificates clip and pictures. */
'use strict';
const NAMES = ['Asha Rao', 'Ben Carter', 'Chloe Park', 'Dev Patel', 'Elena Rossi'];
async function openMaker(p, t) {
  await t.studio('/studio/?make=certificate');
  await p.waitForSelector('.mk-foot .mk-many', { timeout: 30000 });
  await t.pause(1800);
}
/* Walks Match, Check, Preview, Create and clicks Create 5. move = visible pointer. */
async function wizard(p, t, move, onStep) {
  const body = p.locator('#sx-panel-body');
  const click = async (loc) => { if (move) await t.tap(loc, 12); else await loc.click(); };
  const next = async (re, after) => {
    await p.waitForFunction((r) => { const e = [...document.querySelectorAll('#sx-panel-body button.vx-next')].find((x) => x.offsetParent); return e && new RegExp(r).test(e.textContent); }, re.source);
    if (onStep) await onStep(re.source);
    await click(body.locator('button.vx-next:visible').first());
    await p.waitForTimeout(after || 400);
  };
  await next(/which column/);
  await next(/check/);
  await next(/preview/, 1000);
  await next(/create/, 600);
  if (onStep) await onStep('choose');
  await p.waitForTimeout(500);
  const go = body.locator('button.vx-next:visible').first();
  const dl = p.waitForEvent('download', { timeout: 60000 }).then((d) => d.cancel().catch(() => {})).catch(() => {});
  await click(go);
  await dl;
  await p.waitForTimeout(1200);
}
async function paste(p, t, move) {
  const body = p.locator('#sx-panel-body');
  const yours = body.locator('button:visible:has-text("Your list")').first();
  if (move) await t.tap(yours, 12); else await yours.click();
  const ta = body.locator('textarea.vx-paste:visible').first();
  await ta.waitFor();
  if (move) await t.tap(ta, 14); else await ta.click();
  await p.keyboard.press('Control+A');
  await p.keyboard.insertText(['name'].concat(NAMES).join('\n'));
  await ta.evaluate((e) => e.dispatchEvent(new Event('input', { bubbles: true })));
  await p.waitForTimeout(600);
}
const hideToast = (p) => p.evaluate(() => { const t = [...document.querySelectorAll('body *')].find((e) => e.children.length === 0 && /example list is loaded/.test(e.textContent)); let n = t; while (n && n.parentElement && n.parentElement !== document.body) n = n.parentElement; if (n) n.style.display = 'none'; });
module.exports = { NAMES, openMaker, wizard, paste, hideToast };
