# ⛳ Himmerland Golf – scorekort

Statisk scorekort til **2 runder golf for 2 spillere à 18 huller** efter Himmerland-husreglerne,
plus **et frit antal selvbeskrevne aktiviteter**. Der kan køre **så mange turneringer man vil** med
den samme opsætning. Alt ligger i én fil (`index.html`) uden byggetrin — hostes på `golf.vejleaa.dk`.

## Hvad siden kan

**Golf (runde 1 og 2)**

| Regel | Sådan er den bygget ind |
|---|---|
| 3 mulligans – drive, jern, putt | Afkrydsning pr. spiller pr. runde, med valgfrit hulnummer. Siden viser hvad der er tilbage. |
| 1 gimmie putt pr. runde | Samme afkrydsning, én pr. spiller pr. runde. |
| 3-putt = ingen køller på næste hul | Sæt hak ved “3-putt”, og næste hul får automatisk mærket 🚫 *Ingen køller*. |
| PAR = dametee på næste hul | Beregnes ud fra score vs. par (par eller bedre) og vises som 🏌️‍♀️ *Dametee* på næste hul. |
| 3 sejre: For 9, Bag 9, hele runden | For 9/Bag 9 afgøres på flest vundne huller. Hele runden afgøres på **enten** færrest netto slag **eller** flest Stableford-point — vælges pr. runde under *resultat*. 1 point hver. |
| 9 udtrukne huller | “Træk 9 huller” trækker tilfældigt — eller tryk på et hulnummer for at vælge manuelt. Flest vundne af dem giver 1 ekstra point. |
| Slagtilskud (handicap) | Den ene spiller kan få ekstra slag — fordelt jævnt over runden med ét tryk, eller sat hul for hul med “+ slag”-chippen. Hul, For 9, Bag 9 og hele runden afgøres derefter på **netto**. Højst 4 slag på ét hul. |
| Stableford | Hvert hul giver point efter netto score — 2 for par, 3 for birdie, 4 for eagle, 1 for bogey, 0 for dobbeltbogey eller værre. Pointene står ved hver score. |
| Fødderne (afløser rebet) | Hver spiller har et antal fødder til frit drop på runden. Totalen sættes øverst i runden, forbruget noteres på hvert hul, og resten står ved regelforbruget — gul ved nul, rød hvis der er brugt for mange. |

**Turneringer** – hver turnering er sit eget scorekort med navn, dato, to spillere, 2 runder og sine
egne aktiviteter. Skift mellem dem i vælgeren øverst på siden; de gamle bliver liggende med deres
resultater. *Kopiér opsætning* starter en ny turnering med samme spillere, par-tal og aktiviteter, men blanke
scores og resultater. Hver turnering har sin egen synk-kode, så flere kan køre side om side.

**Aktiviteter** – tilføj og fjern så mange I vil (op til 40). Titel, beskrivelse og begge spilleres
resultat skrives direkte på siden, og vinderen vælges med en knap. Skal der være aktiviteter for
hver dag, navngives de bare derefter — fx “Dag 1 – petanque”.

**Handicap** – er der forskel på spillernes niveau, gives den ene ekstra slag. Uden tilskud afgøres
alt på rå score, præcis som før.

**Stableford** – pointene beregnes automatisk på hvert hul ud fra netto score og vises ved siden af
slagene. Hele runden kan afgøres på point i stedet for slag, hvilket lægger loft over hvad et enkelt
dårligt hul koster.

**Pointregnskab** – 4 point pr. runde (altså 8 fra golfen) plus 1 point pr. aktivitet. Totalen
følger antallet af aktiviteter og står nederst i stillingen. Uafgjort deler pointet ½–½, og
stillingen står altid øverst på siden.

Derudover: par kan justeres pr. hul, noter pr. runde, print/PDF, og eksport/import af hele
turneringshistorikken som JSON (import lægger turneringer oveni i stedet for at overskrive).
Siden følger telefonens lyse/mørke tilstand.

## 🎲 Mexico – terningspil

`public/mexico.html` er et selvstændigt terningspil til **et vilkårligt antal spillere på én telefon** –
telefonen erstatter raflebægeret og sendes rundt om bordet. Ingen opsætning, virker offline, og det
igangværende spil gemmes i browseren så en genindlæsning ikke koster runden. Ligger på
`golf.vejleaa.dk/mexico.html`.

| Regel | Sådan er den bygget ind |
|---|---|
| To terninger, højeste er tierne | 5 og 3 vises som **53**. |
| Mexico (2 og 1) slår alt, derefter par 66–11, derefter 65…31 | Rangordenen er indbygget, og Mexico stopper turen automatisk. |
| Startspilleren slår op til 3 gange og sætter loftet, dog mindst 2 | Loftet vises for de øvrige med hvem der satte det, og turen stopper selv når loftet er nået. |
| Laveste slag mister ét liv; ved delt laveste taber alle de laveste | Alle med rundens laveste slag mister liv. |
| Tab mod Mexico koster 2 liv | Kan sættes til 1 under opsætningen. |
| Vinderen (højeste slag) starter næste runde | Ved delt højeste starter den af dem der slog først. |
| Sidste spiller med liv vinder | Ryger alle tilbageværende ud i samme runde, får de ét liv hver og spiller en afgørende runde. |

Liv pr. spiller vælges under opsætningen (standard 6). *Fortryd* starter den aktuelle runde forfra
eller går en runde tilbage, og *Nyt spil med samme spillere* lader vinderen starte.

**Skru**: tryk *Skru* i stedet for *Slå* for at ryste bægeret på den særlige, berusede måde. Terningerne
snurrer længere og vildere med snurre-lyd og hik, og der råbes "Skru!". Det ændrer ikke slaget og tæller som
et almindeligt slag. Statistikken ved spilslut tæller antal skru.

**Fejring af vinderen** når spillet er slut: skærmen går i sort med trommehvirvel og "Og vinderen er…",
navnet smækkes ind i guld med airhorn, fyrværkeri, konfetti og vibration (Android), kommentatoren råber
"Campeón" mens talesyntesen siger "Tillykke <navn>, du er Mexico-mester!", publikum synger "Olé, olé olé
olé", og til sidst kommer podiet med guld, sølv og bronze og en kampstatistik (runder, liv tilbage, antal
Mexico'er, første ud). Et tryk på skærmen springer fejringen over. Podiet og statistikken bliver stående i
resultatkortet, og historikken viser sølv og bronze.

**Slagstatistik**: hvert slag tælles på tværs af spil og vises under historikken – antal slag, Mexico'er og
par mod det forventede (Mexico 5,6 %, par 16,7 %), fordelingen af alle 21 udfald med søjler og en streg for det
forventede, og pr. spiller. Terningerne trækkes med `crypto.getRandomValues`, så statistikken er til at se, om
noget afviger. *Nulstil slagstatistik* tømmer den.

**Historik** gemmes på telefonen: hvert færdigt spil med tidspunkt, vinder, antal runder og
placeringer (rækkefølgen spillerne røg ud i), samt en samlet rangliste: hver placering giver lige så mange point som
placeringen (1. plads 1 point, 5. plads 5 point), og færrest point fører. Ved siden af står antal spil,
gennemsnitsplacering og sejre. Ryger flere ud i samme runde, deler de placeringen. Fortrydes den sidste runde, fjernes spillet fra historikken igen. *Ryd historik* sletter
alt. Rundeforløbet i det igangværende spil viser alle runder med *Vis alle* når der er mange.

Par lyser lilla med et *PAR*-mærke på terningerne, i turkortet, i stillingen og i resultatet, så de
ikke forveksles med almindelige slag. Der er raflelyd når der slås – terningerne rasler i læderbægeret, og bægeret slås i bordet (se `rafle.js`; lavet
med Web Audio, ingen lydfiler), og udbrud på skærmen og via telefonens talesyntese: **Ecuadooooooor!** ved Mexico (råbt langsomt og
trukket ud, som en sydamerikansk
fodboldkommentators "GOOOOOL": en syntetisk stemme holder ordet i otte sekunder med voksende styrke og
vibrato, stadionekko og publikum under, mens talesyntesen siger det med latinamerikansk stemme), **Ohh no!** ved 31, **Not good** ved 32, og **Farvel <navn>** når en spiller ryger ud. Højttaler-knappen øverst slår lyd og råb til og fra, og valget huskes.

## 🎲 10.000 – terningspil

`public/10000.html` er terningspillet 10.000 for **et vilkårligt antal spillere på én telefon**, bygget på samme
måde som Mexico: ingen opsætning, virker offline, det igangværende spil gemmes i browseren, og der er link
mellem de to spil i sidefoden. Ligger på `golf.vejleaa.dk/10000.html`.

| Regel | Sådan er den bygget ind |
|---|---|
| Seks terninger. 1 = 100, 5 = 50 | Terninger der giver point lyser grønt og er valgt på forhånd; tryk for at fravælge. |
| Tre ens = øjne × 100, tre 1'ere = 1000 | Fire, fem og seks ens i ét slag giver ×2, ×4 og ×8. |
| Tre par i ét slag og lige række 1–6 | Standard 500 og 1000, begge kan ændres under opsætningen. |
| Kæde: tre ens og derefter samme øjne i slaget lige efter fordobler | Hver ny terning med kædens øjne fordobler kædens værdi: 3 × 3 = 300, én 3'er i næste slag 600, to 3'ere 1200, én 3'er i slaget efter 2400. Kæden vises i turkortet, matchende terninger lyser lilla, og der råbes ×2/×4. Et slag uden match bryder kæden, men værdien beholdes. Kæden stopper når alle terninger er brugt. |
| Alle seks terninger brugt = frit slag | Man slår igen med alle seks og beholder pointene ("FRIT SLAG!"). Man kan ikke banke, når alle terninger er brugt, heller ikke hvis udvalget ville bruge dem alle – *Bank* er låst, og noten siger hvorfor. |
| Død tur = ingen point i slaget | Turens point mistes, og turen går videre af sig selv ("DØD TUR!"). |
| Åbningskrav (standard 350) | Første gang man banker skal turen give mindst kravet, ellers er *Bank* låst. Kan sættes til intet krav. |
| Minimum pr. tur (standard intet) | Når man er på tavlen, skal turen give mindst minimumskravet for at kunne banke. Sættes under opsætningen. |
| Mål (standard 10.000) og slutspil | Når en spiller passerer målet, får de øvrige én tur mere. I den tur skal hver af dem overgå det højeste pointtal på tavlen for at kunne banke; ellers må de slå videre. Højeste total vinder, ved lige stilling den der nåede målet først. |

*Bank* lægger turens point på tavlen. Stillingen sorteres efter point ved hver bankning, så nummer 1 altid står
øverst, og turkortet viser hvem der er næste. *Rækkefølge* åbner et panel, hvor spillerne kan flyttes op og ned i
spillerækkefølgen midt i spillet (ikke i sidste runde); under opsætningen flytter pilene ved navnene på samme
måde. *Fortryd* (øverst ved stillingen, langt fra Slå og Bank, så den ikke rammes, når telefonen gives videre) starter den aktuelle tur forfra eller går en tur tilbage – det sidste efter en bekræftelse – og *Nyt spil med samme spillere* lader
vinderen starte. Der er raflelyd, kasse-lyd ved bank, udbrud på skærmen og
via talesyntesen, og fejring af vinderen med konfetti og "Tillykke <navn>". Mellemrum slår, B banker.
Terningerne trækkes med `crypto.getRandomValues`.

## 🌐 Terningspillene online – Mexico og 10.000 i eget tempo

`public/spil.html` er lobbyen for online spil: **ét login** (Google eller e-mail/kodeord) giver adgang til begge
spil, og historik og statistik følger med på tværs. Spillene ligger i Firestore (samme projekt og database som
golf-scorekortet, samlingen `terningspil`), hver spiller spiller på sin egen telefon, og turen går videre, når
man har spillet – i dag, i morgen eller i næste uge.

**Sådan spiller man**
1. Log ind på `golf.vejleaa.dk/spil.html`. Navnet kan ændres i lobbyen.
2. *Nyt spil*: vælg Mexico eller 10.000 og indstillingerne (liv/straf, eller mål, åbning, minimum, tre par, lige
   række). Sæt kryds ved medspillere fra vennelisten (alle, der har logget ind før), eller send koden/linket fra
   venteværelset til dem, der skal med. Ejeren trykker *Start spillet*, når alle er inde.
3. *Dine spil* viser hvad der venter på dig ("Din tur" øverst), hvem der er på i de andre, og hvor længe der er
   ventet. *Spil* åbner spillet i den kendte spilside med `?spil=ID`; kun den, der har turen, kan slå, de andre
   følger med live. Bjælken øverst viser hvis tur det er, og *Lobby* går tilbage.
4. Har en spiller ikke taget sin tur i **3 dage**, kan de andre trykke *Spring turen over*: i Mexico tæller
   slaget som 31, i 10.000 giver turen ingen point.
5. Når spillet er slut, ligger det under *Historik* med placeringer, og *Statistik* tæller spil, sejre og point
   (1. plads 1 point, 5. plads 5 – færrest point fører, som i Mexicos rangliste), samlet og pr. spil.

**Administrator og standardværdier.** Den første, der trykker *Bliv administrator* i lobbyen, får rollen
(dokumentet `indstillinger/admin` kan kun oprettes, når det ikke findes). Administratorer ser kortet
*Administration*, hvor standardværdierne for nye spil sættes (Mexico: liv og straf; 10.000: mål, åbning,
minimum, tre par, lige række) og gemmes i `indstillinger/standard`. Formularen *Nyt spil* er udfyldt med dem hos
alle, og de kan stadig ændres i det enkelte spil. Administratorer kan give rollen til andre fra vennelisten; der
skal altid være mindst én.

I Mexico kører næste runde af sig selv online (rundens resultat står i rundeforløbet), og fortryd, omkamp og den
lokale historik/slagstatistik er slået fra – de hører til spil på én telefon. De almindelige spilsider uden
`?spil=` virker som før, også uden net.

**Push-beskeder** ("det er din tur", "spillet er i gang", "spillet er slut") sendes af Cloud Functionen i
`functions/index.js`, som reagerer på ændringer i `terningspil` og sender til de tokens, spillerne har gemt med
*Slå beskeder til* i lobbyen. `public/firebase-messaging-sw.js` viser beskeden og åbner spillet ved tryk. På
iPhone virker beskeder kun, når siden er lagt på hjemmeskærmen (iOS 16.4+).

**Automatisk udrulning af regler og functions.** `.github/workflows/firebase.yml` udgiver `firestore.rules` og
`functions/` til Firebase, hver gang de ændres på den gren, siden udgives fra – så ingen skal køre kommandoer.
Det kræver én hemmelighed i repoet, sat én gang: Firebase Console → Project settings → Service accounts →
*Generate new private key* (en JSON-fil hentes), og derefter GitHub → repoet → Settings → Secrets and variables →
Actions → *New repository secret* med navnet `FIREBASE_SERVICE_ACCOUNT` og hele filens indhold som værdi.
Mangler hemmeligheden, springer arbejdsgangen udrulningen over og skriver det i kørslens opsummering.
Reglerne udgives altid; Cloud Functions kræver desuden, at tjenestekontoen har rollen *Service Account User*
(Google Cloud Console → IAM → tjenestekontoen fra nøglen → Edit → Add role). Mangler den, fejler kun det trin,
kørslens opsummering siger det, og den udgave af funktionen, der allerede kører, er ikke berørt.
Den kan også startes manuelt under Actions → *Udgiv Firestore-regler og functions* → Run workflow.

**Opsætning i Firebase (én gang)**
1. *Authentication → Sign-in method*: slå **Google** og **Email/Password** til.
2. *Authentication → Settings → Authorized domains*: `golf.vejleaa.dk` og `cvejleaa.github.io` (skulle være der fra golf-synken).
3. Regler: udgives automatisk af arbejdsgangen ovenfor. Manuelt: fra en mappe med repoet (fx Cloud Shell:
   `git clone -b claude/himmerland-golf-scorecard-7g3jkj https://github.com/cvejleaa/Himmerland.git && cd Himmerland`)
   kør `firebase deploy --only firestore:rules`. `firebase.json` peger på databasen `golf`, og `firestore.rules` dækker `spil`,
   `brugere`, `terningspil` og `indstillinger`.
4. Push: *Project settings → Cloud Messaging → Web configuration → Web Push certificates → Generate key pair*, og
   sæt nøglen som `vapidKey` i `public/firebase-config.js`. Cloud Functions kræver Blaze-planen (betaling slået
   til; forbruget her ligger langt under det gratis niveau): `cd functions && npm install`, derefter
   `firebase deploy --only functions`. Funktionen ligger i europe-west4, som hører til databasens placering eur3;
   klager deployet over placeringen, rettes `region` i `functions/index.js` til den region, fejlen nævner. Uden functions
   virker alt andet – der kommer bare ingen beskeder.

Datamodel: `brugere/{uid}` (navn, e-mail, push-tokens) og `terningspil/{id}` (type, indstillinger, spillere, status
`venter`/`igang`/`slut`, `tur` = uid'et der har turen, `state` = hele spiltilstanden, `rev`, placeringer). Reglerne
lader kun spilleren med turen skrive under spillet, deltagerne skrive efter 3 dages stilhed, ejeren starte og
slette, og alle indloggede finde ventende spil på koden.

## 🧩 Sudoku – dagens udfordring og træning

`/sudoku.html` har to dele:

- **Træning** i fem sværhedsgrader – *Let*, *Mellem*, *Svær*, *Ekspert* og *Ekstrem*. Tæller kun i ens egen statistik.
- **Dagens sudoku** – samme opgave til alle, ét forsøg pr. dag, med fælles highscoreliste.

| Regel | Sådan er den bygget ind |
|---|---|
| Hver opgave har præcis én løsning | `public/sudoku.js` laver en fuld løsning, fjerner tal i symmetriske par og tjekker for hvert par, at løsningen stadig er entydig. Ingen server, ingen opgavebank – en opgave tager typisk under 10 ms. |
| Sværhedsgrad efter løseteknik | En menneskelignende løser spiller banen igennem med noter (`Sudoku.profile`). Hver gang den går i stå, registreres et svært øjeblik med den sværeste teknik, der skulle til (låste kandidater 1, par 2, trippel/X-wing 3), og hvor mange felter der stadig var tomme. Kan ingen teknik hjælpe, måles prøv-og-se: hvor mange træk før det forkerte af to tal kører fast (vægt 2–4,5). Score = Σ vægt × (0,5 + tomme/51). *Let*: kun singler, mindst 34 givne. *Mellem*: kun singler. *Svær*: mindst 2 svære øjeblikke, højst par, score 2–6. *Ekspert*: score ≥ 6,5, første svære øjeblik med mindst 27 tomme felter, og mindst 3 svære øjeblikke eller prøv-og-se på mindst 5 træk. *Ekspert* (version 3): desuden score ≤ 16 og prøv-og-se på højst 12 træk. *Ekstrem* (kode `X-…`, kun i træning): samme grundkrav som Ekspert, men score ≥ 20 eller prøv-og-se på mindst 15 træk; baner mellem de to grænser bruges ikke. Hvert spil husker sin generator-version: dagens baner før 23.11.2026 er version 1, til og med 26.11.2026 version 2, derefter version 3, og træningskoder giver samme plade som dengang, de blev spillet. Gamle ekspert-koder fra version 2, der hører til Ekstrem (fx `E-S5ZZ4`), vises og gemmes som Ekstrem. |
| Dagens niveau skifter efter ugedagen | Mandag og torsdag let, tirsdag og fredag mellem, onsdag og lørdag svær, søndag ekspert (`DAILY_LEVEL` i `sudoku.js`). Opgaven laves ud fra den danske dato med en fast tilfældighedsgenerator, så alle får den samme – også uden net. |
| Ét forsøg, uret går kun mens siden er åben | Uret stopper af sig selv, når siden skjules eller lukkes, og en genåbnet opgave starter på pause. *Pause* skjuler pladen, så man ikke kan tænke videre imens. |
| Straf for fejl og hints | I dagens sudoku vises et forkert tal med det samme. En fejl og et hint koster hver 60 sekunder (hintet betales ved første trin); før 15/12-2026 kostede en fejl 30 sekunder. Lavest samlet tid vinder; samme samlede tid deler pladsen. |
| Hint i tre trin, så man lærer noget | `Sudoku.explain` finder det næste logiske træk ud fra de rigtige tal på pladen. Trin 1 viser, hvor man skal kigge (området lyser), trin 2 forklarer hvorfor (de tal, der spærrer, markeres), trin 3 sætter tallet. En fejl på pladen forklares og rettes først. Derefter bruges altid den letteste teknik, der virker: skjult og nøgen single, låste kandidater, nøgne og skjulte par, nøgen trippel og X-wing (de samme som sværhedsbedømmelsen) og – kun i hintet (`advFinders`) – skjult trippel, swordfish, jellyfish, skyskraber, two-string kite, XY-wing, XYZ-wing, unikt rektangel, simpel farvning, XY-kæder, AIC (op til 4 enten-eller-led), ALS-XZ og tvangskæder (felt og enhed). Først når ingen af dem hjælper, bruges prøv-og-se med et tovalgsfelt, og ellers peges der på feltet med færrest kandidater. Sværhedsbedømmelsen (`findEliminations`, `profile`) er uændret, så banekoder og dagens opgave giver de samme plader. Man kan lukke hintet før sidste trin, og sætter man selv tallet, lukker det af sig selv. |
| Fejring | Når en række, kolonne eller kasse bliver færdig, glimter den i guld fra det sidst satte felt og ud, med et lille udråb (*Række ✓*, *Dobbelt!*, *Tredobbelt!*). Når hele sudokuen er løst, bølger pladen i farver, rammen gløder, der råbes *Løst!*, og der skydes konfetti. Uden fejlvisning fejres en enhed, når den har 1–9 én gang, så fejringen ikke afslører fejl. Telefoner, der kan, vibrerer kort; med *reducer bevægelse* slået til er animationerne slået fra. |
| Anerkendelse for svære tal | Når et rigtigt tal sættes, vurderer `Sudoku.hardness`, hvad der skulle til for at finde netop det tal ud fra pladen: kan det nås med singler alene (også i flere led), sker der intet; ellers giver den sværeste nødvendige teknik ⭐ (låste kandidater), ⭐⭐ (par), ⭐⭐⭐ (trippel, X-wing) eller 🏅 (avanceret logik) med lilla udråb og stjerne på feltet. Kun én gang pr. felt og ikke efter et hint på feltet. Uden fejlvisning i træning vises de først ved løsningen. Antallet står i resultatet og i statistikken. |
| Start forfra | *↺ Start forfra* under pladen rydder alle tal og noter efter en bekræftelse. Uret kører altid videre. I træning og omspil nulstilles fejl, hints og anerkendelser; i dagens sudoku og på første forsøg på en bane tæller de stadig, så ranglisten forbliver fair. |
| Fremhævning | Vælges et felt med et tal – eller et tal i tastaturet, når intet tomt felt er valgt – fremhæves alle ens tal og hjælpetal på pladen. |
| Træning med eller uden hjælp | *Vis fejl med det samme* og *Hint* må bruges frit, men så tæller opgaven som *løst med hjælp* og indgår ikke i bedste tid og snit. |
| Noter, fortryd, tastatur | *Noter* skriver kandidattal; når et rigtigt tal sættes, fjernes det fra noterne i række, kolonne og felt. Tages tallet væk igen (Slet, tryk på tallet igen, et andet tal oven i eller Fortryd), kommer noterne tilbage – dog ikke noter, der ikke længere kan passe. Tastatur: 1–9, piletaster, Backspace, N (noter), P (pause), Ctrl+Z. |
| Banekoder | Hver bane har en kode: `S-K7PM2` for træning (L/M/S/E/X = niveau + 5 tegn uden 0, 1, I og O) og `D-261119` for dagens sudoku. Koden er frø til generatoren, så samme kode altid giver samme bane – og første gang en træningsbane spilles med login, gemmes pladen i `sudokuBaner/{kode}`, så koden også holder, hvis generatoren ændres. Under *Baner* på forsiden søger feltet i ens egne baner (med bedste tid og antal forsøg) og starter en kode. Koden over pladen deler et link (`sudoku.html?bane=S-K7PM2`). |
| Rangliste pr. bane | Første forsøg pr. spiller på en træningsbane kommer på banens liste (`sudokuBaneTider/{kode}_{uid}`) med samme straf som dagens: 60 sek. pr. fejl (med fejlvisning slået til) og pr. hint. Senere forsøg er omspil og tæller kun i ens historik. Løses en bane uden login, sendes første forsøg, når man logger ind. Dagens baner fra tidligere dage kan spilles igen, men kun for sjov. |
| Highscore | *Dagens top* (bladr tilbage i tidligere dage) og *Samlet*: gennemsnitlig placering over alle dage, derefter flest sejre og flest dage. Lobbyen viser dagens top 3. |
| Statistik | Pr. niveau: løst, uden hjælp, bedste tid og snit; for dagens: dage løst, dage i træk og længste stime. |

**Login er valgfrit.** Uden login gemmes alt på telefonen, og dagens resultat sendes til listen, når man logger
ind (samme login som terningspillene, via lobbyen – man sendes tilbage til sudokuen bagefter). Med login følger
statistikken med i profilen (`brugere/{uid}.sudoku`), så den er den samme på alle telefoner. Dagens resultater
ligger i `sudokuResultater/{dato}_{uid}`; reglerne tillader kun ét resultat pr. spiller pr. dag, det kan ikke
rettes eller slettes, og den samlede tid skal passe med tid + straf. Da opgaven laves i browseren, bygger listen
på tillid – reglerne forhindrer kun de grove fejl.

Sudokuen virker også uden net (træning og dagens), og kan lægges på hjemmeskærmen som app (`sudoku.webmanifest`).

## ⛳ Birdie – tre på stribe

`/birdie.html` er et "tre på stribe"-spil med golftema (og et jule-tema, der kan vælges under Indstillinger).
Byt to nabobrikker – stryg eller tryk-tryk – så tre eller flere ens på række forsvinder og nye falder ned.

| Regel | Sådan er den bygget ind |
|---|---|
| Brikker | Bold, flag, tee, kølle, handske og scorekort (jul: kugle, nissehue, stjerne, grantræ, gave, pebernød) – forskellige farver *og* figurer. |
| Specialbrikker | 4 på række → drive med striber, der rydder rækken/kolonnen. L eller T → bombe (3×3). 5 på række → hole in one, der fjerner alle brikker i den farve, den byttes med. To specials byttet sammen: kryds, kæmpekryds, dobbeltbombe – to hole in one rydder hele brættet. |
| Kæder | Hvert led i en kædereaktion giver mere pr. brik og et udråb: Par, Birdie, Eagle, Albatros. |
| Mål | Point, saml et antal af en brik, ryd sand (lav rækker oven på det), ryd buske (lav rækker ved siden af) eller få pokaler ned i bunden – med et begrænset antal træk. Pointbaner spilles færdig – alle træk bruges, og man vinder, hvis pointene rækker til sidst. På baner med andre mål slutter banen, når målet er nået; de sparede træk bliver til drives (Birdie-bonus), hvilket meldes tydeligt ("Mål nået! 7 træk → Birdie-bonus") og vises på slutskærmen. Når opgaven er overstået (målet nået, eller trækkene brugt på en pointbane eller dagens bane fra 6/12-2026), udløses alle specialbrikker på brættet én ad gangen – den mest værdifulde først: hole in one, bombe, drive. 1–3 stjerner efter point. |
| Nye udfordringer (bane 31–45) | **Golfnet**: brikken kan ikke byttes; en række med den eller en special fjerner et lag net. **Mos**: ligger under brikkerne, fjernes når brikken oven på ryddes, og vokser til et nabofelt efter to træk i træk uden at rydde mos. **Specialmål**: lav N drives/bomber/hole in one, eller byt to specialbrikker sammen N gange. **Regnbyger**: brikker med en nedtælling; når en når 0, er banen tabt. Hver type introduceres alene og blandes så med de gamle. |
| Seks nyere udfordringer (hver 20. bane) | **Skattekister** (60): lukkede felter, der åbnes af rækker ved siden af og giver en bombe eller drive. **Kædemål** (80): kædereaktioner på mindst Birdie/Eagle. **Is** (100): brikker frosset fast i 1–3 lag, der hakkes fri fra siden. **Gæs** (120): går et skridt efter hvert træk og jages væk af rækker ved siden af. **Transportbånd** (140): brikkerne rykker et felt efter hvert træk. **Huller** (160): brikker, der falder ud i bunden af én kolonne, kommer op i toppen af en anden. Hver har sin håndlavede introbane og dukker derefter op i de blandede baner. Ved disse typer regner computerspilleren med en tilfældig påfyldning (den må ikke "se" de næste brikker), så kalibreringen passer til et menneske. |
| 45 baner + uendeligt mange | De 45 første er håndlavede og kalibreret med en "menneskelig" computerspiller (halvdelen af gangene det bedste træk, ellers et tilfældigt). Fra bane 46 blander generatoren 1–3 af de ni opgavetyper med stigende sværhedsgrad og afprøver banen på samme måde. |
| Forklaring | Når en bane starter, vises opgaverne med en kort forklaring på, hvordan de løses. Tryk på en opgave øverst for at se den igen. |
| Dagens bane | 25 træk, flest point vinder. Fra 8/12-2026 med forhindringer (sand, buske, golfnet eller mos – aldrig regnbyger). Samme bræt og samme nye brikker for alle (frø ud fra datoen). Ét forsøg; spillet gemmes efter hvert træk. |
| Ranglister og statistik | Dagens top (`birdieDag/{dato}_{uid}`, kun oprettelse, ét pr. dag) og flest stjerner (fra profilen `brugere/{uid}.birdie`). Statistik: baner klaret, stjerner, baner med 3 stjerner, dage spillet, bedste dagens. Uden login gemmes alt på telefonen og sendes ved login. |
| Lyd og bevægelse | Lyd laves i browseren og kan slås fra. Med *reducer bevægelse* slås animationerne fra. |

Motoren (`public/birdie.js`) er ren og deterministisk, så tilstanden kan gemmes som JSON midt i et spil; hvert træk giver en række billeder, som siden animerer.

## 🫧 Chip – bobleskyderen

`/chip.html` er en bobleskyder med golftema (golfbolde) og et jule-tema (julekugler), samme opbygning som Birdie: dagens bane med fælles highscore og egne baner med stjerner.

| Del | Hvordan |
|-----|---------|
| Spillet | Boblerne sidder i et sekskantet net (9 og 8 pr. række). Træk fingeren for at sigte – en prikket linje viser banen og hvor kuglen lander – og slip for at skyde. Kuglen preller af på siderne. Tre eller flere ens forsvinder, og bobler, der ikke længere hænger fast i toppen, falder. Tryk på kanonen for at bytte med næste kugle. |
| Høje baner | Banerne er højere end skærmen. Udsnittet følger den nederste række, så brættet ruller ned, efterhånden som det ryddes – og følger med op, hvis kuglen flyver højere end udsnittet. |
| Point | 10 pr. sprængt boble, 25 pr. faldende (dobbelt ved 10+ på én gang), ganget med stimen af skud i træk, der sprænger noget. Hvert 3. skud i træk giver en regnbuekugle/glitterkugle, der passer til alle farver. |
| Mål og forhindringer | Ryd banen, befri alle flag/gaver eller få et antal point – med et begrænset antal skud. Sparede skud giver 500 point. Bomber/knaldbonbons (fra bane 12) springer, når en nabo sprænges; sten/isklumper (fra bane 20) kan kun fås til at falde. |
| Banerne | Genereres ud fra banenummeret med mønstre (bånd, V'er, X'er, ruder, ringe …), flere rækker og farver jo længere frem. Antal skud og stjernegrænser afstemmes af en computerspiller (seks spil, hvor en fjerdedel af skuddene er tilfældige): skuddene er medianen gange en luft, der skrumper fra 45 % til 15 % hen over banerne – dog mindst computerens dårligste spil. Pointmålet er computerens dårligste resultat (80 % på de første baner, fuldt fra bane ~30). Sværhedsgraden stiger: en god spiller klarer alle baner, en løs spiller de første, men sjældnere og sjældnere længere fremme. Ryddes en pointbane, før målet er nået, tæller de sparede skud med (500 point hver), inden det afgøres. Resultatet gemmes på telefonen. |
| Dagens bane | 28–34 rækker, 40 skud, flest point vinder. Flag giver 300 point; ryddes banen, giver hvert sparet skud 1.000. Samme bane og samme kugler for alle, der skyder ens (frø ud fra datoen). Ét forsøg; gemmes efter hvert skud. |
| Ranglister | Dagens top (`chipDag/{dato}_{uid}`, kun oprettelse) og flest stjerner (fra profilen `brugere/{uid}.chip`). Uden login gemmes alt på telefonen og sendes ved login. |

Motoren (`public/chip.js`) er ren og deterministisk; tilstanden er JSON, så et spil kan gemmes midt i det. Siden tegner brættet på et lærred.

## ⚪ Backgammon

`/backgammon.html` er backgammon efter de almindelige regler (internationale regler, som også bruges i Danmark).

| Spilform | Sådan virker den |
|---|---|
| Mod computeren | Tre niveauer. **Let** har meget støj på sin vurdering og laver begynderfejl; **Mellem** vurderer hver mulig slutstilling efter sit træk; **Svær** regner desuden et halvt træk frem (gennemsnit over modstanderens 21 mulige slag) for de 8 bedste kandidater. Svær vinder ca. 60 % mod Mellem, og Mellem ca. 78 % mod Let. Statistikken (matcher, sejre, gammons) gemmes pr. niveau på telefonen. |
| To på telefonen | Hvid og Sort skiftes på samme telefon; brættet vises fra Hvids side. |
| Online | Oprettes i lobbyen (`spil.html`) som Mexico og 10.000, men for præcis to spillere. Matchen ligger i `terningspil/{id}`; kun den, der skal handle, skriver. Slaget gemmes med det samme, så man ikke kan slå om ved at genindlæse. Push-beskeden siger, når det er ens tur – og om modspilleren har doblet. Har modspilleren ikke trukket i 3 dage, kan computeren tage turen for vedkommende. |

| Regel | Sådan er den bygget ind |
|---|---|
| Lovlige træk | Alle rækkefølger beregnes. Man skal bruge flest mulige terninger, og kan kun én af to bruges, skal det være den største. Bære af med højere tal kun fra det bageste punkt. |
| Match og terning | Vælges ved oprettelse: 1, 3, 5 eller 7 point, med eller uden fordoblingsterning (ikke ved 1 point). Gammon tæller 2 og backgammon 3, ganget med terningen. Crawford-reglen gælder. Computeren dobler og tager imod ud fra sin vinderchance før slaget. |
| Hjælp | Tryk på en brik, så lyser de felter op, den kan flytte til, også med begge terninger. Har en brik kun ét mål, flyttes den med det samme – også når man trykker på en brik, der allerede er markeret. Er der midt i turen kun én måde at spille resten på (fx én terning tilbage, som kun kan flytte én brik ét sted hen), flyttes den af sig selv; Færdig og Fortryd virker som ellers. Har man kun én reel mulighed, spilles hele trækket af sig selv: når alle lovlige træk ender i samme stilling, og i afbæringen uden kontakt, når præcis én måde bærer flest brikker af. Fortryd virker, indtil man trykker Færdig. Kan man ikke doble, slås der automatisk. |
| Terninger | Terningerne har den farve, som spilleren, der slår, har (hvide med sorte øjne eller sorte med hvide). Kan man ikke flytte, bliver terningerne stående, og *Videre* ligger under dem. Hvert spil starter med, at Hvid trykker *Slå om start*: hver spiller får én terning, den højeste begynder og bruger begge (ens slås om) – åbningsslaget er altså ikke slået på forhånd. |

Motoren (`public/backgammon.js`) er ren og bruges både af siden og af testene i Node. Stillingen gemmes som
`{0: [...25], 1: [...25], off: [a, b]}` – hver spiller i sine egne koordinater (indeks 24 er baren) og uden arrays
i arrays, så den kan ligge direkte i Firestore. Computerens vurdering er en logistisk funktion af bl.a. pip-forskel,
risiko for at blive ramt, lavede punkter, primes, ankre og brikker på baren; vægtene er fundet ved selvspil. I et
rent kapløb bruges en kapløbsformel ud fra forventet antal slag.

## 🪜 Stigen – kortspil

`/stigen.html` er et eget kortspil for 2–8 spillere, hvor man selv bestemmer, hvor længe man tør trække.

| Regel | Sådan virker den |
|---|---|
| Bunken | Tallene 1–12 (fem af hver) og 25 handlingskort – 85 kort i alt. |
| Turen | Når runden begynder, får alle automatisk et **startkort** (et tal fra bunken). Derefter **skiftes I til at tage ét kort**, og hver bygger sin egen stige. Et tal skal være **højere end toppen eller lavere end bunden** af stigen og bliver et nyt trin. Ligger det imellem (eller er lig med toppen eller bunden), **styrter stigen**: du får 0 og er ude af runden. Når det er din tur, kan du i stedet **stoppe** (med mindst ét trin) og er så ude af runden med din stige. Dem, der er tilbage, bliver ved på skift. |
| Point | Summen af trinnene. En stige med mindst 5 trin giver 10 point ekstra (fx 1+2+7+9+12 = 31, +10 = 41); siden viser regnestykket under stigen. Runden slutter, når alle er stoppet eller styrtet; så lægges stigerne til. En stige, der står, kan stadig rammes af de andres handlingskort, også efter man er stoppet. Den, der begynder, skifter hver runde. |
| Kort, der generer de andre | Rammer stiger, der står i denne runde (står ingen, smides kortet). **Vælt** (5): vælg en spiller, hvis øverste trin ryger. **Storm** (2): alle andre stiger mister deres øverste trin med det samme. **Et til!** (3): vælg en spiller, der skal trække ét tal mere – passer det ikke, styrter deres stige, men passer det, får de et trin mere. **Byt** (2): byt stige med en anden og fortsæt med deres. Vælt, Et til! og Byt kan man også vælge at smide væk. |
| Kort, der hjælper dig selv | **Skjold** (4): redder dig én gang – fra et styrt eller et angreb; man kan kun have ét, og det følger med til næste runde. **Joker** (3): passer altid (ét over toppen, ét under bunden hvis toppen er 12, og 12 som første kort). **Kig** (3): se næste kort og vælg, om du vil have det eller lægge det væk. **Bro** (3): næste tal kan ikke vælte stigen – det lægges ind, hvor der er plads, også midt i, og en dublet smides bare. |
| Slut | Efter den runde, hvor nogen har nået målet (100, 150 eller 200 – 150 er standard), vinder den med flest point. Står det lige i toppen, spilles en runde mere. |

Siden viser risikoen for styrt ved næste kort, ud fra hvad der er tilbage i bunken. **Spilformer:** på én telefon (spillerne skiftes), med computerspillere (🤖 på en plads i opsætningen) eller online via lobbyen (`spil.html`, fanen Stigen) med push-besked, når det er ens tur. Online ligger spillet i `terningspil/{id}` med `type: 'stigen'`, og kun spilleren med turen skriver. Bunken gemmes som antal pr. kort og trækkes tilfældigt i det øjeblik, man trækker. Så kan ingen kigge i den, og et kort er gemt med det samme, så man ikke kan trække om ved at genindlæse. Har en spiller ikke reageret i 3 dage, kan de andre springe turen over.

Motoren (`public/stigen.js`) er ren og bruges både af siden og i Node. Computeren trækker, så længe stigens forventede værdi efter ét kort mere er større end nu. Den giver en lille rabat på nye trin, som kan blive væltet, og tager lidt større chancer, når den ligger langt efter. Angrebskort bruger den dér, hvor de gør mest skade: Vælt på den, der står bedst, Et til! på den stige, der har mest på spil i forhold til chancen for, at den passer, og Byt kun, når den andens stige er bedre end dens egen. Giver kortet ikke noget, smider den det væk. Efter Kig tager den kortet, hvis det passer. Reglerne er afstemt ved selvspil. Første udgave krævede kun højere tal, men her var en tredjedel af turene ét kort, fordi man stoppede efter et højt første kort. Med "højere end toppen eller lavere end bunden" og handlingskortene tager hver spiller i snit ca. 3 kort pr. runde ud over startkortet, ca. 17 % af stigerne styrter, og et spil til 150 varer ca. 9–10 runder, uanset antal spillere. Fordi man skiftes, er fordelen ved at sidde sidst næsten væk (sejre pr. plads ligger inden for et par procentpoint).

## 📴 Terningspillene uden net

Mexico, 10.000, sudokuen, Birdie, Chip, Backgammon og Stigen (mod computeren og på én telefon) kan spilles uden forbindelse. `public/sw.js` er en service worker, der ved første besøg gemmer
spilsiderne, deres manifester og ikoner på telefonen. Derefter hentes siden fra nettet, når der er net (så
en ny udgave slår igennem med det samme), og fra telefonen, når der ikke er. Golf-scorekortet og dets synk
rører den ikke. Et igangværende spil ligger i forvejen i browserens localStorage.

Spillene kan lægges på hjemmeskærmen som apps: `mexico.webmanifest` og `10000.webmanifest` giver navn, ikon
(`public/ikoner/`) og fuldskærm uden browserlinjer. På Android: menuen → *Føj til startskærm* (eller
*Installer app*). På iPhone: Del-knappen → *Føj til hjemmeskærm*. Første gang spillet er gemt, siger en lille
besked det, og ryger nettet, siger spillet at det kører videre.

Skal cachen tømmes efter en ændring i `sw.js`, tælles `VERSION` op i filen; gamle caches slettes automatisk.

## Kørsel lokalt

Åbn `public/index.html` direkte i en browser, eller server mappen:

```bash
python3 -m http.server 8080 --directory public   # → http://localhost:8080
```

## Hosting: golf.vejleaa.dk

Siden er ren statisk HTML og ligger på **GitHub Pages**. Workflowen
`.github/workflows/deploy.yml` pakker `public/` og udgiver den ved hvert push til
`claude/himmerland-golf-scorecard-7g3jkj` — der er ingen manuelle deploy-trin. En kørsel tager
omkring 15 sekunder.

| Adresse | |
|---|---|
| `https://golf.vejleaa.dk` | Domænet, sat af `public/CNAME` |
| `https://cvejleaa.github.io/Himmerland/` | Pages-adressen |

DNS: én CNAME-record fra `golf` til `cvejleaa.github.io`. Certifikatet udsteder GitHub selv.

To ting skulle sættes én gang i **Settings → Pages**, fordi GitHub ikke lader en workflow gøre det
(begge dele svarer `Resource not accessible by integration`):

- **Source: GitHub Actions**
- **Custom domain: `golf.vejleaa.dk`** — `public/CNAME` alene rækker ikke, når der udgives via
  Actions; domænet skal stå i selve Pages-opsætningen, ellers svarer det 404.

> **Firebase Hosting bruges ikke.** Filerne `firebase.json` og `.firebaserc` ligger her, hvis du
> senere vil den vej (`firebase deploy --only hosting`), men den kræver login ved hver udgivelse.
> App Hosting duer slet ikke til en statisk side — den bygger med buildpacks og kræver en Node-app.

## Sky-synk (valgfrit, men rart)

Uden opsætning gemmes alt i browserens `localStorage` — ét scorekort pr. telefon.
Med sky-synk deler I ét fælles scorekort på tværs af telefoner, opdateret live:

1. **Firestore**: Console → Firestore Database → opret database (production mode). Hedder databasen
   noget andet end `(default)`, skal navnet sættes som `databaseId` i `public/firebase-config.js` —
   i dette projekt hedder den `golf`.
2. **Anonym login**: Console → Authentication → Sign-in method → slå *Anonymous* til.
   (Reglerne kræver et login; siden logger selv anonymt ind.)
3. **Web-config**: Console → Projektindstillinger → Dine apps → Web-app. Kopiér værdierne ind i
   `public/firebase-config.js` i stedet for pladsholderne, og deploy igen.
4. **Regler**: `firebase deploy --only firestore:rules`
5. **Tilladte domæner**: Console → Authentication → Settings → Authorized domains → tilføj
   `golf.vejleaa.dk` og `cvejleaa.github.io`. Uden dem afviser Firebase det anonyme login.

Scorekortene ligger i samlingen `spil`, ét dokument pr. **turneringskode**. Koden dannes ud fra
turneringens navn og kan ændres under fanen *Stilling → Sky-synk*. Knappen *Kopiér link til
medspiller* laver et link med `?kode=…` — åbner medspilleren det, hentes turneringen ned og lægges
i vedkommendes egen liste. Kun den aktive turnering synkroniseres; skifter du turnering, følger
synken med.

Har du ikke lyst til at lægge config'en i repoet, kan den i stedet indsættes direkte i feltet under
*Stilling → Sky-synk* på hver telefon — så gemmes den kun lokalt.

## Filer

| Fil | Formål |
|---|---|
| `public/index.html` | Hele appen: layout, regler, pointberegning, turneringer og synk |
| `public/mexico.html` | Terningspillet Mexico – selvstændig side uden synk |
| `public/10000.html` | Terningspillet 10.000 – selvstændig side uden synk |
| `public/sudoku.html`, `public/sudoku.js` | Sudoku: side med træning, dagens udfordring og highscore – og motoren (generator, løser, sværhedsgrad) |
| `public/birdie.html`, `public/birdie.js` | Birdie (tre på stribe): side og spilmotor med baner, generator og dagens bane |
| `public/chip.html`, `public/chip.js` | Chip (bobleskyder): side og spilmotor med banegenerator, computerspiller og dagens bane |
| `public/backgammon.html`, `public/backgammon.js` | Backgammon: side og spilmotor med regler, match, fordoblingsterning og computermodstander |
| `public/stigen.html`, `public/stigen.js` | Kortspillet Stigen: side og spilmotor med regler, computerspiller og online-tilstand |
| `public/nyhed.js` | Nyheder: en gul kasse hen over siden, der først kan lukkes efter en læsetid og når teksten er rullet til bunds; huskes pr. nyhed på telefonen (`nyheder-set`). Nyheder tilføjes øverst i `NYHEDER` med et nyt id og de sider, de skal vises på |
| `public/tema.js` | Lyst/mørkt tema på alle sider: knappen nederst skifter mellem automatisk (følger telefonen), lyst og mørkt; valget huskes på telefonen |
| `public/rafle.js` | Raflebægerlyden i Mexico, 10.000 og Backgammon, regnet ud direkte i browseren uden lydfiler. Terningerne rammer en hul læderkop (dæmpet *tonk*), klikker mod hinanden og glider langs væggen i et frem-og-tilbage-mønster. Til sidst slås bægeret i bordet (Mexico), eller terningerne trilles ud og hopper på bordet (10.000 og Backgammon). Antallet af terninger styrer, hvor tæt det rasler. |
| `public/sw.js`, `public/*.webmanifest`, `public/ikoner/` | Offline-cache og hjemmeskærms-apps for terningspillene, sudokuen, Birdie, Chip, Backgammon og Stigen |
| `public/spil.html`, `public/online.js` | Lobby og online-lag for terningspillene og Stigen: login, spil i skyen, historik, statistik, push |
| `functions/` | Cloud Function der sender "det er din tur"-beskeder |
| `public/firebase-messaging-sw.js` | Service worker der viser push-beskeder |
| `public/firebase-config.js` | Firebase web-config (pladsholdere indtil du udfylder dem) |
| `firebase.json` | Firestore-regler + valgfri Firebase Hosting |
| `firestore.rules` | Adgang til `spil` (golf), `brugere`, `terningspil`, sudoku-samlingerne og `birdieDag` |
| `.firebaserc` | Standardprojekt til Firebase CLI |
| `public/CNAME` | Domænet siden svarer på |
| `.github/workflows/deploy.yml` | Udgiver siden ved hvert push |
