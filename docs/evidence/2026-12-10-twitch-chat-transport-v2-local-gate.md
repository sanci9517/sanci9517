# INT-011 — Twitch chat transport V2 — 2026-12-10

Állapot: LOCAL PATCH / TARGETED PASS / RUNTIME RELEASE OPEN. A tegnapi csomagot bővítjük; a runtime az éles ágon még változatlan.

- A két, aktuális GitHub HEAD-ről olvasott forrás blob SHA-ja byte-pontosan egyezik az izolált munkapéldány alapjával: a0e6349037fc4751f0482e1cfec26780df453a18, 182cb880869f881cd2ed37cc6e26bfe10317a2e0. Alapcommit: 11b35801fc3b8679f196ff8d46fba7329e33e16d.
- A közös credential- és message-ID-validáció a manuális audit/provider hívás előtt elutasítja a hibás adatot; a két sender azonos meglévő managed drop-code allowlistet használja, ismeretlen provider adatot nem ad ki. A nyers Unicode-szűrés, bounded 16 KiB UTF-8/JSON, saját csatornára korlátozott managed küldés, opcionális provider identity check és no-retry megmarad.
- 10/10 izolált Node v22.16.0 regresszió PASS (7 korábbi + 3 új), strict TypeScript 5.8.3 mindkét modul PASS, git diff --check PASS. Mock provider, nem élő Twitch és nem teljes repo. A teszt automatikus integration runnerbe regisztrálása, teljes CI, traceability, deployment safety, Wrangler dry-run és valós két-tenant/provider acceptance OPEN.
- Cloudflare build-limit has_reached_build_minutes_limit=false; billable-usage/info és subscriptions HTTP 403. A teljes költségkapu nem igazolható, a repo klónozása DNS-hibával blokkolt. Nincs runtime push, deploy, D1/R2 írás, migráció, új dependency vagy provider action.
- A beszélgetéshez átadott összevont javítócsomag: sanci9517-twitch-chat-transport-v2.patch, SHA256 17137420d14da56c800fe3db2ce96b19f1431324a27cbbc41eb1beec5745cf35. Helyi új blobok: twitch-chat-message.ts 78b476cfacba5cfd86e980fb2b11748ade7287d7; twitch-chatbot-sender.ts f3ddf104b6acf94c92bfe46d810b5e7a7a79ff18; tests/twitch-chat-transport-hardening.test.mjs ccc23d87aed0f0a3f902b0153634304db6d05e30. Ezek nem távoli runtime blobok.
- Teljes INT-011, 77.44.7.D, chatbot és főkurzor OPEN / NOT CERTIFIED. Visual Editor változatlan.
