'use strict';
/* "Edit with your AI agent": a card and a copy-paste block per coding agent (assets/data/agent-quickstart.json, assets/js/le-agent-quick.js,
   scripts/build-agent-quick.js) on the home page, the recipes page and agents.justedit.io; the agent kit files end the same way;
   /agent-mode/ sends people to agents.justedit.io. */
const fs = require('fs');
const path = require('path');
const QUICK = require('../assets/js/le-agent-quick.js');
const SETUP = require('../assets/js/le-agent-setup.js');
const BUILD = require('../scripts/build-agent-quick.js');

const ROOT = path.join(__dirname, '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/agent-quickstart.json'), 'utf8'));
const NAMES = ['Claude Code', 'Codex', 'Cursor', 'Gemini CLI / Antigravity', 'GitHub Copilot', 'Windsurf', 'Cline', 'OpenCode', 'Claude Desktop', 'Any agent'];
const ASK = 'Before doing anything, ask the user what they want to make or edit first, and offer 3 or 4 example choices.';
const CLIP = { permissions: ['clipboard-read', 'clipboard-write'] };
const clipText = (page) => page.evaluate(() => navigator.clipboard.readText()).then((s) => s.replace(/\r\n/g, '\n'));   /* Windows clipboards use CRLF */
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

const cases = {};

cases['every agent has one self-contained block that ends by asking the user first'] = async ({ h }) => {
  h.assert.equal(DATA.agents.map((a) => a.name).join('|'), NAMES.join('|'));
  h.assert.equal(DATA.askFirst, ASK);
  for (const a of DATA.agents) {
    const t = QUICK.text(DATA, a.id);
    h.assert(t.indexOf(a.setup) > 0, a.id + ': setup in the block');
    h.assert(t.includes(DATA.studio) && t.includes('npx -y @withevergrow/justedit'), a.id + ': studio and package');
    DATA.formats.forEach((f) => h.assert(t.includes(f[1]) && t.includes(f[3]), a.id + ': format ' + f[1]));
    h.assert(/Nothing is uploaded/.test(t) && /pause, stop, take over or undo/.test(t), a.id + ': safety');
    h.assert(t.trim().endsWith(DATA.askFirst + ' ' + DATA.examples), a.id + ': the last instruction is ask-first');
    h.assert(!/—/.test(t), a.id + ': no em dash');
    h.assert(t.includes(DATA.download) && /22 MB, no AI models/.test(t) && !/downloads nothing/.test(t), a.id + ': says what the first run downloads');
    h.assert(/Export: render name\.jedesign\.json -o out\.png, or -o out\.pdf for every page/.test(t) && /Look at the picture yourself before you say you are done/.test(t), a.id + ': how to export, and to look');
    h.assert(/live: link name\.jedesign\.json/.test(t) && !/shows each change in my browser/.test(t), a.id + ': link shows a design live');
    h.assert(/npm install -g @withevergrow\/justedit/.test(t) && /justedit serve/.test(t) && /design_make \{maker, path, values\}/.test(t), a.id + ': the quick way, and the path of design_make');
    if (a.how === 'file') {
      const o = JSON.parse(a.setup);
      const s = (o.mcpServers || o.servers || o.mcp.servers).justedit;
      const cmd = Array.isArray(s.command) ? s.command : [s.command].concat(s.args);
      h.assert.equal(cmd.slice(0, 4).join(' '), 'npx -y @withevergrow/justedit mcp', a.id + ': runs the published MCP server');
    }
  }
};

cases['the tools named in the blocks are real MCP tools and CLI commands'] = async ({ h }) => {
  const mcp = fs.readFileSync(path.join(ROOT, 'tools/le-cli/lib/mcp.js'), 'utf8');
  const help = fs.readFileSync(path.join(ROOT, 'tools/le-cli/lib/cli.js'), 'utf8');
  DATA.tools.forEach(([tool, cmd]) => {
    h.assert(new RegExp("name: '" + tool + "'").test(mcp), 'MCP tool ' + tool);
    h.assert(new RegExp('\\n  ' + cmd + '\\b').test(help), 'command ' + cmd);
  });
};

cases['the setup lines match the per-agent setup table (le-agent-setup.js)'] = async ({ h }) => {
  const map = { 'claude-code': 'claude-code', codex: 'codex', cursor: 'cursor', gemini: 'gemini-cli', copilot: 'copilot', windsurf: 'windsurf', cline: 'cline', opencode: 'opencode', 'claude-desktop': 'claude-desktop' };
  for (const a of DATA.agents.filter((x) => map[x.id])) {
    const codes = SETUP.blocks(map[a.id]).map((b) => b.code.replace(/\/absolute\/path\/to\/your\/designs/g, '/absolute/path/to/your/designs'));
    const norm = (s) => s.replace(/\s+/g, '');
    h.assert(codes.some((c) => norm(c) === norm(a.setup)), a.id + ': same as le-agent-setup.js');
  }
};

cases['pages and agent kit files hold the built blocks (node scripts/build-agent-quick.js)'] = async ({ h }) => {
  for (const [file, o] of Object.entries(BUILD.PAGES)) {
    h.assert(read(file).includes(BUILD.block(DATA, o)), file + ' is up to date');
  }
  for (const f of BUILD.KIT) {
    const t = read(f).trimEnd();
    h.assert(t.endsWith(BUILD.KIT_BEGIN + '\n' + QUICK.kit(DATA) + '\n' + BUILD.KIT_END), f + ' ends with the quick start');
    h.assert(t.includes(ASK), f + ' asks first');
  }
  h.assert(fs.existsSync(path.join(ROOT, 'agent-kit/cursor/justedit.mdc')), 'the Cursor rule exists');
  ['claude-code.mcp.json', 'cursor.mcp.json', 'gemini.settings.json', 'opencode.json'].forEach((f) => {
    h.assert(read('agent-kit/mcp/' + f).includes('"-y", "@withevergrow/justedit", "mcp"'), f + ' runs the same server');
  });
};

cases['home page: the agent section follows the questions, near the end; a card per agent with its logo, and Copy copies that block'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop', CLIP);
  const order = await page.evaluate(() => [...document.querySelectorAll('.home > section')].map((s) => s.className));
  const i = order.findIndex((c) => /\blh-faq\b/.test(c));
  h.assert(/\blh-agent\b/.test(order[i + 1]), 'right after lh-faq: ' + order[i + 1]);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  const sec = '.lh-agent';
  const cards = await page.$$eval(sec + ' .aq-card', (cs) => cs.map((c) => ({ id: c.getAttribute('data-aq-agent'), name: c.querySelector('.aq-card-t b').textContent, hint: c.querySelector('.aq-card-t small').textContent, img: c.querySelector('img.aq-ic') && c.querySelector('img.aq-ic').getAttribute('src'), alt: c.querySelector('img.aq-ic') && c.querySelector('img.aq-ic').getAttribute('alt'), copy: c.querySelector('[data-aq-copy]').getAttribute('aria-label') })));
  h.assert.equal(cards.map((c) => c.name).join('|'), NAMES.join('|'));
  for (const c of cards) {
    h.assert(c.img === 'assets/img/agents/' + c.id + '.svg' && fs.existsSync(path.join(ROOT, c.img)), c.id + ': logo file');
    h.assert.equal(c.alt, '', c.id + ': the logo is decorative, the name is next to it');
    h.assert(c.hint.length > 3, c.id + ': a one-line hint');
    h.assert.equal(c.copy, 'Copy the ' + c.name + ' block');
  }
  /* 3 x 3, then Any agent across the whole row. */
  const box = await page.$$eval(sec + ' .aq-card', (cs) => cs.map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }));
  h.assert.equal(new Set(box.slice(0, 9).map((b) => b[0])).size, 3, 'three columns');
  h.assert.equal(new Set(box.slice(0, 9).map((b) => b[1])).size, 3, 'three rows');
  h.assert(box[9][2] > box[0][2] * 2.5, 'Any agent spans the grid');
  const logos = await page.$$eval(sec + ' .aq-card img.aq-ic', (im) => Promise.all(im.map((x) => { x.loading = 'eager'; return x.decode().then(() => x.naturalWidth, () => 0); })));
  h.assert(logos.every((w) => w > 0), 'every logo loads');
  await page.click(sec + ' [data-aq-agent="codex"] [data-aq-copy]');
  await page.waitForSelector(sec + ' [data-aq-agent="codex"] .aq-copy.is-done');
  h.assert.equal((await page.textContent(sec + ' [data-aq-agent="codex"] [data-aq-copy]')).trim(), 'Copied');
  h.assert(/Copied the Codex block/.test(await page.textContent(sec + ' [data-aq-status]')), 'announced');
  h.assert.equal(await page.getAttribute(sec + ' [data-aq-status]', 'aria-live'), 'polite');
  h.assert.equal(await clipText(page), QUICK.text(DATA, 'codex'));
  h.assert.equal(await page.getAttribute(sec + ' a[href="https://agents.justedit.io/"]', 'class'), 'btn');
  h.assert.noErrors(page);
};

cases['home page: a card opens the block in a Markdown preview dialog; Copy, Esc and the backdrop work, focus returns'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  const sec = '.lh-agent', dlg = sec + ' dialog.aq-modal';
  const opener = sec + ' [data-aq-agent="cursor"] [data-aq-open]';
  await page.click(sec + ' [data-aq-agent="cursor"] .aq-card-t');
  await page.waitForFunction((s) => document.querySelector(s).open, dlg);
  h.assert.equal((await page.textContent(dlg + ' [data-aq-mname]')).trim(), 'Cursor');
  h.assert.equal((await page.textContent(dlg + ' [data-aq-mfile]')).trim(), 'justedit-cursor.md');
  h.assert(/cursor\.svg$/.test(await page.getAttribute(dlg + ' [data-aq-micon]', 'src')), 'the agent logo in the header');
  const md = await page.evaluate((s) => { const b = document.querySelector(s + ' [data-aq-md]'); return { text: [...b.querySelectorAll('.md-c')].map((x) => x.textContent).join('\n'), h2: [...b.querySelectorAll('.md-h2')].map((x) => x.textContent), code: b.querySelectorAll('.md-code').length, fence: b.querySelector('.md-fence').textContent, scroll: b.scrollHeight > b.clientHeight, ask: b.querySelector('.md-ask').textContent }; }, dlg);
  h.assert(md.h2.includes('## Connect') && md.h2.includes('## Quick reference') && md.h2.includes('## Rules'), 'headings: ' + md.h2.join(', '));
  h.assert(md.code > 5 && md.fence === '```json', 'the config is a fenced JSON block');
  h.assert(md.scroll, 'the block scrolls inside the dialog');
  h.assert(md.ask.includes(ASK), 'the ask-first line ends the preview');
  /* The preview holds the same words as the block (Markdown marks and code fences aside). */
  const plain = md.text.split('\n').filter((l) => !/^```/.test(l)).map((l) => l.replace(/^(# |## |- |> )/, '')).join('\n');
  h.assert.equal(plain, QUICK.text(DATA, 'cursor').split('\n').map((l) => l.replace(/^- /, '')).join('\n'));
  h.assert(await page.evaluate((s) => document.activeElement === document.querySelector(s + ' [data-aq-mcopy]'), dlg), 'focus starts on Copy');
  await page.click(dlg + ' [data-aq-mcopy]');
  await page.waitForSelector(dlg + ' [data-aq-mcopy].is-done');
  h.assert.equal(await clipText(page), QUICK.text(DATA, 'cursor'));
  h.assert(/Copied the Cursor block/.test(await page.textContent(dlg + ' [data-aq-mstatus]')), 'announced in the dialog');
  /* Tab stays inside the dialog. */
  for (let k = 0; k < 5; k++) await page.keyboard.press('Tab');
  h.assert(await page.evaluate((s) => document.querySelector(s).contains(document.activeElement), dlg), 'focus stays in the dialog');
  await page.keyboard.press('Escape');
  await page.waitForFunction((s) => !document.querySelector(s).open, dlg);
  h.assert(await page.evaluate((s) => document.activeElement === document.querySelector(s), opener), 'focus back on the card');
  /* The backdrop closes it too, and Close does. */
  await page.click(sec + ' [data-aq-agent="any"] [data-aq-open]');
  await page.waitForFunction((s) => document.querySelector(s).open, dlg);
  h.assert(/```bash/.test(await page.textContent(dlg + ' [data-aq-md]')), 'Any agent: a shell block');
  await page.mouse.click(8, 8);
  await page.waitForFunction((s) => !document.querySelector(s).open, dlg);
  await page.click(sec + ' [data-aq-agent="gemini"] [data-aq-open]');
  await page.waitForFunction((s) => document.querySelector(s).open, dlg);
  await page.click(dlg + ' [data-aq-close]');
  await page.waitForFunction((s) => !document.querySelector(s).open, dlg);
  h.assert.noErrors(page);
};

cases['phone: one column of cards, 44px controls, no sideways scroll, the preview is a full-screen sheet'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  const sec = '.lh-agent';
  const lefts = await page.$$eval(sec + ' .aq-card', (cs) => new Set(cs.map((c) => Math.round(c.getBoundingClientRect().left))).size);
  h.assert.equal(lefts, 1, 'one column');
  const small = await page.$$eval(sec + ' [data-aq-copy], ' + sec + ' [data-aq-open]', (b) => b.map((x) => x.getBoundingClientRect().height).filter((x) => x < 44).length);
  h.assert.equal(small, 0, '44px targets');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  await page.click(sec + ' [data-aq-agent="claude-desktop"] [data-aq-open]');
  await page.waitForFunction(() => document.querySelector('.lh-agent dialog').open);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const b = document.querySelector('.lh-agent dialog').getBoundingClientRect(); return [b.left, b.top, b.width, b.height, innerWidth, innerHeight]; });
  h.assert(r[0] <= 1 && r[1] <= 1 && r[2] >= r[4] - 1 && r[3] >= r[5] - 1, 'full screen: ' + r.join(','));
  h.assert(/--root/.test(await page.textContent('.lh-agent [data-aq-md]')), 'Claude Desktop block');
  const tall = await page.$$eval('.lh-agent dialog .btn', (b) => b.map((x) => x.getBoundingClientRect().height).filter((x) => x < 44).length);
  h.assert.equal(tall, 0, '44px dialog buttons');
  h.assert.noErrors(page);
};

cases['copy: the blocks load before the section is near; on a slow link the button says Copying..., the clipboard is asked inside the click, and a failed load can be tried again'] = async ({ browser, base, h }) => {
  const early = await h.open(browser, base, '/', 'desktop', CLIP);
  await early.waitForFunction(() => performance.getEntriesByName(new URL('assets/data/agent-quickstart.json', location.href).href).length > 0, null, { timeout: 20000 });
  h.assert.equal(await early.evaluate(() => scrollY), 0, 'loaded without scrolling there');
  await early.close();
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }, CLIP));
  const page = await ctx.newPage();
  let mode = 'fail', release = null;
  await page.route('**/assets/data/agent-quickstart.json', async (r) => {
    if (mode === 'fail') return r.abort();
    if (mode === 'slow') await new Promise((ok) => { release = ok; });
    return r.continue();
  });
  try {
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.LE && LE.agentQuick);
    const btn = '.lh-agent [data-aq-agent="codex"] [data-aq-copy]';
    const label = async () => (await page.textContent(btn + ' span')).trim();
    await page.click(btn);
    await page.waitForFunction(() => /Could not load/.test(document.querySelector('.lh-agent [data-aq-status]').textContent));
    h.assert.equal(await label(), 'Copy', 'the button is back after a failed load');
    mode = 'slow';
    /* Safari's rule: the clipboard must be asked during the click itself. */
    await page.evaluate(() => {
      window.__asked = null;
      const own = navigator.clipboard.write.bind(navigator.clipboard);
      navigator.clipboard.write = (x) => { window.__asked = window.__click === true; return own(x); };
      document.addEventListener('click', () => { window.__click = true; setTimeout(() => { window.__click = false; }, 0); }, true);
    });
    await page.click(btn);
    h.assert.equal(await label(), 'Copying...');
    h.assert.equal(await page.evaluate(() => window.__asked), true, 'asked inside the click');
    for (let i = 0; i < 100 && !release; i++) await page.waitForTimeout(50);
    mode = 'ok';
    await page.waitForTimeout(1200);
    h.assert.equal(await label(), 'Copying...', 'still says so on a slow link');
    release();
    await page.waitForSelector(btn + '.is-done');
    h.assert.equal(await label(), 'Copied');
    h.assert.equal(await clipText(page), QUICK.text(DATA, 'codex'));
  } finally { if (release) release(); await ctx.close(); }
};

cases['recipes page: the agent cards copy their block'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  h.assert(/^\.\.\/assets\/img\/agents\/gemini\.svg$/.test(await page.getAttribute('.rl-agent [data-aq-agent="gemini"] img.aq-ic', 'src')), 'logo path from the recipes page');
  await page.click('.rl-agent [data-aq-agent="gemini"] [data-aq-copy]');
  await page.waitForSelector('.rl-agent [data-aq-agent="gemini"] .aq-copy.is-done');
  h.assert.equal(await clipText(page), QUICK.text(DATA, 'gemini'));
  h.assert.noErrors(page);
};

cases['agents.justedit.io landing (dist/agents/index.html): hero, logos, cards, safety, questions and a clear start'] = async ({ browser, base, h }) => {
  BUILD.build({ quiet: true });
  const html = read('dist/agents/index.html');
  h.assert(!/—/.test(html), 'no em dash');
  h.assert(/<link rel="canonical" href="https:\/\/agents\.justedit\.io\/">/.test(html) && /og:image" content="https:\/\/agents\.justedit\.io\/assets\/photos\/pages\/og\/ai-agents\.jpg"/.test(html), 'canonical and og image');
  h.assert(fs.existsSync(path.join(ROOT, 'assets/photos/pages/og/ai-agents.jpg')) && fs.existsSync(path.join(ROOT, 'assets/img/agents/bean-poster.webp')), 'images exist');
  /* Every picture has its size set (no layout shift); everything past the hero loads lazily. */
  [...html.matchAll(/<img [^>]*>/g)].forEach((m) => h.assert(/ width="\d+"/.test(m[0]) && / height="\d+"/.test(m[0]) && / alt="[^"]*"/.test(m[0]), 'sized, with alt: ' + m[0].slice(0, 80)));
  h.assert(/assets\/photos\/pages\/card\/agent-mode\.webp" alt="" width="960" height="600" loading="lazy"/.test(html), 'card pictures are lazy');
  const page = await h.open(browser, base, '/dist/agents/index.html', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  h.assert(/Design with your AI agent\./.test((await page.textContent('h1')).replace(/\s+/g, ' ')), 'headline');
  h.assert.equal(await page.getAttribute('.ag-hero a.btn-gold', 'href'), '#pick');
  h.assert.equal(await page.getAttribute('.ag-hero .ag-cta a:not(.btn-gold)', 'href'), DATA.studio);
  h.assert(/never leave your device/.test(await page.textContent('.ag-hero')), 'privacy line in the hero');
  h.assert.equal(await page.$$eval('.ag-logos li', (l) => l.length), NAMES.length);
  h.assert.equal(await page.$$eval('.ag-quick .aq-card', (l) => l.length), NAMES.length);
  h.assert.equal(await page.$$eval('.ag-quick .aq-steps li', (l) => l.length), 3);
  const links = await page.$$eval('.ag-cards a', (a) => a.map((x) => x.getAttribute('href')));
  h.assert.equal(links.length, 6);
  links.forEach((u) => { const slug = u.replace('https://justedit.io/docs/', '').replace(/\/$/, ''); h.assert(fs.existsSync(path.join(ROOT, 'docs', slug, 'index.html')), 'doc page ' + slug); });
  h.assert.equal(await page.$$eval('.ag-faq details', (l) => l.length), 5);
  await page.click('.ag-quick [data-aq-agent="cline"] [data-aq-copy]');
  await page.waitForSelector('.ag-quick [data-aq-agent="cline"] .aq-copy.is-done');
  const clip = await clipText(page);
  h.assert(/autoApprove/.test(clip) && clip.trim().endsWith(DATA.askFirst + ' ' + DATA.examples), 'copied, ending with the ask-first line');
  const foot = await page.textContent('footer');
  h.assert(/never leave your device/.test(foot) && /GitHub/.test(foot) && /Buy us a coffee/.test(foot) && /justedit\.io/.test(foot), 'footer');
  /* Theme: the button switches and says what it does. */
  const before = await page.getAttribute('html', 'data-theme');
  await page.click('[data-ag-theme]');
  h.assert(before !== await page.getAttribute('html', 'data-theme'), 'theme switched');
  h.assert(/mode$/.test((await page.textContent('[data-ag-theme]')).trim()), 'labelled');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
  const phone = await h.open(browser, base, '/dist/agents/index.html', 'phone', CLIP);
  await phone.waitForFunction(() => window.LE && LE.agentQuick);
  h.assert(await h.noOverflow(phone), 'no sideways scroll on a phone');
  h.assert.noErrors(phone);
};

cases['/agent-mode/ sends people to agents.justedit.io (with and without script)'] = async ({ browser, base, h }) => {
  const html = read('agent-mode/index.html');
  h.assert(/<meta http-equiv="refresh" content="0; url=https:\/\/agents\.justedit\.io\/">/.test(html), 'meta refresh');
  h.assert(/<link rel="canonical" href="https:\/\/agents\.justedit\.io\/">/.test(html) && /noindex/.test(html), 'canonical, noindex');
  for (const js of [false, true]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', javaScriptEnabled: js });
    await ctx.route('https://agents.justedit.io/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>agents</title>' }));
    const page = await ctx.newPage();
    await page.goto(base + '/agent-mode/' + (js ? '#x' : ''));
    await page.waitForURL('https://agents.justedit.io/**');
    h.assert.equal(page.url(), 'https://agents.justedit.io/' + (js ? '#x' : ''), js ? 'location.replace keeps the hash' : 'meta refresh without script');
    await ctx.close();
  }
  h.assert(html.includes('<a href="https://agents.justedit.io/">agents.justedit.io</a>'), 'a visible link');
  /* Generated pages link straight to the new address. */
  ['ai-agents/index.html', 'agent-cli/index.html'].forEach((f) => h.assert(!/href="(?:\.\.\/)*agent-mode\/"/.test(read(f)), f + ' has no link to /agent-mode/'));
};

module.exports = cases;
