# Kira Bar & Restaurant på mobil

**Jeg anbefaler B, «Hos Pim».** Gjesten ser hvem som samles rundt bordet, får svar på om det er åpent og kan trykke på «Map» med én gang. Den som lurer på hva som skjer i kveld, kan spørre Pim direkte.

## Dagens førsteinntrykk

Jeg er enig i at siden virker delt. På vei fra [gata](../dagens-side/bilder/B1-3d-gata-kveld-aapent-mobil.jpg) til [forsiden på /all/](../dagens-side/bilder/A1-all-forside-aapent-mobil-1.jpg) og videre til [bardisken](../dagens-side/bilder/B5-3d-sted-bardisken-mobil.jpg) må gjesten lære tre uttrykk for en hovedknapp. Først lyser den som et neonskilt, så er den gul, så er den plommefarget. På den vanlige forsiden konkurrerer skiltet, lysslyngene og de svaiende kulene om blikket. Gruppebildet med Pim er gjemt [et stykke ned på Sport](../dagens-side/bilder/A7-all-sport-mobil-2.jpg).

Gata viser allerede åpningsstatus, kort adresse, «Call» og «Map». Men på en 360 px bred skjerm står adressen med [10,5 px skrift](../../src/style.css) under to store valg. For å se drikkemenyen må gjesten forstå at «Website» er riktig valg og deretter finne «Drinks». På `/all/` er kontaktknappene gode, men adressen kommer [etter de seks kulene](../dagens-side/bilder/A1-all-forside-aapent-mobil-2.jpg).

[Oppstarten](../../src/boot.ts) velger i dag 3D når nettleseren støtter WebGL 2. Det sier lite om hvor god dekning gjesten har. Jeg vil bruke den [ferdigskrevne HTML-en fra /all/](../../scripts/prerender.mjs) på hovedadressen og vente med 3D til gjesten takker ja til å spille.

## Tre retninger

Hvert par viser først hele åpningsskjermen på `/` kl. 21 på Samui, deretter samme bardisk i 3D. Tegneflaten er **360 × 650 px**. Trykk på en skisse for å se den i dobbel oppløsning. Dette er stillbilder til vurdering.

### A · Det blå skiltet

[<img src="retninger/a-forside.png" width="360" alt="A. Fasaden med det blå skiltet over åpningstid, adresse, Map, Call, Drinks og Play Pim.">](retninger/a-forside.png)
[<img src="retninger/a-bar.png" width="360" alt="A. Mørkeblått panel over bardisken med lyseblå Mix me one og egen Menu-knapp.">](retninger/a-bar.png)

**Best for den som står på Main Road.** Fasaden viser hva man skal se etter. «Map» får mest vekt. Bildet av glasset på biljardbordet leder til drikkemenyen. De andre delene ligger i menyen øverst til venstre.

Marineblått og isblått, systemskrift, 20 px sidemarg og avrundede knapper. Panelet ved bardisken har samme overkant som feltet under fasaden. Et trykk gir et kort fargeskift. Ulempen er at gjesten ser lite av menneskene inne i baren.

### B · Hos Pim

[<img src="retninger/b-forside.png" width="360" alt="B. Pim og gjester ved biljardbordet, åpningsstatus, full adresse, Drinks, Pims invitasjon og fast rad med Call, Map og Message Pim.">](retninger/b-forside.png)
[<img src="retninger/b-bar.png" width="360" alt="B. Den buede bildekanten går igjen på det lyse panelet ved bardisken, med plommefarget tittel og Mix me one.">](retninger/b-bar.png)

**Best for den som fortsatt velger bar.** Under gruppebildet står åpningstid og adresse, med «Drinks» rett under. Kontaktknappene ligger fast nederst. Pims egen [åpningsreplikk fra spillet](../../src/content.ts) blir en invitasjon på forsiden. «Sawasdee ka! Play pool with me?» Menyen øverst til venstre gir tilgang til alle seks delene.

Krem og plomme, kursiv Georgia til navn og replikker, systemskrift til fakta og knapper. Bildet har 18 px sidemarg og en svak bue som går igjen i spillpanelet. Den fylte knappen viser hovedvalget begge steder. Panelet tones inn på et øyeblikk. Den lyse flaten kan oppleves sterk om kvelden, og fasaden blir først synlig på «Find us».

**Derfor ville jeg valgt B.** Av de 436 som så Kira på Google forrige uke, gikk to videre til nettsiden. For den som allerede har sett kart og åpningstider, kan det avgjørende spørsmålet være «Vil jeg trives der?». Gruppebildet gir et bedre svar på det enn fasaden i A eller menyen i C. Samtidig ligger kartet like lett tilgjengelig for den som er på vei.

### C · Kamptavla

[<img src="retninger/c-forside.png" width="360" alt="C. Stor åpningsstatus og full adresse over Map og Call, seks direktevalg med Drinks først, og et bilde av biljardspillet.">](retninger/c-forside.png)
[<img src="retninger/c-bar.png" width="360" alt="C. Grønt panel med piler på hver side av The bar, gul Mix me one og stor Menu-knapp.">](retninger/c-bar.png)

**Best for den som leter etter noe bestemt.** Alle seks delene ligger åpent i tre rader. «Drinks» er markert og «Sport» er ett trykk unna. Åpningsstatus, adresse og alle snarveiene kommer før det første bildet.

Mørkegrønt og gult, smale overskrifter i Barlow Condensed, systemskrift til adresse og knapper. Rette skiller, 18 px sidemarg og knapt avrundede hjørner. Pilene ved tittelen gir plass til to brede knapper under. Valg markeres med farge med én gang. Flere synlige valg gir et travlere førsteinntrykk.

## Felles for alle tre

- **Åpent og stengt.** Teksten følger [Samui-tid](../../src/tid.ts), også etter midnatt. Jeg har sjekket «Opens at 14:00, Pim is asleep» i alle tre skissene. Uten JavaScript vises «Open 14:00 to 02:00 every day». Adresse, telefonlenke, kart og «Drinks» til `/all/#s2` skal virke selv om bildet uteblir. «Live now» får plass etter disse valgene.
- **Lesing og trykk.** Adressen er satt med 18 px skrift. Knappene er tegnet for trykkflater på minst 48 × 48 px. Status står med ord. Undersidene og spillpanelene får samme farger, skrift, avstander, knapper og synlige fokusmarkering som forsiden. Ved `prefers-reduced-motion` vises endringer i grensesnittet umiddelbart.
- **Spillet.** «Play Pim» inviterer til «Experience Kira». Gata og «Look around» beholdes. Ved bardisken åpner «Mix me one» drinkvalget i spillet, mens «Menu» går til den virkelige menyen. Bare knappene og panelet er tegnet på nytt. Scenen og spillereglene er urørt.
- **Navigasjon og innhold.** Alle adresser og skjermvalg beholdes, også `#s5` og `#s7` inne på Events. Lysslynger, glassreflekser og automatisk svai er utelatt fra skissene. Ingen skjerm, funksjon, tekst, pris eller opplysning er fjernet fra nettstedet.

## Bildebruk i skissene

Originalene er urørt. Bildene er skalert proporsjonalt og beskåret som angitt. Det er ingen retusjering eller endring av lys, farger eller motiv.

| Skisse | Kilde | Utsnitt |
| --- | --- | --- |
| A | [Fasaden](../../public/img/front-night.jpg) | Venstre kant beskåret for å få med hele skiltet til høyre. |
| A | [Glasset på bordet](../../public/img/real/bg-pool.webp) | Lite utsnitt rundt glasset og kulene ved «Drinks». |
| B | [Pim og gjestene](../../public/img/real/sport-group.webp) | Full bredde med mindre tak og bordkant. Buet overkant. |
| C | [Biljard](../../public/img/real/sport-shot.webp) | Bredt utsnitt rundt spilleren og bordet. |
| Alle tre | [B5 fra dagens 3D-bar](../dagens-side/bilder/B5-3d-sted-bardisken-mobil.jpg) | Samme utsnitt mellom de gamle kontrollene. Nye knapper og paneler ligger over skjermbildet. |
