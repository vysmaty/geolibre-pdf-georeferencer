# COG pro GeoLibre — 0.3.0

Pro přímé načtení rastrového exportu v GeoLibre zvolte **COG pro GeoLibre — EPSG:3857 (.tif)** a **Exportovat rastr**. Jde o výchozí rastrovou volbu. Soubor otevřete přes **Add data → Raster layer**; WASM engine již nepotřebuje převod z běžného TIFFu do COG. Pro původní barvy zvolte RGB kanály 1/2/3 a nastavte zobrazovaný rozsah **0–1**; automatický kontrast GeoLibre může převážně bílý výkres barevně změnit.

COG je stále standardní GeoTIFF s příponou `.tif`. Tento výstup má dlaždice 512 × 512 px, přehledové úrovně a bezeztrátovou kompresi DEFLATE. Je v mapové projekci EPSG:3857, pravidelná mřížka má sever nahoře. Otočení výkresu je promítnuto do obrazových dat. Vybraný český/regionální převod do WGS84 se použije při přepočtu, takže čtečka nemusí následně rozhodovat o datu S-JTSK. Měřítko mapové projekce se liší od pozemních metrů; není to výstup v EPSG:5514.

Pokud potřebujete původní S-JTSK, nadále zvolte **GeoTIFF — S-JTSK (.tif)**, PNG nebo GeoPDF. Tyto varianty respektují nastavený EPSG:5514/5513. Běžný GeoTIFF s otočenou maticí zůstává určený čtečkám, které ji podporují; není přímou variantou pro zde ověřený WASM engine GeoLibre.

## Co způsobovalo problém

Předchozí GeoTIFF byl uložený v pruzích. GeoLibre ho nabízelo převést na dlaždicový COG. Navíc `cog-tiler-wasm` 0.6.0 odmítá nenulové členy otočení v transformační matici. Pouhé přeuspořádání TIFFu by tedy otočenému výkresu nestačilo.

Nový export přepočítá původní rasterizovanou stránku do severní mřížky, nejvýše 2600 px na delší straně. Převzorkování přirozeně vytváří nové pixely; bezeztrátová je jejich následná komprese. Pro původní vektory a text zůstává GeoPDF. COG není obrazová vrstva s přidaným krytím: krytí mapy se do exportu nezapéká.

Čtečka RGB ve WASM nepoužívá čtvrtý alfa kanál. COG proto ukládá tři Float32 barevné kanály v rozsahu 0–1 a mimo výkres používá NaN/NoData. Černá má platnou hodnotu nula a nezmizí jako NoData. To zachovává průhledné okolí otočeného výkresu i černé čáry. V jiném GIS může být potřeba zvolit RGB kanály 1/2/3 s rozsahem 0–1; nejširší kompatibilitu s jednoduššími obrazovými programy má původní 8bitový GeoTIFF/PNG.

Zapisovač geolibre-wasm 1.8.4 zajišťuje kompresi a přehledy. Jeho výstup vyžaduje opravu pořadí IFD, pořadí komprimovaných úrovní a označení Float32 RGB. `cog-layout.ts` sestaví standardní COG uspořádání z existujících adresářů a beze změny zkopíruje komprimované dlaždice. Nevkládá nesprávné GDAL strukturální přísliby o neexistujících block leaders/trailers. Velký CLI WASM se do pluginu nebalí; zapisovač funguje lokálně bez serveru či CDN.

## Ověření

- Vektorové testovací PDF s CropBox/UserUnit, jeden bod + otočení i dva body, Rotate=90 a obě datumové operace.
- Černý terč přidaný do PDF na referenční bod je po exportu přečtený přes `cog-tiler-wasm` na nezávisle určené WGS84 poloze jako `[0,0,0]`. Samostatný test kontroluje také barevný terč a transparentní okolí při výchozím vykreslení.
- Přísný GDAL COG validator s `full_check=True` kontroluje hlavičky, adresáře i všechny dlaždice. Požadujeme nulové chyby a nulová varování. GDAL navíc ověřuje EPSG:3857, tři RGB kanály, přehledy a nulové členy otočení.
- Skutečný web GeoLibre: instalace vydaného ZIP, export COG a zpětné otevření stejných bytů přes veřejné `addCogLayer` s WASM enginem, odvozenými RGB kanály a výslovným rozsahem 0–1. Kontrola načtené mapové vrstvy, jejího zdroje, rozsahu a absence převodního dialogu; snímek `screenshots/real-host-cog.png`.
- Evidence: [cog-check-result.json](cog-check-result.json), [host-smoke-result.json](host-smoke-result.json). Data jsou syntetická; původní uživatelův TIFF nebyl přiložen. Nativní Tauri sestava a ostatní GIS aplikace zde nebyly spuštěny.

Zdroje: [OGC COG 1.0](https://docs.ogc.org/is/21-026/21-026.html), [GDAL COG](https://gdal.org/en/stable/drivers/raster/cog.html), [čtečka a normalizace geotransformace](https://github.com/opengeos/cog-tiler-wasm/blob/main/geotransform.js).
