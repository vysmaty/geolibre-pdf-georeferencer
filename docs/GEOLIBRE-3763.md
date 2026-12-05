# GeoLibre PR 3763 a plugin 0.4.0

Ověřeno 5. 12. 2026. [PR 3763](https://github.com/opengeos/GeoLibre/pull/3763) byl sloučen 30. 11. 2026 jako `9b651b58d1286465fcc42ee7e727b22de80b7114`. Kontrola používá nezměněné zdroje vydaného GeoLibre `v3.12.0`; jeho GeoPDF CRS převodník je totožný s opravenou verzí z PR.

## Co oprava mění

GeoLibre používá pro EPSG:5514 sedm parametrů EPSG:5239, které plugin již používá pro český náhled i export. Přidává je také do WKT bez vlastního TOWGS84. Výpočetní řetězec pluginu proto nepotřebuje další posun a jeho TOWGS84 se zachovává.

Importér nadále upřednostňuje definici podle EPSG před WKT. PR tedy nezavádí obecné respektování převodu vybraného autorem souboru:

| GeoPDF export | Zpětný import v GeoLibre 3.12.0 |
|---|---|
| EPSG:5514, český převod EPSG:5239 | Shoda s náhledem pluginu. Historický patch není pro tento postup nutný. |
| EPSG:5514, regionální převod EPSG:15965 | Importér použije český převod místo vloženého regionálního. V testovacím pražském bodě se umístění liší asi o 9,69 m. |

Pro zachování vybraného regionálního umístění v GeoLibre použijte **Přidat trvalou vrstvu** nebo **COG pro GeoLibre**. Plugin tuto informaci ukazuje jen při zvoleném regionálním převodu, před tlačítkem exportu GeoPDF. Výstupní EPSG ani skutečné parametry exportu se kvůli omezení importéru nepřepisují.

## Odstranění EPSG:5513

Na žádost uživatele již plugin 0.4.0 EPSG:5513 nenabízí ani nevytváří. Není nahrazeno pouze skrytím volby: exportní funkce nemají parametr pro přepínání CRS a větev se záměnou os byla odstraněna. GeoPDF, běžný GeoTIFF a PNG ZIP používají EPSG:5514; COG zůstává v EPSG:3857.

Geodetický zápis **kladné X na jih / Y na západ** je způsob zadání bodu, který zůstává podporovaný. Převádí se na **E = −Y, N = −X** stejně jako dosud. Odstranění výstupního CRS tuto možnost neruší. Vstupní PDF, dříve uložené projekty ani staré veřejné archivy se nemění.

## Nezávislost ověření

`tests/upstream-compatibility.test.ts` používá skutečný EPSG resolver, tabulku datumových převodů, GeoPDF parser a CRS převodník z GeoLibre 3.12.0. Zdroje jsou v `vendor/host/upstream-*.ts`; jejich původ a SHA-256 jsou v `vendor/SOURCES.json`. Alias `@geolibre/core` v testovacím sestavení ukazuje na nezměněný převzatý `datum-shift.ts`, ne na ruční náhradu algoritmu. Tabulka EPSG je stejná knihovna `geotiff-geokeys-to-proj4` 2026.11.15 jako v GeoLibre.

Test zahrnuje jeden i dva body, otočení 17°, CropBox s nenulovým počátkem a UserUnit=2. Kontroluje rodné souřadnice GPTS, WGS84 umístění i zachování regionálního WKT při přednosti EPSG. Tolerance 0,01 m na syntetickém výpočtu není tvrzením o geodetické přesnosti; deklarovaná přesnost českého převodu zůstává 1 m.

Původní patch `geolibre-geopdf-towgs84.patch` je historický návrh pro commit GeoLibre `79cc463…`. Nejde o patch přijatý v PR 3763 a nemá se bez přenesení změn aplikovat na GeoLibre 3.12.0. Zůstává pouze jako podklad k přednosti vložené transformace a doprovodným historickým testům.

Zdroje: [převodník GeoPDF](https://github.com/opengeos/GeoLibre/blob/v3.12.0/apps/geolibre-desktop/src/lib/geopdf/crs.ts), [tabulka převodů](https://github.com/opengeos/GeoLibre/blob/v3.12.0/packages/core/src/datum-shift.ts), [EPSG resolver](https://github.com/opengeos/GeoLibre/blob/v3.12.0/packages/map/src/epsg-proj4.ts).
