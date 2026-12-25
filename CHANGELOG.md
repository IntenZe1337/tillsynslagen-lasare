# Ändringslogg

## [Unreleased]

### Tillagt

- 2026-12-25. En ändring publiceras först när alla tester är gröna. Därefter jämförs och öppnas den publicerade sidan i Chromium och WebKit.
- 2026-12-25. Menyn har fått posten **Lexikon**, som leder till sidan [Aktörer](https://intenze1337.github.io/bankrattsportalen/#aktorer) i Bankrätt.

- 2026-12-25. Paragrafer i andra lagar som har upphävts eller ändrats sedan förarbetet skrevs visas i den lydelse som gällde då. Flera texter som tidigare var hämtade från lagen.nu är ersatta med SFS-trycken. En hänvisning till flera paragrafer omfattar inte paragrafer som infördes senare.

- 2026-12-25. Rättat: 19 § förordningen (2014:993) visas i lydelsen enligt SFS 2026:220 för tiden från den 1 april 2026. 6 kap. 2 c § LBF visades med texten från 2 b §.

- 2026-12-25. Hänvisningen till SFS 2013:1112 i prop. 2013/14:228 avsnitt 6.5 har fått förhandsvisning. Den visar 4 § i instruktionen för Finansinspektionen i den lydelsen, hämtad från lagen.nu.

- 2026-12-25. Fler äldre lydelser av paragrafer i andra lagar visas i förhandsvisningen. Rutan anger proposition och sida, eller lagen.nu när lydelsen inte har kunnat jämföras med en proposition.

- 2026-12-24. Äldre lydelser av paragrafer i andra lagar visas i förhandsvisningen av hänvisningar i förarbetena när en proposition återger dem. Rutan anger propositionen och länkar till sidan.

- 2026-12-24. Två paragrafer som förarbetena anger med fel nummer visar rätt bestämmelse med en upplysning. Det gäller 32 § i kommentaren till 1 a kap. 33 § (30 §) och 2 kap. 2 § i prop. 2013/14:228 avsnitt 11.3.1 (2 kap. 1 §).

- 2026-12-24. Omkring 1 100 hänvisningar till som saknade förhandsvisning har fått det. Det gäller stycken och punkter ("andra stycket", "punkt 3"), sidor i äldre propositioner, avsnitt i samma proposition, skäl och bilagor i EU-akter, SOU 2013:65, FFFS och Lagrådets egna lagförslag. Propositionernas sidor och avsnitt visas ordagrant ur riksdagens original. Även övergångsbestämmelserna har fått förhandsvisningar. En felskriven hänvisning i prop. 2020/21:36 (prop. 2018/19:140) leder till rätt proposition med en upplysning om skrivfelet.

- 2026-12-24. Testet `granskning/test_olankade.py` söker igenom hela läsaren efter hänvisningar utan länk, även i offlinefilen.

- 2026-12-24. Drygt 400 hänvisningar i förarbetena som saknade förhandsvisning har fått det, framför allt paragrafer utan lagnamn i propositionernas skäl och i Lagrådets yttranden. Hänvisningar till tillsynslagen och andra lagar visar lydelsen vid förarbetets tid när den finns hos utgivaren. Annars anges vilken lydelse som visas. Lagrådets hänvisningar till det remitterade förslaget visar lagrådsremissens text, märkt som förslag. Även hänvisningar till hela kapitel och till regeringsformen har fått förhandsvisning.

- 2026-12-24. Hänvisningar till hela lagar, kapitel, EU-akter och kommande lydelser i lagtexten har fått förhandsvisning. Detsamma gäller paragrafer, lagar och EU-akter som nämns i författningskommentarer och övriga förarbeten. Rutan visar ordagrann text och anger lydelse. Upphävda paragrafer i LBF visas i sin sista lydelse enligt SFS.

- 2026-12-23. Arbetsflödet Källkontroll jämför varje morgon med Regeringskansliets SFS-register och larmar vid nya eller ändrade poster.

- 2026-12-20. Bankrätts parallelluppställningar kan öppnas direkt per lag eller som en samlad vy med originalkällor och förhandsvisning av direktivartiklar. Lagläsarens fullständiga tabellsamling finns kvar.

### Ändrat

- 2026-12-25. Hänvisningar visar bestämmelsen i den lydelse som avsågs när texten skrevs. Hänvisningar till hela lagar och kapitel i förarbetena visar dåtidens innehåll. I lagtexten följer hänvisningar till andra lagar och EU-akter den valda dagen. Rättat: 18 artiklar i kapitaltäckningsdirektivet som prop. 2020/21:173 hänvisar till visades i lydelsen före värdepappersbolagsreglerna.

- 2026-12-23. Sidfoten i webbversionen och offlinefilen är kortare. Hänvisningen till originalkällorna finns kvar.

- 2026-12-22. Länkarna till Bankrätt följer portalens nya adress https://intenze1337.github.io/bankrattsportalen/ även i offlinefilen.

- 2026-12-20. Raden ”Svenska författningar” ovanför lagens namn har tagits bort i både webbversionen och offlinefilen.

- 2026-12-20. Tillsynslagen öppnas direkt med Bankrätts huvudmeny. SFS-numret länkar till lagens början. Äldre länkar, förarbeten och sparat material finns kvar.

- 2026-12-19. Tillsynslagen har fått samma kompakta rubrik, sökfält och kapitelutseende som LBF. Den stora bannern är borttagen i läsaren, jämförelsevyn och offlinefilen.
- 2026-12-19. Visningsnamn på lagar står i bestämd form i förarbetsförteckningen och i tabeller över bemyndiganden. Källdata och ordagranna utdrag är oförändrade.

## [2026-12-19.2]

### Tillagt

- Visa fotnoterna i det aktuella SFS-trycket med tryckt notnummer och sida. Följ urvalet vid lagcitat och infoga riktiga fotnoter i Word. Uppgifter om motstridiga CELEX-nummer i grundförfattningen ligger utanför citat och noter.
- Återläs en inklistrad JSON-kopia när webbläsaren spärrar filåtkomst i offlineläge. Samma konfliktkontroll gäller som vid filimport.

## [2026-12-19.1]

### Tillagt

- Citera stycken, punkter och led med länk till hela urvalet. Spara daterade kommentarer och avgränsade utdrag ur lagförslag, yttranden och överväganden som separata källtyper.
- Exportera sparade citat till Word (.docx) med länkar till läsvyn och originalet. Egna anteckningar har egen rubrik. Äldre säkerhetskopior kan fortfarande läsas in.
- Öppna daterade svenska ändringstryck på rätt sida. Se även äldre 7 kap. 6 och 6 a §§ i lagen om förvaltare av alternativa investeringsfonder.

### Rättat

- Ta hänsyn till när mellanliggande paragrafer tillkom i 6 kap. LBF och 8 kap. lagen om värdepappersmarknaden.
- Återge sju saknade definitionstermer i två CRR-utgåvor och håll rättelse- och ändringsmarkörer utanför brödtexten.

## [2026-12-19]

### Tillagt

- Sök på paragraf, stycke, punkt, led och läsarens radnummer. Fritext kan avgränsas till lagtext eller kommentarer. F3 och Skift+F3 växlar träffar.
- Läs definitionerna i 1 kap. 2 § vid valt datum. Fäst en andra lydelse eller öppna LBF intill via hänvisningar.
- Filtrera förarbetsförteckningen och gå från ändringsförfattningen till rätt lydelse.
- Kopiera en daterad läsvy, spara textrader med separat anteckning och säkerhetskopiera utdrag.
- Följ CRR-intervallet i 7 kap. 2 och 3 §§ inklusive artikel 12a. Utgångna nummer visar ändringsakt och äldre text.
- Nå lagtext och SFS-register även utan JavaScript.

### Ändrat

- Ogiltiga datum och saknade lydelser ger besked och väg till originalet. Namnlösa datumval i äldre länkar bevarar den tidigare ingången till framtida bestämmelser med en upplysning.
- Bakåt från en intern hänvisning återgår till länken i en lång paragraf. Kapitelrubriker och innehållsförteckning kan brytas på en smal skärm.
- Håll ihop det avstavade ordet ”finansmarknadsområdet” i Lagrådets yttrande om 1 kap. 6 § i 2014 års lagförslag.
- Hänvisningar till bl.a. aktiebolagslagen och äldre lydelser av fondlagen får tydligare källor. Import av anteckningar avbryts vid konflikt.
- Inställningarna erbjuder åter ljust och mörkt läge. Jul finns kvar som ett val.
