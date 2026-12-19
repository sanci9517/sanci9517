# EDT-025–026 — responsive előnézet és breakpoint-műveletek

**Eredmény:** az automatizált funkciók éles forrása igazolt; mindkét ID részleges státuszban marad a több-bérlős és fizikai eszközös elfogadás befejezéséig.

## Pontos forrás és produkció

- Runtime forrás commit: `3fcd572650953ab7ec5a815578b172b987fe7237`; aktuális `v2/foundation` dokumentációs HEAD: `a89c03e8b2e006a46478e8b8073b048efcdf8e38`.
- Editor Core Test #50513825327 és F0, Twitch, Worker source smoke workflow: mind PASS a pontos runtime SHA-n.
- Worker deployment `7156ead4-6382-495d-a6ea-1d175a311e71`, version `57df6362-8a11-49b4-944b-16e26a37f4ca`, forgalom 100%; `/api/health` HTTP 200.
- Az Editor és publikus responsive renderer éles asset hash-ei egyeztek: `app.js` `ce3023a9…`, `core/responsive.js` `3127d8f9…`, `ui/responsive-origin.js` `709a5bf8…`, `core/commands.js` `ed5e55be…`, `assets/page-renderer.js` `750ce5f6…`.

## EDT-025 — Desktop/tablet/mobile preview

- `tests/browser/editor-responsive-layout.test.js` 4/4 PASS; a nézetméret-minta pontos CSS szélesség/magasságot állít, a `rotateCanvasViewport` felcseréli a fekvő/álló méreteket, a vászon a kiválasztott breakpointot használja, a nézetbeállítás nem ír oldalt, és a mentett preview iframe a kért szélességen renderel.
- A Canvas UI méretváltása, preset, slider, hibás méret elutasítása és fold marker is ellenőrzött.
- **Nyitott:** a korábbi EDT-025 részbizonyítékban rögzített fizikai telefon/tablet, landscape/portrait elfogadási próba és két külön Creator azonos responsive munkafolyamatának összevetése nincs igazolva. Playwright emuláció ezt nem helyettesíti; ezért EDT-025 PARTIAL.

## EDT-026 — Responsive visibility/order/column changes

- `tests/browser/editor-element-insertion.test.js` szűrt láthatósági lifecycle teszt: 1/1 PASS. A mobil elrejtés piszkozatban marad Save-ig, Publishig a látogató régi állapotot lát; külön publikálás a mobile kimenetet rejti el, a desktopot nem; újbóli megjelenítés ugyanígy külön mentődik/publikálódik.
- `tests/browser/editor-responsive-runtime.test.js`: 1/1 PASS; a mobilon elrejtett elem resize után sem szivárog elő, majd látható nézetre visszatérve az előző, pontos snapshot UI-állapota áll helyre.
- `tests/browser/editor-responsive-layout.test.js` 4/4 PASS: külön mobile/tablet/desktop flex/grid sorrend és grid oszlop/geometria, mentés, újranyitás, külön Publish, publikus paritás; a tört `order` elutasított, nem ír Page Modelt és blokkolja a mentést.
- **Nyitott:** az általános 48.A két Creator tenant-paritás/izolációs acceptance responsive visibility/order/columns művelettel még nincs külön igazolva; ezért EDT-026 PARTIAL.

## Kiadási határ

Runtime kód nem változott, mert ezek a képességek már a 100%-os éles Workerben vannak. Új deploy vagy D1/R2 írás nem történt. A jelen részleges bizonyíték nem zárja le a teljes EDT-025/026, D-06, Editor vagy 77.44.7.D acceptance-et.
