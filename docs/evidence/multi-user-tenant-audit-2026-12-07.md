# Többfelhasználós Creator Platform audit — 2026-12-07

## Pontosan vizsgált forrás és éles állapot

- GitHub `v2/foundation` auditált HEAD: `de83ca1f7b9eb37dfa897dda4662ef0300591659` (2026-12-07 11:10:37 UTC; a vizsgálat pillanatában a branch HEAD). A canonical plan jelenlegi remote blobja `4586505b6aeed5b94333c3051f62a363e3814f82`, 2 231 134 byte; a helyi b98 HEAD ugyanezt a teljes blob SHA-t tartalmazta, ezért a változtatás az eredeti master pontos példányára épül.
- Cloudflare Worker: `sanci9517-streamer-brand`. Olvasott beállítás: `SITE_MEMBERSHIP_ENFORCEMENT=enabled`. A legutóbbi API által visszaadott deployment `64952bcc-91ba-4cad-a788-a1e016c7be52`, version `2fdb2495-9241-43bc-bac5-849e43ae2458`, 100% traffic. Ez nem igazolja, hogy a verzió pontosan az auditált Git SHA-ból épült; source-SHA összerendelés **UNVERIFIED**. A Worker settings válaszában `SITE_TENANT_ADMIN_ENABLED` nem szerepelt.

## Kódellenőrzés

A `de83ca1f` tenant-auth és központi Worker-dispatch változásait, a hozzáadott lifecycle/admin/Workerd/Chromium teszteket és a korábbi route-fájljait read-only módon vizsgáltam. A commit `[skip ci]` dokumentációs címkéjű, de kódot is érintő remote változásokat tartalmaz; a GitHub API ehhez a SHA-hoz nem adott workflow run-t vagy combined status checket. A legutóbbi Worker deployment 10:47 UTC, tehát megelőzi ezt a 11:10 UTC branch commitot; az exact source SHA live megfeleltetése nem igazolt.

- `resolveRequestSite` a kérést ellenőrzött hosthoz és aktív D1 site/domain sorhoz köti; kliens által küldött `X-Site-ID` nem adhat tenant-hozzáférést. Az ismeretlen vagy hibás site kontextus elutasításra kerül.
- `requireSiteGrant` az aktív felhasználó, aktív site, aktív `site_memberships` rekord és `viewer/editor/admin` szerepkör alapján dönt, és adatbázis- vagy sémahibánál fail-closed. A `src/index.ts` központi tenant kapuja az admin API-kat és HTML felületeket szerepkörhöz köti; néhány route-handler nem végez saját authot, hanem erre a központi kapura támaszkodik.
- Az Editor-preferenciák `user_id` szerint személyesek. Oldal-, média-, űrlap-, integráció- és Twitch chatbot erőforrások site-scope-ban vannak: egy site jogosult tagjai szándékosan közösen használhatják ezeket, külön site tagjai nem. A Twitch OAuth state user+site kötésű; a Twitch kapcsolat site-szintű közös integráció, ezért a jogosultsági role és audit actor útvonalát külön acceptance-nek kell lefednie.
- A publikus form- és oldalútvonalak anonimak lehetnek, de a feloldott site host-kontextusára korlátozottak. A Twitch EventSub/managed-bot webhook nem session route: aláírás-/korreláció-ellenőrzés szükséges, mielőtt eseményt feldolgoz.
- Az `auth/bootstrap` csak a `site-default` első, globális üres felhasználóállapotát hozhatja létre; nem tenant onboarding. Az admin-auth nem biztosít még önkiszolgáló creator regisztrációt, workspace/site létrehozást, meghívást és account recovery folyamatot. Ezek az F4-ben nyitottak.
- A remote ágon gyári statikus sablonkatalógus létezik, de user-private/site-shared custom template manager, user-public sablonpublikálás és moderáció nem igazolt.
- A `src/core/auth/tenant-mutation-fence.ts` a `site-default` esetén `WHERE 1=1`-et ad vissza; így a schedule írások már nem ellenőrzik SQL-oldalon a membershipet a commit pillanatában. A másodlagos site teszteli a membership-visszavonás és schedule POST versenyét, de a default-site-ra nem láttam megfelelő tesztet. Mivel az éles Workeren a `SITE_MEMBERSHIP_ENFORCEMENT=enabled`, a route előzetes `requireSiteGrant` ellenőrzése ezt az időablakot nem zárja ki: a revokáció és a D1 batch között a korábban engedélyezett request még írhat. Ez egy konkrét javítandó versenyhelyzet, de az auditban nem módosítottam a production/runtime kódot, és release előtt célzott regressziós javítás kell.

## Tervmódosítás és elfogadás

A kanonikus terv `77.44.7.F` sora két külön account/workspace/site próbát követel meg az Editor, Page, Media, Form és Integration útvonalakon. Külön scope-ként rögzíti a user-private adatot, a site-membershiphez kötött erőforrást, a site-shared sablont, a globális read-only factory forrást és az explicit, moderált user-public katalógust. Rögzíti a leválasztott draftmásolatot, a credential/tenant/private asset átszivárgás tiltását, az azonos rekord-ID, session/account-váltás, role revoke és cache negatív teszteket, továbbá azt, hogy a bootstrap owner nem kaphat hardcoded cross-tenant kivételt. A terv most az írási SQL-ben, ugyanabban az atomi batchben követeli meg az aktív membership/role újraellenőrzését a default site-on is, a revoke-verseny regressziójával. A production tenant acceptance mindhárom szükséges `SITE_*` gate bekapcsolását és az exact Worker-verziót követeli meg; addig a másodlagos tenant admin-felületnek fail-closed módon tiltva kell maradnia. A kódoldali write-fence javítás továbbra is nyitott.

A két külön site legyen az alapértelmezett két külön creator izolációs tesztben. Azonos site-on belül csak a site-scope adatok közösek az aktív tagokkal; fiókpreferencia és privát sablon user-scope marad. Az első/bootstrap creator nem kaphat hardcoded cross-tenant kivételt.

## Ellenőrzések és korlátok

- `python3 tests/plan-contract.test.py` tiszta, b98-alapú detached worktree-ben, a teljes aktualizált canonical plan fájllal (Git blob `1b073ba59bb109d565c5289fad36486329557833`): **17/17 PASS**.
- `git diff --check -- docs/SANCI9517-CREATOR-PLATFORM-PLAN.md docs/evidence/multi-user-tenant-audit-2026-12-07.md`: **PASS**.
- `de83ca1` exact-SHA-n nem futott runtime route regression, typecheck vagy release CI; a lekérdezett combined status üres és a push workflow lista üres. Ezt nem tekintem PASS-nak. A deployment `de83ca1` feletti, exact source SHA-ja **NOT VERIFIED**; a production bindingek között `SITE_MEMBERSHIP_ENFORCEMENT=enabled` és `SITE_SCOPED_SETTINGS_ENABLED=enabled` található, `SITE_TENANT_ADMIN_ENABLED` nincs beállítva. Következésképp a másodlagos tenant admin-flow jelenleg fail-closed és nem üzemkész.
- Ugyanez a parancs a meglevő, módosított `work` checkoutban **FAIL**-elt, mert annak nem commitolt `public/editor-v2/core/editor-templates.js` változása mögött elavult source fingerprint maradt a traceabilityben; ez a tervezett remote plan változástól független, és nem javítottam/írtam felül ezt a párhuzamos munkát.
- Az auditált távoli HEAD-en nem futott route regression, teljes CI vagy kétfiókos böngészős teszt. Kiadott Worker-kód exact source SHA-ja, production D1 állapot, éles kétfiókos hozzáférés, fiók-onboarding és custom user-template lifecycle **UNVERIFIED / OPEN**.
- A dokumentációs commit a `v2/foundation` pontos jelenlegi fájára épül, és nem módosít runtime kódot, production D1-et, R2-t, secretet vagy Worker-beállítást. Új költség nem keletkezett.

**Státusz:** tenant izolációs alap van, teljes többfelhasználós platform **OPEN / NOT CERTIFIED**; 77.44.7.F és F4 nyitva marad.


## Runtime javítás utókövetése — default-site write fence (2026-12-07 12:34 UTC)

Az audit fenti nyitott hibáját a következő pontos commit javította: [`d7ba398db3e81ab931048d74c6153387d8afeac3`](https://github.com/sanci9517/sanci9517/commit/d7ba398db3e81ab931048d74c6153387d8afeac3), szülője az akkori `v2/foundation` HEAD `d1d4a0b08e1c38039e4e737afdd870382133de96`. A korábbi nyitott megállapítás az audit pillanatképére vonatkozott; ez az utókövetés azt felülírja erre a konkrét hibaszeletre.

A `tenantMutationFence` most a `SITE_MEMBERSHIP_ENFORCEMENT=enabled` módban a `site-default` íróműveleteknél is az atomi SQL feltételben ellenőrzi az aktív membershipet, aktív site-ot, aktív felhasználót és megengedett szerepkört. A legacy fallback csak kikapcsolt enforcement mellett marad. A schedule route és schedule artwork route is az éles gate értékét adja át. Az új regresszió három race-esetet fed: default-site tagság-visszavonás schedule create közben, szerepkör viewerre csökkentése create közben, valamint tagság-visszavonás artwork írás közben. A visszautasított műveleteknél nincs schedule rekord és nincs sikeres artwork audit.

**Ellenőrzés:** a célzott `web013-tenant-admin-stage` regresszió **3/3 PASS**; `npm run test:schedule`, `npm run typecheck`, `npm run test:web013:migration-gate`, `sanci-fixed-shell` **3/3 PASS**, `git diff --check` **PASS**. A teljes `npm run test:web013` nem zárult le: a futás több percig lógott, megszakítottuk; **nem PASS**, a célzott regressziók nem helyettesítik.

**Exact-SHA kiadás:** Cloudflare Build UUID `35462f68-1314-4dba-b870-80a2f0be251f` a pontos `d7ba398db3e81ab931048d74c6153387d8afeac3` forrásból sikerült; a build `npm run typecheck`, a release `npm run deploy:safe` parancsot használt. Cloudflare deployment `9fa175de-d3fe-4e15-9f35-ebdd8ebba6b7`; Worker version `6a217e8c-11b3-4fd1-8c6f-1cdc3efa946a`, **100% traffic**. Az exact-SHA Production Worker source smoke workflow `47820784239` **SUCCESS**: `/api/health` HTTP **200** és a workflow által vizsgált publikus assetek SHA-256 egyeznek; ebben a commit-tartományban publikus fájl nem változott.

**Exact-SHA hosted CI állapot rögzítésekor:** F0 baseline `47820784151` és Twitch Integration Check `47820784223` **SUCCESS**. Editor Core `47820784130` még **IN_PROGRESS** a valódi Worker media upload isolated D1/R2 lépésnél; a további browser-layout, admin mobil, schedule és scope ellenőrzések még pendingek. Ezekre PASS nem állítható. A két külön éles creator-account elfogadás továbbra sincs elvégezve.

A kiadás előtti production D1 ellenőrzés kizárólag SELECT-et használt: a szükséges táblák jelen voltak, a default membership és schedule lekérdezések eredménye 1 és 7; minden statement `rows_written=0`, `changed_db=false`. Production migráció/adatírás és R2-művelet nem történt. Új költség: **0 Ft**; új függőség nincs.

**Határ:** ez lezárja a default-site schedule/artwork write-fence versenyhibájának kód- és célzott tesztjavítását. Nem zárja le a teljes multi-tenant acceptance-et, `77.44.7.F`-et, F4 onboarding/invitation/account recovery-t, custom template lifecycle-t, kétfiókos E2E-t, D-blokkot vagy a teljes Editort; ezek a [kanonikus tervben](../SANCI9517-CREATOR-PLATFORM-PLAN.md) továbbra is OPEN / NOT CERTIFIED.

**Mérés:** a tévesen helyi `b98a908abc23b57b56afc4917f08619dea42a744` revisionre indult dev-metrics futás `20261207120804-4b4ea84c` **INTERRUPTED**, `measured_seconds=null`; az idő/ETA nincs a teljesítési mérésbe számítva.


## Runtime javítás utókövetése — minden oldalírás tagsági verseny ellen védve (2026-12-07 13:05 UTC)

Az audit következő konkrét hibája az volt, hogy az előzetes `requireSiteGrant` és az adatbázis-írási batch között visszavont vagy alacsonyabb szerepkörre váltott site-tagság még nem minden oldalkezelési ágon volt újraellenőrizve. A javítás a pontos kódcommitban található: [`375a67ac32fa26447df435280ea8738a6689802b`](https://github.com/sanci9517/sanci9517/commit/375a67ac32fa26447df435280ea8738a6689802b), szülője a `v2/foundation` akkori `68725062fdc478da488a7210e6165d91be7e4319` HEAD.

A `admin/pages` POST/PATCH/DELETE írási ágai most az atomi SQL batch-ben ellenőrzik a tagság státuszát, site és user aktivitását, valamint az editor jogosultságot. Ez lefedi a lap létrehozását és másolását, metaadat/sorrend módosítását, szülő-hozzárendelést, archiválást/helyreállítást és törlést. A revision és audit írások csak akkor történnek, ha a védett elsődleges módosítás sikerült; race esetén a handler ismét ellenőrzi a jogosultságot, így 403-at ad vissza és nem hagy félkész revíziót vagy audit-eseményt. A kikapcsolt legacy enforcement viselkedése a korábbi első-site szerződés szerint marad.

**Új race regresszió:** a teszt az előzetes auth és az atomi batch közé illeszt tagság-visszavonást vagy role downgrade-et. Létrehozás, metaadat-mentés, archive, duplicate, set-parent, sort-order és delete mind 403-mal tér vissza; az érintett page, revision, audit és sorrend snapshot változatlan. Az előzetes célzott teszt először 200-zal reprodukálta a létrehozási hibát; a javítás után a teljes tenant pages/editor regresszió **26/26 PASS**. A page-sort, archive és duplicate célzott regressziós fájlokkal együtt **4/4 PASS**; `npm run typecheck` és whitespace/diff ellenőrzés **PASS**. A teljes `npm run test:web013` helyben nem futott le ebben a körben.

**Kiadás:** Wrangler `deploy --dry-run` **PASS**, migrációt nem alkalmazott. A kódcommit fast-forwardként a `v2/foundation` ágra került. Cloudflare deployment `b40e65d1-155d-41dc-8aa0-ed387b098735`; Worker verzió `a247fee7-d258-4402-b5bc-77b481573ab3`, **100% traffic**. Az exact-SHA Production Worker source smoke workflow `47825941525` **SUCCESS**: az éles `/api/health` HTTP **200**, és minden ellenőrzött publikus forrás SHA-256 egyezett.

Exact-SHA CI rögzítéskor: F0 baseline `47825941895` **SUCCESS**; Twitch Integration Check `47825941971` **SUCCESS**; Editor Core `47825942296` még **IN_PROGRESS** a valódi Worker médiafeltöltési, izolált D1/R2 lépésnél, ezért teljes Editor CI-siker nem állítható. Két külön creator account teljes elfogadási tesztje továbbra is nyitott.

**Production D1 preflight:** SELECT-only táblalista és sorszám-ellenőrzés. A szükséges `sites`, `site_memberships`, `pages`, `editor_revisions`, `audit_log` táblák jelen vannak; lekérdezett sorok: 1, 1, 27, 490, 851. Minden SQL statement `rows_written=0`, `changes=0`, `changed_db=false`. Migráció, production adatírás és R2-művelet nem történt; új költség **0 Ft**.

**Határ:** ez lezárja a pages-route írási versenyhibájának kód- és race-regresszióját. Nem bizonyítja a teljes kétfiókos platform elfogadását: `77.44.7.F`, F4, sablon-életciklus, onboarding és teljes Visual Editor továbbra is **OPEN / NOT CERTIFIED**.


## Runtime javítás utókövetése — Forms tenant írási fence (2026-12-07 13:40 UTC)

A Forms admin útvonalon reprodukálható versenyhelyzet volt: a kérés eleji site-jogosultság ellenőrzése és az adatbázis-batch között visszavont vagy alacsonyabb szerepkörre váltott tagság esetén néhány művelet még végrehajthatta az írást. A javítás a pontos kódcommitban van: [9cdf0ad3f7248b3a8def75b4a95144e71badea27](https://github.com/sanci9517/sanci9517/commit/9cdf0ad3f7248b3a8def75b4a95144e71badea27), szülője az auditált branch akkori feje, 846d532ae7dc291e184a11b04cfbc8782e4baded.

Az admin Forms create, save, publish, archive, beküldés-státusz módosítás, beküldés törlés és CSV export most íráskor is ellenőrzi a site-membershipet, a site és user aktív állapotát, valamint az előírt szerepet. A másodlagos revízió, audit és upload-leválasztás csak a védett elsődleges módosítás után futhat. Ha az aktív tagság vagy role a kérés közben változik, az írás 403-mal áll le. A CSV export az auditba íráskori admin-tagság ellenőrzéséig nem ad ki exportált személyes adatot. A legacy default-site mód csak kikapcsolt membership enforcement esetén marad a korábbi kompatibilitási szerződésen.

**Új regresszió:** hét célzott race eset a create, save, publish, archive, státuszváltás, törlés és export ágon. A teszt közvetlenül az auth és SQL batch közé illeszti be a revoke/role downgrade műveletet, és ellenőrzi a 403-at, a rekord/revízió/audit változatlanságát, valamint törlésnél a beküldéshez kötött feltöltés megőrzését.

**Ellenőrzések:** npm run test:forms — PASS, 8/8 tesztfájl; az új Forms-race regressziók is PASS. npm run typecheck — PASS. Git blob ellenőrzés: a kiinduló forms route/test fájlok hash-e megegyezett a 846d532 remote tree-n levő változatokkal; az elkészült fájlok az új commitban vannak. Wrangler deploy --dry-run — PASS. Az exact-SHA GitHub CI-n F0 baseline 47832412581 és Twitch Integration 47832412427 SUCCESS; Editor Core 47832412415 a jelentés idején IN_PROGRESS. A Production Worker source smoke workflow 47832412478 SUCCESS lett 13:36:53 UTC-kor, még az automatikus deployment 13:37:29 UTC kezdete előtt; ezért az utólagos élő ellenőrzést külön végeztem.

**Exact-SHA kiadás:** az automatikus Cloudflare build 9cc6b676-cda8-4ad8-ab29-cef3574fd72e sikeres; a build metadata pontos commit_hash értéke 9cdf0ad3f7248b3a8def75b4a95144e71badea27, branch v2/foundation, deploy command npm run deploy:safe. A Worker deployment c5476571-449c-4b16-be61-96d2a7f65512 a f1e74d51-18a0-49ff-9a07-936b979ff460 verziót 100% trafficra állította. A deployment után production /api/health lekérdezés HTTP 200-at és a várt sanci9517-streamer-brand szolgáltatásválaszt adott. Publikus asset nem változott ebben a commitban, így az érintett assetek száma 0.

**Production D1 preflight:** kizárólag két SELECT batch: tábla-létezés és sorszámok. sites=1, site_memberships=1, forms=1, form_submissions=0, form_submission_uploads=0, audit_log=851; minden statement rows_written=0, changes=0, changed_db=false. D1 migráció, adatírás és R2 művelet nem történt. A Workers Builds limits végpont has_reached_build_minutes_limit=false értéket jelzett; a platform új build-kvótája nincs túllépve. Új költség: 0 Ft.

**Határ:** ez lezárja a Forms admin write-race javítását. Nem igazolja a teljes multi-user acceptance-et: 77.44.7.D, 77.44.7.F, a két fiókos izolációs E2E, onboarding/meghívás, user-private és publikus sablon-életciklus, valamint a teljes Visual Editor továbbra is OPEN / NOT CERTIFIED.
