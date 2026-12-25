# Tillsynslagen i Bankrätt

> **Senaste version:** Ej taggad än.
> Versionshistorik: [CHANGELOG.md](CHANGELOG.md)

[Läs lagen och förarbetena](https://intenze1337.github.io/tillsynslagen-lasare/#tillsynslagen). Bankrätts meny leder tillbaka till portalen. Rotadressen, befintliga djuplänkar och offlinefilen fungerar som tidigare.

För oberoende granskning av innehållet: se [granskningsindexet](granskning/README.md). Det omfattar samtliga kapitel och historiska lydelser, uppdelat i källor, passager och spårbara kopplingar. Resultatet kan exporteras som JSON och CSV och jämföras mellan två versioner.

Under **Tabeller** finns propositionernas parallelluppställningar och rättsdatablad samt EU-rättsakternas jämförelsetabeller. Vid varje paragraf visas de tabellrader som avser den.

[Parallelluppställningar i Bankrätt](https://intenze1337.github.io/bankrattsportalen/#parallelluppstallningar) använder samma underlag i `tabeller.js`. Välj LBF, tillsynslagen eller förvaltningslagen för att se rader med hänvisningar till lagen. Avmarkera kryssrutan för att läsa hela tabellen. **Samtliga** omfattar också de svenska jämförelsetabellerna och länkar till originalet när tabellrader saknas.

## Tester och publicering

GitHub Pages ska visa grenen `gh-pages`. Varje ändring på main testas av arbetsflödet [Kontrollera granskningsindex](https://github.com/IntenZe1337/tillsynslagen-lasare/actions/workflows/granskning.yml), som kör proven i `granskning/`. När alla är gröna flyttar jobbet **Publicera** `gh-pages` till samma commit, jämför webbplatsen med den testade versionen och öppnar den i Chromium och WebKit. Faller ett test ligger den tidigare versionen kvar. Publiceringen är gemensam för alla fyra kodförråden och beskrivs i [portalens dokumentation](https://github.com/IntenZe1337/bankrattsportalen/blob/main/dokument/drift.md). Flytta inte `gh-pages` för hand.

## Läsfunktioner 2026-12-19

Prova **Tillsynslagen 5:2**, **11:1 andra stycket**, **1 kap. 2 § första stycket punkt 7 led a** och **1:2 rad 2**. Ett radnummer anger en rad i läsarens källstruktur. **Citera** visar hela paragrafen, enskilda rader, stycken, punkter och led. En punkt kan sträcka sig över flera rader. Kontrollera alltid avgränsningen i SFS-originalet.

Välj **Citera kommentaren** för den visade kommentaren eller ett tidigare förarbete. När säkert avgränsade originalutdrag ingår kan du även välja andra författningskommentarer, lagförslag, Lagrådets yttrande och regeringens överväganden. Källtypen, propositionen och sidan följer med. Läsdatumet hör till läsvyn. En tidigare kommentar kan gälla en annan SFS än den visade lagtexten.

Välj **Fäst intill** för ett separat datum och en egen sökruta. Välj **Kopiera läsvy** för en länk utan anteckningar. Den andra rutan kan också öppna LBF i Bankrätt via de understrukna laghänvisningarna. Den funktionen och utgivarnas original kräver uppkoppling. Datum anges med `?lydelse=2026-12-18` och enskilda rader med `&rad=2` före paragrafens vanliga ankare.

Under **Sparat** finns JSON-kopia, återläsning, Word (.docx), tidigare Word-kompatibel HTML och flikens senaste uppslag. Säkerhetskopian och Word-filerna innehåller även egna anteckningar. Kontrollera innehållet innan du delar en fil. Överskrivningskonflikter stoppar importen.

Om webbläsaren spärrar filåtkomst utan nät kan du under **Sparat** välja **Klistra in en JSON-kopia i stället**. Klistra bara in din egen säkerhetskopia. Ingen text förs till en extern tjänst.

**Fotnoter i SFS-trycket** finns vid berörda lagrum. En not vid paragrafnumret hör till hela paragrafen. En not inne i texten följer med vid urval av just den delen. Word numrerar noter per dokument och visar originalets SFS, sida och notnummer i varje fotnot. Noterna i SFS-tryckens inledning avser författningen som helhet. De läses i originalet. **Tabeller** är ett eget register över bl.a. parallelluppställningar i propositioner och jämförelsetabeller i EU-akter. De är inte en del av citatet ur lagen eller författningskommentaren.

**Förarbetsförteckningen** kan filtreras. Antalen gäller läsarens egna poster. En direktlänk som `#sfs-2021-481` öppnar en registerpost. Äldre omnumreringar, senare motiv och avvikelser behöver fortfarande bedömas i originalkällorna.

Läsarens svenska hänvisningsutdrag ligger i `law-citations-data.js` och `hanvisningar.js`. De senare är ett daterat komplement från Riksdagen, SFS 2014:981 och SFS 2014:991. I `law-citations.js` finns gränsdatum för äldre SFS-tryck och rättelser för termer i CRR artikel 4. Kontrollera dessa vid ny källimport. Behåll skillnaden mellan uppslagets datum och datumet för ett externt utdrag. Återbygg offlinefilen efter ändringar enligt granskningsindexets instruktioner.

`akter.js` kompletterar med länkar till hela lagar, kapitel och EU-akter samt med hänvisningarna i förarbetena. Filen skapas av `python granskning/hanvisningar.py ../bankrattsportalen --cache MAPP`, som läser hänvisningarna med portalens verktyg och hämtar texterna från riksdagen och EU:s publikationsbyrå. Skapa om den när `data.js` ändras. Mål som inte finns i källan länkas inte utan skrivs ut. En paragraf utan lagnamn länkas bara när det säkert framgår vilken lag som avses. Sådana hänvisningar, skrivfel i källan och andra särfall har lästs i sitt sammanhang och står i `granskning/hanvisade.py`. En rad där som inte längre träffar källtexten stoppar körningen. `OWNERS` i samma fil anger vilken paragraf ett ensamt "första stycket" avser i förarbeten till andra lagar och i yttranden över en lagrådsremiss.

En hänvisning avser bestämmelsen vid den tidpunkt då texten skrevs. Förarbeten visar därför dåtidens lydelse. I lagtexten följer hänvisningen den valda dagen, om inte lagen låser rättsakten till en viss lydelse. `python granskning/euartiklar.py ../bankrattsportalen --cache MAPP` hämtar de citerade EU-artiklarna i varje utgåva sedan 2014 till `law-citations-data.js`. `python granskning/svenska_lydelser.py ../bankrattsportalen --cache MAPP` skapar `svenska-lydelser.js` med andra lagars paragrafer i de lydelser som har gällt, enligt `granskning/svenska-lydelser.json`. Innehållet i andra lagars kapitel hämtas av portalens `verktyg/aldre_innehall.py`: kör först `granskning/hanvisningar.py` med `--behov FIL`, sedan portalens skript med filen och till sist `hanvisningar.py` igen.

`granskning/forarbetssidor.py` länkar sidor och avsnitt i propositioner, till exempel "prop. 2006/07:5 s. 356 ff." och "avsnitt 7.6". En sida hämtas bara om den bär det tryckta sidnumret. Stycken och punkter utan paragraf ("andra stycket 2") länkas av `partLinks` i `law-citations.js`. De avser den egna paragrafen, om inte en bestämmelse följer direkt efter eller står omedelbart före.

`granskning/test_olankade.py` söker efter hänvisningar som står utan länk. Sökningen i `olankade.js` är fristående från koden som skapar länkarna. Det som inte kan länkas står i testets undantagslista med skälet.

En författningskommentar visar lydelsen den dag lagen trädde i kraft. Propositionens skäl och Lagrådets yttrande visar lydelsen dagen före, eller den första lydelsen om bestämmelsen var ny. Går den lydelsen inte att hämta anges vilken som visas och om paragrafen har ändrats därefter. `granskning/utdrag.json` innehåller paragrafer ur lagförslagen i lagrådsremisserna och ur FFFS. De förra är märkta som förslag.

För intervallet i 7 kap. 2 och 3 §§ innehåller `crr-intervall.js` en förteckning över svenska CRR-konsolideringar från 2013-06-28 till 2027-01-01. Uppslaget återanvänder texter i `law-citations-data.js` när de stämmer med berörd utgåva. Textjämförelsen bortser från blanksteg och ändringsmarkörer. Kontrollera artikelnummer, artikelankare och texter mot nya konsolideringar i EUR-Lex innan förteckningen utökas. Tillämpningsdatum kan ligga mellan två konsolideringar. Kontrollera då även ändringsakten.
