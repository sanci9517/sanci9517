# BR-11 exact browser report client / source candidate / runtime OPEN
Only exact separate report readiness advertises client observation. Native
playing/pause/ended/error or local failure event is mapped to bounded state
and position; one version/state report at a time, fresh heartbeat at 12s only
while exact current player state persists. No automatic retry of uncertain
operation or query credential; bearer-only same-origin canonical POST. Hidden,
revoked, stale and stopped states clear/abort reporting. Admin manual load
shows fresh browser observation separately from requested transport; expires
at server-bounded validity and clears on a new command. Not evidence of real
audible playback; local synthetic silence fixture and mocked hardware only.
No external provider/account/settings/production DB change.

Final jointly tested exact source tree a3ca2c39ee0e425bbbdae72c8e389ba5e42bfda9
(local 2577277890a2f004ca7a4d64a2f5eda3ed9ef436): 968 backend, 306 helix, 133 extra, 170 web013, 73 worker, 251 browser = 1901/1901 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0125–0129 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.
