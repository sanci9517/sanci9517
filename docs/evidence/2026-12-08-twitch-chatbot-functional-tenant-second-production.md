# Second functional tenant Twitch / managed chatbot production evidence — 2026-12-08

## Exact release identity

- Sole production branch: `v2/foundation`.
- Runtime source commit: [7a574a1de348bb490019d2cf7b77d7e604584463](https://github.com/sanci9517/sanci9517/commit/7a574a1de348bb490019d2cf7b77d7e604584463).
- Source tree: `53c0e334775e982cf3e277f3d12952ee66979bc5`.
- Cloudflare build `8ecc24d7-9ba1-4125-9b15-dd8b4deeeac8`: stopped, success, exact runtime commit.
- Deployment `e242572f-2316-4318-805b-b4bb46ccaaef`; Worker version `04c7e52f-06c1-49ad-ab68-30ab2b69be0d`, 100% traffic, 2026-12-08T07:55:19.629472Z.
- Canonical master remains unchanged (2,237,813 bytes, Git blob `26f5f084113408333f6ca6b50509462d2406dc25`); traceability 396/396 PASS.

## Production read-only smoke

HTTPS health response: `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`.

Exact SHA-256 parity between the deployed and local source assets:

| Asset | SHA-256 |
| --- | --- |
| admin-chatbot.js | d265e8c089eab28434b90801b602df27d94ddabefd55a1660bd167477e03dc97 |
| assets/admin-tenant-chatbot.css | d46f8ef429a8760206f7e24ec4e358cbe1d1aa624b99ffcee276ed19e505f916 |
| assets/admin-tenant-chatbot.js | ff1911c0ffc0fd51e22e8c0c3d18099c35b2b1c3d75b220547c6094f21830f77 |
| assets/admin-tenant-twitch.js | a872d80392dd956ea2bd7f91d2792e4f8bb2946b4546c8db588c06d067382a39 |

Direct backing HTML routes admin-chatbot.html, admin-tenant-chatbot.html, admin-tenant-twitch.html returned HTTP 410 as intended.

D1 SELECT-only preflight and postflight matched: 70 migration markers; 1 active site; 0 foreign-key violations; 1 command activation v5/r2/unpaused; 0 timer releases; 6 receipts; 0 virtual point balances, total 0, ledger 0. Each check read 79 rows, wrote 0 rows. Daily preflight usage was 12,805 reads / 177 writes; no new paid resources provisioned. No real Twitch mutations, grants, or loyalty adjustments were performed.

## Regression evidence

- Local TypeScript typecheck PASS.
- Focused Twitch and managed chatbot regression tests: 1010/1010 PASS.
- WEB013 regression tests: 126/126 PASS.
- Local DOM harness: chatbot 1/1, Twitch 17/17 PASS.
- Worker dry-run: PASS, 2502.00 KiB / gzip 539.53 KiB.
- Real bundled community Worker / D1 integration: PASS.
- Hosted Twitch Integration Check: PASS, including actual focused Chromium tests and real community Worker / D1 integration.

Hosted push workflows for exact runtime commit, observed at evidence capture:

- [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/48014729844): in_progress.
- [Canonical Plan Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/48014729829): success.
- [Canonical Creator Platform Plan](https://github.com/sanci9517/sanci9517/actions/runs/48014729818): success.
- [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/48014729867): success.
- [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/48014729863): success.
- [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/48014729827): success.

## Scope and remaining gates

This release adds controlled advanced command/timer UI and site-aware timer variables, an isolated virtual-point ranking and guarded adjustment, and three current pinned-message controls. This evidence does not certify full feature completion or real provider writes. Two-live-tenant OAuth acceptance remains OPEN (only one live active site); INT-011 and 77.44.7.D remain OPEN. Remaining work includes managed advanced automation, viewer rewards/redemptions and cost-bearing commands with safe ledger, automatic moderation stages, remaining native Twitch APIs, and actual two-creator authorization acceptance. No master rewrite or migrations in this tranche.
