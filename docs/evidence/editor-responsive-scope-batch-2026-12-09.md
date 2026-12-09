# EDT-024/025 — explicit responsive scope copy/clear preview (2026-12-09, partial source)

- Source parent `1187bc8212d15cab446283637999a26892caf8d2`; production branch `v2/foundation`.
- Single/multi-selected layers: copy explicit registered scalar style overrides from active viewport to a different viewport, or clear active viewport overrides. Preview exact changed keys, skip unsupported/invalid/asset fields, reject locked selections, require current site/page/selection/viewport and fresh approval. Apply one atomic canonical command batch; explicit Save/Publish unchanged.
- Existing individual and group reset remains unchanged. Media, visibility, states, content, inherited values and unrelated target keys are not copied/cleared. Custom breakpoints and side-by-side preview are not implemented here.
- 10 isolated helper assertions passed; repository unit tests added. Full browser and hosted CI not executed here; acceptance remains OPEN.

- Added browser lifecycle regression for preview, copy, clear, Undo/Redo and separation from publication; fixed the prior text-replace module's independent cache token in the cache closure contract. The browser test is queued for repository CI, not a local browser pass.
