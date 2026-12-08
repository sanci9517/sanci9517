# INT-011 — Managed virtual cost hold review admin surface (2026-12-08)

Baseline `6f753984`. Review-only administration; no cost-bearing managed command runtime admission, no D1 production mutation, no provider send, no opt-in or activation. Both managed tenant and first-site admin pages use the same local-only review controls. They remain unavailable until the separate flag, managed loyalty and the exact 0071/0072 schema check all pass.

- Status projects the actual server readiness boolean. The three exact HTTPS, same-origin POST routes inspect the same resolved site's current actor/session/role and recheck authorization before serializing results. Client cannot choose actor, site, other provider user, or receipt data beyond an exact scoped ID / expected timestamp. Requests have strict bounded canonical JSON shapes, explicit confirmation for review, bounded normalized reason, and no query-string payload. Review reason/reviewer identity is retained by the backend audit but omitted from route response.
- The list reads at most 100 records, review-first; an exact viewer lookup separately shows total, held and currently available virtual points. The UI explicitly distinguishes settlement (point debit) from release (reservation removal, not a new credit). Ambiguous provider delivery is left in review-required state. Review requires an explicit observed state/version, decision, nonblank reason, and confirmation. No send, activation or automatic retry.
- Stale or uncertain responses clear the loaded data and require fresh explicit list lookup; denied requests and page-cache/account switching clear all private display and ignore late responses. No browser storage.
- Actual backend candidate 0072 implements the audited atomic terminal transition; current production feature/schema remains disabled.

Verification:

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-tenant-workspace.test.mjs`: **10/10 PASS**. New case uses actual route, SQLite readiness probe and 0072 review triggers with a deliberately minimal 0071 probe fixture; two sites share the same nonce, viewer/command IDs, but hold amounts differ. Tests disabled/partial schema, role/cookie/host/same-origin rejection, strict body, stale expected version, explicit confirmation, duplicate idempotency, exact-site release and post-read role revocation. Full 0071/0072 receipts/ledger integrity belongs to the independent backend candidate suite.
- `node --test --test-name-pattern='DOM contract' tests/browser/chatbot-managed-cost-holds-ui.test.mjs`: **1/1 PASS**, isolated two-tenant UI, readiness, no mutation on cancelled confirmation, held/available balance view, stale response, explicit successful review, denied access and delayed result after account navigation.
- `npm run typecheck`, `node --check public/assets/admin-chatbot-cost-holds.js`, `git diff --check`: **PASS**.
- Native 375px Playwright scenario in the same browser test covers visible controls, precise API requests and no activation. Not executed locally because the environment lacks Chromium; hosted browser CI must supply native proof.

No production data or feature flags changed in this tranche.
