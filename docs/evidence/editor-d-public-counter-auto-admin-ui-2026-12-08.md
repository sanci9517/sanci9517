# Visual Editor D — automatic public Twitch aggregate sampling: Admin consent UI

Date: 2026-12-08. Scope: the two authenticated site-admin Twitch shells, shared control
widget, and source/DOM/browser regressions. Independent local development evidence;
does not certify scheduler release, live Twitch operations, production consent, or
end-to-end physical-device acceptance.

## Behavior

- Both the first-site and tenant shells share one gated widget, retaining the existing
  private manual publication/refresh functionality. Automatic sampling is a separate
  native fieldset with explicit, individually confirmed enable and withdrawal actions,
  disabled until verified site-admin status. No auto-enable or change on opening,
  reading, selecting metrics, or manual publication. Separate readiness and effective
  consent states are server-authoritative.
- Enable is allowed only for a server-confirmed, already-published metric selection on
  the currently verified scoped Twitch grant. Unsaved selection edits disable automatic
  opt-in. The explicit confirmed write includes the exact metric selection so concurrent
  changes cannot silently change what the admin authorized.
- Automatic-only withdrawal remains available even when effective consent is false,
  readiness is off or the provider grant/connection is unavailable; it does not request
  a provider sample, change public publication selection, or renew any grant. The
  remaining existing sample can age out. Full publication withdrawal explicitly
  withdraws both sample publication and automatic sampling; changing published
  selection removes the old automatic permission. Same-selection manual refresh
  does not create a new consent.
- GET and PUT same-origin on `/api/admin/twitch-public-counters`, with server-validated
  boolean `automaticRefresh` and `automaticRefreshAvailable` response fields. Enable
  exact body `{automaticRefresh:true,confirm:true,followers:boolean,subscriptions:boolean}`;
  withdraw exact body `{automaticRefresh:false,confirm:true}`; existing manual body
  unchanged. Connection is checked before and after each request; changed contexts,
  uncertain responses, permission failures and malformed state clear the local display,
  lock writes and mandate a fresh explicit read. No client-supplied tenant identifiers,
  secrets, automatic retries or polling; existing local-only aging timer remains.
- Hungarian help and consent copy distinguishes a bounded, roughly four-minute target,
  stale/missing samples, non-live behavior, and no new Twitch grant or guarantee.
  The state describes last verified consent, not successful latest sampling. A separate
  status/aria-live region, native buttons, fieldset and focus styles support assistive
  technology and keyboard/mobile controls. Both shared asset cache URLs use v2
  (20261208-public-counters-v2); unrelated Admin JS version unchanged.

## Local verification

| Gate | Result |
| --- | --- |
| `node --test --test-name-pattern='DOM harness\|public counter (opt-in\|explicit\|uncertainty\|automatic)' tests/browser/twitch-tenant-management.test.mjs` | 27/27 PASS (5 counter tests, 2 additional automatic-consent regressions) |
| `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/integrations-admin-contract.test.js tests/admin-home-contract.test.js tests/web013-admin-tenant-gate.test.js` | 29/29 PASS |
| `node --test tests/admin-shell-contract.test.js tests/worker-production-source-smoke.test.mjs` | 10/10 PASS |
| Shared JS syntax, diff check | PASS |
| Mobile Chromium actual shell panel test | BLOCKED at browser launch; local Playwright chromium_headless_shell-1248 executable absent. Updated real-browser regression retained for hosted execution. No physical accessibility/browser certification. |

The counter DOM harness uses two distinct tenant fixtures with colliding broadcaster
IDs; verifies default-off and unavailable readiness, explicit rejected/accepted consent,
exact selected metadata-only writes, independent withdrawal, existing samples retained,
manual publication selection changes, stale/expired state, role revocation, provider
unavailability, concurrent changes, before/after account switches, missing grant,
malformed server state, uncertain-write lockout, and no browser polling.
No real provider call, production write, opt-in, migration, or deployment was performed
by this local implementation/evidence slice.
