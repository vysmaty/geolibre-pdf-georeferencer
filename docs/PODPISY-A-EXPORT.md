# Podpisová pole a export — 0.1.2

Uživatel poslal snímek chyby „Signed PDFs are not supported“. Jeho zdrojové PDF nebylo poskytnuto; nelze proto určit, zda obsahuje skutečný podpis, nebo jen prázdné podpisové pole.

## Zjištěná chyba

Původní kontrola považovala už samotné `/FT /Sig` za podepsaný dokument. Tato položka však označuje typ formulářového pole; může být zcela prázdné. Kontrola navíc procházela pouze nepřímé objekty, takže nerozlišovala přímé podpisové hodnoty a mohla reagovat na starý osiřelý záznam.

Nová kontrola prochází dosažitelný objektový graf od katalogu PDF, včetně přímých `/V` slovníků a timestamp záznamů. Rozpozná vyplněný `/Contents` nebo rozsah `/ByteRange`; prázdné pole a nulový placeholder normální export neblokují. Jde o strukturální rozpoznání podpisových údajů, nikoli o kryptografické ověření podpisu nebo jeho důvěryhodnosti.

## Změna chování

Při vyplněných podpisových údajích běžný export dál odmítne tichý přepis. V panelu se objeví vysvětlení a samostatné tlačítko **Exportovat upravenou kopii (podpis nebude platný)**. Teprve jeho stisknutí povolí novou kopii s názvem `…-georef-modified-copy.pdf`. Metadata Title/Subject obsahují označení upravené georeferencované kopie a informaci, že původní podpisy výstup neověřují.

Původní podpisové údaje ani vzhled podpisové anotace se neodstraňují. Výstup není prezentován jako nepodepsaný nebo původní platně podepsaný originál; čtečka může správně hlásit neplatný podpis. Původní zdrojové bajty a soubor nejsou automaticky přepisovány. Stejně jako u ostatního exportu se ukládá nová kopie přes hostitelskou funkci uložení s odlišným navrženým názvem.

Výběr nového souboru nebo stránky zruší předchozí nabídku upravené kopie; žádný souhlas se nepřenáší jako trvalé nastavení na jiné dokumenty. Zrušení ukládání je stále ošetřeno jako zrušení, nikoli úspěch. Pravidlo pro otočené interaktivní dokumenty se nemění: stránka s Rotate a anotacemi/formuláři či záložkami může být odmítnuta, protože její bezpečná normalizace vyžaduje přepis interaktivních souřadnic.

## Evidence

- Regresní test s prázdným podpisovým polem nejprve selhal na verzi 0.1.1; v nové implementaci projde, stejně jako nulový placeholder.
- Unit test ověřuje odmítnutí vyplněné přímé `/V`, výslovné povolení upravené kopie, zachování všech původních content/resource proudů, označení metadat a neměnnost vstupních bajtů. Další test ignoruje nedosažitelný osiřelý záznam podpisu.
- Prohlížečový test ověřuje, že běžná blokace nic nestáhne, nabídka vysvětluje důsledek, body zůstanou vyplněné a kopie se stáhne až po samostatném stisknutí příslušného tlačítka. Po otevření nového dokumentu se nabídka skryje.
- Nezávisle vytvořený CMS podpis nad syntetickým PDF ověřil pyHanko 0.38.2: původní podpis je intact/valid=true v lokálním testovacím trust kontextu. Upravená kopie má intact=false a bottom_line=false. Samotný CMS obal zůstává kryptograficky platný, ale jeho digest neodpovídá upravenému dokumentu; právě to musí uživatel očekávat.
- Nezávislé renderování Popplerem dalo shodné PNG původního podepsaného testovacího dokumentu a upravené kopie. GDAL načetl georeferenci EPSG:5514. Výsledek: [signature-check-result.json](signature-check-result.json).

Nejde o akceptaci konkrétního uživatelova PDF ani o plošnou podporu všech podpisových profilů. Plugin podpisy kryptograficky nevaliduje a neprovádí podpis zachovávající inkrementální změnu dokumentu.

Podklady: [pdf-lib 1.17.1 PDFSignature](https://github.com/Hopding/pdf-lib/blob/v1.17.1/src/api/form/PDFSignature.ts), [PDF signature-field internals](https://github.com/Hopding/pdf-lib/blob/v1.17.1/src/core/acroform/PDFAcroField.ts), [pyHanko signing guide](https://docs.pyhanko.eu/en/latest/lib-guide/signing.html), [pyHanko validation guide](https://docs.pyhanko.eu/en/latest/lib-guide/validation.html).
