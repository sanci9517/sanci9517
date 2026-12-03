# SANCI DARK DEPTH — canonical public menu, 2026-12-03

The Editor's version 16 was saved as a draft, then separately published. Its ten top-level records are Főoldal, Twitch, TikTok, YouTube, Adásrend, Napló, Közösség, Rólam, Együttműködés, Kapcsolat. Unlisted the redundant Videos and Clips hub and the Merch teaser from public navigation only; their models and URLs were not unpublished or deleted. No platform connection or media contents changed.

The canonical header projects six primary links, and the smaller screen drawer groups the same menu into sections. Valid fallbacks survive a failed navigation fetch; the renderer preserves focus by destination when the menu refreshes, returns focus to the toggle on Escape, and highlights the Napló context on an article. Other tenant rendering remains separate. Current project-local SVGs are reused.

- Candidate: `3843cb9d5222a026254081d3de380bd5c1a8b983`, `v2/foundation`.
- PASS: `npm run typecheck`, site.js syntax check, navigation presentation (2), brand (11), navigation tenant access (3), migration safety gate, Wrangler dry run, and `git diff --check`.
- Browser QA used the actual menu version 16 payload at 320, 768 and 1024 CSS px. No horizontal overflow; desktop links become visible at 1000 px; article context marked active. Menu opened with focus on Twitch, End focused Kapcsolat, Escape closed it and restored toggle focus.
- Runtime deployment read-only D1 preflight: site-default active; schema ledger 0034; navigation draft v16 and published v16; no rows written. No migration or paid service enabled.
- Production: exact-SHA build 3265ba78-6cbc-46bf-8af4-75278dfe9b66 succeeded, deployment 39bcf975-e40d-4e80-90a4-cefb8d56afb1, Worker ee44b1eb-c35e-4870-9a77-08355f3813a2 at 100%. PASS: production site.js and menu CSS match tested bytes, health and D1 pass, six intended desktop items and three drawer sections observed, Napló navigates to the live journal, and Merch is unlisted from the drawer.
