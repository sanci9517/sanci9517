# D-06 — háromnézetű előnézet: read-only regresszió

## Eredmény

A mentett piszkozat desktop/tablet/mobil összehasonlítása ugyanazt a Worker által kiadott, oldalhoz és revízióhoz kötött preview bindinget használja mindhárom valódi CSS-viewportban. A browser regresszió most a kérések metódusát is rögzíti, és ellenőrzi, hogy az összehasonlítás alatt nincs POST, PUT, PATCH vagy DELETE: a háromnézetű előnézet önmagában nem ment és nem publikál.

A próba az asztali 1440×900, tablet 768×1024 és mobil 568×320 CSS-méretet, a három renderben azonos mentett tartalmat és bindinget, majd a comparison ki/be kapcsolását ellenőrzi. Az elavult binding és az anonim draft-hozzáférés meglévő fail-closed ellenőrzése változatlan.

## Ellenőrzés

- `python3 scripts/run-with-linux-subreaper.py --test-files node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-draft-preview-binding.test.js`: **1/1 PASS**, 18.4 s tesztidő.
- `git diff --check`: PASS.

## Határ és kiadás

Ez teszt/evidence módosítás; a Worker runtime, production D1/R2, Save/Publish kód és éles tartalom nem változott. Nem történt deploy. A teszt a helyi valódi Workert és memóriabeli SQLite-fixture-t használta, nem éles adatot. A production runtime utolsó igazolt forrása `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`, version `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom; ez korábbi, a [paritás-kiadás bizonyítékában](editor-d06-inspector-layout-style-parity-2026-12-24.md) rögzített állapot, nem ennek a tesztnek az éles elfogadása.

A kézi Visual Editor-elfogadás továbbra is későbbre halasztott. `77.44 / WEB-011 → 77.44.7.D`, D-06 és a teljes Visual Editor státusza változatlanul **OPEN / NOT CERTIFIED**.
