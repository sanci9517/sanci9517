# SANCI: handwritten homepage title and editorial pick
Date: 2026-12-04 UTC. Scope: public home only; existing Visual Editor gate remains OPEN / NOT_CERTIFIED.

- Approved change: use the existing handwritten brand paths beneath “Magyar gaming stream”; place one real editorial pick directly after the next stream. The card opens the existing “Az első három másodperc” article. It is an editorial selection, not an automated latest-feed claim. No new integrations, dependencies, data writes or spending.
- Runtime source: `40e103005fef93f290f39b919f72cb94fb7349e1` on `v2/foundation`, exact tree `9754dac961e801d6a4642cceb376a0e5604062a7`.
- Local: 38 targeted Node tests plus TypeScript and 17 plan contract tests passed; safe Worker dry-run and `git diff --check` passed. Two extra historical navigation assertions also fail on the unchanged baseline: a superseded stylesheet cache suffix, and an intentionally removed homepage Twitch clip. They are not new failures and were not claimed as passing.
- Chrome preview: title and card centered with no horizontal overflow at 320/768/1440 CSS pixels; SVG path animation and final stroke offset 0 observed. Accessible main heading “Sanci” and mobile click-through to the real article observed. No physical phone test; reduced-motion behavior is protected by stylesheet and test contract.
- Production D1 preflight: SELECT COUNT(*) only, 40 migration rows and zero writes.
- Production: successful build `818a93af-cbea-4eea-af18-29b87301d9b4`, deployment `a0fe77f8-a215-47e5-b5c4-e00f31f6b2d4`, version `a7d7fa52-54af-48ed-9348-1edd063746b4` at 100% as of 18:32:09 UTC. Homepage and CSS are byte-identical to the tested tree; health OK and article opens.
