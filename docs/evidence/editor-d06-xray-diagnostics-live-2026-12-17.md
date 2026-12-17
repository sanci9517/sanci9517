# D-06 — X-ray diagnostics exact-source follow-up

## Verified slice

The existing Editor X-ray displays bounded, read-only flex/grid child-gap bands and identifies CSS stacking contexts. The Editor-only overlay is transient: turning X-ray off clears its overlays and labels. It does not update the Page Model, save a draft, or publish a page.

The current browser regression is `tests/browser/editor-design-audit.test.js`. It checks the measured 16 px grid gap, X/Y overflow, positioned and grid-item stacking contexts, accessible diagnostic labels, overlay pointer behavior, cleanup after disabling X-ray, and unchanged revision/write counts. This confirms those bounded diagnostic behaviors; it does not certify every EDT-037 or D-06 requirement.

## Exact source and checks

- Runtime source: `c0f2a405b3ae6f48564154ef728371ec7ba1b881`; current branch remains `v2/foundation`. Subsequent commits affecting this evidence are docs/test-orchestration only.
- Exact-SHA Editor Core CI `49971450951`: **SUCCESS**, including the browser layout shard matrix and `editor-design-audit.test.js`.
- Exact-SHA Production Worker source smoke `49971450935`: **SUCCESS**.
- Exact-SHA canonical plan, active-point, F0, and Twitch workflows: **SUCCESS** (`49971450992`, `49971451072`, `49971450875`, `49971450873`).
- Current live `/api/health`: **HTTP 200**.
- Live SHA-256 equals the local `c0f2a40` source for all affected Editor assets:

  | Asset | SHA-256 |
  |---|---|
  | `public/editor-v2/index.html` (served at `/editor-v2/`) | `5175f953ce1ba4363faf3f053b8a59cb972050833bc75ca523c7932ec06337e1` |
  | `public/editor-v2/app.js` | `1858b1ba17e7a39b782e62d63b003e446d6c921b60fc849c6488d1d1ee1c2c3e` |
  | `public/editor-v2/core/structure-diagnostics.js` | `5e2e7d69bde6bc12ed8361a8878956b887cd074b210196c5b810c894e2d56f38` |
  | `public/editor-v2/editor-refresh.css` | `e43da78d232a34ebac02aa5e383e18ff79834c231df943e69c7990306310518c` |

The production version recorded for this exact runtime release is `c5b84a79-fb29-448e-bc5d-1f824bd5ec7a`, at 100% traffic. Verification used read-only HTTPS GETs; no D1 or R2 writes, migration, or deployment occurred.

## Acceptance boundary

This verifies the measured-gap and stacking-context X-ray slice on the exact released source. It does not claim completion of a stable EDT feature ID. The previous evidence labels that associated the X-ray slice with `EDT-037` were incorrect: the canonical catalog defines `EDT-037` as keyboard-accessible canvas alternatives. The correction and remaining classification are recorded in [the ID-mapping correction note](editor-d06-xray-id-mapping-correction-2026-12-17.md).

D-06, `77.44.7.D`, the complete Editor acceptance, cross-browser/physical checks, and final manual acceptance remain **OPEN / NOT CERTIFIED**.
