# EDT-020 dynamic SANCI block checks

**Date:** 2026-12-19  
**Plan:** 77.44 / WEB-011 → 77.44.7.D, D-06 / EDT-020  
**Branch / tested HEAD:** `v2/foundation` / `f62535a` (only documentation commits followed the tested source)

## Results

- PASS — `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-blocks.test.js tests/browser/editor-domain-sources.test.js tests/browser/editor-creator-widgets.test.js` (3/3 browser tests). The curated library creates editable block instances and keeps draft Save separate from Publish; Schedule preview reads the true public source only after explicit request and does not write to the source domain; Creator widgets render only after explicit page Publish and retain responsive/editor media behavior.
- PASS — `node --test public/editor-v2/tests/authored-live-content.test.js public/editor-v2/tests/creator-widgets.test.js public/editor-v2/tests/authored-widget-contract.test.js` (15/15). These verify bounded typed configuration, approved data fields, stale/error handling, safe markup and links, and valid authored widget defaults.

## Scope

This is partial evidence for Schedule, live-content and authored Creator widget configuration. It does not cover every shop or membership source, prove that all source-domain records are never copied in every flow, or certify multi-tenant production behavior and the full D-06 release matrix. No production data was changed and no Worker was deployed. EDT-020 and D-06 remain PARTIAL / OPEN.
