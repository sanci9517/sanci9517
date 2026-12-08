# D-06 / WEB-020 — conditional Form authoring integrity

Date: 2026-12-08. Scope: existing contextual Form editor fields, one-level choice/checkbox conditional rules, option/default synchronization and versioned Form routes. No standalone Form field Page Model nodes, new dependencies, migrations, production writes, commit or deployment in this worktree slice.

## Verified prior implementation and missing behavior

The seven contextual field starters (Input, Textarea, Checkbox, Radio, Select, Slider, File) already insert canonical fields into the selected Form draft. Submit already focuses the single Form submit-label editor instead of inserting another field. The upload feature gate, 24 total/three upload field caps, and distinct Form-versus-page Save/Publish remain in force. The existing `forms-palette-contract`, Forms route and browser suites exercise these contracts.

The conditional rule contract specifies only a nonconditional select, radio, checkbox or checkbox group from the same Form as a source. The previous server normalizer checked `source.condition` while it was still assigning normalized conditions in field order, allowing a nested chain when its conditional source appeared later in the definition. The Inspector allowed making an in-use source conditional and enabled Save even when a choice referenced by a condition was removed. Source ID/label editing left the dependent selects stale; adding choices left enabled default-value controls showing the old list if their existing default remained valid.

## Implemented

- Normalize the entire conditional-source graph before accepting rules. Reject nested chains, cycles, unsupported/missing/self sources and invalid values regardless of field order. Valid independent source/target relationships retain arbitrary author order.
- Use matching Inspector preflight so an otherwise editable draft with a stale conditional choice cannot Save or Publish. Mark invalid source/value controls with `aria-invalid` and give an accessible explanation; preserve the authored condition rather than silently substituting different logic.
- Prevent a source with existing dependents from becoming conditional until those rules are removed or redirected. Refresh dependent source/value choices in place as IDs, labels and options change; reject conflicting or empty source IDs when they would compromise dependency identity.
- Refresh selected-choice and checkbox-group default editors when option lists change, preserving remaining choices and exposing new ones. Selecting the blank default placeholder is incomplete and cannot silently Save a different default while the enabled setting remains visible.
- Keep Inspector preview inert and based on the local draft. The immutable public revision stays unchanged until explicit Form Publish; valid reordered conditions enforce hidden-value rejection and required visible fields through the actual public submission service.

## Verification

- PASS — `npm run test:forms`: 107/107 tests. The new `tests/forms-palette-contract.test.js` test cross-checks both Inspector and server rejection of missing sources, stale choice values, malformed boolean values, nested chains, and cycles in both field orders, and verifies valid reordered direct rules.
- PASS — new real in-memory SQLite/D1 service route test in `tests/forms-routes.test.js`: both chain orderings return 400 before any version or audit write. A valid reordered source rename saves as its own draft revision, leaves public GET at the original version, publishes only explicitly, rejects forged hidden values and missing visible required values, and accepts a valid submission against the published revision.
- PASS — `npm run typecheck`, `node --check` for the modified Inspector and browser test, and targeted `git diff --check`.
- BLOCKED before browser runtime — `node --test --test-name-pattern='conditional field editing' tests/browser/editor-form-field-palette.test.js`: installed `/usr/bin/chromium` wrapper cannot execute missing `/usr/lib/chromium/chromium` (exit 127). The added browser regression covers source-dependent disabled state and accessible help, label and ID updates/collision prevention, option typing focus, stale choice Save/Publish guard, default-select and group refresh, clearing/re-adding rules, inert preview values, independent Save + remount + Publish, and unchanged page binding. This requires hosted Chromium verification; we do not claim local browser PASS.

Existing historical malformed chained definitions are rejected by the normalizer instead of being silently reinterpreted; no data migration or production data audit was performed. No full D-06/D-block/Visual Editor acceptance claim.
