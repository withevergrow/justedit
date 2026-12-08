'use strict';

const fs = require('fs');
const path = require('path');
const { gunzipSync } = require('zlib');
const root = path.join(__dirname, '..');
const icons = 'assets/data/withicons';

function readJson(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}

function requireFile(file) {
  if (!fs.statSync(path.join(root, file)).size) throw new Error('Empty deployment asset: ' + file);
}

const index = readJson(icons + '/index.json');
if (!index.count || new Set(index.names).size !== index.count || !index.styles.length) {
  throw new Error('Incomplete Withicons index');
}
for (const { id } of index.styles) {
  const pack = readJson(icons + '/' + id + '.json');
  for (const name of index.names) {
    if (!pack.icons[name]) throw new Error('Missing Withicons entry: ' + id + '/' + name);
  }
}
for (const name of [...index.names, 'popular']) {
  const pack = readJson(icons + '/across/' + name + '.json.gz');
  const names = name === 'popular' ? Object.keys(pack.icons) : [name];
  if (!names.length) throw new Error('Empty Withicons pack: ' + name);
  for (const icon of names) {
    for (const { id } of index.styles) {
      if (!pack.icons[icon]?.[id]) throw new Error('Missing Withicons variant: ' + icon + '/' + id);
    }
  }
}
for (const file of ['palettes.json', 'previews.json']) readJson(icons + '/' + file);
requireFile('assets/vendor/licenses/withicons-LICENSE.txt');

const media = readJson('assets/photos/tools/media.json');
for (const file of media.files) {
  const folder = /\.(webm|mp4)$/i.test(file) ? 'media' : 'photos';
  requireFile('assets/' + folder + '/tools/' + file);
}
console.log('Verified ' + index.count + ' Withicons names, ' + index.styles.length + ' styles and ' +
  media.files.length + ' tool media entries.');
