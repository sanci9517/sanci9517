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

## Smallest deduplicated remaining action groups

The list below is a current actionable grouping from the register, **not** a reconstructed 42-row ledger. Existing exact technical evidence is reused at unchanged source/runtime hashes; do not rerun it without a changed hash or a newly uncovered criterion.

| Group | Exact remaining rows | Next bounded action / limit |
|---|---|---|
| Operator-safe, read-only | PRE-08; scoped remainder of TEN-02 | On the existing synthetic QA viewport and already-open profiles, observe one held comparison response across a viewport switch; inspect any remaining common feature parity without editing. Own media/catalog/export and reciprocal clipboard state are already recorded; do not repeat them. Do not Save, Publish, import, paste, switch credentials or alter a real page. PRE-08’s isolated stale-response test already passed 10/10; the missing owner observation is exact late-response timing. |
| Isolated-only security/negative | TEN-05/07/09/10; ACC-04 remaining delayed/import/recovery variants; INS-05; PAGE-11 invalid/depth boundary; MED-03/08/11; SAVE-04/08; PRE-04; PUB-07 | Use the existing isolated Worker/D1/R2/Chromium fixtures and exact tests only. Never inject malformed, foreign-ID, revoked-session or unauthorized write requests into production. Existing test results are not owner acceptance; repeat only if source changes or a specified uncovered assertion is found. |
| Physical / owner-dependent | A11Y-02 spoken Narrator output; A11Y-06 installed IME composition; A11Y-08 physical swipe/drag and iOS; ACC-05 physical mobile authoring; remaining TEN-06 logout-owner step | Requires an actual device, installed IME, audible Narrator verification or the owner’s authenticated action. Current browser/keyboard evidence does not substitute. Keep each result scoped to its exact subcase. |
| Explicit cleanup | PUB-10 and ACC-08 | Remove only the named synthetic QA drafts/assets after a separate scoped cleanup authorization. Preserve original SANCI/Tina pages and all real media; no raw D1/R2 deletion. |

No additional automated test or feature was added in this reconciliation. Existing exact test pointers and evidence remain in the row register.
