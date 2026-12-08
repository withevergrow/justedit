# Styled QR codes (`LE.qr`)

One engine draws every QR code in JustEdit: the tool page (`/qr-code-generator/`), the studio's QR element, the quick makers, agents and "Make many". A code is described by a **style spec**, which is plain data. Nothing is fetched and nothing leaves the device.

| File | Role |
|---|---|
| `assets/js/le-qr.js` | The engine. No dependencies beyond the vendored encoder (`assets/vendor/qrcode.js`). Loads in a page, in the studio (loader ids `qr`, `qrui`) and in Node (`require`). |
| `assets/js/le-qr-ui.js`, `assets/css/qr.css` | The editor, the exports and "Make many", shared by the tool page and the studio dialog. |
| `assets/js/le-qr-sticker.js` | `LE.qr.stickers`: 24 sticker designs around a code, as SVG or editable layers, with a whole-sticker test scan. Loaded with the editor (and by makers that use a sticker look). |
| `assets/js/makers/paycounter.js` | The "Shop payment display" maker: 15 print-ready UPI counter designs (see MAKERS.md). |
| `assets/data/help/qr.json` | Help texts for every `data-le-help` id in the editor, the stickers, the makers' QR style and the payment displays. |
| `assets/vendor/jsqr.js` | The decoder (jsQR 1.4.0, Apache-2.0). Loaded on demand by `check`. |
| `tests/qr.test.js` | Every preset, shape, eye pair and content type is drawn and read back. |

## The API

```js
LE.qr.ready()                       // Promise: the encoder is loaded
LE.qr.matrix(text, { ec })          // { n, version, rows, dark(r, c) }
LE.qr.svg(spec, { caption })        // one SVG string: no script, no links, pictures only as data: images
LE.qr.canvas(spec, px)              // Promise<canvas>, drawn from that SVG (browser)
LE.qr.layers(spec, { x, y, w, id }) // open-format design layers: the code, and a frame split into a plate and a text layer
LE.qr.check(spec)                   // Promise<{ ok, contrast, quiet, logoCover, decoded, version, ec, notes[] }>
LE.qr.inspect(spec)                 // the same report without the test scan (synchronous, works in Node)
LE.qr.applyFix(spec, note.fix.patch)
LE.qr.encode(type, values)          // { text, error }
LE.qr.presets(brand), LE.qr.preset(id), LE.qr.withStyle(text, styleOrPresetId), LE.qr.styleOf(spec)
LE.qr.clean(spec)                   // whitelist: unknown keys dropped, values clamped
LE.qr.fileName(text, 'png')         // "wifi-guest.png", "example-com-menu.png"
```

## The style spec

```json
{
  "text": "https://example.com/menu",
  "ec": "M",
  "shape": "dots",
  "eye": { "outer": "rounded", "inner": "dot", "outerColor": "#C2410C", "innerColor": "#7C2D12" },
  "fg": { "type": "linear", "angle": 45, "stops": [{ "at": 0, "color": "#9F1239" }, { "at": 1, "color": "#C2410C" }] },
  "bg": "#FFF8F1",
  "quiet": 4,
  "radius": 0.06,
  "image": { "src": "data:image/png;base64,…", "size": 0.22, "fit": "contain", "round": 0.2 },
  "picture": { "src": "data:image/jpeg;base64,…", "dim": 0.6 },
  "frame": { "style": "label", "text": "Scan me", "color": "#9F1239" }
}
```

| Key | Values | Notes |
|---|---|---|
| `text` | up to 1,200 characters | What the code holds. |
| `ec` | `L` `M` `Q` `H` | Error correction. A centre picture always uses `H`; a background picture at least `Q`. |
| `shape` | `square` `rounded` `dots` `diamond` `vbars` `hbars` `connected` | The data modules. `connected` rounds only the corners that have no neighbour. |
| `eye.outer` / `eye.inner` | outer: `square` `rounded` `circle` `leaf`; inner: `square` `rounded` `dot` `leaf` | The three corner finders. `outerColor` and `innerColor` are optional. |
| `fg` | a hex colour, or a gradient `{ type: "linear" \| "radial", angle, stops }` with 2 or 3 stops | Stops may be plain colours (`["#0E7490", "#1D4ED8"]`); they are spread evenly. |
| `bg` | a hex colour, or `null` | `null` is a see-through background. |
| `quiet` | 0 to 8 (default 4) | The empty margin, in modules. |
| `radius` | 0 to 0.25 | Corner radius of the tile, as a share of its width. |
| `image` | `src` (a `data:` image up to 120,000 characters), `size` 0.1 to 0.3, `fit`, `round` 0 to 0.5, `plate` | A logo or photo in the middle. The modules behind it are cleared for a padded rounded plate. |
| `picture` | `src`, `dim` 0.35 to 0.9 | A picture behind the code. It is washed with the background colour, dark modules become dots, light modules small light dots, and the finders sit on light plates. Off unless given. |
| `frame` | `style`: `label` `tab` `badge` `ticket`; `text` up to 32 characters; `color`, `ink` | A call to action around the code. |

A spec with only `text`, `fg` (one colour), `bg` and `ec` is the studio's old plain code and is drawn exactly as before (`shape-rendering="crispEdges"`, a 4-module margin). Any other key switches to the styled renderer.

**Eye pairs.** Scanners find a code by the 1:1:3:1:1 rhythm of its corners along rows, columns and diagonals, so a centre only reads reliably inside a frame of similar roundness. `LE.qr.EYES.pairs` lists what goes with what: `square` → `square`, `rounded`; `rounded` → `rounded`, `dot`, `leaf`; `circle` → `dot`; `leaf` → `leaf`, `rounded`. The editor offers only these. Any other pair can still be drawn, but the test scan usually fails it and offers "Match the corner centres". Alignment squares are always drawn solid.

## Content types

`LE.qr.encode(type, values)`; `LE.qr.TYPES` describes the form fields.

| Type | Values | String |
|---|---|---|
| `link` | `url` | the link; `https://` is added when no scheme is given |
| `text` | `text` | as typed |
| `wifi` | `ssid`, `password`, `security` (`WPA` `WEP` `nopass`), `hidden` | `WIFI:T:WPA;S:…;P:…;;` (the same string as `LE.makers.wifiPayload`) |
| `contact` | `first`, `last`, `org`, `title`, `phone`, `email`, `url`, `address`, `note` | vCard 3.0, lines joined with `\n` |
| `email` | `to`, `subject`, `body` | `mailto:…?subject=…&body=…` |
| `phone` | `phone` | `tel:…` |
| `sms` | `phone`, `message` | `SMSTO:number:message` |
| `chat` | `link` | an `https://` link the person pastes from their chat app, unchanged |
| `location` | `lat`, `lng`, `label` | `geo:lat,lng?q=label` |
| `event` | `title`, `start`, `end`, `allDay`, `location`, `notes` | an iCalendar `VEVENT` in a `VCALENDAR`, local time |
| `pay` | `upiId`, `payee`, `amount`, `note`, `currency` | `upi://pay?pa=…&pn=…&am=…&cu=INR&tn=…` (the same string as `LE.makers.payPayload`) |
| `whatsapp` | `phone` (with country code), `message` | `https://wa.me/<digits>?text=…` |
| `social` | `network` (`LE.qr.SOCIAL`), `handle` (a name or a full `https://` profile link) | the network's public profile address, e.g. `https://www.instagram.com/name/` |
| `app` | `store` (`apple`, `google`, `other`), `link` (a store link, or an Android package name) | the store link; App Store links must be on `apple.com`, Play links on `play.google.com` |

**Field checks.** `encode` also returns `fields`: `{ key: message }` for what is wrong (`LE.qr.fieldErrors(type, values)` alone). UPI: `pa` must look like `name@handle`; `pn` is required (under 100 characters); `am` is optional, positive, at most two decimals and at most ₹1,00,000 (most apps refuse more for a static code); `tn` under 80; `cu` is `INR` only. The editor shows each message under its field and the preview fades until it is fixed.

Limits: 1,200 characters. Longer content is refused with its length. A code above version 10 (57 modules across) gets the note "This code is getting dense"; above version 20 it is a warning.

## The scannability guard

`check(spec)` runs on every change in the editor. A note is `{ level: "fail" | "warn" | "info", code, text, fix: { label, patch } }`; `ok` is false when any note fails.

| Check | Rule | Fix offered |
|---|---|---|
| Contrast | WCAG ratio of every dot and eye colour against the background. Under 2.5 fails, under 4 warns. | Make the dots darker |
| Inverted | Light dots on a dark background warn. | Swap the colours |
| Quiet zone | Under 2 modules warns; 2 or 3 is a note. | Add the margin back |
| Picture cover | The plate may hide up to 12% of the data area, and `size` up to 0.3. | Make the picture smaller |
| Density | See the limits above. | none |
| Test scan | The code is drawn at two sizes (about 4 and 9 pixels per module) and read back with the vendored decoder. Both must return the exact text. | Match the corner centres, Dim the picture more, Make the picture smaller or Use square dots |

The tool page and the studio dialog do not download, copy, hand over or place a failing code until the person chooses "Download anyway" ("Add anyway" in the studio). A scan badge above the status line says it at a glance (Scans / Scans, with a caution / Will not scan, with the contrast ratio and the size), and a contrast problem is explained in words ("about 4:1 or more: darken the dots, lighten the background, or tap the fix").

`LE.qr.readBack(markup, text, { aspect, widths })` test-scans any SVG that holds a code; stickers use it to read the whole sticker back.

## The editor

Order, for low effort first: the preview and its badge (sticky on wide screens), **What the code holds** (14 content types as icon chips and a form with field checks), **Looks** (the presets drawn with the person's own content), then five folds (`<details class="qr-sec le-fold" data-le-fold="qr-…">`, each summary shows the current choice):

| Fold | Galleries (every tile is a real render of this code with that choice) |
|---|---|
| Dots and corners | dot shape (7), corner frames (4), corner centres (only the pairs that scan) |
| Colours | colour pairs (10, brand kit colours first), gradients (9 and "one colour"), corner colour (8); custom colour inputs and a see-through switch |
| Logo or picture | centre logo: none, your upload, 16 built-in line icons drawn in the dot colour; size, fit, roundness; a dimmed background photo |
| Frame or sticker | the 5 frames and the 24 stickers in five groups; words with quick chips, a second line, colour swatches (brand first) and a custom colour, an icon |
| Margin and strength | margin 2/3/4/6, error correction L/M/Q/H (locked to H with a logo), rounded tile |

Galleries render only while their fold is open, 160 ms after a change. Exports on the tool page: PNG at screen sizes or print widths at 300 dpi (3, 5 and 10 cm, A6 and A4 widths), SVG, PDF (one or a sheet, A4 or Letter), copy, open in the editor; a chosen sticker goes into every export (`UI.out.png/svg/pdf/copy/studioLink` take it).

## Stickers (`LE.qr.stickers`)

```js
var K = LE.qr.stickers;
K.DESIGNS                         // [{ id, name, group, label, sub, icon, color, font }], 24 designs
K.svg({ design: 'bubble', text: 'Scan me!', color: '#1D4ED8' }, spec, { square })   // one SVG
K.layers(sk, spec, { x, y, w })   // art (svg, assetId "qr:sticker"), the code (svg, assetId "qr:code", with qr), words (text)
K.check(sk, spec)                 // LE.qr.check on the code, then the whole sticker read back at two sizes
```

`sk` is `{ design, text (≤ 28), sub (≤ 40), color, paper, icon }`, cleaned by `K.clean`. Groups: Scan me (speech bubble, bubble below, rounded badge, die-cut sticker with a white border and soft shadow, round sticker, phone frame, arrow call-out, arrow above, scan corners, top tab, ribbon banner, rosette seal), Shop and pay (Pay here, Follow us, Review us, Order here, hang tag), Café, menu and Wi-Fi (table tent, Wi-Fi, Menu), Events (ticket stub), Playful (instant photo, neon glow, postage stamp). The code always keeps its own light tile and a margin of at least 3 modules, so the decoration never touches it; words on a colour switch between white and dark for 4.5:1; shadows are stacked translucent shapes (no filters). Icons are drawn in this file, not taken from any company.

In the studio, Elements → Quick add → **QR sticker** (command `addQrSticker:<design>`) opens the editor on the sticker fold; **Add to design** puts the sticker in as one named group ("QR sticker · …") in one undo step. The code inside keeps its spec, so Edit QR works on it; the words are ordinary text layers. Copying a sticker from the tool page carries it on the clipboard and pastes as the same group.

## In makers: the "QR style" picker

Every maker that draws a scannable code (`ticket`, `businesscard`, `idbadge`, `voucher`, `flyer`, `payposter`, `qrinvite`, `wifisign`; or any with `qrLook: true`) gets a last input `qrlook` (`LE.makers.qrLookInput()`, type `choice`, `ui: 'qrlook'`). The ids are `LE.makers.QR_LOOKS`: `standard` (the default: exactly the code the maker always drew), seven code looks (presets) and the 24 sticker ids. The form shows it as a grid of real renders (`LE.qr.stickers.picker`). The choice is stored in `doc.maker.values.qrlook`, so Edit details keeps it (this closes the old "qrStyle is not stored" limit for the form). With a sticker the code's slot holds the whole sticker (square-fitted) and the maker's own code tile (`qr-tile`, `qr-frame`, `qr-corners`, `qr-shadow`, `qr-glow`) is left out. `opts.qrStyle` from an agent still wins.

## In the studio

A QR element is an `svg` layer with `assetId: "qr:code"`; its spec lives in `meta.studio.qr[layerId]` and round-trips through `.jepack` and `.jedesign.json`. "Edit QR" opens the same editor as the tool page. Pictures are embedded in the layer's SVG as `data:` images, so one layer is limited to 200 KB (the editor shrinks uploads to fit).

- **Open in the editor** (tool page) builds the studio's own template link (`/studio/#d=…`) with one layer that has `qr` and no `svg`. Links hold 30,000 characters, so a picture inside the code is made smaller until it fits, or left out and said so.
- **Copy** writes a PNG and an HTML fragment whose `<img>` carries the layer in `data-le-design`. Pasting in the studio makes the editable element; pasting anywhere else gives the picture.
- **Make many** reads a list with `LE.variables.parseCSV` / `parseFile` (CSV, TSV, Excel with a sheet picker; cells are text, formulas are never run), maps columns to the content type's fields, an optional label column and an optional file-name column, and writes a zip of PNG or SVG files (`LE.variables.ZipWriter`) or a PDF sheet on A4 or Letter with cut marks (`LE.variables.PdfWriter`). Rows that are empty or too long are listed with "Fix here" and left out. Each code is test-scanned as it is made; one that fails is left out too, and the zip then carries a `left-out.csv`. Row caps are `LE.variables.rowCap()`.

## For agents

There is no separate QR operation. Add an `svg` layer with `qr` settings and no `svg`; the studio draws it and keeps the settings for "Edit QR". Problems come back as warnings named `qr-contrast`, `qr-logo`, `qr-dense` and so on.

```json
{ "op": "add", "layer": { "id": "menu-qr", "type": "svg", "x": 340, "y": 300, "w": 400,
  "qr": { "text": "https://example.com/menu", "shape": "dots", "bg": "#FFF8F1",
          "fg": { "type": "linear", "angle": 45, "stops": ["#9F1239", "#C2410C"] },
          "eye": { "outer": "rounded", "inner": "dot" }, "radius": 0.06,
          "frame": { "style": "label", "text": "Menu" } } } }
```

The same layer in a design file (`.jedesign.json`):

```json
{ "format": "justedit-design", "version": 1, "name": "Wi-Fi card",
  "pages": [{ "width": 1080, "height": 1350, "background": "#F3F8F1", "layers": [
    { "id": "title", "type": "text", "text": "Guest Wi-Fi", "font": "Plus Jakarta Sans", "size": 96, "color": "#14532D", "align": "center", "x": "center", "y": 140, "w": "86%" },
    { "id": "wifi-qr", "type": "svg", "x": 240, "y": 380, "w": 600,
      "qr": { "text": "WIFI:T:WPA;S:Corner Cafe Guests;P:flatwhite2026;;", "shape": "connected", "fg": "#14532D", "bg": "#FFFFFF",
              "eye": { "outer": "rounded", "inner": "rounded" }, "radius": 0.08, "frame": { "style": "ticket", "text": "Scan to join" } } }
  ] }] }
```

Leave `h` out: it follows from the code's proportions (a frame makes it taller than wide). Makers that draw a code (`wifisign`, `payposter`, `qrinvite`) take a look for it: `{ "op": "make", "maker": "wifisign", "values": { … }, "qrStyle": "ocean" }`, where `qrStyle` is a preset id or a style spec. In maker code, `env.qr(text, { …, style })` does the same for one code.

## UPI app logos: the law and the brand rules (researched 18 Nov 2026)

Decision: **no UPI, BHIM, NPCI, RuPay or payment-app logo is bundled.** Displays say "Scan & pay with any UPI app" in plain words (and in nine Indian languages), show the UPI ID as text, and use a phone-and-scan icon drawn here. The payment display maker has an **Acceptance logos** slot where a shopkeeper adds the official decals their own bank or payment provider gave them, if that provider's terms allow it; the hint says so.

What we found:

- **NPCI / BHIM UPI brand guidelines** ([2026 PDF](https://www.npci.org.in/uploads/BHIM_UPI_Guidelines_2026_012a0b1bce.pdf), [older copy](https://www.npci.org.in/PDF/npci/brand-center/BHIM%20UPI%20Guidelines.pdf)): every page says no part of the mnemonics or artwork may be reproduced without written permission, and calls the marks NPCI's copyrighted and trademarked property. The users of the mark are NPCI, banks, partners, merchants and PPI players inside UPI. The "Standard Static QR" layout is built around a partner logo, defined as the acquiring bank, payee PSP or payment aggregator that onboards the merchant, so the official logo-bearing standee is issued by the acquirer, not designed by the shopkeeper. That layout also requires "UPI ID: …", an issue date and a QR at least 60% of the height, prohibits custom messages and images, and says no other QR or sticker may sit beside a UPI QR sticker. NPCI circular OC 190 (2024) reiterates compliance for offline merchant QRs ([link](https://www.npci.org.in/PDF/npci/upi/circular/2024/UPI-OC-190-FY-23-24-Reiteration-of-compliance-to-OC-163-OC-163A-and-OC-100.pdf); we could read only its summary). Our displays are therefore not presented as official UPI standees and carry no UPI mark.
- **Google Pay** ([India web brand guidelines](https://developers.google.com/pay/india/api/web/brand-guidelines), [omnichannel guidelines](https://developers.google.com/pay-wallet/regions/india/api/otherapis/omnichannel/brand-guidelines)): the marks are licensed only to show Google Pay as a payment option inside an approved integration ("use only the logo provided by Google", approval needed for every place it appears). In-store signage made by a third-party tool is not covered. The [Google Pay for Business terms](https://pay.google.com/intl/en_in/about/business/terms/) license the merchant's brand to Google, not the other way, and forbid suggesting endorsement.
- **PhonePe** has a [developer branding page](https://developer.phonepe.com/docs/branding) for integrators only, and has publicly said unauthorised use of its logo will invite legal action ([report](https://www.thestatesman.com/india/phonepe-responds-to-madhya-pradesh-congress-on-alleged-usage-of-brand-logo-on-posters-says-may-take-legal-action-1503195104.html)). **Paytm** publishes no third-party logo licence; its own blog points to NPCI's brand centre for UPI images ([link](https://paytm.com/blog/payments/upi/legal-use-upi-images-commercial)). No public licence was found for Amazon Pay or BharatPe. These companies hand standees to their own onboarded merchants.
- **Indian trade mark law** ([Trade Marks Act 1999](https://www.indiacode.nic.in/bitstream/123456789/1993/1/a199947.pdf)): section 29 covers use of a registered mark in the course of trade, including advertising; section 30 allows use in accordance with honest practices and descriptive use such as intended purpose. Naming an app in plain text ("pay with any UPI app") is descriptive and low risk; reproducing a stylised logo goes further than needed, suggests affiliation and also touches copyright in the artwork. (Read from secondary sources, not verified verbatim.)
- **The code itself**: the UPI linking specification (`upi://pay` with `pa`, `pn`, `am`, `tn`, `cu`; `pa` and `pn` required, `am` optional for a static code; [mirror](https://www.labnol.org/files/linking.pdf), referenced by [Google's docs](https://developers.google.com/pay/india/api/android/in-app-payments)) is public, and NPCI circular 18 says a static QR's amount may be typed by the customer. Nothing we found stops a person encoding their own UPI ID; business use of a personal ID is governed by the bank's terms and the P2PM merchant category. The hints tell shopkeepers to check the code with their own app before printing and that the official standee is free from their bank or payment provider.

Not verified: the full text of OC 190, NPCI's brand-policy page (it would not load), RuPay's guidelines, the NPCI-hosted copy of the linking spec and the P2PM circular. An owner or lawyer should confirm before anything with a third-party mark is added.

## Known limits

- A QR element filled from a field (`bind.content`, `docs/VARIABLES.md`) is still redrawn as a plain code in the template's two colours.
- An agent's `qrStyle` option applies when the page is built and is not stored in `doc.maker`; the form's QR style (`values.qrlook`) is stored and survives Edit details.
- Sticker words are SVG text in a system font on the tool page and inside makers; in the studio they are text layers in the design's font. Long words shrink to fit (28 characters at most).
- Event kit draws no code, so it has no QR style; menus are made with the catalogue maker, which draws no code either (use a Menu or Table tent sticker from Elements).
- PDF pages are JPEG images on white paper, so a see-through background prints as white.
- Frame words are SVG text in the system font; in the studio, use `LE.qr.layers` or type a text layer when a brand font matters.
