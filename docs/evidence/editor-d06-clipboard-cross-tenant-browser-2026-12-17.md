# D-06 / EDT-038: billentyűzetes rétegvágólap tenant-határa

## Eredmény

A helyi, valós Chromium Editor UI-próba ugyanabban a böngészőprofilban töltötte be Alpha és Bravo fiókját. A két tenant ugyanazt az oldal-, root- és node-ID készletet kapta, így az azonosítók önmagukban nem különböztették meg őket. A teszt szándékosan elérhetetlenné tette a `navigator.clipboard` API-t.

Alpha rétegkijelölésén a `Control+C` továbbra is működött az Editor saját memóriabeli, site-scope-olt vágólapjával. A Bravo munkamenetében a `Control+V` nem illesztett be semmit, a beillesztés tiltva maradt, és a szerver nem kapott Save/Publish kérést. Bravo ezután használhatta a saját vágólapját. A böngészőprofil Alpha-ra visszaváltásakor és az Editor újratöltése után a Bravo másolata nem jelent meg és nem volt visszaállítható.

Ez automatizált, két tenantot szimuláló integrációs ellenőrzés. Nem éles Workerhez vagy Tina valódi munkamenetéhez kapcsolódik; ezért az EDT-038 csak **PARTIAL** marad. A felhasználó egyébként már kézzel igazolta a Tina-fiókban a rétegduplikálást, mentést, újratöltést és törlést. Teljes Editor elfogadás előtt újabb részleges kézi tesztet nem kérünk.

## Ellenőrzések

- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-node-clipboard.test.js` — **3/3 PASS**; meglévő keyboard copy/paste, scope nélküli tiltás, valamint két tenant közti billentyűparancs-izoláció és fiókváltás.
- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/clipboard-selection.test.js` — **4/4 PASS**; pontos site-scope egyezés, azonosítóütközés és hiányzó tenant-scope negatív esetek.
- `git diff --check` — **PASS**.

## Kiadási állapot és határ

Ez kizárólag böngészőteszt, elfogadási bizonyíték, terv- és acceptance-nyilvántartás frissítése; runtime vagy adatbázis nem változott, D1/R2 írás és Worker-deploy nem történt. A megelőző runtime SHA `316b4f11fc96c75319bbe6bb43c3404598644505` exact-SHA CI-je korábban PASS volt. E teszt/docs commit `[skip ci]`, ezért hozzá nincs új hosted CI-eredmény állítva. A méréskor aktív Worker-verzió `a941a363-3c4e-4f91-9700-7b4da01ce834` volt 100%-os forgalommal; production health HTTP 200. A teljes EDT-038, D-06, `77.44.7.D` és Visual Editor elfogadás nyitott. Save ≠ Publish.
