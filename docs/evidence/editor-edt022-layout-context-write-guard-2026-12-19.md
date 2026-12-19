# EDT-022 Inspector layout-context write guard

**Date:** 2026-12-19  
**Plan:** 77.44 / WEB-011 → 77.44.7.D, D-06 / EDT-022  
**Runtime commit:** `6eee60540c5354a62f641584eb079d62394d93fd`  
**Exact-SHA test follow-up:** `3fcd572650953ab7ec5a815578b172b987fe7237` (test fixtures only)

## Change

The shared command engine now checks the Property Registry `layoutContext` before accepting a new Flex/Grid value through `responsive.set` or `style.set`. Responsive writes use the target breakpoint's effective context, including a `display` change in the same command. Base style writes must apply in at least one supported viewport. Clearing a value is allowed while its context is inactive, and a change to a parent layout does not remove a previously saved, temporarily dormant child override.

The Inspector continues to expose context-appropriate controls; this adds the same applicability check to the canonical style mutation commands. The Editor entry imports the new commands URL so browsers request the updated asset.

## Verification

- PASS — `node --experimental-vm-modules --test public/editor-v2/tests/core.test.js public/editor-v2/tests/layout-presets.test.js` (109/109).
- PASS — `node --experimental-vm-modules --test public/editor-v2/tests/inspector-richtext.test.js public/editor-v2/tests/visual-effects.test.js public/editor-v2/tests/layout-presets.test.js` (51/51).
- PASS — `node --test tests/editor-public-asset-cache-bust.test.js` (19/19).
- PASS — targeted real Chromium layout-context and tablet layout lifecycle suites (4/4): all shared layout types, context-specific Inspector fields, responsive Save, separate Publish, reset, and Canvas/public parity.
- PASS — `npm run typecheck`.
- PASS — `npm run deploy:safe -- --dry-run --outdir /tmp/sanci9517-edt022-layout-context`; the migration safety gate passed and no D1 migration was applied.
- PASS — plan contract (22/22), feature-traceability check (396 stable IDs), and canonical plan check.
- PASS — exact-SHA Actions for `3fcd572`: Editor Core #4439, F0 #2713, Twitch #3810, and Production Worker source smoke #978.

## Production

Cloudflare serves Worker version `57df6362-8a11-49b4-944b-16e26a37f4ca` (#4866) at 100% via deployment `7156ead4-6382-495d-a6ea-1d175a311e71`. Health returned HTTP 200. Production `app.js` and `core/commands.js` bytes match the repository SHA-256 values exactly; the deployed command asset contains the new context guard. The release was already present during post-CI verification, so no additional deploy was started. No D1 schema or tenant data was changed.

## Acceptance boundary

This is **partial EDT-022 evidence** for typed Flex/Grid context writes and their responsive lifecycle. It does not certify the full Inspector schema/control catalogue, all token and breakpoint-inheritance cases, the complete Editor, or D-06. Those remain OPEN / NOT CERTIFIED under 77.44.7.D.
