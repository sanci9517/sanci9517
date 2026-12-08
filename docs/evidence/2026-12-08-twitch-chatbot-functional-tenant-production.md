# INT-011 — functional tenant Twitch / managed chatbot production evidence

2026-12-08, `v2/foundation`. Runtime commit [83bb2c662bee82694cfaf8a0bb69cb431fd3cc02](https://github.com/sanci9517/sanci9517/commit/83bb2c662bee82694cfaf8a0bb69cb431fd3cc02), exact source tree `38798eea080b8a52964418583d6eed4525e647e2`. Local validated runtime tree was integrated with concurrent documentation-only commit `65bf0c0c2994dab0cf22afddc23e7980845a049a` (two evidence files only); no override or force update; full exact remote tree compared locally, canonical 396-row check rerun PASS. See `2026-12-08-twitch-chatbot-functional-tenant-release.md`.

- Cloudflare build `771171bd-6754-4d0c-a408-9e917e80ab4b`, exact SHA, stopped/success. Deployment `e08706c0-d6c0-4608-b3ac-cd0b21f4b9f9` at 2026-12-08T07:38:19.104416Z, Worker version `d51dd552-eba9-4381-b04b-cc9a36eb5d84`, **100%**.
- Production HTTPS health `/api/health?release=83bb2c662bee82694cfaf8a0bb69cb431fd3cc02`: HTTP 200, `ok:true`, version 2.0.0, Cloudflare Worker.
- Exact production/source SHA-256 matches (cache-busted URL):
  - `admin-managed-bot-registration.js`: `ab9af1405df47e1189854dd594f001e2ee78fea683577b5e844696b9df46b4ff`
  - `assets/admin-tenant-chatbot.css`: `7b3909645164d54a0a4c814d53f2c4187359522264c425f3c2481c950984ad9d`
  - `assets/admin-tenant-chatbot.js`: `894b53a3b8cad267940104ddfc4364b8181b41c13980b6cc3b60ff08985645b5`
  - `assets/admin-tenant-twitch.js`: `4c66f7d27fd164a755fe611f278e76ae4e99a06d841ca539e97ced187480a912`
- Direct backing tenant HTML URLs `/admin-tenant-chatbot.html` and `/admin-tenant-twitch.html`: both HTTP 410 as designed; no authenticated tenant workflow substituted with an unauthenticated smoke check.
- SELECT-only remote D1 postflight: 70 migration markers, 1 active site, 0 FK violations; command activation v5/r2/unpaused, zero timer activations, 6 receipts. 78 rows read, 0 written; identical to preflight.
- Exact-SHA GitHub hosted workflows:
  - [Canonical Plan Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/48012247874): SUCCESS
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/48012247992): IN_PROGRESS (not certified)
  - [Canonical Creator Platform Plan](https://github.com/sanci9517/sanci9517/actions/runs/48012247933): SUCCESS
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/48012247877): SUCCESS
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/48012247993): SUCCESS
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/48012247867): SUCCESS
- Twitch Integration Check explicitly verified successful focused Twitch and managed chatbot real Chromium regressions and real community Worker/D1 integration. Local Chromium binary absence resolved for acceptance via standard hosted CI, not a local browser claim.

No new paid services, schema migrations, production tenant activation, consent or live Twitch effects. Overall INT-011 and 77.44.7.D remain OPEN / NOT CERTIFIED: actual independent second-creator OAuth/production flow and further functional parity still open. Existing first site continues unaffected. Evidence-only commit uses `[skip ci]`; do not trigger duplicate deploy.
