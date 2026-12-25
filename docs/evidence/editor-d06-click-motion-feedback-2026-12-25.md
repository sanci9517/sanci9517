# D-06 / EDT-040 — native click-triggered animation feedback

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

The existing typed keyframe model now supports one `on-click` trigger only for an authored native button or link. No arbitrary code, click simulation, navigation replacement, or business action is added. A fresh click feedback timeline defaults to neutral start/end and a restrained midpoint; duration 120–800 ms, zero delay, one forward pass, all frame opacity 1, translations ±16 px, scale .9–1.1 and rotation ±5°. Unsupported nodes, values or imported payloads fail closed; existing timelines are unchanged. The Inspector shortcut is explicit, editable and does not play until Play is pressed; Apply is a draft operation, Save and Publish are distinct. Native trusted primary click and keyboard activation play the visual effect without cancelling Page Action or a link's default behavior. Synthetic events, disabled/aria-disabled, decorative and hidden targets are excluded, and a running animation does not restart. Reduced-motion immediately cancels, pagehide and renderer teardown clean up. No fake trigger, permission, migration or provider changes.

## Local verification

- Editor core: 815/815 plus auxiliary gates.
- Backend Save/Publish validation: 60/60, including invalid source/delay/repeat/opacity denial.
- Actual Chromium motion/keyframe suite: 21/21, including trusted mouse and Enter activation, real Page Action, synthetic denial, reduced-motion and separate Save/Publish.
- Asset cache closure 24/24, compact yts=9, graph 62 modules / 213 import edges, both shell identities.
- Typecheck, Wrangler dry-run and whitespace checks passed.
- Actual isolated two-Creator Worker/D1/R2 combined fixture 3/3 PASS (211.90s), including native interaction 1/1 150.56s, Twitch 20.47s, YouTube 33.86s. Initial fixture failed because a freshly added legacy button has no Page Action Inspector until a typed content property is edited; the exact ordinary Inspector sets a same-site href then clears it, converting the authored button and exposing the typed Page Action. No runtime injection or test relaxation. Follow-up: safe authored button/link creation from palette without requiring a first content edit. Real isolated Save/Publish and public trusted activation, synthetic denial, reduced-motion and Page Action succeeded.

## Release gate

All preceding exact runtime releases must close independently; apply only the exact candidate diff on the then-current head, rerun canonical 396 traceability/plan/migration/typecheck/dryrun, compare local and remote Git tree, confirm exact CI, Cloudflare 100% rollout, live hashes and read-only D1 counts. No production test records, data or permission writes. D-06 and EDT-040 remain OPEN until remaining canonical motion groups and acceptance gates are satisfied.

Combined #19–22 runtime rollout and exact hosted CI evidence: [native dialog / combined release](editor-d06-native-dialog-motion-2026-12-25.md#exact-combined-production-and-hosted-ci--2026-12-25). This scoped slice is not a standalone intermediate production deployment; D-06 remains OPEN/NOT CERTIFIED.
