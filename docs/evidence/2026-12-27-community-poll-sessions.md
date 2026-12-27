# BR-10 local non-wager poll session lifecycle (source stage)

0111 review-only separate local poll session gate: an exact latest private
draft and current Creator channel grant, one open session, explicit start
or close confirmation, frozen draft revision, 15–600 second deadline, quota,
immutable start fields and one terminal transition. Expired sessions must be
closed explicitly before another can start. No vote ingestion, result
publication, prize, wager, score, point changes or provider calls. Both
Creator admin shells and Community get a private lifecycle panel. Source
regression and actual runtime schema/readiness/consent remain separate.

Final jointly tested exact source tree d1afc921c54558eaa55fd36b1da1cc78290b728e
(local 50de00d0366dfea6f866e42ba96579d31865c1db): 932 backend, 306 helix, 115 extra, 170 web013, 67 worker, 233 browser = 1823/1823 PASS.
TypeScript, migration safety, Wrangler dry-run, canonical 22-plan/396-ID
trace and diff checks PASS. Focused display consent copy explicitly uses
aggregate results, no correctness; all 15 focused browser checks passed.
Source-only release remains separate from pending 0110–0114 schema, flags
and account acceptance. No production settings or provider operation changed.
