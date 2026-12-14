# Creator oldalhierarchia és átirányítás – 2026-12-14

Állapot: PARTIAL / OPEN / NOT CERTIFIED.

- Kiadás: `be6ae28419b6ce5f2ed0aa09311fa558b0aeef76`; jelölt: `f921dda21274aea98c451d24734367ddf1518fea`. Célzott CI https://github.com/sanci9517/sanci9517/actions/runs/49327416720 PASS: TypeScript, Admin preferences/shell, meglévő média- és oldal-életciklus regressziók, WEB013, izolált két Creator Worker/Chromium, meglévő Admin böngészőregressziók, migration safety gate, Wrangler dry-run.
- Cloudflare build `2f383680-c576-4a45-8d67-0c8ce1016903` success, deployment `21768da5-371f-4528-a0c2-b75c6f3fc86f`, version `7db1d1b3-e70d-4efd-b5be-ba0ed1bc4cdd`, 100% rollout. Production source smoke https://github.com/sanci9517/sanci9517/actions/runs/49328019482 PASS; F0 https://github.com/sanci9517/sanci9517/actions/runs/49328020192 PASS.
- A korábbi kiadás két elavult forrás-fingerprintje a változatlan feature-elfogadási állapotok mellett frissítve: `a8882eae6509020e0078bfa1feab3f84123d3ad3`; canonical plan és active audit PASS (49327868192, 49327868484).
- Megmaradt a kezdőlap rögzített útvonala, a 10 oldalas korlát, a külön draft/élő állapot, a session és site fence, a ciklus és másik site parent guard. A publikus URL egy szegmens a Creator prefix alatt, nested URL nincs kész. Éles adatírás vagy migráció nem kezdeményezve, két éles fiók kézi elfogadása nem történt.
- Következő jelölt `e061cad0e5a0a3c94ef60710885cc6839575f6c8`: közös menüszerkesztő saját site és owner session adapterrel, lusta létrehozás az első mentéskor, GET nem ír, külön menüpublikálás, saját publikus URL vetület, nested menüpontok. CI szükséges, még nincs élesítve. Lábléc és layout override OPEN.
