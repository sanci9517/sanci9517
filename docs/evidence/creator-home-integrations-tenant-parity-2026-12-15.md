# Creator Home integration status tenant parity

## Scope

The shared Admin Home now reads integration status in path-bound Creator workspaces through the authenticated `/creator/{slug}/integrations` route. The route derives its site from the authenticated Creator account, checks the active Creator session and registration membership, and returns only provider status/account metadata. Twitch projection is checked against the Creator site before it is returned. OAuth secrets and token material are not exposed. The existing Admin Home renders the same connection panel for Creator accounts and resolves status from that account's own site.

This is one Home status parity slice. It does not certify integrations management/OAuth callback parity, the full multi-tenant Admin, D-06, or Editor acceptance.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` — passed; two registered Creator sites and browser Home verified, including the path-scoped integrations request and visible shared panel.
- `node --test tests/admin-home-contract.test.js tests/admin-shell-contract.test.js` — passed.
- Focused integration ownership, site projection and token secrecy tests — 28 passed.
- `npm run typecheck` — passed.
- `python3 scripts/build-feature-traceability.py --check` — passed.
- `python3 scripts/check-canonical-plan.py` — passed; active cursor remains `77.44 / WEB-011 → 77.44.7.D`, `OPEN / NOT CERTIFIED`.

## Remaining work

Creator accounts still do not have the full integration management module and its OAuth callback flow through the path-bound session. The broader Admin/module parity and separate two-account authenticated production acceptance remain open. No billing tier was introduced.
