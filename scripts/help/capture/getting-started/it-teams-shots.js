/* Kit for IT teams: the page, its download buttons, the domain table and the install policy. */
'use strict';
/* Scrolls so the element's top edge sits `top` px below the window top (clear of the floating header). */
const at = (p, sel, top) => p.evaluate(([s, y]) => { const e = document.querySelector(s); window.scrollBy(0, e.getBoundingClientRect().top - y); }, [sel, top]);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/it-teams/', { waitUntil: 'networkidle' });
    await t.pause(1500);
    await t.shot('it-page');
    await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Download'); h.id = 'gs-dl'; });
    await at(p, '#gs-dl', 110);
    await t.pause(800);
    await t.shot('it-download', { ring: ['.lt-kit-dl a', '.lt-kit-dl button'], ringPad: 4 });
    await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => /^Domains it can contact/.test(x.textContent)); h.id = 'gs-dom'; });
    await at(p, '#gs-dom', 110);
    await t.pause(800);
    await t.shot('it-domains');
    await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => /^Install it for everyone/.test(x.textContent)); h.id = 'gs-inst'; });
    await at(p, '#gs-inst', 110);
    await t.pause(800);
    await t.shot('it-install-policy');
  }
};
