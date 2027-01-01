# D-06 Rich Text and authored-content browser evidence (local)

**Scope:** focused synthetic Chromium checks for Rich Text draft persistence and public projection, plus the neighboring authored-content Inspector/save/publication regression. This is a local test result, not production or owner acceptance. D-06 and INS-01 remain OPEN/PARTIAL; no acceptance ID is promoted.

## Exact source and runtime

- Candidate source: `12d869b25b60542cbc9864a3b1fbd4547d3f19c2` (`v2/foundation` parent `282252b7104a0522e3c06efe039aa25a9165d8bf`, followed by local TEN-10 and PUB-08 candidate commits).
- Node: `v24.19.0`.
- Chromium: `/usr/lib/chromium/chromium`, `154.0.8037.57`.
- The candidate worktree used a temporary `node_modules` symlink to the existing workspace install. The symlink was removed after each run.
- Both browser fixtures bind only to `127.0.0.1` and use synthetic in-memory route responses. No production D1/R2 or public page was accessed or changed.

## Rich Text Save/reload/Public projection

Command:

```sh
CHROMIUM_PATH=/usr/lib/chromium/chromium node --test --test-concurrency=1 tests/browser/editor-richtext-save-publish.test.js
```

Result: **2/2 PASS**, 32.55 s total.

- `actual Inspector keeps unsaved Rich Text through Ctrl+S, reload and separate Publish` — 29.98 s. Checks draft-only Save, re-open/reload, formatting and link persistence, explicit Publish, anonymous public Rich Text projection, and that Canvas-only editing does not Save/Publish implicitly.
- `corrupt saved Rich Text rows and inline values do not abort the public page` — 1.61 s. Checks malformed persisted Rich Text does not throw and valid following content still renders.

## Neighboring authored-content lifecycle

Command:

```sh
CHROMIUM_PATH=/usr/lib/chromium/chromium node --test --test-concurrency=1 tests/browser/editor-content-system.test.js
```

Result: **2/2 PASS**, 162.91 s total.

- `typed authored elements survive Inspector edits, reload and separate Publish with real accessible content and interactions` — 153.97 s.
- `adjacent repeater insertion and duplication preserve draft order, history, media references and separate publication` — 8.09 s.

These two broader authored-content cases supplement the Rich Text-specific pair; they are not counted as Rich Text-only cases.

## Acceptance boundary

The local cases verify the covered synthetic Editor/public lifecycle only. They do not prove complete public property parity for every own QA content/style, two-Creator acceptance, physical device/screen-reader behavior, production behavior, hosted CI for this candidate, or complete INS-01/D-06 acceptance. `feature-acceptance.json`, the canonical cursor, production Worker, production D1/R2, and all published assets are unchanged.
