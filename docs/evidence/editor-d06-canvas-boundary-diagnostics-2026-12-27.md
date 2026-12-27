# D-06 — Canvas-határ diagnosztika (részkiadás)

**Forrásállapot:** `3517dff8aa88570d1acd55964add7da3e99eb35c` (`v2/foundation`). Ez a commit a `0e238104e` Editor-változást és a párhuzamos `9a588feac` TTS-forráscommitot tartalmazó merge.

## Eredmény

A Szerkezetnézet/X-ray most külön méri a réteg saját tartalmának túlcsordulását és a renderelt réteg aktív vászonkereten túli kilógását. Az X-ray felirata és élő státusza külön jelzi az X/Y tengelyeket és a vászonhatáron túli rétegek számát. A jelölések munkamenet-állapotúak; kikapcsoláskor törlődnek. A mérés 1 CSS px tűrést használ, érvénytelen vagy nem mérhető geometriánál nem hibázik, és nem ír Page Modelt.

## Ellenőrzések

- `node --test public/editor-v2/tests/structure-diagnostics.test.js tests/browser/editor-design-audit.test.js` — 13/13 PASS.
- `npm run test:editor` az integrált forrásállapoton — 864/864 PASS.
- `npm run typecheck` — PASS.
- `python3 scripts/build-feature-traceability.py --check` — 396 forrás-hozzárendelés PASS; `python3 scripts/plan_contract.py` és `python3 scripts/audit-active-plan-point.py` PASS; aktuális kurzor `77.44 / WEB-011 → 77.44.7.D`, elfogadás továbbra is `NOT_CERTIFIED`.
- `npx wrangler deploy --dry-run` — PASS.
- Production Worker source smoke #1216 (`52084574163`) a `3517dff8`, #1217 (`52085074387`) a `2bca1cb3` és #1218 (`52087882794`) a `4e53efd0` forrásra — mind PASS. A későbbi rollout után a live `app.js` SHA-256 `84cc78ab0b64fbb0556f7e9505971b36fea10f7bfce048802fee38f233b591d2`, a helper `28783d0ec3a615201dfad93ea553ad07631f7e1d472cda9a27a8a33bc06ffbd8`, az Editor index `7cdad4513bae95d5e82a71bed0f27a91e6a2e07176b5ae56d19e0a18375325ba`; mindhárom egyezik a jelenlegi ági forrással. `/api/health` és `/editor-v2/` HTTP 200.
- Production D1 preflight kizárólag read-only SELECT volt: a `d1_migrations` tábla létezik, utolsó ellenőrzött migration `0082_chatbot_named_integer_counters.sql`; ehhez a változáshoz nem készült D1-módosítás.

## Éles állapot

Cloudflare Worker API legfrissebb readback: deployment `f302d0dc-9bbe-449f-9d50-c1ddcf1dcf8b`, verzió `229aae77-18ec-4994-99a8-a6349a792399`, forgalom 100%. A korábbi `ea0cfc4c-0bb8-4964-abf6-dce5fec6f421` rolloutot ez váltotta. A későbbi `2bca1cb3` exact source smoke és a közvetlen live SHA-256 egyezés igazolja, hogy a Canvas-határ diagnosztika továbbra is az éles Worker assetje.

Exact-SHA futások: Editor Core #4783 (`52084574155`), F0 #3056 (`52084574159`), Canonical Plan #1999 (`52084574205`), Active Point Audit #1535 (`52084574157`), Twitch Integration #4153 (`52084574143`) és Production Worker source smoke #1216 (`52084574163`) mind PASS.

## Határ

Ez a 38.9 egy diagnosztikai részfolyamatának igazolása. Nem tanúsítja a teljes 38.9 responsive szerződést, az EDT-025 teljes elfogadását, a WEB-011 / `77.44.7.D` követelményhalmazt, a teljes Visual Editort vagy D-06-ot. A tulajdonos által későbbre halasztott kézi és fizikai eszközpróbák nem futottak.
