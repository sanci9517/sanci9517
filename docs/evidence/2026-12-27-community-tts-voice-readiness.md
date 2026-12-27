# BR-12 private local voice readiness before one-shot claim / source candidate
The authorized OBS polling projection adds the selected language and a per-grant
SHA-256 match hint for an explicitly selected local voice, or null for a language-
only selection. It returns neither the configured voice name nor viewer text.
The browser compares only local voices, never uploads its voice list, and does
not consume an irreversible one-shot receipt when the selected language or
name is unavailable. Rechecks after asynchronous matching and after the
one-shot response fail closed on withdrawal, expiry, mute, mismatch or duplicate
delivery. Old client/server projection mismatches deny rather than consume.
No new migration, activation, remote voice, speech output or browser telemetry.

Focused tests: 21 backend unit, five genuine Chromium (mocked speech, no audio),
one actual bundled Workerd/D1 two-Creator signed lifecycle; all PASS.
TypeScript, 22-plan/396 trace, migration gate and Wrangler dry-run PASS;
full joint tests and deployment still OPEN.

Exact joint full runtime tree ed802fa4a117ae6780310f2667a052d4314dfaaa (local 62e2785e3725af99a86f62ee674c8415f2505b1c): 978 backend, 306 helix, 133 extra, 170 web013, 73 worker, 264 browser = 1924/1924 PASS executions, including 18 repeated transport checks. TypeScript, migration safety, Wrangler dry-run and canonical 22/396 trace PASS. Production/source deploy evidence pending.

Reconciled integration: worker bundle equivalence verified, exact changed Editor files preserved; voice fixture clock race fixed only in test. Ten repeat checks and seven focused browser checks passed. Joint receipt-status candidate adds separate admin-only durable claim observation. Production rollout pending.
