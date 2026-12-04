# SANCI: az éles főoldal asztali igazítása (2026-12-04)

Aktív tervezési keret: SANCI DARK DEPTH P02/P03, QA-005, WEB-010. A brand főoldal asztali korrekciója önálló, a teljes Editor kézi elfogadása továbbra is OPEN.

- A régi Chrome desktop minta szerint az adáskártya, a lejátszó és a csatornasor különböző vonalakra került. Keskeny köztes méretnél a klip borítója és a klip szövege geometriailag fedte egymást.
- A navigáció, footer és tartalmi szakaszok közös, középre zárt keretben maradtak. A hero, a klip és a csatornák ugyanazt a kétoszlopos rácsot használják: balra a címek és leírások, jobbra az adáskártya, videó és profilgombok. Az új CSS csak a kezdőlapon és csak 721 CSS px-től aktív. A tartalmi sorrend, a menü, az oldal URL-jei, a mobil elrendezés, az integrációk és az admin változatlanok.
- A vizuális ellenőrzés 320/768/1024/1280/1440/1920 px keretben (effektív 305/753/1009/1265/1425/1905 CSS px): nincs vízszintes túlcsordulás, a klip szövege és a lejátszó nem fedik egymást. A közös jobb és bal kezdővonal eltérése legfeljebb 1 CSS px. Ez asztali Chrome böngészős teszt, nem fizikai Windows/Edge-eszköz.
- A generátor 29 oldalt állított elő, a főoldal pontosan egyezett. Publikus márka/routing tesztek 13/13, web013 runtime tesztek 12/12, TypeScript, 17 tervteszt, 396 követési bejegyzés egyezett. Csak olvasó D1 SELECT: 40 sor olvasva, 0 írva. Kiadási dry run: PASS 391 eszközzel. Nincs új költség vagy D1-módosítás.

## Éles kiadás

- Runtime 70a6d1cc5ea73724643e5d9bfe22290a0372b0cd (tree fc3b07f0e7cd04169b2b6fdce63a2a9228a5c7c6); Cloudflare build 45934737-4018-4bb6-8730-583c7828c07b outcome success. Deployment 662b5b68-f7ea-444d-8e16-b2f93c06444c, version f634071c-f2c9-4860-8142-8c40de75f20f 100% (2026-12-04T17:35:26.991024Z).
- Az éles HTML és a kezdőlapi CSS SHA-256 egyezett (2/2); /api/health HTTP 200. Éles Chrome: 1348 CSS px, közös bal szél 54 px, jobb oszlop kezdete 576–577 px, nincs vízszintes túlfutás. Az Adásrend valós ideje 13:00, a kiemelt klipre ugrás működik, az öt gyors elérés sorrendje változatlan. Az első böngészős újratöltés régi cache-t mutatott; az új URL-paraméterrel a friss elrendezést ellenőriztük.
