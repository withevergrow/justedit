# Host JustEdit on your intranet

JustEdit is a folder of static files: HTML, CSS, JavaScript, WebAssembly, fonts, images and model files. There is no
database, no server code and nothing to configure at run time. Any web server that can send files over HTTPS can host it.

## 1. Get the files

Use a release of the repository (or a copy of the published site). Leave out the folders that are not part of the
app: `scripts/`, `tests/`, `docs/`, `infra/`, `secrets/` (never copy this one), `.git`, `node_modules`.
Run `node scripts/build.js` once before copying so `sw.js` (the offline worker) and the manifests are current.

Optional large files that are not in the repository (the app says "Not available on this copy" without them):
`node scripts/fetch-models.js pro` (background remover models), `node scripts/fetch-models.js upscale`,
`node scripts/fetch-fonts.js --cjk` (Chinese, Japanese and Korean fonts).

## 2. Serve it

- **HTTPS is required.** The offline worker, installing the app and the camera need a secure context (HTTPS, or
  `localhost` for testing).
- **Folder addresses:** `/studio/` must serve `/studio/index.html`; `/studio` should redirect to `/studio/` (keep the
  query string). `servers/viewer-request.js` is the function the public site uses for this.
- **Serve it at the root of a host** (for example `https://justedit.intranet.example/`). The offline worker's scope
  and the app ids are `/`, `/studio/` and `/pdf-studio/`.
- **Errors:** answer missing files with `404.html` and status 404.

## 3. Content types

Most servers get these right; check the ones marked.

| Extension | Content-Type |
|---|---|
| `.html` | `text/html; charset=utf-8` |
| `.js`, `.mjs` (check `.mjs`) | `text/javascript` |
| `.css` | `text/css` |
| `.json` | `application/json` |
| `.webmanifest` (check) | `application/manifest+json` |
| `.wasm` (check) | `application/wasm` (needed for streaming compile) |
| `.onnx` (check) | `application/octet-stream` |
| `.woff2` | `font/woff2` |
| `.webp`, `.svg`, `.png`, `.jpg` | `image/webp`, `image/svg+xml`, `image/png`, `image/jpeg` |
| `.pdf` | `application/pdf` |
| `.zip` | `application/zip` |

## 4. Caching

| Files | Cache-Control |
|---|---|
| Pages (`*.html`), `sw.js`, `manifest*.webmanifest` | `no-cache` |
| `assets/js/*`, `assets/css/*` | `max-age=600, must-revalidate` |
| `assets/data/**/*.json` | `max-age=86400, stale-while-revalidate=604800` |
| `assets/vendor/*`, `assets/icons/*` | `max-age=2592000` |
| `assets/fonts/*`, `assets/photos/*`, `assets/img/*`, `assets/models/*`, `*.wasm`, `*.onnx` | `max-age=31536000, immutable` |

## 5. Headers

Send the headers in `2-security-headers.md` (the public site's policy is `response-headers-policy.json`, an Amazon
CloudFront response headers policy). Do not set `Cross-Origin-Embedder-Policy: require-corp`: it breaks stock photo
thumbnails. `/embed/` (the read-only design viewer) is meant to be framed; if you use it, serve it without
`X-Frame-Options` and with a `frame-ancestors` list of your sites.

To switch stock photo search off on your copy, remove `https:` and the provider hosts from `connect-src` and
`img-src`. Model downloads then come from your own copy of `assets/models/` (fill it with `scripts/fetch-models.js`).

## 6. Examples

`servers/nginx.conf`, `servers/apache.htaccess` and `servers/web.config` (IIS) are starting points with the types,
caching and headers above. Test them with your own server before rolling out.

## 7. Check it

Open your address in Chrome or Edge, open the developer tools, Application > Service workers: the worker is
activated. Network: requests go only to your host. Then switch the connection off and reload: the studios still open.
