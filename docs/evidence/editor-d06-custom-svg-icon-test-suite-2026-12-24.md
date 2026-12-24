# D-06 — own SVG icon reference suite in Editor Core (2026-12-24)

The existing `tests/editor-icon-media-contract.test.js` covered typed media
references, navigation to the selected icon layer, safe replacement,
same-origin image rendering, and the built-in icon fallback. It was not part
of `npm run test:editor`, so the main Editor Core CI job did not execute this
three-test contract suite.

Added the file to the existing Editor Core command. No production code,
workflow steps, dependencies, Worker source, D1 data, R2 data, or publication
behavior changed.

## Verification

- `node --test tests/editor-icon-media-contract.test.js`: **3/3 PASS**.
- `npm run test:editor`: **798/798 PASS** after adding the suite.
- The exact-source Editor Core workflow is configured to run this command.
  This is a test-harness-only follow-up; no new CI run is claimed for this
  commit, and the earlier source CI result is not relabeled as covering it.
- No Worker deployment was needed because runtime source is unchanged.

This improves automated regression coverage for the D-06 SVG icon slice; it
does not certify that slice, D-06, `77.44.7.D`, or the Visual Editor as a whole.
