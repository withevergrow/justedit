/* Shape posters: eight designs that pair cut-out people with shapes from the shape engine (LE.shapes). They are written in
   scripts/gen-media/shape-posters.js, which also renders their landing-page previews; this file adds them to the gallery. */
'use strict';
require('../gen-media/shape-posters').register(require('./lib'));
