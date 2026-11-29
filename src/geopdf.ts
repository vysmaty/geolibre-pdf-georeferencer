import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFObject, PDFStream, PDFString, degrees } from 'pdf-lib';
import { datumLatLon, wkt, type MapDatumTransform } from './crs';
import { apply, type Crs, type Point, type Similarity } from './transform';

export interface PageGeometry {
  /** Actual visible box in unrotated PDF user coordinates. */
  box: [number, number, number, number];
  /** Map raw PDF coordinates to physical display points, including /Rotate and /UserUnit. */
  pdfToDisplay: (x: number, y: number) => Point;
}

export class SignedPdfError extends Error {
  constructor() { super('This PDF contains signature data. Exporting a modified copy will invalidate the original signatures.'); }
}

/** Detect populated signature records, not signature validity. Empty fields and
 * zero-filled signing placeholders are unsigned. Walk reachable objects to avoid
 * stale orphan records, including direct /V dictionaries and /DocTimeStamp.
 */
function hasSignatureData(pdf: PDFDocument): boolean {
  const seen = new Set<PDFObject>();
  const pending: PDFObject[] = [pdf.catalog];
  const read = (dict: PDFDict, key: string) => pdf.context.lookup(dict.get(PDFName.of(key)));
  const populated = (dict: PDFDict) => {
    const contents = read(dict, 'Contents'), range = read(dict, 'ByteRange');
    return ((contents instanceof PDFString || contents instanceof PDFHexString) && contents.asBytes().some(b => b !== 0)) ||
      (range instanceof PDFArray && range.asArray().some(value => {
        const number = pdf.context.lookup(value);
        return number instanceof PDFNumber && number.asNumber() > 0;
      }));
  };
  while (pending.length) {
    const object = pdf.context.lookup(pending.pop());
    if (!object || seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFDict) {
      const type = read(object, 'Type');
      if ((type === PDFName.of('Sig') || type === PDFName.of('DocTimeStamp') ||
        (object.has(PDFName.of('ByteRange')) && object.has(PDFName.of('Contents')))) && populated(object)) return true;
      const value = read(object, 'V');
      if (read(object, 'FT') === PDFName.of('Sig') && value instanceof PDFDict && populated(value)) return true;
      pending.push(...object.values());
    } else if (object instanceof PDFArray) pending.push(...object.asArray());
    else if (object instanceof PDFStream) pending.push(object.dict);
  }
  return false;
}

/** Normalize /Rotate without rasterizing. GDAL 3.13.3 misplaces GEO viewports
 * on rotated pages. Two wrapper streams rotate the original vector content.
 * Interactive documents need destination/annotation rewriting, so refuse them.
 */
function normalizeRotation(pdf: PDFDocument, index: number, geometry: PageGeometry): PageGeometry {
  const page = pdf.getPage(index);
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  if (!rotation) return geometry;
  if (![90, 180, 270].includes(rotation)) throw new Error('Unsupported PDF page rotation.');
  const names = pdf.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  if (pdf.catalog.has(PDFName.of('Outlines')) || pdf.catalog.has(PDFName.of('Dests')) ||
    names?.has(PDFName.of('Dests')) || pdf.catalog.has(PDFName.of('AcroForm')) ||
    pdf.getPages().some(p => (p.node.lookupMaybe(PDFName.of('Annots'), PDFArray)?.size() ?? 0) > 0)) {
    throw new Error('Rotated PDFs with annotations, forms or bookmarks need rotation normalized in a PDF editor before export.');
  }
  const media = page.getMediaBox(), x0 = media.x, y0 = media.y, x1 = x0 + media.width, y1 = y0 + media.height;
  const m = rotation === 90 ? [0, -1, 1, 0, -y0, x1] : rotation === 180 ? [-1, 0, 0, -1, x1, y1] : [0, 1, -1, 0, y1, -x0];
  const forward = (x: number, y: number): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const mapBox = ([a, b, c, d]: [number, number, number, number]): [number, number, number, number] => {
    const points = [forward(a, b), forward(c, b), forward(c, d), forward(a, d)];
    return [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])),
      Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))];
  };
  const crop = page.getCropBox();
  for (const key of ['BleedBox', 'TrimBox', 'ArtBox']) {
    const box = page.node.lookupMaybe(PDFName.of(key), PDFArray);
    if (box) {
      const values = box.asArray().map(v => Number(v.toString())) as [number, number, number, number];
      page.node.set(PDFName.of(key), pdf.context.obj(mapBox(values)));
    }
  }
  page.node.set(PDFName.of('MediaBox'), pdf.context.obj(mapBox([x0, y0, x1, y1])));
  page.node.set(PDFName.of('CropBox'), pdf.context.obj(mapBox([crop.x, crop.y, crop.x + crop.width, crop.y + crop.height])));
  page.setRotation(degrees(0));
  const old = page.node.get(PDFName.of('Contents'));
  const resolved = old ? pdf.context.lookup(old) : undefined;
  const streams = resolved instanceof PDFArray ? resolved : pdf.context.obj(old ? [old] : []);
  streams.insert(0, pdf.context.register(pdf.context.flateStream(`q\n${m.join(' ')} cm\n`)));
  streams.push(pdf.context.register(pdf.context.flateStream('Q\n')));
  page.node.set(PDFName.of('Contents'), streams);
  return { box: mapBox(geometry.box), pdfToDisplay: (x, y) => {
    // Rotation matrices are orthogonal; transpose is their inverse.
    const dx = x - m[4], dy = y - m[5];
    return geometry.pdfToDisplay(m[0] * dx + m[1] * dy, m[2] * dx + m[3] * dy);
  } };
}

export async function exportGeoPdf(bytes: Uint8Array, index: number, geometry: PageGeometry,
  transform: Similarity, crs: Crs,
  options: { allowInvalidatedSignatures?: boolean; mapDatumTransform?: MapDatumTransform } = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  if (!Number.isInteger(index) || index < 0 || index >= pdf.getPageCount()) throw new Error('Invalid page.');
  // A full rewrite invalidates signatures. Require the explicit modified-copy path.
  if (hasSignatureData(pdf)) {
    if (!options.allowInvalidatedSignatures) throw new SignedPdfError();
    pdf.setTitle(`${pdf.getTitle() ?? 'PDF'} — modified georeferenced copy`);
    pdf.setSubject([pdf.getSubject(), 'Modified georeferenced copy. Original digital signatures do not validate this output.']
      .filter(Boolean).join('\n'));
  }
  geometry = normalizeRotation(pdf, index, geometry);
  const [x0, y0, x1, y1] = geometry.box;
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) throw new Error('Invalid PDF box.');
  const gpts = ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Point[])
    .flatMap(([x, y]) => datumLatLon(apply(transform, geometry.pdfToDisplay(x, y))));
  if (!gpts.every(Number.isFinite)) throw new Error('Invalid georeference.');
  const viewport = pdf.context.obj({
    Type: 'Viewport', Name: PDFString.of('PDF Georeferencer / S-JTSK'), BBox: [x0, y0, x1, y1],
    Measure: { Type: 'Measure', Subtype: 'GEO', Bounds: [0, 0, 1, 0, 1, 1, 0, 1],
      LPTS: [0, 0, 1, 0, 1, 1, 0, 1], GPTS: gpts,
      GCS: { Type: 'PROJCS', EPSG: crs, WKT: PDFString.of(wkt(crs, options.mapDatumTransform)) } },
  });
  const page = pdf.getPage(index);
  // Replace geospatial viewports on this page, retaining unrelated viewports.
  const prior = page.node.lookupMaybe(PDFName.of('VP'), PDFArray);
  const retained = pdf.context.obj([]);
  if (prior) for (let i = 0; i < prior.size(); i++) {
    const item = prior.lookup(i);
    const measure = item instanceof PDFDict ? item.lookupMaybe(PDFName.of('Measure'), PDFDict) : undefined;
    if (measure?.get(PDFName.of('Subtype')) !== PDFName.of('GEO')) retained.push(prior.get(i));
  }
  retained.push(pdf.context.register(viewport));
  page.node.set(PDFName.of('VP'), retained);
  // /Contents, resources, fonts, optional-content groups and other pages are untouched.
  return pdf.save({ useObjectStreams: false, updateFieldAppearances: false });
}
