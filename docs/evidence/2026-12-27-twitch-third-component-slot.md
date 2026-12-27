# INT-011 — Twitch third component Extension slot compatibility

The [Twitch changelog](https://dev.twitch.tv/docs/change-log/) dated 2026-12-14
documents the increase from two to three component Extensions; Get User
Active Extensions now returns component keys 1, 2 and 3. The server and
tenant interface now share the correct seven-slot capacity (3 panel, 1
overlay, 3 component). The primary legacy form already permits numeric 3
and uses the corrected common server validator. The existing conservative
replacement fence now requires all seven slots to be visibly active before
a staged different-ID replacement, preserving duplicate detection and
never interpreting a missing or hidden slot as safely empty. Slot 3 uses
exact current coordinates and the existing explicit confirmation and
single-shot readback; slot 4 remains invalid. No automatic changes,
settings or real Twitch Extension actions.

Focused tests: 44/44 API/SQLite; 2/2 DOM and real mobile Chromium exercising
missing third slot refusal and visible slot selection. Bundled Worker
two-creator test added for exact third-slot writes with independently
mocked provider responses only.

Actual disposable bundled Workerd/D1 two-creator focused case 1/1 passed;
full Workerd suite 22/22, expanded Helix 284/284, backend 832/832, extra
OAuth/ownership/shared chat/contract 52/52, plan 22/22, trace 396, WEB013
169/169, typecheck, migration gate and source dry-run passed. Full real Chromium regression 172/172 and additional managed-admin
subset 5/5, zero failures or skips.

Preceding #34 is verified live: GitHub
85750d7b17470c57fd683147e6ba2430322e67ce, Cloudflare build
0899b46e-4cc2-49a6-a916-8239fd136f72, deployment
2fed05d9-592b-4e49-975f-c304dbd71722, version
7767986d-540f-4526-ac93-eb480c243e26 at 100%; health and all four exact
asset SHA-256 values matched. Production D1 unchanged, 883 reads / zero
writes; named-counter mutation readiness absent. No account setting changes.
