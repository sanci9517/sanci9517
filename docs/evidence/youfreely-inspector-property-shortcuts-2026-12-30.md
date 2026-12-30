# D-06 – Inspector kedvencek és legutóbb használt tulajdonságok (2026-12-30)

38.7 és 38.17, EDT-021/044 részmegvalósítás. Az Inspector „Kedvenc és legutóbbi beállítások” panelje a kijelölt elemhez elérhető, kanonikus Property Registry-azonosítókat használja. A kiválasztott tulajdonság rögzíthető/eltávolítható (32 kedvenc), az eredeti natív mezők fókuszálási sorrendje alapján 12 legutóbb használt tulajdonság jelenik meg. A gyorshivatkozás a meglévő mezőhöz ugrik, szükség esetén törli a keresőt/kategóriaszűrőt és megnyitja a csoportot; nem hoz létre második értékvezérlőt vagy Page Modelt. Másik elem/fül esetén a kedvenc hivatkozás inaktív marad, de eltávolítható.

## Fiók- és adatbiztonság
A meglévő szerveroldali Editor preferences JSON tároló két új, független CAS-revíziós mezője kizárólag érvényes registry ID-listát tárol. Nincs új tábla/migráció, oldal-, node-, site-azonosító vagy beállításérték; nincs módosított oldalmentés, publikálás, R2 vagy külső szolgáltatás. Ismeretlen, duplikált, túl hosszú vagy objektumérték elutasított; fiókváltás és jogosultsághiba esetén a kliens üríti a panelt, a stale CAS nem ír felül másik munkamenetet. A 800 ms késleltetett recent-lista mentése az eredeti hitelesített soros preference queue-n keresztül történik; az account-owner és verzió receipt ellenőrzőtt.

## Célzott helyi bizonyíték
- Natív Chromium desktop: valódi heading és natív size.width mező; pin, fiókmentés, kereső elrejtett mezőhöz ugrás, fókusz, MRU mentés, újratöltés, másik fiók elkülönítés; pontosan nulla Page Model write, nincs page error. 390×844 touch: 44 px minimális summary/select/pin/shortcut célpont, viewporton belül, pin és eltávolítás, nulla oldalmódosítás. 2/2 PASS.
- SQLite/D1-adapter route: szigorú registry ID lista, két külön fiók, külön mezőrevíziók, stale CAS 409, forged owner 409, nulla editor revision, meglévő Creator útvonal revocation fence; teljes tízmezős párhuzamos round-trip. Pure MRU/cap/normalize és exact cache tests.
- A teljes D-06 és tulajdonosi production retest továbbra is OPEN; a funkció önálló, lezárt helyi részpróbája nem jelenti az összes Inspector- vagy workspace-követelmény tanúsítását.

## Kiadás előtti kapuk
- Exact helyi Editor 877/877, route 30/30, a tíz független mező és tényleges membership-revocation fence is PASS. F0 18/18, plan 22/22, trace 396, 13 master; funkcionális teljes elfogadás nem tanúsított. Wrangler dry-run 5 159 329 bájt, SHA-256 `4edad0fe682b5f8bcfbabe62c193cacdc2b7f03b679c0bb3a9f6e1b02f79191e`. D1 read-only SELECT pre-release ledger95, sqlite_master (összes típus, indexekkel)681, pages48, changes0.
