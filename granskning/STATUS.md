# Granskningsstatus för tillsynslagsläsaren

Senast uppdaterad 2026-12-11. Status avser `main` efter commit 4f04d35 (sammanslagning av PR 6). Den publicerade webbplatsen är byte-identisk med main för `app.js`, `data.js` och `index.html` (kontrollerat 2026-12-11).

Dokumentet är skrivet för den som ska avgöra om fler granskningar eller förbättringar behövs, till exempel ett annat AI. Det sammanfattar tio granskningskörningar som Claude (AI) gjort 2026-12-08–11, vad som rättats och vad som står öppet. Ingen post här innebär en godkänd juridisk granskning av en människa.

## Slutsats

1. Lagtexten, giltighetstiderna och rubrikerna är kontrollerade för alla 296 lydelser mot SFS-trycken. Webbvyn visar samma sak som granskningsindexet.
2. Förarbetskopplingarna är kontrollerade från två håll:
   - från läsaren till originalen: utdrag, sidor och avsnitt;
   - från originalen till läsaren: propositioner, betänkanden, lagrådsremisser, Lagrådets yttranden, utredningar och promemorior i fulltext, samt remissvar.
3. De fel som hittats är rättade (PR 1–6), utom de punkter som listas under *Öppet*.
4. Min bedömning: ingen ytterligare heltäckande granskning behövs nu. Det som återstår är:
   - en manuell kontroll som inte kan göras från granskningsmiljön (rkrattsdb, punkt Ö1);
   - en stickprovskontroll av de 678 sannolika EU-hänvisningarna (Ö2);
   - fyra kända förbättringar av gränssnittet eller datamodellen (Ö5–Ö8).
5. Den största kvarvarande risken är inte fel i nuvarande innehåll. Det är att nya ändringar i lagen inte förs in, eftersom underhållet är manuellt (Ö9).

## Vad som har granskats

| Körning | Omfattning | Resultat i korthet | Rättat i |
|---|---|---|---|
| 1 | 14 mindre ändringsärenden (2015:189–2026:1081), 29 lydelser | Lagtext och datum riktiga. Fel i avsnittsrubriker och sidor i SOU 2013:65, samt EUR-Lex-markörer i utdrag. | PR 1 |
| 2 | SFS 2020:1213, 42 lydelser | Lagtext riktig. Rubrikfel i nio lydelser med gemensam orsak (rubriker som ändrats genom ingressen). | PR 1 |
| 3 | Grundförfattningen 2014:968, 59 lydelser, prop. 2013/14:228, SOU 2013:65, Lagrådet 2014 | Lagtext riktig. Rubrikfelen systematiska. Lagrådet citerades från fel källa. | PR 1 |
| 4 | SFS 2021:481, 66 lydelser, prop. 2020/21:173, SOU 2020:12 | Lagtext och förarbeten riktiga. Inga nya rubrikfel. | – |
| 5 | SFS 2026:1072, 100 lydelser, prop. 2025/26:253, promemorian EU:s bankpaket | Lagtext riktig. Två rubrikfel och saknade överordnade rubriker i 1 a kap. | PR 1 (delvis, se Ö5) |
| 6, 6b | Saknade passager: täckningslistan, 16 propositioner, 15 betänkanden | Systematisk lucka: regeringens uttalanden om att befintlig lag redan uppfyller nya direktivkrav kopplades sällan. | PR 1 (22 kopplingar) |
| 6c | Alla 1 336 utdrag mot originalen, 681 bilageträffar, Lagrådets yttranden | Utdragen riktiga. 91 par direktivartikel–paragraf ur parallelluppställningarna saknades. | PR 1 (tabellsamling) |
| 6d | Alla poster som då var sannolika, okända eller inte verifierbara | Två felkopplingar (6 kap. 7 §: artikel 65.3; 8 kap. 2 a §: 1 kap. 10 §). | PR 1 |
| 7 | Webbvyn (alla lydelser renderade) och alla 1 044 länkar | 1 261 av 1 262 sidlänkar rätt. 17 länkar till rättsdatabasen gav noll träffar. | PR 2 |
| 8 | Promemoria/utredning → lagrådsremiss → proposition → SFS, 16 ärenden | Kopplingarna till Lagrådet är fullständiga. En anmärkning var fel (1 a kap. 16–18 §§). | PR 3 |
| 9 | Alla 1 976 EU-hänvisningar: rätt rättsakt och rätt punkt | Ingen hänvisning är kopplad till fel akt. Fem förhandsvisningar visade fel artikel eller punkt. | PR 4, test i PR 5 |
| 10 | Överväganden utan paragrafkoppling, 35 utredningar i fulltext, 550 remissvar, 6 sambandspropositioner, 733 EU-ankare | Fyra saknade avsnitt och förarbeten till tre övergångsregler. Ett remissvar redovisades inte i propositionen. En sidhänvisning var fel. | PR 6 |

Läsaren efter körning 10, enligt `index.py`: 123 källor, 296 lydelser, 1 568 passager, 5 256 kopplingar och 286 maskinella observationer. Observationerna är upplysningar, inte fel, till exempel tabellrader på kapitelnivå.

## Rättat

- **PR 1:**
  - EUR-Lex-markörer, sidhuvuden och avstavningar borttagna ur utdragen;
  - paragraf- och avsnittsrubriker rättade efter SFS-tryck och propositioner, med rubrikhistorik per datum;
  - anmärkningar om fel i originalen;
  - 22 uttalanden om befintlig rätt kopplade;
  - tabellsamlingen (20 tabeller) införd.
- **PR 2:** 17 länkar till SFS-text och en sidlänk rättade. Granskningsindexet följer nu exakt vad webbvyn visar.
- **PR 3:** anmärkningen om Lagrådet vid 1 a kap. 16 § (2026:1072) rättad.
- **PR 4:** fem EU-förhandsvisningar rättade, bland annat artikel 21 → 121 i prop. 2020/21:36 s. 84 med anmärkning om felskrivningen.
- **PR 5:** ett automatiskt test som kontrollerar att varje EU-hänvisning pekar på den akt och den punkt som texten nämner.
- **PR 6:**
  - fyra propositionsavsnitt kopplade (prop. 2013/14:228 avsnitt 9.7 och 11.3, prop. 2025/26:253 avsnitt 5.6 och 6.1.4);
  - förarbeten till övergångsreglerna 2014:969 1 § och 10 § samt 2017:705 p. 2;
  - remissvar länkade i förarbetsförteckningen;
  - sidhänvisningen för A17 rättad.

Fel i originalen som läsaren inte återger, och som därför inte kräver någon ändring: prop. 2020/21:173 s. 139 hänvisar till ”SOU 2020:12 s. 49”, men rätt sida är s. 149.

## Öppet

Statusbeteckningarna betyder:

- **verifierad:** kontrollerad mot originalet;
- **sannolik:** stöds av automatiska kontroller men är inte läst en och en;
- **inte verifierbar:** originalet gick inte att nå.

| Nr | Punkt | Status | Varför öppen | Föreslagen åtgärd | Värde |
|---|---|---|---|---|---|
| Ö1 | 88 länkar till sju SFS-tryck på rkrattsdb.gov.se från före 2018: 140968, 140969, 150189, 150557, 170705, 171018 och 171151 | inte verifierbar | Servern svarar inte från granskningsmiljön (certifikat- eller anslutningsfel, senast 2026-12-11). Innehållet är kontrollerat mot lokala kopior, utom 2014:969. | Öppna t.ex. `https://rkrattsdb.gov.se/SFSdoc/14/140968.PDF` i en vanlig webbläsare. Om certifikatvarning eller fel visas: byt till en annan officiell kopia eller ange att länken kan ge varning. | Hög om felet finns hos läsarna, annars ingen |
| Ö2 | 678 EU-hänvisningar där rättsakten framgår av sammanhanget | sannolik | Inte lästa en och en. Alla har klarat tre automatiska kontroller (närmast nämnd akt, artikelns existens, punktens existens). | Läs ett slumpmässigt stickprov, t.ex. 100. Inga fel ger stöd för att låta status stå kvar. Ett enda fel motiverar att läsa alla. | Medel |
| Ö3 | Remissvar till sex äldre remisser (SOU 2013:65, PM sanktioner 2014, Några finansmarknadsfrågor 2016, Ds 2015:57, SOU 2016:45, Ds 2017:42) | inte verifierbar | Remissvaren är inte samlat publicerade. Sju svar som avsändarna själva publicerat är lästa och korrekt redovisade i propositionerna. | Begära ut remissvaren från Regeringskansliet (Finansdepartementet) om fullständighet krävs. | Låg: propositionerna redovisar remissutfallet och lagtexten är kontrollerad |
| Ö4 | Hemställan och framställan bakom A09, A14 och A16 | inte verifierbar | Inte separat tillgängliga. Propositionerna återger dem. | Ingen, om inte originalen behövs för ett visst ärende. | Låg |
| Ö5 | 1 a kap. (2026:1072) saknar två överordnade rubriknivåer | verifierad brist | Kräver ändring i gränssnittet, som bara visar en rubriknivå. | Stöd för flera rubriknivåer i `app.js`. | Medel |
| Ö6 | Lagrådets allmänna synpunkter 2014 gäller lagen som helhet | verifierad brist | Läsaren har ingen plats för kommentarer på lagnivå. | En sektion på lagnivå, t.ex. under förarbetsförteckningen. | Låg–medel |
| Ö7 | De 91 paren direktivartikel–paragraf ur parallelluppställningarna visas som tabellrader, inte som EU-kopplingar med artikeltext | verifierad brist | Valt i PR 1 för att inte skapa kopplingar som propositionen bara anger i tabellform. | Låt raderna öppna artikeltexten. | Medel för användarna, inget rättsligt fel |
| Ö8 | Kopplingar till tillsynsförordningen och värdepappersbolagsförordningen som bara nämns i kommentarer | inte prövat | Läsaren länkar förordningsartiklar i lagtexten men inte i förarbetstexten. | Samma länkning som för direktiven, med test som i PR 5. | Låg–medel |
| Ö9 | Aktualitet: nya ändringar i lagen efter SFS 2026:1081 | verifierad 2026-12-11 | Ingen senare ändringsförfattning hittades 2026-12-11. Registerkontrollen (`register.py`) kunde inte nå rkrattsbaser.gov.se från granskningsmiljön. | Kör `python granskning/register.py` från en miljö med åtkomst, regelbundet eller vid varje ny SFS. | Hög över tid |
| Ö10 | Tabellrader i `tabeller.js` som inte gäller tillsynslagen | inte korrlästa | Tolkade maskinellt ur PDF-text. Raderna om tillsynslagen är kontrollerade. | Korrläs bara om tabellsamlingen ska användas för andra lagar. | Låg |
| Ö11 | Om ett artikelnummer i en förarbetstext är rätt i sak, när punkten finns och texten passar | inte prövat utöver automatiska kontroller | Fem fel hittades och rättades i körning 9. Övriga förhandsvisningar har klarat kontrollerna. | Ingår i stickprovet under Ö2. | Låg–medel |

## Förbehåll om granskningen

- Granskningen är gjord av ett AI. Fynden bygger på maskinell textutvinning och manuell läsning av utvalda ställen. Varje rapport anger vad som faktiskt lästes.
- Den maskinella avsnittsindelningen av propositionerna bygger på typsnittsstorlek. Det fanns 22 luckor i numreringen, men ingen av dem dolde ett avsnitt i övervägandena som saknar koppling (körning 10).
- Skannade remissvar lästes med OCR utan svensk språkmodell. Det kan ge missade träffar i 15 dokument. Propositionernas redovisning av remissinstanserna fungerar som kontroll.
- En egen felräkning i körning 10 (17 i stället för 16 propositioner, en i stället för 22 rubrikluckor) rättades innan rapporten lämnades. Inga andra kända fel finns i rapporterna.

## Underlag

- **Granskningsrapporter:** körning 1–10, en per körning, med fynd, täckningslogg och egna förbehåll. Rådata finns i JSON och CSV, och granskningsverktygen för körning 1–9 finns som zip-fil. Allt ligger i ägarens Google Drive-mapp för granskningen. Mappen är privat och ingår inte i repot.
- **I repot:**
  - `granskning/index.py` bygger granskningsindexet;
  - `granskning/test_index.py` innehåller 12 tester, som körs av arbetsflödet *Kontrollera granskningsindex*;
  - `granskning/register.py` jämför med SFS-registret;
  - `granskning/README.md` beskriver metod och filformat.
- För en ny granskning: följ instruktionen i `granskning/README.md` och använd `utfall-mall.json`. Uppge commit-ID.

## Förslag på beslut

| Alternativ | Vad det ger | Vad det kostar eller offrar |
|---|---|---|
| A. Avsluta nu och åtgärda bara Ö1 och Ö9 | Läsarna får fungerande länkar, och lagen hålls aktuell | De 678 sannolika EU-hänvisningarna förblir obekräftade en och en |
| B. Som A, plus stickprov enligt Ö2 | Statistiskt underlag för de sannolika hänvisningarna, till låg kostnad | Ett fel i stickprovet utlöser en full genomläsning |
| C. Som B, plus gränssnittsförbättringarna Ö5–Ö8 | Bättre navigering och fullständigare rubriker | Kodändringar som kräver nya tester och en ny granskning av webbvyn |
| D. Ny oberoende granskning av ett annat AI eller en människa | Oberoende kontroll av att AI-granskningen inte har systematiska fel | Störst kostnad. Bör avgränsas, t.ex. till ett kapitel eller till körning 6:s kopplingsprincip |

Min rekommendation är B, följd av D i avgränsad form om läsaren ska användas som beslutsunderlag i tillsynsarbete. Rekommendationen ändras om stickprovet i Ö2 visar fel, om rkrattsdb-länkarna visar sig vara trasiga för läsarna, eller om en oberoende granskare hittar ett fel av en typ som körningarna 1–10 borde ha fångat.
