# Creator schedule publication lifecycle release — 2026-12-15

Scope: canonical 77.44.7.D, D-06 remains OPEN / NOT CERTIFIED. This is a shared Admin / schedule partial release, not full Editor acceptance.

## Source and release
- Production branch: v2/foundation. Runtime SHA: 78eec5bfbef0ed1b57ff978b22a208ead4e64d53.
- Exact reviewed preflight candidate: afc07a1268b26bc8b0c09d459c747293aadf3189. Git tree comparison confirmed the only difference from the runtime SHA is the non-runtime .github/workflows/creator-release-candidate.yml file. No other branch was created and the main ref was advanced with expected-head, force=false.
- Preflight workflow: 49547047474 / job 152550948454: SUCCESS. Prior run 49546757275 found the edit-dialog feedback shown outside the open dialog; corrected before release.
- TypeScript, migration safety, plan and 396 source mappings, schedule 69/69, Admin 37/37, schedule Chromium 2/2, real Worker with isolated D1/R2 and two Creator accounts 1/1, Wrangler dry-run: PASS. No changes to the tested source.
- Production D1 SELECT-only preflight: required tables 6/6, 7 events, 0 publication sidecars, 0 orphan/invalid JSON publication sidecars; changes=0, rows_read=634, rows_written=0, changed_db=false. Postflight 7 events, 0 publication sidecars, 0 orphans; changes=0, rows_read=55, rows_written=0, changed_db=false.
- Cloudflare build 9372fad3-ce8f-477f-986f-1646f36ee035: SUCCESS, commit 78eec5bfbef0ed1b57ff978b22a208ead4e64d53, npm run deploy:safe. Deployment 6e6ad566-aa9a-4c2c-8110-c3ab3575ac0c; Worker version 3611abef-407e-4284-bdec-f03f6d663de7, 100% traffic. Builds-by-version confirms exact commit.
- Production smoke 49547846799 / job 152553770278: SUCCESS, /api/health HTTP 200, changed public JS exact SHA-256 047578d03f56fc3cc4f5a35471aff9c0ccd2e949eed56ac7c342f5af927fe6a6; backing /admin-schedule.html denied (410).
- Exact runtime F0 49547846750, canonical plan 49547846896 and active-point audit 49547846843 PASS. Editor Core 49547846821 and Twitch 49547846687 in progress when recorded. Earlier d686 Editor Core 49387379006 is now SUCCESS.
- No production user events published or deleted. No live authenticated manual acceptance claimed. No new service, billing or migration.

## Delivered
Creator schedule draft, current published, unpublished modification and invalid snapshot states; week/list status, explicit republish and withdraw, tenant-fenced sidecar cleanup on deletion, private notes and cover excluded; responsive action wrapping, keyboard focus recovery and edit-dialog feedback. The prior candidate evidence remains historical. Full shared Creator Admin parity, D-06, physical-device and real two-account acceptance remain open. Next dependency-ready work: separate footer management, keeping draft/publish and tenant-owned page reference constraints; no footer implementation claimed.
