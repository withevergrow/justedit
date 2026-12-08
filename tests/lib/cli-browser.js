'use strict';
/* The browser the command-line tests hand to `justedit` (LE_BROWSER). Playwright drives its own headless shell,
   but the CLI starts a full Chromium itself; on some machines Playwright's full chrome.exe cannot be started at all
   (Windows answers "spawn UNKNOWN": a broken side-by-side install). So each candidate is started once, headless, and
   the first that really runs is used:
   LE_TEST_BROWSER → Playwright's Chromium → Playwright's headless shell (same version) → an installed Chrome / Edge.
   The answer is cached per candidate list for the test run (a file in the temp folder), so the probe costs one start. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

let picked = null;

function headlessShellOf(full) {
  /* …/ms-playwright/chromium-1255/chrome-win64/chrome.exe → …/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe */
  const m = /^(.*[\\/])chromium-(\d+)[\\/]chrome-([a-z0-9-]+)[\\/]/i.exec(full || '');
  if (!m) return null;
  const exe = process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell';
  return path.join(m[1] + 'chromium_headless_shell-' + m[2], 'chrome-headless-shell-' + m[3], exe);
}

function candidates() {
  const out = [];
  if (process.env.LE_TEST_BROWSER) out.push(process.env.LE_TEST_BROWSER);
  let pw = null;
  try { pw = require('playwright').chromium.executablePath(); } catch (e) { /* no Playwright */ }
  if (pw) { out.push(pw); const hs = headlessShellOf(pw); if (hs) out.push(hs); }
  try {
    const BF = require(path.join(__dirname, '..', '..', 'tools', 'le-cli', 'lib', 'browser-find.js'));
    BF.standardCandidates().forEach((c) => out.push(c.path));
  } catch (e) { /* no finder */ }
  return out.filter((p, i) => p && out.indexOf(p) === i && fs.existsSync(p));
}

/* Starts the browser headless on about:blank and waits for it to exit. True when it ran. */
function starts(exe) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'le-test-probe-'));
  try {
    const r = spawnSync(exe, ['--headless=new', '--no-first-run', '--disable-gpu', '--user-data-dir=' + profile, '--dump-dom', 'about:blank'], { timeout: 45000, windowsHide: true, encoding: 'utf8' });
    return !r.error && r.status === 0 && /<html/i.test(r.stdout || '');
  } catch (e) { return false; } finally {
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* the browser may still hold it */ }
  }
}

function browserPath() {
  if (picked) return picked;
  const list = candidates();
  const cacheFile = path.join(os.tmpdir(), 'le-test-browser.json');
  const key = list.map((p) => { try { return p + '@' + fs.statSync(p).mtimeMs; } catch (e) { return p; } }).join('|');
  try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); if (c.key === key && c.path && fs.existsSync(c.path)) return (picked = c.path); } catch (e) { /* no cache yet */ }
  for (const p of list) {
    if (starts(p)) {
      picked = p;
      try { fs.writeFileSync(cacheFile, JSON.stringify({ key, path: p })); } catch (e) { /* read-only temp */ }
      return p;
    }
  }
  /* Nothing started: hand over the first one so the test reports the real error. */
  picked = list[0] || null;
  return picked;
}

module.exports = { browserPath, headlessShellOf };
