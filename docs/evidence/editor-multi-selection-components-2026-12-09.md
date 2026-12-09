# Multi-selection reusable blocks and component instances — 2026-12-09

Status: implemented slice; full Editor remains OPEN / NOT CERTIFIED.

- `f13bc919`, `02b27cab`: multi-subtree capture retains canvas order, deduplicates selected ancestors/descendants, preflights aggregate size/depth including the synthetic container, retains same-site scoping, rejects external interaction targets and linked/locked content, keeps the single-root detached snapshot contract. Multi-root capture uses a neutral-flow container, not pixel-exact preservation of the original parents' geometry; the source page is unchanged.
- `875daeff`, `eb786396`: session-local block capture and authenticated persistent component library accept multi-selection; names and hints reflect the selection. Existing persistent server-side snapshot validation and copy/linked workflows are unchanged.
- `8889db1d`, `e581ccbb`: confirmed same-site batch detachment of selected linked instances as a single canonical history operation. Layer IDs, data, content, style and selection are preserved. A locked/mismatched member rejects the whole command.
- `6069264f`, `f3bd44f6`, `4d9feaa4`: regression tests for detached multi-selection, ordering, internal interactions, source immutability, copy/link and revision compatibility, atomic detachment, undo/redo and rejection cases.
- 22/22 targeted isolated checks using actual capture, snapshot validation, clipboard and detach handler source, with simulated schema, capability and transaction dependencies. Full Node, server admission integration and browser acceptance remain unverified.
- Cloudflare recorded success for `f3bd44f6` at 11:34:00 UTC. At observation the final runtime-inclusive `4d9feaa4` build was running and the associated CI workflows were queued/pending. Superseded interim builds were skipped normally.

No existing user page was edited or published, no database migrations or paid services were activated. Canonical plan fingerprints across concurrent work remain outstanding.
