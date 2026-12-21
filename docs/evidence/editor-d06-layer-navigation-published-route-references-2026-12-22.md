# Editor layer references in draft and published tenant navigation — 2026-12-22

## Delivered slice

The Visual Editor's read-only layer-reference dialog now checks both saved and published snapshots for the current tenant's header and footer navigation. Matching external HTTPS links are reported only for a trusted origin and an exact current page slug and layer anchor. Rows identify the navigation placement and snapshot state; their source IDs are disambiguated across draft and published trees. Query values remain absent from displayed URLs. The dialog does not save, publish, or mutate navigation. A missing published snapshot, malformed tree, unsupported version, or unavailable tenant page/navigation read suppresses the whole result rather than showing an incomplete list.

The Creator workspace continues to use its existing tenant-scoped GET route. No schema, migration, provider, secret, R2, or billing configuration changed.

## Local verification

- Visual Editor Core — 114/114 PASS, including published-state labeling, source identity, invalid-version rejection, HTTPS/origin matching and query redaction.
- `tests/browser/editor-layer-tree-persistence.test.js` — 23/23 PASS, covering draft and published header/footer rows, missing published state fail-closed, two-Creator isolation, and no Save/Publish writes.
- `tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS with the new transitive cache identity.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `node --check public/editor-v2/app.js`, and `git diff --check` — PASS.
- `tests/plan-contract.test.py` — 22/22 PASS. `scripts/plan_contract.py`, `scripts/build-feature-traceability.py --check`, `scripts/audit-active-plan-point.py`, and `scripts/check-canonical-plan.py` — PASS; 396 IDs and the current `77.44 / WEB-011 → 77.44.7.D` cursor remain intact and open.
- Worker dry-run, production preflight, CI, and release — pending final verification.

## Acceptance boundary

This is an automated code and browser-test slice. It does not claim a signed-in Tina live-browser check. The live check remains open for verifying the actual tenant's displayed draft/published header and footer references and redacted query data; do not publish temporary menu edits as part of this check. D-06 and full Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.
