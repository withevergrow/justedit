/* Helpers for the Mockup studio captures. */
'use strict';
module.exports = {
  async open(p, t, q) {
    await p.goto(t.base + '/mockup-generator/studio/' + (q || ''), { waitUntil: 'networkidle' });
    await p.waitForSelector('.sx-lab-tile', { state: 'visible' });
    await t.pause(3500);
  },
  async inspector(p, sel, gap) {
    await p.evaluate(([s, g]) => {
      const el = document.querySelector(s);
      let box = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - g;
    }, [sel, gap == null ? 8 : gap]);
    await p.waitForTimeout(500);
  },
  /* Scrolls the inspector so the element whose text starts with `text` sits `gap` px from its top. */
  async scrollText(p, text, gap) {
    await p.evaluate(([tx, g]) => {
      const insp = document.querySelector('.sx-lab-insp');
      const el = [...insp.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent.trim().indexOf(tx) === 0);
      if (!el) return;
      let box = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - g;
    }, [text, gap == null ? 8 : gap]);
    await p.waitForTimeout(500);
  },
  /* A heading in the inspector, by its text. */
  head(p, text) { return p.locator('.sx-lab-insp').getByText(text, { exact: true }).first(); }
};
