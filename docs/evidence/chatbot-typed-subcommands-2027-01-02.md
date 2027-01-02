# Típusos compound subcommand — helyi ellenőrzés (2027-01-02)

## Eredmény és határ

Friss, elszigetelt `v2/foundation` worktree-ben elkészült egy korlátozott típusos argumentumút a már támogatott, pontos két-tokenes szöveges alparancsokhoz. A parancs kötelező, típusos word, integer vagy choice mezőkből 1–3-at fogad; a sablon csak az ezekhez tartozó `{{args[0]}}`–`{{args[2]}}` változókat használhatja. A beérkező értékek a meglévő közös normalizálón és policy-ellenőrzésen mennek át. A pontosabb, három-tokenes útvonal elsőbbséget élvez a két-tokenes útvonal lehetséges argumentumai előtt.

A régi két- és három-tokenes, argumentum nélküli parancsok megmaradnak. Más argumentum-policy, opcionális mező, alias, költséges vagy action parancs nem megengedett. A timer és flow hivatkozás továbbra is blokkolt. A portable V1–V4 kifejezetten skipeli a compound route-ot; export/import nem alakítja át szabad bemenetű paranccsá. Aktiválás nem része a helyi admin-előnézetnek.

## Ellenőrzés

- `npm run test:chatbot`: **562/562 Node**, **158/158 Chromium** PASS.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS; D1-migrációt nem alkalmaz.
- `python3 tests/plan-contract.test.py`: **22/22** PASS.
- `python3 scripts/build-feature-traceability.py --check`: **396/396** forrás-hozzárendelés PASS.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`: PASS; cursor `77.44 / WEB-011 → 77.44.7.D`, funkcionális elfogadás továbbra is NOT CERTIFIED.
- Az érintett JavaScript szintaxisellenőrzése és `git diff --check`: PASS.

Kiemelt regressziók: hibás, hiányzó vagy többlet argumentum; pontos nested route precedence; szerepkör- és cooldown-kapu; private runtime és managed bot közös resolver; szintetikus előnézet; két admin szerkesztője; timer/flow és portable kizárás. A teljes Chromium suite mindkét adminhéjban explicit draft mentést ellenőriz.

## Ki nem adott állapot

Ez helyi forrás- és teszteredmény. A Wrangler dry-run, az aktuális hivatalos nyilvános Twitch OFFLINE ellenőrzés, a kiadás előtti D1 SELECT, a push, hosted CI, automatikus deploy és éles forrás-visszaellenőrzés még nincs igazolva ebben a receiptben. A kiadás előtti production D1 ellenőrzés kizárólag SELECT volt: migrations 95, pages 48, revisions 822, media 55, audit 1580; `rows_written=0`, `changed_db=false`. Tulajdonosi kézi aktív-csatornás parancspróba és D-06 acceptance nincs állítva. Éles D1 írás, migráció, R2-művelet vagy Twitch/provider-hívás nem történt.
