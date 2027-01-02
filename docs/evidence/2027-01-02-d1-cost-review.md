# D1 olvasási költség — 2027-01-02

**Státusz:** helyi vizsgálat és helyi kódellenőrzés; production módosítás, éles olvasás, push és deploy nem történt. A D1-kvótazár érvényben marad.

## Megfigyelt költség

A tulajdonostól kapott Cloudflare D1 Insights aggregátumok:

| UTC nap / intervallum | Rows read | Írások | Queryk |
| --- | ---: | ---: | ---: |
| 2026-12-30 | 418,531 | — | 30,301 |
| 2026-12-31 | 535,985 | — | 34,835 |
| 2027-01-01 | 6,266,981 | 8,950 | 55,719 |
| 2027-01-02 00:00–10:25 | 155,633 | — | 9,588 |

A lekérdezésenkénti Insights eredmény becslés/minta, nem az aggregált számla felosztása; a soronkénti becslések összege nem helyettesíti a napi aggregátumot.

A legnagyobb mintázott sor a kézi MED05 QA-lekérdezés volt: `json_tree`-vel keresztezte a tenantoldalakat és a média-hivatkozásokat; nyolc futásra 33,006,304 becsült sort olvasott, nulla eredménysorral. Ez bizonyítottan elkerülhető, széles QA munka, de önmagában nem magyarázza a napi aggregátumot. Nem futtatjuk újra; helyi szintetikus fixture és célzott tenant/PK-lekérdezés legyen az alap.

A következő tényleges runtime hotspot az OBS vizuális projekció: 1,071 Insights futásra 1,459,773 becsült sort olvasott, körülbelül 1,363/futás. A `src/core/managed-obs-visual.ts` `SCHEMA` feltétele egyszerre ellenőrizte a két pontos táblaleképezést és a tiltott trigger hiányát, de két külön `sqlite_master` alkérdezést indított. A helyi SQLite 3.53.1 `EXPLAIN QUERY PLAN`, 682 katalogussorú reprezentatív fixture mellett, a régi feltételhez két teljes `sqlite_master` scan-csomópontot, az újhoz egyet mutatott. Ez a vizsgált kód katalógus-scanjeinek felezése; nem D1 számlázási mérés, és nem állítja, hogy a teljes 1,363/futás olvasás feleződik.

## Helyi változtatás és ellenőrzés

Az OBS projekció `SCHEMA` guardja most egyetlen aggregáló katalóguslekérdezésben ellenőrzi mindkét pontos táblanevet/DDL-t és a `chatbot_overlay_tokens` vagy `managed_obs_visual_presets` táblákhoz tartozó trigger teljes hiányát. A SQL továbbra is minden kérésben ellenőrzi a pontos tenantot, tokent, expiry/revocation állapotot, aktív site-admin tagságot és aktív usert. Nincs cache, séma vagy migráció változás, új D1 olvasási művelet vagy provider hívás.

Az érintett tényleges Worker teszt ugyanazokat az útvonalakat vizsgálja mindkét Creator tenanttal, ellenőrzi az aktív és idegen/revokált tokent, adminjog-vesztést, pontos vizuális preset projekciót, triggeres fail-closed választ, valamint azt, hogy a beállítások/overlay események és provider hívások változatlanok. Ez a teszt a helyi Workerhez csomagolt friss forrást használja; nem production.

Ellenőrzések:

- `npm ci` — PASS, 47 csomag; csupán helyi függőségtelepítés.
- `npm run typecheck` — PASS.
- `npx wrangler deploy --dry-run --outdir /tmp/community-worker` — PASS; lokális build, nem deploy.
- `python3` helyi SQLite `EXPLAIN QUERY PLAN` — PASS; a vizsgált katalógus scan-csomópontjai 2 → 1 (682 lokális katalógussor).
- `COMMUNITY_WORKER_BUNDLE=/tmp/community-worker/index.js node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-community-worker.test.mjs` — **52/52 PASS**, benne a BR13 OBS vizuális preset tényleges két-tenant Worker/Miniflare teszt, admin-vesztés, triggeres fail-closed eset és változatlan provider/DB-állapot.
- `node --test tests/browser/chatbot-overlay.test.js` — **28/28 PASS**, beleértve a vizuális preset publikus megjelenítését és expiry/fallback állapotát.

## További megoldási irányok és sorrend

1. A kézi széles MED05 lekérdezés ne fusson újra; az adatforrás- és media-reference ellenőrzés először Miniflare/SQLite fixture-ben, majd egyetlen szűk, célzott canaryvel történjen.
2. A konkrét SQL-eket helyi fixture-en `EXPLAIN QUERY PLAN`-nel, aktív és terminális adatokkal kell felmérni. Index csak akkor adható, ha a valódi query-plan bizonyítja a teljes scan-t és a migráció/karbantartási költség belefér. A cron fairness és biztonsági fence nem lazítható.
3. A 2027-01-02 mért, kisebb sorok: timer receipt 41,210/73; moderation-retention státusz 13,770/135 és erase 10,404/102; `sqlite_master` 13,015/19; audit/count 13,000/5 (rows read/query execution). Ezek sorrendi jelzések, nem production okozati bizonyítékok. Inbox recovery 3,756/626, alacsonyabb prioritás.
4. A 13 commit / 44 push-workflow és a nyolc Editor Core futás (~152 job) munkafolyamat-jelzés. Csak a valóban nem releváns, forrás-/teszt-/bizonyítékfogyasztás által nem használt fájlok szűrhetők ki bizonyíték alapján; blanket `[skip ci]`, kötelező kapu eltávolítása és ismételt exact-SHA futtatás nem elfogadható.
5. A tervben javasolt fejlesztési cél legfeljebb 100,000 olvasott sor/nap, normál összesített cél legfeljebb 500,000/nap. 50/70/85/95%-os figyelmeztetés és fokozatos, csak nem kritikus diagnosztika/analitika lassítása javasolt. Ezek célértékek, nem számlázási szerződés vagy ellenőrzött baseline. Auth, chatkézbesítés, Save és Publish soha nem degradálható költség miatt.

**Kiadási kapu:** a kvótazár feloldását nem állapítja meg ez a helyi munka. A release csak későbbi, root által igazolt kvótaszabadulás és az összes pontos-SHA kötelező kapu után mérlegelhető. A jelen bizonylat nem állít éles olvasási megtakarítást, D-06 elfogadást vagy termékelfogadást.
