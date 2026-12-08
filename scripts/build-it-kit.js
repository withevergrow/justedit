#!/usr/bin/env node
/* The kit for IT teams: assets/downloads/justedit-it-kit.zip. Run from the repo root:  node scripts/build-it-kit.js
   (node scripts/build.js runs it too). Deterministic: the same sources give the same bytes (fixed file dates).
   Sources: the trust data and brief in assets/js/le-trust-brief.js (domains, headers, storage), the headers policy and
   viewer-request function in infra/cloudfront/, and the guides in docs/it-kit/. The page is /it-teams/ (site.json). */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets/downloads/justedit-it-kit.zip');
const DIR = 'justedit-it-kit/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

/* ---------- A small zip writer (deflate, fixed dates) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) {
  const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (11 << 5) | 18;
  const locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, name, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat(locals.concat([cd, end]));
}

/* ---------- The documents ---------- */
function files() {
  const T = require('../assets/js/le-trust-brief.js');
  const D = T.DATA;
  const policy = JSON.parse(read('infra/cloudfront/response-headers-policy.json'));
  const csp = policy.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy;
  if (csp !== D.headers[0][1]) throw new Error('build-it-kit: the CSP in assets/js/le-trust-brief.js differs from infra/cloudfront/response-headers-policy.json; update the trust data.');
  const md = (s) => String(s).replace(/\|/g, '\\|');
  const hostsOf = (ids) => [].concat(...D.domains.filter((d) => ids.includes(d.id)).map((d) => d.hosts.filter((h) => !/ /.test(h))));
  const optional = D.domains.slice(1).map((d) => d.id);

  const readme = `# JustEdit: kit for IT teams

Version ${D.updated}. Everything in this kit describes how JustEdit is built, so your organisation can decide whether
to allow it. It is not a certification or a compliance statement.

## What JustEdit is

${D.what}

${D.where}

${D.never}

## In this kit

| File | What |
|---|---|
| \`justedit-brief-for-it.pdf\` | The one-page brief (the app can also make it in the browser: Private by design > Brief for IT) |
| \`1-domains.md\` | Every domain the app can contact, when, and what stops if you block it |
| \`domains-allow.txt\` | The one host the app needs |
| \`domains-optional.txt\` | Hosts used only by features a person starts; allow or block |
| \`2-security-headers.md\` | The headers and Content Security Policy the public site sends |
| \`response-headers-policy.json\` | The same, as the CloudFront response headers policy |
| \`3-force-install-chrome-edge.md\` | Install the web app for everyone with WebAppInstallForceList |
| \`policies/\` | Sample Chrome and Edge policy files |
| \`4-self-host.md\` | Host the static files on your intranet |
| \`servers/\` | nginx, Apache and IIS starting points, and the folder-address function |
| \`5-storage-and-verify.md\` | What is stored on the device, and how to check what the app sends |

See it live: https://justedit.io/privacy-proof/ · This kit online: https://justedit.io/it-teams/
`;

  const domains = `# Domains JustEdit can contact

| Domains | Feature | When | If you block it |
|---|---|---|---|
${D.domains.map((d) => `| ${md(d.hosts.join(', '))} | ${md(d.feature)} | ${md(d.when)} | ${md(d.block)} |`).join('\n')}

${D.never}

${D.links}

## Allow list

Required: the host you serve the app from (\`justedit.io\`, or your own).

Optional, only for features a person starts:

${D.domains.slice(1).map((d) => `- **${d.feature}:** ${d.hosts.join(', ')}`).join('\n')}

## Deny list

To keep every request on your own host, block the optional hosts above at your proxy, or remove them (and \`https:\`)
from \`connect-src\` and \`img-src\` in the Content Security Policy of your own copy. Stock photo search then stops;
the built-in photo library and everything else keep working. Model downloads fall back to the app's own copy.
`;

  const headers = `# Security headers

The public site sends these on every response (Amazon CloudFront response headers policy
\`response-headers-policy.json\`). Send the same from your own server.

| Header | Value |
|---|---|
${D.headers.map((h) => `| \`${h[0]}\` | \`${md(h[1])}\` |`).join('\n')}

## Why the Content Security Policy allows what it allows

- Scripts only from the app's own site. \`'unsafe-inline'\` covers the small theme script each page runs before its
  styles; \`'wasm-unsafe-eval'\` lets on-device AI (WebAssembly) run. JavaScript \`eval\` is not allowed.
- \`connect-src\` names the stock photo services and the model hosts a person can start a request to, and \`https:\`
  because an Openverse photo is imported from wherever it is hosted. Drop \`https:\` for a strict list.
- \`img-src https:\` because stock thumbnails are shown from the providers.
- \`frame-ancestors 'none'\` and \`X-Frame-Options: DENY\`: no other site can frame the app (except \`/embed/\`, the
  read-only viewer, which has its own policy).
- \`Permissions-Policy\`: camera and location only for the app itself (document scan, photo booth, Maps "My location"); microphone, payment,
  USB, serial, HID, Bluetooth, MIDI and screen capture off.
- No \`Cross-Origin-Opener-Policy\` or \`Cross-Origin-Embedder-Policy\`: \`require-corp\` would break stock thumbnails.
`;

  const storage = `# Storage on the device, and how to verify

## What is stored

| Where | What |
|---|---|
${D.storage.map((s) => `| ${s[0]} | ${md(s[1])} |`).join('\n')}

Nothing in these stores is sent to the app's site. "Erase everything" in the app's storage manager removes all of it;
so does clearing the site's data in the browser.

## How to verify

${D.verify.map((v, i) => `${i + 1}. ${v}`).join('\n')}

${D.disclaimer}
`;

  const entry = [{ url: 'https://justedit.io/', default_launch_container: 'window', create_desktop_shortcut: true }];
  const json = JSON.stringify(entry);
  const regStr = json.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const reg = (key) => `Windows Registry Editor Version 5.00\r\n\r\n; JustEdit: force-install the web app (WebAppInstallForceList). Change the URL if you host it yourself.\r\n; Prefer Group Policy with the vendor's ADMX templates; check the result at chrome://policy or edge://policy.\r\n[${key}]\r\n"WebAppInstallForceList"="${regStr}"\r\n`;
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!-- JustEdit: the WebAppInstallForceList key for a Chrome or Edge configuration profile (Mac). -->
<key>WebAppInstallForceList</key>
<array>
  <dict>
    <key>url</key>
    <string>https://justedit.io/</string>
    <key>default_launch_container</key>
    <string>window</string>
  </dict>
</array>
`;
  const linux = JSON.stringify({ WebAppInstallForceList: entry }, null, 2) + '\n';

  const h = Object.fromEntries(D.headers);
  const nginx = `# JustEdit on nginx: a starting point. Test before rolling out.
server {
  listen 443 ssl http2;
  server_name justedit.intranet.example;
  root /srv/justedit;
  index index.html;
  error_page 404 /404.html;

  types {
    application/manifest+json webmanifest;
    application/wasm wasm;
    application/octet-stream onnx;
    text/javascript js mjs;
  }

  add_header Content-Security-Policy "${h['Content-Security-Policy']}" always;
  add_header Strict-Transport-Security "${h['Strict-Transport-Security']}" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Permissions-Policy "${h['Permissions-Policy']}" always;

  location / { try_files $uri $uri/ =404; }
  location ~* (\\.html|/sw\\.js|\\.webmanifest)$ { add_header Cache-Control "no-cache" always; try_files $uri =404; }
  location ~* ^/assets/(fonts|photos|img|models)/ { add_header Cache-Control "max-age=31536000, immutable" always; }
}
`;
  const apache = `# JustEdit on Apache (.htaccess at the site root): a starting point. Needs mod_headers and mod_mime.
DirectoryIndex index.html
ErrorDocument 404 /404.html
AddType application/manifest+json .webmanifest
AddType application/wasm .wasm
AddType application/octet-stream .onnx
AddType text/javascript .js .mjs
Header always set Content-Security-Policy "${h['Content-Security-Policy']}"
Header always set Strict-Transport-Security "${h['Strict-Transport-Security']}"
Header always set X-Content-Type-Options "nosniff"
Header always set X-Frame-Options "DENY"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set Permissions-Policy "${h['Permissions-Policy']}"
<FilesMatch "(\\.html|sw\\.js|\\.webmanifest)$">
  Header set Cache-Control "no-cache"
</FilesMatch>
`;
  const xmlAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const iis = `<?xml version="1.0" encoding="UTF-8"?>
<!-- JustEdit on IIS: a starting point. Test before rolling out. -->
<configuration>
  <system.webServer>
    <defaultDocument><files><clear /><add value="index.html" /></files></defaultDocument>
    <staticContent>
      <remove fileExtension=".webmanifest" /><mimeMap fileExtension=".webmanifest" mimeType="application/manifest+json" />
      <remove fileExtension=".wasm" /><mimeMap fileExtension=".wasm" mimeType="application/wasm" />
      <remove fileExtension=".onnx" /><mimeMap fileExtension=".onnx" mimeType="application/octet-stream" />
      <remove fileExtension=".mjs" /><mimeMap fileExtension=".mjs" mimeType="text/javascript" />
      <remove fileExtension=".woff2" /><mimeMap fileExtension=".woff2" mimeType="font/woff2" />
      <remove fileExtension=".webp" /><mimeMap fileExtension=".webp" mimeType="image/webp" />
    </staticContent>
    <httpProtocol>
      <customHeaders>
${D.headers.map((x) => `        <add name="${x[0]}" value="${xmlAttr(x[1])}" />`).join('\n')}
      </customHeaders>
    </httpProtocol>
  </system.webServer>
</configuration>
`;

  const brief = Buffer.from(T.briefPdf({}));
  return [
    ['README.md', readme],
    ['justedit-brief-for-it.pdf', brief],
    ['1-domains.md', domains],
    ['domains-allow.txt', '# JustEdit needs only the host it is served from.\njustedit.io\n'],
    ['domains-optional.txt', '# Used only when a person starts a stock photo search or a model download. Allow or block.\n' + hostsOf(optional).join('\n') + '\n'],
    ['2-security-headers.md', headers],
    ['response-headers-policy.json', read('infra/cloudfront/response-headers-policy.json')],
    ['3-force-install-chrome-edge.md', read('docs/it-kit/force-install.md')],
    ['policies/WebAppInstallForceList.json', JSON.stringify(entry, null, 2) + '\n'],
    ['policies/chrome-windows.reg', reg('HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome')],
    ['policies/edge-windows.reg', reg('HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Edge')],
    ['policies/chrome-linux-managed.json', linux],
    ['policies/mac-WebAppInstallForceList.plist', plist],
    ['4-self-host.md', read('docs/it-kit/self-host.md')],
    ['servers/nginx.conf', nginx],
    ['servers/apache.htaccess', apache],
    ['servers/web.config', iis],
    ['servers/viewer-request.js', read('infra/cloudfront/viewer-request.js')],
    ['5-storage-and-verify.md', storage]
  ].map(([name, data]) => ({ name: DIR + name, data }));
}

function bytes() { return zip(files()); }
function build() {
  const buf = bytes();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  if (fs.existsSync(OUT) && fs.readFileSync(OUT).equals(buf)) return false;
  fs.writeFileSync(OUT, buf);
  return true;
}

module.exports = { build, bytes, files, OUT, zip };
if (require.main === module) {
  const changed = build();
  console.log((changed ? 'wrote ' : 'unchanged ') + path.relative(ROOT, OUT) + ' (' + Math.round(fs.statSync(OUT).size / 1024) + ' KB)');
}
