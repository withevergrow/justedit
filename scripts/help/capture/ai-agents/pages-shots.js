/* The site's own agent pages and the "Connect your agent" list. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    const top = async (url, name, wait) => { await p.goto(base + url, { waitUntil: 'networkidle' }); await t.pause(wait || 1500); await t.shot(name); };
    await top('/ai-agents/', 'pg-hub');
    await top('/agent-cli/', 'pg-agent-cli');
    await top('/design-as-code/', 'pg-design-as-code');
    await top('/open-design-format/', 'pg-open-format');
    await top('/brand-file/', 'pg-brand-file');

    /* The Connect your agent list on the hub page. */
    await p.goto(base + '/ai-agents/', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await p.locator('.las').scrollIntoViewIfNeeded();
    await p.evaluate(() => { const e = document.querySelector('.las'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90); });
    await t.pause(900);
    await t.shot('connect-top', { ring: 'fieldset.las-run', ringPad: 4 });
    await p.evaluate(() => window.scrollBy(0, 300));
    await t.pause(700);
    await t.shot('connect-list');
    /* Pick "A copy of the repository" and say where it is. */
    await p.evaluate(() => { const e = document.querySelector('.las'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90); });
    await p.check('input[name="las-mode"][value="clone"]');
    await p.fill('input[name="las-repo"]', '/home/asha/justedit');
    await t.pause(700);
    await t.shot('connect-clone', { ring: ['input[name="las-mode"][value="clone"]', 'input[name="las-repo"]'], ringPad: 4 });
    /* Open Claude Code, then Cursor and the plain command line. */
    for (const id of ['claude-code', 'cursor', 'cli']) {
      const sel = 'details.las-agent[data-las-agent="' + id + '"]';
      await p.locator(sel + ' summary').click();
      await t.pause(500);
      await p.evaluate((q) => { const e = document.querySelector(q); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90); }, sel);
      await t.pause(800);
      await t.shot('connect-' + id);
      await p.locator(sel + ' summary').click();
    }
  }
};
