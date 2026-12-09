# INT-011 — Twitch chat transport hardening — 2026-12-09

Állapot: LOCAL PATCH / TARGETED PASS / RUNTIME RELEASE OPEN. Ez nem igazolja a teljes Twitch vagy chatbot elfogadását.

- [x] Helyi javítócsomag: a manuális Helix és managed bot közös nyers Unicode-ellenőrzése, legfeljebb 500 code point, 16 KiB korlátos szigorú UTF-8/JSON válaszfeldolgozás, ellentmondó siker-válasz kizárása, opcionális provider broadcaster/sender ID egyezés, nyolc további ismert drop-code megőrzése, forráscsatornára korlátozott managed küldés megtartása, bizonytalan write automatikus ismétlése nélkül.
- [x] A csomag helyi, izolált 7/7 Node regressziója újrafuttatva (Node v22.16.0, experimental-strip-types + helyi extension-loader); 0 FAIL. `tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --strict src/core/twitch-chat-message.ts src/core/twitch-chatbot-sender.ts` exit 0. `git diff --check` PASS az izolált munkapéldányban.
- [ ] A teljes repository build, kapcsolódó régi regressziók és teljes integration suite, feature traceability frissítés a runtime kód változásakor, migration safety gate és deploy dry-run; a GitHub klónozás DNS hibával blokkolt ebben a környezetben. A javítócsomag nem a production forrás része.
- [ ] Költségkapu: Cloudflare build-limit API has_reached_build_minutes_limit=false; billable-usage/info és account subscriptions HTTP 403. A production trigger typecheck + deploy:safe, a docs/** kizárt. Nincs új dependency, migration, D1/R2 írás, provider action, új branch vagy runtime deploy ebben a körben. A 0 Ft-os keret teljes ellenőrzése OPEN.
- [ ] Exact-SHA production deploy, smoke és valós Twitch-fiókos acceptance; ezek nem helyettesíthetők izolált mock tesztekkel.

Forrásalap: 80c37fcc5db05d98a7095acb947c32b2d2518455. A helyi csomag git blob SHA-1 lenyomatai (nem távoli runtime blobok): 

| Útvonal | Eredeti | Helyi módosított |
|---|---|---|
| src/core/twitch-chat-message.ts | a0e6349037fc4751f0482e1cfec26780df453a18 | f39f6a3d9b9d6d86dd6933f82b18d91ca28da4cb |
| src/core/twitch-chatbot-sender.ts | 182cb880869f881cd2ed37cc6e26bfe10317a2e0 | dc8310e68212627095fec006618ce8ebe228429b |
| tests/twitch-chat-transport-hardening.test.mjs | új | f00723637f6ffae0266ce65d13530e472d9515f8 |

A beszélgetéshez átadott javítócsomag: sanci9517-twitch-chat-transport.patch. A teljes INT-011 és a kanonikus főkurzor változatlanul OPEN / NOT CERTIFIED. A Visual Editor változatlan.
