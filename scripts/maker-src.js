/* The source hash of a maker's card picture (scripts/maker-thumbs.js writes it, tests/makers.test.js checks it): sha1 of
   the maker's own file and the helper files it reads (LE.makers.deps(id)), line endings made plain, so the same code gives
   the same hash on every machine. A change to any of them means the ready-made picture may no longer match the maker. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function makerSrcHash(root, id, deps) {
  const h = crypto.createHash('sha1');
  [id].concat(deps || []).forEach((f) => {
    h.update(f + '\n');
    h.update(fs.readFileSync(path.join(root, 'assets/js/makers', f + '.js'), 'utf8').replace(/\r\n?/g, '\n'));
  });
  return h.digest('hex').slice(0, 8);
}

module.exports = { makerSrcHash };
