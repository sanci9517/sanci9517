# YouTube Studio management: 2026-12-10 candidate

Status: PARTIAL, NOT PRODUCTION ACCEPTED. Existing readonly OAuth stays supported. No production YouTube resource was mutated.

## Provider contract
- Google Data API v3: https://developers.google.com/youtube/data/reference/rest/v3/videos/update and https://developers.google.com/youtube/data/reference/rest/v3/channels/update.
- Implemented provider adapter: src/core/youtube-studio.mjs (read own channel; list own uploads with pagination; read owned video; update supported video snippet fields; update supported channel branding metadata).
- Updates pre-read the same resource and retain writable fields that would otherwise be erased by partial update semantics. Explicit confirmation and ETag are required, with an If-Match header where upstream honors it. ETag checking is not a provider-side atomicity guarantee.
- The adapter does not implement deletion. It rejects foreign videos/channel identities, unknown fields, missing write scope, stale state, audit failure and access loss; ambiguous provider writes are not retried.
- Explicit OAuth upgrade source: GET /api/integrations/youtube/connect?management=1 requests youtube.readonly and youtube.force-ssl. Normal connect stays readonly. An actual grant is required, not assumed.
- Gated route candidate: GET /api/integrations/youtube/studio?kind=channel|videos|video (cursor/id only where appropriate); POST /api/integrations/youtube/studio (kind, expectedChannelId, expectedEtag, confirmed, patch, videoId for video only).
- Route uses server-resolved site, exact admin session and current connection epoch, verifies encrypted token against current credential, writes bounded audit intent, rejects cross-origin writes. Both YOUTUBE_STUDIO_READY and YOUTUBE_STUDIO_WRITE_READY are deliberately not activated by this work. Existing secondary tenant ingress restrictions remain intact pending two-tenant route validation.

## Evidence
The committed adapter source was fetched and exercised against an injected mock provider in an isolated JavaScript runtime. All 12 adapter contract cases passed: ownership, list filtering/pagination, metadata preservation, branding preservation, scope, confirmation, stale state, wrong channel, unsupported fields, audit failure, access loss, ambiguous upstream failure/no retry. Native Node command for committed cases:
`node --test tests/youtube-studio.test.mjs`.
The native Node runner, full TypeScript check, Worker route/tenant tests, browser UI, Google consent, deployment, and actual Google writes have not been verified by this run.

## Remaining release checklist
- [ ] Dedicated YouTube management admin UI, explicit edit-mode consent link and clear permission states; keep integrations screen for connection only.
- [ ] Native test runner + typecheck and full route/session/CSRF/tenant/audit/refresh race tests, including two distinct tenant channels; exact secondary tenant admission with separate readiness gate.
- [ ] Deploy read candidate, verify actual channel and owned videos through authenticated route.
- [ ] Add official Google write consent and verify actual granted scopes; test reversible metadata update on an explicitly selected test asset, verify and restore.
- [ ] Video thumbnails, publishing/privacy/status, upload/resumable flow, localizations, captions, playlist management, comments/moderation, live management, channel banner, channel sections, trailer management UI, watermarks, analytics and quota controls.
- [ ] Batch editing with per-resource preview, bounded quota, audit, explicit approval and partial failure handling; no silent automatic retries of uncertain mutations.
- [ ] Studio-only controls (channel name, handle, profile picture, links and non-API layout controls): documented official Studio links, not fictitious API writes. Video content editing/replace requires external editing and where applicable new upload.
- [ ] Google OAuth verification, privacy policy, tenant-specific consent and data lifecycle/revocation requirements before public rollout.

No credentials or real channel metadata are included in this evidence.
