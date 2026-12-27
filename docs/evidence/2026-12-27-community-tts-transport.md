# BR-12 TTS desired transport / source candidate / runtime OPEN
0133 is review-only and separately gated. Only the same already claimed,
unexpired exact grant can be paused/resumed, with immutable bounded versions,
tenant/session/source fencing, no new speech claim, lifetime extension, replay,
provider or text projection. The local browser controls only the same active
utterance; missing support, revoked/stale state, expiry, mute, or failed request
fails closed. Pause/resume is polling-bound; no claim of audible playback.
No-code panel requires exact manual read, preview, confirm and matching readback,
with no automatic retry. Disposable signed Worker and mocked Chromium only.

Final jointly tested exact source tree 01c6c2a22f9b00e594765985189ee996385d1654
(local 14e06c18c8e95c688125ee76997fcbc7a8f304a6): 977 backend, 306 helix, 133 extra, 170 web013, 73 worker, 262 browser = 1921/1921 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0133 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.

Reconciled with the latest Codex plan-only changes and preserved six earlier
Editor-owned assets/tests. Exact runtime bundle matches the jointly tested
source byte-for-byte (SHA-256 5f3b4171a51fbe75995e40c7843f7b4b8455219515e048cef9102885f2787920).
Reconciled TypeScript, migration/22-plan/396-trace, dry-run and five focused
Chromium tests PASS. Final production acceptance remains OPEN.
