# Native public footer consent: responsive presentation-only continuity (2026-12-30)

**PARTIAL — isolated local product correction; remote CI, deployed bytes and physical owner acceptance OPEN.** Exact starting source `ae6dfc0bc1a2dc758afa43058833ef15a641206b`, tree `6be38544e232dbefd9072b3ef13d0858cc3c1f4a`. No tenant data, OAuth, chatbot, consent policy, integration settings, migration, preview admission, or provider traffic changed. Existing normative 77.44.7.A/C / 77.44.UX-P0.6.K and WEB-011 acceptance boundaries remain unchanged.

## Independent evidence, not attribution of historical CI

Hosted test-only `ef5a7e51bf489e901a3284425c561b5bb2a2f55e` Editor Core run 52681754152, shard2 job 163037260364 failed the existing footer site consent test at line488 on a 5s deny-storage wait. Exact unchanged local source: the target passed 5/5, full file passed three times (4/4 each), and original exact local shard2 passed 15/15. No reproduction or proven cause of that hosted failure. The single hosted failed-job rerun was managed independently and exact new job 163054875712 succeeded; Editor Core 52681754152 is now SUCCESS. This product correction does not change any original assertion or timeout.

A separate real Chromium 1366→667 responsive test reproduced an actual interaction defect: after explicitly opening the native footer preferences and focusing a control, the validated native shell was replaced and the panel closed/focus disappeared although its document, site, channel and decision remained identical. The new dedicated regression failed before changing the product (panel visibility false), then passed after correction.

## Narrow correction

`public/assets/page-renderer.js` preserves ephemeral open/placement/focus state only across the same validated native footer document, origin/path, page/site, consent node, channel and action destinations; decision must also match exactly. It restores native panel DOM attributes and focus, never replaying a click, consent decision, storage mutation or network request. The existing `creator-embed.js` controller, trusted-event checks, consent/storage, provider subscribers and preview/tenant rules remain unchanged. The cache-busted renderer reference in both shell HTML entry points and cache contract is `site-consent-panel=v1` with all prior version suffixes retained. No new dependency or subscription.

Local real Chromium regression explicitly grants with keyboard, pauses, opens preferences, focuses revoke, replaces the actual native footer at 667px, checks matching open/focus, no extra requests and unchanged stored allow, denies by keyboard and checks return focus. A distinct channel, private preview and foreign-origin tenant do not inherit panel/focus/decision or trigger a provider request. All original consent tests retained. Provider requests are intercepted synthetic fixtures, not actual provider playback or production consent verification.

## Release safety

Remote fresh SELECT-only preflight: all thirteen history schema hashes and every aggregate count exactly equal the genuine approved 0143 production proof: ledger95, prior0073 marker1, 0143 marker1, master31/629183B, history21/122377B, V2=0/0, zero integrity/FK errors, CMS marker count0, changes[0,0,0], exact guard `afee9dd298625c80c83bf89626c02639f6562c6611617effbca2b7a7bb299046`. No D1/R2 writes. Actual installed Wrangler explicit standalone `deploy --dry-run` exited0; output index.js SHA256 `bfc6ff440a77c066b3238bafc66f36f18adf07214ffee3ab3a0061d223c3f1d2` (no upload). Local type, migration safety, Editor872/872 and WEB013180/180 plus actual browser4/4 passed. Target repeated final exact two-case test 3×2/2; related actual embed/visitor/parity/cache tests39/39 before the final test-only hidden-control focus assertion correction (runtime input unchanged).

Final full existing consent file 5/5 PASS; full F0 exact18/18 executable local workflow commands, plan22/22, trace396, canonical file63991B and current cursor unchanged. No hosted/physical acceptance inferred.

Authored breakpoint full checks: pure36/36, server9/9 with one explicit separate mode skip, actual browser2/2; independent actual signed ON6/6 and freeze7/7 plus one intended mode skip each. Independent esbuild Worker4,864,140B SHA256 `6b2a15666c6022700517620d00f1e3b96610b16e25cf4df035f794e8ba7b488c`. Existing P2 authorization/read-freeze proof unchanged.

Final exact hosted-shard2 local runner exit0: nine browser suites15/15, independent PARTIAL inspector batch1/1 (total16/16); original unchanged target stayed green.
