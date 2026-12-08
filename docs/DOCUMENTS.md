# Business documents (PDF Studio → Documents)

Everyday business documents for 14 countries, made on the device, saved as PDFs with real, searchable text.
Owner request (18 Nov 2026): the most used documents for the USA, India, UK, China and ten more countries, 20 to 40
designs, never imitating official government documents.

**This is a document maker, not accounting, payroll or tax software.** Every country and type shows a short note
and ends with "Check local requirements with your accountant." Nothing is filed, registered or signed for the person.

## Files

| File | What |
|---|---|
| `assets/js/le-docs-core.js` | `LE.docs`: countries, document types, labels (English + DE, FR, NL, PT, ZH, JA), integer money and tax maths, number styles, amounts in words, ID format checks, the requirements check, numbering, the on-device store, `blank()` and `sample()`. No DOM. |
| `assets/js/le-docs-render.js` | `LE.docsRender`: 31 designs (data), the layout engine (display list measured with the real font files through fontkit), the SVG painter (preview, gallery) and the PDF painter (pdf-lib, vector text in embedded subset fonts). |
| `assets/js/le-docs-studio.js` | The "Documents" panel and workbench in the PDF Studio: country picker, types, drafts, form, live preview, design gallery, requirements check, Save draft, Download PDF. `PS.docs3` for tests. |
| `assets/js/le-docs-wizard.js` | `PS.docs3.wizard`: the guided mode (intro, one question per screen, the finished screen). Loaded on demand. |
| `assets/js/le-docs-designs.js` | `LE.docsDesigns`: 24 premium designs and 8 upgrades, vector art, Lucide icons, photo/texture/gradient media, payment-code stickers, design suggestions. Loaded on demand by `layout()`. |
| `assets/js/le-docs-pay.js` | `LE.docsPay`: payment codes (UPI, EPC QR, Pix): payload builders, IBAN/BIC/UPI/Pix-key checks, CRC-16, the code as one vector path, a jsQR self-test. Loaded on demand by the layout. |
| `assets/js/le-docs-einvoice.js` | `LE.docsEinvoice`: Factur-X / ZUGFeRD (CII XML in a PDF/A-3), XRechnung (UBL XML), India's GST e-invoice JSON (INV-01), and their checks. Loaded when a file is asked for. |
| `assets/css/pdf-documents.css` | Workbench styles (tokens only, prefix `pdm-`). |
| `assets/data/help/docs.json` | Help text for every `data-le-help="docs-…"` id (129 entries). |
| `tests/documents.test.js` | Maths, words, every country's tax invoice, every design, PDF export, the UI at desktop and phone size. |

Loading: three entries in `assets/js/le-pdf-studio-lazy.js` (`documents-core` → `documents-render` → `documents`).
Nothing is added to the first load: the rail tab, the panel stand-in and the start-screen link are drawn by the map
(the link reuses `.pd-entry` styles already in `pdf-studio.css`). Deep link: `/pdf-studio/?panel=documents&kind=tax-invoice&country=IN`.

## Document types

Tax invoice (where the country has one), invoice (China and Brazil: commercial invoice), quotation, estimate, proforma
invoice, receipt, credit note, purchase order, delivery note (India: delivery challan, printed in three copies), packing
list (packages, net and gross weight, dimensions and volume in m³), statement of account (running balance and ageing,
payments settle the oldest invoices first), rent receipt (India only, one page per month for HRA), payslip (India: salary
slip), expense report, timesheet, business letter.

## Countries

| | Currency | Numbers | Dates | Tax scheme (defaults, editable) | Seller ids |
|---|---|---|---|---|---|
| US | USD | 1,234.56 | 11/18/2026 | Sales tax, per-line rate (no default) | EIN, sales tax permit |
| IN | INR | 1,23,456.78 | 18/11/2026 | GST 0 / 0.25 / 3 / 5 / 18 / 40 %, per line, CGST+SGST or IGST | GSTIN, PAN, CIN, LUT |
| GB | GBP | 1,234.56 | 18/11/2026 | VAT 20 / 5 / 0 % | VAT reg., company no., registered office |
| CN | CNY | 1,234.56 | 2026-11-18 | none by default (commercial documents only) | Unified social credit code |
| DE | EUR | 1.234,56 € | 18.11.2026 | USt 19 / 7 / 0 % | USt-IdNr., Steuernummer, HRB, Geschäftsführer |
| FR | EUR | 1 234,56 € | 18/11/2026 | TVA 20 / 10 / 5.5 / 2.1 / 0 % | TVA intracom., SIRET, RCS, capital, legal form |
| JP | JPY | ¥1,234 | 2026/11/18 | Consumption tax 10 / 8 % (reduced) | Registration no. T + 13 digits |
| CA | CAD | 1,234.56 | 2026-11-18 | GST/HST + PST/RST/QST by province | BN + RT, QST, PST |
| AU | AUD | 1,234.56 | 18/11/2026 | GST 10 % | ABN (checksum), ACN |
| BR | BRL | R$ 1.234,56 | 18/11/2026 | none by default (commercial documents only) | CNPJ (checksum), IE |
| AE | AED | AED 1,234.56 | 18/11/2026 | VAT 5 % | TRN (15 digits) |
| SG | SGD | 1,234.56 | 18/11/2026 | GST 9 % | GST reg. no., UEN |
| NL | EUR | € 1.234,56 | 18-11-2026 | btw 21 / 9 / 0 % | btw-id, KvK |
| ZA | ZAR | R 1 234,56 | 2026/11/18 | VAT 15 % | VAT no. (10 digits, starts with 4), company reg. |

Rates were checked on 18 November 2026 against the sources below; they are defaults the person can change, and the
help says so. India's rates follow the GST rate rationalisation in force from 22 September 2025 (5 %, 18 % and 40 %
slabs; 0.25 % and 3 % kept); 12 % and 28 % can still be typed. Nova Scotia's HST is 14 % from 1 April 2025.

## What each tax invoice includes, and why

**India, Tax Invoice** (Rule 46, CGST Rules 2017): supplier name, address and GSTIN; a consecutive serial number of up
to 16 characters (letters, digits, `-`, `/`), unique for the financial year (pattern token `{FY}` restarts the count on
1 April); date; recipient name, address and GSTIN (for an unregistered recipient and a value of ₹50,000 or more, the
address and state); HSN or SAC per line (4 digits up to ₹5 crore turnover, 6 above); description, quantity and unit;
value, discount and taxable value; rate and amount of CGST and SGST/UTGST, or IGST; place of supply with state name and
code; whether tax is payable on reverse charge (always printed, Yes or No); signature of the supplier or authorised
signatory ("For <business>" block). Also printed: an HSN/SAC tax summary, the amount in words in lakh and crore, an
optional round-off line, and an optional IRN field. **Not done**: e-invoice registration on the IRP (IRN and signed QR
come from the government portal, never from this tool); cess. Credit note: Rule 53 (original invoice number and date).
Delivery challan: Rule 55 (three copies: original for consignee, duplicate for transporter, triplicate for consignor).

**United Kingdom, VAT invoice** (HMRC VAT Notice 700, section 16.3): unique sequential number; time of supply (tax point)
and date of issue; supplier name, address and VAT registration number; customer name and address; description, quantity,
unit price excluding VAT, VAT rate and amount excluding VAT per line; discounts; total excluding VAT and total VAT in
sterling (exchange rate field for other currencies). Reverse charge wording "customer to account for VAT to HMRC".
Limited companies: company number and registered office (Companies Act 2006, trading disclosures) in the footer.

**EU: Germany, France, Netherlands** (Council Directive 2006/112/EC, Art. 226 and 226b; §14 UStG; CGI art. 242 nonies A
and Code de commerce L441-9 and L441-10; Wet OB art. 35a): date of issue; sequential number; supplier VAT number (Germany:
VAT ID or tax number); customer name and address (and VAT number for reverse charge and intra-EU supplies); quantity and
nature of the goods or services; date of supply; taxable amount per rate, unit price excluding VAT, discounts; VAT rate
and amount. Printed wording, in the local language when labels are local or both: reverse charge (Art. 196; §13b UStG;
article 283-2 CGI; "btw verlegd"), intra-Community supply (Art. 138), small-business exemption (§19 UStG; art. 293 B CGI;
KOR). France's default terms add the late-payment penalty and the €40 recovery fee. The checklist warns that Germany
requires B2B businesses to receive structured e-invoices since 2025 and that France phases in platform e-invoicing from
September 2026: a PDF may not be enough.

**Japan, qualified invoice (適格請求書)** (Consumption Tax Act art. 57-4, NTA guidance on the invoice system since
1 October 2023): issuer name and registration number (T + 13 digits); transaction date; description, with reduced-rate
items marked ※; totals per tax rate (10 % and 8 %) and the applicable rate; consumption tax per rate, **rounded once per
rate per invoice** (default rounding down, selectable); recipient name (with 御中 or 様 when labels are Japanese).

**Canada** (Input Tax Credit Information (GST/HST) Regulations; CRA guide RC4022): from $30 the GST/HST registration
number and the tax charged; from $150 also the buyer's name, terms of payment and a description. Province sets GST,
HST, PST/RST or QST; PST and QST are worked out on the amount before GST, each part rounded once.

**Australia, Tax invoice** (A New Tax System (GST) Act 1999 s29-70; ATO "Tax invoices"): the words "Tax invoice", the
supplier's identity and ABN (checksum validated), date, description, quantity and price, the GST amount or a statement
that the total includes GST; from $1,000 the buyer's identity or ABN.

**United Arab Emirates, Tax Invoice** (Federal Decree-Law No. 8 of 2017 and Executive Regulation art. 59): "Tax Invoice"
displayed; supplier name, address and TRN; recipient details and TRN if registered; sequential number; dates of issue and
supply; description, quantity, unit price, rate, discount, VAT amount; amounts payable in AED with the exchange rate for
other currencies. The checklist notes the e-invoicing programme starting July 2026.

**Singapore, Tax invoice** (IRAS GST General Guide; GST (General) Regulations reg. 11): "Tax invoice"; supplier name,
address and GST registration number; invoice number and date; customer name and address; description; amount excluding
GST; GST rate and amount; total payable including GST; GST in SGD with the exchange rate for foreign currencies.

**South Africa, Tax invoice** (VAT Act 89 of 1991, s20): "Tax invoice"; supplier and recipient names, addresses and VAT
numbers (above R5,000; abridged invoices below); serial number and date; description, quantity, value, VAT and the total.

**United States**: no national invoice format. Sales tax is a per-line rate chosen by the person (state and local).

**China and Brazil**: commercial documents only. China: a commercial invoice (商业发票), quotation, proforma and receipt,
with an optional 人民币大写 amount in capital numerals; the note says it is **not a fapiao (发票)**, which is issued only
through the tax authority's system, and no seal or fapiao layout is drawn. Brazil: fatura comercial, orçamento and recibo;
the note says it is **not an NF-e or NFS-e**, which are issued only through SEFAZ or the city's system.

Other types: India's rent receipt follows the Income-tax practice for HRA (Rule 2A): tenant, landlord, address, period,
amount in words, mode of payment, landlord signature, and the landlord's PAN when annual rent exceeds ₹1,00,000. For cash
over ₹5,000 it leaves an empty ruled box for a real revenue stamp; it never draws one. Payslips in France and Germany have
legally prescribed layouts (bulletin de paie clarifié; Entgeltbescheinigungsverordnung): the note says to use payroll
software for official payslips.

**Never drawn**: government forms, IDs, seals, stamps, revenue stamps, fapiao or NF-e layouts, IRN or QR codes of
tax portals, or anything else that imitates an official document. The signature slot takes the person's own image.

## Maths (le-docs-core.js `totals`)

Integers only: money in minor units, quantities in thousandths, rates in thousandths of a percent (9.975 % = 9975).
`mulDiv` multiplies in base-1e7 limbs so nothing leaves the exactly representable range.

1. line amount = quantity × unit price, rounded to the minor unit; a line discount (% or amount) comes off it;
2. a document discount is shared across lines in proportion (largest remainder, exact);
3. shipping is its own line at the shipping rate (default: the highest line rate), never discounted;
4. India: tax per line, CGST and SGST each rounded separately (IGST once), then summarised by HSN/SAC; every other
   country: once per rate on the total at that rate (Japan requires it);
5. tax-inclusive prices: tax = amount × rate ÷ (100 + rate), net = the rest;
6. reverse charge, exempt, export, intra-EU and small-business supplies charge no tax and print their wording; India's
   reverse charge shows the tax payable by the recipient and leaves it out of the total;
7. optional round-off to a whole unit, shown as its own line; balance due = total − paid;
8. rounding is half away from zero by default; down or up can be chosen (Japan defaults to down).

Number styles follow CLDR for each country's main locale; the Indian style groups 1,23,45,678. Amounts in words:
international scale (thousand, million, billion), Indian scale (thousand, lakh, crore), and Chinese capital numerals.

## Designs

31 designs, shared by every type and country: 10 luxury (Aurum, Sovereign, Maison, Heritage, Atelier, Noir, Regent,
Ambassador, Lumière, Obsidian), 3 classic (Ledger, Charter, Gazette), 5 corporate (Meridian, Northwind, Summit,
Pinnacle, Keystone), 4 minimal (Swiss, Paper, Mono, Air), 3 modern (Studio, Horizon, Slate), 3 bold (Bold, Signal,
Poster), 3 creative (Canvas, Prism, Botanica). Each is data: fonts (display, body, bold, label), colours, header style
(letter, band, card, center, side, title, stripe, block, split), table style (rule, fill, soft, zebra, grid, open),
totals style (stack, box, band, double, grid). The person's accent colour replaces the design's; text on a coloured band
picks white or dark ink by contrast. Content stays inside 40–60 pt margins on A4 and US Letter; page tints can be turned
off ("Print-friendly"). Long tables continue on the next page with the header repeated and a running header.

Fonts come from `LE.fonts` (the on-device library). Faces are measured with fontkit from the same bytes pdf-lib embeds,
so the SVG preview and the PDF wrap identically (the SVG turns off kerning and optical sizing to match). Glyphs a face
lacks (₹ in some serifs) fall back to Noto Sans, and CJK text to Noto Sans SC / JP. The CJK families are an on-demand
fetch (`scripts/fetch-fonts.js --cjk` at deploy time); without them the labels fall back to English and the preview says
so.

## Store

`localStorage` key `le-documents-v1`: business profiles per country (with logo and signature images, PNG/JPEG data URLs
only), clients, up to 200 drafts, counters per type and resolved prefix, number patterns, preferences. Every read is
sanitised (`sanitizeDoc`: whitelisted key names, strings capped, no `__proto__`); every write is in try/catch, and a full
store is reported, not thrown. Drafts save on their own 2.5 s after the last change.

## Payment codes (`le-docs-pay.js`)

An optional block on tax invoices, invoices, proforma invoices, quotes and estimates (Notes, payment and signature →
"Print a … payment code"). It shares the left column under the totals with the payment details: the code (70 pt,
quiet zone of four modules on white, hairline frame) on the left; beside it the title ("Pay by UPI"), the payment
text, the account id when the text does not already show it, and the scan hint. The amount is not repeated because
the total due is right beside it. The code is a single filled vector path in both the SVG preview and the PDF
(`op.pay = true`), drawn in the design's ink when it is dark enough, else near-black. Error correction level M. A
full-width totals band (designs Bold, Poster…) now starts below the left column, so it never covers it.

| Country | Standard | Payload | Amount | Reference |
|---|---|---|---|---|
| IN | NPCI UPI deep link | `upi://pay?pa=<id>&pn=<name>&am=<0.00>&cu=INR&tn=<number>` | amount due (total − paid; total on quotes and proforma) | `tn` = document number |
| DE, FR, NL | EPC069-12 v002 ("EPC QR", SEPA credit transfer) | `BCD␊002␊1␊SCT␊<BIC>␊<name ≤70>␊<IBAN>␊EUR<0.00>␊␊␊<text ≤140>`, ≤ 331 bytes | amount due | unstructured remittance text "Invoice <number>" |
| BR | BCB Manual de Padrões para Iniciação do Pix (static BR Code, EMV QRCPS-MPM) | TLV 00/26(br.gov.bcb.pix, key)/52/53 986/54/58 BR/59/60/62(05 txid)/63 CRC-16-CCITT-FALSE | amount due | txid = number, letters and digits only |

- The UPI string is the one the QR tool and the Scan to pay maker build (`LE.qr.encode('pay')`, `LE.makers.payPayload`);
  above ₹1,00,000 (where the QR tool refuses a fixed amount) the identical format is built here and the check warns that
  many payers' UPI limit is ₹1 lakh per payment.
- Checks: UPI ID form, IBAN length per country and mod-97, BIC form, Pix key form (CPF, CNPJ, e-mail, +55 phone, EVP),
  currency must be INR / EUR / BRL. Problems show in "Check before you send"; a code that cannot be made is left out
  with a warning, never drawn wrong.
- Before the PDF is saved the code is drawn to a canvas and read back with jsQR (`selfTest`). The tests decode the code
  from the laid-out page in every design and compare the exact string; the Pix builder reproduces the BCB manual's
  example byte for byte (CRC 1D3D).
- **Not offered:** Singapore PayNow / SGQR. Its specification is not public and the open-source implementations
  disagree (for example where the bill reference goes), so it could not be implemented and verified correctly.
- No scheme logos, marks or official artwork are drawn (no UPI/BHIM, EPC, GiroCode or Pix logos); the block uses plain
  words. The name "GiroCode" is a trademark of the German banking industry and is not used.
- Sources: NPCI UPI linking specification (deep link parameters); EPC069-12 "Quick Response Code: Guidelines to Enable
  Data Capture for the Initiation of a SEPA Credit Transfer" (v2.1/3.x); Banco Central do Brasil, Manual de Padrões
  para Iniciação do Pix and Manual do BR Code; EMVCo QR Code Specification for Payment Systems (merchant-presented).

## E-invoice files (`le-docs-einvoice.js`)

A section "E-invoice files" at the end of the form, for the countries and types below. Each button builds the file on
the device from the same integer totals as the PDF, runs the checks, and lists what to fix (with "Download anyway").
**Nothing is submitted, uploaded or registered anywhere**; the person sends or uploads the file. The form, the help
and this page say so.

| Format | Countries, types | What is made |
|---|---|---|
| Factur-X 1.0 / ZUGFeRD 2.x, profile EN 16931 | DE, FR, NL: invoice, tax invoice (380), credit note (381) | The designed PDF as PDF/A-3B with `factur-x.xml` (UN/CEFACT CII D16B) embedded |
| XRechnung 3.0 (UBL 2.1 Invoice) | DE: invoice, tax invoice | `…-xrechnung.xml` |
| GST e-invoice JSON, schema INV-01 v1.1 | IN: tax invoice (INV), credit note (CRN) | `…-irp.json` to upload on the IRP or through a GSP |

**Factur-X container.** Guideline id `urn:cen.eu:en16931:2017`. The XML is attached with pdf-lib's `attach` as
`factur-x.xml`, `/Subtype /text#2Fxml`, `/Params` with `/ModDate`, `/AFRelationship /Alternative` (the value
ZUGFeRD 2.1+ and Factur-X 1.0.06+ ask for in the EN 16931 profile), listed in the catalog's `/AF` and the
`/EmbeddedFiles` name tree. The catalog gets an uncompressed XMP `/Metadata` stream with `pdfaid:part 3`,
`pdfaid:conformance B`, the Factur-X PDF/A extension schema (`urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#`,
prefix `fx`) and `fx:DocumentType INVOICE`, `fx:DocumentFileName factur-x.xml`, `fx:Version 1.0`,
`fx:ConformanceLevel EN 16931`; Info and XMP carry the same title, author, subject, keywords, producer, creator and
dates. An `/OutputIntents` entry (`GTS_PDFA1`) embeds an sRGB ICC v2 display profile that the code writes itself
(D50-adapted sRGB primaries, the sRGB tone curve in 1024 steps), so no third-party profile file is shipped. The
trailer gets an `/ID`; the file is written without object streams. All fonts are embedded subsets; if a design's
fonts fail to load and a standard font is used, the export says the file is not PDF/A.

**Mapping.** Lines: description, item code (SellerAssignedID), quantity with a UN/ECE Rec 20 unit (C62 by default;
HUR, DAY, MON, KGM, MTR, LTR, H87, SET, LS… from the unit text), net price, line discount as a line allowance, line
net amount. The document discount becomes one allowance per VAT category (the same exact shares the PDF uses),
shipping a charge at the shipping rate. Tax-inclusive prices are converted to net per line (each rate's net shared
exactly over its lines) with the line amount as price and the quantity as basis quantity. VAT categories: S (rate > 0),
Z (0 %), AE (reverse charge, VATEX-EU-AE), K (intra-EU, VATEX-EU-IC), G (export, VATEX-EU-G), E (small business:
§ 19 UStG / art. 293 B CGI / KOR wording; exempt: the person's wording). Per-category tax is the document's own
per-rate amount. Addresses are read from the address text (last line "postcode city", country names on a last line);
seller VAT id (schemeID VA) and German tax number (FC), SIRET (0009) or KvK (0106) as legal organisation, contact from
"Signed by", phone and e-mail; IBAN and BIC from the payment code or the payment text (code 58); due date and terms.

**XRechnung.** CustomizationID `urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0`, ProfileID
`urn:fdc:peppol.eu:2017:poacc:billing:01:1.0`. New field "Buyer reference (Leitweg-ID)" (BT-10, `buyerRef`); seller and
buyer e-mail become the electronic addresses (BT-34/BT-49, schemeID EM). Credit notes are not exported as XRechnung
(UBL needs the separate CreditNote syntax); use Factur-X for them.

**India, IRP JSON.** `Version 1.1`; `TranDtls` (GST, B2B or EXPWP/EXPWOP for exports with or without LUT, reverse
charge Y/N); `DocDtls` (INV/CRN, number upper-cased, DD/MM/YYYY); seller and buyer (GSTIN, legal and trade name,
address line, place, PIN and state code read from the address and state fields, phone, e-mail; place of supply);
`ItemList` (HSN/SAC, services when the code starts with 99, UQC unit, quantity, unit price, gross, discount including
the shared document discount, assessable value, GST rate, IGST or CGST + SGST, item total; shipping as its own line
with SAC 996812 unless set); `ValDtls` (sums, round-off, invoice value = the document total); `RefDtls` with the
original invoice for credit notes; `PayDtls` when an account number or IFSC is in the payment text. The IRN and the
signed QR come from the portal, never from JustEdit; the "IRN" field on the form is where the person types it.

**Checks (what "passes" means).** `checkCii` / `checkUbl` parse the XML, check the root namespace, the element order
of every aggregate this file writes against the XSD sequences (CII D16B, UBL 2.1), the mandatory business terms and
code lists used, and EN 16931's arithmetic rules BR-CO-10, 13, 14, 15, 16, BR-S-08/09 and the exemption-reason rules
for E/AE/K/G, plus BR-CO-25; `checkUbl` adds XRechnung's BR-DE-1, 3–9, 15–17, 19, 21 and BT-34/BT-49. `checkIrp`
applies the INV-01 field rules (required fields, types, lengths, patterns for document number, date, GSTIN with check
digit, PIN, state codes, HSN length, allowed GST rates) and the IRP value checks (TotAmt = Qty × UnitPrice,
AssAmt = TotAmt − Discount, item total, sums in ValDtls, IGST vs CGST/SGST by place of supply, round-off range).

**Not verified, and why.** These checks are written from the specifications; they are **not** runs of the official
validators. Not done here: XSD validation with the UN/CEFACT D16B and UBL 2.1 schemas and the EN 16931 / XRechnung
Schematron (KoSIT validator, Java), PDF/A validation (veraPDF, Java) and the IRP's JSON schema. No XSD or validator
with a permissive licence could be fetched and run in this offline, browser-only test setup (downloading tools was
out of scope for this change, and there is no Java). Before relying on the files in production, run one sample of
each through the KoSIT validator (XRechnung and Factur-X XML), veraPDF (PDF/A-3B) and the IRP sandbox. France's
2026 platform reform adds French extensions (SIREN routing, new mandatory fields) that are not implemented.

Sources: EN 16931-1:2017 and CEN/TS 16931-3-2/3-3 (CII and UBL bindings); FNFE-MPE / FeRD Factur-X 1.0.07 / ZUGFeRD
2.3 specification (XMP schema, attachment name and relationship); ISO 19005-3 (PDF/A-3); KoSIT XRechnung 3.0
specification (BR-DE rules); GSTN e-invoice schema INV-01 v1.1 and the IRP validation rules published on
einvoice1.gst.gov.in.

## Business profile

When the shared business profile module is on the page (`LE.profile.get()`, `le-profile.js`, owned by another
module), `LE.docs.blank()` fills a new document from it: legal name (trade name kept as `trade`), address (text or
`{ line1, line2, postcode, city, state, country }`), e-mail, phone, website, every id key Documents knows (GSTIN, PAN,
VAT, ABN…, top level or under `ids`), logo and signature (PNG/JPEG data URLs only), the first brand colour as the accent,
and UPI ID / IBAN / BIC / Pix key for the payment code (switched on when the id is there). A profile for another country
is ignored. Without `LE.profile`, Documents' own saved profile ("Remember these details", which now also keeps the
payment ids) is used. Documents does not draw a second profile form.

## Not done / later

- Peppol BIS delivery, French 2026 platform extensions, ZUGFeRD XRechnung profile in CII, official XSD / Schematron /
  veraPDF runs (see "E-invoice files").
- Cess in India, withholding taxes, multi-currency statements.
- Arabic labels for the UAE and Korean (no shaping in the PDF writer for Arabic; Korean is not in the 14 countries).

## Guided mode, full view and smart prefill (owner request, 18 Nov 2026)

"Very low cognitive load": a document opens already looking finished, and the person picks how to fill it in.

- **Prefill** (`LE.docs.prefill(kind, country)` → `{ doc, source }`): the active business profile (`D.blank`), plus the
  previous document of this kind (`LE.profile.recent(kind)` when le-profile.js offers it, else Documents' own memory,
  `D.store.recent(kind, country)`): client, ship-to, lines, terms, notes, payment text, design, colour, due days, payment
  code on/off. With no history it is the invented sample data with `doc.sampleMark = true`: a pale diagonal **SAMPLE**
  watermark (`render.js watermark`), a "Sample" banner and **Clear sample** (`D.clearSample`, keeps the business). Typing in
  the client or the lines makes the document the person's own and removes the mark. Skipping everything still gives a
  complete, clearly marked sample.
- **Remember**: Download and Share call `D.memoryOf(doc)` → `D.store.remember(kind, country, m)` and
  `LE.profile.remember(kind, m)` when present (never for a document still marked sample). The store key `recent` holds one
  slim memory per kind and country.
- **Guided** (`assets/js/le-docs-wizard.js`, `PS.docs3.wizard`, loaded on demand by the studio): an intro (the ready
  document, "Answer N quick questions" / "Show all fields" / "It looks right, finish"), then one question per screen with
  big tappable answers, a progress bar and step dots, Back, Skip to finish and Next in the footer, and a last screen with
  Download PDF, Share, Edit all fields, Change the design and Make another. Steps per type (`steps(doc)`):
  invoice, tax invoice, proforma, quote, estimate, receipt: business, client, lines, dates, payment, design (6);
  credit note, purchase order: 5 (no payment); delivery note, packing list: business, client, lines, shipping, design;
  statement: 6; payslip: business, employee, period, earnings and deductions, design; rent receipt: people, rent, design;
  expense report: 4; timesheet: 5; letter: 4. India's intra- or inter-state question is asked only when neither GSTIN nor
  state settles it. Lines from the previous document are one tap away; a description used before fills its price, unit,
  rate and HSN. The design step shows live thumbnails of designs suited to the business (`LE.docsDesigns.suggest(kind)`,
  from `LE.profile.active().kind` when present).
- **All fields**: the old form, with each field sorted by `need(key)`: `LE.profile.needs(key, { country, kind, doc })`
  when it answers `'required' | 'suggested' | 'hidden'`, else Documents' own rules (`fallbackNeed` in le-docs-studio.js).
  Required fields are open, suggested ones go in the section's **More details** fold (each fold has a
  `data-le-fold-desc`), hidden ones are left out. A field Documents' rules call required (GSTIN, place of supply…) is never
  hidden, whatever the profile says. Keys: `seller.ids`, `seller.state`, `seller.moreIds`, `seller.contact`, `logo`,
  `buyer.address`, `buyer.taxId`, `buyer.state`, `buyer.contact`, `shipTo`, `due`, `valid`, `deliveryDate`, `supplyDate`,
  `placeOfSupply`, `province`, `reference`, `pattern`, `currency`, `fx`, `irn`, `items.code`, `items.discount`, `discount`,
  `shipping`, `paid`, `taxOptions`, `payment`, `payQr`, `notes`, `terms`, `sign`, `signature`, `footer`, `labels`,
  `einvoice`, `stamp`, `watermark`, `media`. When the business profile holds the seller, "From" is a one-line card with
  Edit (and the profile switcher, `LE.profile.mountSwitcher`, when there are several businesses).
- The mode is chosen on the intro, switchable any time (Guided / All fields at the top), and remembered
  (`prefs.mode`). Deep links take `&mode=full|wizard`. `PS.docs3.open(doc)` (scripts, tests) opens All fields;
  `PS.docs3.openNew(kind, country, mode)` is the panel's path.

## Premium designs (`assets/js/le-docs-designs.js`, `LE.docsDesigns`)

24 new designs and 8 upgraded originals, loaded on demand (`R.designsReady()`, awaited by `layout()`), added with
`R.addDesigns`. Luxury: Marbre, Onyx, Velours, Champagne, Gatsby, Gallery. Corporate: Chartered, Atlas, Orbit, Capital,
Harbour. Minimal: Nordic, Kumo, Linen, Raster. Creative: Blueprint, Proof, Terrazzo, Bloom. Bold: Halftone, Volt, Riviera,
Marquee, Tide. Upgraded with icons, a payment-code treatment and art: Aurum, Sovereign, Noir, Meridian, Studio, Horizon,
Botanica, Lumière (gold accents darkened so labels pass 4.5:1).

- **Art** (`design.art`, data): `disc`, `rings`, `rays`, `waves`, `poly`, `line`, `bar`, `grid`, `dim`, `dots`, `halftone`,
  `crop`, `swatches`, `icon`, `deco`, `ticks`, `photo`; each is clipped to its zone (`on: 'page' | 'side' | 'band' |
  'block'`, drawn under the text through `art()` hooks in render.js) and marked as decoration.
- **Icons**: Lucide (ISC) paths copied into the file (40 icons), transformed to absolute path data; section labels
  (`LAB_ICON`) and contact lines get a small line icon when `design.icons`.
- **Photos, textures, gradient bands** (`design.media`): stock library references (`stock:texture-paper-marble#1`…,
  the 1400 px WebP; the full-size JPEG when `window.LE_STOCK_FULL` says it is deployed) or le-gradients.js presets
  (`silk-champagne`, `mesh-sapphire`, `aurora-uv`, `liquid-horizon`), cover-cropped on a canvas at about 2 px per point,
  then mixed toward a dark or light tint until the text on them passes 4.5:1 (`maxLum`/`minLum` on the 99.95th
  percentile), saved as one JPEG (`tone` = worst-case colour, kept on the op for the tests). Typical size 30–150 KB.
  "Header photo or texture" in More design options swaps or removes it (`doc.media`: `stock:…` or `none`, sanitised).
  Print-friendly drops page textures.
- **Stamps and watermark**: `doc.stamp` (paid, received, unpaid, overdue, draft, copy, void): a tilted double-framed mark
  in the free space left of the totals, else on its own line; `doc.watermark` (any short word) or SAMPLE: big, pale,
  diagonal, behind the content. Text ops carry `rot` and `alpha` (SVG transform/opacity, pdf-lib `rotate`/`opacity`).
- **Payment-code stickers** (`design.qr`): ring, corners, tab (accent tab with the title), plate; the code keeps its own
  white tile and quiet zone, as in the QR sticker system, and every design's code is decoded in the tests.
- Narrow content columns (side-panel designs) tighten table type before squeezing columns.
- Gallery: grouped (Luxury, Corporate, Minimal, Creative, Bold, then Classic and Modern; Seasonal first in season, last
  otherwise), premium designs first in each group with a "New" badge, larger live cards in the person's own data.
- Tests (`tests/documents.test.js`): every new and upgraded design on A4 and Letter with the Indian legal fields present,
  every text op checked for contrast against the top-most shape under it (4.5:1, 3:1 from 14 pt), art inside the page,
  photos under 600 KB, PDFs with selectable text under 1.5 MB.

## Seasonal designs (winter holidays)

15 more designs in the group **Seasonal** (owner request, 18 Nov 2026), for every document type: 5 luxury (Evergreen
Gilt, Mulled Champagne, Midnight Silver, Gilded Ivory, First Snow), 5 classic festive (Yuletide, Hearth, Carol, Nutcracker,
Pinewood) and 5 modern (Frost, Peppermint, Tinsel, Gingerbread, Aurora). They reuse the archetype headers, tables and
totals, so every legal field and the tax tables are exactly as in the other designs. Decoration is vector only (snowflakes,
holly, stars, baubles, garland, a ribbon, pine trees, gold line-art branches, candy stripes) drawn in `le-docs-render.js`,
placed only in the top strip, the bottom corners and the side margins, in pale colours that print as light grey in black
and white. `tests/documents.test.js` checks that no decoration overlaps text, that it stays in the strips and margins, and
that it is light enough for black-and-white printing, on A4 and US Letter.

- **Shelf**: from 15 November to 7 January (the device's date; `LE.docsRender.seasonOn`) the design gallery shows the
  seasonal designs first under "Season's designs". The **Seasonal** filter is there all year.
- **Seasonal touches** (Design → Seasonal touches, each optional): a greeting printed above the notes (editable; neutral
  wording, in the country's language when labels are local or both: `LE.docs.greeting`), and a small snowflake or holly in
  the top corner of any design. Picking a seasonal design turns the greeting on once; it can be switched off.
