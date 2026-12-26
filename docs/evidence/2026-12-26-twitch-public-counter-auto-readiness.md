# Optional Twitch public aggregate refresh readiness — 2026-12-26
Source readiness only. This stage does not create consent records or enable
automatic sampling for any site; existing manual consent and data are untouched.
No new migration, resource, subscription, scope, token or provider mutation.

## Production read-only preflight
- Cloudflare D1 aggregate SELECT: one counter record; zero automatic consent
  objects, queue markers and scheduler cursor rows (127 rows read, zero written).
- Account-wide D1 GraphQL analytics for 00:00–21:57 UTC: 376,636 rows read,
  6,897 written (existing Free limits 5,000,000 and 100,000 per day).
  Official references: https://developers.cloudflare.com/d1/platform/pricing/
  and https://developers.cloudflare.com/d1/observability/metrics-analytics/.
- The existing one-minute cron is reused. At most four indexed queue markers per
  slot and one selected tenant sample per slot; maximum 720 samples/day.
  Each sample validates the currently authorized actor/channel grant and reads
  at most two explicitly selected aggregate metrics (three provider GETs total).
  A current sample expires after five minutes, refresh is due after four minutes,
  a failed attempt is backed off for 15 minutes. No catch-up or retries,
  no user-list exposure, no provider write and no visitor-triggered provider IO.
- Enabling the readiness flag permits a separate explicit selection-bound owner
  opt-in; admission still requires active, matching site/role/grant/scope and exact
  saved consent. A manual-only row does not create a queue marker. No site is
  opted in by this release. Tenant gate remains independent.
- Exact immutable historical preflight in scripts/d1/public-counter-auto-stage-acceptance.json
  is checked by migration-safety gate. Current consent/grant is checked independently
  during every execution and can be withdrawn.

## Tests
Focused real SQLite/route/scheduler suite: 17/17 PASS. Covers empty/manual-only
namespace zero writes/provider reads, optional readiness with default consent
off, corrupt/expanded proof rejected, two-tenant grant/actor fencing, concurrent
slot control, no catch-up and bounded quota. Full source and deployment checks
remain pending; no claim of actual automatic provider sample.

Exact affected existing mobile Chromium and DOM counter UI: 6/6 PASS; exact activation contract 2/2 PASS; migration safety gate and source trace PASS.

Final exact reconciled source (parent ca4ad4c185694ee918ff3fe27ba68186a7b84a75): full chatbot backend 795/795, actual bundled Workerd11/11, exact Chromium160/160 + 5/5, WEB013169/169, focused counter17/17, typecheck, migration gate, dryrun, plan22/396 and trace PASS. Fresh account D1 read-only namespace preflight still one public record, zero automatic consents, markers and cursor (127 rows read, zero written). Day usage at 22:06 UTC: 401,507 rows read and 7,076 written, within existing Free capacity. No automatic consent mutation or real provider request performed.
