import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { zipSync } from 'fflate';
const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(await readFile(join(root, 'plugin.json'), 'utf8'));
const entries = {};
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) await walk(path);
    else entries[relative(root, path).replaceAll('\\', '/')] = await readFile(path);
  }
}
for (const dir of ['src', 'tests', 'scripts', 'vendor', 'docs', 'examples', '.github']) await walk(join(root, dir));
for (const name of ['package.json', 'package-lock.json', 'plugin.json', 'style.css', 'tsconfig.json',
  'eslint.config.mjs', 'playwright.config.ts', 'README.md', 'RELEASING.md', 'CHANGELOG.md',
  '.gitignore', '.gitattributes', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
  entries[name] = await readFile(join(root, name));
}
const sourceName = `pdf-georeferencer-${version}-source.zip`;
await writeFile(resolve(root, '..', sourceName), zipSync(entries, { level: 9 }));
const lines = [];
for (const name of [`pdf-georeferencer-${version}.zip`, sourceName]) {
  lines.push(`${createHash('sha256').update(await readFile(resolve(root, '..', name))).digest('hex')}  ${name}`);
}
await writeFile(resolve(root, `../checksums-${version}.sha256`), lines.join('\n') + '\n');
console.log(`Packaged ${Object.keys(entries).length} source files; SHA-256 checksums written.`);
