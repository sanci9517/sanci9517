# BR-12 private TTS speech preparation / source candidate / runtime OPEN
0131 review-only exact human-approved candidate and text digest, current
admission/profile, original creator actor/session/host, existing OBS token
hash and grant-specific server UUID. Explicit preparation/revoke, at most 60s
and never beyond candidate/admission/token expiry; one candidate cannot be
prepared twice, at most one active grant. No text projection, speech, claim,
provider, points or public viewer data. A later one-shot claim and local-only
browser speech are separately gated. Active grant becomes invalid on human
review revocation, expired token or changed admission/profile/session. Source
only, no production settings/migrations/actual speech.

Final jointly tested exact source tree 1ea6bc5c4d38bf1664c0ecc35bf7b9c57ec1daa6
(local 99224eeaf400ebde1bee81b109bc4bd123dbbd5e): 974 backend, 306 helix, 133 extra, 170 web013, 73 worker, 255 browser = 1911/1911 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0130–0132 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.
