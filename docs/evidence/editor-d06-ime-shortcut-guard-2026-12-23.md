# D-06 — preserve IME keyboard ownership (2026-12-23)

## Change

Editor-wide keyboard shortcuts now return without preventing the browser event while an input method editor is composing (`isComposing`) or reports the legacy composition key code `229`. This covers undo/redo and other global Editor shortcuts, leaving the IME in control of the composition sequence. No Page Model or server write occurs for those events. The Editor entrypoint cache token was advanced; no new dependency or data migration was added.

Runtime source: `b542945d782d3f3e0450f7eedd38422d6efc7ca2`.

## Verification

- Chromium Editor lifecycle: **1/1 PASS**, including both a composing Ctrl+Z event and legacy `keyCode 229`; neither event is prevented and the selected model style remains unchanged. The same test verifies ordinary Ctrl/Meta Undo/Redo, mobile toolbar history, Save/reload, and separate Publish.
- Full local Editor Core: **792/792 PASS**; typecheck **PASS**; public asset cache graph **20/20 PASS**; plan contract **22/22 PASS**; canonical plan and all **396** traceability mappings **PASS**; migration safety and active-point audit **PASS**.
- Production D1 preflight was SELECT-only: domain count 1; active users without membership 0; default-setting mismatches 0; snapshot tables 0; no foreign-key failures; `quick_check=ok`; 392 schema objects.
- Wrangler `deploy:safe --dry-run`: **PASS**, 577 public assets read; no migration applied.
- Cloudflare deployed Worker version `b486cf91-1a92-48d4-95c3-2fba0e7e9418` at 100%. Exact-source production smoke workflow #1077 **PASS**. Direct route checks from this environment returned HTTP 403; the workflow's production source smoke is the positive release verification.
- Exact-SHA GitHub Editor Core #4604 is still in progress; its main test job passed while five layout shards and isolated Worker media upload remained active at capture time. Twitch Integration #3974 **PASS**; canonical plan #1835, active point #1377 and F0 #2877 **PASS**.

## Acceptance boundary

This closes only the IME shortcut regression slice. It does not certify full EDT-003–005, D-06, 77.44.7.D, or the Visual Editor. The second-account Turnstile `600010` remains a Cloudflare generic challenge failure; no bypass or security downgrade was made. Owner-controlled final Editor acceptance remains separate.
