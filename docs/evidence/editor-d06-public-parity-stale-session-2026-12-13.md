# D-06: késői publikus mérés elvetése — 2026-12-13

- Forrás: `public/editor-v2/app.js`, `public/editor-v2/index.html`. Az összevetés csak az indításkori betöltött Editor-munkamenet, oldal, mentett revízió, eszköz és szélesség mellett jeleníti meg a külön előnézeti lap válaszát.
- Regresszió: `tests/browser/editor-public-parity-compare.test.js` késlelteti a publikus piszkozat válaszát, közben asztaliról mobilra vált; az eltérő viewport válasza nem kerül az eredménylistába. A teszt ellenőrzi a Page Model írás és Publish hiányát.
- Helyi kapuk: `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-public-parity-compare.test.js tests/browser/editor-design-audit.test.js` 3/3 PASS; `npm run test:editor` 69/69 PASS; `npm run typecheck -- --pretty false` PASS; `node --test tests/editor-public-asset-cache-bust.test.js` PASS; `python3 tests/plan-contract.test.py` 17/17 PASS; `python3 scripts/check-canonical-plan.py` PASS; `python3 scripts/build-feature-traceability.py --check` 396/396 PASS; `wrangler deploy --dry-run` PASS.
- Éles D1 preflight: kizárólag `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`; 115 táblanév, `rows_written=0`, `changes=0`, `changed_db=false`. Nincs migráció, R2-művelet vagy új költség.
- Runtime commit, hosted CI, Worker rollout, health és publikus asset-hash: PENDING. A részfunkció nem jelenti a teljes D-06 vagy Visual Editor elfogadását.

## 2026-12-31 follow-up

`388e32c8372c783342d98c2669fc00a3d6a6b740` is now the latest verified `v2/foundation` runtime source and is live at 100% Worker traffic. Its exact-SHA GitHub gates are 6/6 PASS, including Editor Core 19/19 jobs; source-smoke verifies `/api/health` HTTP 200 and exact hashes for both changed public assets. Twitch's conditional stage deploy job was skipped as designed.

The full local Chromium file `tests/browser/editor-public-parity-compare.test.js` passed **10/10, 0 failed, 0 skipped** on source checkout `c0df66357da6a37685cf7891de7be4a29374bc3c`, a direct parent of 388e32c. The run took 370.645s; the runner reaped 48 orphaned browser descendants. Coverage includes dirty/stale late-response rejection, late desktop snapshot rejection after a viewport switch, malformed/unbound inspection-channel denial, absence of Save/Publish writes, and legacy/authored/other-tenant/dynamic geometry parity. No production data was changed by the local fixture. This technical slice does not close QA-W2-03, D-06, or Visual Editor acceptance.


## Owner Windows Chrome follow-up: QA-W2-03 Canvas–Public parity (2026-12-31, 14:16 CET)

The owner reports a real Chrome check on live 388e32c, QA r62:

- At desktop width 1440px, a clean saved Canvas–Public comparison returned 22/22 properties and 0 measured differences at the 1px tolerance.
- At tablet width 880px, the compare request displayed the actual loading status (“A szerveren mentett piszkozat publikus renderelése töltődik.”). The owner closed that comparison, switched to phone 390px, and opened another. The phone comparison returned 22/22 and 0 differences. The desktop, tablet and phone preview pages were separate and each retained revision r62; the Editor displayed the phone result.
- No artificially delayed tablet response arrival was induced or claimed in the physical check. The deterministic Chromium stale-response regression is separate: the 10/10 browser-file run on parent source c0df663 holds the public response, switches viewport/dirty state, and asserts the stale result is discarded and no Save/Publish write occurs; exact 388e32c CI is 6/6 PASS.
- Then the owner appended temporary Heading text. The Editor reported an unsaved change; compare refused with “Az összevetés csak tiszta, elmentett vászonnal indítható. Mentsd el vagy vond vissza a módosításokat, majd próbáld újra.” No preview tab opened. One Undo and reload restored the exact original Heading and saved r62 state, 390×844, zero errors. The three test preview tabs were closed; only the original Editor remained. No Save or Publish occurred.

This completes the targeted QA-W2-03 row when combined with the deterministic late-response regression. It does not certify the full D-06 or any other row by implication. The historical Dec27 PARTIAL cell is retained.
