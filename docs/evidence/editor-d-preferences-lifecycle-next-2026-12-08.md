# EDT-044 / Visual Editor D — personal alignment preference lifecycle

2026-12-08, local implementation from repository baseline `65234923`.
This closes the verified grid/snap/guides account-sync gap recorded in the
EDT-044 canonical 2026-11-21 notes. It does not certify the full EDT-044,
Editor D, device testing, hosted CI, or deployment.

## Verified implementation

- Previously the real canvas grid, snapping and guide preferences were stored
  only under an account-specific browser storage key. They now use the same
  authenticated `/api/admin/editor/preferences` API and existing
  `editor_preferences` row, independently of favorites, viewport, panels,
  layout and per-page layer navigation. No migration or external dependency.
- Strict version-1 `canvasAlignment` complete value (three booleans and
  integer grid spacing 4–64 CSS px), nullable only in the GET projection for
  missing/unconfigured data, distinct revision, and atomic field-level CAS.
  Owner is returned in the server projection; account- or revision-mismatched
  writes fail closed. Explicit reset persists defaults, not a null/deleted
  field. Independent preferences commute; corrupted/unknown fields cannot
  leak into the normalized value.
- New shared account controller reads existing owned local preference once,
  migrates only a valid previously saved cache to a verified unused cloud
  field (null/revision 0), hydrates a clean device from the same account,
  retains a local fallback for storage/API failures, and serializes rapid
  edits against current acknowledged field revision. Conflict or uncertain
  mutation does not auto-retry, rebase or overwrite the remote value. It
  retains the local view with explicit reload guidance. Stale async responses
  from an earlier owner/ticket are ignored; owner mismatch or revoked session/
  membership clears the prior display and blocks further writes.
- UI uses existing canvas alignment tools, accessible live sync status, reset
  and local-only fallback. Account sync has no Page Model operation, revision,
  Save, Publish, or shared template mutation. Aspect-ratio lock remains
  session-only as documented. Existing viewport/dock/favorites preferences
  remain independent.
- Route's actual SQLite read/write now requires the still-current actor's
  session, user and site membership/role, including verified domain binding in strict tenant mode (legacy default-only role path
  remains as existing), not solely the early route check before body parsing.
  Read projection rechecks actor after querying. Session/role revocation
  or domain verification withdrawal between initial authorization and mutation prevents preference insert/update.

## Local verification

| Gate | Result |
| --- | --- |
| SQLite route: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-preferences-route.test.js` | 20/20 PASS |
| `node --test public/editor-v2/tests/canvas-alignment-account.test.js public/editor-v2/tests/canvas-alignment.test.js` | 14/14 PASS |
| `npm run typecheck` | PASS at slice time |
| JavaScript syntax / `git diff --check` | PASS at slice time |
| Real Editor Chromium regression `tests/browser/editor-workspace-appearance.test.js`, named EDT-044 canvas alignment account sync | BLOCKED at launch, system wrapper cannot find `/usr/lib/chromium/chromium`. Hosted regression retained; not a browser PASS. |

SQLite tests cover two users and two sites, rejected cross-site route access,
strict invalid values, missing revision, sign-in identity changes, real origin-bound v2 copied/forged-session rejection, same-field
conflict, independent-field concurrent writes, reset, no Page Model revision
writes, and mid-flight membership/session/domain revocation. Controller unit tests
cover independent caches, clean-device restore, owned-cache migration,
no write on a clean initial profile, rapid CAS, conflict, unavailable/malformed
responses, stale hydration/tickets, in-flight switch, and denied roles.
The actual browser test fixture adds colliding logical document/page IDs in
two separate origins, clean browser device, real tools and reset, stale
second-device conflict and account switch/revocation rejection.

No real account preference, production database, R2, provider scope, or
deployment was changed by this local slice. Full acceptance is OPEN; manual
and physical-device acceptance remain DEFERRED according to AGENTS.
