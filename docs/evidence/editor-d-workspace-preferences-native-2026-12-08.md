# EDT-044 / Visual Editor D — restored personal preference fence and native grid spacing

2026-12-08. Local implementation, baseline `b1c51367eb63155638c41b843e1ea8aa5c377148`. The canonical `EDT-044` item remains **OPEN** until all acceptance evidence is available. This is additive implementation and regression repair, not full Editor D acceptance.

## Source audit and repair

- Source comparison of `9c2b4492` (personal alignment lifecycle), `daa8290e1c7345271afb131e0c5d8eac439314be` (template preference lifecycle), and the current baseline exposed an actual integration regression: the template lifecycle had overwritten alignment preference handling, the `ownerUserId` response projection, and the final SQL authorization fence. Earlier evidence for alignment had consequently no longer described the running route source. The client already depended on those fields and the shared contract; this was not just a missing test.
- `src/routes/admin/editor-preferences.ts` now retains **all six** fields together: palette favorites, template favorites, recent templates, workspace (appearance/dock/device/zoom/custom widths), per-page layer-tree state, and canvas alignment. Each has its own CAS revision. Both template arrays and their existing bounds remain intact. Missing alignment remains null with revision zero on legacy rows; valid existing alignment is recovered. Responses for GET, successful PUT and revision conflicts echo the authenticated account owner. A stale or wrong owner cannot read another account through the write response.
- The actual SQLite read/upsert is again fenced by the live session hash, expiry, active user and required role/membership. Strict tenant mode also verifies host/site binding and current verified-domain state where required. The result projection rechecks the actor after the read. The legacy default-site-only authorization path remains existing behavior. Tests cover two distinct users and sites, including colliding logical page IDs; this deliberately retains the existing account-keyed preference storage design, not a new site-specific storage model for the same account.
- Independent field writes commute; a stale revision in one field of a multi-field request rejects the entire write. Complete object snapshots (`workspace`, `layerTreeByPage`, `canvasAlignment`) replace the previous value rather than preserving stale deep keys. In particular removing optional custom viewport widths/dock metadata is now actually representable. `Number.MAX_SAFE_INTEGER` cannot be used as a revision base that would create an unsafe successor. No schema migration, new dependencies or changes to Page Model/Save/Publish.

## Native authoring workflow

The existing alignment popover previously displayed only the current grid spacing. It now has a labeled number input with Apply, Enter, a visible/accessibly announced validation message, explicit reset, and scoped 44-pixel touch-sized controls. Valid integral CSS-pixel distances 4–64 are persisted through the existing account alignment controller and its CAS lane. Invalid values never reach the controller; applying the current value is a no-op. The canvas CSS grid spacing and snap geometry share the account preference immediately. Hydration, clean-device restore, explicit reset, conflict/local-only fallback, account switch/revocation and disabled controls follow the existing alignment lifecycle. Changing this preference neither saves nor publishes page content. The aspect-ratio lock remains session-only.

## Executed verification

| Gate | Actual result |
| --- | --- |
| `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-preferences-route.test.js` | **26/26 PASS**, actual SQLite database fixture. Five earlier alignment/authorization regression cases restored, four new combined-field/whole-value/post-read revoke/overflow cases added. |
| `npm run test:editor:preferences` | **PASS**, 26/26 route and 3/3 template preference cases. |
| `node --test public/editor-v2/tests/canvas-alignment.test.js public/editor-v2/tests/canvas-alignment-account.test.js` | **16/16 PASS**, including strict new numeric authoring validation and concurrent logical geometry work present in the checkout. |
| `npm run typecheck` | **PASS** (`tsc --noEmit`) at slice time. |
| `node --check public/editor-v2/app.js`; `node --check tests/browser/editor-workspace-appearance.test.js`; scoped `git diff --check` | **PASS** at slice time. |
| `CHROMIUM_PATH=/usr/bin/chromium node --test --test-name-pattern='EDT-044 (canvas alignment account sync\|grid spacing input)' tests/browser/editor-workspace-appearance.test.js` | **BLOCKED** before assertions; `/usr/bin/chromium` wrapper cannot execute `/usr/lib/chromium/chromium` (exit 127). Not a browser pass. |

New actual-browser fixture assertions cover invalid spacing with no preference revision, keyboard Apply, CSS runtime spacing, independent account defaults, clean-device restore, idempotent Apply, reset and blocked owner change without page writes. Another actual-browser fixture tests 390×844 touch viewport controls for 44-pixel size, popover containment/visibility, reachability above the action bar, touch Apply and account persistence without page writes. Both are retained for hosted CI, not verified here. Browser fixture servers emulate the authenticated preference endpoint; the route's actual SQLite authorization and CAS are covered separately above.

No new cost, migration, production mutation or dependency installation was performed by this slice. No hosted CI or production result is claimed here; parent integration owns runtime cache version closure and release gates. Physical/manual device acceptance remains deferred, per repository policy.
