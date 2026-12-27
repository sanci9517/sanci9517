# BR-02/03 — Portable V4 fixed Creator reply pool

Existing V1–V3 files remain byte-compatible in structure and import
behavior. V4 extends the ordered V3 graph envelope with an explicit
per-command `replyPool` field (null or a valid 2–20 item literal array)
while preserving typed argument policy. The lowest required format is
chosen automatically: any replyPool source record, even malformed, uses
V4; older export versions explicitly skip the record rather than
downgrade it to viewer input. V4 exact schema, shared pool validator,
null/absent distinction, exact template, no argument-policy coexistence,
no public-list opt-in copying, no internal IDs or state, no cross-bundle
timer dependencies for pool commands. Legacy V1–V3 and ordinary arguments,
graph order, dependencies, collision/size/stale gates stay intact. Import
appends new disabled local rows only, Save and activation remain separate.
Both admin UI help and file naming account for V4. The owner-authored
literal text is part of the selected local export; it is not sent to
external services. No settings, live chat or actual owner draft changed.

Focused portable contracts 34/34, real first-to-secondary mobile Chromium
download/import and persisted disabled Save 1/1, actual bundled Workerd/D1
two-Creator target-only disabled Save 1/1, no provider actions, safe source
dry-run passed. Global quote CRUD/live acceptance remain open.

Preceding #38 fixed reply pool verified exact live source: GitHub
e06a7e2ccd32f3d0e3da5b6b29c8312c334e3fc7, Cloudflare build
79c9f2e5-dee7-466b-ba26-9e09231b9d6f, deployment
ca6cc68c-5036-499a-b990-001caccc6781, version
a4c181f0-31c1-4fe5-8c6e-d66a2e6c3548 at 100%; health and all five
changed public JS assets matched exact SHA-256. Production D1 883 reads /
zero writes, named-counter mutation readiness absent. No real owner draft
or active bot changes.

Final exact local acceptance: backend 837/837, expanded Helix 287/287,
additional OAuth/ownership/transport/contracts 52/52, actual bundled
Workerd/D1 26/26, Chromium 175/175 plus managed-admin subset 5/5, WEB013
170/170, typecheck, migration gate, safe source dry-run, canonical plan
22/22 and 396 source mappings. Zero failures or skips.
