# D-06: késői publikus mérés elvetése — 2026-12-13

- Forrás: `public/editor-v2/app.js`, `public/editor-v2/index.html`. Az összevetés csak az indításkori betöltött Editor-munkamenet, oldal, mentett revízió, eszköz és szélesség mellett jeleníti meg a külön előnézeti lap válaszát.
- Regresszió: `tests/browser/editor-public-parity-compare.test.js` késlelteti a publikus piszkozat válaszát, közben asztaliról mobilra vált; az eltérő viewport válasza nem kerül az eredménylistába. A teszt ellenőrzi a Page Model írás és Publish hiányát.
- Helyi kapuk: `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-public-parity-compare.test.js tests/browser/editor-design-audit.test.js` 3/3 PASS; `npm run test:editor` 69/69 PASS; `npm run typecheck -- --pretty false` PASS; `node --test tests/editor-public-asset-cache-bust.test.js` PASS; `python3 tests/plan-contract.test.py` 17/17 PASS; `python3 scripts/check-canonical-plan.py` PASS; `python3 scripts/build-feature-traceability.py --check` 396/396 PASS; `wrangler deploy --dry-run` PASS.
- Éles D1 preflight: kizárólag `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`; 115 táblanév, `rows_written=0`, `changes=0`, `changed_db=false`. Nincs migráció, R2-művelet vagy új költség.
- Runtime commit, hosted CI, Worker rollout, health és publikus asset-hash: PENDING. A részfunkció nem jelenti a teljes D-06 vagy Visual Editor elfogadását.

## 2026-12-31 follow-up

`388e32c8372c783342d98c2669fc00a3d6a6b740` is now the latest verified `v2/foundation` runtime source and is live at 100% Worker traffic. Its exact-SHA GitHub gates are 6/6 PASS, including Editor Core 19/19 jobs; source-smoke verifies `/api/health` HTTP 200 and exact hashes for both changed public assets. Twitch's conditional stage deploy job was skipped as designed.

The full local Chromium file `tests/browser/editor-public-parity-compare.test.js` passed **10/10, 0 failed, 0 skipped** on source checkout `c0df66357da6a37685cf7891de7be4a29374bc3c`, a direct parent of 388e32c. The run took 370.645s; the runner reaped 48 orphaned browser descendants. Coverage includes dirty/stale late-response rejection, late desktop snapshot rejection after a viewport switch, malformed/unbound inspection-channel denial, absence of Save/Publish writes, and legacy/authored/other-tenant/dynamic geometry parity. No production data was changed by the local fixture. This technical slice does not close QA-W2-03, D-06, or Visual Editor acceptance.
