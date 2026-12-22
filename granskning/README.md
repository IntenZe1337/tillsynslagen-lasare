# Oberoende granskning av tillsynslagsläsaren

Aktuell status, vad som har granskats och vad som står öppet finns i [STATUS.md](STATUS.md).

Indexet går att återskapa från samma filer som den publicerade läsaren använder. Ingen separat lista över läsarens kopplingar behöver underhållas. Den oberoende kontrollistan från SFS-registret underhålls separat.

## Kör granskningen

Med Python 3.10+ och Git, utan externa Python-paket:

```sh
python granskning/index.py
python -m unittest discover -s granskning -v
python granskning/index.py --mot tidigare/index.json
```

Bytet av underlag granskas med `--mot`: spara föregående `index.json` eller använd en tidigare commit från och med införandet av granskningsindexet. `andringar.json` innehåller tillagda, borttagna och ändrade poster, med före- och eftervärden. Första körningen är utgångspunkten. Kontroll av arbetskopian fungerar även när ändringarna ännu inte är införda. SHA-256 för indata finns alltid med; commit-ID anges för en oförändrad arbetskopia.

### Filer till granskaren

| Fil | Innehåll |
|---|---|
| `index.json` | Alla lydelser, källor, passager och kopplingar med stabila ID:n. Innehåller läsarens lagtext och utdrag, beteckningar och originalhänvisningar. |
| `kapitel/<kapitel>.json` | Läsvänliga granskningspaket per kapitel, t.ex. `5.json`, `5a.json`, `5b.json`. |
| `kallor.csv`, `lydelser.csv`, `passager.csv`, `kopplingar.csv` | Samma register i tabellform, semikolon och UTF-8. Filtrera `kopplingar` på lydelse för att hitta källan; filtrera på passage för att hitta de lydelser som den används vid. |
| `tackning.csv` | Separat granskningskö som även visar förarbeten utan paragrafkoppling. En rad är en grund för kontroll, inte nödvändigtvis ett unikt dokument. |
| `sammanfattning.json` | Omfattning, fingeravtryck för källfilerna och avvikelser som går att upptäcka maskinellt. |

Propositionernas parallelluppställningar ligger i `tabeller.js` och visas i läsaren under **Tabeller** och vid varje paragraf. I indexet blir varje tabellrad som nämner tillsynslagen en passage av typen `Parallelluppställning`, kopplad till den lydelse som ärendet gav paragrafen. Utredningars och promemoriors tabeller avser förslag med egen numrering och knyts inte till lydelser. Tabellerna är tolkade maskinellt ur PDF-textlagret; rader om tillsynslagen i propositionerna är kontrollerade mot originalen, övriga rader är inte korrlästa. Lydelser kan ha `rubrikhistorik` när en rubrik ändrats genom ingressen utan att paragrafen ändrats, och `textlank` när en omnumrerad paragrafs text står i ett tidigare tryck. Indexet följer det läsaren visar för varje lydelse. Ett avsnitt i överväganden som redan visas genom författningskommentarens avsnittspanel kopplas inte en gång till (observationen `avsnitt_visas_via_kommentarens_panel`). Den ursprungliga kommentaren från 2014 och dess förarbeten kopplas också till senare lydelser där läsaren visar den, med `visas_som`. Tabellrader kopplas till alla lydelser där läsaren visar dem. Passager har `sammanfattning` när läsaren visar en egen sammanfattning i stället för ett citat och `anmarkning` när läsaren lämnar en upplysning.

Testerna kontrollerar också EU-hänvisningarna mekaniskt. Varje artikel i en förhandsvisning ska finnas. En akt som namnges direkt efter hänvisningen (”… i kapitaltäckningsdirektivet”) ska vara den länkade akten. En hänvisad punkt (t.ex. 108.3) ska finnas i den visade lydelsen. Undantag görs bara för en förhandsvisning med en granskad anmärkning (`correction`). Kontrollerna säger inget om att artikeln är rätt i sak.

En koppling visar vad läsaren gör, inte att den juridiska kopplingen är riktig. `sida_fran` och `sida_tom` återger läsarens sidangivelse; `sidparameter_i_lank` är PDF-länkens sidparameter och kan skilja sig från dokumentets tryckta sidnummer. Vissa lagrådsyttranden nås indirekt från propositionens sida. Paragrafnivå används för övergångsregler när läsaren inte knyter regeln till en enda lydelse. Aldrig ikraftträdda lydelser får ingen datumstyrd direktlänk. Se paragrafens historik i stället. Ett utdrag kan ha kortats av i läsaren; verifiera mot originalet.

### Gör två olika kontroller

1. **Riktighet, från läsaren till originalet.** Kontrollera lydelse och datum, ordalydelse, locator, avsändare och vad hänvisningen faktiskt gäller. Granska om hänvisningen är uttrycklig eller tillagd, och om utsagan hör till den aktuella lydelsen eller beskriver annan rätt. Börja med ändrade rader och poster i `observationer`.
2. **Täckning, från originalet till läsaren.** Utgå från SFS-registrets lagar, propositioner, utskottsbetänkanden och riksdagsskrivelser. Läs i respektive ärendes beredningsavsnitt och följ relevanta hänvisningar till SOU, Ds, lagrådsyttranden och annat underlag. Välj ett kapitel eller en ändring; dokumentera exakt vilka original och avsnitt som faktiskt har genomgåtts. En efterföljande proposition kan vara relevant även om den inte ändrar bestämmelsen. Den ska inte redovisas som motiv till en äldre lydelse.

Skilj mellan **ej granskad**, **granskad utan relevant passage**, **rätt kopplad**, **saknad passage**, **felaktig koppling** och **ej verifierbar**. Indexet tillskriver inga poster en godkänd juridisk granskning. Förteckningen över kompletterande material är en startlista, inte en utfästelse om att alla förarbeten är kända.

### Förslag på instruktion till ett annat AI

> Kontrollera valda lydelser och källpassager mot officiella original. Kör riktighetskontrollen och täckningskontrollen separat. Redovisa varje fynd med commit-ID eller indatafingeravtryck, paragraf, SFS, kopplings-ID om det finns, källan, tryckt sida eller avsnitt och direktlänk. Citera endast så mycket som behövs. Ange vilka källavsnitt som faktiskt har granskats och vad som inte gick att nå. Skilj lagrådsförslag, regeringens motiv, riksdagens antagna lydelse och senare uttalanden. Ändra inga filer.

Spara resultatet separat, t.ex. enligt `utfall-mall.json`; ett AI:s slutsats ska inte skriva över läsarens data. Granskningen är knuten till den commit eller de fingeravtryck som anges i resultatet.

## Offlinefilen

`offline.html` byggs av `index.html` och de filer sidan laddar: `python granskning/bygg_offline.py`. Testerna kontrollerar att filen är byggd från aktuella källfiler.

## Uppdatera omfattningen

Den oberoende baslinjen `sfs-register.json` speglar [Regeringskansliets ändringsregister](https://rkrattsbaser.gov.se/sfsr?bet=2014%3A968) för lagen (2014:968). Där anges 18 poster vid införandet av indexet, inklusive grundförfattningen och förordningen som satte 6 kap. 5 § i kraft. Kör `python granskning/register.py` för att jämföra med det offentliga registret. Med `--uppdatera` skrivs den nya baslinjen; kontrollera diffen och lägg till rätt källa och lydelse i läsaren innan ändringen förs in. Ett uteblivet svar eller ändrat HTML-format räknas inte som att registret är oförändrat.

Inga privata dokument ingår. Granskningsverktyget kör inte JavaScript; det läser uttryckliga datadeklarationer ur källfilerna. Om strukturen ändras måste exporten och testerna uppdateras samtidigt.

I GitHub-repot bygger arbetsflödet **Kontrollera granskningsindex** exporten och kör testerna vid ändringar. Under körningen i Actions finns zip-artefakten `tillsynslagen-granskningspaket`. Vid manuell körning går det att även jämföra med det aktuella offentliga SFS-registret.

Arbetsflödet **Källkontroll** gör registerjämförelsen varje morgon. Vid en avvikelse eller ett källfel som kvarstår efter två omprov blir körningen röd. Kontrollen omfattar registerposterna, inte lagtexten.
