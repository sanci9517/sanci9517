# EDT-032–034 — előnézet, külön publikálás és publikus paritás

**Eredmény:** az EDT-032/033/034 automatizált útvonalai és a jelenlegi éles forrás egyezése igazolt; a három ID PARTIAL marad, amíg az élő, két Creator fiókos elfogadás és az ismert kézi QA-18 W13-01 eset nem zárul le.

## Éles forrás

- Runtime forrás SHA `3fcd572650953ab7ec5a815578b172b987fe7237`; aktuális `v2/foundation` HEAD `ecd047af972fa94d1adc41a262670d4fa24bce4e`.
- Editor Core Test #50513825327 — 13/13 job PASS; F0 #50513825277, Twitch #50513825334, Worker source smoke #50513825287 PASS ugyanazon SHA-n.
- Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%; `/api/health` HTTP 200.
- Az előnézet/paritás útvonal éles statikus forrásai egyeztek: `public/editor-v2/app.js` `ce3023a9…`, `public/assets/page-renderer.js` `750ce5f6…` SHA-256.

## Tesztbizonyíték

- EDT-032: `tests/browser/editor-draft-preview-binding.test.js` „real Worker preview binds toolbar, viewport iframe and JSON; stale and anonymous requests fail closed”; az automatikus W13-01 utókövetés `tests/browser/creator-workspace.test.mjs` mentett piszkozatot nyit meg pontos revízióval, Publish nélkül, a publikus látogatónál továbbra is 404.
- EDT-033: `tests/browser/editor-inspector-lifecycle.test.js` és `tests/browser/editor-content-system.test.js` Save/reload, Save után változatlan publikált tartalom és külön explicit Publish.
- EDT-034: `tests/browser/editor-public-parity-compare.test.js` vászon/publikus geometria-összevetés és stale viewport-válasz elutasítása; `tests/browser/editor-content-system.test.js` három iframe szélesség, tartalom, újranyitás és külön Publish.
- A fenti tesztfájlok az exact-SHA Editor Core CI lefedésében PASS; a 2026-12-13-as parity evidence szerint a preview comparison 1/1 és content system 2/2 Chromium teszt is átment.

## Elfogadási határ

- A 2026-12-16-i W13-01 automated follow-up rendes Mentés és előnézet, popup fallback és stale preview revision esetén PASS. A korábbi egyszeri éles kézi 409 reprodukciójának oka azonban még nem ismert.
- A SANCI9517 és Tina Creator fiókok közötti közvetlen, éles Preview → Save → újranyitás → külön Publish paritáspróba nincs ehhez a blokkhoz rögzítve.
- Runtime kód nem változott, mert ezek a képességek már az éles Workerben vannak. Új deploy, D1 vagy R2 írás nem történt. A teljes EDT-032/033/034, D-06 és 77.44.7.D elfogadás OPEN marad.
