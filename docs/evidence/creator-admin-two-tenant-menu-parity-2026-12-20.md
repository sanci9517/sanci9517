# Creator Admin two-tenant menu parity regression (2026-12-20)

## Change

Expanded the existing real Worker + D1 + R2 + Chromium `creator-workspace.test.mjs` flow. After the first Creator and a newly registered second Creator sign in with equivalent owner role, the test now compares every shared navigation label and route after normalizing only the Creator slug. The menu therefore cannot silently diverge between the first tenant and a newly provisioned tenant while each individual route list still appears valid.

This is a test-only change. It does not alter the shipped Admin, authorization, tenant resolution, data, or menu implementation.

## Checks

- `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='registration, isolation' tests/browser/creator-workspace.test.mjs` — **1/1 PASS**, 174.7 s. The real local Worker/D1/R2 flow includes both Creator accounts, signup, session isolation/revocation, rollback, and now normalized shared-menu parity.
- `node --check tests/browser/creator-workspace.test.mjs` — **PASS**.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, and `git diff --check` — **PASS**.
- The passing result is local integration evidence. No GitHub workflow was dispatched or claimed as passing for this test-only commit.

## Boundary

This proves parity of the shared navigation labels and href capabilities for these two equivalent-role Creator sessions in the fixture. It does not prove every module operation, physical-device acceptance, the original QA-18 W13-01 manual 409, historical v102 geometry, or full D-06/77.44.7.D acceptance. Runtime, production data, migration state, and Worker traffic are unchanged. Cost: 0 Ft.
