# Admin tenant write-fence release evidence — 2026-12-07

## Scope

Runtime commit [`ade0dd5d50e8d060525fdbb628d5a6de5152c18f`](https://github.com/sanci9517/sanci9517/commit/ade0dd5d50e8d060525fdbb628d5a6de5152c18f) closes commit-time authorization windows for the site Navigation, Settings, and Brand Kit/Presentation mutations. The database batch now rechecks the active tenant role on the write itself; stale authorization cannot write settings/navigation/presentation or create an audit row after revocation or downgrade.

The public/Editor Save and Publish separation is unchanged. No public assets changed.

## Regression and validation

- Navigation race regressions: 4/4.
- Scoped settings: 8/8.
- Presentation/Brand Kit: 7/7.
- Tenant admin-stage regression: 3/3 after correcting the revoked-membership response expectation to HTTP 403 (the route rechecks the grant and denies the request).
- Typecheck and Wrangler deploy dry-run: passed.
- Production D1 preflight used SELECT-only reads: sites 1, memberships 1, navigation 1, legacy settings 5, scoped settings 1, audit rows 851; every statement reported zero rows written, zero changes, and unchanged database state.
- Cloudflare Workers Build `d9da7b8f-dcf6-4bc4-83b0-ce28f40cfcf8` recorded source SHA `ade0dd5d50e8d060525fdbb628d5a6de5152c18f`; `npm run typecheck` and `npm run deploy:safe` succeeded.
- Deployment `fea89b47-26b4-4d6e-8b26-fb86bd3f6c32`, Worker version `4d2a2128-1019-4afe-9aca-86ef63f09d1b`, received 100% traffic.
- Exact-SHA production smoke workflow succeeded: `/api/health` returned HTTP 200 and public asset SHA-256 checks matched.
- Exact-SHA Twitch Integration Check succeeded.
- The initial F0 baseline workflow `47841737948` had 115/116 tests pass; the only failure was its stale assertion expecting 409 instead of the route's correct post-revocation 403. The test expectation was corrected in [`3a4294b555817570f89e2115291db07e44ca1356`](https://github.com/sanci9517/sanci9517/commit/3a4294b555817570f89e2115291db07e44ca1356) and the affected test file then passed 3/3 in the isolated snapshot. Its automatic Editor Core CI run `47842631720` is still running at evidence capture time.
- Cloudflare build-minute status: `has_reached_build_minutes_limit=false`; no paid plan or resource upgrade was used.

## Remaining acceptance

This is a focused tenant-write hardening release, not completion of D-06, the full D block, or the Visual Editor acceptance. The separate two-user end-to-end acceptance and any remaining plan items stay open. No D1 writes or R2 deletions were performed.
