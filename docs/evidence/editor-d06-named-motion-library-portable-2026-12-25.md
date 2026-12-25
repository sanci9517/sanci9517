# D-06 / EDT-040 M4 — portable private named motion library

Status: RELEASED, exact scoped evidence / D-06 OPEN / NOT CERTIFIED.

The named account motion library now supports explicit data-only export and checked merge import through a versioned `sanci-editor-named-motion-presets` JSON envelope. The import preview validates exact kind/version/keys, byte and count bounds, labels and finite timelines; rejects duplicate names and arbitrary data, never overwrites existing IDs or account preferences before explicit confirmation, assigns fresh private IDs to imported records, and respects the same account/session/tenant revision CAS. Preview is local; account mutation is explicit and independent of Page Model Apply/Save/Publish. The export only returns the user's own verified private preset list as copyable data, not a public URL. Stale account clears transfer state and hides old workspace; no browser-shared cache, no arbitrary code, no production data test writes or new service.

## Local verification
- Editor820/820 and auxiliaries, portable strict envelope/merge unit tests, backend29/29 previously, cache26/26 yts=g graph66/221, typecheck, pinned Wrangler dryrun/diff PASS, fixed-shell3/3 with exact stylesheet token. Initial browser fixture's `summary` selector matched the newly nested transfer disclosure; targeted only direct summary without weakening application assertions.
- Real Chromium named library1/1 PASS8.99s: data-only save/rename/replace/load detached, exact export format, duplicate-label import preview denial with zero writes, valid preview local and explicit merge with fresh ID, no Page Model POST, CAS conflicts and account switch protection.
- Final actual isolated Worker two-Creator combined3/3 PASS230.59s (native161.23s, Twitch23.71s, YouTube40.13s). Actual account UI distinct preset names, export and fresh-ID import per owner, no page writes for library, reload restores only own account's named data, explicit Apply separate. D-06 remains OPEN/NOT CERTIFIED. Exact production gate pending.

Combined exact production verification: [#26–28 release closure](editor-d06-outline-icon-2026-12-25.md#exact-production-closure--2026-12-25-2030-cet).
