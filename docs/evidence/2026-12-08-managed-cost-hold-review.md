# INT-011: audited cost-command hold review — review-only

Exact base: `6f753984` (v2/foundation). Offline/local SQLite and typecheck. No provider mutation, production D1 operation, schema-ready enablement, or managed paid-command admission.

## Exact additive successor

`scripts/pending/0071_twitch_managed_cost_command_escrow.sql` unchanged SHA-256 `21ab289ac9c4871ab25f8f3cc0b5536e7365b597254af9c838e6e0302cbecfb5`.

`scripts/pending/0072_twitch_managed_cost_hold_review.sql` SHA-256 `bcc17a77a608df208fbdb093aff351d406dbcf4c52fa0220a653a1ef0f1e84cf`. Requires 0071, canonical loyalty ledger and 0026 memberships. Add immutable, site-scoped audit rows; preserve every existing automatic hold-transition predicate in a successor guard, add only exact review-required to terminal transition with immutable proof. Install new guard, proof, and review apply trigger before dropping superseded guard last. No existing hold/ledger data is rewritten. Partial sequential install leaves review blocked by the old guard. One exact version, one review row, one atomic hold resolution: explicit administrator-confirmed sent settles the original hold exactly once in the canonical ledger; explicit confirmed not sent releases without debit/refund. No provider request, arbitrary balance adjustment, automatic resolution, or retry.

## Core boundary

`src/core/twitch-managed-bot-cost-hold-review.ts` exports readiness, review-first bounded list, exact canonical/held/spendable balance projection, and immutable review mutation. Readiness requires explicit new review flag `TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY=enabled`, existing managed loyalty readiness, membership enforcement, all required named 0071/0072 objects, successor guard and absence of old guard. Flag absent by default; no corresponding production migration or flag activation.

Every list/read/write takes a server-derived host-aware actor. The exact current site membership/admin role, active account, session hash including expiration, verified host/domain (or documented default binding) and tenant runtime gate are reapplied inside the same SQL statement. No legacy global admin bypass; no browser-chosen user/actor ID. The write requires exact receipt nonce and expected timestamp, `review_required`, explicit confirmation decision and bounded normalized operator-supplied reason. A duplicate exact operation has no second ledger effect; conflicting audit/decision, stale revision, copied session, forged host and revoked role/domain fail closed. Response data is separately authorized. Audit stores only actor ID, hold nonce, decision, reason and timestamps; no automated raw chat display name/text, token, session hash, provider response or secret. Operators must not paste sensitive data into their reason.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-loyalty.test.mjs`: **32/32 PASS** including all prior tests and 3 new review-specific real SQLite tests:
  - Two independent verified tenant registration fixtures sharing one ingress with colliding viewer/message/delivery/command IDs; independent local admin roles and accounts. Canonical/held/available projection, exact one-time settle, release, duplicate retry, opposite decision conflict, stale expected timestamp, cross-tenant ID/role denial, immutable audit.
  - Missing schema and disabled flag, copied/expired sessions, forged host, role revocation and verified-domain revocation injected immediately before SQL insert: no audit/debit.
  - Cannot resolve a live held attempt; preserve pre-existing confirmed-sent settlement; crash hold converted after receipt expiry, release only upon explicit operator confirmation; signed paid command remains blocked without provider access.
- `node_modules/.bin/tsc --noEmit`: PASS during focused development.
- Actual helper's exact authorized INSERT statement captured against disposable synthetic local SQLite fixture and replayed under expression-depth 100 and variable limit 100: **13 binds, 1244 EXPLAIN opcodes**, one review row and settled 30 points; rolled back. Not live D1 acceptance.

## Remaining gates

Both 0071 and 0072 are review-only. Do not apply via automatic/release migration or enable flags. Fully integrating held availability across every canonical viewer balance, reward, paid command evaluator, provider preflight, exact final live grant/activation/send SQL, admin-adjustment error projection and recovery epoch remains a separate dependency. Paid-command activation and runtime remain blocked. Review is an operational assertion of confirmed outcome, not automatic/provider-derived proof; explain this explicitly in UI and never resolve on mere uncertainty. Bounded terminal audit/proof retention/privacy policy and production exact preflight/postflight approval remain open. No user-facing paid command is certified complete.
