# EDT-017 authored element lifecycle check

**Date:** 2026-12-19  
**Plan:** 77.44 / WEB-011 → 77.44.7.D, D-06  
**Branch / tested HEAD:** `v2/foundation` / `64a8ae0214411308041511626a759115a7c522d2`

## Results

- PASS — `CHROMIUM_PATH=/usr/bin/chromium python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 --test-name-pattern='typed authored elements survive Inspector edits' tests/browser/editor-content-system.test.js` (1/1; 131.9 s).
- PASS — `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/editor-content-initial-publication-contract.test.js tests/editor-accessible-icon-label.test.js` (26/26; 0.9 s).

The real Chromium Editor flow covers Text, Heading, Link, Button, Icon, Divider and Spacer alongside the broader authored-content set. Assertions exercise Inspector field routing, accessible names and validation, Canvas rendering, Save/reload draft persistence, and the separate explicit Publish boundary. The contract tests also reject unknown node types at server publication, block private Editor media URLs, and cover accessible-label fallbacks.

## Scope and remaining acceptance

This is partial EDT-017 evidence only. The browser test uses an in-process fixture server and does not prove signed-in two-tenant isolation, real production persistence, or every private-domain-data path. No production data was changed; no Worker was deployed. D-06 and EDT-017 remain open pending the complete tenant/security and release evidence required by the plan.
