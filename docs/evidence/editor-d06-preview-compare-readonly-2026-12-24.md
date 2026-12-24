# D-06 — háromnézetű előnézet: read-only regresszió

## Eredmény

A mentett piszkozat desktop/tablet/mobil összehasonlítása ugyanazt a Worker által kiadott, oldalhoz és revízióhoz kötött preview bindinget használja mindhárom valódi CSS-viewportban. A browser regresszió rögzíti a kérések metódusát, és ellenőrzi, hogy az összehasonlítás alatt nincs POST, PUT, PATCH vagy DELETE: a háromnézetű előnézet önmagában nem ment és nem publikál.

A próba az asztali 1440×900, tablet 768×1024 és mobil 568×320 CSS-méretet, a három renderben azonos mentett tartalmat és bindinget, majd a comparison ki/be kapcsolását ellenőrzi. Az elavult binding és az anonim draft-hozzáférés meglévő fail-closed ellenőrzése változatlan.

A Canvas–Public böngészőteszt külön Flex `nowrap → wrap`, Grid-oszlop és vízszintes overflow eltérést generál. A Flex változás az `Elrendezési próba` mellett külön `Flex próba` sorként, a regisztrált magyar Inspector-címkével jelenik meg; mind a négy eltérő réteget pontosan egyszer listázza. Ez a teljes, dinamikus/tenant-fixture-ös fájl 9/9 Chromium PASS eredményének része.

## Ellenőrzés

- `python3 scripts/run-with-linux-subreaper.py --test-files node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-draft-preview-binding.test.js`: **1/1 PASS**, 18.4 s tesztidő.
- `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-public-parity-compare.test.js`: **9/9 PASS**, 145.4 s; Canvas–Public parity, Flex/Grid/overflow eltérések, stale/dirty viewport-védelem, Save/Publish nélküli olvasás és dinamikus látogatói módok.
- `git diff --check`: PASS.

## Határ és kiadás

Ez teszt/evidence módosítás; a Worker runtime, production D1/R2, Save/Publish kód és éles tartalom nem változott. Nem történt deploy. A teszt a helyi valódi Workert és memóriabeli SQLite-fixture-t használta, nem éles adatot. A production runtime utolsó igazolt forrása `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`, version `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom; ez korábbi, a [paritás-kiadás bizonyítékában](editor-d06-inspector-layout-style-parity-2026-12-24.md) rögzített állapot, nem ennek a tesztnek az éles elfogadása.

A kézi Visual Editor-elfogadás továbbra is későbbre halasztott. `77.44 / WEB-011 → 77.44.7.D`, D-06 és a teljes Visual Editor státusza változatlanul **OPEN / NOT CERTIFIED**.
