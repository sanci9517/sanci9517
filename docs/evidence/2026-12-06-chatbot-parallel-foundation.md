# 2026-12-06 — INT-011 / 49.7.A parallel development evidence

Status OPEN; runtime candidate [e1693234](https://github.com/sanci9517/sanci9517/commit/e1693234ae2b1783dec8d0dc0cd9f80536950b65), parent b7ff7d92b38ea272d5b3f8fcb026c57d977508e8. Not on production branch; previous verified Worker release remains 84bc6bba6808e9866cd087bf72c92bce9acff1f8. Candidate includes 24 changed/new source/test paths; Git blob hashes checked against local bytes.

- Chatbot Studio onboarding checklist, three starter kits (six commands), preview/selection, alias conflict checks, draft-only application, explicit managed-bot grant verification, canonical permission links.
- Permission catalog v2, 53 optional scopes, managed-bot channel:bot opt-in; searchable groups and links; p2 state binds exact connection snapshot, stale callback rejected, atomic CAS and exact provider grant validation. Legacy broad OAuth remains compatible. Targeted downscope requires separate revoke/relink; live OAuth consent not verified; legacy refresh/revoke races identified for next slice.
- Managed Twitch bot readiness: read-only local status and explicit confirmed site-admin POST verification; bounded independent provider validations; server-only operator configuration absent; no activation, refresh or EventSub registration.
- Multi-platform target model: tenant/channel/identity explicit selection, no implicit fanout, self-loop prevention and stable receipt intent; no database/runtime dispatch yet.

Checks: TypeScript PASS; test:integrations 322 server + 3 browser PASS; chatbot server suite 245 PASS; chatbot browser suite 14 PASS after setting CHROMIUM_EXECUTABLE_PATH and CHROMIUM_PATH (first launch failed due to missing configured Chromium path, not assertions). Final focused target-model suite 10/10 PASS. Wrangler deploy --dry-run PASS. Remote D1 SELECT-only sqlite_master inventory successful, changed_db=false; no schema or row mutation. CI/exact build/production smoke NOT RUN for candidate, live consent/security gate remains open. No new paid service or authorized spend. Dev metrics start blocked by no Git checkout; no invented duration.

Next: prevent legacy refresh/revoke race, actual provider consent validation, managed operator grant setup then additive mode/target persistence and EventSub activation/delivery with idempotency. Do not mark INT-011 or 49.7.A accepted.
