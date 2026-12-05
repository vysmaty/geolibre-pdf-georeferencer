# Evidence ověření

## Verze 0.4.0 — 5. 12. 2026

Aktuální sada má 31 výpočetních/exportních testů a 11 prohlížečových scénářů. EPSG:5513 bylo odstraněno z rozhraní, exportních funkcí i aktuálních příkladů; oba vstupní zápisy zůstávají. Tři nové integrační testy používají nezměněné zdroje GeoLibre 3.12.0 po PR 3763 včetně skutečného EPSG resolveru a datumové tabulky. [Rozsah a zbývající omezení](GEOLIBRE-3763.md).

Prohlížeč ověřuje také přepínání regionálního upozornění v obou jazycích, jeho skrytí v českém režimu, zachování skutečně vybraného TOWGS84 v GeoPDF a úzký panel bez vodorovného přetékání. Aktuální rastrová sada obsahuje čtyři kombinace dvou metod a dvou formátů v EPSG:5514, s Rotate, CropBox a UserUnit. Nezávislé reporty po opakovaném běhu popisují pouze současné podporované exporty.

Následující oddíly zachycují historický rozsah starších verzí; uvedené počty a dřívější podpora druhého CRS nepopisují verzi 0.4.0.

Opakované nezávislé ověření 0.4.0: 8 GDAL/Poppler kontrol souřadnic a shodného vzhledu GeoPDF, 4 rastrové exporty, 5 datumových definic a 2 plné COG kontroly. Reporty: [GeoPDF](native-check-result.json), [rastry](raster-check-result.json), [datumové převody](datum-check-result.json), [COG](cog-check-result.json).

Finální ZIP 0.4.0 byl 5. 12. 2026 nainstalován do skutečné webové aplikace GeoLibre. Opět prošly GeoPDF export, COG export a zpětné čtení WASM enginem, dvě trvalé vrstvy, krytí, pořadí, změna podkladu a uložení/otevření projektu s vypnutým PDF pluginem. [Aktuální report](host-smoke-result.json).

## Rozšíření 0.3.0

28 výpočetních/exportních testů a 10 prohlížečových scénářů. Nový test COG používá skutečný `cog-tiler-wasm` 0.6.0 a whitebox-wasm 0.7.4, ověřuje černý/barevný terč, transparentní okolí a přehledy. Výchozí COG je severní EPSG:3857 s NaN mimo PDF; původní S-JTSK exporty jsou zachovány. `cog-check.mjs` ověřuje dva plné prohlížečové exporty přísným GDAL validátorem (`full_check=True`, nulové chyby i varování) a kontroluje černé terče přes WASM na známých WGS84 polohách. Výsledek: [cog-check-result.json](cog-check-result.json).

Skutečná webová aplikace navíc exportovala COG a stejný soubor načetla přes vlastní WASM engine bez převodního dialogu. Evidence: `cogExportAndWasmReimport` v [host-smoke-result.json](host-smoke-result.json), [snímek](screenshots/real-host-cog.png). Tyto testy neopírají kompatibilitu pouze o čtení v GDAL. Přesný rozsah a formát: [COG a kompatibilita](COG-A-KOMPATIBILITA.md).

## Rozšíření 0.2.1

WKT GeoPDF/PNG obsahuje TOWGS84 podle zvolené české či regionální operace; GeoTIFF má klíč 2062. Kódy CRS a původní souřadnice jsou zachovány. Nové 4 testy zvyšují počet na 27. Znovu prošlo 9 prohlížečových testů a 11 + 8 původních GDAL/Poppler kontrol. Dalších 10 kontrol uložených datumových definic a skutečné výchozí chování GDAL zaznamenává [datum-check-result.json](datum-check-result.json).

Samostatný patch zdrojového importéru GeoLibre prošel 33 jeho testy. Instalační ZIP pluginu host importér nemění. Podrobný rozsah, znaménka rotací a omezení čteček popisuje [WKT a převod](WKT-A-PREVOD-WGS84.md). Skutečný webový smoke test běží proti neupravenému veřejnému GeoLibre a ověřuje instalaci/export/trvalé vrstvy, nikoli nasazení patche do veřejného importéru.

Aktualizace 28. 11. 2026. Rozsah: implementace pluginu 0.2.0, syntetická data a souřadnice dvou nahlášených bodů, zdroj GeoLibre 79cc463af70049184fb8b686a673dfc9814aba96. Originální situační PDF stále není součástí akceptačních dat.

## Rozšíření 0.2.0

- 23 výpočetních/exportních testů: nově GeoTIFF RGBA, alfa, úplná matice otočení, oba EPSG kódy, středy pixelů a struktura PNG ZIP.
- 9 testů v prohlížeči: nově více trvalých vrstev, zachování po změně stránky/PDF a deaktivaci, krytí převzaté z mapy a přidání během načítání stylu; dále 8 plných rastrových exportů pro oba CRS a metody umístění, včetně Rotate, CropBox a UserUnit.
- Nezávislý GDAL načetl všech 8 rastrových výstupů. Ověřil rozměry, EPSG, souřadnice rohů a kontrolních bodů, shodné RGB checksumy PNG/GeoTIFF a deklaraci alfa kanálu GeoTIFF. PNG encoder vynechává alfa kanál u zcela neprůhledné stránky. [raster-check-result.json](raster-check-result.json).
- Skutečný web GeoLibre: nainstalovaný finální ZIP, dvě trvalé vrstvy, krytí 0,35, změna pořadí, načtení jiného mapového stylu a zpět, uložení projektu, odstranění živých vrstev a otevření uloženého souboru. Obě vrstvy se znovu vytvořily při neaktivním PDF pluginu; zachovaly pořadí i krytí. Odebrání jedné přes potvrzení hosta zachovalo druhou. V projektu jsou vložená PNG a `nativeLayerIds: []`; dočasný náhled se neukládá. [host-smoke-result.json](host-smoke-result.json).
- Host test má samostatný dočasný plugin pro čtení skutečného veřejného API; finální instalační ZIP nemění. Probe a testovací projekty nejsou součástí instalačního ani zdrojového archivu. Test nepoužívá soukromé React/store globální proměnné. Nativní souborové dialogy nahrazuje dokumentovanou browser variantou pouze v izolovaném profilu.

## Dosavadní ověření GeoPDF a souřadnic

| Kontrola | Evidence |
|---|---|
| Statická kontrola | `npm run lint`, `npm run typecheck`; úplné kopie skutečných API deklarací, nikoli ručně domyšlené typy. `skipLibCheck` vypíná kontrolu nedodaných vnitřních závislostí hosta; vlastní kód se kontroluje strict režimem. |
| Výpočetní/exportní testy | 20 testů: souřadnicové osy, měřítko, otočení, dvoubodová transformace a inverze, validace, srovnání českého i regionálního převodu s PROJ, územní rozsah, zachování proudů/OCG/stránek, podpisy včetně prázdných polí a přímých hodnot V, výslovný export upravené kopie, normalizace Rotate, odmítnutí otočených interaktivních PDF, Form matrix a OSNAP. |
| Skutečné čtečky hosta | Nezměněný ZIP parser GeoLibre načetl instalační balíček; nezměněný GeoPDF reader obnovil S-JTSK souřadnice exportu. |
| Prohlížeč | 7 testů s reálným MapLibre 6.16.0 a PDF.js 6.5.438: načtení, skutečný vektorový snap, vrstva, export, převod zápisu, dvěma body/5513, otočená stránka, přepnutí stránek, odmítnuté nové PDF, zotavení, tmavá chyba a loading; dále umístění obou nahlášených bodů v mapovém obrazu, změna mapového převodu a odstranění zastaralého náhledu; prázdné podpisové pole a výslovná volba upravené kopie s odlišným názvem, bez automatického stažení při blokaci. Místní test zachycuje síťové požadavky a kontroluje, že zpracování nepotřebuje vzdálené zdroje. |
| Skutečný digitální podpis | Nezávislý pyHanko 0.38.2 test s lokálně vytvořeným CMS podpisem: původní testovací dokument má intact/valid=true a je důvěryhodný v explicitním testovacím trust kontextu; exportovaná upravená kopie má intact=false a bottom_line=false. Soukromý testovací klíč není uložen ani přibalen. Poppler vykreslil podepsaný originál a upravenou kopii identicky; GDAL načetl výstup jako EPSG:5514. [signature-check-result.json](signature-check-result.json). |
| Skutečná aplikace | `scripts/host-smoke.mjs` nainstaloval ZIP přes skutečné menu GeoLibre, aktivoval plugin, načetl syntetické PDF, zaregistroval mapovou vrstvu a stáhl export. Výsledek a čas: [host-smoke-result.json](host-smoke-result.json); [snímek aplikace](screenshots/real-host.png). Ukládání v headless testu používá dokumentovaný browser download fallback, ne nativní File System Access dialog. |
| Nezávislý GDAL | GDAL 3.13.3 s Poppler PDF read: 3 kontrolní polohy pro EPSG:5513, 3 pro 5514 a kotva normalizované Rotate=90 stránky. Tolerance 0,001 m na syntetickém výpočtu; není to tvrzení o geodetické přesnosti skutečného měření. [native-check-result.json](native-check-result.json). |
| Nezávislý vzhled | Poppler `pdftoppm`: identické SHA-256 PNG renderů obou stránek původního/exportovaného PDF, pro běžný i Rotate=90 dokument, celkem 4 shody. Test navíc porovnává původní PDF proudy. Windows Poppler hlásil chybějící nepoužité fallback fonty Symbol/ArialUnicode; zachyceno ve výsledku. |
| Sestavení | Samostatný ES modul bez nevyřešených importů; lokálně vložené worker/font/CMap/WASM zdroje, kontrola limitu 50 MiB. ZIP má manifest v kořeni a licence přibalených knihoven. |

Syntetický fixture obsahuje text, vektorové čáry, rastrový XObject, skutečně odkazovanou OCG, dvě stránky, CropBox s nenulovým počátkem a UserUnit=2. Samostatný exportovaný příklad přidává interní otočení 90° a georeferenci po normalizaci. Pro Rotate=180/270 existují testy zachování původních streamů, nikoli nezávislé pixelové akceptační testy.

Nebyl k dispozici uživatelův skutečný situační výkres. Nebyl spuštěn nativní Windows Tauri build, QGIS ani Acrobat. Nelze tedy tvrdit plošnou kompatibilitu všech PDF nebo geodetickou přesnost mapového náhledu. Podrobné limity a postup akceptace jsou v README a technické analýze.
