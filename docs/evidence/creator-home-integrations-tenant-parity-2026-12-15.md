# Creator Home integration status tenant parity

## Scope

The shared Admin Home now reads integration status in path-bound Creator workspaces through the authenticated `/creator/{slug}/integrations` route. The route derives its site from the authenticated Creator account, checks the active Creator session and registration membership, and returns only provider status/account metadata. Twitch projection is checked against the Creator site before it is returned. OAuth secrets and token material are not exposed. The existing Admin Home renders the same connection panel for Creator accounts and resolves status from that account's own site.

This is one Home status parity slice. It does not certify integrations management/OAuth callback parity, the full multi-tenant Admin, D-06, or Editor acceptance.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — passed; two registered Creator sites and browser Home verified, including the path-scoped integrations request and visible shared panel.
- `node --test tests/admin-home-contract.test.js tests/admin-shell-contract.test.js` — passed.
- `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test tests/browser/admin-shell.test.js tests/browser/admin-shell-experience.test.js` — passed; 16 browser tests.
- The Creator browser run initially exposed an unavailable Twitch connection schema in the fixture. The route now returns the other provider states and marks only Twitch unavailable; the rerun with the missing-schema assertion passed.
- Focused integration ownership, site projection and token secrecy tests — 28 passed.
- `npm run typecheck` — passed.
- `python3 scripts/build-feature-traceability.py --check` — passed.
- `python3 scripts/check-canonical-plan.py` — passed; active cursor remains `77.44 / WEB-011 → 77.44.7.D`, `OPEN / NOT CERTIFIED`.
- `npx wrangler d1 execute sanci9517-db --remote --command "SELECT name, applied_at FROM d1_migrations ORDER BY applied_at DESC LIMIT 10"` — SELECT-only preflight; 154 rows read, 0 written, database unchanged.
- A separate SELECT-only count found 1 active self-provisioned Creator tenant; `CREATOR_SIGNUP_LIMIT=2` remains unchanged, so one additional registration fits the current safeguard. No user/account data was read or written.
- `npx wrangler deploy --dry-run` — passed; no migration or data write.
- GitHub Actions for commit `14fa1aa7f98cdd4e73499d37b4355c681063a985`: F0, Canonical Plan, Active Point Audit, Production Worker source smoke and Twitch Integration Check passed. Editor Core is still running its later media/layout/schedule regressions.
- Cloudflare Worker version `3aac77f6-62bb-4e38-b8d5-a9d2c5488974` (version 4818) is deployed at 100%; `/api/health` returned HTTP 200. The internal `admin-home.html` backing file intentionally returns HTTP 410 at its public path; Production Worker source smoke passed its protected-path check.

## Remaining work

Creator accounts still do not have the full integration management module and its OAuth callback flow through the path-bound session. The broader Admin/module parity and separate two-account authenticated production acceptance remain open. No billing tier was introduced.
