# Technická analýza GeoLibre a návrh pluginu

Analýza provedena 24. 11. 2026. Vychází z konkrétních zdrojů, nikoli z tvrzení předchozí konverzace.

**Aktualizace 0.4.0:** následující rozbor je historická analýza MVP. Aktuální plugin podporuje u nativních exportů pouze EPSG:5514, oba vstupní zápisy zůstávají. Opravu GeoLibre PR 3763 a aktuální testy proti 3.12.0 popisuje [GEOLIBRE-3763.md](GEOLIBRE-3763.md).

**Aktualizace 0.1.1:** následující rozbor popisuje původní MVP 0.1.0. Po nahlášení souhlasného posunu byl výchozí mapový převod pro Česko změněn z EPSG:15965 na EPSG:5239; regionální převod zůstal výslovnou volbou. Aktuální rozhodnutí, testy a omezení: [OPRAVA-POSUNU.md](OPRAVA-POSUNU.md). Nativní geometrie a metadata S-JTSK se touto změnou nemění.

**Aktualizace 0.1.2:** prázdná podpisová pole již nejsou považována za podpis; vyplněné podpisové záznamy vyžadují samostatný export označené upravené kopie, kterou původní podpis neověřuje. Viz [PODPISY-A-EXPORT.md](PODPISY-A-EXPORT.md). Původní obecné odmítnutí všech podpisových polí popsané v MVP je tímto nahrazeno.

## Ověřené verze a závěr

- `opengeos/GeoLibre`, větev main, commit **79cc463af70049184fb8b686a673dfc9814aba96**, `package.json` verze **3.9.0**. Nejde automaticky o tvrzení, že stejnou verzi mají všechny distribuované instalátory.
- `opengeos/geolibre-plugins`, commit **f6e704d6dc650155a555d72cb8eb54efde11c7a8**, **29** záznamů v `registry/*.json`.
- V tomto registru není plugin pro náš konkrétní postup PDF → jeden bod + měřítko + orientace + zachování původního PDF. Výsledek není důkazem neexistence libovolného soukromého nebo neindexovaného pluginu.
- Externí lokální plugin je realizovatelný bez forku hostitelské aplikace. Implementace 0.1.0 používá výhradně doložené metody hostitelského API a běžné MapLibre API. Instalační ZIP prošel skutečným rozbalovačem ze zdrojů i instalací ve veřejné webové aplikaci.

Zdroje: [GeoLibre, připnutý strom](https://github.com/opengeos/GeoLibre/tree/79cc463af70049184fb8b686a673dfc9814aba96), [registr, připnutý strom](https://github.com/opengeos/geolibre-plugins/tree/f6e704d6dc650155a555d72cb8eb54efde11c7a8/registry).

## Co opravdu umí host

| Oblast | Zjištění ve zdroji | Důsledek |
|---|---|---|
| Raster Georeferencer | Vstup `image/*`; afinní fit minimálně ze 3 GCP; export přes GDAL do GeoTIFF/COG. Polynom/TPS mají další požadavky na počet bodů. | Neřeší přímo libovolné PDF ani umístění jedním bodem s fyzickým měřítkem. |
| GeoPDF import | Interní `openGeoPdf`, čtení `/VP` + `/Measure /GEO`, LPTS/GPTS a GCS, PDF.js render, výběr stránky/OCG. Běžné PDF bez georeference je odmítnuto. | Importovat lze již georeferencovaný dokument; zobrazení je rastrové. |
| GeoPDF export | Interní `geopdf.ts` a tiskový export umí georeferenci mapového rámu. | Nebyla nalezena veřejná metoda pluginu pro doplnění georeference uživatelova existujícího PDF. |
| Prostor mapy | `getMap()` vrací MapLibre mapu, u jiného enginu může vrátit null. | Plugin deklaruje jen `maplibre`, kontroluje schopnosti hosta i mapové CRS. |
| Původní PDF | Přidání obrázku jako mapové vrstvy neuchovává jeho vektorovou reprezentaci. | Náhled a export mají samostatné datové cesty. Export pracuje s původními bajty. |

Konkrétní zdroje: [GeoreferencerDialog.tsx](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/components/layout/GeoreferencerDialog.tsx), [georeference.ts](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/georeference.ts), [GeoPDF render](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/geopdf/render.ts), [GeoPDF CRS](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/geopdf/crs.ts), [GeoPDF export helper](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/geopdf.ts).

## Skutečné Plugin API a lokální instalace

Rozhodující je `packages/plugins/src/types.ts` a implementace `apps/geolibre-desktop/src/lib/app-api.ts`. Dokumentace byla ověřena pomocí Context7 a následně proti těmto zdrojům.

| Použitá část | Skutečný kontrakt |
|---|---|
| Export modulu | `GeoLibrePlugin` s id/name/version, activate(app), deactivate(app); default nebo named `plugin`. |
| Panel | `registerRightPanel({id,title,dock,defaultWidth,render})`, návratový disposer; DOM, nikoli sdílený React. `openRightPanel(id)`. |
| Menu | `registerMenuContribution({id,menu:'addData',items})`, návratový disposer. |
| Mapa | `getMap()`, `getMapCrs()`; zdroj `image` + vrstva `raster` se přidávají běžnými metodami MapLibre. V API není použitá vymyšlená metoda `addImageLayer`. |
| Evidence vrstvy | `registerExternalNativeLayer` s nativeLayerIds/source/sourceId/type:'image'; `unregisterExternalNativeLayer` odstraňuje záznam vrstvy. |
| Uložení | `saveBinaryFile(filename, Uint8Array, options) → Promise<string|null>`. Null znamená zrušení. MIME a přípony lze zadat v options. |
| Jazyk | `getLocale()` pro počáteční volbu, explicitní přepínač čeština/angličtina v panelu. |
| Proj4 | Existuje `getProj4()`, ale jeho registr je sdílený. Plugin používá vlastní bundlovanou kopii a nemění žádné EPSG definice hosta. |
| Lokální assets | `resolvePluginAssetUrl` u desktopových souborových pluginů může vrátit null. Webový ZIP perzistuje jen entry a style; `readPluginAsset` pro další assets ve webovém ZIP není k dispozici. |

Poslední bod určuje balení: PDF worker, CMaps, standardní fonty i WASM dekodéry jsou vloženy do jednoho samostatného ES modulu. Worker dostane lokální Blob URL, binární zdroje dodává lokální factory. Není potřeba CDN ani předpoklad funkční relativní cesty k `pdf.worker.mjs`. Balíček je přibližně 5,82 MiB před ZIP kompresí; ověřený loader povoluje entry do 50 MiB.

Desktop umí ZIP i další lokální adresáře; web umí ZIP s uložením do IndexedDB. HTTP(S) manifest je další možnost, kterou tato verze nepotřebuje. Žádný externí plugin nesmí nastavit `activeByDefault`; entry musí být bundlovaný ES modul bez nevyřešených relativních importů. API jsou často volitelná, proto `activate` explicitně ověřuje všechny potřebné schopnosti a nepředstírá aktivaci na nekompatibilním hostu. `minGeoLibreVersion` v manifestu je informativní pro tuto distribuci; lokální kompatibilitu zajišťuje také kontrola funkcí za běhu, nikoli spoléhání na semver filtr marketplace.

Zdroje: [skutečné typy API](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/packages/plugins/src/types.ts), [implementace app-api](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/app-api.ts), [external-plugins.ts](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/external-plugins.ts), [ZIP loader](https://github.com/opengeos/GeoLibre/blob/79cc463af70049184fb8b686a673dfc9814aba96/apps/geolibre-desktop/src/lib/plugin-archive-unpack.ts), [oficiální sample](https://github.com/opengeos/geolibre-plugins/tree/f6e704d6dc650155a555d72cb8eb54efde11c7a8/examples/sample).

## Geometrie a geodetická rozhodnutí

Transformace se počítá v metrickém prostoru S-JTSK E/N, nikdy afinně v zeměpisné délce/šířce. Jeden bod dodá posun, měřítko počet metrů na fyzický PDF bod a orientace zbývající rotaci. Dva body určují podobnostní transformaci bez smyku. Zápis souřadnic a výstupní CRS jsou dvě odlišné volby.

EPSG:5513 má oficiálně osy **southing X, westing Y**, EPSG:5514 **easting, northing**. CAD zápis je zde definován jednoznačně E=−Y a N=−X; nepředpokládá se, že každý CAD soubor na světě používá tuto konvenci. Osy byly ověřeny také nezávisle přes PROJ/pyproj. Viz [PROJ EPSG databáze](https://github.com/OSGeo/PROJ/blob/master/data/sql/projected_crs.sql), [přehled 5513](https://epsg.io/5513), [přehled 5514](https://epsg.io/5514).

`getViewport({scale:1})` PDF.js zahrnuje `/UserUnit`, CropBox a Rotate; to je zásadní pro fyzické měřítko. Při renderování se používá omezené rozlišení, ale referenční body se ukládají ve fyzických bodech, nikoli v pixelech zmenšeného canvasu.

Pro mapu je explicitní přibližná EPSG operace 15965: `towgs84=589,76,480,0,0,0,0`. Pro `/GPTS` se tato změna data **nepoužívá**: souřadnice musejí být na datu uvedeném v `/GCS`. Přidání WGS84 GPTS k S-JTSK GCS by vytvořilo systematický posun. Konverzi do WGS84 jsme porovnali s nezávislým PROJ a výstupní S-JTSK georeferenci načetli GDALem.

## Zachování vektorů a zjištěná kompatibilita

Původní dokument načítá pdf-lib. Export neupravuje `/Contents` obyčejné stránky ani zdrojové streamy; přidává GEO viewport a přepisuje jen předchozí geospatial viewporty vybrané stránky. Ostatní stránky zůstávají v dokumentu. Výstup je nová kopie; nejde o inkrementální podpis zachovávající změnu.

Při ověření GDAL 3.13.3 jsme zjistili chybnou interpretaci georeference nečtvercové stránky s interním Rotate=90. Proto se statická otočená stránka normalizuje dvěma obalovými vektorovými streamy `q … cm` / `Q`, transformují se page boxy a nastaví Rotate=0. Původní content/resource streamy zůstávají zachovány. Identické vykreslení před/po potvrdil Poppler. Interaktivní otočené dokumenty se odmítají, protože by bylo nutné správně transformovat také anotace a cíle odkazů.

Alternativou by byl nativní GDAL update: jeho dokumentace skutečně podporuje změnu geotransformace a projekce existujícího PDF inkrementálním zápisem. Pro tento plugin nebyl zvolen, protože veřejné API hosta neposkytuje tuto operaci a dostupnost PDF driveru v konkrétním WASM sestavení nelze předpokládat. Nativní GDAL zůstal nezávislým ověřovacím nástrojem. [GDAL PDF driver, update existing files](https://gdal.org/en/stable/drivers/raster/pdf.html#update-of-existing-files).

## Existující alternativy

| Řešení | Doložené využití a hranice |
|---|---|
| GeoLibre Raster Georeferencer | Již v hostu, vhodný pro rastrové GCP postupy. Není tímto jednobodovým vektorovým PDF workflow. |
| Layout Composer, registr verze 1.11.0 | Marketplace popisuje PDF/vector PDF/GeoPDF export mapových kompozic. Z registru nelze odvodit API pro georeferenci původního dodaného PDF. [Záznam](https://github.com/opengeos/geolibre-plugins/blob/f6e704d6dc650155a555d72cb8eb54efde11c7a8/registry/layout-composer.json). |
| GeoKantar | Výrobce uvádí jeden bod + měřítko, 2+ bodový Helmert a snap; export podkladu jako obrázek s world file. Podpora přesně požadovaného S-JTSK workflow nebyla samostatně otestována. [Výrobce](https://geokantar.com/pdf-georeferencing). |
| QGIS | Doložený georeferencer rastrů i vektorů, export rastrů a vektorových datasetů. Nejde o přímé uchování původní PDF struktury tímto pluginovým postupem. [Manuál 3.44](https://docs.qgis.org/3.44/en/docs/user_manual/managing_data_source/georeferencer.html). |
| TerraGo GeoPDF Composer | Komerční nástroj pro tvorbu GeoPDF v ekosystému Acrobatu. Funkčně relevantní alternativa; nebyla provedena licenční ani funkční zkouška S-JTSK. [Výrobce](https://terragotech.com/geopdf/composer/). |
| GDAL update | Technicky nejbližší bezobslužná alternativa k doplnění metadat existujícího PDF, s nutností vhodného lokálního sestavení. |

## Výsledek implementace a další práce

MVP a první navazující funkce jsou v jednom malém pluginu: PDF/page → bod + měřítko/otočení nebo dva body → S-JTSK náhled → vektorový geospatial PDF export; navíc omezený OSNAP. Náročnější části se neopírají o interní importy aplikace. Převzaté MIT části GeoLibre jsou uchovány jako konkrétní source snapshot; nezměněný GeoPDF reader a ZIP parser se používají také v testech.

Další iteraci má řídit skutečný situační výkres: ověřit tiskové měřítko, vrstvové/annotation varianty exportované konkrétním CADem, výkon velkého A0 a shodu s kontrolními body. Až potom má smysl rozšířit snap na průsečíky, přidat ukládání georeferenčního projektu, ořez/OCG UI, jemnou transformační mřížku a případné marketplace zveřejnění. Desktopový instalační test a akceptace skutečného výkresu zůstávají výslovně neprovedené, nikoli domněle splněné.
