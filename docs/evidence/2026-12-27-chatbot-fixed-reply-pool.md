# BR-02/03 — Fixed Creator-authored literal reply pool

A command can now store an immutable 2–20 item literal reply pool, each
1–120 Unicode codepoints, canonical NFC, no duplicate (case-insensitive),
control/bidi, slash command or template syntax. Exact
`{{random.choice}}` template, no argument input, paid action or external
provider dependency. Existing viewer-supplied random.choice remains
unchanged. An explicit no-code panel in each admin shell previews the
exact lines and applies/refactors only a disabled local draft. Ordinary
Save and separate activation are unchanged. The fixed pool is copied as
part of the existing immutable command snapshot; each signed command
uses one bounded unbiased sample, verifies membership before rendering,
never substitutes viewer arguments, and retains existing cooldown,
deduplication and dispatch fences. The simulator uses the first literal,
not a real random send; both managed and private bot engines tested.
Timer/flow references and public metadata opt-in are rejected for this
command-specific data. Portable V1–V3 explicitly skips such records
instead of converting them into viewer-controlled random choice. This is
not a global quote database, chat-admin quote mutation, or portable V4.
No schema, new scope, paid service or actual owner draft changes.

Focused compiler/SQLite/portable 3/3, private runtime two-creator 1/1,
real mobile Chromium both shells 1/1, actual bundled Workerd/D1 two-creator
signed managed runtime 1/1. All provider sends are isolated mocks. Typecheck
and safe source dry-run pass.

Preceding #37 manual Whisper exact live proof: GitHub
e5a67e15d1f994abe29d72aea0e2f2262edd168f, Cloudflare build
fdea0744-9c10-42e3-8c4a-b0f055e44306, deployment
70d8a948-f089-451a-8665-22868a8ddc24, version
2ee4b117-397d-4211-9064-d08355980367 100%; health and all four changed
JS/CSS assets matched SHA-256. D1 883 reads / zero writes and mutation
flag absent, no real consent or private message sent.

Final exact local acceptance: backend 836/836 (including private runtime
and portable fail-closed), Helix 287/287, extra 52/52, actual bundled
Workerd/D1 25/25, real Chromium 174/174 plus managed-admin 5/5, WEB013
170/170, typecheck, migration gate, safe source dry-run, canonical plan
22/22 and 396 source mappings. Zero failures or skips in final suites.
An obsolete exact cache-version assertion initially failed; updated to
the new shared argument dialect, then re-ran the complete backend PASS.
No runtime source changed after the local source acceptance.
