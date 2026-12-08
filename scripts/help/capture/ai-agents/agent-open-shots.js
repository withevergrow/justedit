/* Ways in: the Help tab of the studio menu, and the PDF Studio's own agent mode. */
'use strict';
const path = require('path');
const { ringIn, unringIn } = require('./_ring.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/');
    await t.pause(1200);
    await p.getByRole('button', { name: 'Menu' }).first().click();
    await t.pause(700);
    await p.getByRole('tab', { name: 'Help' }).first().click().catch(() => p.getByText('Help', { exact: true }).first().click());
    await t.pause(700);
    await t.shot('open-menu-help', { ring: p.getByText('Agent mode…').first(), ringPad: 6 });

    /* The PDF Studio: its own agent mode. */
    await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && PS.addFiles && window.LEPdfAgent);
    const fs = require('fs');
    const b64 = fs.readFileSync(t.sample.pdf('offer-letter')).toString('base64');
    await p.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Offer letter.pdf', { type: 'application/pdf' })]); }, b64);
    await t.pause(2500);
    const begun = p.evaluate(() => LEPdfAgent.begin({ name: 'Claude', task: 'Sign the offer letter' }));
    await p.waitForSelector('dialog[open] .ps-dlg-foot button[type=submit]');
    await t.pause(500);
    await t.shot('pdf-consent');
    await p.click('dialog[open] .ps-dlg-foot button[type=submit]');
    await begun;
    await p.evaluate(async () => { await LEPdfAgent.run('sign', { text: 'Asha Rao', page: 'last' }); });
    await t.pause(1800);
    await t.shot('pdf-bar', { ring: ['.ps-agentbar [data-agent-undo]', '.ps-agentbar [data-agent-stop]'], ringPad: 4 });
  }
};
