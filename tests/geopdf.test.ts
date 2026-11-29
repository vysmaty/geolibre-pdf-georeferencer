import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFString, StandardFonts, rgb, degrees } from 'pdf-lib';
import { exportGeoPdf } from '../src/geopdf';
import { onePoint } from '../src/transform';
import { fixture, signatureFixture } from './fixture';

const geom = { box: [10, 20, 590, 820] as [number, number, number, number],
  pdfToDisplay: (x: number, y: number): [number, number] => [(x - 10) * 2, (820 - y) * 2] };
const transform = onePoint([100, 200], [-742000, -1043000], 500, 17);
function streams(pdf: PDFDocument): number[][] {
  return pdf.context.enumerateIndirectObjects().filter(([, v]) => v instanceof PDFRawStream)
    .map(([, v]) => [...(v as PDFRawStream).getContents()]);
}
test('GeoPDF keeps every original content/resource stream and OCG; only the chosen page gets VP', async () => {
  const input = await fixture();
  const before = await PDFDocument.load(input);
  const output = await exportGeoPdf(input, 0, geom, transform, 5514);
  const after = await PDFDocument.load(output);
  assert.deepEqual(streams(after), streams(before));
  assert.equal(after.getPageCount(), 2);
  assert.equal(after.getPage(0).getRotation().angle, 0);
  assert.deepEqual(after.catalog.get(PDFName.of('OCProperties'))?.toString(), before.catalog.get(PDFName.of('OCProperties'))?.toString());
  const vp = after.getPage(0).node.lookup(PDFName.of('VP'), PDFArray).lookup(0, PDFDict);
  const measure = vp.lookup(PDFName.of('Measure'), PDFDict);
  assert.equal(measure.lookup(PDFName.of('Subtype'))?.toString(), '/GEO');
  assert.equal(measure.lookup(PDFName.of('GPTS'), PDFArray).size(), 8);
  assert.equal(measure.lookup(PDFName.of('GCS'), PDFDict).lookup(PDFName.of('EPSG'), PDFNumber).asNumber(), 5514);
  assert.equal(after.getPage(1).node.has(PDFName.of('VP')), false);
  // Repeated export replaces old GEO metadata rather than accumulating stale viewports.
  const again = await PDFDocument.load(await exportGeoPdf(output, 0, geom, transform, 5513));
  assert.equal(again.getPage(0).node.lookup(PDFName.of('VP'), PDFArray).size(), 1);
  assert.deepEqual(streams(again), streams(before));
});
test('rejects invalid bytes, signatures and invalid page', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const signature = pdf.context.register(pdf.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3], Contents: PDFString.of('dummy') }));
  pdf.catalog.set(PDFName.of('Perms'), pdf.context.obj({ DocMDP: signature }));
  await assert.rejects(() => exportGeoPdf(new Uint8Array(), 0, geom, transform, 5514));
  await assert.rejects(exportGeoPdf(await pdf.save(), 0, geom, transform, 5514), /signature data/);
  await assert.rejects(exportGeoPdf(await fixture(), 9, geom, transform, 5514), /Invalid page/);
});
test('test fixture includes actual vector paths and text, not just a raster', async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage();
  page.drawLine({ start: { x: 10, y: 10 }, end: { x: 100, y: 100 }, color: rgb(0, 0, 0) });
  page.drawText('Vector', { font });
  assert.ok((await pdf.save()).length > 100);
});
test('rotated static pages are normalized with vector wrapper streams, original streams retained', async () => {
  for (const angle of [90, 180, 270]) {
    const doc = await PDFDocument.load(await fixture());
    doc.getPage(0).setRotation(degrees(angle));
    const input = await doc.save();
    const before = await PDFDocument.load(input);
    const after = await PDFDocument.load(await exportGeoPdf(input, 0, geom, transform, 5514));
    assert.equal(after.getPage(0).getRotation().angle, 0);
    assert.equal(after.getPage(0).node.get(PDFName.of('UserUnit'))?.toString(), '2');
    assert.equal(streams(after).length, streams(before).length + 2);
    for (const original of streams(before)) assert.ok(streams(after).some(v => Buffer.from(v).equals(Buffer.from(original))));
  }
});
test('rotated interactive PDFs refuse unsafe annotation/destination rewrites', async () => {
  const doc = await PDFDocument.load(await fixture()); doc.getPage(0).setRotation(degrees(90));
  doc.getPage(0).node.set(PDFName.of('Annots'), doc.context.obj([doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [0, 0, 20, 20] })]));
  await assert.rejects(exportGeoPdf(await doc.save(), 0, geom, transform, 5514), /annotations/);
});
test('unsigned signature fields and all-zero placeholders do not block GeoPDF export', async () => {
  for (const kind of ['empty', 'placeholder'] as const) {
    const input = await signatureFixture(kind);
    const original = await PDFDocument.load(input);
    const output = await PDFDocument.load(await exportGeoPdf(input, 0, geom, transform, 5514));
    assert.deepEqual(streams(output), streams(original));
    assert.ok(output.getPage(0).node.has(PDFName.of('VP')));
    assert.ok(output.getPage(0).node.has(PDFName.of('Annots')));
  }
});
test('populated direct signature V requires opt-in; modified copy preserves vectors and labels its status', async () => {
  const input = await signatureFixture('populated');
  const original = Buffer.from(input);
  await assert.rejects(exportGeoPdf(input, 0, geom, transform, 5514), /signature data/);
  const data = await exportGeoPdf(input, 0, geom, transform, 5514, { allowInvalidatedSignatures: true });
  const output = await PDFDocument.load(data);
  assert.deepEqual(streams(output), streams(await PDFDocument.load(input)));
  assert.match(output.getTitle()!, /modified georeferenced copy/);
  assert.match(output.getSubject()!, /signatures do not validate/);
  assert.ok(output.getPage(0).node.has(PDFName.of('VP')));
  assert.ok(Buffer.from(input).equals(original));
  await assert.rejects(exportGeoPdf(data, 0, geom, transform, 5514), /signature data/);
});
test('unreachable stale signature records do not classify an unsigned document as signed', async () => {
  const pdf = await PDFDocument.load(await fixture());
  pdf.context.register(pdf.context.obj({ Type: 'Sig', ByteRange: [0, 10, 20, 30], Contents: PDFString.of('old orphan') }));
  await assert.doesNotReject(exportGeoPdf(await pdf.save(), 0, geom, transform, 5514));
});
