# D-06 UI-05 / A11Y-04 — native Windows observation, 2027-01-01

Source: Aszi's 12:16–12:20 CET Windows Chrome observation on the designated private QA page, revision r66. This records the observed scope only; it is not overall UI, WCAG, or D-06 acceptance.

## UI-05 — page selector and browser history

- The editor page selector opened the designated QA page at r18. Its URL, selected page, and canvas agreed. Browser Back returned to the prior QA page at r32, with URL, selector, and canvas agreeing; Forward returned to r18 with those views agreeing again.
- The editor selector updates the page URL with `history.replaceState`; selecting a page does not itself create a browser-history entry. Back from a selector change therefore did not restore r66. Returning through the selector restored r66, `Mentve`, and zero diagnostics. This observation does not establish that selector changes should add history entries.
- No Save, Publish, or page creation occurred. UI-05 remains PARTIAL; prior Cancel/dirty-draft evidence is unchanged.

## A11Y-04 — 200% zoom and narrow viewport

- At native Chrome zoom 200% / DPR 2, an explicit browser viewport override of 560×868 device pixels yielded a 280×434 CSS viewport. This was a browser viewport override, not a physical window resize or a touch-device test.
- The document root `scrollWidth` was exactly 280 CSS px. The six main controls were in bounds and hit-testable: editor menu 44×44, page selector 216×44, Save 59.95×44, Publish 77.95×44, More 44×44, and Inspector 44×44.
- Space opened More. Its menu was at x=8, y=116, 264×202 CSS px, with 360px scroll height and 200px client height. Tab focused “Elemek másolása és beillesztése”; Escape closed the menu and restored focus to More.
- Removing the override and resetting zoom to 100% restored desktop 1396×868 and phone390. Reload showed r66, `Mentve`, no selection, and zero diagnostics. No Save, Publish, or page creation occurred.
- A11Y-04 remains PARTIAL: this scoped combined zoom/viewport result does not replace physical-window, touch, device, or complete accessibility acceptance.
