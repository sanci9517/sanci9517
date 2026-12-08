# INT-011 — Managed viewer reward policy opt-in (2026-12-08)

Baseline: `bd48031a`. This source-only tranche adds no tenant opt-in, no runtime activation, and no provider send.

- Status projection reuses `managedViewerRewardsReady` (exact claims table, eligibility view and triggers), command runtime readiness and tenant policy, then binds the stored managed activation query to the authorized site's ID. It decodes the canonical activation config, verifies site/channel/bot/revision and returns only readiness, activation version, draft revision, pause and policy booleans. Missing schema, malformed release and unreadable storage stay unavailable/unknown; the route retains its final exact session/membership fence.
- Tenant opt-in is a local draft toggle with explicit confirmation; enabling requires schema readiness, an enabled valid loyalty policy, and no fixed trigger/alias or reserved managed builtin ID collision. Disabling a prior opt-in remains possible after the capability gate closes. The UI distinguishes local draft, saved draft and stored release; separate save and existing confirmed activation are unchanged. On release change, auth failure and page cache/switch, stored evidence is cleared. Actual live operation is not inferred from a stored snapshot.
- First site's existing loyalty checkbox now consumes the same managed readiness projection, separates saved and stored managed policy, uses explicit managed-mode confirmation and explains manual reward fulfillment. Legacy private semantics remain distinct. The managed policy is opt-in; virtual SANCI points are not Twitch Channel Points.
- Reward catalogue/resolution tooling remains unchanged. Redemption reserves/debits virtual points; fulfillment is manual and separately confirmed, with no automatic Twitch reward fulfillment.

Local verification:

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-tenant-workspace.test.mjs`: **9/9 PASS**. Includes two isolated site sessions with colliding command IDs, different stored policy/revision/pause, missing probe object, exact ready schema probe fixture, gate off, malformed release and role revocation during projection. Full real 0070 migration and guard behavior remain covered by managed loyalty runtime tests.
- `node --test --test-name-pattern='DOM contract' tests/browser/chatbot-managed-tenant-workspace.test.mjs tests/browser/chatbot-managed-tenant-moderation-ui.test.mjs tests/browser/chatbot-managed-tenant-automation-ui.test.mjs tests/browser/chatbot-managed-tenant-viewer-rewards-ui.test.mjs`: **4/4 PASS**. New case covers real draft compiler save, distinct tenants with colliding IDs, false readiness, reserved aliases/IDs, configured prefix, cancelled consent, unchanged stored release and account-switch/revocation. No activation request.
- `npm run typecheck`, JS syntax checks, `git diff --check`: **PASS**.
- Native Playwright 375px layout scenario authored in `tests/browser/chatbot-managed-tenant-viewer-rewards-ui.test.mjs`; local Chromium executable unavailable in this environment, so hosted Chromium CI is the required native browser proof. First-site changes preserve prior browser scenarios for private loyalty; native suite execution is not claimed locally.

No production data, provider credentials, deployment or feature flags were modified in this agent tranche.
