# BR03 localized clock variables

## Scope

This change adds eight fixed clock variables for command replies:

| Zone | Hungarian | English |
| --- | --- | --- |
| UTC date | `clock.utc_date_hu` | `clock.utc_date_en` |
| UTC time | `clock.utc_time_hu` | `clock.utc_time_en` |
| Budapest date | `clock.budapest_date_hu` | `clock.budapest_date_en` |
| Budapest time | `clock.budapest_time_hu` | `clock.budapest_time_en` |

Values come only from the accepted signed chat event timestamp (`occurredAtMs`). They do not use a viewer-supplied override, the process clock, or the host locale. HU uses a fixed 24-hour representation; EN uses a fixed 12-hour representation. The Budapest variants use the `Europe/Budapest` IANA zone, including its daylight-saving transitions. Existing clock variables retain their previous output.

## Runtime and import boundaries

- The variables are registered in command compilation, builder examples, and the tenant command selector.
- Portable import recognizes and preserves these templates, but imported commands remain disabled and are not activated.
- Managed timers explicitly reject all eight variables because a timer has no signed chat-event timestamp.
- Existing role, cooldown, point-cost, activation, and message-budget fences remain in the normal command path.

## Local verification

The focused clock, portable-import, and managed-timer tests passed **66/66**. These cover signed event-time rendering, DST transition examples, absent/stale event timestamps, ignored caller overrides, unknown locale rejection, point-cost gating, disabled-only import round-trip, and managed-timer rejection.

Both targeted browser files passed **18/18**. The command builder showed, inserted, and previewed all eight options; the managed tenant workspace likewise inserted all eight and checked each synthetic example.

`npm run typecheck`, Worker production source smoke (**10/10**), and the Web 013 migration safety gate passed. Wrangler deploy dry-run completed successfully and did not publish. No production D1 or R2 writes were made. The live stream was not touched. Hosted CI and deployed-runtime status are intentionally not inferred from these local checks.

## Acceptance boundary

This is a chatbot command-template change. It is not evidence for Visual Editor manual acceptance and does not change D-06, device, accessibility, or 396-mapping certification status.
