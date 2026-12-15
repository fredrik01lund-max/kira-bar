# Kira Bar & Restaurant: nettsiden, design og funksjon

Dette dokumentet beskriver nettsiden https://kirabarrestaurant.com slik den var 15. desember 2026. Det er skrevet for en KI-modell som skal forstå designet og funksjonen uten å ha sett siden eller koden.

## 0. Slik leser du dokumentet

- Hvert bilde har en ID, for eksempel `A4-all-drinks-mobil-1`. Teksten viser til bildene med ID. Filene ligger i mappen `bilder/` med samme navn og endelsen `.jpg`.
- Bildene er skjermstore utsnitt, ikke hele sider. En lang skjerm er delt i flere utsnitt som slutter på `-1`, `-2`, `-3` ovenfra og ned.
- «mobil» betyr 390 × 844 punkter (berøringsskjerm). «pc» betyr 1440 × 900 punkter (mus).
- Tekst i «anførselstegn» eller `kodeskrift` på engelsk er ordrett tekst fra siden. Alt innhold på siden er på engelsk, bortsett fra den kinesiske siden.
- Bildene er tatt med en automatisk nettleser mot den ekte siden. Klokka er stilt med adressetillegget `?time=21` (kveld, åpent) eller `?time=10` (formiddag, stengt), fordi siden endrer seg etter klokka på Koh Samui.
- Kamplister og vær er levende data og endrer seg fra dag til dag.

## 1. Hva Kira er, og hva siden skal gjøre

Kira Bar & Restaurant er en liten sportsbar og cocktailbar i Bophut på Koh Samui i Thailand. Verten heter Pim. Baren har biljardbord, dart, karaoke, quizkvelder, fotball på TV og håndlagde cocktails.

Fakta som står på siden:

| | |
|---|---|
| Adresse | 17, 20-22 Main Road, Bophut, Koh Samui, Surat Thani 84320, Thailand |
| Åpent | 14:00 to 02:00 every day |
| Telefon | +66 95 421 1287 |
| Kontakt | Telefon, Facebook Messenger («Message Pim»), Google Maps |
| Kjennetegn | Blått neonskilt mot Main Road |

Siden har to oppgaver:

1. Gi en gjest svar raskt: er det åpent, hvor ligger det, hva koster en drink, hvilke kamper vises, hvordan får jeg tak i Pim.
2. Skille Kira fra andre barer med en liten spillbar 3D-utgave av baren, der gjesten spiller biljard mot Pim.

Målgruppen er turister og fastboende på Samui. Den vanlige siden skal være enkel også for gjester på 40 og 50 år og oppover.

## 2. Sidene

| Adresse | Navn i dette dokumentet | Hva det er |
|---|---|---|
| `/` | Experience Kira (3D-baren) | Gatebilde med to valg, og en 3D-bar der man spiller biljard mot Pim og ser seg rundt |
| `/all/` | Den vanlige siden | Forside pluss seks skjermer: Drinks, Food, Pool, Sport, Events, Find us |
| `/zh/` | Den kinesiske siden | Kortere utgave av den vanlige siden på forenklet kinesisk |
| `/football/` | Kampsiden | Ukas store fotballkamper på TV hos Kira, bygget på nytt hver morgen |
| `/privacy/` | Personvernsiden | Kort forklaring av hva siden lagrer |
| `/pool/` | Kira Pool Nights | App for poolturneringer. Står i testmodus: gjester ser bare «Coming soon» |

Forsiden `/` lar gjesten velge mellom «Website» (går til `/all/`) og «Experience Kira» (går inn i 3D-baren). Begge sidene har en fast lenke til den andre: «Experience Kira» øverst til høyre på den vanlige siden, og «Website» øverst i 3D-baren.

## 3. Teknisk oppbygning

- **Statisk nettsted.** Bygget med Vite og TypeScript, uten rammeverk som React. Det ligger på GitHub Pages. Det finnes ingen egen server.
- **3D.** three.js med WebGL 2. Pim er en 3D-modell med skjelett og animasjoner. Biljardfysikken er egen kode (glidning, rulling, skru, vant og hull).
- **Valg av utgave ved oppstart.** `/` starter 3D-utgaven hvis nettleseren har WebGL 2. Uten WebGL, eller med `?plain` i adressen, vises den vanlige siden i stedet. Feiler 3D-koden, vises også den vanlige siden, og som siste utvei sendes besøket til `/all/`.
- **`/all/` er ferdig bygget HTML.** Alt innhold ligger i HTML-filen, så siden virker på dårlig nett og uten JavaScript-filen. Et lite skript bytter skjerm.
- **Skjermbytte med #-adresser.** Forsiden og de seks skjermene er én HTML-side. `#s2` = Drinks, `#s3` = Food, `#s1` = Pool, `#s4` = Sport, `#s6` = Events, `#s8` = Find us. Uten # vises forsiden. Tilbake-knappen i nettleseren virker som vanlig.
- **Svake telefoner.** 3D-utgaven måler farten. Går det tregt, slås glød og kantutjevning av og oppløsningen senkes. Dette huskes på telefonen.
- **Dårlig nett.** En service worker lagrer sidens egne filer på telefonen. Bilder som ikke kom fram, prøves igjen opptil tre ganger.
- **Kan installeres som app.** Siden har en manifestfil. Knappen «Get the Kira app» / «Get the app» vises når nettleseren tilbyr installasjon.
- **Data utenfra.** Kamper hentes fra ESPN sitt åpne kampfeed i gjestens nettleser. Vær i Bophut hentes fra MET Norway (Meteorologisk institutt). Ingen persondata sendes.
- **Lagring hos gjesten.** Bare i nettleseren (localStorage): antall besøk og partier mot Pim, om lyd og musikk er på, om et tips er vist. Ingen informasjonskapsler, ingen sporing, ingen besøksstatistikk.
- **Poolturneringen** bruker Google Firebase (innlogging og database). Det er den eneste delen med konto og lagring på en tjener.
- **Tilgjengelighet.** Synlig fokusmarkering, «Skip to content»-lenke, alt-tekst som beskriver hvert ekte bilde, og all bevegelse slås av når brukeren har bedt om mindre bevegelse (`prefers-reduced-motion`).

## 4. Regler eieren har satt for design og innhold

Disse reglene forklarer mange av valgene i designet:

1. **To designspråk som ikke skal blandes.** Den vanlige siden og Experience Kira deler ikke farger, skrift eller former.
2. **Den vanlige siden skal være enkel, men ikke kjedelig.** Stor skrift, store trykkflater, få valg.
3. **Bare ekte bilder fra Kira** på den vanlige siden. Ingen arkivbilder og ingen KI-bilder.
4. **Bare bekreftede fakta.** Ingen priser, tider, retter eller tilbud som eieren ikke har bekreftet. Derfor står det «There is no food menu online yet».
5. **Ingen tekst som høres ut som KI, og ingen emojier.** Korte, vanlige setninger.
6. **Kulene på forsiden skal ikke ha gullkant.** Det ble prøvd og avvist.
7. **Hovedknappene i Experience Kira er plommefarget**, ikke oransje.
8. **Test i 360 × 650 punkter.** Siden skal virke på små telefoner.

## 5. Designspråk A: den vanlige siden (`/all/`, `/zh/`, `/football/`, `/privacy/`)

Tanken er et rolig, mørkeblått «kveldsrom» med ekte bilder. Bakgrunnsbildet på forsiden er et ekte foto: en cocktail på kanten av det blå biljardbordet hos Kira, med biljardkulene uskarpe bak.

### Farger

| Navn | Verdi | Brukes til |
|---|---|---|
| Bakgrunn | `#0a1e33` | Hele siden |
| Ark | `#0d2741` | Innholdsflaten på hver skjerm, bildedialogen |
| Tekst | `#ffffff` | All hovedtekst |
| Dempet tekst | hvit med 74 % dekning | Ingress, noter, bunntekst |
| Skillelinje | hvit med 17 % dekning | Linjer mellom menyrader |
| Gull | `#ffd98a` | Hovedknapper, underoverskrifter, priser, fokusmarkering, valgt menygruppe |
| Mørk blå | `#0e2a45` | Tekst på gullknapper |
| Knappeblå | `#1c4467` | Sekundærknapper i bunnlinja |
| Åpen / stengt | grønn prikk / oransje prikk | Statuslinjen «Open now until 02:00» |
| Neon | lys blå glød (`#cfefff` til `#2d73ff`) | Bare logoen |

### Skrift

- Én skriftfamilie: systemets sans-serif (`"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial`). Ingen nedlastede skrifter.
- Brødtekst 18 px med linjeavstand 1,5.
- Overskrifter i vekt 800, tett satt. Skjermoverskrift (h2) 38 til 46 px på mobil og 56 til 76 px på pc.
- Underoverskrifter (h3) i gull, vekt 800.
- Knappetekst 18 px, vekt 700.

### Former og flater

- **Knapper er alltid piller** (`border-radius: 99px`), minst 52 px høye. Hovedknapp: fylt gull med mørk blå tekst. Sekundærknapp («ghost»): gjennomsiktig med hvit tekst og tynn hvit kant.
- **Arket:** hver skjerm har et stort bilde øverst, og innholdet ligger på et ark som overlapper bildet med 34 px og har avrundede øvre hjørner (34 px). Arket glir opp på 0,28 sekunder når skjermen åpnes.
- **Kort og menygrupper:** avrunding 24 til 26 px, flate i hvit med 7 % dekning.
- **Runde bilder («kuler»):** de seks navigasjonsbildene på forsiden er runde og tegnet som blanke glasskuler med lysrefleks.
- **Polaroid-bilder:** på Sport og Events ligger bildene som papirbilder med hvit kant, litt skjeve, med håndskrevet tekst under. Avrundingen er bare 2 til 3 px, som fotopapir.
- **Skygger:** myke, mørke skygger under kuler, kort og knapper.

### Bevegelse

- Neonlogoen «tennes» med litt hakking når siden åpnes, og ett av rørene blunker svakt med noen sekunders mellomrom.
- Kulene henger i en lysslynge og svaier sakte (4 til 5 sekunder per sving).
- Toppbildet på Sport zoomer veldig sakte (22 sekunder).
- All bevegelse er av når brukeren har bedt om mindre bevegelse.

### Faste elementer på den vanlige siden

- **Bunnlinje på mobil:** tre faste knapper nederst på alle skjermer: «Call» (gull), «Map», «Message». Skjult på pc.
- **«Experience Kira»:** pilleknapp øverst til høyre, går til 3D-baren.
- **«Back»:** pilleknapp øverst til venstre på hver skjerm, går til forsiden.
- **Faner på pc:** fra 900 px bredde vises en fanerad øverst på arket: Drinks, Food, Pool, Sport, Events, Find us. Den aktive fanen er hvit. På mobil finnes ikke fanene; der går man tilbake til forsiden og velger en ny kule.
- **Bunntekst:** navn, adresse, åpningstid, lenker til Tripadvisor, Google Maps, «Football this week», «中文», «Credits» og «Privacy», og setningen «No cookies, no tracking. Your games against Pim are only saved on your own phone.»

### Brytpunkt

Det er ett brytpunkt: 900 px. Under det er alt én kolonne med bunnlinje. Over det får forsiden bildet som hel bakgrunn, kulene henger i to grupper på hver side av glasset, og hver skjerm får toppbildet som en fast kolonne til venstre med arket til høyre.

## 6. Den vanlige siden, skjerm for skjerm

### 6.1 Forsiden (`/all/`)

Ovenfra og ned på mobil:

1. Neonlogoen «Kira Bar & Restaurant» med cocktailglass, hengende i to tynne vaiere.
2. «Bophut, Koh Samui».
3. Statuslinje som følger klokka på Samui: «Open now until 02:00» (grønn prikk) eller «Opens at 14:00, Pim is asleep» (oransje prikk).
4. Når en kamp er i gang, vises linjen «Live now» med lagene rett under. Ellers er den skjult.
5. Knappen «Experience Kira».
6. Bakgrunnsbildet med cocktailen.
7. Seks kuler i to lysslynger: Drinks, Food, Pool, Sport, Events, Find us. Hver kule er et ekte bilde fra den delen av Kira. Trykk åpner skjermen.
8. Kort tekst: «A local sports bar for family and friends, where visitors and people who live here sit at the same bar.», så en linje om hva Kira har, adresse og åpningstid.
9. Lenken «Try the interactive version: walk in and play pool in 3D».
10. Bunntekst og bunnlinje.

På pc står «Call +66 95 421 1287», «Map» og «Message Pim» øverst til høyre, og kulene henger i tre og tre på hver side av glasset.

![A1-all-forside-aapent-mobil-1: Forsiden på mobil, kveld (åpent). Logo, statuslinje, bakgrunnsbilde, de tre første kulene og bunnlinja.](bilder/A1-all-forside-aapent-mobil-1.jpg)
![A1-all-forside-aapent-mobil-2: Forsiden på mobil, rullet ned. De tre siste kulene, teksten om Kira og bunnteksten.](bilder/A1-all-forside-aapent-mobil-2.jpg)
![A2-all-forside-stengt-mobil-1: Forsiden på mobil, formiddag (stengt). Statuslinjen sier «Opens at 14:00, Pim is asleep».](bilder/A2-all-forside-stengt-mobil-1.jpg)

![A1-all-forside-aapent-pc-1: Forsiden på pc, kveld (åpent). Bildet er hel bakgrunn, kulene henger på begge sider av glasset.](bilder/A1-all-forside-aapent-pc-1.jpg)
![A2-all-forside-stengt-pc-1: Forsiden på pc, formiddag (stengt).](bilder/A2-all-forside-stengt-pc-1.jpg)
![A3-all-bunntekst-pc-1: Forsiden på pc, rullet til bunnen. Bunnteksten.](bilder/A3-all-bunntekst-pc-1.jpg)

### 6.2 Drinks (`/all/#s2`), overskrift «Cocktails»

- Toppbilde: en mojito.
- Ingress: «Handmade cocktails in Bophut, with Thai ingredients like lemongrass, chilli, fresh lime and passion fruit.»
- **«House favourites»:** en rad med store bildekort som sveipes sidelengs på mobil. Hvert kort har bilde, navn, pris og ingredienser. Favoritter uten bilde står som enkle rader under.
- **«The whole menu»:** ni grupper som kan åpnes: Premium cocktails (7), Kira cocktails (15), Gin (8), Whiskey (6), Rum & liqueur (5), Beer (7), Shots (8), Wine & cider (4), Soft drinks (9). Tallet er antall varer.
  - På mobil er én gruppe åpen om gangen. Åpner man en ny, lukkes den forrige. Den åpne gruppen får gull tittel og gull minus-knapp.
  - På pc står alle gruppene åpne i kolonner.
  - Noen varer har merkelappen «Favourite».
  - Priser er i thailandske baht, uten valutategn. Øl har to priser: «160 / 100» betyr stor / liten.
- **Bildedialog:** trykk på et drinkbilde åpner bildet stort i en dialog med navnet og knappen «Close».

![A4-all-drinks-mobil-1: Drinks på mobil, toppen. Toppbilde, «Back», overskrift, ingress og første bildekort.](bilder/A4-all-drinks-mobil-1.jpg)
![A4-all-drinks-mobil-2: Drinks på mobil, rullet ned. Favoritter uten bilde og starten av «The whole menu» med lukkede grupper.](bilder/A4-all-drinks-mobil-2.jpg)
![A4-all-drinks-mobil-3: Drinks på mobil, bunnen. Resten av gruppene og bunnteksten.](bilder/A4-all-drinks-mobil-3.jpg)
![A10-all-drinks-gruppe-aapen-mobil-1: Drinks på mobil med gruppen «Gin» åpen. Gull tittel, minus-knapp, priser i gull, merkelappen «Favourite».](bilder/A10-all-drinks-gruppe-aapen-mobil-1.jpg)
![A11-all-bildedialog-mobil-1: Bildedialogen på mobil etter trykk på «Kira Fire Garden».](bilder/A11-all-bildedialog-mobil-1.jpg)

![A4-all-drinks-pc-1: Drinks på pc, toppen. Toppbildet er en fast kolonne til venstre, fanene står øverst på arket.](bilder/A4-all-drinks-pc-1.jpg)
![A4-all-drinks-pc-2: Drinks på pc, rullet ned. Bildekortene og menygruppene i kolonner, alle åpne.](bilder/A4-all-drinks-pc-2.jpg)
![A4-all-drinks-pc-3: Drinks på pc, lenger ned i menyen.](bilder/A4-all-drinks-pc-3.jpg)
![A11-all-bildedialog-pc-1: Bildedialogen på pc.](bilder/A11-all-bildedialog-pc-1.jpg)

### 6.3 Food (`/all/#s3`)

- Ingress: «Pim does the cooking herself. Food is mostly served in the daytime.»
- «There is no food menu online yet. **Ask Pim what she is cooking today.**»
- Knapper: «Call Pim», «Message Pim».
- Fem ekte matbilder i rutenett.
- Note: «Before Samui, Pim worked in and ran restaurants in Oslo, with food from many different countries.»

![A5-all-food-mobil-1: Food på mobil, toppen.](bilder/A5-all-food-mobil-1.jpg)
![A5-all-food-mobil-2: Food på mobil, matbildene.](bilder/A5-all-food-mobil-2.jpg)
![A5-all-food-pc-1: Food på pc.](bilder/A5-all-food-pc-1.jpg)

### 6.4 Pool (`/all/#s1`), overskrift «Pool table & darts»

- «Pim runs Kira. When the bar is quiet she will ask if you want a game of pool.»
- «Say yes. She looks sweet and innocent, but she will most likely beat you.»
- Punktliste: «Pool table on the terrace», «Dartboard on the wall», «Beat Pim and you can brag about it forever».
- To bilder: en cocktail på bordkanten og dartskiva.

![A6-all-pool-mobil-1: Pool på mobil, toppen.](bilder/A6-all-pool-mobil-1.jpg)
![A6-all-pool-mobil-2: Pool på mobil, rullet ned.](bilder/A6-all-pool-mobil-2.jpg)
![A6-all-pool-pc-1: Pool på pc.](bilder/A6-all-pool-pc-1.jpg)

### 6.5 Sport (`/all/#s4`)

- Ingress: «Today's big matches. Ask Pim to put yours on.»
- **Kampliste for i dag**, hentet fra ESPN i gjestens nettleser og oppdatert hvert minutt. Hver rad: avsparkstid i Samui-tid, lagene, ligaen. En kamp som er i gang vises med «LIVE», spilleminutt og stilling. Under står «Kick-off in Samui time. Scores update by themselves.»
  - Listen viser opptil åtte kamper som starter mens Kira er åpen. Kampene velges etter hvor viktige de er, og vises i tidsrekkefølge.
  - Ingen kamper: «No big match during opening hours today. Got another one in mind? Ask Pim.»
  - Får ikke nettleseren svar fra ESPN, vises morgenens liste fra kampsiden uten resultater. Finnes ikke den heller: «Can't load today's matches right now. Ask Pim what is on.»
- Lenke: «All the big matches this week» (til `/football/`).
- Et gruppebilde som henger i lysslynga, og en «oppslagstavle» med tre polaroid-bilder festet med nåler: «Darts», «Backgammon», «Chess and four in a row».
- Knapper: «Message Pim», «Call Pim».

![A7-all-sport-mobil-1: Sport på mobil med kampliste. Klokka er stilt til lørdag 19. desember kl. 20:00 for å vise en full liste.](bilder/A7-all-sport-mobil-1.jpg)
![A7-all-sport-mobil-1b: Sport på mobil, kamplisten rullet litt ned.](bilder/A7-all-sport-mobil-1b.jpg)
![A7-all-sport-mobil-2: Sport på mobil, gruppebildet i lysslynga og oppslagstavla.](bilder/A7-all-sport-mobil-2.jpg)
![A7-all-sport-mobil-3: Sport på mobil, bunnen med knappene.](bilder/A7-all-sport-mobil-3.jpg)
![A7-all-sport-pc-1: Sport på pc med kampliste (samme stilte klokke).](bilder/A7-all-sport-pc-1.jpg)
![A7-all-sport-pc-2: Sport på pc, oppslagstavla.](bilder/A7-all-sport-pc-2.jpg)

### 6.6 Events (`/all/#s6`)

- **Festsnor:** seks polaroid-bilder fra kvelder hos Kira som henger i en lysslynge og sveipes sidelengs: «Birthday», «Halloween», «Match night», «Songkran on Main Road», «Dancing on Halloween», «Chess at the bar». Trykk åpner bildet stort.
- Tre kort:
  - **«Birthdays»:** «You can celebrate your birthday at Kira. Tell Pim the date and how many of you are coming.» Knapper «Message Pim», «Call Pim».
  - **«Karaoke & quiz nights»:** «The days change, so check Facebook or ask Pim what is on this week.» Knapp «Facebook».
  - **«Conversations»:** «Kira is the place for the unusual conversations you didn't know you needed.» Under «Try this one at the bar» står et tilfeldig samtaleemne som byttes ved hver lasting, for eksempel «If a drink was named after you, what would be in it?»

![A8-all-events-mobil-1: Events på mobil, toppen med festsnora.](bilder/A8-all-events-mobil-1.jpg)
![A8-all-events-mobil-2: Events på mobil, kortene «Birthdays», «Karaoke & quiz nights» og «Conversations».](bilder/A8-all-events-mobil-2.jpg)
![A8-all-events-pc-1: Events på pc. Kortene står i tre kolonner.](bilder/A8-all-events-pc-1.jpg)

### 6.7 Find us (`/all/#s8`)

- Ingress: «Main Road in Bophut. Look for the blue neon sign.»
- Bilde av fasaden om kvelden med neonskiltet.
- Full adresse, «Open 14:00 to 02:00 every day», telefonnummer.
- Knapper: «Open in Google Maps», «Call», «Facebook».
- Note: «Outdoor seating. Kids are welcome.»
- **«Been to Kira?»:** «A short review helps other travellers find us.» Knapper «Review on Google», «Review on Tripadvisor».

![A9-all-findus-mobil-1: Find us på mobil, toppen med fasadebildet.](bilder/A9-all-findus-mobil-1.jpg)
![A9-all-findus-mobil-2: Find us på mobil, adresse, knapper og «Been to Kira?».](bilder/A9-all-findus-mobil-2.jpg)
![A3-all-bunntekst-mobil-1: Bunnteksten på mobil (lik på alle skjermer).](bilder/A3-all-bunntekst-mobil-1.jpg)
![A9-all-findus-pc-1: Find us på pc.](bilder/A9-all-findus-pc-1.jpg)
![A9-all-findus-pc-2: Find us på pc, rullet ned.](bilder/A9-all-findus-pc-2.jpg)

## 7. Designspråk B: Experience Kira (`/`)

Tanken er en liten, varm tegnefilmversjon av baren om kvelden, med Pim som figur. Uttrykket er lekent og håndlaget, og det skal være tydelig annerledes enn den vanlige siden.

### Farger

| Navn i koden | Verdi | Brukes til |
|---|---|---|
| natt | `#0b1030` | Bakgrunn, himmel om natta, mørke flater |
| filt | `#1f6fd1` | Biljardfilten, blå kule |
| neon | `#7fd4ff` | Neonskilt, fokusmarkering, glød |
| gull | `#f2b632` | Hvem som har turen, små detaljer |
| lampe | `#ff6a2b` | Små runde pilknapper, lamper over bordet |
| pasjon (plomme) | `#b0387a` | Hovedknapper, Pims replikker, kursiv undertekst |
| krem | `#fff8ec` | Paneler: stripa nederst, menyen, helsidene |
| blekk | `#2a1c14` | Tekst på krem |
| brun | `#6b3f22` | Overskrifter på krem |

Biljardkulene 1 til 8 har fargene `#f6c81a`, `#1f6fd1`, `#e23b2e`, `#7a3fb0`, `#ff6a2b`, `#1f9d55`, `#8d2b2b`, `#15151a`. Små kuler med tall brukes som ikoner foran titler.

### Skrift

- Titler og Pims replikker: serif (Georgia), ofte fet kursiv.
- Knapper og brødtekst: systemets sans-serif.
- På gata: små versaler med stor bokstavavstand («BOPHUT, KOH SAMUI»).

### Former

- Kremfargede paneler med store avrundinger (18 til 24 px) og en «tykk» underkant, som fysiske kort.
- Hovedknapper er plommefargede piller med en liten rund pil til høyre.
- «Play Pim» og «Look around» er tegnet som blanke biljardkuler (rosa og hvit).
- Valgene på gata er neonrør-knapper: «Website» med blå glød, «Experience Kira» med oransje glød.
- Pims snakkeboble er hvit med en liten spiss, og teksten er plommefarget kursiv.

### Lys, lyd og tid

- Dag og natt følger klokka på Samui. Himmelen går fra lys blå om dagen via oransje skumring til mørk natt, og neon og lyspærer gløder sterkere om natta.
- Ekte vær: temperaturen og været i Bophut står i linjen på gata (for eksempel «BOPHUT, KOH SAMUI, 28° AND SOME CLOUDS»), og det regner i 3D-baren hvis det regner der.
- Lyd: støt, kuler og omgivelseslyd. Bakgrunnsmusikk (bossa nova) kan slås av og på. Begge har bryter i menyen.

## 8. Experience Kira, skjerm for skjerm

Det finnes tre tilstander: **gata**, **bordet** og **et sted i rommet**. Tilbake-knappen på telefonen lukker ett lag om gangen: helside, sted, bordet, gata.

### 8.1 Gata (forsiden `/`)

Gjesten står på Main Road og ser fasaden: neonskiltet «Kira Bar & Restaurant», «WELCOME»-skilt, thailandske flagg, og Pim i døråpningen. Nederst:

- Linje med sted og vær.
- Åpen-skilt: «OPEN NOW UNTIL 02:00» eller «OPENS AT 14:00, PIM IS ASLEEP».
- To like store valg: «Website» (undertekst «Menu, photos and map») og «Experience Kira» (undertekst «3D bar and games»). Knappen heter «Opening the door» og er grå mens 3D-modellene lastes.
- Adressen «17, 20-22 Main Road, Bophut» med knappene «Call» og «Map».

![B1-3d-gata-kveld-aapent-mobil: Gata på mobil om kvelden (åpent).](bilder/B1-3d-gata-kveld-aapent-mobil.jpg)
![B2-3d-gata-dag-stengt-mobil: Gata på mobil om formiddagen (stengt). Lys himmel, oransje statusprikk.](bilder/B2-3d-gata-dag-stengt-mobil.jpg)
![B1-3d-gata-kveld-aapent-pc: Gata på pc om kvelden.](bilder/B1-3d-gata-kveld-aapent-pc.jpg)
![B2-3d-gata-dag-stengt-pc: Gata på pc om formiddagen.](bilder/B2-3d-gata-dag-stengt-pc.jpg)

### 8.2 Bordet

Kameraet flyr inn døra og stopper over biljardbordet. Pim står ved bordet.

- **Invitasjonen:** Pims boble er en knapp: «Sawasdee ka! Play pool with me?» med en oransje pil. Trykk starter et parti. Kommer gjesten tilbake, husker hun stillingen, for eksempel «You again! Me 1, you 0. Rematch ka?».
- **Første gang:** en animert hånd eller musepeker viser hvordan man drar køen: «Touch the table, pull back and let go» på berøringsskjerm, «Click the table, pull the mouse back and let go» med mus. Under står «Pull further for a harder shot».
- **Knapper nederst:** «Play Pim» (rosa kule) og «Look around» (hvit kule).
- **Lysende punkter** i rommet viser ting man kan trykke på, med små skilt som «DARTS», «KARAOKE» og «BAR». På mobil er bare dartskiva synlig fra bordet.
- **Øverst:** «Website» og menyknappen (tre streker).
- **Stengt bar (02:00 til 14:00):** Pim sover ved bordet. Første trykk vekker henne. Hun sier «Hm?! We open 14:00 na. OK, you look around ka», og så inviterer hun: «Or we play pool ka?».

![B3-3d-bordet-invitasjon-mobil: Bordet på mobil rett etter at man kom inn. Pims boble er en knapp, og hjelpeteksten viser hvordan man støter. (Den automatiske nettleseren bruker mus, så hjelpeteksten er musevarianten.)](bilder/B3-3d-bordet-invitasjon-mobil.jpg)
![B4-3d-meny-mobil: Menyen åpen på mobil.](bilder/B4-3d-meny-mobil.jpg)
![B17-3d-stengt-pim-sover-mobil: Inne i baren når den er stengt (dagslys). Pim er nettopp vekket og sier at de åpner 14:00.](bilder/B17-3d-stengt-pim-sover-mobil.jpg)
![B3-3d-bordet-invitasjon-pc: Bordet på pc.](bilder/B3-3d-bordet-invitasjon-pc.jpg)
![B4-3d-meny-pc: Menyen åpen på pc.](bilder/B4-3d-meny-pc.jpg)

**Menyen** (kremfarget kort øverst til høyre, med overskriften «Anything else ka?»):

- «Rack them again» (nytt parti)
- «Back outside» (ut på gata)
- Brytere: «Sound», «Music»
- «Get the app» (bare når nettleseren tilbyr installasjon)
- Lenker: «Website: menu, photos and map», «Call Kira», «Map», «Credits»

### 8.3 Partiet mot Pim

**Slik spiller man:** trykk på bordet, dra bakover for å sikte, og slipp for å støte. Jo lenger man drar, jo hardere støt. En siktelinje viser retningen, og en kraftmåler til venstre viser styrken (grønn, gul, rød). Man trenger ikke trykke «Play Pim» først: det første draget starter partiet.

**Regler** (Pim sier dem: «First to 5 wins. Black ball last ka, it counts 2.»):

- Gjesten støter først.
- En kule i hull gir 1 poeng og nytt støt.
- Svart 8 skal sist og gir 2 poeng.
- Bom, hvit kule i hull eller svart for tidlig: turen går til den andre.
- Først til 5 poeng vinner.

**Under partiet:**

- Poengtavle øverst: «You 2-0 Pim». En gull prikk viser hvem som har turen.
- «Look around» og de lysende punktene er skjult.
- «SPIN»-knappen nederst til høyre åpner en velger: en stor hvit kule der man setter et rødt punkt for hvor køen treffer. Teksten sier «Where the cue hits the white ball» og «High: it follows. Low: it comes back. Side: it bends off the cushion.» Knappen «Middle» nullstiller.
- Pim kommenterer i boblen, på enkelt engelsk slik en thai snakker, med «na» og «ka»: «Oh! Good shot na.», «You miss! My turn na», «Thank you ka. So kind.», «Easy na.»
- Pim går rundt bordet, sikter og støter selv med den samme fysikken som gjesten.

**Pims fire nivåer.** Nivået er 1 første gang og går ett opp for hver seier, til 4. Det lagres på gjestens telefon.

| Nivå | Slik spiller hun | Høyst kuler per tur |
|---|---|---|
| 1 | Vurderer 2 støt, sikter ganske unøyaktig, planlegger ikke | 1 |
| 2 | Vurderer 4 støt, regner på støtet først | 2 |
| 3 | Vurderer 12 støt, sikter nøyaktig | 3 |
| 4 | Vurderer 36 støt, prøver støtet med små feil først, bommer 6 % av sikre støt | ingen grense |

Åpningsreplikken følger nivået: «OK! You break first na.» (1), «You beat me last time. Now I try harder na. You break.» (2), «OK, no more nice Pim ka. You break.» (3), «Now I play like at Kira na. You break.» (4).

**Resultatkortet.** Når partiet er slutt, vises et kort med et bilde av Pim, overskriften «I beat Pim at pool!» eller «Pim beat me at pool», resultatet (for eksempel «5-1»), en replikk fra Pim og stillingen totalt («All time: me 1-0 Pim. Can you beat her?»). Knapper: «Share» (deler bildet) og «Play again». Under står «Show this to Pim at the bar.» ved seier og «Save it, share it or win it back.» ved tap. Hensikten er at gjesten viser kortet til Pim i baren.

![B13-3d-sikter-mobil: Gjesten sikter på mobil. Siktelinje fra den hvite kula, kraftmåler til venstre, poengtavle øverst, «SPIN» nederst til høyre.](bilder/B13-3d-sikter-mobil.jpg)
![B14-3d-pims-tur-mobil: Pims tur på mobil. Gull prikk ved «Pim» i poengtavla, replikk i boblen.](bilder/B14-3d-pims-tur-mobil.jpg)
![B15-3d-skru-velger-mobil: Skru-velgeren på mobil.](bilder/B15-3d-skru-velger-mobil.jpg)
![B16-3d-resultatkort-mobil: Resultatkortet på mobil etter tap (4-5).](bilder/B16-3d-resultatkort-mobil.jpg)
![B13-3d-sikter-pc: Gjesten sikter på pc.](bilder/B13-3d-sikter-pc.jpg)
![B14-3d-pims-tur-pc: Pims tur på pc.](bilder/B14-3d-pims-tur-pc.jpg)
![B15-3d-skru-velger-pc: Skru-velgeren på pc.](bilder/B15-3d-skru-velger-pc.jpg)
![B16-3d-resultatkort-pc: Resultatkortet på pc etter seier (5-1).](bilder/B16-3d-resultatkort-pc.jpg)

### 8.4 Stedene i rommet («Look around»)

«Look around» flyr kameraet til fire steder etter tur. Man kan også trykke rett på et lysende punkt. Hvert sted har en smal kremfarget stripe nederst med kule og tittel, én linje i kursiv, hovedknapp, pil forrige og neste, og kryss tilbake til bordet. På mobil kan man sveipe stripa til neste sted.

| Sted | Tittel og linje | Knapper og hva som skjer |
|---|---|---|
| Bardisken | «The bar», «Pick a drink and watch Pim make it» | «Mix me one» åpner helsiden «Mix me one» med cocktailene og prisene. Velg en, og Pim blander den i 3D i riktige farger («Pim is making a Gin & Tonic»). «Menu» går til Drinks på den vanlige siden (`/all/#s2`). |
| TV-en | «On the TV», «Today's big matches. Ask Pim to put yours on» | «Matches» åpner helsiden «Today's matches» med samme kampliste som Sport-skjermen. «This week» går til `/football/`. TV-ene i baren viser de fem viktigste kampene som tekst. |
| Dartskiva | «Darts», «Tap the board to throw a dart» | «Throw a dart» kaster en pil. Pim kommenterer: «Bullseye?! OK, who are you ka», «Not bad na. Real darts at Kira ka.», «The board is the round thing ka». |
| Karaokehjørnet | «Karaoke corner», «Tap the mic, or turn the music on» | «Sing» spiller en liten jingle, og Pim svarer («You sing first na», «I sing, you dance. Deal na?»). «Stop music» / «Play music» slår musikken av og på. |

I tillegg finnes små hemmeligheter: man kan trykke rett på dartskiva, dragen i veggmaleriet, mikrofonen og discokula.

![B5-3d-sted-bardisken-mobil: Bardisken på mobil med stripa «The bar».](bilder/B5-3d-sted-bardisken-mobil.jpg)
![B6-3d-velg-drink-mobil: Helsiden «Mix me one» på mobil.](bilder/B6-3d-velg-drink-mobil.jpg)
![B7-3d-pim-lager-drink-mobil: Pim blander drinken. Linjen i stripa sier hva hun lager.](bilder/B7-3d-pim-lager-drink-mobil.jpg)
![B8-3d-sted-tv-mobil: TV-en på mobil med stripa «On the TV». TV-en viser en av kveldens kamper som tekst. (Klokka er stilt til lørdag 19. desember.)](bilder/B8-3d-sted-tv-mobil.jpg)
![B9-3d-kamper-mobil: Helsiden «Today's matches» på mobil (samme stilte klokke).](bilder/B9-3d-kamper-mobil.jpg)
![B10-3d-sted-dart-mobil: Dartskiva på mobil med stripa «Darts».](bilder/B10-3d-sted-dart-mobil.jpg)
![B11-3d-dart-kastet-mobil: Etter et kast. Pilen står der den traff, og linjen i stripa er Pims kommentar.](bilder/B11-3d-dart-kastet-mobil.jpg)
![B12-3d-sted-karaoke-mobil: Karaokehjørnet på mobil.](bilder/B12-3d-sted-karaoke-mobil.jpg)

![B5-3d-sted-bardisken-pc: Bardisken på pc.](bilder/B5-3d-sted-bardisken-pc.jpg)
![B6-3d-velg-drink-pc: Helsiden «Mix me one» på pc.](bilder/B6-3d-velg-drink-pc.jpg)
![B7-3d-pim-lager-drink-pc: Pim blander drinken, på pc.](bilder/B7-3d-pim-lager-drink-pc.jpg)
![B8-3d-sted-tv-pc: TV-en på pc.](bilder/B8-3d-sted-tv-pc.jpg)
![B9-3d-kamper-pc: Helsiden «Today's matches» på pc.](bilder/B9-3d-kamper-pc.jpg)
![B10-3d-sted-dart-pc: Dartskiva på pc.](bilder/B10-3d-sted-dart-pc.jpg)
![B11-3d-dart-kastet-pc: Etter et kast, på pc.](bilder/B11-3d-dart-kastet-pc.jpg)
![B12-3d-sted-karaoke-pc: Karaokehjørnet på pc.](bilder/B12-3d-sted-karaoke-pc.jpg)

## 9. Musepekeren og den hvite katten (bare den vanlige siden)

En liten, tegnet hvit katt er sidens maskot på de vanlige sidene. Den er tegnet flatt i 2D på et gjennomsiktig lerret over siden.

**På pc:**

- Musepekeren er en liten biljardkø.
- Når pekeren står over noe som kan trykkes på (en kule, en knapp, en lenke), titter katten opp bak det elementet og holder potene på kanten. Den kommer på forskjellige måter: titter opp, henger ned ovenfra eller kommer inn fra siden.
- Katten forsvinner når pekeren flytter seg bort.

**På mobil** finnes ikke hover, så katten gjør bare to ting, hver av dem én gang:

1. **Sveipehint:** første gang bildekortene under «House favourites» er helt synlige, titter katten opp bak neste kort og dytter raden litt til siden og tilbake, så gjesten ser at kortene kan sveipes. Vises aldri igjen på den telefonen, og ikke i det hele tatt hvis gjesten sveiper selv først.
2. **Hjelp når noen leter:** har gjesten rullet opp og ned i cirka 20 sekunder uten å trykke på noe, kommer katten opp bak «Message»-knappen i bunnlinja og vinker i 4 sekunder. Én gang per besøk.

Et trykk hvor som helst får katten til å gå. Katten vises ikke når brukeren har bedt om mindre bevegelse, og ikke i 3D-baren.

![G1-katt-bak-kule-pc-1: Pc. Køen peker på kula «Sport», og katten titter opp bak kula. (Køen er lagt inn i bildet for å vise pekeren.)](bilder/G1-katt-bak-kule-pc-1.jpg)
![G2-katt-bak-knapp-pc-1: Pc. Katten bak knappen «Map».](bilder/G2-katt-bak-knapp-pc-1.jpg)
![G3-mobilkatt-sveipehint-1: Mobil. Katten titter opp bak det neste bildekortet.](bilder/G3-mobilkatt-sveipehint-1.jpg)
![G3-mobilkatt-sveipehint-2: Mobil. Katten har dyttet raden til siden.](bilder/G3-mobilkatt-sveipehint-2.jpg)
![G4-mobilkatt-hjelp-1: Mobil. Katten vinker bak «Message» i bunnlinja.](bilder/G4-mobilkatt-hjelp-1.jpg)

## 10. Kampsiden (`/football/`)

Overskrift: «Football on TV in Bophut this week». Siden bygges på nytt hver morgen (Samui-tid) med ferske kamper fra ESPN, og den er laget for å bli funnet i Google-søk som «football bophut».

- Toppbilde fra en kampkveld hos Kira, og lenken «Kira» tilbake til Sport-skjermen (`/all/#s4`).
- Ingress: «The big matches on the TV at Kira Bar & Restaurant, Main Road, Bophut. Times are Samui time. Open 14:00 to 02:00 every day.»
- Uthevet linje når uka har en storkamp: «Big match: **Liverpool v Spurs**, Sat 19 Dec at 00:30».
- Kampkort per dag («Saturday 19 December»). Hver rad: tid i gull rute, en fargestripe, lagene, ligaen, og merket «Big match» der det gjelder.
- En kamp som starter etter midnatt, står under kvelden før, fordi baren er åpen til 02:00.
- Lenken «Picture of this week's matches» åpner en ferdig plakat med ukas kamper, i samme stil.
- Knapper: «Message Pim», «Call Pim», «Map».
- Bunnlinja «Call / Map / Message» som på resten av den vanlige siden.

**Hvilke kamper kommer med:** Premier League, Champions League, La Liga, Serie A, Bundesliga, Ligue 1, Europa League, FA Cup og VM. Bare kamper som starter mens Kira er åpen. Kamper med kjente storlag kommer først. Opptil fire kamper per kveld på kampsiden.

**«Big match»** er bevisst strengt: VM-kamp, to toppklubber mot hverandre, et kjent derby, eller kvartfinale og senere med et stort lag. De fleste kvelder har ingen.

![D1-football-mobil-1: Kampsiden på mobil, toppen.](bilder/D1-football-mobil-1.jpg)
![D1-football-mobil-2: Kampsiden på mobil, søndagens kamper og lenken til ukeplakaten.](bilder/D1-football-mobil-2.jpg)
![D1-football-mobil-3: Kampsiden på mobil, bunnen.](bilder/D1-football-mobil-3.jpg)
![D1-football-pc-1: Kampsiden på pc.](bilder/D1-football-pc-1.jpg)
![D1-football-pc-2: Kampsiden på pc, rullet ned.](bilder/D1-football-pc-2.jpg)

## 11. Den kinesiske siden (`/zh/`)

En kortere utgave av den vanlige siden på forenklet kinesisk, for kinesiske turister. Samme design, men bygget som én lang side: forsiden har de samme seks kulene med kinesiske navn, og et trykk ruller ned til riktig del (cocktails, Pim og biljard, fotball og sport, mat, arrangementer, finn oss) i stedet for å bytte skjerm. Drikkemenyen har kinesiske gruppenavn med det engelske navnet ved siden av, og drinknavnene står på engelsk slik de gjør på menyen i baren. Bunnlinja har to knapper: ring, og kart i en kinesisk karttjeneste. Katten og køen brukes ikke på denne siden, og 3D-baren finnes bare på engelsk.

![C1-zh-mobil-1: Den kinesiske forsiden på mobil.](bilder/C1-zh-mobil-1.jpg)
![C1-zh-mobil-2: Den kinesiske siden, rullet ned til cocktails.](bilder/C1-zh-mobil-2.jpg)
![C1-zh-mobil-3: Den kinesiske siden, menygruppene.](bilder/C1-zh-mobil-3.jpg)
![C1-zh-pc-1: Den kinesiske siden på pc.](bilder/C1-zh-pc-1.jpg)

## 12. Personvernsiden (`/privacy/`)

Overskrift «Privacy», ingress «What this website and Kira Bar & Restaurant keep about you. Short version: almost nothing.» Fem kort:

- **«This website»:** ingen informasjonskapsler, sporing, reklame eller besøksstatistikk. Noen få ting lagres bare i gjestens nettleser.
- **«Other services the page uses»:** vær fra MET Norway og kamptider fra ESPN, uten navn eller e-post. Kart, Messenger og kalender åpner andre tjenester.
- **«Pool tournaments»:** navn gjesten velger, nivå, makker og resultater, og e-post ved konto. Slettes ved å spørre Pim.
- **«Football posts on Google»:** Kira legger ut kamper på sin egen Google-profil, uten data om gjester.
- **«Contact»:** adresse, telefon, «Message Pim», «Call Pim».

![E1-privacy-mobil-1: Personvernsiden på mobil, toppen.](bilder/E1-privacy-mobil-1.jpg)
![E1-privacy-mobil-2: Personvernsiden på mobil, midten.](bilder/E1-privacy-mobil-2.jpg)
![E1-privacy-pc-1: Personvernsiden på pc.](bilder/E1-privacy-pc-1.jpg)

## 13. Kira Pool Nights (`/pool/`)

En egen liten app for poolturneringer i baren. Den er ferdig bygget, men står i **testmodus**: gjester ser bare kortet «Coming soon» med teksten «Pool nights at Kira are being set up. Ask Pim at the bar.» Bare verter som er logget inn, ser resten. Derfor finnes det bare ett bilde av denne delen. Resten er beskrevet ut fra koden.

**Design:** samme marineblå og krem som 3D-baren. Marineblå bakgrunn (`#0b1030`), kremfargede kort (`#fff8ec`) med 20 px avrunding, titler i Georgia, lyseblå lenker (`#7fd4ff`), teglrøde hovedknapper (`#b9461a`). Smal kolonne (maks 560 px), laget for telefon.

**Skjermer for gjesten:**

- **Forsiden:** dagene framover (opptil 14 dager), det som spilles nå, og siste vinnere. Påmelding: «Pick a day, a nickname and your level. It takes a minute.»
- **Nivå** velger gjesten selv: «New to pool», «Now and then», «Good», «Very good».
- **Makker:** «Pick a team-mate, or come alone». Kommer man alene, blir man satt sammen med noen.
- **Innsjekk i baren:** gjesten skriver en spillerkode som Pim gir når gjesten bestiller eller betaler for å spille (standard 100 baht uten bestilling).
- **Kveldens side:** hvem man møter, hvilket bord, og knapper for å melde resultatet. Sier begge lag det samme, lagres resultatet. Er de uenige: «Both sides say they won. Pim decides.»
- **«My games»:** profil, dagene man er påmeldt, og konto med e-post og passord for stamgjester.
- **«Kira Ladder»:** rangering over tid. Man må ha spilt minst tre kamper for å stå der.
- **Påminnelse:** knapp som legger kvelden i telefonens kalender.

**Skjermer for verten (Pim):** «Pool admin» med ukeplan, dagene framover, «Post a tournament», dagens spillerkode, hvem som er sjekket inn, trekning, og avgjørelse ved uenighet. Formatene er utslagsturnering, alle mot alle og «King of the table». Baren har to bord.

**TV-tavla:** en egen visning for TV-en i baren som viser hvem som spiller på hvilket bord, hvem som er neste, og en QR-kode med «Scan to sign up».

![F1-pool-mobil-1: Kira Pool Nights på mobil slik gjester ser den nå: «Coming soon».](bilder/F1-pool-mobil-1.jpg)
![F1-pool-pc-1: Kira Pool Nights på pc.](bilder/F1-pool-pc-1.jpg)

## 14. Automatikk i bakgrunnen (ikke synlig for gjesten)

- **Daglig bygging:** siden bygges på nytt hver morgen Samui-tid, så kampsiden og reservelisten på Sport er ferske.
- **Google-innlegg om storkamper:** når kvelden har en «Big match», legges kampen ut som hendelse på Kiras Google-bedriftsprofil med bilde og lenke til kampsiden. Kvelder uten storkamp gir ingen innlegg.
- **Ukesrapport:** hver mandag får eieren en e-post med tall fra Google-profilen (visninger, veibeskrivelser, anrop, klikk, søkeord, nye anmeldelser).
- **Søkesynlighet:** strukturerte data om baren (adresse, åpningstid, meny), sitemap, og en `llms.txt` med fakta for KI-assistenter.

## 15. Tekststemmen

- **Den vanlige siden:** korte, konkrete setninger i vanlig engelsk. Ingen superlativer og ingen emojier. Pim omtales ved navn, og det meste ender med en oppfordring om å spørre henne.
- **Pim i 3D-baren:** enkelt engelsk slik en thai snakker det, med «na» og «ka» på slutten. Hun erter vennlig og er aldri slem: «She looks sweet and innocent, but she will most likely beat you.» Mange replikker ender med å invitere gjesten til den ekte baren: «Come Kira, we play for real na!»

## 16. Det som ikke er avbildet

- Turneringsappen bak «Coming soon» (gjest, vert, TV-tavle, ladder). Den krever vertsinnlogging.
- Linjen «Live now» på forsiden. Den vises bare mens en kamp faktisk er i gang.
- Regn i 3D-baren, og lyd og musikk.
- Skjermer smalere enn 390 punkter og nettbrett.
- Alle bildene er tatt i en automatisk nettleser på en pc, ikke på en ekte telefon.
- Bildene av kamplister (A7-all-sport-mobil-1, -1b, A7-all-sport-pc-1, B8 og B9) er tatt med klokka stilt til lørdag 19. desember 2026 kl. 20:00 Samui-tid, og kampdataene er hentet inn via et hjelpeprogram fordi den automatiske nettleseren ikke fikk svar fra ESPN selv.
