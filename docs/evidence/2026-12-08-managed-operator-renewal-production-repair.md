# INT-011 / 77.44.7.D — production managed operator renewal repair (2026-12-08)

**Status:** exact regression repaired in production D1; live Twitch reauthorization and real subsequent expiry/refresh acceptance remain OPEN. The central grant was not arbitrarily revived.

## Observed root cause

- Production metadata: generation 5, revision 36, status `uncertain`, last validated 2026-12-08 00:10:26 UTC, expiry 00:13:30 UTC. Cloudflare scheduled Worker log 00:15:27 UTC: `storage_uncertain`; 00:20:26 UTC onward: `operator_recovery_required`.
- The existing 0062 production trigger `twitch_managed_operator_refresh_continuity_transition` unconditionally rejected same-generation refreshing-to-ready. The currently deployed Worker deliberately retains the verified authorization generation on scheduled refresh (2026-12-07 continuity tranche); the two were incompatible. 0062 source/hash was previously unavailable and remains unreconstructed. The exact observed SQL shape is captured only as a regression fixture.
- SQLite with the observed production guards and the actual Worker store/renewal implementation reproduces GET 401 -> POST refresh -> GET validation -> storage_uncertain, then quarantine; old refresh credentials are not reused.
- New 0069 guard permits only structurally valid same-epoch refreshing-to-ready (exact revision +1, unchanged identity, newer validation, changed ciphertext, bounded expiry). The Worker still requires its private provider-proof CAS. Frozen uncertain/revoked grants cannot reopen at the same epoch. Historical generation-advancing safety and immutable old continuity evidence are retained. The channel-side verified same-grant renewal is already implemented; existing stale channel registration needs reattestation once.

## Production repair

- Exact manual-only SQL: `scripts/pending/0069_twitch_managed_operator_same_epoch_refresh.sql`, SHA256 `6fe2acf67716938b5c9c859d76aa86b64dfcb27f3322cf5502d77228ed0c47e6`. The table and existing no-delete, insertion and immutable-history guards were verified unchanged; their IF NOT EXISTS definitions make a fresh replay self-contained. The replacement v2 trigger was installed before retiring ONLY the identified incompatible trigger. No table or row deleted; no Worker code/config or OAuth scope changed.
- SELECT-only remote preflight: one site, channel connection, operator grant, registration, historical continuity row, command activation; zero timer activations, FK errors and 0069 markers. Current account usage (GraphQL) 18,518 reads and 187 writes, database 9,768,960 bytes; within documented free included quota (5M daily reads, 100k writes, 5GB storage). https://developers.cloudflare.com/d1/platform/pricing/ . No new charge/service/secret.
- Verified installed replacement exact SQL (comments normalized), old trigger absent, all other guards and historical rows preserved. Postflight same row counts, FK error count 0. Operator metadata unchanged generation 5/revision 36/uncertain. Applied ledger marker verified at 08:26:25 UTC; no Twitch provider write, credential content queried, or chat message sent.
- Existing Worker version `686827ff-a276-4051-af57-8fb646c8f479` 100% as observed 08:26 UTC; public /api/health HTTP 200 ok=true after D1 repair. Worker runtime/assets unchanged by this repair; no separate deployment necessary.

## Validation

- Focused renewal/maintenance/scheduler, command/timer, migration and store suite **121/121 PASS**, including exact legacy production failure plus repaired two successive renewals, original history preservation and forged/rollback/uncertain resurrection rejection.
- Full managed bot + chatbot server suite plus live activation contract **653/653 PASS** on corrected exact fixture schema. Two-tenant command/timer tests with colliding IDs pass; existing migration 0068 tests use the documented pre-0068 prefix of the ledger (not an assumption that 0068 remains its last entry).
- Typecheck, migration gate, diff check, master/crosswalk verification and active cursor audit PASS. No master rewrite or other feature change.
- Real Twitch OAuth re-consent required because the previous exchange may have rotated the credential before D1 rejected the commit; manual stale token revival/retry is prohibited. User must use the dedicated SanciCreatorBot account, then independently recover existing channel registration when prompted. Do not claim real renewals or two-live-tenant acceptance until observed.
