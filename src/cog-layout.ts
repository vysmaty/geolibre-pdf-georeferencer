/** Repack CogBuilder's classic TIFF as a COG: directories before payloads,
 * overview directories largest first, compressed tiles smallest level first.
 * Payloads are copied verbatim. No GDAL structural hints claim block leaders
 * or trailers that this layout does not write. Only accepts our tiled output.
 */
export function cogLayout(bytes: Uint8Array): Uint8Array {
  type Entry = { tag: number; type: number; length: number; data: Uint8Array; offset: number };
  const source = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = source.getUint16(0, true) === 0x4949;
  if (source.getUint16(2, little) !== 42) throw new Error('Expected classic TIFF from CogBuilder.');
  const sizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
  const images: { entries: Entry[]; tiles: number[]; lengths: number[]; width: number; height: number; offset: number }[] = [];
  const visited = new Set<number>();
  for (let offset = source.getUint32(4, little); offset !== 0;) {
    if (visited.has(offset)) throw new Error('Circular TIFF directory.');
    visited.add(offset);
    const count = source.getUint16(offset, little), entries: Entry[] = [];
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12, tag = source.getUint16(at, little), type = source.getUint16(at + 2, little);
      const length = source.getUint32(at + 4, little), size = sizes[type] * length;
      if (!size) throw new Error('Unsupported TIFF field.');
      const start = size <= 4 ? at + 8 : source.getUint32(at + 8, little);
      const data = bytes.slice(start, start + size);
      if (data.length !== size) throw new Error('Truncated TIFF field.');
      // Float32 RGB is valid TIFF; CogBuilder otherwise labels it greyscale.
      if (tag === 262) new DataView(data.buffer).setUint16(0, 2, little);
      entries.push({ tag, type, length, data, offset: 0 });
    }
    const field = (tag: number) => {
      const e = entries.find(entry => entry.tag === tag);
      if (!e || (e.type !== 3 && e.type !== 4)) throw new Error(`Missing TIFF field ${tag}.`);
      const view = new DataView(e.data.buffer);
      return Array.from({ length: e.length }, (_, i) => e.type === 3 ? view.getUint16(i * 2, little) : view.getUint32(i * 4, little));
    };
    const tiles = field(324), lengths = field(325);
    if (tiles.length !== lengths.length) throw new Error('Invalid TIFF tiles.');
    images.push({ entries, tiles, lengths, width: field(256)[0], height: field(257)[0], offset: 0 });
    offset = source.getUint32(offset + 2 + count * 12, little);
  }
  images.sort((a, b) => b.width * b.height - a.width * a.height);
  const align = (n: number) => Math.ceil(n / 8) * 8;
  let position = 8;
  for (const image of images) {
    image.offset = position;
    position = align(position + 2 + image.entries.length * 12 + 4);
  }
  for (const image of images) for (const entry of image.entries) {
    if (entry.data.length <= 4) continue;
    entry.offset = position; position = align(position + entry.data.length);
  }
  const payloads = [];
  for (const image of [...images].reverse()) {
    const offsets = image.entries.find(e => e.tag === 324)!;
    if (offsets.type !== 4) throw new Error('Expected classic TIFF tile offsets.');
    const view = new DataView(offsets.data.buffer);
    for (let i = 0; i < image.tiles.length; i++) {
      if (image.tiles[i] + image.lengths[i] > bytes.length) throw new Error('Truncated TIFF tile.');
      view.setUint32(i * 4, position, little);
      payloads.push({ source: image.tiles[i], target: position, length: image.lengths[i] });
      position += image.lengths[i];
    }
  }
  const output = new Uint8Array(position), target = new DataView(output.buffer);
  output.set(bytes.subarray(0, 8)); target.setUint32(4, images[0].offset, little);
  images.forEach((image, index) => {
    target.setUint16(image.offset, image.entries.length, little);
    image.entries.forEach((entry, i) => {
      const at = image.offset + 2 + i * 12;
      target.setUint16(at, entry.tag, little); target.setUint16(at + 2, entry.type, little);
      target.setUint32(at + 4, entry.length, little);
      if (entry.data.length <= 4) output.set(entry.data, at + 8);
      else { target.setUint32(at + 8, entry.offset, little); output.set(entry.data, entry.offset); }
    });
    target.setUint32(image.offset + 2 + image.entries.length * 12, images[index + 1]?.offset ?? 0, little);
  });
  for (const tile of payloads) output.set(bytes.subarray(tile.source, tile.source + tile.length), tile.target);
  return output;
}
