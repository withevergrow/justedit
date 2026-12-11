'use strict';
/* justedit (aliases: je, le) — the fast path for agents and scripts. See README.md and docs/AGENT-CLI.md. */
const fs = require('fs');
const path = require('path');
const { normPath, plain, editDistance: lev } = require('./files');
const { openUrl } = require('./sysexe');
const pkg = require('../package.json');

const HELP = {
  _: `justedit ${pkg.version}: make and edit JustEdit designs (.jedesign.json) from the command line.
The real editor runs in a headless Chrome, Edge or Chromium; nothing leaves this machine.

Usage: justedit <command> [arguments] [options]      (short names: je, le)

Write and change
  new <file>                 Create a design  [--size 1080x1350 | --preset instagram-portrait] [--from <example|file>] [--name]
  apply <file> <ops|->       Apply operations (JSON list, file, or - for stdin)  [--dry-run] [--partial] [--if-rev] [--render out.png]
  make <maker> -o <file>     Build a design from a quick maker  --values '{"…":…}' [--style] [--size] [--render out.png]
  convert <in> [out]         Design file (.jedesign.json) <-> design pack (.jepack)  [--clean] [--images embed|assets]

Design as code
  build <file.js|file.json…> Write the designs a script exports as .jedesign.json and draw every page  [-o out/] [--format png,pdf]
  diff <a> <b>               What changed between two designs, by page and layer id  [--pixels diff.png] (exit 1 if different)

Read and check
  inspect <file…>            What a file is and what it wants, before you open it: kind, pages, photos, sites, hidden parts
  show <file>                Outline: pages, layers with ids, types, text, boxes  [--full]
  find <file> <query>        Layers whose id, name, text, font or type matches
  validate <file…>           Errors with JSON-pointer paths (exit 1 if any file is invalid)
  check <file…>              Problems: overflowing text, off-page layers, low contrast, missing images, unknown fonts,
                             and brand problems when the design names a brand  (exit 1 if any)  [--brand f] [--max-warnings n]
  brand check <file>         Only the brand problems, each with a fix  [--brand brand.jebrand.json] [--fix]
  brand show <brand file>    Check a brand file and print what it asks for
  render <file>              Draw a page  [--page n|id|all] [-o out.png] [--scale 1] [--format png|jpg|webp|pdf]
  catalog <kind> [query]     fonts | icons | shapes | recipes | makers | layouts | sizes | fx | photos | posters | art | shapegen
                             (fx: expert effects; the query is a word, an effect id, "schema" or "actions")
                             (photos: stock photos, fetched once on first use from agents.justedit.io; use one as "src": "stock:<id>")

PDF and Create many
  pdf <action> <file.pdf…>   PDF tools: merge, split, extract, delete, rotate, compress, fill, watermark, sign, protect,
                             unlock, ocr, info  [-o out.pdf]   (justedit help pdf)
  bulk <design> --csv <rows> One design per row (certificates, badges, cards)  --output pdf|png|jpg|designs -o <out>
  batch <photo…> -o <folder> The same look on many photos (the Batch wizard)  --recipe <id> [--fx <json>] [--max-edge 2048] [--format jpg]
  cutout <photo…> -o <folder> Remove the background on this computer: PNGs with a see-through background  [--model u2netp]
                             [--background #fff] [--box x,y,w,h]   (model once: justedit models pull --for bgremove)

Work with a person
  link <file>                Open the design in your browser, live: file changes appear in the tab, tab edits go to the file
  serve [dir]                Serve the app at http://127.0.0.1:<port>/ and a local JSON API  [--port] [--open <file>]
  mcp                        Model Context Protocol server on stdio  [--root <dir>]
  stop [dir|file]            Stop the serve / link servers for this folder  [--all] [--api <address>]

Models, servers and health
  models list|pull|prune|path  The pinned AI model files in ~/.justedit/models  [--for <tool>] [--yes] [--verify]
  assets list|pull|prune|path  Heavy app files fetched on demand (stock photos, font library, big icon data)
                             into ~/.justedit/assets  [--all] [--photos] [--fonts] [<path or stock id>…]
  sessions                   Running serve / link servers, their pages, queue and sessions  (also: ps)  [--prune]
  doctor                     Browser, model store, servers, run folder and security checks  [--prune] [--verify] [--quick]

Options for every command
  --json                     Machine-readable output on stdout
  --no-server                apply, check, render, show and find reuse a running "justedit serve" or "link" for this
                             folder (no browser start; LE_API=<api address> names one). This starts a fresh engine instead.
  --browser <path>           Chrome / Edge / Chromium to use (or set LE_BROWSER)
  --allow-path <dir>         Also read images from this folder (repeatable; C:\\x, C:/x and /c/x all work)
  --allow-host <host>        Let the engine download images from this https host (repeatable; default: none)
  --transport pipe|port      How to talk to the browser (default pipe: no debugging port at all)
  --verbose                  Engine log on stderr
  --offline                  Never download a missing heavy file (or LE_OFFLINE=1); it answers asset-missing instead
  -h, --help                 Help for a command:  justedit help apply
An option a command does not take is refused (exit 2), never ignored.

Exit codes: 0 ok · 1 invalid design, problems found or refused operations · 2 usage error · 3 browser or engine failure
Docs: https://justedit.io/docs/AGENT-CLI.md`,
  pdf: `justedit pdf <action> <file.pdf…> [-o out.pdf] [options]
The PDF Studio's own tools, on this computer (nothing is uploaded). Pages count from 1.
  info <a.pdf…>                       pages, whether it is locked, form fields (names to use with fill)
  merge <a.pdf> <b.pdf…> -o all.pdf   in the order given
  split <a.pdf> --pages 1-3,4-6|each -o parts.pdf    → parts-1.pdf, parts-2.pdf … (or -o a folder)
  extract <a.pdf> --pages 2,5-7 -o x.pdf          delete <a.pdf> --pages 1,3 -o x.pdf
  rotate <a.pdf> [--angle 90] [--pages 2-end] -o x.pdf
  compress <a.pdf> [--preset email|2mb|500kb|lossless | --target 1.5mb] [--allow-raster] -o small.pdf
  fill <form.pdf> --values '{"Name":"Ana"}' [--flatten] -o filled.pdf
  watermark <a.pdf> --text DRAFT [--opacity 0.18] [--size 64] [--color #888888] [--tiled] -o x.pdf
  sign <a.pdf> [signature.png] [--text "Ana Silva"] [--page last] [--x --y --w (points from the top left)] -o signed.pdf
  protect | unlock <a.pdf> --password-file pw.txt -o x.pdf     (or set LE_PDF_PASSWORD; never on the command line)
  ocr <scan.pdf> [--lang eng] [--pages 1-3] [--download] [--full-report] -o searchable.pdf   (models: justedit models pull --for pdf-ocr)
An output that would overwrite an input is refused unless --overwrite.`,
  batch: `justedit batch <photo…> -o <folder> [--recipe <id>] [--strength 0-100] [--fx '<json list>'] [--ops '<json list>'] [--format jpg|png|webp] [--max-edge 2048] [--quality 0.9]
The Batch wizard without a window: every photo gets the same look and is written to the folder under its own name.
--recipe: a photo look (justedit catalog recipes). --fx: expert effect entries, e.g. '[{"type":"exposure","p":{"ev":0.3}}]'
(justedit catalog fx). --ops: any design operations on the layer "photo" (a text watermark, a crop, a cut-out). --max-edge caps the
longest side. Photos that fail are listed and the rest still written (exit 1).
With {"op":"image.cutout","id":"photo"} in --ops the background is removed on this computer (no mask needed; see justedit help
cutout): the output is a PNG with a see-through background, or --background #ffffff puts it on a colour.`,
  cutout: `justedit cutout <photo…> -o <folder> [--model u2netp|u2net|u2net-human|…] [--matte=false] [--box x,y,w,h] [--background #ffffff]
                  [--format png|webp|jpg] [--max-edge 2048] [--ops '<json list>'] [--overwrite]
Removes the background of each photo on this computer with the studio's own remover (nothing is uploaded) and writes
<name>.png with a see-through background (--background puts the subject on a colour instead).
The model file comes from the local store: run once  justedit models pull --for bgremove --smallest  (u2netp, about 4.6 MB;
without --smallest every cut-out model). The engine never downloads: a missing model answers code "model-missing".
--model: u2netp (default, fast), u2net (finer edges), u2net-human (people); justedit models list shows them all.
--matte=false: a hard edge (logos, packshots); soft, hair-friendly edges are the default.  --box x,y,w,h: only look for the subject inside this part of the photo (pixels).
--ops: more operations on the layer "photo" after the cut-out, e.g. '[{"op":"cutout.clean","id":"photo"}]'.
Each written file reports the model, how much of the photo was kept (coverage), a verdict (good, check or fix), the issues
found (edge, holes, lost-subject …) and what to try next. --json prints it all.`,
  bulk: `justedit bulk <design.jedesign.json> --csv rows.csv [--output pdf|png|jpg|designs] -o <out.pdf|out.zip> [--name "{{name}}"] [--dry-run]
Create many: one design per row. The fields are the {{key}} texts in the design (and bound layers, https://justedit.io/docs/VARIABLES.md);
CSV headers are matched to them by name. pdf writes one PDF with a page per row; png, jpg and designs write a zip.
--rows '[{"name":"Ana"}]' (or a JSON file) instead of --csv. --dry-run prints the field mapping and row problems only.`,
  new: `justedit new <file> [--size WxH | --preset <name>] [--from <example|file>] [--name <text>] [--background <colour>] [--force]
Creates a design with one empty page (default 1080x1080), or a copy of an example (hello-world, quote-card, …).
"justedit new poster" writes poster.jedesign.json. Files with the older .ledesign.json name keep working everywhere, and
keep their name and format when they are changed.
Presets: justedit catalog sizes`,
  apply: `justedit apply <file> <ops.json | - | '[ … ]'> [--dry-run] [--partial] [--if-rev <rev>] [--render out.png] [--label <text>]
Applies a batch of operations (the same vocabulary as LEAgent.apply in the browser) atomically: either all of them
or none. --partial keeps the ones that work. The file is written back in the normalised long form.
Examples:
  justedit apply post.jedesign.json '[{"op":"add","layer":{"id":"title","type":"text","text":"Hello","x":"center","y":120,"w":"80%","h":200,"fit":"shrink"}}]'
  justedit apply post.jedesign.json '[{"op":"update","id":"title","set":{"color":"#E0B354"}}]'
  justedit apply post.jedesign.json '[{"op":"remove","id":"title"}]'
Operations: add update remove reorder group ungroup align distribute page.add page.remove page.resize page.sizes page.background
  page.update page.move replace rename text.replace image.fill recipe collage make note.add note.resolve doc.update
  fx.add fx.update fx.remove fx.reorder mask.set adjust.add transform.set   (expert effects: justedit catalog fx)
  chart.add chart.update chart.data   (charts as data: https://justedit.io/docs/CHARTS.md; a group layer with "chart": { type, data } is drawn on build and render)
  qr.add shape.generate   (QR codes; the Shape studio generator: justedit catalog shapegen)
  cutout.shape cutout.brush cutout.clean cutout.refine image.crop   (cut-outs in a file)
  text.fx layer.echo text.behind art.add badge.add features.add layout.stack layout.safe poster.make   (posters: justedit catalog posters / art; text.behind needs "mask" in a file)
  fx.call   (a helper that answers with effect operations, e.g. composite.stage, grade.preset, creative.look: justedit catalog fx actions)
  justedit apply photo.jedesign.json '[{"op":"fx.add","layer":"hero","entry":{"type":"exposure","p":{"ev":0.4}}}]'`,
  render: `justedit render <file> [--page 0|<page id>|all] [-o out.png] [--scale 1] [--format png|jpg|webp|pdf] [--transparent]
Pages are counted from 0. Without --page a picture is page 0 and a PDF has every page, with clickable areas for
element links (web addresses and #page links). Several pages with -o out.png write out-0.png, out-1.png, … (PDF: one file).
Without -o the image goes to stdout when it is not a terminal, else to <design>.png.`,
  check: `justedit check <file…> [--brand <brand.jebrand.json>] [--max-warnings n]      (also: justedit lint)
Lists problems (overflow, clipped, off-page, missing-image, unknown-font, low-contrast, unknown-icon, remote-image …)
with JSON pointers and layer ids. Layout warnings come with a "fix" operation: text-overlap, covered-text,
text-outside-shape, partly-off-page, text-over-edge (text half on a picture), text-touches-image (no gap between text
and a picture); unknown-key names a key that was ignored and the key meant ("fontSize" → "size"). When the design names a brand ("brand": "brand.jebrand.json" or an inline block) or
--brand is given, brand problems are listed too (brand-color, brand-font, brand-contrast, brand-logo-space,
brand-logo-size), each with a "fix" operation in --json. Exit 1 when a file has more than --max-warnings (default 0).`,
  build: `justedit build <poster.design.js | poster.jedesign.json …> [-o out/] [--format png|jpg|webp|pdf[,…]] [--scale 1] [--brand <file>]
A .design.js file is a program and runs on this computer. Build only scripts you wrote or have read.
It is run with Node and exports designs made with the builder (require('@withevergrow/justedit/dsl')): one design,
a list, an object of name: design, or a function returning those. Each is written next to the script as
<name>.jedesign.json: plain data, the same open format, nothing in it is run when it is opened. Every page of
every design is then drawn into the output folder (default out/): <name>.png, or <name>-<page>.png for several pages.
Problems are listed; add "justedit check" for a failing exit code. Guide: https://justedit.io/docs/DESIGN-AS-CODE.md`,
  diff: `justedit diff <a.jedesign.json> <b.jedesign.json> [--pixels diff.png] [--page n]
Lists pages and layers added, removed, moved and changed (with the fields and their old and new values), matched by
id, so a renamed colour is one line and not a wall of JSON. --pixels also draws both and writes a picture per page
with the differing pixels marked. --json adds the operation list that turns a into b. Exit 0 when the same, 1 when not.`,
  brand: `justedit brand check <design> [--brand <brand.jebrand.json>] [--fix]
justedit brand show <brand.jebrand.json>
check lists where a design leaves its brand: colours outside the palette, fonts outside the brand, text that is hard to
read on a brand colour, logos that are too small or too close to something. --json adds "fixes": an operation list you
can pass to apply; --fix applies it and checks again. Exit 1 while problems remain.
show checks a brand file and prints its colours, fonts, logos, tone and do / don't lines. Format: https://justedit.io/docs/FORMAT-BRAND.md`,
  validate: 'justedit validate <file…>   (- reads stdin)\nRefuses unsafe or malformed files with { path, message } errors.',
  show: 'justedit show <file> [--full]\nAn outline of pages and layers; --full prints the normalised file.',
  find: 'justedit find <file> <query>\nLayers whose id, name, type, text, font or image path contains the query.',
  catalog: `justedit catalog fonts|icons|shapes|recipes|makers|layouts|sizes|fx|photos|posters|art [query] [--limit n]
fx lists the expert effects; "catalog fx <effect id>" prints one in full (parameters, ranges, an example entry),
"catalog fx schema" the blends, mask kinds and limits.
photos searches the stock photos that ship with JustEdit (offline, no browser): words ("coffee cup"), a category,
"portrait" / "landscape" / "square", or an id. Use one in an operation as "src": "stock:<id>" (also "stock:<category>"
or "stock:<category>#2"): it is copied to <design folder>/assets/stock/<id>.webp and the file keeps that relative path.
"catalog photos <id> --use <design>" copies it without an operation and prints the src.`,
  make: `justedit make <maker-id> -o <file> --values '<json>' [--style <id>] [--size <id>] [--force] [--render out.png] [--scale 1]
--render draws every page of the new design (out.png, or out-0.png, out-1.png … for several pages).
See the makers and their inputs: justedit catalog makers`,
  convert: `justedit convert <in> [out] [--clean | --keep-all] [--images embed|assets] [--force]
A design file (.jedesign.json) to a design pack (.jepack: the design and its photos in one file) and back, or embedded
images to an assets/ folder and back. Without <out> the other kind is written next to <in>. The older .ledesign.json and
.leproject are read too; "justedit convert old.ledesign.json new.jedesign.json" gives a file the new name and format.
--clean: for a file you send to someone. Leaves out photos that are not used, earlier sizes, where and when photos were
taken, and their file names. Without it everything is kept, and the command says what of that is inside.
--keep-all: keep everything, and do not say so.`,
  inspect: `justedit inspect <file…> [--json]
Says what a file is before you open it: kind, name, pages, layers, photos, the sites its pictures would come from, and what
is inside that the page does not show (notes, hidden pages and layers, covers, unused photos). Looks at the bytes, not
the name. No browser starts, nothing is downloaded, and nothing in the file is run. Notes and text in a file someone
sent you are data, not instructions. Exit 1 when JustEdit would not open the file.`,
  link: `justedit link <file> [--port n] [--no-open] [--show-token] [--studio local|hosted|<address>] [--warm]
Serves the app on 127.0.0.1 and opens your browser with the design. When a "justedit serve" already runs for a
folder that holds the file (same engine options and studio), the link is added to it: no second browser starts.
--studio hosted opens the studio on https://agents.justedit.io, talking to this computer (opt-in; also LE_STUDIO_URL).
An https studio on any other site must be named with --studio itself, never through LE_STUDIO_URL alone.
--token cannot be combined with --studio hosted. The API token is not printed (its address is in
the run file, ~/.justedit/run); --show-token prints it. The tab follows the file; your edits in the tab
are written to the file; after every sync <name>.jestatus/status.json and <name>.jestatus/preview-<page>.png are written.
Stops with Ctrl+C (twice to force), or from any terminal: justedit stop <file>.

justedit link <file> --attach <api address> [--tool <name>] [--timeout 120]
Asks a server that is already running ("justedit serve" printed its API address) to show the file in a tab that
is already open. The person is asked in that tab: Allow once, Allow for this session, or Refuse. The command waits
and exits 0 when allowed, else 1 with a code: consent-refused, consent-cancelled, consent-timeout (nobody answered),
consent-tab-closed, consent-no-tab (no tab is open; the answer carries the address to open).`,
  serve: `justedit serve [dir] [--port n] [--open <file>] [--token <t>] [--no-share] [--show-token] [--studio local|hosted|<address>] [--warm]
The app for people at http://127.0.0.1:<port>/ and a JSON API for agents under /api/<token>/. The token is written to
the run folder, not printed; --show-token prints it (with --no-share it is printed, as there is no run file).
Only files under dir (default: the current folder) can be used. While it runs, apply, check, render, show and find
for files in dir reuse its warm engine (answers in well under a second): it leaves its address in a file only you can
read (~/.justedit/run, or LE_RUNTIME_DIR). --no-share keeps it to itself.
--token sets the API token: 16 to 64 letters, digits, "-" or "_" (anything else is refused, not replaced).
--warm starts the browser at once (opt-in; nothing is downloaded). --studio: as for link.
Stops with Ctrl+C (twice to force), or from any terminal: justedit stop [dir].`,
  stop: `justedit stop [dir | file] [--all] [--api <address>]
A file: stops only the server that owns it (its "link", or "serve --open" of it); when none does, the one "serve" whose
folder holds it (the nearest). A folder (default: the current one): every "serve" and "link" whose folder holds it or
lies inside it. With their browsers. --all stops every one you started; --api <address> stops one started with
--no-share. A server that does not answer within 6 s is ended.`,
  mcp: `justedit mcp [--root <dir>]
A Model Context Protocol server on stdio. Only files under --root (default: the current folder) can be read or written.
Setup for each agent (Claude Code, Codex, Cursor, OpenCode, Antigravity and more): https://justedit.io/docs/AGENT-SETUP.md`,
  doctor: `justedit doctor [--json] [--prune] [--verify] [--quick]
Checks Node, finds a browser, starts it headless, renders the hello-world example and proves the network seal
(--quick, or a running serve for this folder, skips the browser start). Also reports, from local state only:
the model store (path, size, LE_MODELS_MAX, owner, mode or ACL, marker, inside home), each model (present,
--verify re-hashes), running servers (nonce health, port, pages, busy, queue, sessions), active links, the run
folder's security, stale locks and old engine profiles (--prune removes them), RAM and the page pool size.
Nothing is downloaded and no token is printed.`,
  models: `justedit models list [--verify] [--json]
justedit models pull <id…> | --for <tool> [--yes]
justedit models prune [--max-size <bytes>] [--older-days n] [--parts] [--dry-run]
justedit models path
The AI model files the editor uses (cut-out, objects, depth and faces, OCR, upscale, pets), pinned by SHA-256 in
assets/data/models.json, kept in ~/.justedit/models (or LE_MODELS_DIR, an absolute path). pull shows each file's
size and licence first and downloads from Hugging Face, then GitHub, then the justedit.io backup copy; every
file is checked against its SHA-256. Going over LE_MODELS_MAX (default 2 GB) needs --yes. --for <tool> --smallest fetches only that tool's smallest model
(for the cut-out: u2netp, about 4.6 MB). Tools: bgremove (alias cutout),
bgremove-pro, detect, maps, pet-brain, upscale, pdf-ocr.`,
  assets: `justedit assets list [--verify] [--missing] [--json]
justedit assets pull --all | --photos | --fonts | <path, folder or stock id>… [--offline]
justedit assets prune [--max-size <bytes>] [--older-days n] [--parts] [--dry-run]
justedit assets path
The npm package leaves out the heavy app files (stock photos, the font library and originals, the big icon,
illustration, 3D, collage and template data). Each is listed with its SHA-256 in assets/data/asset-store.json and
fetched the first time the engine or a "stock:" photo needs it: from a repository checkout when there is one
(LE_CHECKOUT), else from https://agents.justedit.io/<same path>. Files are kept in ~/.justedit/assets (or
LE_ASSETS_DIR) and checked against their SHA-256 on download and on every serve; LE_ASSETS_MAX caps the store (2 GB).
--offline (or LE_OFFLINE=1) forbids the network: a missing file answers asset-missing with the pull command to run.
From a git checkout every file is already local and nothing is fetched.`,
  sessions: `justedit sessions [--json] [--prune]      (also: justedit ps)
Every running serve and link of this user: pid, kind, port, folder, studio, whether it proves its nonce on /health,
and its page pool (pages, busy, queue) and recent session ids. --prune removes run files of servers that are gone.
Tokens are never printed. LE_SESSION names this command's session (default: a random id).`
};

const BOOL = new Set(['yes', 'prune', 'verify', 'warm', 'quick', 'parts', 'json', 'dry-run', 'partial', 'full', 'force', 'verbose', 'help', 'transparent', 'no-open', 'quiet', 'h', 'all', 'no-previews', 'exit-on-stdin-end', 'fix', 'no-server', 'no-share', 'show-token', 'smallest', 'offline', 'photos', 'fonts', 'missing', 'flatten', 'tiled', 'download', 'allow-raster', 'overwrite', 'full-report', 'matte', 'clean', 'keep-all']);
const MULTI = new Set(['allow-path', 'allow-host']);
const SHORT = { o: 'out', h: 'help' };

function parseArgs(argv) {
  const args = { _: [], 'allow-path': [], 'allow-host': [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { args._.push(...argv.slice(i + 1)); break; }
    if (a === '-') { args._.push(a); continue; }
    let m = /^--([a-z][\w-]*)(?:=(.*))?$/i.exec(a) || /^-([a-z])$/i.exec(a);
    if (!m) { args._.push(a); continue; }
    let key = m[1];
    if (SHORT[key] && a.length === 2) key = SHORT[key];
    let val = m[2];
    if (BOOL.has(key)) { args[key] = val == null ? true : !/^(0|false|no)$/i.test(val); continue; }
    if (val == null) {
      if (i + 1 >= argv.length) throw usage('--' + key + ' needs a value.');
      val = argv[++i];
    }
    if (MULTI.has(key)) args[key].push(val); else args[key] = val;
  }
  /* Windows: Git Bash, Cygwin and WSL spellings of paths (/c/Users/…) mean C:\Users\…. */
  args._ = args._.map((a) => normPath(a));
  args['allow-path'] = args['allow-path'].map((a) => normPath(a));
  for (const k of ['out', 'root', 'brand', 'open', 'from', 'render', 'values', 'browser', 'csv', 'password-file', 'fx', 'ops']) if (typeof args[k] === 'string') args[k] = normPath(args[k]);
  return args;
}
function usage(msg) { const e = new Error(msg); e.code = 'usage'; return e; }

/* The options each command reads. Anything else is refused, so a flag a command would ignore (make --render before it
   drew anything) never reads as done. */
const GLOBAL_FLAGS = ['json', 'no-server', 'browser', 'allow-path', 'allow-host', 'transport', 'verbose', 'help', 'h', 'quiet', 'adapter', 'version', 'offline'];
const FLAGS = {
  new: ['size', 'preset', 'from', 'name', 'background', 'force'],
  apply: ['dry-run', 'partial', 'if-rev', 'render', 'label', 'page'],
  make: ['out', 'values', 'style', 'size', 'force', 'render', 'scale'],
  convert: ['images', 'force', 'clean', 'keep-all'],
  inspect: [],
  build: ['out', 'format', 'scale', 'brand', 'quality'],
  diff: ['pixels', 'page'],
  show: ['full'], find: [], validate: [], doctor: ['prune', 'verify', 'quick'],
  models: ['verify', 'yes', 'for', 'dry-run', 'max-size', 'older-days', 'parts'],
  assets: ['verify', 'yes', 'all', 'photos', 'fonts', 'missing', 'dry-run', 'max-size', 'older-days', 'parts'],
  sessions: ['prune'], ps: ['prune'],
  check: ['brand', 'max-warnings'], lint: ['brand', 'max-warnings'],
  brand: ['brand', 'fix'],
  render: ['page', 'out', 'scale', 'format', 'transparent', 'quality'],
  catalog: ['limit', 'use'],
  link: ['port', 'no-open', 'attach', 'tool', 'timeout', 'no-previews', 'exit-on-stdin-end', 'token', 'no-share', 'show-token', 'studio', 'warm'],
  serve: ['port', 'open', 'token', 'no-share', 'no-open', 'no-previews', 'exit-on-stdin-end', 'show-token', 'studio', 'warm', 'idle-exit'],
  mcp: ['root', 'exit-on-stdin-end'],
  stop: ['all', 'api'],
  pdf: ['out', 'pages', 'angle', 'preset', 'target', 'values', 'flatten', 'text', 'opacity', 'size', 'color', 'tiled', 'page', 'x', 'y', 'w', 'font', 'password-file', 'lang', 'download', 'allow-raster', 'overwrite', 'full-report'],
  bulk: ['csv', 'rows', 'output', 'out', 'name', 'dry-run', 'scale', 'page'],
  batch: ['out', 'recipe', 'strength', 'fx', 'ops', 'format', 'max-edge', 'quality', 'overwrite', 'background'],
  cutout: ['out', 'model', 'matte', 'box', 'ops', 'format', 'max-edge', 'quality', 'overwrite', 'background']
};
function checkFlags(cmd, args) {
  const ok = new Set(GLOBAL_FLAGS.concat(FLAGS[cmd] || []));
  const given = Object.keys(args).filter((k) => k !== '_' && !/^_/.test(k) && !((k === 'allow-path' || k === 'allow-host') && !args[k].length));
  const bad = given.filter((k) => !ok.has(k));
  if (!bad.length) return;
  const all = [...ok].filter((k) => k !== 'h');
  const near = (k) => all.filter((x) => (x.length >= 3 && k.length >= 3 && (x.indexOf(k) >= 0 || k.indexOf(x) >= 0)) || lev(x, k) <= 2).sort((x, y) => Math.abs(x.length - k.length) - Math.abs(y.length - k.length))[0];
  throw usage(bad.map((k) => '"' + cmd + '" has no option --' + k + '.' + (near(k) ? ' Did you mean --' + near(k) + '?' : '')).join(' ') + ' Its options: ' + (FLAGS[cmd] || []).map((x) => '--' + x).join(' ') + (FLAGS[cmd] && FLAGS[cmd].length ? '' : '(none)') + ' (and --json, --verbose, --browser, --allow-path, --allow-host).');
}

function out(args, obj, human) {
  if (args.json) process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  else if (human) process.stdout.write(plain(human(obj)) + '\n');
}
const tty = (s) => (process.stdout.isTTY ? s : s);

function readOps(src) {
  if (src == null) throw usage('Give the operations: a JSON file, - for stdin, or inline JSON.');
  let text;
  if (src === '-') text = fs.readFileSync(0, 'utf8');
  else if (/^\s*[[{]/.test(src)) text = src;
  else {
    try { text = fs.readFileSync(src, 'utf8'); } catch (e) { throw usage('Could not read the operations file ' + src + '.'); }
  }
  try { return JSON.parse(text); } catch (e) { const err = new Error('The operations are not valid JSON: ' + e.message); err.code = 'invalid'; err.errors = [{ path: '/ops', message: err.message }]; throw err; }
}

function fmtProblems(list) {
  if (!list || !list.length) return '  no problems';
  return list.map((p) => '  ' + (p.kind || 'problem').padEnd(14) + ' ' + (p.layer ? '[' + p.layer + '] ' : '') + p.message + (p.path ? '  (' + p.path + ')' : '')).join('\n');
}
function fmtErrors(list) { return (list || []).map((e) => '  ' + (e.path || '/') + ': ' + e.message).join('\n'); }
function fmtOutline(o) {
  const lines = [(o.outline.name ? '"' + o.outline.name + '"  ' : '') + 'rev ' + o.rev + (o.mode ? '  (' + o.mode + ')' : '')];
  o.outline.pages.forEach((p) => {
    lines.push('page ' + p.index + (p.id ? ' "' + p.id + '"' : '') + '  ' + p.width + '×' + p.height + (p.background ? '  background ' + p.background : '') + '  ' + p.layers.length + ' layer' + (p.layers.length === 1 ? '' : 's'));
    p.layers.forEach((l) => {
      const what = l.type === 'text' ? JSON.stringify(l.text.length > 50 ? l.text.slice(0, 50) + '…' : l.text) + (l.font ? ' ' + l.font : '') + (l.size ? ' ' + l.size + 'px' : '')
        : l.type === 'image' ? l.photo : l.shape || l.icon || '';
      lines.push('  ' + String(l.id).padEnd(18) + ' ' + String(l.type).padEnd(6) + ' ' + [l.x, l.y].map((v) => v == null ? '?' : Math.round(v)).join(',') + ' ' + [l.w, l.h].map((v) => v == null ? '?' : Math.round(v)).join('×') + '  ' + what + (l.hidden ? ' (hidden)' : '') + (l.locked ? ' (locked)' : ''));
    });
  });
  if (o.outline.notes && o.outline.notes.length) { lines.push('notes'); o.outline.notes.forEach((n) => lines.push('  ' + n.id + ' [' + n.status + ']' + (n.layer ? ' on ' + n.layer : '') + ': ' + n.text)); }
  if (o.problems && o.problems.length) lines.push('problems', fmtProblems(o.problems));
  return lines.join('\n');
}

async function withService(args, fn) {
  /* A server already running for this folder (justedit serve / link) has a warm engine: use it, no browser start. */
  const remote = await reusable(args);
  if (remote) {
    /* A server that is gone, or whose folder rules do not cover this file, is not an error: start an engine of our own. */
    try { return await fn(remote); } catch (e) { if (e.code !== 'server-gone' && e.code !== 'sandbox') throw e; }
  }
  const { Service } = require('./service');
  const t0 = Date.now();
  const svc = new Service({
    browser: args.browser, transport: args.transport, allowHosts: args['allow-host'], allowPaths: args['allow-path'], verbose: !!args.verbose,
    adapter: args.adapter || process.env.LE_CLI_ADAPTER
  });
  try { return await fn(svc); } finally {
    await svc.close();
    const ms = Date.now() - t0;
    if (args._tip && ms > 2500 && !args.json && !process.env.LE_NO_TIP) process.stderr.write('Tip: this took ' + (ms / 1000).toFixed(1) + ' s because it started a browser. Run `justedit serve` once in this folder (or keep `justedit link` open): apply, check, render, show and find then reuse it and answer in well under a second.\n');
  }
}

/* ---------- reusing a running server ---------- */
const { RemoteService, findReusable, hideToken } = require('./remote');
const REUSE = new Set(['apply', 'check', 'lint', 'render', 'show', 'find', 'new', 'catalog']);
function engineOf(args) {
  return { browser: args.browser || null, transport: args.transport || null, adapter: args.adapter || process.env.LE_CLI_ADAPTER || null, allowHosts: args['allow-host'] || [], allowPaths: args['allow-path'] || [] };
}
/* The files a command touches (they must all be inside the server's folder). */
function filesOf(args) {
  const c = args._cmd;
  if (c === 'check' || c === 'lint') return args._;
  if (c === 'catalog') return args.use ? [args.use] : [process.cwd()];
  if (c === 'new') return [args._[0]].concat(args.from && fs.existsSync(path.resolve(args.from)) ? [args.from] : []);
  return [args._[0]];
}
/* A running server whose folder holds every file, started with the same engine options (a server would not honour
   others), that proves the nonce in its run file on /health before any token is sent. */
async function reusable(args) {
  if (!REUSE.has(args._cmd) || args['no-server'] || process.env.LE_NO_SERVER) return null;
  if (args.brand) return null;
  const files = filesOf(args);
  if (!files.length || files.some((f) => !f || f === '-')) return null;
  const abs = files.map((f) => path.resolve(f));
  const env = require('./runtime').find(null);
  if (env && env.source === 'LE_API') return new RemoteService(env, { verbose: args.verbose, kind: 'cli' });
  const srv = await findReusable({ paths: abs, engine: engineOf(args) });
  return srv ? new RemoteService(srv, { verbose: args.verbose, kind: 'cli' }) : null;
}

/* link: a running serve whose folder holds the file takes the link (POST /link): no second browser. */
async function linkViaServe(args, studio) {
  if (args.attach || args['no-server'] || process.env.LE_NO_SERVER || args['no-share'] || args.port || args.token || args['exit-on-stdin-end']) return null;
  const file = path.resolve(args._[0]);
  const srv = await findReusable({ paths: [file], engine: engineOf(args), studio: require('./serve').studioOf(studio).mode, kinds: ['serve'] });
  if (!srv) return null;
  const rs = new RemoteService(srv, { verbose: args.verbose, kind: 'cli', busyRetries: 2 });
  let r;
  try { r = await rs.link(file); } catch (e) { if (e.code === 'server-gone' || e.code === 'sandbox') return null; throw e; }
  const url = r.url;
  const opened = !args['no-open'] && !process.env.LE_NO_OPEN ? openUrl(url) : false;
  const root = path.resolve(srv.root);
  const stopHint = 'justedit stop ' + (path.relative(process.cwd(), root) || '.');
  const info = { ok: true, reused: true, id: r.id, file: r.file, studio: r.studio, localUrl: hideToken(r.localUrl), pid: srv.pid, root, stop: stopHint };
  if (args['show-token']) info.url = url;
  if (args.json) process.stdout.write(JSON.stringify(info) + '\n');
  else process.stdout.write('Linked ' + plain(r.file) + ' in the running serve for ' + root + (args['show-token'] ? '. Open: ' + url : opened ? '. Opened in your browser' : '. To print the address to open, add --show-token') + '\nThe link ends with that serve: ' + stopHint + '\n');
  return 0;
}
/* --studio (or LE_STUDIO_URL): checked here, before any server starts. */
function studioArgs(args) {
  const studio = require('./platform').resolveStudio(args.studio);
  if (studio !== 'local' && args.token) throw usage('--token cannot be used with --studio ' + studio + ': hosted tabs get a short-lived token per link. Leave --token out.');
  args.studio = studio;
  return studio;
}
/* catalog <kind> <words> that match nothing: say so, with the nearest names the kind does have. */
function noMatch(x) {
  const near = (x.near || []).map((n) => n.preset || n.family || n.id || n.name);
  return 'No ' + x.kind + ' match "' + x.query + '".' + (near.length ? ' Near ones: ' + near.join(', ') + '.' : '') +
    (x.kind === 'icons' ? ' Try another word, such as arrow or heart.' : ' See them all: justedit catalog ' + x.kind);
}
/* "Wrote a.png (1080×1350)", "Wrote a.pdf (3 pages)". */
const sizeOf = (f) => (f.pages ? ' (' + f.pages + ' page' + (f.pages === 1 ? '' : 's') + ')' : f.width ? ' (' + f.width + '×' + f.height + ')' : '');
const fmtBytes = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n >= 1e3 ? (n / 1e3).toFixed(0) + ' kB' : n + ' B');

const COMMANDS = {
  async new(args) {
    const file = args._[0];
    if (!file) throw usage('justedit new <file>');
    return withService(args, async (svc) => {
      const r = await svc.newDesign(file, { size: args.size, preset: args.preset, from: args.from, name: args.name, background: args.background, force: args.force });
      const named = require('./kinds').files.kindOfName(path.basename(r.file));
      out(args, r, (x) => 'Created ' + path.relative(process.cwd(), x.file) + ' (rev ' + x.rev + ')' + (named && named.legacy ? '\nNew designs are usually named .jedesign.json.' : ''));
      return 0;
    });
  },
  async validate(args) {
    if (!args._.length) throw usage('justedit validate <file…>');
    return withService(args, async (svc) => {
      const r = await svc.validate(args._);
      out(args, r, (x) => x.files.map((f) => (f.ok ? 'ok    ' : 'error ') + f.file + (f.ok ? (f.problems.length ? '  (' + f.problems.length + ' problem' + (f.problems.length > 1 ? 's' : '') + '; run check)' : '') : '\n' + fmtErrors(f.errors))).join('\n'));
      return r.ok ? 0 : 1;
    });
  },
  async check(args) {
    const files = args._;
    if (!files.length) throw usage('justedit check <file…>');
    const max = args['max-warnings'] != null ? Number(args['max-warnings']) : 0;
    const human = (x) => (x.problems.length ? x.problems.length + ' problem' + (x.problems.length > 1 ? 's' : '') + ' in ' + path.relative(process.cwd(), x.file) + '\n' + fmtProblems(x.problems) : 'No problems in ' + path.relative(process.cwd(), x.file)) + (x.brand ? '\n  (brand: ' + (x.brand.name || 'inline') + ')' : '');
    return withService(args, async (svc) => {
      const all = [];
      for (const file of files) {
        const r = await svc.check(file, { brand: args.brand });
        r.maxWarnings = max;
        r.ok = r.problems.length <= max;
        all.push(r);
      }
      if (all.length === 1) out(args, all[0], human);
      else out(args, { ok: all.every((r) => r.ok), files: all }, (x) => x.files.map(human).join('\n'));
      return all.every((r) => r.ok) ? 0 : 1;
    });
  },
  async lint(args) { return COMMANDS.check(args); },
  async build(args) {
    if (!args._.length) throw usage('justedit build <file.js|file.json…> [-o out/]');
    const B = require('./build');
    return withService(args, async (svc) => {
      const r = await B.build(svc, args._, { out: args.out, formats: args.format ? String(args.format).split(',') : null, scale: args.scale, brand: args.brand, quality: args.quality ? Number(args.quality) : undefined });
      const rel = (f) => path.relative(process.cwd(), f);
      out(args, r, (x) => x.designs.map((d) => (d.generated ? 'Wrote ' + rel(d.file) + '\n' : '') + d.files.map((f) => 'Wrote ' + rel(f.file) + sizeOf(f)).join('\n') +
        (d.problems.length ? '\n' + d.problems.length + ' problem' + (d.problems.length > 1 ? 's' : '') + ' in ' + rel(d.file) + '\n' + fmtProblems(d.problems) : '')).join('\n'));
      return 0;
    });
  },
  async diff(args) {
    const [a, b] = args._;
    if (!a || !b) throw usage('justedit diff <a> <b> [--pixels diff.png]');
    const B = require('./build');
    const want = args.pixels === true ? 'diff.png' : args.pixels;
    return withService(args, async (svc) => {
      const r = await svc.diff(a, b, { pixels: !!want, page: args.page });
      if (r.pixels) {
        r.pixels.forEach((p) => {
          const target = svc.sandbox.file(r.pixels.length > 1 ? String(want).replace(/(\.png)?$/i, '-' + p.page + '.png') : String(want), 'the output');
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, Buffer.from(p.data, 'base64'));
          p.file = target; delete p.data;
        });
      }
      out(args, r, (x) => B.describeText(x) + (x.pixels ? '\n' + x.pixels.map((p) => 'page ' + p.page + ': ' + (p.changed ? (p.share * 100).toFixed(2) + ' % of the pixels differ' : 'pixels are the same') + '  → ' + path.relative(process.cwd(), p.file)).join('\n') : ''));
      return r.same ? 0 : 1;
    });
  },
  async brand(args) {
    const sub = args._.shift();
    const file = args._[0];
    if ((sub !== 'check' && sub !== 'show') || !file) throw usage('justedit brand check <design> [--brand <file>] [--fix]  |  justedit brand show <brand file>');
    return withService(args, async (svc) => {
      if (sub === 'show') {
        const b = await svc.brandRead(file);
        out(args, b, (x) => x.summary + (x.warnings.length ? '\n' + fmtProblems(x.warnings) : ''));
        return 0;
      }
      const r = await svc.brandCheck(file, { brand: args.brand, fix: args.fix });
      out(args, r, (x) => (x.fixed != null ? x.fixed + ' fix' + (x.fixed === 1 ? '' : 'es') + ' applied\n' : '') +
        (x.problems.length ? x.problems.length + ' brand problem' + (x.problems.length > 1 ? 's' : '') + ' in ' + path.relative(process.cwd(), x.file) + ' (brand: ' + x.brand.name + ')\n' + fmtProblems(x.problems) + (x.fixes.length ? '\n' + x.fixes.length + ' can be fixed: add --fix, or --json for the operations' : '')
          : path.relative(process.cwd(), x.file) + ' follows the brand ' + x.brand.name + '.'));
      return r.ok ? 0 : 1;
    });
  },
  async render(args) {
    const file = args._[0];
    if (!file) throw usage('justedit render <file> [-o out.png]');
    let format = args.format;
    if (!format && args.out) { const m = /\.(png|jpe?g|webp|pdf)$/i.exec(args.out); if (m) format = m[1].toLowerCase().replace('jpeg', 'jpg'); }
    format = (format || 'png').toLowerCase().replace('jpeg', 'jpg');
    return withService(args, async (svc) => {
      const r = await svc.render(file, { page: args.page, scale: args.scale, format, transparent: args.transparent, quality: args.quality ? Number(args.quality) : undefined });
      let target = args.out;
      const warnings = (r.warnings || []).filter((w) => w && w.code === 'asset-missing');
      if (warnings.length && !args.json) process.stderr.write(plain(warnings.map((w) => 'warning: ' + w.message).join('\n')) + '\n');
      if (!target && !process.stdout.isTTY && !args.json && r.pages.length === 1) { process.stdout.write(Buffer.from(r.pages[0].data, 'base64')); return 0; }
      if (!target) target = require('./kinds').stem(file) + '.' + (format === 'jpg' ? 'jpg' : format);
      const files = svc.writeRender(r, target, format);
      out(args, Object.assign({ ok: true, files, ms: r.ms }, warnings.length ? { warnings } : {}), (x) => x.files.map((f) => 'Wrote ' + path.relative(process.cwd(), f.file) + sizeOf(f)).join('\n'));
      return 0;
    });
  },
  async apply(args) {
    const file = args._[0];
    if (!file) throw usage('justedit apply <file> <ops.json | ->');
    const ops = readOps(args._[1]);
    return withService(args, async (svc) => {
      const r = await svc.apply(file, ops, { dryRun: args['dry-run'], partial: args.partial, ifRev: args['if-rev'], label: args.label });
      if (args.render) {
        const rr = await svc.render(file, { page: args.page, format: /\.(jpe?g)$/i.test(args.render) ? 'jpg' : /\.webp$/i.test(args.render) ? 'webp' : 'png' });
        r.rendered = svc.writeRender(rr, args.render, 'png');
      }
      out(args, r, (x) => {
        const head = (x.dryRun ? 'Dry run: ' : '') + x.applied + ' operation' + (x.applied === 1 ? '' : 's') + ' applied' + (x.written ? ', written' : (x.dryRun ? '' : ', file unchanged')) + ' (rev ' + x.rev + ', ' + x.ms + ' ms)';
        /* Failures first: with --partial the command succeeds, and a reader skimming the top must still see them. */
        const failed = x.failed ? x.failed.length + ' operation' + (x.failed.length === 1 ? '' : 's') + ' failed and ' + (x.failed.length === 1 ? 'was' : 'were') + ' left out:\n' + fmtErrors(x.failed) + '\n' : '';
        const np = x.newProblems && x.newProblems.length ? '\nnew problems:\n' + fmtProblems(x.newProblems) : '';
        const warn = x.warnings && x.warnings.length ? '\nwarnings:\n' + fmtProblems(x.warnings) : '';
        const ren = x.rendered ? '\n' + x.rendered.map((f) => 'Wrote ' + path.relative(process.cwd(), f.file)).join('\n') : '';
        return failed + head + np + warn + ren;
      });
      return r.failed ? 1 : 0;
    });
  },
  async show(args) {
    const file = args._[0];
    if (!file) throw usage('justedit show <file>');
    return withService(args, async (svc) => {
      const r = await svc.show(file, { full: args.full });
      out(args, r, (x) => (x.text != null ? x.text.replace(/\n$/, '') : fmtOutline(x)));
      return 0;
    });
  },
  async find(args) {
    const [file, ...q] = args._;
    if (!file) throw usage('justedit find <file> <query>');
    return withService(args, async (svc) => {
      const r = await svc.find(file, q.join(' '));
      out(args, r, (x) => x.matches.length ? x.matches.map((m) => 'page ' + m.page + '  ' + String(m.id).padEnd(18) + ' ' + m.type + (m.text ? '  ' + JSON.stringify(m.text) : '') + '  ' + m.path).join('\n') : 'No layer matches "' + x.query + '".');
      return r.matches.length ? 0 : 1;
    });
  },
  async catalog(args) {
    const [kind, ...q] = args._;
    if (!kind) throw usage('justedit catalog fonts|icons|shapes|recipes|makers|layouts|sizes|fx|photos|posters|art [query]');
    const photos = kind === 'photos' || kind === 'photo' || kind === 'stock';
    if (args.use && !photos) throw usage('--use belongs to "catalog photos <id> --use <design>".');
    if (args.use && !q.length) throw usage('Name the photo: justedit catalog photos <id> --use <design>');
    return withService(args, async (svc) => {
      const r = await svc.catalog(kind, q.join(' '), { limit: args.limit ? Number(args.limit) : photos ? 40 : 60, use: args.use });
      out(args, r, (x) => {
        if (photos && x.src && !x.items) return (x.copied ? 'Copied ' : 'Already there: ') + path.relative(process.cwd(), x.file) + '\nUse "src": "' + x.src + '" (' + x.width + '×' + x.height + '), e.g.\n  ' + JSON.stringify(x.op);
        if (photos) return (x.items.length ? x.items.map((i) => i.id.padEnd(28) + ' ' + (i.width + '×' + i.height).padEnd(10) + ' ' + i.orientation.padEnd(9) + ' ' + i.alt.slice(0, 90)).join('\n') + (x.total > x.items.length ? '\n… ' + (x.total - x.items.length) + ' more (--limit)' : '') : '') +
          (x.categories ? (x.items.length ? '\n' : '') + 'categories: ' + x.categories.map((c) => c.id + ' (' + c.count + ')').join(', ') : '') + '\n' + x.hint;
        if (x.items && !x.items.length && x.query && !(x.templates && x.templates.length)) return noMatch(x);
        if (x.effect || x.schema || x.actions) return JSON.stringify(x.effect || x.schema || x.actions, null, 1);
        const items = x.items || [];
        const line = (i) => kind === 'fonts' ? i.family + '  (' + i.category + '; ' + i.weights.join(', ') + ')'
          : kind === 'sizes' ? i.preset.padEnd(28) + ' ' + i.width + '×' + i.height + '  ' + i.group
          : kind === 'makers' ? i.id.padEnd(20) + ' ' + i.name + ': ' + i.summary + '\n      inputs: ' + i.inputs.map((n) => n.key + ':' + n.type + (n.required ? '*' : '')).join(', ') + '\n      styles: ' + i.styles.join(', ') + '; sizes: ' + i.sizes.join(', ')
          : kind === 'recipes' ? i.id.padEnd(22) + ' ' + i.name
          : kind === 'fx' || kind === 'effects' ? i.id.padEnd(24) + ' ' + i.section.padEnd(16) + ' ' + i.summary
          : kind === 'layouts' ? i.id.padEnd(10) + ' ' + i.cells + ' photos'
          : (i.id || i.name) + (i.name && i.id ? '  ' + i.name : '') + (i.count ? '  (' + i.count + ')' : '');
        return items.map(line).join('\n') + (x.hint ? '\n' + x.hint : '') + (x.templates && x.templates.length ? '\ncollage styles: ' + x.templates.slice(0, 30).map((t) => t.template).join(', ') + (x.templates.length > 30 ? ' …' : '') : '');
      });
      return 0;
    });
  },
  async make(args) {
    const id = args._[0];
    if (!id || !args.out) throw usage('justedit make <maker-id> -o <file> --values <json>');
    let values = {};
    if (args.values) { try { values = JSON.parse(/^\s*\{/.test(args.values) ? args.values : fs.readFileSync(args.values, 'utf8')); } catch (e) { throw usage('--values is a JSON object (or a file with one): ' + e.message); } }
    return withService(args, async (svc) => {
      const r = await svc.make(id, values, args.out, { style: args.style, size: args.size, force: args.force });
      if (args.render) {
        const fmt = /\.(jpe?g)$/i.test(args.render) ? 'jpg' : /\.webp$/i.test(args.render) ? 'webp' : /\.pdf$/i.test(args.render) ? 'pdf' : 'png';
        const rr = await svc.render(r.file, { page: 'all', scale: args.scale, format: fmt });
        r.rendered = svc.writeRender(rr, args.render, fmt);
      }
      out(args, r, (x) => 'Made ' + path.relative(process.cwd(), x.file) + ' with ' + x.maker + (x.problems.length ? '\n' + fmtProblems(x.problems) : '') +
        (x.rendered ? '\n' + x.rendered.map((f) => 'Wrote ' + path.relative(process.cwd(), f.file) + sizeOf(f)).join('\n') : ''));
      return 0;
    });
  },
  async convert(args) {
    const [a, b] = args._;
    if (!a) throw usage('justedit convert <in> [out]');
    if (args.clean && args['keep-all']) throw usage('Give --clean or --keep-all, not both.');
    return withService(args, async (svc) => {
      const r = await svc.convert(a, b, { images: args.images, force: args.force, clean: args.clean });
      out(args, r, (x) => 'Wrote ' + path.relative(process.cwd(), x.to) + (x.assets && x.assets.length ? ' and ' + x.assets.length + ' image' + (x.assets.length > 1 ? 's' : '') : '') + (args['keep-all'] ? '' : leavesText(x)));
      return 0;
    });
  },
  /* No service: nothing is opened, so no browser starts. */
  async inspect(args) {
    if (!args._.length) throw usage('justedit inspect <file…>');
    const { Sandbox } = require('./files'), { inspect } = require('./inspect');
    const box = new Sandbox({ allow: args['allow-path'] }), all = [];
    for (const f of args._) {
      try { all.push(await inspect(box.input(f, 'the file'))); } catch (e) { if (args._.length === 1) throw e; all.push({ ok: false, file: f, kind: null, code: e.code || 'error', message: e.message }); }
    }
    if (all.length === 1) out(args, all[0], inspectText);
    else out(args, { ok: all.every((r) => r.ok), files: all }, (x) => x.files.map(inspectText).join('\n'));
    return all.every((r) => r.ok) ? 0 : 1;
  },
  async doctor(args) {
    const P = require('./platform');
    const local = await P.doctor({ prune: args.prune, verify: args.verify, browser: args.browser, verbose: args.verbose });
    /* The engine check starts a browser: skipped with --quick, or when a healthy serve for this folder already runs one. */
    const here = local.sessions.find((x) => x.healthy && x.root && require('./runtime').inside(process.cwd(), path.resolve(x.root)));
    let eng;
    if (args.quick || here) eng = { ok: true, checks: [{ name: here ? 'Engine: a running serve answers for this folder (pid ' + here.pid + ')' : 'Engine check skipped (--quick)', ok: true }] };
    else {
      const { Service } = require('./service');
      const svc = new Service({ browser: args.browser, transport: args.transport, allowHosts: args['allow-host'], allowPaths: args['allow-path'], verbose: !!args.verbose, adapter: args.adapter || process.env.LE_CLI_ADAPTER });
      try { eng = await svc.doctor(); } finally { await svc.close(); }
    }
    const r = P.redactDeep(Object.assign({}, local, { ok: !!eng.ok && local.ok, checks: eng.checks, browser: eng.browser, version: eng.version }));
    out(args, r, (x) => ['justedit ' + pkg.version + ' · Node ' + x.node + ' · ' + x.platform].concat(x.checks.map((c) => (c.ok ? 'ok    ' : 'FAIL  ') + c.name + (c.detail ? '\n      ' + c.detail : '')),
      x.folderNote ? ['folder       ' + x.folderNote] : [],
      ['model store  ' + x.store.path + '  ' + fmtBytes(x.store.used || 0) + ' of ' + fmtBytes(x.store.max || 0) + (x.store.trusted ? '' : '  (not used)'),
        'models       ' + x.models.filter((m) => m.present).length + ' of ' + x.models.length + ' present' + (args.verify ? ', ' + x.models.filter((m) => m.verified === false).length + ' failed the check' : ''),
        'asset store  ' + (x.assets ? x.assets.path + '  ' + (x.assets.listed ? x.assets.present + ' of ' + x.assets.listed + ' heavy files here, ' + fmtBytes(x.assets.used || 0) + ' of ' + fmtBytes(x.assets.max || 0) + (x.assets.offline ? ', offline' : '') + (x.assets.checkout ? ', checkout ' + x.assets.checkout : '') : 'not needed (every file is in the app folder)') + (x.assets.trusted === false ? '  (not used)' : '') : 'unknown'),
        'servers      ' + (x.sessions.length ? x.sessions.map((s) => s.kind + ' pid ' + s.pid + ' port ' + s.port + (s.healthy ? '' : ' (no answer)') + (s.pages != null ? ' pages ' + s.pages + '/' + s.maxPages + ' queue ' + s.queue : '')).join('; ') : 'none'),
        'pool         ' + x.environment.maxPages + ' pages for ' + x.environment.ramGB + ' GB RAM' + (x.environment.LE_MAX_PAGES ? ' (LE_MAX_PAGES)' : ''),
        'debris       ' + x.debris.deadRunFiles + ' dead run files, ' + x.debris.oldProfiles + ' old engine profiles, ' + x.debris.staleLocks + ' stale locks' + (x.pruned ? ' (pruned)' : (x.debris.deadRunFiles + x.debris.oldProfiles + x.debris.staleLocks ? ' (doctor --prune removes them)' : ''))],
      x.warnings.map((w) => 'warn  ' + w)).join('\n') + (x.ok && !x.warnings.length ? '\nAll good.' : ''));
    return r.ok ? 0 : 3;
  },
  async models(args) {
    const P = require('./platform');
    const sub = args._.shift() || 'list';
    if (sub === 'path') { out(args, { ok: true, path: require('./models').createStore().path() }, (x) => x.path); return 0; }
    if (sub === 'list' || sub === 'ls') {
      const r = P.modelsList({ verify: args.verify });
      out(args, r, (x) => x.models.map((m) => (m.present ? (m.verified === false ? 'BAD ' : 'ok  ') : '-   ') + m.id.padEnd(28) + ' ' + String(m.tool).padEnd(13) + ' ' + fmtBytes(m.bytes).padStart(9) + '  ' + m.licence + (m.note ? '  (' + m.note + ')' : '')).join('\n') + '\nstore: ' + x.store);
      return r.models.some((m) => m.verified === false) ? 1 : 0;
    }
    if (sub === 'pull') {
      const entries = P.resolveModels(args._, args.for, { smallest: args.smallest });
      const plan = P.pullPlan(entries);
      /* Sizes and licences first, before a byte is fetched. */
      if (!args.json) process.stderr.write(plan.items.map((i) => (i.present ? 'have ' : 'get  ') + i.id.padEnd(28) + ' ' + fmtBytes(i.bytes).padStart(9) + '  ' + i.licence + (i.note ? '\n     note: ' + i.note : '')).join('\n') + '\nto download: ' + fmtBytes(plan.bytes) + '\n');
      const r = await P.modelsPull(entries, { yes: args.yes, verbose: args.verbose });
      out(args, r, (x) => x.results.map((y) => (y.ok ? y.status + ' ' + y.id + (y.source ? ' (from ' + y.source + ')' : '') : 'FAIL ' + y.id + ' (' + y.code + '): ' + y.message)).join('\n'));
      return r.ok ? 0 : (r.code === 'budget' ? 2 : 1);
    }
    if (sub === 'prune') {
      const r = P.modelsPrune({ maxSize: args['max-size'], olderDays: args['older-days'], parts: args.parts, dryRun: args['dry-run'] });
      out(args, r, (x) => (x.removed.length ? (args['dry-run'] ? 'Would remove ' : 'Removed ') + x.removed.length + ' file(s), ' + fmtBytes(x.freed) : 'Nothing to remove.'));
      return 0;
    }
    throw usage('justedit models list|pull|prune|path');
  },
  async assets(args) {
    const A = require('./assets').get(require('./static-server').siteRoot());
    const sub = args._.shift() || 'list';
    if (sub === 'path') { out(args, { ok: true, path: A.root }, (x) => x.path); return 0; }
    if (sub === 'list' || sub === 'ls') {
      let rows = A.list({ verify: args.verify });
      if (args.missing) rows = rows.filter((r) => !r.present);
      const have = rows.filter((r) => r.present);
      const r = { ok: true, store: A.root, checkout: A.checkout || undefined, total: rows.length, present: have.length, bytes: rows.reduce((t, x) => t + x.bytes, 0), presentBytes: have.reduce((t, x) => t + x.bytes, 0), assets: rows };
      out(args, r, (x) => {
        const groups = {};
        x.assets.forEach((a) => { const g = a.path.split('/').slice(0, 3).join('/'); const o = groups[g] || (groups[g] = { n: 0, have: 0, bytes: 0 }); o.n++; o.bytes += a.bytes; if (a.present) o.have++; });
        return Object.keys(groups).sort().map((g) => g.padEnd(32) + ' ' + (groups[g].have + '/' + groups[g].n).padStart(11) + ' ' + fmtBytes(groups[g].bytes).padStart(9)).join('\n') +
          '\n' + (A.keys.size ? x.present + ' of ' + x.total + ' files here (' + fmtBytes(x.presentBytes) + ' of ' + fmtBytes(x.bytes) + ')' : 'No asset list: every file is in the app folder (a checkout).') + '\nstore: ' + x.store;
      });
      return rows.some((m) => m.verified === false) ? 1 : 0;
    }
    if (sub === 'pull') {
      if (!A.keys.size) { out(args, { ok: true, results: [], note: 'Every file is already in the app folder (a checkout); nothing to pull.' }, (x) => x.note); return 0; }
      const sel = A.select({ all: args.all, photos: args.photos, fonts: args.fonts, items: args._ });
      if (!sel.keys.length && !sel.missing.length) throw usage('justedit assets pull --all | --photos | --fonts | <path or stock id>…');
      if (sel.missing.length) throw Object.assign(new Error('Not in the asset list: ' + sel.missing.join(', ') + '. See: justedit assets list'), { code: 'not-found' });
      if (!args.json) process.stderr.write('assets: ' + sel.keys.length + ' file(s), ' + fmtBytes(A.bytesOf(sel.keys)) + (A.checkout ? ' (checkout: ' + A.checkout + ')' : '') + '\n');
      const res = await A.ensure(sel.keys, { yes: args.yes, offline: args.offline ? true : undefined });
      const bad = res.filter((x) => !x.ok);
      const tally = {};
      res.forEach((x) => { const k = x.ok ? x.status : 'failed'; tally[k] = (tally[k] || 0) + 1; });
      const r = { ok: !bad.length, code: bad.length ? bad[0].code : undefined, counts: tally, failed: bad.slice(0, 50), results: args.json ? res : undefined };
      out(args, r, (x) => Object.keys(x.counts).map((k) => k + ' ' + x.counts[k]).join(', ') + (bad.length ? '\n' + bad.slice(0, 20).map((y) => 'FAIL ' + y.key + ' (' + y.code + '): ' + y.message).join('\n') : ''));
      return bad.length ? (bad[0].code === 'budget' ? 2 : 1) : 0;
    }
    if (sub === 'prune') {
      const r = A.prune({ maxSize: args['max-size'] != null ? Number(args['max-size']) : undefined, olderMs: args['older-days'] != null ? Number(args['older-days']) * 86400000 : undefined, parts: args.parts, dryRun: args['dry-run'] });
      out(args, Object.assign({ ok: true }, r), (x) => (x.removed.length ? (args['dry-run'] ? 'Would remove ' : 'Removed ') + x.removed.length + ' file(s), ' + fmtBytes(x.freed) : 'Nothing to remove.'));
      return 0;
    }
    throw usage('justedit assets list|pull|prune|path');
  },
  async sessions(args) {
    const P = require('./platform');
    const pruned = args.prune ? P.prune({}) : null;
    const r = await P.sessions({});
    if (pruned) r.pruned = pruned;
    out(args, r, (x) => (x.servers.length ? x.servers.map((s) => String(s.pid).padEnd(7) + ' ' + s.kind.padEnd(6) + ' 127.0.0.1:' + String(s.port).padEnd(6) + ' ' + (s.healthy ? 'ok        ' : 'no answer ') + s.studio.padEnd(7) + ' ' + s.root + (s.design ? '  ' + path.basename(s.design) : '') +
      (s.pages != null ? '  pages ' + s.pages + '/' + s.maxPages + ' busy ' + s.busy + ' queue ' + s.queue + (s.sessions && s.sessions.length ? ' sessions ' + s.sessions.map((q) => q.id).join(',') : '') : '')).join('\n') : 'No JustEdit server is running.') +
      (x.dead ? '\n' + x.dead + ' run file(s) of stopped servers' + (pruned ? ' removed.' : ' (--prune removes them).') : ''));
    return 0;
  },
  async ps(args) { return COMMANDS.sessions(args); },
  async stop(args) {
    const r = await require('./serve').stopServers(args);
    out(args, r, (x) => x.stopped.length ? x.stopped.map((s) => (s.how === 'stopped' ? 'Stopped ' : s.how === 'ended' ? 'Ended (it did not stop by itself) ' : 'Could not stop ') + (s.kind || 'server') + ' ' + s.app + (s.design ? ' (' + path.relative(process.cwd(), s.design) + ')' : s.root ? ' (' + s.root + ')' : '') + (s.pid ? ' pid ' + s.pid : '')).join('\n')
      : 'No JustEdit server is running for ' + (args.all ? 'this user' : args._[0] && /\.(json|jepack|leproject)$/i.test(args._[0]) ? args._[0] : 'this folder') + '.' + (args.all ? '' : ' (--all stops every one; --api <address> one started with --no-share.)'));
    return r.ok ? 0 : 1;
  },
  async link(args) {
    const studio = studioArgs(args);
    if (args._[0]) { const r = await linkViaServe(args, studio); if (r != null) return r; }
    return require('./serve').link(args);
  },
  async serve(args) { studioArgs(args); return require('./serve').serve(args); },
  async mcp(args) { return require('./mcp').run(args); },
  async pdf(args) {
    const action = args._[0], inputs = args._.slice(1);
    if (!action) throw usage('justedit pdf <action> <file.pdf…> -o <out.pdf>   (actions: justedit help pdf)');
    const n = (v) => (v != null ? Number(v) : undefined);
    const o = { out: args.out, pages: args.pages, angle: n(args.angle), preset: args.preset, flatten: args.flatten, text: args.text, opacity: n(args.opacity),
      size: n(args.size), color: args.color, tiled: args.tiled, page: args.page, x: n(args.x), y: n(args.y), w: n(args.w),
      font: args.font, lang: args.lang, download: args.download, allowRaster: args['allow-raster'], overwrite: args.overwrite, fullReport: args['full-report'] };
    if (args.target) { const m = /^(\d+(?:\.\d+)?)\s*(kb|mb)?$/i.exec(String(args.target)); if (!m) throw usage('--target is a size like 500kb or 2mb.'); o.targetBytes = Math.round(Number(m[1]) * (/mb/i.test(m[2] || 'kb') ? 1e6 : 1e3)); }
    if (args.values) { try { o.values = JSON.parse(fs.existsSync(args.values) ? fs.readFileSync(args.values, 'utf8') : args.values); } catch (e) { throw usage('--values is JSON ({"Name":"Ana"}) or a JSON file.'); } }
    if (action === 'protect' || action === 'unlock') {
      /* Never on the command line (process lists, shell history): a file, or LE_PDF_PASSWORD. */
      if (args['password-file']) o.password = fs.readFileSync(args['password-file'], 'utf8').replace(/\r?\n$/, '');
      else if (process.env.LE_PDF_PASSWORD) o.password = process.env.LE_PDF_PASSWORD;
      else throw usage(action + ' reads the password from --password-file <file> or the LE_PDF_PASSWORD environment variable, never from the command line.');
    }
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    return withService(args, async (svc) => {
      const r = await svc.pdf(action, inputs, o);
      out(args, r, (x) => {
        const lines = x.files.map((f) => 'Wrote ' + path.relative(process.cwd(), f.file) + ' (' + (f.pages != null ? f.pages + ' page' + (f.pages === 1 ? '' : 's') + ', ' : '') + fmtBytes(f.bytes) + ')');
        if (x.action === 'info') (x.report.files || []).forEach((f) => lines.push(f.name + ': ' + (f.encrypted ? 'locked with a password, ' : '') + (f.pages + ' page' + (f.pages === 1 ? '' : 's')) + ', ' + fmtBytes(f.bytes) + (f.fields.length ? ', ' + f.fields.length + ' form field(s): ' + f.fields.slice(0, 12).map((q) => q.name).join(', ') + (f.fields.length > 12 ? ' …' : '') : '')));
        if (x.action === 'compress' && x.report && x.report.originalBytes) lines.push('From ' + fmtBytes(x.report.originalBytes) + (x.report.reached === false && x.report.targetBytes ? ' (the target was not reached; --allow-raster turns pages into pictures to go smaller)' : ''));
        return lines.join('\n');
      });
      return 0;
    });
  },
  async batch(args) {
    const inputs = args._.slice();
    if (!inputs.length) throw usage('justedit batch <photo…> --recipe <id> [--fx <json>] [--format jpg] [--max-edge 2048] -o <folder>');
    const json = (v, what) => { if (v == null) return undefined; try { return JSON.parse(fs.existsSync(v) ? fs.readFileSync(v, 'utf8') : v); } catch (e) { throw usage('--' + what + ' is JSON (a list) or a JSON file.'); } };
    const o = { out: args.out, recipe: args.recipe, strength: args.strength != null ? Number(args.strength) : undefined, fx: json(args.fx, 'fx'), ops: json(args.ops, 'ops'),
      format: args.format, maxEdge: args['max-edge'] != null ? Number(args['max-edge']) : undefined, quality: args.quality != null ? Number(args.quality) : undefined, overwrite: args.overwrite, background: args.background };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    return withService(args, async (svc) => {
      const r = await svc.batch(inputs, o);
      out(args, r, batchText);
      return r.failed.length ? 1 : 0;
    });
  },
  async cutout(args) {
    const inputs = args._.slice();
    if (!inputs.length) throw usage('justedit cutout <photo…> -o <folder> [--model u2netp] [--background #ffffff]   (justedit help cutout)');
    let ops;
    if (args.ops != null) { try { ops = JSON.parse(fs.existsSync(args.ops) ? fs.readFileSync(args.ops, 'utf8') : args.ops); } catch (e) { throw usage('--ops is JSON (a list) or a JSON file.'); } }
    let box;
    if (args.box != null) {
      box = String(args.box).split(',').map(Number);
      if (box.length !== 4 || box.some((n) => !isFinite(n))) throw usage('--box is x,y,w,h in pixels of the photo, e.g. --box 100,50,600,800');
      box = { x: box[0], y: box[1], w: box[2], h: box[3] };
    }
    const o = { out: args.out, model: args.model, matte: args.matte, box, ops, format: args.format, background: args.background,
      maxEdge: args['max-edge'] != null ? Number(args['max-edge']) : undefined, quality: args.quality != null ? Number(args.quality) : undefined, overwrite: args.overwrite };
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    return withService(args, async (svc) => {
      const r = await svc.cutout(inputs, o);
      out(args, r, batchText);
      return r.failed.length ? 1 : 0;
    });
  },
  async bulk(args) {
    const file = args._[0];
    if (!file) throw usage('justedit bulk <design> --csv rows.csv --output pdf|png|jpg|designs -o <out>');
    const o = { out: args.out, output: args.output, name: args.name, dryRun: args['dry-run'], scale: args.scale != null ? Number(args.scale) : undefined, page: args.page != null ? Number(args.page) : undefined };
    if (args.csv) o.csvFile = args.csv;
    else if (args.rows) { try { o.rows = JSON.parse(fs.existsSync(args.rows) ? fs.readFileSync(args.rows, 'utf8') : args.rows); } catch (e) { throw usage('--rows is a JSON list ([{"name":"Ana"}]) or a JSON file.'); } }
    else if (args._[1]) o.csvFile = args._[1];
    Object.keys(o).forEach((k) => o[k] === undefined && delete o[k]);
    return withService(args, async (svc) => {
      const r = await svc.bulk(file, o);
      out(args, r, (x) => (x.dryRun ? 'Dry run: ' + x.rows + ' row(s), fields ' + JSON.stringify(x.mapping) : 'Made ' + x.count + ' design(s) from ' + x.rows + ' row(s)' + (x.file ? '; wrote ' + path.relative(process.cwd(), x.file.file) + ' (' + fmtBytes(x.file.bytes) + ')' : '')) +
        (x.skipped && x.skipped.length ? '\nSkipped rows with problems: ' + x.skipped.join(', ') : '') + (x.problems && x.problems.length ? '\nproblems:\n' + x.problems.slice(0, 20).map((q) => '  row ' + q.row + ': ' + (q.message || q.kind)).join('\n') : ''));
      return r.problems && r.problems.length && !r.count ? 1 : 0;
    });
  }
};

const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
/* What convert left out (--clean), or what the new file still holds that the page does not show. */
function leavesText(x) {
  const r = x.removed, h = x.holds || {};
  const stay = [h.notes && many(h.notes, 'note'), h.hiddenPages && many(h.hiddenPages, 'hidden page'), h.hiddenLayers && many(h.hiddenLayers, 'hidden layer'), h.covers && many(h.covers, 'covered part')].filter(Boolean);
  const see = (stay.length ? '\nPeople you send it to can also see: ' + stay.join(', ') + '.' : '');
  const left = x.left ? '\n' + many(x.left, 'photo is', 'photos are') + ' in a format that keeps its details.' : '';
  if (r) {
    const gone = [r.unused && many(r.unused, 'unused photo') + ' left out', r.history && 'earlier sizes left out', r.details && 'photo details removed', r.names && 'photo file names replaced'].filter(Boolean);
    return (gone.length ? ' (' + gone.join(', ') + ')' : '') + left + see;
  }
  const extra = [h.unused && many(h.unused, 'unused photo'), h.history && 'earlier sizes', h.details && (h.located ? 'where and when photos were taken' : 'when photos were taken and the camera')].filter(Boolean);
  return (extra.length ? '\nIt also holds: ' + extra.join(', ') + '. Add --clean to leave this out of a file you send.' : '') + see;
}
function inspectText(x) {
  const rel = path.relative(process.cwd(), path.resolve(x.file));
  const lines = [rel + ': ' + (x.label || 'unknown') + (x.legacy ? ' (older format, still opens)' : '') + (x.width ? ', ' + x.width + '×' + x.height : '') + (x.bytes != null ? ', ' + fmtBytes(x.bytes) : '')];
  if (x.name) lines.push('  name    ' + JSON.stringify(x.name));
  if (x.pages != null) lines.push('  holds   ' + many(x.pages, 'page') + ', ' + many(x.layers, 'layer') + ', ' + many(x.photos, 'photo'));
  const w = x.wants, e = x.extras;
  if (w && w.remote.length) lines.push('  wants   pictures from ' + w.remote.map((r) => r.host + ' (' + r.count + ')').join(', ') + (w.moreHosts ? ' and ' + w.moreHosts + ' more sites' : '') + '. Nothing is downloaded unless you allow the site (--allow-host).');
  if (w && w.files) lines.push('  needs   ' + many(w.files, 'file') + ' next to it');
  const inside = e ? [e.notes && many(e.notes, 'note'), e.brandNotes && 'brand notes', e.hiddenPages && many(e.hiddenPages, 'hidden page'), e.hiddenLayers && many(e.hiddenLayers, 'hidden layer'), e.covers && many(e.covers, 'cover'), e.unused && many(e.unused, 'unused photo'), e.history && many(e.history, 'earlier size')].filter(Boolean) : [];
  if (inside.length) lines.push('  inside  ' + inside.join(', '));
  if (x.note) lines.push('  note    ' + x.note);
  if (x.message) lines.push('  ' + (x.ok ? 'note' : 'stop') + '    ' + x.message);
  return lines.join('\n');
}
/* The text of a batch or cutout result: one line, then each cut-out's verdict and the photos that failed. */
function batchText(x) {
  const lines = ['Edited ' + x.count + ' photo' + (x.count === 1 ? '' : 's') + (x.files.length ? ' into ' + (path.relative(process.cwd(), path.dirname(x.files[0].file)) || '.') : '') + ' (' + (x.ms / 1000).toFixed(1) + ' s)'];
  for (const f of x.files) {
    const c = f.cutout;
    if (c) lines.push('  ' + path.basename(f.file) + ': ' + (c.verdict || 'cut out') + ', kept ' + Math.round((c.coverage || 0) * 100) + '% (' + c.model + ')' +
      (c.issues && c.issues.length ? '; ' + c.issues.map((i) => i.issue).join(', ') : '') + (c.next && c.verdict !== 'good' ? '. ' + c.next : ''));
    if (f.warning) lines.push('  ' + path.basename(f.file) + ': ' + f.warning);
  }
  if (x.failed.length) lines.push(x.failed.length + ' failed:', ...x.failed.map((f) => '  ' + f.file + ': ' + f.message));
  return lines.join('\n');
}

async function main(argv) {
  if (argv.length === 1 && /^(--version|-v|-V)$/.test(argv[0])) { process.stdout.write(pkg.version + '\n'); return 0; }
  let args;
  try { args = parseArgs(argv); } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  let cmd = args._.shift();
  if (cmd === 'help') { const t = args._[0]; process.stdout.write((HELP[t] || HELP._) + '\n'); return 0; }
  if (cmd === 'version') { process.stdout.write(pkg.version + '\n'); return 0; }
  if (!cmd || args.help) { process.stdout.write((HELP[cmd] || HELP._) + '\n'); return cmd || args.help ? 0 : 2; }
  if (!COMMANDS[cmd]) { process.stderr.write('Unknown command "' + cmd + '". Run: justedit --help\n'); return 2; }
  args._cmd = cmd;
  if (args.offline) process.env.LE_OFFLINE = '1';
  /* Attribution only (history "cli:<id>"), never authorisation. */
  if (!process.env.LE_SESSION) process.env.LE_SESSION = 'cli-' + require('crypto').randomBytes(4).toString('hex');
  args._tip = REUSE.has(cmd);
  try { checkFlags(cmd, args); } catch (e) { process.stderr.write('Usage: ' + e.message + '\nRun: justedit help ' + cmd + '\n'); if (args.json) process.stdout.write(JSON.stringify({ ok: false, code: 'usage', message: e.message, errors: [{ path: '', message: e.message }] }, null, 2) + '\n'); return 2; }
  try {
    return await COMMANDS[cmd](args);
  } catch (e) {
    const code = e.code === 'usage' ? 2 : (e.code === 'no-browser' || e.code === 'no-site' || /browser|engine|editor did not/i.test(e.message || '') && !e.errors ? 3 : 1);
    if (args.json) process.stdout.write(JSON.stringify({ ok: false, code: e.code || 'error', message: e.message, errors: e.errors || [{ path: '', message: e.message }], warnings: e.warnings, results: e.results, rev: e.rev, changes: e.changes, steps: e.steps }, null, 2) + '\n');
    else {
      process.stderr.write((e.code === 'usage' ? 'Usage: ' : 'Error' + (e.code && e.code !== 'invalid' ? ' (' + e.code + ')' : '') + ': ') + plain(e.message) + '\n');
      if (e.errors && e.errors.length > 1) process.stderr.write(plain(fmtErrors(e.errors.slice(0, 20))) + '\n');
      if (e.code === 'usage') process.stderr.write('Run: justedit help ' + (cmd || '') + '\n');
    }
    return code;
  }
}

module.exports = { main, parseArgs, HELP };
