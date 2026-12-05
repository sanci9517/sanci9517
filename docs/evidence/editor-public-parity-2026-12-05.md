# SANCI published-site → Visual Editor native authoring gap assessment (2026-12-05)

**77.44.7.D / D-06 / EDT-041; EDT-018/019/020, DYN-002 — partial source, OPEN; functional acceptance NOT CERTIFIED.** Base `dbedb34ef72d7b24177f9274d11afc944b5dd5e1`. The one canonical plan is unchanged; this is evidence under its 38.2, 38.8, 38.11, 38.12, 38.18 and 38.21 contracts, not a second plan.

Reviewed the live brand home, Twitch, schedule, shop, gaming, loyalty, giveaway, YouTube, TikTok, journal and community destinations in Chromium; audited all 29 fixed HTML route sources under `public/_sanci-v3-pages` and the Worker route allowlist. The public site's fixed v3 renderer is separate from the published Page Model renderer; only six SANCI-specific native starters existed at baseline. Neither an HTML clone nor an iframe of a whole page satisfies authoring.

## Native starter route coverage (29/29)
Every item creates a fresh independently editable Page Model with remapped node IDs, existing responsive style/visibility controls and publication validation. The source path is displayed in the picker. Each entry is default-site scoped, and creation does not replace that public route. The source asset path is discovery metadata rather than a route takeover instruction.

| Reviewed public path | Editor starter key (prefix `sanci-native-`) |
| --- | --- |
| `/` | `home` |
| `/rolam/` | `about` |
| `/adasrend/` | `schedule` |
| `/naplo/` | `journal` |
| `/egyuttmukodes/` | `partnership` |
| `/kapcsolat/` | `contact` |
| `/twitch/` | `twitch` |
| `/youtube/` | `youtube` |
| `/tiktok/` | `tiktok` |
| `/musorok/` | `shows` |
| `/kozosseg/` | `community` |
| `/jatekter/` | `game` |
| `/nyeremenyjatek/` | `giveaway` |
| `/huseg/` | `loyalty` |
| `/shop/` | `shop` |
| `/shop/kapucnis/` | `shop-kapucnis` |
| `/shop/polo/` | `shop-polo` |
| `/shop/sapka/` | `shop-sapka` |
| `/shop/egerpad/` | `shop-egerpad` |
| `/shop/matrica/` | `shop-matrica` |
| `/shop/jelveny/` | `shop-jelveny` |
| `/shop/bogre/` | `shop-bogre` |
| `/shop/aszi-pluss/` | `shop-aszi-pluss` |
| `/merch/` | `merch` |
| `/naplo/duo-jelzes/` | `journal-duo-jelzes` |
| `/naplo/egy-valtoztatas/` | `journal-egy-valtoztatas` |
| `/naplo/harom-masodperc/` | `journal-harom-masodperc` |
| `/naplo/hearthstone-elso-pakli/` | `journal-hearthstone-elso-pakli` |
| `/naplo/indie-elso-este/` | `journal-indie-elso-este` |

## Implemented primitives and gaps

- Native shop category filter with editable element tags, enable flag, accessible visitor controls/count and responsive state persistence; all cards remain reachable in the Editor. Native product galleries, detail tables, descriptions and CTAs from existing source; no fabricated availability, purchases or checkout.
- Full journal article starts, media, links, FAQ, edit-ready layout, social page and community starts. Tabs have optional safe panel-specific CTA labels and targets.
- Editable homepage identity art (reduced-motion SVG), existing data-bound schedule and countdown, sponsor invitation mode distinct from a paid/sponsored disclosure.
- Native Twitch clip and VOD lists use existing allowlisted default-site DTO routes only. Author controls title, kind, item count and fields. No provider request in Editor/draft/other sites. Native Twitch chat uses current HTTPS host as parent via exact Twitch embed URL; click consent, unloading, narrow/HTTP fallback, inert draft. Test network is intercepted; actual external login, chat messages and availability are NOT verified.
- Native game/giveaway state uses the existing public participation endpoint, one bounded GET and manual refresh; distinguishes unavailable/no active/closed/open, never invents entries or winners. No admin domain writes, credentials, personal entry data or simulated winning. Editor/draft/other-tenant state blocks stay inert.
- Remaining acceptance gaps: exact pixel/layout/animation parity for every original fixed v3 page, shared site shell/header/footer and navigation visual authoring, deliberate canonical URL binding/replacement and end-to-end migration of the existing fixed brand routes, live provider/account behavior. The existing public HTML routes and their source remain unchanged; Save still never modifies public content. Domain admin actions stay in their proper modules. Exact visual or full WEB-011 acceptance is not claimed.

## Checks

- `npm run test:editor`: PASS, 487 tests plus preference and subreaper tests.
- `npm run test:editor:publish-guard`: PASS 40/40 including DB-backed template create/save/reload/rollback.
- `npm run typecheck`: PASS.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-public-parity.test.js tests/browser/editor-twitch-feed.test.js tests/browser/editor-twitch-chat.test.js`: PASS 3/3 real Chromium (fixture/controlled providers); browser package extracted in temporary directory only, no project dependency or paid service added.
- `python3 scripts/check-canonical-plan.py`; `python3 tests/plan-contract.test.py` (17); `python3 scripts/build-feature-traceability.py --check`; `python3 scripts/audit-active-plan-point.py`: PASS structural, 13 master files / 396 mappings; functional acceptance NOT CERTIFIED.
- `npm run test:web013:migration-gate`: PASS. `npx wrangler deploy --dry-run`: PASS; 430 assets, upload 1053.29 KiB, gzip 246.14 KiB. No migration.
- Fresh production preflight via D1 API SELECT only: 28 pages, 19 published, size 8,597,504 B, 28 rows read, 0 rows written, 0 changes. Earlier SELECT-only inventory 216 reads and latest migration marker `0034_editor_components_site_registry.sql`; no R2 mutations. Existing production deployment `9b2a3d4c-c2c3-487b-8135-71412d74d6c5`, 100% version `1d6ddc3f-03b4-4e95-86a5-0e5c751d6e70` before release.
- GitHub repository visibility public, standard hosted Ubuntu CI runners. Cloudflare build-minutes limit not reached (renews 2026-12-31). Billing API HTTP 403 (billing:read unavailable), invoice total UNVERIFIED. No new service, paid upgrade, or D1/R2 writes authorized/performed.
- Real remote CI and resulting Worker deployment/assets require post-push verification; this pre-release document does not claim their PASS. No manual user acceptance requested.

## Release verification and CI correction

- Runtime commit [1b7d1baa2ac468ca68e4b90a886d4f3614076b75](https://github.com/sanci9517/sanci9517/commit/1b7d1baa2ac468ca68e4b90a886d4f3614076b75), normal fast-forward from the exact base. The GitHub API-created tree `9a314a41423e5b99f0c648a89ed2d4afece12a59` exactly equals the locally tested commit tree. The shell lacked Git credentials; the authenticated connection preserved the exact tree.
- Automatic Cloudflare build `1b4d8788-43a3-4bdd-bc97-3552ccb94963`: success; deployment `4e95c17e-1e29-4cd3-8193-0721cb2bfc71`, version `5eeb500e-e140-4eec-85f6-0b988364c34d`, 100% traffic.
- [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47487386626): PASS for exact runtime commit, 70 changed public sources (personalized shell verified through release asset keys), health HTTP 200 and exact public source SHA-256 checks.
- Exact runtime push Canonical Plan, Active Point Audit, Twitch Integration Check and F0 baseline CI: PASS. [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47487386598) failed in Forms/integration step because an old literal cache key was still expected in `tests/integrations-admin-contract.test.js`. Core tests and TypeScript had passed; later CI steps skipped. This is a genuine failed CI gate, not a feature acceptance pass.
- Follow-up test-only correction updates hardcoded browser module URLs/static assertions to the runtime cache key, preserving test behavior and the same deployed runtime tree. Local integration 122+2 PASS with CHROMIUM_PATH, Forms 88/88, creator live 8/8, components 11/11, native polish 12/12. Additional template-start/content-system Chromium 3/3 PASS. Required CI will run on the correction commit (not skipped in this specific release-gate recovery); Cloudflare build path excludes these tests/docs, so no redundant Worker deploy.
- Follow-up commit [153f840935da168c53b5204cb34e6ebdf4d27a4d](https://github.com/sanci9517/sanci9517/commit/153f840935da168c53b5204cb34e6ebdf4d27a4d), exact locally tested tree `83b9b535b25b4e05ff57bbc2477f8f331030fe19`; runtime `public` tree unchanged. Follow-up structured-content Chromium 9/9 PASS. Further remote [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47487723002) core, TypeScript, Chromium install and previously failing integration/Forms step PASS; remaining steps in progress at observation, full CI NOT CERTIFIED. Four other follow-up workflows PASS.
- Independent read-only HTTPS source audit on Worker origin: 69/69 changed static assets exact SHA-256, personalized /p/twitch shell contains new release keys, health HTTP 200. All 29 existing fixed brand route URLs return HTTP success and exact unchanged original asset SHA-256. D1 SELECT-only postflight 28 total pages / 19 published, 8,597,504 B, 28 rows read, 0 writes/changes. No additional deployment started for the test/evidence correction. No user pages were created, published, deleted, or replaced in production.
