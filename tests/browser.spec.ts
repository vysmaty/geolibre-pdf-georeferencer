import { test, expect, type Page } from '@playwright/test';
import { fixture, signatureFixture } from './fixture';
import { PDFDocument, PDFName, degrees, rgb } from 'pdf-lib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readGeoPdfPages } from '../vendor/host/upstream-georef';
async function load(page: Page, data?: Uint8Array) {
  page.on('pageerror', error => console.error('Browser error:', error.message));
  await page.goto('/tests/harness.html');
  await expect(page.locator('.pg-workbench')).toBeVisible();
  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'situace.pdf', mimeType: 'application/pdf', buffer: Buffer.from(data ?? await fixture()) });
  await expect(page.getByRole('status')).toContainText('PDF načteno', { timeout: 30000 });
}
async function setPoint(page: Page, name: string, u: string, v: string, x: string, y: string) {
  const group = page.getByRole('group', { name, exact: true });
  await group.getByLabel('V PDF doprava').fill(u); await group.getByLabel('V PDF dolů').fill(v);
  await group.getByLabel('X — jih').fill(x); await group.getByLabel('Y — západ').fill(y);
}

test('only EPSG:5514 is offered; the regional GeoPDF note follows selection and language', async ({ page }) => {
  await load(page);
  await expect(page.locator('select option[value="5513"]')).toHaveCount(0);
  await expect(page.getByText('Souřadnicový systém exportu: S-JTSK / Krovak East North — EPSG:5514 (E, N).')).toBeVisible();
  const note = page.locator('.pg-geopdf-note');
  await expect(note).toBeHidden();
  await setPoint(page, 'P1', '100', '200', '1043000', '742000');
  await page.getByLabel('Převod S-JTSK').selectOption('regional');
  await expect(note).toContainText('GeoLibre 3.12.0');
  await expect(note).toContainText('trvalá vrstva nebo COG');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportovat GeoPDF', exact: true }).click();
  const file = 'test-results/regional-geopdf.pdf';
  await (await download).saveAs(file);
  const crs = readGeoPdfPages(new Uint8Array(await readFile(file)))[0].viewports[0].crs;
  expect(crs.epsg).toBe(5514);
  expect(crs.wkt).toContain('TOWGS84[589,76,480,0,0,0,0]');
  await page.screenshot({ path: 'docs/screenshots/geopdf-regional.png', fullPage: true });
  await page.getByLabel('Jazyk / Language').selectOption('en');
  await expect(note).toContainText('permanent layer or COG');
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({ path: 'docs/screenshots/geopdf-regional-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel('S-JTSK to WGS84').selectOption('czech');
  await expect(note).toBeHidden();
});

test('default COG exports render locally for one/two points, rotation and both datum operations', async ({ page }) => {
  test.setTimeout(120000);
  const cases = [], remote: string[] = [];
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4187')) remote.push(request.url()); });
  for (const method of ['one', 'two']) {
    const document = await PDFDocument.load(await fixture());
    const [cx, cy] = method === 'one' ? [60, 720] : [110, 70];
    document.getPage(0).drawRectangle({ x: cx - 12, y: cy - 12, width: 24, height: 24, color: rgb(0, 0, 0) });
    if (method === 'two') document.getPages()[0].setRotation(degrees(90));
    await load(page, await document.save());
    await expect(page.getByLabel('Formát rastrového exportu')).toHaveValue('cog');
    await page.getByLabel('2. Způsob').selectOption(method);
    await setPoint(page, 'P1', '100', '200', '1043400', '736550');
    if (method === 'two') await setPoint(page, 'P2', '400', '500', '1043475', '736500');
    else await page.getByLabel('Otočení [°]', { exact: true }).fill('17');
    const datumTransform = method === 'two' ? 'regional' : 'czech';
    await page.getByLabel('Převod S-JTSK').selectOption(datumTransform);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportovat rastr', exact: true }).click();
    const file = `test-results/cog-${method}.tif`, output = await download;
    expect(output.suggestedFilename()).toContain('EPSG3857-cog.tif');
    await output.saveAs(file);
    await expect(page.getByRole('status')).toContainText('Rastr s georeferencí uložen');
    cases.push({ file, method, datumTransform, controlWgs84: method === 'one'
      ? [14.508657446123866, 50.09165682871063] : [14.508729243452331, 50.091730692103646] });
  }
  expect(remote).toEqual([]);
  await writeFile('test-results/cog-cases.json', JSON.stringify(cases, null, 2));
});

test('permanent image layers outlive preview, PDF replacement and plugin deactivation', async ({ page }) => {
  await load(page);
  await setPoint(page, 'P1', '100', '200', '1043000', '742000');
  await page.getByRole('button', { name: '3. Zobrazit v mapě' }).click();
  await expect(page.getByRole('status')).toContainText('Náhled vložen');
  expect(await page.evaluate(() => {
    const h = (window as unknown as { testHost: { map: import('maplibre-gl').Map;
      registrations: Map<string, { metadata: { sessionOnly?: boolean } }> } }).testHost;
    h.map.setPaintProperty('pdf-georeferencer-preview', 'raster-opacity', 0.42);
    // Permanent store layers must work even while the preview image/style is
    // loading: the host, rather than the plugin, creates their map output.
    Object.defineProperty(h.map, 'isStyleLoaded', { configurable: true, value: () => false });
    return h.registrations.get('pdf-georeferencer-preview')?.metadata.sessionOnly;
  })).toBe(true);
  await page.getByRole('button', { name: 'Přidat trvalou vrstvu' }).click();
  await expect(page.getByRole('status')).toContainText('uložte projekt');
  await page.evaluate(() => Reflect.deleteProperty((window as unknown as { testHost: { map: object } }).testHost.map, 'isStyleLoaded'));
  const first = await page.evaluate(() => {
    const h = (window as unknown as { testHost: { map: import('maplibre-gl').Map;
      registrations: Map<string, import('../vendor/geolibre-api').GeoLibreExternalNativeLayerRegistration> } }).testHost;
    const r = [...h.registrations.values()][0];
    return { id: r.id, name: r.name, opacity: r.opacity, nativeIds: r.nativeLayerIds,
      url: String(r.source?.url).slice(0, 22), sessionOnly: r.metadata?.sessionOnly,
      drawn: !!h.map.getLayer('layer-' + r.id + '-image'), preview: !!h.map.getLayer('pdf-georeferencer-preview') };
  });
  expect(first).toMatchObject({ name: 'situace.pdf — Stránka 1', opacity: 0.42, nativeIds: [],
    url: 'data:image/png;base64,', drawn: true, preview: false });
  expect(first.sessionOnly).toBeUndefined();
  await page.getByLabel('Stránka', { exact: true }).selectOption('1');
  await expect(page.getByRole('status')).toContainText('PDF načteno');
  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'druhy.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await fixture()) });
  await expect(page.getByRole('status')).toContainText('PDF načteno');
  await setPoint(page, 'P1', '100', '200', '1043100', '742100');
  await page.getByRole('button', { name: 'Přidat trvalou vrstvu' }).click();
  await expect(page.getByRole('status')).toContainText('Trvalá vrstva přidána');
  await page.getByRole('button', { name: 'Odebrat náhled z mapy' }).click();
  await page.locator('#deactivate').click();
  expect(await page.evaluate(() => {
    const h = (window as unknown as { testHost: { map: import('maplibre-gl').Map; registrations: Map<string, unknown> } }).testHost;
    return [...h.registrations.keys()].filter(id => !!h.map.getLayer('layer-' + id + '-image')).length;
  })).toBe(2);
});

test('GeoTIFF and PNG exports use original S-JTSK pixels for both placement methods in EPSG:5514', async ({ page }) => {
  test.setTimeout(120000); // Four full-resolution downloads, not a single UI operation.
  const cases = [];
  for (const method of ['one', 'two']) {
    const document = await PDFDocument.load(await fixture());
    if (method === 'two') document.getPages()[0].setRotation(degrees(90));
    await load(page, await document.save());
    await page.getByLabel('2. Způsob').selectOption(method);
    await setPoint(page, 'P1', '100', '200', '1043000', '742000');
    if (method === 'two') await setPoint(page, 'P2', '400', '500', '1043075', '741950');
    else await page.getByLabel('Otočení [°]', { exact: true }).fill('17');
    const datumTransform = method === 'two' ? 'regional' : 'czech';
    await page.getByLabel('Převod S-JTSK').selectOption(datumTransform);
    const dimensions = await page.locator('.pg-stage canvas').evaluate((node: HTMLCanvasElement) => ({ width: node.width, height: node.height }));
    const crs = 5514;
    for (const format of ['tif', 'png']) {
      await page.getByLabel('Formát rastrového exportu').selectOption(format);
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Exportovat rastr', exact: true }).click();
      const file = `test-results/raster-${method}-${crs}.${format === 'tif' ? 'tif' : 'zip'}`;
      await (await download).saveAs(file);
      await expect(page.getByRole('status')).toContainText('Rastr s georeferencí uložen');
      cases.push({ file, method, crs, format, datumTransform, ...dimensions,
        displayWidth: method === 'two' ? 1600 : 1160, displayHeight: method === 'two' ? 1160 : 1600 });
    }
  }
  await writeFile('test-results/raster-cases.json', JSON.stringify(cases, null, 2));
});
test('local PDF, real vector OSNAP, map image, vector GeoPDF, notation conversion and cleanup', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4187')) remote.push(request.url()); });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await load(page);
  await expect(page.getByRole('status')).toContainText('OSNAP');
  await page.getByLabel('OSNAP:').check();
  const canvas = page.locator('.pg-stage canvas');
  const rect = (await canvas.boundingBox())!;
  // PDF rectangle corner raw [60,120] → display [100,1400] because CropBox/UserUnit=2.
  await canvas.click({ position: { x: 100 / 1160 * rect.width + 1, y: 1400 / 1600 * rect.height - 1 } });
  await expect(page.getByRole('status')).toContainText('Přichyceno');
  const p1 = page.getByRole('group', { name: 'P1', exact: true });
  await expect(p1.getByLabel('V PDF doprava')).toHaveValue('100.000000');
  await expect(p1.getByLabel('V PDF dolů')).toHaveValue('1400.000000');
  await p1.getByLabel('X — jih').fill('1043000'); await p1.getByLabel('Y — západ').fill('742000');
  await page.getByRole('button', { name: '3. Zobrazit v mapě' }).click();
  await expect(page.getByRole('status')).toContainText('Náhled vložen');
  expect(await page.evaluate(() => {
    const h = (window as unknown as { testHost: { map: { getSource(id: string): unknown }; registrations: Map<string, unknown> } }).testHost;
    return !!h.map.getSource('pdf-georeferencer-preview') && h.registrations.size === 1;
  })).toBe(true);
  await page.getByLabel('Zápis vstupních').selectOption('cad');
  await expect(p1.getByLabel('E = −Y')).toHaveValue('-742000');
  await expect(p1.getByLabel('N = −X')).toHaveValue('-1043000');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportovat GeoPDF' }).click();
  await (await download).saveAs('test-results/browser-export.pdf');
  await expect(page.getByRole('status')).toContainText('GeoPDF uloženo');
  await mkdir('docs/screenshots', { recursive: true });
  await page.screenshot({ path: 'docs/screenshots/desktop.png', fullPage: true });
  expect(remote).toEqual([]); expect(errors).toEqual([]);
  await page.locator('#deactivate').click();
  await expect(page.locator('.pg-workbench')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { testHost: { registrations: Map<string, unknown> } }).testHost.registrations.size)).toBe(0);
  await page.locator('#activate').click(); await expect(page.locator('.pg-workbench')).toBeVisible();
});
test('two-point fit, blank input, page switching, and EPSG:5514 export on narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1000 }); await load(page);
  await page.getByLabel('2. Způsob').selectOption('two');
  await setPoint(page, 'P1', '100', '100', '1043000', '742000');
  await setPoint(page, 'P2', '172', '100', '1043000', '741987.3');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Exportovat GeoPDF' }).click();
  await (await download).saveAs('test-results/browser-5514.pdf');
  await expect(page.getByRole('status')).toContainText('uloženo');
  await page.screenshot({ path: 'docs/screenshots/mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('group', { name: 'P1', exact: true }).getByLabel('X — jih').fill('');
  await page.getByRole('button', { name: 'Exportovat GeoPDF' }).click();
  await expect(page.getByRole('status')).toHaveAttribute('data-error', 'true');
  await page.getByLabel('Stránka', { exact: true }).selectOption('1');
  await expect(page.getByRole('status')).toContainText('PDF načteno');
  await expect(page.getByRole('group', { name: 'P1', exact: true }).getByLabel('V PDF doprava')).toHaveValue('');
});
test('page rotation and UserUnit use the actual displayed physical page size', async ({ page }) => {
  const pdf = await PDFDocument.load(await fixture()); pdf.getPage(0).setRotation(degrees(90));
  const data = await pdf.save(); await load(page, data);
  await setPoint(page, 'P1', '0', '0', '1043000', '742000');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Exportovat GeoPDF' }).click();
  await (await download).saveAs('test-results/browser-rotated.pdf');
  expect(pdf.getPage(0).node.get(PDFName.of('UserUnit'))?.toString()).toBe('2');
  await expect(page.getByRole('status')).toContainText('uloženo');
});
test('failed replacement clears the old draft and dark errors remain readable', async ({ page }) => {
  await load(page); await setPoint(page, 'P1', '100', '100', '1043000', '742000');
  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') });
  await expect(page.locator('.pg-status')).toHaveAttribute('data-error', 'true');
  await expect(page.getByRole('button', { name: 'Exportovat GeoPDF' })).toBeDisabled();
  await expect(page.locator('.pg-stage canvas')).toHaveCount(0);
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    const body = document.body.style;
    body.setProperty('--background', '222 24% 9%'); body.setProperty('--foreground', '210 40% 98%');
    body.setProperty('--border', '220 17% 28%'); body.setProperty('--muted-foreground', '215 18% 72%');
  });
  await page.screenshot({ path: 'docs/screenshots/dark-error.png', fullPage: true });
  const color = await page.locator('.pg-status').evaluate(node => getComputedStyle(node).color);
  expect(color).toBe('rgb(255, 154, 167)');
  // Verify recovery too: failed task cleanup must not poison the shared PDF worker.
  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'recovered.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await fixture()) });
  await expect(page.locator('.pg-status')).toContainText('PDF načteno');
  await expect(page.getByRole('button', { name: 'Exportovat GeoPDF' })).toBeEnabled();
});
test('loading disables actions and presents a readable progress state', async ({ page }) => {
  await page.goto('/tests/harness.html'); await expect(page.locator('.pg-workbench')).toBeVisible();
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      await new Promise(resolve => setTimeout(resolve, 1200));
      return read.call(this);
    };
  });
  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'loading.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await fixture()) });
  await expect(page.locator('.pg-workbench')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('button', { name: 'Exportovat GeoPDF' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('Zpracovávám');
  await page.screenshot({ path: 'docs/screenshots/loading.png', fullPage: true });
  await expect(page.getByRole('status')).toContainText('PDF načteno');
});
test('both reported control points use the Czech datum in the actual map image', async ({ page }) => {
  const doc = await PDFDocument.load(await fixture());
  doc.getPage(0).setMediaBox(0, 0, 1800, 1000); doc.getPage(0).setCropBox(0, 0, 1800, 1000);
  await load(page, await doc.save());
  await expect(page.getByLabel('Převod S-JTSK')).toHaveValue('czech');
  await page.getByLabel('2. Způsob').selectOption('two');
  await setPoint(page, 'P1', '648.189422', '548.556386', '1043350.289', '736628.616');
  await setPoint(page, 'P2', '1825.513067', '481.097715', '1043345.458', '736545.492');
  await page.getByRole('button', { name: '3. Zobrazit v mapě' }).click();
  await expect(page.getByRole('status')).toContainText('Náhled vložen');
  const registration = () => page.evaluate(() => {
    const record = (window as unknown as { testHost: { registrations: Map<string,
      { source: { coordinates: [number, number][] }; metadata: { mapDatumTransform: string } }> } }).testHost.registrations.get('pdf-georeferencer-preview')!;
    return record;
  });
  const precise = await registration();
  expect(precise.metadata.mapDatumTransform).toBe('czech');
  const merc = ([lon, lat]: number[]) => [6378137 * lon * Math.PI / 180,
    6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
  const corners = precise.source.coordinates.map(merc);
  for (const [u, v, lon, lat] of [
    [648.189422, 548.556386, 14.507474900648903, 50.09200413555422],
    [1825.513067, 481.097715, 14.508616836132973, 50.09214820112802],
  ]) {
    const x = u / 3600, y = v / 2000;
    const placed = [0, 1].map(axis => corners[0][axis] * (1 - x) * (1 - y) + corners[1][axis] * x * (1 - y)
      + corners[2][axis] * x * y + corners[3][axis] * (1 - x) * y);
    const expected = merc([lon, lat]);
    expect(Math.hypot(placed[0] - expected[0], placed[1] - expected[1])).toBeLessThan(0.2);
  }
  await page.getByLabel('Převod S-JTSK').selectOption('regional');
  await expect(page.locator('.pg-note').filter({ hasText: 'EPSG' })).toContainText('6 m');
  expect(await page.locator('#layers').innerText()).toBe('No preview');
  await page.getByRole('button', { name: '3. Zobrazit v mapě' }).click();
  await expect(page.getByRole('status')).toContainText('Náhled vložen');
  const regional = await registration();
  const a = merc(precise.source.coordinates[0]), b = merc(regional.source.coordinates[0]);
  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(10);
  await page.getByLabel('Převod S-JTSK').selectOption('czech');
  await expect(page.locator('.pg-note').filter({ hasText: 'EPSG' })).toContainText('1 m');
});
test('empty signature fields export normally; populated signatures require the explicit modified-copy action', async ({ page }) => {
  await load(page, await signatureFixture('empty'));
  await setPoint(page, 'P1', '100', '100', '1043000', '742000');
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportovat GeoPDF', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('situace-georef.pdf');
  await expect(page.locator('.pg-signature-box')).toBeHidden();

  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await signatureFixture('populated')) });
  await expect(page.getByRole('status')).toContainText('PDF načteno');
  await setPoint(page, 'P1', '100', '100', '1043000', '742000');
  let downloads = 0; page.on('download', () => downloads++);
  await page.getByRole('button', { name: 'Exportovat GeoPDF', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('údaje podpisu');
  expect(downloads).toBe(0);
  const consent = page.locator('.pg-signature-box');
  await expect(consent).toBeVisible(); await expect(consent).toContainText('Originální soubor zůstane beze změny');
  await expect(page.getByRole('group', { name: 'P1', exact: true }).getByLabel('V PDF doprava')).toHaveValue('100');
  await page.screenshot({ path: 'docs/screenshots/signature-choice.png', fullPage: true });

  download = page.waitForEvent('download');
  await consent.getByRole('button').click();
  const exported = await download;
  expect(exported.suggestedFilename()).toBe('signed-georef-modified-copy.pdf');
  await exported.saveAs('test-results/browser-modified-copy.pdf');
  await expect(page.getByRole('status')).toContainText('Původní digitální podpisy tento výstup neověřují');
  const output = await PDFDocument.load(await readFile('test-results/browser-modified-copy.pdf'));
  expect(output.getSubject()).toContain('signatures do not validate this output');

  await page.getByLabel('1. Otevřít PDF').setInputFiles({ name: 'unsigned.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await fixture()) });
  await expect(page.getByRole('status')).toContainText('PDF načteno');
  await expect(consent).toBeHidden();
});
