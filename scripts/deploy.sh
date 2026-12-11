#!/usr/bin/env bash
# Deploy JustEdit to S3 behind CloudFront.
#
#   scripts/deploy.sh [--target site|agents] --bucket my-bucket --distribution E123ABC [--profile name] [--apply] [--delete] [--full] [--skip-build] [--models]
#
# Or set LE_BUCKET / LE_DISTRIBUTION / AWS_PROFILE in the environment. See docs/DEPLOY.md.
#
#   (default)     Dry run: show what would be uploaded, deleted and invalidated. Changes nothing.
#                 Works without the AWS CLI installed (prints the commands instead). --dry-run says so explicitly.
#   --target      site (default): justedit.io, the basic site.
#                 agents: agents.justedit.io (its own bucket and distribution, docs/DEPLOY.md section 11). Uploads only
#                 the studio build (studio/ + assets/), agent docs, agent kit, schema, dist/agent-downloads/ -> /downloads/,
#                 and with --models the model backups. Never the other site pages.
#   --apply       Really upload and invalidate.
#   --models      Also upload the model backup copies from dist/models-backup/models/ to s3://<bucket>/models/
#                 (built by node scripts/models-backup.js; content-addressed, one year immutable).
#   --delete      Also delete files from the bucket that are no longer in the site.
#   --full        Re-upload every file (use after changing cache headers or content types;
#                 a normal sync skips files whose size and date did not change).
#   --skip-build  Do not run `node scripts/build.js` first.
#   --templates   Publish the template gallery only (docs/TEMPLATE-CATALOG.md): designs, thumbnails, index.json, the catalog
#                 shards, then the catalog pointer; invalidates the pointer only. No app release: the service worker and
#                 the code are not touched, and open apps pick the new templates up on their next check.
#   --engine      Publish the compressed AI engine only (docs/DEPLOY.md, "The compressed AI engine"): the copies, checked live,
#                 then the switch assets/engine/engine.json. With the switch at false: the switch alone, so the copies are
#                 off for everyone within a minute. No build, no other file.
#   --origin      The live address the copies are checked at after upload (default: https://justedit.io, or
#                 https://agents.justedit.io with --target agents; LE_ORIGIN). Name it for a staging bucket.
#
# Upload order matters: long-lived assets first, code next, pages and the service worker last,
# so a visitor never gets a new page that points at a file that is not there yet.
set -euo pipefail

BUCKET="${LE_BUCKET:-}"
DIST="${LE_DISTRIBUTION:-}"
PROFILE="${AWS_PROFILE:-}"
DRY=1
MODELS=0
DELETE=0
FULL=0
BUILD=1
TARGET="${LE_TARGET:-site}"
TEMPLATES=0
ENGINE=0
ORIGIN="${LE_ORIGIN:-}"

while [ $# -gt 0 ]; do
  case "$1" in
    --bucket) BUCKET="$2"; shift 2 ;;
    --target) TARGET="$2"; shift 2 ;;
    --distribution) DIST="$2"; shift 2 ;;
    --profile) PROFILE="$2"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --apply) DRY=0; shift ;;
    --models) MODELS=1; shift ;;
    --delete) DELETE=1; shift ;;
    --full) FULL=1; shift ;;
    --skip-build) BUILD=0; shift ;;
    --templates) TEMPLATES=1; shift ;;
    --engine) ENGINE=1; BUILD=0; shift ;;
    --origin) ORIGIN="$2"; shift 2 ;;
    -h|--help) sed -n '2,31p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)" >&2; exit 2 ;;
  esac
done

case "$TARGET" in site|agents) ;; *) echo "--target must be site or agents, not: $TARGET" >&2; exit 2 ;; esac
[ -n "$ORIGIN" ] || { [ "$TARGET" = agents ] && ORIGIN="https://agents.justedit.io" || ORIGIN="https://justedit.io"; }
if [ "$ENGINE" = 1 ] && { [ "$TEMPLATES" = 1 ] || [ "$MODELS" = 1 ] || [ "$DELETE" = 1 ]; }; then echo "--engine goes on its own (with --target)." >&2; exit 2; fi
if [ "$TEMPLATES" = 1 ]; then
  [ "$TARGET" = site ] || { echo "--templates publishes to the site (justedit.io) only." >&2; exit 2; }
  [ "$MODELS" = 0 ] && [ "$DELETE" = 0 ] || { echo "--templates cannot be combined with --models or --delete." >&2; exit 2; }
  TARGET=templates
fi
if [ "$TARGET" = site ] && [ "$MODELS" = 1 ]; then echo "Model backups live on agents.justedit.io: use --target agents --models." >&2; exit 2; fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -z "$BUCKET" ]; then echo "Missing --bucket (or LE_BUCKET)." >&2; exit 2; fi
case "$BUCKET" in s3://*) BUCKET="${BUCKET#s3://}" ;; esac
if ! [[ "$BUCKET" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then echo "That does not look like an S3 bucket name: $BUCKET" >&2; exit 2; fi
if [ -z "$DIST" ]; then echo "Note: no --distribution given, so CloudFront will not be invalidated." >&2; fi

HAVE_AWS=1
command -v aws >/dev/null 2>&1 || HAVE_AWS=0
if [ "$HAVE_AWS" = 0 ] && [ "$DRY" = 0 ]; then echo "The AWS CLI is not installed. Install it (docs/DEPLOY.md, step 2) or leave out --apply." >&2; exit 1; fi
[ "$DRY" = 1 ] && echo "Dry run (the default). Nothing will change; add --apply to deploy." >&2

AWS=(aws)
[ -n "$PROFILE" ] && AWS+=(--profile "$PROFILE")

# Runs a command, or prints it when there is no AWS CLI during a dry run.
run() {
  if [ "$HAVE_AWS" = 0 ]; then printf '  would run:'; printf ' %q' "$@"; printf '\n'; return 0; fi
  "$@"
}

if [ "$BUILD" = 1 ] && [ "$TARGET" = templates ]; then
  echo "== Building the template catalog (pointer + shards from gallery/index.json)"
  node scripts/build-template-catalog.js
elif [ "$BUILD" = 1 ]; then
  echo "== Building (service worker, manifest, sitemap)"
  node scripts/build.js
fi
# Chinese, Japanese and Korean fonts are not in git (docs/FONTS.md); fetch them once, pinned by scripts/fonts/lock.json.
if [ "$TARGET" != templates ] && [ "$ENGINE" = 0 ] && [ ! -f assets/fonts/cjk/available.json ]; then
  if [ "$DRY" = 1 ]; then echo "  would run: node scripts/fetch-fonts.js --cjk"
  else echo "== Fetching the CJK fonts"; node scripts/fetch-fonts.js --cjk || echo "Warning: CJK fonts not fetched; the app shows them as not available." >&2; fi
fi
for f in sw.js manifest.webmanifest manifest-design.webmanifest manifest-pdf.webmanifest index.html offline.html; do
  [ -f "$f" ] || { echo "Missing $f. Run node scripts/build.js." >&2; exit 1; }
done
for m in manifest.webmanifest manifest-design.webmanifest manifest-pdf.webmanifest; do
  node -e "JSON.parse(require('fs').readFileSync('$m','utf8'))" || { echo "$m is not valid JSON." >&2; exit 1; }
done
grep -q "le-app-" sw.js || { echo "sw.js was not generated by this version of scripts/build.js." >&2; exit 1; }
if [ -n "$(git status --porcelain 2>/dev/null | grep -v -E ' (sw\.js|sitemap\.xml)$' || true)" ]; then
  echo "Warning: the working tree has uncommitted changes; they will be deployed." >&2
fi

# Large background-remover models (git-ignored, over 100 MB each): built by `node scripts/fetch-models.js pro`.
# They go up with the other *.onnx files below. Without them the app shows those options as "Not available on this copy".
PRO_MODELS=(birefnet-lite-1024-fp16.onnx birefnet-1024-fp16.onnx ben2-1024-fp16.onnx)
PRO_MISSING=()
for f in "${PRO_MODELS[@]}"; do [ -f "assets/models/pro/$f" ] || PRO_MISSING+=("$f"); done
if [ "${#PRO_MISSING[@]}" -gt 0 ]; then
  echo "Warning: assets/models/pro/ is missing ${PRO_MISSING[*]}. Run 'node scripts/fetch-models.js pro' to build them;" >&2
  echo "         copies already in the bucket are kept (also with --delete)." >&2
fi
# The AI upscaler (git-ignored, 5 MB): `node scripts/fetch-models.js upscale`. The app downloads it from Hugging Face first;
# this copy is the fallback (docs/DEPLOY.md "Model downloads").
UPSCALE_MISSING=0
[ -f "assets/models/upscale/realesr-general-x4v3.onnx" ] || UPSCALE_MISSING=1
if [ "$UPSCALE_MISSING" = 1 ]; then
  echo "Warning: assets/models/upscale/realesr-general-x4v3.onnx is missing. Run 'node scripts/fetch-models.js upscale';" >&2
  echo "         a copy already in the bucket is kept (also with --delete)." >&2
fi

DEST="s3://$BUCKET"
VERB=(s3 sync)
[ "$FULL" = 1 ] && VERB=(s3 cp --recursive)
COMMON=(--no-follow-symlinks --only-show-errors --no-progress)
[ "$DRY" = 1 ] && COMMON=(--no-follow-symlinks --dryrun)

# Never uploaded: tooling, tests, docs, repo files.
# secrets/ and *.key.json are local API key files: they must never reach the bucket.
NEVER=(--exclude "secrets/*" --exclude "*.key.json" --exclude "*.key" --exclude ".env*" --exclude ".git/*" --exclude ".claude/*" --exclude "node_modules/*" --exclude "scripts/*" --exclude "tests/*" --exclude "tools/*/*" --exclude "labs/*" --exclude "assets/js/expert/mock-fx.js"
       --exclude "docs/*" --exclude "infra/*" --exclude "*.md" --exclude ".gitignore" --exclude ".gitattributes" --exclude "LICENSE" --exclude ".nojekyll" --exclude "*.DS_Store"
       --exclude "assets/models/local/*" --exclude "assets/data/templates/gallery/previews/_sheet.html"
       --exclude "assets/engine/*"
       --exclude ".benchtmp/*" --exclude "dist/*" --exclude "models/*" --exclude "*.part" --exclude ".vscode/*" --exclude ".idea/*")
# The guides published as plain Markdown at their repository paths, on the site and on agents.justedit.io alike.
# llms.txt, the agent guides and the agent kit link every one of them: a guide linked from a published one goes here.
PUBLIC_DOCS=(AGENT-GUIDE AGENT-CLI AGENT-SETUP AGENT-COVERAGE DESIGN-AS-CODE FORMAT-DESIGN FORMAT-WORKFLOW FORMAT-PDF-WORKFLOW FORMAT-BRAND
             EMBED FX-REFERENCE FX-AUTHORING EXPERT-MODE RAW-HDR SHAPES MOCKUPS CHARTS QR VARIABLES VECTOR)
DOC_INCLUDES=(); for d in "${PUBLIC_DOCS[@]}"; do DOC_INCLUDES+=(--include "docs/$d.md"); done
# assets/engine/ only goes up through engine_up and engine_switch below: a Brotli file without its header is garbage.
# dist/ (model backups) and models/ only go up through --models below, never with the site passes or --delete.   # evaluation downloads and model sources (scripts/fetch-models.js), never shipped

# Cache classes. The service worker keeps installed copies fresh, so code only needs a short HTTP cache.
CC_PAGE="public, max-age=0, no-cache"
CC_CODE="public, max-age=600, must-revalidate"
CC_DATA="public, max-age=86400, stale-while-revalidate=604800"
CC_MONTH="public, max-age=2592000"
CC_YEAR="public, max-age=31536000, immutable"
# The template catalog's pointer (docs/TEMPLATE-CATALOG.md): a minute at most anywhere; the app asks with no-store anyway.
CC_POINTER="public, max-age=60, s-maxage=60, must-revalidate"
# The catalog files only ever go up through catalog_up (shards immutable, pointer last), never through a general pass,
# so a --full upload cannot give a shard a short header or the pointer a long one.
TPL="assets/data/templates/gallery"
CATALOG_EX=(--exclude "$TPL/catalog.json" --exclude "$TPL/catalog/*")

# What to upload is worked out once (scripts/deploy-changed.js): the bucket is listed one time and each pass then uploads
# only its own changed files. --full and dry runs use the AWS CLI's own comparison instead, pass by pass.
CHANGED=""; STAGE=""
find_changed() {
  if [ "$FULL" = 1 ] || [ "$DRY" = 1 ] || [ "$HAVE_AWS" = 0 ]; then return 0; fi
  STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
  echo "== Comparing with $DEST"
  "${AWS[@]}" s3api list-objects-v2 --bucket "$BUCKET" --query 'Contents[].[Key,Size,ETag,LastModified]' --output json > "$STAGE/bucket.json"
  node scripts/deploy-changed.js compare "$STAGE/bucket.json" "$STAGE/changed.json"
  CHANGED="$STAGE/changed.json"
}
# tree_up <aws s3 filter and header arguments...>: the repository's files the filters select, to the bucket.
tree_up() {
  if [ -z "$CHANGED" ]; then run "${AWS[@]}" "${VERB[@]}" . "$DEST" "$@"; return; fi
  local n hdr=()
  n="$(node scripts/deploy-changed.js stage "$CHANGED" "$STAGE/files" "$@")"
  [ "$n" = 0 ] && return 0
  while [ $# -gt 0 ]; do case "$1" in --exclude|--include) shift 2 ;; *) hdr+=("$1"); shift ;; esac; done
  echo "   $n changed"
  run "${AWS[@]}" s3 cp --recursive "$STAGE/files" "$DEST" "${hdr[@]}"
}
# pass <cache-control> <content-type or ""> <include patterns...>
pass() {
  local cc="$1" ct="$2"; shift 2
  local inc=()
  for p in "$@"; do inc+=(--include "$p"); done
  local typ=()
  [ -n "$ct" ] && typ=(--content-type "$ct")
  # WebAssembly, ONNX models and ES modules only ever go up in their own typed passes.
  local own=()
  case "$*" in *.wasm*|*.onnx*|*.mjs*) ;; *) own=(--exclude "*.wasm" --exclude "*.onnx" --exclude "*.mjs") ;; esac
  echo "-- $cc ${ct:+($ct)}: $*"
  tree_up --exclude "*" "${inc[@]}" "${own[@]}" "${PASS_EX[@]}" "${NEVER[@]}" "${CATALOG_EX[@]}" --cache-control "$cc" "${typ[@]}" "${COMMON[@]}"
}
PASS_EX=()
# Pictures go up with their type stated, never guessed: the AWS CLI guesses from the uploading machine's own type table,
# and one that does not know .webp, .avif or .heic labels them application/octet-stream (the app then judged a template
# photo "not an image" and showed a sample instead). After changing types, upload once with --full.
IMG_TYPES=("jpg:image/jpeg" "jpeg:image/jpeg" "JPG:image/jpeg" "JPEG:image/jpeg" "png:image/png" "PNG:image/png" "gif:image/gif"
           "webp:image/webp" "avif:image/avif" "heic:image/heic" "HEIC:image/heic" "heif:image/heif" "jxl:image/jxl"
           "svg:image/svg+xml" "ico:image/x-icon" "bmp:image/bmp" "tif:image/tiff" "tiff:image/tiff")
# images_up <cache-control> <folder patterns, like "assets/photos/*">: the folders' other files first, then each picture type.
images_up() {
  local cc="$1"; shift
  local ex=() t
  for t in "${IMG_TYPES[@]}"; do ex+=(--exclude "*.${t%%:*}"); done
  PASS_EX=("${ex[@]}"); pass "$cc" "" "$@"; PASS_EX=()
  for t in "${IMG_TYPES[@]}"; do
    local ext="${t%%:*}" mime="${t#*:}" pats=() d
    for d in "$@"; do pats+=("${d%\*}*.$ext"); done
    pass "$cc" "$mime" "${pats[@]}"
  done
}
# Shared production assets for both studios. The app decompresses gzip assets itself.
runtime_assets_up() {
  run "${AWS[@]}" s3 cp assets/vendor/LICENSES.md "$DEST/assets/vendor/LICENSES.md" --cache-control "$CC_DATA" --content-type "text/markdown; charset=utf-8" "${COMMON[@]}"
  run "${AWS[@]}" s3 cp assets/vendor/licenses/fonts-LICENSES.md "$DEST/assets/vendor/licenses/fonts-LICENSES.md" --cache-control "$CC_DATA" --content-type "text/markdown; charset=utf-8" "${COMMON[@]}"
  pass "$CC_MONTH" "video/mp4" "assets/media/*.mp4"
  pass "$CC_MONTH" "video/webm" "assets/media/*.webm"
  pass "$CC_MONTH" "" "assets/downloads/*" "assets/samples/*" "assets/screenshots/*"
  pass "$CC_MONTH" "application/octet-stream" "assets/models/*.traineddata" "assets/models/*.bin"
  pass "$CC_MONTH" "text/plain; charset=utf-8" "assets/models/*.txt"
  pass "$CC_DATA" "application/json" "assets/models/*.json"
  pass "$CC_DATA" "application/json" "assets/data/*.json" "assets/i18n/*.json"
  pass "$CC_DATA" "application/gzip" "assets/data/*.json.gz"
  pass "$CC_DATA" "model/gltf-binary" "assets/data/*.glb"
  pass "$CC_DATA" "image/webp" "assets/data/*.webp"
  pass "$CC_DATA" "image/svg+xml" "assets/data/*.svg"
  pass "$CC_DATA" "image/png" "assets/data/*.png"
  pass "$CC_DATA" "text/plain; charset=utf-8" "assets/data/*.txt"
}
# The template catalog: content-addressed shards first (a year, immutable), then the pointer that names them.
catalog_up() {
  if [ ! -f "$TPL/catalog.json" ]; then echo "Missing $TPL/catalog.json. Run node scripts/build-template-catalog.js." >&2; exit 1; fi
  node -e "require('./scripts/build-template-catalog.js').verify()" || { echo "Refused: $TPL/catalog.json names a shard that is missing or does not match its sha256." >&2; exit 1; }
  echo "-- $CC_YEAR (application/json): $TPL/catalog/*"
  run "${AWS[@]}" "${VERB[@]}" "$TPL/catalog" "$DEST/$TPL/catalog" --exclude "*" --include "*.json" --cache-control "$CC_YEAR" --content-type "application/json" "${COMMON[@]}"
  echo "-- $CC_POINTER (application/json): $TPL/catalog.json"
  run "${AWS[@]}" s3 cp "$TPL/catalog.json" "$DEST/$TPL/catalog.json" --cache-control "$CC_POINTER" --content-type "application/json" "${COMMON[@]}"
}

# The AI engine's compressed copies: new addresses nothing points at yet, sent with their header, then asked for at the live
# address and compared with the engine. If anything is wrong the deploy stops here, before any page or code goes up.
engine_on() { node -e "process.exit(JSON.parse(require('fs').readFileSync('assets/engine/engine.json','utf8')).compressed === true ? 0 : 1)"; }
engine_up() {
  if ! engine_on; then echo "== The compressed AI engine is switched off (assets/engine/engine.json); its copies are left alone"; return 0; fi
  echo "== AI engine, compressed copies (br, $CC_YEAR)"
  node scripts/engine-files.js check || exit 1
  local f try
  for f in $(node scripts/engine-files.js list); do
    run "${AWS[@]}" s3 cp "$f" "$DEST/$f" --content-encoding br --content-type "application/wasm" --cache-control "$CC_YEAR" "${COMMON[@]}"
  done
  if [ "$DRY" = 1 ]; then echo "  would run: node scripts/engine-files.js verify $ORIGIN"; return 0; fi
  for try in 1 2 3 4; do
    node scripts/engine-files.js verify "$ORIGIN" && return 0
    [ "$try" = 4 ] || { echo "   trying again in 20 s"; sleep 20; }
  done
  echo "Stopped: $ORIGIN does not send the compressed AI engine rightly. Nothing else was uploaded, and the site is as it was." >&2
  echo "To deploy without it: set \"compressed\" to false in assets/engine/engine.json. For a staging bucket: --origin https://..." >&2
  exit 1
}
engine_switch() {
  echo "-- $CC_POINTER (application/json): assets/engine/engine.json"
  run "${AWS[@]}" s3 cp assets/engine/engine.json "$DEST/assets/engine/engine.json" --cache-control "$CC_POINTER" --content-type "application/json" "${COMMON[@]}"
}

if [ "$ENGINE" = 1 ]; then
  engine_up
  engine_switch
  TARGET=engine
fi
if [ "$TARGET" != templates ] && [ "$TARGET" != engine ]; then
  node scripts/check-deploy-assets.js
  engine_up
fi
[ "$TARGET" = engine ] || find_changed

if [ "$TARGET" = agents ]; then
  # agents.justedit.io: only what agents load. Same cache classes and NEVER excludes as the site.
  # AGENT_INCLUDE is the whole allow-list; nothing else from the repo goes to the agents bucket.
  # Not the site home page (index.html) or sw.js: the agents landing is dist/agents/index.html and the worker dist/agents/sw.js (scripts/build.js,
  # CRITICAL_AGENTS: the studio, offline.html and the manifest), uploaded as /sw.js below.
  AGENT_INCLUDE=("studio/*" "assets/*" "offline.html" "404.html" "manifest.webmanifest" "manifest-design.webmanifest" "llms.txt" "robots.txt" "schema/*.json" "agent-kit/*")
  for d in "${PUBLIC_DOCS[@]}"; do AGENT_INCLUDE+=("docs/$d.md"); done
  echo "== Uploading the agent platform to $DEST$([ "$DRY" = 1 ] && echo ' (dry run)')"
  pass "$CC_MONTH" "" "assets/fonts/*" "assets/vendor/*"
  images_up "$CC_MONTH" "assets/photos/*" "assets/img/*" "assets/icons/*"
  pass "$CC_YEAR" "application/octet-stream" "assets/*.onnx"
  pass "$CC_YEAR" "application/wasm" "assets/*.wasm"
  pass "$CC_MONTH" "text/javascript; charset=utf-8" "assets/*.mjs"
  runtime_assets_up
  pass "$CC_CODE" "" "assets/js/*" "assets/css/*"
  engine_switch
  catalog_up
  # The agents worker's CRITICAL_AGENTS (scripts/build.js) needs studio/, offline.html and manifest.webmanifest; 404.html is the error page.
  pass "$CC_PAGE" "application/manifest+json" "manifest.webmanifest" "manifest-design.webmanifest"
  pass "$CC_PAGE" "" "offline.html" "404.html"
  pass "$CC_PAGE" "application/schema+json" "schema/*.json"
  pass "$CC_PAGE" "" "agent-kit/*" "studio/*" "llms.txt" "robots.txt"
  # Includes after NEVER on purpose (as in the site pass 6b): only these Markdown files get through.
  tree_up --exclude "*" "${NEVER[@]}" "${DOC_INCLUDES[@]}" --include "agent-kit/*.md" --cache-control "$CC_PAGE" --content-type "text/markdown; charset=utf-8" "${COMMON[@]}"
  # Downloads: CLI package tarball (npm pack tools/le-cli), agent-kit zip, MCP config. Built into dist/agent-downloads/
  # by node scripts/build-agent-downloads.js (or node scripts/build.js --agent-downloads).
  AD="dist/agent-downloads"
  if [ -d "$AD" ]; then
    echo "-- agents downloads: $AD -> $DEST/downloads/"
    # Last line of defence: refuse to publish a CLI package that holds secrets, local scratch or build output.
    if [ -f "$AD/justedit-cli.tgz" ]; then
      tar --force-local -tzf "$AD/justedit-cli.tgz" > "$AD/.list.part" || { echo "Refused: cannot list $AD/justedit-cli.tgz" >&2; exit 1; }
      node -e "require('./scripts/build-agent-downloads.js').assertClean(require('fs').readFileSync(process.argv[1],'utf8').split(/\r?\n/).filter(Boolean))" "$AD/.list.part" \
        || { rm -f "$AD/.list.part"; echo "Refused: $AD/justedit-cli.tgz contains forbidden files. Rebuild with node scripts/build-agent-downloads.js." >&2; exit 1; }
      rm -f "$AD/.list.part"
    fi
    run "${AWS[@]}" s3 sync "$AD" "$DEST/downloads/" --exclude "*.part" --cache-control "$CC_CODE" "${COMMON[@]}"
  else
    echo "Warning: no $AD (CLI tarball, agent-kit zip, mcp.json); /downloads/ not updated." >&2
  fi
  AGENTS_SW="dist/agents/sw.js"
  if [ -f "$AGENTS_SW" ]; then
    echo "-- agents worker: $AGENTS_SW -> $DEST/sw.js"
    run "${AWS[@]}" s3 cp "$AGENTS_SW" "$DEST/sw.js" --cache-control "$CC_PAGE" --content-type "text/javascript; charset=utf-8" "${COMMON[@]}"
  else
    echo "Error: no $AGENTS_SW. Run node scripts/build.js first (it writes the studio-only worker)." >&2
    exit 1
  fi
  # The agents landing (not the site's home page): the copy-paste block for each coding agent (scripts/build-agent-quick.js).
  AGENTS_HOME="dist/agents/index.html"
  if [ -f "$AGENTS_HOME" ]; then
    echo "-- agents landing: $AGENTS_HOME -> $DEST/index.html"
    run "${AWS[@]}" s3 cp "$AGENTS_HOME" "$DEST/index.html" --cache-control "$CC_PAGE" --content-type "text/html; charset=utf-8" "${COMMON[@]}"
  else
    echo "Error: no $AGENTS_HOME. Run node scripts/build.js first (it writes the agents landing)." >&2
    exit 1
  fi
  if [ "$DELETE" = 1 ]; then
    echo "== Removing agent files that are no longer shipped (models/ and downloads/ are kept)"
    KEEP_PRO=()
    [ "${#PRO_MISSING[@]}" -gt 0 ] && KEEP_PRO=(--exclude "assets/models/pro/*")
    [ "$UPSCALE_MISSING" = 1 ] && KEEP_PRO+=(--exclude "assets/models/upscale/*")
    AI=(); for p in "${AGENT_INCLUDE[@]}"; do AI+=(--include "$p"); done
    run "${AWS[@]}" s3 sync . "$DEST" --exclude "*" "${AI[@]}" "${NEVER[@]}" "${KEEP_PRO[@]}" --exclude "models/*" --exclude "downloads/*" --exclude "sw.js" --exclude "index.html" "${COMMON[@]}" --size-only --delete
  fi
fi

if [ "$TARGET" = site ]; then
echo "== Uploading to $DEST$([ "$DRY" = 1 ] && echo ' (dry run)')"
# 1. Long-lived files whose content never changes under the same name.
# Photos, images and fonts are not hash-named and do change in place: a month, and invalidated below.
pass "$CC_MONTH" "" "assets/fonts/*"
images_up "$CC_MONTH" "assets/photos/*" "assets/img/*"
# AI models. The offline downloads (assets/data/packs.json) fetch these small ones from this site, so they stay. The large
# ones (cut-out "pro", object finder, word search; 830 MB) download from Hugging Face, then from agents.justedit.io,
# which keeps the one S3 copy (--target agents): never a second copy here. The OCR data, the PaddleOCR dictionaries and
# the embedder's vocab.txt go up in runtime_assets_up. tests/infra-deploy.test.js checks nothing a pack needs is missing.
pass "$CC_YEAR" "application/octet-stream" "assets/models/u2net*.onnx" "assets/models/maps/*.onnx" "assets/models/upscale/*.onnx"
pass "$CC_YEAR" "application/wasm" "*.wasm"
pass "$CC_MONTH" "text/javascript; charset=utf-8" "*.mjs"
# 2. Vendor libraries, icons and screenshots: a month (names are stable, so not immutable).
pass "$CC_MONTH" "" "assets/vendor/*" "assets/icons/*"
# 3. Graphics data (icon packs, collage layouts): a day, then revalidate in the background.
runtime_assets_up
# 4. Code.
pass "$CC_CODE" "" "assets/js/*" "assets/css/*"
engine_switch
# Page scripts and styles that sit next to their page.
pass "$CC_CODE" "text/javascript; charset=utf-8" "fonts/*.js" "photo-privacy/*.js" "verify/*.js"
pass "$CC_CODE" "text/css; charset=utf-8" "fonts/*.css"
# 5. Example files people can download (the embed demo loads its designs from here).
pass "$CC_CODE" "application/json" "examples/*.json"
pass "$CC_CODE" "application/vnd.justedit.recipe+json" "*.jerecipe"
pass "$CC_CODE" "application/vnd.justedit.pack+zip" "*.jepack"
pass "$CC_CODE" "application/vnd.localeditor.workflow+json" "*.leworkflow"
pass "$CC_CODE" "application/vnd.localeditor.project+zip" "*.leproject"
# 6. Pages and site files: always revalidate. The three app manifests (docs/INSTALL.md) need their own type.
pass "$CC_PAGE" "application/manifest+json" "manifest.webmanifest" "manifest-*.webmanifest"
pass "$CC_PAGE" "" "*.html" "robots.txt" "sitemap.xml" "llms.txt" "*.ico"
# 6b. Published guides for people and agents, at their repository paths (llms.txt links them): the agent guide, the
#     format specs and the agent kit as plain Markdown, and the JSON Schema at its $id URL. The includes come after
#     NEVER on purpose, so only these Markdown files are let through; every other docs/ and *.md file stays private.
echo "-- $CC_PAGE (text/markdown): agent guide, format specs, agent kit"
tree_up --exclude "*" "${NEVER[@]}" "${DOC_INCLUDES[@]}" --include "agent-kit/*.md" \
  --cache-control "$CC_PAGE" --content-type "text/markdown; charset=utf-8" "${COMMON[@]}"
#     The same guides as web pages (/docs/ and /docs/<slug>/, scripts/build-docs.js). NEVER excludes docs/*, so each
#     generated page is let through by name after it; nothing else in docs/ goes up this way.
DOC_PAGES=(--include "docs/index.html")
for u in $(node -e "require('./scripts/build-docs.js').pages().forEach((u) => console.log(u))"); do
  [ "$u" = "docs/" ] || DOC_PAGES+=(--include "${u}index.html")
done
echo "-- $CC_PAGE (text/html): docs pages"
tree_up --exclude "*" "${NEVER[@]}" "${DOC_PAGES[@]}" \
  --cache-control "$CC_PAGE" --content-type "text/html; charset=utf-8" "${COMMON[@]}"
pass "$CC_PAGE" "" "agent-kit/*"
pass "$CC_PAGE" "application/schema+json" "schema/*.json"
# 6c. The template catalog: shards, then its pointer (after the code that reads it, before the worker).
catalog_up
# 7. The service worker last: browsers check it for updates and it must point at files that exist.
pass "$CC_PAGE" "text/javascript; charset=utf-8" "sw.js"

if [ "$DELETE" = 1 ]; then
  echo "== Removing files that are no longer part of the site"
  # Files already uploaded above have the same size, so this pass only deletes (and uploads any file no class matched).
  KEEP_PRO=()
  [ "${#PRO_MISSING[@]}" -gt 0 ] && KEEP_PRO=(--exclude "assets/models/pro/*")
  [ "$UPSCALE_MISSING" = 1 ] && KEEP_PRO+=(--exclude "assets/models/upscale/*")
  run "${AWS[@]}" s3 sync . "$DEST" --delete "${NEVER[@]}" "${KEEP_PRO[@]}" "${COMMON[@]}" --size-only
fi

fi # TARGET=site

if [ "$TARGET" = templates ]; then
  # Templates only (docs/TEMPLATE-CATALOG.md section 5): what a card needs first, then the catalog that lists it.
  echo "== Publishing templates to $DEST$([ "$DRY" = 1 ] && echo ' (dry run)')"
  pass "$CC_DATA" "application/json" "$TPL/index.json" "$TPL/t/*.json"
  pass "$CC_DATA" "image/webp" "$TPL/previews/*.webp"
  catalog_up
fi

if [ "$MODELS" = 1 ]; then
  MB="dist/models-backup/models"
  if [ ! -d "$MB" ]; then echo "No $MB. Run node scripts/models-backup.js first." >&2; exit 1; fi
  echo "== Model backups -> $DEST/models/ (one year, immutable; never deleted by this script)"
  run "${AWS[@]}" s3 sync "$MB" "$DEST/models/" --exclude "*.part" --exclude "manifest.json" \
    --cache-control "$CC_YEAR" --content-type application/octet-stream --size-only "${COMMON[@]}"
  if [ -f "$MB/manifest.json" ]; then
    run "${AWS[@]}" s3 cp "$MB/manifest.json" "$DEST/models/manifest.json" --cache-control "public, max-age=300" --content-type application/json "${COMMON[@]}"
  fi
fi

if [ -n "$DIST" ]; then
  echo "== Invalidating CloudFront ($DIST): short-cached paths only"
  # Pages are no-cache and /studio/* is capped at 60 s at the edge, so these paths cover what visitors fetch first.
  # Models and wasm are never invalidated (content-addressed). Photos, images and fonts are: one wildcard path each.
  # Each path counts once for billing (the first 1000 paths a month are free).
  if [ "$TARGET" = engine ]; then
    INV=("/assets/engine/engine.json")
  elif [ "$TARGET" = templates ]; then
    # Shards are new names (nothing to invalidate); index.json, designs and thumbnails may change in place.
    INV=("/$TPL/catalog.json" "/$TPL/index.json" "/$TPL/t/*" "/$TPL/previews/*")
  elif [ "$TARGET" = agents ]; then
    INV=("/studio/*" "/sw.js" "/manifest*" "/llms.txt" "/agent-kit/*" "/docs/*" "/schema/*" "/downloads/*"
         "/assets/js/*" "/assets/css/*" "/assets/data/*" "/assets/i18n/*" "/assets/media/*" "/assets/photos/*" "/assets/img/*" "/assets/fonts/*" "/assets/engine/engine.json")
    if [ "$MODELS" = 1 ]; then INV+=("/models/manifest.json"); fi
  else
  INV=("/" "/index.html" "/404.html" "/offline.html" "/sw.js" "/manifest*" "/robots.txt" "/sitemap.xml" "/llms.txt"
       "/studio/*" "/pdf-studio/*" "/embed/*" "/assets/js/*" "/assets/css/*" "/assets/data/*" "/assets/i18n/*"
       "/assets/photos/*" "/assets/img/*" "/assets/fonts/*" "/assets/media/*" "/assets/icons/*" "/assets/engine/engine.json")
  fi
  if [ "$DRY" = 1 ]; then
    printf '  would run:'; printf ' %q' "${AWS[@]}" cloudfront create-invalidation --distribution-id "$DIST" --paths "${INV[@]}"; printf '\n'
  else
    # Git Bash on Windows rewrites arguments that start with / into Windows paths; these settings stop that.
    MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' run "${AWS[@]}" cloudfront create-invalidation --distribution-id "$DIST" --paths "${INV[@]}" --query 'Invalidation.Id' --output text
  fi
fi
echo "== Done$([ "$DRY" = 1 ] && echo ' (dry run: nothing was changed)')"
