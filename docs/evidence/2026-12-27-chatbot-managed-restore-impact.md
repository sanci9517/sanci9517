# BR-02/16 — Managed command release comparison and restore impact

The exact saved-draft versus managed-command-release projection reports
both added and removed optional fields, not just keys present in the new
draft. A removed disclosure, argument rule or public-list opt-in is now
visible by field name without revealing the prior template or other content.

The same existing authoritative restore guard remains unchanged:
restoration is only a revision-fenced new saved draft, never activation,
and it cannot remove/disable dependencies or alter unrelated settings.
When restoration is blocked, the read-only response now explains up to
50 unique logical timer, flow and command issues (missing or disabled
reference, unsupported dependency, incompatible timed reply, or
unmatched action-only flow), with a truncation flag and generic fallback
for other configuration conflicts. No template, raw provider identity,
credential, or outside tenant data is supplied. The existing tenant
authorization and exact snapshot/CAS checks remain in force.

Both creator admin shells expose the managed release comparison and
explicit confirmation for draft-only restore. The first site's separate
legacy/private configuration comparison is not conflated with a managed
bot release. Dirty local drafts block restoration; changed revisions,
scope loss and page lifecycle invalidate the selection; no automatic
fetch on mount or implicit activation. A concurrently edited local draft
is not overwritten by an authorized server-side restore.

Disposable SQLite route and real Chromium fixture tests verify removed
optional fields, exact dependency diagnostics, tenant isolation, no
writes on blocked comparison, manual confirmation and preservation
of the other modules. No user/account settings are changed.

Final coordinated source verification with the exact preceding
self-followage release and independent Editor Escape commit preserved:
backend 832/832; bundled Workerd/D1 18/18; Chromium 169/169 plus managed
subset 5/5 and legacy history 3/3; WEB013 169/169; TypeScript, migration
safety, Wrangler dryrun, canonical 22 tests and 396 trace mappings PASS.
The initial pre-coordination TypeScript issue was a nullable revision
annotation after validated decode; corrected and full exact suite passed.
An intermediate run was superseded by the parallel Editor commit,
with its partial metric preserved. The final source combines no Editor
changes from this workstream, and the preceding final evidence-only
files were preserved without altering tested runtime bytes. No settings,
provider consent or real effects were changed.

Preceding exact runtime `2bcc06ffed487d59edbe6ecc6ca1d8da9577569f`
Cloudflare build 1f984c81-cb72-4e95-a056-c46412a74051 successful,
deployment 27a0190f-1d8a-4658-a1c6-59b44b330afa, version
7209b9ed-ac12-43bd-8190-33290d2792b4 at 100%; health and all five changed
public JS asset hashes match. D1 read-only: ledger83, review-only 0083
absent, effect objects/native/command/stream receipts zero, draft21,
activation draft6/version10, automatic public metric consent null and
queue0, 883 reads / zero writes. Mutation readiness absent. Account
settings remain paused.
