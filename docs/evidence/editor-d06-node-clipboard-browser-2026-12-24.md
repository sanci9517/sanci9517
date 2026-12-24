# D-06 — réteg billentyűs vágólap tenant-határral

## Eredmény

A valódi Chromium regresszió **Clipboard API nélkül** (`navigator.clipboard === undefined`) fut. A `Ctrl+C` után ugyanazon tenantban a `Ctrl+V` a saját, memóriában tartott Editor-vágólapról hozza létre a réteget; mentés előtt nincs szerverkérés, egy Undo az egész beillesztést eltávolítja, a Save önmagában nem publikál.

A második tenant ütköző logikai réteg-ID-val sem látja és nem illeszti be az első tenant másolatát. A második tenant a saját vágólapját használhatja, fiókváltás/újratöltés után pedig a másik tenant korábbi másolata nem éled fel. Hiányzó site-scope mellett a másolás és beillesztés tiltott.

## Ellenőrzés

- `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/editor-node-clipboard.test.js`: **3/3 Chromium PASS** (30.0 s). Ebből a harmadik teszt a kifejezetten Clipboard API nélküli, két tenantos `Ctrl+C`/`Ctrl+V` útvonal.
- A teszt-only ellenőrzés nem helyettesíti a korábban elhalasztott, bejelentkezett, éles két-Creator kézi elfogadást.

## Kiadási határ

Runtime, Worker, D1/R2 és éles tartalom nem változott; deploy nem történt. A jelentett éles Worker-forrás `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`, verzió `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom. Az owner health és öt publikus oldal HTTP 200 állapotot jelentett. A D-06 és a Visual Editor összesített elfogadása **OPEN / NOT CERTIFIED**.
