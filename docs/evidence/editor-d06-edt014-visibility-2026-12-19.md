# EDT-014 lock and visibility acceptance evidence — 2026-12-19

## Scope and result

This is a scoped automated result on `v2/foundation`, not complete EDT-014, D-06, or Visual Editor acceptance.

- `public/editor-v2/tests/element-insertion.test.js` — **PASS, 10/10**: insertion and hierarchy commands preserve locked parent/ancestor boundaries; invalid mutations preserve state and history.
- `public/editor-v2/tests/layer-drop.test.js` — **PASS, 13/13**: invalid drop targets, locks, cycles, malformed hierarchy references, depth limits, and atomic command rejection.
- `tests/browser/editor-layer-duplicate.test.js` — **PASS, 2/2**: subtree duplication and lock controls remain draft-only, undoable, and keyboard-accessible.
- `tests/browser/editor-structural-parity.test.js` — **PASS, 1/1**: actual Canvas and public renderer preserve authored structural semantics through responsive state, Undo/Redo, Save and separate Publish.

The first unsharded `tests/browser/editor-inspector-partial-types.test.js` run was manually interrupted after 24 minutes without a result. The repository already has an eight-shard PARTIAL-type matrix; each shard was then run through the project Linux subreaper and **passed**:

```sh
for shard in 0 1 2 3 4 5 6 7; do
  EDITOR_PARTIAL_TYPE_SHARD="$shard" python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-inspector-partial-types.test.js
done
```

The eight runs cover all 73 current editable PARTIAL types, nine types per shard except shard 7 with ten. Each run verifies registered Inspector routes and responsive, visibility, hover, keyboard focus, draft Save/reload, and separate Publish behavior. All eight exited 0 with one passing test, no failures or cancellations. The recorded elapsed times were 199s, 571s, 585s, 589s, 849s, 848s, 851s, and 882s; shards 1–3 and 4–7 were run concurrently on the same local CPU, so these wall times include contention and are not an estimate of isolated or hosted CI duration. This completes the partial-types matrix; it does not close the broader EDT-014 or D-06 scope.

No runtime source, production data, or provider state changed. No deployment was made.

**OPEN / NOT CERTIFIED:** complete EDT-014 and full D-06 / `77.44.7.D`; the full Editor scope and consolidated manual/physical-device acceptance remain open. Manual acceptance remains deferred until the complete Visual Editor scope is implemented, per `AGENTS.md`.
