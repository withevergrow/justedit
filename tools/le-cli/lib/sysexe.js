'use strict';
/* Programs this tool starts, by full path. On Windows a bare name ("cmd", "git") is looked up in the current folder
   before PATH, and the current folder is often someone else's project: a cmd.exe in it would run. Other systems only use PATH. */
const fs = require('fs');
const path = require('path');
const WIN = process.platform === 'win32';

/* A Windows program in System32: systemExe('cmd'), systemExe('icacls'). */
function systemExe(name) {
  const root = process.env.SystemRoot || process.env.windir || '';
  return path.win32.join(/^[a-z]:[\\/]/i.test(root) ? root : 'C:\\Windows', 'System32', name + '.exe');
}
/* Another program: the first match in the absolute folders of PATH, never the current folder. Throws ENOENT if there is none. */
function pathExe(name) {
  if (!WIN) return name;
  const here = path.resolve(process.cwd()).toLowerCase();
  for (const raw of String(process.env.PATH || '').split(path.delimiter)) {
    const dir = raw.replace(/^"|"$/g, '');
    if (!/^([a-z]:[\\/]|\\\\)/i.test(dir) || path.resolve(dir).toLowerCase() === here) continue;
    const f = path.join(dir, name + '.exe');
    try { if (fs.statSync(f).isFile()) return f; } catch (e) { /* not here */ }
  }
  throw Object.assign(new Error(name + ' was not found on PATH.'), { code: 'ENOENT' });
}
/* Opens an address in the person's browser. → false when it could not be started. */
function openUrl(url) {
  const cmd = process.platform === 'darwin' ? ['open', [url]] : WIN ? [systemExe('cmd'), ['/c', 'start', '""', url.replace(/&/g, '^&')]] : ['xdg-open', [url]];
  try { const c = require('child_process').spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }); c.on('error', () => {}); c.unref(); return true; } catch (e) { return false; }
}

module.exports = { systemExe, pathExe, openUrl };
