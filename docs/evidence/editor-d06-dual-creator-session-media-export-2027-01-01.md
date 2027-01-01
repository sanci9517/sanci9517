# D-06 — simultaneous Creator tenant isolation: media, catalog and export

**Observed:** 2027-01-01 15:20 CET, native Windows Chrome. **Scope:** two already-authenticated profiles and their existing pages only. SANCI QA `r68` and Tina Editor `r28` remained unchanged; no Save, Publish, create, import or delete. All database inspection was SELECT-only.

## Independent sessions

The existing Chrome profile chooser opened the Bogádi (SANCI) and Sándor (Tina) profiles concurrently without a new login. The Tina dashboard greeted Tina and her Editor showed its own home page, 10/10 pages and zero diagnostics. At the same time SANCI's Editor stayed at QA `r68`, 38 page choices, zero diagnostics. Read-only D1 identity checks showed SANCI site `site-default` and Tina site `creator_bec71e94-a623-4d11-80dc-81e3139e569f`.

## Reciprocal private media isolation

- Tina's own media route loaded image `205a7984-e181-423c-b6f1-30af6958d23b` at 960×371. Opening that same scoped route with SANCI synthetic QA media ID `6d193c62-d667-45bd-b913-6b19eb9d2321` returned exact JSON `MEDIA_NOT_FOUND`; browser Back restored Tina's own image.
- SANCI's own admin media route loaded its synthetic QA image at 64×64. Requesting Tina's `205a7984-e181-423c-b6f1-30af6958d23b` through that same route returned exact `MEDIA_NOT_FOUND`; browser Back restored the SANCI image.
- Temporary media tabs were closed. The two original Editor sessions remained open.

Each profile's component library showed only its own catalog (Tina 3/3, SANCI 21/21). Searching for the other profile's exact component name returned “Nincs találat” in each direction; clearing search restored the original counts.

## Tina own-site JSON export

Tina selected her own `TINA · első szezon főoldal v1` page (57 nodes) and used the normal JSON export. The UI stated that the export could be imported only into the same site, and Chrome confirmed the download. Read-only local metadata inspection showed the `sanci-editor-detached-block` v1 format, Tina's own `clipboard.siteId`, 57 nodes and a 40,349-byte file. It contained no SANCI QA marker, ID or name. The file stayed in Downloads; it was not imported or transferred between profiles. The Editor's local recovery dialog was disabled and no copy was made.

## Reciprocal node clipboard

With both profiles still open, Tina selected one own-page title and copied it through the Editor UI; the status said one item was copied for that site. In SANCI, Paste in More was disabled and the canvas still had 22 nodes. SANCI then selected two synthetic QA headings with Ctrl-click and copied both; Tina's own clipboard still showed one item. Reloading each profile restored its own r28/r68 page state, zero diagnostics, and SANCI Paste remained disabled. No paste or D1 write occurred.

## Newly observed UI layout defects

- On the SANCI desktop viewport 2560×855, opening More changed the header from 72px to 435px and reduced canvas height from 649.8125px at y=175.1875 to 286.8125px at y=538.1875. Opening the nested clipboard section made the menu 617px and left a 124px canvas at y=720.1875. Closing the menu restored the previous geometry. This is measured behavior; the full viewport/layout scope remains untested.
- On Tina's r28 homepage, the selected `#manual-probe-heading` (“Nagy főcím”) showed an edit button measured 832×about254px over the title. It reproduced after reload. The SANCI mobile heading edit button remained normal at 11×36px. No content was changed.
- Source review confirmed the More menu's open-state `position: static` rule let it participate in header layout. A focused Chromium regression reproduced 2560×855 header 72→617px and canvas 753→208px; replacing that flow layout with a viewport-bounded, scrollable overlay passed the full `editor-layout.test.js` 7/7, including the new desktop plus 280×640 keyboard case. The plain-text IME browser test also passed 1/1 after a separate candidate constrained the Editor edit affordance against hostile authored button typography. These are local results only: no production release or native owner retest is claimed here; the title-button issue remains open pending actual linked-style verification.

## Data-safety and acceptance limits

Final SELECT-only checks showed Tina published state 1 with content length 19,666 and SANCI QA unpublished state 0 with content length 15,997; zero writes. Both Editors remained at r28/r68 with zero diagnostics. No page content or publication state changed.

This is actual simultaneous two-profile owner evidence for scoped reciprocal media denial, own catalogs, Tina own-site export, and isolated in-app clipboard state. It does not prove a delayed in-flight cache race, import/recovery behavior, or broad cross-account lifecycle acceptance. TEN-04, TEN-09, ACC-04 and ACC-09 retain their existing PARTIAL/BLOCKED statuses; no 396-mapping or D-06 acceptance promotion is claimed.

## Aszi follow-up: palette parity, link validation and shared-shell media history

**Observed:** 2027-01-01 16:05 CET, authenticated native Windows Chrome profiles. **Scope:** SANCI QA `r68` and Tina Editor `r28`. No page Save, Publish, import, create or delete. All D1 checks were SELECT-only; every query reported zero writes.

- In both profiles, palette searches produced the same exact results and capability labels: `rich text` → one Rich Text `Részleges`; `képlapozó` → one Carousel `Részleges`; `gomb` → two results in two sections; `űrlap` → Form `Részleges`, with the Submit condition requirement visible; a nonexistent query → zero results with the Hungarian explanation. Enter inserted one Rich Text only in SANCI (`22→23` unsaved); Undo returned the original r68 document, 22 nodes, no selection, `Mentve`, and zero diagnostics. Both profiles' eight base-category palettes displayed the same ordered 83 element buttons and badges, plus the same 84th special “Kész szekció kiválasztása” action. This verifies visible catalog parity only, not the insertion behavior of every item. UI-08 remains PARTIAL; ACC-02/03 remain BLOCKED.
- On the selected SANCI QA heading, internal `/p/sanci-route-about` and harmless external `https://example.com/qa-d06` inputs were accepted without navigation. `not-a-url` set `aria-invalid=true` and exposed `Csak biztonságos https://, http://, mailto:, /útvonal vagy #azonosító link megengedett.` Clearing the invalid field removed the error; three Undo actions restored the original anchor. Reload returned r68, 22 nodes, no selection, `Mentve`, and zero diagnostics. No Save or Publish. This is targeted field validation, not public link-navigation acceptance; INS-07/18 remain PARTIAL.
- For SANCI `SANCI-alairas-MrDafoe.png` (`a7ff8ee0-eb14-4b74-8674-fbb5ee7ef833`) the media-use UI showed 11 references, all in `SANCI V3 · Közös fejléc és mobilmenü / Főoldal hivatkozás / responsive.desktop.backgroundAssetId`: one current draft, one published, and nine historical revisions v30–v38. SELECT-only D1 counts matched those categories. The two QA assets each had one current QA-page reference, zero active published references, one retained publication snapshot, 61 historical revisions, and zero shell or foreign-tenant references. This explains the previously capped 100-reference display for the original asset, but does not establish a universal uncapped history guarantee. Tina's previously observed own asset still had one draft, one publication snapshot, nine historical references and zero foreign references. MED-05 remains PARTIAL.

The recorded Undo/reload checks restored the original QA and Tina sessions. No acceptance row or 396-ID status was promoted by these follow-ups.

## More menu close repair and local exact-shard verification

**Observed:** 2027-01-01 17:20–17:38 CET. The exact Editor Core run on `e9f8d91` (`53155925624`) found that the native Workspace Appearance close event could leave the parent More menu over the Inspector and a queued close could steal a newer focus target. The repair closes the overlay immediately and defers focus restoration one animation frame, only when the dialog and menu remain closed and focus has not moved; on compact phones its top inset now clears the 162 px header. No authored page state is changed.

The exact local shard command `python3 .github/workflows/scripts/run-editor-layout-shard-part.py --shard 13` passed **28/28**: visual-effects 1/1, background-image 2/2, workspace appearance 25/25, and content-system 2/2; no failures or skips in those four executed stages. A previous local attempt saw the public repeater count before asynchronous visitor hydration; the isolated content-system rerun and final full shard both passed. The same workspace stage exposed a stale test-fixture snapshot: `openEditor` spread a live getter into a fixed account-A object, so the final account-B assertion could inspect A. It now checks the account-B entry in the preference map; the real B API response and map remained empty in the diagnostic run. This was a test-fixture correction, not an account-data leak or production account-sync change.

Focused workspace regressions passed 7/7 and the three former panel failures passed 3/3 before the exact shard run. `npm run typecheck`, `git diff --check`, feature traceability check (396 mappings), and canonical plan check passed; the root remains 63,765 bytes. Runtime rollout and exact current-SHA hosted CI are still pending. D-06 and all row statuses remain unchanged.
