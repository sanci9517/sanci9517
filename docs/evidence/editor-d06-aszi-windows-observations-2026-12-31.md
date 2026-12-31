# D-06 Aszi által végzett tényleges Windows böngésző megfigyelései — 2026-12-31

Source: Aszi által végzett tényleges Windows Chrome böngészőpróbák. Codex nem kezelte ezeket a böngészőmunkameneteket. Ezek szűk megfigyelések, nem elfogadások vagy funkciótanúsítások. A QA-próbákban nem történt Save, Publish vagy éles adatmutáció.

## UI-05 — page navigation and unsaved state

- On the private QA r62 editor, switching pages inside the editor and pressing browser Back returned to `about:blank`; Forward returned to r18. A direct deep link followed by Back/Forward did preserve the corresponding page URL, selector, canvas, and revision.
- With a temporary unsaved node on r62, physical Back and Alt+Left kept r62 and the dirty draft in place. No warning dialog was observed. Undo removed the temporary node; the original tab remained unchanged.
- No Save, Publish, or page creation occurred. The exact current `app.js` calls `rememberPageId` after a successful page load; `core/page-url.js` updates only the `pageId` query parameter with `history.replaceState`. There is no `popstate` handler. The intended browser-history behavior for an internal page-selector change remains a scoped UI-05 review question, not an accepted defect or pass.

## INS-15 — weekly schedule authoring

- On QA r62, the weekly schedule covered Monday 2026-12-28 through Sunday 2027-01-03, with Europe/Budapest labels and exactly seven dates across the year boundary. A read-only preview reported no scheduled broadcasts on any day.
- The status filter retained at least one selected state: unchecking “Tervezett” left “Élő”; trying to uncheck the last “Élő” option reverted it to checked.
- Undo restored the original persisted workspace state. No Save, Publish, create, or schedule mutation occurred.

## UI-05 / INS-17 — two-tab preference conflict

- A prior two-tab preference conflict showed `SANCI-API-E001` for `/api/admin/editor/preferences`: “Ezt a beállítást közben egy másik munkamenet módosította.” The local draft remained available and controls continued to work; reload returned to the persisted state.
- This is recorded as scoped conflict protection. It was not classified as a network error or feature failure.

## W8-01 / INS-17 — sponsor logotype layout exploration

- On the private QA r62 draft, Aszi explored text-to-logo mode with a synthetic image, alt text, sponsored rel and mandatory disclosure. The no-image fallback card also retained the sponsored link contract. Reordering preserved link references and rel values.
- At 390 px and 1440 px, the four layout modes were inspected. Eleven Undo operations restored the initial text-only mode and original anchor; reload showed the persisted initial state.
- The logotype experiment remained unsaved. No Save, Publish, creation, or media upload occurred. This is design exploration evidence only, not logotype feature acceptance.

## A11Y-04 / UI-03 — QA-W12-01 browser viewport and keyboard focus

- Aszi used explicit browser viewport overrides at DPR 1; these were not physical-device or touch tests. At 320×700 and 280×700, the document root scroll width exactly matched the viewport width. Six actual header controls (menu, page picker, Save, Publish, More, Inspector) remained at least 44×44, in bounds, and center-hit-testable.
- At 320×700, Space opened the More menu; its six actions measured 286×59 and remained in bounds. Escape closed it and returned focus to the exact More summary.
- At 280×700, Space opened the menu and its six actions measured 246×57 in bounds. Tab reached the nested “Elemek másolása és beillesztése” summary; Shift+Tab returned to the More control; Escape closed the menu and restored focus.
- Reset and reload restored 1270×868, r62 `Mentve`, 38 page choices, phone390, no selection and zero errors. No Save, Publish, or page creation occurred. This is scoped responsive-browser and keyboard evidence only, not physical touch or whole WCAG acceptance.

## INS-11 — table authoring and sorting (21:35 CET)

- On live runtime `e274848d`, QA r62 in Windows Chrome, the existing table rows were Béta/20 and Alfa/10. In Canvas, the Név header sorted ascending and descending by mouse; Pont sorted ascending and descending by Enter and Space. Each sort exposed the matching `aria-sort`, and changing columns cleared the prior sort state.
- The separately saved visitor preview at 390×844 showed the same four result orders and `aria-sort` changes. In the Inspector, Aszi changed cell 2,2 from 20 to 25, inserted a row and a column, and verified a rectangular 4×3 table with blank cells. Turning off the first-row header left four body rows and no `thead`. Clearing the rows produced the safe 1×1 blank fallback and the linked “A táblázatnak legyen tartalma” publication notice without diagnostics.
- Five Undo operations restored the original table and `Mentve`; reload restored r62, the 38-option page list and phone390 with no selection or diagnostics. The temporary structural edits were not saved or published. This is scoped owner-reported authoring evidence, not Save/reload acceptance of the changed table.

## INS-14 / A11Y-01 — Tabs and visitor search (21:45–22:16 CET)

- On live runtime `e274848d`, Tabs on both the private r62 Canvas and the separately saved visitor preview at 390×844 supported Right selection and wrap, End, Home, and Left wrap. The active tab retained focus, `aria-selected=true`, `tabindex=0`, and a visible controlled panel; inactive tabs had `aria-selected=false`, `tabindex=-1`, and hidden panels. Tab from B reached its panel content. Preview closed and r62 reloaded to `Mentve`, 38 choices, phone390, no selection and zero diagnostics. No Save, Publish, or page creation occurred.
- In the Canvas, the search field was read-only and its search button disabled. In the saved visitor preview it was editable: “Rólam” plus Enter returned one “SANCI – Rólam” result linking to `/p/sanci-route-about`; a no-match query and the one draft-title probe “Youfreely Privacy Policy” returned “Nincs egyező oldal”. Escape cleared the query and results while retaining input focus. The preview was closed and the original editor state reloaded cleanly. No form submission, Save, Publish, or data changes occurred.
- These are targeted owner-reported interaction observations. They do not establish full INS-14 persistence, touch, or overall accessibility acceptance, nor full tenant or published-search coverage.

## INS-08 — HTTP link help on the released runtime

- After deployment of commit `8ade068f`, Aszi reloaded the existing warm r62 editor tab. The Gomb Inspector help listed HTTP, HTTPS, `mailto:` and internal destinations. Entering `http://example.invalid/qa-d06` was accepted in the unsaved field with no `aria-invalid`; this checked editor validation only and did not navigate.
- `javascript:qa-invalid` was rejected with `aria-invalid=true` and linked Hungarian validation feedback. Replacing it with the HTTP URL cleared the feedback. Two Undo operations restored the original `#qa-d06-uj-anchor` and `Mentve`; reload returned r62, 38 page choices, phone390, no selection and zero diagnostics.
- No external navigation, Save, Publish, or page creation occurred. This is scoped owner-reported help/validation evidence; it does not add URL routing, public navigation, or full INS-08 acceptance.
