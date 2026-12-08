# EDT-040 M2 / Visual Editor D — shared visual multi-element keyframe timeline

2026-12-08. Local development baseline `65349773`. This is the explicitly
planned shared timeline/markers/zoom/seek preview increment. Existing
single-node keyframe authoring, bulk copy/disable/inherit and atomic stagger
authoring remain unchanged. Full Motion Studio, D acceptance, hosted CI,
browser/physical acceptance and production release are not certified here.

## Implementation and safety

- An Inspector shared timeline is mounted for multi-selection. Require 2–64
  distinct, current-page, visible elements with valid applied custom
  keyframes on the active responsive device. Missing, hidden, explicitly
  off, corrupted, root, stale hierarchy or invalid selections are rejected.
  The panel describes how to apply the missing timelines rather than silently
  previewing only a subset. The existing bulk authoring controls retain lock
  and atomic history guards; the new preview is read-only.
- Rows are deterministically ordered by actual layer-tree ancestry and sibling
  indices, independent of click/primary selection order. Each detached row
  preserves its responsive source/inheritance, own easing, delay, duration,
  typed changed-track summary, and exact absolute frame-marker time
  (`delay + duration * offset / 100`). Shared duration is the maximum row end,
  bounded at 3,000 ms; inherited/off device semantics reuse the existing
  validated model. In-view timing is explicitly described as simulated from
  a common preview origin, not public scroll-trigger scheduling.
- Native accessible Play/restart, Pause/resume, Stop, keyboard range seeking,
  sorted labelled keyframe marker jump and bounded 1×/2×/4×/8× horizontal
  timeline zoom. Each layer has its visual delay/duration bar, diamond markers,
  common cursor and text timing/track labels. The timeline has a focusable
  horizontally scrollable region. Status announcements occur only when state
  changes; display time is not a continuous live-region announcement.
- The existing native keyframe effect builder preserves authored baseline,
  easing, no-repeat, `fill:none`, and neutral terminal values. A single
  local animation-frame clock drives the exact same absolute currentTime on
  all paused native effects, honoring their different delays and durations.
  Seeking pauses the clock; resume continues from that exact position.
  Delay, end, stop, completion, disposal and unavailable/malformed effects
  restore steady styles. Neutral-only rows contribute timing without a
  meaningless animation. No public runtime/publishing changes.
- Root Editor lifecycle coordinates the single-node and shared preview;
  Inspector replacement, canvas redraw, selection/device/page switch,
  reduced motion, document visibility and pagehide cancel/release all effects.
  A stale context or disconnected target fails all effects atomically. Page
  object identity plus active device/selection/target identity prevents
  continued playback on colliding logical node/page IDs. No per-frame
  computed-style or global DOM queries, no API calls, storage, commands,
  history entries, draft writes, Save or Publish. No new dependency.

## Local verification

| Gate | Result |
| --- | --- |
| `node --test public/editor-v2/tests/shared-motion-timeline.test.js public/editor-v2/tests/motion-keyframes.test.js public/editor-v2/tests/motion-batch.test.js` | 20/20 PASS (6 new shared tests) |
| JavaScript parse for core/UI/hosted browser test and diff check | PASS |
| Real Editor Chromium regression `tests/browser/editor-motion-keyframes.test.js`, named EDT-040 shared visual timeline | BLOCKED at launch; the system Chromium wrapper cannot find `/usr/lib/chromium/chromium`. Hosted regression retained, not a local browser PASS. |

The tests verify deterministic ordering including nested layers, delays and
marker times, duration/limits, responsive inheritance, neutral tracks, hidden
or malformed selections, no model mutation, exact common clock
seek/pause/resume/end, atomic cancellation of missing or broken effects,
disconnected/reduced-motion/stale context handling and isolated instances with
colliding IDs. The actual UI module is exercised in a DOM/WAAPI harness
for labels, marker jump, zoom bounds, pause/stop, visibility and disposal.
The real browser regression uses two different delays/durations, checks authored
baseline before/after a row's active interval, equal native currentTime when
both are active, keyboard seek/end, marker jump, zoom scrolling, reduced
motion and device/selection cancellation, with no draft Save or Publish
requests. This regression still requires a runnable Chromium.

No production data, deployment, provider consent or paid dependency was
changed by this local implementation. Full manual/physical and complete
Visual Editor acceptance remain deferred under AGENTS.
