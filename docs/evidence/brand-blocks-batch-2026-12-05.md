# EDT-015/016/017/018/019 — General website and brand section catalog (2026-12-05)

## Implementation scope

Ten new **reusable page sections**, not full-page templates, are available in the existing Visual Editor palette. The original thirteen creator-focused sections and their stable IDs remain intact. Each insertion uses the canonical `block.insert` command, fresh IDs and the existing detachable site-owned component mechanism; it is one undoable draft operation, never an implicit Save or Publish.

| Stable section ID | Editable structure | Responsive behavior |
|---|---|---|
| `service-overview` | Three independent service cards (title + description) | 3 / 2 / 1 columns |
| `offer-comparison` | Native accessible comparison table, editable headings and rows; no invented price | Keyboard-focusable scroll region |
| `portfolio-case` | Case-study text and real container for a project image/video | 2 / 2 / 1 columns |
| `process-roadmap` | Three numbered step sections with headings | 3 / 1 / 1 columns |
| `sponsor-logo-grid` | Six independent container nodes accepting images/background media | 6 / 3 / 2 columns |
| `metric-highlights` | Three editable labels and unset metric values (`—`) | 3 / 2 / 1 columns |
| `product-spotlight` | Actual image insertion container, description, editable feature list and unset price/availability | 2 / 2 / 1 columns |
| `event-agenda` | Native accessible program table, editable times and descriptions | Keyboard-focusable scroll region |
| `article-outline` | Article sections and three genuine local scroll-to actions; targets remapped on every insertion | 2 / 1 / 1 columns |
| `contact-directory` | Editable contact-data list and support/office information | 2 / 2 / 1 columns |

Four stable categories now cover the complete 23-section catalog: `creator` (7), `business` (7), `content` (6), and `contact` (3). The labels are localized, list results preserve copy semantics, and existing full-page template selection and template IDs are not changed. The `table` node was added to the existing built-in block factory whitelist only; its existing content normalization, publication validation, authored table renderer and Inspector remain authoritative. No new D1 storage, backend route, user content, provider integration, runtime dependency or published assets are created by this batch.

The starter content is intentionally neutral and editable. Partner logoplaces are clearly labeled rather than representing real affiliations; actual media can be inserted into each container and the placeholder text removed. Metrics, prices, product availability and contact data are explicitly unset. Real media/brands/claims must be supplied by the site owner. The contact block is not a form integration, the comparison/program tables do not place orders or create events, and the static logo grid is not a marquee. Their existing canonical domain integrations remain separate.

## Open-source reuse and fit

Reviewed the actual generated HTML of Bootstrap's v5.3 [pricing example](https://getbootstrap.com/docs/5.3/examples/pricing/), [features example](https://getbootstrap.com/docs/5.3/examples/features/) and [album example](https://getbootstrap.com/docs/5.3/examples/album/), retrieved with HTTP GET. The pricing example combines responsive equal-width card tiers with an accessible scrollable comparison table; the features patterns show responsive row/column and stretched feature card structures; album demonstrates a 1/2/3-column media grid. License inspected from [Bootstrap v5.3.8 LICENSE](https://raw.githubusercontent.com/twbs/bootstrap/v5.3.8/LICENSE), MIT, copyright 2011–2025 The Bootstrap Authors. Also retained the pre-existing scoped reference to [GrapesJS component architecture](https://github.com/GrapesJS/grapesjs/blob/dev/docs/modules/Blocks.md) in `docs/licenses/grapesjs-component-library-reference.txt`. Adapted only the reusable layout patterns to SANCI's owned node graph, localized original content, responsive styles, accessibility and existing command engine. No Bootstrap/GrapesJS runtime or copied HTML/CSS/JS snippets, logo, remote scripts or assets were added, avoiding dependency overhead, third-party tracking and arbitrary HTML execution.

## Local acceptance

- `node --test public/editor-v2/tests/editor-blocks.test.js public/editor-v2/tests/component-instances.test.js` — **13/13 PASS**, covering exact catalog IDs/categories, independent copied metadata, construction, containment, native publication capability, explicit responsive columns for all ten templates, shared authored output, no remote or invented sources, real media insertion containers, table headers/caption/edit, action target remapping, Undo/Redo, serialized model round trip, and existing locked/corrupt/cross-site guards and persistent-library canonical snapshots. The ten-section batch fits the server's 180 KB serialized page budget. Development measurement of all 23 sections composed into a fresh minimal document: approximately 178.9 KB and 253 nodes; adding further content can reach the existing page limit, which is not changed here.
- `CHROMIUM_PATH=/tmp/chromium node --test tests/browser/editor-brand-blocks.test.js` — **1/1 PASS**, actual palette category filtering, keyboard focus maintenance, combined category/search with empty result, all ten insertions, responsive computed grid columns on desktop/tablet/mobile, independent Inspector text edit, one Undo/Redo, explicit Save and reload, unchanged public content before Publish, separate Publish, public responsive parity, semantic table caption/headers and focusable scroll regions, actual article-target navigation, no mobile horizontal clipping in the tested 390 px viewport, no page JS errors. One preliminary category test locator initially timed out because the group was intentionally collapsed; the final test expands via the existing title control, exercises native keyboard selection, and passed without changing application behavior to satisfy the test.

This is scoped local implementation and automated verification, not physical-device acceptance or certification of the full Editor. Production release and final integration/cache graph verification are recorded by the parent batch owner, from the exact integrated source.
