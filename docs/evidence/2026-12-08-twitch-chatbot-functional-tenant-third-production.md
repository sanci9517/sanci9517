# Third functional tenant Twitch / managed chatbot production evidence — 2026-12-08

## Verified release

- Sole production branch `v2/foundation`.
- Runtime commit [f9a7ce37836f6bbbf7dbd6d47d3b57f590f08019](https://github.com/sanci9517/sanci9517/commit/f9a7ce37836f6bbbf7dbd6d47d3b57f590f08019), exact source tree `e078f9300b44aeb0a88445c75d6fa376aebe7660`; all 35 reviewed paths and complete tree matched the local committed implementation. Git transport lacked credentials; exact blob/tree verified authenticated normal fast-forward.
- Cloudflare build `8481ea2a-b246-4575-8db8-64eeb2ea7e67` stopped/success, exact runtime commit.
- Deployment `8189022f-f905-4c72-b181-be1a0a6147ba`; Worker version `af6234e9-f993-4749-8bb8-cd8aaf8c2dce`, 100% traffic, `2026-12-08T08:12:49.516617Z`.
- GET /api/health HTTP 200: `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`.
- Local and production SHA-256 matched:

| Public asset | SHA-256 |
| --- | --- |
| admin-chatbot-controls.js | 888e92e71a5e4453e9a31fca10a0f468a144bbf02217d38573d5f1b2d97b26e6 |
| assets/admin-tenant-chatbot-rewards.js | 18d888680eb78b75a32860359a5d629815cc82589adbb3d22668c3547d64c118 |
| assets/admin-tenant-chatbot.css | bd48d546154280cf22d459cb779e8f93cf8053423017fe7e02054996f0b5ffb8 |
| assets/admin-tenant-chatbot.js | 4a922bd18ed2c7d3530d0f4ad38d7d20598782f9340e58c2a95dea31b0a9f77c |
| assets/admin-tenant-twitch.js | b8083f4de216604c39d3eb2676d6c640d714c7725975525a8f8df95d5ce8fc06 |

Direct backing HTML admin-chatbot.html, admin-tenant-chatbot.html, admin-tenant-twitch.html HTTP 410 each.
D1 SELECT-only matched pre/postflight: 70 migration markers, 1 active site, 0 FK violations, reward catalog/claims/history/balances/total points/ledger all zero, five expected reward triggers. 582 reads and 0 writes per check; changes 0 and changed_db false. Daily preflight account usage 13,952 read / 187 write. No D1 migrations, provider writes, paid resources or actual reward mutations performed.

## Regression and repair

Local TypeScript PASS; 1019/1019 focused runtime regression, 128/128 WEB013, 20/20 DOM harness, plan contract 17/17 and traceability 396/396, real bundled Worker–D1 1/1; dry-run 2509.75 KiB gzip 541.54 KiB.

Initial exact-runtime CI:

- [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/48017360652): in_progress
- [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/48017360630): success
- [Canonical Creator Platform Plan](https://github.com/sanci9517/sanci9517/actions/runs/48017360675): success
- [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/48017360645): failure
- [Canonical Plan Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/48017360741): success
- [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/48017360734): success

The only failed Twitch Integration assertion was a Playwright visibility-sensitive getByRole locator after an uncertain reward save hid and disabled the form, timing out while looking for a visible button. All preceding save/reconciliation and other browser cases passed; corrected assertion explicitly requires both hidden and disabled, with refresh enabled. No runtime edits. Test-only repair [cc88b28c2cb1381a356628039ece3e754b7e7f53](https://github.com/sanci9517/sanci9517/commit/cc88b28c2cb1381a356628039ece3e754b7e7f53), exact tree `4c2521208c4d74f2857b5fa3f3012d190192c99c`, changes only tests/browser/chatbot-managed-rewards.test.mjs. Required retry was triggered normally to certify the corrected test; no redundant Cloudflare build.

- [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/48018003209): in_progress
- [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/48018003183): success
- [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/48018003148): success

Corrected Twitch Integration Check job `147311719058` completed SUCCESS, all steps SUCCESS including actual focused Chromium tests and real community Worker/D1 integration. This certifies the unchanged runtime plus the corrected test, not a fictional pass on the original failed run. Broad Editor Core is reported only at observed status.

## Open acceptance

Canonical master retains exact blob `26f5f084113408333f6ca6b50509462d2406dc25` and 2,237,813 bytes. INT-011, 77.44.7.D, live two-account authorization, new managed viewer redemption and cost-bearing command safe escrow/recovery, actual sanctions and remaining native Twitch APIs remain OPEN. No Visual Editor runtime modification. No new spending authorized. See third-release evidence for the implementation and feature-specific tests.
