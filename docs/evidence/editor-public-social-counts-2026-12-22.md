# Public creator counters — opt-in visitor presentation

This slice keeps the reusable native Editor blocks separate from the provider authorization and sampling boundary. A published Twitch `followers` or `subs` block may opt into its automatic visitor presentation. It reads only the existing page/node/device-bound public aggregate projection, never provider OAuth or a raw follower list. The legacy click-to-read presentation remains unchanged by default. Local expiry and periodic reads retain the existing five-minute hard limit; missing, revoked or expired data never becomes a synthetic zero. Editor canvas and safe preview do not query the provider.

## Release boundaries

- The existing per-site `admin` publication and separate automatic sampling consent remain mandatory. Only the requested aggregate may be enabled; no subscription or viewer identities are published by default.
- `TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY` remains default off until measured native resource headroom, current actor lifecycle and provider acceptance are verified. No paid plan, new service, database migration or schedule is introduced.
- Authorized manual provider collection was confirmed through the actual owner Admin's existing consent workflow. The new visitor presentation was exercised with deterministic fresh/zero/revoked samples locally; this is not evidence that production scheduler activation has occurred.
- The TikTok Display API requires approved `video.list` for recent videos and a distinct approved `user.info.stats` scope for follower counts. A missing grant must remain unavailable; the supported public profile embed/direct link is the permitted fallback.

## Verification

- 783 native Editor tests, 1,092 integration tests, 75 Chromium integration tests, focused counter and cache tests, typecheck, and dry-run packaging pass for the Twitch visitor presentation slice.
- Canonical feature traceability remains source-only, not a claim that provider or tenant acceptance is complete.

## YouTube — separate provider-backed aggregate

- A native `youtubefeed` block can select `displayMode: subscribers`. It reads only a bounded server projection, requiring the exact published page/node/device and visible ancestor chain; legacy Atom video feeds retain their existing contract.
- An active site's administrator who connected the exact YouTube OAuth account can explicitly opt in, and an admin can withdraw. The grant/account/connector and actor fences, safe token renewal, exact-record CAS, global 240-attempt/day limit, and 15-minute per-site cooldown prevent visitor-controlled provider access, cross-tenant publication and quota resets. The published count is the public rounded YouTube count; hidden/expired/revoked/unknown counts are unavailable. Only the aggregate is projected, not credentials or subscriber records.
- A dedicated default-off `YOUTUBE_PUBLIC_COUNTER_READY` binding is required. The feature adds no paid product or migration. The verified tenant-host admin UI is supported; workspace-only platform-host admin opt-in still needs its own route/UI wiring.
- Account D1 aggregate usage was read-only verified to have headroom against the published free-tier daily thresholds during the implementation. The existing minute scheduler already has CPU-tail samples above the documented Workers Free per-invocation budget; no measured new scheduler CPU or exact billed-row acceptance exists. Do not enable either scheduled provider flag until safe runtime headroom and the consent actor epoch lifecycle are established. User-facing drafts must not represent a non-operating automated feed as live.
