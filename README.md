# PDF Georeferencer pro GeoLibre

[Download installable ZIP](https://github.com/vysmaty/geolibre-pdf-georeferencer/releases/latest/download/pdf-georeferencer-0.4.0.zip) · [Releases](https://github.com/vysmaty/geolibre-pdf-georeferencer/releases) · [Verification](docs/OVERENI.md) · [MIT license](LICENSE)

GeoLibre plugin for georeferencing PDF drawings in Czech/Slovak S-JTSK. Pick one point with scale and rotation, or two control points. Keep a permanent image layer in the project, export a vector-preserving geospatial PDF, or export COG / GeoTIFF / PNG with georeferencing. The interface supports Czech and English; PDF processing runs locally.

**Install:** download `pdf-georeferencer-0.4.0.zip` from the release, open **Settings → Manage plugins → Settings → Choose .zip…** in GeoLibre, then enable **Plugins → Installed → PDF Georeferencer**. GitHub's automatic **Source code** archives contain development sources and cannot be installed as a plugin. GeoLibre 3.9.0+, MapLibre renderer required.

![PDF Georeferencer — synthetic PDF with control point and map preview](docs/screenshots/desktop.png)

Lokální plugin pro umístění situačního PDF do S-JTSK. Verze 0.4.0.

Nově 0.4.0: výstupy S-JTSK používají pouze **EPSG:5514**. Odstranění EPSG:5513 neruší geodetické zadávání kladných X/Y ani CAD zápis záporných E/N. Výchozí český převod odpovídá opravě GeoLibre [PR 3763](https://github.com/opengeos/GeoLibre/pull/3763); při regionálním exportu GeoPDF se zobrazí informace o zbývajícím omezení importéru. [Ověření kompatibility](docs/GEOLIBRE-3763.md).

Nově 0.3.0: výchozí rastrový export **COG pro GeoLibre — EPSG:3857** je dlaždicový GeoTIFF se severem nahoře, přehledovými úrovněmi a bezeztrátovou kompresí DEFLATE. Zvolený převod S-JTSK do WGS84 je již započtený. Tato varianta je určená k přímému načtení v GeoLibre; původní GeoTIFF a PNG v S-JTSK zůstávají samostatnými volbami. Viz [COG a kompatibilita](docs/COG-A-KOMPATIBILITA.md).

Nově 0.2.1: export uvádí zvolený převod do WGS84. GeoPDF a PNG používají `TOWGS84` ve WKT; GeoTIFF má odpovídající GeoKey. Souřadnice zůstávají S-JTSK a kód CRS je nyní vždy 5514. Některé čtečky vložený převod ignorují; přiložená historická oprava importéru se týká starého zdroje GeoLibre 3.9.0. Instalace pluginu samotného importér hosta nemění. Viz [WKT a převod do WGS84](docs/WKT-A-PREVOD-WGS84.md).

Nově: **Přidat trvalou vrstvu** ukládá obrázek do projektu; **Exportovat rastr** nabízí GeoTIFF a ZIP s PNG, world file a souřadnicovým systémem. Trvalé vrstvy zůstávají po zavření pluginu a obnovují se s projektem i bez aktivního PDF pluginu. Podrobnosti: [trvalé vrstvy a rastrové exporty](docs/TRVALE-VRSTVY-A-RASTR.md).

Oprava 0.1.2: prázdná podpisová pole již neblokují export. Při skutečně vyplněných podpisových údajích běžný export zastaví a nabídne samostatný export **upravené kopie, kterou původní podpis nebude ověřovat**. Podrobnosti a nezávislé ověření: [podpisy a export](docs/PODPISY-A-EXPORT.md).

Oprava 0.1.1: výchozí mapový převod pro Česko je EPSG:5239 (deklarovaná přesnost 1 m). Starší obecný převod EPSG:15965 je samostatná volba; u nahlášeného pražského příkladu mezi nimi vychází rozdíl přibližně 9,7 m. Viz [diagnostika posunu](docs/OPRAVA-POSUNU.md).

Umí jeden bod + měřítko 1:N + otočení, dvoubodovou podobnostní transformaci, kladný geodetický i záporný CAD zápis, náhled jako vrstvu v mapě a export geospatial PDF se zachováním vektorů, textu a původních obrazových zdrojů. Základní OSNAP vybírá konce a středy vektorových úseček a konce křivek. Rozhraní je česky a anglicky.

Ověřeno proti zdrojům GeoLibre s `package.json` 3.9.0, commit `79cc463af70049184fb8b686a673dfc9814aba96`, a instalací ZIP ve skutečné aplikaci [web.geolibre.app](https://web.geolibre.app). Kompatibilita GeoPDF po PR 3763 je navíc ověřena nezměněným importérem a EPSG resolverem GeoLibre 3.12.0. Desktopový Tauri balíček nebyl v tomto prostředí spuštěn; kompatibilita desktopového rozhraní vychází z ověřených společných typů a loaderu.

## Instalace a použití

1. Z [nejnovějšího vydání](https://github.com/vysmaty/geolibre-pdf-georeferencer/releases/latest) stáhněte instalační `pdf-georeferencer-0.4.0.zip`. V GeoLibre zvolte **Settings → Manage plugins → Settings → Choose .zip…** a vyberte tento soubor. Archivy **Source code** a `*-source.zip` jsou zdrojové kódy pro vývoj, ne instalační balíčky. Názvy nabídek se podle jazyka mohou lišit. Instalace stejného ID novou verzí nahradí původní plugin; před přepsáním si poznamenejte zadané body.
2. Aktivujte **Plugins → Installed → PDF Georeferencer**. Otevře se pravý panel. Plugin vyžaduje vykreslovací engine MapLibre a standardní mapové CRS Web Mercator pro náhled.
3. Otevřete PDF a vyberte stránku. Zvolte zápis souřadnic; výstupní S-JTSK CRS je pevně EPSG:5514. Pro Česko ponechte převod **Česko — EPSG 5239 (1 m)**. Tato volba řídí mapový náhled i převod uvedený v exportu. Širší režim Česko/Slovensko je výslovná volba s nižší přesností.
4. Klikněte na známý bod ve výkresu a zadejte jeho souřadnice. Polohu v PDF lze také zadat číselně; její jednotkou je fyzický bod 1/72 palce, počátek vlevo nahoře viditelné stránky.
5. Pro jeden bod zadejte měřítko a otočení. Pro dva body zadejte obě dvojice souřadnic; měřítko a otočení se vypočtou z nich.
6. Stiskněte **Zobrazit v mapě** a ověřte umístění. **Přidat trvalou vrstvu** vloží samostatný obrázek; pro uchování na disku pak uložte projekt GeoLibre. Každé přidání vytvoří novou vrstvu s názvem souboru a číslem stránky. Krytí, pořadí a odstranění dále ovládá panel Vrstvy. **Exportovat GeoPDF** vytvoří novou kopii celého PDF s georeferencí vybrané stránky. **Exportovat rastr** nabízí výchozí COG pro GeoLibre v EPSG:3857; původní GeoTIFF nebo PNG ZIP zůstávají v EPSG:5514. ZIP nejprve rozbalte a ponechte všechny čtyři soubory pohromadě.
7. Pokud PDF obsahuje vyplněné údaje podpisu, zobrazí se vysvětlení a samostatné tlačítko **Exportovat upravenou kopii (podpis nebude platný)**. Použijte jej jen tehdy, pokud přijímáte, že původní podpis nebude tento nový výstup ověřovat. Název kopie končí `-georef-modified-copy.pdf`; stejné označení dostane název a předmět v metadatech. Podpisová data se neodstraňují a výstup se neoznačuje za původní platně podepsaný dokument.

ZIP obsahuje `plugin.json` v kořeni, samostatný `index.js` a globálně bezpečně prefixovaný `style.css`. Není potřeba měnit zdroje GeoLibre, provozovat Python ani nastavovat server. Desktop dovoluje také instalaci z lokálního adresáře; použijte obsah `dist/`, nikoli adresář se zdrojovými TypeScript soubory.

## S-JTSK bez záměny os

| Volba | Zadávané hodnoty pro stejný bod |
|---|---|
| Geodetický zápis | X = 1 043 000; Y = 742 000, obě hodnoty kladné |
| CAD / EPSG:5514 | E = −742 000; N = −1 043 000 |

Interní prostor výpočtu je vždy E/N: **E = −Y, N = −X**. Oba způsoby zadání dávají stejný výstup EPSG:5514. Přepnutí zápisu již vyplněné souřadnice převede. Neprovádí se odhad podle velikosti čísel.

Otočení 0° znamená horní okraj stránky směrem k **souřadnicovému severu S-JTSK**. Kladný úhel je po směru hodinových ručiček. Nejde o zeměpisný sever. Měřítko vychází ze skutečné velikosti stránky včetně `/UserUnit`; pozdější změna tiskové velikosti původního výkresu ovlivní správnost zadaného měřítka.

## Přesnost a rozsah verze

- Výpočet a metadata exportu zůstávají na původním datu S-JTSK. Mapový náhled má výchozí český převod do WGS84, EPSG:5239 s deklarovanou přesností 1 m. Volitelný regionální EPSG:15965 má deklarovanou přesnost 6 m. Český režim kontroluje územní rozsah operace a mimo něj vyžaduje regionální volbu. Přesnost podkladové mapy je samostatná; náhled neslouží k centimetrovému ověření. Jemný převod ČÚZK s transformační mřížkou není součástí této verze. Při otevření GeoPDF jiným nástrojem určuje jeho mapový převod tento nástroj; původní S-JTSK souřadnice jsou v exportu zachovány.
- Mapa zobrazuje bitmapový náhled, maximálně 2600 px na delší straně. Při významném zakřivení projekce se použije převzatý Mercator warp GeoLibre. Rastrování náhledu se nepoužívá pro export PDF.
- Export přidává ISO geospatial `/VP` + `/Measure /GEO` k vybrané stránce; zachovává ostatní stránky. `/GPTS` obsahuje šířku/délku na datu S-JTSK, nikoli omylem WGS84. Jde o standardní geospatial PDF, nikoli certifikaci produktové značky TerraGo GeoPDF.
- U obyčejných stránek jsou původní obsahové a zdrojové proudy zachovány beze změny. Statické stránky s `/Rotate` se normalizují dvěma vektorovými obalovými proudy, protože přímá georeference otočené stránky se v testovaném GDAL četla chybně. Původní vektory a texty se nepřekreslují na obraz.
- Otočené dokumenty s anotacemi, formuláři či záložkami export odmítne: jejich bezchybné přepsání by vyžadovalo další práci. To platí i pro otočené podepsané dokumenty s podpisovým formulářem. Šifrované PDF se nepodporuje. Podpisy plugin kryptograficky neověřuje; pouze rozpozná vyplněné podpisové údaje a vyžádá výslovný export upravené kopie. PDF/A, PDF/UA a zachování platnosti digitálních podpisů se negarantují.
- OSNAP nepodporuje průsečíky, tečny, textovou geometrii ani rozpoznávání bodů ze skenu. Respektuje základní transformace, Form XObjects a viditelnost OCG; není obecným vyhodnocovačem všech ořezových masek PDF. Limit je 200 000 kandidátů. Při selhání indexu lze dál použít ruční výběr.
- Dva body určují podobnostní transformaci bez nezávislé kontroly chyby. RMS z těchto dvou přesně splněných bodů se neprezentuje jako odhad přesnosti. Není implementováno vícepobodové vyrovnání ani oprava deformovaných skenů.
- Limit vstupního PDF je 100 MB. Pracovní náhled je dočasný a neukládá se do projektu; deaktivace pluginu jej odstraní. Trvalé obrazové vrstvy se ukládají přímo s projektem a nevyžadují původní PDF. Originální PDF a kontrolní body se po restartu automaticky neobnovují. Nový soubor či stránka smaže starý pracovní náhled a výběr v PDF, uložené vrstvy ponechá. Původní soubor na disku se nemění.
- Plugin zpracovává obsah PDF lokálně. GeoLibre může nezávisle načítat mapové dlaždice a katalog pluginů. Plugin se distribuuje přes GitHub Releases; není registrován ve veřejném marketplace GeoLibre.

Dosavadní ověření používá syntetické PDF s vektory, textem, rastrovým objektem, OCG, dvěma stránkami, nestandardním CropBox a UserUnit. Skutečný uživatelův situační výkres zatím nebyl poskytnut.

## Vývoj a ověření

Node.js 22+; přesné verze jsou v `package-lock.json`.

```powershell
npm ci
npm run check
npx playwright install chromium
npm run test:browser
npm run examples
```

`check` provede lint, kontrolu typů proti skutečným deklaracím GeoLibre, sestavení samostatného modulu, zabalení ZIP a 31 výpočetních/exportních/kompatibilitních testů. `test:browser` spustí 11 testů lokálně s reálným MapLibre a PDF.js, včetně COG se zpětným čtením ve WASM, trvalých vrstev, čtyř původních rastrových exportů, umístění obou nahlášených referenčních bodů podle PROJ a odděleného exportu upravené kopie při podpisu. V `scripts/host-smoke.mjs` je opakovatelný test ve skutečné webové aplikaci GeoLibre; používá izolovaný profil a syntetické PDF. Ukládání ověřuje dokumentovanou variantou stažení prohlížečem, nikoli automatizací nativního dialogu uložení. `npm run package:source` vytvoří zdrojový ZIP a kontrolní součty obou archivů.

[GitHub Actions](https://github.com/vysmaty/geolibre-pdf-georeferencer/actions) spouští `check` a prohlížečové testy při změnách v `main` a pull requestech. GDAL a test veřejné aplikace jsou samostatná místní ověření popsaná níže. Výstupní archivy vznikají v nadřazeném adresáři repozitáře. Postup dalších vydání: [RELEASING.md](RELEASING.md).

Nezávislé testy `npm run test:gdal` potřebují GDAL s **PDF read / Poppler** a `pdftoppm`; nejprve spusťte `test:browser`, který vytvoří vstupní rastrové exporty. Nastavte `GDAL_BIN` na adresář těchto programů; podle instalace také `GDAL_DATA`, `GDAL_DRIVER_PATH` a `PROJ_DATA`. Výsledky jsou v `docs/native-check-result.json` a `docs/raster-check-result.json`. Některá Windows sestavení Poppleru hlásí chybějící nepoužité náhradní fonty Symbol/ArialUnicode; test tyto konkrétní zprávy zachytává do výsledku a ostatní diagnostiku odmítá.

Technické podklady: [docs/TECHNICKA-ANALYZA.md](docs/TECHNICKA-ANALYZA.md). Evidence: [docs/OVERENI.md](docs/OVERENI.md). Převzaté soubory jsou v `vendor/`, včetně původní MIT licence; závislosti a jejich licence jsou také v instalačním ZIP.
