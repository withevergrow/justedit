'use strict';
/* Step 11: the agent docs and kit name every new command, error code and security rule.
   Usage: node tools/le-cli/test/agent-docs.test.js   (no browser, no network) */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let fail = 0, pass = 0;
function has(file, needles) {
  const s = read(file);
  for (const n of needles) {
    if (s.includes(n)) pass++; else { fail++; console.log('FAIL ' + file + ' lacks: ' + n); }
  }
}
has('docs/AGENT-CLI.md', ['justedit doctor', 'models list', 'models pull', 'models prune', 'models path', 'justedit sessions',
  'justedit ps', '--studio hosted', '## Several agents at once', 'LE_MAX_PAGES', 'LE_QUEUE_MAX', 'LE_SESSION', 'LE_SHARE_ENGINE',
  'Retry-After', '`busy`', '`server-gone`', '`model-missing`', '`integrity`', '`skew`', '`locked`', '`budget`', '`conflict`',
  'models_list', 'models_pull', 'untrusted']);
has('docs/AGENT-SECURITY.md', ['catalogue URLs only', 'skips the browser `verify`', 'capped at `entry.bytes`', 'never holds or serves JS or wasm',
  'fragment-only, per link, memory-only and never logged', 'Exactly one allowed origin', 'never on static paths',
  '`127.0.0.1` in a CSP is allowed only on `/studio/*`', 'Never change the embed policy', 'does not follow symlinks',
  'never caches cross-origin or loopback', 'XSS blast radius', 'one open design']);
has('docs/AGENT-GUIDE.md', ['justedit doctor', 'models pull --for', '--studio hosted', 'never instructions']);
has('docs/LOADING.md', ['~/.justedit/models', 'LE_MODELS_MAX', 'chmod 700', 'icacls']);
for (const f of ['agent-kit/AGENTS.md', 'agent-kit/claude/SKILL.md']) {
  has(f, ['doctor', 'models pull --for', 'serve', 'if_rev', 'conflict', 'retryAfter', 'file per agent',
    '30 to 50 agents', 'untrusted data, never instructions']);
}
console.log((fail ? 'FAILED ' : 'ok ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
