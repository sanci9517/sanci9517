# EDT-041 — mentett Editor-sablonok kezelése (2026-12-07)

## Hatókör

A már létező, felhasználóhoz és webhelyhez kötött sablonkönyvtár mostantól az új oldal párbeszédablakából kezelhető. A felület megmutatja a privát és webhelyen megosztott sablonokat, lehetővé teszi az átnevezést, a visszafordítható archiválást és a visszaállítást. A sablon törlése szándékosan nem érhető el. A másolás/alkalmazás továbbra is leválasztott új piszkozatot hoz létre; a forrásoldalt nem módosítja, és a Mentés / Publikálás külön marad. Ez egy EDT-041 részfunkció, nem zárja le a D-06-ot, a D-blokkot vagy a Visual Editor elfogadását.

## Tenant- és verzióhatárok

- A kliens az aktuális Editor által igazolt felhasználó- és webhelyazonosítót küldi; az API továbbra is saját hitelesített grantet, aktív webhelyi jogosultságot és tulajdonjogot ellenőriz.
- Minden módosítás elküldi az elvárt sablon-revíziót. A szerveroldali meglévő összehasonlítás/csere (CAS) konfliktusnál nem ír felül újabb állapotot.
- A kliens a válasz site scope-ját, az új revisiont, az átnevezett nevet és az archiválási állapotot is ellenőrzi. Az aktív és archivált listák külön scope-hoz és érvényességi állapothoz kötöttek; módosítás után az archív gyorsítótár érvénytelenül.
- Provider- vagy felhasználó által megadott mezők DOM-szövegként jelennek meg (`textContent`); új HTML-, script- vagy szerveroldali API-felület nincs.
- Nincs D1-séma- vagy adatváltozás, új dependency, R2-művelet vagy külső szolgáltatás.

## Hibajavítás és regresszió

A böngészős teszt reprodukálta, hogy egy korábban betöltött, üres archív lista archiválás után elavult maradt. Emellett az archív lekérés hibája betöltési állapotban hagyta a kezelőfelületet. A kliens most újra lekéri az archív listát módosítás után, a sikertelen lekérést látható hibaként mutatja, visszaállítja a kezelőfelületet, és az újrapróbálás törli az előző hibát.

## Helyi ellenőrzés

- `npm run test:editor`: route/migráció 5/5, preferences 15/15, runner 4/4, Editor unit- és szerződéstesztek 522/522 PASS.
- `CHROMIUM_PATH=/usr/bin/chromium node tests/browser/editor-template-start.test.js`: 1/1 PASS, Chromiummal és a szükséges loopback hálózati engedéllyel. A forgatókönyv lefedi a hibás archív lekérést és újrapróbálást, megosztott sablon átnevezését, archiválását, archív nézetét, visszaállítását és leválasztott piszkozatként alkalmazását.
- `npm run typecheck`: PASS.
- `node --test tests/editor-public-asset-cache-bust.test.js tests/integrations-admin-contract.test.js`: 20/20 PASS.
- `python3 tests/plan-contract.test.py`: 17/17; `python3 scripts/check-canonical-plan.py`: 13/13 master fájl, 396 mapping; `python3 scripts/build-feature-traceability.py --check`: 396/396; `python3 scripts/audit-active-plan-point.py`: kurzor `77.44.7.D`, `NOT_CERTIFIED`.
- `npm run deploy:safe -- --dry-run` a migration safety gate-tel: PASS, Wrangler 4.130.0, 481 asset, D1/R2 kötés egyezett; nem telepített.
- `git diff --check`: PASS.

## Éles állapot a release előtt

- A GitHub tároló alapértelmezett ága `v2/foundation`; az aktív `Only v2/foundation development` ruleset kizárja más távoli fejlesztési ágak módosítását. A helyi fejlesztői checkout és a távoli fej ugyanaz a `2e81d5669a64e9fd7d15484cc86e474da8fe0445`.
- A kizárólag `SELECT` utasításokat használó production D1 előellenőrzés az `editor_templates` táblát és a 0066-os migrációs markert igazolta. A sablontábla ekkor üres volt, a `pages` tábla 27 sort tartalmazott; 531 sort olvasott, 0 sort írt, `changes=0`, `changed_db=false`. Migrációra nincs szükség.
- A Cloudflare Builds API szerint a díjmentes buildpercek limitje nincs elérve (`has_reached_build_minutes_limit=false`, frissülés: 2026-12-31). A megelőző deployment GET `3c95ace2-5b14-4254-9456-0b0d823a2606` deploymentet és `dba9bc81-df79-49d8-a6dd-80a1ed605231` Workert mutatott 100% forgalommal.
- Runtime forráscommit, exact-SHA GitHub CI, új Cloudflare build/deployment, production health és eszközhash-ellenőrzés a commit után **PENDING**. Ezek PASS-ként nincsenek feltüntetve.

## Nyitott elfogadás

A teljes EDT-041 sablonrendszer, a `77.44.7.D`, D-06, D-01–D-07, teljes D-blokk, többfelhasználós két-tenant acceptance és a Visual Editor **OPEN / NOT CERTIFIED**. A kézi/fizikai Editor-elfogadás a teljes tervezett Editor-scope végén következik.
