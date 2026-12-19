# EDT-010–013 Canvas and hierarchy browser evidence — 2026-12-19

## Scope and result

At source revision `d52520e245ce9c7dba3418dbbdf06ac6081949d6`, focused Editor tests verified the adjacent Canvas and Layers behavior for grid/alignment (EDT-010), hierarchy changes (EDT-011), layer-tree state (EDT-012), and selection projection into Canvas, Layers, and Inspector (EDT-013). These are scoped automated results, not full D-06 or Visual Editor acceptance.

- **EDT-010:** grid, smart guides, snap, resize, account preference ownership, keyboard operation, undo/save, viewport cancellation and Save≠Publish.
- **EDT-011:** hierarchy drop resolution, cross-parent placement, same-parent reorder, cycle/type/lock/stale-target rejection, malformed tree references, depth limits, no-op history, subtree duplication, and desktop/touch hierarchy actions.
- **EDT-012/013:** account/page-scoped layer expansion, stale-state filtering, sync conflict handling, keyboard navigation, search, hidden selection recovery, Canvas–Layers–Inspector selection parity, and responsive panel switching.

## Checks

- `node --test --test-concurrency=1 public/editor-v2/tests/canvas-alignment.test.js public/editor-v2/tests/canvas-alignment-account.test.js tests/browser/editor-canvas-alignment.test.js` — **PASS, 17/17**.
- `node --test --test-concurrency=1 public/editor-v2/tests/layer-drop.test.js tests/browser/editor-layer-duplicate.test.js` — **PASS, 15/15**.
- `node --test --test-name-pattern='Layers hierarchy reparent works with desktop drag and touch long-press, with history parity' tests/browser/editor-element-insertion.test.js` — **PASS, 1/1**.
- `node --test --test-concurrency=1 --test-name-pattern='layer expansion persists|failed account preference writes|layer-tree account persistence|keyboard expand and collapse|layer search finds|hidden selection keeps|Alt left and right|rapid collapse changes|bulk layer selection' tests/browser/editor-layer-tree-persistence.test.js tests/browser/editor-inspector-lifecycle.test.js` — **PASS, 9 matched layer-tree cases**.
- `node --test tests/browser/editor-inspector-lifecycle.test.js` — **PASS, 1/1** in 321 seconds; full Editor Inspector selection, responsive fields, undo, Save/reload, and separate Publish lifecycle.

No runtime source, production data, or provider state changed in this block. It did not trigger a Worker deployment. These local runs do not establish hosted CI status or physical-device behavior.

**OPEN / NOT CERTIFIED:** complete EDT-010–013 acceptance, all D-06 / D-01–D-07 requirements, the full `77.44.7.D` outcome, and the complete Visual Editor. The consolidated manual and physical-device acceptance remains deferred until the full Visual Editor scope is implemented, as required by `AGENTS.md`.
