# SANCI – real next-stream time on the homepage (2026-12-03)

Scope SCH-010: the requested Saturday Fortnite stream was set through the native schedule admin for 2026-12-05 13:00 Europe/Budapest, platform Twitch, status scheduled. The existing user-approved Fortnite schedule artwork loaded publicly at 1600×900. No end time was invented. The public week switched from empty with replay to populated without replay. The real channel link points to sanci9517; Twitch's own schedule and provider connections were not changed.

The canonical public home now adds a compact date/title beneath the existing editable schedule action based on the single next real scheduled event. No polling, simulated event, false LIVE appearance, duplicated navigation link or new credential. If empty, historical or unavailable, the original action still works. The caption expires locally at the scheduled start. The next endpoint independently returned the real Saturday event.

- Runtime commit `cc50e257a2dac8e1f71f99c36e11446c49d12c2b` on `v2/foundation`. Cloudflare build `30aee92f-771c-4fa9-bbec-9a3fe32f6521` succeeded. Deployment `f6f1bdd0-bb05-476d-bd97-cebfcb3ee9a9`; version `f9c69c6f-38f8-4a4c-9127-ebc1d1ac8fc0` 100%.
- PASS: TypeScript, brand (11), showcase (11), schedule/native polish (16), migration gate, Git diff check, Wrangler dry run, browser regression at 320/1280 including populated/empty/past/fault/cross-page behavior. Deployed asset bytes, Worker and D1 health verified. Live verified the exact local date/title, UTC datetime, working homepage-to-calendar path, actual event, no replay on populated schedule, and loaded artwork.
- SELECT-only deployment preflight; the intended event was written through the schedule admin, with no migration or new spend.
