import { mkdir, writeFile } from 'node:fs/promises';
import { fixture } from '../tests/fixture';
import { exportGeoPdf } from '../src/geopdf';
import { onePoint, type Point } from '../src/transform';
import { PDFDocument, degrees } from 'pdf-lib';
await mkdir('examples', { recursive: true });
const bytes = await fixture();
await writeFile('examples/situace-test.pdf', bytes);
const geometry = { box: [10, 20, 590, 820] as [number, number, number, number], pdfToDisplay: (x: number, y: number): Point => [(x - 10) * 2, (820 - y) * 2] };
for (const crs of [5513, 5514] as const) {
  await writeFile(`examples/situace-test-${crs}.pdf`, await exportGeoPdf(bytes, 0, geometry,
    onePoint([100, 1400], [-742000, -1043000], 500, 17), crs));
}
const rotated = await PDFDocument.load(bytes);
rotated.getPage(0).setRotation(degrees(90));
const rotatedBytes = await rotated.save({ useObjectStreams: false });
await writeFile('examples/situace-rotated.pdf', rotatedBytes);
await writeFile('examples/situace-rotated-georef.pdf', await exportGeoPdf(rotatedBytes, 0,
  { box: geometry.box, pdfToDisplay: (x, y): Point => [(y - 20) * 2, (x - 10) * 2] },
  onePoint([0, 0], [-742000, -1043000], 500, 0), 5514));
