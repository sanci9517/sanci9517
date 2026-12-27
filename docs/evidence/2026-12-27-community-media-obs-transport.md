# BR-11 exact desired OBS own-media transport (source stage)

0122 review-only append-only desired transport. Explicit start, pause,
resume, stop, skip and volume, exact latest grant/version and current
initiating actor/session/token; safe emergency stop even if grant expired.
Server computes bounded requested position, no actual playback claim and no
automatic next request. Separate owner no-code preview/confirm; existing
OBS authenticated snapshot shows only requested status, expires/revokes.
No content fetch or provider action from these controls. Production
schema/readiness and real account/OBS acceptance still OPEN.

Final jointly tested exact source tree 40297730d2ea3b2ab78376b0fe2c8c727436ece3
(local 8f9c5d498e521a857001e2b447e6cc960ae12409): 953 backend, 306 helix, 133 extra, 170 web013, 70 worker, 243 browser-exact = 1875/1875 PASS.
TypeScript, migration safety, Wrangler dry-run, canonical 22-plan/396-ID
trace and diff checks PASS. Source-only release remains separate from pending
0119–0122 schema, flags and account acceptance. No production settings, provider
operations or real media playback changed.
