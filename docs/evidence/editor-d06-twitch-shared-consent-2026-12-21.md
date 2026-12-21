# EDT-018 / 77.44.7.D — Twitch-lejátszó és chat egyetlen kattintással

Alap: `v2/foundation` `6295ac0ccab90282f804a4fed85fc9678d24a1ec`. Helyi részellenőrzés; az EDT-018, a teljes Visual Editor és D-06 elfogadása nyitott.

A szerkesztett **Twitch chat → Tartalom → Betöltés a Twitch-lejátszó gombjával** mező alapból ki van kapcsolva. Ha az oldalon a chathez pontosan egy azonos csatornájú élő Twitch-lejátszó rendelt, és az együttes beágyazáshoz elég hely van, a lejátszó gombja előre kimondja, hogy a chatet is betölti. A két natív iframe csak valódi látogatói aktiválásra jön létre. A chat külön vezérlője megmarad; eltérő csatorna, hiányzó vagy többszörös párosítás, illetve keskeny elrendezés nem nyit meg másik chatet a lejátszó gombjával. A meglévő független blokkok változatlanok. A chat az Editorban és a privát előnézetben szándékosan nem kér adatot a Twitchtől; erről külön tájékoztatást ad.

A közös mód a natív Twitch-URL-, szülődomain- és sandbox-szabályokat használja. A videó tényleges iframe-mérete legalább 400 × 300 CSS px; a chathez megmarad a projekt konzervatív 350 px-es szabálya. A 350 px a Twitch chat útmutatójának példája, nem ott előírt általános chatminimum. A lejátszó nem indul automatikusan; a létrehozott Twitch-lejátszó URL paramétere `autoplay=false`. Nincs SDK, token, szerveroldali API-hívás, üzenetküldés, fizetős szolgáltatás vagy adatbázis-migráció.

- Hivatalos források: [Twitch Video & Clips](https://dev.twitch.tv/docs/embed/video-and-clips/), [Twitch Chat embed](https://dev.twitch.tv/docs/embed/chat/).
- `npm run test:editor`: 766 főteszt, 26 sablon, 28 preferencia, 3 cookie- és 6 böngésző-futtató próba PASS.
- `npm run test:web013`: 165/165 és migrációbiztonsági kapu PASS. TypeScript, egységes cache-grafikon, 396 strukturális forráskapcsolat és `git diff --check`: PASS.
- `tests/sanci-showcase.test.js`: 11/11; a dekorációk a natív aktiválás után indulnak.
- Lokális Chromium 5/5 (Editor Twitch Chat, Creator Embed, provider): az Editor jelölőnégyzete, privát mentés és újranyitás, igazolt méret és szerver nélküli Twitch-kérésfigyelés, nulla előzetes kérés, szintetikus/ismételt aktiválás, egyező/eltérő/hiányzó/többszörös partner, eredeti külön mód, privát preview hálózati tilalma, 320 CSS px-es külső fallback.
- Az éles SANCI/Tina fiókban nem kapcsoltam be, nem publikáltam vagy telepítettem; valós Twitch-belépést, chatküldést vagy provider-választ nem teszteltem.

## Éles kiadás és SANCI-piszkozat — 2026-12-21, 22:34 CET

- Runtime `f927d40a3ee1c2febd3baa56ed3c0ddd609d017d`; Cloudflare build `203873cf-35e5-408e-afe8-56492034e30b` success, Worker `61adccab-da7b-4d83-b06c-08bb5540ffe9` 100%; az app.js, page-renderer.js, creator-embed.js és authored-twitch-chat.js éles bájtjai egyeznek a kiadással. Health 200; az éles /twitch/ HTML bitre azonos az előzetesen mentettel. Wrangler dry run PASS; előzetes SELECT-only D1 80 ledger sor/0 írás. Exact F0, Canonical Plan, Active Audit, Production source smoke zöld; az Editor Core és Twitch Integration még fut a feljegyzéskor.
- Nyilvános, változatlan referencia: aktiválás előtt nincs Twitch iframe; a korábbi egy gomb a player.twitch.tv és a twitch.tv/embed/sanci9517/chat keretet is létrehozta. Chatbe nem írtam és a provider fiókfunkcióit nem próbáltam.
- SANCI V3 · Twitch mentett piszkozat v5: a natív Twitch chat (sanci9517) Tartalom → Betöltés a Twitch-lejátszó gombjával kapcsolója bekapcsolva. Asztalon a privát előnézet helyesen jelzi a közös publikus módot; kattintás előtt nincs embed, kattintás után csak a normál, 588×330 px, autoplay=false player keret látszik, a privát chat inaktív marad. 320 CSS px-en kattintás után csak a https://www.twitch.tv/sanci9517 közvetlen link jelenik meg, Twitch iframe és vízszintes túlcsordulás nélkül. A tényleges új publikus párosítást a helyi Chromium ellenőrzésben a szolgáltatóhívások helyettesítésével teszteltük; a SANCI-piszkozatot nem publikáltam.
- A Twitch-oldal négy szakaszcímét és a kiemelt klip címét az éles viszonyokhoz igazítottam, mobilon 34/36 px. Minden tartalmi módosítás Visual Editorban, egyedi oldalkód és migráció nélkül. Olvasási utóellenőrzés: sanci-v3-editor-twitch is_published=0.
