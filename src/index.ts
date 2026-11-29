import type { GeoLibreAppAPI, GeoLibrePlugin } from '../vendor/geolibre-api';
import { Workbench } from './workbench';
import { removePreview } from './preview';
import { stopPdfWorker } from './pdf';
const ID = 'pdf-georeferencer';
let disposePanel: (() => void) | undefined;
let disposeMenu: (() => void) | undefined;
let workbench: Workbench | undefined;
function verifyHost(app: GeoLibreAppAPI): void {
  for (const key of ['getMap', 'registerRightPanel', 'openRightPanel', 'registerMenuContribution',
    'registerExternalNativeLayer', 'unregisterExternalNativeLayer', 'saveBinaryFile'] as const) {
    if (typeof app[key] !== 'function') throw new Error(`PDF Georeferencer needs GeoLibre 3.9.0 API: ${key}.`);
  }
  if (!app.getMap!()) throw new Error('PDF Georeferencer requires the MapLibre renderer.');
}
export const plugin: GeoLibrePlugin = {
  id: ID, name: 'PDF Georeferencer', version: '0.3.0', engines: ['maplibre'],
  activate(app) {
    verifyHost(app);
    disposePanel = app.registerRightPanel!({ id: ID, title: 'PDF Georeferencer', dock: 'replace-style',
      defaultWidth: 440, deactivatePluginOnClose: true,
      render(container) {
        workbench?.dispose(); workbench = new Workbench(app, container);
        return () => { workbench?.dispose(); workbench = undefined; };
      } });
    disposeMenu = app.registerMenuContribution!({ id: ID, menu: 'addData',
      items: [{ id: 'open', label: 'PDF Georeferencer', onSelect: () => app.openRightPanel!(ID) }] });
    app.openRightPanel!(ID);
  },
  deactivate(app) {
    disposeMenu?.(); disposePanel?.(); disposeMenu = disposePanel = undefined;
    workbench?.dispose(); workbench = undefined;
    removePreview(app); stopPdfWorker();
  },
};
export default plugin;
