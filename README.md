# Formkurve

Personligt træningsdashboard til Garmin-data. Ingen server og intet build-trin: kun statiske filer, som kan ligge på GitHub Pages. Data hentes på samme måde som i [TriQuest](https://github.com/SebastianBalslev/triquest) med en personlig Garmin-nøgle gennem din egen Cloudflare-proxy.

| Side | Indhold |
|---|---|
| I dag | Kondition, træthed og overskud, ugens timer, konklusioner, restitution, daglige vaner |
| Plan | Månedskalender med udførte og kommende pas. Træningsprogram frem til målet. Pas krydses af, når de kommer ind fra Garmin, og kan flyttes, gøres rolige eller springes over |
| Pas | Alle træninger. Hvert pas har puls, tempo, kilometertider, pulszoner, pulsdrift, højde og rutens form |
| Form | Overskud, ugentlig belastning, løbeøkonomi, tid i zoner |
| Mål | Nedtælling, længste pas mod løbsdistancen, ugesnit, forslag til faser |
| Helbred | Søvn, HRV, hvilepuls, stress, Body Battery, VO₂max |
| År | Timer pr. måned, fordeling, længste pas, hurtigste stræk, alle dage |

## Kom i gang

1. **Slå Pages til**: *Settings → Pages → Deploy from a branch → main / (root)*. Siden får adressen `https://sebastianbalslev.github.io/formkurve/`.
2. **Åbn siden i samme browser som TriQuest**, og tryk *Opsætning → Brug forbindelsen fra TriQuest*. I en anden browser skal du selv indsætte nøgle og proxy-adresse. Nu hentes dine træninger.
3. **Giv Formkurve sin egen proxy** for også at få søvn, HRV, hvilepuls, stress og Garmins pulszoner. Proxyen fra TriQuest tillader kun aktiviteter. Tryk på knappen, og indsæt den nye adresse under *Opsætning → Proxy-adresse → Skift proxy*. TriQuest skal ikke ændres.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/SebastianBalslev/formkurve/tree/main/proxy)

Er TriQuest lagt på hjemmeskærmen på en iPhone, deler den ikke data med Safari. Så skal nøglen indsættes igen. Garmin giver kun én nøgle ad gangen, så en ny nøgle skal også ind i TriQuest.

Første gang hentes 400 dages træning og 120 dages helbredsdata. Derefter hentes nyt, når siden åbnes, højst hvert 15. minut. FIT-filen til et pas hentes først, når du åbner passet.

## Sådan regnes det

- **Belastning**: Banisters TRIMP, minutter × pulsreserve × 0,64 × e^(1,92 × pulsreserve). Pas uden puls tæller ikke med.
- **Kondition og træthed**: eksponentielt vægtede snit over 42 og 7 dage. **Overskud** er forskellen.
- **Makspuls**: din indstilling, ellers Garmins, ellers den højeste målte. **Hvilepuls**: din indstilling, ellers Garmins, ellers antaget 50.
- **Løbeøkonomi**: meter pr. pulsslag på løbeture over 4 km, uden terrænløb.
- **Restitution**: seneste værdi mod medianen af de 28 forrige dage. Det er en rettesnor, ikke lægelig rådgivning.

- **Træningsprogram**: starter ved dit snit for de fire seneste hele uger (mindst 2,5 timer), stiger jævnt og højst 10 % pr. uge mod det timetal, du vælger, med en let uge hver fjerde uge og to ugers nedtrapning. Et pas regnes som gennemført ved mindst 60 % af den planlagte tid i samme gren og uge. Programmet er vejledende.
- **Fast program til Ironman Nice 2027**: 36 uger i `src/program.js`. Det kan vælges på Plan-siden, når målet er en fuld distance 12. september 2027. Intensiteten står som procent af FTP og bliver til watt ud fra dine egne tal, som kun gemmes i browseren.

## Backup

*Opsætning → Backup* gemmer mål, program, vaner og indstillinger i en fil. Garmin-nøglen er ikke med.

## Privatliv

Nøgle, træninger og helbredsdata ligger kun i browserens IndexedDB. Repoet indeholder ingen af dine data, og mappen `data/` er udelukket i `.gitignore`.

## Udvikling

`npm test` kører testene. `npm start` starter en lokal server. Hæv `CACHE` i `sw.js`, hvis du tilføjer eller omdøber filer.

FIT-læseren er [fit-file-parser](https://github.com/jimmykane/fit-parser) (MIT, se `vendor/`).
