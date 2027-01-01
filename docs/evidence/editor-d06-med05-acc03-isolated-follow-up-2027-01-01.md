# MED-05 and ACC-03 isolated regression follow-up — 2027-01-01

## Scope

This test-only follow-up closes two uncovered fixture cases without touching a live Creator account, production D1/R2, page content, or deployment. The canonical cursor remains `77.44.7.D`; D-06 remains **OPEN / NOT CERTIFIED**. Neither row is promoted by this local evidence.

## MED-05 — irrelevant query parameters in media references

Added `irrelevant media URL queries keep header, footer, draft, published and revision references in usage scans` to `tests/media-api.test.js`.

- The isolated Worker fixture uploads one synthetic PNG and writes a synthetic page fixture with rendered header, page-content, and footer image references.
- Draft, published, and revision snapshots use different irrelevant query strings on their `/media/<asset-id>` paths.
- The usage endpoint returns all nine references, identifies each rendered `props.src` path, and reports a complete scan.
- Archival is rejected while those draft, published, and historical references exist. Same-site public delivery with an irrelevant query string returns the synthetic PNG.
- Test command: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/media-api.test.js` — **96 PASS, 1 isolated authored-breakpoint fixture-gated skip, 0 FAIL**.

This proves the stated query-bearing URL case in the local Worker/D1/R2 fixture. It does not prove every supported reference shape or an uncapped all-history guarantee in a real Creator account. MED-05 remains **PARTIAL**.

## ACC-03 — empty and populated media UI states

Added `Admin media library keeps empty and populated creator states isolated in read-only sessions` to `tests/browser/admin-media-library.test.js`.

- Two isolated Chromium contexts use separate local fixture origins and distinct synthetic owner IDs.
- One fixture serves an empty library and the other serves exactly one synthetic audio asset. The empty explanation and the populated item remain distinct after reload; neither state displays the other tenant's item.
- Media API traffic is GET-only. Automatic route-preference POST attempts are answered with 403 by the fixture and persist no state; there are no UI commands, page writes, uploads, edits, or publishes.
- Test command: `node --test tests/browser/admin-media-library.test.js` — **6 PASS, 0 FAIL**.

This is a local synthetic UI regression, not evidence that the two actual Creator profiles have both empty and populated states. The owner-side ACC-03 comparison remains open and the register status stays **BLOCKED**.

## Change and release boundary

Only test files and evidence/register documentation changed. No runtime source, production Worker, production D1/R2, creator page, or tenant preference was changed. No production deployment or extra CI dispatch was performed. See the [row register](youfreely-d06-row-evidence-register-2026-12-30.md) for the unchanged statuses.

## Related existing MED-03 isolated evidence, reused without rerun

The requested exact pointer audit found a completed hosted source-snapshot result, not a reason for another test dispatch. On commit `0b375f60d2d3ccd6f212ba57ec92fca0a25966c8`, Editor Core workflow run `53167920372` completed successfully; its `editor-core` job `164643108956` and “Run private R2 media API tests” step were green. That job's combined command reported 164 passing cases, one isolated fixture-gated skip, and zero failures. The same test sources remain unchanged at the inspected checkout. Relevant local pointers are:

- `tests/svg-sanitizer.test.js`: the 19 hostile or malformed SVG payload inputs, including script/event, external reference, CSS URL, XML entity, and malformed structures.
- `tests/media-api.test.js:276-312`: canonical clean SVG bytes, private/public delivery CSP and exact bytes, rejected unsafe variants, and unchanged synthetic D1/R2 counts.
- `tests/media-api.test.js:1568-1592`: exact-original recovery rejects script, `onload`, and external image references before any R2 put, with the D1 pointer unchanged.

This remains isolated technical evidence. It does not claim an unsafe production upload or promote MED-03 from **BLOCKED / TECH**.
