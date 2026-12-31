# D-06 TEN-08, A11Y-02 és A11Y-06 release — 2026-12-31

**Állapot:** a vizsgált fejlesztési szelet kiadva; a teljes D-06 és Visual Editor elfogadás továbbra is **OPEN / NOT_CERTIFIED**. Ez nem bizonyítja a Narrator által ténylegesen felolvasott leírás duplikálatlanságát, és nem helyettesíti a fizikai Windows IME-próbát.

## Kód és regressziók

- A tenant component route teszt ugyanazon site tagsági szerepét ellenőrzi a régi globális szereppel szemben: viewer tiltás, tenant editor/admin engedélyezés, tag nélküli globális admin tiltás, tiltott írás változatlansága és kereszt-tenant olvasás tiltása.
- A toolbar súgótooltip megnyitásakor az `aria-describedby` a látható tooltipre vált, bezáráskor visszaáll az állandó rejtett leírásra. A Save és Publish továbbra is külön művelet.
- A kompozíció közben nyomott Ctrl+Z/Ctrl+Y nem kerül elfogásra; az Enter/Escape IME-kezelése és a kompozíció utáni működés regressziója is megmarad.
- A shell és action-help cache kulcsai frissültek, a meglévő `dock-breakpoint=v2` és `fit-selection=v1` query paraméterek megmaradtak.

## Ellenőrzések

- Component route: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-components-routes.test.js` — 63 PASS, 1 korábban izolált fixture SKIP, 0 FAIL.
- Action-help és media accessibility browser teszt: 9/9 PASS.
- General-field IME browser teszt: 2/2 PASS.
- Public asset cache-bust teszt: 58/58 PASS.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `git diff --check`, `python3 scripts/plan_contract.py`, `python3 scripts/audit-active-plan-point.py`, a frissített `python3 scripts/build-feature-traceability.py --check` és `npx wrangler deploy --dry-run` — PASS. A dry-run 776 assetet olvasott; nem telepített.
- Friss SELECT-only D1 preflight a Cloudflare D1 Query API-n: 95 migration, legutóbbi `0143_editor_component_authored_breakpoint_history.sql`, 48 pages, 55 media, 812 editor revisions, `quick_check=ok`; mind a hat SELECT `rows_written=0` és `changed_db=false`.

## GitHub és éles Worker

- Normál fast-forward: `2955198e81449be3a380b66f3c16b2891e486d85` → `64ab64c09148945d19aa5a345557f9d887f8e9e0`.
- Exact SHA `64ab64c` CI 6/6 PASS: Plan `52981069962`, Active Point Audit `52981069917`, F0 `52981069948`, Source Smoke `52981069935`, Editor Core `52981069997`, Twitch `52981069969`. Az Editor Core shard 2 első próbája egy 5 másodperces consent browser timeouttal hibázott; az izolált exact-job retry `164045691167` sikeres lett, a többi shard változatlanul zöld.
- Automatikus Cloudflare release: Worker version `1bb9be95-8aa9-45b6-88fa-a8c69b677985`, 100% forgalom. Éles `/api/health` HTTP 200 / `ok: true`.
- A kiadási rekord azonosítói: Cloudflare build `160eb183-7973-408b-a517-7153ab1defa2` SUCCESS; deployment `9db103bf-fc76-4209-bdf0-e877246aacf8`.
- A Production Worker source smoke végül mindhárom módosított publikus asset pontos SHA-256 értékét igazolta: `public/editor-v2/index.html` `78dc052900da46ecf9cf45d18d0904714c7cd0d0bb267d8014e65c5500861cca`; `public/editor-v2/ui/shell.js` `16fcd94ed3f989a9c427b7ee6d8cbf214ada91111c714cdfb1e29462eeedbc4a`; `public/editor-v2/ui/action-help.js` `5541c5ef1901280f5f0c949f2bf855eaaf3eefe8cf7ee266af68e5acbe45b3f9`.
- A Worker build-minute limit nem volt elérve. Nem történt D1 írás/migráció, R2-művelet vagy új fizetős szolgáltatás létrehozása.

## Nyitott kézi elfogadás

Aszi legutóbbi fizikai Windows Chrome ellenőrzésén a fő műveletek Tab-sorrendje és fókusza helyes volt. Fókusz alatt egyetlen leírás-ID volt az `aria-describedby` értékében; blur és Escape után az állandó leírás visszaállt. Az oldal újratöltés után r62, Mentve, Telefon390, 38 opció és nulla hiba állapotban maradt. Nem történt Save vagy Publish művelet.

A Narrator hangos felolvasását nem rögzítették, ezért a tényleges beszédduplikáció sem PASS, sem FAIL állításként nem szerepel. A fizikai Windows IME-próba szintén hiányzik. A két-user, teljes Editor és D-06 kézi elfogadás OPEN marad, nincs acceptance ID VERIFIED-re állítva.
