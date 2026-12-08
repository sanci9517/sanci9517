# 2026-12-08 — Managed tenant command policy editor and timer variable controls

Baseline `32642f19`. Scope: additive tenant-admin INT-011 draft editor and safe picker for the managed timer context variables implemented in the same development block. This evidence does not certify full INT-011, production provider consent or real multi-tenant live delivery.

## Implementation

- Tenant text-command form supports aliases (bounded, case-insensitive ASCII uniqueness against every command including disabled ones), always/live/offline policy, chat or threaded reply, independent 0–86,400-second cooldowns, any/all/excluded role predicates. The channel-owner role exception is explicit and off by default; it alters only the individual chat command's existing role predicate, never tenant identity, authorization, cooldown or platform permission.
- Uses the existing compiler shape. The local editor preserves IDs, category/tags, locale, enabled state and other untouched fields; an edit snapshot and unchanged prefix are required. Action-only, action-backed, points-cost, unsupported or malformed text commands are not approximated by the beginner editor. A disabled duplicate receives a new ID, a unique bounded name and no aliases. It preserves the approved text policy and metadata without a provider write.
- Variable picker permits known command template tokens only; local syntax/length/placeholder/role/cooldown validation rejects conflicting inputs. Dynamic values are resolved only by the separately activated server runtime; picker notes identify stream freshness, managed point requirements, bounded command-count scope, and choice syntax.
- Timer picker supports `channel.name`, `site.url`, `schedule.next` and the three existing stream variables. The first three are accepted offline, stream tokens are not accepted in offline-only mode. No viewer, argument, points, random, or count token is exposed for timer templates. Existing advanced interval settings and referenced timers are not rewritten.
- Raw editor changes and scope invalidation clear stale selections, checkbox policies and form values. All editor changes remain local until explicit Save, while managed activation remains separate.

## Verification

- `node --check public/assets/admin-tenant-chatbot.js`: PASS.
- `node --test --test-name-pattern='DOM contract' tests/browser/chatbot-managed-tenant-workspace.test.mjs`: PASS 1/1 against the actual HTML/script and canonical `compileDraft`. Two independent same-origin fixtures share the command ID, timer ID, timer item ID and flow ID. Verified policy field round-trip, unrelated metadata preservation, rejected alias/self collision, contradictory roles, unknown tokens, picker insertion, unique disabled duplicates, stale JSON reset, supported timer variables including offline-only schedule/channel/site, stream rejection offline, actual revision-fenced compiler-backed Save, unaffected other tenant, conflict and revoked-session scrubbing. No runtime or provider request issued by editing.
- `git diff --check`: PASS.
- Existing native Chromium 375px test extended: mobile policy controls, role selection, insertion, disabled copy/filter/delete, no draft save or activation during local editing. NOT RUN locally in this block (known environment browser binary unavailable); hosted integration CI must verify. Existing browser fixture tests mobile overflow, separate activation and tenant scope.
- Changed files: `public/admin-tenant-chatbot.html`, `public/assets/admin-tenant-chatbot.js`, `public/assets/admin-tenant-chatbot.css`, `tests/browser/chatbot-managed-tenant-workspace.test.mjs`. No new dependencies, storage/schema changes, consent or live send by this UI tranche.

Canonical INT-011 remains OPEN pending explicit live two-tenant acceptance; source/evidence only at this stage.
