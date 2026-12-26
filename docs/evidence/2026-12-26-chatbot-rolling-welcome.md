# BR-05 — managed rolling welcome on eligible verified chat

This is not a lifetime first-ever-message claim. The documented Twitch
[EventSub channel.chat.message](https://dev.twitch.tv/docs/eventsub/reference/chat)
and [IRC migration reference](https://dev.twitch.tv/docs/chat/irc-migration/)
do not expose a documented lifetime first-chat tag. The historical IRC
[first-msg example](https://dev.twitch.tv/docs/chat/irc/) does not warrant
guessing an EventSub field or adding a second adapter.

The managed bot may greet a viewer at the first *eligible* ordinary signed
chat occurrence it can reserve, at most once in a rolling 24-hour window for
the same tenant/channel/viewer, and at most one welcome per 60 seconds
globally in that site. Commands, rewards, moderation and matching keyword
rules retain priority; no fallback through an intentionally blocked
keyword. The exact stable receipt command ID does not change on a new flow
or activation, so creating a replacement does not reset a cooldown.
The existing durable command receipt, retention, quota, provider-current
grant and one-shot final exact activation claim are reused. Unknown send
status consumes the reservation; never resend. The signed owner, bot,
automation identities, external shared chat, slash/prefix commands,
stale or invalid events are excluded. No new schema, scope, external
service, extra provider data read or account configuration.

One enabled managed welcome rule is allowed, as a single literal terminal
chat reply, no graph, dynamic variable, provider effect, or private/legacy
runtime dispatch. Managed snapshot extension is present only when explicitly
activated. Old releases remain byte-compatible. Both no-code shells have
a disabled local draft authoring path with clear 24-hour semantics,
separate save/activation, exact draft and collision guards, no provider
action. Portable v1/v2/v3 does not silently reclassify this managed
welcome as a keyword; unsupported import is skipped.

Focused unit 3/3, actual signed Worker two-tenant 1/1, direct SQLite
receipt/activation 2/2, portable exclusion 1/1, and both actual native
Chromium authoring paths 1/1 each passed. Full exact gates pending.

Preceding temporal release `7679b1d68f5759f9efa8fc76df68ea4a668afedb`
had two hosted Chromium failures in Twitch run 52021231717, job
160845839050: both native UTC target editors left the target undefined.
The slower local native browser had passed. A native details toggle is
asynchronous: the input could be completed before the listener captured
the draft snapshot, or the delayed listener could overwrite entered text.
The shared authoring module now captures the exact snapshot synchronously
on summary open, disables the controls until initialized, preserves typed
input on a delayed toggle, and rejects stale snapshots or uninitialized
actions with visible status. Both real Chromium tests suppress the native
toggle callback deterministically to test the faster path, and the pure DOM
test explicitly delivers it after apply. The ES-module cache versions are
kept exact across both shells and the portable normalizer. This successor
repairs the observed race; the earlier hosted failure remains recorded.

Pre-fix full backend 822/822 passed, but the welcome candidate was updated
after discovering the preceding hosted UTC race; its earlier full gate is
recorded partial, not an exact final PASS for the changed source. The pure
delayed-toggle regression and both native browser paths now pass (4/4
temporal unit and 2/2 focused browser), with actual callback suppressed
in both browser fixtures. A fresh exact full verification follows.

The interim optional-default release `8a58442a2f1f6fb0d776c76a0584b668cf4c745c`
also had the same secondary UTC target assertion failure in hosted Twitch
run 52021596278, job 160847036592 (undefined instead of
2026-12-31T23:59:00Z). No new distinct source failure was reported.
The deterministic delayed-toggle successor regression covers both admin
shells. Do not mark the two original Twitch runs as passing.

Final exact successor verification: backend 823/823; bundled Workerd/D1
16/16; native Chromium 166/166 plus managed subset 5/5; WEB013 169/169;
TypeScript, migration safety gate, Wrangler dryrun, canonical 22 tests
and 396 exact trace mappings all PASS. The fixed UTC regression in each
shell and the new welcome paths are included. Source parent
`8a58442a2f1f6fb0d776c76a0584b668cf4c745c` was verified at 100%:
Cloudflare build bc45d43c-2421-49b9-9b48-debf36eecfb1 succeeded, deployment
e4a15db9-749d-4c56-9e25-6a8dc2b158dd version
544826fa-9d7b-452a-81d3-4415f4954bae, exact health and four prior assets.
Read-only D1 preflight ledger 83, 0083 and its effect objects absent,
native/command/stream receipts 0, draft 21 active draft 6 activation 10,
automatic public counter consent null, queue 0; 883 reads/0 writes.
Account settings remain unchanged. Exact SHA256 of this release's assets:
primary 944c6ea9e636af185a72ace0ba9ae5ae426459bef605158f597a21760c17093a,
secondary 7536c92bec4aaf098a055b672fc4fae25848f0ade68fdfd2070aac146c57e7fd,
arguments 61fc36c557c3308e3efe8bccbc7ef410c2b8b72488a74e76534738e31df8464d,
portable 46ee3edee8bbc910dac65d39cc8316fda746897a2677946e816fa396d77a3b19,
flow 77007cf5d44d1b7f262c1691d890015fccf613c2efcc7950131eddc9ca9d8715,
shared 12bac622804f801bb333df8335eb01560e2d7775b6b3e45bcd8ae5140eacf42f.
