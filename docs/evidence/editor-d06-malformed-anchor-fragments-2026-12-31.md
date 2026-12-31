# D-06 malformed anchor fragment validation — 2026-12-31

## Scope and observed gap

Aszi's Windows Chrome reproduction on the then-live Editor used an internal link value containing whitespace (`#rossz horgony`). The Inspector accepted it without `aria-invalid` or linked feedback, and Design Check omitted a diagnostic. A syntactically valid but nonexistent fragment (`#qa-d06-nem-letezo-20261231`) already produced the intended missing-anchor warning.

## Change

Commit `e274848d30a2d015a54bab5b148a07fcd8bf4b20` hardens same-page and internal route fragment parsing. Internal fragments must decode successfully and match the existing bounded identifier grammar (`^[A-Za-z][A-Za-z0-9_-]{0,79}$`). Empty, malformed-escape, whitespace, slash, and overlong identifiers are rejected. A well-formed but absent identifier keeps the existing missing-anchor warning. External absolute URL fragments remain accepted. Design Check reports malformed internal references as a generic `invalid-anchor-link` warning without echoing untrusted raw input. The Rich Text link import cache token is propagated through the entrypoint and all runtime consumers.

## Tests and local gates

- Inspector Rich Text and Design Check unit tests: 48/48 PASS.
- Focused real Chromium Design Check browser regression: 2/2 PASS.
- D-content contract and public-asset cache-bust tests: 68/68 PASS.
- `npm run test:editor`: 952/952 PASS.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS.
- `python3 scripts/audit-active-plan-point.py`: PASS; cursor remains `77.44 / WEB-011 → 77.44.7.D`, acceptance remains NOT_CERTIFIED.
- `python3 scripts/check-canonical-plan.py`: PASS.
- `python3 scripts/build-feature-traceability.py --check`: PASS, 396 mappings.
- `git diff --check`: PASS.
- `wrangler deploy --dry-run --outdir /workspace/work/link06-dry-run-e274`: PASS; 776 assets, no deploy.

## Exact-SHA CI and production verification

The commit was pushed by normal fast-forward from `cf9b287c5c9985221a6fb2a5224b990ba4899679`. Exact-SHA GitHub CI passed 6/6:

- F0 `53024482775`
- Canonical Creator Platform Plan `53024482786`
- Canonical Plan Active Point Audit `53024482741`
- Production Worker source smoke `53024482753`
- Editor Core `53024482790`
- Twitch Integration `53024482657`

The automatic Cloudflare build deployed version `a367562a-f922-4e04-9448-0584abf6710e` in deployment `7e07cd71-771d-4e34-92d2-11709ea6e97c` at 100%. Exact-SHA production source smoke `53024482753` observed `/api/health` HTTP 200 and, after bounded retry, matching SHA-256 for every expected public asset. The smoke log retains transient first-attempt mismatches while assets were converging; the final check passed.

Read-only production D1 preflight and postflight both returned 95 migrations, 48 pages, and 812 `editor_revisions`; latest migration remained `0143_editor_component_authored_breakpoint_history.sql`. Reported `rows_written` was zero. No production D1 migration/write or R2 operation occurred.

## Aszi's post-release Windows Chrome check

On the exact live `a367562a-f922-4e04-9448-0584abf6710e` Worker, Aszi reloaded the existing warm tab normally at QA r62. The canonical `#qa-d06-uj-anchor` remained valid. `#rossz horgony`, `#bad%ZZ`, and `#123` each set `aria-invalid=true` and showed linked Hungarian feedback; each left the header `Mentve` and diagnostics at zero. Correcting back to the original anchor cleared the validation feedback. The valid but nonexistent `#qa-d06-nem-letezo-20261231` retained its expected Design Check missing-anchor warning after full load. The percent-encoded existing target `#qa%2Dd06%2Duj%2Danchor` was accepted without a missing-anchor warning, and an external HTTPS URL with a `%20` fragment was accepted without navigation. Four Undo actions restored the original link and `Mentve`; reload restored r62, 38 page options, phone390, no selection and zero errors. No Save, Publish, or page creation occurred. This is Aszi's targeted operator retest, not a declaration that all D-06 acceptance is complete.

## Acceptance boundary

This is a focused technical slice only. No production page was saved or published during this work. The malformed-fragment behavior received a targeted Aszi live retest, but the broader associated acceptance criteria and the full D-06 / `77.44.7.D` acceptance remain OPEN / NOT CERTIFIED. No additional runtime release is started for this slice.
