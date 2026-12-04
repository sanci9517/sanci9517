# SANCI: Twitch archive links and empty-state layout
2026-12-04 UTC. Scope: the public Twitch route only; core Visual Editor acceptance stays OPEN / NOT_CERTIFIED.

- Separated “Korábbi adások” and “Összes Twitch-klip” in the hero; the former jumps to the on-site archive, latter keeps the official clips URL. Added separately styled archive panel, clips fallback, useful neutral idle text, and distinct fresh empty, stale empty and unavailable messages. The VOD feed remains click-to-load, the live player and chat unchanged. The archive markup now survives the sanctioned site generator from its older source.
- Runtime source: `6b0dda7daac4797580bcab0dc1786203d14316fa` on `v2/foundation`, exact tree `3a51b7eff45204c1d88e5cdb8db961ec5e39ab88`.
- 42 targeted Node tests, TypeScript, 17 plan contract tests, 396 traceability mapping check, safe Worker dry-run and `git diff --check` passed. The dedicated Playwright suite was not run locally; its fixture assertions for changed copy were updated, and exact generated site markup was exercised in Chrome.
- Chrome preview at 320 and 1440 CSS content px: no horizontal overflow; shortcut gap 8.8 and 18.4 px respectively; click on “Adások betöltése” with a simulated empty provider response shows the intended text, leaves the clip link visible and the empty grid hidden. No physical device testing.
- Production D1 preflight: count over 40 ledger rows, SELECT only, zero writes. No paid services, new permissions or changes to Twitch-side settings.
- Production: successful build `1dfcab8e-bb53-4755-98de-278e72e5d024`, deployment `ca97f967-306c-453b-8624-d8d4404d0476`, version `3d1b027d-e550-400b-9305-61c8eef9dfa4` at 100% as of 18:45:40 UTC. Twitch HTML, archive stylesheet, release script and VOD script match the tested tree.
