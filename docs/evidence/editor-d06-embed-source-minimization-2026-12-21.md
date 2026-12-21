# D-06 Embed URL metadata minimization — 2026-12-21

## Scope

`EDT-018` / `SEC-005` follow-up. The generic authored Embed renderer previously copied the stored source string into public `data-embed-source` markup after provider validation. That could publish unrelated query parameters from an otherwise valid URL. The public renderer now serializes only the validated provider and video ID. Vimeo keeps its validated playback hash because unlisted Vimeo playback requires it; unrelated URL query and fragment data are discarded.

The saved draft and Inspector value remain unchanged. YouTube and Twitch player construction still uses the canonical provider ID, and the separate click-to-load behavior is unchanged.

## A változtatás eredeti helyi tesztjei — 2026-12-21

- Editor Core and authored-provider tests: **119/119 PASS**.
- Chromium Embed regression at 390 px and 1366 px: **2/2 PASS**. A `tracking_secret=do-not-publish` query value is absent from the published player markup after save/reload.
- Editor/public asset cache contract and fixed-shell contracts: **22/22 PASS**. The test traverses the transitive public import closure and requires the refreshed cache generation for every consumer.
- `npm run test:editor`: **765/765 PASS**.
- `npm run typecheck`: **PASS**.
- `npm run test:web013`: **164/164 PASS**; migration safety gate **PASS**.
- `wrangler deploy --dry-run`: **PASS**, Wrangler 4.130.0, 561 assets.
- Remote D1 preflight used Cloudflare's D1 query API with SELECT-only SQL. The recent migration ledger was read; both requests reported `changed_db=false` and `rows_written=0`. No migration is part of this batch.

## Éles kiadás és exact-SHA ellenőrzés — 2026-12-21

- A runtime-változás a `b6d2b611e8cd113755b637ab8c992e51c7cb55ad` commitban van a kizárólagos `v2/foundation` ágon. A `206b87a930bdc622c00ab00bf6542d37338f8add` csak a canonical plan méretkorlátjának tesztharness-javítása; runtime forrást nem változtatott.
- A legfrissebb helyi ellenőrzés: `npm run test:editor` **766/766 PASS**; `npm run test:web013` **165/165 PASS**, migrációbiztonsági kapu **PASS**; `npm run typecheck` **PASS**; `npx wrangler deploy --dry-run` **PASS** (562 asset). Az Embed regresszió, az asset-cache tranzitív zárása és a fixed-shell contract is PASS.
- A `206b87a` exact-SHA GitHub Actions ellenőrzései mind **SUCCESS**: Editor Core `50906113527`, Canonical Creator Platform Plan `50906113218`, F0 baseline `50906113453`, Canonical Plan Active Point Audit `50906113654`, Twitch Integration `50906113484`. A runtime commit `b6d2b61` Production Worker source smoke-ja `50905393001` **SUCCESS**.
- Cloudflare API GET szerint az éles deployment `7e303858-956c-4cb6-9d28-0d2602c92fde`, a Worker-verzió `75a631b8-72d3-4857-be83-4615c490eecb` (#4918), forgalma **100%**. Az `/api/health` HTTP 200 / `ok:true`. A helyi és éles SHA-256 egyezik: `public/editor-v2/core/creator-embed.js` `191c6308179d2e649eef6a07b0cef152b2f84e978db0c1e31d7dce9111929025`; `public/editor-v2/app.js` `c55013a5d8ad3bf801271cf62b5c4a34396b7629f48d6bccb4a11a7e030f7833`; `public/assets/page-renderer.js` `93593d7e67dc88bbffeebaa650417c532d5ccac56ab5f12ee410d080edddaffd`.
- A Worker-release előtti production D1 ellenőrzés SELECT-only volt; az alkalmazott migrációs napló legutóbbi eleme `0078_media_asset_caption.sql`, a lekérdezések `changed_db=false` és `rows_written=0` értéket adtak. Ebben a batchben nem volt D1/R2-írás, migráció vagy publikálás.

Ez az exact-source kiadási bizonyíték nem zárja le az EDT-018-at, a D-06-ot vagy a teljes Visual Editor elfogadást; mindhárom **OPEN / NOT CERTIFIED**.
