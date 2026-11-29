import { chromium, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '..');
await mkdir(resolve(root, 'test-results'), { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(45000);
// Exercise the host's documented download fallback: native save pickers cannot
// be operated by Playwright in headless Chromium. This affects only this profile.
await page.addInitScript(() => {
  Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
  Object.defineProperty(window, 'showOpenFilePicker', { value: undefined });
});
page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? 'pdf-layer-test.geolibre' : undefined));
async function install(file, id) {
  console.log('Installing', id);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Manage plugins', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Settings', exact: true }).click();
  const picker = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choose .zip…', exact: true }).click();
  await (await picker).setFiles(file);
  await expect(dialog).toContainText(`Installed plugin "${id}"`, { timeout: 30000 });
  await dialog.getByRole('button', { name: 'Close', exact: true }).first().click();
}
async function activate(name) {
  console.log('Activating', name);
  await page.getByRole('button', { name: 'Plugins', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Installed/ }).hover();
  await page.getByRole('menuitem', { name, exact: true }).click();
}
try {
  await page.goto('https://web.geolibre.app', { waitUntil: 'domcontentloaded' });
  const { version } = JSON.parse(await readFile(resolve(root, 'plugin.json'), 'utf8'));
  await install(resolve(root, `../pdf-georeferencer-${version}.zip`), 'pdf-georeferencer');
  // Isolated read-only probe: inspect the real host's documented API without
  // modifying the release ZIP or relying on private React/store globals.
  const probe = resolve(root, 'test-results/host-test-probe.zip');
  await writeFile(probe, zipSync({
    'plugin.json': strToU8(JSON.stringify({ id: 'pdf-test-probe', name: 'PDF test probe', version: '1.0.0', entry: 'index.js', engines: ['maplibre'] })),
    'index.js': strToU8('export default {id:"pdf-test-probe",name:"PDF test probe",version:"1.0.0",activate(app){window.__pdfTestApp=app},deactivate(){delete window.__pdfTestApp}}'),
  }));
  await install(probe, 'pdf-test-probe');
  await activate('PDF test probe');
  await activate('PDF Georeferencer');
  await expect(page.locator('.pg-workbench')).toBeVisible({ timeout: 20000 });
  await page.getByLabel('Language / Jazyk').selectOption('cs');
  await page.getByLabel('1. Otevřít PDF').setInputFiles(resolve(root, 'examples/situace-test.pdf'));
  await expect(page.locator('.pg-status')).toContainText('PDF načteno', { timeout: 30000 });
  const group = page.getByRole('group', { name: 'P1', exact: true });
  await group.getByLabel('X — jih').fill('1043000'); await group.getByLabel('Y — západ').fill('742000');
  await group.getByLabel('V PDF doprava').fill('100'); await group.getByLabel('V PDF dolů').fill('1400');
  await page.getByRole('button', { name: '3. Zobrazit v mapě' }).click();
  await expect(page.locator('.pg-status')).toContainText('Náhled vložen', { timeout: 10000 });
  await expect(page.locator('body')).toContainText('situace-test.pdf');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Exportovat GeoPDF' }).click();
  await (await download).saveAs(resolve(root, 'test-results/real-host-export.pdf'));
  await expect(page.locator('.pg-status')).toContainText('GeoPDF uloženo');
  await page.getByLabel('Otočení [°]', { exact: true }).fill('17');
  await page.getByLabel('Formát rastrového exportu').selectOption('cog');
  const cogDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportovat rastr', exact: true }).click();
  const cogPath = resolve(root, 'test-results/real-host-cog.tif');
  await (await cogDownload).saveAs(cogPath);
  await expect(page.locator('.pg-status')).toContainText('Rastr s georeferencí uložen');
  await page.getByLabel('Otočení [°]', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Přidat trvalou vrstvu' }).click();
  await expect(page.locator('.pg-status')).toContainText('Trvalá vrstva přidána');
  await group.getByLabel('X — jih').fill('1043100');
  await page.getByRole('button', { name: 'Přidat trvalou vrstvu' }).click();
  await expect(page.locator('.pg-status')).toContainText('Trvalá vrstva přidána');
  const ids = await page.evaluate(() => window.__pdfTestApp.getProjectSnapshot().layers
    .filter(l => l.metadata.sourceKind === 'pdf-georeferencer').map(l => l.id));
  assert.equal(ids.length, 2);
  await expect.poll(() => page.evaluate(ids => ids.every(id => !!window.__pdfTestApp.getMap().getLayer(`layer-${id}-image`)), ids)).toBe(true);
  assert.equal(await page.evaluate(() => window.__pdfTestApp.deactivatePlugin('pdf-georeferencer')), true);
  await expect(page.locator('.pg-workbench')).toHaveCount(0);
  // Layer controls are host UI; the probe only reads their resulting state.
  const firstRow = page.locator(`[data-testid="layer-row"][data-layer-id="${ids[0]}"]`);
  await firstRow.click();
  const slider = firstRow.getByRole('slider');
  await slider.press('Home');
  for (let i = 0; i < 7; i++) await slider.press('ArrowRight');
  await expect.poll(() => page.evaluate(id => window.__pdfTestApp.getProjectSnapshot().layers.find(l => l.id === id).opacity, ids[0])).toBe(0.35);
  const orderBefore = await page.evaluate(() => window.__pdfTestApp.getLayers());
  await firstRow.getByRole('button', { name: /Move up/i }).click();
  const orderAfter = await page.evaluate(() => window.__pdfTestApp.getLayers());
  assert.notDeepEqual(orderAfter, orderBefore);
  const styleUrl = await page.evaluate(() => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 8, sources: {}, layers: [
      { id: 'pdf-integration-background', type: 'background', paint: { 'background-color': '#edf0ef' } },
    ] })], { type: 'application/json' }));
    window.__pdfTestApp.setBasemap(url); return url;
  });
  await expect.poll(() => page.evaluate(() => !!window.__pdfTestApp.getMap().getLayer('pdf-integration-background'))).toBe(true);
  await expect.poll(() => page.evaluate(ids => ids.every(id => !!window.__pdfTestApp.getMap().getLayer(`layer-${id}-image`)), ids)).toBe(true);
  await page.evaluate(url => { window.__pdfTestApp.setBasemap(''); URL.revokeObjectURL(url); }, styleUrl);
  await expect.poll(() => page.evaluate(() => !window.__pdfTestApp.getMap().getLayer('pdf-integration-background') && window.__pdfTestApp.getMap().isStyleLoaded())).toBe(true);
  // Save through the real Project menu and reopen the downloaded file.
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Save as…', exact: true }).click();
  const saveDialog = page.getByRole('dialog');
  await saveDialog.getByRole('textbox').fill('permanent-layers.geolibre');
  const projectDownload = page.waitForEvent('download');
  await saveDialog.getByRole('button', { name: 'Save', exact: true }).click();
  const projectPath = resolve(root, 'test-results/permanent-layers.geolibre');
  await (await projectDownload).saveAs(projectPath);
  const project = JSON.parse(await readFile(projectPath, 'utf8'));
  const savedLayers = project.layers.filter(l => ids.includes(l.id));
  assert.ok(!project.plugins.activePluginIds.includes('pdf-georeferencer'));
  assert.equal(savedLayers.length, 2);
  assert.equal(savedLayers.find(l => l.id === ids[0]).opacity, 0.35);
  assert.ok(savedLayers.every(l => l.source.url.startsWith('data:image/png;base64,') && l.metadata.nativeLayerIds.length === 0));
  assert.ok(!project.layers.some(l => l.id === 'pdf-georeferencer-preview'));
  // Remove live layers so project reopening must actually recreate them.
  await page.evaluate(ids => ids.forEach(id => window.__pdfTestApp.removeLayer(id)), ids);
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Open from', exact: true }).hover();
  const openPicker = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'File…', exact: true }).click();
  await (await openPicker).setFiles(projectPath);
  await expect.poll(() => page.evaluate(ids => ids.every(id => !!window.__pdfTestApp?.getMap()?.getLayer(`layer-${id}-image`)), ids), { timeout: 30000 }).toBe(true);
  await expect(page.locator('.pg-workbench')).toHaveCount(0);
  await expect.poll(() => page.evaluate(id => window.__pdfTestApp.getMap().getPaintProperty(`layer-${id}-image`, 'raster-opacity'), ids[0])).toBe(0.35);
  const restoredOrder = await page.evaluate(() => window.__pdfTestApp.getLayers());
  assert.deepEqual(restoredOrder, orderAfter);
  await page.locator(`[data-testid="layer-row"][data-layer-id="${ids[0]}"]`).getByRole('button', { name: /Remove layer/i }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect.poll(() => page.evaluate(id => !!window.__pdfTestApp.getMap().getLayer(`layer-${id}-image`), ids[0])).toBe(false);
  assert.equal(await page.evaluate(id => !!window.__pdfTestApp.getMap().getLayer(`layer-${id}-image`), ids[1]), true);
  // Reopen the actual exported bytes through the host's documented COG API,
  // using WASM and the TIFF's normalized float RGB range, avoiding the host's
  // automatic contrast stretch (which changes colours of a mostly white plan).
  const cogImport = await page.evaluate(async encoded => {
    const data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([data], { type: 'image/tiff' }));
    const id = await window.__pdfTestApp.addCogLayer('COG round trip', url,
      { engine: 'cog-tiler-wasm', zoomTo: true, rescaleMin: 0, rescaleMax: 1 });
    return { id, url };
  }, (await readFile(cogPath)).toString('base64'));
  await expect.poll(() => page.evaluate(id => {
    const map = window.__pdfTestApp.getMap(), layer = map.getLayer(id);
    return !!layer && typeof layer.source === 'string' && map.isSourceLoaded(layer.source);
  }, cogImport.id), { timeout: 30000 }).toBe(true);
  const imported = await page.evaluate(id => {
    const layer = window.__pdfTestApp.getProjectSnapshot().layers.find(l => l.id === id);
    return { type: layer.type, error: layer.metadata.error, bands: layer.metadata.bandCount,
      bounds: layer.metadata.bounds, state: layer.metadata.rasterState };
  }, cogImport.id);
  assert.equal(imported.type, 'cog'); assert.equal(imported.bands, 3); assert.equal(imported.error, undefined);
  assert.ok(imported.bounds[0] > 14 && imported.bounds[2] < 15 && imported.bounds[1] > 50 && imported.bounds[3] < 51);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: resolve(root, 'docs/screenshots/real-host-cog.png') });
  // Capture from document top while the host panel stays scrolled to the actions.
  await page.screenshot({ path: resolve(root, 'docs/screenshots/real-host.png') });
  await writeFile(resolve(root, 'docs/host-smoke-result.json'), JSON.stringify({
    time: new Date().toISOString(), url: page.url(),
    version, installZip: true, activate: true, openPdf: true, mapPreview: true, export: true,
    permanentLayers: ids.length, projectSave: true, projectReopenWithoutPdfPlugin: true,
    hostOpacity: true, hostReorder: true, basemapChange: true, hostRemove: true,
    cogExportAndWasmReimport: imported,
    saveMode: 'browser download fallback',
  }, null, 2));
  console.log('PASS: release ZIP installed, GeoPDF exported, two permanent image layers saved and reopened with PDF plugin inactive in live GeoLibre.');
} catch (error) {
  console.log((await page.locator('body').innerText()).slice(-7000));
  await page.screenshot({ path: resolve(root, 'test-results/real-host-failure.png') });
  throw error;
} finally { await browser.close(); }
