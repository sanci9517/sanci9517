# 2026-12-08 — Managed tenant chatbot timer editing and local search

Scope: additive tenant-admin controls for INT-011 on baseline `5a43b617`. No new provider operation, runtime capability, schema, entitlement, or cross-tenant selector is introduced. This is not a full INT-011 acceptance claim.

## Implementation

- Beginner interval timer editor updates only the selected timer’s message, whole-minute interval (1–10,080), and live policy in the **local** draft. It preserves the timer and rotation-item IDs, anchor, time zone, starts/ends, activity, category, quiet hours, rotation weight/mode, cooldown, priority, and other fields. Single-text rotations can be duplicated into a **disabled** timer with new timer/item IDs; existing advanced schedules, mixed rotations, referenced commands/actions, and unsupported templates remain in JSON rather than being approximated.
- Simple text is single-line, bounded, and excludes slash commands and arbitrary variables. The existing managed stream variables (`stream.game`, `stream.uptime`, `stream.uptime_human`) remain available when not offline-only. Category-scoped timers cannot be edited to offline-only. Server compilation remains authoritative.
- Command, FAQ and timer lists gain local case-insensitive NFC search, enabled/disabled filtering, visible counts and no-results feedback. Filtering neither changes ordering/dirty state nor performs a request, and is cleared together with private form projections on access loss/page suspension. Raw JSON edits invalidate the selected timer editor.
- Timer and FAQ forms link to the explicit draft save action; adding/editing/duplicating and saving do not activate or send. Existing shared managed command/timer activation controls gate activation on a saved revision.

## Verification

- `node --check public/assets/admin-tenant-chatbot.js`: PASS.
- `node --test --test-name-pattern='DOM contract' tests/browser/chatbot-managed-tenant-workspace.test.mjs`: PASS 1/1. This drives the actual tenant script against the real HTML IDs and the real `compileDraft` compiler on a same-origin API fixture. Two host contexts use deliberately colliding timer/item and flow IDs. Checks include exact advanced guard preservation, duplicate new IDs + disabled state, valid stream placeholder and invalid slash/viewer token cases, offline/category rejection, NFC and status filtering without requests or draft mutation, stale edit reset, successful revision-fenced compiler-backed save, other tenant unchanged, revision conflict, access revocation and BFCache scrubbing.
- `git diff --check`: PASS.
- Existing real Chromium 375px two-tenant test extended for editing, duplication, search/status count, isolated lists, local draft/activation gate, FAQ NFC search, and existing mobile overflow/revocation checks. Local browser attempt `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test tests/browser/chatbot-managed-tenant-workspace.test.mjs` failed at browser launch (wrapper references missing `/usr/lib/chromium/chromium`, exit 127); no local browser PASS is claimed. Hosted integration CI covers this file. No real Twitch message or production tenant workflow exercised.

Files: `public/admin-tenant-chatbot.html`, `public/assets/admin-tenant-chatbot.js`, `public/assets/admin-tenant-chatbot.css`, `tests/browser/chatbot-managed-tenant-workspace.test.mjs`.
