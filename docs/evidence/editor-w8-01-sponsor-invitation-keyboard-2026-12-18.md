# W8-01 — szponzori felhívás kézi görgetésének billentyűzetes ellenőrzése

## Eredmény

A böngészős regressziós próba most valódi billentyűzetes aktiválással ellenőrzi a megállított, szöveges szponzorsáv kézi görgetését: a jobbra gomb Space-re, a balra gomb Enterre görget, a fókusz a vezérlőn marad, és a kezdőpozíció visszaáll. A korábbi ellenőrzések is lefutnak: teljes publikus renderer 1366 és 390 CSS px szélességen, érintéses szünet/folytatás, CTA-cél, legalább 44 px-es célméret, natív vízszintes görgetés, folytatás utáni animáció, reduced-motion és a piszkozat/publikált állapot változatlansága.

## Ellenőrzés

- `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-creator-widgets.test.js` — **PASS**, 1/1 teszt, 0 hiba.
- `python3 scripts/check-canonical-plan.py` — **PASS**, 13 tervfájl / 396 leképezés; funkcionális elfogadás nincs tanúsítva.
- `python3 tests/plan-contract.test.py` — **PASS**, 22/22.
- `python3 scripts/audit-active-plan-point.py` — **PASS**; aktív pont 77.44.7.D, állapot OPEN / NOT_CERTIFIED.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396/396.
- `git diff --check` — **PASS**.

Ez teszt- és bizonyítékfrissítés. A publikus/Editor runtime forrás, a Worker, a D1 és a közzétett tartalom nem változott. Nem történt éles telepítés vagy fiók-/adatmódosítás; költség 0 Ft. Ez a W8-01 böngészős billentyűzetes regressziót igazolja, nem teljes sponsor/logo marquee, W8-01 kézi eszközös elfogadás vagy teljes D-06/Editor tanúsítás.

Fejlesztési mérés: [20261218081125-21dbd7a1](dev-metrics/runs/2026-12-18/20261218081125-21dbd7a1.json), **144 másodperc**, PASS.
