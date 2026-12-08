# D-06 / WEB-020 Forms — published revision and file lifecycle fence

Date: 2026-12-08. Scope: editor Forms public visitor runtime and server, not a feature-wide or production acceptance claim. Implemented in the working tree; no migrations or new dependencies, no production data writes or deployment.

## Completed behavior

- Form submission admission and its D1 write batch now fence on the active site, exact published/non-archived page (including its revision and binding snapshot), and exact published/non-archived form definition/version. A revoked publication returns HTTP 409 `FORM_PUBLICATION_CHANGED`, with no new submission accepted. A draft-only Save leaves those published snapshots intact; the existing same-key committed submission replay is still scoped to the matching immutable publication.
- Upload reservations use the same publication fence before writing R2, and verify it again after R2. If publication changes mid-write, no usable token is returned; the reserved private metadata/object remain subject to expiry cleanup. A wrong or missing loaded version is denied before an upload is reserved.
- The public renderer captures the form revision returned by GET and sends `X-Form-Version` with public submit and upload requests. The server requires the exact canonical version (missing, invalid or mismatching version is rejected with a refresh prompt). A visitor with an old open tab cannot inadvertently accept a newer privacy policy. The explicit refresh/re-review error retains current form inputs; it does not claim success or auto-submit. Versionless legacy/cached clients must refresh before they can submit or create an upload; this intentional safety behavior prevents unrecorded consent to current terms. GET and scoped bearer cleanup remain available under their existing rules.
- A pending upload discard first atomically makes the token non-bindable using a scoped D1 update with `RETURNING`, and deletes the private R2 object only after winning that claim. If submission won first, discard cannot delete its attachment. R2 deletion failures preserve an expired, non-bindable row so cleanup can retry. SQLite date normalization handles both newly stored database-format timestamps and historical ISO timestamps on the same UTC day without a lexical-comparison loophole.
- Browser fixtures now include and/or enforce the loaded version contract, including the end-to-end Form Save/Publish + page Save/Publish flow fixture.

## Verification

- PASS — `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/forms-routes.test.js tests/forms-public-uploads.test.js tests/forms-retention.test.js`: 74/74. Covers draft isolation, page/form revocation while requests are in flight, binding rewrite, inactive site, separate tenant unaffected, stale/missing/malformed loaded revision, same-key retry, both discard/submission race winners, failed R2 cleanup, historical timestamp expiry, and bearer scoping.
- PASS — `npm run test:forms`: 105/105.
- PASS — `node --check` on the changed public renderer and all three touched browser fixture/test files; `git diff --check`.
- BLOCKED before browser runtime — `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-form-public-page.test.js tests/browser/editor-forms-uploads.test.js`: local Chromium launch unavailable; discontinued the fixture run. The new old-open-tab test explicitly checks 409, preserved input, fresh unchecked consent after reload, and success only after accepting the new published terms. Chromium proof remains required in CI or an environment with the installed browser. The existing editor workflow already runs unit Form tests, public upload tests, public Form browser tests, and publication-flow browser tests.

## Boundaries

No claim that all Forms or Visual Editor features are complete. Existing external webhook/provider, broader application lifecycle, and production acceptance gates are outside this slice. No release, live mutation, or production verification was performed.
