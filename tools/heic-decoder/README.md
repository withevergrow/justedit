# HEIC photo support: where the decoder comes from

`assets/vendor/heic-decoder/libheif.js` and `libheif.wasm` are taken unchanged from the npm package `libheif-js` 1.23.5, which repackages the release of https://github.com/catdad-experiments/libheif-emscripten (tag v1.23.5). That release is built in public CI by libheif's own Emscripten recipe (`build-emscripten.sh`, via `scripts/run-ci.sh` with `USE_WASM=1 USE_UNSAFE_EVAL=0`) under Emscripten 3.1.61, from libheif commit 413e2a87e6a70b3eccc3a3adc5801179dd2d9e00 (1.23.5) and libde265 1.0.15. Neither library is patched. Versions, URLs and SHA-256 are in `sources.json`.

## Updating or checking

1. Download the package tarball named in `sources.json` and check its SHA-256 and npm integrity.
2. Copy `libheif-wasm/libheif.js`, `libheif-wasm/libheif.wasm` and `libheif-wasm/LICENSE` (to `assets/vendor/licenses/libheif-LICENSE.txt`).
3. Update the versions and hashes in `sources.json`, `assets/vendor/heic-decoder/README.md`, `assets/js/le-heic.js` (`MODULE`, `BYTES`), `assets/vendor/LICENSES.md` and `/licenses/#libheif`.
4. Run `node tests/run.js image-types` and `TEST_CASE=HEIC node tests/run.js folders`.

## Building from source instead

Clone libheif at the commit above with its submodules, install Emscripten 3.1.61, and run, inside `libheif/`:

```bash
./scripts/install-ci-linux.sh && ./scripts/prepare-ci.sh
sed -e 's/USE_WASM=0/USE_WASM=1 USE_UNSAFE_EVAL=0/g' ./scripts/run-ci.sh > ./scripts/run-ci-wasm.sh && bash ./scripts/run-ci-wasm.sh
```

The script downloads libde265 1.0.15 itself. The output `libheif.js` and `libheif.wasm` replace the two files in `assets/vendor/heic-decoder/`; the worker interface (`heic-decoder-worker.js`) does not change.
