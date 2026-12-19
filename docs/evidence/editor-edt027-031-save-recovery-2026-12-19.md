# EDT-027–031 — mentési állapot, ütközés és helyi helyreállítás

**Eredmény:** a jelenlegi éles forrás kód- és automatizált elfogadási kapui PASS; az EDT-027–031 ID-k PARTIAL státuszúak maradnak az élő, két Creator fiókos recovery-próba befejezéséig.

## Pontos forrás és éles release

- Runtime forrás SHA: `3fcd572650953ab7ec5a815578b172b987fe7237`; aktuális `v2/foundation` HEAD: `8a04f86a8f04dc63c45ee97773a116ff12a88929`.
- Editor Core Test #50513825327 — mind a 13 job PASS; F0 #50513825277, Twitch #50513825334 és Worker source smoke #50513825287 PASS ugyanazon runtime SHA-n.
- Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%; `/api/health` HTTP 200.
- A mentés/állapot-visszaállítás kiszolgáló Editor assetjei helyi/éles SHA-256 egyezést adtak: `app.js` `ce3023a9…`, `core/state.js` `0cfad474…`, `core/persistence-recovery.js` `6e0fc6ec…`, `core/local-draft-recovery.js` `9fcb40fa…`, `core/page-lifecycle-token.js` `957b0a71…`, `core/commands.js` `ed5e55be…`.

## Pozitív és negatív tesztek

- `public/editor-v2/tests/persistence-recovery.test.js` 4/4 PASS: betöltött szerververzió a CAS alapja, pontos oldal/verzió ack, sikertelen írás után újraellenőrzés szükséges, timeout ambiguous és nem tekinthető mentettnek.
- `tests/browser/editor-save-recovery.test.js` 2/2 PASS: mentés közbeni edit megmarad, offline/ambiguous írás nem vész el és explicit recovery kell; két lap versenyénél a nyertes szerververzió és a helyi konfliktus piszkozata külön marad.
- `tests/browser/editor-local-draft-recovery.test.js` 1/1 PASS: reload, tab, revízió, felhasználó és site közötti helyi helyreállítás; a Save nem publikál.
- Korábban PASS: `tests/browser/editor-inspector-lifecycle.test.js` Save/reload és külön Publish útvonala; `tests/browser/creator-workspace.test.mjs` két Creator workspace-izolációs folyamata.
- A részletes pontos kimenet és tesztcímek a jelen futás tesztjelentésében szerepelnek; egyetlen teszt sem ír production D1/R2 adatot.

## Elfogadási határ

Az automatizált regresszió, az éles forrásazonosság és az előző manuális Tina Save/reload próba igazolja, hogy a folyamatok működnek. A jelen beszélgetésben még nincs közvetlen éles kétfiókos próba ugyanazon Save/reload, konfliktus és helyi helyreállítási életciklusra; ezért egyik ID-t sem minősítem VERIFIED-nek. Nincs szükség kódmódosításra vagy új Worker deployra a jelenlegi bizonyíték pótlásához. Save és Publish továbbra is elkülönül.
