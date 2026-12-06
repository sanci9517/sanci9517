# 49.7.A / INT-011 — Release and targeted OAuth candidate (2026-12-06)

Status: OPEN / NOT CERTIFIED.

## Released ownership split
- User explicitly authorized release of the prior candidate after the billing-read limitation was disclosed. Exact normal fast-forward from 3bdafba9403b0b0db4a7dfca768c306cc3b4cf67 to 84bc6bba6808e9866cd087bf72c92bce9acff1f8; no force or branch switch.
- Local candidate: 296/296 unit/contract + 2/2 browser, full typecheck, migration gate and Wrangler dry-run PASS; exact source inputs preserved. Fresh SELECT-only preflight: 375 rows read, 0 written, 0 changes. Build allowance not exhausted. No paid infrastructure change, no D1 migration or data mutation. Billing Read unavailable; invoice-level cost is unverified.
- Cloudflare build b0130b0b-c51d-435a-90ea-85ceb474a837: success; exact commit 84bc6bba6808e9866cd087bf72c92bce9acff1f8; normal typecheck and deploy:safe. Deployment b3a56393-93d4-4151-8f9f-fd8d42d32270, version 493c3346-14d4-4819-8096-87f9b5608495 at 100%.
- GitHub Twitch Integration 47665461316, F0 47665461321, exact-source production smoke 47665461296 all SUCCESS. Smoke job 146132279139 confirms live /api/health HTTP 200 and exact public assets SHA-256, including admin-integrations.js a879deeb53b82e5e865d2bd0a223502c441e95a64d26ad8a5b760cd5be6f1457; gated admin HTML probes checked. Editor Core 47665461325 still in progress at readback; not claimed PASS. Authenticated owner interaction was not exercised.
- Production ownership split and independent Chatbot Studio link now deployed; full INT-011 not closed.

## New local consent slice
- Candidate 1f791fb4a6e233a6f1f3163db6c8f80da41a99ac, exact parent 84bc6bba6808e9866cd087bf72c92bce9acff1f8; unreferenced commit, not deployed or merged. No concurrent work overwritten.
- Server-controlled eight groups and presets returned by the existing authenticated overview API. Responsive picker in connection owner only: existing granted scopes remain locked, individual scopes and presets selectable, explicit confirmation before redirect; legacy fallback preserved.
- Nonempty allowlisted scope request bound to versioned, bounded random state; existing DB stores actor/site-bound hash, one-time claim before token exchange. Actual Twitch validate response must exactly equal selection; mismatch, wrong account, permission reduction and stale generation preserve existing credential record. Atomic upsert generation guard. No schema change or production OAuth attempt.
- Empty optional selection is not yet a live OAuth flow (provider contract requires scope parameter); full requested-history persistence, granular revocation/impact preview, role dependencies, central bot, live provider consent and multi-platform targets remain OPEN. The exact-grant check intentionally rejects partial consent at this stage instead of replacing existing credentials.
- Local tests: 302/302 unit/contract, 3/3 browser (including mobile selection, cancellation, preserved grant, and exact redirect); TypeScript and migration safety PASS; Wrangler dry-run 476 assets, ~1868.46 KiB / gzip 415.91 KiB before final text-only wording change. No hosted CI or production rollout for this security-sensitive candidate; next verify current source and live consent flow before release.
- Missing dev-metrics start; no duration asserted.
