# SANCI DARK DEPTH — P02/P03 — first production brand transfer (2026-12-03)

Scope: the original logo stays in place. Add the approved hand-drawn SVG next to it in the canonical published header, once per page; do not attach it to the footer, unauthenticated draft, error page, or other creator tenant. The decorative SVG does not add a link or duplicate the accessible name. The CSS supports reduced motion.

No public page records, editor state, media storage, platform connections, migrations, or routing were changed. This does not move the preview's home and platform page content to production.

- Candidate: `3c04c89b8052fe81fe001bd1bb77794b6911f2d3` on `v2/foundation`.
- PASS: `npm run typecheck`, `npm run test:brand` (11 tests), `npm run test:showcase` (11 tests), `npm run test:web013:migration-gate`, `wrangler deploy --dry-run`, and `git diff --check`.
- PASS: built Worker fetch with in-memory bindings, canonical public home / decoupled tenant / unauthenticated draft denial.
- Remote D1 preflight: SELECT-only; canonical site active; latest ledger entry 0034; rows written 0.
- Local Wrangler dev server could not start because the local network-interface call was unavailable; built Worker fetch tests ran separately.
- Automatic Workers build: `4848f45a-fe72-43f2-bcf4-ea40ea150dde`. Build succeeded; served on 100% of production traffic.

Read-only public migration inventory: existing models for home, twitch, tiktok, youtube, schedule, community, about, and merch all return HTTP 200. No published model exists for naplo, egyuttmukodes or kulisszak (404). Preserve published URLs for existing content; new editorial routes need distinct editor-backed drafts and publication. Do not copy the prototype's independent routing over the Worker router. The existing merch route was not changed or hidden in this release.

Production deployment `b7f89f51-3c36-4b61-9cce-f44d3d57c32d`, version `d3be2f43-cc74-4ac3-8bfd-24da6a908d8a`, 100% traffic. PASS: public home, Twitch, TikTok, and YouTube each served one signature; production CSS SHA-256 `e581817d79e57dac7a7d5c95f9f8b963f02e33453ee5052c26f92ecb4495c5cb` equals candidate; Worker and D1 health passed; anonymous Editor access still redirects to login. Browser observed the live SVG animation in progress alongside the original logo. No new paid service was enabled. No physical-device acceptance claimed.
