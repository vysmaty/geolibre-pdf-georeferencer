# WKT a převod do WGS84

Aktualizace 0.4.0: nativní exporty používají výhradně EPSG:5514. GeoLibre po PR 3763 používá stejné české parametry jako plugin; jeho aktuální omezení a ověření proti 3.12.0 popisuje [kompatibilita](GEOLIBRE-3763.md). Níže uvedený patch a jeho nasazovací příklad jsou historický podklad pro starý zdroj 3.9.0, ne návod k opravě aktuálního GeoLibre.

GeoPDF již ve verzi 0.2.0 obsahovalo WKT v `/VP /Measure /GCS /WKT`, ale bez `TOWGS84`. Verze 0.2.1 přidává preferovaný převod pod `DATUM` podle volby **Převod S-JTSK do WGS84 (mapa a export)**. Výchozí český režim odpovídá EPSG:5239:

```text
TOWGS84[572.213,85.334,461.94,4.9732,1.529,5.2484,3.5378]
```

EPSG:5239 používá metodu coordinate-frame a záporné rotace. WKT1 TOWGS84 / PROJ towgs84 používá position-vector, proto se znaménka všech tří rotací obracejí. Posuny a změna měřítka se nepřevracejí. Parametry náhledu i exportu pocházejí ze společné konstanty. Regionální režim odpovídající EPSG:15965 používá `589,76,480,0,0,0,0`.

Kód CRS v PDF zůstává **5514**, stejně jako závěrečné `AUTHORITY` ve WKT. EPSG:5239 není kód CRS a nikde jej nenahrazuje. Původní souřadnice S-JTSK, číselné hodnoty GPTS na datu S-JTSK a obsahové proudy PDF se tímto doplněním nemění. TOWGS84 neurčuje územní rozsah a neukládá úplný popis operace EPSG; český režim volte pro Česko. Nenahrazuje přesný mřížkový převod ČÚZK.

PNG ZIP obsahuje stejné WKT v PRJ a AUX.XML. GeoTIFF neměl WKT řetězec, proto dostává odpovídající standardní `GeogTOWGS84GeoKey` 2062 se sedmi hodnotami DOUBLE; projektovaný CRS GeoKey zůstává 5514. GeoTIFF.js má jméno tohoto klíče v tabulce, ale jeho automatický writer vynechává typ hodnoty. Export proto dodává přímo standardní GeoKeyDirectory a GeoDoubleParams, jejichž obsah test znovu čte.

## Čtení v GeoLibre

Nativní importér GeoLibre 3.12.0 stále upřednostňuje EPSG definici. Pro EPSG:5514 tato definice po PR 3763 používá český převod EPSG:5239, takže pro výchozí český režim není patch potřeba. Regionální převod z vloženého WKT se však při úspěšném EPSG lookupu nadále nepoužije. Samotná instalace nového PDF pluginu jej nepřepíše. V [přiloženém patchi](geolibre-geopdf-towgs84.patch) pro zdroj GeoLibre `79cc463af70049184fb8b686a673dfc9814aba96` má platné WKT s explicitním TOWGS84 přednost. Obyčejné WKT bez převodu zachovává dosavadní přednost EPSG; neplatné WKT využije EPSG jako náhradní možnost.

Patch také odděluje projekci původních GPTS od datumového převodu. Pro nativní zeměpisné souřadnice používá stejný elipsoid bez Helmertova posunu; převod do WGS84 proběhne až při umístění mapového obrazu. Tím se předejde i malému nežádoucímu průchodu přes WGS84 uvnitř Proj4js. Testy zahrnují původní OSGB, nestandardní poledník i oba systémy S-JTSK.

Patch je aplikován pouze v lokální pracovní kopii zdrojů, není publikován ani instalován do veřejného webu nebo desktopového programu. Pro nasazení do vlastní sestavy GeoLibre se aplikuje v kořeni jeho repozitáře:

```text
git apply geolibre-geopdf-towgs84.patch
node --import tsx --test tests/geopdf-import.test.ts
```

## Historické ověření 0.2.1 a limity čteček

- Plugin: 27 výpočetních/exportních testů, 9 testů v prohlížeči, 11 původních GDAL/Poppler kontrol a 8 rastrových kontrol. Beze změny zůstávají podpory vektorů, podpisového režimu a trvalých vrstev.
- Opravený zdrojový importér: všech 33 testů `geopdf-import.test.ts` prošlo. Integrační test v pluginu čte skutečně exportované PDF, sestaví transformaci opraveným importérem a porovná mapovou polohu se zvoleným převodem. Původní importér při českém WKT a regionální EPSG definici vykazuje přibližně desetimetrový rozdíl.
- `datum-check-result.json` ověřuje 10 exportovaných definic. GDAL s výslovným respektováním dodaného WKT potvrzuje obě sady parametrů i pořadí os. Referenční EPSG:5239 pipeline je zaznamenána z lokální databáze PROJ.
- Výchozí PDF ovladač GDAL také upřednostňuje `/EPSG` před `/WKT`. Jeho vlastní čtení PDF proto nemusí zachovat vložené TOWGS84. I při přímém použití WKT může GDAL při transformaci nahradit ekvivalentní CRS oficiální definicí a vybrat jinou operaci. Test zaznamenává výchozí výsledek zvlášť; explicitní čtení WKT ověřuje s `OSR_STRIP_TOWGS84=NO` a `OGR_CT_PREFER_OFFICIAL_SRS_DEF=NO`. Tyto volby nemění instalaci uživatele ani automaticky neopravují přednost EPSG v PDF ovladači.

Zdroje: [OGC 01-009 §7.3.18](https://docs.ogc.org/sap/01-009/01-009.pdf), [Proj4js datum transformations](https://github.com/proj4js/proj4js#datum-transformations), [GeoLibre importér](https://github.com/opengeos/GeoLibre/blob/main/apps/geolibre-desktop/src/lib/geopdf/crs.ts), [GDAL PDF ovladač](https://github.com/OSGeo/gdal/blob/master/frmts/pdf/pdfdataset.cpp), [GDAL pravidla transformací](https://gdal.org/en/stable/doxygen/ogr__spatialref_8h.html), [GDAL konfigurační volby](https://gdal.org/en/stable/user/configoptions.html).
