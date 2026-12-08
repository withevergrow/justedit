/* The command line: real output and real files shown in code pictures. */
'use strict';
const fs = require('fs');
const path = require('path');
const { codePicture } = require('./_term.js');
const O = require('./_outputs.js');
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    const png = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'cli-poster.png')).toString('base64');
    await codePicture(p, base, t, 'cli-new-apply', { title: 'Terminal', sub: 'new, apply, show', blocks: [{ title: 'Make a design, change it, read it back', sub: 'Terminal', text: O.newApply }] });
    await codePicture(p, base, t, 'cli-render', { title: 'Terminal', sub: 'check, render', blocks: [{ title: 'Check it, then draw it', sub: 'Terminal', text: O.checkClean }], image: png });
    await codePicture(p, base, t, 'cli-check-bad', { title: 'Terminal', sub: 'check', blocks: [{ title: 'A design with two problems', sub: 'Terminal', text: O.checkBad }] });
    await codePicture(p, base, t, 'cli-doctor', { title: 'Terminal', sub: 'doctor', blocks: [{ title: 'Check that your computer is ready', sub: 'Terminal', text: O.doctor }] });
    await codePicture(p, base, t, 'cli-catalog', { title: 'Terminal', sub: 'catalog', blocks: [{ title: 'What exists: page sizes', sub: 'Terminal', text: O.catalogSizes }] });
    await codePicture(p, base, t, 'cli-brand', { title: 'Terminal', sub: 'brand', blocks: [{ title: 'Read a brand file', sub: 'Terminal', text: O.brand }, { title: 'Check a design against it', sub: 'Terminal', text: O.brandCheck }] });
    await codePicture(p, base, t, 'code-build', { title: 'Terminal', sub: 'build, check', blocks: [{ title: 'Build a design written as code', sub: 'Terminal', text: O.build }, { title: 'Compare two versions', sub: 'Terminal', text: O.diff }] });
    const builder = fs.readFileSync(path.join(ROOT, 'examples', 'code', 'bake-sale.design.js'), 'utf8').split('\n').slice(5, 22).join('\n');
    await codePicture(p, base, t, 'code-builder', { title: 'bake-sale.design.js', sub: 'examples/code', blocks: [{ title: 'A design written with the builder (first lines)', sub: 'JavaScript', lang: 'js', text: builder }] });
    await codePicture(p, base, t, 'file-design', { title: 'poster.jedesign.json', sub: 'a design file', blocks: [{ title: 'The file the commands wrote', sub: 'JSON', lang: 'json', text: fs.readFileSync(path.join(__dirname, 'cli-poster.jedesign.json'), 'utf8').trim() }] });
    await codePicture(p, base, t, 'file-brand', { title: 'brand.jebrand.json', sub: 'a brand file', blocks: [{ title: 'examples/brand/brand.jebrand.json', sub: 'JSON', lang: 'json', text: fs.readFileSync(path.join(ROOT, 'examples', 'brand', 'brand.jebrand.json'), 'utf8').trim() }] });
    const wf = fs.readFileSync(path.join(ROOT, 'examples', 'recipes', 'warm-fade-look.jerecipe'), 'utf8').trim().split('\n').slice(0, 30).join('\n');
    await codePicture(p, base, t, 'file-recipe', { title: 'warm-fade-look.jerecipe', sub: 'a recipe file', blocks: [{ title: 'examples/recipes/warm-fade-look.jerecipe (first lines)', sub: 'JSON', lang: 'json', text: wf }] });
  }
};
