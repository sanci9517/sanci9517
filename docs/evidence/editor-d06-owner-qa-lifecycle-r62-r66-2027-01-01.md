# Aszi user-approved QA page lifecycle — scoped owner evidence

**Time / authority:** 2027-01-01 11:57–12:05 CET. The user authorized Save/Publish/restore/unpublish only for synthetic QA page `page_2bc18208-390d-47d9-a73e-a83048e3047f` (`Sentinel_f0d2adcf924c81918356de6c79293880`). No other page was changed.

## Observed lifecycle

- Read-only baseline: revision r62, 22 nodes, unpublished, `published_revision_id=null`.
- Native Editor Save created r63. Reload and the private mobile preview retained the QA heading marker, mobile geometry (`320×104`, x26/y25), Rich Text bold, image alt/caption, carousel order B/A at mobile 4/5, and the rectangular QA table.
- Publish at r63 was correctly blocked by the draft Form validation. The page stayed unpublished with no public revision pointer. The QA Form layer alone was removed and saved as r64; read-only D1 inspection showed the root/Form change, 21 nodes and still unpublished. The old r63 private preview failed closed as unavailable.
- Explicit Publish created r65. The public page showed the current heading marker, bold text, synthetic image via its public `/media` path, B/A carousel order and QA table; the Form was absent. Fresh desktop, tablet and 390px mobile visitor views loaded. The public mobile heading measured `320×104` at x26/y25.
- Native Restore of the original QA content created r66. Public content remained visible until the separate Unpublish; after Unpublish the public route returned the expected unavailable response. Read-only D1 inspection showed r66 unpublished. Original title/site/slug and 22-node semantic document were restored with zero semantic differences after ignoring document/page revision fields. Normal Unpublish retained the historical published snapshot pointer; this is not evidence that historical data was erased.

## Exact scope and limitations

This supports scoped manual observations for `SAVE-01`, `SAVE-02`, `SAVE-09`, `PRE-03`, `PUB-01`, `PUB-02`, `PUB-03`, `PUB-04`, `PUB-06`, `PUB-08`, `PUB-10`, `INS-01`, `INS-09`, `INS-10`, `INS-11` and `PAGE-05`. It does not promote any row or any of the 396 acceptance IDs. PAGE-05 remains partial: switching from the desktop preview to a 390px view once measured `351×146.95`, while a fresh mobile view measured `320×104`; a separate targeted reproduction is assigned and was not repeated here.

The saved image and public `/media` projection do not prove complete media-rights lifecycle behavior. This observation does not establish anonymous-cookie behavior, full tenant/account isolation, physical touch/swipe/drag, IME composition, Narrator spoken output, or complete WCAG acceptance. Aszi reports no direct D1 writes during inspection; Save/Publish/Restore/Unpublish were performed through the explicitly authorized UI and therefore created the listed QA revisions. No raw D1 mutation, credentials, or original-page change occurred. D-06 remains OPEN / NOT CERTIFIED.
