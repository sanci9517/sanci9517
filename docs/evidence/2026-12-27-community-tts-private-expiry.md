# BR-12 private TTS admin expiry / source candidate / runtime OPEN
At the next candidate expiry, the review snapshot, viewer identifiers, text,
selection and pending proof are cleared, not retained in the DOM or app array.
Explicit manual reload is required and an already expired readback is rejected.
Approved speech selections drop expired rows from memory and DOM; proof clears
and the known grant remains independently revocable. No automatic server
read, delete, settings change, speech or production data access.

Final jointly tested exact source tree 3b2f7f2f5b3487521dc3d16d15a5b61b91733cbe
(local 69895f9e94719884f435177a3f420b368fdf9a1e): 974 backend, 306 helix, 133 extra, 170 web013, 73 worker, 259 browser = 1915/1915 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from existing schema, flags and account
acceptance. No production settings, provider operations, playback or speech.

Reconciled to the exact remote Codex descendant 3517dff8aa88570d1acd55964add7da3e99eb35c
without modifying Editor source. The reconciled runtime tree a3d5adf2dc83418dbe9936389f67641b7be40e24
differs from the prior full-suite tree only by the six exact Editor files and
regenerated traceability. The bundled Worker SHA-256 is byte-identical:
b7fd5b143dcdbb86464eeb785b34dcc7086f1524c8f0f1795c383bcf3ec24d4e.
Reconciled TypeScript, migration safety, canonical 22/396, dry-run and all
seven affected real Chromium tests passed. No live speech, grant or settings
change performed by the source release.
