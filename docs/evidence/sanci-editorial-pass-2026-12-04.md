# SANCI: creator-oldalak és személyesebb szöveg (2026-12-04)

Aktív keret: SANCI DARK DEPTH P02/P03, QA-005, WEB-010, WEB-015, WEB-032. A teljes Visual Editor elfogadása továbbra is OPEN.

- 11 publikus oldal, egy egységes, középre zárt szerkesztési ritmus. Elsődleges a PC-s beavatkozás, a mobilos menü és alapstruktúra megmaradt. Shop és Kapcsolat fájlja változatlan. Közösség, Közös játék, Nyereményjáték és Hűség: középre zárt, belül balra olvasható FAQ. A részvételi és nyereményjáték-állapot változatlan.
- A Rólam munka melletti indulásról, fejlődésről, játékról és közösségről szól; nincs privát pénzügyi részlet. A kapucnis kép csak szándékosan kinyitható apró utalás. Együttműködés: olvasható tipográfia, konkrét megkeresési útmutató, kitalált partnerek nélkül. Napló és YouTube/TikTok: szerkesztői finomhangolás, meglévő tabok és valódi linkek megtartva.
- Főoldal: következő adás külön kiemelve, a jövőbeli YouTube/TikTok videóblokktól elkülönített három közvetlen profil, kézírásos, animált és megállítható szponzorsáv. Nincs főoldali Twitch-klip, hamis videó vagy partner.
- Twitch: a valódi kiemelt klip és VOD-archívum megmaradt. Az élő lejátszó és a chat csak kérésre tölt be kereteket; nincs autoplay, a parent az aktuális HTTPS host. Keskeny nézetben Twitch-link a fallback. A megoldás a Twitch fejlesztői embed dokumentációját követi, nem igényel új jogosultságot és nem továbbít chatüzenetet SANCI backendnek.
- Szerkezeti minták: [TheVR](https://thevr.hu/) az élő és a következő stream külön kezelésére, [CohhCarnage](https://cohhlinks.com/) a nézés, közösség és támogatás elkülönítésére, [100 Thieves](https://100thieves.com/pages/creators) az eltérő céloldalak szerepére. A SANCI arculat saját.
- Chrome: 13 oldal × 320/768/1440 px, 39 nézet; a vizsgált ablakméreteken nincs vízszintes túlcsordulás, a programok FAQ-ja középre igazodik. A pulcsis rész zárva indul és Enterrel kinyitható; szponzorsáv szüneteltethető. Célzott tesztek 36/36, TypeScript, 17 tervteszt, 396 követési bejegyzés, SELECT-only D1 40 sor/0 módosítás, Wrangler dry run 393 eszközzel.
- A generátor 29 oldalt állított elő, a 11 érintett közül 10 bájtpontosan egyezett. A Twitch generált régi forrása nem tartalmazza a már éles, külön fejlesztett VOD-polcot; az éles változat közvetlen javítása ezt megőrizte. Teljes újrageneráláskor ezt az önálló blokkot meg kell őrizni.

## Éles visszaellenőrzés

- Runtime 3cf7877a3e2e9cf7d1c96b08dcdfc792a34fbb3e (tree 0fa82e5f2f7dc391275af409c26affee50a0d38c), Workers Builds e0028306-96d4-4328-8b46-ea90ecfb6947, outcome success. Worker deployment 9463d441-cc64-4016-8019-d50cc8693d26, version e0ea6051-d444-4a0c-b589-0c7ec16a1ff6 100% (2026-12-04T18:04:35.023643Z).
- 31/31 éles SHA-256 egyezés: mind a 29 oldal és 2 módosított eszköz. Health OK. Éles Chrome: 0 Twitch-keret kattintás előtt; kérésre a Twitch valódi Offline képernyője és a csatornachat betöltődött, majd bezárásra eltűnt. A lejátszó 603 × 375 px. Tényleges élő képet offline állapotban nem lehetett ellenőrizni.
- Távoli: kanonikus terv és aktív pont, F0, Twitch PASS; production source smoke és Editor Core az ellenőrzéskor folyamatban. Nem jelent teljes Editor-elfogadást. Új költés, új Twitch-jogosultság és adatbázis-írás nincs.
