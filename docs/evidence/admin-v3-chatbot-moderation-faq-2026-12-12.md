# 49.UX.5 – v3 Moderáció és GYIK

Állapot: megvalósított részblokk; teljes v3 elfogadás továbbra is nyitott.

A kanonikus SANCI Studio v3 látványterv `moderation` és `keywords` nézete adja a két kompakt listát. A referenciában szereplő példaadatok nem kerülnek az éles adminba. A szabályok és válaszok a betöltött munkaterület piszkozatából jönnek; a piszkozatban „Engedélyezett” nem azonos az aktív kiadással.

- **Moderáció és szűrők** (`/admin/chatbot#bot-moderation`): szabály, eseményküszöb, következmény, piszkozatállapot és billentyűvel nyitható részletek. A meglévő középre helyezett létrehozó ablak megmaradt. Próbalabor, üzemmód, kivételek, csomagok és döntési összesítés külön lenyitható. A saját bot éles jogosultsági és aktiválási folyamata változatlan.
- **GYIK és kulcsszavak** (`/admin/chatbot#cb-flow-faq`): célzott nézet keresővel, állapotszűrővel és tömör eredménytáblával. A jobbára ritka műveletek (sorrend, állapot, gráf) soronként nyílnak; a mintaillesztés és a kötegelt bevitel külön nyitható. Az **Új válasz** középre nyílik; az azonos kulcsszó, érvénytelen sablon, elavult piszkozat és túllépett kapacitás nem eredményez hozzáadást. Az új sor mindig kikapcsolt, még nem mentett piszkozat. A gráfra navigálás és a böngésző-vissza megmarad.

Chromium-próba: 320, 390 és 1280 px; fókusz, billentyű, Escape, áttekinthető lista, hibás és duplikált kulcsszó, fordítható letiltott piszkozat, helyi próba, átjárás a munkanézetek között. A két elkülönített munkaterület tesztje mesterséges, nem két éles fiók. A Visual Editor, a publikus webhely és az adatbázisséma változatlan.

## Éles ellenőrzés

- Forrás: `d67728d625cd4898b81350fb18fb6e6a5e85c221` (`v2/foundation`). Cloudflare build `16526a86-0901-488d-ab65-cd542f46de93`: success. Deployment `9170b20e-9ffd-41f6-b69c-a893622bc8b2`, Worker `d91530f2-10b2-4ffa-9632-463b600118e4`, 100% (21:31:26 UTC). Hat verziózott JS/CSS fájl SHA-256 egyezett; health 200, anonim admin 302. A D1 preflight két SELECT: 77 migráció, 115 tábla, 0 írás.
- Bejelentkezve: 8 moderációs szabály; új szabály ablaka nyitható és Escape-pel zárható, a próbalabor lenyitható. A menüből a GYIK gráf nélkül nyílt, 5/5 kulcsszófolyamattal. Új válasz ablaka a tartalmi viewport közepén, fókusz a kulcsszómezőn; Mégse után a piszkozat mentett állapotú maradt. Éles hozzáadás, aktiválás, moderációs szankció vagy Twitch-üzenet nem történt.
- Helyben 43 célzott Chatbot/Chromium és szerződésteszt, 17 tervteszt, 3 hozzáférési teszt, 396 forráshivatkozás, TypeScript, migrációs kapu, Wrangler dry run: PASS.
- Az eredeti runtime SHA-n a GitHub [Editor Core](https://github.com/sanci9517/sanci9517/actions/runs/49028703269) a korábbi v3 menübővítés utáni két elavult Admin-navigációs elvárás miatt piros (Űrlapok neve és pozíciója, csoportszám). A javítás kizárólag az Admin menü tesztjét frissíti, pontos jogosult URL-ekkel és inaktív Lábléc ellenőrzéssel; a `npm run test:admin-shell` utána helyben 5+14 PASS. Az eredeti GitHub futás nem lett zöldre átminősítve. Production source smoke, F0 és a két terv-workflow az eredeti SHA-n sikeres. Teljes Admin v3 megfelelőség és fizikai telefonos elfogadás nincs igazolva.
