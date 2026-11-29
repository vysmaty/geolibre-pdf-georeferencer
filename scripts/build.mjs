import { build } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const assetData = {};
for (const [dir, kind] of [['cmaps', 'cMapUrl'], ['standard_fonts', 'standardFontDataUrl'], ['wasm', 'wasmUrl']]) {
  for (const file of await readdir(resolve(root, 'node_modules/pdfjs-dist', dir))) {
    if (/\.(bcmap|pfb|ttf|wasm)$/.test(file)) {
      assetData[`${kind}/${file}`] = (await readFile(resolve(root, 'node_modules/pdfjs-dist', dir, file))).toString('base64');
    }
  }
}
await mkdir(resolve(root, 'dist'), { recursive: true });
await build({
  entryPoints: [resolve(root, 'src/index.ts')], outfile: resolve(root, 'dist/index.js'),
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true,
  metafile: true, legalComments: 'eof',
  plugins: [{ name: 'inline-pdf-assets', setup(b) {
    b.onResolve({ filter: /^cog-assets$/ }, () => ({ path: 'cog-assets', namespace: 'cog' }));
    b.onLoad({ filter: /.*/, namespace: 'cog' }, async () => ({
      contents: `export const wasm=${JSON.stringify((await readFile(resolve(root, 'node_modules/geolibre-wasm/geolibre_wasm_bg.wasm'))).toString('base64'))};`, loader: 'js',
    }));
    b.onResolve({ filter: /^pdf-assets$/ }, () => ({ path: 'pdf-assets', namespace: 'inline' }));
    b.onLoad({ filter: /.*/, namespace: 'inline' }, async () => ({
      contents: `export const resources=${JSON.stringify(assetData)};export const worker=${JSON.stringify(await readFile(resolve(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'), 'utf8'))};`,
      loader: 'js',
    }));
  } }],
}).then(async result => {
  if (Object.values(result.metafile.outputs).some(o => o.imports.length)) throw new Error('Plugin must have no runtime imports.');
  await writeFile(resolve(root, 'dist/build-meta.json'), JSON.stringify(result.metafile, null, 2));
});
for (const file of ['plugin.json', 'style.css', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
  await copyFile(resolve(root, file), resolve(root, 'dist', file));
}
await copyFile(resolve(root, 'vendor/GeoLibre-LICENSE'), resolve(root, 'dist/GeoLibre-LICENSE'));
const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
for (const [path, pkg] of Object.entries(lock.packages)) {
  if (!path || pkg.dev) continue;
  const source = resolve(root, path);
  let files;
  try { files = await readdir(source); } catch { continue; }
  const destination = resolve(root, 'dist/licenses', path.replace(/^node_modules\//, ''));
  for (const filename of files.filter(f => /^(license|notice|copying|third-party-notices)/i.test(f))) {
    await mkdir(destination, { recursive: true });
    await copyFile(resolve(source, filename), resolve(destination, filename));
  }
}
for (const dir of ['standard_fonts', 'cmaps', 'wasm']) {
  const source = resolve(root, 'node_modules/pdfjs-dist', dir);
  const destination = resolve(root, 'dist/licenses/pdfjs-dist', dir);
  await mkdir(destination, { recursive: true });
  for (const file of (await readdir(source)).filter(f => /^(license|notice)/i.test(f))) {
    await copyFile(resolve(source, file), resolve(destination, file));
  }
}
const bytes = (await readFile(resolve(root, 'dist/index.js'))).length;
if (bytes > 50 * 1024 * 1024) throw new Error('Exceeds GeoLibre entry size cap.');
console.log(`Self-contained ES module: ${(bytes / 1048576).toFixed(2)} MiB. PDF worker, fonts, CMaps and decoders are local.`);
