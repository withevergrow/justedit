#!/usr/bin/env node
/* Writes docs/launch/README-media.md: every launch file with its size, pixel size and intended use.
     node scripts/gen-media/launch/write-readme.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(ROOT, 'docs', 'launch');

const kb = (f) => { const b = fs.statSync(f).size; return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.round(b / 1024) + ' KB'; };
function probe(f) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f]);
  try { const j = JSON.parse(r.stdout.toString()); const s = j.streams[0]; const d = parseFloat(j.format.duration); return s.width + '×' + s.height + (d > 0.2 ? ', ' + d.toFixed(1) + ' s' : ''); } catch (e) { return ''; }
}
const row = (rel, use) => {
  const f = path.join(OUT, rel);
  if (!fs.existsSync(f)) return null;
  return '| `' + rel + '` | ' + probe(f) + ' | ' + kb(f) + ' | ' + use + ' |';
};
const table = (rows) => '| File | Size | Weight | Use |\n| --- | --- | --- | --- |\n' + rows.filter(Boolean).join('\n') + '\n';

const gifs = [
  ['hero-tour', 'Homepage tour: hero, template showcase, job cards, footer pet. README top.'],
  ['studio', 'Studio: pick a template, change the words and the photo, download.'],
  ['pdf', 'PDF Studio: merge two PDFs, draw a signature and place it.'],
  ['bgremove', 'Background removal in one tap, then a colour behind the cut-out.'],
  ['pets', 'The footer pets: the cat watches the pointer and hops when tapped, then Biscuit and Mochi come in and do the same.'],
  ['compress', 'Image compressor tool page: drop photos, pick Balanced, drag the compare slider, see the saved size.'],
  ['split-pdf', 'Split PDF tool page: drop a PDF, pick Every page, split it into three files.'],
];
const gifRows = [];
gifs.forEach(([n, u]) => { gifRows.push(row('gif/' + n + '.gif', u + ' **Use in the README.**')); gifRows.push(row('gif/' + n + '.mp4', 'Same clip, H.264. For a `<video>` tag or release notes.')); gifRows.push(row('gif/' + n + '.webm', 'Same clip, VP9, smaller. For the site.')); gifRows.push(row('gif/' + n + '.jpg', 'Poster frame for the clip.')); });

const md = `# Launch media

Made for the GitHub README and the Product Hunt launch. Everything here was shot from the real app (no mock-ups) by
\`scripts/gen-media/launch/\`. Regenerate with the commands at the end of this file. Sizes below were measured when this file was written.

## Social previews

${table([
  row('../../assets/icons/og.jpg', 'Default Open Graph / Twitter card for every page that has no card of its own. Under 300 KB. Lives in \`assets/icons/\`, listed here for completeness.'),
  row('github-social.png', 'GitHub repository social preview (Settings, Social preview). 1280×640.'),
])}
## README GIFs (960 px wide)

GIFs loop. Each is under 4 MB. The MP4 and WebM beside each GIF are the same clip.

${table(gifRows)}
## Product Hunt

${table([
  row('ph/ph-thumb.gif', 'Thumbnail, animated: the studio cat follows the pointer, logo badge on top. Under 3 MB, as Product Hunt allows.'),
  row('ph/ph-thumb.jpg', 'Still version of the thumbnail, for places that do not play GIFs.'),
  row('ph/gallery-1-hero.jpg', 'Gallery 1: the homepage and the studio.'),
  row('ph/gallery-2-studio.jpg', 'Gallery 2: pick a template, change the words and photo; background removal.'),
  row('ph/gallery-3-pdf.jpg', 'Gallery 3: sign and merge PDFs.'),
  row('ph/gallery-4-privacy.jpg', 'Gallery 4: "Nothing leaves your device", with the live privacy counter.'),
  row('ph/gallery-5-tools.jpg', 'Gallery 5: five finished tool pages in five themes (image compressor, split PDF, JSON formatter, word counter, password generator).'),
  row('ph/gallery-6-themes.jpg', 'Gallery 6: the same tool page (password generator) in all eight themes, each labelled.'),
  row('ph/product-video.mp4', 'Product video: title, homepage, studio, background removal, PDF, privacy, pets, end card. 1080p, no audio, captions burned in.'),
])}
## Regenerating

Needs a static server on port 8790 serving the repo root (\`python3 -m http.server 8790 --bind 127.0.0.1\`), Playwright and ffmpeg.

\`\`\`
node scripts/gen-media/launch/record-gifs.js [name ...]     # GIF + MP4 + WebM + poster -> docs/launch/gif/ (and ph-thumb -> docs/launch/ph/)
node scripts/gen-media/launch/shots.js                      # real-app screenshots used by the stills -> .benchtmp/launch/shots/
node scripts/gen-media/launch/shots-tools.js                # tool-page and per-theme screenshots (galleries 5 and 6)
node scripts/gen-media/launch/render-stills.js              # og.png, github-social.png, gallery images
node scripts/gen-media/launch/render-stills.js badge video-intro video-outro && node scripts/gen-media/launch/build-video.js
node scripts/gen-media/launch/write-readme.js               # this file
\`\`\`

The screenshots are of the app as it is today. After the pages change, run \`shots.js\` and \`render-stills.js\` again, and \`record-gifs.js\` for the clips that show the changed page.
`;
fs.writeFileSync(path.join(OUT, 'README-media.md'), md);
console.log('wrote docs/launch/README-media.md');
