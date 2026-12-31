# D-06 MED-12 local regression and Aszi follow-up observations — 2026-12-31

This is a scoped evidence addendum. It does not certify the full `77.44.7.D` block or close D-06. Owner observations below are attributed to Aszi; they were not performed by Codex.

## MED-12 local regression candidate

The existing isolated two-Creator media-rights browser test now checks the full authored image metadata path for a synthetic local asset:

- Save the image alt and caption to the draft, reload the authenticated Editor, and verify both values in the Inspector.
- After a separate explicit Publish, verify the same authored alt and caption in the anonymous public renderer.
- Add unique private source, license, and rights-holder markers to the media record and assert none appear in the published document DOM.
- Existing cross-tenant access denial and rights-gated Publish checks remain in the same test.

Local results:

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-media-rights-publication.test.mjs` — **1/1 PASS**.
- `npm run test:media:storage` — **14/14 PASS**, including the new MED-12 assertion.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='MED-08 expired session or revoked membership' tests/media-api.test.js` — **1/1 PASS**.

These are local Miniflare/Chromium fixtures. No production D1 or R2 operation was made. The broad 14/14 shard ran before this checkout's fast-forward, at `014551b0915f7077c789f9a909a6454a0c069f9c`. The checkout was then safely fast-forwarded to `308d2b8779555d09d2090ada60f772374a443cf5`; the two intervening commits add the separate TEN-10 regression/evidence and do not change the media test, its runtime dependencies, or the five files in the local media/storage shard. The focused changed test was rerun after the fast-forward and passed 1/1. As of this pre-integration check, the MED-12 candidate was uncommitted and had no hosted CI. For parent `308d2b877`, all four listed workflows ultimately passed: F0 `53049575788`, Canonical Plan `53049575855`, Editor Core `53049575900`, and Twitch `53049575851`. Editor Core's first shard-0 attempt failed on an existing layer-reference preference assertion (`actual: [PUT]`, `expected: []`); the final shard-0 job `164272706322` passed and the workflow completed successfully. No source-smoke or active-point-audit workflow was listed for that documentation-only push. This green exact-SHA result validates the TEN-10/docs tree only, not the local MED-12 candidate. The existing remote runtime remains `8ade068f0695cd683806f5b6acd56a6a30663d66`, Worker version `b90c60f4-5c4f-4590-adc6-e4f73d3ed313` at 100%; the test-only work did not deploy a Worker. MED-12 remains **PARTIAL** and D-06 remains **OPEN / NOT CERTIFIED**.

## INS-09 — Aszi-reported Windows observation (23:17 CET)

On the live `8ade068f` QA r62 image, the original synthetic image was 480×260. In mobile Canvas (390px viewport; 366×488 image box), cover at 25% 75% showed those values; keyboard Home/End changed the crop sliders to 0%/100%. Changing fit to contain preserved the authored alt and caption across mobile, tablet and desktop Canvas sizes. Three Undo operations restored cover at 25% 75%, `Mentve`.

In the separately saved visitor preview, mobile (390×844; 351×468 image) and desktop (1440×900; 1320×1063 image) showed the same 25% 75% crop, alt and caption. Tablet (880×1024; 829×622 image) loaded the same natural image with matching crop and text. A 768px intermediate viewport was observed while still loading and is not counted as a pass. Preview was closed; r62 reloaded to `Mentve`, 38 page choices, phone390, no selection and zero diagnostics.

The modified crop/fit values were undone before Save or Publish. This is scoped native crop/fit and saved-preview parity evidence; it does not verify persistence of a changed crop or add an INS-09 acceptance claim. The register keeps the historical status.

## INS-12 — Aszi-reported Windows video observation (23:23 CET)

On live QA r62, the temporary synthetic video was loaded privately in Canvas with autoplay off, controls on and paused. Aszi toggled Play/Pause with Space, disabled controls and then used six Undo operations to remove the temporary node and restore `Mentve`. Search and Layers were restored and the page reloaded to r62, 38 choices, phone390, no selection and zero errors. No Save, Publish, create, or public playback was performed; audible output was not assessed. This is a separate video interaction observation from the earlier audio check and does not close INS-12.

## INS-13 — Aszi-reported Windows form-binding observation (23:47 CET)

On live `8ade068` QA r62, the existing Form was bound to `Kapcsolat · draft`; Canvas showed “Mentett űrlappiszkozat · külön publikálandó”. The form's separate Save and Publish controls were disabled while clean. Temporarily clearing the page's Form binding showed “Válassz vagy hozz létre űrlapot a Tartalom panelen.” The archived QA W2 form was disabled in the binding selector; a UI-automation-only `selectOption` exercise showed “Archivált űrlap · nem publikálható.” This did not prove keyboard selection of the disabled option: the actual selector returned to the empty fallback. Two Undo operations restored the exact original binding and `Mentve`.

Aszi then inspected the saved mobile visitor preview: it stated “A beküldési űrlap a publikált verziót használja” and contained zero forms, inputs, or submit controls. The preview was closed and r62 reloaded to the saved state with 38 page choices, phone390, no selection and zero diagnostics. No form definition was edited; no Save, Publish, create, backend submission, or form submission occurred. This is scoped binding/preview evidence only and does not close INS-13 or establish publication of a new form.

## Targeted status reconciliation

- INS-14's 18:18 observation that nested Dropdown Escape failed on `7f538f8` is retained as historical evidence. Aszi's 18:59 report on `00c3ac01` verified Canvas Escape from nested search (clear query, focus summary) then a second Escape (close details), direct summary Escape, visitor-preview two-step Escape/focus return, and unrelated tooltip Escape. The code and subsequent exact-SHA release are present in the current branch. INS-14 remains **PARTIAL** for broader persistence, touch, search and accessibility acceptance.
- INS-18's earlier native number-input message mismatch was corrected in the released Inspector validation work. Aszi's live `7f538f8` retest verified the numeric `badInput` message, retained prior values, correction feedback and Undo. INS-18 remains **PARTIAL** for the remaining fields and full acceptance.
- MED-06's exact synthetic published-use archive regression checks the Worker refusal, unchanged page/revision references and preserved R2 bytes. MED-08's targeted expired-session/revoked-membership regression checks 401/403, `no-store`, no returned media data, and no R2 read. Both stay **PARTIAL**; neither test represents a real-owner archive or broad lifecycle acceptance.
