# D-06 Editor asset caption prefill — 2026-12-16

## Scope

When an existing Media Library asset is selected for a shared Editor image, gallery, or carousel row, its bounded caption metadata now fills the authored caption only when that field is blank. The same applies to the legacy image Inspector. Existing authored captions are preserved. Existing alt-text behavior, decorative-image handling, mutually exclusive source fields, draft Save, and separate Publish are unchanged.

No schema, API, D1, or R2 change is included. This reuses the authenticated tenant-scoped Media Library response. No third-party dependency or paid service was added.

## Local verification

- `tests/browser/editor-media-source-switch.test.js`: 6/6 PASS, including 390px shared image/gallery/carousel selection, blank-field prefill, authored-content preservation, Save/reload, and separate Publish/public parity.
- `tests/browser/editor-legacy-media-parity.test.js`: 4/4 PASS, including preservation of an existing legacy caption and prefill of a blank legacy image caption.
- `tests/editor-public-asset-cache-bust.test.js`: 19/19 PASS; shared and legacy Inspector imports use the new release identity.
- `npm run test:editor`: 730/730 PASS.
- `npm run typecheck`: PASS.
- `python3 tests/plan-contract.test.py`, `python3 scripts/plan_contract.py`, and `python3 scripts/audit-active-plan-point.py`: PASS; cursor remains `77.44 / WEB-011 → 77.44.7.D`; functional acceptance remains NOT CERTIFIED.
- `git diff --check`: PASS.

## Release and acceptance

The change has no production database or object-storage writes. The required read-only production D1 preflight, Wrangler dry-run, exact-SHA GitHub CI, Worker rollout, production health/source-hash checks, and final run metrics will be recorded here after completion.

D-06 and RES-007 remain OPEN / NOT CERTIFIED. This slice does not certify full Visual Editor acceptance.
