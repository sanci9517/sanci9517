# BR-11 exact private OBS native player (source candidate / runtime OPEN)
Only separately enabled, schema-checked current OBS playback readiness is
advertised. Existing 3/7-field prepared/desired status remains metadata-only.
New exact 9-field desired projection includes action and true stream readiness.
OBS loads same-origin bytes once for exact playing state with bearer header,
no cookie/query credential, no redirect, strict content-length and bounded
stream consumption. Uses native audio/video from an in-memory object URL only,
CSP media-src blob only; no external source or load when merely prepared.
Metadata duration must be finite and at most 600 seconds. Same grant updates
pause/resume and independent volume without refetch; explicit start/resume
can authorize a new attempt after a failed stream, never automatic next item.
Global overlay mute respected; expiry, malformed state, revoke, hidden page,
network error and pagehide stop audio and clear/revoke resources. Buffer already
transferred cannot be recalled, browser autoplay may deny, no audible OBS proof.
Actual local Chromium tests intercept only a synthetic silent PCM fixture and
mock physical playback; no real media playback, settings, provider or migration.

Final jointly tested exact source tree 880e0a62a5bcf5fb1cfba1857d8f919b03e8a5f5
(local 833850589fa27c19a37067a32adae4ed97dc08a6): 958 backend, 306 helix, 133 extra, 170 web013, 70 worker, 247 browser = 1884/1884 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0123–0124 schema, OBS stream/player,
flags and account acceptance. No production settings, provider operations,
media playback or public consent changed.
