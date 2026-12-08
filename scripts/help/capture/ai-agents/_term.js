/* Code pictures built from the site's own pages: the real "Connect your agent" block on /agent-cli/ is reused as a frame
   and filled with real text (command output, a file, a snippet). Nothing here is invented: the text comes from a real run
   of the command or a real file in the repository. */
'use strict';
module.exports = {
  /* blocks: [{ title, sub, text, lang }] */
  async codePicture(p, base, t, name, o) {
    await p.goto(base + '/agent-cli/', { waitUntil: 'networkidle' });
    await p.waitForSelector('details.las-agent');
    await p.evaluate((o) => {
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const first = document.querySelector('details.las-agent');
      const list = first.parentElement;
      list.querySelectorAll('details.las-agent').forEach((d) => { if (d !== first) d.remove(); });
      first.open = true;
      first.querySelector('summary').innerHTML = '<b>' + esc(o.title) + '</b><small>' + esc(o.sub || '') + '</small>' + (o.badge ? '<i class="las-badge" data-route="mcp">' + esc(o.badge) + '</i>' : '');
      const body = first.querySelector('.las-body');
      body.innerHTML = (o.intro ? '<p class="las-intro">' + esc(o.intro) + '</p>' : '') + o.blocks.map((b, i) =>
        '<div class="las-block"><div class="las-block-h"><span><b>' + esc(b.title) + '</b><small>' + esc(b.sub || '') + '</small></span></div>' +
        '<pre class="las-code" data-lang="' + esc(b.lang || 'text') + '"><code>' + esc(b.text) + '</code></pre></div>').join('') +
        (o.image ? '<div class="las-block"><div class="las-block-h"><span><b>poster.png</b><small>the picture it wrote</small></span></div><div style="padding:12px"><img alt="" src="' + o.image + '" style="height:330px;border-radius:12px;border:1px solid #ccc"></div></div>' : '') + (o.note ? '<p class="las-note">' + esc(o.note) + '</p>' : '');
      document.querySelectorAll('header, nav, .le-top, footer, .le-foot').forEach((e) => { e.style.display = 'none'; });
      list.style.margin = '0'; list.style.padding = '0';
      first.querySelectorAll('pre.las-code').forEach((e) => { e.style.whiteSpace = 'pre-wrap'; e.style.wordBreak = 'break-word'; });
      first.scrollIntoView({ block: 'center' });
    }, o);
    await t.pause(500);
    await t.shot(name, { el: 'details.las-agent', pad: 14 });
  }
};
