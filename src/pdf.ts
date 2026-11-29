import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
import { resources, worker } from 'pdf-assets';
import type { Point } from './transform';

class LocalBinaryData {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const encoded = resources[`${kind}/${filename}`];
    if (!encoded) throw new Error(`Missing local PDF resource: ${filename}`);
    return Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  }
}

let workerUrl: string | undefined;
let workerPort: Worker | undefined;
export function startPdfWorker(): void {
  if (workerPort) return;
  workerUrl = URL.createObjectURL(new Blob([worker], { type: 'text/javascript' }));
  workerPort = new Worker(workerUrl, { type: 'module' });
  GlobalWorkerOptions.workerPort = workerPort;
}
export function stopPdfWorker(): void {
  GlobalWorkerOptions.workerPort = null;
  workerPort?.terminate();
  workerPort = undefined;
  if (workerUrl) URL.revokeObjectURL(workerUrl);
  workerUrl = undefined;
}
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  startPdfWorker();
  const task = getDocument({ data: bytes.slice(), useWorkerFetch: false,
    BinaryDataFactory: LocalBinaryData, useSystemFonts: false, stopAtErrors: true });
  try { return await task.promise; }
  catch (error) { await task.destroy(); throw error; }
}
export async function renderPdf(page: PDFPageProxy, maxSide = 2600): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const view = page.getViewport({ scale: Math.min(3, maxSide / Math.max(base.width, base.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(view.width); canvas.height = Math.ceil(view.height);
  await page.render({ canvas, viewport: view }).promise;
  return canvas;
}
export function geometry(page: PDFPageProxy) {
  const view = page.getViewport({ scale: 1 });
  return { box: page.view as [number, number, number, number],
    pdfToDisplay: (x: number, y: number) => view.convertToViewportPoint(x, y) as Point };
}
