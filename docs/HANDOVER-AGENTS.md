# Hand-over between justedit.io and agents.justedit.io

`assets/js/le-handover.js` (studio module `handover`, loaded by the File menu command or `?handover=1`). Tests: `tests/handover.test.js`.

## What it is
- On `agents.justedit.io` the File menu has **Open in my studio**; on `justedit.io` it has **Send to agent studio**. User click only.
- The receiving tab always creates a local copy after the person agrees. On the agents side this does not create or join an agent link session: linking stays the normal `justedit link` flow with its own consent.
- Browser agent mode (`LEAgent`) stays on justedit.io. The CLI, MCP server and agent kit install from npm/GitHub or `https://agents.justedit.io/downloads/`.

## Transport
1. Sender: `window.open(peer + '/studio/?handover=1')` (named window, re-used on later clicks).
2. Receiver: `{ type: 'le-handover-ready', v: 1, nonce }` to `window.opener`, targetOrigin = the exact peer origin. The nonce is 128 random bits, single use, valid 60 s.
3. Sender: accepts the ready only from that window and the exact peer origin, then posts once `{ type: 'le-handover', v: 1, nonce, from: { id, name }, design, assets: [{ sha256, mime, blob }] }` (structured clone, Blobs).
4. Another click: `{ type: 'le-handover-request' }` to the open window; it answers with a fresh nonce. Unlimited sends; an old message (spent nonce) is refused.
- Receiver checks: `event.origin` exactly the peer (main accepts only `https://agents.justedit.io`; agents accepts `https://justedit.io` and `https://www.justedit.io`), `event.source === window.opener`, nonce matches and is unexpired.
- Never sent: link token, `la`/`ln`/`lo`, any loopback address or permission, notes. Nothing goes in a URL. Neither site can frame the other (`frame-ancestors 'none'`, `X-Frame-Options: DENY`). justedit.io has no `127.0.0.1` in any CSP.
- Loopback only (tests): `window.LE_HANDOVER_PEERS = { role, peer }` stands in for the two hosts. Ignored on any other host.

## The check: `LE.handover.verify(msg, { origin })`
No storage, no network (except the same-origin schema file). Returns `{ ok, errors, unknown, removed, changed, flagged, rejected, stripped, notes, assets, design, project }`.
- `type`/`v` must be `le-handover`/1; design `format`/`version` must be `justedit-design`/1.
- Caps: design JSON 12 MB, 1-50 pages, 600 layers a page, 3000 in all, strings 8000 characters, 400 assets, 80 MB each, 200 MB together.
- Schema: walked against `schema/design-1.json`; unknown keys dropped and listed, numbers clamped to the schema range, values that do not fit removed.
- Assets: MIME allow-list (PNG, JPEG, WebP, GIF, AVIF, SVG, WOFF2, WOFF, TTF, OTF), magic bytes must agree with the declared type, decode test (`createImageBitmap` or `FontFace`), SHA-256 recomputed and equal to the declared hash, and the hash must be referenced by the design. Unreferenced files (fonts included, the format has no font files yet) are dropped and listed.
- SVG (files and inline layers): refused with scripts, event handlers, `foreignObject`, `iframe`/`embed`/`object`, entities/DOCTYPE, `javascript:`, outside `href` or `url()`, `@import`.
- References: any 64-hex value must be a verified asset; `src`/`asset` with `https:` are kept and flagged, never fetched; `data:`, other schemes and file paths are removed.
- Links: only `https:`, `mailto:` and `#page-<id>`.
- Text: C0/C1 controls (except tab and newline) and bidi embedding/override/isolate marks are stripped everywhere.
- Then the studio's own reader (`LE.design.parse`: `LE.project.validate`, effect parameters by the effect catalogue).

## The sheet
What came in (name, pages, layers, pictures), from which origin, what was removed, changed or flagged. **Import** / **Cancel**. Cancel stores nothing.
Pairing: `sender origin | source design id -> local copy id` (localStorage `le-handover-pairs`). On a repeat send the sheet shows pages/layers added, removed and edited, and offers **Update my copy** (default: a version named "Before the update from ..." is saved first, so Version history restores it; no other design is touched) or **Save as new copy**. The first send always makes a new copy.
