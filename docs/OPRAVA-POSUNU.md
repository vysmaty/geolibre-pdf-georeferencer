# Oprava souhlasného posunu mapového náhledu — 0.1.1

Uživatel nahlásil přibližně stejný posun celého výkresu při jednobodovém i dvoubodovém umístění. Druhý snímek obsahoval dvě dvojice S-JTSK souřadnic; dvoubodový výpočet dal měřítko přibližně 1:200,147 a otočení −0,0468°. Zdrojové PDF ani nezávislé kontrolní body v podkladové mapě nebyly poskytnuty, proto tato diagnostika nepotvrzuje úplné odstranění všech rozdílů skutečného výkresu.

## Prokázaný příspěvek k posunu

Původní výchozí EPSG:15965 používá tříparametrový převod pro Česko/Slovensko s deklarovanou přesností 6 m. Pro české území existuje EPSG:5239 se sedmi parametry a deklarovanou přesností 1 m. Nezávislý PROJ výpočet dal pro první nahlášený bod:

| Převod | Délka WGS84 | Šířka WGS84 |
|---|---:|---:|
| Původní EPSG:15965 | 14,507546720181 | 50,092078025578 |
| Český EPSG:5239 | 14,507474900649 | 50,092004135554 |

Rozdíl při zpětném porovnání v metrickém S-JTSK prostoru je přibližně **9,7 m**. Je to doložený rozdíl operací, nikoli přesné měření odchylky ze screenshotu. Deklarovaných 6 m u operace není tvrdá horní mez možné chyby konkrétního bodu.

## Změna

- Výchozí mapový režim je **Česko — EPSG:5239 (1 m)**.
- **Česko / Slovensko — EPSG:15965 (6 m)** zůstává samostatnou volbou. Český režim odmítá souřadnice mimo geografický bounding box platnosti operace; nejde o přesný státní polygon.
- EPSG:5239 používá konvenci coordinate-frame. Pro proj4 `towgs84` byly znaménka rotací správně převedena na position-vector: `572.213,85.334,461.94,4.9732,1.529,5.2484,3.5378`.
- Dopředný převod rohů i zpětný převod při Mercator warpu používají stejnou volbu. Změna volby odstraní předchozí náhled a vyžádá nové zobrazení.
- Vstupní X/Y, dvoubodový výpočet, fyzické měřítko PDF a nativní souřadnice exportu GeoPDF se nemění. Nejde o ruční doladění konstantním posunem.

## Ověření

Regresní test pro první bod nejprve selhal na původní implementaci; po opravě oba body souhlasí s nezávislým PROJ výpočtem v toleranci 1e-8 stupně. Prohlížečový test kontroluje také jejich polohu v reálně vytvořeném mapovém image source na syntetické stránce a přepnutí převodů. Tolerance 0,2 m v mapovém Mercator prostoru ověřuje numeriku umístění, nikoli skutečnou geodetickou přesnost podkladu. Sedmiparametrová inverze proj4 má milimetrovou aproximaci; test ji omezuje na 5 mm.

Celkem: 17 výpočetních/exportních/kompatibilitních testů, 6 scénářů v prohlížeči. Původní nezávislé GDAL/Poppler testy nadále ověřují nativní export, který mapový datum převod nepoužívá. Přesnost běžné podkladové mapy je samostatná; nejde o náhradu centimetrového převodu ČÚZK s transformační mřížkou. Import GeoPDF jiným GIS může zvolit vlastní mapovou datum operaci.

Primární podklady: [EPSG:5239 v databázi PROJ](https://github.com/OSGeo/PROJ/blob/master/data/sql/helmert_transformation.sql), [výpočty proj4](https://github.com/proj4js/proj4js/blob/master/lib/datumUtils.js), [informace ČÚZK k přesným transformacím](https://cuzk.gov.cz/Zememerictvi/Geodeticke-zaklady-na-uzemi-CR/GNSS/Transformacni-programy.aspx).
