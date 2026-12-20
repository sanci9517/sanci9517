# D-06 rétegfa: tényleges drop virtualizált görgetés után

Scope: `77.44.7.D` / WEB-011, EDT-011. A korábbi 1000 csomópontos teszt a görgetés alatt igazolta a drag source sor megtartását, de a végső dropot megszakította. A regresszió most a tényleges, böngészőből végrehajtott dropot is ellenőrzi.

## Eredmény

- A 1000 elemű Page Modelben a felső testvérelemet elindított pointer-drag közben a virtualizált rétegfa aljára görgeti, majd a végső testvér elé ejti. A teszt igazolja a célhely jelölését, a forrás sor végigmountolását és a végső testvérsorrendet.
- A művelet a normál hierarchy parancson keresztül, egyetlen piszkozatmódosításként történik. Nem ment és nem publikál. A keresésből szűrt kijelölés visszaállításának ellenőrzése ugyanabban a nagyoldalas regresszióban megmaradt.
- A runtime forrás nem változott; nincs Worker deploy vagy D1/R2 művelet.

## Ellenőrzés

- A célzott 1000 elemű Chromium teszt: **1/1 PASS**.
- A teljes `tests/browser/editor-layer-tree-persistence.test.js`: **17/17 PASS**.
- A jelenlegi, változatlan runtime SHA `505ebdd` teljes Editor Core helyi suite-ja **754/754 PASS**, exact-SHA GitHub Editor Core CI mind a 12 layout-sharddal **PASS** (runtime ellenőrzés a [page-route kiadási bizonyítékban](editor-d06-cross-page-route-only-audit-2026-12-20.md)).
- Mivel ez csak tesztharness és dokumentáció, nincs új GitHub workflow vagy Worker deployment; a korábbi runtime-hoz új CI-t nem állítunk.

## Kiadási állapot

- A hozzá tartozó production runtime `505ebdd7c2622b5b8af0005641584e9c62efdbc2`; Worker version `83d63a9b-eac9-4625-bbe1-b7c50d49206f`, **100%**, health HTTP **200**. A teszt-only változás ezt nem módosítja.
- A teljes Visual Editor acceptance, a teljes EDT-011 és D-06 **OPEN / NOT CERTIFIED**. Ez az automatizált drop-próba nem váltja ki a tervben a teljes Editor végére halasztott kézi/fizikai elfogadást.
