# 77.44.7.D / EDT-018 — Card preview and publication projection

**Állapot:** a Card projection hibája javítva és automatikusan ellenőrizve. EDT-018, D-06 és a teljes Visual Editor továbbra is OPEN / NOT CERTIFIED.

## Megállapítás és javítás

Az Auth Editor private preview útvonala és a publikált Page Model a `projectPublicPage()` engedélyezőlistáján keresztül renderel. A lista korábban eltávolította a versioned Card `cardContentVersion` markerét, így a preview és publikus renderer nem választotta ki a Card saját tartalomszerződését. Az Editorban a Card tartalma és mentett Page Model helyes volt, de az előnézetben és az éles oldalon a Card tartalma hibásan a legacy renderelési ágra esett.

A `src/routes/public/pages.ts` projectionje most megőrzi a renderer által olvasott, verziózott megjelenítési markereket: Card, code snippet, countdown, embed, social link, hero overlay és SANCI editorial. A többi, nem engedélyezett authoring metadata továbbra sem kerül ki. Sémát, D1-t vagy R2-t nem változtattunk.

## Ellenőrzések

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/f0-3-route-integration.test.js` — **43/43 PASS**; Card version marker a publikus Page Modelben, privát authoring mezők továbbra szűrve.
- `node --check tests/browser/creator-workspace.test.mjs` — **PASS**.
- `python3 scripts/run-with-linux-subreaper.py node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 tests/browser/creator-workspace.test.mjs` — **1/1 PASS**; Alpha/Bravo, helyi Worker + D1 + Chromium: Bravo saját Card képet választ, Save, reload, private preview, külön Publish és Unpublish; Alpha nem fér hozzá a Bravo assethez.
- `npm run test:editor` — **770/770 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `python3 tests/plan-contract.test.py` (**22/22**), `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check` (**396 mapping**) és `git diff --check` — **PASS**.
- `npx wrangler deploy --dry-run` — **PASS**, 562 public asset; kiadás előtt futott.
- A korábbi WebVTT részfunkciók megmaradnak: [Video](editor-d06-authored-video-webvtt-2026-12-22.md), [Audio](editor-d06-authored-audio-webvtt-2026-12-22.md).

## Kiadási állapot

- Forráscommit, CI és Worker release a validálás/push után kerül ide.
- Production D1 előellenőrzés SELECT-only: `0078_media_asset_caption.sql` a legutóbbi migráció; `rowsWritten=0`. Nincs D1 migration, D1 írás vagy R2 változtatás.

## Korlát

Ez az EDT-018 Card- és Page Model projection hibáját zárja le az automatikus két-Creator regresszióban. Nem igazolja a teljes EDT-018/D-06/Visual Editor acceptance-t, és nem helyettesíti a teljes Editor későbbi összevont kézi próbáját.
