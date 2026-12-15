# Creator schedule publication SQL regression — 2026-12-15

- Inspected branch head: `384193815f0ed884b46584dfcc22c767d0a9d5cc`.
- Runtime source: `94fd20704900283c6b73fb5f41d82a09151ebf5d`; unchanged by this batch.
- Tests: `tests/creator-schedule-publication-sql.test.mjs`, wired into the existing `test:schedule` artwork contract test.
- Local command: `node --test tests/creator-schedule-publication-sql.test.mjs`, Node 22.16.0, isolated SQLite fixture: 4 passed, 0 failed. Publication route source blob was checked against GitHub; read-projection SQL was reproduced from the exact-head source excerpt. The test extracts those SQL statements from the repository at execution time.
- Positive and negative cases: explicit independent publication with colliding tenant-local event IDs; draft editing does not change public snapshot until republish; denied simulated mutation fence cannot change either tenant's snapshot; withdrawal does not affect the other tenant; deleted event and malformed snapshot are not publicly visible. Notes and image IDs remain excluded.
- This is a SQL contract test with a simulated fence, not a real authentication, route, D1, or browser acceptance run. The fixture deliberately models colliding IDs even if the production schema is stricter.
- Git transport in local environment failed with DNS resolution error; full repository suite, typecheck, and Wrangler dry-run were not available locally. No runtime source, production database or deployment changed. No acceptance ID is promoted. Hosted CI must be checked separately.
- Source release's Twitch, F0, canonical plan, active-point and production source smoke workflows reported success. Editor Core for the current runtime SHA was in progress when checked. Earlier Editor Core run 49387379006 (d686676) is confirmed successful.
- Remaining: full D-06 and real two-account acceptance; test coverage does not claim public artwork or complete Admin parity. Deleted event publication sidecars are not removed by the current schedule delete path, but the join prevents their public visibility. Further cleanup requires a guarded implementation and full release checks.
