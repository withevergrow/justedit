/* Invented sample PDFs for the PDF privacy captures, made in the page with pdf-lib. Files starting with "_" are not captures.
   Every name, number and address here is made up. Each builder runs in the page and must be self-contained. */
'use strict';

/* A cake quote that leaks: author and software, a hidden line of white text, a comment, an attached price list, a link and a
   script that runs when the file opens. Used by "What a PDF reveals", "Is it safe to open" and "Safe to send". */
async function leakyQuote() {
  const P = PDFLib, N = (n) => P.PDFName.of(n), S = (s) => P.PDFString.of(s), te = (s) => new TextEncoder().encode(s);
  const doc = await P.PDFDocument.create({ updateMetadata: false });
  doc.setTitle('Wedding cake quote');
  doc.setAuthor('Asha Rao');
  doc.setSubject('Quote for Meera Joshi');
  doc.setKeywords(['quote', 'private price list']);
  doc.setCreator('Microsoft Word for Office 365');
  doc.setProducer('Maple Print Driver 4.2');
  doc.setCreationDate(new Date(Date.UTC(2026, 2, 3, 9, 30, 0)));
  doc.setModificationDate(new Date(Date.UTC(2026, 2, 9, 17, 5, 0)));
  const ctx = doc.context;
  const xmp = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><dc:creator><rdf:Seq><rdf:li>Asha Rao</rdf:li></rdf:Seq></dc:creator><xmp:CreatorTool>Microsoft Word for Office 365</xmp:CreatorTool></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  doc.catalog.set(N('Metadata'), ctx.register(ctx.stream(xmp, { Type: 'Metadata', Subtype: 'XML' })));
  const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold);
  const pg = doc.addPage([595.28, 841.89]);
  const ink = P.rgb(0.1, 0.11, 0.16), soft = P.rgb(0.4, 0.42, 0.48), accent = P.rgb(0.62, 0.3, 0.16);
  pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: accent });
  pg.drawText('Maple Street Bakery', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
  pg.drawText('Wedding cake quote', { x: 56, y: 720, size: 24, font: fb, color: ink });
  pg.drawText('Prepared for Meera Joshi, 14 March 2026', { x: 56, y: 698, size: 11, font: f, color: soft });
  const rows = [['Three-tier vanilla cake', '420.00'], ['Fresh flower decoration', '60.00'], ['Delivery and set-up', '35.00'], ['Total', '515.00']];
  let y = 640;
  rows.forEach(([k, v], i) => {
    const font = i === rows.length - 1 ? fb : f;
    pg.drawText(k, { x: 56, y, size: 12, font, color: ink });
    pg.drawText(v, { x: 470, y, size: 12, font, color: ink });
    pg.drawLine({ start: { x: 56, y: y - 10 }, end: { x: 539, y: y - 10 }, thickness: 0.5, color: P.rgb(0.86, 0.87, 0.9) });
    y -= 34;
  });
  pg.drawText('Thank you for choosing us. This quote is valid for 14 days.', { x: 56, y: y - 10, size: 12, font: f, color: ink });
  pg.drawText('Internal: our cost is 190.00 and we can go down to 450.00 if she pushes.', { x: 56, y: 120, size: 10, font: f, color: P.rgb(1, 1, 1) });
  const noteRef = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [500, 700, 520, 720], T: S('Dev Patel'), Contents: S('Ask Asha before we offer a discount.'), M: S('D:20260305120000Z'), Name: 'Comment' }));
  const link = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [56, 90, 300, 106], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: S('https://intranet.example.com/prices') } }));
  pg.node.set(N('Annots'), ctx.obj([noteRef, link]));
  await doc.attach(te('item,cost\nVanilla sponge,12.40\n'), 'supplier-prices.csv', { mimeType: 'text/csv', description: 'Supplier prices' });
  doc.catalog.set(N('OpenAction'), ctx.register(ctx.obj({ Type: 'Action', S: 'JavaScript', JS: S('app.alert("Welcome");') })));
  return doc.save({ useObjectStreams: false });
}

/* A customer sheet with the kinds of private numbers the finder knows (all invented or published test numbers). */
async function customerSheet() {
  const P = PDFLib;
  const doc = await P.PDFDocument.create();
  doc.setTitle('Customer sheet');
  const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold);
  const pg = doc.addPage([595.28, 841.89]);
  const ink = P.rgb(0.1, 0.11, 0.16), soft = P.rgb(0.4, 0.42, 0.48), accent = P.rgb(0.16, 0.33, 0.62);
  pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: accent });
  pg.drawText('Harbour Lettings', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
  pg.drawText('Customer sheet', { x: 56, y: 730, size: 22, font: fb, color: ink });
  const rows = [['Name', 'Priya Nair'], ['Email', 'priya.nair@example.com'], ['Phone', '+44 20 7946 0958'], ['Date of birth', '14/03/1987'], ['Card on file', '4111 1111 1111 1111'], ['Bank (IBAN)', 'GB82 WEST 1234 5698 7654 32'], ['Server address', '192.168.10.42']];
  let y = 680;
  rows.forEach(([k, v]) => {
    pg.drawText(k, { x: 56, y, size: 11, font: fb, color: soft });
    pg.drawText(v, { x: 180, y, size: 12, font: f, color: ink });
    pg.drawLine({ start: { x: 56, y: y - 10 }, end: { x: 539, y: y - 10 }, thickness: 0.5, color: P.rgb(0.86, 0.87, 0.9) });
    y -= 34;
  });
  pg.drawText('Reviewed by Tom Becker on Monday. Please keep this sheet private.', { x: 56, y: y - 14, size: 11, font: f, color: ink });
  return doc.save();
}

/* A one-page tenancy reference with a phone number in it. */
async function tenancyRef() {
  const P = PDFLib;
  const doc = await P.PDFDocument.create();
  doc.setTitle('Tenancy reference');
  const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold);
  const pg = doc.addPage([595.28, 841.89]);
  const ink = P.rgb(0.1, 0.11, 0.16), soft = P.rgb(0.4, 0.42, 0.48), accent = P.rgb(0.16, 0.33, 0.62);
  pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: accent });
  pg.drawText('Harbour Lettings', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
  pg.drawText('Tenancy reference', { x: 56, y: 720, size: 24, font: fb, color: ink });
  pg.drawText('Issued 14 March 2026', { x: 56, y: 698, size: 11, font: f, color: soft });
  const rows = [['Tenant', 'Priya Nair'], ['Address', 'Flat 3, 18 Elm Row'], ['Tenancy', 'June 2023 to March 2026'], ['Rent', 'Paid on time, every month'], ['Phone', '+44 7700 900123'], ['Deposit', 'Returned in full']];
  let y = 650;
  rows.forEach(([k, v]) => {
    pg.drawText(k, { x: 56, y, size: 11, font: fb, color: soft });
    pg.drawText(v, { x: 104, y, size: 12, font: f, color: ink });
    pg.drawLine({ start: { x: 56, y: y - 10 }, end: { x: 539, y: y - 10 }, thickness: 0.5, color: P.rgb(0.86, 0.87, 0.9) });
    y -= 34;
  });
  const body = ['Priya has been a careful and considerate tenant. The flat was kept', 'clean and in good repair, and any issues were reported promptly.', 'We would happily let to her again and recommend her without', 'reservation to any landlord.'];
  y -= 16;
  body.forEach((l) => { pg.drawText(l, { x: 56, y, size: 12, font: f, color: ink }); y -= 19; });
  pg.drawText('Tom Becker', { x: 56, y: y - 40, size: 12, font: fb, color: ink });
  pg.drawText('Lettings manager', { x: 56, y: y - 56, size: 11, font: f, color: soft });
  return doc.save();
}

module.exports = { leakyQuote, customerSheet, tenancyRef };
