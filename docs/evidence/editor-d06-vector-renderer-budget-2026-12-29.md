# EDT-042 — Lottie/Rive renderer budget boundary (2026-12-29)

## Scope and result

This test-only slice checks the existing bounded-renderer contract in the real browser runtime. Lottie admits its fourth host and sets the fifth host's play control hidden with a polite `role=status` message. Rive admits its second host and applies the same fail-closed behavior to the third. A programmatic click on either hidden overflow control causes no private media request; explicit activation of the last in-budget control fetches only that tenant-scoped asset and reaches `ready`.

This evidence does not certify the full EDT-042 error/recovery matrix, the Editor, D-06, or `77.44.7.D`. Save and Publish are untouched. No runtime source changed, no Worker build/deployment or production D1/R2 operation was performed, and no owner/manual acceptance is claimed.

## Browser and local checks

- `node --test tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs` — Chromium 4/4 PASS (two existing renderer tests and two budget-boundary regressions).
- `MOTION_TEST_BROWSER=firefox node --test --test-concurrency=1 tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs` — Firefox 4/4 PASS.
- `npm run test:editor` — 871/871 PASS. This package command does not include these two standalone browser test files; their separate 4/4 browser runs are listed above.
- `npm run typecheck` — PASS.
- `python3 scripts/check-canonical-plan.py` — PASS, 13 normative parts / 396 mappings; functional acceptance remains NOT CERTIFIED.
- `python3 tests/plan-contract.test.py` — 22/22 PASS.
- `python3 scripts/build-feature-traceability.py --check` — PASS, 396 mappings.
- `python3 scripts/audit-active-plan-point.py` — PASS, cursor `77.44 / WEB-011 → 77.44.7.D`, acceptance `NOT_CERTIFIED`.
- `git diff --check` — PASS.

## Source and release boundary

Only `tests/browser/lottie-vector-runtime.test.js` and `tests/browser/rive-vector-runtime.test.mjs` changed in this slice. Their SHA-256 values before the evidence-only commit are respectively `ecf92a89481c0d280e4220f6a01609f82fe5c655b4c9a70a851d313d891a2466` and `399a6393f1a8bd80497dbe3be806e216141aa48ef9891a920e0521a32a5b8286`. Runtime source is unchanged; production health, deployment, and asset hashes were not re-run because there is no runtime delta.

## Remaining acceptance

The live Editor/public Save → reload → separate Publish path, the complete EDT-042 cases, and owner-reported physical/two-tenant acceptance remain open. No manual result is inferred from these local browser tests.
