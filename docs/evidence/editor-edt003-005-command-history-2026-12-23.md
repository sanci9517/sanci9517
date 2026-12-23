# EDT-003–005 — command, transaction and history core slice (2026-12-23)

## Result

The canonical Page Model command/history core has a focused negative and positive regression for deterministic mutation, atomic batch rollback, selection and persistence state, and bounded undo/redo history. This does not certify every Editor UI write handler or every composite workflow.

## Verification

- \`node --test public/editor-v2/tests/command-history-regression.test.js\`: **15/15 PASS**.
- Covered cases include malformed/inherited actions and unsafe patches; failed partial mutations; nested/invalid transactions; atomic rollback and non-atomic prefix behavior; oversized batch rejection before mutation; history/redo preservation; coalesced edits; save checkpoints; strict recovery; valid hierarchy limits and exact undo/redo round-trip.
- No source file, Page Model data, production Worker, D1 or R2 resource was changed in this slice. No release or production readback was needed because runtime behavior is unchanged.
- The test ran against branch HEAD \`1a9c0e4e294b0b3194d56cd538c0d2a0781daa93\`. \`public/editor-v2/core/commands.js\` SHA-256: \`c09c6fc43b72cb8ca7873e6c7b2429026af23890c91c9519887be1cdd82632fa\`.

## Acceptance boundary

EDT-003, EDT-004 and EDT-005 are recorded as **PARTIAL**. The command core has focused regression coverage, while full UI-handler-to-command coverage, toolbar/keyboard parity, all composite workflows and end-to-end Save/reload acceptance remain open. No D-06, 77.44.7.D or full Visual Editor acceptance is claimed. Owner-controlled combined manual/device acceptance stays deferred until requested.
