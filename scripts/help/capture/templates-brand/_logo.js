/* A plainly invented logo (Maple Street Bakery) written to a temp file for the brand kit captures. */
'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path');
module.exports = function logoFile() {
  const f = path.join(os.tmpdir(), 'maple-street-bakery-logo.svg');
  fs.writeFileSync(f, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="120" r="112" fill="#B23A48"/><circle cx="120" cy="120" r="96" fill="none" stroke="#F3EDE2" stroke-width="4"/><path d="M120 52l18 40 44 6-32 30 8 44-38-22-38 22 8-44-32-30 44-6z" fill="#F3EDE2"/><text x="120" y="204" font-family="Georgia,serif" font-size="22" text-anchor="middle" fill="#F3EDE2">MAPLE STREET</text></svg>');
  return f;
};
