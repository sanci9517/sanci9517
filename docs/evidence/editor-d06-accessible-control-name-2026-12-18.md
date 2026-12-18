# D-06 Editor control-name audit — 2026-12-18

## Scope

Added a focused Chromium regression for the existing EDT-037 keyboard and screen-reader contract. It inspects visible buttons, button roles, tabs, checkboxes, radios, comboboxes, inputs, selects and textareas in the initial Editor workspace, the open command palette, and the workspace appearance dialog. It checks for a usable accessible name from ARIA labeling, associated labels, title, visible text, or the native control value. Hidden controls are excluded. This is a narrow control-name smoke check, not an axe/WCAG audit or a screen-reader acceptance.

## Verification

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-action-help.test.js` — **8/8 PASS**.
- `python3 scripts/plan_contract.py` — **PASS**, 13 master files / 396 IDs; functional acceptance remains NOT CERTIFIED.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, active point `77.44 / WEB-011 → 77.44.7.D`; no cursor advancement.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 mappings; the generated source fingerprint was refreshed for the changed Editor test file.
- `git diff --check` — **PASS**.

This changes test and traceability data only. It changes no runtime source or Worker asset, D1/R2 state, or publish state. No Worker deployment is required.

## Exact source and hosted CI

- Commit: `e59badff75b0a670b2413258d3be8db6de9ed88f` on `v2/foundation`, pushed by normal fast-forward from `2eb83dd96dcb4ca9547b424f8972aea385a82e7f`.
- Exact-SHA GitHub runs: Editor Core Test `50363442629` **SUCCESS** (all 12 layout shards plus all Editor Core steps), F0 baseline `50363442469` **SUCCESS**, Twitch Integration Check `50363442607` **SUCCESS**, Canonical Creator Platform Plan `50363442459` **SUCCESS**, Active Point Audit `50363442598` **SUCCESS**.
- Production remained on the existing deployment `4a0080d8-9436-4d23-9c92-81e7cc610063`, Worker version `fc528b4a-13a8-4a26-a543-56bcb8a09491`, 100% traffic. `/api/health` returned HTTP 200. No deployment was triggered by this test/docs-only commit.
- GitHub Actions emitted a non-blocking notice that actions pinned to Node.js 20 are currently forced to Node.js 24 on the runner; all checks passed.
- Work measurement: `docs/evidence/dev-metrics/runs/2026-12-18/20261218183839-559b6aab.json` (822 measured seconds).

## Acceptance boundary

This regression increases partial automated coverage for `EDT-037`; it does not certify screen-reader operation, every Editor control state, the complete keyboard-only workflow, D-06, or the full Visual Editor. The active plan point remains OPEN / NOT CERTIFIED.
