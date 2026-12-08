#!/usr/bin/env node
/* README GIFs (+ MP4 and WebM beside each): node scripts/gen-media/launch/record-gifs.js [name ...]
   Clips live in launch/clips/<name>.js; outputs go to docs/launch/gif/<name>.gif|mp4|webm|jpg. */
'use strict';
const path = require('path');
const L = require('./lib');
L.run(path.join(__dirname, 'clips'), null, process.argv.slice(2)).then((rows) => console.log('done', rows.length)).catch((e) => { console.error(e); process.exit(1); });
