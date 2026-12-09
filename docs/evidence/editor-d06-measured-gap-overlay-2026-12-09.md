# D-06 / EDT-037 — X-ray measured item gap overlay (partial, 2026-12-09)

- Source parent: `9e34ff984520832616efac37c08dd554cc594a86`; production branch `v2/foundation` only.
- Editor-only measured bands match positive computed pixel gaps between direct visible flex/grid children, with zoom-normalized display, bounded work and no persistence.
- Unmatched distributed space, non-pixel gaps and ambiguous/transformed items are not claimed to be measured; at most 100 bands and 80 children per container. This is not a full CSS track-layout inspector.
- Ten standalone deterministic geometry assertions PASS in the development tool. Added Node and browser regression coverage and registered the existing structure diagnostics unit file in `test:editor`. Full repository and browser suites not executed here because the checkout cannot resolve GitHub. Hosted CI and production acceptance pending.
- No D1/R2 changes, dependencies, Save, or Publish. D-06 / EDT-037 and full Visual Editor remain OPEN / NOT CERTIFIED.
