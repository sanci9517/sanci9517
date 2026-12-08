# INT-011 — tenant-scoped virtual point ranking and correction

2026-12-08, `v2/foundation`, exact starting branch `32642f19`. Independent functional slice, not whole INT-011 acceptance.

- The existing first-site points rank/adjust actions now also work on the exact secondary managed workspace POST allowlist, without private legacy bot routes. Membership, active site, exact browser host/domain and session proof, verified stage/schema, strict same-origin JSON and explicit user confirmation are required.
- The private top-50 ranking reads only positive canonical virtual balances, using the existing site/platform/balance index with a 51st-row truncation sentinel. It is not a Twitch user directory or Twitch Channel Points. No provider request, user name, audit actor, or reason returned.
- A correction appends one immutable compensating ledger row via existing atomic balance triggers, with both authorization and duplicate-key guard in the same INSERT. The exact user ID, integer signed delta, reason and source ID are bounded; same operation is idempotent and conflicting source reuse rejected. Nonnegative and 1,000,000-point hard bounds preserved. The returned receipt is redacted. Legacy first-site correction also receives the atomic session fence.
- Both UIs require explicit confirmation of the user and amount, never automatically retry. Tenant controls display the top 50 and redacted correction outcome; uncertain result blocks another correction until an explicit account read, and session loss clears private content. Existing draft/save/activation separation unaffected. First-site JS and tenant JS cache versions bumped.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/chatbot-managed-points-read.test.mjs tests/chatbot-loyalty.test.js` **17/17 PASS**. Two active independently populated tenant fixtures have colliding actual viewer/source IDs, isolated ranking balances, positive/negative confirmed adjustments, exact idempotence, conflicting replay, invalid JSON, CSRF, copied-session and role/domain/session revocation at the exact ledger append; SQLite plan verifies leaderboard index, no external fetch. Existing ledger and previous history preserved.
- Compiler-backed tenant UI DOM harness **1/1 PASS**, including both independently populated workspaces, cancelled confirmation, successful isolated balance change, uncertain response disabling repeat, explicit lookup unlocking, and role-loss scrubbing. Extended native 375px Playwright route fixture to assert same-origin exact requests and independent account state; hosted real-browser test needed because local browser binary absent.
- TypeScript and JS syntax checks PASS, `git diff --check` PASS. No schema migration, new service, actual point write or live operation executed on production. Combined release is recorded separately.

Remaining: managed viewer reward redemption/catalog, spending for active commands and complete provider acceptance still OPEN; not represented as implemented here.
