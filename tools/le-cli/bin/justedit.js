#!/usr/bin/env node
'use strict';
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) {
  process.stderr.write('justedit needs Node 20 or later (this is ' + process.version + ').\n');
  process.exit(3);
}
/* `justedit … --json | head`: the reader closing the pipe early is not a failure. */
process.stdout.on('error', (e) => { if (e && e.code === 'EPIPE') process.exit(process.exitCode || 0); throw e; });
require('../lib/cli').main(process.argv.slice(2)).then((code) => {
  if (typeof code === 'number') process.exitCode = code;
  /* Long-running commands keep the process alive. Other commands wait for stdout to drain. */
  if (code !== null) process.stdout.write('', () => process.exit(process.exitCode || 0));
}, (e) => {
  process.stderr.write('Error: ' + (e && e.stack || e) + '\n');
  process.exit(3);
});
