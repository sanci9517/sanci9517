# EDT-043–044 — current-source Rich Text and workspace preference regression refresh

## Result

The current deployed Editor source (`3fcd572650953ab7ec5a815578b172b987fe7237`) passed the focused Rich Text, structured table, and per-user Editor preference regressions. Earlier second-Creator Chromium lifecycle evidence remains in the per-ID records referenced below. This refresh adds no runtime changes, migrations, production account writes, or dependencies.

## Checks

- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/core.test.js public/editor-v2/tests/richtext-tables.test.js` — **125/125 PASS**; Page Model Rich Text schema/commands, safe text paste, bounded table editing, selection/history behavior and malformed-content rejection.
- `npm run test:editor:preferences` — **31/31 PASS**; per-user/site separation, revision conflicts, identity/revocation fences, bounded preferences and template favorites/recents.
- Existing second-Creator Chromium and public-renderer lifecycle evidence: `editor-d06-richtext-tenant-lifecycle-2026-12-17.md` and `editor-d06-preferences-tenant-lifecycle-2026-12-17.md`.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, `python3 -m json.tool docs/evidence/feature-acceptance.json`, and `git diff --check` — **PASS**.

## Production and acceptance boundary

Cloudflare reports production deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, Worker version `57df6362-8a11-49b4-944b-16e26a37f4ca`, at 100% traffic. `/api/health` returned HTTP 200. No deployment was performed because runtime source did not change.

EDT-043 and EDT-044 remain **PARTIAL**. The second-tenant integration evidence covers save/reload/publish, hostile Rich Text paste, user-scoped preferences and Page Model independence. Complete migration, account-deletion lifecycle, and consolidated physical-device/keyboard acceptance remain open. The parent D-06, `77.44.7.D`, and Visual Editor remain **OPEN / NOT CERTIFIED**.

No new cost-bearing service or paid work was introduced.
