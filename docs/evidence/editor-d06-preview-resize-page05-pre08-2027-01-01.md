# PAGE-05, PRE-08 and direct preview resize evidence — 2027-01-01

**Scope:** owner-reported/native Windows observations on the designated synthetic QA page only, plus a read-only source review. No code or test was changed or run for this record. No 396-ID or D-06 status is promoted. The editor was left at the restored, unpublished QA revision r68. No original SANCI/Tina page was changed.

## PAGE-05 pointer persistence and restoration

- Starting QA revision r66: the selected mobile Heading was 320×104 at x16/y24; the page had 22 nodes and was unpublished.
- Native pointer resize changed the Heading to 334×112; a native drag placed it at x32/y40.7969. The user-facing Editor Save created r67. Reload at phone390 retained the saved geometry and showed `Mentve`, with zero diagnostics.
- Native History Restore created r68. A read-only D1 comparison found 15,997 characters and 22 nodes, with zero semantic JSON differences after ignoring document/page revision fields. Page ID, title, site, slug and unpublished state were unchanged. The restoration used the Editor UI; the production D1 inspection was SELECT-only.
- This closes the observed saved-pointer subcase for this synthetic page. PAGE-05 remains PARTIAL; this is not physical Android/iOS touch/drag or complete row acceptance.

## PRE-08 actual 3G observation

- In native Chrome DevTools Network, the `3G` preset was used without changing cache settings. On a desktop refresh, the existing comparison displayed `loading=true`. Aszi closed that comparison, changed to phone390, and opened a new comparison; it showed 22/22 with no drift. The stale desktop result was not shown on mobile.
- DevTools showed requests from the editor tab. The comparison opened a separate tab, so this run did not establish the exact arrival time of its old `/api/public/pages` response relative to the viewport switch. PRE-08 therefore remains PARTIAL. The previously recorded isolated local 10/10 stale-response regression was not rerun.
- Network throttling was reset to `Nincs korlátozva`; DevTools and temporary comparison tabs were closed. The editor remained at r68, `Mentve`, phone390, with no Save, Publish or create action.

## Responsive resize source review and observations

- Aszi reproduced stale scope in the direct private preview embed with both viewport override and foreground native window resize. At 500 CSS px, the page reported `data-preview-author-scope=Asztali`; the Heading measured 461×117.5625, font28, x0/y0. A native Windows Chrome Alt+Space → Méretezés resize (no CDP) reproduced this with runtime markers `data-page-hydration-js=1`, renderer started, body hydration `ready`, and `data-preview-perf-ready=1`; no console error or warning. Reloading at the same 500px width reset the scope to `Telefon` and produced 320×104, font32, x16/y24. Resizing that loaded embed back to 1508px and up to 2560px retained `Telefon` and 320×104. The outer preview toolbar's Asztali/Mobil preset action correctly recreates/reloads its iframe. This confirms the persistent defect is specific to direct resizing of the loaded private embed.
- Read-only source review of the checkout at base `b9f37533b6a4d3a6f818a14aeba67f14215740f1` found the matching route split in `public/assets/page-renderer.js`: `setupPreview` returns for embedded preview at line 542, while the ordinary resize listener is installed only when `preview !== '1'` at line 1379. The outer preset path recreates an iframe at lines 659–665. This explains why direct resize of a still-loaded `preview=1&embed=1` document keeps its prior author scope while explicit preset reload works. No fix is included in this docs-only change.
- On the real non-preview public `/p/sanci-route-about` route, Aszi confirmed a Heading authored desktop/mobile font pair of 78/39: after 2560→390, the immediate sample was 78 and the later settled sample 39; after 390→1396, immediate 39 and later settled 78. Record this as async transition timing, not a persistent failure of the public route. The distinct confirmed persistent issue is the direct private preview embed.

## Existing test scope and gates

- `tests/browser/editor-responsive-layout.test.js:669–685` exercises published public-route responsive transitions and waits for the replacement node's expected presentation. It does not cover direct resize inside the private `preview=1&embed=1` frame or assert the Heading geometry on that path.
- No test was run for this docs-only update. The existing exact pre-change Editor Core run on `32f4faad0a57ac56a3bc4ac5a6edfbab31809002` passed 19/19; that result is not CI for this documentation commit. No Worker deployment or production data write was performed.
- PAGE-05 and PRE-08 remain PARTIAL; D-06 remains OPEN / NOT CERTIFIED. No new fees.
