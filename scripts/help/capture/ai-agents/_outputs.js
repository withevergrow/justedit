/* Real output of the justedit command, copied as printed (node tools/le-cli/bin/justedit.js ..., shortened to
   "justedit" here). The "Tip: this took N s because it started a browser" line is left out of every block. */
'use strict';
module.exports = {
  newApply:
`$ justedit new poster.jedesign.json --preset instagram-portrait
Created poster.jedesign.json (rev 98d96aa07fe49251)

$ justedit apply poster.jedesign.json '[ ...3 operations... ]'
3 operations applied, written (rev ee9cbee890c58b4f, 711 ms)

$ justedit show poster.jedesign.json
"poster"  rev ee9cbee890c58b4f  (agent)
page 0 "page-1"  1080×1350  background #14213D  2 layers
  title              text   76,120 929×260  "Bake sale" Anton 200px
  hero               image  90,460 900×640  empty slot`,
  checkClean:
`$ justedit check poster.jedesign.json
No problems in poster.jedesign.json

$ justedit render poster.jedesign.json -o poster.png
Wrote poster.png (1080×1350)`,
  checkBad:
`$ justedit check bad.jedesign.json
2 problems in bad.jedesign.json
  overflow       [date] Text “date” needs 540 px but its box is 60 px tall. Make the box taller ("h": "auto" fits it to the text), the text smaller, or use "fit": "shrink".  (/pages/0/layers/2)
  low-contrast   [date] Text “date” has low contrast against what is behind it (1.4:1; aim for 3:1).  (/pages/0/layers/2)

$ echo $?
1`,
  brand:
`$ justedit brand show brand.jebrand.json
Brand: Harbour Bakery
Colours: primary #14213D (Harbour navy), accent #E0B354 (Crust), background #FFF8EC (Flour), surface #FFFFFF, text #17131F (Ink)
Fonts: heading Anton 400, body Inter 400
Logos: main assets/harbour-logo.png, clear space 0.25, at least 120 px wide
Spacing: unit 8 px, margin 64 px, gap 24 px, radius 16 px
Tone: warm, plain, local
Do: Lead with the product or the date, one idea per page. | Keep headlines to six words or fewer.
Don’t: Do not put text over the busiest part of a photo. | Do not stretch or recolour the logo.`,
  brandCheck:
`$ justedit check bad.jedesign.json --brand brand.jebrand.json
4 problems in bad.jedesign.json
  overflow       [date] Text “date” needs 540 px but its box is 60 px tall. Make the box taller ("h": "auto" fits it to the text), the text smaller, or use "fit": "shrink".  (/pages/0/layers/2)
  low-contrast   [date] Text “date” has low contrast against what is behind it (1.4:1; aim for 3:1).  (/pages/0/layers/2)
  brand-color    [date] Text “date” uses #2A3A60, which is not a brand colour. The nearest is "primary" (#14213D).  (/pages/0/layers/2/color)
  brand-contrast [date] Text “date” is hard to read on the brand colour "primary" (#14213D) (1.4:1; aim for 3:1). The brand colour "surface" (#FFFFFF) gives 16:1.  (/pages/0/layers/2)
  (brand: Harbour Bakery)`,
  build:
`$ justedit build bake-sale.design.js -o out/
Wrote bake-sale.jedesign.json
Wrote out\\bake-sale-0.png (1080×1350)
Wrote out\\bake-sale-1.png (1080×1350)

$ justedit check bake-sale.jedesign.json --brand brand.jebrand.json
No problems in bake-sale.jedesign.json
  (brand: Harbour Bakery)`,
  diff:
`$ justedit diff poster.jedesign.json bad.jedesign.json
+ layer date (text) on page page-1`,
  doctor:
`$ justedit doctor
justedit 0.1.0 · Node v24.14.1 · win32 x64
ok    Node 20 or later
      v24.14.1
ok    Browser found
      Google Chrome at C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe (installed)
ok    App files
ok    Browser starts headless (pipe transport)
      Chrome/158.0.8127.38 in 1016 ms
ok    Editor loads
      adapter: agent, LEAgent protocol 1 in 1690 ms
ok    Renders hello-world
      540×540 PNG, 15309 bytes in 1951 ms
ok    Network sealed (outside requests refused)
      a test request to example.com was refused
All good.`,
  catalogSizes:
`$ justedit catalog sizes
instagram-post               1080×1080  Social
instagram-portrait           1080×1350  Social
story-reel                   1080×1920  Social
youtube-thumbnail            1280×720  Social
facebook-post                1200×630  Social
facebook-cover               1640×624  Social
linkedin-post                1200×1200  Social
linkedin-banner              1584×396  Social
x-post                       1600×900  Social
x-header                     1500×500  Social
pinterest-pin                1000×1500  Social
a4-poster                    2480×3508  Print`
};
