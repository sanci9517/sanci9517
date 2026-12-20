# D-06 — szomszédos csoportosítás UI-védelem

## Eredmény

Az Editor a csoportosítás parancsával összhangban letiltja a desktop és mobil Group műveletet, ha a kijelölt rétegek nem alkotnak folytonos testvérszakaszt. Így a közbeeső, ki nem jelölt elem nem kerülhet észrevétlenül a csoport mögé, és a publikus fedési sorrend nem változik. Folytonos kijelölésnél a művelet továbbra is elérhető.

## Ellenőrzés

- `tests/browser/editor-layer-duplicate.test.js`: **7/7 PASS**, 390 px és 1366 px nézetben a nem folytonos desktop/mobil gomb tiltása, majd a folytonos csoportosítás, mentés, újratöltés, külön publikálás és bontás.
- `npm run test:editor`: **755/755 PASS**; TypeScript: PASS; `tests/editor-public-asset-cache-bust.test.js`: **19/19 PASS**; production source smoke: **9/9 PASS**.
- Tervkapuk: canonical plan, 22/22 plan contract, plan audit, traceability és `git diff --check`: PASS. A funkcionális elfogadás nem tanúsított.
- `npm run deploy:safe -- --dry-run`: migration safety gate PASS; D1 migration alkalmazás nem történt.

## Kiadás

- Runtime commit: `82c3aadbd1a674db08711463a591a0a5339ec4ba`, normál fast-forward `v2/foundation`.
- Exact-SHA CI: Editor Core Test, Twitch Integration Check, F0 baseline, Canonical Creator Platform Plan, Active Point Audit és Worker source smoke **6/6 PASS**; Editor layout shardok **12/12 PASS**.
- Worker version `99db3c52-9837-4044-a76a-70675b33198b`, **100%**. `/api/health`: HTTP 200, `ok=true`. Éles app asset SHA-256 `c0e7b501b95aac93d56904b3980d5fcdd9bfac40ed33d36ff8156ce80b4dc57f`, megegyezik a commit assettel.
- Production D1 rollout előtt és után csak SELECT történt: 115 table, 299 index, 143 trigger, 4 view; utóellenőrzés `rows_written=0`, `changed_db=false`.
- Nem történt adatírás vagy új fizetős szolgáltatás bekapcsolása.

## Határ

Ez az EDT-011 csoportművelet egy részét igazolja. A teljes Editor/D-06 funkcionális elfogadás, a teljes két-tenant mátrix és a szükséges kézi/fizikai acceptance továbbra is nyitott. **77.44.7.D / D-06: OPEN / NOT CERTIFIED.**
