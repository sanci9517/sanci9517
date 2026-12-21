# Editor CI — a teljes Editor-suite egyetlen workflow-tulajdonosa

**Állapot:** workflow-módosítás implementálva, helyben ellenőrizve; a módosított workflow-k exact-SHA hosted CI-ja push után várható. A termék runtime-ja nem változott.

## Indok

A `v2/foundation` pushok előtt három workflow egymástól függetlenül futtatta a teljes `npm run test:editor` parancsot: Editor Core, F0 baseline és Twitch Integration. Az Editor Core a suite egyetlen szükséges gazdája; az F0 és Twitch workflow saját céltesztjei az Editor-suite futtatásától függetlenek.

Az előző, `266acc4156ba0e5ae88ac88bf0bfd85862f50e69` exact-SHA futásban mindhárom workflow ugyanazon elavult cache-token elvárásnál állt meg, miközben az Editor Core 12 böngészős layout shardja végül sikeres lett. A tesztelvárás a `7989d8fb72de6869bcd050b92e6142c51a48d8af` commitban javult, és a teljes helyi Editor-suite 759/759 eredménnyel lefutott.

## Változás

- Az F0 baseline megtartja a typechecket és saját navigációs, admin-, domain-, SQLite-, publikálási és schedule tesztjeit; kikerült belőle a duplikált Editor-suite.
- A Twitch Integration megtartja a typechecket, schedule-, Twitch-, chatbot-, Chromium- és Worker/D1 regresszióit; kikerült belőle a duplikált Editor-suite.
- A teljes `npm run test:editor` és a hozzá tartozó Editor böngészős shardok továbbra is az Editor Core workflow részei.

## Helyi ellenőrzés

- Mindhárom módosított/érintett workflow YAML-szintaxisa parse-olható.
- A statikus tulajdonos-ellenőrzés igazolta, hogy az `npm run test:editor` csak az Editor Core workflow-ban szerepel.
- `npm run test:editor` — 759/759 PASS a workflow-módosítás alapjául szolgáló forráson.
- `npm run typecheck`, `python3 tests/plan-contract.test.py` (22/22), `python3 scripts/plan_contract.py`, `python3 scripts/audit-active-plan-point.py`, traceability-check és `git diff --check` — PASS.

## Kiadás és korlátok

Ez kizárólag GitHub Actions konfigurációt, evidence-et és traceability-fingerprintet módosít. A Worker forrása, D1 és R2 nem változott; új éles Worker deployment vagy produkciós adatbázis-művelet nem szükséges. A push a szokásos workflow-kat indítja, így az új konfiguráció exact-SHA CI-eredményét még meg kell várni; korábbi hibás SHA eredményét nem írja felül és nem tekinti PASS-nak.

**Exact-SHA hosted eredmény:** `b57e3e0b122273fa57ac882d41ddf69d0121b55c` — Canonical Creator Platform Plan run `50772100118` **SUCCESS**; Canonical Plan Active Point Audit `50772100167` **SUCCESS**; F0 `50772100121` **SUCCESS**; Twitch Integration `50772100095` **SUCCESS**; Editor Core `50772100163` **SUCCESS**, benne a unit-suite, tenant-media regression, teljes Admin/Forms/média/public tesztlánc és **12/12** layout shard. Az F0 és Twitch saját tesztjei most végigfutottak a deduplikált suite nélkül. Az Editor Core full-suite lépése és a plan/traceability kapuk mind sikeresek.

A current Editor Core `npm run test:editor` lépése 10 másodpercet tartott; két fölös workflow-hívás eltávolítása ezért megközelítőleg 20 összesített GitHub runner-másodpercet takarít meg egy pushnál. A workflow-k párhuzamosak, ezért ez főként összes runner-időt/kapacitást csökkent, nem állít bizonyítottan 20 másodperces critical-path gyorsulást. A production Worker nem épült újra workflow-only változás miatt.

Aktív kurzor: `77.44 / WEB-011 → 77.44.7.D`; D-06, a teljes D-blokk és a Visual Editor acceptance OPEN / NOT CERTIFIED marad.
