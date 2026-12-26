# Editor CI: Creator interaction suite párhuzamosítása — 2026-12-26

## Cél és változás

A pontos SHA-s korábbi Editor Core futásban az `Editor layout shard 11` egy 400 másodperces layout lépés után ugyanazon a jobon futtatta az izolált Creator, motion és vektoros browser-regressziókat. A job összesen **919 s (15:19)** volt. A workflow-only javítás a változatlan tesztparancsot külön, önálló, 25 perces jobba helyezi. A tizenhat lefedés-ellenőrzött layout shard és a Creator suite tesztfájljai/paraméterei változatlanok; az új job a régi Chromium-, Node-, dependency-, lock-integrity- és hiba-artifact kapukat tartja meg.

## Helyi ellenőrzés

- `node --test tests/workflow-artifact-retention.test.mjs`: **7/7 PASS**; lefedi az új, bounded jobot, a failure-only képernyőkép-artifactot és a 16 layout shard fennmaradását.
- `python3 tests/run-with-linux-subreaper.test.py`: **6/6 PASS**.
- Workflow YAML parse és a 16 shard + új job szerződés: **PASS**.
- `git diff --check`: **PASS**.

## Exact-SHA CI és mért futásidő

- Előző összehasonlítás: Editor Core run `51925533837`, SHA `dcb5728e5e79ad45282092f17670f650e1008dec`, **SUCCESS**, 09:03:19–09:19:29 UTC (**16:10**). A shard 11 **15:19** volt; ezen belül a layout lépés 6:40, az izolált Creator suite 8:20.
- Módosított workflow: commit `86be4ea69cb01cf8d60ba7f3a1f68fd4bd7c3b6a`. Editor Core run `51931185323`, **18/18 job SUCCESS**, 09:55:54–10:05:30 UTC (**9:36**). F0 `51931185351` és Twitch `51931185314` szintén **SUCCESS**.
- Az új Creator job **8:49**, az Editor layout shard 11 **6:52**; a leglassabb layout shard 6 **9:31**. Az Editor Core workflow megfigyelt wall-clock ideje **6:34-cel rövidebb** lett ezen a két futáson. A minta ugyanazokat a browser-regressziókat és D1/R2-isolációs próbákat futtatja, csak párhuzamosabban; a mérés két külön hosted futás összevetése, ezért környezetenkénti futóidő-változás lehetséges.

## Hatókör és állapot

Csak `.github/workflows/editor-core-test.yml` és a workflow-szerződésteszt változott; runtime kód, D1/R2 vagy production Worker nem változott, új deploy nem futott. A `77.44.7.D`, D-06 és a teljes Visual Editor státusza változatlanul **OPEN / NOT CERTIFIED**. A felhasználói kézi elfogadást továbbra is a teljes Editor-kapura halasztjuk.
