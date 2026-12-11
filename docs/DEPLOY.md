# Deploying JustEdit (S3 + CloudFront)

Use a clean checkout of the release commit and a dedicated staging bucket and distribution for the first upload. Render and review the dry run before using `--apply`. Leave `--delete` off for the initial deployment. The optional broad sync performed by `--delete` can publish local files outside the regular upload passes.

JustEdit is a folder of static files. "Deploying" means copying that folder to an Amazon S3 bucket and letting Amazon CloudFront serve it over HTTPS at your domain. Nothing runs on a server.

## 1. What you need

- The repository on your computer, and Node.js 24 and Bash (`node --version`).
- The AWS CLI version 2 (`aws --version`). Install: <https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html>.
- An AWS CLI profile with permission to write to the target bucket and invalidate the target distribution. See section 7 for the deploy policy.
- Two names: the **bucket** (for example `justedit-site`) and the **distribution ID** (looks like `E2ABCDEF123456`; CloudFront console → Distributions).

## 2. Every deploy

From the repository root:

```bash
# 1. See what would happen. Dry run. The build may update generated local files.
scripts/deploy.sh --bucket justedit-site --distribution E2ABCDEF123456 --profile justedit

# 2. Do it.
scripts/deploy.sh --bucket justedit-site --distribution E2ABCDEF123456 --profile justedit --apply

# Also upload the model backup copies (section 4h):
scripts/deploy.sh --target agents --bucket AGENTS_BUCKET --distribution AGENTS_DISTRIBUTION --profile justedit --models --apply
```

You can put the names in your shell instead: `export LE_BUCKET=justedit-site LE_DISTRIBUTION=E2ABCDEF123456 AWS_PROFILE=justedit`, then just run `scripts/deploy.sh`.

What the script does, in order:

1. Runs `node scripts/build.js`. This writes a fresh `sw.js` with a new version name. **This is what makes installed copies of the app notice the update**, so never skip it on a real deploy.
2. If `assets/fonts/cjk/` is missing, runs `node scripts/fetch-fonts.js --cjk` once (Chinese, Japanese and Korean fonts, about 17 MB, kept out of git; versions pinned in `scripts/fonts/lock.json`, see `docs/FONTS.md`). Without them those four families show as not available.
3. Checks that `sw.js`, the three app manifests (`manifest.webmanifest`, `manifest-design.webmanifest`, `manifest-pdf.webmanifest`), `index.html` and `offline.html` exist and look right.
4. Uploads in passes, each with its own cache lifetime (table below). Long-lived files go first and pages and `sw.js` go last, so a visitor never gets a new page that points at a file that is not uploaded yet.
5. Asks CloudFront to forget only the short-cached paths (pages, `sw.js`, manifests, `/studio/*`, `/pdf-studio/*`, `/embed/*`, `assets/js|css|data`). Fonts, photos, images, icons and site media are also invalidated. Model and WASM paths use versioned filenames.

Options:

| Option | Use it when |
|---|---|
| (no option) | Dry run, the default. Works even without the AWS CLI installed. |
| `--apply` | Really upload and invalidate. |
| `--models` | With `--target agents`, also upload `dist/models-backup/models/` to `s3://<bucket>/models/` (section 4h). |
| `--delete` | Files were removed or renamed in the repository and should disappear from the site too. |
| `--full` | You changed cache lifetimes or content types in the script. A normal deploy skips files whose size and date did not change, so their headers would not update. |
| `--engine` | Publish only the compressed AI engine and its switch (section 3). |
| `--origin URL` | The live address to check the engine at, for a staging bucket. |
| `--skip-build` | You already ran `node scripts/build.js` and want exactly that `sw.js`. |

After a deploy, open the site, then open it again: installed copies show **"A new version of JustEdit is ready"** and update when the person taps **Update now** (or by themselves the next time no tab has work open).

## 3. Cache lifetimes and why

| Files | `Cache-Control` | Why |
|---|---|---|
| Pages (`*.html`), `sw.js`, `manifest.webmanifest` (and `manifest-design.webmanifest`, `manifest-pdf.webmanifest`, docs/INSTALL.md), `robots.txt`, `sitemap.xml`, `llms.txt` | `no-cache` (always check) | Small, and they decide which version people get. |
| `assets/js/*`, `assets/css/*` | `max-age=600, must-revalidate` | Names do not change between versions. The app's offline copy (the service worker) keeps installed users consistent; this only covers first visits. |
| `assets/data/**/*.json` (icon packs, collage layouts) | `max-age=86400, stale-while-revalidate=604800` | Large, change rarely; the app also refreshes them in the background. |
| `assets/vendor/*`, `assets/icons/*`, `assets/screenshots/*` | `max-age=2592000` (30 days) | Stable, but names are not versioned, so not "immutable". |
| `assets/fonts/*`, `assets/photos/*`, `assets/img/*`, `assets/media/*` | `max-age=2592000` (30 days) | These files can change in place. |
| `assets/engine/engine.json` (switch for the compressed AI engine) | `max-age=60` | Must reach everyone within a minute. |
| `*.wasm` (the AI engine in `assets/vendor/ort/` and its copies in `assets/engine/`), `*.onnx` | `max-age=31536000, immutable` | Content never changes under the same name. **If you ever replace one of these, give it a new file name.** |

Content types the CLI would get wrong are set explicitly: `manifest.webmanifest` and `manifest-*.webmanifest` → `application/manifest+json`, `*.wasm` → `application/wasm`, `*.onnx` → `application/octet-stream`, `*.mjs` → `text/javascript`, `*.jerecipe` → `application/vnd.justedit.recipe+json`, `*.jepack` → `application/vnd.justedit.pack+zip` (and the older `*.leworkflow` and `*.leproject`, which keep their `vnd.localeditor` types), graphics data → `application/json`.

Never uploaded: `secrets/`, `*.key.json`, `.env*`, `.benchtmp/`, `dist/` (except through `--models`), `scripts/`, `tests/`, `docs/`, `infra/`, Markdown files, `.git`, `.claude`, `node_modules`, `assets/models/local/` (evaluation downloads and model sources). Exceptions, published as `text/markdown` at their repository paths because `llms.txt` links them for agents: `docs/AGENT-GUIDE.md`, `docs/FORMAT-DESIGN.md`, `docs/FORMAT-WORKFLOW.md`, `docs/FORMAT-PDF-WORKFLOW.md` and `agent-kit/*`; plus `schema/*.json` (the design schema's `$id` URL).

### Large background-remover models (`assets/models/pro/`)

Three files of 109 MB, 481 MB and 223 MB are too big for GitHub, so they are not in the repository. Build them once on the deploy machine, then deploy as usual; they go up with the other `*.onnx` files (`application/octet-stream`, one year, immutable):

```bash
python3 -m venv ~/le-models-venv && ~/le-models-venv/bin/pip install -r scripts/models/requirements.txt
PYTHON=~/le-models-venv/bin/python node scripts/fetch-models.js pro      # about 1.3 GB of downloads; 20 to 40 minutes
```

If they are missing, `deploy.sh` prints a warning, keeps any copies already in the bucket (also with `--delete`), and the app shows those options as "Not available on this copy of the app". The WebGPU engine they need (`assets/vendor/ort-webgpu/`, 29 MB, 7 MB compressed) is in the repository.

### The compressed AI engine (`assets/engine/`)

The two engine files are over 10 MB, so CloudFront sends them uncompressed (11.2 and 28.7 MB). `assets/engine/` holds a Brotli copy of each (1.8 and 4.2 MB), made by `node scripts/engine-files.js build` and committed. `assets/js/le-ai-engine.js` names them (address, sizes, SHA-256) and is the only code that asks for them.

- **How a copy is used.** A worker that starts the AI first looks in Cache Storage for the full file. If it is not there it asks `engine.json` whether the copies are on, downloads the copy, and checks every byte on the way into Cache Storage: HTTP 200, the start of a WebAssembly file, the exact length, the SHA-256. The good file is kept under the full file's address. Any problem (no file, wrong header, damaged, no bytes for 15 seconds, no room) leaves nothing behind, and the full file is used at its old address, the old way. That copy is then left alone on that device for 12 hours.
- **Headers.** `Content-Encoding: br`, `Content-Type: application/wasm`, one year, immutable. Only `engine_up` in `deploy.sh` uploads them; every other pass excludes `assets/engine/*`. Never copy that folder up by hand: without the header the files are useless (the app notices and uses the full file).
- **On a deploy** they go up first. `deploy.sh` then asks the live site for them and compares what arrives with the engine, and stops before anything else goes up if it is not right. A staging bucket needs its address: `--origin https://xxxx.cloudfront.net`.
- **Switching it off at once:** set `assets/engine/engine.json` to `{ "compressed": false }`, then `scripts/deploy.sh --engine --apply ...` (and the same with `--target agents`). It uploads that one file. It is at most a minute old anywhere, and never kept by the app, so the next download everywhere uses the full file. Nothing needs a release. Devices that already have the engine are not affected. Back on: `true`, and the same command. While it is off, the sizes the app shows for the engine (2 and 4 MB) are too small.
- **A new engine version:** new file name for the engine (as always), update `SHORT` in `scripts/engine-files.js`, run its `build`, paste what it prints into `le-ai-engine.js`, and update the sizes `tests/info-truth.test.js` names.
- **Your own host:** a server that cannot send the header needs nothing: the app sees that the bytes are not the engine and uses the full file. Set `compressed` to `false` there to save it asking.

### Model downloads from Hugging Face, with this site as the fallback

Owner's rule (18 Nov 2026, extended Dec 2026): every on-device AI model downloads from Hugging Face first. Files with no byte-identical copy from their publisher are hosted on Evergrow's repository [withevergrow/justedit-models](https://huggingface.co/withevergrow/justedit-models), listed with its commit and each file's sha256 in `assets/data/models-mirror.json`; `scripts/build.js` adds that copy as the first source of a pinned model whose sha256 matches. Then a byte-identical public GitHub file where one exists (`raw.githubusercontent.com`, today the Tesseract `tessdata_fast` files; GitHub release downloads are not usable, browsers refuse them for lack of CORS), then this site's own copy, then `https://agents.justedit.io/<same path>`. To host a new or changed model: upload it to that repository, put the new commit and sha256 in `models-mirror.json`, and rebuild. The shared downloader is `assets/js/le-model-fetch.js`:

- Each catalogue entry carries the expected **SHA-256 and byte size**; every download (from any source, and a copy found in Cache Storage) is checked before use, and a mismatch is refused and the next source tried. Never point an entry at a moving URL: Hugging Face URLs are `resolve/<commit sha>/…`, not `resolve/main/…`.
- Nothing is requested before the person clicks (no availability probe to third parties). Third-party requests go with no cookies and no referrer. The verified file is stored in Cache Storage `le-models-v1` under this site's URL for it, so it works offline afterwards; the service worker never touches other origins (`sw.js` returns early for them).
- The panels say the size and the source ("Downloads 4.9 MB once from Hugging Face …").

| Model | Hugging Face (first) | GitHub | This site (fallback; uploaded by deploy) | Bytes | SHA-256 |
|---|---|---|---|---|---|
| Object remover Quick, MI-GAN (MIT) | `https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx` | none | not on justedit.io; backup `https://agents.justedit.io/models/<sha256>/migan-512.onnx` | 28,079,181 | `6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b` |
| Object remover Best, LaMa (Apache-2.0) | `https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx` | none | not on justedit.io; backup `https://agents.justedit.io/models/<sha256>/lama-512.onnx` | 208,044,816 | `1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6` |
| Photo enhancer Best, Real-ESRGAN x4plus (BSD-3-Clause) | `https://huggingface.co/jonathanst29/tinier-upscale-models/resolve/899dc1e4b22bbf1955c2f1739c085edc080cb366/realesrgan-x4plus.onnx` | none | not on justedit.io; backup `https://agents.justedit.io/models/<sha256>/realesrgan-x4plus.onnx` | 67,051,618 | `4ed6a45a8185bde6c8d7c7790a6e80e3c5b9f608946f634021068dd0fd0473c8` |
| Photo enhancer, faces, GFPGAN 1.4 (owner exception, `assets/vendor/LICENSES.md`) | none: our own export, no public copy | none | only `https://agents.justedit.io/models/<sha256>/gfpgan-1.4.onnx` | 170,276,140 | `7fae344a1f62c8d01e3f7d19becec7a5e91e0f0dccac1933a00b52fbff82ef73` |
| AI upscale, Real-ESRGAN general x4v3 (BSD-3-Clause) | `https://huggingface.co/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231/onnx/model.onnx` | none (the release has only the `.pth` weights) | `assets/models/upscale/realesr-general-x4v3.onnx` | 4,866,420 | `7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266` |
| Background remover "Best for people", BEN2 base (MIT) | `https://huggingface.co/PramaLLC/BEN2/resolve/e48a20765fb421d19dcdb0bf3cc61e802ca5ec8f/BEN2_Base.onnx` | none | `assets/models/pro/ben2-1024-fp16.onnx` | 222,932,053 | `22cea62108ff53b7ccc20f7a008bf30494228d84b1687f29ecbe76936a998101` |

The Hugging Face upscaler file is a third-party ONNX export; it was checked to give exactly the same output (max difference 0) as our own export of the official weights (`scripts/models/export_upscale.py`). Still on this site only: the two BiRefNet options (our own fp16 exports; no identical public copy), and the small models committed to the repository (U²-Net, maps, OCR English), which ship with the app. `node scripts/fetch-models.js upscale` / `pro` still fill `assets/models/` for self-hosting; `upscale` downloads the same pinned file and checks its hash (`upscale --build` exports it from the official weights instead).

## 4. One-time CloudFront setup

### 4-0. The whole setup as one CloudFormation stack (recommended for a new setup)

`infra/cloudformation/justedit.json` creates everything in sections 4a to 4g, plus the WAF, alarms and a budget. It is generated from the reviewed files in `infra/cloudfront/` by `node infra/build-template.js`; edit those files, never the JSON. `tests/infra-deploy.test.js` fails when the JSON is stale. 

What it contains:

- **Site bucket:** private (all four public-access blocks, no website endpoint, `BucketOwnerEnforced`), versioning on, SSE-S3, and old versions expiring after `NoncurrentVersionDays` (30 by default, which is your rollback window). Its bucket policy grants the distribution object reads and bucket listing for missing-object responses, scoped by distribution ARN, and denies non-TLS access. Access logs go to the log bucket.
- **Log bucket:** private and encrypted. CloudFront and S3 logs expire after `LogRetentionDays` (90 by default).
- **CloudFront:**
  - HTTP/2 and HTTP/3, minimum TLS `TLSv1.2_2021`, SNI, IPv6, compression on every behaviour, and redirect to HTTPS.
  - The viewer-request function on pages.
  - 404 uses `/404.html` (cached for 60 seconds). 403 responses remain 403. The 5xx error cache lasts 5 seconds.
- **Cache behaviours:**

  | Path | Cache policy | Headers policy |
  |---|---|---|
  | `/models/*`, `/assets/models/*` | immutable (1 day to 1 year) | site |
  | `/assets/fonts/*`, `/assets/photos/*`, `/assets/img/*` | honours the file’s 30-day `Cache-Control` | site |
  | `/assets/*` | honours the file's `Cache-Control` | site |
  | `/sw.js`, `/manifest*` | short (at most 60 s) | site |
  | `/studio/*` | short (at most 60 s, spec S21) | site (the 127.0.0.1 studio policy is only on agents.justedit.io, section 11) |
  | `/embed/*` | short | embed |
  | everything else | honours `Cache-Control` | site |

  No cache key includes cookies, headers or query strings, so a `?random=` flood cannot get past the cache.
- **Response headers:**
  - **site:** `response-headers-policy.json`, unchanged.
  - **embed:** `response-headers-policy-embed.json`, unchanged.
  - **studio** (agents stack only, section 11): `response-headers-policy-studio.json`. It is the site policy plus `connect-src http://127.0.0.1:*`, so a hosted studio tab can reach the local agent link. It also sets `Referrer-Policy: no-referrer` and drops `upgrade-insecure-requests`, so that browsers do not rewrite the loopback URL. It keeps `frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS and nosniff. No policy adds CORS headers.
- **WAF:** section 8.
- **Alarms and budget:** section 9. They are created only when `AlarmEmail` is set.

Deploy it in **us-east-1**. CloudFront certificates, CloudFront-scope WAF and CloudFront metrics all live there.

```bash
node infra/build-template.js
# Use an existing private bucket in us-east-1 for the template upload.
aws cloudformation deploy --region us-east-1 --stack-name justedit-prod \
  --s3-bucket YOUR_EXISTING_TEMPLATE_BUCKET \
  --template-file infra/cloudformation/justedit.json \
  --parameter-overrides AcmCertificateArn=arn:aws:acm:us-east-1:ACCOUNT:certificate/ID AlarmEmail=you@example.com \
     PriceClass=PriceClass_All WafMode=Count EnableBotControl=false MonthlyBudgetUsd=100
aws cloudformation describe-stacks --region us-east-1 --stack-name justedit-prod --query 'Stacks[0].Outputs'
```

Then deploy the files with `scripts/deploy.sh --bucket <BucketName output> --distribution <DistributionId output> --apply`.

| Parameter | Default | Notes |
|---|---|---|
| `AcmCertificateArn` | (required) | us-east-1 certificate covering every alias |
| `AlternateDomainNames` | `justedit.io,www.justedit.io` | Point DNS for each at the `DistributionDomain` output |
| `PriceClass` | `PriceClass_All` | `PriceClass_100` (North America and Europe only) is cheaper; users elsewhere get slower edges |
| `WafMode` | `Count` | `Block` only after the runbook in section 8 |
| `EnableWaf` | `true` | `false` removes the web ACL entirely |
| `EnableBotControl` | `false` | Paid add-on (about $10 a month plus $1 per million requests); always Count |
| `RateLimitPerIp` / `RateLimitWritesPerIp` / `RateLimitFloodPerIp` | 20000 / 1000 / 100000 | Per IP per 5 minutes; see section 10 |
| `AlarmEmail` | empty | Empty means no alarms and no budget |
| `MonthlyBudgetUsd` | 100 | Mails at 80% of actual spend and 100% of forecast spend |

**Moving an existing distribution:** CloudFormation cannot adopt the current bucket and distribution as they are. The options are: (a) create the stack with a staging alias, run `deploy.sh --apply` against its bucket, test it, then move the DNS and the aliases over; or (b) keep the current resources and apply the same settings by hand from the template (the policies are the same files). Option (a) is safer.


Do these once in the CloudFront console (or ask the AWS owner). Each step says what to click.

### 4a. Origin

Use the bucket's **REST endpoint** with Origin Access Control (OAC), not the "static website hosting" endpoint, so the bucket stays private. Distribution → Origins → Edit → Origin access → *Origin access control settings*, then copy the bucket policy CloudFront offers into the bucket.

### 4b. Folder pages: the CloudFront Function

The REST endpoint does not turn `/studio/` into `/studio/index.html`. `infra/cloudfront/viewer-request.js` does that, sends `/studio` to `/studio/`, and handles the share-sheet case below.

1. CloudFront → Functions → **Create function**, name `justedit-viewer-request`, runtime **cloudfront-js-2.0**.
2. Paste the contents of `infra/cloudfront/viewer-request.js`, **Save**, then the **Test** tab: try `GET /studio/` (should become `/studio/index.html`) and `GET /studio` (should return 301).
3. **Publish**, then Distribution → Behaviors → default behavior → Edit → Function associations → *Viewer request* → CloudFront Functions → `justedit-viewer-request`.

CLI equivalent:

```bash
aws cloudfront create-function --name justedit-viewer-request \
  --function-config Comment="Directory index and redirects",Runtime=cloudfront-js-2.0 \
  --function-code fileb://infra/cloudfront/viewer-request.js
# then publish with the ETag it prints:
aws cloudfront publish-function --name justedit-viewer-request --if-match ETAG
```

### 4c. Error pages

Distribution → Error pages: for **403** and **404**, response page `/404.html`, HTTP code **404**, error caching TTL **60** seconds. (A private bucket answers 403 for missing files.)

### 4d. Security headers: the response headers policy

`infra/cloudfront/response-headers-policy.json` sets the Content Security Policy, HSTS, `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and `Permissions-Policy` (camera and location only for the app itself, for document scan, photo booth and Maps "My location"; microphone, payment and similar all off). It deliberately sets no `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` (see 4e).

```bash
aws cloudfront create-response-headers-policy --response-headers-policy-config file://infra/cloudfront/response-headers-policy.json
```

Then Distribution → Behaviors → default → Edit → Response headers policy → `justedit-security-headers`.

**Try it safely first:** in the console, edit the policy, remove the CSP from *Security headers* and add it as a *Custom header* named `Content-Security-Policy-Report-Only` with the same value. Use the site for a day with the browser console open (any blocked thing shows as a "[Report Only]" message), then switch it back to enforced.

What the CSP allows, and why:

- Scripts only from this site. `'unsafe-inline'` is needed because pages set the theme with a tiny inline script before CSS loads and older tool pages have inline scripts; hashing all of them does not fit CloudFront's header size limit. `'wasm-unsafe-eval'` lets on-device AI (WebAssembly) run; no JavaScript `eval` is allowed.
- `connect-src`: this site plus the stock photo services the person turns on: Pixabay (`pixabay.com`), Pexels (`api.pexels.com`), Openverse (`api.openverse.org`), Unsplash (`api.unsplash.com`, `images.unsplash.com`) and Iconify (`api.iconify.design`, icon search and SVG files). It also allows `https:` in general, because an Openverse photo or SVG is imported from wherever it is hosted (Flickr, Wikimedia and many others). If you prefer a strict list, drop `https:` from `connect-src`; Openverse imports from unlisted hosts will then fall back to the thumbnail or fail.
- `connect-src` also names the AI model hosts (owner's rule of 18 Nov 2026, below): `huggingface.co`, `*.huggingface.co`, `*.hf.co` (Hugging Face redirects file downloads to its CDN, today `us.aws.cdn.hf.co`; older paths use `cdn-lfs*.hf.co`), and `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com` (GitHub release assets redirect there). They are covered by `https:` already; they are listed so a strict list (without `https:`) keeps model downloads working.
- `img-src 'self' data: blob: https:` because stock thumbnails are shown straight from the providers.
- `frame-ancestors 'none'`: nobody can embed the site in a frame.

### 4d-2. The embed viewer needs its own headers

The site-wide policy sends `X-Frame-Options: DENY` and `frame-ancestors 'none'`, so no other site can frame any page. That is right for everything except `/embed/` (the read-only design viewer, `docs/EMBED.md`), which exists to be framed.

1. Create a second response headers policy from `infra/cloudfront/response-headers-policy-embed.json`. It is the same policy without `X-Frame-Options` and with `frame-ancestors *`. To allow only certain sites, replace `*` with their origins.
2. Add a cache behaviour for the path pattern `/embed/*` on the same origin, with the same settings as the default behaviour, and attach this policy to it.

The viewer's script and styles (`assets/js/le-embed.js`, `assets/css/embed.css`) are loaded by the framed page, so they need no change. Until this is done, "Copy embed code" produces a frame that browsers refuse to show.

### 4e. COOP / COEP and multi-threaded AI

Some on-device AI libraries run faster with several threads, which needs `SharedArrayBuffer`, which needs the page to be "cross-origin isolated": `Cross-Origin-Opener-Policy: same-origin` **and** `Cross-Origin-Embedder-Policy: require-corp` (or `credentialless`).

The catch: with `require-corp`, every image from another site must send a `Cross-Origin-Resource-Policy` header. Stock thumbnails (Pixabay, Pexels, Openverse sources) do not, so they would stop showing. `credentialless` keeps them working in Chrome, Edge and Firefox, but Safari does not support it.

**Recommendation: set neither COOP nor COEP for now.** The background-remover prototype measured that threads would gain at most 1.5 to 2 times, while `require-corp` would break the hot-linked stock thumbnails. The AI engine runs single-threaded and works everywhere. If that changes, add a second response headers policy with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` attached only to a `/studio/*` behavior, and test stock search there in Safari (which does not support `credentialless` and will simply stay single-threaded).

### 4f. Share target (Android "Share to JustEdit")

When the app is installed on Android, photos shared to it are received by the app's offline worker on the phone; nothing is sent to CloudFront. If the worker is not running yet, the phone may send the photos to `/studio/` as a POST. To answer that gracefully instead of with an S3 error, set the default behavior's **Allowed HTTP methods** to *GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE*; the function above then replies with a redirect to the studio (nothing is stored or forwarded; S3 never sees the POST). If you leave methods at GET/HEAD, CloudFront answers that rare case with a 403, which is acceptable. The same applies to `/pdf-studio/?share-target=1` when JustEdit PDF Studio is installed on its own (docs/INSTALL.md); the function handles both.

### 4g. Compression and HTTP/3

Behavior → *Compress objects automatically*: **Yes**. Distribution settings → HTTP versions: HTTP/2 and HTTP/3. Use the managed cache policy **CachingOptimized** (it respects the `Cache-Control` headers above).

### 4h. Backup copies of the models (`/models/<sha256>/<file>`)

On-demand models download from Hugging Face first, then from GitHub where a GitHub copy exists (owner's rule). This site keeps a backup copy as the **last** source.

- `node scripts/models-backup.js` reads the model catalogues in `assets/js`. It picks every entry with a `sha256`, a byte size and https sources (today: upscale, object finder, pet answers and BEN2, about 260 MB).
- It copies each model from the repository when the local file's hash matches. Otherwise it downloads the model from the entry's own URLs. Every redirect hop must be https on a Hugging Face or GitHub host, the read stops at the pinned size, and a `.part` file resumes.
- It checks the size and SHA-256 of every file, then writes `dist/models-backup/models/<sha256>/<file>` and `manifest.json`. `dist/` is ignored by git.
- Options:
  - `--dry-run` lists the models and writes nothing;
  - `--only <id|smallest>` limits the run to one model;
  - `--no-local` always downloads;
  - `--bucket` fills the bucket name into the printed command.
- It prints the upload command and never uploads anything. To upload, run `scripts/deploy.sh --target agents --bucket B --models --apply`, or the printed command:

```bash
aws s3 sync dist/models-backup/models s3://B/models/ --exclude "*.part" --exclude manifest.json \
  --cache-control "public, max-age=31536000, immutable" --content-type application/octet-stream --size-only
```

**URL scheme for the loader (another change wires it into the app):** `https://justedit.io/models/<sha256>/<file name>`. For example, `https://justedit.io/models/7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266/realesr-general-x4v3.onnx`.

- Add it as the **last** entry of each catalogue's `sources`, after Hugging Face and GitHub, as `{ host: 'site', url: 'models/<sha256>/<file>' }` (relative to the site root).
- The browser still verifies the hash, as it does for every source.
- Because the path is content-addressed, the immutable cache is always correct, and a new model version gets a new folder.
- The path is same-origin, so it needs no CORS. `/models/*` has no CORS headers and must never get them (spec S15).
- `deploy.sh --delete` never removes `models/`.

Tested on 21 Nov 2026: a dry run listed all four models, and `--only smallest --no-local` downloaded the upscaler from Hugging Face and verified it. The other models were not downloaded.

## 5. Rolling back

Check out the previous commit and deploy it (`--full` is not needed). Because `scripts/build.js` gives `sw.js` a new version name every time, installed apps treat the rollback as an update and offer it like any other.

## 6. What was tested, and what was not

| Piece | Tested? |
|---|---|
| `deploy.sh --dry-run` (no AWS CLI present) prints every pass, the delete pass and the invalidation | Yes |
| Real upload, `--delete`, `--full`, invalidation | **No** (no AWS access from the build machine) |
| CloudFront Function logic (`/x/` → index, `/x` → 301 with query, POST → 303) | Yes, run in Node with sample events. Not yet run in CloudFront's own test tab |
| CSP: home, studio (with a design), PDF Studio, Convert, Recipes and five tool pages served with the policy, zero violations | Yes, in Chromium |
| CSP in Safari and Firefox | **No** |
| Headers policy accepted by the AWS API | **No** |

## 7. IAM policy for the deploy credentials

Replace the bucket name, account ID and distribution ID.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::justedit-site" },
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::justedit-site/*" },
    { "Effect": "Allow", "Action": ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"], "Resource": "arn:aws:cloudfront::123456789012:distribution/E2ABCDEF123456" }
  ]
}
```

## 8. WAF: Count first, then Block (runbook)

The web ACL (`CLOUDFRONT` scope) allows requests by default. Its rules, in priority order:

| Rule | What it matches | Mode |
|---|---|---|
| `RatePerIpPages` | over `RateLimitPerIp` (20000) requests per IP per 5 minutes, **not** counting `/models/*` or `/assets/*`; the answer is 429 with `Retry-After: 60` | `WafMode` |
| `RatePerIpWrites` | over 1000 non-GET/HEAD/OPTIONS requests per IP per 5 minutes | `WafMode` |
| `RatePerIpFlood` | over 100000 requests per IP per 5 minutes on anything except `/models/*` (backstop) | `WafMode` |
| `SizeUriPath`, `SizeQueryString` | a URL path over 2 KB, or a query string over 4 KB | `WafMode` |
| `AWSManagedRulesAmazonIpReputationList` | known bad IPs | `WafMode` |
| `AWSManagedRulesCommonRuleSet` | OWASP-style rules. Always Count: `SizeRestrictions_BODY` and `NoUserAgent_HEADER` (share-target POSTs carry photos, scripts may omit a User-Agent), `GenericRFI_QUERYARGUMENTS` (agent links put `http://127.0.0.1:PORT` in the query, `le-link.js` reads `location.search`), `SizeRestrictions_QUERYSTRING` (2 KB) and `SizeRestrictions_URIPATH` (1 KB), which are tighter than our own 4 KB / 2 KB size rules | `WafMode` |
| `AWSManagedRulesKnownBadInputsRuleSet` | Log4j, bad paths and similar | `WafMode` |
| `AWSManagedRulesAnonymousIpList` | VPNs, Tor and hosting providers | **always Count** (agents on cloud machines are real users) |
| `AWSManagedRulesBotControlRuleSet` | optional (`EnableBotControl`), skips static paths | **always Count** |

There is no geo blocking. Cost is about $5 a month for the ACL, $1 per rule per month and $0.60 per million requests, so about $15 to $20 a month before Bot Control.

**Switching to Block:**

Before switching, open a few real studio agent links (`/studio/?...` with the local link in the query) and check in *Sampled requests* that no rule counted them. The five Common-rule overrides above stay Count even in Block mode; remove one only after its counts show no real users.

Blocked requests return WAF's own 403. There is no 403 -> `/404.html` mapping any more (the bucket policy grants CloudFront `s3:ListBucket`, so missing files are real 404s), so a user hit by a false positive sees a block, not a page that looks like a broken deploy. The `4xx` and `waf-blocked` alarms show it.

1. Deploy with `WafMode=Count`. Wait at least **7 days**, including a busy weekday.
2. In WAF, open Web ACLs, then `justedit-<stack>`, then *Traffic overview* and *Sampled requests*. Check what each rule counted and whether those requests come from real users. Signs of a real user: a normal browser User-Agent, `/studio/` pages and assets, and spread-out timing.
3. If a managed rule counts real users, add that rule's name to the `overrides` list in `infra/build-template.js`, rebuild and redeploy. Do not switch that group to Block until then.
4. If `RatePerIpPages` counts any real IP, raise `RateLimitPerIp` (for example to 40000). When in doubt, raise the limit; never lower it.
5. Redeploy with `WafMode=Block`. Watch the `waf-blocked` alarm and the `4xx` alarm for 48 hours.
6. **To roll back,** redeploy with `--parameter-overrides WafMode=Count`; this takes a few minutes. In an emergency, set `EnableWaf=false`, or detach the ACL in the CloudFront console.

To exempt one customer (for example an office NAT), add an IP set with an Allow rule at priority 0 in the console. Copy it into the template later.

## 9. Abuse and DDoS playbook

- **Shield Standard** is free and always on for CloudFront. It absorbs network and transport floods (SYN, UDP, reflection) with nothing to configure. Shield Advanced costs $3000 a month and adds cost protection and a response team; it is not worth it until the bill risk justifies it.
- **For a static site, the real risk is cost, not downtime.** A flood of downloads of large files (models, photos) bills egress. The defences:
  - Everything is cached at the edge. The cache key ignores query strings and cookies, so floods are answered from the cache and S3 is not hit.
  - The `egress` alarm fires at 200 GB in 5 minutes, and the `requests` alarm at 3 million requests in 5 minutes.
  - The budget sends mail at 80% of the monthly amount.
  - `PriceClass_100` caps the bill if needed.
- **Alarms** (sent by email through SNS; confirm the subscription mail):

  | Alarm | Fires when |
  |---|---|
  | `4xx` | the 4xx rate is over 15% (scans, a broken deploy, or the WAF hurting users) |
  | `5xx` | the 5xx rate is over 2% |
  | `requests` | a request flood |
  | `egress` | a download flood |
  | `waf-rate` | the page rate rule matched over 1000 requests |
  | `waf-blocked` | over 5000 requests blocked in 5 minutes |
- **During an attack:**
  1. Open CloudFront *Monitoring* and *Popular objects*, and WAF *Sampled requests*.
  2. If one IP or ASN dominates, add a temporary IP-set Block rule in the console.
  3. If one large file is hammered, add a lower rate rule scoped to that path only. Never lower the site-wide limits.
  4. Geo rules block the real users there too, so prefer rate rules.
  5. Remove temporary rules afterwards.
- **Spam:** the site has no forms, comments, accounts or upload endpoints. The only POST is the share-target fallback, which the function answers with a redirect (S3 never sees it). PUT, PATCH and DELETE get 405. So beyond plain requests there is nothing to spam.
- **Logs:**
  - CloudFront standard logs go to the log bucket under `cloudfront/`; query them with Athena when needed.
  - WAF full logging is off because it costs extra. Sampled requests are on.

## 10. How the limits fit 30 to 50 parallel agents

Most agent traffic goes to the local server on `127.0.0.1` and never reaches CloudFront. What does reach CloudFront:

- **Studio tabs opened from the hosted site.** The first load is about 150 to 300 requests, mostly `/assets/*`, which no page rule counts. Later loads come from the service worker cache.
- **Model downloads.** These are a handful of large files under `/models/*` or `/assets/models/*`.

Worst case: one office NAT with 50 agents, each reopening a studio tab every minute.

- The pages alone come to about 50 × 5 × 5 = **1,250** requests per 5 minutes, against 20,000 for `RatePerIpPages`: 16 times headroom.
- If every request counted, it would be about 50 × 300 × 5 = **75,000** per 5 minutes, which is still under the 100,000 of `RatePerIpFlood`. In practice the browser and service worker caches serve most of these.
- `RatePerIpWrites` sees only non-GET requests, and the app sends none to CloudFront.

A rate block lasts only while the rate stays over the limit, and the 429 carries `Retry-After: 60`. The template refuses page limits under 10,000 and flood limits under 50,000 (`MinValue`). If more than about 200 agents share one IP, raise `RateLimitPerIp`.

## 11. The agent platform: agents.justedit.io

Agent traffic never loads the basic site. `agents.justedit.io` is a **separate stack**: its own private S3 bucket (OAC), CloudFront distribution, WAF web ACL, cache policies and alarms. The main stack owns the shared service budget. `node infra/build-template.js` writes both templates:

| Stack | Template | Serves |
|---|---|---|
| site | `infra/cloudformation/justedit.json` | justedit.io, unchanged except `/studio/*` now uses the plain site headers policy (no `127.0.0.1`) |
| agents | `infra/cloudformation/justedit-agents.json` | `/studio/*` (hosted studio for `justedit link --studio hosted`, with the studio policy: `connect-src` adds `http://127.0.0.1:*`, `Referrer-Policy: no-referrer`), the `/assets/*` the studio needs, `/downloads/*` (CLI tarball, agent-kit zip, `mcp.json`), agent docs, agent kit, schema, and `/models/<sha256>/<file>` model backups |

**On-demand assets for the npm package.** The `justedit` package leaves out the heavy app files (`tools/le-cli/lib/assets.js` HEAVY: `assets/photos/`, `assets/fonts/{library,originals,cjk}/`, `assets/data/{emoji,phosphor,lucide,fonts-cjk}.json`, `assets/data/{withicons,illustrations,3d,collages,templates}/`) and fetches each from `https://agents.justedit.io/<same path>`, checking the SHA-256 in the package's `assets/data/asset-store.json`. Both deployment targets upload the Withicons catalog, style files, compressed cross-style packs and MIT license, along with tool videos, OCR data and other runtime assets. Deploy the agents target from the same checkout the package was built from, or the hashes will not match and the CLI will refuse the files (it says so; `assets pull` names each failure).

Create it like 4-0, with its own stack name (for example `justedit-agents`), a certificate for `agents.justedit.io`, and a DNS alias for that host only. The agents distribution allows only GET, HEAD and OPTIONS.

Deploy:

```bash
set -e                                                # stop if a required build fails
node scripts/build.js                                # build the app and agent worker
node scripts/build-agent-downloads.js                 # build the CLI tarball and downloads
node scripts/models-backup.js --target agents          # builds dist/models-backup, prints the agents bucket command
scripts/deploy.sh --target agents --bucket <agents-bucket> --distribution <agents-dist>            # dry run
scripts/deploy.sh --target agents --bucket <agents-bucket> --distribution <agents-dist> --models --apply
scripts/deploy.sh --target site   --bucket <site-bucket>   --distribution <site-dist> --apply      # basic site, as before
```

`--target agents` uploads only its allow-list (`AGENT_INCLUDE` in `deploy.sh`): `studio/`, `assets/`, its own studio-only worker `dist/agents/sw.js` as `/sw.js`, the design manifest, agent docs, `agent-kit/`, `schema/`, `dist/agent-downloads/` to `/downloads/`, and with `--models` the backups. `--models` is refused with `--target site`. `--delete` on agents never touches `models/` or `downloads/`.

### Limits (30 to 50 parallel agents per user behind one IP)

All rules start in Count (`WafMode`). Requests per IP per 5 minutes:

| Rule | Default | Why |
|---|---|---|
| `RatePerIpPages` (not `/assets/`, `/models/`) | 30000 | 50 agents x 1 studio tab a minute x about 20 page-class requests x 5 min = 5000; 6x headroom |
| `RatePerIpFlood` (all but `/models/`) | 200000 | asset-heavy studio loads from 50 agents with cold caches |
| `RatePerIpModels` (`/models/` only) | 5000 | backstop: 50 agents x a full model set (about 40 requests each, cold cache) = 2000, 2.5x headroom. Kept low on purpose: each request can be 100 MB or more, and the budget only alerts |
| `RatePerIpWrites` | 500 | the origin is read only; anything here is noise |

Models are exempt from the page and flood rules. They are protected by that backstop, the `models-egress` alarm, the `waf-models` alarm, and the main stack’s account-wide CloudFront, S3 and WAF budget (`MonthlyBudgetUsd`, default 100 USD).

- `models-egress` is **distribution-wide** `BytesDownloaded` over 50 GB in 5 minutes (all paths, not only `/models/`; CloudFront has no per-path byte metric). It is a total-egress backstop below the 200 GB `egress` alarm. Per-path egress would need CloudFront real-time logs.
- `waf-models` and `waf-rate` watch `CountedRequests` while `WafMode=Count` and `BlockedRequests` after `WafMode=Block`, so they keep firing after the switch.
- The budget **only notifies**; nothing caps spend. The `/models/` backstop is the only limiter, and it does nothing until `WafMode=Block`.

### CORS on the agents origin

`/models/*` and `/downloads/*` use `HeadersCors` (site headers plus CORS): `Access-Control-Allow-Origin` for exactly `https://justedit.io` and `https://www.justedit.io`, GET and HEAD, `Range` allowed, no credentials, `OriginOverride` on. The header comes from the policy, so `Origin` is not in the cache key. This is what lets the main site use the agents model backup as its last fallback. No other agents path sends CORS, and the main stack has no CORS policy.

### What the agents bucket holds besides agent files

No main home page. `node scripts/build.js` writes a second worker, `dist/agents/sw.js` (`CRITICAL_AGENTS` in `scripts/build.js`: `./studio/`, `./offline.html`, the app CSS/JS and `manifest.webmanifest`; precache limited to `studio/`, `assets/`, `offline.html` and the manifests). `deploy.sh --target agents` uploads it as `/sw.js` (it refuses to run without it) and does not ship the site's `index.html` or `sw.js`. Its own landing, `dist/agents/index.html` (written by `scripts/build-agent-quick.js` from `assets/data/agent-quickstart.json`: a copy-paste block per coding agent), goes up as `/index.html`; `--delete` leaves `/sw.js` and `/index.html` alone. justedit.io/agent-mode/ redirects to it. `offline.html`, `manifest.webmanifest` and `404.html` are still uploaded. `node scripts/build-agent-downloads.js` (or `node scripts/build.js --agent-downloads`) writes `dist/agent-downloads/`: `justedit-cli.tgz` (npm pack of `tools/le-cli`, about 250 MB because its prepack copies the app in), `agent-kit.zip`, `mcp.json` and `SHA256SUMS`. `--delete` on agents keeps `assets/models/pro/*` and the upscale model when they are missing locally, like the site pass.

### Deploy order

The main stack update removes `127.0.0.1` from `justedit.io/studio/*`, which breaks `justedit link` against the main site at once. Order:

1. Create and deploy the agents stack and `--target agents` (with `--models`).
2. Ship the app changes below (`--studio hosted` URL, model fallback URL), and check them against `agents.justedit.io`.
3. Only then update the main stack.

### App changes for the agent origin

The cross-origin transfer is implemented by `assets/js/le-handover.js`. See [Agent integration security](AGENT-SECURITY.md).

Another workstream owns these files; this is the list it needs (infra changes none of them):

1. **Model fallback** (`assets/data/models.json`, `assets/js/le-model-fetch.js`): the last source after Hugging Face, GitHub and the site's own copy is agents.justedit.io (`https://agents.justedit.io/assets/models/...`, or `/models/<sha256>/<file>` for the older backup entries), not `https://justedit.io/models/...`. Keep the SHA-256 and byte-size checks on every source.
2. **Hosted studio for the link** (`assets/js/le-link.js`, `tools/le-cli/lib/*`, `--studio hosted`): open `https://agents.justedit.io/studio/?...`. A link page on `justedit.io/studio/` can no longer reach `127.0.0.1` (CSP), by design.
3. **Downloads and docs** (`agent-kit/**`, `docs/AGENT-*.md`, `llms.txt`, `tools/le-cli/README.md`): CLI tarball `https://agents.justedit.io/downloads/justedit-cli.tgz`, agent kit `https://agents.justedit.io/downloads/agent-kit.zip`, MCP config `https://agents.justedit.io/downloads/mcp.json`, guides under `https://agents.justedit.io/docs/`.
4. **Hand-off between the two origins, both ways** ("Open in JustEdit" from agents to the main site, and "Send to agent studio" from the main site to agents): `window.open` plus `postMessage`. The opened page posts `{ type: 'le-handoff-ready' }`; the opener answers with `{ type: 'le-handoff', v: 1, name, mime, bytes, sha256, data }` where `data` is a transferred ArrayBuffer. No file travels in a URL, query string or fragment, and no CSP or header changes are needed (the main site still has no `127.0.0.1`).
5. **Security check on every received file** (both sides; on the main site the agent origin is treated as untrusted):
   - `event.origin` must equal exactly `https://agents.justedit.io` on the main site and exactly `https://justedit.io` on the agents site (no suffix, substring or `*` matching); `event.source` must be the window this page opened or was opened by. Replies use `postMessage(msg, exactOrigin)`, never `'*'`.
   - One message per hand-off, only after `le-handoff-ready`, within 60 s; everything else is ignored.
   - Shape: `v === 1`; `name` a plain file name (no `/`, backslash or control characters, at most 200 characters); `data` an ArrayBuffer with `byteLength === bytes`, at most 200 MB.
   - Integrity: recompute SHA-256 of `data` with `crypto.subtle.digest` and compare with `sha256`; a mismatch drops the file.
   - Type by content, not by `mime` or extension. Allow only: `.jepack` (zip magic `PK 03 04`, then the existing project validator), design JSON (parse, then validate against `schema/design-1.json`), PNG/JPEG/WebP/AVIF/GIF (magic bytes), PDF (`%PDF-`). Reject SVG, HTML and everything else.
   - Decode images through `createImageBitmap`/canvas and load projects through the existing importer; never insert the file or its name as HTML.
   - Show the file name, size and sender origin and ask the person before replacing open work.
   - Tests: wrong origin, wrong source window, hash mismatch, oversize, SVG or HTML disguised as PNG, and a valid project in each direction.
