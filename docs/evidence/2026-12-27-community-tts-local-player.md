# BR-12 local-only one-shot OBS TTS / source candidate / runtime OPEN
Exact separately consented speech grant; admin no-code explicit selection of
human-approved candidate, preview/confirm, readback and revoke; one-shot
request to same-origin bearer-only claim endpoint. Client validates exact
metadata/claim/body and only a localService voice matching chosen locale and
optional name. No remote fallback, no speech if mute/zero volume, existing
alert speech busy or local voice unavailable; volume capped by overlay volume.
One attempt per server grant UUID, no replay after uncertain delivery; revoke,
expiry/stale/network/hidden/mute clears and cancels. No automatic arbitrary
chat, no private text public overlay caption, no actual production voice or
settings. Chromium tests mock speech, synthetic approved text only.

Final jointly tested exact source tree 1ea6bc5c4d38bf1664c0ecc35bf7b9c57ec1daa6
(local 99224eeaf400ebde1bee81b109bc4bd123dbbd5e): 974 backend, 306 helix, 133 extra, 170 web013, 73 worker, 255 browser = 1911/1911 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0130–0132 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.
