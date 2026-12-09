# Visual Editor 38.19 — whole-word and layer-name Find/Replace (partial, 2026-12-09)

- Source parent: `60a1c4acd66e86840104afbcec9b0b07e66618f6`; production branch `v2/foundation`.
- Existing literal Find/Replace kept intact. Added opt-in Unicode whole-word matching with adjacent formatted-run boundaries, and a separate explicit name-only target for non-root layers. Names mode does not change content, bindings or URLs. Existing scoped preview, locked ancestor guard, action budget, canonical validation, atomic undo and separate Save/Publish retained.
- 14 targeted isolated assertions passed using actual modified planner and mocked canonical dependencies. Added real repository unit and Chromium regression coverage; full suites not run locally (checkout DNS unavailable). Hosted CI and production acceptance pending.
- No database or media storage changes, new packages or services. Cross-site replacement, user regex, translated content, and full editor acceptance remain OPEN / NOT_CERTIFIED.

Follow-up safety review: legacy renderer text/name fallbacks and unlabeled forms are excluded from bulk renaming; native SANCI scope section/button/video names and scope creation are conservatively protected. Explicit-content text layers remain eligible. The guard passed 15 isolated assertions; repository regression suite expanded. Existing single-layer explicit rename remains unchanged. Scope safety is not a full renderer acceptance certificate.
