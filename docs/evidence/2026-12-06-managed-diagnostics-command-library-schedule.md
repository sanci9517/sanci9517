# Managed command diagnostics, command library, timer spacing and Twitch schedule

Date: 2026-12-06 (Europe/Budapest). Canonical INT-011 / 49.7.A / 77.44.7.D remain OPEN / NOT CERTIFIED. This bounded evidence does not close overall Twitch integration or Visual Editor scope.

## Implementation and bounded acceptance

- Site-admin-only canonical GET managed command diagnostics on /api/admin/chatbot/managed-command-diagnostics. Strict HTTPS path, no query, no cache, no mutation or provider call. The schema readiness gate prevents legacy-table queries; a disabled runtime may still expose retained diagnostics. Two read-only queries per explicit lookup: local activation metadata and aggregated timestamps/statuses. Indexed site/time scan LIMIT 4001; materialized sample and top 20 revision aggregates prioritizing current revision. Counts 24h/48h, expired reservations and ambiguous sends separately, 10/minute and 500/day reservation quota, 2000 daily receipts. Future timestamps excluded from historical stats but included in quota as runtime does; incomplete samples withhold precise remaining, old backlog or incompleteness can make rate limit presence unknown, omitted revisions explicit. No raw IDs, text, secrets, or per-viewer rows. Diagnostic window isn't guaranteed full delivery history.
- Canonical Chatbot Studio Diagnostics tab with direct overview link, manually fetched redacted summary, 24h/48h window toggle without new request, quota and revision cards, stale results cleared on request/failure, clear partial and disabled gate status. No auto polling. Reads remain separate from private bot diagnostics.
- Expanded managed text command allowlist shared by activation, snapshot decoding and admission. Reuses existing local command context for channel.name (fresh site-owned validated login), site.url (verified HTTPS site domain and deployed binding), schedule.next (same-site Twitch schedule, Budapest wall clock). No Helix stream reads before ACK; missing/stale context rejects before reservation, drift during dispatch stops before send. Live-only/offline, stream game/uptime, private command.count and points remain unsupported by managed runtime; no borrowing private ledger or fake data.
- Searchable command library: combination of group/tag/enabled/text facets, validated editable tags, group and tag chips, visible-only checkbox/tri-state selection, hidden selections cleared; confirmed bulk enable/disable changes only draft, no automatic save or activation, preserves unrelated fields. Keyboard and mobile coverage, supported simulation sample arguments/role/live state, invalid raw draft guard.
- Private timer safety: fixed 30s minimum between timer provider dispatch initiations using 50s durable reservation spacing (20s worker dispatch deadline) checked atomically across timer IDs and command references, all outcomes including uncertainty. Recent reserved outbox blocks through existing 120s abandonment window. New shared-timer-spacing skip reason displayed in Hungarian; timer-specific and command cooldown precedence. Timer collisions skip rather than queue/retry, existing priority and rotation respected; repeated colliding higher-priority occurrence may dominate. Not a guarantee of Twitch message arrival timing; not a managed bot timer implementation. Existing schema/indexes used.
- Native Twitch schedule: owner-authorized GET start_time, first (1..25), repeated bounded exact IDs (max100), no mixed ID/cursor, response validation including matching broadcaster ID if present (missing tolerated for compatibility), exact ID/pagination checks. Handles documented nullable segment end_time and vacation without timezone. UI dates grouped, start-date and duration presets, exact ID lookup, vacation state/presets, changed-fields-only edit and timezone/seconds guard; explicit recurring-series confirmation with fresh targeted provider GET, no implicit repeat on unconfirmed mutation. Existing grant and same-origin action confirmation unchanged. One-off eligibility remains provider-dependent.
- Official schedule reference reviewed: https://dev.twitch.tv/docs/api/reference/schedule ; https://dev.twitch.tv/docs/api/schedule/ . Reused project-owned bounded context/reservation/Helix helpers and UI components, no new dependency or paid SDK; canonical competitive reference audit already under INT-011.

## Verification

- `npm run test:integrations`: 476 server and 11 browser tests PASS.
- `npm run test:chatbot`: 257 server and 33 browser tests PASS. Initial run without CHROMIUM_EXECUTABLE_PATH could not launch 12 pre-existing browser tests; exact final rerun with both CHROMIUM_PATH and CHROMIUM_EXECUTABLE_PATH set to verified local Chromium passed all 33.
- Total 777 PASS, zero failed/skipped on final test runs.
- `npm run typecheck`: PASS.
- `npm run deploy:safe -- --dry-run`: PASS, including migration safety gate. No migrations added or applied; 0054-0058 remain review-only.
- Fresh read-only D1 preflight: one connected Twitch channel, no managed tables; SELECTs changed_db=false and rows_written=0.
- Metrics command `node tests/dev-metrics.mjs start --task=INT-011 --trigger=manual` unable to execute in exact-source checkout without .git metadata (exit128); no duration fabricated.

## Unverified/open

Operator account consent, reviewed additive production schema application, flags/secrets setup, controlled real Twitch subscription/send test, managed timer/flow/loyalty/moderation adapters, cross-provider binding and multi-tenant live acceptance remain open. No live Twitch actions, new permissions, real bot sends, authenticated production admin verification, or full feature parity claimed. No user-owned separate bot required by intended central mode; actual platform-wide operator setup remains necessary. The current Worker is still configured with managed gates off. No billing invoice-level confirmation; no new paid service or authorized spend.

## Release evidence

- Runtime commit [672bdb8ef95fa8b71a4705cfca484437a92bbb70](https://github.com/sanci9517/sanci9517/commit/672bdb8ef95fa8b71a4705cfca484437a92bbb70), 25 exact changed Git blobs, normal expected-head fast-forward to `v2/foundation`.
- Cloudflare build `987e5d42-798d-458d-8811-e482952965e1`: stopped/success, exact runtime SHA.
- Deployment `8942cb19-6b96-4cbe-982b-03773e0281ee`, Worker version `78b9f5c5-f22d-4968-85b1-a5503f618bfd`, 100% traffic since 2026-12-06T18:12:50.814769Z.
- Production `/api/health`: HTTP 200. Anonymous `/api/admin/chatbot/managed-command-diagnostics`: HTTP 401. Protected HTML/authenticated live UI not fetched as admin. Exact versioned public CSS/JS hashes equal tested local files:
  - `admin-chatbot.css?v=13`: `07573f8336d28de393cd3aee53bde80c37361d55bafdbeea449c185b3fb24964`
  - `admin-chatbot.js?v=15`: `25008ef347c076411d416164b1527000ea8f3f3bc41a3c50a71798c3ae799fb0`
  - `admin-managed-bot-registration.js?v=3`: `af086b95df1a0e2a5799e822466ed095384fc00dfe00b199bab99135fdd303a4`
  - `admin-integrations.js?v=20261206-stream-control-12`: `043965257c32810005310b7e1620955514d6e470e08fd677c247f0562d68d7b4`
- D1 postflight: same single connected Twitch channel, no managed tables, both queries unchanged DB and zero writes.
- Exact-SHA GitHub CI snapshot:
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/47683756824): SUCCESS
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47683756735): IN_PROGRESS (not a PASS)
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/47683756786): SUCCESS
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47683756775): SUCCESS
- Cost: 0 Ft newly authorized, existing standard public GitHub CI and Worker build. No actual Twitch writes, D1 migrations or production secret/config changes.
