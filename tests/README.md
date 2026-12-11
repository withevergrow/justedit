# Tests

Browser tests on the real pages. Playwright and Chromium are preinstalled in the build environment; nothing to install.

```bash
node tests/run.js            # everything
node tests/run.js collage    # files whose name contains "collage"
node tests/run.js shell qr   # several areas in one run
```

Tests run in parallel. The runner picks the number of workers from the processor and the free memory, splits long files between
them and starts with the longest work, using the times of earlier runs (`tests/.timings.json`, not committed). A case that fails
is run again by itself at the end: if it passes then, the summary lists it under "Passed alone". A worker that crashes or
stops answering is replaced, so it costs one case, not the run.

A test file is `tests/<area>.test.js` exporting an object of `name: async ({ browser, base, h }) => {}`. `h` is `tests/lib/harness.js`:

- `h.open(browser, base, url, 'desktop' | 'phone' | 'small')` — a page with service workers blocked; console errors collect in `page.errors`.
- `h.studioWithSample(browser, base, viewport)` — the studio with the sample scene loaded. `window.LEStudio` is the studio context (`scene`, `openPanel`, `cmd`, ...).
- `h.openPanel(page, id, opts)`, `h.doc(page)`, `h.noOverflow(page)`.
- `h.assert(cond, msg)`, `h.assert.equal(a, b)`, `h.assert.noErrors(page)`.

Stock APIs and other outside hosts are not reachable from the sandbox. Mock them with `page.route(...)`.

Prefer asserting on the scene document (`h.doc(page)`) over pixels. Test at desktop and phone sizes.

## Areas (baseline regression suite, 1.8)

| File | Covers |
|---|---|
| `smoke.test.js` | every main page loads clean at desktop and phone size |
| `studio-core.test.js` | start screen, size presets, opening photos (chooser, drop, paste), text, elements, selection, move/resize/rotate with real pointer events, group/align/order/lock/duplicate/delete, undo/redo, clipboard, zoom, shortcuts |
| `panel-machine.test.js` | the panel state machine (docs/PANELS.md): seeded random walks with faults on phone and desktop (`tests/lib/panel-walk.js`), newest request wins, a panel that throws, a tool whose file never arrives, a drag whose end is lost, dropped transitionend; the owner's iPhone path and a walk in WebKit when Playwright WebKit is installed (`PLAYWRIGHT_BROWSERS_PATH=0` if it lives in node_modules), else `skip:` |
| `studio-edit.test.js` | crop, flip, adjust, filters, effects, text effects, format painter, frames and grids, draw tools, templates, resize (Fill/Fit/Stretch), size history, replace-all, pages, layers panel |
| `studio-export.test.js` | PNG/JPG/WebP/PDF downloads (type and dimensions, multi-page PDF), autosave and reload, `.leproject` round trip, version history, delete |
| `studio-phone.test.js` | 390x844 and 360x740 with touch: tab bar, sheets and snapping, touch editing, tap targets, no sideways scroll |
| `studio-panels.test.js` | shallow "panel opens" checks for areas being rebuilt, plus shell regressions |
| `studio-layout.test.js` | desktop layout at 1440x900, 1366x768, 1280x720, 1280x560 |
| `shell.test.js` | studio shell (2.11): phone tabs + More, sheet snaps and scrubbing, toolbar priority/overflow, touch handles, export action, sticky actions, toasts, touch wording, coach marks, short laptops, keyboard menus and focus, contrast, object-URL caches |
| `studio-monkey.test.js` | seeded random command sequences never throw or corrupt the document |
| `site-pages.test.js` | all 31 tool/info pages: console, sideways scroll, title/h1/main |
| `themes.test.js` | dark/light, console errors, primary-button text contrast ≥ 4.5:1 (computed), theme toggle |
| `brand.test.js` | identity tokens: AA text pairs in both themes, primary contrast, focus rings, neutral editor chrome, no gold literals, icons and manifest |
| `tools.test.js` | one happy path per representative tool, PDF Studio, convert-to-PDF |
| `pdf-ia.test.js` | PDF Studio information architecture: one rail of seven and no right rail, the legacy panel-id and deep-link map, Sign opens on the pad, no rail before a file, five phone tabs, one filled button, plain names, whole section titles |
| `pdf-viewer-perf.test.js` | PDF Studio viewer speed: page positions by arithmetic, zoom as one transform with one layout at rest, first page before pdf-lib and fontkit, canvases kept near the viewport, nothing drawn in a fast scroll, the phone sheet by transform, convert tabs with no layout read at start |
| `storage-safe.test.js` | storage that says no (`LE.safe` in `app.js`, `le-project.js`): stand-ins make Chromium refuse Blobs in IndexedDB like Safari private windows, have no IndexedDB, throw on open, be full, leave the first open unanswered, and throw from localStorage. A photo still opens, the work goes on (as bytes, or in memory with one "not saved on this device" notice and Download), and no rejection is ever empty |
| `designs-thumb.test.js` | the list picture of a design: not black on the first save (EXIF-turned JPEG, PNG, phone and desktop), white under a see-through page, whole page when saved zoomed in, and a black picture from an earlier build repaired on open |

`node tests/run.js <area>` runs one file (`node tests/run.js studio-phone`). `TEST_CASE="text"` narrows to cases whose name contains the text.
`TEST_JOBS=3` sets the number of workers; `TEST_JOBS=1` is strictly serial, with no second try. `TEST_RETRY=0` turns the second try off.
`TEST_TIMEOUT=ms` changes the per-case timeout (default 90 s, or 180 s while several workers share the machine).

Cases of one file can run in different processes, so a case must not need another case to have run before it.

### Known failures

A case that prints `skip: ...` (the text reader's real-model cases do when `assets/models/ocr/paddle/*.onnx` are not on disk) is
reported as `skip` and counted apart in the summary; `LE_REQUIRE_MODELS=1 node tests/run.js` makes every skip fail.

A case named `KNOWN-BUG: ...` is a confirmed product bug. It still runs; the runner reports it as `known` and does not fail the run.
When the bug is fixed the case passes and the runner prints "known bug now passes" — delete the `KNOWN-BUG: ` prefix then.

### Extra harness helpers (all additive)

`h.newDesign(browser, base, vp, 'Instagram post')` (blank design from a start-screen size card), `h.openPhotoDesign(...)` ("Open a photo" start), `h.addPhoto(page, file)`,
`h.addLayers(page, [layer...])`, `h.layers`, `h.selection`, `h.select`, `h.rect/centerOf/handleBox` (screen geometry), `h.drag` (mouse) and `h.touchDrag` (CDP touch),
`h.capture(page, action)` (wait for a download, returns `{ name, buf, size }`), `h.imageInfo(buf)` (png/jpeg/webp type and size), `h.pdfRead(browser, base, buf)` (pages, page sizes, text via the site's pdf.js),
`h.openTheme(...)`, `h.inkContrast(page, selector)` (computed text/background contrast), `h.key(page, key, {ctrl, shift})`, `h.savedProjects(page)`, `h.sameDoc(a, b)`, `h.PHOTO(n)` / `h.FIXTURE(name)` fixture paths.
`h.waitForAsync(page, fn, arg, timeout)` polls an async condition. **`page.waitForFunction` does not await a Promise**: a predicate that returns one passes at once, so never write `waitForFunction(() => x.then(...))`.

Integration files: `wiring.test.js` (device-support gates, toolbar hooks, photo pickers), `format-wave2.test.js` (carousel, maker, redact, cutout, page ids), `shadow.test.js` (shadows at every scale), `studio-animate.test.js` (layer and page `anim`, Play, Video & GIF: a real GIF parsed block by block, MediaRecorder mocked and real).

`tests/qa/*.js` are standalone measurement scripts (phone walk-through screenshots, load and long-task timings). They are not run by `run.js`.

Fingers on the canvas: `tests/canvas-touch.test.js` runs short seeded walks of touches (taps, drags, handles, pinches, lost and cancelled lifts) checked against a model after every step (`tests/lib/canvas-walk.js`, fingers in `tests/lib/touch.js`). `node tests/qa/canvas-walk.js --seed 1,2,3 --steps 300` runs long ones in Chromium and WebKit; `--old <commit>` runs the same walk on that commit's canvas code. WebKit needs `npx playwright install webkit`; without it those walks are skipped.

Menus by touch: `node tests/qa/menu-crawl.js --pages home,recipes/studio/ --depth full` (`--all` for one page of every kind, `--browser webkit`, `--size 375x667`, `--theme dark`) finds every menu, sheet, dialog and fold on a page, opens each with a real touch and judges it by its pixels (shown, whole, on top), by drags from nine points, by typing, turning and every way out; it writes a contact sheet per page to look at. `tests/menus.test.js` is the short version in the suite (`tests/lib/menu-crawl.js` holds both).
