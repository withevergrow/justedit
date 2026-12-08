/* Shared steps for the text-dev-tools captures (files starting with "_" are not captures). */
'use strict';

const BAKERY = 'Maple Street Bakery opens at seven every morning. We bake sourdough, rye and seeded loaves in small batches with local flour. Order by nine in the evening and collect your bread warm from the shop, or ask for delivery before breakfast.\n\nOn Saturdays we also bake cinnamon buns. Come early, because they sell out.';
const JSON_OK = '{"shop":"Maple Street Bakery","open":true,"hours":{"from":"07:00","to":"18:00"},"loaves":[{"name":"Sourdough","price":4.5},{"name":"Rye","price":4},{"name":"Seeded","price":4.25}],"contact":{"email":"hello@example.com","phone":null}}';
const JSON_BAD = '{\n  "shop": "Maple Street Bakery",\n  "open": true,\n  "loaves": [\n    {"name": "Sourdough", "price": 4.5,},\n    {"name": "Rye", "price": 4}\n  ]\n}';

/* Opens a tool page and scrolls the tool card a little under the sticky header. */
async function open(p, base, slug, off) {
  await p.goto(base + '/' + slug + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await scroll(p, off);
}
async function scroll(p, off) {
  await p.evaluate((o) => { const t = document.querySelector('#tool'); if (t) window.scrollTo(0, t.getBoundingClientRect().top + scrollY - o); }, off == null ? 84 : off);
  await p.waitForTimeout(500);
}
/* Sets a box's text and fires the page's own input handling. */
async function fill(p, sel, text, wait) {
  await p.locator(sel).fill(text);
  await p.locator(sel).evaluate((e) => { e.scrollLeft = 0; e.scrollTop = 0; });
  await p.waitForTimeout(wait || 700);
}
module.exports = { BAKERY, JSON_OK, JSON_BAD, open, scroll, fill };
