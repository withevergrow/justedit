# HEIC photo support module

An optional, separately downloaded module. It opens iPhone photos (HEIC, and HEIF in general) in browsers that cannot open them by themselves: Chrome, Edge and Firefox. Safari opens HEIC natively and never loads it. It is **not** part of the editor's own code.

| File | What it is | Licence |
|---|---|---|
| `libheif.wasm` | libheif 1.23.5 with the libde265 1.0.15 HEVC decoder, compiled to WebAssembly by libheif's own `build-emscripten.sh` (Emscripten 3.1.61). No other codecs (no AOM, no OpenJPEG) | libheif: **LGPL-3.0**; libde265: **LGPL-3.0**. Emscripten runtime inside: MIT / UIUC-NCSA, musl MIT, libc++ Apache-2.0 with LLVM exception |
| `libheif.js` | The Emscripten loader and libheif's JavaScript wrapper (`HeifDecoder`, `HeifImage`) for the wasm file | LGPL-3.0 (libheif) and MIT / UIUC-NCSA (Emscripten) |
| `heic-decoder-worker.js` | The bridge: a Web Worker that answers the messages below | JustEdit's own code |

Licence texts: `assets/vendor/licenses/libheif-LICENSE.txt` (LGPL-3.0 with the GPL-3.0 it incorporates) and `libde265-COPYING.txt`. Shown to people on the site at `/licenses/#libheif`, in the storage manager entry "HEIC photo support", and once, as a one-line note, the first time the module is used.

## How it is loaded

Only when a HEIC or HEIF photo is opened in a browser that cannot decode it (`LE.load` in `assets/js/le-engine.js` reads the file's bytes, tries the browser, then loads `assets/js/le-heic.js`). The wasm file is fetched once, through the download policy (`LE.downloads.request({ id: 'photo.heic', kind: 'feature', ... })`), stored in Cache Storage `le-models-v1` under its URL with the header `x-le-model: heic-decoder`, and handed to the worker as bytes. The worker is started on demand; `LE.heic.unload()` stops it and `LE.heic.remove()` deletes the cached file. Never precached; not referenced from any page's HTML. A host that does not ship the module sets `window.LE_HEIC_MODULE = false`.

## The interface (what the editor depends on)

Everything goes through `postMessage` on the Worker `heic-decoder-worker.js`. Nothing else in the editor touches libheif.

```
-> { cmd: 'init', wasm: ArrayBuffer }        <- { ok, version, module: { name, version, licence, hevc, licenceUrl, sourceUrl } }
-> { id, cmd: 'decode', buf: ArrayBuffer }   <- { id, ok, width, height, data: ArrayBuffer, count }
errors: { id, ok: false, error, why }
```

`data` is the primary image as 8-bit RGBA, row after row, with the file's rotation, mirroring and crop already applied. `count` is the number of top-level images in the file.

## Replacing the module

1. Put your own worker at `assets/vendor/heic-decoder/heic-decoder-worker.js` (or serve it from your own origin and set `window.LE_HEIC_DECODER_BASE = 'https://your.host/path/'` before `le-heic.js` loads) that answers the messages above. A newer libheif, a different build, or another decoder all work if they answer the same way.
2. If it needs a binary, name it `libheif.wasm` (the editor fetches and caches that URL and passes the bytes in `init`), or ignore `init.wasm` and load your own.
3. Rebuilding from source: see `tools/heic-decoder/README.md`. Sources, versions and SHA-256 are pinned in `tools/heic-decoder/sources.json`.

## Source offer (LGPL-3.0, section 4)

The complete corresponding source of `libheif.wasm` and `libheif.js` is: libheif 1.23.5 exactly as released (https://github.com/strukturag/libheif, commit 413e2a87e6a70b3eccc3a3adc5801179dd2d9e00, tag v1.23.5), libde265 1.0.15 exactly as released (https://github.com/strukturag/libde265/releases/tag/v1.0.15), and the build recipe: libheif's `build-emscripten.sh` run by `scripts/run-ci.sh` with `USE_WASM=1 USE_UNSAFE_EVAL=0` under Emscripten 3.1.61, as published by https://github.com/catdad-experiments/libheif-emscripten (tag v1.23.5) and packaged as the npm package `libheif-js` 1.23.5. Neither library is modified. This offer stands for at least three years from the date a version of the module is last served, and applies to anyone who has received the module. To ask for a copy on other media, write to: hello@withevergrow.com.
