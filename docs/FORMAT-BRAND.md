# The brand file (`brand.jebrand.json`)

One brand as plain JSON: colours with roles, fonts by role, logos, spacing, tone words and do / don't lines. A person keeps it in the studio's **Brand kit**; an assistant or a script reads the same file and checks its designs against it. It is declarative data only: nothing in it is ever run, and the reader refuses markup, web addresses and paths that leave the folder.

Schema: `schema/brand-1.json`. Reader, checks and Brand kit conversion: `assets/js/le-brand.js` (`LE.brand`, also loadable from Node). Example: `examples/brand/brand.jebrand.json`.

Files with the older names still open: `*.lebrand.json` and `"format": "localeditor-brand"` are read exactly like the new ones. New files are written as `.jebrand.json` with `"format": "justedit-brand"`. A file you edit in place keeps its name and its `format` value. The schema address stays `https://justedit.io/schema/brand-1.json`, and its `format` accepts both ids.

A brand file from someone else is data only: nothing in it runs, and it loads nothing by itself. Logos are embedded pictures (PNG, JPEG, WebP or GIF, checked before use) or paths to a file next to the brand file; no logo is ever fetched from the web. Names and notes have control characters and `<` `>` taken out when the file is read.

```json
{
  "$schema": "https://justedit.io/schema/brand-1.json",
  "format": "justedit-brand",
  "version": 1,
  "name": "Harbour Bakery",
  "colors": [
    { "role": "primary", "value": "#14213D", "name": "Harbour navy" },
    { "role": "accent", "value": "#E0B354" },
    { "role": "background", "value": "#FFF8EC" },
    { "role": "text", "value": "#17131F" }
  ],
  "fonts": { "heading": { "family": "Anton", "weight": 400 }, "body": { "family": "Inter", "weight": 400 } },
  "logos": [ { "id": "main", "src": "assets/harbour-logo.png", "on": "light", "clearSpace": 0.25, "minWidth": 120 } ],
  "spacing": { "unit": 8, "margin": 64, "gap": 24, "radius": 16 },
  "tone": ["warm", "plain", "local"],
  "do": ["Lead with the product or the date, one idea per page."],
  "dont": ["Do not stretch or recolour the logo."],
  "rules": { "neutrals": true, "contrast": 4.5 }
}
```

## Fields

| Field | Meaning | Limits |
|---|---|---|
| `name` | The brand's name. | 80 characters |
| `colors` | A list of `{ role, value, name? }`, or the short form `{ "primary": "#14213D", … }`. `value` is a solid colour. Usual roles: `primary secondary accent background surface text muted success warning danger`; any short lower-case name works. | 40 |
| `fonts` | By role: `heading`, `subheading`, `body`, `accent`. Each is a family name from the font list (`justedit catalog fonts`) or `{ family, weight }`. | — |
| `logos` | `{ id, src, name?, on?, clearSpace?, minWidth? }`. `src` is a path next to the brand file, or an embedded PNG, JPG, WebP or GIF as `data:image/…;base64,` (up to 256 KB each). `on`: `light`, `dark` or `any` background. `clearSpace`: empty space around the logo as a share of its shorter side. `minWidth`: smallest width in pixels. | 8 |
| `spacing` | Preferences in pixels for a 1080-wide page: `unit`, `margin`, `gap`, `radius`. Read by people and assistants; not checked. | — |
| `tone` | A few words for the voice of the text. | 12 words |
| `do`, `dont` | Short lines of plain text. Read by people and assistants; not checked. | 20 lines of 300 characters |
| `rules.neutrals` | Pure black and white are allowed next to the palette (default `true`). | — |
| `rules.contrast` | The ratio body text must reach on a brand colour (default 4.5; text of 24 px and larger needs 3). | 1–21 |

The whole file may be up to 2 MB. The reader refuses: text with markup or `javascript:`, keys named `__proto__`, `constructor` or `prototype`, logo paths with `..`, a leading `/` or a web address, embedded logos that are not one of the four picture types (no SVG), and colours that are not solid.

## A design that follows a brand

A design names its brand with one field (`docs/FORMAT-DESIGN.md`):

```json
{ "format": "justedit-design", "version": 1, "brand": "brand.jebrand.json", "pages": [ … ] }
```

- **A path** (`"brand": "brand.jebrand.json"`, in the design's folder or below it, ending in `.json`). The command line, the MCP server and CI read the file. A browser cannot read a file by path, so the studio records the path, writes it back unchanged, and checks nothing by itself.
- **Inline** (`"brand": { "name": …, "colors": … }`; `format` may be left out). The design is self-contained and the studio checks it too.
- **Neither**: pass `--brand <file>` to `check`, `lint` or `brand check`.

## What is checked

`LE.design.lint` (and so `justedit check`, `lint`, `brand check`, MCP `design_check` / `brand_check`) adds these warnings. Each has the layer id, a JSON pointer and, where one change settles it, a `fix`: one operation in the `apply` vocabulary.

| kind | Reported when | fix |
|---|---|---|
| `brand-color` | A page background, text colour, shape fill, outline, highlight, line or graphic colour is not in the palette (within a hair). Black and white pass unless `rules.neutrals` is `false`. Photos, gradients and field-bound colours are not judged. | The nearest brand colour. |
| `brand-font` | Text uses a family that is not a brand font. | `heading` for text of 48 px and larger, else `body`. Check that the text still fits. |
| `brand-contrast` | Text sits on a brand colour (the page colour, a covering rectangle or its own highlight) and does not reach the ratio. | The brand colour that reads best there, preferring the `text` role. |
| `brand-logo-size` | A logo layer is narrower than `minWidth`. | The width and matching height. |
| `brand-logo-space` | A logo's clear space runs past the page edge, or another layer sits inside it. | A new position for the edge case; neighbours are named, not moved. |

A **logo layer** is an image, graphic or icon whose id is a brand logo's `id` or `logo-<id>`, or whose id or name contains the word `logo`.

```bash
justedit brand show brand.jebrand.json                 # check the brand file, print what it asks for
justedit check poster.jedesign.json --brand brand.jebrand.json
justedit brand check poster.jedesign.json --json       # → { problems: [ { kind, layer, message, fix } ], fixes: [ … ] }
justedit brand check poster.jedesign.json --fix        # apply every fix in one batch, check again
```

`fixes` is a ready operation list: updates to the same layer are merged. Apply it with `justedit apply`, MCP `design_apply` or `LEAgent.apply`, then check again and look at a render: a fix chooses the nearest colour, not the best design.

## The studio's Brand kit

Brand kit → **Brand file** has two buttons.

- **Import brand file** (older `.lebrand.json` files open too) replaces the kit's colours and fonts with the file's and adds its embedded logos. Logos named by path cannot be read by a browser; the studio says how many were left out.
- **Export brand file** downloads `<name>.jebrand.json` with the kit's colours, its heading, subheading and body fonts and its logos (embedded, up to 256 KB each).

The kit stores colours without roles. On export, roles, tone, spacing and the do / don't lines come from the brand file imported in this tab, or from the open design's inline brand; otherwise the lightest colour becomes `background`, the darkest `text`, then `primary`, `accent`, `colour-1`…. Edit the roles in the file if the guess is wrong.

## API (`LE.brand`)

```js
LE.brand.read(textOrObject)            // → { ok, brand, errors: [{ path, message }], warnings }
LE.brand.lint(project, brand)          // → [{ path, kind, message, layer, fix }]
LE.brand.fixes(warnings)               // → operations for apply
LE.brand.summary(brand)                // → a short text for an assistant
LE.brand.toKit(brand, kit) / fromKit(kit, previousBrand)
```

In Node: `require('<site>/assets/js/le-brand.js')` gives the same object (no DOM needed for `read`, `lint`, `fixes`, `summary`).

## Business profiles (`le-business-profiles`)

One set of business details for the makers and Documents, kept in `localStorage` under `le-business-profile` on this device only (nothing is uploaded). The data module is `assets/js/le-profile.js` (`LE.profile`, also loadable from Node); the editor is `assets/js/le-profile-ui.js` with `assets/css/le-profile.css`. Both studios list them in their loader maps as `profile` and `profile-ui`: `LE.modules.need('profile')` gives you `LE.profile`, and `LE.profile.open()` loads the editor. Any element with `data-le-profile-open` (value: an optional fold to open, such as `tax`) opens the editor in either studio.

The editor is reachable from the studio's Settings and makers gallery, the PDF Studio's Settings and Documents panel, and a one-time card the first time someone opens a business maker or Documents while the profile is empty. Fields are grouped in folds (Business, Contact, Address, Tax and registration, Getting paid, Social, Signature, Backup) with a live preview of the logo and colours, and it saves as you type.

```js
LE.profile.get()              // → the whole profile (every field present, '' when empty)
LE.profile.set(patch)         // merge (colors, ids, social merge key by key; null or '' clears) → { ok, profile }
LE.profile.onChange(fn)       // fn(profile) after every set / import / clear, and when another tab changes it → unsubscribe()
LE.profile.toSeller()         // → { seller: { name, tradeName, address, email, phone, website, gstin, pan, vat, … , state }, logo, signature, country, accent, upi, bank: { name, holder, account, code, iban, bic } }
LE.profile.isEmpty() / filled() / addressLines() / oneLine() / taxLine(p, max) / siteText()
LE.profile.checkId(key, value, country)  // true | false | null (no rule): LE.docs.idOk when le-docs-core.js is loaded, else plain format rules
LE.profile.ibanOk / bicOk / upiOk / emailOk / problems()
LE.profile.toJSON() / fromJSON(text) / importJSON(text) / download()   // the .json file
LE.profile.fromDocuments()   // Documents' first saved seller (le-documents-v1) as a profile, or null
LE.profile.forMaker(def) / prefill(def, values, { sample, from, typed, force })   // what the makers fill
LE.profile.open({ focus, where, onClose }) / prompt({ where, before | host, text })
```

### Several profiles, the business behind them, and the previous document

A person can keep several business profiles (a shop and a side consultancy, or the businesses an accountant works for). One is **active**: `get()`, `set()`, `toSeller()`, `forMaker()`, `prefill()` and every other call above read and write the active one, so existing callers keep working unchanged. Storage is `localStorage` key `le-business-profiles` (`{ v: 2, active, profiles: [ … ] }`); the active profile is also mirrored to the old key `le-business-profile`, and a device that only has the old key is migrated to a one-profile list automatically on first read.

Each profile also carries what the setup questions learn about the business:

| Field | Meaning |
|---|---|
| `id` | `p-<base36>`, stable; set by the module |
| `kind` | `freelancer shop restaurant salon agency trade manufacturer school ngo legal landlord photographer events other`, or `''` |
| `taxReg` | `'yes'`, `'no'` or `''` (not answered): registered for the country's GST / VAT / sales tax |
| `currency` | ISO 4217 code (`INR`, `GBP`, `USD`, …), or `''` |
| `makes` | What they make most: up to 8 of `invoice quote receipt menu poster card letterhead certificate pricelist voucher social payment` |
| `setup` | `'done'`, `'skipped'` or `''`: whether the setup questions were answered |

Contract for editors (Documents, makers, Settings). Call defensively: `if (LE.profile && LE.profile.needs) …`.

```js
// Profiles
LE.profile.list()               // → [{ id, name, initials, logo, color, hue, kind, country, taxReg, setup, empty, active }] in the order they were made
LE.profile.onListChange(fn)     // fn(list()) when a profile is added, removed, renamed or switched → unsubscribe()
LE.profile.active()             // → the active profile's id
LE.profile.use(id)              // make it active → true | false; onChange listeners get the new profile
LE.profile.create(data?, opts?) // a new profile from data (sanitised) → its id; it becomes active unless opts.use === false
LE.profile.remove(id)           // → true | false; removing the last one leaves one blank profile; a new active one is chosen
LE.profile.duplicate(id)        // a copy named "<name> copy", not active → its id
LE.profile.byId(id)             // → the whole profile, or null
LE.profile.avatar(p?)           // → { logo, initials, hue } for a chip: the logo when there is one, else two initials on a hue
LE.profile.exportAll() / downloadAll()   // every profile in one file (format below)
LE.profile.importJSON(text, { add })     // a one-profile file replaces the active profile (as before) unless add: true;
                                         // an all-profiles file adds them (a profile with the same id is replaced)

// The business
LE.profile.ready()              // → Promise, resolves once assets/data/profile-rules.json is read (needs() is exact after it)
LE.profile.needs(fieldKey, ctx?) // → 'required' | 'suggested' | 'hidden'; ctx defaults to the active profile:
                                 //   { country, taxReg: true|false|null, kind, doc }. Unknown keys and anything before ready()
                                 //   answer 'suggested' (never hide what we do not know about).
LE.profile.kinds()              // → [{ id, label, short, icon, makes, lines }] the business kinds
LE.profile.taxInfo(country)     // → { name: 'GST', long, threshold: 'one line', ids: ['gstin', …], currency } for a country
LE.profile.setup(opts?)         // the friendly question flow (le-profile-setup.js) → Promise<profile | null (closed)>
                                //   opts: { where, id (a profile to complete; else the active one, or a new one when opts.fresh) }

// The previous document (per active profile, this device only)
LE.profile.remember(kind, data) // keep a plain-JSON snapshot (e.g. 'invoice': { items, client, terms, notes }) → true | false
LE.profile.recent(kind, n?)     // → [data, …] newest first (copies), at most 5 per kind
LE.profile.forget(kind?)        // drop one kind, or everything for the active profile

// The switcher chip
LE.profile.mountSwitcher(el, opts?) // renders a compact chip (avatar + name) into el with a menu: other profiles, New profile,
                                     // Edit profile. → { el, update(), destroy() }. opts: { where, compact (no second line; avatar
                                     // only under 480 px), noEdit, before() (called before a switch) }. Loads le-profile.css.
                                     // A chip whose host is thrown away lets go of its listeners on the next change.
LE.profile.kindLabel(id) / localeCountry() / avatarHTML(p?)   // small helpers for editors
```

Where it shows today: the PDF Studio's Documents panel (top row) and Settings popover, the makers form header (business makers only), and the studio's Settings → Business profile. The first-run card's **Set up profile** opens the questions; the editor has the chip, **Duplicate**, the business type, tax registration and currency, and folds away what `needs()` hides (a filled field always shows).

Makers: on a switch (`info.reason === 'use'`) the form puts back the sample value for keys the old profile filled and the new one lacks, then prefills again; typed keys are never touched.

`onChange(fn)` now calls `fn(profile, info)` where `info.reason` is `set`, `use`, `create`, `remove`, `import`, `clear` or `storage`, so an open editor can tell a switch (`use`: refill everything that came from the profile) from an edit.

**Field relevance** (`needs`). The rules live in `assets/data/profile-rules.json` so they are easy to extend:

```json
{ "fields": { "hsn": { "label": "HSN / SAC", "default": "hidden",
    "rules": [ { "if": { "country": "IN", "taxReg": true }, "then": "required" } ] } } }
```

Each field starts at its `default` (else `suggested`); every rule whose conditions all match overrides it, the last match winning. A condition is `country`, `kind` or `doc` (a value or a list), `notKind` (a list), or `taxReg` (`true`, `false`, or `null` for not answered). Field keys used today: seller numbers (`gstin pan cin vat company abn trn ein salesTaxId bn …`), line columns (`hsn hours rate qty unit sku discount`), document fields (`placeOfSupply reverseCharge taxColumn dueDate po project deposit lateFee tip serviceCharge table period`), payment (`upi iban bic bankCode`) and profile fields (`person role tagline signature social`). See the file's `_doc` entry for the full list with examples.

Documents' own keys (`seller.ids`, `buyer.taxId`, `placeOfSupply`, `items.code`, `due`, `supplyDate`, `taxOptions`, `payQr`… every key `le-docs-studio.js` passes, plus `taxSplit` for CGST/SGST/IGST and `transport` for the e-way bill) have rules too. Documents calls `needs(key, { country, kind: <document kind>, doc: <document>, design })`: a `kind` that is not a business kind is read as the document kind, the business kind comes from the profile (or `ctx.business`), the document's seller GSTIN / VAT number / TRN (or a tax invoice) means registered, and in India the seller's state against the place of supply gives `supply: 'intra' | 'inter'`. Rules can use `doc` / `notDoc` (a kind, or a group from `docGroups` such as `@sale`; both only match when a document is given), `supply` and `designMedia`, and `aliases` map other names to a key (`items.hsn` → `items.code`, `igst` → `taxSplit`). Documents never hides a field its own rules require; `profile.test.js` checks that every Documents key has a rule and three businesses (Indian unregistered freelancer, GST-registered shop selling inter-state, UK VAT-registered agency).

**Recent documents**. `remember()` keeps plain JSON only (strings up to 2,000 characters, at most 200 items per list, 6 levels deep, `__proto__` / `constructor` / `prototype` keys dropped), at most 5 snapshots per kind and 30 kinds, each under 48 KB, all of it under 400 KB per device (oldest dropped first). Key `le-business-recent`. Nothing is uploaded. Pictures should be stored by reference, not as data URLs.

Business profiles are saved as `<name>.jeprofile.json`. Files with the older names (`<name>.profile.json`, `"format": "localeditor-business-profile"`) still open.

**All-profiles file**: `{ "format": "justedit-profile", "version": 2, "active": "<id>", "profiles": [ { … }, … ] }` (at most 20 profiles, 2 MB). A version 1 file holds one `profile`.

The profile:

| Field | Meaning | Limits |
|---|---|---|
| `name`, `legal`, `tagline` | Business (trading) name, registered name if different, a short line | 80 / 120 / 120 |
| `person`, `role` | The person on business cards | 80 each |
| `address1`, `address2`, `city`, `region`, `postcode`, `country` | Address; `country` is an ISO 3166 alpha-2 code (`IN`, `GB`, `US`, …) | 120 / 120 / 60 / 60 / 20 / 2 |
| `email`, `phone`, `website` | Contact | 120 / 40 / 160 |
| `logo`, `signature` | PNG or JPEG `data:` URLs (other pictures are redrawn as PNG on upload) | 400,000 characters each |
| `colors.primary`, `colors.accent` | `#RRGGBB` | |
| `ids.<key>` | Tax and registration numbers with Documents' seller keys: `gstin pan cin vat company abn acn trn license ein salesTaxId taxNo register siret rcs kvk bn qst jpReg cnpj uscc reg` | 40 each |
| `upi`, `iban`, `bic`, `bankName`, `accountName`, `accountNo`, `bankCode` | Getting paid (`bankCode`: IFSC, sort code, routing number, BSB…) | |
| `social.<key>` | `instagram facebook x linkedin tiktok youtube whatsapp pinterest` | 120 each |
| `updated` | Time of the last change (ms) | |

The file is `{ "format": "justedit-profile", "version": 1, "profile": { … } }`, at most 2 MB. It holds the bank details and the signature picture, so the export says "This file holds your bank details and signature. Send it only to people you trust." A design, a design pack, a template link or a backup never includes the profile. Reading it refuses any `__proto__`, `constructor` or `prototype` key anywhere, keeps only the fields above (one line each, capped), and drops pictures that are not PNG or JPEG data URLs under the cap and colours that are not `#RRGGBB`. Format checks (GSTIN and ABN check digits, IBAN mod 97, BIC, UPI ID) say whether a number is well formed, not whether it is registered.

Brand colours: when the studio has a Brand kit, the editor shows its swatches with **Use these colours** and **Open Brand kit**. The makers' "Your brand" style uses the Brand kit's colours and fonts first and the profile's two colours when there is no kit (docs/MAKERS.md, "Business profile and brand").
