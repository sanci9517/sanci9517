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

A következő tényleges runtime hotspot az OBS vizuális projekció: 1,071 Insights futásra 1,459,773 becsült sort olvasott, körülbelül 1,363/futás. A `src/core/managed-obs-visual.ts` projekciója csak akkor ellenőrzi a két pontos táblaleképezést és a tiltott triggereket, ha az adott hitelesített tokenhez aktuális, nem alapértelmezett preset tartozik. A default/missing presetnél, lejárt vagy visszavont tokennél, illetve elvesztett tagságnál a feltételes SQL nem futtatja a séma-alkérdezést; az authoring/mutation snapshot meglévő szigorú `SCHEMA` guardja nem változott. Non-default presetnél a projekció egyetlen, szűrt katalógusbejárásban ellenőrzi mindkét DDL-t és a céltriggerek hiányát. Helyi SQLite 3.53.1, 682 katalogussoros fixture mellett a VM-step számláló default/missing projekciónál **7,005 → 97**, nagy presetnél **6,984 → 6,301** utasításlépést mért; ez csak szintetikus SQLite proxy, nem D1 `rows_read` vagy számlázás. Az exact Worker teszt az aktív presetnél triggeres fail-closed elutasítást, a default és tenant/token/jogosultsági viselkedést is ellenőrzi. Nincs schema cache vagy új migration.

## Helyi változtatás és ellenőrzés

Az OBS publikus projekciójának SQL CASE ága csak valóban visszaadható `compact-contrast` / `large-contrast` értéknél értékeli a szűrt aggregáló katalógusellenőrzést; a meglévő admin `SCHEMA` guardja változatlan. A query minden esetben csak a pontos tenant+token és aktív tagság sorait keresi, a hiányzó/lejárt/visszavont tokenhez vagy hiányzó tagsághoz nem ad projekciót. Nincs cache, séma vagy migráció változás, új D1 olvasási művelet vagy provider hívás.

Az érintett tényleges Worker teszt ugyanazokat az útvonalakat vizsgálja mindkét Creator tenanttal, ellenőrzi az aktív és idegen/revokált tokent, adminjog-vesztést, pontos vizuális preset projekciót, triggeres fail-closed választ, valamint azt, hogy a beállítások/overlay események és provider hívások változatlanok. Ez a teszt a helyi Workerhez csomagolt friss forrást használja; nem production.

Ellenőrzések:

- `npm ci` — PASS, 47 csomag; csupán helyi függőségtelepítés.
- `npm run typecheck` — PASS.
- `npx wrangler deploy --dry-run --outdir /tmp/community-worker` — PASS; lokális build, nem deploy.
- `python3` helyi SQLite 3.53.1, 682 katalógussor, `EXPLAIN QUERY PLAN` + VM-progress handler — PASS; default/missing ág 7,005 → 97 VM-lépés; nagy preset 6,984 → 6,301. Nem D1 billing proxy.
- A korábbi aggregált-guard checkpointon a teljes bundled Worker fájl **52/52 PASS** volt. A végleges, feltételes CASE-optimalizálás után a célzott tényleges Worker/Miniflare teszt **1/1 PASS**; mindkét creatort, default és nem-default vetítést, admin-jogvesztést, triggeres fail-closed esetet, valamint változatlan provider/DB-állapotot ellenőrzi.
- `node --test tests/browser/chatbot-overlay.test.js` — a végleges forrással **28/28 PASS**, beleértve a publikus preset-megjelenítést és expiry/fallback állapotát.

## További megoldási irányok és sorrend

1. A kézi széles MED05 lekérdezés ne fusson újra; az adatforrás- és media-reference ellenőrzés először Miniflare/SQLite fixture-ben, majd egyetlen szűk, célzott canaryvel történjen.
2. A konkrét SQL-eket helyi fixture-en `EXPLAIN QUERY PLAN`-nel, aktív és terminális adatokkal kell felmérni. Index csak akkor adható, ha a valódi query-plan bizonyítja a teljes scan-t és a migráció/karbantartási költség belefér. A cron fairness és biztonsági fence nem lazítható.
3. A 2027-01-02 mért, kisebb sorok: timer receipt 41,210/73; moderation-retention státusz 13,770/135 és erase 10,404/102; `sqlite_master` 13,015/19; audit/count 13,000/5 (rows read/query execution). Ezek sorrendi jelzések, nem production okozati bizonyítékok. Inbox recovery 3,756/626, alacsonyabb prioritás.
4. A 13 commit / 44 push-workflow és a nyolc Editor Core futás (~152 job) munkafolyamat-jelzés. Csak a valóban nem releváns, forrás-/teszt-/bizonyítékfogyasztás által nem használt fájlok szűrhetők ki bizonyíték alapján; blanket `[skip ci]`, kötelező kapu eltávolítása és ismételt exact-SHA futtatás nem elfogadható.
5. A tervben javasolt fejlesztési cél legfeljebb 100,000 olvasott sor/nap, normál összesített cél legfeljebb 500,000/nap. 50/70/85/95%-os figyelmeztetés és fokozatos, csak nem kritikus diagnosztika/analitika lassítása javasolt. Ezek célértékek, nem számlázási szerződés vagy ellenőrzött baseline. Auth, chatkézbesítés, Save és Publish soha nem degradálható költség miatt.

**Kiadási kapu:** a kvótazár feloldását nem állapítja meg ez a helyi munka. A release csak későbbi, root által igazolt kvótaszabadulás és az összes pontos-SHA kötelező kapu után mérlegelhető. A jelen bizonylat nem állít éles olvasási megtakarítást, D-06 elfogadást vagy termékelfogadást.
