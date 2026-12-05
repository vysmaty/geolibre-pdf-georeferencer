import { OPS, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist';
import type { GeoLibreAppAPI } from '../vendor/geolibre-api';
import { cs, en, type Labels } from './i18n';
import { geometry, openPdf, renderPdf } from './pdf';
import { exportGeoPdf, SignedPdfError } from './geopdf';
import type { MapDatumTransform } from './crs';
import { preview, persistImage, removePreview, PREVIEW_ID } from './preview';
import { geoTiff, pngBundle, rasterTransform } from './raster';
import { cogGrid, encodeCog } from './cog';
import { wasm as cogWasm } from 'cog-assets';
import { extractSnapPoints, nearestSnap } from './snap';
import { onePoint, parameters, parseNumber, toEN, twoPoints, type Notation, type Point, type Similarity } from './transform';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function input(value = ''): HTMLInputElement {
  const node = el('input'); node.type = 'text'; node.inputMode = 'decimal'; node.value = value; return node;
}
function select(options: [string, string][], value?: string): HTMLSelectElement {
  const node = el('select');
  for (const [key, text] of options) { const o = el('option', text); o.value = key; node.append(o); }
  if (value) node.value = value;
  return node;
}
let fieldId = 0;
function field(parent: HTMLElement, text: string, control: HTMLElement): HTMLLabelElement {
  const label = el('label', undefined, 'pg-field'), caption = el('span', text);
  caption.id = `pg-label-${++fieldId}`;
  control.setAttribute('aria-labelledby', caption.id);
  label.append(caption, control); parent.append(label); return label;
}

export class Workbench {
  private pdf?: PDFDocumentProxy;
  private page?: PDFPageProxy;
  private bytes?: Uint8Array;
  private canvas?: HTMLCanvasElement;
  private candidates: Point[] = [];
  private alive = true;
  private busy = false;
  private labels: Labels;
  private filename = '';
  private index = 0;
  private root = el('div', undefined, 'pg-workbench');
  private status = el('p', undefined, 'pg-status');
  private stage = el('div', undefined, 'pg-stage');
  private scroll = el('div', undefined, 'pg-scroll');
  private file = el('input');
  private pageSelect = select([]);
  private method = select([]);
  private notation = select([]);
  private mapDatum = select([]);
  private precisionNote = el('p', undefined, 'pg-note');
  private geoPdfNote = el('p', undefined, 'pg-note pg-geopdf-note');
  private signatureBox = el('div', undefined, 'pg-signature-box');
  private signatureDetected = false;
  private scale = input('500');
  private angle = input('0');
  private activePoint = select([['0', 'P1'], ['1', 'P2']]);
  private snap = el('input');
  private zoom = el('input');
  private opacity = el('input');
  private rasterFormat = select([['cog', 'COG — EPSG:3857 (.tif)'], ['tif', 'GeoTIFF — S-JTSK (.tif)'], ['png', 'PNG + georeference (.zip)']]);
  private coords = [0, 1].map(() => ({ u: input(), v: input(), first: input(), second: input() }));
  private actionButtons: HTMLButtonElement[] = [];
  constructor(private app: GeoLibreAppAPI, container: HTMLElement) {
    this.labels = app.getLocale?.().startsWith('cs') ? cs : en;
    container.append(this.root);
    this.render();
  }
  private message(text: string, error = false): void {
    if (!this.alive) return;
    this.status.textContent = text;
    this.status.dataset.error = String(error);
  }
  private async run(job: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true; this.lock(true); this.message(this.labels.loading);
    try { await job(); }
    catch (error) { this.message(error instanceof Error ? error.message : String(error), true); }
    finally { this.busy = false; if (this.alive) this.lock(false); }
  }
  private lock(locked: boolean): void {
    this.root.querySelectorAll('input,select,button').forEach(node => {
      (node as HTMLInputElement).disabled = locked;
    });
    if (!locked) {
      for (const button of this.actionButtons) button.disabled = !this.page;
      this.pageSelect.disabled = !this.pdf;
      this.updateMethod();
    }
    this.root.setAttribute('aria-busy', String(locked));
  }
  private render(): void {
    const t = this.labels;
    this.root.replaceChildren();
    const language = select([['cs', 'Čeština'], ['en', 'English']], t === cs ? 'cs' : 'en');
    field(this.root, t.language, language);
    language.onchange = () => { this.labels = language.value === 'cs' ? cs : en; this.render(); };
    this.root.append(el('p', t.intro, 'pg-intro'));
    this.file.type = 'file'; this.file.accept = '.pdf,application/pdf';
    field(this.root, t.file, this.file);
    this.file.onchange = () => { const file = this.file.files?.[0]; if (file) void this.run(() => this.load(file)); };
    field(this.root, t.page, this.pageSelect);
    this.pageSelect.onchange = () => void this.run(() => this.loadPage(Number(this.pageSelect.value)));
    const oldMethod = this.method.value || 'one', oldNotation = this.notation.value || 'survey';
    this.method = select([['one', t.one], ['two', t.two]], oldMethod);
    this.notation = select([['survey', t.survey], ['cad', t.cad]], oldNotation);
    field(this.root, t.method, this.method);
    field(this.root, t.notation, this.notation);
    this.root.append(el('p', t.crs, 'pg-help'));
    this.mapDatum = select([['czech', t.czechDatum], ['regional', t.regionalDatum]], this.mapDatum.value || 'czech');
    field(this.root, t.mapDatum, this.mapDatum);
    this.precisionNote.textContent = this.mapDatum.value === 'czech' ? t.precision : t.precisionRegional;
    this.mapDatum.onchange = () => {
      this.precisionNote.textContent = this.mapDatum.value === 'czech' ? t.precision : t.precisionRegional;
      this.geoPdfNote.hidden = this.mapDatum.value !== 'regional';
      removePreview(this.app); this.message(t.refreshPreview);
    };
    this.method.onchange = () => this.updateMethod();
    this.notation.onchange = () => {
      // Changing notation converts existing entries rather than reinterpreting them.
      for (const c of this.coords) {
        if (!c.first.value.trim() || !c.second.value.trim()) continue;
        try {
          const a = parseNumber(c.first.value), b = parseNumber(c.second.value);
          c.first.value = String(-b); c.second.value = String(-a);
        } catch { /* Preserve invalid entries for correction. */ }
      }
      this.render();
    };
    const pair = el('div', undefined, 'pg-pair');
    field(pair, t.scale, this.scale); field(pair, t.angle, this.angle); this.root.append(pair);
    this.root.append(el('p', t.angleHelp, 'pg-help pg-angle-help'));
    field(this.root, t.pick, this.activePoint);
    this.root.append(el('p', t.pickHelp, 'pg-help'));
    this.snap.type = 'checkbox'; field(this.root, t.snap, this.snap);
    this.root.append(el('p', t.snapHelp, 'pg-help'));
    this.zoom.type = 'range'; this.zoom.min = '100'; this.zoom.max = '600'; this.zoom.step = '25';
    if (!this.zoom.value || Number(this.zoom.value) < 100) this.zoom.value = '100';
    field(this.root, t.zoom, this.zoom);
    this.zoom.oninput = () => { this.stage.style.width = `${this.zoom.value}%`; };
    this.scroll.className = 'pg-scroll'; this.scroll.replaceChildren(this.stage); this.root.append(this.scroll);
    this.stage.style.width = `${this.zoom.value}%`;
    for (let i = 0; i < 2; i++) {
      const c = this.coords[i], group = el('fieldset'); group.dataset.point = String(i);
      group.append(el('legend', `P${i + 1}`));
      const coordinates = el('div', undefined, 'pg-pair');
      field(coordinates, this.notation.value === 'survey' ? t.firstSurvey : t.firstCad, c.first);
      field(coordinates, this.notation.value === 'survey' ? t.secondSurvey : t.secondCad, c.second);
      group.append(coordinates);
      const pageXY = el('div', undefined, 'pg-pair'); field(pageXY, t.u, c.u); field(pageXY, t.v, c.v);
      group.append(pageXY); this.root.append(group);
      c.u.oninput = c.v.oninput = () => this.markers();
    }
    this.root.append(el('p', t.noRms, 'pg-help pg-two-help'));
    this.opacity.type = 'range'; this.opacity.min = '10'; this.opacity.max = '100';
    if (!this.opacity.value || Number(this.opacity.value) < 10) this.opacity.value = '70';
    field(this.root, t.opacity, this.opacity);
    this.opacity.oninput = () => {
      const map = this.app.getMap?.();
      if (map?.getLayer(PREVIEW_ID)) map.setPaintProperty(PREVIEW_ID, 'raster-opacity', Number(this.opacity.value) / 100);
    };
    const show = el('button', t.preview, 'pg-primary'); show.type = 'button';
    show.onclick = () => void this.run(async () => {
      const transform = this.transform();
      preview(this.app, this.page!, this.canvas!, transform, this.filename, Number(this.opacity.value) / 100,
        this.mapDatum.value as MapDatumTransform);
      this.message(`${t.shown} 1:${parameters(transform).scale.toFixed(3)} / ${parameters(transform).angle.toFixed(4)}°`);
    });
    const keep = el('button', t.keep); keep.type = 'button';
    keep.onclick = () => void this.run(async () => {
      persistImage(this.app, this.page!, this.canvas!, this.transform(), `${this.filename} — ${t.page} ${this.index + 1}`,
        Number(this.opacity.value) / 100, this.mapDatum.value as MapDatumTransform);
      this.message(t.kept);
    });
    const save = el('button', t.export); save.type = 'button';
    const saveCopy = el('button', t.exportModifiedCopy); saveCopy.type = 'button';
    const doExport = async (modifiedCopy: boolean) => {
      const transform = this.transform();
      let data: Uint8Array;
      try {
        data = await exportGeoPdf(this.bytes!, this.index, geometry(this.page!), transform,
          { allowInvalidatedSignatures: modifiedCopy, mapDatumTransform: this.mapDatum.value as MapDatumTransform });
      } catch (error) {
        if (error instanceof SignedPdfError) {
          this.signatureDetected = true; this.signatureBox.hidden = false;
          throw new Error(t.signatureExportBlocked);
        }
        throw error;
      }
      if (!this.alive) return;
      const name = this.filename.replace(/\.pdf$/i, '') + (modifiedCopy ? '-georef-modified-copy.pdf' : '-georef.pdf');
      const result = await this.app.saveBinaryFile!(name, data, { description: 'GeoPDF', extensions: ['pdf'], mimeType: 'application/pdf' });
      this.message(result === null ? t.cancelled : modifiedCopy ? t.modifiedCopySaved : t.saved);
    };
    save.onclick = () => void this.run(() => doExport(false));
    saveCopy.onclick = () => void this.run(() => doExport(true));
    this.signatureBox.hidden = !this.signatureDetected;
    this.signatureBox.replaceChildren(el('p', t.signatureWarning, 'pg-note'), saveCopy);
    const remove = el('button', t.remove, 'pg-subtle'); remove.type = 'button';
    remove.onclick = () => { removePreview(this.app); this.message(t.removed); };
    this.geoPdfNote.textContent = t.geoPdfRegional;
    this.geoPdfNote.hidden = this.mapDatum.value !== 'regional';
    this.geoPdfNote.setAttribute('aria-live', 'polite');
    this.root.append(show, keep, el('p', t.keepHelp, 'pg-help'), remove, this.geoPdfNote, save, this.signatureBox);
    field(this.root, t.rasterFormat, this.rasterFormat);
    this.rasterFormat.options[0].textContent = t.cogFormat;
    this.rasterFormat.options[2].textContent = t.pngFormat;
    const raster = el('button', t.exportRaster); raster.type = 'button';
    raster.onclick = () => void this.run(async () => {
      const transform = this.transform(), canvas = this.canvas!;
      const view = this.page!.getViewport({ scale: 1 });
      const gt = rasterTransform(canvas.width, canvas.height, view.width, view.height, transform);
      const cog = this.rasterFormat.value === 'cog';
      const basename = `${this.filename.replace(/\.pdf$/i, '')}-p${this.index + 1}-EPSG${cog ? '3857-cog' : '5514'}`;
      const tiff = this.rasterFormat.value !== 'png';
      let data: Uint8Array;
      if (cog) {
        const image = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        const grid = cogGrid(image, view.width, view.height, transform, this.mapDatum.value as MapDatumTransform);
        data = await encodeCog(grid, Uint8Array.from(atob(cogWasm), c => c.charCodeAt(0)));
      } else if (tiff) {
        data = geoTiff(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width, canvas.height, gt, this.mapDatum.value as MapDatumTransform);
      } else {
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
          value => value ? resolve(value) : reject(new Error(t.pngFailed)), 'image/png'));
        data = pngBundle(new Uint8Array(await blob.arrayBuffer()), basename, gt, this.mapDatum.value as MapDatumTransform);
      }
      if (!this.alive) return;
      const result = await this.app.saveBinaryFile!(`${basename}.${tiff ? 'tif' : 'zip'}`, data,
        { description: cog ? 'COG' : tiff ? 'GeoTIFF' : t.pngFormat, extensions: [tiff ? 'tif' : 'zip'],
          mimeType: tiff ? 'image/tiff' : 'application/zip' });
      this.message(result === null ? t.cancelled : t.rasterSaved);
    });
    this.actionButtons = [show, keep, save, saveCopy, raster];
    this.root.append(raster, el('p', t.raster, 'pg-help'), this.precisionNote);
    this.status.setAttribute('role', 'status'); this.status.setAttribute('aria-live', 'polite');
    this.root.append(this.status); this.message(this.page ? (this.coords[0].u.value ? t.selected : t.loaded) : t.ready);
    this.lock(false); this.markers();
  }
  private updateMethod(): void {
    const two = this.method.value === 'two';
    this.scale.disabled = this.angle.disabled = two;
    this.scale.closest<HTMLElement>('.pg-pair')!.hidden = two;
    this.root.querySelector<HTMLElement>('.pg-angle-help')!.hidden = two;
    this.root.querySelector<HTMLElement>('[data-point="1"]')!.hidden = !two;
    this.root.querySelector<HTMLElement>('.pg-two-help')!.hidden = !two;
    this.activePoint.options[1].disabled = !two;
    if (!two) this.activePoint.value = '0';
    this.markers();
  }
  private async load(file: File): Promise<void> {
    // A rejected replacement must not leave the previous PDF exportable under
    // the newly selected filename. Clear the active draft before any fallible read.
    const previous = this.pdf;
    this.pdf = undefined; this.bytes = undefined; this.filename = '';
    this.clearPage(); this.pageSelect.replaceChildren();
    await previous?.loadingTask.destroy();
    if (file.size > 100 * 1024 * 1024) throw new Error(this.labels.tooBig);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await openPdf(bytes);
    if (!this.alive) { await doc.loadingTask.destroy(); return; }
    this.pdf = doc; this.bytes = bytes; this.filename = file.name;
    this.pageSelect.replaceChildren();
    for (let i = 0; i < doc.numPages; i++) {
      const o = el('option', `${i + 1} / ${doc.numPages}`); o.value = String(i); this.pageSelect.append(o);
    }
    await this.loadPage(0);
  }
  private async loadPage(index: number): Promise<void> {
    this.clearPage();
    const page = await this.pdf!.getPage(index + 1);
    const canvas = await renderPdf(page);
    if (!this.alive) return;
    this.page = page; this.canvas = canvas; this.index = index; this.pageSelect.value = String(index);
    this.stage.replaceChildren(canvas); this.stage.setAttribute('aria-label', 'PDF');
    for (const c of this.coords) { c.u.value = ''; c.v.value = ''; }
    this.candidates = [];
    let warning = '';
    try {
      const config = await this.pdf!.getOptionalContentConfig();
      const viewport = page.getViewport({ scale: 1 });
      this.candidates = extractSnapPoints(await page.getOperatorList(), OPS, geometry(page).pdfToDisplay,
        data => config.isVisible(data)).filter(([x, y]) => x >= 0 && y >= 0 && x <= viewport.width && y <= viewport.height);
    } catch (error) { warning = ` OSNAP: ${error instanceof Error ? error.message : String(error)}`; }
    if (!this.alive) return;
    canvas.onclick = event => {
      if (this.busy) return;
      const rect = canvas.getBoundingClientRect(), viewport = page.getViewport({ scale: 1 });
      let point: Point = [(event.clientX - rect.left) * viewport.width / rect.width,
        (event.clientY - rect.top) * viewport.height / rect.height];
      const snapped = this.snap.checked ? nearestSnap(point, this.candidates, 10 * viewport.width / rect.width) : null;
      if (snapped) point = snapped;
      const c = this.coords[Number(this.activePoint.value)];
      c.u.value = point[0].toFixed(6); c.v.value = point[1].toFixed(6);
      this.markers(); this.message(`${snapped ? this.labels.snapped : this.labels.selected}: P${Number(this.activePoint.value) + 1}`);
    };
    this.message(`${this.labels.loaded} (${this.candidates.length} OSNAP)${warning}`);
  }
  private clearPage(): void {
    this.signatureDetected = false; this.signatureBox.hidden = true;
    this.page = undefined; this.canvas = undefined; this.candidates = [];
    this.stage.replaceChildren();
    for (const c of this.coords) { c.u.value = ''; c.v.value = ''; }
    removePreview(this.app);
  }
  private markers(): void {
    this.stage.querySelectorAll('.pg-marker').forEach(n => n.remove());
    if (!this.page) return;
    const view = this.page.getViewport({ scale: 1 });
    for (let i = 0; i < (this.method.value === 'two' ? 2 : 1); i++) {
      const c = this.coords[i];
      try {
        const u = parseNumber(c.u.value), v = parseNumber(c.v.value);
        const marker = el('span', `P${i + 1}`, 'pg-marker');
        marker.style.left = `${u / view.width * 100}%`; marker.style.top = `${v / view.height * 100}%`;
        this.stage.append(marker);
      } catch { /* An empty position has no marker. */ }
    }
  }
  private transform(): Similarity {
    if (!this.page) throw new Error(this.labels.needPdf);
    const view = this.page.getViewport({ scale: 1 });
    const pairs = this.coords.slice(0, this.method.value === 'two' ? 2 : 1).map(c => {
      if (!c.u.value.trim() || !c.v.value.trim()) throw new Error(this.labels.needPoint);
      const p: Point = [parseNumber(c.u.value), parseNumber(c.v.value)];
      if (p[0] < 0 || p[1] < 0 || p[0] > view.width || p[1] > view.height) throw new Error(this.labels.outside);
      return { p, en: toEN(parseNumber(c.first.value), parseNumber(c.second.value), this.notation.value as Notation) };
    });
    return pairs.length === 2 ? twoPoints(pairs[0].p, pairs[1].p, pairs[0].en, pairs[1].en) :
      onePoint(pairs[0].p, pairs[0].en, parseNumber(this.scale.value), parseNumber(this.angle.value));
  }
  dispose(): void {
    this.alive = false;
    void this.pdf?.loadingTask.destroy(); this.pdf = undefined; this.bytes = undefined;
    this.root.remove();
  }
}
