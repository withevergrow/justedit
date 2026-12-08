/* Local API key files (secrets/, *.key.json) must never be precached, listed or deployed. No browser needed. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };

module.exports = {
  'no key file is precached by the worker or listed in generated files': async ({ h }) => {
    ['sw.js', 'sitemap.xml', 'llms.txt', 'assets/data/packs.json', 'assets/data/search.json'].forEach((f) => {
      const s = read(f);
      h.assert(!/secrets\//.test(s), f + ' mentions secrets/');
      h.assert(!/\.key\.json/.test(s), f + ' mentions a .key.json file');
    });
  },
  'the build skips secrets/ and the deploy excludes key files': async ({ h }) => {
    h.assert(/const SKIP = \[[^\]]*'secrets'/.test(read('scripts/build.js')), 'scripts/build.js SKIP lists secrets');
    const d = read('scripts/deploy.sh');
    h.assert(/--exclude "secrets\/\*"/.test(d) && /--exclude "\*\.key\.json"/.test(d), 'deploy.sh excludes secrets/ and *.key.json');
  },
  'secrets/ is ignored by git': async ({ h }) => {
    h.assert(/^\/secrets\/\s*$/m.test(read('.gitignore')), '.gitignore lists /secrets/');
  }
};
