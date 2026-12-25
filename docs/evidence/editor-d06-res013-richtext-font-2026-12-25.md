# RES-013 / D-06 — Rich Text custom WOFF2 selection and rendered reference scope

Baseline: `10df810316784f00030b824890ba8d2e9f585889`. Its production deployment `da1291a6-a0f9-4c02-afd7-f99f36481405`, version `df06ea81-9379-4bef-aa31-2eeefb446bd6` at 100%, health and two asset hashes were verified. On this batch's preflight five hosted workflows passed, Editor Core was still running. No production writes.

## Implementation and bounded acceptance

- Native Rich Text can choose a site-owned WOFF2 for the selected text through the shared Media Library, not only the entire node. The same canonical bundled/system font registry populates the dropdown. Selection, scope, lock, composition and stale model guards apply before an async asset choice; no selection gives explicit guidance without a content change. The existing per-run font token and authorised font loader power Inspector/Canvas and public render.
- The public media scanner previously granted font delivery from a legacy root lacking the explicit root styling marker, and accepted arbitrary nested Rich Text props with a styles.fontFamily property. The regression initially failed with HTTP 200 instead of 404. Restrict the root and match actual rendered Rich Text document paths, including native paragraphs, canonical or historical lists, tables and bounded legacy table recovery. An unrendered branch or incompatible document version cannot authorize binary or descriptor delivery. Existing owner/site, draft, visibility, archive and rights guards remain.
- The API regression checks descriptor and byte access in all positive/negative paths above. Synthetic actual Worker, D1, R2 and Chromium checks include WOFF2 upload, Inspector selection, no-selection refusal, independently uploaded font only on a selected word, Save/reload, separate Publish, anonymous font load, and fallback on denied descriptors. The final release proof is recorded separately.

Production D1 SELECT preflight: pages 45, published 40, media 47, font 1, 0079 ledger marker 1; rows_written=0/changes=0. No production data changes or new paid resources. D-06 and RES-013 remain OPEN / NOT CERTIFIED; production real account manual acceptance and full preload/performance acceptance not claimed.

## Local verification

- Exact final guarded inline font regression: **1/1 PASS** (35 s). Tested separate inline WOFF2 ID, no selection, word-only style, draft privacy, saved token, reload and independent Publish, actual loaded public face, then remove the inline face, Save keeps old public bytes, Publish withdraws binary and descriptor while unrelated heading font remains accessible.
- Prior same-batch WOFF2 pair including denied fallback: **2/2 PASS**; legacy root and Rich Text route security test **1/1 PASS**; Media **154/154 PASS**; Editor **798/798 PASS**; existing Rich Text/Font picker regressions **3/3 PASS** and two isolated Creator lifecycle regression **1/1 PASS**. TypeScript, migration safety, plan contract **22/22**, updated 396 traceability mappings and Wrangler dry-run PASS. The final change added a stale text snapshot check and the exact real Worker/Chromium regression was rerun.
- Production release and exact-SHA hosted CI: **PENDING**. Save ≠ Publish. No new resource or migration.

