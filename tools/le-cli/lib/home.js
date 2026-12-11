'use strict';
/* The folder for models, app files and run files: ~/.justedit. A computer that only has the older ~/.localeditor keeps
   using it: the models are large, and a server that is running has its run file there. A new install gets ~/.justedit. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
function home() {
  const now = path.join(os.homedir(), '.justedit'), old = path.join(os.homedir(), '.localeditor');
  return !isDir(now) && isDir(old) ? old : now;
}
/* Why a folder carries the old name, for the commands that print it; '' for any other folder. */
function oldNote(...dirs) {
  const old = path.join(os.homedir(), '.localeditor');
  if (!dirs.some((d) => d && (path.resolve(d) + path.sep).startsWith(old + path.sep)) || home() !== old) return '';
  return '~/.localeditor is the folder of an earlier version of JustEdit; it is kept so downloaded files stay in use. A new install uses ~/.justedit.';
}
module.exports = { home, oldNote };
