# INT-011 — Twitch + SANCI Chatbot Stream Control

2026-12-06. Canonical item remains OPEN. This evidence is not a second plan, production API acceptance or user approval.

## Implemented and verified source
- Twitch workspace: original SANCI black/gray/red styling, responsive rail/tablist, indexed tool search, deep links, recorded scope count and cross-workspace links, capability limitations and direct provider controls retained. Chatbot workspace: common visual language, 9 functional groups with keyboard/history navigation; persistent draft save/reload; local tool and command filtering; command availability, aliases, cooldown, virtual points, roles, reply mode and disabled duplicate; structured timer rotation, interval/weekly/once, timezone and UTC boundaries, quiet hours, activity gates and priority. A draft is not activation.
- Timer references: exact enabled compiled command IDs, static unrestricted text, matching availability, no per-user cooldown/points/roles/actions, shared atomic native command global cooldown and revision fences. Unsupported actions and unknown game identity fail closed.
- Native Twitch Channel Points redemption EventSub: eighth bot provider event; manual explicit subscription and recorded read/manage scope; optional exact reward reference; cost and reward ID only; deterministic occurrence + delivery dedup; signed binding and publication fences; independent cancel/disable triggers. Separate additive 0051 migration, no native redemption creation/refunds or raw viewer input/name/ID stored in redemption detail.
- Community built-ins: !kor, !kilep, !sor, !nyeremeny, !visszavon. Verified binding and role policy, own queue/status only; bounded common outbox and no duplicate send; community commands take precedence when enabled. OBS authenticated aggregate occupancy/giveaway state only, sampled at durable allowance slots and expiring in browser.
- Two new official Helix fixed GET tools: released Extension metadata and live channels that use an Extension; strict ID, bounded pagination, no private config/secret; existing owner access only, no added scope.
- None of the features was live-activated by this development run.

## Reference and scope audit
- Twitch Helix API reference: https://dev.twitch.tv/docs/api/reference/
- Twitch EventSub reference (native reward add): https://dev.twitch.tv/docs/eventsub/reference/channel-points/#channel-points-custom-reward-redemption-add
- Extension API: https://dev.twitch.tv/docs/api/reference/extensions
- Nightbot timers: https://docs.nightbot.tv/control-panel/timers
- StreamElements dashboard: https://docs.streamelements.com/
- Streamer.bot actions: https://docs.streamer.bot/
Original SANCI styling and existing application components, not a copy of competitor UI. Free existing architecture; no new dependencies.
Source inventory: 124 of 147 Helix operations have narrowly scoped admin route usage, not complete inputs or live provider acceptance; 23 not exposed: Analytics 2 (extension/game developer ownership), Bits 1 (extension transactions app ownership), Conduits 6 (app-wide transport, not tenant webhook), Entitlements 2 (game-owner organization app), Extensions 10 (extension-owned app credential/EBS JWT/private config/secret), Moderation 1 (held AutoMod disposition needs site-bound verified hold/update inbox), Streams 1 (stream key sensitive). Exact eligibility varies by account. EventSub 8 bot flow triggers; additional native channel lifecycle and chat event separately handled. No claim of 83 supported event variants. 
Remaining capability restrictions: provider OAuth/role/affiliate eligibility and actual live acceptance, unsupported arbitrary flow actions, timer game ID unverified, native webhook only (not app-wide Conduits/WebSocket), restricted developer-owned operations, held AutoMod inbox. Explicitly protect stream key and private credentials. Continue canonical order; no owner credentials or costly services requested here.
