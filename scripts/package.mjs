import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { zipSync } from 'fflate';
const root = resolve(import.meta.dirname, '..');
const entries = {};
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) await walk(path);
    else if (item.name !== 'build-meta.json') entries[relative(resolve(root, 'dist'), path).replaceAll('\\', '/')] = await readFile(path);
  }
}
await walk(resolve(root, 'dist'));
const manifest = JSON.parse(await readFile(resolve(root, 'plugin.json'), 'utf8'));
const dest = resolve(root, `../pdf-georeferencer-${manifest.version}.zip`);
await writeFile(dest, zipSync(entries, { level: 9 }));
console.log(dest);
