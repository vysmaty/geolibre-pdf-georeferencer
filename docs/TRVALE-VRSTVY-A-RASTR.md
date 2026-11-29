# Trvalé vrstvy a rastrové soubory — 0.2.0

**Přidat trvalou vrstvu** vytvoří nezávislý obrázek z aktuální stránky a zadaného umístění. Není nutné nejprve zapnout pracovní náhled. Po přidání uložte projekt přes nabídku Project → Save / Save as. Obrázek je vložen přímo do projektu, takže při jeho otevření nepotřebujete původní PDF ani aktivní PDF Georeferencer. Každé přidání vytvoří další vrstvu. Názvy obsahují soubor a číslo stránky; přejmenování, krytí, pořadí, viditelnost a odstranění ovládá GeoLibre.

Pracovní náhled se po přidání trvalé vrstvy odstraní. Změna PDF, stránky, mapového převodu nebo zavření pluginu již přidané trvalé vrstvy nemění. Změny parametrů se do starších trvalých vrstev automaticky nepromítají. Původní PDF a pracovní body nejsou v projektu uloženy pro další editaci.

**Exportovat rastr** má dvě volby:

- **GeoTIFF**: jediný soubor `.tif` obsahuje obraz a souřadnicový systém.
- **PNG + georeference**: ZIP s `.png`, `.pgw`, `.prj` a `.png.aux.xml`. ZIP rozbalte a všechny čtyři soubory ponechte vedle sebe, se stejným základním názvem. World file určuje polohu a otočení, PRJ definuje souřadnicový systém a AUX.XML zpřístupní CRS také čtečkám používajícím GDAL.

Název exportu obsahuje číslo stránky a EPSG. Vybraný systém exportu určuje EPSG:5514 (E, N) nebo EPSG:5513 (X na jih, Y na západ); vstupní geodetický/CAD zápis je na něm nezávislý. Oba exporty používají původní S-JTSK transformaci a původní rastrovou stránku, nikoli obrázek přepočtený pro WGS84 podklad. Krytí nastavené pro mapu se do souboru nezapéká. Otočení je zachováno v úplné transformační matici a world file správně popisuje středy pixelů.

Kvalita odpovídá současné rasterizaci stránky: nejvýše 2600 px na delší straně, bez umělého zvětšování. GeoTIFF je nekomprimovaný RGBA, takže může být výrazně větší než PNG. Pro původní vektory a text použijte nadále GeoPDF. Trvalá mapová vrstva používá stejný převod do mapy a stejná omezení přesnosti jako pracovní náhled.

Technicky se používá skutečné host API `registerExternalNativeLayer`, `type: image`, `nativeLayerIds: []`, vložené PNG a čtyři rohy. GeoLibre vytváří a obnovuje svůj běžný obrazový renderer. Pracovní náhled má `metadata.sessionOnly: true`; trvalá vrstva má samostatné ID a tento příznak nemá. Není vyžadována změna zdrojů hosta ani neexistující metoda `addImageLayer`.

Evidence rastrových výstupů: `raster-check-result.json`; integrační test projektu: `host-smoke-result.json`. Testy používají syntetické PDF s CropBox, UserUnit a otočením. Desktopový dialog Tauri nebyl spuštěn; souborové operace používají společné API hosta.
