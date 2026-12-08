# EDT-020–024 / EDT-009: logical dimensions and native physical handles (2026-12-08)

## Implemented
- Seven typed, responsive controls: inline/block size, min/max inline/block size, writing mode (horizontal-tb, vertical-rl, vertical-lr). Registry now has 139 responsive fields and 60 strict design fields. Root unsupported; non-root node values use existing command, Inspector marker, history and server validation.
- Logical sizes use canonical typed dimension grammar, with existing fluid parsing and finite keywords; malformed, negative, unitless nonzero, CSS-injection and unsupported values reject atomically. Legacy invalid values do not hide an inherited valid value.
- Shared renderer emits physical declarations first, logical overrides second; public mobile logical declarations take precedence over the existing important physical fallback, including inherited vertical writing mode. No arbitrary styling or Page Model shape migration.
- Pointer and keyboard resize map physical axes to the currently authored logical counterpart using computed writing-mode; existing physical-only nodes are unchanged. Preview, cancellation/selection re-render rollback, actual used size and persisted patch share the same exact axis keys. Physical fallback survives logical resize; appearance snapshots intentionally do not transfer layout dimensions or writing mode.
- Exact Save/Publish browser fixture expanded with vertical mode, four logical dimensions, native keyboard resize, undo/redo, separate save/publication and live computed-style parity. No automatic save/publish.

## Verification
- 41/41 focused tests (visual-effects, capability-contract, style-snapshot and canvas-alignment, via project TS extension loader); rejects forged imports at server and checks command atomicity, inheritance, layout clipboard boundary, axis selection and preview rollback.
- Syntax checks PASS. Local Chromium launch blocked prior to assertions: wrapper /usr/bin/chromium cannot exec /usr/lib/chromium/chromium (exit 127). New browser fixture not marked passed. Full exact runtime lifecycle, production and physical-device acceptance remain OPEN. No migration/new dependency/paid service.
