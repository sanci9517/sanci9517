# INT-011 — Twitch chatbot UX follow-up, 2026-12-06

Status: OPEN / PARTIAL LOCAL / NOT CERTIFIED. Base 1dac4ae25ef6cfb2c650f8822a7092319e7124c1. This is audit evidence for the existing canonical plan, not a second roadmap. No runtime release in this block.

## Research and verified gaps
- Nightbot: https://docs.nightbot.tv/control-panel/commands ; https://docs.nightbot.tv/control-panel/regulars ; https://docs.nightbot.tv/control-panel/timers — simple command fields, regular-specific permissions, timer gating.
- StreamElements: https://docs.streamelements.com/chatbot/getting-started ; https://docs.streamelements.com/chatbot/timers ; https://docs.streamelements.com/chatbot/modules — advanced conditions, timers by chat activity and optional community modules.
- Streamer.bot: https://docs.streamer.bot/guide/core/actions ; https://docs.streamer.bot/guide/core/variables — composable actions and action history.
- Firebot: https://docs.firebot.app/v5/core/commands ; https://docs.firebot.app/v5/core/effects ; https://github.com/crowbartools/Firebot/blob/master/src/server/websocket-events-handler.ts — custom roles, quotes, counters, effect queue and component events. GPLv3 desktop implementation is not imported; architecture and distribution constraints differ.
- Anecdotal user reports (not prevalence): https://www.reddit.com/r/Twitch/comments/173ejaj ; https://www.reddit.com/r/Twitch/comments/mehjnd ; https://www.reddit.com/r/Twitch/comments/1fwllri — duplicate responses, missing messages and missed alerts. Acceptance must require deduplication, accurate delivery state, and actionable diagnosis; never retry uncertain writes.

Existing canonical backlog already covers these research observations. Next acceptance improvements: command inventory filters, safe variable selection, minute-based timer editing, revision diff/rollback, verified regulars/RBAC, shared action queue with idempotent audit, quotes/counters, media approval and overlay theme. Keep draft-only changes separate from activation. Do not equate Twitch chat activity with watch time. Do not add general script execution or arbitrary HTTP requests.

## Local implementation
- public/admin-chatbot.js/css/html: command response variable picker, metadata-backed search/filter by draft enabled and live condition, result counts, clear filters, interval minutes control and common presets, stale-card guard.
- tests/chatbot-command-editor-ux.test.mjs: 3/3 PASS (combined filters, selection replacement and capacity, bounded minute conversion).
- tests/browser/admin-chatbot.test.js: added browser coverage; NOT RUN successfully, executable /usr/lib/chromium/chromium absent (launcher fails before assertions).
- node --check public/admin-chatbot.js and node --check tests/browser/admin-chatbot.test.js: PASS.
- Runtime changes are not pushed; full browser/CI, dry-run, D1 preflight, deployment, health and asset hashes not verified. No remote data writes, new dependency or paid service. No measured dev-metrics duration: no complete git checkout.

The canonical master plan is preserved unchanged. Next: recover full checkout/browser and release validation, confirm exact branch head before integrating local changes, then continue INT-011.