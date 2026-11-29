import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
export async function fixture(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([600, 840]);
  page.setCropBox(10, 20, 580, 800);
  page.node.set(PDFName.of('UserUnit'), pdf.context.obj(2));
  const ocg = pdf.context.register(pdf.context.obj({ Type: 'OCG', Name: PDFString.of('Drawing') }));
  pdf.catalog.set(PDFName.of('OCProperties'), pdf.context.obj({ OCGs: [ocg], D: { Order: [ocg], ON: [ocg] } }));
  page.drawText('S-JTSK / vector test / 1:500', { x: 40, y: 770, size: 14, font });
  page.drawRectangle({ x: 60, y: 120, width: 420, height: 580, borderWidth: 1, borderColor: rgb(0, 0.2, 0.3) });
  page.drawLine({ start: { x: 60, y: 120 }, end: { x: 480, y: 700 }, thickness: 1 });
  page.drawText('P1', { x: 65, y: 125, font, size: 12 });
  // A real bitmap resource and a linked optional-content group, in addition to vectors/text.
  const image = pdf.context.register(pdf.context.flateStream(new Uint8Array([240, 180, 50]), {
    Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, BitsPerComponent: 8, ColorSpace: 'DeviceRGB',
  }));
  const imageName = page.node.newXObject('TestRaster', image);
  page.node.addContentStream(pdf.context.register(pdf.context.flateStream(`q\n24 0 0 24 40 50 cm\n${imageName.toString()} Do\nQ\n`)));
  const properties = pdf.context.obj({ Drawing: ocg });
  page.node.Resources()!.set(PDFName.of('Properties'), properties);
  page.node.wrapContentStreams(pdf.context.register(pdf.context.flateStream('/OC /Drawing BDC\n')),
    pdf.context.register(pdf.context.flateStream('EMC\n')));
  pdf.addPage([300, 300]).drawText('Second page: unchanged', { x: 20, y: 150, font, size: 12 });
  return pdf.save({ useObjectStreams: false });
}

/** Structural signature fixtures, not cryptographically valid signatures. */
export async function signatureFixture(kind: 'empty' | 'placeholder' | 'populated'): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(await fixture());
  const page = pdf.getPage(0);
  const field = pdf.context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig',
    T: PDFString.of('Signature1'), Rect: [40, 35, 140, 60], P: page.ref, F: 4 });
  const appearance = pdf.context.register(pdf.context.flateStream('q\n0.2 0.2 0.8 RG\n1 1 98 23 re S\nQ\n', {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 25], Resources: {},
  }));
  field.set(PDFName.of('AP'), pdf.context.obj({ N: appearance }));
  if (kind !== 'empty') {
    // Keep V direct to cover signatures not enumerated as indirect objects.
    field.set(PDFName.of('V'), pdf.context.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached',
      ByteRange: kind === 'placeholder' ? [0, 0, 0, 0] : [0, 10, 20, 30],
      Contents: PDFHexString.of(kind === 'placeholder' ? '00000000' : '30010203') }));
  }
  const ref = pdf.context.register(field);
  pdf.catalog.set(PDFName.of('AcroForm'), pdf.context.obj({ Fields: [ref], SigFlags: 3 }));
  page.node.set(PDFName.of('Annots'), pdf.context.obj([ref]));
  return pdf.save({ useObjectStreams: false, updateFieldAppearances: false });
}
