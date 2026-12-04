# SANCI homepage: two cards side by side on desktop only
2026-12-04 UTC. Scope: the two existing homepage sections only; Visual Editor acceptance stays OPEN / NOT_CERTIFIED.

- Owner requested the featured upcoming stream alongside “Most Sancinál” on desktop and stacked in reading order on mobile. One homepage-only grid switches at 1001 CSS viewport px. Event stays first and wider. Lower highlights and sponsor rail remain outside the grid. No content, integrations, storage writes or new costs.
- Runtime source: `c7efe9ed3d6fdee05df7d01571e40900bed82ab4` on `v2/foundation`, exact tree `bcda2367de68be01e90f7cb4f803b5d90f4031b0`.
- 39 targeted Node tests, TypeScript, 17 plan contract tests, safe Worker dry-run and `git diff --check` passed. No changes to the previously documented stale navigation assertions; full suite not claimed.
- Chrome preview: six widths with measured document content from 320 to 1440 px, no horizontal overflow. Narrow layouts stacked, wide layouts left/right with equal heights, and highlights below both. Results evaluated against browser media-query state (the preview has a 15 px scrollbar). No physical device testing.
- Production D1 preflight: count over 40 ledger rows, SELECT only, zero writes.
- Production: successful build `0e13d8a9-2d0f-49cb-9b88-94f65f90ecef`, deployment `2b3d3ebf-7ea1-41ae-ae8d-568f91d2a836`, version `2845e245-8d3e-4aee-aa3c-d9f4cff2515b` at 100% as of 18:36:57 UTC. Homepage and CSS are byte-identical to the tested tree; health OK.
