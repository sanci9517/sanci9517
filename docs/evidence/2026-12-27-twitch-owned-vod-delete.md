# INT-011 — Explicit single own VOD deletion parity

The creator's own video library now has an explicit “prepare deletion”
selection in both admin shells. Selection only fills the VOD ID. A separate
read-only preview verifies exact own archive/highlight/upload metadata
(title, ID, creation time, type and duration) and exact current connected
account. A target-bound phrase `TÖRLÉS <ID>` is required before the one
destructive request. No bulk deletion, no editor-owned/foreign video,
no implicit deletion or background provider call. The preceding primary
raw-ID UI button is replaced by this review panel.

Official Twitch [Videos API](https://dev.twitch.tv/docs/api/reference/videos)
documents Get Videos exact ID and Delete Videos with
`channel:manage:videos`. The app intentionally limits the provider's
multi-video/editor capability to a single verified own VOD through
the separately staged media write route. Exact current connection,
actor/session/site/host and grant, strict expected snapshot, typed
confirmation, and pre-effect audit with only the logical VOD ID are
required. After the provider returns exactly the deleted ID, a fresh
exact read must demonstrate its absence. Stale metadata, scope change,
foreign target or a missing/uncertain result cannot be replayed automatically.
The existing personal block-state exact response parser remains bounded,
and the new destructive response uses the same bounded parser. No video
title, private data or provider response is stored in this audit.

Disposable SQLite route and actual bundled Workerd D1 tests use two
different creator accounts with colliding synthetic video IDs, verify
distinct own metadata, typed confirmation, copied session, wrong target,
no duplicate effect, exact provider deletion result/absence and audit.
Both real mobile Chromium creator shells verify library selection only
fills the ID, explicit preview, typed exact phrase, stale/foreign and
uncertain rejection, failure to repeat and no cross-tenant changes.
All provider effects were local mock responses. **No actual video deletion,
new owner consent, account setting, fee, schema or readiness flag change.**

Final exact source tests: backend 832/832, expanded Helix and tenant
routes 283/283, additional OAuth/ownership/chat transport/integration
contracts 52/52, actual bundled Workerd/D1 20/20, Chromium 171/171 plus
managed subset 5/5, WEB013 169/169, TypeScript, migration safety, Wrangler
dryrun, canonical 22 tests and 396 trace mappings PASS. The exact
coordinated candidate preserves the preceding #32 source release and
parallel documentation-only Editor closure; runtime/test files are
byte-identical to this tested candidate, and the merged plan/trace
checks PASS.

Preceding #32 runtime `818c585fc7e57a567a1f1c4b85e379f4c7c2a09d`
Cloudflare build 434eeeba-352b-4a99-b286-2435216cd32c successful,
deployment b218eab8-8927-4535-9d6c-93624e0df92a, version
c1f87001-b47e-4741-9d5d-2ce75da2fc32 at 100%; health and all four changed
JS/CSS asset hashes match. D1 read-only: ledger83, absent review-only
0083/effect objects, zero native/command/stream receipts, draft21,
activation draft6/version10, auto consent null and queue0, 883 reads / zero
writes. Mutation readiness absent. #30 and #31 all six hosted checks PASS.
No actual video deletion or account setting was performed.
