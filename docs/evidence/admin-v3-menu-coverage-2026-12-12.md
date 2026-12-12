# Admin v3 — 49.UX.3 menü- és képernyőtérkép

**Részkiadás:** az Admin menü sorrendje és címei a jóváhagyott v3 videó alapján; az oldalak teljes vizuális és működési egyezése továbbra is nyitott. A Visual Editor belseje nem része a munkának.

Az éles kezdőlapon a változtatás előtt a hét Chatbot nézetet egyetlen „Chatbot Studio” link, a Közös játékot és a Nyereményjátékot egyetlen „Közösség” link képviselte. A már meglévő kezelőfelületek lettek külön célok; mögéjük nem került új szolgáltatás. A nyereményjáték belépése olvasó próbamódban történik; a megnyitás nem indít sorsolást vagy publikálást. A YouTube és a közösségi linkek kezdőlapi megjelenítését továbbra is a szerver meglévő hozzáférési feltételei döntik el.

**Jelölés:** „Cél” = meglévő útvonal vagy működő nézet horgonya, nem állítás a teljes v3 funkcióról. „Tervezett” = látható, nem fókuszálható szöveg az arra jogosult nézetben. „Kívül” = hatókörön kívüli, érintetlen funkció. A második tenant teljes képernyőpárja nem elfogadott.

| V3 csoport | V3 nézet | Állapot / cél |
|---|---|---|
| Áttekintés | Kezdőlap | Cél: `/admin` |
| Weboldal | Oldalak | Cél: `/admin/pages` |
| Weboldal | Arculat és elrendezés | Cél: `/admin/design` |
| Weboldal | Menükezelő | Cél: `/admin/pages?workspace=navigation` |
| Weboldal | Lábléc | Tervezett, nem kattintható |
| Weboldal | Előnézet és kiadások | Cél: `/admin/pages?workspace=releases` |
| Weboldal | SEO és nyelvek | Tervezett, nem kattintható |
| Weboldal | Űrlapok és megkeresések | Cél: `/admin/forms` |
| Weboldal | Visual Editor | Kívül; a meglévő belépő megmaradt |
| Tartalom | Videók és klipek | Tervezett, nem kattintható |
| Tartalom | Napló és cikkek | Tervezett, nem kattintható |
| Tartalom | Tartalomnaptár | Tervezett, nem kattintható |
| Tartalom | Gyűjtemények | Tervezett, nem kattintható |
| Tartalom | Médiatár | Cél: `/admin/media` |
| Tartalom | Sablonkönyvtár | Cél: `/admin/pages?workspace=templates` |
| Adás és csatornák | Adásvezérlő | Tervezett, nem kattintható |
| Adás és csatornák | Adásrend | Cél: `/admin/schedule` |
| Adás és csatornák | Twitch-kezelés | Cél: `/admin/twitch` |
| Adás és csatornák | YouTube-kezelés | Cél: `/admin/youtube` |
| Adás és csatornák | Kick-kezelés | Tervezett, nem kattintható |
| Adás és csatornák | TikTok-kezelés | Tervezett, nem kattintható |
| Adás és csatornák | OBS és overlay | Cél: `/admin/chatbot#bot-overlays` |
| Chatbot | Bot állapota és próba | Cél: `/admin/chatbot#bot-overview` |
| Chatbot | Parancsok | Cél: `/admin/chatbot` |
| Chatbot | Időzítők | Cél: `/admin/chatbot#bot-timers` |
| Chatbot | Moderáció és szűrők | Cél: `/admin/chatbot#bot-moderation` |
| Chatbot | FAQ és kulcsszavak | Cél: `/admin/chatbot#cb-flow-faq` |
| Chatbot | Botfiókok és csatornák | Cél: `/admin/chatbot#bot-setup-checks` |
| Chatbot | Teszt, kiadások és napló | Cél: `/admin/chatbot#bot-health` |
| Közösség | Közös játék | Cél: `/admin/community` |
| Közösség | Nyereményjáték | Cél: `/admin/community#nyeremenyjatek` |
| Közösség | Hűségpontok és jutalmak | Cél: `/admin/chatbot#bot-points` |
| Közösség | Események és Discord | Tervezett, nem kattintható |
| Üzlet | Termékek | Tervezett, nem kattintható |
| Üzlet | Rendelések | Tervezett, nem kattintható |
| Üzlet | Tagság és támogatás | Tervezett, nem kattintható |
| Üzlet | Partnerek és szponzoráció | Tervezett, nem kattintható |
| Analitika | Webhely és csatornák | Tervezett, nem kattintható |
| Analitika | Mentett jelentések | Tervezett, nem kattintható |
| Működtetés | Integrációk | Cél: `/admin/integrations` |
| Működtetés | Automatizációk | Tervezett, nem kattintható |
| Működtetés | Futási napló | Tervezett, nem kattintható |
| Működtetés | Értesítések | Tervezett, nem kattintható |
| Működtetés | AI segítség | Tervezett, nem kattintható |
| Beállítások | Csapat és szerepkörök | Tervezett, nem kattintható |
| Beállítások | Webhelyeim | Tervezett, nem kattintható |
| Beállítások | Domain és közzététel | Tervezett, nem kattintható |
| Beállítások | Mentések és visszaállítás | Tervezett, nem kattintható |
| Beállítások | Biztonság és adatkezelés | Tervezett, nem kattintható |
| Beállítások | Választható modulok | Tervezett, nem kattintható |
| Beállítások | Súgó és tervezési jegyzetek | Tervezett, nem kattintható |

**Ellenőrzés:** 55 Node/Chromium próba, 17 tervteszt, 3 hozzáférési próba, 396 forrásleképezés, typecheck és Wrangler dry run. D1 preflight: csak SELECT, 77 migráció és 0 írott sor. A kötelező teljes v3 elfogadást nem helyettesíti a menütérkép.

## Éles visszaellenőrzés

- Commit `88cd3799c53a7a905ddf5202984dd7b8a35f6484`, build `ad9209ca-692a-4a81-ab99-4d1bae92f5f8` sikeres, Worker `a97955be-f477-4442-8cdb-8ce57e463cfc` 100% forgalom. A három változott JS eszköz egyezett az éles forrással; health 200, anonim Home/Chatbot/Közösség 302.
- Bejelentkezve a frissen betöltött kezdőlapon 9 csoport, 51 sor (ebből 27 szöveges tervezett; a Lábléc is `span`). A GYIK közvetlenül a látható GYIK részre nyílt, aktív menüjelöléssel. A Nyereményjáték a megfelelő programot választotta, próbamódban és aktív menüjelöléssel. Nem történt éles adatmentés. A 320/390 px ellenőrzés böngészős teszt, nem fizikai telefonos vagy kétvalósfiókos elfogadás.
