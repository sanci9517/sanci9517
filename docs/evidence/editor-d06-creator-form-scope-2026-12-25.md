# D-06 / WEB-020: registered Creator public Forms scope

## Acceptance
Previously a path-based Creator snapshot called the default platform host's general Forms API, which correctly rejected the foreign tenant. The same published Form already worked on a verified custom domain. Deliver the entire registered-path visitor flow without relaxing ordinary host resolution, exact publication or tenant boundaries.

- Exact `/creator/{registered-slug}/published-forms` GET/POST and `/published-form-uploads` POST/DELETE on the configured HTTPS platform origin, active registered site, strict query shape and methods. Scope is never supplied by a form, page or query parameter. Existing site-specific verified-domain route remains unchanged.
- Verify registered site slug, registration audit, active platform host and verified domain where required on the binding reads, final read, replay, submission/metadata/rate-limit write fences, and atomic pending-token invalidation. The exact existing page/form revision, consent, idempotency, rate-limit and private R2 attachment checks remain. No stale token, no foreign R2 delete; ambiguous writes remain bounded for retention.
- Renderer chooses the validated Creator scope for all public Form requests including upload and discard. Missing scope fails closed; preview never invokes public Forms. Creator CSP grants only the two exact published paths for a bound form. Both renderer entrypoints cache-busted.
- Production preflight SELECT: 45 pages/40 published/47 media/1 WOFF2/0079 marker 1/0 submissions; 0033 upload table and migration ledger marker both present. Zero writes. No migration or production user/form submission is needed.

## Release state
Exact runtime released and confirmed; see production and CI evidence below. D-06 / WEB-020 not certified wholesale. All mutation tests use isolated synthetic data only.

## Local evidence
- Editor 805/805 plus template/preferences/subreaper auxiliary checks. Forms contract/service 121/121; exact final Forms upload and route suite 78/78 (including 21 upload tests: stale slug, revoked host/registration, remap before metadata and during R2, atomic submission and discard).
- Actual isolated Worker/Miniflare D1/R2 and two synthetic Creator accounts: no-code palette/Inspector, Form publish and Page Save/reload/separate Publish. Private preview inert and anonymous draft denied; verified custom-domain and registered path form state checked at 1366/768/390 px. Real browser upload+submit per site, idempotent retry, exact D1 form/page/version/consent record and private R2 attachment, direct pending discard, wrong token/foreign slug/default host/duplicate query/foreign host denials. Attached file cannot be discarded. Combined native and live path tests 2/2. Test-only schema installation from existing production-pinned migration, no live data changes.
- Public Forms Chromium regressions 37/37 including stale consent, duplicate sends, responsive preservation, conditional uploads, validation, and preview isolation. Early replay probe duplicated case-insensitive Origin headers in its fixture (403 correctly); fixed the fixture to set the single canonical origin, not runtime security.
- TypeScript, migration safety gate, plan contract 22/22, source mapping 396/396, pinned Wrangler dry run, diff check PASS.
- Renderer SHA256 `1b6692f4a0f1f07fe638d4cfa2c776c1160941c3ef85ef26991e34a2b16da482`; static visual-page template `a8488a4ab8c2d4a0231f81a596f9b51476836f02bfae17f20de8078117c0128d`. Exact Worker-served template hash checked after build.

## Exact production and hosted CI — 2026-12-25 18:06 CET
- Runtime `6db8c6817e6d9164039f3ecfddeff3e71c319b36`, exact tree `dd67211a666406a3032bcee253f036a7b80acd79`, parent `f13e26b3a844151ee1be9fd69034cace7dfee0a7`; normal fast-forward.
- Exact Cloudflare build `24fe535f-d0b7-46b5-a001-ec2b6236c0e0` SUCCESS stopped 16:56:34.833Z; deployment `b9956ee4-52ef-44ce-bda4-afc58cdd3cd7`, version `d7da8395-ac88-4085-801c-4b09f3f97107`, 100% current at 17:06Z. Health HTTP200. Versioned renderer fetched HTTP200, SHA256 identical; /visual-page.html redirects 307 to /visual-page HTTP200, raw template SHA256 identical and creator-forms=v1 marker present.
- D1 postflight SELECT same 45/40/47/1/1/0/1/1; rows_read749, rows_written0, changes0, changed_db false. No production form submission, upload or permission change.
- All six exact-SHA workflow runs SUCCESS: [Editor](https://github.com/sanci9517/sanci9517/actions/runs/51817933322), Plan 51817933356, Audit 51817933363, F0 51817933399, Twitch 51817933295, Production Worker source smoke 51817933290. Editor all 17 jobs SUCCESS, core 160197893574 and shard11 160197893813 step 9 actually completed with both isolated Creator fixtures. No test bypass.
- Scoped visitor Form flow delivered; WEB-020 PARTIAL, broader Forms and D-06 acceptance still OPEN / NOT CERTIFIED. Next distinct batch: native YouTube video and subscriber state styles.
