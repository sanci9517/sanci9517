# D-06 owner evidence reconciliation — 2027-01-01

## Scope and evidence source

This note reconciles the owner’s later concrete observations against the existing 133-row register. The 133 rows remain present. Historical 21:32 evidence-class totals are not current acceptance totals, and the exact later “42 open rows” ledger is still unavailable. Nothing here changes the 396-ID traceability map or the overall D-06 state: **OPEN / NOT CERTIFIED**.

## INS-04 — owner PASS for the stated row

The register’s complete criterion is: the owner’s WOFF2 font loads in Canvas/preview, while another tenant’s file or an unpublished file is not publicly available.

- Earlier owner evidence: a 532-byte WOFF2 was uploaded to the owner’s own media, selected, loaded in the private preview, then undone; this is recorded in [the WOFF2 owner evidence](editor-d06-woff2-implicit-root-2026-12-29.md).
- 17:05 CET, 2027-01-01: Tina’s cross-site WOFF2 request was denied.
- 17:18 CET, 2027-01-01: the signed-in owner’s public request for the synthetic WOFF2 `/media/<id>` returned the exact `MEDIA_NOT_FOUND` result.
- The owner reported no writes for either denial. No identifier or response details beyond those supplied are inferred here.

These observations jointly satisfy the row’s own-font load and foreign/unpublished public-denial criterion. **INS-04 is PASS, evidence class OWNER.** This is a row-level result only; it does not promote TEN-04, TEN-05, TEN-09, ACC-04, or D-06.

## A11Y-04 — additional scoped 280 CSS-pixel evidence

At 18:15 CET, 2027-01-01, native Chrome at 200%/DPR2 with the 560×868 device-pixel viewport capability displayed a 280×434 CSS viewport. With the compact dialog closed, the header measured 101px and root `scrollWidth` was exactly 280px. Menu, page selector, Save, Publish, More and Inspector stayed visible, hit-testable and at least 44×44px. Space opened More at x=8/y=108, 264×210px; its 360px content area scrolled within a 208px client area, the header stayed 101px, and seven menu actions were at least 44×44px. Tab traversed Clipboard → Command Palette → Design Audit → Workspace Appearance → Local Recovery; Shift+Tab returned to Recovery. Escape closed the menu and restored the visible More summary. No command was invoked.

Chrome was reset to DPR1/native 1396×359; QA `r68` remained saved, unselected and at zero diagnostics. No Save, Publish or workspace setting changed. Together with the 17:50 native 320×500 compact-menu check and the earlier 200%/278px and 320px measurements, this satisfies the register’s exact 200%/280–320px viewport, no-overflow, reachable-controls and uncut-scrollable-menu criterion. **A11Y-04 is PASS, evidence class OWNER.** This does not claim physical touch-device acceptance, spoken Narrator output, or broader A11Y/D-06 completion; those remain in their separate rows.

The 17:50 compact-dialog result is separately recorded in the [More-menu release receipt](editor-d06-dual-creator-session-media-export-2027-01-01.md#native-windows-retest-after-the-focus-repair). This 18:15 result adds the exact 280×434 CSS viewport and its complete keyboard path; it is distinct from the earlier 320×500 check.

## 2027-01-02 row-level reconciliation

The original `Dec27` column remains the immutable historical snapshot: **50 PASS / 37 BLOCKED / 42 PARTIAL / 4 FAIL** across the 133 original IDs. It is not a current roll-up. The current row decision below applies only the original row's stated expected result; it does not change `feature-acceptance.json`, the 396 stable IDs, or D-06's **OPEN / NOT CERTIFIED** state.

| Original row | Current row result | Exact basis and limit |
|---|---|---|
| TEN-02 | **PASS — OWNER, catalog/shared-shell criterion only** | Two signed Creator profiles showed the same 37/37 action descriptions, 37/37 command-palette IDs/labels/descriptions, five navigation tabs, three preview controls and seven More items; each profile showed its own data. Expected disabled-state differences were documented. This row asks whether the same feature set appears. It does not certify ACC-02 operation parity, ACC-03 empty/populated behavior, or every command's runtime behavior. |
| PAGE-04 | **PASS — OWNER** | A saved duplicate was removed through the UI; reload showed the original 22 nodes and semantic state. No other page was changed. |
| MED-01 | **PASS — OWNER** | The approved SANCI PNG was uploaded through the UI; own-site D1/R2 key and byte/hash matched, own private preview loaded, and anonymous/public and admin-denial checks returned 404/401. |
| MED-02 | **PASS — OWNER** | Native WAV and WebM uploads each played to completion in the signed-in owner's browser; own-site MIME/size and R2 hash matched, and anonymous/public and admin-denial checks returned 404/401. This does not certify MED-11's invalid-upload matrix. |
| SAVE-06 | **PASS — OWNER** | Two real tabs produced the expected revision conflict and a separate, readable, nonpublic local fork; the original and fork were read back, with no automatic publish. The original QA page was then restored. |
| SAVE-10 | **PASS — OWNER, reversible archive/restore case** | A never-published fork was archived only after UI confirmation, audit and restore were observed; content hash stayed the same and public flags stayed off/null. No permanent deletion is authorized or claimed. |
| LINK-02 | **PASS — OWNER** | The actual header and footer draft anchor entries both appeared in the references view with the expected target. |
| LINK-03 | **PASS — OWNER** | The actual query-bearing link normalized to `/tina#manual-probe-heading`; the irrelevant `?manual=probe` was absent. |
| LINK-04 | **PASS — OWNER** | The designated test links were removed; original header/footer draft bytes and published revisions remained unchanged and no test anchor was public. |
| PUB-03 | **PASS — OWNER, approved synthetic target only** | On the owner-approved QA target, explicit Publish exposed the new approved snapshot (anonymous 200 and expected H1). Original SANCI/Tina pages were untouched; this does not turn Save into Publish. |
| ACC-09 | **PASS — OWNER, separate-record criterion only** | Simultaneous SANCI r68 and Tina r28 sessions and their separate media/catalog/export outcomes were recorded independently. This is evidence separation, not a blanket tenant-feature-parity claim. |
| INS-02 | **PASS — OWNER, corrected targeted row** | On the designated QA heading, desktop and tablet clip/ellipsis/wrap/clamp states and help were checked, original full text stayed intact, and all 12 changes were Undone. Mobile's prior two-line clamp/source-preservation case remains recorded. |
| INS-16 | **PASS — OWNER, targeted Flex/Grid row** | The actual Flex column and nested Grid values/children were authored in their own modes, saved and matched in preview (22/22 targeted parity). |
| PRE-02 | **PASS — OWNER, stated responsive sizes/ratios** | The exact row-specific proof is the [owner's 5/5 carousel ratio run](editor-d06-carousel-custom-aspect-ratio-2026-12-21.md): desktop 720:580, tablet 4:3 and mobile 3:4 survived Save/reload and matched preview; invalid 21:1 was rejected and the original settings were restored without Publish. Separate 1440/768/720/390 and 22-node geometry comparisons are supporting evidence only, not the ratio proof. This is not a universal component/property matrix. |
| PRE-09 | **PASS — OWNER, observed fixed-route/shared-shell cases** | Native fixed-route and shared-shell checks used the correct site snapshot; no blank/loading page or duplicate shared provider appeared in the observed route and Back/Forward cases. This is not a continuous all-device/network claim. |
| A11Y-04 | **PASS — OWNER** | Exact 280×434 CSS viewport at 200%/DPR2: root scrollWidth 280; six primary controls and seven menu actions at least 44×44, in bounds; menu scroll, keyboard traversal and Escape focus return passed. Physical touch is separate. |
| PRE-06 | **PARTIAL — OWNER-TARGET** | The repaired direct-preview resize and three-width/carousel slice passed. The full row's broader DOM/computed-style matrix remains partial. |
| PRE-08 | **PARTIAL — OWNER-PARTIAL + LOCAL** | Native 3G trial did not observe the delayed comparison response in its separate tab. The held-response stale-result rejection is exact isolated Chromium evidence only. |
| MED-05 | **PARTIAL — OWNER-PARTIAL + LOCAL** | Actual use-list observations and the query-normalization regression are scoped; not every supported reference/history shape has owner-level evidence. Do not repeat the already viewed 11-reference history. |
| ACC-02 | **BLOCKED — OWNER-PARTIAL** | The two real profiles have 37/37 shared action descriptions and 37/37 palette entries, but actual operation parity is not established by matching catalogs. The available Tina page is not a disposable QA target. Do not invoke mutating actions on it; keep blocked unless an already-authorized paired QA scope is available. |
| ACC-03 | **BLOCKED — OWNER-PARTIAL + LOCAL** | No real paired empty-versus-populated Creator UI comparison is recorded. Do not create data to manufacture the empty state. |
| TEN-06 | **PARTIAL — OWNER-PARTIAL** | Anonymous private preview/document and API denials are recorded, but the explicit logout-then-reuse-copied-Editor-URL path was not exercised. Do not sign out an active owner profile while Windows is in use; a future check needs an owner-controlled disposable session and a clear re-auth path. |
| MED-08 | **PARTIAL — OWNER-PARTIAL + LOCAL** | Anonymous denials and isolated expired-session/revoked-membership 401/403 `no-store` evidence exist. The production/owner rights-expiry cases are not established; keep invalid/revoked credential attempts in the isolated fixture. |
| TEN-05 / TEN-09 | **BLOCKED — OWNER-PARTIAL + LOCAL** | Real reciprocal media/catalog/export and independent clipboard evidence exists, but no held in-flight response/cache race has been observed in the two signed profiles. |
| TEN-07 / TEN-08 / TEN-10; PAGE-11; INS-05; MED-03 / MED-11; SAVE-04; PUB-07 | **BLOCKED — isolated TECH only or incomplete owner scope** | Use the already-recorded synthetic Worker/SQLite/D1/R2/Chromium proof. Do not send expired-session, downgraded-role, forged tenant/resource IDs, malformed uploads or invalid publish writes to production. |
| PUB-10 / ACC-08 | **BLOCKED — cleanup separate from functional closeout** | Tina's scoped menu/QA cleanup is recorded; SANCI diagnostic QA page/assets remain. No cleanup is implied by D-06 testing or an old candidate inventory. |

The four historical `FAIL` IDs are therefore **not current unresolved FAILs**: INS-02, INS-16, PRE-02 and PRE-09 each have a row-specific current OWNER PASS above. The historical column remains intact. Of the 133 original rows, 38 are classified exactly `HISTORICAL_ONLY`; each is a historical PASS, not a new retest: SET-01–06, TEN-01, UI-01–04/UI-06/UI-09, PAGE-01–03/PAGE-07/PAGE-12, INS-03/10, MED-09, SAVE-01/02/07/09, PRE-01/03/05/07, LINK-06/07, PUB-01/02, QA-W13-01, ACC-01/06/07/10. INS-09/11/13 have mixed historical-plus-targeted classifications and are not in that count. Other old PASS rows have later scoped evidence in the register; that still does not imply the complete Editor or 396-ID map passed.

## Remaining deduplicated checklist

The Windows profile is currently in use by the owner; do not interact with its screen/browser until the owner frees it. Reuse evidence already recorded and do not repeat an unchanged test.

| Gate | Exact row IDs | Next safe action and boundary |
|---|---|---|
| Paired real-profile empty/populated state | ACC-03 | When both already-authenticated profiles are available, read only the existing empty and populated media/library states and confirm each stays on its own tenant after reload. Do not create a page/media item; if no genuine empty state exists, keep BLOCKED. |
| Cross-Creator operation parity | ACC-02 | The 37/37 action/catalog comparison is already complete and must not be repeated. It does not prove operation parity. Only use an already-authorized disposable QA scope in both tenants; do not invoke mutating commands on Tina's real page, Save or Publish. If no paired disposable scope exists, keep BLOCKED. |
| Logout and private-media rights | TEN-06, MED-08 | TEN-06's explicit logout/copied-URL scenario is distinct from the existing anonymous denials. Use only a disposable owner-authorized session when available; do not sign out either active owner profile. MED-08 expired/revoked credential negatives remain fixture-only; no production credential manipulation. |
| Media-use index scope | MED-05 | If the owner profile is available, inspect only existing supported header/footer/page references and query-normalized targets. No edit, archive, replace or cleanup. Existing 11-reference observation is not to be repeated; broad historical/reference-shape coverage remains partial. |
| Remaining browser-zoom focus detail | UI-07 | The 125% (9/9 controls) and 150% (8/8 visible controls) measurements are already recorded; 200%/280px plus menu keyboard/focus is also recorded. Do not repeat the zoom sweep. If the row remains PARTIAL, the only potentially missing detail is the specific 150% keyboard focus-return path; check only that when the owner frees Windows. |
| Audible screen-reader and composition | A11Y-02, A11Y-06 | Owner-heard Narrator names/status/errors remain unverified. IME composition requires an already-installed IME; do not install one or change model. Record only if the real feature is available. |
| Physical touch and mobile authoring | A11Y-08, ACC-05 | Real Android and iOS browser evidence is needed for remaining swipe/drag and image-edit/save/reopen cases. Emulation is not physical proof. |
| Unsafe production negatives / delayed races | TEN-05/07/08/09/10, PAGE-11, INS-05, MED-03/11, SAVE-04/08, PRE-04/08, PUB-07, ACC-04 | Do not issue malformed, foreign-ID, expired-session, downgraded-role, destructive or controlled in-flight requests to production. Existing isolated evidence remains TECH/LOCAL; no relabel as OWNER. Any further work must stay in the already-scoped synthetic Worker/SQLite/D1/R2/Chromium fixture. |
| Separate QA cleanup | PUB-10, ACC-08 | Not a functional D-06 gate. A prior read-only pointer identified candidate synthetic assets and kept historical references plus r68; refresh usage/revision fences and obtain exact scoped approval before any UI cleanup. No raw D1/R2 deletion. |

The 2027-01-01 isolated MED-05/ACC-03 regressions (media API 96 pass/1 fixture-gated skip; media browser 6 pass) remain technical evidence only. The hosted INS-05 F0 run `53185981217` on `cbd024f86a8e74d2d0055294fced5e7e7f04af20` was recorded on 2027-01-01 at 20:15 CET; the local focused 1/1 follow-up was run on 2027-01-02. Its typed-409/unchanged-SQLite snapshot remains TECH, not owner acceptance. No runtime or production data changed in this reconciliation. D-06 remains **OPEN / NOT CERTIFIED**.

**2027-01-01 19:52 CET — read-only cleanup pointer, not authorization:** the reported SELECT-only inventory found nine SANCI synthetic QA assets with zero template/component/component-revision references and no schedule guard, including malformed and escaped-JSON cases. `QA-D06-friss-kep.png`, `QA-D06-rovid-hang.wav`, and archived `QA-20261229-synthetic.png` each had zero current page/revision references. Six other active assets have historical references and remain **KEEP**; QA page **r68** remains **KEEP**. No production cleanup or archive action was performed. Before any future cleanup, refresh the application-level usage and revision fence and obtain explicit approval for the exact names; do not infer deletion permission from this candidate list.
