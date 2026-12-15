# Shared Creator public menu integration — 2026-12-15

The published Creator menu has a wrapping, keyboard-accessible responsive bar, native details submenus, current-page indication, and colors inherited only from a high-contrast published page palette. Existing tenant-scoped link projection and separate draft/publish are unchanged. The fixed SANCI public shell was not changed.

Runtime e8a97ce80f2a27f9bd57a53000f87a9a233c9ccc, Worker build 3a11f569-e765-4a72-b66d-5269caf45827 success, deployment 33b369cf-5fbf-4a3e-8db8-05751f418fb7, version eaf30af0-a109-4449-88ed-cb11dd66351a at 100%. Read-only D1 preflight zero writes. Typecheck, WEB-013 (160), two-account real Worker/D1/Chromium including keyboard and 390 CSS px navigation, plan check and Wrangler dry-run passed. Hosted F0 49466171187 and source smoke 49466171240 passed; broader hosted suites were still running at verification.

All nine public pages of the authorized Creator site were verified HTTP 200 with the new menu; the live browser verified the logo and opening the nested About page from the menu, plus its current-page marker and return to Home. The two requested social destinations were verified. No paid services, schema changes or SANCI content changes. This is a scoped public-site release, not complete Visual Editor or multi-tenant Admin acceptance.
