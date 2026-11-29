import type { GeoLibreAppAPI } from '../vendor/geolibre-api';
import type { PDFPageProxy } from 'pdfjs-dist';
import { fromWgs84, toWgs84, type MapDatumTransform } from './crs';
import { apply, inverse, type Point, type Similarity } from './transform';
import { isAffineInMercator, planMercatorWarp, warpToMercator, warpCorners } from '../vendor/mercator-warp';

export const PREVIEW_ID = 'pdf-georeferencer-preview';
export function removePreview(app: GeoLibreAppAPI): void {
  app.unregisterExternalNativeLayer?.(PREVIEW_ID);
  const map = app.getMap?.();
  if (map?.getLayer(PREVIEW_ID)) map.removeLayer(PREVIEW_ID);
  if (map?.getSource(PREVIEW_ID)) map.removeSource(PREVIEW_ID);
}

function readyMap(app: GeoLibreAppAPI, requireStyle = true) {
  const map = app.getMap?.();
  if (!map || (requireStyle && !map.isStyleLoaded())) throw new Error('Wait for the MapLibre map to load.');
  const crs = app.getMapCrs?.();
  if (crs && crs.code !== 'EPSG:3857') throw new Error('Use the standard Web Mercator MapLibre map for this preview.');
  return map;
}

function mapImage(page: PDFPageProxy, canvas: HTMLCanvasElement, t: Similarity, datumTransform: MapDatumTransform) {
  const view = page.getViewport({ scale: 1 });
  const { width, height } = canvas;
  const toLngLat = (px: number, py: number) => toWgs84(apply(t, [px * view.width / width, py * view.height / height]), datumTransform);
  let coordinates: [Point, Point, Point, Point] = [toLngLat(0, 0), toLngLat(width, 0), toLngLat(width, height), toLngLat(0, height)];
  let output = canvas;
  if (!isAffineInMercator(width, height, toLngLat, 0.5)) {
    const plan = planMercatorWarp(width, height, toLngLat, 2600);
    const context = canvas.getContext('2d')!;
    const rgba = warpToMercator(context.getImageData(0, 0, width, height), plan, (lng, lat) => {
      const point = inverse(t, fromWgs84([lng, lat], datumTransform));
      return [point[0] * width / view.width, point[1] * height / view.height];
    });
    output = document.createElement('canvas');
    output.width = rgba.width; output.height = rgba.height;
    output.getContext('2d')!.putImageData(new ImageData(rgba.data, rgba.width, rgba.height), 0, 0);
    coordinates = warpCorners(plan);
  }
  return { type: 'image' as const, url: output.toDataURL('image/png'), coordinates };
}

export function preview(app: GeoLibreAppAPI, page: PDFPageProxy, canvas: HTMLCanvasElement,
  t: Similarity, name: string, opacity: number, datumTransform: MapDatumTransform = 'czech'): void {
  const map = readyMap(app);
  const source = mapImage(page, canvas, t, datumTransform);
  removePreview(app);
  try {
    map.addSource(PREVIEW_ID, source);
    map.addLayer({ id: PREVIEW_ID, type: 'raster', source: PREVIEW_ID,
      paint: { 'raster-opacity': opacity, 'raster-fade-duration': 0 } });
    app.registerExternalNativeLayer!({ id: PREVIEW_ID, name, type: 'image', nativeLayerIds: [PREVIEW_ID],
      sourceId: PREVIEW_ID, sourceIds: [PREVIEW_ID], source, opacity,
      metadata: { sourceKind: 'pdf-georeferencer', sessionOnly: true, mapDatumTransform: datumTransform,
        note: 'Raster preview; original vectors are preserved in PDF export.' } });
  } catch (error) { removePreview(app); throw error; }
  const xs = source.coordinates.map(p => p[0]), ys = source.coordinates.map(p => p[1]);
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, maxZoom: 20, duration: 0 });
}

export function persistImage(app: GeoLibreAppAPI, page: PDFPageProxy, canvas: HTMLCanvasElement,
  t: Similarity, name: string, opacity: number, datumTransform: MapDatumTransform = 'czech'): string {
  // The host reconciles this store record after style loading; unlike preview,
  // this path does not directly add native map sources/layers.
  const map = readyMap(app, false);
  const source = mapImage(page, canvas, t, datumTransform);
  const id = `pdf-georeferencer-${crypto.randomUUID()}`;
  const previewOpacity = map.getLayer(PREVIEW_ID) ? map.getPaintProperty(PREVIEW_ID, 'raster-opacity') : undefined;
  try {
    // Empty native ids select GeoLibre's built-in image renderer on load and
    // style reload. No plugin-owned MapLibre layer or restore hook is needed.
    app.registerExternalNativeLayer!({ id, name, type: 'image', nativeLayerIds: [], source,
      opacity: typeof previewOpacity === 'number' ? previewOpacity : opacity,
      metadata: { sourceKind: 'pdf-georeferencer', mapDatumTransform: datumTransform } });
  } catch (error) { app.unregisterExternalNativeLayer?.(id); throw error; }
  removePreview(app);
  return id;
}
