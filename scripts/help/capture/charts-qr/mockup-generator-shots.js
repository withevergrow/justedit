/* Mockup generator page pictures. */
'use strict';

async function to(p, t, re) {
  await p.evaluate((src) => { const r = new RegExp(src); const h = [...document.querySelectorAll('h2')].find((e) => r.test(e.textContent)); window.scrollTo(0, window.scrollY + h.getBoundingClientRect().top - 110); }, re);
  await t.pause(1500);
}
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/mockup-generator/', { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('mockupgen-landing', { ring: ['a:has-text("Open the mockup studio")', 'a:has-text("See the scenes")'], ringPad: 4 });
    await to(p, t, 'Which mockup scenes');
    await t.shot('mockupgen-scenes');
    await to(p, t, 'How do I make a mockup');
    await t.shot('mockupgen-steps');
    await to(p, t, 'What can I put my design on');
    await t.shot('mockupgen-devices');
  }
};
