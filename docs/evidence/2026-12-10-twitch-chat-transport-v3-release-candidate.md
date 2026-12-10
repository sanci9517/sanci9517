# INT-011 — Twitch chat transport V3 release candidate — 2026-12-10

Status: RELEASE CANDIDATE / TARGETED TEST PASS / PRODUCTION NOT DEPLOYED.

- [x] V2 alap változatlan, három további regresszió: exact HTTP 200 és hibás válaszok stream-cancel, 16 KiB streamhatár, audit-hibánál provider hívás tiltása. A célzott Node v22.16.0 futás 13/13 PASS; a két runtime modul strict TypeScript 5.8.3 és git diff --check PASS.
- [x] A teljes hétfájlos kiadási jelölt Git commit: b5a5f185c8d5f87061098a9895afcd397d1cf3d3, parent c18a9ab81d6066f32b1a553016c8084e62f1f0fc. Két runtime modul, új regressziós fájl, package.json integration runner, Twitch Integration Check workflow, traceability generator és a két forráshash + INT-011 test mapping előkészítve. GitHub fa blob-ellenőrzés: a két runtime és a teszt bitazonos a helyben futtatott fájlokkal.
- [ ] A jelölt commit Git objektum, nem az éles branch headje; nem készült új ág. A repository git klónozása DNS-hibával blokkolt, teljes integrációs/CI futás, traceability újragenerálás és Wrangler dry-run nem történt. A kész jelölt későbbi integrációját az aktuális headhez kell illeszteni.
- [ ] Cloudflare build-limit: has_reached_build_minutes_limit=false. Számlázási/előfizetési lekérdezések HTTP 403, account type standard, a 0 Ft-os kapu nem igazolható. Utolsó ellenőrzött Worker deployment: 006155ee-b443-442e-93b4-d2c6f083cf29, verzió 77cd2171-f779-4428-9cff-84234afa8c5f, 100% forgalom. Nem történt runtime ref update, deploy, D1/R2 írás, migráció, Twitch provider action vagy új dependency.
- [ ] Live két-tenant/provider acceptance OPEN. Teljes INT-011, 77.44.7.D, chatbot és főkurzor OPEN / NOT CERTIFIED. Visual Editor változatlan.

A release candidate forrásai a [GitHub commitban](https://github.com/sanci9517/sanci9517/commit/b5a5f185c8d5f87061098a9895afcd397d1cf3d3) találhatók; ez nem éles kiadás.
