# BR-11 exact now-playing title consent (source candidate / runtime OPEN)
0126 review-only independent explicit title consent for exactly one prepared
own OBS/private grant, original actor/session/host, at most grant expiry (10m),
append-only CAS/quota and revoke. Separate readiness flag remains absent.
Public custom/hosted-slug JSON returns only title, explicit
`browser_reported_playing` status and bounded validity; no requester, media,
URLs, credentials, IDs, position, or physical audio claim. Current rights,
exact consent, original actor, token, transport version, latest fresh playing
browser report and public scope are required. Pause/ended/error/stopped,
revocation, expiration or superseding grant fail closed. No actual settings,
provider, playback or migration applied. No-code and visitor visual surfaces
are next source work.

Final jointly tested exact source tree a3ca2c39ee0e425bbbdae72c8e389ba5e42bfda9
(local 2577277890a2f004ca7a4d64a2f5eda3ed9ef436): 968 backend, 306 helix, 133 extra, 170 web013, 73 worker, 251 browser = 1901/1901 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0125–0129 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.
