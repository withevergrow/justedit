'use strict';
/* The folder for models, app files and run files: ~/.justedit. A computer that only has the older ~/.localeditor keeps
   using it: the models are large, and a server that is running has its run file there. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
function home() {
  const now = path.join(os.homedir(), '.justedit'), old = path.join(os.homedir(), '.localeditor');
  return !isDir(now) && isDir(old) ? old : now;
}
module.exports = { home };
