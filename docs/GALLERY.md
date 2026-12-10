# Gallery

`/gallery/`: manage photos across several folders on the device. Sort, filter, search, albums and tags, rename many with a
pattern, bulk edits saved as copies, move and copy between folders, open a photo in Design Studio, Expert mode or PDF Studio.
Everything stays on the device.

## Files

| File | Owns |
|---|---|
| `assets/js/gallery/gallery-core.js` | `window.LEGallery` (`G`): events (`G.on/off/emit`, also window `le-gallery:<name>`), the `le-gallery` IndexedDB (`G.db`), helpers (`G.util`), `G.caps()` |
| `assets/js/gallery/gallery-sync.js` | `G.index` (every item in memory), `G.folders` (add, read again, forget, permission), `G.files` (read, write, rename, move, copy, delete) |
| `assets/js/gallery/gallery-thumbs.js` + `gallery-thumbs-worker.js` | `G.thumbs`: thumbnails and photo details made in a worker, cached in IndexedDB |
| `assets/js/gallery/gallery-grid.js` | `G.Grid`: the virtualised grid with sections, selection, keyboard and touch |
| `assets/js/gallery/gallery-query.js` | `G.query`: sort, filter, search, group; `G.rename`: rename patterns |
| `assets/js/gallery/gallery-bulk.js` | `G.bulk`: the bulk edit queue (cancel, pause, resume) and its operations |
| `assets/js/gallery/gallery-dialogs.js` | `G.dialogs`: rename, bulk edit, move or copy, delete, albums, tags, view settings (one native `<dialog>`) |
| `assets/js/gallery/gallery-app.js` + `assets/css/gallery.css` | the page (`G.app`): sidebar, toolbar, grid, selection bar, viewer, hand-off to the studios |
| `assets/css/gallery-grid.css` | grid tiles (hooks `--gg-bg`, `--gg-ph`) |

Script order on the page: `app.js`, `le-engine.js`, `gallery-core.js`, `gallery-sync.js`, `gallery-thumbs.js`, `gallery-grid.js`,
`gallery-query.js`, `gallery-dialogs.js`, `gallery-app.js` (all `defer`). `gallery-bulk.js` and the engines it needs load on first use.

## Data (`le-gallery` database, version 1)

See the comment in `gallery-core.js`. Item keys are `<folderId>:<path>` with `/` separators, so a key changes when a file is
renamed or moved; `G.files` moves the item's `thumbs`, `meta` and album references with it and emits `moved`.

## Contracts

### `G.index` (gallery-sync.js)

```
G.index.load() -> Promise           every item of every folder into memory (call once at start)
G.index.all() -> Item[]             a fresh array (callers may sort it)
G.index.get(key) -> Item | undefined
G.index.byFolder(id) -> Item[]
G.index.patch(key, fields)          merge fields (w, h, taken, exif, type, bad) into the item; persisted in batches, no event per call
G.index.dirs(folderId) -> string[]  every sub folder path seen in the last read, '' first
G.index.flush() -> Promise          write patches still waiting in the batch (tests, before a reload)
```

### `G.folders`

```
G.folders.list() -> Promise<Folder[]>         in the order added
G.folders.add() -> Promise<Folder|null>       showDirectoryPicker({ id: 'le-gallery', mode: 'readwrite' }); null when cancelled;
                                              the same folder again returns the existing record (isSameEntry) and reads it again
G.folders.addHandle(dirHandle) -> Promise<Folder|null>   a handle from drag and drop or the private file system;
                                              a handle that cannot be stored works for this visit only
G.folders.addFiles(files, name) -> Promise<Folder>   fallback: picked files (input multiple or webkitdirectory) kept as blobs
G.folders.addToStored(id, files) -> Promise    more picked files into a stored folder
G.folders.sync(id, { signal }) -> Promise<{ added, changed, removed, total, skipped }>
                                              walks the folder (hidden and system folders skipped, 16 levels, 20,000 photos),
                                              getFile() for size and date, diffs with the index; progress: emit('sync', { id, done, total, phase })
G.folders.syncAll()                           every folder whose access is granted; cheap when nothing changed
G.folders.permission(id) -> Promise<'granted'|'prompt'|'denied'>   readwrite
G.folders.allow(id) -> Promise<state>         requestPermission({ mode: 'readwrite' }) (needs a click), then sync
G.folders.forget(id) -> Promise               forgets the folder and everything kept about it; never touches the files
```

Events: `folders` (list changed), `sync` phases end in `done` (with `result`), `error` or `aborted`; `items` `{ folder, added: [keys], changed: [keys], removed: [keys], moved: [[oldKey, newKey]] }`, `sync`.

### `G.files`

All writes go through here. No write replaces an existing file unless the call says `conflict: 'replace'`, which the page only
passes after the person confirmed it in plain words.

```
G.files.get(item) -> Promise<File>
G.files.write(folderId, dir, name, blob, { conflict: 'keep-both'|'fail'|'replace' }) -> Promise<Item>
                                              keep-both: "name (2).jpg"; the new item is in the index before it resolves
G.files.rename(item, newName) -> Promise<Item>            same directory; fails with code 'exists' when the name is taken
G.files.renameMany([{ key, name }], { onProgress, signal }) -> Promise<[{ key, ok, item?, error? }]>
                                              swaps and chains (a->b, b->a) go through temporary names
G.files.transfer(keys, { folder, dir }, { copy, conflict: 'skip'|'keep-both', onProgress, signal }) -> Promise<results>
                                              copy or move between any two folders (same root uses FileSystemHandle.move when present)
G.files.mkdir(folderId, parentDir, name) -> Promise<dirPath>
G.files.remove(keys, { onProgress }) -> Promise<results>  deletes from the device; the page confirms first
```

Errors carry `code`: `exists`, `denied` (access not granted), `gone` (file no longer there), `readonly` (stored folder or no
write access), `invalid` (bad name), `aborted`, `unsupported` (no folder access in this browser), `failed` (anything else).
`write()` events are batched over about 80 ms. A transfer skipped under `'skip'` answers `{ ok: false, skipped: true }`.
Copies keep tags but not album places; a move keeps both.

### `G.thumbs` (gallery-thumbs.js)

```
G.thumbs.cached(key) -> string | null         an object URL already in memory
G.thumbs.load(item, cb) -> cancel()           cb(url) or cb(null, reason); reason 'heic' | 'raw' | 'bad' | 'big'
G.thumbs.focus(keys)                          the keys on screen and just around it, nearest first; others wait
G.thumbs.details(items) -> Promise            header-only pass (size, date taken, camera) for items with none yet
G.thumbs.forget(keys)                         drop cached thumbs (file changed or removed)
G.thumbs.stats() -> { queued, running, made, cached }
G.thumbs.pause(ms) / resume() / fill() / setWorkers(n) / max / background   quiet background fill of the rest
```

Failures are cached as `{ blob: null, reason }` and tried again after 7 days. A details pass patches the index with
`details: 1` and emits `details` `{ keys }`.

Thumbnails: longest side 320 px, WebP (JPEG where WebP cannot be encoded), made in a worker with `createImageBitmap` and
`OffscreenCanvas`, main thread fallback. Signature `size:mtime`; a changed file gets a new one.

### `G.Grid` (gallery-grid.js)

```
var g = new G.Grid(scrollEl, { tile: 168, gap: 4, fit: 'cover', captions: false,
  thumb(item, cb) -> cancel, label(item) -> string, badges(item) -> [{ text, kind }],
  onOpen(item, index), onSelect(keysSet), onContext(item, event), onFocus(item) })
g.setData(sections)            [{ id, title, sub, items: Item[] }]; one section with title '' draws no header
g.setTile(px) / g.setFit('cover'|'contain') / g.setCaptions(bool)
g.selection: { keys (Set), size, has, set(keys), add(keys), toggle(key), clear(), all(), range(fromKey, toKey) }
g.selectMode(bool)             touch: taps toggle instead of opening
g.items() -> Item[]            in display order
g.scrollTo(key) / g.focus(key) / g.refresh(keys?) / g.destroy()
g.inSelectMode / g.tile() / g.metrics()  Grid.MIN_TILE, Grid.MAX_TILE; opts.onSelectMode(bool)
```

In select mode a mouse click toggles. `onSelect` also fires when select mode changes. `setTile` does not call `onTile`.

### `G.bulk` (gallery-bulk.js)

```
G.bulk.run({ keys, ops: [Op], output: { mode: 'copies'|'folder'|'download'|'replace', folder?, dir?, suffix: '-edited' } },
           { onProgress({ done, total, key, ok, error }) }) -> Job
Job: { id, state: 'running'|'paused'|'cancelled'|'done', pause(), resume(), cancel(),
       promise -> { status: 'done'|'cancelled', done, ok, failed: [{ key, error, code }], outputs: [keys], files, notices: [string], blob?, name? } }
G.bulk.discard(id) / G.bulk.LOOKS() / G.bulk.loadLooks() -> Promise / G.bulk.estimate(spec)
G.bulk.pending() -> Promise<[JobState]>      jobs stopped part way (tab closed): resume(id) carries on from the next photo
Op: { op: 'resize', w, h, fit: 'inside'|'cover', noUpscale }
    { op: 'convert', type: 'image/jpeg'|'image/png'|'image/webp'|'image/avif' }
    { op: 'compress', quality } | { op: 'compress', targetKB }
    { op: 'rotate', deg: 90|180|270, flip: 'h'|'v'|'' }
    { op: 'strip' }                           re-encoded output keeps no camera details, location or other metadata
    { op: 'watermark', text, pos, size, opacity }
    { op: 'look', id }                        a photo look from the recipes engine
    { op: 'cutout' }                          background removal through the existing engine (PNG output)
```

AVIF falls back to JPEG where the browser cannot encode it (a notice says so). Expert looks also load `le-files.js`.

## Size and where it ships

About 343 KB raw, 100 KB gzip, 88 KB Brotli for every gallery script, both style sheets and the page. Under the 2 MB line, so it
is part of the Basic editor: the build precaches it with the other pages, and there is no separate pack to download.
`gallery-bulk.js` (35 KB) loads on first use; the engines it calls (looks, background removal) load as they already do.

## Storage and privacy

IndexedDB `le-gallery` (listed in `DATABASES` in `le-pwa.js`; the storage manager counts thumbnails and stored photos under
"Gallery" and can clear the thumbnails). Local storage `le-gallery` (view) and `le-gallery-bulk` (last bulk choices). Folder
access is `readwrite`, asked per folder. All of it is in the privacy policy (`about/`). No network calls.
