# SANCI Napló – public topic filters (2026-12-03)

Scope: the existing SANCI DARK DEPTH design and public UX plan (DSN-008–018). This is a scoped change to /p/hirek, not certification of the full design or Editor plan.

The public journal offers Minden írás, Játékok, and Stream és vágás, returning 5, 3, and 2 live cards for the current model. All original titles, excerpts, destinations, and ordering still come from the published Visual Editor document. An unknown card or structural edit leaves the unfiltered archive intact; other routes, the editor, and preview do not receive these controls. Filters use native buttons, pressed state, audible count updates, 44 px tap targets, reduced-motion support, and preserve the selection during responsive rerenders. No platform connection, production database write, new dependency, or paid service was added.

- Candidate: `4be7b6f5a6f14c771474d2cb1fae19494379ae8d`, `v2/foundation`.
- PASS: `npm run typecheck`, `npm run test:brand`, `npm run test:showcase`, `npm run test:tenant-navigation`, `node --test tests/sanci-native-polish.test.js`, `npm run test:web013:migration-gate`, `git diff --check`, Wrangler deploy dry-run.
- PASS: `node --test tests/browser/sanci-journal.test.js` both with a static fixture and the live published model loaded into the local renderer. Coverage: keyboard, count, actual destinations, fallback, 320/390/768/1024 px, reduced motion, filter persistence through viewport changes.
- SELECT-only remote D1 preflight: site-default active; last automatic ledger row 0034; zero rows written. No migrations applied.
- Cloudflare build `2683ae07-d810-473a-9d11-9b91f50a7f7f`: success; deployment `4a9448cd-f603-417f-83bd-0a5e951066d7`; version `99f7de63-e27b-4b56-a2b3-bf10726d4508` receives 100% of traffic.
- Exact production asset byte equality and branded renderer URL verified. Worker and D1 health endpoints green. Direct live Chrome verified all three filter views (5/3/2), keyboard activation, navigation to the stream-start article, and return to all articles. Mobile sizing verified in the local browser against the published model.
