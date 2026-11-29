import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
const root = resolve(import.meta.dirname, '..');
const bin = process.env.GDAL_BIN;
const renderWarnings = new Set();
if (!bin) throw new Error('Set GDAL_BIN to a directory containing gdalinfo and pdftoppm (with PDF read support).');
function run(command, args) {
  const result = spawnSync(join(bin, command + (process.platform === 'win32' ? '.exe' : '')), args,
    { encoding: 'utf8', cwd: root, timeout: 60000 });
  if (result.error || result.status !== 0) throw result.error ?? new Error(`${command}: ${result.stderr}`);
  if (result.stderr.trim()) {
    const messages = result.stderr.trim().split(/\r?\n/).filter(s => s.trim());
    // Windows Poppler checks these unused fallback fonts on every document.
    // Keep the warnings in the report; any other diagnostic remains a failure.
    if (command !== 'pdftoppm' || messages.some(s => !/^Syntax Error: No display font for '(Symbol|ArialUnicode)'\s*$/.test(s))) {
      throw new Error(`${command} reported: ${result.stderr}`);
    }
    messages.forEach(s => renderWarnings.add(s.trim()));
  }
  return result.stdout;
}
const results = [];
for (const crs of [5513, 5514]) {
  const file = `examples/situace-test-${crs}.pdf`;
  const info = JSON.parse(run('gdalinfo', ['-json', file]));
  assert.equal(info.driverShortName, 'PDF');
  assert.equal(info.stac['proj:epsg'], crs);
  const gt = info.geoTransform;
  for (const [rawX, rawY] of [[60, 120], [480, 700], [300, 400]]) {
    const dx = (rawX - 60) * 2, dy = (120 - rawY) * 2, m = 500 * 0.0254 / 72, theta = 17 * Math.PI / 180;
    const e = -742000 + m * (Math.cos(theta) * dx - Math.sin(theta) * dy);
    const n = -1043000 + m * (-Math.sin(theta) * dx - Math.cos(theta) * dy);
    const expected = crs === 5514 ? [e, n] : [-n, -e];
    const px = rawX / 600 * info.size[0], py = (840 - rawY) / 840 * info.size[1];
    const actual = [gt[0] + px * gt[1] + py * gt[2], gt[3] + px * gt[4] + py * gt[5]];
    const error = Math.hypot(actual[0] - expected[0], actual[1] - expected[1]);
    assert.ok(error < 0.001, `${file}: ${error} m`);
    results.push({ file, rawX, rawY, errorMeters: error });
  }
}
const rotated = 'examples/situace-rotated-georef.pdf';
const info = JSON.parse(run('gdalinfo', ['-json', rotated]));
const gt = info.geoTransform;
// Normalized page raw media is 840x600; CropBox upper-left is (20,590).
const px = 20 / 840 * info.size[0], py = 10 / 600 * info.size[1];
const error = Math.hypot(gt[0] + px * gt[1] + py * gt[2] + 742000, gt[3] + px * gt[4] + py * gt[5] + 1043000);
assert.ok(error < 0.001, `Normalized rotated PDF: ${error} m`);
results.push({ file: rotated, anchorErrorMeters: error });
await mkdir(resolve(root, 'test-results/render'), { recursive: true });
function digest(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
for (const [before, after, name] of [
  ['examples/situace-test.pdf', 'examples/situace-test-5514.pdf', 'plain'],
  ['examples/situace-rotated.pdf', rotated, 'rotated'],
]) {
  const original = await PDFDocument.load(await readFile(resolve(root, before)));
  const exported = await PDFDocument.load(await readFile(resolve(root, after)));
  assert.equal(original.getPageCount(), exported.getPageCount());
  // Poppler independently renders BOTH pages; exact PNG match proves appearance preservation on these fixtures.
  for (const page of [1, 2]) {
    const prefixA = `test-results/render/${name}-${page}-original`, prefixB = `test-results/render/${name}-${page}-export`;
    run('pdftoppm', ['-f', String(page), '-singlefile', '-r', '72', '-png', before, prefixA]);
    run('pdftoppm', ['-f', String(page), '-singlefile', '-r', '72', '-png', after, prefixB]);
    const a = digest(await readFile(resolve(root, prefixA + '.png'))), b = digest(await readFile(resolve(root, prefixB + '.png')));
    assert.equal(a, b, `Rendered page differs: ${name}/${page}`);
    results.push({ appearance: name, page, identicalRenderedPngSha256: a });
  }
}
await writeFile(resolve(root, 'docs/native-check-result.json'), JSON.stringify({
  gdal: run('gdalinfo', ['--version']).trim(), time: new Date().toISOString(), results, renderWarnings: [...renderWarnings],
}, null, 2));
console.log(`PASS: ${results.length} independent GDAL/Poppler coordinate and appearance checks.`);
