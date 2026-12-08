# Template catalog: publishing new templates without an app release

The template gallery (Design → Templates, the start screen's template rows, the home search) reads one list of templates.
New templates, re-ranked featured shelves and new search words are published as **static files on S3** and reach every
open tab and installed app that is online, without a new `sw.js`, a reload or "clear your cache". Offline, the last good
list is used. This file is the design, the publish runbook and the rules.

Code: `scripts/build-template-catalog.js` (builder), `assets/js/le-template-catalog.js` (client, module `tplcatalog`),
`assets/js/le-studio-templates.js` (the gallery), `scripts/build.js` `swMain` (worker routes), `scripts/deploy.sh`
(headers and upload order). Test: `tests/template-catalog.test.js`.

## 1. Files

Everything lives under `assets/data/templates/gallery/` (same origin, already `ON_DEMAND` in `scripts/build.js`, so
nothing here is precached):

| File | What | Size (Nov 2026, 352 templates; raw / gzip) | Cache-Control |
|---|---|---|---|
| `catalog.json` | **The pointer.** Schema, version, publish time, the list of shards with sha256 and bytes, "news". The only file that changes name-in-place. | 2.3 KB / 0.9 KB | `public, max-age=60, s-maxage=60, must-revalidate` |
| `catalog/taxonomy.<h>.json` | sizes, categories, seasons, wedding traditions | 5.0 / 1.4 KB | `public, max-age=31536000, immutable` |
| `catalog/order.<h>.json` | gallery order (every id), featured ranking, leading categories | 7.1 / 2.8 KB | immutable |
| `catalog/search.<h>.json` | size aliases (platform names), query synonyms | 0.8 / 0.5 KB | immutable |
| `catalog/items-<group>.<h>.json` | template rows (id, name, size, style, cats, tags, brand, rev, trad), one file per group of primary categories | 4 to 22 KB / 1.3 to 5.2 KB each | immutable |
| `index.json` | the whole list in one file (the format before the catalog). Kept for older app versions still in the wild, for `scripts/render-template-previews.js`, and as the client's last fallback. | 85 KB / 19 KB | `CC_DATA` (a day, then revalidate) |
| `t/<id>.json`, `previews/<id>.webp` | one design and its thumbnail, fetched when a card is used / scrolled into view (unchanged) | | `CC_DATA` |

`<h>` is the first 12 hex digits of the sha256 of the file's exact bytes; the pointer carries the full sha256 and byte
count. A shard's name never changes while its content does, so a shard can be cached for a year everywhere.

Groups (`GROUPS` in the builder) put templates by their **first category**: `campaign` (campaign, launch, sale),
`wedding`, `celebrations` (party, event, personal, quote), `seasonal` (christmas, holiday), `food`, `business`
(corporate, finance, hiring, tech, real-estate, education), `lifestyle` (fashion, luxury, travel, beauty, fitness,
wellness), and `more` for any category not listed. A drop of new templates is usually themed, so it rewrites one or
two item shards plus `order`; people download those few KB (about 6 KB gzip for a wedding drop), not the whole list.
All ten shards together: 90 KB raw, about 25 KB gzip, the same as `index.json`.

Why these lines: the featured ranking lives in `order`, not in the items, so re-ranking costs about 3 KB (gzip) and
touches no item shard. Thumbnails and design files are not paths in the catalog: the client builds them from a
validated id and `rev` (`previews/<id>.webp?v=<rev>`, `t/<id>.json`), so a shard cannot point anywhere else.

### The pointer

```json
{
  "kind": "localeditor-template-catalog",
  "schema": 1,
  "version": "4c1f0e9a2b7d3e61",
  "publishedAt": "2026-11-23T09:14:02.000Z",
  "count": 352,
  "shards": [
    { "name": "taxonomy", "kind": "taxonomy", "path": "catalog/taxonomy.0e4c2a91b7f3.json", "sha256": "0e4c2a91b7f3…", "bytes": 5120 },
    { "name": "items-wedding", "kind": "items", "path": "catalog/items-wedding.9a…json", "sha256": "9a…", "bytes": 14002 }
  ],
  "news": { "at": "2026-11-23T09:14:02.000Z", "added": ["xmas-new-one", "xmas-new-two"] }
}
```

- `version` is the first 16 hex digits of the sha256 of every shard's name and sha256: same shards, same version.
- `publishedAt` changes only when `version` does (the builder carries it forward otherwise), so rebuilding without a
  change writes the same bytes (deterministic; `LE_CATALOG_NOW` fixes the clock in tests).
- `news.added`: the ids that the last change *which added templates* added (at most 200). The gallery shows them under
  a **New** chip for 30 days after `news.at`.
- `previous` (builder only, clients ignore it): the previous version's shard paths, so the builder keeps them one more
  publish.
- `schema` is the major version. A client only reads the schema it knows. A breaking change publishes a new pointer
  name (`catalog.v2.json`) beside the old one, so installed apps that only know `catalog.json` keep working until they
  update.

## 2. The client (`LE.templateCatalog`)

`assets/js/le-template-catalog.js`, 18 KB raw / 6 KB gzip, loads with the gallery module (`tplcatalog`, a dependency of
`templates` in `le-studio-lazy.js`); it is never part of the first load.

**Read** (`get()`): memory → the last good catalog in Cache Storage (`le-templates-v1`, every shard re-verified against
its sha256) → the network → `index.json` (through the worker, so a copy kept by an older version still works offline).
The UI never waits on the network when a stored catalog exists: the gallery draws from it at once and checks for an
update behind it.

**Check** (`refresh()`): when online and due, it fetches `catalog.json` with `cache: 'no-store'` (8 s timeout). Due
means: the gallery opens (at most every 5 minutes); the module loads (the studio's idle warm-up or the home screen's
template row) and a catalog is already stored; the connection comes back; or the tab is shown again (those three at most
every 30 minutes, the first one remembered across page loads). A person who never opened templates downloads nothing
until they do. Save-Data and offline skip the background checks; an open
gallery still checks.

**Update**: if `version` differs, it downloads only the shards whose sha256 it does not already hold (the hash is in the
name, so the worker and the HTTP cache may answer), checks each one's byte count and sha256 (Web Crypto) and its
schema, then assembles and validates the whole list. Only then does it commit: shards first, the `current` record last,
then it deletes shards the new version does not use. A failure at any step changes nothing: the last good catalog
stays and the next check tries again. Shards of two versions are never mixed: a stored catalog is only read through
its own record, which names exact hashes. A shard whose hash does not match is fetched once more with
`cache: 'reload'` (a bad copy in a cache is replaced); a second mismatch rejects the update.

Two tabs: the commit runs under a Web Lock (`navigator.locks`) where there is one, never replaces a newer stored
catalog with an older one (`publishedAt`), and tells the other tabs on a `BroadcastChannel`, which pick it up from
the cache without a download.

**In place**: the gallery listens (`LE.templateCatalog.on`). New data replaces the list for the next draw; if the
gallery is open and templates were added, a pill says "12 new templates"; it opens the **New** chip. The view the
person is looking at is not redrawn under them.

**Validation** (every byte from the network is untrusted):
- pointer: at most 64 KB; `kind`, `schema === 1`; `version` 16 hex; 1 to 64 shards; each `name` `^[a-z0-9-]{1,40}$`,
  `kind` one of `taxonomy`, `order`, `search`, `items`; `path` must equal `catalog/<name>.<sha256[0:12]>.json`
  exactly (a whitelist by construction: no `..`, no other folder, no other origin); `bytes` 1 to 2 MB, total at most
  8 MB; exactly one taxonomy and one order shard, at least one items shard.
- shard: its body's byte length equals `bytes`, sha256 equals `sha256`, JSON with the declared `kind`, at most 5000
  items; ids `^[a-z0-9][a-z0-9-]{1,63}$`; strings trimmed and stripped of `<` and `>`.
- the gallery renders text with `textContent` / escaped attributes only (as before), and still passes every design
  through `LE.design.parse` before use.

## 3. The service worker

Two routes in `swMain` (`scripts/build.js`), ahead of the general `assets/data` rule:

- `…/gallery/catalog.json`: **network first** (`cache: 'no-cache'`, so a 304 from CloudFront when nothing changed), the
  stored copy (`le-assets-v1`) only when the network fails. Never stale-while-revalidate, never precached.
- `…/gallery/catalog/<name>.<12 hex>.json`: **cache first** in `le-assets-v1`, never revalidated (content-addressed).

The client keeps its own copy too (`le-templates-v1`), so the size-capped `le-assets-v1` may drop a shard without
losing the offline list. `le-templates-v1` is not an `le-app-*` cache, so a new app version keeps it.

## 4. Building

```bash
node scripts/build-design-templates.js     # designs → gallery/index.json and t/ (runs the catalog builder at the end)
node scripts/render-template-previews.js   # thumbnails (see that script)
node scripts/build-template-catalog.js     # index.json → catalog.json + catalog/ (also run by scripts/build.js)
```

The builder reads `index.json`, writes shards whose content changed (unchanged shards keep their file), writes the
pointer last, and deletes shard files that neither the new nor the previous pointer names (the previous version's shards
stay one more publish, for a pointer still cached at the edge). It fails on a duplicate id, an unknown size, a shard
over 2 MB, or a featured id that is not a template.

## 5. Publishing to S3

A full deploy (`scripts/deploy.sh --apply`) does the right thing. Templates alone (no app release, `sw.js` unchanged):

```bash
node scripts/build-design-templates.js && node scripts/render-template-previews.js
scripts/deploy.sh --templates --bucket … --distribution …          # dry run
scripts/deploy.sh --templates --bucket … --distribution … --apply
```

Order (both modes), so no client can see a pointer whose files are not there yet:

1. `t/*.json`, `previews/*.webp`, `index.json` (`CC_DATA`).
2. `catalog/*.json` (`CC_YEAR`: `public, max-age=31536000, immutable`, `application/json`).
3. `catalog.json` (`CC_POINTER`: `public, max-age=60, s-maxage=60, must-revalidate`), then (full deploy) `sw.js`.
4. Invalidate `/assets/data/templates/gallery/catalog.json` (`--templates`), or the usual list (a full deploy already
   covers `/assets/data/*`).

The general `assets/data` passes exclude the catalog files, so a `--full` upload never overwrites a shard's one-year
header with a one-day one. `catalog_up` runs `verify()` first and refuses to upload a pointer whose shards are
missing or do not match their sha256. Old shards are removed by `--delete` only after the builder stopped keeping them
(two publishes later).

Rolling back: revert the template sources (or `index.json`) and build again. The builder gives the old content a new
`publishedAt`, so clients take it. Re-uploading an old `catalog.json` as it was does **not** roll back: a client never
replaces a catalog it holds with one published earlier (that rule is what makes an edge-cached stale pointer harmless).

CloudFront: `/assets/*` uses the `honor` cache policy, which follows these headers; query strings are not part of the
cache key (the `?v=<rev>` on thumbnails only busts the browser cache, which is why the deploy invalidates
`/assets/data/*`). No CSP change: everything is same-origin `fetch` (`connect-src 'self'`).

## 6. Trade-offs and open points

- Up to 60 s at the edge plus the client's check interval (5 minutes with the gallery open, else 30) before a publish is
  seen. Lower `CC_POINTER` if that matters; the pointer is 2 KB.
- First use downloads about 11 small files instead of one; over HTTP/2 or 3 that is one round trip, and every later
  publish costs only what changed.
- Thumbnails and designs still change under the same name (`previews/<id>.webp?v=<rev>`). Moving them to
  `previews/<id>.<rev>.webp` would make them immutable too; it needs `render-template-previews.js` and the home page to
  follow, so it is left for later.
- The list is still loaded whole into memory (352 rows, about 85 KB). Past roughly 5,000 templates, load item shards
  per category on demand and keep only `order` + `search` eager; the pointer format already allows it.
