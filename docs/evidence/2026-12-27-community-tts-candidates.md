# BR-12 explicit signed !tts private candidate / source candidate / runtime OPEN
0129 review-only short-lived (15m) explicit viewer command only, after verified
own managed HMAC/site/channel and reviewed moderation/point-drop controls;
existing authored command wins, arbitrary ordinary chat is not collected.
Exact current admission/profile/channel generation and original actor session,
role allowlist, conservative text/blocked-term filter, points minimum checked
read-only in the atomic admission (no debit/earn for !tts), nonzero level
threshold deliberately fails closed until an exact level policy exists.
Immutable dedup by message/delivery, per-user/global cooldown and queue/day caps;
private admin read of active current candidates only, no public viewer list,
provider send, speech or automatic approval. Expired text never returned and
DDL permits expiry purge; bounded explicit cleanup and human review next.
Separate readiness flag absent, no production DB/settings changed.

Final jointly tested exact source tree a3ca2c39ee0e425bbbdae72c8e389ba5e42bfda9
(local 2577277890a2f004ca7a4d64a2f5eda3ed9ef436): 968 backend, 306 helix, 133 extra, 170 web013, 73 worker, 251 browser = 1901/1901 PASS
executions, including 18 repeated shared transport checks. TypeScript, migration
safety, Wrangler dry-run, canonical 22-plan/396-ID trace and diff checks PASS.
Source-only release remains separate from 0125–0129 schema, flags and account
acceptance. No production settings, provider operations, playback or speech.
