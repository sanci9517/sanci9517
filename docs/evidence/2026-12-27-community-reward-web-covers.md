# BR-09 — rights-cleared reward cover and dynamic public catalogue

Source only; additive hash-pinned review-only 0095 and independent
TWITCH_MANAGED_BOT_REWARD_WEB_COVER_READY absent in production. Existing
public reward grant required. Creator no-code panel lists only same-site,
unarchived rights-cleared own raster library assets (PNG/JPEG/WebP/AVIF,
<=5 MB, current explicit granted/not_required consent and unexpired
rights; external-source metadata requires license and rights holder).
No arbitrary URL, external fetch or generic media publication. Separate
explicit cover preview/confirmation tied to exact reward revision,
publication grant version, cover CAS and current authorized managed
release; server selects same-site asset and exact R2 object key/size/MIME
and ETag, hashes the current rights metadata. Append-only bind/revoke
history, bounded budgets, no actual R2 writes, new media upload, ledger,
redeem, provider action or account setting. Old reward/publication revision,
asset archived/rights changed/expired/revoked or object changed fail closed.

Public catalogue has optional safe cover availability and revision key
(not raw asset ID/object key or rights metadata). Dedicated exact verified
host or registered hosted creator slug cover GET requires current public
reward grant, active managed reward state and current exact selected asset
and rights proof; same-site key prefix, approved raster type and bounded
size, matching object ETag and metadata, fresh second read plus host
authorization before returning bytes. No external URL, no generic media
permission, private library assets never served absent consent. No-store,
nosniff and restrictive CSP. Cover withdrawal does not change item visibility.
Standalone visitor shop source renders accessible cards with local own-site
images, 30-second bounded refresh while visible, same-origin API read with
no cookies, strict payload shape and safe DOM text; stock/cover change
updates card; unavailable/revoked/invalid response clears stale content.
No Editor or real website navigation/settings changes. Images come only
from explicitly selected user library material in a future accepted runtime.

Focused 26 unit/migration, two final browser tests for independent admin
cover consent and live visitor stock/cover privacy plus existing 11 Creator
shell regression tests PASS (initial fixture-only failures corrected).
Actual isolated bundled Worker/D1/R2 test PASS: two creators colliding reward
IDs, own asset selection, foreign/unapproved/expired/unlicensed denied,
hosted slug, rights revocation/metadata drift, same-key same-size ETag
change denied, explicit rebind and cover revoke, exact mock raster bytes,
stock and reward web independence. No actual provider or user media call;
all isolated fixtures. Full exact validation is recorded below. Viewer-specific web
redemption/history and live account/provider acceptance still OPEN.

Previous #54 source commit 962560bb8eabc2d25087a1593163f51f91d58773 tree
98cd14a4ec20772f08b1da05d38b8188eac01ea2, Cloudflare build
cd59233f-97e9-4ad5-aff4-d8a8f361aa9c success, deployment
bf8221c2-f29d-4dc7-a80d-a3182ad1bfea version
99b9728d-fca8-478f-beca-3e4a4fc4cbfc 100%. Health and exact new admin JS
850745138b33aa2e3de8d269c1d7ae8dd5803b91d57b78dcc81b41501021ad3d
matched; public reward API generic 404, 66 actual bindings without
blocked readiness, D1 pre/post unchanged7270 reads / 0 writes, 0094 absent.

Exact source 4c0d0decbd56e502736e59b737552ab620ab485d (tree
0d0a4ee1b47b1614a939aa2e774f6b0198bc46da): full local validation PASS.
Canonical plan 22 / feature trace 396, TypeScript, migration safety gate
and Wrangler dry-run; backend 873, Helix 288, extra 38, WEB-013 170,
Chromium 198 + 5, isolated bundled Workerd/D1/R2 53 (1+33+7+5+6+1).
No failures, skips or cancellations in these exact groups. Production
preflight D1 SELECT ledger 83, candidates 0083–0095 absent, candidate
objects 0, draft 21/active draft 6/activation 10, auto null/queue 0;
7858 rows read / 0 writes. Source release pending.
