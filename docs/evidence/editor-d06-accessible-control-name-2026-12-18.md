# D-06 Editor control-name audit — 2026-12-18

## Scope

Added a focused Chromium regression for the existing EDT-037 keyboard and screen-reader contract. It inspects visible buttons, button roles, tabs, checkboxes, radios, comboboxes, inputs, selects and textareas in the initial Editor workspace, the open command palette, and the workspace appearance dialog. It checks for a usable accessible name from ARIA labeling, associated labels, title, visible text, or the native control value. Hidden controls are excluded. This is a narrow control-name smoke check, not an axe/WCAG audit or a screen-reader acceptance.

## Verification

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-action-help.test.js` — **8/8 PASS**.
- `python3 scripts/plan_contract.py` — **PASS**, 13 master files / 396 IDs; functional acceptance remains NOT CERTIFIED.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, active point `77.44 / WEB-011 → 77.44.7.D`; no cursor advancement.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 mappings; the generated source fingerprint was refreshed for the changed Editor test file.
- `git diff --check` — **PASS**.

This changes test and traceability data only. It changes no runtime source or Worker asset, D1/R2 state, or publish state. No Worker deployment is required. Hosted CI for the resulting commit must be verified before reporting it. The exact commit and hosted result should be added below after commit/CI verification.

## Acceptance boundary

This regression increases partial automated coverage for `EDT-037`; it does not certify screen-reader operation, every Editor control state, the complete keyboard-only workflow, D-06, or the full Visual Editor. The active plan point remains OPEN / NOT CERTIFIED.
