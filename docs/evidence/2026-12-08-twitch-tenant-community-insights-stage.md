# INT-011 — tenant community insight reads (2026-12-08)

Status: implemented and locally verified with mocked provider / actual Worker dispatch. Live provider and real browser acceptance remain separate release gates. No production provider call, mutation, migration, scope grant, secondary-tenant opt-in or secrets were performed.

## Provider contract and scope

Official Twitch Helix reference, verified 2026-12-08:

- [Get Bits Leaderboard / Get Custom Power-ups](https://dev.twitch.tv/docs/api/reference/#get-bits-leaderboard), [Power-ups](https://dev.twitch.tv/docs/api/reference/#get-custom-power-ups): `bits:read`; authenticated broadcaster implied by token for the leaderboard (fixed `count=20&period=all`); own broadcaster ID for up to 50 custom Power-ups (Affiliate/Partner eligibility is provider-enforced).
- [Get Charity Campaign](https://dev.twitch.tv/docs/api/reference/#get-charity-campaign), [Get Charity Campaign Donations](https://dev.twitch.tv/docs/api/reference/#get-charity-campaign-donations): `channel:read:charity`, own broadcaster, only the currently active Twitch campaign; donation list fixed `first=20`. Currency, integer amount and decimal places are retained exactly. No donation ID or donor name/login/ID in the tenant response.
- [Get Hype Train Status](https://dev.twitch.tv/docs/api/reference/#get-hype-train-status): `channel:read:hype_train`, own broadcaster, nullable active train and aggregate records; no contributor/participant identity.

The separate `GET /api/integrations/twitch/community-insights?kind=...` route admits exactly `bits-leaderboard`, `custom-power-ups`, `charity`, `charity-donations`, `hype-train`; only donations accept one bounded opaque `after`. No client-selected broadcaster, query, date, arbitrary filters, or writes. It reuses the disabled-by-default advanced-read stage and current origin/session/site-admin/connection/scope fence. Each donation page verifies the own campaign before and after the provider donation read, validates campaign equality for every donation, duplicate IDs and repeated cursor rejection; no active campaign means one provider read and empty results. Existing first-site legacy API remains intact.

The tenant UI has five explicit, read-only panels with text-only provider content, no automatic network activity, independently gated OAuth scope options and own-account reconfirmation before/after each request. Pagination stays in memory; campaign/account change, revocation or pagehide clears stale display. No external images, donor identities or untrusted provider URLs are rendered, and the Bits leaderboard is not represented as a monetary revenue report.

## Verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-discovery.test.js tests/twitch-extra-route.test.js tests/web013-tenant-admin-stage.test.js`: **97/97 passed**. Actual Worker test extended to two independent site admins with colliding provider IDs and distinct token/amount data, spoofed site header, wrong role/session, method and query denial, removed scope, revoked membership between charity hops, absent or changed campaign, mismatching donation, provider 403 sanitization and no audit rows. Focused helper test checks duplicate donation and cursor failure and per-hop fence.
- `node --test --test-name-pattern='DOM harness' tests/browser/twitch-tenant-management.test.mjs`: **20/20 passed**, including own community insight scope, minimized amounts, explicit pagination and account/campaign drift.
- Existing real mobile Chromium case extended for scoped donation read, next page and missing scope; local Chromium executable unavailable (hosted browser CI pending).
- TypeScript check, JS syntax, and whitespace check passed.

None of these results certify live provider eligibility, actual user consent, or external provider availability. No unrelated native operations were opened.
