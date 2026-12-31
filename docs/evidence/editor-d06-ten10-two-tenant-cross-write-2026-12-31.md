# D-06 TEN-10: isolated reciprocal write-denial candidate

Status: **candidate evidence only; TEN-10 remains BLOCKED and D-06 remains OPEN / NOT CERTIFIED.**

## Scope

Added one focused case to `tests/web013-tenant-pages-editor.test.js`. It uses the repository's in-memory SQLite route harness and the real `adminEditorRoute` handler. It does not run a full Worker isolate or touch production data.

The case covers two distinct authorized identities on two sites:

1. The default-site administrator saves that tenant's page: **positive 1/2**.
2. The second-site editor saves that tenant's page: **positive 2/2**.
3. The default-site administrator forges a Save request for the second site's page: **negative 1/2**, HTTP 404.
4. The second-site editor forges a Save request for the default site's page: **negative 2/2**, HTTP 404.

After both own-site saves, the test snapshots both pages, all revisions, and the audit log. Each rejected cross-tenant request must preserve the complete snapshot.

## Verification

- Focused invocation: `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern="TEN-10" tests/web013-tenant-pages-editor.test.js` — **PASS**, 1 test file, 1 pass, 0 fail. The case contains 2 positive and 2 negative tenant-direction assertions.
- Full affected file: `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-reporter=spec tests/web013-tenant-pages-editor.test.js` — **PASS**, 1 test file, 1 pass, 0 fail.
- Repository suite command: `npm run test:web013` — migration safety gate **PASS**; local multi-file Node run stopped after no output while the first Miniflare HTML-parser test remained active. This is not a full-suite pass and was not retried.
- On exact candidate SHA `a11a0fbae2c861fdba6b75e9e8c2310cb6a1bdf5`, the F0 baseline workflow `53047012896` ran `npm run test:web013`: **182/182 PASS, 0 FAIL**, with this TEN-10 test recorded as test 131. Editor Core `53047012888` (attempt 2), Canonical Plan `53047012961`, and Twitch Integration `53047012883` all completed successfully on the same SHA. Editor Core's first attempt had one preference-debounce PUT race in shard 0; the single failed-job retry passed the same 30-test file 30/30.
- The latest branch base `014551b0915f7077c789f9a909a6454a0c069f9c` was verified from GitHub. Its target test file is byte-identical to the local unmodified test baseline; its later evidence-register content is used as the base for this TEN-10-only row update.
- Plan contract — **PASS**, 396 stable IDs, cursor `77.44 / WEB-011 → 77.44.7.D`, functional acceptance remains `NOT_CERTIFIED`.
- `git diff --check` — **PASS**.

The edited test file's working-tree blob is `d4410929599cbcc4fbba72909ec5e56ea7e16b76`.

## Remaining gate

The exact candidate CI is green. The applicable full isolated Worker proof and owner-level physical malformed-write proof remain outstanding. Do not mark TEN-10 accepted from source traceability, this route harness, or broad unrelated CI alone.

No production D1/R2 operation, runtime change, deployment, or paid service was used. Cost: **0 Ft**.
