# D-06 Editor media rights summary — 2026-12-16

## Scope

The shared Visual Editor media picker displays the asset-level license, rights holder, source URL, recorded consent state, and expiry date returned by the existing tenant-scoped media API. Values are rendered only as text. Each card states that the values are recorded metadata, not verification. The existing media selection callback still receives the asset and rights fields, and selecting a file remains available when metadata is present or incomplete. This does not change page content, Save, or separate Publish behavior.

## Verification

- `tests/browser/editor-media-picker-pagination.test.js`: 6/6 PASS, including Chromium at 390px and 1366px, text-only rendering of an HTML-shaped rights holder, accessible rights context, overflow bounds, and successful selection with the rights metadata intact.
- `tests/editor-public-asset-cache-bust.test.js`: 25/25 PASS.
- `npm run typecheck`: PASS.
- `python3 scripts/plan_contract.py`: PASS.
- `python3 scripts/audit-active-plan-point.py`: PASS; cursor remains `77.44 / WEB-011 → 77.44.7.D`, acceptance remains NOT CERTIFIED.
- `git diff --check`: PASS.

## Release status

Runtime CI, production preflight, deployment, Worker traffic, health, and live asset hashes are pending for the release commit. No production D1 or R2 writes are part of this change. RES-007 and D-06 remain OPEN / NOT CERTIFIED.
