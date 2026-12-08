#!/usr/bin/env node
'use strict';
/* Builds dist/agent-downloads/ for https://agents.justedit.io/downloads/ (scripts/deploy.sh --target agents):
     justedit-cli.tgz      npm pack of tools/le-cli (its prepack copies the app files in, postpack removes them)
     agent-kit.zip   agent-kit/ (instruction files, MCP configs), fixed dates so the bytes only change with the content
     mcp.json        the MCP config for `npx -y @withevergrow/justedit mcp`
     SHA256SUMS      one line per file
   Run from the repo root: node scripts/build-agent-downloads.js  (also run by node scripts/build.js --agent-downloads).
   dist/ is not committed. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'agent-downloads');
const KIT = path.join(ROOT, 'agent-kit');
const CLI = path.join(ROOT, 'tools', 'le-cli');

function walk(dir, base) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const abs = path.join(dir, e.name), rel = (base ? base + '/' : '') + e.name;
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) out.push(...walk(abs, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}
function kitZip() {
  const { zip } = require('./build-it-kit.js');
  return zip(walk(KIT, '').map((rel) => ({ name: 'agent-kit/' + rel, data: fs.readFileSync(path.join(KIT, rel)) })));
}
function mcpJson() {
  const pkg = require('../tools/le-cli/package.json');
  return JSON.stringify({ mcpServers: { justedit: { type: 'stdio', command: 'npx', args: ['-y', pkg.name, 'mcp'] } } }, null, 2) + '\n';
}
function cliTgz() {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'le-pack-'));
  try {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const out = execFileSync(npm, ['pack', '--json', '--pack-destination', tmp], { cwd: CLI, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'inherit'] });
    /* npm's own list of what is in the package (no tar needed, works the same on Windows). Fails closed. */
    const info = JSON.parse(out.slice(out.indexOf('[')))[0];
    if (!info || !Array.isArray(info.files) || !info.files.length) throw new Error('justedit-cli.tgz refused: npm pack gave no file list to check');
    assertClean(info.files.map((f) => 'package/' + f.path.replace(/\\/g, '/')));
    const file = path.join(tmp, path.basename(info.filename));
    return fs.readFileSync(file);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
/* Refuses a package that holds secrets, local scratch or build output (it would be published to the agents site). */
const FORBIDDEN = /^package\/site\/(.*\/)?(secrets|dist|\.[^/]+)(\/|$)|\.key(\.json)?$|\.pem$/i;
function assertClean(names) {
  const bad = names.filter((n) => FORBIDDEN.test(n));
  if (bad.length) throw new Error('justedit-cli.tgz refused: forbidden files in the package: ' + bad.slice(0, 5).join(', '));
  return true;
}
/* opts.out: another folder (the tests use a temporary one, so they never touch what a release uploads). */
function build(opts = {}) {
  const dir = opts.out || OUT;
  fs.mkdirSync(dir, { recursive: true });
  const files = { 'agent-kit.zip': kitZip(), 'mcp.json': Buffer.from(mcpJson()) };
  if (!opts.skipPack) files['justedit-cli.tgz'] = cliTgz();
  const sums = [];
  for (const [name, buf] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), buf);
    sums.push(crypto.createHash('sha256').update(buf).digest('hex') + '  ' + name);
  }
  fs.writeFileSync(path.join(dir, 'SHA256SUMS'), sums.join('\n') + '\n');
  return { dir, files: Object.keys(files).concat('SHA256SUMS') };
}
module.exports = { build, OUT, mcpJson, assertClean, FORBIDDEN };
if (require.main === module) {
  const r = build({ skipPack: process.argv.includes('--no-pack') });
  console.log('Agent downloads: ' + r.files.join(', ') + ' in ' + path.relative(ROOT, r.dir));
}
