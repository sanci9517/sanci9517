# W12-01 — keskeny Visual Editor menü billentyűzetes ellenőrzése

## Eredmény

A böngészős shell-regresszió a 240, 260, 280 és 320 CSS px-es viewportokon is ellenőrzi a Továbbiak menüt. Space-szel nyílik, a fókusz a natív menüvezérlőn marad, a teljes menü a viewporton belül van, és a dokumentum nem kap vízszintes túlcsordulást. Escape bezárja a menüt, visszaadja a fókuszt a megnyitó vezérlőnek, majd a zárt shell újra átmegy az interaktív vezérlők geometriai auditján.

## Ellenőrzés

- `CHROMIUM_PATH=/usr/bin/chromium EDITOR_LAYOUT_WIDTHS=240,260,280,320 python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-layout.test.js` — **PASS**, 5/5 teszt, 0 hiba. A shell-geometria futás a megadott nézeteket 100%, 125% és 150% effektív nagyítás mellett is vizsgálja; a menü billentyűzetes állapotát natív szélességen ellenőrzi.
- `python3 scripts/check-canonical-plan.py` — **PASS**, 13 tervfájl / 396 leképezés; funkcionális elfogadás nincs tanúsítva.
- `python3 tests/plan-contract.test.py` — **PASS**, 22/22.
- `python3 scripts/audit-active-plan-point.py` — **PASS**; aktív pont 77.44.7.D, állapot OPEN / NOT_CERTIFIED.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396/396.
- `git diff --check` — **PASS**.

Ez teszt- és bizonyítékfrissítés. Alkalmazás runtime-forrás, Worker, D1 és közzétett tartalom nem változott; éles telepítés vagy adatírás nem történt. Költség 0 Ft. Ez az automatizált W12-01 regressziót igazolja, nem az eredeti kézi/fizikai készülékes acceptance-et vagy a teljes D-06/Editor tanúsítást.

Fejlesztési mérés: [20261218085411-e53ad529](dev-metrics/runs/2026-12-18/20261218085411-e53ad529.json), **289 másodperc**, PASS.
