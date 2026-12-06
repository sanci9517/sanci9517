# Managed Twitch registration, configuration restore and interaction history

Date: 2026-12-06 (Europe/Budapest). Canonical INT-011 / 49.7.A / 77.44.7.D remain OPEN / NOT CERTIFIED. This bounded evidence does not close the overall Twitch or Visual Editor scope.

## Implementation

- Managed EventSub registration coordinator: explicitly gated by ENABLED, SCHEMA_READY, D1 credential source and REGISTRATION_READY, validated canonical configured HTTPS callback and independent root secret. Local status is read-only and redacted. Site-admin and exact same-origin action confirmation. Registration first checks candidate correlation schema and live channel/operator grant snapshots, reserves and durably submits a unique attempt, derives the attempt-specific webhook secret, and invokes the existing Helix create helper once. Conflicting, expired, concurrent or ambiguous attempts are blocked/frozen rather than retried. Reconcile checks the exact correlated provider ID and live generation fence after provider GET, not a create retry. Only a proven expired pre-dispatch reservation may be cancelled before a distinct explicit start. All statuses carry active:false.
- Gated signed EventSub callback: trusted current canonical site's stored attempt selects the HMAC key; challenge proof is committed before echo; early/late challenge and revocation proofs correlate exactly and conflicts deny readiness. No fallback to private secret once a managed binding occupies the site. Missing schema fails closed when configured; gated-off legacy private path remains unchanged. Managed notifications are not processed (intentional; live runtime dispatch is a separate open gate). No production flag or migration change.
- Channel registration panel: accessible local status refresh, explicit confirmation before registration and reconciliation, action disabled on ambiguous/unsafe states, link to Twitch permission management, exact distinction between verified subscription and active bot. Panel hidden when not configured. No automated POST.
- Chatbot configuration comparison: server-compiled saved and active snapshots; per-section counts, added/removed/changed IDs, modified field names, order changes and settings differences. Derived timer/flow revision metadata is not content. No full history claim. Restore requires site admin, explicit confirmation, expected draft and active revisions and exact active JSON fence, validates resulting draft, increments only draft revision. Active JSON/revision and pause state unchanged. Local unsaved work prevents restore, concurrent edits are preserved.
- Twitch polls/predictions history: opt-in read-only grants channel:read:polls and channel:read:predictions separate from management scopes; p5 permission state preserves p1-p4 decoders and does not widen existing presets. Owner-bound GET id filters (poll max 20, prediction max 25; strict bounds and validated response). History text filters, exact lookup, accessible result shares, editable quick presets and dates/IDs. Poll vote counts include points votes (avoid double-counting), points-per-vote max corrected; explicit archive of completed/terminated polls, and locked unresolved prediction prevents new prediction. Write operations retain manage-scope and confirmation gates; direct ACTIVE resolution remains deliberately unavailable until LOCKED.
- Official sources: https://dev.twitch.tv/docs/eventsub/reference/chat/ ; https://dev.twitch.tv/docs/api/reference/eventsub/ ; https://dev.twitch.tv/docs/eventsub/handling-webhook-events/ ; https://dev.twitch.tv/docs/api/reference/polls/ ; https://dev.twitch.tv/docs/api/reference/predictions/ .

## Verification

- `npm run test:integrations`: 443 server and 9 browser tests PASS.
- `npm run test:chatbot`: 254 server and 27 browser tests PASS.
- Total 733 PASS, no failures or skips.
- `npm run typecheck`: PASS.
- `npm run deploy:safe -- --dry-run`: PASS, including `test:web013:migration-gate`. No new migrations; 0054-0057 are still review-only.
- Read-only D1 preflight: one connected Twitch channel, no managed tables, both SELECT statements changed_db=false and rows_written=0.
- Metrics command `node tests/dev-metrics.mjs start --task=INT-011 --trigger=manual` cannot run in the available checkout without .git metadata (exit 128); no duration fabricated.

## Unverified/open

Actual operator consent, review and application of 0054-0057, secret lifecycle, controlled live subscription setup, managed notifications/identity/dispatch, runtime pause/revocation/recovery, multi-tenant live acceptance, authenticated production admin and provider action eligibility remain open. No real Twitch registration, message, poll, prediction, scope change or bot activation claimed. New managed registration feature flags remain disabled/unconfigured in production. No full version-history ledger added.

## Release evidence

- Runtime commit [37bc808a0fb485a5d196c7d4b844594f1ae7e178](https://github.com/sanci9517/sanci9517/commit/37bc808a0fb485a5d196c7d4b844594f1ae7e178), 34 exact changed Git blobs, normal expected-head fast-forward to `v2/foundation`.
- Cloudflare build `d77e3252-d80a-425e-adf8-60cb80055fef`: stopped/success, exact runtime SHA.
- Deployment `36ca4631-b174-484f-a2de-6399d55980c1`, Worker version `8325b248-67cd-4997-95bd-616bead8fe31`, 100% traffic since 2026-12-06T17:41:51.997305Z.
- Production `/api/health`: HTTP 200. Exact versioned asset hashes equal tested local files:
  - `admin-chatbot.css?v=11`: `aa79e16cf2605cf9a2b7d7b98fd16a8fa31e0b12657b4fb3e762b133af3229a4`
  - `admin-chatbot.js?v=13`: `877a5ea2874d586f232b4e7c8eed4f4cf81104551120b56e4e209da4195bbfa1`
  - `admin-managed-bot-registration.js?v=1`: `baa4ceaf75b485a3e696bf5b073caa6c69b0403277c33c284e4601ed25cbe525`
  - `admin-integrations.js?v=20261206-stream-control-10`: `5f46b1b60e1e4989055a4f4ec3d277a7fb509008ece9f77c29f20880ce1ef680`
- D1 postflight: same single connected Twitch channel, no managed tables, both queries unchanged DB and zero writes.
- Exact-SHA GitHub CI snapshot:
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47680612661): IN_PROGRESS (not a PASS)
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/47680612717): SUCCESS
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/47680612658): SUCCESS
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47680612634): SUCCESS
- Cost: 0 Ft newly authorized, existing standard public GitHub CI and Worker build. No actual Twitch writes, D1 migrations or production secret/config changes.
