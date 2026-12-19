# EDT-021 Inspector Property Registry lifecycle check

**Date:** 2026-12-19  
**Plan:** 77.44 / WEB-011 → 77.44.7.D, D-06 / EDT-021  
**Branch / tested source:** `v2/foundation` / `5fed72d` (the tests ran before this evidence-only change)

## Results

- PASS — `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js` (100/100). This includes registry extension, immutable nested metadata, and rejection of invalid commands, responsive keys, duplicate options, unknown element types, and incompatible layout contexts.
- PASS — `node --test tests/editor-multi-validation.test.js` (16/16). Shared Inspector controls reject invalid edits atomically, preserve selection state, honor property applicability/locking, and ignore stale callbacks after site, selection, page, or viewport changes.
- PASS — `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-inspector-lifecycle.test.js tests/browser/editor-inspector-breakpoint-lifecycle.test.js` (2/2 browser tests). Real Inspector properties survive Undo, Save/reload and separate Publish with Canvas/public parity; desktop, tablet and mobile values remain independent.

The initially attempted core test without `--experimental-vm-modules` failed at module loading before its tests ran. Re-running with the required flag passed all 100 tests.

## Scope

This is partial EDT-021 evidence. It does not certify every property/control, all schema and resolved-viewport cases, or the full two-tenant production/release matrix. No runtime source or production data changed, and no Worker was deployed. EDT-021 and D-06 remain PARTIAL / OPEN.
