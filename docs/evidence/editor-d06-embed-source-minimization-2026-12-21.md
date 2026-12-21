# D-06 Embed URL metadata minimization — 2026-12-21

## Scope

`EDT-018` / `SEC-005` follow-up. The generic authored Embed renderer previously copied the stored source string into public `data-embed-source` markup after provider validation. That could publish unrelated query parameters from an otherwise valid URL. The public renderer now serializes only the validated provider and video ID. Vimeo keeps its validated playback hash because unlisted Vimeo playback requires it; unrelated URL query and fragment data are discarded.

The saved draft and Inspector value remain unchanged. YouTube and Twitch player construction still uses the canonical provider ID, and the separate click-to-load behavior is unchanged.

## Verification

- Editor Core and authored-provider tests: **119/119 PASS**.
- Chromium Embed regression at 390 px and 1366 px: **2/2 PASS**. A `tracking_secret=do-not-publish` query value is absent from the published player markup after save/reload.
- Editor/public asset cache contract and fixed-shell contracts: **22/22 PASS**. The test traverses the transitive public import closure and requires the refreshed cache generation for every consumer.
- `npm run test:editor`: **765/765 PASS**.
- `npm run typecheck`: **PASS**.
- `npm run test:web013`: **164/164 PASS**; migration safety gate **PASS**.
- `wrangler deploy --dry-run`: **PASS**, Wrangler 4.130.0, 561 assets.
- Remote D1 preflight used Cloudflare's D1 query API with SELECT-only SQL. The recent migration ledger was read; both requests reported `changed_db=false` and `rows_written=0`. No migration is part of this batch.

## Status

Implementation and local verification pass. Hosted exact-SHA CI, production deployment, production health, and deployed asset hashes remain pending until the verified changes are committed and delivered to `v2/foundation`. This evidence does not close EDT-018, D-06, or the Visual Editor acceptance.
