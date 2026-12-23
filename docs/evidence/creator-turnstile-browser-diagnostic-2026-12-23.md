# Creator Turnstile browser diagnostic — 2026-12-23

## Reported production behavior

The second Creator's browser screenshot showed Turnstile's own `Verification failed` state inside the login widget. No numeric client error code was visible, and the login form had not yet submitted. This is a client-side challenge failure, before password or server-side Siteverify authentication is evaluated.

Read-only Cloudflare widget metadata showed the production sitekey belongs to the active `SANCI9517 Creator` widget, in `managed` mode, with the exact production `workers.dev` hostname in its domain list. The secret was neither read nor changed. `/admin` is not gated by Cloudflare Access; it redirects to the Creator login page.

## Change

Commit `4fa74399379f2d520586e6d14be37be43a7b75c2` wires Turnstile's documented `data-error-callback` to the existing accessible status text. The page now reports the numeric client error code and suggests a browser or network retry. The callback does not submit the login form, bypass Turnstile, or change server-side verification. Siteverify still requires `success === true`, the expected hostname, and action `creator`.

## Verification

- `tests/browser/creator-workspace.test.mjs`: 1/1 PASS, including the `200500` callback display regression and existing tenant/login checks.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS; safe deploy did not apply migrations.
- `python3 tests/plan-contract.test.py`: 22/22 PASS.
- `python3 scripts/build-feature-traceability.py --check`: 396 mappings PASS.
- `npx wrangler deploy --dry-run`: PASS.
- GitHub exact-SHA workflows: F0 `51411941020`, Editor Core `51411941502`, Production Worker source smoke `51411941047`, and Twitch Integration `51411940995` all PASS. The first Editor Core attempt had independent Countdown and consent browser timing failures; both targeted reruns passed.
- Pre-release D1 checks were SELECT-only: migration ledger `0078_media_asset_caption.sql`; 45 pages, 47 media rows and 706 editor revisions. Zero rows were written.
- `npm run deploy:safe`: PASS. Worker version `c4f5710a-37b3-4e56-bc5a-da8b00146ca2` is at 100% traffic.
- Production smoke: `/admin` 302 to `/admin/login`; `/admin/login` 200 and contains `data-error-callback="onCreatorTurnstileError"`; `/api/health` 200.

## Remaining acceptance

The browser-specific root cause remains unconfirmed until the user retries and shares the displayed numeric Turnstile client error code. No CAPTCHA bypass or widget security downgrade was performed. D-06 and Visual Editor acceptance remain OPEN / NOT CERTIFIED.
