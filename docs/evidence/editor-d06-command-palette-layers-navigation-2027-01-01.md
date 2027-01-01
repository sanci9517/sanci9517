# Editor command palette Layers keyboard navigation

**Observed:** 2027-01-01 09:16 CET, owner-shared Aszi Windows Chrome session, live runtime source `41be543a6d38d10499b71c0baaa7c6d6ec0d8810`, saved QA revision r62. This is a scoped native observation, not a claim of manual acceptance or a D-06/WCAG pass.

From More Space, Enter on “Művelet keresése” focused the palette search and exposed 37 results. Searching “kijelölés igazítása” showed one contextual disabled action without an active descendant; Enter kept the dialog open with its explanation and performed no action. A nonsense query showed the no-results state. Searching “rétegek” showed three results; ArrowDown selected `commandPaletteOption-layers` while focus remained in search. Enter closed the dialog, selected and showed Layers, and returned focus to `#openCommandPalette`. Enter reopened the palette; Escape restored that exact trigger focus, and the next Escape closed More.

Reload ended at r62 / Mentve, 38 page options, phone 390, no selection and zero diagnostics. No Save, Publish or create action occurred. This records the observed keyboard path and its contextual disabled/no-results feedback only; screen-reader speech, physical touch, all command availability and whole-app accessibility remain unverified.
