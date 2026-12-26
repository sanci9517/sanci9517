# BR-03 — explicit optional typed argument defaults

Source-only feature, no production account changes, migration, new permissions,
provider reads or external fees. A creator may explicitly assign an optional
word, bounded integer, or exact enumerated choice a literal default in both
no-code command editors. The same canonical parser validates it for Worker and
browser, rejects required-field defaults, invalid values, unknown keys,
Unicode controls, slash commands, and template-like delimiters. Defaults are
used only for omitted positional args[n] in free ordinary reply commands.
Provided invalid inputs are rejected rather than substituted. Raw args.text,
args.count, mentions, typed arithmetic and provider identity are unchanged;
no pseudo viewer identity, no synthetic provider datum, no string evaluation.
The independent timer/action and paid paths cannot use this fallback.

UI shows the omitted value in the local preview, requires explicit application
to local draft only, and preserves existing role/revision fences. Portable
v2/v3 preserve the exact validated policy and import disabled; v1 cannot silently
drop typed policy. Focused canonical, mobile both-shell and signed Worker
two-tenant tests passed; final exact cumulative suite pending.

Pre-coordination exact source suite: backend 816/816; bundled signed
Workerd/D1 15/15; Chromium full 165/165 and managed subset 5/5;
WEB013 169/169; TypeScript, dryrun, migration gate, canonical 22 tests
and 396 exact trace mappings passed. The verification-only metric measures
the final gate, not all development. This candidate is not deployed.
It must preserve the newer independent Editor release and the precise
preceding temporal-command release, including their evidence and shared
generated trace. Account settings remain paused.

Preceding temporal release `7679b1d68f5759f9efa8fc76df68ea4a668afedb`
preserved independent Editor parent `4f00d1bd...`; Cloudflare build
99b8bfb0-6312-4db5-97cd-d3d75fe0e208 succeeded, deployment
68e4a9ef-3079-4877-917b-4e704afbe424 version
3e38ee9e-5c99-4234-b3c1-490c15bf6b7a at 100%, health and all four exact
asset hashes verified. Review-only 0083 mutation readiness remains absent.
Independent D1 SELECT ledger 83, absent 0083/effect objects, no
native/command/stream receipts, draft 21 active draft 6 activation 10,
automatic public counter consent null and queue empty; 883 reads/0 writes.
The current optional-default source preserves both releases exactly;
the final preceding proof-only delta was incorporated without code changes.

Final coordinated gate: backend 816/816; bundled Workerd/D1 15/15;
Chromium full 165/165 plus subset 5/5; WEB013 169/169; TypeScript, dryrun,
migration safety gate, canonical 22 tests and 396 exact mappings all PASS.
No Editor modifications. Exact asset SHA256:
primary 3cbd43c22428be3b5cfc868f9d77d3f0b3ad4ca52a8a5e01bf96f8e84c08f660,
secondary b1f3fa8a503ffaec00f67628fd405793d511f9730c3fd032a75f7924d9f839be,
arguments 53821d4d50f5b6b2ea3dbf410671b34eb01864200974b7fc96b47142fca326ac,
portable 9a8c52c43083b1ba2256e0ee26defc8e61215437b3d6cdefcde57dd7197e046a.
