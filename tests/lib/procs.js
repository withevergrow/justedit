'use strict';
/* Processes whose command line contains a string (a throwaway browser profile path): pgrep on macOS and Linux, a CIM
   query on Windows. → list of process ids as strings. */
const { execFileSync } = require('child_process');

function procsMatching(needle) {
  try {
    if (process.platform === 'win32') {
      const q = String(needle).replace(/'/g, "''").replace(/[[\]*?]/g, '`$&');
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*" + q + "*' -and $_.Name -notmatch '^(powershell|pwsh)' } | ForEach-Object { $_.ProcessId }"],
      { encoding: 'utf8', windowsHide: true, timeout: 30000 });
      return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    }
    return execFileSync('pgrep', ['-f', needle]).toString().trim().split('\n').filter(Boolean);
  } catch (e) { return []; }
}
/* The environment that puts a child's temp files (and the engine's browser profile) into dir on every platform. */
function tempEnv(dir) { return process.platform === 'win32' ? { TMPDIR: dir, TEMP: dir, TMP: dir } : { TMPDIR: dir }; }

module.exports = { procsMatching, tempEnv };
