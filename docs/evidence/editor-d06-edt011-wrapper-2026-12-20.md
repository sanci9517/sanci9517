# D-06 / EDT-011 — szomszédos rétegek becsomagolása

## Megvalósítás

A Layers panelen a `Becsomagolás` művelet a legalább két, szomszédos, közös szülő alatti kijelölt réteget új `container` node-ba helyezi. A forrás rétegsorrendje marad irányadó; az új wrapper a korábbi első kijelölt elem helyére kerül. Vegyes szülő, nem szomszédos kijelölés, root vagy zárolt érintett réteg esetén a művelet elutasított és atomikus. Egyetlen history-bejegyzés készül, a módosítás visszavonható és újra elvégezhető.

A desktop Layers panel és a mobil hosszú nyomásos többkijelölő sáv ugyanazt a commandot használja. Az explicit Save újratöltés után is megőrzi a wrapper és a gyermekek sorrendjét; a nyilvános oldal kizárólag külön Publish után változik. A művelet saját, egyedi akcióikont, magyar segédleírást és verziózott assetláncot kapott.

## Ellenőrzések

- `public/editor-v2/tests/element-insertion.test.js`: **27/27 PASS**, köztük szomszédos sorrendtartás, nem szomszédos atomikus elutasítás, vegyes szülő/zárolt elutasítás, Undo/Redo és a 128 szintes limitet túllépő group/wrapper atomikus elutasítása.
- `tests/browser/editor-layer-duplicate.test.js`: **7/7 PASS**, köztük a wrapper funkció 390 px érintéses és 1366 px desktop útvonalon, mentés, újratöltés és külön publikálás.
- `tests/browser/editor-action-help.test.js`: **8/8 PASS**.
- A wrapper bevezetése utáni teljes `npm run test:editor`: **757/757 PASS**; `npm run typecheck`: PASS. Az ezt követő, csak mobil sávpozíciót módosító CSS commit után a közvetlenül érintett browser-regressziókat ismét lefuttattam.
- A végső változaton `tests/editor-public-asset-cache-bust.test.js` + `tests/integrations-admin-contract.test.js`: **23/23 PASS**; a dedikált action catalog/cache-bust ellenőrzés korábbi futása **24/24 PASS**.
- Canonical plan, plan contract, active-point audit, generated traceability and `git diff --check`: PASS.
- D1 preflight: egy read-only `SELECT COUNT(*) FROM d1_migrations`; **80** rekord olvasva, **0** sor írása, `changed_db=false`. Kiadáskor D1 migration és R2 művelet nem történt.
- `npm run deploy:safe -- --dry-run`: PASS; migration safety gate PASS, 560 asset olvasva, 3326.72 KiB csomag (722.81 KiB gzip). A dry-run nem deployolt.

## Kiadás és éles ellenőrzés

Runtime-változás: igen (`app.js`, commands, Editor UI, action catalog/icon és stílus). A commitlánc `8d50efb` → `230ebad` → `c1a4e79`, mind `v2/foundation` ágon; a végső runtime commit `c1a4e795285389686a767067d81454cfbe00042b`.

- Automatikus Worker deployment nem indult el. A `npm run deploy:safe` migration safety gate-je PASS; a kiadás 2026-12-20 19:04:55 UTC-kor befejeződött.
- Worker `sanci9517-streamer-brand`, éles version `023df8bf-2ccf-4e1b-853f-05bdea04c65e`, forgalom **100%**.
- `GET /api/health?release=c1a4e795285389686a767067d81454cfbe00042b`: HTTP **200**, `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`.
- Pontos SHA-256 egyezés a repó és éles válasz között: `editor-v2/app.js` `5d63c761eadad6cfdd0792c005a94058ad559f5dc354031abe7d58c187143598`; `editor-v2/core/commands.js` `059b210eaeb60cfa854fe2584910620ef88e79aee22b4f3ec84f298b8a979bad`; `editor-v2/editor.css` `f4918d1f1e41cb8de09ebc7a69c59d21eb9571d993f8e8e7f18bbaf15d15f272`; `editor-v2/editor-refresh.css` `fbd078f0340a43ea47c440f740644a397dce0e2fb9a452f5a0f8e708db12b7f9`; `editor-v2/ui/shell.js` `bef9bbf5d335c403941f673d0a54ce7b9ae21dd263ee025749ef13449bd883fe`; `editor-v2/ui/action-catalog.js` `5b382567ff6e3ecf4ca1672f590c6e798f6904cc2985a88881ceb4ffeb100cbd`; `editor-v2/ui/action-help.js` `fb3accbe37726f204c346458b46121b1b306316c6dd47d80272d67cf51397b6b`; `editor-v2/ui/action-icons.js` `72c0cfd8820f2626ef5551ba8f1ad5f33d56afdd5e6f1ebed0d6dcb3ec9b9e91`.
- Az `editor-v2/index.html` közvetlen asset-útvonal HTTP 410 választ ad a route-guard miatt; a Worker az oldalt az auth-ellenőrzött `/admin/editor` útvonalról tölti be. Ezt a közvetlen útvonalvédelmet nem lazítottuk fel.

## CI és nyitott elfogadás

- Az első runtime SHA (`8d50efb`) futásain a **Canonical Plan Active Point Audit** és **Canonical Creator Platform Plan** sikeres; a végső éles SHA (`c1a4e79`) **F0 baseline checks**, **Production Worker source smoke** és **Twitch Integration Check** futása sikeres.
- **Editor Core Test** egyetlen, nem wrapper-specifikus tesztben bukott: `tests/browser/editor-layout.test.js` a 30 másodperces `waitForFunction` alatt nem látta megnyílni a billentyűzetes overflow menüt. A teszt most aktív fókuszt ellenőriz, majd a `<details open>` locator állapotára vár; a teljes layout teszt az új várakozással helyben **5/5 PASS** (120 s). Hosted rerun nem indult, így az eredeti exact-SHA CI továbbra failure, az új várakozás CI-ben nem igazolt.
- A D-06/EDT-011 teljes elfogadása továbbra OPEN / NOT CERTIFIED: a teljes invalid hierarchy/drop acceptance, a két fiókos élő elfogadás és fizikai eszközteszt nyitott. A rétegcsomagolás lokális desktop/mobil böngészőtesztje mentés/újratöltés és külön Publish vizsgálattal lefutott; külön bejelentkezett fiókos kézi elfogadást ez a kiadás nem állít.
