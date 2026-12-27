## 34. Végső cél: teljes Brand & Creator Platform SANCI AI-val

Ez a terv nem pusztán streamer-weboldal vagy egy 1.0-s bemutatkozó oldal terve. A végső termék egy egységes, bővíthető **Brand & Creator Platform**, amely a személyes márkát, a publikus jelenlétet, a közönséget, a tartalomgyártást, a live működést, a bevételi modelleket és az AI-alapú munkafolyamatokat egy összefüggő rendszerbe szervezi.

### 34.1. A végső platform kötelező képességcsoportjai

- **Brand Identity & Brand OS:** márkanév, profilok, arculati tokenek, színek, tipográfia, logó- és médiakészlet, hangnem, márkairányelvek, kampányazonosítók, egységes márkamegjelenés minden csatornán és felületen.
- **Creator Website Platform:** vizuális weboldalépítő, oldalak, navigáció, rétegek és inspector, reszponzív nézetek, sablonok, újrafelhasználható komponensek, blokkok, CMS/tartalomtípusok, publikálás, domain/SEO/AEO, űrlapok, keresés, link hub és kampányoldalak.
  - **Publikus oldalhéj és bővíthető oldalsó zónák:** egyetlen közös oldalgörgetés és a fő tartalomnak elsőbbséget adó középső oszlop; két desktop háttérzóna kezdetben teljesen üres, átlátszó. Mobilon eltűnnek, nem szűkítik a tartalmat. A későbbi widget-/támogatói-/szponzor-/reklámhelyek külön konfigurálható, biztonságosan renderelt és jogosultsághoz kötött slotok legyenek, közös Site/Brand Kit szín- és tipográfiai tokenekkel, stabil méretekkel (CLS), hozzáférhető elnevezéssel, világos hirdetésjelöléssel és szükség esetén consenttel. Az oldalsó helyek nem képeznek külön weboldalt vagy önálló görgetősávot. A megjelenítés a Visual Editor preview/publish működésével legyen paritásban.
- **Creator Control Center:** egységes Dashboard és külön Connections-központ; jogosultságok, állapotok, naplók, értesítések, hibák, szolgáltatói limitek és visszaállítási műveletek.
- **Creator Content Factory:** ötlet- és szerkesztőségi naptár, hosszú és rövid tartalom, VOD/clip/shorts munkafolyamatok, metaadatok, médiatár, verziók, jóváhagyás, időzítés, újrahasznosítás, publikálási állapot és csatornánkénti eredmények.
- **Live & Stream Operating System:** Twitch és további támogatott platformok, élő státusz, streamdiagnosztika, stream események, overlayek, alert, chat- és közösségi widgetek, botok, timer, poll, giveaway, loyalty, TTS és moderációs kapcsolódási pontok; OBS és ahol indokolt Stream Deck/egyéb vezérlőintegráció.
- **Community & Audience OS:** közösségi funkciók, audience identity, hozzájárulás és adatkezelés, támogatók, tagságok, szerepkörök, Discord-kapcsolatok, kampányok, védett tartalom és közösségi aktivitás.
- **Commerce & Creator Business:** digitális termékek, támogatás, tagság, előfizetés, merchandise-szolgáltató integráció, kuponok/kampányok, rendelési és entitlement-életciklus, szponzorációs pipeline, affiliate/kampánylinkek és pénzügyi események. A külső fizetési szolgáltatók csak külön biztonsági, jogi, díj- és megbízhatósági kapu után választhatók ki.
- **Analytics & Intelligence:** látogatottság, források, elköteleződés, tartalom- és streameredmények, konverzió, kampány, közösség és bevételi mutatók; magyarázható jelentések, export és adatmegőrzési szabályok.
- **Automation & Event System:** eseménybusz, triggerek, feltételek, műveletek, időzítések, webhookok, integrációs események, értesítések, hibakezelés, retry/idempotencia, jóváhagyás, szüneteltetés és vészleállítás.
- **SANCI AI / Creator Intelligence:** AI-copilot, specialista agentek, modell- és eszközregiszter, feladat- és kontextusválasztás, weboldal/komponens/tartalom generálása, szövegírás, SEO/AEO, alt text, fordítás, kampány- és streamtervezés, tartalom-újrahasznosítás, analitikaértelmezés, automatizációs munkafolyamatok és hibakeresés.
- **Platform & Ecosystem:** export/import, mentés/visszaállítás, multi-site/multi-brand, csapat és szerepkörök, entitlement/billing, bővítmények/marketplace, szolgáltatói adapterek, API/webhookok és későbbi SaaS-üzemeltetés.

### 34.2. AI biztonsági és működési szerződés

- Az AI javasolhat, tervezhet és előkészíthet, de az éles módosításoknak ugyanazon canonical command, permission, validation, persistence, revision/history és audit útvonalon kell haladniuk, mint a kézi műveleteknek.
- Az AI nem írhat közvetlenül D1-be vagy R2-be, nem kerülheti meg a jogosultságokat, nem tehet közzé automatikusan kockázatos műveletet külön engedélyezés nélkül, és nem kezelhet titkot promptként vagy naplózott szövegként.
- Különbséget kell tenni javaslat, előnézet, jóváhagyásra váró változtatás, végrehajtott művelet és ellenőrzött eredmény között.
- Legyen költségkeret, kvóta, rate limit, timeout, megszakítás, modell-/szolgáltató-váltás, visszavonás ahol lehetséges, auditnyom, prompt-injection elleni védelem, adatminimalizálás és felhasználói kontroll.
- A több lépéses agentfeladatnak explicit tervet, eszközengedélyeket, ellenőrzési pontokat, hibakezelést és eredmény-összefoglalót kell adnia. Magas kockázatú művelethez emberi jóváhagyás kötelező.
- Az AI nem lehet a platform egyetlen működési útja: minden kritikus funkciónak legyen manuális vagy szabályalapú alternatívája, és AI-kieséskor a core platform maradjon használható.

### 34.3. Márka és creator-élmény egységessége

- A márkaidentitás ne csak a publikus weboldalon jelenjen meg: a Dashboard, Editor, media library, tartalomtervező, stream overlayek, kampányok és AI-kimenetek is közös design tokeneket és brand-kontextust használjanak.
- A brand-kontextus verziózott és felhasználó által módosítható legyen; az AI által javasolt változás előnézhető és jóváhagyható.
- A platformnak támogatnia kell a magyar nyelvű elsődleges élményt, a későbbi többnyelvű bővítést, a lokalizált dátum-/idő-/pénznem-formátumokat, az akadálymentességet és a mobilon is végrehajtható fő feladatokat.
- A funkciók külön modulok, de közös domain-szerződések, design system, jogosultság, audit, hibakezelés és navigáció alatt működjenek; nem jöhet létre egymástól független, duplikált miniappok halmaza.

---

## 35. Felhasználói élmény alapelvei

- **Feladat szerint szervezett Admin:** a felhasználó azt a modult nyissa meg, ahol az adott feladat természetesen elvégezhető.
- **Valódi Visual Editor:** a vásznon látható elemek vizuálisan szerkeszthetők; a Layers, Inspector, responsive nézetek, előnézet és publikálás összefüggően működnek.
- **Egy változtatás mindenhol következetes:** közös adatot nem kell kétszer szerkeszteni; a kapcsolódó blokkok és publikus oldalak a kanonikus domainből frissülnek.
- **Különálló, de integrált munkaterületek:** a webshopot, integrációt, ütemezést vagy moderációt nem zsúfoljuk az Editor Inspectorába.
- **Átlátható állapotok:** loading, empty, error, stale, permission-denied, saving, saved, draft és published különbözik.
- **Mobilon is használható:** nem elegendő a desktop UI összenyomása.
- **AI-val vagy AI nélkül:** minden kritikus kézi folyamat érthető marad; AI-javaslat elfogadható, szerkeszthető és visszavonható.
- **Nincs hamis siker:** külső API-, publikálási, fizetési vagy küldési művelet csak a tényleges visszaigazolás után jelezhet sikert.

---

## 36. Kész és fejlesztendő funkciók szétválasztása

A tervben a teljes termékvízió és a fejlesztési sorrend szerepel; a tényleges készültség külön, valós bizonyíték alapján jelenik meg.

- **Meglévő alap:** a repositoryban megvalósított és korábban ellenőrzött technikai szerződés.
- **Elfogadásra vár:** a kód már létezik, de a teljes valós böngészős/éles/felhasználói folyamat nincs még lezárva.
- **Aktív fejlesztés:** a következő kijelölt implementációs pont.
- **Tervezett:** specifikált képesség, amely még nem tekinthető megvalósítottnak.
- **Külső függőség:** provider API, engedély, policy, költség vagy jogi feltétel miatt külön ellenőrzés szükséges.

A státusz nem lehet pusztán dokumentációból következtetett. Ha nincs aktuális bizonyíték, a funkció nem jelölhető késznek.

---

## 37. Integrációs központ és provider-képességek

Az Integrációk/Admin-központ egy helyen mutatja az összes csatlakoztatott platformot, jogosultságokat, egészségi állapotot, utolsó szinkront, hibákat, újracsatlakozást és leválasztást. Minden provider adapter egységes szerződést követ, de csak a szolgáltató által ténylegesen engedélyezett műveleteket teszi elérhetővé.

### 37.1. Elsődleges platformok
- **Twitch:** OAuth, live/offline, streamcím/kategória, chat és moderációs események a rendelkezésre álló scope szerint, VOD/clip/event adatok, követők/feliratkozók csak akkor, ha az API és jogosultság lehetővé teszi.
- **YouTube:** csatorna, videók/Shorts, streamütemezés és publikálás a támogatott API-műveletek szerint, analitika és quota-kezelés. Natív csatorna-arculat, banner, szekciók és lejátszási listák: 49.7.B YouTube Studio (SPEC ONLY / OPEN).
- **TikTok:** profil- és tartalomkapcsolatok, LIVE és publikálási funkciók kizárólag a fiókhoz és régióhoz elérhető hivatalos API-képesség szerint.
- **Discord:** szerverkapcsolat, bot, szerepkörök, értesítések, közösségi CTA-k és tagsági jogosultság-szinkron, a botengedélyek és szerverkonfiguráció szerint.
- **OBS Studio:** biztonságos pairing és WebSocket-alapú vezérlés, kapcsolatállapot, scene/source állapot, browser source, overlay, felvétel és stream műveletek csak explicit engedéllyel.
- **Kick:** első osztályú, külön ütemezett provider-cél (INT-016): hivatalos Kick Dev OAuth 2.1/PKCE, csatorna/live metaadatok, jogosultság szerinti chat, követés-/előfizetés-események, moderáció, overlay/alert és automatikák a 37.4 elfogadási szerződés szerint; státusz **SPEC ONLY / OPEN**, nem kész integráció.
- **Későbbi provider adapterek:** Instagram, X, Patreon és más platformok csak a termékérték, API, policy, költség és karbantartási igény ellenőrzése után.

### 37.2. Egységes kapcsolati UX
Minden kapcsolatnál: csatlakozás, scope magyarázat, státusz, utolsó sikeres művelet, hiba és következő lépés, újracsatlakozás, biztonságos leválasztás, sync retry, provider-quota és részleges jogosultság jelzése. A provider hibája nem törölheti a kézi adatokat.

### 37.3. Többplatformos működés
Ahol hivatalosan támogatott, legyen közös chat/üzenetkezelés, streamcélok kezelése, tartalomnaptár, platformvariánsok, analitika és publikálási queue. A funkciók platformonként külön képességmátrixot használnak; a közös felület nem állíthatja, hogy egy művelet mindenhol elérhető, ha nem az.

### 37.4. Kick — teljes értékű, de capability-gated provider cél (INT-016, 2026-10-24)
**Állapot: SPEC ONLY / OPEN.** A Kick már szerepelt a platformlistában; ez a rész a pontos megvalósítási és tesztelési szerződés. Az Integrációk modul a kizárólagos token-/kapcsolatgazda, a Live, Schedule, Automations, Overlay, Analitika, Chat és Editor csak a közös normalizált API-t fogyasztja. Nem keletkezhet második csatornaadatbázis, adásrend, médianyilvántartás vagy publikálási útvonal; a jelenlegi 77.44 Visual Editor és 49.4 Médiatár kapuk prioritása változatlan.

1. **Kapcsolat és védelem:** külön Kick kártya a Creator Control Center / Integrációk felületen; Kick Developer app, OAuth 2.1 Authorization Code + PKCE (S256), state/CSRF, redirect-allowlist, site/user binding, minimális scope, tokenfrissítés, revocation, reconnect/disconnect, titkos szerveroldali tárolás és audit. Csak bejelentkezett, jogosult creator kapcsolhat; multi-tenant/cross-site izoláció kötelező. Token, client secret és streamkulcs nem kerülhet frontendbe, logba vagy publikus válaszba.
2. **Csatorna és élő státusz:** a hivatalos Users/Channels/Livestreams végpontokból engedélyezett csatornaazonosító, cím/kategória, online/offline, streamkezdés és elérhető nézőszám; forrás + lekérés ideje, cache, API-hiba, stale/offline és disconnect jelzések. Live widget, Creator Dashboard, közös platformkártya, már létező Social Links Kick-link és külső „Nézd Kicken” CTA; streamlejátszó/embed kizárólag ellenőrzött, engedélyezett Kick beágyazási megoldással, különben biztonságos külső link.
3. **Chat, események és alert:** Kick hivatalos Events subscription és ellenőrzött webhook (aláírás/nyilvános kulcs, replay-, idempotencia- és duplikációvédelem, megújítás, leiratkozás); az aktuálisan elérhető chatüzenet, követés, előfizetés, ajándékozás és egyéb események normalizálása. Közös chat/overlay/OBS-alert/automatizáció csak megfelelő consent, event- és scope-jogosultság esetén; a chatüzenet küldése (chat:write) és moderáció külön, explicit bekapcsolható művelet. Rate-limit, spam-/visszaélésvédelem és adatmegőrzési határ.
4. **Képességek szétválasztása:** csatornametaadat írása csak channel:write engedéllyel; chat, moderáció, channel rewards, ads és KICKs metrikák kizárólag az aktuális API + scope alapján. A streamkey:read különösen érzékeny: alapértelmezésben **nem kérjük**, nem szolgáljuk ki az UI-nak, és semmilyen multistream/OBS-automatika nem használhatja explicit cél és biztonsági felülvizsgálat nélkül. OBS/Twitch/YouTube/TikTok párhuzamos streaming és adásindítás külön Stream Studio feladat, nem Kick API-képességből következik.
5. **Nem ígérhető funkciók:** Kick API-n nem igazolt automatikus Schedule-szinkron, VOD/klip import, videófeltöltés/publikálás, követőlista vagy natív iframe nem jelenhet meg „kész”-ként; kézi Schedule, külső link, offline/üres állapot és beállítható fallback. A szolgáltató API/ToS, fejlesztőapp-jóváhagyás, scope, régió, kvóta és változások megvalósításkor újra ellenőrizendők.
6. **Elfogadási kapuk:** Kick app/consent létrehozás → sikeres OAuth és scope-ellenőrzés → csatornaazonosság → live/offline/stale → valid és manipulált webhook → chat/alert → tokenlejárat/refresh/revoke → rate-limit/429/5xx/timeout → cross-site/CSRF/replay/secret-leak negatív tesztek → reszponzív Admin és publikus widget → Save≠Publish → valódi jogosult Kick-fiókos production read-only és később engedélyezett művelet próbája. Unit, provider mock/integration, Chromium és CI csak az általuk igazolt részre PASS; kézi és production acceptance külön OPEN, amíg nincs bizonyíték.
7. **Fázis:** F5/49.7/INT-016 keretben; első szelet OAuth + csatorna + live + biztonságos link/widget; második webhook/alert + chat/overlay; harmadik, csak API/permission által támogatott írás/moderáció/haladó statisztika. A Kick miatt a jelenlegi Editor-fejlesztési kurzor nem változik.

**Hivatalos referencia (2026-10-24 ellenőrzés):** [Kick Dev](https://dev.kick.com/), [Kick Developer API](https://docs.kick.com/), [OAuth 2.1/PKCE](https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/generating-tokens-oauth2-flow.md), [scope lista](https://github.com/KickEngineering/KickDevDocs/blob/main/scopes/scopes.md), [Events/webhook](https://github.com/KickEngineering/KickDevDocs/blob/main/events/introduction.md), [Swagger API műveletek](https://api.kick.com/swagger/index.html). Mindig a legfrissebb szolgáltatói dokumentáció dönt.

---

## 38. Részletes Visual Editor képességkatalógus

**Szerepe:** kizárólag a WEB modulhoz tartozó Visual Editor (EDT) részletes képesség- és tesztkatalógusa. Nem jelenti azt, hogy az Editor a teljes platformot magába foglalja; a Brand Kit, erőforrások, kapcsolatok, adásrend, analitika, commerce, automatizáció és AI a saját kanonikus moduljuk tulajdonában marad. A felsorolás a végleges platform követelményét rögzíti, nem a runtime készültségét. Minden elem a közös Page Model, command/history/validation/persistence és jogosultsági szerződésen keresztül működik.

### 38.1 — Benchmark és képességbővítési szabály

A szerkesztői UX-et rendszeresen össze kell hasonlítani a Webflow, Wix Studio, Elementor, WordPress Site Editor/Gutenberg és Framer nyilvános funkcióival. Vizsgálandó: komponenskönyvtárak, breakpoints, canvas, design tokenek, templates/patterns, CMS, localization, SEO, redirect és publishing. A benchmark tanulságait át kell venni, nem a zárt kódot lemásolni. Ez reprezentatív kezdőlista, nem a teljes piac lefedettségének állítása.

### 38.2 — Preset-, template- és reusable-rendszer: kötelező fogalmi szétválasztás

A „preset” nem egyetlen funkció, hanem több külön, jól meghatározott művelet. Mindegyiknél látható legyen, hogy csak a kiválasztott elemre, az aktuális oldalra vagy globálisan hat-e.

1. **Property preset:** egy vagy több property-csoport előre mentett értékei, pl. árnyék, border, radius, typography, spacing, button state.
2. **Style preset:** egy elem teljes vizuális beállításcsomagja, tartalom nélkül vagy tartalommal jelölten.
3. **Layout preset:** flex/grid/stack/columns, gap, alignment, sizing és flow konfiguráció.
4. **Responsive preset:** breakpointokhoz és responsive behaviorhöz tartozó induló beállítások.
5. **Component variant preset:** egy reusable component hivatalos variánsa (size, density, color, layout, state).
6. **Element preset:** konfigurált, tovább szerkeszthető egyedi elem vagy elemcsoport.
7. **Section preset:** teljes, reszponzív, tovább szerkeszthető szekció.
8. **Page preset/template:** egy teljes oldal szerkezete és konfigurációja.
9. **Site starter/template:** oldalstruktúra, navigáció, header/footer, theme, tokens, component library és SEO-defaultok kiinduló csomagja.
10. **Theme/design-system preset:** színek, betűstílusok, spacing scale, radii, shadows, widths, breakpoints, motion és komponens-alapstílusok.
11. **Content/CMS preset:** tartalomstruktúra, collection mezők, mezősorrend, content blockok és alapértelmezett üres/hiba állapotok.
12. **Streamer preset:** creator-site szekciók, Twitch/stream állapotok, schedule, game/profile, social links és support megjelenítési változatok.
13. **Editor workspace preset:** panel-láthatóság, canvas elrendezés, zoom, segédvonalak, snapping és szerkesztői preferenciák; ez nem public-site adat.
14. **Importált/gyári preset és felhasználói preset:** az eredeti gyári elem védett marad; szerkesztéskor a felhasználó saját példányt/forkot készíthet.

Minden presethez, ahol értelmezhető, kötelező:
- stabil ID, név, leírás, kategória, címkék, preview/thumbnail, version és owner/site scope;
- keresés, szűrés, rendezés, kedvencek, legutóbb használt és kategóriák;
- alkalmazás előtt preview; alkalmazás után Undo; megerősítés romboló/globalis művelet előtt;
- **Apply / Replace / Merge / Reset / Save as new / Duplicate / Rename / Archive / Restore** művelet, ahol a preset típusa alapján értelmezhető;
- a felhasználói tartalom és resource reference-ek megtartásának világos szabálya;
- preset frissítésekor meglévő instance-ok változásának explicit jelzése; nincs rejtett, váratlan tömeges átírás;
- gyári, site-local, user-library és későbbi shared-library scope megkülönböztetése;
- schema/version migráció és érvénytelen preset hibakezelése;
- jogosultság, audit, export/backup és törlés előtti használatellenőrzés.

**Fontos:** a template másolható/forkolható kiindulási állapot; a reusable component/symbol közös definíció; a preset értékcsomag. Ezek nem helyettesítik egymást, és egyetlen canonical registry/reference-modellre épülnek.

**2026-12-05 — Reusable/preset acceptance-pontosítás (38.2, EDT-015/038/041, DSN, WEB-011): OPEN.** A kiadott független komponensalternatíva (önálló ID és revízió), mentett könyvtár, detached copy és rögzített linked instance külön fogalom. A kiválasztott instance másik mentett definícióra váltásakor előzetes struktúra/tartalom/stílus diff és egyetlen Undo; a hely, szülő és külső wrapper-ID megmarad, lokális edit/lock/élő horgony és külső referencia esetén tiltás vagy explicit feloldás. Ez NEM kapcsolt variánscsalád: még nyitott a közös family/axis (méret, theme, density, állapot), névvel ellátott property/slot override, variáns-váltáskor kompatibilis override megtartása, konfliktusjelzés, nested instance és verziójelölt site-szintű függőségi gráf. Külön slot/variant default és reset, instance-publikáció és master-frissítés szétválasztása, cross-site/archived/stale-revision elutasítás; nincs rejtett bulk overwrite. Kötelező acceptance: 2 eltérő variant/instance, override, diff, lock, Undo/Redo, Save/reload, explicit Publish és rollback; export/import referenciáival együtt. A 23 leválasztott brand szekció és a SANCI natív oldalindító sablonok csak a közös katalógus bővítései; az új sablonoknak teljesen szerkeszthető Page Model node-okból kell állniuk, nem statikus HTML-ből. Gyári + site saját preset, kategória, verzió, thumbnail, kereső és import/merge/replace életciklus marad a fenti szerződés szerint.
**Új ellenőrzött részforrás (2026-12-05):** [független komponensalternatíva-váltás](../evidence/component-alternative-switch-2026-12-05.md); a kapcsolt family/axis továbbra is OPEN.

**2026-12-08 — DSN-010/011/015, 38.2 hordozható reusable komponens:** explicit kiválasztott master-revízió data-only exportja, független célwebhelyi komponens v1 importja friss azonosítókkal; csak általános, webhelyfüggőségtől mentes snapshot, szerveroldali site/account/session ellenőrzés. A site-local mentés és linked instance külön marad. [Részbizonyíték](../evidence/editor-d-component-next-functional-2026-12-08.md). A kapcsolt family/axis, központi megosztott registry és teljes DSN acceptance OPEN.

### 38.3 — Canvas és szerkesztési interakciók

- Canvas automatikus szélesség/magasság, content-aware minimum size, hosszú oldal kezelése, scroll/zoom közbeni stabil geometria.
- Zoom in/out, fit page, fit selection, 100%, pan/space-drag, minimap vagy overview, canvas reset.
- Rács, baseline/grid, rulers, guides, smart guides, snapping to grid/edges/centers/spacing, snap toggle és snap threshold.
- Kijelölőkeret, resize handles, rotation handle ahol támogatott, bounding box, anchor/origin és transform preview.
- Egyszeres/többszörös kijelölés, Shift/Ctrl módosítás, marquee selection, parent/child kiválasztás, breadcrumb és „select parent/child”.
- Drag-and-drop insert, reorder, reparent, drop-target preview, insertion marker és invalid-drop tiltás.
- Billentyűzetes mozgatás, finom/nagy lépés, duplikálás, delete, undo/redo, copy/paste, duplicate, nudge, bring forward/back, bring to front/back.
- Copy/paste style, paste properties, reset property, reset to inherited, clear override.
- Kontextusmenü, command palette/quick actions, kereshető Add panel, recent/favorite elements, parancsok billentyűparancsai.
- Drag/resize alatt élő Page Model/command állapot, pointer-capture, cancel/escape, pointer loss, scroll-container és zoom-korrekció kezelése.
- Vászon overlay és editor selection decoration nem kerülhet a public renderer outputjába.
- Canvas render és selection hit-testing ne a DOM-ot tegye source of truth-szá; a canonical Page Model a mérvadó.

### 38.3.A — Visual Editor egységes adaptív UI-dizájn döntés (2026-10-22; SPEC, nem implementált)

**Választott irány:** Figma-szerű ikoncentrikus eszköz- és Layers kezelés + Webflow-szerű logikusan csoportosított tulajdonságpanel + Framer-szerű letisztult, vászonközpontú és responsive munkatér. Saját koherens komponens-, ikon-, spacing-, szín- és tipográfiai rendszer; nem három külön UI másolata. A meglévő aktív editorfejlesztési cursor és Save ≠ Publish kapuk változatlanok.

**Nem átfedő dockolt panelek — kötelező:** normál szerkesztésben a bal és jobb oldali kinyitható/dockolt panelek NEM lebeghetnek rá a vászonra; nyitás, zárás, átméretezés, viewport- és készülékváltás esetén a középső munkaterület újraosztja a rendelkezésre álló helyet, a canvas zoom/fit és pan anchor stabil, az aktív kiválasztás és szerkesztési fókusz nem vész el. A publikus viewport szerkesztett szélessége külön fogalom a canvas külső rendelkezésre álló terétől: NE tördelje át észrevétlenül a cél-oldalt csak azért, mert panel nyílt; szükség esetén a megjelenítés skálázódik vagy finoman pan-elhető, egyértelmű viewport méret- és zoom-kijelzéssel. Előre definiált minimum vászonszélességnél automatikusan egy panel marad nyitva, vagy kompakt módra vált; soha ne legyen vízszintes teljes oldal-overflow. Panel mozgatásnál a vászon körüli editor chrome alakítható, de a dokumentum geometria és drag/resize hit-testing ugyanazon stabil koordinátarendszeren marad. Csak explicit felhasználói „floating/overlay panel” alternatív mód (ha később egyáltalán létezik) lehet felülúszó, alapértelmezésben tiltva.

**Desktop szerkezet:** kompakt felső global toolbar: oldal/mentési állapot, undo/redo, breakpoints desktop/tablet/mobile, zoom, előnézet, külön Mentés és Publikálás. Bal oldalt keskeny ikonrail: Insert, Layers, Components, Templates, Assets, optional AI; a választott eszköz kontextuális panelje külön dockolt szélességet kap, a váltás nem halmozza fel a panelokat. Jobb oldalt kijelölésfüggő, kereshető Inspector: Tartalom, Elrendezés, Stílus, Animáció, Interakció, Haladó/Accessibility; az értelmes alegységek accordionok, compact field grid, contextual controls, unit dropdown és keverhető slider/direct input. Csak releváns beállítás látszik, advanced opció igény szerint kinyitható; többszörös kijelölésnél csak kompatibilis common property-k. Középen maximális vászon és szerkesztési eszközök (rulers/guides/selection), reszponzív preview/fit, optional fullscreen focus mode. Dock szélesség változtatható és felhasználónként/szerkesztői eszközönként megjegyezhető, nem Page Model adat.

**Ikon és segítség szabály:** ahol egyértelmű, ikon az elsődleges navigációs forma; azonos ikonrendszer, optikailag következetes méret és active/hover/focus/disabled állapot. Egér-hover tooltip: rövid funkciónév + egymondatos haszon + shortcut ahol van; keyboard focus-ra ugyanilyen tooltip; mobilon touch/long-press, szükség esetén egyszerű, olvasható címkék. Kritikus/destruktív műveletek, állapot, hiba és Mentés/Publikálás NEM kizárólag ikonból vagy hoverből érthető: elérhető label/confirmation/status; screen reader accessible names. Ne legyen minden beállításnál külön, helyfoglaló információs szöveg vagy ikon: inline helper csak hibánál, első bevezetésnél vagy valóban összetett vezérlőnél; magyarázat egyébként kontextuális tooltip/popover. Tooltip ne mozdítsa a dock/canvas layoutot, legyen elérhető hover/focus esetén és ne fedje el tartósan az aktív inputot.

**Ikon- és méretarány-elv (2026-10-22 kiegészítés):** ikon-first, de nem ikon-only: közismert és egyértelmű műveletek önálló ikont használhatnak; ritka, kétértelmű, veszélyes vagy fontos állapotjelző műveletnél rövid szövegcímke is szükséges. Nincs kötelező globális, egyforma ikon-, gomb-, panel-, szöveg- vagy mezőméret: szerepalapú, optikailag kiegyensúlyozott méretskála (például kompakt secondary ikonok, kiemelt primary action, tartalomnak megfelelő panel/csoport szélesség és sűrűség), reszponzív és helyzetfüggő változatokkal. Az ikon vizuális mérete és a kattintható/érinthető célterület külön kezelendő; mobilon nagyobb hit-area, billentyűzetes fókusz, hozzáférhető név, tooltip/focus súgó és indokolt címke kötelező. Nem cél a mindent ugyanakkorára kényszerítő uniform UI: a hierarchia, csoporton belüli következetesség és az érthetőség fontosabb; a tartós feliratok csökkenthetők, de a Mentés/Publikálás és fontos hibák/állapotok felismerhetőségét védeni kell. A komponensrendszer méretvariánsokat (xs/sm/md/lg/adaptive), tartalomhoz illeszkedést és egyedileg finomhangolható dock méreteket támogat; ne legyen véletlenszerű, széteső méretezés.

**Témák és testreszabás:** editor UI light/dark/system, sűrűség compact/comfortable, opcionális icon-label megjelenítés, panel-layout presetek (minimal, balanced, advanced), személyes shortcut/keymap és panel állapot visszaállítás; az Editor UI Theme független a publikus oldal Brand Kit theme-től. Presets/Assets keresés, kedvencek, recents, kategóriák, drag insert, shortcut/command palette. Szerkesztői preferencia site/user scope-ban, explicit reset és sensible defaults.

**Mobil és keskeny ablak:** nem a háromoszlopos desktop összenyomása. Vászon + kontextuális alsó sheet (closed/half/full), alul ikon-navigation és toolbar safe-area-aware; sheet megnyitásakor a látható canvas viewport igazodjon az elérhető helyhez, a kijelölt elem lehetőleg látható maradjon, ne legyen fókusz/IME szövegkijelölés elvesztés vagy teljes oldal újratöltés. Az érintős UI-n nincs hover-előfeltevés; hosszan nyomás és kiegészítő címke/segítség. Egyidejűleg csak indokolt fő panel aktív. Hardveres billentyűzettel focus kezelés és Escape/Back logikus.

**Elfogadás/teszt:** desktop nagy és kis szélesség, tablet álló/fekvő, mobil és 200% zoom; bal/job panel külön és egyszerre nyitás/zárás/resize; viewport-breakpoint nem változik véletlenül, nincs overlay a vászonon, nincs vízszintes clipping/scroll, kiválasztott elem és input/IME fókusz megtartás, drag/resize helyes geometriával, Layers->Canvas->Inspector parity. Tooltip egér/focus/érintés, akadálymentes nevekkel, megfelelő kontraszt és screen reader; Save/Publish külön; UI theme független webhelytémától. Jelenleg TERV; nem jelölhető implementáltként. A pontos méretek, ikonválasztás, panel-dűlő viselkedés és részletdesign az elfogadott alapirányon belül tovább finomítható.

### 38.3.B — Bal eszköztár, jobb Inspector és workspace részletes UX-szerződés (2026-10-22; SPEC / IMPLEMENTÁCIÓ NYITOTT)

**Designcél és források:** egységes Creator Editor, nem Figma/Webflow/Framer-klón. Figma: kompakt ikonrail, kiválasztott tab alapján dinamikus bal panel, panel-átméretezés és rétegfa; Webflow: kereshető, hierarchikus Navigator, releváns tulajdonságcsoportok és fókuszmód; Framer: vászon elsőbbsége és eszközkrom visszafogottsága. Referencia: https://help.figma.com/hc/en-us/articles/360039831974-Explore-the-navigation-bar-and-left-sidebar ; https://help.webflow.com/hc/en-us/articles/33961320786451-Navigator ; https://help.webflow.com/hc/en-us/articles/33961362040723-Style-panel-overview . Ezek inspirációk, nem függőségek.

**1. Workspace régiók, hierarchia és rugalmas méretek.**
- Felső keret: vissza az Adminba, oldalválasztó + draft/dirty státusz, Undo/Redo, viewport/breakpoint és zoom, Preview, külön és közérthető **Mentés** / **Publikálás**. A státuszok szövegesen is kiolvashatók, veszélyes/mélységi műveletek nem ikon-only.
- Bal ikonrail (javasolt optikai keret 44–60 CSS px, érintési cél méret preferált minimum 44×44 px) és tőle jobbra csak EGY aktív tartalompanel (tipikus 250–360 px, átméretezhető; nem fix kötelező méret). Panelek szélességét és induló állapotát workspace preference őrzi.
- Középső canvas flexibilis 1fr; panelnyitás/csukás/drag resize a rendelkezésre álló helyet osztja újra, **nem** borít rá a canvason kijelölt objektumra. A választott weboldal viewportja és layout breakpointja változatlan marad; szükség esetén fit/zoom vagy a munkatér *belső* pan/scroll segít, a publikus oldal külön, egységes document-scroll szerződése érintetlen.
- Jobb Inspector alapból kontextuális, szélessége példaként 300–420 px, átméretezhető / összehúzható, nem kell a bal panelével azonosnak lennie. Kezelőinek mérete tartalom- és műveletfüggő. Keskeny desktopnál kompakt rail, egy aktív panel, canvas-minimumot védő responsive workspace switch; nincs ráúszó panel standard módban.
- Alsó kisméretű canvas status strip opcionálisan: kijelölés/elemútvonal, snap, zoom, segédvonalak. Ne duplikálja a felső mentés/publikálás részt.
- Semleges, jól olvasható chrome és visszafogott kiemelőszín; adaptív light/dark/system, méret/density opciók; publikus Brand Kit teljesen független az editor UI témától.

**2. Bal oldali ikonrail sorrend és csoportok.**
- **Építés:** + Elemek (keresés, struktúra/layout, szöveg, média, gomb/CTA, interaktív, űrlap, creator, dinamikus tartalom), Layers/Rétegek (fa, collapse, keresés, lock/visibility, reparent/drag), Components (szimbólumok és instance-ok), Templates & Sections (gyári és saját).
- **Erőforrások:** Media/Assets (R2 Asset Registry), Brand Kit/Styles (tokenek, színek, tipográfia), opcionális Data/CMS (csak amikor támogatott); elérhetőség/hiányzó provider állapot jelölve.
- **Eszközök:** AI-asszisztens külön tudatos nyitás/jóváhagyási határral; oldalszintű settings, shortcuts/help az alsó ritkább csoportban. Shop, Twitch/integráció, OBS és kampány adminisztratív kezelés **nem** épül bele külön panelként a Visual Editorba; csak a már regisztrált weboldal-komponenseik jelenhetnek meg Elemek közt.
- Rail alapállapot: egyértelmű ikonok, active mark, hover/focus tooltip név+egymondatos magyarázat+shortcut, dedikált shortcut help; nincs szöveges sáv minden ikon mellett. Kétértelmű ikonhoz rövid címke/kiegészítő popover. Felhasználó választhatja a címkézett/kezdő módot.
- Panelen belül kontextusfüggő search, kategóriachipek, Favorites/Recent, vizuális thumbnail és compact list/grid kapcsoló. Add flow: kattintással beszúrás a kiválasztott konténerbe vagy drag preview a canvasra, invalid drop állapot magyarázattal.
- Rétegpanelen hover a canvas megfelelő elemét emeli ki és fordítva; selection nem módosul hoverre; click/tap választ, keyboard nyilak és Enter navigálnak; lock/visibility külön az éles weboldal beállításától.

**3. Jobb oldali Inspector információarchitektúra.**
- Fejléc: elemikon + szerkeszthető elemnév + breadcrumb, device override/mixed-state, lock/visibility/duplicate/more; selection hiányában page-level gyorsbeállítások. Többszörös kijelölés esetén közös kompatibilis mezők, mixed érték és egy Undo egység.
- Fő tabok ikon-first (tooltip/focus segítséggel, aktív cím szükség szerint): **Tartalom** (text/media/links), **Elrendezés** (display, flex/grid, size, position, spacing), **Stílus** (typography, colors, backgrounds, borders, effects), **Animáció** (trigger/presets/timeline), **Interakciók** (states/actions), **Haladó** (accessibility, SEO where relevant, binding, debug). Ha egy elemnek nincs adott képessége, tab rejtett vagy egyértelműen disabled magyarázattal; tab-sorrend konzisztens. Search minden elérhető csoportban, rendezett találatokkal.
- Az aktív tabon belül 2. szintű logikus accordion-csoportok, alapértelmezésben a gyakori nyitva; Focus mode: egyszerre egy rész nyitva. Nem legyen 20 azonos vizuális súlyú nagy blokk. Csoportokban 2-oszlopos kompakt mezők, ha elegendő hely; megmaradó mezők teljes szélességűek. A spacing/flex/grid/transform konfigurációknál kicsi, vizuális kontroll (box model, 3×3 alignment, axis/anchor), érték és mértékegység külön.
- Számbeviteli UX: numeric + stepper/drag scrub where safe; unit chooser (px, %, rem, em, vw/vh, auto, etc. csak releváns esetben), reset inherited és breakpoint indicator. Egérrel görgetés csak explicit fókusz/intent mellett változtathat értéket; beírt mező fókusza/caret/IME kijelölése render során stabil. Inputs validáció nem blokkolhat normál gépelést.
- Megszokott műveletek egyetlen, gyors elérési útvonalon; ritkább haladó property-k nincsenek eldobva, csak kereséssel vagy Haladó módban elérhetők. „?” ikonok halmozása helyett igény szerinti tooltip/popover, bonyolult helyzetekben példával; no auto-open modal.
- Hover/focus tartalom: felirat, rövid leírás, billentyűparancs, figyelmeztetés/következmény; tooltipek nem váltják ki az aria-labelt, fókuszláthatóságot, hibaszöveget és mobilos hozzáférést. Tooltip késleltetés mérsékelt, ne vibráljon a sűrű ikonsávban.
- Animáció tab: kontextusfüggő presets, Play/Stop Preview, trigger, timing, priority; a Motion Studio részletes timeline-ja szükség esetén szerkesztésre használható külön dockolt nagyobb panelként úgy, hogy a canvas ne legyen kitakarva.

**4. Kontextuális eszközök és műveleti prioritás.**
- Vászonon kijelölt elem mellett csak néhány, közvetlen szerkesztéshez kapcsolódó kisméretű quick action (edit text, duplicate, move, layout, more) jelenjen meg; ne takarjon fontos tartalmat. Teljes eszközkatalógus továbbra is az Inspectorban.
- Kattintás / jobb kattintás menük a selectiont és a node parent útvonalat követik. Command palette: kategorizált keresés, diszkrét shortcut javaslat, discoverability, tiltott akció disabled.
- Panel open/close / layout switch soha nem jelent implicit Save/Publish műveletet; navigáció közbeni unsaved changes védelem változatlan.

**5. Mobil/tablet UX.**
- Tablet fekvő nézetben a panelek adott szélességnél dockolhatók; tablet álló/mobil esetén egy aktív alsó sheet (closed/half/full) és kompakt bottom nav. Sheet nyitásakor a canvas rendelkezésre álló látható tere csökken és skálázható, de az authored viewport nem törik át implicit.
- Mobilon tooltip helyett long-press vagy tap-to-help / kontextuscímke; minden fontos fő funkció stabilan megnyitható. Safe area, virtuális keyboard és visszalépés nem veszti el kijelölés/fókusz/IME kompozíció állapotát; mentés/publikálás elérhető, de egymástól világosan elkülönül.

**6. Elfogadási kapuk és végrehajtás.**
- Először UI tokenek, ikonregiszter, panelek/dock layout + state persistance; majd bal Add/Layers/Assets/Components; jobb Inspector tabok/group registry; unit controls/tooltip/keyboard; tablet/mobil sheet; animáció integráció. Ezek a meglévő F0/F2/77.44 szerződéshez tartoznak, NEM új párhuzamos roadmap.
- Chromium e2e: panelek külön/együtt nyitás/zárás és resize, világos/sötét téma, 1280/1440/1920 desktop, tablet/mobil portrait és landscape, 200% zoom, canvas hit testing és scroll anchor, layers selection sync, inspector search és focus/caret, drag/drop, tooltip hover/focus, keyboard+touch, reduced motion, Undo/Redo/Save ≠ Publish és publikus paritás. Összecsukott és extrém keskeny nézetben nincs vízszintes document overflow, nincs panel-vászon ütközés.
- A pontos méretek ajánlott kiindulópontok, nem törvényi állandók; finomítás után kézi PC/Android elfogadás kell. 2026-10-22: **csak specifikáció, implementation/CI/deploy/unified manual acceptance OPEN**.

### 38.3.C — Vizuális finomhangolás, chrome tokenek és interakciós részletek (2026-10-22, SPEC)

**Közös vizuális nyelv:** önálló Creator Editor UI design system, nem a publikus weboldal Brand Kit másolata. Az alap megjelenés prémium, neutrális grafitszürke dark és tiszta, enyhén meleg/semleges light alternatíva; system mód és később felhasználói színhangsúly. A vászon semleges, jól elhatárolt, de nem túlkeretezett felület. Elsődleges hangsúly kiválasztásra és fókuszra visszafogott kék/ibolya; szemantikus figyelmeztetés/hiba/siker külön tokenekkel. Példa *kiindulási*, nem befagyasztott design tokenek darkban: app #202228, surface #2B2E35, raised #333741, foreground #E6E8EE, selected #8195FF; lightban: app #F3F4F6, surface #FFFFFF, subtle #E5E7EB, foreground #242631, selected #5269DB. Végső kontraszt- és eszközteszt után finomíthatók; ne hardcode-olódjanak egyedi komponensekbe. Native/UI scrollbar, panel splitters, shadows, border és hover állapotok szintén tokenizálva.

**Vizuális hierarchia:** a canvas a legerősebb térbeli elem; a chrome visszafogott. Felső globális sáv, keskeny bal rail, kiválasztott dock panel, jobb kontextus-Inspector; a UI-feliratok takarékosak, de kritikus műveletek és állapotok egyértelműek. Panelekben csak a csoporthatárokhoz szükséges finom divider; kerülendő a kártyák kártyákba halmozása és az indokolatlan színes doboz. Aktív eszköznél méretarányos háttér/tint/marker; disabled/focus/hover egymástól felismerhető. Kisebb másodlagos ikon lehet például 16–18 px, fő rail ikon 20–24 px, featured action 24–28 px, empty state nagyobb — optikailag korrigált és nem mindenhol azonos, hit target ettől független.

**Tipográfia és térköz:** könnyen olvasható felületbetű, jól elkülönülő csoportcím és kisebb meta; 4px alapú rugalmas spacing ritmus 4/8/12/16/24, de szükség esetén eltérő komponensméretek. Compact/comfortable density. Tooltip short title/one-line purpose/shortcut, hover és keyboard focus; soha nem lehet az egyetlen akadálymentes megnevezés. Inputoknál tömör mezőcímkék, helyes inline hiba, külön, érthető unit selector; az Inspector csoportjai nem kényszerítenek egységes szélességet/magasságot minden vezérlőre.

**Mikrointerakció és panel-animáció:** dock open/close/reflow rövid, körülbelül 120–200ms compositor-barát átmenettel; user reduced-motion mellett azonnali vagy minimális változás. Panel szélességváltozásakor a canvas *megjelenítési* terét újra kell számolni zoom/fit/pan anchoringgal; authored page breakpoint, selection hit-testing és Page Model méret nem változhat implicit. Sem hover tooltip, sem drag context toolbar nem takarhat tartósan kiválasztott tartalmat. Layout shift, fókuszvesztés, input selection reset és belső oldal-scroll regresszió tilos. Minden animáció kikapcsolható az Editor UI-ban a publikus oldal mozgásaitól függetlenül.

**Reszponzív szerkesztőchrome:** asztalin dockolt oldalpanelek; kisebb munkaterületen compact rail és csak egy szükséges dock; tablet/mobilon alsó sheet és safe-area, explicit fókuszláthatóság, touch long-press help, rugalmas szerkesztési panelek. Külön álló portrait/landscape, böngészőzoom 200%, Windows display scaling és virtuális billentyűzet ellenőrzés. A céloldal desktop/tablet/mobile breakpointját nem a panelek nyitása vezérli.

**Teszt és végrehajtás:** kanonikus UI component/token registry, dark/light/system kontraszt és fókusz; icon readability, hover/focus/touch help, panel open/close/resize, live canvas reflow és visual viewport preservation; Inspector keyboard/IME/caret; UI animation reduced motion; pixel/screenshot teszt ésszerű tűréssel Chrome+mobil, valamint kézi PC/Android. Nem válhat második, párhuzamos designrendszerré; 38.3.A/B követelményeit finomítja. STATUS: PLAN ONLY; nincs Editor-kód, CI, Production deploy vagy kézi elfogadás.

### 38.3.D — Jóváhagyott Editor UX-bővítések és intelligens szerkesztési segédek (2026-10-22, SPEC ONLY)

**Döntés:** a felhasználó az összes 2026-10-22-i javasolt UI/UX-funkciót elfogadta. Ez a szakasz a 38.3.A–C, 38.4–38.10 és EDT-040/CMS/Brand Kit meglévő követelményeit pontosítja, nem hoz létre második implementációt vagy párhuzamos registryt. Elsődleges elv: gyors, ikon-first, adaptív és vásznat nem takaró szerkesztés; funkciónként helyes méret/hierarchia; mobilon külön sheet kezelés; Save != Publish.

**Elfogadott működés és részletek:**
1. Kijelölésfüggő, kompakt **context toolbar** a vásznon: text → type/style/links, image → crop/focal/replace, layout → align/gap/distribute, interactive → states/preview. Intelligens placement (collision avoidance, ne fedje a selectiont és ne legyen takaró floating Inspector), billentyűzet/touch alternatíva, soha nem akadályozhatja a drag/resize hit testinget.
2. Vizuális **Layout Controls**: 3x3 alignment matrix, flex/grid direction/wrap/distribution, külön választható egységek, box-model margin/padding diagram, drag scrub/stepper, szomszédos elemekhez viszonyított távolságok és live preview. A valós CSS/Page Model contract és breakpoint inheritance az igazságforrás, nem külön DOM-adat.
3. **Component Variants/States**: default/hover/focus-visible/active/disabled/checked/expanded/loading/success/error a releváns komponenseknél; instance override vs shared definition külön, változatok előnézete és biztonságos reset; az EDT-040 animációs triggerekhez közös state registry kapcsolódik.
4. **Smart Auto Layout**: responsive flex/grid/stack, implicit intrinsic sizing, breakpoint variants és mobile stack/wrap; beillesztési javaslatok, vizuális drop indicator és „suggest/apply” a romboló, tömeges átrendezés előtt, indokolható Undo. Ne írja át észrevétlenül a felhasználó kézzel beállított pozícióit, és ne okozzon vízszintes overflow-t.
5. **X-ray/Structure Mode**: outline-olt page/container/slot/grid/flex területek, gap/margin/padding, positioning/stacking context, overflow, hidden/locked jelölések, DOM/Canvas vs Public eltérés diagnosztika. Kizárólag editor overlay; nem publikálódik, és nem ad hozzá interaktív tartalmat az oldalhoz.
6. **Vizuális Revision Compare**: draft vs published és két korábbi revision összehasonlítása side-by-side/overlay + értelmezhető diff (content/style/layout/motion), breakpointonként; restore csak explicit jóváhagyással, mentett draft marad, külön Publish szükséges.
7. **Simple/Advanced Inspector View**: kezdő nézet a fő propertykkel, haladó minden támogatott beállítással; ugyanaz az egy Page Model, registry, undo/redo, nincsenek elrejtett adatvesztések. Átváltás nem állítja vissza a beállításokat.
8. **Command Palette (Ctrl+K / mobil gyorskereső)** minden engedélyezett Editor akcióhoz, billentyűparancs és kategória, scoped keresés. Kedvencek/utoljára használt elemek, animációk, style presetek és szekciók (user preference).
9. **Smart Guides / Snapping**: center/edge/baseline/safe-area, azonos távolság javaslatok és constraint státusz, tunable snap toggle; zoom/pan/viewport melletti helyes geometria.
10. **Design Check**: breakpoint-/mobil overflow, fókusz/keyboard, alt/aria, low contrast, hiányzó label, sérült link/asset, túlzott mozgás és performance rizikó; severity és célzott „Ugrás az elemhez / javítás javaslata”, automatikus javítást mindig preview/undo-val. Nem válik külön CI-keretrendszerré.
11. **AI Design Assistant (későbbi gate)**: természetes nyelvű layout, stílus, tartalom és animáció javaslat; Intent→Plan→Actions→Preview/Diff→Approval→Execute→Verify, jogosultság és audit, nincs önálló nem-validált HTML/CSS/JS injekció vagy automatikus publikálás.

**Kiegészítő senior UX-funkciók:**
12. **Copy/Paste Appearance**: szándékosan szűrt style/effect/motion tokenek másolása, célkompatibilitás visszajelzés és részleges alkalmazás preview; tartalmat és bindingot nem ír át véletlenül.
13. **Safe Edit / Isolation**: komponens/section izolált szerkesztési módja; fókuszált réteghierarchia, parent breadcrumb, világos kilépés és módjelzés; zárolt/globális shared component módosításához külön megerősítés.
14. **Breakpoint Comparison**: desktop/tablet/mobile nézetek egymás melletti vizuális ellenőrzése, csak az aktuális breakpoint módosul ott, ahol ez a szerződés; inherited override és reset kijelzés.
15. **Interaction Preview**: hover/focus/active/expanded/loading és animáció próba explicit Play/Stop vezérléssel; szerkesztéskor a tényleges navigáció, fizetés, külső submit, jogosultságváltozás nem futtatható.
16. **Workspace Rescue / Reset Layout**: eltűnt panel, túlzott zoom, elveszett kijelölés esetén egy kattintásos Fit/Locate selected/Reset workspace; felhasználói workspace state nem írja át a publikus site beállítását.
17. **Onboarding kevés zajjal**: első használatkor nem tolakodó vezetett tippek, később help kereső és fokozatos felfedezés; nem ismétlődő információs feliratok, hover/focus tooltip és touch help.
18. **Performance budget & accessibility**: virtuális/halasztott nagy Layers/Assets lista, memoizált Inspector, drag közben alacsony késleltetés; reduced-motion, screen reader, jó billentyűzetfókusz, megfelelő touch target; nem romolhat az Editor navigáció és szöveg-IME szerkesztés stabilitása.

**Fejlesztési sorrend:** (A) dockolt UI, ikonsáv, Inspector és tooltip stabilizálás; (B) context toolbar, vizuális layout controls, Smart Guides, Simple/Advanced és palette; (C) Auto Layout és variants/states; (D) X-ray, Design Check, revision compare és responsive side-by-side; (E) AI és mély interakciós/time-line integráció, miután a közös Page Model, Canvas–Inspector–Public paritás, jogosultság és acceptance igazolt. Nem előzi meg az aktív 77.44 feladatok lezárását.

**Acceptance:** unit schema + Playwright desktop/tablet/mobil; 200% zoom, portrait/landscape és low-end Android; fókusz, pointer capture, textarea/IME caret, multiple selection, invalid/drop rejection, responsive override, Save/Undo/Redo vs Publish, role-scope, reduced-motion; public page nem tartalmaz editor-only vizuális segédeket, és panelek sosem fedik a vásznat normál szerkesztési módban. Minden pont SPEC/IMPLEMENTATION/CI/MANUAL/PRODUCTION státusza külön követendő. **2026-10-22: kizárólag terv, nincs feature implementáció, CI PASS vagy éles elfogadás.**

**2026-12-05 — Professzionális Canvas/Inspector munkafolyamat (EDT-001–014/021/024/037/044): OPEN.** Rétegkereső, csoportos kiválasztás/láthatóság/lock, atomi szerkesztés a meglévő parancsok része. Következő acceptance-egységek: több elem méretarányos átméretezése/forgatása, marquee selection modifierrel, grid/flex drag cél üres és tördelődő rácsban, snapping azonos távolságokhoz és baseline-hoz, izoláció + visszatérés stabil kijelöléssel, alacsony zoomnál billentyűzetes edit, X-ray box-model/stacking/overflow, selection-aware context toolbar, gyors property scrub és vegyes értékek visszajelzése. Design Check oldalszintű olvasási audit és elemenkénti ugrás: ténylegesen hibás horgony, hiányzó név/alt, címsor-hierarchia, ismert rejtettség, mérhető overflow; bizonytalan háttér/kontraszt vagy nem elérhető DOM esetén csak vizsgálandó, nem hamis PASS. Audit nem írhat Page Modelt és nem helyettesít WCAG- vagy publish-ellenőrzést. Automatikus javítás csak preview/diff + Undo mellett. Billentyűzet, érintés, IME, lock, undo és nem publikált designer overlay kötelező.
**Új ellenőrzött részforrás:** [aktuális oldal olvasási Design Check](../evidence/editor-design-audit-2026-12-05.md); a teljes DOM- és site-wide audit OPEN.

### 38.4 — Oldalmodell, Layers és struktúra

- Page → template/section → container/layout → element hierarchia, stabil node ID-val.
- Layers fa: keresés, név, ikon/típus, collapse/expand, drag reorder, reparent, rename, duplicate, delete, hide, lock, unlock, multi-select.
- Layer visibility és lock állapota külön kezelendő a public visibility/conditional rendering szabálytól.
- Csoportosítás/felbontás, wrapper, groupból kiemelés, multi-node igazítás/elosztás. Csoport csak szomszédos testvérekből képezhető; a közbeeső, ki nem jelölt réteg sorrendje nem változhat.
- Parent/child breadcrumb; hierarchy outline; node típus és megengedett gyermekek; invalid nesting és circular parent tiltása.
- Üres container, section és page drop-target; üres állapotból elem hozzáadása.
- Copy/cut/paste azonos oldalon és később oldalak között, ID-regenerálással és resource/binding reference-ek biztonságos rendezésével.
- Node állapotok: selected, focused, hovered, locked, hidden-in-editor, hidden-on-breakpoint, inherited, overridden, invalid, data-bound.
- Több node property-szerkesztése csak közös, kompatibilis property-kre; eltérő értékek mixed-state megjelenítése.
- Reusable component instance és belső child szerkesztésének egyértelmű módja; instance override vs. main definition.

**2026-12-05 — Struktúra és nagy oldalak (EDT-007/011/012/016/017/038): OPEN.** Atomikus batch, group/ungroup, wrapping és scope-olt helyi/cross-page paste. Nagy oldalon bounded virtuális rétegfa, drag/resize/fókusz; filter mellett kijelölésmegőrzés. Név/tartalomkereső, UI-only izoláció, node/page/anchor usage, bulk rename és delete/replace dependency preview. Locked/invalid esetén nincs csendes részleges módosítás; minden változás Undo/Redo és Save≠Publish.

### 38.5 — Layout, geometry és CSS-szintű vizuális tulajdonságok

- Display: block/inline/inline-block/flex/grid/none és a támogatott semantic layout primitive-ek.
- Sizing: width/height/min/max, auto, fit-content, min-content, max-content, aspect ratio, intrinsic sizing.
- Units: px, %, rem/em, vw/vh, svh/lvh/dvh és támogatott CSS clamp/min/max/calc-szerű értékek validált, UI-barát kezelése.
- Position: static/relative/absolute/fixed/sticky; inset/top/right/bottom/left; z-index; containing block és stacking context jelzése.
- Flex: direction, wrap, justify, align, gap, order, grow/shrink/basis, align-self.
- Grid: template columns/rows, auto-fit/auto-fill, minmax, gap, alignment, placement, span, auto-flow és named areas ahol támogatott.
- Stack/row/column, nested containers, responsive reorder és content flow.
- Spacing: margin, padding, gap, logical properties, linked/unlinked sides, negative margin csak validált és indokolt esetben.
- Overflow: visible/hidden/clip/auto/scroll; scroll container; sticky/overflow konfliktus diagnosztika.
- Alignment/distribution: left/center/right, top/middle/bottom, space-between/around/evenly, equal-size, align-to-selection.
- Box sizing, border, radius, outline, shadow, opacity, blend mode, background color/image/gradient/video (video háttér csak performance/accessibility korláttal).
- Transform: translate/rotate/scale/skew, transform origin, 2D/3D csak biztonságos és tesztelt scope-ban.
- Aspect ratio, object-fit/object-position, image focal point, crop/cover/contain.
- Container width, full-bleed, boxed layout, content max-width, section inner width, viewport-aware spacing.
- Inspectorben pontos értékbeírás és vásznon drag; mindkettő ugyanazt a command/property-registry útvonalat használja.
- Computed/inherited/overridden értékek megkülönböztetése; invalid CSS vagy nem támogatott érték nem menthető csendben.

**2026-12-05 — Fluid layout, professzionális vizuális kontrollok (EDT-020/021/023/024, DSN-007/016): OPEN.** A filter, backdrop, izoláció, blend és stílusmásolás már részforrás; a következő kontrollokat ugyanabban a typed registryben kell lefedni: szerkesztőbarát, korlátozott clamp/min/max fluid méret és tipográfia, validált viewport-egység (svh/dvh/lvh), aspect ratio és intrinsic méret, logikai térköz, auto-fit/minmax grid, wrapper/container-szintű responsive rules csak definiált mérési contracttal. További: több rétegű background/gradient, több árnyék, border style/oldalankénti width, text stroke, mask/clip, SVG- és shape-divider, 2D/3D transform, blend isolation, sticky/overflow konfliktus, scroll snap és görgethető tartalom. Nem szabad korlátlan CSS/URL/JS bevitelt engedni; inkompatibilis kötelező mezők valódi validációja és korábbi valid értékek no-loss kezelése. Elfogadás: tényleges computed CSS egyezik Canvas/Preview/Public esetén három nézetben; inherited, reset, copy, multi-edit, lock, history és publikálás igazolt; no overflow/200% zoom.

**2026-12-08 — Lokális funkcióbatch, EDT-020/021/023/024, D / RES:** 8 új logikai oldalankénti scroll-padding/margin vezérlő; natív, reszponzív öröklés, reset, undo/redo és szigorú értékvalidáció. Görgetési geometria nem része a megjelenés-vágólapnak. [Bizonyíték](../evidence/editor-d-visual-controls-followup-2026-12-08.md). A teljes 38.5 továbbra OPEN.

### 38.6 — Typography, colors és design tokens

- Font family, font loading, fallback, size, weight, style, line-height, letter/word spacing, text transform, decoration, alignment, wrapping, hyphenation és text balance.
- Heading level (H1–H6) a vizuális stílustól külön; link, emphasis, inline code, quote és rich-text struktúra.
- Global color palette, semantic tokens (primary/surface/text/border/success/warning/error), gradients, transparency és contrast preview.
- Global typography roles (display/headings/body/caption/label/code) és user-defined text styles.
- Spacing scale, container widths, breakpoints, radius, border, shadow, z-index layers, motion duration/easing token.
- Token létrehozás/átnevezés/használatkeresés/átállítás/törlés előtti dependency check.
- Token vs. literal value: jelölés, „convert to token”, „detach from token”, token reset és site-wide impact preview.
- Theme/style variations, light/dark/high-contrast theme előkészítés; a tényleges váltás csak explicit theme supporttal.
- Font asset/license metadata, font display/performance és unavailable-font fallback.
- Site-wide global style change előtt érintett oldalak/komponensek előnézete és undo/rollback.

**2026-12-05 — Brand tipográfia és token-életciklus (DSN, EDT-021/022/024, RES): OPEN.** Fluid type scale, lokális változófont tengelyek engedélyezett családoknál, font fallback/súly és licenciainformáció; line clamp és text overflow, text-wrap balance/pretty, hyphenation és word-break; rich text inline/paragraph style, tipográfiai szerepek és H1–H6 külön. Token-alias/semantic role, komponens- és theme-variáns, függőségi gráf és theme override előnézet; contrast/missing font diagnosztika és explicit reset/convert/detach. Saját ikonok/brand assetek csak érvényes Media Registryből. Font- és színváltozás site-wide impact/történet/diff; ne kapcsoljon ki fókuszjelzést és ne tételezzen fel megfelelő kontrasztot áttetsző/animált hátteren.
**Új ellenőrzött részforrás:** [fluid kontrollok, 11 tulajdonság, clamp/min/max és intrinsic szélesség](../evidence/fluid-design-controls-2026-12-05.md); svh/dvh és szabad formula, token lifecycle OPEN.

**2026-12-08 — Lokális részfunkció, EDT-021/024:** natív szövegkörvonal-szín/vastagság, festési sorrend és függőleges szöveg betűiránya Text/Heading típuson. Együtt 151 reszponzív mező, 72 szigorúan engedélyezett új design mező; célzott unit 31/31 és valódi Editor→Save/reload→Publish Chromium 1/1 PASS. [Bizonyíték](../evidence/editor-d-visual-controls-followup-2026-12-08.md). Teljes tipográfia és Editor OPEN.

### 38.7 — Inspector és Property Registry

- Inspector kategóriák: Content, Layout, Size, Position, Spacing, Typography, Appearance, Background, Border/Shadow, Effects, Responsive, Interactions, Accessibility, SEO, Data/Bindings, Advanced.
- Kontextusfüggő property-k csak az adott node type által támogatottan jelenhetnek meg.
- Property search, kategóriafilter, recent properties, favorites, tooltip/help, default/inherited/override jelzés.
- Reset property, reset group, reset to breakpoint parent, reset element to preset, copy/paste property group.
- Input validation, unit validation, min/max, enum, required fields, invalid value, dependency/compatibility warnings.
- Property change → command → validation → history → dirty state → save/reload round-trip.
- Batch edit, mixed values, apply to all selected compatible nodes.
- Property registry schema version, deprecation notice és migráció; új UI nem tarthat fenn második property store-t.
- Advanced CSS/custom attributes csak későbbi, explicit sandbox/security contracttal; arbitrary script nem futtatható a szerkesztői jogosultság miatt.

### 38.8 — Elementek és tartalmi komponenskatalógus

Az Add/Insert katalógus kereshető, kategorizált, preview-val és preset-változatokkal. Legalább az alábbi elemtípusok képességeit kell megőrizni a megfelelő phase-ben:

- Structure: Section, Container, Row, Column, Stack, Flex, Grid, Spacer, Divider, Separator.
- Content: Text, Heading, Rich Text, Quote, List, Numbered List, Table, Code, Badge, Icon, Image, Gallery, Video, Audio, Embed.
- Navigation: Header, Footer, Navbar, Menu, Breadcrumbs, Tabs, Anchor, Pagination, Back-to-top.
- Action: Button, Link, CTA, Icon Button, Download, Share.
- Cards/collections: Card, Feature Card, Profile Card, Game Card, Stream Card, Product Card, List/Grid/Carousel/Slider.
- Interactive: Accordion, Tabs, Modal/Dialog, Tooltip, Popover, Toggle, Disclosure, Search, Filter, Sort.
- Form: Form shell, text/email/url/number/date/select/checkbox/radio/textarea fields, validation/help/success/error state; secure submit handler külön canonical domain.
- Media: image/video/audio embeds, responsive source, poster, captions/transcript, aspect ratio, lazy loading.
- Social/creator: Twitch live/status/player/chat where permitted, schedule, countdown, channel link, VOD/clip link, social icon row, community invite, support CTA.
- CMS/data: collection list, item template, dynamic field, reference/relationship, empty/loading/error state, conditional block, pagination/filter.
- Commerce future: product/collection/price/stock/CTA and external checkout boundary; order/payment state nem lehet egyszerű Page Model tartalom.
- Future app slots/widgets: explicit capability and security boundary, not arbitrary injected code.
- Minden elementhez type-specific schema, defaults, accessible output, responsive behavior, Inspector mapping, validation, preview, tests and public renderer support kell.

**2026-12-05 — Teljes brandoldal komponenslefedés (EDT-015/018/019/041, WEB-015–020, UX-REF-AVID): OPEN.** A gyári, reszponzív szekciók és a SANCI natív sablonok egyetlen katalógusban, teljes szerkeszthetőséggel: hero/CTA, videó/shorts, interjú, médiakit, szponzor, menetrend, hír/napló, esemény, community, támogatás, partneri és kapcsolat, merch és játékkártya. Meglévő elemek kiegészítése: valódi loop/marquee, carousel pagination+keyboard/drag/autoplay stop, bento/masonry és responsive gallery/lightbox, before-after összehasonlítás, timeline, pricing/feature comparison, FAQ, quote/testimonial, számláló és progress, reusable header/footer/mega menu, accessible popup/drawer, map/third-party embed consenttel, kereső és filter/sort/pagination, dinamikus collection repeater. Többnyelvű és tartalomváltozati sablonok (HU első, EN/DE/UKR); média, form, SEO és data binding szerkesztése saját domain registryből. Nincs hamis szponzor, követőszám, készlet vagy élő adat; kézi elhelyezés vs. provider adat külön. Minden új blokk add/insert/edit/resize, keyboard/touch, empty/error, Save/reload + explicit Publish és no-JS fallback tesztet kap; a teljes fogyasztói blokk-katalógus acceptance nem automatikus a 23 gyári szekciótól.
**Új ellenőrzött részforrás:** [folyamatos sponsor loop](../evidence/seamless-sponsor-marquee-2026-12-05.md), a régi strip/ping-pong megmarad.

**2026-12-08 — D-03 / EDT-019 lokális listafunkció:** a natív ordered/unordered lista jelölőstílusa, 1–9999 kezdősorszám, fordított számozás; legacy és authored Page Model, Undo/Redo, változatlan szemantikai elemsorrend, Save/reload és külön Publish, desktop/mobil-render. 73/73 célzott unit és 1/1 valódi Chromium PASS. [Bizonyíték](../evidence/editor-d-structured-followup-2026-12-08.md). Nem teljes EDT-019.

**2026-12-08 — D-04 / EDT-019/038 részfunkció:** authored Accordion/Dropdown és legacy Accordion részenkénti, mentett kezdőállapot; zárt/első/egyedi mód, többes vagy kizárólagos nyitás, natív details szemantika, régi openFirst kompatibilitás. A Canvas átmeneti interakciója nem írhatja felül az új authored defaultot; Save≠Publish. [Részbizonyíték](../evidence/editor-d-structured-next-functional-2026-12-08.md). A teljes D-04 és EDT-038 OPEN.

### 38.9 — Responsive design és device preview

- Desktop/tablet/mobile előre definiált nézetek, egyedi breakpoints és custom viewport width/height.
- Breakpointok egymás melletti preview-ja, single-breakpoint mode, rotate/portrait-landscape preview.
- Resize drag handle és pontos viewport mező; common device presets, custom device preset.
- Cascading/inherited style model: nagyobb breakpoint értékei öröklődnek; kisebb breakpoint override nem írhatja felül észrevétlenül a nagyobbat.
- Property-level breakpoint overrides; reset inherited; copy breakpoint settings; clear all overrides with confirmation.
- Responsive behavior: fluid, scale, fixed, min/max, wrap, stack, reorder, hide/show, overflow strategy, typography scaling.
- Breakpoint-specifikus layout és visibility; tartalmi/strukturális változás közös modellben marad, ha nem indokolt valódi külön node.
- Oldal-, section- és komponensszintű breakpointok összehangolása; konfliktus és nem használt breakpoint jelzése.
- Minimum width/overflow/overlap/viewport clipping diagnostics; szélső méretek és zoom tesztek.
- Canvas height és scroll extent újraszámítása drag/resize/content growth közben, zoommal és transformmal korrigálva.
- Responsive preview nem külön mobil Page Model és nem külön save route.
- Device presets nem helyettesítik a valódi browser/device tesztet.

**2026-12-05 — Responsive szerződés további részlete (EDT-024/025, RES): OPEN.** Egyedi breakpoint szerkesztés és oldalszintű öröklési előnézet, device side-by-side, responsive preset, property/reset diff és copy-to-device explicit megerősítéssel, rejtett/átrendezett node vizuális megfeleltetés. Fluid/clamp értékeknél legalább két köztes szélesség, portrait/landscape, 320px, széles desktop és 200% zoom; card/container responsive szabályok alá rendelt elemeknél mérési kör és nesting pontos kezelése. Responsive képek srcset/art direction/mobile crop, lazy sizes és fókuszpont a jóváhagyott média-forráson; layout shift, horizontal overflow, zoom és edit-canvas viewport nem változtatja a publikált modelt. **2026-12-09:** [kijelölt elemek explicit nézetértékeinek másolása és visszaállítása előnézettel](../evidence/editor-responsive-scope-batch-2026-12-09.md) részforrás; az egyedi breakpoint, side-by-side és teljes acceptance nyitott. **2026-12-09 — EDT-025/032 részforrás:** [három valódi CSS-eszköznézet, méretpresetek, magasság és tájolás a verzióhoz kötött piszkozat-előnézetben](../evidence/editor-responsive-device-compare-2026-12-09.md). Egyedi szerzői breakpointok, tartalmi preview az el nem mentett lokális draftból, szerkesztővásznon magasság/side-by-side és teljes elfogadás nyitott. **2026-12-09 — EDT-025:** [szerkesztővászon magasság, első képernyő segédvonala és forgatás](../evidence/editor-responsive-canvas-fold-2026-12-09.md). A vászon tartalomkövető marad; a fix CSS viewport szimuláció a mentett előnézetben történik. Szerzői breakpoint, nem mentett side-by-side és teljes acceptance nyitott.

**2026-12-09 — EDT-025 részfunkció kész, teljes acceptance nyitott:** a Creator saját, legfeljebb 12 reszponzív képernyőmintát menthet és törölhet a meglévő fiókbeállítási API-n át; név, ID és egész CSS-méretek szerveroldali validációja, mezőnkénti revízióütközés-védelem és fiókváltáskor történő UI-izoláció van. A minta a valódi vászon-szélességet, magasságot és ebből számított breakpointot állítja, a Page Modelt nem módosítja. [Célzott implementációs és regressziós bizonyíték](../evidence/editor-responsive-custom-device-presets-2026-12-09.md). Ez az egyedi device preset funkció kész státusza; EDT-025 teljes responsive szerződése, a 38.9 összes nyitott feltétele, a WEB-011 / `77.44.7.D` cursor és a Visual Editor végső auditja továbbra is OPEN / NOT CERTIFIED.

**2026-12-26 — EDT-025 vászon-resize fogantyúk (részforrás, teljes acceptance OPEN):** a vászon jobb és alsó szélén pointeres és billentyűzetes (`Arrow`, `Shift+Arrow`, `Home`, `End`) szélesség- és magasságállító fogantyú van, zoom-korrigált húzással és a 240–2560 px határok validálásával. Az Editor viewport/session változik, Page Model mentés vagy Publish nélkül. A resize v2 lokális Chromium-regressziója 4/4 PASS; Content System publikálási regresszió 2/2 PASS. A v3 hozzáférhetőségi javításban az `Escape` megszakítja az aktív viewport-húzást és visszaállítja a kezdőméretet; a célzott responsive Chromium 4/4 és Content System 2/2 PASS. Exact runtime commit `7aed1f939d898082c7ccae12fff663c2dc9f770c`; Canonical Plan `52026213731`, Active Point `52026213800`, F0 `52026213726`, Twitch Integration `52026213759` és Worker source smoke `52026213755` PASS; Editor Core `52026213741` 17/18 job PASS, egy böngészőtelepítési lépés még fut. Az új közös HEAD `cde113c7d483a911d782cac1eee1989c4a16e594` Editor Core `52027439239` queued; Canonical Plan `52027439182`, Active Point `52027439188`, F0 `52027439204`, Twitch Integration `52027439202` és Worker source smoke `52027439253` PASS. Éles rollout deployment `36493863-4de3-4f82-927b-f8e120726467`, Worker `8b05adad-5491-4f27-8b58-cd5a28949d59`, 100% forgalom; health és `index.html`/`app.js`/CSS HTTP 200, mindhárom forráshash egyezik. [Részletes bizonyíték](../evidence/editor-edt025-canvas-resize-handle-2026-12-26.md). A kézi PC/telefon eszközelfogadás későbbre halasztva; 38.9 további breakpoint/öröklési/side-by-side/diagnosztikai feltételei, EDT-025, WEB-011, `77.44.7.D` és D-06 továbbra is nyitott.

### 38.10 — Motion, interaction és állapotok

- Hover, focus, active, disabled, selected, expanded/collapsed, loading, success, error és empty states.
- Link/action target, anchor, external/internal navigation, download, open-in-new-tab, safe rel policy.
- Hover/focus transitions, entrance/exit, scroll-triggered motion és component interaction presets.
- Duration/easing/delay, trigger, target, replay, reduced-motion alternative, animation conflict warning.
- Interakciók explicit trigger/action modelben; preview-ban szimulálhatók, de szerkesztői műveletet nem hajthatnak végre.
- Form success/error, media load failure, empty CMS collection, offline/unavailable integration állapotok.
- Tab/focus order, keyboard operation, escape/cancel és focus return.
- Motion és third-party embeds csak performance/privacy/accessibility guardrail mellett.

**2026-12-08 — EDT-039 részfunkció:** négy indexfüggetlen carousel Page Action (előző/következő/első/utolsó dia), ugyanazon oldal authored célgombja, billentyűzetes aktiválás, wrap/clamp és státusz-szinkron, Undo/Redo, Save/reload és külön Publish. Form submit/hover/focus/timer, külső azonosító, extra index/script tiltott. [Részbizonyíték](../evidence/editor-d-carousel-page-actions-2026-12-08.md). A teljes EDT-039 OPEN.

### 38.10.A — Egységes vizuális animációs rendszer és Motion Studio (2026-10-22, TERV / NINCS IMPLEMENTÁLVA)

**Tulajdonos és routing:** EDT-040 (Page Model, Animation/Interaction registry, Editor Inspector/Canvas/Public parity), 38.10, P02/F2 motion; Brand Kit az animációs tokenek/presetek gazdája, Asset Registry/R2 az animált állományoké, CAM a szponzorkampányoké, OBS az élő overlay animé, ANALYTICS a mért kampánymutatóké. Egyetlen schema és runtime, nem egymással versengő animációmotorok vagy külön Visual Editor. A meglévő 77.44 feladat végrehajtását nem szakítja meg.

**Animációk és tartalom:** (1) entrance/exit: fade, slide, zoom, blur-reveal, rotate, flip, fold, mask/clip reveal, stagger, text word/line/character reveal; (2) attention: pulse, float, bounce, wiggle, shake, glow, gradient motion, color/opacity, hover tilt, 3D transform/perspective, button microinteraction; (3) scroll: in-view, scroll-linked, parallax, pinned/sticky storytelling, progress, horizontal section, depth/layer; (4) state/layout: accordion/tab/card flip, modal, shared element, list reorder, tabs, page/View Transitions (fallback); (5) timelines: multi-track/keyframe editor, offsets, labels, sequencing, looping/yoyo, playback direction, speed, spring/bezier/easing, event chaining, scrub and seek; (6) SVG paths, line draw, morphing (only validated compatible shapes), Lottie/.lottie and Rive state machines subject to verified runtime/licensing; (7) carousels: continuous seamless marquee, ticker, sponsor-logo rail, card/image/product/testimonial carousel, autoplay/swipe/snap/drag, pause-on-hover/focus, accessible manual controls; (8) future advanced media: controlled canvas/WebGL/3D only with isolation, device capability gate and static fallback.

**Visual Editor UX:** minden elem Animáció panelje kereshető, kategorizált live preset gallery-val és preview/play/pause/restart; no-code trigger->target->action editor; timeline/keyframes, visual easing curve/spring, transform origin, perspective, delay/duration/iteration, multiple effects and conflict warnings; copy/paste/save custom presets, site/section/symbol-level shared tokens; desktop/tablet/mobile override & device preview; bulk animation on multi-select and stagger groups; responsive context overrides; Undo/Redo, Draft Save ≠ Publish, revision diff/rollback. Drag/resize közben az animáció vizuális transformja nem ronthatja az Inspector geometriai mérését. Inspector/Canvas/Preview/Public ugyanazt a validált sémát és állapotot használja. Szerkesztéskor csak explicit Preview indíthat animációt, hogy ne akadályozza a kijelölést.

**Végtelen szponzorsáv (sponsor marquee) első kiemelt preset:** tetszőleges, sorba rendezhető logó/kártya, alt-szöveg, megnevezés, cél-URL, opcionális kampány/partner kapcsolat; teljes szélességű oldal-/section-elem, később opcionális oldalsó slot vagy OBS-variáns ugyanazon médiaforrással; bal/jobb irány, sebesség, spacing, responsive item width, gradient mask, logo monochrome/color, hover effect, drag/swipe, szünet egér/fókusz/touch-interakció és oldal háttérbe kerülésekor, valóban hézagmentes ciklus klónozott vizuális elemekkel úgy, hogy a képernyőolvasó ne olvassa a duplikátumokat; kevés elemnél nem kötelező a kényszerített loop. Szponzorált tartalom látható jelölése, biztonságos linkek, kontraszt és billentyűzetes használat; jövőbeli kampányadat csak CAM jóváhagyott, site-scoped nézetéből, sosem automatikusan publikált privát deal.

**Implementációs döntés / könyvtárértékelés:** CSS + natív Web Animations API az egyszerű állapotokhoz; Motion for JavaScript vagy GSAP a komplex keyframe/scroll/timeline esetekre — választás előtt valódi csomagméret, framework-kompatibilitás, licenc, Cloudflare Workers/SSR, karbantarthatóság, biztonság, teljesítmény és Canvas/Public-paritás spike; Embla csak valódi carousel funkcióhoz, saját kiszámítható marquee megoldás vagy validált carousel extension folyamatos futáshoz. dotLottie opcionális animált média, Rive csak explicit interaktív asset-típusként, külön import és state-machine validáció. Ne húzzuk be automatikusan az összes motort a fő bundle-be; feature-gated lazy-loading és verziópinnel. Felhasználói CSS/JS futtatás nem engedélyezett, asset/URL-protokoll allowlist és CSP érvényes.

**Minőség, accessibility, security:** alapvetően transform/opacity és compositor-barát animáció, layout thrash és nagy blur/shadow kerülendő; IntersectionObserver, visibility pause, erőforrás- és számosság-limit, low-end mobile/stream browser source performance budget; `prefers-reduced-motion` és felhasználói pause/disable, statikus fallback és olvasható tartalom JS/asset failure esetén; soha nincs veszélyes villogás, autoplay focus-steal, scroll-jacking vagy navigációt blokkoló hosszú effekt. WCAG, keyboard/focus/ARIA, pointer/touch és RTL vizsgálat, CSP/XSS és külső asset adatvédelmi követelmények. SEO/SSR: érdemi szöveg és link ne csak animáció után létezzen.

**Teszt- és elfogadási kapu:** schema migration/backcompat, sérült konfigurációval safe fallback, page model revision és multi-tenant izoláció; Playwright Chromium + mobil breakpoint + Firefox/WebKit, valós kézi Android/desktop; trigger, replay, loop seam (nincs villanás), resume/pause, keyboard, reduced-motion, hidden-tab, resize, 200% zoom; Inspector-Canvas-Public screenshot/geometry, Save/Publish/Undo/Redo/rollback; CLS, Long Tasks, FPS/jank, bundle budget, low-end fallback; kampány privatizálás és R2 asset auth. Csak bizonyított CI, Production SHA és külön kézi elfogadás után PASS.

**Fázisok:** M0: engine-adapter + sémák + egyszerű entrance/hover; M1: marquee/carousel + preview és alap presetek; M2: timeline/keyframe/scroll/text/stagger; M3: SVG/Lottie/Rive/advanced transitions; M4: CAM/OBS cross-module reuse és analitika. A funkcionalitás előbb biztonságos és szerkeszthető, utána gazdagodik; nincs automatikus éles publish.

**Kutatási források (2026-10-22):** https://motion.dev/docs ; https://gsap.com/docs/v3/Plugins/ScrollTrigger/ ; https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API ; https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API ; https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion ; https://www.embla-carousel.com/docs/v8/api/options ; https://docs.lottiefiles.com/en/runtimes/distributions/js .

### 38.10.B — Általános animálhatósági szerződés: minden értelmezhető elemre (2026-10-22, SPEC ONLY)

**Alapelv:** az animáció nem szponzorsávhoz kötött funkció; a Visual Editor bármely, értelmesen animálható node-ja, rész-eleme, állapota vagy komponenscsoportja az egységes EDT-040 Motion Studio rendszerrel animálható. A szponzormarquee csak egy gyári preset. Nem készül típusonként párhuzamos animációmotor. Új elem bevezetésének kötelező része az animálhatósági manifest (támogatott tulajdonságok, triggerek, reduced-motion és fallback), vagy dokumentált indok, amiért az adott elem nem mozgatható.

**Lefedettség:** page/hero/section/container/flex/grid/stack/column, háttérréteg és shape; heading/text/richtext/spans, karakter/szó/sor csoportok; kép, videóborító, SVG, ikon, galéria, slideshow és média-kártya; gomb/link/CTA, badge, divider, card, stat/progress, countdown; navigáció/menu, tab, accordion, tooltip, dropdown, dialog; form input/label/hiba/siker állapotok; CMS-lista, dinamikus kártyák, filter és rendezés; shop termék, community és schedule blokkok; embed körüli wrapper (külső iframe tartalmát nem animáljuk/vezéreljük); szponzor, logo carousel/ticker; overlay/OBS csak az OBS domain erre engedélyezett adapterével. Lehet animálni egyedi elemet, kijelöléscsoportot, komponensszimbólumot és egymás után/stagger elrendezett gyermekelemeket. Sem tiltott fókusz-, olvashatósági, sem fizetési/biztonsági interakció nem változhat pusztán vizuális animáció miatt.

**Egységes vezérlés:** megjelenés/eltűnés, hover/focus/active/checked/expanded/selected/loading/success/error, viewport enter/leave, scroll progress, klik/tap, időzítés, szerkesztőben explicit preview; property keyframes, transform/opacity/clip/color (ha biztonságos), origin/easing/spring, delay/duration/iterations/direction, loop, timeline, sequence és állapotátmenetek; trigger priority/conflict handling, inherited és breakpoint-specifikus override. Lehet egy tulajdonságot külön vagy több animációt összehangoltan módosítani. Nem minden animáció való minden elemhez: context-aware Inspector kizárja a nem támogatott effektet, magyarázza a korlátozást, és szükség esetén a wrapperre ad biztonságos alternatívát.

**Következetesség:** a szerkesztő előnézet, Canvas, Preview, mentett draft, publikált renderer, másolt sablon és későbbi AI page-creation ugyanazt a Motion Schema/Animation Registry szerződést használja. Az AI csak validált animációkonfigurációt javasolhat, diff/preview/jóváhagyás után írhat, automatikus publikálás nélkül. Save ≠ Publish, Undo/Redo, breakpoint és korábbi tartalom továbbra is megmarad. Animált transform csak megjelenítési réteg; ne módosítsa véletlenül a drag/resize alapgeometriáját vagy fókuszsorrendet.

**Kötelező UX és teljesítmény:** minden mozgáshoz reduced-motion statikus vagy lényegesen csökkentett alternatíva; pause/resume a loopokra, rejtett lap felfüggesztése, billentyűzetes és érintéses működés, képernyőolvasó-duplikációk elrejtése, 200% zoom és reszponzív ellenőrzés. GPU-barát mód, elem- és egyidejű animációszám-korlát, warning túlzó effekt/kumulált mozgás/CLS/flicker esetén; alacsony teljesítményű eszközre fallback. Központi presetek, global motion tokenek, motion intensity alapbeállítás, site-level animációk kikapcsolása.

**Elfogadás:** reprezentatív strukturális, szöveg, média, interaktív, dinamikus, komponens és kereskedelmi elem + sponsor marquee mind ugyanabból a registryből tesztelve; nem támogatott animáció biztonságos visszautasítása; többszörös kijelölés, stagger, nested transform, breakpoint, reduced motion, form focus és gépelés, lazy media, Save/Undo/Redo/Publish/rollback; Inspector–Canvas–Public és mobil/desktop paritás. A teljes elemlefedettséget automatizált registry-teszt tartja fenn, hogy új elem ne maradjon véletlenül animáció nélkül. Fejlesztés/CI/éles kézi elfogadás OPEN; nem jelent kész funkciót.

**2026-12-05 — Motion Studio / állapotok részletes maradék acceptance (EDT-039/040, 38.10.A–B, UX-REF-AVID.4; OPEN).** A kiadott forrásban 14 finite preset, 6 időtartam, 8 késleltetés, 6 easing, 7 transition, 26 hover/focus tulajdonság, 2–100 node batch és 2–8 azonos szülőjű stagger, explicit Play/Pause/Stop szerepel; [evidence](../evidence/editor-motion-components-2026-12-05.md). Nem teljes M0–M4.
- **M1 — valódi végtelen logo/sponsor loop:** korlátozott sebesség, irány, gap, edge fade, kártyaméret és statikus szerkesztési nézet; valódi vizuális, hézagmentes ciklus a képek betöltése/resize után, kis listán statikus sor; kézi Pause/Resume, hover/focus/touch és reduced-motion, scroll/keyboard elérés; dekoratív ismétlés nem duplikál linket, alt-ot vagy tab stopot. Régi strip/ping-pong értékek no-loss; partnerhez kötött adat csak jóváhagyott forrásból.
  - Részforrás: [végtelen sponsor loop](../evidence/seamless-sponsor-marquee-2026-12-05.md); nem általános multi-widget timeline.
- **M2 — typed keyframe timeline:** node-id/track/offset (0–100%), értéktípus, duration/easing/delay/trigger, set/remove/reorder keyframe, Play/Pause/Stop/scrub, statikus végállapot és no-JS fallback; base style és aktív breakpoint megmaradjon. Bounded egy-node multi-track első rész, majd multi-node timeline, markers, zoom, stagger/group, seek, reverse, exit, finite repeat és interakciók. Nem tetszőleges CSS/JS; ütközés existing preset/state/transform, elveszett target/lock elutasítása, atomic history és szerializáció; reload/public/invalid/effect budget, reduced-motion és offscreen visibility regresszió.
  - Részforrás: [2–8 frame, 5 track/node, responsive timeline](../evidence/motion-keyframes-2026-12-05.md); multi-node, scrub és scroll progress OPEN.
- **M2/M3 — scroll és advanced:** egyedi scroll-start/end, in-view once/replay, scroll progress/parallax/sticky release, text word/line/character reveal (az akadálymentes szöveg egyszer marad), mask/fold/3D, custom easing curve, cross-page view transition (focus return/back-forward and unavailable browser fallback), SVG path motion, Lottie/Rive asset opt-in, licence, méret- és timing-budget; nincs autoplay audio vagy rejtett CTA. Offscreen pause és frame-rate/perf budget; tetszőleges URL és scripting tiltott.
- **EDT-039 valódi állapotok:** hover/focus mellett pressed/active és expanded csak a tényleges natív interaktív node/accordion/dropdown életciklushoz kötve; checked/selected/disabled/form loading/success/error és empty/canceled/live/unavailable csak valódi szemantikai/üzleti triggerből. Preview nem futtat submitot, vásárlást, provider hívást vagy oldalnavigációt. Explicit state precedence, kompatibilis property, inherited/reset, component copy/variant, reduced-motion és input modality. Az állapot nem változtat egy szövegelemre üzleti vagy ARIA jelentést. Teljes állapotmátrix és keyboard/touch/assistive test szükséges.
  - Részforrás: [natív active/expanded](../evidence/expanded-interaction-states-2026-12-05.md); checked/disabled és további állapotok OPEN.
- **M4 — reuse/analytics:** motion presetek mentése, scope/név/version/import/export; ugyanazon typed adatok CAM/OBS célokra, domain és privacy szeparáció, nincs automatikus analytics provider vagy fizetős motor. Minden fázis no-loss és vizuális összevetés, explicit preview, Save≠Publish; teljes fizikai/manual acceptance csak a teljes editor után.

**2026-12-08 — EDT-040 / M4 lokális részfunkció:** idővonal verziózott, szigorúan validált data-only JSON export/import; az import leválasztott szerkesztési piszkozat, explicit Apply egyetlen undo-lépés, nincs automatikus Save/Publish. 40/40 célzott Node és 1/1 Chromium PASS; központi presetkönyvtár és teljes M4 OPEN. [Bizonyíték](../evidence/editor-d-motion-followup-2026-12-08.md).

**2026-12-08 — EDT-040 / M1–M2 gyári keyframe presetgaléria:** 12 véges, validált, kereshető és kategorizált idővonal-preset, leválasztott Apply-piszkozat, explicit Play/Stop mini-előnézet és reduced-motion/visibility/detachment cleanup. Egy Apply egy undo-lépés; nincs automatikus Save/Publish. [Részbizonyíték](../evidence/editor-d-motion-next-functional-2026-12-08.md). Saját per-site könyvtár, globális preset scope, teljes M2–M4 acceptance OPEN.

### 38.11 — Oldalak, site shell és navigáció vizuális kezelése

- Oldallista: create, rename, duplicate, archive, delete, restore, search, filter, reorder, parent/child, draft/published state.
- Slug/URL, canonical URL, trailing slash policy, redirects, duplicate slug detection, 404 handling.
- Page type/template assignment: standard, landing, about, schedule, game/profile, blog/article, directory, contact, support, future commerce.
- Site shell: global header/footer, announcement bar, sidebar, Navbar, mobile menu, shared navigation and reusable site sections.
- Navigation tree, nested menus, active state, external links, accessibility labels, mobile collapse behavior.
- Site-wide edit vs. page-local edit világos jelölése; shared template change impact list.
- System pages: 404, search, archive/list/detail, privacy/terms, maintenance/offline and unavailable content states.
- Page duplication/import must regenerate identifiers where required and preserve only valid canonical references.
- Public renderer kizárólag published canonical Page Modelt használ; draft/preview route protected és noindex.

**2026-12-05 — Site shell és sablon-paritás (WEB-011/029, EDT-041; OPEN):** SANCI nyilvános kezdő, rólam, videók/YouTube/Twitch/TikTok, menetrend, napló, partnership, kapcsolat és további jóváhagyott oldalak teljes natív Page Modelként, minden szöveg, média, layout, navigáció, CTA, marker, vizuális felület és interakció szerkeszthető. Template picker scope + preview + remap/persist, nem publikál automatikusan; egységes globális header/footer/theme/section és site-wide hatáslista. Különböző méretben screenshot/DOM/computed-style és tartalom/URL/interactive parity; statikus HTML vagy public-only CSS kezelésből nem lehet Editor acceptance. A párhuzamos SANCI template és Twitch munkafolyamatok saját forrását nem duplikáljuk.

### 38.12 — CMS, dynamic content és data binding

- Collection/schema designer: text, rich text, number, boolean, date/time/timezone, URL, image/file, enum, reference/relation, list, JSON with validation.
- Field labels, help, required, default, validation, unique, search/filter/sort, display format and migration.
- Static vs. dynamic property/binding indicator; choose source, field, transform/format and fallback.
- Canonical sources: site settings, schedule domain, Twitch adapter, Resource metadata, CMS collections and future platform adapters.
- Loading/empty/error/stale states; timeout, retry, caching, invalid/stale binding and deleted source handling.
- Conditional visibility based on safe typed values, integration status or content presence; no arbitrary code evaluation.
- Collection list/grid/repeater, item template, pagination, sorting, filtering and URL/query state where permitted.
- Data preview with sample/real data toggle; secret fields and private data must never leak to public preview.
- D1 domain records remain domain-owned; Page Model stores binding/reference/config only and does not duplicate schedule or integration data.

**2026-12-05 — Dynamic brand tartalom (EDT-039, WEB-015/016/017, CNT/CMS, INT/SCH): OPEN.** Vizuális typed collection/repeater bindings és conditional render; provider/channel filtered selectors, kézzel választott kiemelt + automatikus latest 3, format/empty/loading/error/stale fallback, preview fixture vs valódi adat külön; dinamikus badge, schedule animáció, list/grid/carousel, pagination, URL filter, kapcsolódó tartalom, natív részletező sablon. A Twitch/YouTube/TikTok/Discord/Kick adapter és menetrend meglévő domain API-ja az igazságforrás, nem a Page Model. Kapcsolt provider kódot külön munkafolyamat kezeli. Jogosultság, secret/tenant, no network render, rate limit/cache/offline/permission, hibás binding és adatforrás törlése, stale állapot jól látható; nincs személyes adatszivárgás és nincs hamis hitelesítés. Commerce/CMS csak a canonical domain readiness és a 41.2 fázissorrend szerint.

### 38.13 — Resource, media, icons, fonts és asset picker

- Központi Resource Manager és Editor picker ugyanazon registryt használja.
- Upload/drop, multi-upload, progress, cancel/retry, duplicate detection, type/size validation, safe object keys and ownership checks.
- Search/filter by type/tag/usage/date/dimensions/owner; sort, folders/collections, favorites and recent.
- Preview, metadata, alt text/caption/credit, crop/focal point, resize/replace, derivatives, optimization and thumbnail.
- Usage references across pages/components/templates; before-delete impact list; unused asset detection; archive/restore.
- SVG sanitization, allowed MIME validation, font file constraints, video/audio duration/poster/caption and file-download policy.
- Image variants/responsive sources and cache invalidation; preserve old references safely when replacing.
- Icon registry: searchable icons, categories, style/weight/size/color, custom approved SVG upload, icon accessibility mode.
- Font library: family/weight/style metadata, fallback and license notes.
- R2 stores binary data; D1 stores metadata/reference/ownership. No separate media/icon/font storage owner.

**2026-12-05 — Média/profi asset workflow (RES, EDT-018/022/034): OPEN.** Media picker és asset scope kiegészítése: több kép srcset/art direction, képkivágás/fókuszpont és poster/thumbnail, avatar/logo/icon, SVG/animált asset engedélyezett fajta és biztonságos dekódolás, saját betű és licence, captions/transcript, alt/decorative egyértelműség. Média-usage minden draft/published/template/library reference, csere hatáslista, tiltott törlés/archiválás, hiányzó/privát asset fallback és publish gate. Kép/asset optimalizálás cache, lazy load, no layout shift, limitelt animáció, no új billable transform service. Save nem publikál vagy töröl assetet.

### 38.14 — Preview, saving, publishing, versioning és recovery

- Explicit saved/dirty/saving/saved/error/offline/conflict state; no decorative save indicators.
- Autosave with debounce, retry/backoff, cancellation safety and dirty state reconciliation.
- Manual save, save status, save/reload round-trip, recovery after refresh/tab close where safe.
- Preview draft, preview at viewport/breakpoint, preview as public visitor, protected preview token/route and noindex.
- Publish/unpublish/republish, published snapshot, publish validation, changed-page summary and confirmation.
- Revision timeline, author/time/reason, diff/compare, restore/rollback, conflict handling and optimistic concurrency.
- Recovery after API/network failure; avoid lost changes, duplicate commands or stale overwrite.
- Bulk publish only with explicit preview and permission; public renderer must never expose unpublished data.
- Import/export/backup/restore schemas include versioning, validation, resource references, migration and rollback policy.
- Save, preview, publish, revision and rollback use existing canonical persistence/command contracts, not separate Editor-specific persistence.

**2026-12-05 — Kiadási workflow és vizuális összehasonlítás (EDT-035/036/042, WEB-011): OPEN.** Page-szintű draft/published/revision side-by-side és overlay eltérési lista content/layout/responsive/style/interaction/motion/forrás alapján; explicit revert draftba, conflict-safe Save, publish rollback és használati/függőségi előellenőrzés. Alkalmazott sablon/reusable revision és detached copy külön; autosave recovery, session/rossz hálózat, cross-tab/revision conflict, médiareferencia és form revision szinkron. Minden előnézet draft/protected/noindex, nincs provider mutation, auth/checkout/booking/analytics event. Többoldalas Publish a meglévő domain és jogosultsági cap után; sem automatikus publikáció, sem csendes adattörlés. A tesztelt és éles forrás bizonyíték mellett a teljes CI, böngésző és későbbi konszolidált kézi acceptance külön.

### 38.15 — SEO, social preview, discoverability és public quality

- Per-site/page SEO title, meta description, canonical URL, index/follow controls, robots rules, sitemap and robots.txt.
- Open Graph/Twitter/social image preview, title/description, fallback image and per-page override.
- Structured data/schema where valid; canonical language/locale, hreflang where multilingual.
- Heading structure, semantic landmarks, alt text, link purpose, descriptive labels and empty-alt handling.
- Redirect manager and broken-link/404 diagnostics; duplicate title/description and missing metadata reports.
- Public preview cards for social shares; validate image dimensions and external URL behavior.
- AEO/search discoverability metadata is additive and must not generate misleading structured data.
- SEO panel distinguishes warning from blocking error and reports the exact affected page/element.

### 38.16 — Accessibility, privacy, security és consent

- Keyboard-only editor operation; visible focus; screen-reader labels; focus trap/return in modal UI.
- Public semantic HTML, heading hierarchy, alt/caption/transcript, contrast checks, reduced motion and responsive zoom.
- Forms have labels, instructions, error summary, validation announcements and accessible success state.
- Embed/iframe allowlist, sandbox and permissions policy; CSP/URL validation; no arbitrary script execution in Editor.
- External links, uploads, SVG, custom CSS and custom attributes require validation and safe output encoding.
- Consent/privacy controls for analytics, embeds, cookies and future marketing integrations; no secrets in Page Model/client output.
- Role/permission checks server-side for editing, publishing, resource access and global changes.
- Every destructive/global mutation has confirmation as needed, audit evidence and recovery path.
- Accessibility/security findings are testable; no compliance claim without automated plus manual evidence.

**2026-12-08 — D-06 / WEB-020 lokális Forms Inbox részfunkció:** státusz és keresés szerinti szűrés, lapozási kontextus, revízióhoz kötött csatolmányok, explicit site/account/session ellenőrzés és felülvizsgálati státusz CAS. Célzott SQLite/R2 és Chromium ellenőrzés; [bizonyíték](../evidence/editor-d-forms-followup-2026-12-08.md). A teljes Forms, WEB-020, D-block és Visual Editor OPEN / NOT CERTIFIED.

**2026-12-08 — Négy részfunkció integrált éles kiadása:** `327174ed448f841ae212b7422439eda7950ba53d` a `v2/foundation` ágon; Cloudflare Build sikeres, Worker `15bbdb5b-2cfd-4178-8955-addf395b8b0c` 100% forgalom, exact-source `/api/health` HTTP 200 és SHA-256 smoke PASS. A teljes Hosted Editor Core / Twitch kapu a legutóbbi ellenőrzéskor még fut; a teljes 77.44.7.D, a fizikai/tenant acceptance változatlanul OPEN. [Integrált kiadási bizonyíték](../evidence/editor-d-functional-batch-2026-12-08.md).

**2026-12-08 — Következő négy Editor részfunkció integrált éles kiadása:** `56ddf5db012f3208bc66f2824a15e2e6ea25c6ca` a `v2/foundation` ágon; Cloudflare Build sikeres, Worker `2a37abb4-d35e-4980-8ef8-4c6a58d006b7` 100% forgalom, exact-source health HTTP 200 és SHA-256 smoke PASS. 680/680 Editor core, 42/42 component API, 121/121 Forms, négy új célzott Chromium workflow PASS. A régebbi komponens merge/strukturális refresh böngészőgate hibája az érintetlen bázison is reprodukált; teljes Editor elfogadás OPEN, hosted Editor/Twitch ellenőrzés még fut. [Integrált bizonyíték](../evidence/editor-d-functional-next-batch-2026-12-08.md).

### 38.17 — Editor workspace, usability és power-user funkciók

- Resizable/collapsible side panels, left/right panel state, canvas workspace, fullscreen/focus mode.
- Quick Add, searchable command palette, keyboard shortcut map, shortcut conflict handling.
- Selection breadcrumb, recent nodes, favorites, recent assets/templates and contextual actions.
- Inspector pinning/favorites, property search, panel state persistence per user.
- Inline text editing with clear exit/commit/cancel behavior and no accidental selection loss.
- Empty-state onboarding, contextual help, non-blocking diagnostics, actionable error messages.
- Editor preferences are separate from site content: zoom, panel layout, grid visibility and default viewport.
- Tablet/touch support is separately acceptance-tested; tablet login remains a separate deferred item and is not silently conflated with Editor touch UX.
- Localization-ready editor strings and accessible error/status announcements.

### 38.18 — Integrations and streamer-site block catalog

- Twitch: connection status, live/offline, title/game/channel link, permitted live/player/embed, schedule binding, error/stale state and safe disconnect/reconnect UX.
- YouTube/TikTok/Discord: 1.0 static link/basic embed only where explicitly scoped; API-backed integrations remain in their roadmap phases.
- Schedule: domain-owned events, timezone, start/end, recurrence where approved, status, platform, game, artwork, URL, filters, views and sync provenance; no Page Model duplicate schedule records.
- Stream content: VOD/clip/Short/highlight link/embed baseline; canonical media workflows in their planned phase.
- Creator profile/game profiles, social links, community invite, support/funding/press kit blocks.
- Future overlay/widget/alert/OBS browser-source blocks use a separate Stream Studio contract, not arbitrary Editor nodes that bypass it.
- Integration block exposes connection/permission/availability states; secrets and tokens never become editable public properties.
- Every provider block uses the canonical integration adapter and consistent loading/empty/error/offline handling.

### 38.18.A — Nemzetközi creator-oldalakból eredő Visual Editor komponens- és UX-kiegészítés (2026-10-22; SPEC ONLY)

**Kapcsolat:** az UX-GLOBAL.1–10 kutatási eredmények Editor-felületi részletezése. A 38.1–38.21 meglévő képességeinek konkrét elfogadási kiegészítése; NEM hoz létre második Page Modelt, médiarepozitóriumot, tagkezelést, esemény/adatforrást vagy checkoutot. Az üzleti művelet domainmodulban, az Editorban kizárólag a megjelenítő és biztonságos konfiguráló komponens él. Ezt a részt a 38.18 streamerkatalógus, 38.8 elemregiszter, 38.12 binding, 38.2 preset, 38.7 Inspector, 38.14 publikálás, 38.16 privacy, 38.21 teszt szerződésekhez kell kötni. **Minden alábbi pont TERVEZETT/OPEN.**

1. **EDT-GLOBAL-01 Komponensregiszter bővítése:** membership-plan/tier összehasonlító kártyák, zárt tartalom teaser, benefit-lista; esemény/verseny landing blokk, jelentkezés/várólista űrlap, időzített CTA és visszaszámláló; hírlevél/consent form, leiratkozási hivatkozás; sponsor media-kit, rate-card/ajánlatkérő és hitelesített statisztika; fórum/közösségi feed, Q&A, moderációs állapot és leaderboard előnézet; sorozat/évad/epizód, podcast lejátszó, gyűjtemény, facettás kereső; merch drop/preorder/stock badge, termékváltozat, digitális pack kártya; több creator/brand és campaign landing preset. Minden blokk használható önállóan, gyűjtemény/lista módban és site-szekcióként.
2. **EDT-GLOBAL-02 Dynamic binding Inspector:** komponenshez kötött forrásválasztó, query/filter/sort/pagination, max elemszám, szerkeszthető loading/empty/error/offline/locked/expired/sold-out/scheduled állapot; manuális fallback és mintadat; adatfrissülés timestamp, cache/limit indikátor. A hozzáférhető Integrációk/CMS/Community/Commerce szolgáltatások sémájából típushelyes mezők, nem szabadon beírt titkok vagy kliens oldali API kulcsok. Azonos közös data contract Editor preview és publikus render között.
3. **EDT-GLOBAL-03 Állapot- és feltételes megjelenés:** láthatósági szabályok live/offline, user/member tier, jogosultság, kampány státusz, készlet, locale, device, időablak alapján. Védelem szerveren kötelező; Inspector szabályok nem jelentenek beléptetést. Előnézeti persona/szimuláció kapcsoló: vendég/tag/moderátor, csatlakoztatott/hibás provider, különböző kampányállapotok.
4. **EDT-GLOBAL-04 Űrlapépítő:** név/email/checkbox/select/radio/date/file csak jogosult esetekben; kötelező mező, mezősorrend, validáció, inline hiba, siker/duplikátum/lejárat, botvédelem, double opt-in és adatkezelési hozzájárulás konfigurációja; submit biztonságos domain API-ra, szerkesztő előnézet sose küldjön valódi feliratkozást/leadet. Űrlap-fókusz és billentyűzetes bejárás mobilon is.
5. **EDT-GLOBAL-05 Commerce, membership és fundraising CTA:** dinamikus ár/pénznem és eligibility badge kizárólag szerver által kiadott adatból; tier/package ajánlás, upgrade CTA, webshop termék-link, kampány progress bar és támogatási link. Az Editor nem hoz létre fizetési/számlázási folyamatot, nincs hamis készlet vagy hitelesítés nélküli konverziós adat.
6. **EDT-GLOBAL-06 Profiszintű layout és arculat:** multi-creator site navigáció, sticky/mega menu, aloldali breadcrumbs, kereső, kampány banner, announcement bar, modal/drawer, tabs/accordion, galéria/carousel, timeline, data card/table, drop countdown; összetett szekciók mentése reusable blockként és site template-ként. Adaptív rács, konténer-szélesség, oldalsó promo/sponsor/ads régió, mobilon teljes értékű átrendezés.
7. **EDT-GLOBAL-07 Különálló interakció és motion állapotok:** hover, focus, pressed, disabled, loading, empty, success, error, live, locked, sold-out és reduced-motion; animációk kizárólag az EDT-040 Motion Studio közös registry-jéből. Nyíló modal/drawer esetén fókuszcsapda, ESC, scroll lock és back/close működés; carousel billentyűzet, autoplay stop, gyors animációk megállítása.
8. **EDT-GLOBAL-08 Konverzióbarát oldal és SEO:** szerkeszthető OG/SEO/schema.org (Event, Product, VideoObject, PodcastEpisode csak adatbizonyítékkal), kampány-UTM link/CTA konfigurálás, consent-tisztelő analitika esemény; draft, preview, scheduled/public page állapotok és A/B variáns előnézetek Analytics adapterrel, csak ha később implementált. Ne hozzon létre duplikált trackert az Editor.
9. **EDT-GLOBAL-09 Brand és kényelmi funkciók:** hero/landing/creator club/shop/drop/event/media-kit/community/podcast oldalindító sabloncsalád; theme variants, design token sync, copy/paste elem/komponens, drag-drop nagy szekciók, globális reusable instance vs detached copy; hibás adatkapcsolat kijelzése, komponensfrissítés diff/approval és rollback. AI-generált szekciók teljesen szerkeszthető natív Page Model elemek, nem HTML blobok.
10. **EDT-GLOBAL-10 Minőségi acceptance-mátrix:** minden új komponensnél element-registry schema + Inspector property + serialization/version migration + Undo/Redo + multi-select ahol értelmes + desktop/tablet/mobile + keyboard/touch/screenreader + reduced motion + preview/save/publish diff + public hydration/SEO + consent/security + URL és jogosultság teszt. Provider-offline, permission denied, empty content, slow network, 429/retry, no-JS degradáció és valós böngészős regresszió. SPEC ≠ PASS; valós API, Production deploy és felhasználói PC/mobil ellenőrzés külön kapu.
11. **EDT-GLOBAL-11 Site/content workflow:** blokkbeállításból közös tartalomkatalógushoz ugrás és visszatérés mentett kijelöléssel, no-code preview device/persona switch, közös médiatár-választó, esemény/kampány/tagsági forrásnevek változásakor referencia- és törlésvédelem. Scheduled campaign/content megjelenítés automatizálás nélkül is konzisztens legyen; Editor Save soha ne jelentsen Publish-t.
12. **EDT-GLOBAL-12 Dokumentáció és ütemezés:** meglévő EDT-001–044 és WEB/DSN/DYN/RES/INT/COM/STO/CAM/AUT szerződések újrahasznosítása. A fentiekből megvalósításkor kisebb, függőségekkel rendezett acceptance-ticketteket kell képezni, meglévő ID-t bővítve ahol lehet; új feature-ID csak tényleges új adat-/UI-képességre. A 77.44 aktív Editor-paritás és a meglévő fejlesztési ütemezés változatlan.

**2026-12-05 — Brand és streamer elemek integrációs acceptance (38.18/A; OPEN).** A nagy márkaoldalhoz minden provider elem (hiteles live/unknown/offline, latest VOD/clip, kézi kiemelt, social, menetrend, countdown, támogatói és partner/logo sáv, üzleti CTA, média kit, creator card, közösségi és nyereményjáték/loyalty adat) saját domain szerződésre hivatkozik, szerkeszthető megjelenítéssel és fallbackkel. A Page Model nem hajthat végre admin OAuth, poll, prediction, sorsolás, pontozás, rendelés, tagság vagy fizetés műveletet; ezeket az Integrations/Commerce/Community domain és külön jogosultság/teszt végzi. Bizonyítható DOM/Canvas/Public minden breakpoint, accessibility, reduced-motion, publikált binding, elveszett jogosultság és offline fallback.

### 38.19 — Site-wide tools and bulk operations

- Find/replace content with preview and undo; page/node/resource search; usage/reference search.
- Bulk apply style/token/preset to selected compatible nodes, with mixed-state handling and change summary.
- Find broken links, missing images, orphaned assets, duplicate IDs/slugs, missing alt text and unsupported bindings.
- Site health panel for unpublished changes, broken bindings, missing required fields, page-level warnings and failed integrations.
- Bulk archive/restore/delete/publish only with permission, impact preview and recoverability.
- Global change impact map: pages, shared components, templates, tokens and presets affected.
- Page compare, revision compare, template diff and resource replacement impact preview.
- Search and command operations are site-scoped and permission-aware.

**2026-12-05 — Tömeges szerkesztés és Design Check bővítése (38.19; OPEN).** Helyi literális content Find/Replace, atomi layer set és batch motion részforrás készült; marad a site-wide (nem automatikus) scope, szó/regex csak biztonságos korláttal, rich-text/név/translated content, előnézeti találatlista és excluded lock/unsupported, usage/dependency search, változás előtti revision ellenőrzés és differenciált Undo. Design Check oldalak közti audit (broken internal links, duplicate slug/anchor, alt/heading, responsive overflow, unsupported binding, accessibility/performance) külön warning/blocker és bizonytalan eredmény, cross-site scope, és célzott elemlink; a javítás explicit preview/approval. Tömeges publikáció vagy resource delete csak canonical permission + dependency + rollback/hatáslista, nem az Editor egyszerű stílusparancsa.
**Új ellenőrzött részforrás:** [modell audit](../evidence/editor-design-audit-2026-12-05.md); az automatikus javítás, DOM- és site-wide audit OPEN. **2026-12-09:** [Unicode teljes szavas keresés és külön rétegnév mód](../evidence/editor-text-replace-word-names-2026-12-09.md) részforrás; a site-wide/regex/fordított tartalom és teljes acceptance nyitott.

### 38.20 — Extensibility, custom code and future AI

- Canonical extension points: component schema/renderer, property registry, command API, resource type registry, template registry, integration adapter and diagnostics.
- Future custom CSS, HTML/embed and third-party component support only through reviewed, sandboxed, permissioned contracts.
- No direct client mutation of D1/R2 and no arbitrary privileged JavaScript.
- AI may propose edits to Page Model/commands, generate content, map responsive layouts or suggest presets, but must use shared Action API.
- AI changes require preview-before-apply, diff, validation, explicit approval where destructive/global, undo and audit.
- AI must not silently publish, change auth/secrets, overwrite user content or execute arbitrary external code.
- Future marketplace/shared libraries require license/source metadata, compatibility/version constraints, dependency inventory, safe import, sandbox and rollback.
- Export/import packages need schema version, dependency manifest, media references and validation before applying.

### 38.21 — Quality, observability and acceptance matrix

Every capability must define, where applicable:
- unit tests for pure layout/geometry/preset/schema helpers;
- command/history/undo/redo and Page Model round-trip tests;
- property validation, invalid nesting and malformed import tests;
- breakpoint inheritance/override/reset tests;
- canvas geometry tests at zoom levels, long pages, negative/large Y movement and content growth;
- preset apply/merge/replace/reset/fork/undo and shared-instance impact tests;
- component/template/token migration and broken-reference tests;
- save/reload, revision conflict, publish isolation and rollback tests;
- keyboard/touch/browser accessibility tests;
- public renderer, SEO, performance, reduced-motion and privacy tests;
- production runtime acceptance for any behavior whose correctness cannot be established by unit tests alone.

**Release labels:** IMPLEMENTED + TESTED, PLANNED / PHASE-X, DEFERRED, NOT APPLICABLE WITH REASON, BLOCKED. A checklist row must never be marked complete solely because a schema, UI placeholder, API route or documentation line exists.

### 38.22 — Phase assignment and no-loss rules

- Canvas drag/resize acceptance csak friss teszt és böngészős ellenőrzés alapján jelölhető PASS-nak; a már igazolt működéshez tartozó implementációt és regressziós teszteket meg kell őrizni.
- A Layers, Inspector és responsive működés a meglévő Page Modelt, command/history/validation láncot és Property Registryt használja.
- Foundational Editor interactions and the smallest useful set of element types are implemented before expanding the full component catalog.
- Presets, tokens, templates and reusable components must be architecturally reserved now, but are implemented only when their canonical registries/contracts and dependency order are ready.
- A legfelső szintű kiadási fázisok kanonikus sorrendjét a 41.2. fejezet határozza meg; a 39. fejezet összefoglaló. Az első kiadásból kimaradó képesség későbbi, explicit fázisban marad; nem törölhető.
- Do not build every advanced feature before the basic editor is reliable. Prefer a complete, testable capability inventory and a single dependency-ordered implementation path over rushed parallel work.
- This appendix adds no second editor, no second Page Model, no second Property Registry, no second Resource store, no second Schedule domain and no alternate save/publish route.

---

## 39. Teljes Brand & Creator Platform — végrehajtási életciklus

Ez a fejezet a teljes termék fejlesztési függőségeit rendezi sorba. A termékcél végig a teljes Creator Platform; a fázisok a biztonságos és tesztelhető szállítás sorrendjét jelölik, nem a funkciók végleges kizárását. A konkrét következő pontot a 41. fejezet és a repository aktuális állapota határozza meg.

### 39.1. F0 — Meglévő technikai alap és core workflow
Cloudflare Worker, D1/R2, auth/session, site ownership, domain validation, canonical Page Model, Editor command/history, draft/revision/publish, a core folyamathoz szükséges Resource/Media Registry-alapok és Twitch ownership szerződések megőrzése. A meglévő Admin → Editor → save/reload → preview/publish → public oldal folyamat hibáinak lezárása. A teljes erőforrás-könyvtár, bővített Brand Kit és sablonregiszter az F2-ben készül.

### 39.2. F1 — Közös Admin és modulhatárok
Egységes app shell, menürendszer, routing, permission-aware navigation, közös UI állapotok, domain API/command szerződések, szerveroldali jogosultság és diagnosztika. Minden modul külön feladatot kezel, de közös infrastruktúrát használ.

### 39.3. F2 — Brand Kit, Resource Registry és sablonrendszer
Kanonikus brand identity, design tokens, média/ikon/font library, site/page/section/component/theme template-ek, reusable component/symbol, preview/diff/version/rollback. A változtatások hatása követhető és visszavonható.

### 39.4. F3 — Publikus weboldal, CMS és a Visual Editor bővítése
Az F0-ban stabilizált kanonikus Visual Editor továbbfejlesztése a teljes oldalépítési élményhez: oldalak, navigáció, dinamikus blokkok, CMS/data binding, SEO, accessibility, custom domain és publikált renderer. Az F3 nem hoz létre második Editort, Page Modelt, mentési vagy publikálási útvonalat; a canvas/Layers/Inspector core az F0-ban marad, a designrendszer és reusable komponensek az F2-re épülnek.

### 39.5. F4 — Creator account, workspace és onboarding
Külön tervezett creator-regisztráció, email/identity verification, recovery, workspace/site setup, szerepkörök és permissionök. A jelenlegi admin-auth nem válik nyílt regisztrációvá addig, amíg a tenant/site izoláció és account lifecycle tesztelt. Fan account és membership külön publikus felhasználói réteg.

### 39.6. F5 — Integrációs központ és provider adapterek
Twitch meglévő kapcsolatának stabilizálása, majd YouTube, TikTok, Discord, Kick és további integrációk. Providerenként OAuth/scope, capability matrix, quota, token lifecycle, webhook verification, sync, error/retry, reconnect/disconnect és valós provider acceptance.

### 39.7. F6 — Stream Studio és OBS
Overlayek, alerts, widgets, stream scene/source állapot, biztonságos OBS pairing, browser source, stream eventek, stream vezérlés és permission-vezérelt automatizáció. Minden template ugyanazt a Brand Kitet és asset registryt használja.

### 39.8. F7 — Content Studio és többplatformos publikálás
VOD, clip, highlight, Shorts, transcript, thumbnail, platformvariáns, content calendar, edit/export pipeline, queue, jóváhagyás és provider státusz. A publikálás a hivatalos API, account scope, consent és policy korlátai szerint működik.

### 39.9. F8 — Közösség, támogatás, tagság és commerce
Fan account, publikus közösségi funkciók, Discord role sync, támogatás, merch/shop, digitális termékek, tagsági szintek, kupon, checkout, order/payment/fulfillment lifecycle, entitlement és vásárlói támogatás. Fizetési/adózási/fulfillment szolgáltatók külön üzleti és jogi ellenőrzésen mennek át.

### 39.10. F9 — Analitika, kampány és automatizáció
Forrás- és frissességjelölt analitika, stream/content/shop/web teljesítmény, kampányok, szponzoráció, workflow builder, event triggers, retry, dry-run, approval és recovery.

### 39.11. F10 — SANCI AI és multimodális Creator Intelligence
AI Control Center, model/provider registry, weboldal/Admin-asszisztens, élő stream coach, stream/VOD-elemzés, klip- és videógyártás, feliratozás, content strategy, moderációs javaslatok és specialist orchestration. Minden AI-művelet ugyanazt a permission/validation/command/history/approval útvonalat használja, mint a kézi művelet.

### 39.12. F11 — Platformosodás és bővíthető ökoszisztéma
Több workspace/site, csapat és szerepkör, előfizetés/usage, lokalizáció, theme/component/overlay/automation/AI workflow marketplace, külső extension manifest és biztonságos install/update/uninstall/migration/rollback.

### 39.13. Fázisok közötti megőrzési szabály
**2026-10-29 kiadási sorrendi felülírás:** a fenti 39.11 F10 SANCI AI és 39.12 F11 SaaS megnevezések történeti fázisleírások. Az aktuális, kötelező végrehajtási sorrend a 77.3-ban rögzített **AI nélküli teljes Creator Platform → multi-user SaaS → CORE-GA nyilvános kiadás → legutolsó F12-AI fokozatos SANCI AI**. Az AI nem feltétele az alapplatform kiadásának, az AI-funkciók viszont változatlanul teljes jövőbeli scope-ban maradnak. **Az AI-ready terv és a hozzá szükséges AI nélküli alapfejlesztés a kiadás ELŐTT is kötelezően megmarad**: a verziózott Page Model/create-import, domain API/action/event, permission/entitlement, általános fogyasztásmérés, feladatmotor, audit/approval, médiatár, sablon-, brand- és adatkapcsolati szerződések a saját fázisukban valósulnak meg és kapnak teszteket. Szükség esetén dokumentált, inaktív AI-csatlakozási interfész vagy mockolt szerződésteszt is készülhet. Az AI-modellek, AI Core-orchestration és ügynökök tényleges fejlesztése/futtatása csak a CORE-GA után következik; a teljes korábban elfogadott AI-funkciókatalógus változatlanul a terv része.

A későbbi fázisba ütemezés nem törlést jelent. Minden képesség a saját moduljában és stabil funkcióazonosítóval marad a tervben. Egy fázis csak a saját acceptance feltételei után tekinthető késznek. Új funkció nem kerülhet be párhuzamos miniappként, második storage-ként vagy külön jogosultsági rendszerként.

---

## 40. SANCI AI — teljes Creator Intelligence rendszer

A SANCI AI célja nem egy egyszerű chatablak. Egy, a creator teljes munkafolyamatát támogató, több specialista szerepből és multimodális feldolgozási folyamatból álló rendszer: előkészít, figyel, értelmez, visszajelez, tartalmat készít, automatizálási javaslatot ad és mérhető eredményekből tanul. A kézi vezérlés és a felhasználó döntési joga minden esetben megmarad.

### 40.1. AI Control Center
- Modell- és szolgáltató-regiszter, feladattípusonkénti modellválasztás, fallback és verziókövetés.
- Creator által szabályozható jogosultságok, adatforrások, élő megfigyelés, felvételek feldolgozása, tárolási idő, memória, költségkeret és értesítések.
- Feladatlista, feldolgozási állapot, várakozó jóváhagyások, költség/kvóta, hiba és újrapróbálás.
- A creator bármikor szüneteltetheti vagy kikapcsolhatja az AI-t, törölheti a memóriáját, és szabályozhatja, mi használható kontextusként.
- A rendszer feladatonként választhat beszéd-/audio-, video-, képi, nyelvi és strukturált adatelemző modelleket; nem szükséges egyetlen modellt minden munkára használni.

### 40.2. Élő stream társ és felügyelet
- Élő állapot, streamminőség, hang/mikrofon, csend vagy hangkimaradás, scene/source állapot, OBS- és provider-hibák jelzése, amennyiben az adott jel elérhető.
- Chattempó, visszatérő kérdések, hangulatjelzések, közösségi aktivitás és lehetséges moderációs kockázatok összefoglalása.
- Kontextusérzékeny ötletek, kérdések, témaváltási javaslatok, game-event/reakciós pillanatok és emlékeztetők.
- Opcionális AI co-host: előre beállított szerep, hangnem, tiltott témák, válaszkorlátok és látható „AI-javaslat” állapot.
- Stream közben az AI különböztesse meg a tényt, a becslést és a bizonytalanságot; ne állítson diagnózist vagy provider-állapotot nem ellenőrzött jelből.
- Moderációs akciók fokozatosan: először jelzés/javaslat, majd szabályozható automatikus intézkedés csak engedélyezett művelet, küszöbérték, naplózás és visszavonási lehetőség mellett.
- Az élő elemzés csak opt-in módon, a rendelkezésre álló stream-/chat-/OBS-adatok és a szolgáltatói feltételek szerint működik.

### 40.3. Stream utáni intelligencia
- Felvétel/transcript, fejezetek, témák, események, fontos pillanatok és highlight-jelöltek.
- Nézői aktivitás, chat, streamminőség, közönségmegtartás és kilépési pontok összefüggéseinek elemzése, ha a szükséges adat rendelkezésre áll.
- Mi működött / min érdemes változtatni / mi legyen a következő stream kísérlete — indoklással és forrásadatokkal.
- Streamenkénti és hosszabb távú összehasonlítás, célkövetés, preferenciák és felhasználó által kontrollált creator memory.

### 40.4. AI Content Factory
- Automatikus clip/Short/Reel/TikTok/YouTube-videó jelöltek streamből, VOD-ból vagy feltöltött anyagból.
- Szerkesztési folyamat: pillanatválasztás, vágás, 9:16/16:9/1:1 reframing, felirat, beszédátirat, audiojavítás, intro/outro, brand overlay, B-roll vagy egyéb vizuális kiegészítés, ahol jogszerű és támogatott.
- Cím, leírás, hashtag, fejezet, thumbnail brief/variáns, platformonkénti hossz/formátum és publikálási idő javaslata.
- Szerkeszthető timeline és szöveges vezérlés; AI-módosításokhoz diff, undo/restore és kézi finomítás.
- Tartalomnaptár, jóváhagyási queue, ütemezés és közzététel csak a megfelelő provider API, fiókjogosultság és explicit felhasználói szabály szerint.
- Jogvédett zene, személyes adatok, vendégek, chat és más érzékeny anyag esetén ellenőrzés, kizárás vagy jóváhagyás szükséges.

### 40.5. Creator stratégia és növekedés
- Összevont, de forrásonként megkülönböztetett platformanalitika.
- Tartalomötlet-, sorozat-, naptár-, kampány-, szponzorációs és közösségépítési javaslatok.
- A saját célokhoz illeszkedő kísérletek és eredmények követése; ne ígérjen garantált nézettséget vagy növekedést.
- Weboldal, SEO/AEO, link hub, shop/merch, tagság és kampány teljesítményének összekapcsolása a jogosultság és adatminőség figyelembevételével.

### 40.6. AI weboldal- és Admin-asszisztens
- Természetes nyelvű oldal-/szekció-/komponenslétrehozás, layout, theme, design token, responsive, szöveg, SEO és accessibility javaslat.
- Integráció, schedule, content, shop, campaign és automation draftok készítése.
- Minden módosítás a kanonikus API/command pipeline-on keresztül fut; nincs közvetlen DB-, DOM- vagy publikus éles módosítás a validáció megkerülésével.
- Preview/diff → engedélyellenőrzés → jóváhagyás (a kockázatnak megfelelően) → végrehajtás → ellenőrzés → visszaállítható verzió.
- Kockázatos művelethez — publikálás, fizetés, moderáció, külső üzenet, törlés, jogosultságváltoztatás, deploy — külön szabály és szükség esetén explicit megerősítés kell.

#### 40.6.A. Teljes, utólag szabadon szerkeszthető oldalak és webhelyek generálása — AI-011 (2026-10-21; SPEC / OPEN)

**Felhasználói cél:** az alkotó vagy a fejlesztő természetes nyelvű utasításból, meglévő sablonból és feltöltött, használatra jogosult tartalmakból egyetlen oldalt vagy teljes, többoldalas brand-/creator-webhelyet állíthasson össze. Ez a **meglévő AI-011 Website Designer részletes elfogadási szerződése**, nem külön új AI feature ID és nem új weboldalépítő vagy Page Model.

- **Egyetlen szerkeszthető kimenet:** oldalstruktúra, szekciók, elemek, reszponzív breakpointok, színek, betűk, Brand Kit tokenek, ikonok, médiareferenciák, űrlap-/domain-binding konfigurációk és SEO-metaadatok kizárólag a meglévő, verziózott és validált kanonikus Page Model / WEB / EDT / DSN / RES szerződésen át jönnek létre. Nem készül csak képként, screenshotként, egybefüggő HTML-ként vagy külön generált, nem szerkeszthető sablonként tárolt oldal; nincs párhuzamos HTML/CSS/JS- vagy AI-specifikus publikus renderer. A támogatott elemek mindegyike a Visual Editor vásznán, Layers és Inspector felületén szerkeszthető, menthető, visszavonható és újranyitható. Nem támogatott elem esetén világos capability/compatibility hiba, nem néma lapítás.
- **Teljes webhely és feltöltött tartalom:** tetszőleges számú, azonos site-hoz tartozó oldal létrehozása a WEB oldallétrehozási API-val; site-scoped slug/hierarchia, belső hivatkozások és navigáció a kanonikus Navigation ownerrel; kezdőlap, aloldalak, fejléc/lábléc és sablonok a közös designrendszerrel. A felhasználó saját szövege, képei, logója és más támogatott média a meglévő RES/R2 + D1 médiatárba, eredet/licenc/alt adatokkal kerül; a Page Model csak jogosult asset ID-t és konfigurációt hivatkozik. A generátor nem talál ki jogokat, nem másol másik tenant anyagaiból, és nem hoz létre új feltöltő API-t.
- **Belépési pontok és owner:** a SANCI AI > Weboldal-asszisztens természetes nyelvű tervezést/előállítást kezdeményez; a Weboldal > Oldalak ugyanazon draft létrehozási/importálási domain műveleteit kínálja AI nélkül is; a Visual Editor a létrejött oldal natív szerkesztője. A fejlesztői vagy külső automatizált import ugyanazon hitelesített, sémavalidált action/API-n át történik. A kimenet tulajdonosa WEB/EDT, a média RES, a sablon DSN, az AI csak javaslatot és engedélyezett műveleti tervet ad.
- **Biztonságos munkafolyamat:** kérés és hely-/site-választás → források/jogosultságok ellenőrzése → oldal- és tartalomterv → típusos műveletek/asset-függőségi manifest → teljes oldalcsomag validációja → többoldalas draft előnézet és strukturált diff → kifejezett alkalmazás/jóváhagyás → kanonikus mentés/revision → külön, felhasználó által indított Publish. A mentés sohasem publikál; meglévő oldal felülírása, törlés, globális komponensmódosítás vagy publikálás külön, kockázatarányos jóváhagyáshoz kötött. Hálózati/kvóta/provider hiba, hibás asset, slugütközés és félbemaradt többoldalas import esetén nincs részlegesen publikált állapot; idempotens újrapróbálás, kompenzáció vagy visszaállítás.
- **Minőség és költség:** desktop/tablet/mobil nézetek, magyar és engedélyezett további locale-ok, olvashatóság, billentyűzetes és képernyőolvasós navigáció, WCAG-célok, SEO és Open Graph ellenőrzése. AI futási állapot, becsült és tényleges providerköltség, használati korlát, napló, visszavonás és emberi finomítás; AI nélkül a kézi oldal- és sablonkészítés változatlanul működik.
- **Elfogadási teszt (OPEN):** AI-val és ugyanazon API-n keresztüli programozott importtal létrehozott, több aloldalas és feltöltött képeket is tartalmazó teljes tesztwebhely minden eleme kijelölhető/módosítható az Editorban; Save + újratöltés + Undo/Redo + revision restore megőrzi a strukturált tartalmat; Save után a publikus változat változatlan; csak külön Publish után frissül; canvas/preview/publikus renderer vizuálisan és szemantikusan konzisztens 390/768/1366 px-en. Negatív teszt: tiltott asset, idegen site, érvénytelen schema, külső injektált HTML/JS, ütköző slug, hiányos média és összeomlott AI-/importfutás nem szivárogtat adatot és nem ír át éles oldalt.
- **Függőségi sorrend:** a jelenlegi 77.44 Visual Editor, WEB oldalak/navigáció, 49.4 Médiatár, DSN sablon/Brand Kit és a **76.06.A AI-tól független, validált Page Model create/import action** stabil működése, **valamint a 77.3 szerinti teljes AI nélküli CORE-GA nyilvános kiadás** után, az F12-AI keretében az AI-011 megvalósítási blokkban; az aktív Editor kurzort és az első platformkiadás scope-ját nem változtatja meg. **Státusz: követelmény rögzítve, implementáció és E2E kézi elfogadás nincs igazolva.**

### 40.7. Specialisták és közös orchestration
A specialisták megosztott kontextus- és action pipeline-t használnak, de külön feladatuk van:
- **Live Coach:** élő stream visszajelzés és technikai figyelés.
- **Moderator Assistant:** chat összegzés, szabályjavaslatok, spam/abuse jelzések és engedélyezett moderáció.
- **Clip & Video Producer:** highlightok, vágás, felirat, formátumok és export.
- **Content Strategist:** ötlet, naptár, platformvariáns és teljesítmény-visszacsatolás.
- **Website/Brand Designer:** Visual Editor, design system, SEO, accessibility és brand consistency.
- **Community & Business Assistant:** Discord, kampányok, shop, membership, támogatás és szponzoráció.
- **Automation Builder:** eseményvezérelt munkafolyamatok, dry-run, jóváhagyás és helyreállítás.
- **Analytics Analyst:** összevont, de forrás- és frissességjelölt elemzés.

### 40.8. Biztonság, minőség és technikai realitás
- AI-adatkezelés opt-in és minimális adatgyűjtés; retention/export/delete és érzékeny adatok redakciója.
- Provider scope, copyright, consent, rate limit, model/API-költség, queue, retry, timeout, idempotency és background-job monitoring.
- Prompt injection és nem megbízható tartalom kezelése; a stream chat vagy felirat nem utasíthatja felül a rendszer jogosultsági szabályait.
- Minden automatikus műveletnek legyen naplója, eredménye, hibakezelése és ahol lehetséges rollbackje.
- A rendszer a legjobb elérhető modelleket/adapterszolgáltatásokat használhatja; saját alapmodell tanítása nem feltétele a teljes AI-terméknek. A saját értéket a creator-context, a workflow, a biztonságos action layer, a multimodális feldolgozás és a visszacsatolási rendszer adja.
- Az AI nem találhat ki hiányzó analitikát, nem állíthat biztos okot bizonytalan jelből, és nem publikálhat automatikusan a felhasználó beállításainak megkerülésével.

### 40.9. AI megvalósítási sorrend
**A felsorolt lépések kizárólag a 77.3 CORE-GA, vagyis a teljes AI-tól független Creator Platform nyilvános kiadása UTÁN kezdődnek (F12-AI).** Minden AI-modul külön, opcionális, fokozatos kiadásként és a már meglévő creator-felhasználók megzavarása nélkül érkezik. A jelenlegi 0 Ft-os keret alatt AI-inferencia/szolgáltatás nem aktiválható jóváhagyás nélkül. A hibrid szolgáltatófüggetlen architektúra és a kombinálható AI-előfizetés/modul/kredit modell előzetes tervezési irány; az ingyenes AI-próbakeret, a konkrét árak és kreditszabályok még későbbi döntések. **AI-ready kivitelezés a kiadás előtt:** nem csupán megengedett, hanem a kapcsolódó alapmodulok teljesítésének része a későbbi AI-t kiszolgáló, AI nélkül is használható Page Model/API/action, jogosultság/entitlement, workflow/approval, audit, domain event, adat-/médiahozzáférés, használatmérés és tesztelhető bővítési pont kialakítása. A rendszerben lehet inaktív interfész vagy teszt-mock, de ne legyen bekapcsolt modellhívás, AI-ügynök-orchestration, fizetős AI vagy késznek jelölt AI-modul az első kiadás előtt. A 40.1–40.8 alatt szereplő összes SANCI AI funkció és a hibrid szolgáltatófüggetlen, opcionális AI-csomag/modul/kredit jövőkép változatlanul megmarad.

1. AI Control Center, provider abstraction, permission/action pipeline és költség-/adatkezelés.
2. AI weboldal-/Admin-asszisztens diff/preview/jóváhagyás mellett.
3. VOD/stream utóelemzés, transcript, fejezetek és highlight-jelöltek.
4. Clip/Short videógyártás, felirat, reframing, brand template és szerkesztői finomítás.
5. Élő streamdiagnosztika és Live Coach, valós idejű adatút/OBS-integrációval.
6. Moderációs asszisztens és szabályozott automatizáció.
7. Creator memory, stratégiai analitika és mérhető, személyre szabott visszajelzés.
8. Többspecialistás orchestration, fejlettebb multimodális munkafolyamatok és marketplace-bővíthetőség.

A későbbi fázis nem jelenti a funkció kihagyását; a biztonságos és megbízható alapokra épülő megvalósítás sorrendjét jelöli.

---

## 41. Aktuális termékállapot és következő lépések

### 41.1. Meglévő, megőrzendő technikai alapok
- Cloudflare Worker + TypeScript runtime, D1 strukturált adatokhoz és R2 bináris objektumokhoz.
- Kanonikus Visual Editor v2 és Page Model; egyetlen draft/save/publish architektúra.
- Site ownership és a kapcsolódó adatbázis-integritási szerződések.
- Schedule domain és `schedule_items` kanonikus forrás.
- Twitch OAuth és site-hoz kötött integrációs alap.
- A már létező domain-, Editor- és integrációs tesztek megőrzése.

Ezek a meglévő alapok nem jelentik azt, hogy minden kapcsolódó felhasználói folyamat teljesen kész. A valós státuszt a kód, tesztek, runtime és felhasználói elfogadás együtt határozza meg.

### 41.2. Következő megvalósítási sorrend

**Fontos státuszkülönbség:** az alábbi F0–F11 lista a kanonikus végrehajtási sorrend, nem az aktuális munkasor. Az egyetlen aktív kurzor a 0.5. fejezet és a dokumentum eleji állapot; a felülvizsgálatkor `77.44 / WEB-011` → `77.44.7.D`. A 63. fejezet teljességi kapuja `IN PROGRESS / NOT PASS` marad, és új scope aktiválását/tervlezárás kimondását szabályozza; nem hoz létre második munkasort és nem blokkolja a már kijelölt, scope-olt pontot.

1. **F0 — Core megbízhatóság:** Admin → Visual Editor → mentés/újratöltés → preview → publish → publikus oldal; a meglévő runtime- és acceptance-hibák tényleges lezárása.
2. **F1 — Alaprendszer és modulhatárok:** közös Admin shell, navigáció, routing, permission model, egységes loading/empty/error/stale state, szerveroldali domain-szerződések és közös API/command útvonal.
3. **F2 — Brand, design system, Resource Registry és sablonok:** brand kit, tokenek, reusable komponensek, page/section/component/site template, assetek, verziózás, preview és rollback.
4. **F3 — Publikus site builder és CMS:** oldalak, navigáció, dinamikus adatblokkok, SEO, accessibility, publikálás, domainbeállítás és mobilos végponttól végpontig elfogadás.
5. **F4 — Creator-fiók és onboarding alapjai:** a jelenlegi admin-auth megőrzése mellett külön megtervezett creator registration, workspace/site létrehozás, onboarding, szerepkörök és account recovery; csak a tenant-scope és biztonsági modell jóváhagyása után élesítve.
6. **F5 — Integrációs központ:** Twitch meglévő alapjának stabilizálása, majd YouTube, TikTok, Discord, Kick és további adapterek; providerenként külön képességmátrix, scope és éles engedély.
7. **F6 — Stream Studio és OBS:** overlay/alert/widget template-ek, OBS pairing, browser source, stream események, scene/source vezérlés és engedélyezett automatizációk.
8. **F7 — Content Studio:** VOD, klipek, highlightok, Shorts, metaadatok, többplatformos naptár, media processing, queue és publikálás provider-korlátokkal.
9. **F8 — Közösség és bevétel:** fan account/membership, támogatás, merch/shop, digitális termék, kupon, rendelés, fulfillment és jogosultságalapú közösségi funkciók.
10. **F9 — Analitika, kampány és automatizáció:** forrásmegjelölt metrikák, szponzoráció, kampányok, workflow builder, események, retry és dry-run.
11. **F10 — SANCI AI:** a 40. fejezet szerinti AI Control Center, admin/brand-asszisztens, VOD/clip factory, live coach és biztonságos specialist orchestration.
12. **F11 — Platformosodás:** csapatok, több site, billing/usage, localization, theme/component/overlay marketplace, külső extension API és tenant-onboarding.

A fázisok között kötelező függőségek vannak; a számok nem ígérnek határidőt. A teljes végső funkcióscope minden fázisban megmarad. Egy későbbi modul nem épülhet úgy, hogy saját, párhuzamos storage-t, jogosultsági rendszert vagy duplikált üzleti logikát hoz létre.

### 41.3. Mi számít késznek?
Egy funkció csak akkor kész, ha a megadott felhasználói cél a valós alkalmazásban végigvihető; az adatok helyesek és konzisztensen jelennek meg minden érintett felületen; a jogosultságok és hibás állapotok kezeltek; a releváns tesztek és szükséges valós böngészős/éles ellenőrzések sikeresek. A dokumentáció frissítése a megvalósítást követi, nem helyettesíti azt.

**Ez a fejezet az aktuális termékfejlesztés irányát rögzíti; a teljes Creator Platform célja és későbbi képességei változatlanul a terv részei.**

---

## 42. Brand Kit és vizuális identitásrendszer

A platform nem pusztán weboldal-sablonokat ad: a creator márkája minden kapcsolódó felület közös, verziózott rendszeréből épül fel.

### 42.1. Kanonikus Brand Kit
- Brand profil: név, leírás, hangnem, nyelvek, célközönség, közösségi linkek, kapcsolat és press/business információ.
- Logo family: primary, compact, monochrome, icon/mark, light/dark változat, clear-space és minimális méret.
- Színpaletták és szemantikus design tokenek: primary/secondary/accent, background/surface, text, border, success/warning/error, contrast metadata.
- Typography system: display, headings, body, caption, UI, font fallback, licenc és betöltési stratégia.
- Spacing, grid, container, breakpoint, radius, shadow, border, z-index, motion és accessibility tokenek.
- Brand assetek: avatar, banner, offline image, thumbnail, emote/badge, panel, favicon, social preview, watermark csak az adott platform szabályai szerint.
- Brand voice: megengedett hangnemek, preferált kifejezések, névírás, tiltott állítások és nyelvi stílus.
- Brand kit verziózás, változásnapló, preview, dependency map és rollback.

### 42.2. Egyszeri változtatás, közös hatás
A brand-adat nem másolható minden modul saját beállításaiba. A publikus weboldal, Visual Editor, Stream Studio, overlayek, Content Studio, thumbnail presetek, AI-generált szövegek és shop ugyanazokat a Brand Kit referenciákat használják. Modul-specifikus eltérés csak explicit override lehet, látható scope-pal és reset/restore művelettel.

A központi brand-változás előtt a rendszer megmutatja az érintett oldalakat, sablonokat, komponenseket és generálási preseteket. A változtatás nem írja át észrevétlenül a már publikált tartalmakat vagy a felhasználó által jóváhagyott kész videókat.

## 43. Sablonok, témák és újrahasznosítható blokkok

### 43.1. Sablonrétegek
- **Starter/site template:** teljes kezdő weboldal és kezdeti konfiguráció.
- **Page template:** Home, About, Live, Schedule, Games, Videos, Clips, Community, Support, Shop, Membership, Contact, Press Kit, Legal és egyedi landing.
- **Section template:** hero, live banner, next stream, schedule, featured video, social grid, community CTA, merch spotlight, membership CTA, sponsor strip, FAQ, footer.
- **Component template:** gombok, kártyák, stream állapot, játékprofil, videólista, termékkártya, CTA és adatállapotok.
- **Design/theme preset:** színek, tipográfia, spacing, shape, motion, háttér és vizuális stílus.
- **Stream overlay template:** gameplay, Just Chatting, starting soon, BRB, ending, vertical stream, alertbox, goals, chat, lower-third, webcam frame.
- **Content template:** thumbnail, Shorts/Reels/TikTok frame, caption style, title/description, intro/outro és export preset.
- **Automation template:** stream-start, stream-end, új videó, új tagság, merch order és hibaértesítés.
- **AI workflow template:** VOD analysis, clip selection, subtitles, weekly review, stream prep és brand-aware copy.

### 43.2. Sablon-életciklus
Minden sablonnak van stabil azonosítója, típusa, verziója, schema-verziója, preview, kompatibilitási feltétele, asset-/token-függősége, jogosultsága, szerzője/forrása és státusza. Műveletek: create, duplicate, preview, apply, save as, update, deprecate, archive, export/import és rollback.

Sablon alkalmazása alapértelmezetten független példányt hoz létre; csak az explicit reusable/linked component marad közösen hivatkozott. Frissítés előtt diff és impact preview szükséges. Schema-migráció nem változtathat meg csendben meglévő oldalakat. A marketplace későbbi fázis, de a belső sablonrendszert már eleve verziózhatóra kell tervezni.

### 43.3. Bővíthető komponenskönyvtár
A komponens egységes szerződése tartalmazza a type ID-t, schema-t, defaultokat, property registryt, editor renderer-t, public renderer-t, validációt, accessibility követelményeket, adatbindingokat, permissionöket, teszteket és migrációt. Új komponens hozzáadása nem igényelhet minden modulban külön, kézzel írt eltérő implementációt.

## 44. Regisztráció, creator workspace és közösségi felhasználók

A jelenlegi, meglévő admin-hitelesítés nem alakítható át észrevétlenül nyílt regisztrációvá. A regisztráció külön, biztonságosan megtervezett termékfunkció.

### 44.1. Creator regisztráció és első beállítás
- Email-/jelszó vagy jóváhagyott identity provider, email-ellenőrzés, biztonságos bejelentkezés és kijelentkezés.
- Elfelejtett jelszó, session kezelés, fiókzárás, fiók-helyreállítás és szükséges biztonsági értesítések.
- Creator workspace létrehozása, site/brand alapadatok, időzóna, locale, kezdeti template választás, domain és első publikálási útmutató.
- Lépésenkénti onboarding checklist, kihagyható és később folytatható lépésekkel.
- Integrációk csatlakoztatása külön, opcionális lépésként; a platform alapfunkciói nem feltételezhetnek minden szolgáltatóhoz adott engedélyt.
- Seed/demo tartalom egyértelműen jelölt, teljesen eltávolítható és soha nem keverhető össze valódi adatokkal.

### 44.2. Szerepkörök és workspace
- Tulajdonos, admin, editor/designer, content manager, moderator, analyst, shop manager és read-only szerepkörök a termékfázisnak megfelelően.
- Least-privilege, domain/action-szintű permissionök, server-side enforcement és workspace/site scope.
- Meghívás, elfogadás, visszavonás, szerepkörváltás, kiléptetés és tulajdonosváltás naplózott műveletekkel.
- Egy creator több workspace/site-ot is kezelhessen, ha a több-site fázis elkészült; az adat, token, media és domain izoláció kötelező.
- A publikus weboldal látogatói, regisztrált fanok, fizető tagok és creator-admin felhasználók eltérő identitás- és jogosultsági réteget alkotnak.

### 44.3. Fan account és tagság
- Opcionális regisztráció a creator publikus oldalán; a nyilvános tartalom megtekintéséhez ne legyen automatikusan kötelező account.
- Profil, preferenciák, értesítések, kedvencek/követés, komment/poll/event interakciók a megfelelő modulokban.
- Ingyenes és fizetős tagsági szintek, entitlement, lejárat, lemondás, számlázási állapot és hozzáférés-visszavonás.
- A fizetési adatokat és kártyaadatokat jóváhagyott fizetési szolgáltató kezeli; saját rendszer csak a szükséges provider reference és állapot tárolását végzi.
- Adatletöltés/törlés, hozzájárulások, adatmegőrzés és értesítési beállítások.
- Creator által konfigurálható, hogy mely nyilvános interakciók igényelnek regisztrációt, tagságot vagy moderátori jóváhagyást.

## 45. Közös adat-, erőforrás- és eseményarchitektúra

### 45.1. Kanonikus domain és közös storage
A „közös storage” nem egyetlen óriási, strukturálatlan JSON és nem egy közös tábla mindenhez. Közös platform-infrastruktúrát jelent, külön tulajdonolt, típusos domain-adatokkal.

- D1: strukturált rekordok, kapcsolatok, állapotok, jogosultságok, konfigurációk és indexelt metaadatok.
- R2: médiafájlok, generált videók, thumbnail-ek, exportok és nagy objektumok.
- Resource Registry: egységes asset ID, ownership, site/workspace scope, metadata, storage key, checksum, lifecycle és használati hivatkozások.
- Page Model: elrendezés, tartalomkonfiguráció és kanonikus domain rekordokra mutató referenciák; nem tárolhat másolatot a schedule, termék, rendelés, integration vagy membership rekordról.
- Domain-owned storage: Schedule, Content, Product/Order, Membership, Integration, Analytics, Automation és AI job külön szerződés szerint, közös auth/validation/observability infrastruktúrával.
- Secret/token storage: külön védett szerveroldali szerződés, soha nem public Page Modelben, resource metadata-ban vagy kliensoldali konfigurációban.
- Search index, cache és analytics projection újraépíthető származtatott adat; nem válhat a kanonikus adatforrás helyettesítőjévé.

### 45.2. Közös esemény- és szinkronmodell
- Domain event envelope: event ID, tenant/site scope, event type/version, occurred-at, actor/source, correlation ID és idempotency key.
- Retry/backoff, deduplication, dead-letter/failed state, reprocess, sync watermark és last-success jelzés.
- Külső webhook aláírásellenőrzés, replay protection és provider event ID deduplikáció.
- A kapcsolódó modulok eseményre vagy kanonikus API-ra támaszkodnak; nem írnak egymás tábláiba közvetlenül.
- A cache és search index invalidálása explicit; sikertelen feldolgozás látható és újrapróbálható.
- A felhasználói művelet státusza megkülönbözteti a kérés elfogadását a külső szolgáltató által visszaigazolt eredménytől.

### 45.3. Bővíthetőségi szerződések
Új funkció a megfelelő registryn keresztül illeszkedik be: domain/API, admin navigation, permission, event, resource type, template/component, editor property, provider adapter, automation action vagy AI tool. Egy extension nem kap automatikusan korlátlan DB-, hálózati vagy fájlrendszer-hozzáférést. Az extension manifest deklarálja a szükséges capabilityket, schema-verziót, scope-okat, migrációt, költséget, UI-entrypointot és eltávolítási/rollback viselkedést.

## 46. Admin információs architektúra és felhasználói élmény

### 46.1. Navigációs hierarchia és főmodulok forrása

A kanonikus modulneveket és domainhatárokat a **49.1–49.22**, az egyetlen felhasználói navigációt és Admin-design elrendezését kizárólag a **49.UX** határozza meg. Ez az alfejezet nem tart fenn második, párhuzamos menülistát vagy dizájnt. Minden hitelesített Admin oldalról és aloldalról közvetlen, állandó Főoldal navigáció kötelező a 49.UX.4 szerint.

- A 49. fejezet 22 funkcionális domainje a 49.UX 11 felhasználói csoportjába rendeződik; gyakori feladatok előre, ritkább kész funkciók kereshető/összecsukható almenübe; későbbi vagy nem elérhető funkciók nem aktív menüelemek.
- A modul megjelenítése szerepkör, server-side permission, használati gyakoriság és kezdő/haladó mód szerint változhat; a UI nem helyettesíti az authorizationt.
- A modulok saját kanonikus domain parancsát/API-ját használják. A Dashboard, Editor, kereső, értesítés vagy AI csak belépési pont, nem második üzleti logika.
- A Weboldal/Visual Editor, Brand Kit, Média/Asset Registry, Integrációk, Live/Stream, OBS, Content Studio, Community, Store, Support/Membership, Sponsorship/Campaign, Analytics, Automation, AI, Search/Help, Settings, Developer API, Extensions/Marketplace és Team/SaaS határait a 49. fejezet és az 5. fejezet domain-térképe együtt rögzíti.
- Mobilon csoportosított, összecsukható navigáció, egyértelmű aktív hely, breadcrumbs és kereshető almenük szükségesek; egyetlen modul sem lehet „minden egyéb” gyűjtőhely.

### 46.2. Több helyen látható művelet, egyetlen üzleti logika
Ugyanaz a művelet megjelenhet Dashboardon, Editorban, tartalomkártyán vagy AI-javaslatként, de minden entrypoint ugyanazt a domain command/API-t hívja. A közös action meghatározza a jogosultságot, validációt, státuszátmenetet, idempotenciát, naplózást és hibakezelést. Az entrypoint csak a kontextust és a felhasználói felületet adja.

### 46.3. Könnyű kezelhetőség
- Kezdő és haladó útvonal; alapértelmezett értékek és fokozatosan felfedett haladó beállítások.
- Kereshető menü/command palette, globális keresés, breadcrumbs és következetes elnevezések.
- Kontextusfüggő súgó, minták, preview, undo, visszaállítás és megerősítés kockázatos műveleteknél.
- Egyértelmű empty state „mit tegyek most?” útmutatóval; nincs üres, magyarázat nélküli modul.
- Billentyűzet, screen reader, touch/tablet, reszponzív layout és lokalizáció.
- A Dashboard összefoglalhat, de a domain funkciót mindig a saját modul kezeli.

## 47. Meglévő kód és nyílt forrású komponensek újrahasználata

A gyors fejlesztés elsődleges módja a már működő saját kód, bevált szerződések és megfelelően licencelt, karbantartott nyílt forrású csomagok újrahasználata. Nem írunk újra olyat, ami a projektben már megbízhatóan működik, és nem építünk be csomagot csak azért, mert népszerű.

### 47.1. Kötelező reuse döntés minden új funkciónál
1. Először ellenőrizni kell a meglévő route-okat, domain helper-eket, DB migrationöket, UI-komponenseket, editor commandokat, teszteket és adaptereket.
2. A meglévő implementációt bővítsük, ha a felelőssége helyes és a szerződése tesztelhető.
3. Nyílt forrású csomag csak akkor kerül be, ha érdemi előnyt ad, kompatibilis a Cloudflare Workers/TypeScript környezettel, aktívan karbantartott, megfelelő licencű, méretben és függőségekben elfogadható, és van rá tesztelhető adapter.
4. Új dependency előtt rövid döntés: saját kód / meglévő csomag / új csomag / külső szolgáltatás, indoklás, licenc, biztonság, runtime kompatibilitás, lockfile és frissítési felelősség.
5. Nem másolunk be teljes másik terméket vagy nagy UI-rendszert pusztán a fejlesztés gyorsítása miatt; csak a szükséges, licencelt, elszigetelt és karbantartható részeket használjuk.
6. Külső mintakódot a saját auth, tenant-scope, domain validation, logging és tesztek megkerülése nélkül integrálunk.

### 47.2. Első technikai realitás
A jelenlegi `package.json` minimális függőségi felületet mutat, és a frontend jelentős része natív HTML/CSS/JavaScript; ezért nem feltételezünk automatikusan már telepített nagy frontend frameworköt vagy UI libraryt. A valós kódbázis és bundle-korlátok vizsgálata után modulonként döntünk arról, hogy a meglévő mintát bővítjük vagy célzott könyvtárat vezetünk be. A már működő Worker, D1, R2, Editor command/history és tesztstruktúra megőrzendő.

### 47.3. Benchmark-tanulságok
- StreamElements: vizuális overlay builder, alerts, chatbot/moderáció, custom widget és stream event alapú működés — hivatalos dokumentáció: https://docs.streamelements.com/overlays és https://docs.streamelements.com/chatbot/modules.
- Fourthwall: brandelt shop, merch, tagság, digitális termék, kupon és külső platform-integrációk — https://fourthwall.com/features és https://fourthwall.com/memberships.
- OBS Studio: az OBS WebSocket a 28-as verziótól beépített; távoli vezérlésnél jelszavas védelem kötelező — https://obsproject.com/kb/remote-control-guide.
- TikTok Content Posting API: app approval, scope, creator consent, content preview, posting status és korlátozások szükségesek; nem tekinthető univerzális automatikus publikálási API-nak — https://developers.tiktok.com/docs/en/content-posting-api-get-started és https://developers.tiktok.com/docs/en/content-sharing-guidelines.
- Discord: OAuth scope és bot permission külön kezelendő; botot nem szabad felhasználói önműködő fiókkal helyettesíteni — https://discord.com/developers/docs/topics/oauth2.

Ezekből a termékekből képességmintát és bevált UX-t tanulunk, nem teljes rendszert másolunk. A SANCI9517 saját előnye a közös Brand Kit, a canonical domain/storage, az Editor, a provider-adapterek, a Stream Studio, a shop/community és a SANCI AI összekapcsolása.

## 48. Fejlesztési pontok kiválasztásának szabálya

A következő munka mindig a repository tényleges állapotából indul:
1. Megnézzük az érintett route-ot, domain-szerződést, adatmodellt, UI-t, migrationt és tesztet.
2. Megállapítjuk, mi működik már és mit lehet közvetlenül újrahasználni.
3. Egyetlen, kicsi, felhasználói eredményt célzó fejlesztési pontot választunk.
4. Megírjuk a változtatást és a szükséges teszteket; nem csak dokumentációt frissítünk.
5. Lefuttatjuk a valós repositoryban elérhető releváns teszteket, typechecket és szükséges runtime/acceptance ellenőrzést.
6. Rögzítjük a tényleges eredményt, a még nyitott hibát és a következő függő fejlesztési pontot.
7. Nem állítunk PASS-t vagy készültséget futtatás/ellenőrzés nélkül.

A terv célja az, hogy a fejlesztés végre lépésenként, egyetlen irányadó sorrend szerint haladjon, miközben a teljes bővíthető Creator Platform célja megmarad.

---

## 49. Teljes Creator Center menütérkép — felhasználói funkciók szerint

**Ez a terv egyetlen kanonikus felhasználói főmodul-/navigációs térképe.** **2026-12-09:** a 22 domain 11 felhasználói megjelenítési csoportja és a teljes admin dizájn kötelező részletei a [49.UX](#49ux--teljes-admin-ux-és-dizájn-megújítása--jóváhagyott-tulajdonosi-irány-2026-12-09) szakaszban; domain ownership és Visual Editor változatlan. A modulok és almodulok helyét itt kell meghatározni; a 3. fejezet domain-katalógusa, a 24. fejezet ID-jegyzéke és az 54. fejezet lefedettségi ellenőrzőlistája ezt nem írhatja felül. A menü csoportosítható, kereshető és szerepkör szerint szűrhető; a ritkán használt funkciók nem zsúfolják tele az alapnézetet. A menüpontok ugyanazokat a kanonikus domain szolgáltatásokat használják, nem külön miniappok.

### 49.1. Kezdőlap és napi áttekintés
**Tulajdonosi határ:** Az Admin kezdőlap csak összesített, jogosultságszűrt nézet és gyorsműveleti belépési pont; nem hoz létre saját adás-, tartalom-, értesítés-, bevétel- vagy feladatrekordokat. Minden kártya a kanonikus forrásmodulhoz vezet.
- **Áttekintés:** élő állapot, következő adás, feladatok, publikálási queue, figyelmeztetések, bevételi és közösségi összefoglaló.
- **Gyors műveletek:** stream indítás előtti ellenőrzőlista, új tartalom, új oldal, új kampány, overlay teszt.
- **Teendők:** sikertelen szinkronok, lejárt kapcsolatok, jóváhagyásra váró AI-módosítások, sikertelen publikálások.
- **Személyre szabás:** átrendezhető dashboard-kártyák, szerepkör szerinti nézetek, widget-beállítások.

### 49.2. Weboldal
**Tulajdonosi határ:** ez a modul a weboldal oldalstruktúráját, tartalmi modelljét, szerkesztését, SEO-ját és publikálását kezeli. Nem a teljes Creator Center funkcióinak gyűjtőhelye.
- **Oldalak:** létrehozás, másolás, archiválás, útvonal/slug, státusz, verzió, hozzáférés, átirányítás.
- **Navigáció:** menük, almenük, mobil menü, footer, breadcrumbs, külső és belső hivatkozások.
- **Visual Editor:** vászon, rétegek, komponensek, inspector, responsive preview, undo/redo, billentyűparancsok, keresés. Az Editor az oldal szerkezetét és a blokkok megjelenítési konfigurációját szerkeszti; nem veszi át a kapcsolatok, adásrend, média, bevétel vagy analitika üzleti kezelését.
- **Tartalom/CMS:** kollekciók, mezők, referenciák, szűrők, keresés, rendezés, ütemezett publikálás, draft/preview.
- **SEO és megosztás:** meta cím/leírás, canonical URL, sitemap, robots, Open Graph, social preview, strukturált adatok, redirectek.
- **Lokalizáció:** nyelvek, fordítási státusz, locale-öröklés és felülírás, lokalizált slug/meta/kép/alt text, RTL, nyelvváltó.
- **Űrlapok és interakciók:** kapcsolat, feliratkozás, leadek, spamvédelem, siker/hiba állapotok, hozzájárulás.
  - **49.2.Forms — űrlap-életciklus (P03.1/P03.2/P03.5; 54.2.14):** külön kezelhető űrlapok, verziózott mezőséma és validáció, consent-szöveg/verzió, szerveroldali spam/rate-limit, beküldés státusz, admin inbox/keresés, retention és törlés. A WEB az űrlap publikus útvonalát és oldalhoz kötését birtokolja; a FORMS domain az egyetlen beküldési/hozzájárulási tároló és életciklus gazdája. Public űrlapblokk és Editor form-binding ugyanazt a Forms submission service-t használja; a Visual Editor nem kezel önálló beküldés-adatbázist. A kliens által küldött UUIDv4 `Idempotency-Key` opcionális és az immutable beküldési azonosító; ugyanazon site/form/verzió/page/revision/normalizált payload/consent pontos újrapróbálása az eredeti sikert adja vissza rate-limit fogyasztás nélkül. Kulcsot más tartalomhoz, űrlaphoz, page revisionhöz vagy site-hoz újrahasználni általános 409 (`IDEMPOTENCY_KEY_REUSED`); a konfliktus nem fedi fel az eredeti beküldést, nem ír új sort és nem növeli a rate-limitet. A kulcs nem jogosultság és nem bearer token; a böngésző csak változatlan payload-fingerprint mellett tartja meg. Owner: WEB public route/page-binding + FORMS submission domain (közös, deduplikált tároló); NTF csak explicit, külön konfigurált downstream fogyasztó. Negatív acceptance: consent nélküli vagy idegen site-ból olvasott/újraírt beküldés tiltott; az idempotencia-ütközés nem szivárogtat adatot.
    - **Admin inbox státuszszűrő acceptance (WEB-020, meglévő Forms-scope):** indoklás: státusztárolás és inbox-keresés már létezik, de a New/Reviewed/Archived állapot külön kiválasztása hiányzik. Függőség: meglévő `form_submissions.status`, D1-sémamódosítás nélkül. Pozitív: a státusz és szövegkeresés együtt szűr, a lapozás a kiválasztott állapoton belül marad és szűrőváltáskor az első oldalra áll vissza; az Admin CSV pontosan ugyanazt a státusz/keresés szűrőt használja. Negatív: ismeretlen állapot HTTP 400; lejárt vagy idegen site/űrlap adata nem jelenik meg; nem Admin CSV-export nem engedélyezett; a szűrő nem indít Form/Page Save vagy Publish műveletet.
- **Publikálás:** preview, staging, diff, jóváhagyás, publish/unpublish, verzió és rollback, domain és DNS állapot.
  - **49.2.Published snapshot safety (HIGH; 63.50.46):** a public URL/slug/meta és content snapshot csak explicit, validált publish művelettel válhat láthatóvá; admin metadata PATCH és draft rollback nem változtathatja meg a published revisiont vagy public URL-t. Published/draft slug külön állapot és redirect/404/SEO migrációs terv szükséges. WEB-002/004/006/007/013, EDT-027/033, SEO-001/004; kódjavítás és teszt bizonyítás előtt NOT FIXED.
- **Külön modulokból elérhető közös képességek:** Brand Kit, témák, design tokenek, ikonok, sablonok, blokkkönyvtár és presetek → **49.3. Márka és designrendszer**; feltöltés, asset-regiszter, média-metaadatok és használati helyek → **49.4. Média- és erőforráskönyvtár**. Az Editor ezek kiválasztására/használatára adhat felületet, de a kanonikus kezelésük nem ide tartozik.

### 49.3. Márka és designrendszer
**Tulajdonosi határ:** a Brand Kit, vizuális identitás, design tokenek, témák, újrahasznosítható sablonok, presetek és komponensváltozatok központi szerződésének gazdája. A fájlok bináris tárolása és asset-életciklusa a 49.4 modulé; a 49.3 az asset ID-kat és a brandhasználat szabályait kezeli. A Visual Editor a közös elemeket alkalmazza, nem tart fenn külön Brand Kitet.
- **Témák és variánsok:** light/dark, platform- és kampányvariáns, publikált verzió, kompatibilitás, előnézet és visszaállítás.
- **Komponens- és mintakönyvtár:** globálisan szinkronizált komponens, globális sablonrész és önállóan testreszabható minta külön kezelése; hatókör és függőségek megjelenítése.
- **Ikonok és presetek:** egységes ikonregiszter, stílusváltozatok, hozzáférhetőség, keresés és komponensszintű presetek.
- **Brand Kit:** logóváltozatok, színek, betűk, ikonok, grafikai elemek, hangnem, írásmód, tiltott/előnyben részesített megoldások.
- **Brand assetek:** stream overlay, thumbnail, intro/outro, social post, merch design, watermark, email sablon.
- **Közös design tokenek:** globális és komponensszintű értékek, theme-variánsok, kontrasztellenőrzés, sötét/világos mód.
- **Brand consistency:** automatikus ellenőrzés és javítási javaslat weboldalon, videón, képen, poszton és overlayen.
- **Export:** SVG/PNG/WebP és más támogatott formátumok, szín-/méretváltozatok, licenc- és eredetadatok.

### 49.4. Média- és erőforráskönyvtár
**Tulajdonosi határ:** ez a modul a fájlok, médiatartalmak, ikonok, fontok, asset-metaadatok, feldolgozási állapotok, használati hivatkozások és törlési/archiválási életciklus kanonikus gazdája. A bináris tartalom R2-ben, a kereshető metaadat és asset ID D1-ben marad; más modulok az asset registryt hivatkozzák, nem saját médiatárat építenek.

**2026-10-22 — 49.4 / RES + WEB-011 77.44.7.D lejátszható asset-kiterjesztés (helyi PASS, PR előtt):** A meglévő közös registry, `/api/admin/media`, `/media/{id}` és Picker bővült, nem jött létre második tároló vagy adatmodell. A feltöltés szerveroldalon a PNG/JPEG/GIF/WebP mellett MP3 (`ID3` vagy frame sync), OGG, WAV és WebM bináris jelét ellenőrzi, továbbra is fájlonként legfeljebb 4 MiB és site-onként 5 GB alkalmazásszintű célkvótával. Az admin Médiatár típushelyes előnézeti jelzést, egységes leírásmezőt és hang-/videóbarát szövegezést kapott. A legacy `video` és `audio` Inspector a meglévő Pickerből típusra szűrve választ; kézi URL beírásakor a korábbi asset ID törlődik, így nem írja felül rejtetten a megadott forrást. Vásznon az admin privát, publikált oldalon a publikus útvonal jelenik meg. A publikus kiadás csak gyökérből elérhető, látható, publikált `editorContentVersion:1` video/audio elemben, az asset MIME-jével egyezően engedett; például a WebM videó nem tehető hozzáférhetővé audio node-on keresztül. A szerveroldali Publish tulajdonosi és allowlistelt MIME-ellenőrzése a képekhez hasonlóan a lejátszható fájlokra is kiterjed. Save ≠ Publish, D1/R2-adat, séma, secret és szerepkör változatlan. **Bizonyíték:** TypeScript PASS; Média API **18/18** (bináris típus/mismatch, site-scope, publikus típusillesztés); Editor unit **119/119**; teljes valós Chromium Editor/Admin desktop+mobil **39/39**; diff-ellenőrzés PASS. GitHub CI, Cloudflare build, bejelentkezett Production R2 és kézi PC/telefon acceptance **UNVERIFIED**. A 49.4/RES és WEB-011 továbbra is **OPEN**; következő logikus 49.4 pont az asset-használati indexből következő biztonságos végleges törlés/árva-helyreállítás, nagy fájlos videófeldolgozás nélkül.
- **49.4/RES R2–D1 integritási mérföldkő (2026-10-22):** #272 (R2 → D1 árva-jelöltek) merge `9623893`, #273 (D1 → R2 hiányzó objektumok) merge `6aaea0a`, #274 (hibás/duplikált audit paraméterek elutasítása) merge `5835ce5`; minden mód csak bejelentkezett, site-scoped, read-only diagnosztika. #275 101 elem feletti lapozási és szolgáltatáshiba-tesztek CI PENDING; a teljes Production rollout és fizikai kézi acceptance **UNVERIFIED**. Ezt nem szabad teljes helyreállításnak vagy végleges törlésnek jelölni.
- **49.4/RES biztonságos törlési szerződés (OPEN):** a meglévő archive/restore és használati riport marad a kanonikus alap. Végleges R2 törléshez külön, naplózott `requested → quarantine/retention → revalidated → deleted` állapotgép kell; idempotens retry, egyedi objektumkulcs, tenant-scope, ismételt D1 tranzakciós ellenőrzés, írásblokkolás/tombstone, teljes draft + published + archived page + revision referenciafeltárás, és versenyhelyzet elleni védelem. Bármely nem teljes scan, storage/DB hiba vagy aktív hivatkozás **fail-closed**; az archiválás nem végleges törlés. Az R2-ben D1 nélkül létező objektum csupán jelölt; grace period, két külön vizsgálat és a folyamatban lévő feltöltések kizárása szükséges, mielőtt bármilyen destruktív művelet megengedhető. A D1-ben regisztrált, R2-ben hiányzó objektumot soha nem szabad automatikusan véglegesen törölni a diagnosztika alapján; helyreállításhoz bizonyított forrás és felhasználói jóváhagyás kell. Adminon látható legyen az ok, hatás, visszaállítás és státusz; éles backup/recovery próbája és teljes regressziós kör nélkül nincs törlési endpoint.

**2026-10-23 — 49.4 / RES integritásdiagnosztika Admin nézet (helyi PASS, külön draft PR-előkészítés):** A `codex/media-integrity-diagnostics` ág a `v2/foundation` `caf91bf` alapjáról, a #292/#293 ágak módosítása nélkül készült. Két külön, explicit indítású vizsgálat használja a meglévő `GET /api/admin/media?missingAudit=1` és `?orphanAudit=1` útvonalat. Nincs automatikus háttérscan vagy auto-pagination: minden legfeljebb 100 elemű részlet külön indítható, az opaque kurzor URL-enkódolt, hibánál ugyanazon részlet kézi retryja, illetve teljes újrakezdés lehetséges. A képernyő csak az aktuális részlet eredményét mutatja; részleges/utolsó részlet és korlátok egyértelműek. A hiányzó fájl neve/asset ID-ja és aktív/archivált státusza, illetve az árva-jelölt tárolt azonosítója sima szöveg, nincs privát object URL, repair/delete vezérlő vagy törlési engedély. Folyamatban lévő feltöltés is lehet jelölt; ebből nincs automatikus végleges következtetés. Malformed/ellentmondó/destruktív vagy idegen prefixű payload és ismétlődő kurzor elutasítva; loading/error eltávolítja a stale eredményt, az egymástól független panelek és a Médiatár működnek. Billentyűzetfókusz marad/értelmes következő gombra kerül; másik mező fókuszát nem lopja el késői válasz. A teljes orphan-részlet SQL-paraméterhibája javítva: site + legfeljebb 99 objektumkulcs/query, legfeljebb két SELECT/100 fájl, minden query site-szűrt; a [D1 maximum 100 bound paraméter](https://developers.cloudflare.com/d1/platform/limits/) felett nem fut. Második query hibája 503, részleges sikeradat nélkül. Helyi valós Chromium **14/14 PASS** (10 integritási + 4 meglévő Admin), Média API/retention **41/41 PASS**, Admin access **2/2**, TypeScript, JS parse, canonical-plan és diff PASS. A backend regresszió a D1 paraméterkorlátot, második query hibáját, változatlan teljes média-registryt és tárolt bájtokat is ellenőrzi. A CI szintetikus mobil/desktop screenshotot archivál. A #293 draft öt checkje `3e1ece6`-on PASS; az új draft CI-ja külön ellenőrizendő. Nem futott production vizsgálat/írás, migráció, R2-törlés, cleanup, merge vagy deploy. Éles UI/fizikai acceptance, helyreállítás és a teljes 49.4 funkciókészlet OPEN.

**2026-10-23 — 49.4 / RES-009 Admin kérelmi életciklus (helyi PASS, #293 DRAFT):** A státusznézet a meglévő site-scoped GET-et használja; hat magyar állapot, UTC/helyi dátumok, legfeljebb 100 elem és részlegeslista-jelzés, loading/empty/error/retry és hibás payload elutasítása. Az archivált fájl kártyáján explicit, csak olvasó előellenőrzés ellenőrzi a használati helyeket, R2-létezést, kérelmi sémát és meglévő kérelmet. Csak megfelelő eredmény után jelenik meg a kérelem megerősítése; megjelenik a várakozási idő és az, hogy a fájl/tárhely megmarad. A szerveroldali konstans `retentionRequestAvailable:false` helyére tényleges, site-scoped SELECT-alapú kapu került, hiányzó/inkompatibilis séma esetén zárva marad. Meglévő, akár cancelled/deleted kérelem nem hozható létre újra; a meglévő POST a feltételeket mentéskor is ellenőrzi. A requested/quarantined/revalidated/blocked kérelem külön megerősítéssel visszavonható; cancelled/deleted nem kínál visszavonást. Kizárólag kérelmi metaadat-POST/DELETE, nincs fájltörlő hívás. Függő írásnál vezérlőzár; elveszett/hibás válasz után GET-egyeztetés, nincs kliensoldali írás-auto-retry, új próbához friss előellenőrzés kell. Mobilon szélesebb archivált kártyák, témához illeszkedő kontraszt és billentyűzetfókusz-helyreállítás. Chromium **19/19 PASS** (15 retention + 4 meglévő Admin), Média API/retention **42/42 PASS** (közvetlen Node-importtal az egyedi tesztek száma is ellenőrzött), TypeScript, Admin asset access **2/2**, canonical-plan és diff PASS. A GitHub CI a [#293](https://github.com/sanci9517/sanci9517/pull/293) aktuális headjén ellenőrizhető; a korábbi read-only `be7e6fc` checkpoint öt checkje PASS. Nincs új production írás, migráció, R2-törlés/cleanup, merge vagy production deploy. A #292 éles backend-elfogadását nem ismételtük; éles UI/fizikai eszközös acceptance, végleges törlés és a teljes 49.4 funkciókészlet OPEN.

**2026-10-22 — retention séma SQLite-kompatibilitás, PR #286 MERGED:** A pending, manuális D1-migráció `media_retention_requests` definíciójában a korábbi táblaszintű `CHECK` egy későbbi oszlopdefiníció elé került, ezért a lokális/CI SQLite parser `near "updated_at"` hibával leállt. A constraint az utolsó oszlop után egyetlen táblaszintű kifejezésbe került: nem üres `site_id`, nem üres `object_key` és legalább 10 karakteres `not_before` továbbra is kötelező. A változás nem aktivál semmilyen migrációt, nem módosít D1/R2-adatot és nem tesz lehetővé végleges törlést. [#286](https://github.com/sanci9517/sanci9517/pull/286) squash merge `d624a716b14f7d4f7cee52478fe57e05f69fa604`; TypeScript, média+retention **37/37**, teljes Editor Core/Chromium, canonical-plan, verify, Twitch és Cloudflare Workers build PASS. A Production D1/R2 és a végleges törlési API elfogadása **UNVERIFIED/OPEN** és külön jóváhagyást igényel.

**2026-10-22 — retention preflight-szerződés (folyamatban):** A csak olvasó, site-scoped delete-preflight a közös policyból visszaadja a még nem perzisztált `requested` állapot és `notBefore` előnézetét kizárólag archivált, hivatkozásmentes és ténylegesen R2-ben létező assethez; minden más esetben konkrét kizárási okot közöl. Ez nem ír D1-be, nem módosít R2-t és nem engedélyez végleges törlést. A tényleges retention request API továbbra is a manuális D1-migráció jóváhagyásától függ, ezért **OPEN/UNVERIFIED**.

**2026-10-22 — visszavonható retention-kérés API (PR-előkészítés):** Az API csak a jóváhagyásra váró retention-séma jelenlétében képes site-scoped, idempotens `requested` rekordot létrehozni; aktív, hivatkozott, idegen, hiányzó R2-objektumú és nem editor jogosultságú kérés fail-closed. Ha a séma nincs alkalmazva, `RETENTION_MIGRATION_NOT_ACTIVE` hiba jön vissza, nincs részleges írás. R2-törlés, publikálás és végleges törlési jog nincs. Production migráció, kérelmi visszavonási endpoint és éles acceptance **OPEN/UNVERIFIED**, külön jóváhagyás kell.

**2026-10-22 — retention-kérés visszavonása (PR-előkészítés):** A site-scoped editor a saját `requested`/visszavonható retention-kérelmét `cancelled` állapotba teheti; ismételt hívás változatlan választ ad. Ez kizárólag D1 metaadat-állapot, nem módosítja az R2 binárist, média-registryt vagy publikus snapshotot, és nem engedélyez végleges törlést. Éles séma, Production acceptance és bármilyen végleges törlés továbbra is **OPEN/UNVERIFIED**.

**2026-10-23 — retention státuszdiagnosztika (PR-előkészítés):** A site-scoped, csak olvasó státuszvégpont a retention-séma elérhetőségét és legfeljebb 100 saját kérelmet listáz. A hiányzó séma fail-closed hibát ad; sem migrációt, sem D1/R2 adatváltoztatást, sem végleges törlési engedélyt nem ad. Production D1-migráció és éles acceptance **OPEN/UNVERIFIED**.
- **Asset registry:** stabil asset ID, site/workspace scope, tulajdonos, típus, méret, MIME, checksum, verzió, feldolgozási és biztonsági státusz.
- **Könyvtár és megtalálhatóság:** képek, videók, hangok, ikonok, fontok, dokumentumok, thumbnailök és exportok; keresés, szűrés, rendezés, címkék, gyűjtemények és lapozás.
- **Feltöltés és feldolgozás:** egyenkénti/tömeges feltöltés, progress, cancel, retry, megszakadt feltöltés helyreállítása, preview, thumbnail, variánsok és optimalizálás.
- **Metaadat és jogok:** alt text, caption, crop/focal point, forrás, licenc, hozzájárulás, lejárat és privát asset-hozzáférés.
- **Használati helyek:** oldalak, blokkok, tartalmak, overlayek, brand elemek és termékek asset-referenciáinak visszakeresése; módosítási propagáció és függőségi figyelmeztetés.
- **Biztonságos életciklus:** MIME-/méretellenőrzés, SVG-szűrés, letöltési jogosultság/lejárat, archiválás, restore, törlés előtti függőségvizsgálat és hibás hivatkozások diagnosztikája.
- **Közös felhasználás:** Visual Editor, Brand Kit, Content Studio, OBS/overlay, Store és AI az asset pickert és kanonikus asset ID-t használja; a saját moduljukban csak a használatukhoz tartozó beállítások élnek.

**2026-10-19 — R2 infrastruktúra (PASS, kizárólag tárolási alap):** Cloudflare R2 aktiválva; `sanci9517-media` bucket létrehozva (Standard, EEUR, alapértelmezett jurisdiction), `r2.dev` nyilvános domain kikapcsolva. A `v2/foundation` `wrangler.jsonc` fájlban a `MEDIA` binding létrehozva (`463e7014faee28aebbaf94cd052502d6b9256bb9`), a Cloudflare Production Worker beállításaiban az `r2_bucket / MEDIA / sanci9517-media` kapcsolat élőben igazolva. A kapcsolódó dokumentációs commitok: `6aad374997e60a5ab6f0982bea3aceaa8931cf14` és `5deb1039ec1ff43e9412b07a1fa97b7cfc3bce91`. Utóbbi commit **mind a hat GitHub-ellenőrzése PASS**, köztük `Workers Builds: sanci9517-streamer-brand`, `editor-core`, `canonical-plan`, `verify`, `source-audit`, `twitch-integration`. A bucket és binding PASS nem azonos a kész feltöltő-API, asset registry vagy Inspector/Picker elfogadásával.

**Következő megvalósítás a 49.4 gazdánál (RES-001, RES-002, RES-003, RES-007, RES-010; az Editor 77.44.7.D fogyasztója):**
1. **Asset alap és adatvédelem (OPEN):** meglévő `media` D1 séma/ownership és `Env.MEDIA` ellenőrzése; stabil site/workspace-szűrt asset ID + véletlenszerű, tenant-scope-olt R2 object key, feltöltési állapot, méret/MIME, biztonságos alt/caption; az adatmegőrzéshez szükséges új D1-migráció csak bizonyított hiánynál, külön migrációs kapuval.
2. **Biztonságos feltöltő és olvasás (OPEN):** szerveroldali authentikáció/jogosultság, allowlistelt és tartalom alapján ellenőrzött MIME, képfájl-kezdetű implementáció, kis fájlméretkorlát, maximális darabszám és rate limit; streaming vagy körülhatárolt upload, hiba/duplikáció/árva R2 objektum helyreállítás, audit; privát fájlok hitelesített olvasása, publikus oldalon csak explicit publikált asset biztonságos Worker-kiszolgálása. Közvetlen nyilvános bucket, közvetlen kliensoldali D1/R2-módosítás és fölösleges R2 API-kulcs tilos.
3. **0 Ft költségcél (OPEN / nem számlázási garancia):** Standard-only, célként **5 GB alkalmazásszintű kvóta** (site összesített tárolás, feltöltés előtti atomikusnak tervezett foglalás, feltöltés utáni korrekció); fájlméret/darabszám és A/B műveletszám figyelése, túlzott műveletek fékezése, dashboard-számlázás rendszeres ellenőrzése. Az R2 ingyenes Standard kerete 10 GB-hónap tárhely, havi 1M Class A és 10M Class B művelet; túllépés számlázható, a bucket nem ad automatikus kemény költségplafont. Nagy videófájlok/automatikus videófeldolgozás későbbi, külön költségkapu.
4. **Egyetlen közös Médiatár és Editor Picker (OPEN):** listázás, keresés, feltöltési progress/hiba/újrapróbálkozás, előnézet, alt/metaadat, kiválasztás asset ID-val; a 77.44 Visual Editor ugyanazon API-ból használ képet/hátteret/galériát és ugyanazon módon rendereli piszkozatban és a publikált oldalon. Nem épül második Editor-fájltár; Save és Publish elkülönítése változatlan.
5. **Elfogadás (OPEN):** jogosult feltöltés → D1 + R2 konzisztens asset → Picker → oldalba illesztés → Save → Preview → Publish → publikus kép; negatív tesztek jogosulatlan/idegen site, hibás MIME és méret, kvóta, árva objektum, törött asset link, privát asset szivárgás; egység-, integrációs-, mobil/desktop-böngészős és Production smoke. Amíg ez nincs végig igazolva, 49.4/RES és a teljes Visual Editor **OPEN** marad.



**2026-10-19 — RES-001/002/003 első R2–D1 képfeltöltő blokk (KÓD KÉSZ / RÉSZLEGES ELFOGADÁS):**
- **Backend:** `src/routes/admin/media.ts`, `/api/admin/media` route; admin `editor` site-jogosultság és same-origin POST; PNG/JPEG/GIF/WebP fájlfejléc-ellenőrzés, maximum 4 MiB/kép, privát R2 objektum, meglévő `media` tábla és `site_id` szerinti keresés; a legfrissebb 50 fájl listája és hitelesített képkérés. Feltöltésnél D1-ben egyetlen feltételes INSERT-tel érvényesített 5 GB/site méretkvóta; sikertelen metaadat-mentéskor kompenzáló R2-törlés. **Nincs új migráció, nincs kliensnek kiadott R2 kulcs, nincs publikus bucket.**
- **Admin UI (első, korlátozott verzió):** `/admin/media` autentikált oldal, reszponzív képfeltöltő + privát galéria, külön menüpont a Creator Control Centerben; a nyers `/admin-media.html` nem hozzáférési útvonal (410). A médiatár beta jelölésű, és nem állítja, hogy működik már a publikus asset-kiszolgálás.
- **Tesztelés:** `tests/media-api.test.js` (feltöltés, listázás, csak jogosult hozzáférés, másik webhely, origin-védelem, érvénytelen MIME/méret, quota, R2 hiba). `npm run test:media` bekerült a kötelező Editor Core workflow-ba; a mediakódot tartalmazó első GitHub Actions körben e tesztlépés PASS, a későbbi Admin UI-változások teljes CI-je és élő manuális elfogadása külön ellenőrzendő. Más ellenőrzési eredmény csak tényleges CI PASS után tekinthető elfogadottnak.
- **Még OPEN / következő logikus csomag:** teljes Editor Asset Picker, D1 asset ID használata az Editor-médiatulajdonságokban, biztonságos **publikált** képkiszolgálás csak oldalhoz kapcsolt/engedélyezett assetből, preview/Save≠Publish paritás, alt/metaadat-szerkesztés, törlés/restore/árva-objektum diagnosztika, feltöltési progress/retry, teljes kvóta és Class A/B műveletfigyelés, mobil+PC éles kézi elfogadás. A 49.4 és teljes WEB-011 **OPEN** marad.

**49.4 / RES-001–003 + WEB-011 77.44.7.D közös Asset Picker és publikált képkiszolgálás (2026-10-19, PR #134 MERGED):**
- A meglévő `/api/admin/media` listája site-scoped fájlnév/alt text keresést, MIME-szűrőt és 1–100 közötti limitet támogat. Ugyanez az API fogadja a hitelesített, same-origin `PATCH` alt szöveg mentést. Az `/admin/media` meglévő felületén kereső és külön menthető alt-leírás mező készült; nincs külön adatgazda vagy tároló.
- Az Inspector a képelem, galéria- és carousel-kép repeater számára a közös Médiatár-választóból UUID asset azonosítót ment a Page Modelbe. A vászon hitelesített `/api/admin/media?id=…` előnézetet használ. A publikált render `/media/{id}` útvonalat állít elő; a Worker csak ugyanazon, domainnel feloldott site aktív `published_content_json` dokumentumának pontos asset ID hivatkozása esetén szolgálja ki. A draft Save és a Publish továbbra is külön művelet. Publish szerveroldalon ellenőrzi, hogy minden asset ID a dokumentum site-jához tartozik.
- Nincs séma-/D1-migráció, R2 törlés, secretmódosítás, közvetlen nyilvános bucket vagy éles adatmódosítás. A publikus keresés a publikált dokumentumot ellenőrzi, nem ad általános listázó végpontot; a nyilvános cache legfeljebb 300 másodperc.
- **Ellenőrzés és kiadás:** PR #134 (`https://github.com/sanci9517/sanci9517/pull/134`) merge commit `d8b80c098b0f6516a8300b36cc8e90ec22a7198c`; minden PR és merge utáni GitHub check PASS. `npm run test:media` 6/6, `npm run test:editor` 96/96, `npm run test:web013` 58/58, `npm run test:editor:layout` 19/19 (Chromium, mobil/desktop), Admin home 16/16, Admin access 2/2, TypeScript, migration gate és `git diff --check` PASS. Wrangler dry-run a DB/MEDIA bindingeket felismerte. Cloudflare Workers Production build-check `c29b8771-985e-41ec-8523-186f8505691c` success. Éles Worker version lekérdezése Wrangler CLI-n keresztül `CLOUDFLARE_API_TOKEN` hiánya miatt meghiúsult; ezért aktív production version/rollout, fizikai éles R2 feltöltés/publikálás és Admin PC/telefon elfogadás **UNVERIFIED**, nem PASS.
- **Még OPEN:** videó/hang eszközök és háttérkép-választó; R2 metadata esetén alt auto-fill/szinkron; asset usage index, hivatkozás-helyek, archiválás/törlés/restore és árva-objektum helyreállítás; feltöltési előrehaladás/megszakítás/újrapróbálás; API műveletszám/rate protection és szolgáltatói költségfigyelés; tényleges Production worker version és a picker/admin UI bejelentkezett PC+telefon acceptance. Következő 49.4 blokk a használati index és biztonságos eltávolítás előfeltétele, mellette a `77.44.7.A/C` Inspector/background/media parity. A 49.4 és WEB-011 továbbra is **OPEN**.

**49.4 / WEB-011 77.44.7.D — háttérkép Asset Picker, PR #136 MERGED (2026-10-19):** A meglévő közös Picker az Inspector dekoratív háttérkép mezőjét is kiszolgálja; a Page Model nézetenként `backgroundAssetId` hivatkozást tárol, külön kép-/átmenet-/méret-/pozíció-/ismétlési beállítással. A vászon hitelesített, a publikus renderer csak publikált, site-scoped assetet használ. A publikus médiaútvonal a pontos, aktív publikált oldal dokumentumát vizsgálja; a benne véletlenül tárolt másik piszkozatoldal asset ID-ja nem jogosít fájlkiadásra. Publish az idegen site vagy hibás képazonosító ellen véd; Save külön művelet. A mobilon örökölt kép explicit kikapcsolható, majd az öröklés visszaállítható. Helyi TypeScript, Editor Core **96/96**, Média API **6/6**, WEB-013/tenant **58/58**, Chromium Editor **19/19**, kanonikus terv, diff-ellenőrzés és Wrangler dry-run **PASS**. [PR #136](https://github.com/sanci9517/sanci9517/pull/136) minden checkje és a merge utáni hat GitHub-check PASS; squash commit `93e69928b9288351f1ff4b6d5af5b048592e5901`, merge utáni Workers Production build-check `6dba3c65-7c7c-4410-b1ec-3b608715d96b` success. Az aktív Worker verziója, a fizikai Production R2 és a felhasználói PC/telefon acceptance **UNVERIFIED**. Nincs D1/R2/secrets módosítás. A használati index, biztonságos eltávolítás, árva-helyreállítás, feltöltési UX/költségfigyelés és videó/hang **OPEN**.

**49.4 / RES — használati helyek és eltávolítási előfeltétel, helyi ellenőrzés PASS (2026-10-19):** A már létező asset registryhez hitelesített, site-scoped, `no-store` használati hely lekérdezés készült. A jelenlegi piszkozat, aktív publikált snapshot, archivált oldal és korábbi Editor-revízió külön látszik, pontos node/mező hivatkozással. Sérült dokumentum vagy mennyiségi korlát esetén az eredmény `complete=false`, így nem használható végleges „nem használt” bizonyítékként. A publikus képútvonal csak látható, a publikált fa gyökeréből elérhető és ténylegesen renderelt képmezőhöz tartozó hivatkozást enged; idegen vagy levált node nem jogosít képkérésre. Az Admin Médiatárban az eredmény mobilon is elérhető; új törlés, R2 módosítás és adatbázismigráció nincs. Helyi TypeScript, Média API **7/7**, Editor Core **96/96**, WEB-013 **58/58**, Chromium Editor **19/19** és diff-ellenőrzés PASS. [PR #137](https://github.com/sanci9517/sanci9517/pull/137) minden PR-check után MERGED `79662e84d6bb5b5fd73e490360808917551c1a5b`; a merge utáni hat GitHub-check PASS, Cloudflare Workers Production build ID `bce89d4e-bea2-4699-be6a-2db073c02b94` success. Az aktív Worker-version/rollout **UNVERIFIED**. A biztonságos archiválás/törlés/restore, az árva R2 objektumok helyreállítása és a többi 49.4 követelmény továbbra is **OPEN**.

**49.4 / RES upload UX — Feltöltési progress, megszakítás és kézi retry (2026-10-19; PR #145 MERGED `5ef040a149cbaa964a0cb01f8db78327d4f591e4`, PR CI PASS).** A meglévő Admin Médiatár `/api/admin/media` végpontjára épülő, egyképes feltöltő tényleges elküldött bájtokra épülő folyamatjelzőt, az elküldés után külön szerveroldali feldolgozásjelzést, megszakítás gombot és feltételes, kizárólag felhasználó által kezdeményezett újrapróbálkozást kap. Hibánál a kiválasztott fájl megmarad; hálózati hibánál az ismeretlen szerveroldali eredmény miatt a képtár ellenőrzésére figyelmeztet, nem végez csendes auto-retryt. Nem változik a 4 MiB fájlkorlát, 5 GB célkvóta, site-ownership vagy a D1/R2 tárolási szerződés; nincs migráció, R2-adatmódosítás, direkt klienshozzáférés vagy új feltöltőszolgáltatás. Valós Chromium desktop/mobil pozitív, negatív MIME, manuális retry és cancel regresszió, TypeScript, Média API, canonical-plan, verify, Twitch és Workers Production build **PR CI PASS**; a #145 funkció `v2/foundation` ágba MERGED. A merge utáni `editor-core`, `canonical-plan`, `verify`, `source-audit`, `twitch-integration` és Cloudflare Workers Production build-check **PASS** (build ID `515440f1-b1b2-4d9e-be2b-78b52925275a`). Valós Production R2 feltöltés, felhasználói PC/telefon kézi elfogadás továbbra is **UNVERIFIED**; a 49.4 teljes életciklusa OPEN. Következő: asset-duplikátumkezelés/idempotencia, életciklus és kvótamérés külön kis blokkokban.

**49.4 / RES — Site-scoped képtartalom-duplikációvédelem (2026-10-19; PR #147 MERGED `9aeb9f42ac48fd6bd6e46cf1530d460c768df186`, PR CI PASS).** A képfeltöltő szerveroldalon a `siteId` és a validált képbájtok SHA-256 lenyomatából UUIDv4 alakú, determinisztikus asset ID-t képez az **új feltöltéseknél**; így a sikeres korábbi feltöltés ismétlése (más fájlnévvel vagy elveszett kliensválasz után is) a már meglevő képet adja vissza HTTP 200 és `duplicate:true` jelzéssel. Eredeti név, alt szöveg és korábbi Editor-hivatkozások változatlanok; új bináris tartalom HTTP 201 és új assetet kap. A párhuzamos kérések külön véletlen R2 object key-vel dolgoznak: a D1 egyedi asset-ID ütközés után csak a vesztes kérelem saját R2-objektuma törölhető; sikeres/elhagyott D1-válasz esetén a már tárolt kép védett. A duplikált találat bájttartalma szerveroldalon visszaellenőrzött; a hiányzó/hibás tárgyat nem jelzi sikeres újrahasználatnak. A kliens külön üzenetben jelzi az újrafelhasznált képet. **Korlát:** a korábbi véletlenszerű ID-jú, migráció előtti assetek nincsenek visszamenőlegesen lenyomatozva/összevonva; nincs tömeges R2/D1 adatátírás, nincs D1 migráció. SHA-256 lenyomat 122 bites UUIDv4 formára rövidített (kriptográfiailag nagyon kis, de nem abszolút nulla ütközési valószínűség); eltérő tartalomra a duplikált ID-t nem adja ki. Core/média-API, mobil Chromium UI, cross-site, konkurens kérés, elveszett D1 visszaigazolás és megőrzött metaadat tesztek a [#147 PR-ben](https://github.com/sanci9517/sanci9517/pull/147) **PASS**; `canonical-plan`, `verify`, `editor-core`, `twitch-integration`, Cloudflare Workers Production build PR CI **PASS**, a funkció `v2/foundation` ágba egyesült. A merge utáni `editor-core`, `canonical-plan`, `verify`, `source-audit`, `twitch-integration` és Cloudflare Workers Production build-check **PASS** (build `28075b48-fcfe-46a5-bbdd-9dd677bb06e5`). A valódi bejelentkezett Production R2 feltöltési és PC/telefon felhasználói elfogadás továbbra is **UNVERIFIED**. A teljes Médiatár/Visual Editor, fizikai Production R2 E2E és PC/telefon kézi elfogadás OPEN.

**49.4 / RES-archívum (2026-10-19; PR #149 MERGED `769ddae5962fc9ea0203186591fbb4abbb294ff8`, PR és merge utáni CI PASS, D1 Production 0028 PASS):** külön aktív/archivált képlista, kétszeri megerősítésű soft-archiválás és eredeti asset ID/alt/metaadat megőrzésével történő visszaállítás. **Éles D1 bizonyíték:** Production D1 0028 migration applied and verified 2026-10-19: five SQL statements successful; archived_at, site index and all three guards present; PRAGMA foreign_key_check empty; media row count zero; Wrangler ledger intentionally remains 0024 because 0025-0028 are manually staged; no R2 object write/delete. PR #149 végső CI és merge utáni `editor-core`, `verify`, `canonical-plan`, `source-audit`, `twitch-integration` és Cloudflare Workers Production build **PASS**; merge SHA `769ddae5962fc9ea0203186591fbb4abbb294ff8`. Cloudflare Deployments API: aktív verzió `5bbb944c-6296-431d-ba98-eba95b7edd3a`, 100% forgalom (2026-10-19T12:19:23Z); az API nem társít ehhez egyértelmű GitHub SHA-t. Real authenticated Media UI upload/archive/restore and PC/mobile acceptance remain OPEN. 

A `scripts/pending/0028_media_archive.sql` új, nullable `media.archived_at` mezőt/indexet és D1 INSERT/UPDATE triggerekből álló jogosultsági-védelmi réteget vezet be: új piszkozat, publikált snapshot vagy Editor-verzió nem hivatkozhat archivált képre (konkurens publish esetén sem). Archiválás előtt a teljes, jogosult webhelyhez tartozó használati riportnak befejezettnek és referencia-mentesnek kell lennie; ezt D1 atomikus, konzervatív SQL predikátum is megerősíti. Archivált képet az Editor Picker nem listáz, a publikus `/media/{id}` nem szolgál ki, újrafeltöltéskor nem történik rejtett visszaállítás; visszaállításhoz a privát R2-objektum létezése szükséges. R2-objektumot nem törlünk; az archivált kép változatlanul beleszámít az 5 GB alkalmazásszintű célkvótába. Szerepkör, webhely-ownership, cross-origin, hibás schema, használati referencia, sérült snapshot, versenyhelyzet, mobil/desktop UI, restore és missing R2 ellenőrzések a PR-ben. **Kiadási kapu PASS:** a korábbi éles, kézi 0025–0027 láncot követő `scripts/pending/0028_media_archive.sql` alkalmazva és visszaellenőrizve, *az automatikus Wrangler-ledger szándékosan 0024-en marad*. A Worker PR és merge utáni tesztjei sikeresek. A valódi, bejelentkezett felhasználói Production R2 archiválás/visszaállítás és a PC/telefon kézi elfogadás **UNVERIFIED**, ezért a teljes 49.4/WEB-011 OPEN marad. Nincs R2-törlés vagy permanens asset-delete ebben a blokkban.

**49.4 / 77.44.7.D publikus asset-jogosultság szigorítása (2026-10-19, PR #151 MERGED):** A már létező site-scoped Asset Registry és `/media/{id}` útvonal a publikált oldal tényleges renderelési fáját és látható eszköznézeteit ellenőrzi. Levált node, gyermekeket nem renderelő szülő, rejtett szülő, minden nézetben hatástalan reszponzív háttér, nem renderelt gyökér-tartalom, hibás Card, érvénytelen videóforrás vagy a galéria/carousel első 40 elemén kívüli hivatkozás nem ad publikus hozzáférést. A használati riport változatlanul a piszkozatokat, publikált/archivált oldalakat és revíziókat is vizsgálja; az archiválás adatvédelmi előfeltétele nem lazult. Helyi média-API **15/15**, TypeScript és WEB-013 **58/58** PASS; [#151 PR](https://github.com/sanci9517/sanci9517/pull/151) és a merge utáni hat GitHub-check, köztük Cloudflare Workers Production build `5cf986c5-943f-4051-970b-cadd228f0f27`, **PASS** (`58ff974a5af60a01e2bdbe264e978e2dfd357ed8`). Az aktív Worker-verzió/source-SHA és a valódi éles R2-folyamat **UNVERIFIED**. Nincs D1-migráció, R2-írás vagy kézi éles adatváltoztatás. A fizikai Production R2 és a bejelentkezett felhasználói ellenőrzés **UNVERIFIED**; teljes 49.4 **OPEN**.

### 49.5. Élő adás és Stream Studio
**Tulajdonosi határ:** A Stream Studio a műsor/adásrend, stream-session, live vezérlőnézet és adáshoz kötött események felhasználói munkaterülete. Provider-hitelesítés a 49.7, OBS-eszközművelet a 49.6, VOD-utómunka a 49.8, workflow a 49.14 modulban marad; az élő nézet ezek állapotát olvassa és engedélyezett actionöket indít.
- **Stream Planner:** adásrend, ismétlődő események, game/kategória, cím, leírás, vendégek, emlékeztetők.
- **Live Control Room:** stream állapot, platformonkénti státusz, késleltetett/elavult adat jelzése, eseményfolyam.
- **Multistream:** több célplatform, platformonkénti cím/leírás/kategória, capability-mátrix, előzetes ellenőrzés.
- **Unified Chat:** támogatott platformok üzeneteinek egy nézetben olvasása, válasz, platformonkénti küldési korlát, export.
- **Stream Checklist:** mikrofon/kamera/scene/bitrate/kapcsolat/overlay/alert ellenőrzések, tesztmód és adás előtti próba.
- **Stream notes/markers:** időbélyegek, highlight-jelöltek, jegyzetek, fontos események és későbbi vágási pontok.
- **Stream replay/backup:** rögzítési állapot, lokális felvétel állapota, támogatott tartalék stream, hibaértesítés; a platform/API korlátai szerint.

### 49.6. OBS és stream eszközök
**Tulajdonosi határ:** Ez a modul a stream-eszközök, OBS-kapcsolat működtetésének és overlay-runtime konfigurációjának kezelőfelülete. A külső fiókok OAuth-/provider-kapcsolatának központi nyilvántartása a 49.7-ben, az eseményautomatizálás a 49.14-ben, az overlayben felhasznált assetek a 49.4-ben maradnak.
- **OBS kapcsolat:** párosítás, hitelesítés, kapcsolat állapota, engedélyek, reconnect, hibakeresés; jelszó és token soha nem jelenhet meg logban.
- **Scene/source áttekintés:** scene-váltás, source státusz, source visibility, audio mute/volume és egyéb csak támogatott API-műveletek.
- **Overlay Studio:** browser source URL, méret, safe area, canvas, scene-enkénti variáns, teszt/preview, verzió és rollback.
- **Overlay/widget könyvtár:** alert box, event list, chat box, goal/progress bar, timer, countdown, now-playing, recent events, sponsor panel, QR/link panel.
- **Interakciók:** follow/sub/donation/cheer/raid/redeem események, media share, szavazás, wheel, giveaway, loyalty/points, csak megfelelő platform- és szolgáltatói jogosultsággal.
- **Chatbot Studio (önálló, platformfüggetlen munkaterület; lásd 49.7.A):** parancsok, aliasok, változók, időzítők, spam- és linkvédelem, moderációs szabályok, shoutout, FAQ és jogosultsági szintek. Az OBS modul innen deep linket használ, nem duplikálja a konfigurációt.
- **Automatizált scene/macro:** hotkey, stream deck / Macro Deck / MIDI / HTTP webhook / külső vezérlő adapterek, dry-run, visszajelzés és engedélyezett parancslista.
- **Audio/video segédletek:** hangszint-figyelés, némítás- és clipping-jelzés, scene/source checklist, virtuális kamera/portrait output integráció, ahol elérhető.
- **Plugin- és widget-központ:** telepített/engedélyezett bővítmények, kompatibilitás, verzió, permission scope, aláírás/eredet, frissítés, eltávolítás és sandbox.
- **Fontos határ:** a webes platform nem feltételezi, hogy minden OBS plugin böngészőből vezérelhető. Elsődleges a dokumentált OBS WebSocket/browser source; natív plugin vagy desktop companion külön, biztonsági és telepítési döntéssel készül.

### 49.7. Kapcsolatok és integrációk
**Tulajdonosi határ:** A 49.7 birtokolja a külső szolgáltatói kapcsolatok, tokenek, scope-ok, webhook-állapotok és adapter-képességek kanonikus életciklusát. A szolgáltató által elérhető üzleti funkciók a saját moduljukban maradnak (adás 49.5, tartalom 49.8, közösség 49.9, analitika 49.13); kapcsolati állapotuk ide vezet vissza.
- **Kapcsolatok:** Twitch, YouTube, TikTok, Discord, Kick és további provider-adapterek.
- **Fiókállapot:** connect/disconnect, scope, lejárat, újracsatlakozás, account/channel választás, jogosultságok.
- **Provider-képességek:** olvasás/írás/publikálás/chat/analitika külön jelölése; nem támogatott műveletet a UI nem ígérhet.
- **Webhookok és események:** aláírás-ellenőrzés, replay-védelem, deduplikáció, retry, dead-letter és diagnosztika.
- **Integrációs napló:** utolsó siker, utolsó hiba, rate limit, API-kvóta, szinkron és helyreállítás.
- **Későbbi bővítések:** email, naptár, felhőtárhely, fizetés, affiliate, CRM, streaming hardware és automatizációs szolgáltatók.

#### 49.7.A. Admin információs architektúra, kiválasztható hozzáférés és többplatformos Chatbot Studio — tulajdonosi döntés 2026-12-06

**Követelmény, OPEN / NOT CERTIFIED (ADM, INT-001–021, AUT, LIV, OBS, COM; INT-011 első platform).** A felhasználó által jóváhagyott új cél: a kapcsolatkezelés és a napi munka elkülönüljön, központi SANCI bot legyen az alapértelmezett opció, egyedi botfiók opcionális, egy chatbotkonfiguráció választható platformokra/csatornákra alkalmazható. A fázissorrend és a 396 egyedi feature-ID változatlan; ez a meglévő 49.1–49.22 tulajdonosi határok és INT/AUT/COM követelmények pontosítása, nem új roadmap és nem runtime acceptance. A már működő route-ok és adatok nem törölhetők.

**Forrásaudit:** a jelenlegi /admin/integrations és /admin/twitch egyazon public/admin-integrations.html és JS útvonalát használja (src/index.ts; isTwitchAdmin nézetváltás), a Twitch card aktív kapcsolatnál mindkét nézetben rendereli a natív műveleteket. Az admin-home külön Twitch Management linket, de nem önálló Chatbot Studio menüpontot mutat; admin-chatbot önálló URL, de site-onként egy Twitch botkapcsolatra épül (bot_connections.site_id; src/core/twitch-chatbot-oauth.ts). A jelenlegi OAuth és eseménykapcsolati fiókmodell ezért nem tekinthető többplatformosnak. A teljes admin IA forrásalapú audit, nem belépett élő UI-elfogadás.

**Egy funkció, egy kanonikus kezelési hely.** Integrációk (/admin/integrations): szolgáltatói katalógus, csatlakozás, fiók-/csatornaválasztás, választott és ténylegesen megadott scope-ok, újraengedélyezés, ellenőrzés, visszavonás, kapcsolati diagnosztika és működő célmodul deep link. Nem tartalmaz stream-, chat-, moderációs, reward-, VOD- vagy analitikai műveletet. A globális szolgáltatói és OAuth-alkalmazás konfiguráció platform-operator beállítás, nem átlagos tenant admin workflow; secret/token soha nem jelenhet meg.
- Vezérlőpult: összesítés, állapot, következő teendő és közvetlen gyorslink, nem második szerkesztő.
- Weboldal: Editor, oldalak/navigáció, sablonok, publikáció, SEO; Brand Kit és Médiatár közös erőforrásként a kapcsolódó szerkesztőkben pickerrel/hivatkozással.
- Stream Studio: adásrend, multistream beállítás, session/élő állapot, checklist, egységes kézi chat, eseményfolyam, natív platformműveletek hivatkozása. Az adásrendnek egy forrása van; platform szinkron konfliktuskezeléssel.
- Platformkezelés: külön Twitch Management (/admin/twitch), majd YouTube, TikTok, Kick és egyéb támogatott platform saját kezelőfelülete. Natív, egyedi szolgáltatói műveletek (Twitch channel settings, cím/kategória, reklám, szerepkör, natív AutoMod, poll/prediction, channel points, klip/VOD, EventSub capability) a megfelelő fülön. Ha kapcsolat vagy permission hiányzik, deep link az Integrációk megfelelő fiókjának pontos jogosultságcsomagjára; ne ismételje az OAuth panelt. Csak támogatott és ténylegesen engedélyezett API-művelet látszhat használhatónak.
- Chatbot Studio (/admin/chatbot): platformfüggetlen, önálló modul; chatbotparancs, alias, változó, időzítő, kulcsszó, automatizált spamvédelem/moderáció, teszt, botidentitás-választás, célplatformok, szabályok és futási diagnosztika. Natív moderáció a platformkezelésé; közös szabály a chatboté. Kézi chat a Stream Studioé; a chatbot innen kontextuslinkkel megnyitható.
- Közösség (/admin/community): queue, giveaway, SANCI loyalty ledger, jutalombolt, idézetek/számlálók, nem pénzes minijátékok. Discord guild/role kezelés a platformkezelés vagy közösségi almodul kanonikus tulajdonosa; kapcsolat az Integrációknál. Chatbot csak a közösségi műveletek engedélyezett adapterét hívja.
- OBS és overlay: eszközök, párosítás, jelenet/source, overlay/widget szerkesztés, témák és preview; esemény-/chat-triggerek linkje a Chatbot/Automatizációhoz.
- Tartalomstúdió: platformvideók, klipek, shorts, kiemelés, publikációs queue; natív provider művelet egyetlen adapteren át. Analitika: összehasonlítható KPI-k és provider drilldown, frissesség. Üzleti központ: shop, tagság, támogatás, szponzoráció. Automatizáció: több modul és provider közötti workflow, közös execution/diagnosztika; nem második botkonfiguráció. Beállítások: fiók, site, csapat, RBAC, nyelvek, privacy, audit; AI és marketplace csak saját fázisukban.
- Közös navigáció: desktop összecsukható sidebar, mobil drawer, kontextusos breadcrumb, globális kereső/parancspaletta; azonos design token, hozzáférhetőség, státuszjelölés és üres/loading/error állapot. A főmenü nem duplikál; kapcsolódó gyorslink a pontos fülre/célra, site és jogosultság megőrzésével; régi URL-kompatibilitás. Presetek/gyorsműveletek minden értelmes helyen, előnézet és explicit jóváhagyás, destruktív művelet nem automatikus, Save ≠ Publish/Activate.

**Célzott OAuth (INT-006/007/010/018, SEC-002/009):** platformonként szerveroldali verziózott capability→scope/role registry. Első kapcsolat minimális kötelező azonosító/ownership scope; opcionális emberi nyelvű csomagok pl. profil és publikus tartalom, statisztika, adáskezelés, chat olvasás/küldés, moderáció, natív jutalmak/interakciók, események. Checkbox/preset (Csak alapadatok, Streamer, Moderáció, Testreszabott), scope betekintő, miért kell, milyen adatot olvas/ír, mely funkció engedélyeződik, szükséges függőség, provider jóváhagyás/role. Minimum-kötelező scope egyértelmű; nem megadható tetszőleges kliens scope string. Kért és ténylegesen megadott scope külön tárolandó; callback a tényleges token grant-et validálja és képességet ebből számít, részleges/visszautasított consent nem hamis siker, minimális olvasás működhet ha a függőség teljesült. Bővítés vagy szűkítés re-consent/revoke provider-szerződés szerint, szükség esetén új token, régi kapcsolat biztonságos megőrzése sikertelen csere esetén. Visszavonás hatáselőnézet (érintett célmodul, bot, subscription, workflow), site-actor ownership, CSRF/PKCE ahol támogatott, state egyszeri, titkosított token, least privilege, refresh lock, revoke/reconcile, redacted audit. Hiányzó scope esetén csak a konkrét írás tiltott; no implicit grant, no wildcard permission, no token a böngészőben.

**Hibrid felhőbot (INT-011, 49.6/49.14):** két választható identitás, (A) központi SANCI Bot ajánlott, (B) saját, külön csatlakoztatott Twitch bot. A központi bot egyszeri platform-operator provision/consent, szerveroldali credential owner és rotáció; a streamer nem hoz létre botfiókot, csak saját csatornáját engedélyezi. A Twitch hivatalos Cloud Chatbot modell szerint az alkalmazás bot account user:bot/user:read:chat/user:write:chat és broadcaster channel:bot (vagy ellenőrzött moderator státusz, a művelet pontos feltétele szerint), App Access Token és EventSub webhook; a jogkörök aktuális hivatalos szerződésből ellenőrizendők. Modern chatbot badge/user-list csak Twitch feltétel teljesülésekor. Központi bot token nem másolódik tenant rekordokba és tenant leválasztása nem revoke-olja a központi identitást; csak adott channel grant/subscription és feladat álljon le. Egyedi bot token elkülönítve, meglévő site botadat megőrzése, identitásváltás előtt hatáselőnézet és explicit aktiváció; dedup/lease kizárja mindkét bot párhuzamos válaszát azonos célra. Bot felhasználónév elérhetősége, Twitch app approval, moderátori/scope feltételek és ingyenes kapacitás nem garantált; kézi egyszeri account/consent feladat a tulajdonosnak, titkokat nem kérünk chatben.

**Központi bot moderátori beüzemelése (INT-011, 49.7.A):** tulajdonosi döntés 2026-12-06. A többcsatornás szolgáltatás ne kövessen automatikusan streamercsatornákat és ne kérje a streamernek külön botfiók létrehozását. A Twitch moderator role mentesít a követő- és feliratkozói chatkorlátozás alól. Célzott `channel:bot` és `channel:manage:moderators` consent után, a streamer külön jóváhagyásával az alkalmazás az aktuális, validált site-csatornához rendelje a szerveroldalon rögzített központi bot normál moderátor szerepkörét (Helix Add Channel Moderator); előtte és utána pontos Get Moderators ellenőrzés, már meglévő szerepkörnél nincs írás. A felület egy jóváhagyott művelettel kapcsolja ezt az új EventSub regisztrációhoz, meglévő kapcsolatnál önállóan is használható. Hiányzó scope, fiókváltás, tiltott/hibás/ bizonytalan provider művelet vagy audit-hiba esetén ne állítson hamis sikert, ne ismételjen írást automatikusan; ne adjon jogkört tetszőleges fióknak, ne kapcsoljon ki csatornavédelmet és ne kapcsolja be az üzenetküldést. A minimáljogú csatornaengedélyes mód megmarad. Szerepkör visszavonása Twitch-en a csatornatulajdonos döntése; nem automatikus újrahozzáadás. Elfogadás: valós Worker ingress auth/CSRF/site/identity/scope, meglévő és hiányzó szerep, sikertelen/uncertain művelet, tenant-szeparáció, mobil beüzemelés és külön runtime-aktiváció tesztje; éles grant csak explicit owner jóváhagyással, több-tenant ingress külön acceptance gate. Hivatalos szerződés: https://dev.twitch.tv/docs/api/reference/moderation/#add-channel-moderator ; https://help.twitch.tv/s/article/setting-up-moderation-for-your-twitch-channel .** OPEN / NOT CERTIFIED.

**Közös bot áttekintés és kiadási kompatibilitás (INT-011, 49.7.A, 2026-12-06):** a központi bot elsődleges útvonal, a saját bot opcionális, elkülönített haladó rész. A site-local streamercsatlakozás, Twitch-moderátori ellenőrzés, rögzített EventSub bizonyíték és helyi parancskiadás külön státusz; az utóbbi nem élő Twitch heartbeat. A mentett kiadást a tényleges szerveroldali aktiválási policy vizsgálja, tételes, redaktált parancs/időzítő/folyamat/beállítás blokkolókkal, pontos revízióhoz kötve. Mentetlen vagy megváltozott kiadásnál friss ellenőrzés szükséges, nincs automatikus aktiváció. A közös bot `command.count` változója csak az adott site/csatorna/regisztráció és aktív draft parancsának 48 órán belüli igazolt korábbi küldéseit számolja, nem élettartamot, nem tartalmaz dropped/uncertain nyugtákat; a szűkített, indexelt lekérdezés csak tartós foglalás után fut, hiányzó adatnál nincs válasz. A privát bot 7 napos számlálója változatlan. Twitch Management feladatkatalógus meglévő műveletekhez (olvasás/írás, tárolt exact scope feltétel, célzott kiválasztás a meglévő engedélyek megőrzésével); nincs új provider írás vagy automatikus consent, nincs szerep/előfizetői jogosultság következtetése puszta scope-ból. Mobil, billentyűzet, ékezetfüggetlen keresés, hibás/pending revocation ne tegyen elérhetővé műveletet. További éles központi bot funkciók, teljes tenant rollout és provider acceptance **OPEN / NOT CERTIFIED**.

**Többplatformos célzás:** normalizált BotProfile / BotIdentity / ChannelConnection / TargetBinding (site, provider, channel, identity, status, granted capabilities, adapter reference) és revíziózott Command/Timer/Moderation/Flow; target-allowlist, per-target override, öröklés, explicit default target; platformonként egy vagy több felhasználó által jogosultan kapcsolt csatorna csak adapter és tenancy támogatásakor. UI platform/csatorna többválasztó, „összes kiválasztott” nem automatikusan jövőben kapcsolt csatornák; platformonként egyéni beállítás vagy közös preset, preview, scope/limit kompatibilitási állapot. Egy Twitch esemény alapból csak saját csatornájára válaszol; cross-post/összes célra küldés külön explicit beállítás, tartalom- és platform-policy ellenőrzés, per-target delivery, no raw cross-platform chat forwarding by default. Twitch első; YouTube/Kick/TikTok/Discord adapter külön hivatalos auth, API/chat transport, scopes, account eligibility, quota és policy; nem állítjuk, hogy mind képes azonos műveletre. Unsupported/approval-required/disabled státusz megkülönböztetve; közös felületen nincs hamis működés.
- Eseményboríték: site+provider+channel+provider event ID, frissesség, dedup, minimális adat; szolgáltatói identity/role ellenőrzés; command/timer/workflow runtime target gate; outbox idempotency, per-provider/per-channel/per-bot és közös quota, backpressure, circuit breaker, fairness, bizonytalan write reconciliation; privacy retention és no raw chat log by default.
- Aktiválási UX: platform kiválasztás → SANCI vagy saját bot → célcsatornák → jogosultság-ellenőrzés → kapcsolati webhook automatikus regisztrálás és ellenőrzés → kész preset választás → dry-run → mentés → külön aktiválás. Pontos magyar hibák, teendő/gomb és deep link; státusz per platform (nincs kapcsolat, consent hiányzik, ellenőrzés, aktív, szünetel, hiba). Pause targetenként vagy egész site, újraengedélyezés, visszaállítás, explicit live teszt, nincs garantált azonnali Twitch jóváhagyás.
- Migráció: additív, schema/row-preservation preflight, meglévő Twitch fiók/config/loyalty/queue/overlay megőrzése; régi route és API kompatibilitás vagy explicit redirect; single-target legacy draft → explicit Twitch target; no live activation migration során. Mérhető free quota előfeltétel; no paid upgrade.

**Központi bot élő adásos parancsok, célzott olvasási consent és GYIK munkaterület (INT-011, 49.7.A, 2026-12-06):** a közös bot szöveges parancsai támogatják a mindig/élő/offline feltételeket, a `stream.game`, `stream.uptime`, `stream.uptime_human` változókat, kizárólag pontos site/csatorna, friss Get Streams bizonyíték és aláírt EventSub-ellentmondás ellenőrzésével. Üres Get Streams nem igazol offline állapotot, friss aláírt offline esemény szükséges. A webhook ACK előtt nincs provider kérés; szerepkör/argumentum ellenőrzés és tartós dedup/cooldown/kvótafoglalás után a cache-elt, korlátos provider olvasás fut, a végleges receipt-claim SQL is kizárja a közben érkezett stream/kategória váltást. Bizonytalan vagy nem megfelelő állapotnál nincs küldés, a foglalás konzervatívan számít a limitbe. Az aktív kiadás nem módosul automatikusan. Twitch consent v6 csak egyenként választható új olvasási scope-okkal (`moderator:read:chat_messages`, `user:read:broadcast`, `user:read:blocked_users`, `channel:read:guest_star`), régi p1–p5 callback dekódolás megtartásával, meglévő grant megőrzése és menedzselési alternatíva; 49 tételes feladatkatalógus (7 új célzott olvasási navigáció) nem jelent 49 új provider végpontot. Pontos site/connection/scope ellenőrzés provider olvasás előtt és után. Chatbot GYIK/kulcsszó: keresés, szűrés, konfigurációs prioritás, egyedi engedélyezés, helyi teljes szavas Unicode matcher, tömeges kikapcsolt draft létrehozás és duplikáció/kapacitás/snapshot védelem; az éles kulcsszófolyamat továbbra is csak saját bot támogatott runtime-jában, központi botnál OPEN. Hivatalos források: https://dev.twitch.tv/docs/api/reference/streams/ ; https://dev.twitch.tv/docs/eventsub/reference/stream/ ; https://dev.twitch.tv/docs/authentication/scopes/ . Teljes Twitch Helix/EventSub, több tenant, advanced managed timer/loyalty/moderáció és éles elfogadás **OPEN / NOT CERTIFIED**.

**Validált csatorna-token folytonosság, Bits riport és parancs kötegelt szabályai (INT-011, 49.7.A, 2026-12-06):** az 0054 generációkerítés a tényleges credential/lejárat módosítást továbbra is érzékeli; kizárólag friss, azonos Twitch client és broadcaster, teljesen azonos (sorrendtől független) scope-készlet, pontos korábbi credential és aktuális generáció CAS esetén őrizhető meg az AKTUÁLIS generáció ugyanabban a D1 batch tranzakcióban. Egyedi egyszeri belső lock-marker köti a credential írást, generációmegőrzést és marker-törlést; hiba, scope/identity változás, revocation/re-consent, lock elvesztése, másik tenant vagy elavult CAS nem állíthat vissza korábbi generációt. Nem írja át a történeti EventSub-regisztrációt/secrettel kapcsolatos bizonyítékot; új token validálási hálózati hibánál a titkosított refresh megőrizhető, de üres scope, friss validáció szükséges és nincs folytonosság. A már stale regisztráció helyreállítása külön explicit, friss aktuális grant + az eredeti pontos szolgáltatói EventSub és HMAC proof alapján, a régi release automatikus élesztése nélkül OPEN. Bits leaderboard a meglévő bits:read scope-pal, 1–100 rang, all/day/week/month/year, kötelező nem-all riportdátum Twitch PST szerint, opcionális egzakt user_id, provider date_range/total ellenőrzés, current scope/tenant fence és külön opt-in nézet. 49→50 admin feladat, nem új Helix endpoint. Chatbot parancskönyvtár kiválasztott parancsok cooldown/availability/reply-mode előnézete és draft-only all-or-none módosítása, teljes draft+selection+input stale fence, időzítő inkompatibilitás jelzése, action-only üzenetkonverzió tiltva; mentés/aktiválás elkülönített. Hivatalos források: https://developers.cloudflare.com/d1/worker-api/d1-database/ ; https://dev.twitch.tv/docs/api/reference/bits . A teljes többtenant/Helix/EventSub/éles acceptance **OPEN / NOT CERTIFIED**.

**Központi bot igazolt kapcsolat helyreállítása és élő adáskereső (INT-011, 49.7.A, 2026-12-07):** az eredeti hitelesített EventSub-regisztráció változatlan; kizárólag ugyanazon csatornakapcsolat, broadcaster, bot, client és operátor-generáció aktuális `channel:bot` grantjának friss validálása és az eredeti pontos enabled subscription GET után, explicit admin-megerősítéssel, immutable 0060 proof illeszti az aktuális csatorna-generációhoz. Új Twitch webhook létrehozása, törlése, moderátor-hozzárendelése és üzenetküldés nincs. A proof beszúrása atomikusan szünetelteti és verzióztatja a korábbi aktív parancskiadást; timer a szülőverzióhoz kötve blokkol, új aktiválás külön explicit művelet. Race, revocation, conflicts, új csatornakapcsolat/operátor-generáció vagy elavult grant fail-closed. A `Get Streams` bővítése: több egzakt csatornaazonosító/login, game ID, nyelv, 1–100 elemszám, Twitch cursor, kategórianév kereső és explicit lekérdezés, új scope nélkül; 51 admin feladat, nem új Helix endpoint. A teljes többtenant/Helix/EventSub/éles acceptance **OPEN / NOT CERTIFIED**.

**Központi bot statikus GYIK-válasz, adásállapotú időzítők és natív Twitch chatkatalógus (INT-011, 49.7.A, 2026-12-07):** az immutable parancskiadásba legfeljebb 20 engedélyezett, egyágú, teljes NFC-szóra illeszkedő, változó nélküli szöveges GYIK kerülhet. A tényleges parancselőtag elsőbbséget élvez, azonos kulcsszó esetén a mentett sorrend dönt, fix 60 mp globális és felhasználói cooldown, közös kvóta, hitelesített saját csatorna ingress, tartós egyszeri dispatch-claim és friss grant/EventSub ellenőrzés szükséges. A külön aktiválható időzítők sémája és runtime-ja elérhető: élő/offline állapot, Twitch-kategória, játék és uptime változók friss, pontos Get Streams és aláírt EventSub adatok mellett; bizonytalan vagy ellentmondó adat kihagyást jelent, nincs ismételt küldés, nincs rejtett aktiválás. A Twitch integráció natív nyilvános csatorna/globális emote-, badge-, Cheermote-, emote set- és felhasználói chatszín-katalógust, valamint külön user:read:emotes hozzájárulású saját/follower emote-listát kínál, célválasztással, bounded lapozással/szűréssel és opcionális megbízható CDN előnézettel. Meglévő route-ok és aktivált snapshotok kompatibilisek; nincs új migráció, automatikus moderátor-hozzárendelés vagy éles üzenetküldési aktiválás. Összetett flow, aktivitásfüggő és parancsreferenciás időzítő, teljes többtenant/provider acceptance továbbra is OPEN.

**Központi bot próbamoderáció, parancsreferenciás időzítő és csatornagrant-karbantartás (INT-011, 49.7.A, 2026-12-07):** mentett, immutable dry-run moderációs policy csak aláírt, pontos saját csatornás friss EventSub üzenetekhez, owner/moderátor/bot/allowlist kizárással; pseudonym HMAC history, nincs nyers chat vagy viewer ID, kvótás mintavétel, tartós dedup és meglévő retention; nincs szankció vagy bővített operátor scope. A timer pontos mentett parancs-ID-t ugyanazon aktív revízióból old fel, kizárólag szerep/néző/cooldown/pont/action nélküli chatválasz és kompatibilis adásállapot; nincs szintetikus parancsesemény. Meglévő csatornagrantek félórás bounded validálása/lejárat előtti frissítése pontos tenant és CAS mellett, átmeneti token provider hibák nem törlik a grantot; lejárt státusznál meglévő grant ellenőrzése külön gomb, re-consent fallback. Nyilvános Twitch channel batch, games ID/név/IGDB, category/channel search, tops, team és channel teams pontos célválasztás + bounded cursor. Nem új scope, fizetős szolgáltatás vagy migráció. Aktivitásfüggő timer, éles központi szankciók külön megfelelő operator granttal, teljes flow/Helix/multi-tenant/live acceptance továbbra is OPEN / NOT CERTIFIED.

**Páros grant-helyreállítás (INT-011, 49.7.A, 2026-12-07):** éles validálással megújult a csatornatoken, a meglévő 58 scope és moderátorszerep igazolt; a korábbi EventSub-regisztráció mindkét generációja elavult. 0061 külön immutábilis channel+operator páros proof az eredeti pontos subscription, site/connection/broadcaster/bot/client és friss teljes grantok alapján; a régi HMAC-bizonyíték és 0060 csak eredeti operátorgenerációval kompatibilis. Explicit helyreállítás atomikusan pause/verzióztat, nem küld és nem aktivál; a mentett kiadás külön aktiválása pontos GET-utáni pár CAS és runtime-fence mellett. A sikeres normál operator OAuth rotáció utáni automatikus, igazolt same-grant folytonosság külön OPEN (a visszavont vagy bizonytalan grantot soha nem élesztheti automatikusan); nem értendő teljes uptime vagy multi-tenant igazolásként.

**Igazolt ütemezett operator-tokenmegújítás folytonossága (INT-011, 49.7.A, 2026-12-07):** a meglévő ötperces maintenance lane kizárólag tényleges Twitch validate 401 után, az eredeti titkosított refresh pairből, exact-row CAS zárolás mellett egyetlen POST-ot végez; a visszaadott access tokent függetlenül validálja ugyanarra a client/bot identityre és pontos központi scope-készletre. Siker esetén a jogosultsági generáció megmarad, a revízió monoton nő, az új tokenpár atomi titkosított írással kerül mentésre. Csak az in-process, pontos immutable claimhez kötött igazolt completion teheti ezt; elavult vagy másolt CAS, re-consent, bizonytalan refresh, revocation és eltérő identity/scope nem nyithatja újra az eredeti grantot. A refreshing alatt nincs új dispatch; a megújult aktív parancs- és timer snapshot, HMAC-regisztráció és timer rotation változatlanságát SQLite + mock provider teszt igazolja. A régi manuális replacement eltérő generációt kap, a korábbi recovery proof és pause sem módosul. Nincs új scope, schema, cron vagy provider írás az éles ellenőrzésben; élő tokenlejárati ciklus és teljes többtenant/aktiválási acceptance OPEN. [Részletes evidence](../evidence/2026-12-07-managed-operator-refresh-continuity.md).

**Központi bot aktivitás-időzítő, moderációs diagnosztika, Twitch tartalomkezelés és EventSub ownership (INT-011, 49.7.A, 2026-12-07):** 0064 külön v2 névterének additív éles D1 alkalmazása (66 ledger, 8 exact schema objektum, seed és FK hiba nélkül; a GitHub ledgerből hiányzó előzetes 0062/0063 produkciós sémák érintetlenek), külön schema-gated, immutable HMAC-pseudonimizált chataktivitás a pontos tenant/regisztráció/parancs- és timer-aktiválási verzióhoz kötve; nincs chat szöveg vagy nyers viewer/delivery/message ID, nincs bot/saját automatizáció vagy idegen shared chat, nincs duplikált esemény. Maximum 2000 elfogadott esemény UTC-naponként és 4000 tárolt sor, 25 órás expiry, félóránként legfeljebb 200 lejárt sor takarítása; napi számláló purge után sem nyílik újra. Üzenetszám és külön hozzászólók minimuma a pontos időablakban atomikusan foglaláskor, valamint a végső sending transitionnél a küldési lease végéig biztosított bizonyítékkal; nem watch time vagy teljes chat-statisztika. Külön explicit mentés/parancsaktiválás/timeraktiválás, hiba esetén nincs küldés, az egyszerű parancsok függetlenek. A meglévő központi dry-run moderációs shared ledger új in-process receipt provenance jelölése, admin-only 24/48 órás, korlátos aggregált diagnosztika, kiválasztott legerősebb szabály, mintavételi kvóta és nem besorolható régi/saját-bot adatok elkülönítése; nincs automatikus szankció, négy hiányzó operator moderation scope külön consentet igényel. Chatbot szerkesztő: strukturált anyOf/allOf/noneOf és explicit owner bypass, helyi szerepkör-próba, mentés nélküli ellenőrzött draft alkalmazás, kapcsolódó timer/flow hivatkozások védelme és navigáció. Twitch saját klipek 1–10 egzakt ID kötegelt fekvő/álló letöltési linkjei, marker időbélyegből ellenőrzött saját VOD-klip előkészítés, klipkérés külön read-only státuszellenőrzés; provider write nem ismétlődik bizonytalan eredménynél. EventSub: csatornatulajdonosi feltétel (nem tetszőleges moderator/user ID), pontos ID visszaolvasás és tulajdonosi fence törlés előtt, terminal/pending külön státusz, provider response és webhook envelope ellenőrzés. A teljes többtenant/Helix/EventSub, loyalty/rewards, általános flow, központi szankció és éles elfogadás továbbra is **OPEN / NOT CERTIFIED**. Hivatalos források: https://dev.twitch.tv/docs/api/reference/ ; https://dev.twitch.tv/docs/eventsub/eventsub-reference/ ; https://developers.cloudflare.com/d1/platform/pricing/ .

**Központi hűségpontszerzés, feltételes kulcsszófolyamat, explicit moderátori grant és nyilvános Twitch-tartalom (INT-011, 49.7.A, 2026-12-07):** 0065 additív, külön schema-gated managed aktivitás-nyugta és limit; pontos immutable aktív policy + aláírt, friss, saját csatornás chat alapján a meglévő közösségi SANCI pontledger atomikus bővítése, üzenet/delivery dedup, felhasználói cooldown, UTC napi plafon, max. 500 managed befogadás/site/nap és bounded 48 órás nyugta-retention. A korábbi saját bot egyenlege megőrzött, nincs watch-time becslés vagy Twitch Channel Points átváltás. A `points.balance` változó csak engedélyezett policy mellett, az aktuális hitelesített küldő saját egyenlegéből, tartós parancsfoglalás után és újraellenőrzéssel; nincs managed pontköltés vagy nézői jutalmi parancs. V1 statikus flow kompatibilis, az opcionális V2 snapshot sorrendhelyes, max. 16 node/16 edge/8 válaszlevél per flow: signed owner/moderátor/VIP/subscriber eq/neq, determinisztikus chance, stop, egy terminális chat.reply, kizárólag megjelenítési név token; nincs külső akció, késleltetés vagy fanout, a meglévő közös cooldown/receipt/kvóta érvényes. Operator OAuth két explicit, pontos scope-profil, a régi chat grant érintetlen; külön platform-operator consent, generation rollover, ugyanazon profil validálás/refresh, nincs implicit scope emelés, provider revoke vagy szankció. Nyilvános videó/klipek kereső a meglévő read-only discovery útvonalon, pontos channel/game/ID választással, szűrések, lapozás; broadcaster subscription célzott multi-user keresés, scope/tenant/actor ellenőrzéssel. A kezelőfelület külön draft/preview/aktiválás és valós managed/saját bot képességjelzés. Hivatalos források: https://dev.twitch.tv/docs/api/reference/videos ; https://dev.twitch.tv/docs/api/reference/clips ; https://dev.twitch.tv/docs/api/reference/subscriptions ; https://dev.twitch.tv/docs/eventsub/reference/chat ; https://dev.twitch.tv/docs/authentication/scopes/ . Teljes managed jutalmak, moderációs szankció-runtime, késleltetett/összetett flow, EventSub/Helix teljesség, többtenant/provider acceptance **OPEN / NOT CERTIFIED**.

**Függőségi sorrend és acceptance (OPEN):** (1) IA route/nav/single-owner audit és duplikált műveletek eltávolítása, régi linkek; (2) capability/scopes registry, választott consent és negatív CSRF/tenant/grant tesztek; (3) központi bot operator setup és két tenant izoláció, saját bot kompatibilitás, shared token revoke/refresh és EventSub dedup; (4) target model/additív migráció, Twitch channel-level runtime és dry-run, per-target státusz; (5) külön provider chat adapterek egyenként, quota/policy/eligibility; (6) integrált modern admin mobil/desktop, billentyűzet, kontraszt, keresés, gyorslink, preset, 5 perces kezdő setup, no duplicated control; (7) live Twitch/OBS és többplatformos end-to-end ahol támogatott. Exact-SHA CI, D1 SELECT preflight, dry-run, production release and health/hash verification a repository kiadási szabályával; terv-only változás nem deploy, nem funkcionális PASS.

**Hivatalos referencia:** https://dev.twitch.tv/docs/chat/authenticating/ ; https://dev.twitch.tv/docs/chat/ ; https://dev.twitch.tv/docs/authentication/scopes/ ; https://docs.nightbot.tv/setup ; https://docs.streamelements.com/chatbot/platforms ; https://docs.firebot.app/v5/core/commands . A szolgáltatói technikai szerződést implementáció előtt újra ellenőrizni kell.

**2026-12-08 — Chatbot Studio: versenytársi szint és felhasználói elfogadás (INT-011, 49.7.A, OPEN / NOT CERTIFIED).** Ez a meglévő terv kiegészítése, nem új fázis, feature-ID vagy kiadási engedély. A chatbot célja: első próba fejlesztői segítség nélkül; biztonságos váltás működő botról; adás közben azonnal látható, miért történt vagy maradt el valami. Nem kell minden konkurens modult lemásolni.

- **Kód–terv ellenőrzés:** a 2026-12-08-i forrásellenőrzés bemenete az `81dea7c1bc135d5dfcb0e9383b3fefb1f96dd5f7` commit. Az adminban és a háttérkódban már van parancs, szimulátor, időzítő, moderációs próba, konfigurációtörténet/diff, importellenőrző, játéksor/sorsolás bridge, pont- és jutalomkezelés, valamint overlay-hang beállítása. Ezek nem hiányzó funkcióként indulnak újra. Ellenőrzési nyom: `public/admin-chatbot.html`, `public/admin-chatbot-import.js`, `public/assets/admin-tenant-chatbot.js`, `src/routes/admin/chatbot-history.ts`, `src/core/chatbot-community.ts`, `src/core/twitch-managed-bot-tenant-cron.ts`, `src/core/twitch-managed-bot-moderation-observer.ts`, `src/core/chatbot-overlay.ts`. Képességenként külön rögzítendő, hogy forrásban létezik, próba/engedélyfüggő, vagy valódi csatornán igazolt. Az [éles kiadás bizonyítéka](../evidence/2026-12-08-twitch-chatbot-functional-tenant-sixth-production.md) automatizált két-webhelyes esetek mellett csak egy aktív éles webhelyet dokumentál; ez nem két valódi Twitch-csatorna teljes beüzemelési igazolása.
- **P0 — első válasz és újracsatlakozás, érthetően.** A meglévő beüzemelésre épülő rövid út: csatorna kiválasztása → hiányzó engedély (csak az érintett jogosultság) → próba → mentett kiadás → külön aktiválás → ténylegesen ellenőrzött tesztüzenet. Központi bot az alap, saját bot haladó opció. A bot állapota különböztesse meg: „a klipek működnek”, „chatengedély hiányzik”, „eseménykapcsolat várakozik”, „teszt sikerült”, „kiküldés nem igazolt”. Ugyanott a következő javítható lépés; hibánál ne kelljen mindent újracsatlakoztatni. Mobilon is kipróbálandó, két külön alkotóval/saját csatornával, megszakítás–lejárat–újracsatlakozás eseteivel. A próbaállapot nem aktiválás.
- **P0 — miért nem válaszolt?** A meglévő diagnosztikai és futási adatokból egy szűrhető lánc: csatorna és időpont → kiváltó esemény → szabály és aktív revízió → pontos ok (pl. várakozási idő, élő adás feltétele, kevés chatüzenet, jogosultság) → művelet eredménye. „Szimulált / kihagyott / elküldés megerősítve / szolgáltató elutasította / nem igazolt” külön állapot. Adás közbeni szüneteltetés az adott funkcióra, nem a teljes kapcsolatra. Redaktált, kimásolható segítségkérő összefoglaló; nyers chat és titok nélkül. Bizonytalan kimenetnél nincs automatikus ismételt küldés, és nem állítható biztos siker.
- **P1 — átköltözés megszakítás nélkül.** A meglévő importot nem újraírni: a dokumentáltan támogatott formátumok szintjén hiánylista és jogosultsági/változó/névütközés-előnézet; import csak kikapcsolt vázlatként. Adáson kívüli átállási ellenőrzőlista: a régi bot azonos parancsainak/időzítőinek kézi kikapcsolása, a SANCI-próba lefuttatása, külön aktiválás, egy kimenő válasz ellenőrzése és visszaállási lépések. Másik szolgáltatás beállításait nem módosítjuk automatikusan; az ottani állapot nem jelenhet meg ellenőrzöttnek. Saját konfiguráció exportja és visszatöltési próba titkok, kapcsolat és személyes nézői adatok nélkül. Elfogadás: importált vs. eredeti vázlat összehasonlítható, két külön csatorna adatai nem keverednek, visszaállítás után sincs duplázás. Pontadatot csak későbbi, külön egyeztetett átviteli kapun keresztül.
- **P1 — nézői művelet visszajelzéssel.** A Közösség játéksorára, sorsolására és jutalmaira épüljön: azonnali „már jelentkeztél”, „helyed a sorban”, „sorsolás lezárva”, „jutalom beváltva / teljesítésre vár”; admin, publikus oldal és opcionális overlay ugyanabból az állapotból olvasson. Sorsolásnál a nyertes közzététele külön döntés, újrahúzásnál a nevezők megmaradnak. A pontmozgás visszakereshető; chataktivitás nem azonos a nézési idővel. Hangjelzés alapból kikapcsolt, legyen hangpróba, hangerő és némítás; ne akadályozza a művelet szöveges visszajelzését.
- **P2 — bővítés bizonyíték alapján.** Választható kezdőcsomagok (első adás, moderátor, közösségi adás), majd haladó esemény → feltétel → művelet; platformonként mutatni, mi támogatott és mihez kell külön jogosultság. A magyar, természetes hibajelzést és mobilos gyorsműveletet előbb mérjük, mint új játékkatalógust vagy teljes overlay-szerkesztőt. Javasolt, még nem mért béta-kapu: legalább három, a rendszert először használó alkotóból legalább kettő legfeljebb 10 perc alatt fejlesztői segítség nélkül jusson el az első sikeres próbáig (külső jóváhagyási várakozás külön mérve); külön kötelező a két valódi Twitch-csatorna végponttól végpontig tartó tesztje. Utána rövid összehasonlító használhatósági próba ugyanarra a feladatra Nightbot/StreamElements mellett. Jobbnak csak mért eredmény alapján nevezzük.

**Összevetés:** [Nightbot beüzemelés és alapfunkciók](https://docs.nightbot.tv/setup), [StreamElements migráció](https://docs.streamelements.com/getting-started/importing), [StreamElements időzítők](https://docs.streamelements.com/chatbot/timers), [StreamElements közösségi modulok](https://docs.streamelements.com/chatbot/modules), [Streamlabs átköltözés](https://support.streamlabs.com/hc/en-us/articles/4413183882139-How-to-Import-Chat-Bots-into-Streamlabs), [Streamer.bot műveletek](https://docs.streamer.bot/guide/core/actions). Az import, a szűrők, az időzítők és a közösségi modulok önmagukban piaci alapok; a mérhető különbség az egyszerűbb átállás, az érthető hibajelzés és az egyetlen, webhelyhez kötött működés lehet.


**2026-12-08 — Chatbot Studio: funkciótérkép és kezelőfelületi elfogadás (49.7.A / INT-011, OPEN / NOT CERTIFIED).** A jelenlegi első és további webhelyek chatbotoldalain különböző mélységben jelenik meg ugyanaz a munka (`public/admin-chatbot.html`, `public/admin-tenant-chatbot.html`). A cél egy közös navigáció és munkamenet, nem feltétel nélküli funkcióazonosság: a webhely, szerepkör, szolgáltató és ténylegesen elérhető képesség határozza meg, mit lehet megtenni. Az Admin Kezdőlap áttekintő marad. A Chatbot Studio opcionális modul, saját nyitóoldallal; nem váltja ki az univerzális admint. A Visual Editor változatlan. Az alábbi elrendezés a meglévő képességeket rendezi és az elfogadást pontosítja; nem bizonyít éles funkciót.

| Chatbot Studio fül | Napi feladat és minimum funkció | Kezelőfelületi döntés |
| --- | --- | --- |
| Áttekintés | Aktív webhely, csatorna, központi/saját bot; utolsó ellenőrzés és első vagy soron következő teendő. Jelzések: kapcsolat, csatornaengedély, eseményfogadás, aktív konfiguráció, utolsó igazolt küldés. | Egy fő művelet a konkrét állapothoz. Hiányzó engedélynél célzott hivatkozás a Kapcsolatok alá; ne legyen második OAuth-vezérlő. Mentett konfigurációból nem következtetünk működő botra. |
| Parancsok | Név, válasz, alias, kategória, változó, csatornacél, használói kör, globális/felhasználói várakozási idő, élő/offline feltétel; előnézet, másolat, import és ütközésvizsgálat. | Kereshető lista és részletező; mobilon külön részletnézet, visszalépéskor megmaradó szűrőkkel. Az egyszerű űrlap az alap, opcionális lenyíló speciális feltételek; JSON haladó funkció. A listában a mentett és aktív állapot külön látszik. |
| Időzítők | Új/duplikált időzítő, intervallum, időablak, válasz vagy meglévő parancs, szükséges chataktivitás, csak élőben feltétel, szüneteltetés. | Listában a következő ellenőrzés, utolsó futás és kihagyás oka; részletekben időzóna és DST kezelése. Következő ellenőrzés nem garantált üzenetküldés. |
| GYIK és kulcsszavak | Gyakori kérdések, kulcsszó-egyezés, válasz, prioritás, várakozási idő, ütközés a parancsokkal. | Mintaüzenet-pár: mit ismer fel és mit nem. Ne olvadjon össze a felkiáltójeles parancsokkal vagy a többmodulos automatizációval. |
| Moderáció | Szabálytípus, szerep/kivételek, küszöb, következmény, próbaeredmény; támogatott esetben külön élesítés és szüneteltetés. | Szabálylista a „mit tenne” előnézettel. Próba az alap; tényleges szankció csak ellenőrzött képesség és jogosultság után. Twitch natív AutoMod a Twitch-kezelésben marad, innen kontextushivatkozással. |
| Próba, kiadások és futási napló | Parancs/üzenet próba kiválasztott nézői szereppel és adásállapottal; revízió-összevetés, mentés, külön aktiválás, korábbi verzió visszaállítási előnézete; időpont-, csatorna- és ok szerinti napló. | Három alnézet. A felület sosem állíthatja, hogy a próba éles üzenetet küldött. Lejárt vagy megváltozott mentésnél új ellenőrzés kell. Visszaállítás nem aktiválható egy félreérthető mentésgombbal. |
| Botfiók és csatornák | Központi bot (alap), saját bot (opcionális); csatornacélok, botállapot és ütközés, identitásváltás hatáselőnézete. | A beállítás a boté; szolgáltatói csatlakozás és engedély a Kapcsolatoké. Üzemeltetői hitelesítők és platformszintű műveletek a normál alkotói felületen nem jelennek meg. |

**Funkcióhatárok a felületen.** Közös játék, sorsolás, pontszabályok, admin pontkorrekció, beváltás és teljesítés → **Közösség**; a botoldal az adott chatparancs állapotát és közvetlen linkjét mutatja. Hangerő, hangpróba, némítás, OBS böngészőforrás → **OBS és overlay**; botban csak a kiváltó eseményre hivatkozunk. A csak bothoz tartozó chatválasz a Chatbot Studióban marad; a több modult összekötő folyamat → **Automatizációk**. Élő adás és kézi chat → **Stream Studio**. Fiókbekötés, megadott engedélyek, visszavonás → **Kapcsolatok**; natív szolgáltatói műveletek → **Twitch-kezelés**. Egy funkciót csak egy helyen lehet módosítani. A meglévő útvonalakat, adatokat és mélylinkeket megőrizzük; a jelenlegi belső panelek átszervezése nem törlés.

**Közös állapotminta.** Egységes címkék: „nincs bekötve”, „engedély hiányzik”, „próba”, „mentett vázlat”, „aktív kiadás”, „szünetel”, „a szolgáltatónál nem támogatott”, „utoljára ellenőrizve” és „nem igazolt”. Az állapot szöveggel is olvasható; nem csak színnel jelöljük. Az el nem érhető műveletnél látszik az ok és a következő lépés. Vázlat szerkesztésekor webhely- vagy csatornaváltás előtt egyértelmű mentés/elvetés/maradok döntés; félbehagyott űrlap nem jelenhet meg másik alkotónál. Mobilon a hosszú táblázat kompakt listává válik, előnézet és jóváhagyás külön elérhető; billentyűzettel bejárható fókusz, egyértelmű címkék és visszajelzések.

**Elfogadás feladatonként.** (1) Új alkotó eljut az első próbaválaszig, majd külön aktivál; a forráscsatornát végig látja. (2) Moderátor megkeresi egy kihagyott időzítő okát vagy szüneteltet egy engedélyezett funkciót anélkül, hogy kapcsolatot bontana; amit nem kezelhet, nem tudja másik útvonalról megkerülni. (3) Csatornaváltáskor azonos parancsnév nem keveri össze a vázlatot, kiadást vagy naplót. (4) Közös játék és sorsolás, illetve hangpróba elérhető a saját menüjében, ugyanarra a feladatra nincs második szerkesztő. (5) Külső engedély visszavonásakor a felület nem mutat működőnek egy már nem ellenőrzött funkciót. (6) Egy nem streamelő webhely az alapadminban elboldogul a chatbot vagy Twitch bekapcsolása nélkül. Próbák: asztal, keskeny mobil, eltérő szerepkörök, két külön tesztwebhely; a valódi Twitch-elfogadás külön marad.


##### 49.7.A — INT-011: folyamatos Twitch API és Chatbot Studio forrás- és elfogadási checklist (2026-12-08)

**Állapot: OPEN / NOT CERTIFIED.** A korábbi 49.7.A IA-, onboarding-, versenytársi és kiadási döntések hatályosak. Ez az INT-011 alatti végrehajtási checklist, nem új fázis, nem új feature-ID és nem második roadmap. A globális Editor-kurzor 77.44 / WEB-011 → 77.44.7.D változatlan. Az INT-011 a már külön végzett párhuzamos fejlesztési munkában a lent megadott függőségi sorrendet és következő nyitott szeletet követi. A `v2/foundation` az egyetlen ág; SANCI az első tenant, nem kivételes felhasználó.

**Jelölés:** [x] = pontos megvalósítási forrás vagy célzott képességrész megtalálható (nem teljes teszt-, release- vagy éles acceptance); [ ] = még nyitott/forrás nem igazolt. T = a további tenantok számára is van kifejezetten megengedett, saját erőforrásra szűkített route/runtime; az aktuális scope/role/feature flag kötelező. F = első webhelyi útvonal vagy saját-bot implementáció, a további tenantokra még ki kell terjeszteni; K = külön jogosult fejlesztői/operator funkció, nincs igazolt implementáció, nem normál streamer gomb. Minden sor végső elfogadása **[ ]**, amíg a szükséges szolgáltatói és két külön tenantos teszt nem igazolja. A forráslista nem jelenti azt, hogy minden paraméter-, entitlement- vagy állapotvariáns kész.

**Forrásbázis:** Git `37e477deba2180174bd7bd078e7b9784fa11268b` (2026-12-08); aktuális code tree, `src/core/tenant-admin-boundary.ts` method/kind allowlist, `src/routes/integrations/social.ts`, `src/routes/integrations/twitch-extra.ts`, `src/index.ts`, `wrangler.jsonc` nem-titkos capability flagjei, első és további tenant UI és tesztek. [Legutóbbi igazolt kiadási evidence](../evidence/2026-12-08-twitch-chatbot-functional-tenant-seventh-production.md) szerint a runtime `81dea7c1bc135d5dfcb0e9383b3fefb1f96dd5f7` buildje és health/smoke sikeres, Twitch Integration 48042520948 PASS, ugyanakkor egy élő tenant volt, 0071/0072 review-only, a pontköltséges parancs funkciókapui hiányoztak; ez történeti bizonyíték, itt nem új production ellenőrzés. A jelen audit nem telepít, nem módosít D1-et, R2-t, Twitch-grantet és nem hoz létre bot- vagy felhasználói fiókot.

**2026-12-08 következő párhuzamos fejlesztési blokk:** az alábbi módosított sorok a `bed6520b2ed027fa63ce75948ac6298038aad7cf` forrásbázison indultak; a konkrét implementációs és automata ellenőrzés [részletes evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) alapján követhető. A többi, nem módosított sor állapotát és az INT-011 teljes OPEN elfogadását megtartjuk.

**2026-12-08 párhuzamos hordozhatósági, diagnosztikai és olvasási blokk:** a munkaszálak a `b1c51367eb63155638c41b843e1ea8aa5c377148` bázisból indultak; a konkrét részpipák és a kiadási/elfogadási határok [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md) alapján ellenőrizhetők. A kanonikus Editor-cursor, a teljes INT-011 OPEN és az éles pontköltség-kapu változatlan.

**2026-12-08 párhuzamos moderációs, EventSub és közösségi blokk:** a munkaszálak a `10dcc3be1b5317eb2654ae477c75d73dda8617ae` bázisból indultak; a konkrét részpipák [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) alapján ellenőrizhetők. A kanonikus Editor-cursor, a teljes INT-011 OPEN és az éles pontköltség/community queue opt-in kapuk változatlanul nyitottak.

**2026-12-08 következő párhuzamos aktivitás-, AutoMod-, EventSub-korreláció-, közösségi és argumentumblokk:** a munkaszálak a `67eb18c3da2a821f41c44d2a3a86f25b36c50f37` bázisból indultak; a konkrét részpipák [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md) alapján ellenőrizhetők. A kanonikus Editor-cursor és a teljes INT-011 OPEN marad.

**2026-12-08 új párhuzamos tenant-control/portable V2/EventSub/Helix blokk:** bázis `14ce3d374b60036ade20463c6f3ed34c1c8da0a0`; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); az INT-011 és a globális Editor-cursor változatlanul nyitott.

**2026-12-08 nagyobb párhuzamos hordozhatósági, lifecycle, EventSub és Helix blokk:** bázis `177e47172cfa52d59660426990071ac075dcb1a7`; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); részpipák a pontos, tesztelt forrásszeletekre; runtime `3e4fea25b810752e11f9dee9b358f935901721ba` éles Worker 100%, Twitch hosted CI (Chromium + Workerd D1) PASS, provider acceptance továbbra is OPEN. INT-011 és a globális WEB-011 cursor nyitott.

###### A. Chatbot Studio — elvégzett forrásrészek és valódi hiányok

| Részfunkció (INT-011 alatt) | Forrásállapot / bizonyíték | Következő elfogadandó rész |
|---|---|---|
| Kapcsolat, beüzemelés | [x] központi bot grant, csak explicit mod grant, challenge/registráció, recovery, renewal, generációkerítés; `twitch-managed-bot-registration-service.ts`, `twitch-managed-bot-renewal.ts`, `twitch-managed-bot-moderator.ts`, `admin-tenant-chatbot.html` | [ ] saját bot és identity-váltás minden tenantnak; valódi első válasz/két csatorna, reconnect és revoke, tiltott bot teszt; egy képernyőn konkrét hiba + helyreállítás; nincs automatikus jogkör-visszaadás. |
| Parancsok, alias, szöveg és változók | [x] szerep-any/all/none, cooldown, élő/offline, args, uptime, schedule, points, [ ] 0101 review-only privát, tétmentes kvízkérdés-piszkozat könyvtár: 2–4 válasz, helyes opció, időkeret, append-only revision/CAS, exact creator/host/session/grant, no-code előnézet és mentés; nincs indítás/pont/jutalom. [Evidence](../evidence/2026-12-27-community-quiz-drafts.md). [ ] 0102 review-only exact saját helyi kvízforduló indítás/lezárás, egy nyitott forduló, határidő, immutable audit és no-code megerősítés; [Evidence](../evidence/2026-12-27-community-quiz-sessions.md). [ ] 0103 review-only exact saját signed managed !kviz / !valasz A–D, egy válasz/néző/forduló, atomic receipt, nincs pont/tét/helyes válasz disclosure, no-code disabled parancssablon; [Evidence](../evidence/2026-12-27-community-quiz-chat.md). [ ] saját admin kvízeredmény aggregátum: nyitott/lejárt csak összes válasz, lezárt exact answer distribution+helyes opció, privát GET/no-code, nincs személyes lista. [Evidence](../evidence/2026-12-27-community-quiz-results.md). [ ] 0104 review-only külön publikus kérdés és lezárt eredmény consent, latest grant/lejárat/revoke, custom host/hosted slug, safe anonim aggregate no-code, nincs személyes lista. [Evidence](../evidence/2026-12-27-community-quiz-public.md). [ ] 0105 review-only külön OBS kérdés és lezárt eredmény grant, capability-token után mintavételezett safe aggregátum, lejárat/revoke, no-code külön preview/confirm. [Evidence](../evidence/2026-12-27-community-quiz-overlay.md). Dice/choice OPEN; `chatbot-commands.ts`, `twitch-managed-bot-command-activation.ts`, `twitch-managed-bot-command-runtime.ts` | [x] mindkét adminban explicit előnézetes magyar Twitch essentials starter pack (uptime/schedule/social/lurk/back, ütközés/capacity és disabled-only append, külön mentés); [x] secondary command category/tag és helyi szűrő/sorrend; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] mindkét adminban kódmentes típusos pozicionális argumentum-szerkesztő (word/integer/choice, max. 10, minta és explicit draft apply, saját/közös runtime guard, V1 export kizárás); [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] exact kéttokenes, cost-free reply subcommand (mindkét admin, private/managed runtime és szintetikus preview, root/alias collision, flow/timer/portable gate); [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); [x] BR-03 hiteles Twitch-szerepek, teljes paraméterszám és első ASCII @login biztonságos kinyerése, mindkét adminban, saját/közös bot és elkülönített tenant tesztek; [Evidence](../evidence/2026-12-26-twitch-chatbot-command-context.md); [x] BR-03 aktuális pontos élő adáscím és Twitch-kategória ID, hitelesített saját élő minta, késői signed contradiction fence saját és managed futásban; [Evidence](../evidence/2026-12-26-twitch-chatbot-coordinated-release.md); [x] BR-03 aláírt felhasználói login és ID, csatorna-ID és tényleges parancs/alias, mindkét adminban és 6/6 exact CI mellett élesítve; [Evidence](../evidence/2026-12-26-twitch-chatbot-identity-context.md); [x] BR-03 hiteles üzenet időpontja: UTC dátum/idő/ISO/Unix és Budapest DST dátum/idő, mindkét adminban, saját és közös bot; [Evidence](../evidence/2026-12-26-twitch-chatbot-clock-context.md); [ ] többszintű/argumentumos subcommand builder, jogosultság szerinti teljes változók/példák és per-game profil, public opt-in !commands oldal csak látható/engedélyezett parancsokkal, aliasütközés; aktív célon kipróbált válasz. |
| Mentés, kiadás és visszaállítás | [x] revision CAS, saved–active diff és restore, sim, explicit pause/activate; `chatbot-history.ts`, `twitch-managed-bot-command-activation.ts`, `admin-tenant-chatbot.js` | [x] közös bot tárolt exact verziós vészszünet hibás draft/correlation esetén is, current actor/CAS fence és health shortcut; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] külön időzítő runtime exact persisted control tuple emergency pause hibás draft/correlation esetén, actor/host/CAS és poststate, nem érinti a command runtime-ot, D1 és health UI; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] további funkciónkénti szünet/gyors kapcsoló, hatásdiff minden timer/flow/rule/reward függőségre, visszaállítás nem aktivál, atomi szerep-visszavonás teszt; teljes tenant admin UX egységesítés. |
| Parancs-import/migráció | [x] első site Nightbot és dokumentált helyi SE-kompatibilis JSON, csak disabled draft; `admin-chatbot-import.js`, `chatbot-command-import.test.js`; [x] secondary tenant helyi fájl-előnézet, ütközés/unsupported riport, pontos draft-fence, letiltott append és külön mentés; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) | [x] mindkét adminban V1 hordozható export/import: szöveges parancs, timer lokális parancshivatkozás-átkötéssel, literal GYIK és numerikus warn rule; explicit helyi előnézet, ütközés/unsupported riport, új ID, csak letiltott draft-append és külön mentés; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [x] V2 típusos argumentumfeltételek hordozhatósága V1 kompatibilitással, explicit version preview és disabled-only append, exact snapshot és timer-fence; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] V3 hordozható managed feltételes keyword DAG, zárt lokális node dependency manifest és external:[], prioritás/typed policy/timer remap, all-or-none új ID, csak disabled draft; V1/V2 változatlan; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] teljes más trigger/action/flow/widget/counter dependency manifest, jogosult rollback; régi bot kézi kikapcsolása után egyetlen próba. Titok/nézői adatok nem migrálhatók automatikusan. |
| Időzítők | [x] managed interval/naptár/rotáció, játék/live, aktivitás (min message + contributor), saját tenant cron, külön engedély és futási nyugta; `twitch-managed-bot-timer-capability.ts`, `twitch-managed-bot-timer-runtime.ts`, `twitch-managed-bot-tenant-cron.ts`; [x] pontos tenantonkénti tartós fair sorrend, 50 mp helyi send-attempt minimum, késői/unknown lease fence, 10 ütköző időzítő, két tenant és Workerd D1 teszt; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) | [x] mindkét adminban explicit read-only 7 napos ütemezési/50 mp ütközési előnézet (max. 4 slot/időzítő, 30 timer, korlátos naptári oldalak és részleges vizsgálat jelzése, DST/aktivitás/live/quiet/game magyarázat); [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [x] saját/közös timer opcionális exact nyers Twitch-adáscím feltétel, friss own Get Streams és aláírt channel.update/title/stream ellentmondás final receipt SQL, UI és preview; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [ ] freeform tag feltétel (channel.update v2 nem közli), további csoportközi/DST/restart acceptance és Twitch tényleges megjelenítés; kis csatorna preset; mobil hibamagyarázat. |
| GYIK és kulcsszó | [x] managed statikus + korlátos V2 role/chance/stop/chat.reply gráf; `twitch-managed-bot-keyword-flow.ts` (16 node, 16 edge, 8 action), `admin-tenant-chatbot.html` | [x] biztonságos, 1–5 teljes egymást követő szóból (max. 40 Unicode kódpontból) álló literal kifejezés, saját/közös bot azonos NFC/ékezet/prioritás, nincs regex/eval; signed inbox/managed és local preview ellenőrzés; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [ ] érzékeny szó és további egyszerű/haladó builder, first-message/egyéb trigger, no self/shared chat loop teljes elfogadás. |
| Moderáció és regulars | [x] dry-run rules, explicit numerikus regular lista, allowlist, flood/duplicate kivétel, natív moderáció és AutoMod első site; `twitch-managed-bot-moderation-observer.ts`, `chatbot-moderation-runtime.ts` | [x] explicit mindkét admin moderációs próbalabor: szintetikus role/origin/allowlist/előzmény/emote/escalation, elvárt vs. javasolt művelet, false-positive/missed/eltérő, per-rule ok, nincsen éles szankció; [x] tenant exact native moderation directory + confirmed single-delete/clear forrás, no Shared Chat/no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] natív held AutoMod v2 secondary review, exact stage és live-grant confirmation gate, csak saját üzenet allow/deny; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] secondary manual suspicious status exact own lookup/confirmed add/remove, scope/no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] külön review-only backend jelölt: explicit confirmedModerationDelete, deterministic phrase-only exact single-message delete, immutable actor/session/host current operator+release fence, 1/perc és 10/nap tenant limit, VIP/mod/owner/shared-chat kizárás, redaktált nyugta és no-retry, helyi signed SQLite + teljes Worker/Workerd D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [x] a managed delete candidate tárolt diagnosztikai API és mindkét admin nyugtamegjelenítése összehangolva, külön gate státusz és nincs élő aktiválás; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-diagnostics-parity.md); [ ] managed enforce élesben továbbra is blokkolt (`TWITCH_MANAGED_BOT_MODERATION_DELETE_READY` + exact allowlist OFF); hosted CI / admin UI és éles provider acceptance, külön explicit opt-in, további célzott managed native warn/timeout/ban, escalation limit, local/foreign Shared Chat külön; per-rule safe bypass, appeal/link a natív ügyhöz. Nincs valódi szankció a dry-run alapján. |
| Közösségi játéktér és sorsolás | [x] saját-bot bridge és overlay projection, közösségi szabályok; `chatbot-community.ts`, `community-twitch-bridge.ts`, `community-participation.ts` | [x] szűk review-gated `!sor` own channel+round action, csak saját viewer pozíció/aggregate, signed HMAC+receipt, final canonical projection epoch fence és két tenant Workerd D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] exact saját `!kor` join és `!kilep` leave, atomi signed receipt+canonical participant transition+message/delivery dedup és poststate, 2 tenant valós Workerd; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] own round target picker + exact disabled !sor/!kor/!kilep templates, explicit read/preview/recheck/save, actor/epoch fence; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] saját live queue next/pause/resume canonical transition jelentkezők megtartásával, exact actor/host/grant/round/head CAS, explicit UI mindkét adminban és két-site Workerd D1, külön review-only `TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY` OFF; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] éles `TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY` és külön `TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_MUTATIONS_READY` OFF, további tenant admin target lifecycle, managed runtime paritás (általános special_action továbbra tiltva); sorsolás jogosultság, egyedi nyertesek opció és külön újrahúzás, auditált nevezőlista/eredmény; publikus oldal, chat és overlay azonos igazságforrás. |
| Hűségpont és jutalom | [x] signed chat-aktivitás alapú ledger (0065), managed viewer rewards (0070, külön opt-in), admin korrekció, egyenleg/ranglista; `twitch-managed-bot-loyalty.ts`, `twitch-managed-bot-viewer-rewards.ts`, `chatbot-rewards.ts` | [ ] hűségszabály szerkesztési paritás, minőségi jogosultság/inaktivitás cap, opt-out, néző saját történet/export/törlés; teljesítés és visszavonás dupla írás nélkül, badge/level/check-in; chat jelenlét nem watchtime; SANCI pont ≠ Twitch Channel Points ≠ pénz. |
| Pontköltséges parancs | [x] escrow- és review-forrás, 0071/0072 additív jelölt, capability ellenőrzés; `twitch-managed-bot-cost-command-capability.ts`, `twitch-managed-bot-cost-hold-review.ts`, `twitch-managed-bot-command-runtime.ts` | [ ] **BLOCKED/RUNTIME OFF:** 0071/0072 nincs telepítve a hivatkozott release evidence szerint; [x] teljes helyi signed Worker+Workerd D1 unknown/review/recovered epoch rehearsal, 0071/0072 pontos bytes, két tenant, ledger és FK-ellenőrzés; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [ ] külön éles schema/hash/pre/postflight/approval; [x] private `points.balance` és `!pont` spendable korrekció, tenant/aktív kötés és schema-transition fail-closed; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md), utána külön flag és creator aktiválás; nincs automatikus újraküldés/kettős debit. |
| Automatizáció / események | [x] privát bot 11 provider-trigger, 2 AutoMod review + chat és stream állapot; flow graph, chat + overlay; managed korlátos keyword és explicit action-only parancsgráf; `chatbot-provider-events.ts`, `chatbot-flow-runtime.ts` | [x] közös bot hiteles natív parancshoz kötött egyetlen terminális válasz, role/chance/UTC-perc, mindkét admin kódmentes páros szerkesztő, külön mentés/aktiválás; [Evidence](../evidence/2026-12-26-twitch-chatbot-managed-command-flow.md); [x] egységes 40-flow inventory korábbi 20 helyett (draft, privát/managed olvasás, két admin, portable), változatlan 64 KiB, graph és effect quota; [Evidence](../evidence/2026-12-26-twitch-chatbot-flow-capacity.md); [x] szűk, korrelált natív stream.online/offline → közös bot egyetlen literális válasz; 0081 review-only, a 0074 már telepített séma külön korrelációs kiadási kapuja még OPEN; [Evidence](../evidence/2026-12-26-twitch-chatbot-managed-stream-events.md); [ ] managed target-bound többi provider event flow és általános action registry, delay/cancel/queue, op-id és capability ellenőrzött native shoutout, announcement, counter, reward, admin notice, OBS esemény; provider event coverage B/C; no script execution és no arbitrary URL fetch. |
| Overlay/OBS, hang és TTS | [x] első-site browser-source, short alert/preview és hang/TTS beállítás; `chatbot-overlay.ts`, `public/chatbot-overlay.js` | [ ] tenant külön scoped lejáró preview/live URL és rotation/revoke, theme/Brand Kit, custom alert variants, választható hang, hangerő, mute, hangpróba, overlay- és caption-jelzés; OBS tényleges eszközpróba; nincs eredeti média automatikus lejátszása. |
| Engagement és standard parancscsomag | [x] alap command template, dice/choice változó, schedule, API információ, counter action modell (`chatbot-flows.ts`) | [ ] használható idézet/adás-session számláló (!quote, !death, !reset), typed state (global/user/session, tenant bound), !lurk/!back, !uptime/!social/!schedule, !so, !followage ahol megbízható consent igazolt, opt-in első chat/welcome, játékfüggő presetek; egyetlen forrás, no false watchtime; pont nélküli/jutalom nélküli minijátékok. |
| Médiakérés / nézői effekt | [ ] nincs igazolt teljes moderated media-request queue | [ ] engedélyezett forrás, submit/approve/reject/skip/stop, per-user cap, preview, cooldown, sorhely visszajelzés, lejátszhatatlan kihagyása és explicit magyarázat; jogtiszta média/OBS; nincs automatikus letöltés/fizetős szolgáltatás. |
| Diagnosztika / üzemeltetés | [x] managed health, runtime receipts, timer diag, command/moderation diag, quota + tenant cron; `chatbot-health.ts`, `twitch-managed-bot-command-diagnostics.ts`, `twitch-managed-bot-moderation-diagnostics.ts`; [x] saját/közös bot külön tárolt setup-állapot, legelső blokkoló ok és következő helyi teendő, read-only két tenantos ellenőrzés, nem élő szolgáltatói bizonyíték; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) | [x] managed csatornánkénti 24 órás redaktált tárolt receipt-idővonal (max. 20), parancs/timer/dry-run, pontos grant/attempt/channel, állapot és célzott teendő, nincs élő Twitch-állítás; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [x] saját bot tárolt 24 órás aktivitási idővonala (max. 20: inbox/send/provider/flow; explicit részleges minta, nincs azonosító vagy chattext, nincs mai grant/élő proof, másodlagos route csak managed diagnosztika); [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [ ] veszélyhelyzeti pause, per-target health, last provider success és elérhetőség, safe retry read-only; két tenant load+fairness/revoke/cache/event izoláció, monitoring és opt-in outage notification. |
| Platformcélok és kezelőfelület | [x] target schema/model és first/secondary admin felületek; `chatbot-target-model.ts`, `tenant-admin-boundary.ts`, `admin-tenant-chatbot.html`, `admin-tenant-twitch.html` | [ ] egységes navigáció és minden feladat elérhető funkciók szerint, egyszerű/haladó nézet, mobil/keyboard/screen-reader, locale HU/EN/DE/UKR, saját csatorna selector+unsaved warning, választott platformok és botidentitás; Twitch első, további provider külön INT szerződés. Nem automatikus platformközi chat továbbítás. |


###### B. A teljes hivatalos Twitch Helix műveletkatalógus — tételes forráscheckbox

A [hivatalos Helix reference](https://dev.twitch.tv/docs/api/reference/) 2026-12-08-án 147 külön műveletet sorol fel (az iCalendar külső specifikáció linkje nem endpoint). **127/147 [x]** szűkített implementációs forrás: **101** T (másodlagos tenant számára célzott route/rész), **26** F (első-site vagy még nem továbbvitt útvonal), **20** K (nem talált igazolt hívás, operator/fejlesztői titok/jogosultság kapu). Ez forrásleltár, nem 127 teljesen működő vagy elfogadott endpoint. A T sem jelenti minden query és write variáns támogatását. Adapterfájlok: src/core/<név>.ts; admin route src/routes/integrations/social.ts vagy twitch-extra.ts, EventSub külön route; eligibility a tenant-admin-boundary.ts. A konkrét method/path/scope/role/limit/response szerződést képességenként kell rögzíteni a capability registryben és a tesztben.

**2026-12-26 frissítés:** a 2026-12-10 hivatalos [changelog](https://dev.twitch.tv/docs/change-log/) három új Beta Custom Power-up CRUD endpointot hozott: az aktuális dokumentált REST-katalógus 150 művelet. A Dec 8 147/127/101/26/20 történeti audit marad; az új 3 T sor implementáció és tesztelt éles forrás ([Evidence](../evidence/2026-12-26-twitch-chatbot-coordinated-release.md)), nem account eligibility vagy teljes katalógus acceptance. Az EventSub külön, még nyitott. A 0080 review-only jelölt két új v1 eseményt ad a privát első-site bothoz: `channel.bits.use` (csak beépített Power-up) és `channel.custom_power_up_redemption.add` (külön beváltás, saját ingyenes beváltás 0 Bits). [Evidence](../evidence/2026-12-26-twitch-chatbot-power-eventsub.md). A séma nincs élesben alkalmazva; meglévő 11 esemény érintetlen, managed többtenant runtime, tényleges Twitch eligibility/consent és account acceptance OPEN.

| API-csoport / művelet | Forrás [x]/[ ] | Secondary | Forrás / határ |
|---|---|---|---|
| **Ads** | | | |
| Get Ad Schedule | [x] | T | `twitch-ads.ts` |
| Snooze Next Ad | [x] | T | `twitch-ads.ts` |
| Start Commercial | [x] | T | `twitch-commercial.ts` |
| **Analytics** | | | |
| Get Extension Analytics | [x] | F | `twitch-developer-analytics.ts`; jogosult Extension/game riport |
| Get Game Analytics | [x] | F | `twitch-developer-analytics.ts`; jogosult Extension/game riport |
| **Bits** | | | |
| Get Cheermotes | [x] | T | `twitch-discovery.ts`; saját csatorna, csak szöveges katalógus, display_only és kép URL nélkül; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md) |
| Get Custom Power-up | [x] | T | `twitch-discovery.ts`, `twitch-power-ups.ts`; saját community-insights és app által kezelhető lista, scope/tenant határ |
| Create Custom Power-up (Beta, 2026-12-10) | [x] | T | `twitch-power-ups.ts`; explicit confirmation, exact saját app/csatorna, új opt-in scope, 50-es korlát, no retry; [Evidence](../evidence/2026-12-26-twitch-chatbot-coordinated-release.md) |
| Update Custom Power-up (Beta, 2026-12-10) | [x] | T | exact manageable GET, friss snapshot/CAS helyi fence, confirmed PATCH, provider eligibility OPEN; ugyanazon evidence |
| Delete Custom Power-up (Beta, 2026-12-10) | [x] | T | exact own manageable ID, explicit confirmed DELETE, audit before effect, no retry; ugyanazon evidence |
| Get Bits Leaderboard | [x] | T | `twitch-discovery.ts`; saját community-insights változat |
| Get Extension Transactions | [ ] | K | Nincs igazolt forrás; Extension tranzakciók |
| **CCL** | | | |
| Get Content Classification Labels | [x] | T | `twitch-discovery.ts`; hu-HU katalógus, nincs tetszőleges locale; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md) |
| **Channel Points** | | | |
| Get Custom Reward | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| Create Custom Rewards | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| Update Custom Reward | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| Delete Custom Reward | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| Get Custom Reward Redemption | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| Update Redemption Status | [x] | T | `twitch-channel-points.ts`; Affiliate/Partner és app-managed reward |
| **Channels** | | | |
| Get Channel Information | [x] | T | `twitch-broadcast.ts`; saját csatorna; kiegészítés twitch-channel-policy |
| Modify Channel Information | [x] | T | `twitch-broadcast.ts`; saját csatorna; kiegészítés twitch-channel-policy |
| Get Channel Editors | [x] | T | `twitch-discovery.ts` |
| Get Followed Channels | [x] | T | `twitch-discovery.ts`; saját account, user:read:follows, lapozás; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md) |
| Get Channel Followers | [x] | T | `twitch-audience.ts` |
| **Charity** | | | |
| Get Charity Campaign | [x] | T | `twitch-discovery.ts`; saját charity kampány |
| Get Charity Campaign Donations | [x] | T | `twitch-discovery.ts`; saját charity kampány |
| **Chat** | | | |
| Send Chat Announcement | [x] | T | `twitch-chat-announcement.ts` |
| Get Channel Chat Badges | [x] | T | `twitch-discovery.ts`; own-channel / own-user; más katalóguslekérdezések külön |
| Get Global Chat Badges | [x] | T | exact global text-only projected catalogue, own grant/tenant stage; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Get Chatters | [x] | T | `twitch-chatters.ts` |
| Get User Chat Color | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Update User Chat Color | [x] | T | `twitch-account-tools.ts` / `account-update` own, explicit confirm/exact readback/CAS, no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Get Channel Emotes | [x] | T | `twitch-discovery.ts`; own-channel / own-user; más katalóguslekérdezések külön |
| Get Global Emotes | [x] | T | exact global text-only projected catalogue, own grant/tenant stage; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Get Emote Sets | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Get User Emotes | [x] | T | `twitch-discovery.ts`; own-channel / own-user; más katalóguslekérdezések külön |
| Send Chat Message | [x] | T | `twitch-chat-message.ts`; bot send: twitch-chatbot-sender; [x] közös chat transport hardening külön helyi javítócsomagjának 13/13 izolált regressziója és két modul strict TypeScript-ellenőrzése PASS; [x] hétfájlos GitHub release candidate és tesztfuttató-regisztráció, távoli/lokális runtime és új teszt blob-egyezés; [ ] éles ágba integrálás, teljes integrációs/CI teszt, traceability-generátor, exact-SHA production acceptance és költségkapu. [Evidence 2026-12-09](../evidence/2026-12-09-twitch-chat-transport-local-gate.md); [V2 evidence 2026-12-10](../evidence/2026-12-10-twitch-chat-transport-v2-local-gate.md); [V3 kiadási jelölt](../evidence/2026-12-10-twitch-chat-transport-v3-release-candidate.md) |
| Get Pinned Chat Message | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| Pin Chat Message | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| Update Pinned Chat Message | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| Unpin Chat Message | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| Get Chat Settings | [x] | T | `twitch-chat-settings.ts` |
| Update Chat Settings | [x] | T | `twitch-chat-settings.ts` |
| Send a Shoutout | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| Get Shared Chat Session | [x] | T | `twitch-chat-actions.ts`; saját channel; pin külön flag, shoutout exact target |
| **Clips** | | | |
| Get Clips | [x] | T | `twitch-content-library.ts`; saját klip; publikus keresés külön |
| Create Clip | [x] | T | `twitch-clips.ts` |
| Get Clips Download | [x] | T | single exact own clip, current grant + channel:manage:clips or editor:manage:clips, temporary link, no batch; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Create Clip From VOD | [x] | T | `twitch-clips.ts` |
| **Conduits** | | | |
| Get Conduits | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| Create Conduits | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| Update Conduits | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| Delete Conduit | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| Get Conduit Shards | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| Update Conduit Shards | [ ] | K | Nincs igazolt forrás; app-szintű Conduit/shard, operator-only |
| **Drops / Entitlements** | | | |
| Get Drops Entitlements | [ ] | K | Nincs igazolt forrás; Drops organizáció/game entitlement |
| Update Drops Entitlements | [ ] | K | Nincs igazolt forrás; Drops organizáció/game entitlement |
| **EventSub REST** | | | |
| Get EventSub Subscriptions | [x] | T | `twitch-eventsub.ts`; exact saját csatorna/stored grant, query nélküli GET és redaktált max. 50 helyi history; nincs generic tenant subscription write, history nem tartós subscription-epoch bizonyíték. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| Create EventSub Subscription | [x] | F | `twitch-eventsub.ts`; általános admin route; managed chat regisztráció más tenantnál szűk T külön |
| Delete EventSub Subscription | [x] | F | `twitch-eventsub.ts`; általános admin route; managed chat regisztráció más tenantnál szűk T külön |
| **Extensions** | | | |
| Get Extension Bits Products | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Update Extension Bits Product | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Get Extensions | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Send Extension Chat Message | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Get Extension Configuration Segment | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Set Extension Configuration Segment | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Get Extension Secrets | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Create Extension Secret | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Get Extension Live Channels | [x] | T | `twitch-discovery.ts` / `catalog-read`; egy nyilvános Extension ID, bounded cursor, szöveges projection, saját tenant grant; nem Get Extensions. [Evidence](../evidence/2026-12-27-twitch-public-extension-catalog.md); valódi provider acceptance [ ] |
| Send Extension PubSub Message | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| Get Released Extensions | [x] | T | `twitch-discovery.ts` / `catalog-read`; egy nyilvános kiadott Extension ID, nincs végrehajtható URL vagy titok; nem Get Extensions. [Evidence](../evidence/2026-12-27-twitch-public-extension-catalog.md); valódi provider acceptance [ ] |
| Set Extension Required Configuration | [ ] | K | Nincs igazolt forrás; Extension tulajdonos/JWT, secrets és write külön biztonsági terv |
| **Games** | | | |
| Get Games | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Get Top Games | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| **Goals** | | | |
| Get Creator Goals | [x] | T | `twitch-insights.ts`; saját goals snapshot |
| **Guest Star / Stream Together** | | | |
| Get Channel Guest Star Settings | [x] | T | `guest-star-read?kind=settings`; exact saját csatorna, read scope, béta eligibility; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md); valódi provider acceptance [ ] |
| Update Channel Guest Star Settings | [x] | T | `guest-star-update` exact POST; saját expected settings, változás-only, browser-source token rotation kizárva; [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); valódi provider acceptance [ ] |
| Get Guest Star Invites | [x] | T | `guest-star-read?kind=invites`; szerver által meghatározott current session, session recheck, read scope, béta eligibility; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md); valódi provider acceptance [ ] |
| Send Guest Star Invite | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| Delete Guest Star Invite | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| Get Guest Star Session | [x] | T | `guest-star-read?kind=session`; exact saját csatorna, read scope, béta eligibility; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md); valódi provider acceptance [ ] |
| Create Guest Star Session | [x] | T | `guest-star-update` exact POST; saját igazolt null session, call-interface/béta eligibility; [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); valódi provider acceptance [ ] |
| End Guest Star Session | [x] | T | `guest-star-update` exact POST; exact current saját session, confirmed end; [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); valódi provider acceptance [ ] |
| Assign Guest Star Slot | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| Update Guest Star Slot | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| Delete Guest Star Slot | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| Update Guest Star Slot Settings | [x] | T | `twitch-guest-star.ts`, exact own session/guest/slot confirmation, both tenant admin surfaces; provider beta eligibility / real acceptance OPEN |
| **Hype Train** | | | |
| Get Hype Train Status | [x] | T | `twitch-discovery.ts` |
| **Moderation** | | | |
| Get VIPs | [x] | T | `twitch-channel-roles.ts` |
| Add Channel VIP | [x] | T | `twitch-channel-roles.ts` |
| Remove Channel VIP | [x] | T | `twitch-channel-roles.ts` |
| Manage Held AutoMod Messages | [x] | T | exact own connected channel, signed AutoMod v2 registration/hold + confirmed allow/deny behind held/extra-read/mod-write stage; `twitch-automod-review.ts`, secondary review UI, no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md) |
| Get AutoMod Settings | [x] | T | `twitch-moderation-controls.ts` |
| Update AutoMod Settings | [x] | T | `twitch-moderation-controls.ts` |
| Get Banned Users | [x] | T | `twitch-moderation.ts` |
| Ban User | [x] | T | `twitch-moderation.ts` |
| Unban User | [x] | T | `twitch-moderation.ts` |
| Get Blocked Terms | [x] | T | `twitch-moderation-blocked-terms.ts` |
| Add Blocked Term | [x] | T | `twitch-moderation-blocked-terms.ts` |
| Remove Blocked Term | [x] | T | `twitch-moderation-blocked-terms.ts` |
| Get Moderated Channels | [x] | T | `twitch-moderation-extra.ts`; saját connected user, `user:read:moderated_channels`, korlátozott lap/cursor, actor/grant újraellenőrzés, nem ír. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| Delete Chat Messages | [x] | T | `twitch-chat-actions.ts` és tenant exact `chat-delete` POST, `moderator:manage:chat_messages`, connected actor/channel, külön single/clear explicit megerősítés, Shared Chat refusal, audited no-retry; provider acceptance OPEN. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| Check AutoMod Status | [x] | T | `twitch-moderation-extra.ts`; szimuláció |
| Get Moderators | [x] | T | `twitch-channel-roles.ts` |
| Add Channel Moderator | [x] | T | `twitch-channel-roles.ts` |
| Remove Channel Moderator | [x] | T | `twitch-channel-roles.ts` |
| Get Shield Mode Status | [x] | T | `twitch-moderation-controls.ts` |
| Update Shield Mode Status | [x] | T | `twitch-moderation-controls.ts` |
| Add Suspicious Status to Chat User | [x] | T | exact own current target + explicit status and scope, extra-read/moderation-write, audit/no retry, shared-chat denied; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Remove Suspicious Status From Chat User | [x] | T | exact own current target + explicit status and scope, extra-read/moderation-write, audit/no retry, shared-chat denied; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Get Unban Requests | [x] | T | `twitch-unban-requests.ts` |
| Resolve Unban Requests | [x] | T | `twitch-unban-requests.ts` |
| Warn Chat User | [x] | T | `twitch-moderation-controls.ts` |
| **Polls** | | | |
| Get Polls | [x] | T | `twitch-polls.ts` |
| Create Poll | [x] | T | `twitch-polls.ts` |
| End Poll | [x] | T | `twitch-polls.ts` |
| **Predictions** | | | |
| Get Predictions | [x] | T | `twitch-predictions.ts` |
| Create Prediction | [x] | T | `twitch-predictions.ts` |
| End Prediction | [x] | T | `twitch-predictions.ts` |
| **Raids** | | | |
| Start a raid | [x] | T | `twitch-account-tools.ts`; exact target, pending/cancel |
| Cancel a raid | [x] | T | `twitch-account-tools.ts`; exact target, pending/cancel |
| **Schedule** | | | |
| Get Channel Stream Schedule | [x] | T | `twitch-channel-schedule.ts` |
| Get Channel iCalendar | [x] | T | own exact broadcaster, sanitized bounded calendar download, current actor/grant; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md) |
| Create Channel Stream Schedule Segment | [x] | T | `twitch-channel-schedule.ts` |
| Update Channel Stream Schedule Segment | [x] | T | `twitch-channel-schedule.ts` |
| Delete Channel Stream Schedule Segment | [x] | T | `twitch-channel-schedule.ts` |
| Update Channel Stream Schedule | [x] | T | `twitch-channel-schedule.ts` |
| **Search** | | | |
| Search Categories | [x] | T | `twitch-broadcast.ts` |
| Search Channels | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| **Streams** | | | |
| Get Streams | [x] | T | `twitch-insights.ts`; saját stream snapshot; teljes directory F |
| Get Followed Streams | [x] | T | `twitch-discovery.ts`; saját account, user:read:follows, lapozás; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md) |
| Get Stream Key | [ ] | K | Nincs igazolt forrás; stream key: csak explicit szükség esetén, secret |
| Get Stream Markers | [x] | T | `twitch-account-tools.ts`; saját legutóbbi VOD; markerolvasás és VOD-ownership, `account-read` GET, külön `user:read:broadcast` vagy meglévő `channel:manage:broadcast`; idegen/video-ID filter F. [Lokális evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md); élő acceptance [ ]. |
| Create Stream Marker | [x] | T | `twitch-broadcast.ts` |
| **Subscriptions** | | | |
| Get Broadcaster Subscriptions | [x] | T | `twitch-audience.ts`; saját csatorna; 2026-12-11 free trial typed optional flag, both private admin shells, missing ≠ paid, [Evidence](../evidence/2026-12-27-twitch-subscription-trials.md) |
| Check User Subscription | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; typed optional free trial, private own result only; [Evidence](../evidence/2026-12-27-twitch-subscription-trials.md) |
| **Teams** | | | |
| Get Teams | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Get Channel Teams | [x] | T | `twitch-discovery.ts` / `catalog-read` exact own/public bounded; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| **Users** | | | |
| Get Authorization By User | [x] | T | `authorization-read?kind=own`; saját app-lokális scope metszet, nincs új OAuth. [Evidence](../evidence/2026-12-27-twitch-local-authorization-diagnostic.md); valódi provider acceptance [ ] |
| Get Users | [x] | T | `twitch-discovery.ts`; célzott raid/shoutout lookup; teljes batch keresés F |
| Update User | [x] | T | `twitch-account-tools.ts` / `account-update` own, explicit confirm/exact readback/CAS, no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md) |
| Get User Block List | [x] | T | `twitch-account-tools.ts`; saját személyes blokklista, `account-read` GET és lapozás; `user:read:blocked_users` vagy meglévő `user:manage:blocked_users`; blokk írás továbbra F. [Lokális evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md); élő acceptance [ ]. |
| Block User | [x] | T | `account-blocks`; saját személyes blokklista, pontos cél és állapot, külön megerősítés. [Evidence](../evidence/2026-12-27-twitch-personal-account-blocks.md); valódi provider acceptance [ ] |
| Unblock User | [x] | T | `account-blocks`; saját személyes blokklista, pontos cél és állapot, külön megerősítés. [Evidence](../evidence/2026-12-27-twitch-personal-account-blocks.md); valódi provider acceptance [ ] |
| Get User Active Extensions | [x] | T | `extension-read?kind=active`; saját user token, hét hely (3 panel, 1 overlay, 3 component), nem látható hely nem igazoltan üres; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md), [aktuális slot proof](../evidence/2026-12-27-twitch-third-component-slot.md); valódi provider acceptance [ ] |
| Update User Extensions | [x] | T | `extension-update` exact POST; látható aktív slot kikapcsolása/cseréje, version/installed/current recheck, eltérő ID csak 7 látható aktív slotnál (2026-12-14 provider változás: 3 panel, 1 overlay, 3 component); üres/rejtett hely aktiválása nincs; [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); valódi provider acceptance [ ] |
| Get User Extensions | [x] | T | `extension-read?kind=installed`; saját user token + read scope; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md); valódi provider acceptance [ ] |
| **Videos** | | | |
| Get Videos | [x] | T | `twitch-content-library.ts`; saját VOD; globális lista F |
| Delete Videos | [x] | T | `vod-delete`; egyetlen saját VOD, tételes előnézet és célhoz kötött megerősítés. [Evidence](../evidence/2026-12-27-twitch-owned-vod-delete.md); valódi provider acceptance [ ] |
| **Whispers** | | | |
| Send Whisper | [x] | T | `whisper-send` exact preview + POST, saját fiók, külön scope és kézi címzett/üzenet megerősítés, 204 nem kézbesítési bizonyíték. [Evidence](../evidence/2026-12-27-twitch-manual-whisper.md); valódi provider acceptance [ ] |

**Továbbviteli szabály minden Helix sorhoz:** [ ] exact-scope/role/capability registry, [ ] paraméter- és pagination/limit matrix, [ ] célzott UI (vagy operator-only gate indoka), [ ] server-side site/actor/host/connection epoch + role revoke before/after, [ ] happy + forbidden + stale/revoked + timeout/429/unknown teszt, [ ] mock és valódi Worker ingress/D1, [ ] exact-source release smoke, [ ] valódi jogosult Twitch provider acceptance. Ha a Twitch API nem ad hozzáférést vagy a fiók nem eligible, külön BLOCKED/UNSUPPORTED, nem hamis PASS. K csak product-értelmes jogosult fejlesztői munkafelületre kerül; streamkulcs, Extension secret/JWT és app-szintű művelet normál creator UI-ban tiltott. A 20 K művelethez külön implementációs/biztonsági terv (vagy dokumentált, elfogadott non-applicable döntés) szükséges, az összes API-célból nem törölhetők hallgatólagosan.

###### C. A teljes hivatalos EventSub katalogizálása — külön az API REST-től

A [hivatalos EventSub reference](https://dev.twitch.tv/docs/eventsub/reference/) alapján rögzített kanonikus leltár 83 dokumentációs eseménybejegyzést tartalmaz a külön v2 változatokkal együtt; ez nem 83 külön REST endpoint. **24/83 [x]** ellenőrzött adapterforrás, **59/83 [ ]** további vagy régebbi verzióbejegyzés. A [x] kizárólag forrásszintű státusz, nem azonos a külön review-only tárolás, valós provider grant, tenant és managed runtime éles elfogadásával. Szükség esetén dokumentált superseded verzió (v1 helyett v2) elfogadható, nem kell elavult duplikált előfizetést létrehozni. Minden eventnél az adott Twitch-verziót külön ellenőrizni kell. Az aláírt managed chat ingress nem jelent automatikus managed provider-event parityt. Webhook revocation message handling nem egyenértékű a user.authorization.revoke külön subscriptionnel.

| Esemény / dokumentált változat | Forrás | Verzió / secondary | Adapter vagy nyitott cél |
|---|---|---|---|
| **AutoMod** | | | |
| AutoMod Message Hold | [ ] | OPEN | Verzióaudit: újabb változat preferált, régi csak indokolt kompatibilitáshoz |
| AutoMod Message Hold V2 | [x] | v2 / T | `twitch-automod-review-eventsub.ts`; exact secondary host, signed registration generation/current grant receipt and stage, no live acceptance; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md) |
| AutoMod Message Update | [ ] | OPEN | Verzióaudit: újabb változat preferált, régi csak indokolt kompatibilitáshoz |
| AutoMod Message Update V2 | [x] | v2 / T | `twitch-automod-review-eventsub.ts`; exact secondary host, signed registration generation/current grant receipt and stage, no live acceptance; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md) |
| AutoMod Settings Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| AutoMod Terms Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Channel** | | | |
| Channel Ad Break Begin | [x] | v1 / F | 0084 review-only candidate: private bot signed duration/automatic observation, exact receipt + scope/epoch fence; no ad start; [Evidence](../evidence/2026-12-27-chatbot-ad-break-eventsub.md). Production schema, consent, live and managed parity OPEN |
| Channel Bits Use | [x] | v1 / F | 0080 review-only saját-bot signed, built-in Power-up aggregate, Cheer/custom overlap excluded; [Evidence](../evidence/2026-12-26-twitch-chatbot-power-eventsub.md). Production schema, grant és managed acceptance OPEN |
| Channel Cheer | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Channel Custom Power-ups Redemption Add | [x] | v1 / F | 0080 review-only saját-bot signed exact redemption, free broadcaster amount=0, no identity/revenue inference; [Evidence](../evidence/2026-12-26-twitch-chatbot-power-eventsub.md). Production schema, grant és managed acceptance OPEN |
| Channel Follow | [x] | v2 / F | `chatbot-provider-events.ts`; scoped moderator grant |
| Channel Raid | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Shoutout Create | [x] | v1 / F | 0085 review-only signed outgoing observation, owner-as-moderator condition, counterpart + viewer count, no auto-shoutout; [Evidence](../evidence/2026-12-27-chatbot-shoutout-eventsub.md). Production/managed acceptance OPEN |
| Shoutout Received | [x] | v1 / F | 0085 review-only signed inbound observation, separate occurrence and scope/connection fence; same evidence. Production/managed acceptance OPEN |
| Channel Subscribe | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Channel Subscription End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Subscription Gift | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Channel Subscription Message | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Channel Update | [x] | v2 / F | `twitch-eventsub.ts`; csatornastátusz, tenant exact current grant/host atomic admission + redaktált inventory/history GET, 0074 staged durable correlation candidate, flag OFF; real D1 deployment/legacy recreation, secondary create/delete továbbra OPEN. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| Channel VIP Add | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel VIP Remove | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Channel Moderation** | | | |
| Channel Ban | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Moderate | [ ] | OPEN | Verzióaudit: újabb változat preferált, régi csak indokolt kompatibilitáshoz |
| Channel Moderate V2 | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Moderator Add | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Moderator Remove | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Shield Mode Begin | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Shield Mode End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Suspicious User Message | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Suspicious User Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Unban | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Unban Request Create | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Unban Request Resolve | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Warning Acknowledgement | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Warning Send | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Channel Points** | | | |
| Channel Points Automatic Reward Redemption Add | [ ] | OPEN | Verzióaudit: újabb változat preferált, régi csak indokolt kompatibilitáshoz |
| Channel Points Automatic Reward Redemption Add V2 | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Points Custom Reward Redemption Add | [x] | v1 / F | `chatbot-provider-events.ts`; saját-bot flow; managed paritás OPEN |
| Channel Points Custom Reward Redemption Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Points Custom Reward Add | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Points Custom Reward Remove | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Points Custom Reward Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Charity** | | | |
| Charity Donation | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Charity Campaign Progress | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Charity Campaign Start | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Charity Campaign Stop | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Chat / Shared Chat** | | | |
| Channel Chat Settings Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat Clear | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat Clear User Messages | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat Message | [x] | v1 / T | `twitch-chatbot-eventsub.ts`; managed signed ingress/regisztráció |
| Channel Chat Message Delete | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat Notification | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat User Message Hold | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Chat User Message Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Shared Chat Session Begin | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Shared Chat Session End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Shared Chat Session Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Conduit** | | | |
| Conduit Shard Disabled | [ ] | OPEN | Külön opt-in: app/developer jogosultság |
| **Drops** | | | |
| Drop Entitlement Grant | [ ] | OPEN | Külön opt-in: app/developer jogosultság |
| **Extension** | | | |
| Extension Bits Transaction Create | [ ] | OPEN | Külön opt-in: app/developer jogosultság |
| **Goal** | | | |
| Goal Begin | [x] | v1 / F | 0087 review-only signed aggregate goal observation, exact own grant and receipt; no goal write. [Evidence](../evidence/2026-12-27-chatbot-creator-goals.md). Production/managed acceptance OPEN |
| Goal End | [x] | v1 / F | 0087 review-only signed aggregate goal observation, exact own grant and receipt; no goal write. [Evidence](../evidence/2026-12-27-chatbot-creator-goals.md). Production/managed acceptance OPEN |
| Goal Progress | [x] | v1 / F | 0087 review-only signed aggregate goal observation, exact own grant and receipt; no goal write. [Evidence](../evidence/2026-12-27-chatbot-creator-goals.md). Production/managed acceptance OPEN |
| **Guest Star** | | | |
| Channel Guest Star Guest Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Guest Star Session Begin | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Guest Star Session End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Guest Star Settings Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Hype Train** | | | |
| Hype Train Begin | [x] | v2 / F | `chatbot-provider-events.ts`; aggregate flow |
| Hype Train End | [x] | v2 / F | `chatbot-provider-events.ts`; aggregate flow |
| Hype Train Progress | [x] | v2 / F | 0086 review-only monotonic aggregate snapshot with total/level/goal/progress/shared flag, signed exact private-bot scope/connection fence, no contributor identity; [Evidence](../evidence/2026-12-27-chatbot-hype-progress.md). Production/managed acceptance OPEN |
| **Poll** | | | |
| Channel Poll Begin | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Poll End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Poll Progress | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Prediction** | | | |
| Channel Prediction Begin | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Prediction End | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Prediction Lock | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Channel Prediction Progress | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| **Stream** | | | |
| Stream Offline | [x] | v1 / F | `twitch-eventsub.ts`; státusz + chatbot-provider-events; same-grant/host atomic receipt és redaktált inventory GET tenant stage; 0074 staged registry/epoch correlation candidate; éles schema/flag/legacy recreation és tenant regisztráció külön. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| Stream Online | [x] | v1 / F | `twitch-eventsub.ts`; státusz + chatbot-provider-events; same-grant/host atomic receipt és redaktált inventory GET tenant stage; 0074 staged registry/epoch correlation candidate; éles schema/flag/legacy recreation és tenant regisztráció külön. [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md) |
| **User** | | | |
| User Authorization Grant | [ ] | OPEN | Külön opt-in: app/developer jogosultság |
| User Authorization Revoke | [ ] | OPEN | Külön opt-in: app/developer jogosultság |
| User Update | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |
| Whisper Received | [ ] | OPEN | OPEN: exact subscription + handler + UI/flow mapping |

**EventSub elfogadás:** subscription type+version/condition exact, webhook aláírás raw bytes, secret rotáció, challenge/revoke és timestamp/replay, delivery + business dedup, idempotens event→action, bounded queue/retention/payload, host/site/broadcaster/bot/actor/current grant fence, Shared Chat origin, grant revocation és reconnect. A v2 és előd verziókat nem számoljuk kétszer implementációs győzelemnek. Webhook az első mód; külön WebSocket transport reconnect/keepalive és app-operator Conduit/shard health, terhelési/failover teszt, ingyenes kapacitás; sosem kerül user token vagy callback secret admin logba. A Twitch hivatalos [chat](https://dev.twitch.tv/docs/chat/) és [scope](https://dev.twitch.tv/docs/authentication/scopes/) előírása szerint szükséges minimumot kérünk, a bot-verifikáció és a monetizációs/béta jogosultság a provider döntése.


###### D. Versenytársak és új felhasználói bizonyíték — követelmény, nem marketingállítás

A december 6-i auditot bővíti; a hivatalos termékdokumentáció előnyöket és funkciómintákat igazol, a közösségi beszélgetések egyedi, önbevallásos beszámolók. Nem reprezentatív minta, nem piaci részesedés vagy az adott szolgáltató hibaaránya. A SANCI akkor lesz bizonyíthatóan jobb, ha az alábbi feladatok ugyanazzal a tesztforgatókönyvvel mérhetően egyszerűbbek, megbízhatóbbak és biztonságosak. Nem másolunk konkurens UI-t, brandet vagy kódot; az eltérő desktop architektúra miatt Firebot/Mix It Up funkcionális referencia, nem automatikus függőség.

| Referencia (2026-12-08) | Funkcionális erősség / tanulság | SANCI követelmény és mérhető hiány |
|---|---|---|
| [Nightbot setup](https://docs.nightbot.tv/setup), [timerek](https://docs.nightbot.tv/control-panel/timers), [regulars](https://docs.nightbot.tv/control-panel/regulars), [giveaway](https://docs.nightbot.tv/control-panel/giveaways) | Kevés lépésű felhőbot, testreszabható parancs, kivételek, timing és sorsolás | P0 egy végigvezetett setup és pontos diagnosztika; P1 szerepkörös chatből admin (add/edit/disable, csak verified actor + revision CAS + audit; jóváhagyott csoport); közérthető public command list; unique-winner policy. |
| [StreamElements](https://docs.streamelements.com/getting-started), [chatbot modulok](https://docs.streamelements.com/chatbot/modules), [loyalty](https://docs.streamelements.com/loyalty), [migráció](https://docs.streamelements.com/getting-started/importing) | Parancs/timer, modulok, hűség, store, queue, alert, overlay összefügg | P1 meglévő közösség/loyalty/overlay egy adatforráson, központi bot parity; admin+chat+public+overlay összehangolt nyugta; import/export, saját brand, mini-game csak veszteség nélküli, nem fogadási funkció. |
| [Streamer.bot](https://docs.streamer.bot/guide/core), [actions](https://docs.streamer.bot/guide/core/actions) | Események, változók, queue és összetett akció | P1/P2 típusos event→feltétel→action, nyugtázott sor és megszakítás; per-event variable picker, advanced editor magyarázza a nem elérhető változót. Webes Workerben bounded action, desktop/OBS külön adapter. |
| [Firebot parancs](https://docs.firebot.app/v5/core/commands), [effects](https://docs.firebot.app/v5/core/effects), [setups](https://docs.firebot.app/v5/core/setups), [restrictions](https://docs.firebot.app/v5/core/restrictions) | Egyszerű/haladó szerkesztés, alparancs, feltételes effektek és csomagolt beállítások | P1 veszteségmentes simple/advanced nézetváltás (unsupported elemet nem töröl); függőségmanifest és preview; későbbi role/scoped reusable macro, typed variable és action trace. |
| [Mix It Up parancsok](https://dev.site.mixitupapp.com/docs/features/commands/chat-commands), [várakozó action](https://dev.site.mixitupapp.com/docs/features/actions/wait-action), [widgets](https://dev.site.mixitupapp.com/docs/features/overlays/overlay-widgets), [közösségi minták](https://dev.site.mixitupapp.com/community/commands) | Haladó streamvezérlés, soros hatások, quote/counter, check-in, widgetek | P1 gyors session preset, számláló és idézettár; P2 késleltetés, stream-event/action queue, opt-in TTS és widget preview; biztonságos kész csomagok és később moderált közösségi katalógus. |
| [Fossabot](https://docs.fossabot.com/), [ping](https://docs.fossabot.com/commands/default/ping/), [parancskezelés](https://docs.fossabot.com/commands/default/delcmd/), [settitle](https://docs.fossabot.com/commands/default/settitle/) | Gyors mod feladatok és célzott parancsok | P1 szűkített !ping (tényleges round-trip csak igazolt nyugtával), !title/!game asszisztált szerkesztés, moderátori műveletek exact role/capability fence; külső URL-fetch és kódfuttatás nem alapfunkció. |

**Új, konkrét felhasználói tapasztalatokból levezetett elfogadási pontok:**

- [Nightbot időzítők ütközése, 2024-03](https://community.nightdev.com/t/timers-not-working/1534652690028691496): kis chataktivitás és azonos időablakba eső timerek félreérthetők. Követelmény: együttes következő 60 perces timeline, szükséges/tényleges chataktivitás ablak és várható ütközés; 10 azonos esedékességű timer nem küld egyszerre és mindegyikhez konkrét kihagyás/halasztás ok. Alap kisstreamer preset, spamterhelés nem nő.
- [Nightbot giveaway fairness, 2026-11-13](https://community.nightdev.com/t/giveaway-fairness-concerns/1570765672466743416): ismétlődő nyertesek miatt bizalmatlanság; a szolgáltatói válasz szerint független húzásnál ez normális és az entry-reset törli az előző winner állapotot. Követelmény: nyertesek kizárása explicit szabály, külön „újrahúzás megtartott nevezőkkel” és „új esemény”, lezárt nyerteslista/algoritmus és nevezőszám igazolása személyes adatszivárgás nélkül; azonos dupla delivery nem húz újra. Nem állítjuk, hogy a versenytárs véletlengenerátora hibás.
- [Visszatérő Nightbot alkotó, 2026-10-26](https://community.nightdev.com/t/new-twitch-name-and-nightbot-commands-are-gone/1564297313218994266): hosszú inaktivitás után elveszett parancsokat keresett, közösségi válasz inaktív account tisztítást említ. Követelmény: változó login/display name nem új site vagy új owner (stable Twitch ID); konfiguráció megőrzése reconnect alatt, átlátható adatretention/törlés előzetes jelzéssel és titokmentes export; 2 tenant azonos login-szerű névvel sem keveredik. Nem ígérünk korlátlan ingyenes tárolást.
- [Shared Chat moderáció, 2025-10](https://community.nightdev.com/t/bot-is-banning-other-bots-while-using-shared-chat/1534657106756505742): bejelentett idegen csatornás moderátori/bot link timeout, a válasz a source-chat filter kikapcsolása. Követelmény: local source default, külön engedélyezett shared target, a peer csatorna moderátorát nem tekintjük saját moderátornak, idegen üzenetre nincs automatikus szankció/loyalty; két peer/shard és botloop regresszió.
- [Discord eredetdiagnosztikai panasz, 2026-12](https://community.nightdev.com/t/false-reports-of-accounts-not-connected-to-server/1578197508675338381): a bejelentő nem tudta azonosítani a spamjelzés eredetét; ez nem igazolt szolgáltatói hiba. A jövőbeli Discord adapterre is alkalmazandó: csatorna/site/event/rule/revision és pontos forrásazonosítás redaktálva, nem nyers chat archiválása, téves riasztás javítása és auditálható szabályszünet. Twitch P0 diagnosztika ugyanezt a modellt használja.
- [r/Twitch botválasztási beszélgetés, 2024-09](https://www.reddit.com/r/Twitch/comments/1fn1cme): eltérő preferenciák az egyszerű webbot és kifinomult helyi eszközök között, anti-spam és nézői interakció hasznos. Termékdöntés: kezdő setup mért idejét és mod feladat sikerességét javítani, haladó funkció opt-in. Helyi OBS adapter csak később és explicit permission; felhő és Twitch kiesés külön jelzés, export/restore, nincs uptime-garancia.
- [SE hibakeresés](https://docs.streamelements.com/chatbot/troubleshooting), [Nightbot hibakeresés](https://docs.nightbot.tv/troubleshooting): dokumentált csatorna-/mod-/ban-/cooldown-/timerfüggőség. Követelmény: a „nem válaszol” problémára egy feladatspecifikus javítási út, reason code, legutóbbi igazolt időpont és újraellenőrzés; nem a teljes OAuth kapcsolat újrakötése az egyetlen megoldás. A felhasználó (SANCI első tenant) ténylegesen is tapasztalt visszatérő auth hibát, ezért P0.

###### E. Függőségi sorrend és folyamatos végrehajtási állapot (INT-011)

Az alábbiak a régi OPEN sorok összevont, egymásra épülő munkacsomagjai. Nem új globális kurzor, nem új feature-ID. Az első nyitott, nem blokkolt szelettel kell haladni, nem a legizgalmasabb új funkcióval. Egy független natív Twitch vagy UI rész párhuzamosan vihető, nem ütköző fájlkörrel. Minden work batch előtt friss HEAD, konkrét érintett checklist-sorok és tárolt source/test/production evidence; egy integráló sorrend, normal fast-forward. A már igazolt forrást nem implementáljuk újra; a következő hiányzó oszlopot javítjuk. A kipipált [x] forrás mellett a production acceptance külön [ ] marad.

| Sorrend | Nyitott blokk | Exit gate |
|---|---|---|
| P0.1 **KÖVETKEZŐ dependency-ready szelet** | [x] saját/provider aktivitási idővonal redaktált 24 órás nyugtákkal és másodlagos managed-only health projection; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] közös parancskiadás exact persisted control tuple emergency pause, draft/correlation hiba esetén, két tenant + actor race és health shortcut; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] timer-only emergency pause, hibás draft/correlation, külön runtime és D1 concurrent actor/activation fence; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [x] mindkét adminban a tárolt törlési nyugták külön megjelenítése (függő/igazolt/bizonytalan/blokkolt), 24/48 órás ellenőrzött számlálók, elavult diagnosztikai válasz eldobása; a diagnosztikai API záró exact release+actor SELECT ellenőrzése; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-diagnostics-parity.md); [x] közös szintetikus piszkozatpróba mindkét adminban (parancsválasztó, mintaszerep/adásállapot, közérthető döntés, moderáció/időzítő/folyamat elkülönítve, elavult válaszok és flow trace törlése), időrendbe egyesített redaktált activity minta forrás/típus/állapot/idő/keresés szűrőkkel, tenant lifecycle és bounded no-refetch; [Evidence](../evidence/2026-12-08-twitch-chatbot-onboarding-activity-facets.md); [x] közös registration/moderator/command/timer/diagnostics és health/moderation UI session-lifecycle fence mindkét adminban (kemény munkaterület-invalidáció/pagehide/aktuális hozzáférésmegtagadás, régi GET/POST eredmény és finalizer eldobása, consent reset, nincs automatikus ismétlés; scope-hiány külön, helyi drift esetén exact emergency pause megmarad); [Evidence](../evidence/2026-12-08-twitch-chatbot-recovery-workspace-lifecycle.md); [x] biztonságos, kézzel másolható, allowlistelt helyi hibajelentés (mindkét admin, csak állapot és összesítés, privát adat kizárva a másodlagos tenantnál, explicit clipboard/fallback, refresh/hiba/workspace invalidáció fence); [Evidence](../evidence/2026-12-08-twitch-chatbot-support-summary.md); [ ] teljes valódi beüzemelési szimuláció és teljes activity/élő provider acceptance; tényleges reconnect / további célzott pause, tenant-safe health. [x] helyi setup-reason és teendő (külön saját/közös bot, nincs élő bizonyíték); [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) Párhuzamosan, ha az izolált tesztek készen állnak: az F → T read-only Helix szelet (public catalog és saját/followed) egyenként pontos allowlist és UI; [x] exact own single clip download és iCalendar + text-only global emotes/badges, stage/actor/host/grant fence, UI; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md). [x] saját marker + személyes blokklista, scope/tenant/pagination fence és admin UI; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md); [x] CCL/cheermotes/saját követett csatornák és adások exact read-only route, scope/actor/tenant/cursor fence és UI; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [x] exact saját telepített/aktív bővítmények és Stream Together beállítások/munkamenet/meghívások (GET-only, tenant/actor/grant/session fence, explicit admin UI); [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md) | [x] redaktált managed receipt-idővonal két tenant, grant/actor revocation és capped query; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); Két külön teszt-tenant ugyanazon parancsazonosítóval, role/host/grant revocation, expired token, reconnect, broken webhook, blocked capability, egyik tenant pause nem érinti a másikat; keskeny mobil és hibát megmagyarázó UI. Az első tényleges provider próba majd külön. |
| P0.2 | [x] native moderated channels directory + exact single-delete/clear route/UI, célzott scope és confirmation/audit/Shared Chat no-retry; [x] szintetikus rule lab (várt/eltérő találat, role/exemption/history, no sanction); [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] secondary exact held AutoMod route/UI, saját signed hold/update v2 registration, optional manage scope, explicit allow/deny, audit/no retry; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] native suspicious status exact lookup/add/remove own confirmed route + UI, scope/role/grant/no-retry, shared-chat denied; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] exact signed managed single-delete backend jelölt, explicit activation consent, current-grant/actor/host/receipt CAS, deterministic phrase only, no escalation/no retry, két-tenant teljes helyi Worker/Workerd D1, külön OFF flag + allowlist; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] hosted CI/diagnosztikai UI és valódi provider acceptance, suspicious EventSub, managed moderation enforce külön opt-in; Shared Chat event és szabályfence. | A dry-run csak diagnosztika; valódi sanction explicit mode/capability, bounded/escalation, provider current exact user/channel, no peer/global ban, mock+signed ingress és negatív tesztek; log ok és feloldás. |
| P0.3 | [x] native EventSub saját inventory GET-only tenant stage, bounded/redacted history, callback same-epoch atomic receipt, grant/host/expiry/replay recheck; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] 0074 review-only candidate: native exact subscription ID + OAuth connection epoch, per-attempt HMAC, create/challenge two-way correlation, atomic receipt, signed revoke/exact delete, current-provenance history; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] 0074 actual bundled signed Worker+Workerd D1 rehearsal két tenant + legacy OFF/missing schema, first-site challenge-only exact unknown-create read-only recovery backend; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] first-site explicit unknown-create recovery UI és unknown-delete exact ID/type/version/callback provider GET reconciliation, csak igazolt üres exact lookup esetén absent, same-epoch terminal blocked, no retry/recreate; disposable Workerd D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] 0074 kézi review és production acceptance (flag jelenleg OFF), legacy/terminal recreation, live provider, secondary mutation és revoke lifecycle, chat settings/delete/notification/shared-chat, utána moderate/role/warning és vitális reward/poll/prediction esemény; a C sorok szerint. | A változás megjelenik az érintett adminban/flow-ban; duplicate/late/foreign/replayed esemény nem ismétel write-ot; disconnect leállítja a célt, nem az összes botot. |
| P1.1 | [x] review-gated saját `!sor` target és viewer-position/status read-only, real signed Worker + D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] exact saját managed `!kor`/`!kilep` join/leave, atomikus állapot/receipt és no retry, valós Workerd D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] mindkét adminban own round target picker és explicit read/preview/recheck, disabled-only command draft; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] exact saját queue next/pause/resume, no participant reset, current grant/head/version/actor CAS, külön flag OFF, két tenant UI/D1; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [ ] külön runtime opt-in, managed giveaway + opt-in public/overlay, meglévő loyalty és viewer reward közös domain; quotes/counters/regulars, safe mini engagement. | Néző visszajelzést kap, nyertes/queue hely egy hiteles forrás; no duplicate redeem, winner reset expliciten eltér, privacy/retention. Két site, 0 közös id ütközés. |
| P1.2 | [ ] Timer/parancs/FAQ erősítés, import/export és release diff/restore minden tenantnak, moderator chat CRUD, preset és változópaletta; ütemezési ütközés és aktivitásérték. | 10 timer timeline, DST/restart, hibás változó, alias collision, safe portable import only draft, actor/capability/lease; nincs automatikus aktiváció. [x] külön secondary tenant helyi Nightbot/SE-kompatibilis disabled import és ütközés/invalidáció teszt; [x] 10 timer fair ütközés, megosztott lease/spacing és tenant-izoláció; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md); [x] V1 safe portable parancs/timer/FAQ/warn-rule disabled draft, dependency remap, collision és file/revision fence; [x] 1–5 teljes szavas literal GYIK; [x] explicit több-tenant read-only 7 napos schedule preview, korlátos calendar page, DST/50s collision és sample feltételek; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [x] HU disabled essentials pack + secondary category/tag authoring; [x] exact adáscím timer feltétel, final SQL race-fence és UI; [Evidence](../evidence/2026-12-08-twitch-chatbot-moderation-eventsub-queue.md); [x] opcionális típusos argumentum-policy (max. 10, word/integer/choice, mindkét admin preview/draft-only, saját/közös runtime validálás költség előtt, timer/V1 portable kizárás); [Evidence](../evidence/2026-12-08-twitch-chatbot-activity-automod-community.md); [x] V2 typed portability, legacy V1 megtartása, exact helyi preview/apply, két tenant és runtime semantic parity; [Evidence](../evidence/2026-12-08-twitch-chatbot-tenant-controls-portable-v2.md); [x] V3 closed local managed keyword DAG dependency manifest, V1/V2 kompatibilitás és új ID, disabled-only all-or-none; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [x] exact kéttokenes ingyenes reply-only subcommand (root/alias collision, két tenant és runtime/preview parity, offline draft, flow/timer/portable gate); [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); [ ] további subcommand képességek, flow/dependency portability és élő acceptance |
| P1.3 | [x] 10 további exact F → T rész: chat color / emote set / games / top games / search channels / teams / channel teams / subscription read, exact own profile + chat color confirmed write; két tenant és explicit target/scope/stage/actor/grant; [Evidence](../evidence/2026-12-08-twitch-chatbot-flow-lifecycle-recovery.md); [x] 5 exact F → T olvasás: installed/active extensions, Guest Star settings/session/invites; saját account token, current session recheck, két tenant + scope/stage/actor/grant, explicit UI; [Evidence](../evidence/2026-12-08-twitch-tenant-extensions-guest-star-reads.md); [x] 4 F → T exact saját confirmed write: látható aktív Extension csere/kikapcsolás (külön hidden-slot korlát), Stream Together settings/session create/end; négy stage, actor/grant, stale snapshot, provider no CAS/no retry, UI és két tenant; [Evidence](../evidence/2026-12-09-twitch-tenant-extensions-guest-star-writes.md); [ ] Natív Helix F → T további, írható capability tranche (account/profile/content, roles/permissions, Guest Star vendég/invite/slot, extensions további activation/install, authorized whispers); API-scope és monetizációs/béta availability. | Minden B-sorhoz scope/role + minimal site-bound target, exact UI, write-confirm, uncertain no retry, read/modify más tenant NEM. Béta és developer művelet külön gated. |
| P1.4 | [ ] Managed provider flow/action queue; P0-ban bevezetett event handlerből explicit trigger/action, közös OBS/pub widget és saját natív reward/event. | Typed event variables, dependency manifest, bounded retries csak safe read, action dedup, queue fairness, pause/cancel, per-target result, OBS sound test. |
| P1.5 **külön feltételes kapu** | [x] 0071/0072 teljes helyi signed Worker+D1 rehearsal: hold/sent/dropped/unknown, audited review, recovered epoch és tenant fence; [Evidence](../evidence/2026-12-08-twitch-chatbot-portability-timeline.md); [ ] éles review-only migration acceptance; nem állítjuk be automatikusan. [x] private self-balance hold fix helyi SQL és Workerd D1 teszttel; [Evidence](../evidence/2026-12-08-twitch-chatbot-parallel-next.md) | Külön migration proof, review/ambiguous/recovered epoch és ledger megőrzés, explicit approval/flag/tenant opt-in, no real debit before gate. Nem akadályozza a nullaköltséges botot és más nyitott munkát. |
| P2.1 | [x] forrásszintű, külön 0088 review-only idézetgyűjtemény: saját Creator, exact revision/CAS, szó szerinti szöveg, admin create/update/archive/restore/delete, quota és két-tenant mobil felület; [Evidence](../evidence/2026-12-27-community-quote-library.md). [x] külön kapuzott központi idézetparancs forrás: 1–20 explicit UUID/revízió, helyi kikapcsolt piszkozat, korlátozott véletlen választás és exact send CAS, nincs szövegmásolat; [Evidence](../evidence/2026-12-27-chatbot-quote-command.md). [x] külön own/private bot idézetparancs forrás: önálló readiness, módhoz kötött proof, durable outbox utáni exact idézetleolvasás és final fence, két-tenant SQLite és aláírt Workerd próbák; [Evidence](../evidence/2026-12-27-chatbot-private-quote-command.md). [ ] Éles tárolási, private/managed runtime és provider/account acceptance. [ ] Haladó engagement, media-request, state/counter/quote, event-action csomagok, stream session presets és többplatformos/OBS/hotkey adapter; elérhető B/C capability-k. | Kódmentes simple/advanced, preview, export, biztonságos újraelőállítás, no arbitrary code/URL, no real-money betting, plugin/licenc review, free quota. |
| P2.2 | [ ] Operator/developer K-műveletek: Conduit és transport, Drops és Extension, analytics report és Stream Key biztonsági terv; fennmaradó C esemény és verzió. | Jogosult fejlesztői app/owner resource, explicit policy és provider review, quota/cost, credentials kizárólag server-side; dokumentált, elfogadott non-applicable ha nincs jogosultság/értelmes termékhasználat. Nem automatikus operator művelet tenant kérésre. |
| P3 | [ ] Végső ellenőrzés: teljes API/Events katalogizált sorok acceptance vagy igazolt account-ineligible/non-applicable állapot, két valódi Twitch-fiók és csatorna külön, moderátori szerepek, visszavonás, hosszú adás/reconnect, valódi OBS, mobil/desktop, három kezdő béta alkotó. | Minden releváns pozitív/negatív teszt, exact-SHA CI és Worker smoke és költségkapu. Az előző 49.7.A használhatósági cél: legalább 2/3 kezdő 10 percen belül önálló próba (külső consent várakozás külön), átlagos kezelési kattintások/hibák és összehasonlított Nightbot/SE feladat; csak mért adat után nevezhető jobbnak. |

**Kötelező folyamatos pipálás:** minden további INT-011 fejlesztés a fenti táblákban frissíti a konkrét sor forrásjelét, szükség esetén F→T, és a következő nyitott munkaszeletet; a forrás, automatizált PASS (tesztfájl/parancs/SHA/eredmény), runtime flag + pontos release, és élő acceptance külön állapot. Amennyiben egy tétel ténylegesen teljesül, a nyitott acceptance mellé [x] csak releváns bizonyítékkal kerülhet. A sorban rögzíteni kell a bizonyítékfájl vagy pontos commit linkjét; a már lezárt tesztet nem futtatjuk redundánsan változatlan inputon. A B/C listát hivatalos Twitch changelog és API-reference változásakor frissítjük: új, deprecated, removed, version change, scope change; ne számoljuk kétszer a már lecserélt endpointot. A teljes INT-011 a részpipák ellenére OPEN, míg a kanonikus acceptance lezárása nincs. Minden futás a releváns INT-011 munkacsomag alapján halad, a költség 0 Ft, sem fizetős upgrade, sem véletlen provider/tenant mutation nem megengedett. A meglévő automatikus fejlesztési ütemek ebből az egy kanonikus checklistből válasszanak, ne hozzanak létre eltérő roadmapet.

**2026-12-08 audit ellenőrzése:** a pontos source HEAD-ről 24 célzott Node regressziós tesztfájl, 314/314 PASS (az első kísérlet hiányzó entities dependency miatt 192 PASS/1 betöltési FAIL; npm ci --no-audit --no-fund --ignore-scripts utáni teljes ismétlés PASS). Ez nem provider acceptance, nem friss hosted CI vagy production deployment.

A közben érkezett `28937d257de5196608363a4821f8b682e96e9a79` Editor-kommitot normál fast-forwarddal megőriztük; az INT-011 adapter/tenant/bot/UI forrás nem változott, a 314 teszt az audit bemeneti SHA-ján futott. Újraellenőrizve a 13-fájlos kanonikus terv, 396 mapping, 17/17 plan-contract, traceability és aktívpont-audit PASS; az oversized master változatlan blob `a700bfcc36261f08c361942398b7723b605921b4` (2 245 483 byte).

#### 49.7.B. YouTube Studio — natív csatorna-arculat és teljes csatornakezelés (2026-12-09; tulajdonosi döntés)

**SPEC ONLY / OPEN / NOT CERTIFIED.** A tulajdonos a csatorna tényleges YouTube-megjelenését is a Creator Platformból szeretné kezelni, a vidIQ-tól függetlenül, hivatalos Google API-kon keresztül. Ez a 37.1, 39.6 F5, 49.7.A és 53.7 meglévő integrációs képességeinek pontosítása, nem új feature-ID vagy párhuzamos roadmap. A 77.44 Visual Editor aktív kurzora, a 396 stable ID, az elfogadási kapuk és a 0 Ft pénzügyi plafon változatlan. A SANCI-csatorna csak az első tenant tesztpéldája, nem globális alapértelmezés.

**Admin IA és közös adatgazdák.** A 49.UX.3 az egyetlen felhasználói menütérkép. YouTube Studio (/admin/youtube) megmarad jogosult platform-áttekintő és kompatibilis deep-link belépési pontként, nem új felső szintű menü. Csatorna megjelenése, Lejátszási listák és Videók/Shorts a Tartalom munkaterület kanonikus kezelőnézetei; Élő adás az Élő adás, Analitika az Analitika, AI-javaslatok a megfelelő tartalmi kontextusban vagy a saját fázisában az Automatizálás/AI munkaterület alatt. A Studio áttekintőből ezekre közvetlen kontextusos link vezet; nem hozunk létre duplikált szerkesztőket, az összes funkció megmarad mobilon és desktopon. Integrációk (/admin/integrations) az egyetlen OAuth/credential/capability-gazda; ott csak kapcsolat, kiválasztott csatorna, scope, egészség, reconnect/disconnect és célzott deep link. Brand Kit (49.3), Médiatár (49.4), Stream Studio (49.5), Tartalomstúdió (49.8), Analitika (49.13), AI (49.15) meglévő tulajdonosi határai megmaradnak: közös picker, referenciák, publikációs queue és normalizált adapter, nem második adatbázis vagy szerkesztő. Tenant saját brandje, nyelve, csatornái és jogosultságai; SANCI DARK DEPTH csak a tulajdonos saját site-scoped presetje. Az Editorhoz nem kell nyúlni.

**YT-A — első funkcionális prioritás: Csatorna megjelenése.**
- Csatorna kiválasztása és read-only import (`channels.list`, `mine=true`): azonosító, név, handle, profilkép, banner, leírás, nyelv, ország, kulcsszavak, trailer és API által visszaadott szekciók, forrás és frissesség. Mentett draft, élő remote érték és változtatás-diff külön.
- Banner: meglévő Brand Kit logó, grafika, saját feltöltés, méret-/formátum-/fájlméret-ellenőrzés, TV/desktop/mobil safe-area előnézet (ajánlott 2560×1440, a mindenkori hivatalos követelményekkel validálva), kivágás és export; `channelBanners.insert` szerveroldali media-upload, aktuális API-szerződés szerinti aktiválás és visszaolvasás. A banner statikus, nincs animált YouTube-borító ígéret. Képfeldolgozás és asset-tulajdonosi ellenőrzés közös médiatárból.
- `channels.update`: leírás, kulcsszavak, nyelv, ország, támogatott lokalizáció, nem feliratkozóknak szóló trailer (`brandingSettings.channel.unsubscribedTrailer`). A brandingSettings teljes mezőcsoportot felülírhat, ezért read-merge-write, hiányzó mezők megőrzése, diff és remote drift ellenőrzés kötelező; külön part-kérések. A gyermekeknek szóló besorolást nem változtatjuk mellékhatásként.
- Csatornakezdőlap: `channelSections.list/insert/update/delete`, hivatalosan írható shelf-típusok és sorrend, drag/drop + billentyűzetes mozgatás, lejátszásilista-kapcsolat, preview, limit (jelenlegi API: legfeljebb 10 shelf), ismeretlen/nem írható szekció megőrzése. Nem teljes YouTube DOM/CSS editor, az előnézet nem garantál pixelpontos YouTube-renderelést.
- **Studio-only fallback:** alap csatornanév, handle, profilkép, egyes linkek, watermark, visszatérő feliratkozóknak szóló kiemelt videó és nem támogatott szekciótípusok csak akkor írhatók API-ból, ha a mindenkori hivatalos dokumentáció ezt igazolja; egyébként pontos manuális YouTube Studio lépések, letölthető asset és másolható érték. A csatornanév írását a jelenlegi `channels.update` figyelmen kívül hagyja. Nincs privát endpoint, scraping, session-cookie gyűjtés vagy hamis siker.
- SANCI első felhasználói acceptance: saját meglévő logó és DARK DEPTH banner, SANCI név (kézi, külön döntés), saját csatornaleírás és valódi linkek, Shorts/Fortnite/játékbemutatók/teljes adások szekciók, trailer csak létező és jogosult videóval. A többi tenant szabadon alakítja saját csatornáját.

**YT-B — Lejátszási listák:** `playlists.list/insert/update/delete` és `playlistItems.list/insert/update/delete`; név, leírás, láthatóság, borító ahol támogatott, videók hozzáadása/eltávolítása, sorrend, duplikáció-ellenőrzés, pagináció, tömeges preview és tételes eredmény. Törlés vagy nyilvánosság-váltás külön explicit jóváhagyás, nem törölhet forrásvideót. API által kezelt speciális listák csak tényleges képesség szerint.

**YT-C — Videókezelés és publikálás:** `videos.list/update/insert`, `thumbnails.set`, jogosult felirat/komment-műveletek (capability szerint), cím/leírás/tag/kategória, feltöltés és ütemezés, resumable upload, állapot, Shorts-formátum (nem garantált besorolás), egyedi borító, kötegelt módosítás per-item diff/final approval, meglévő metadata és szponzorációs/jogi jelölések megőrzése. Feltöltési projekt audit és YouTube korlátozás (pl. nem auditált projektnél private-only) külön látható, nem kerülhető meg. Stream Studio és közös publikációs queue felhasználása.

**YT-D — Élő adás, analitika, AI:** YouTube Live Streaming API (broadcast/stream és chat képesség csak engedélyezett műveletekkel), a meglévő Stream Studio és Chatbot Studio hivatkozásai; YouTube Analytics API külön hozzájárulással, tenant-scoped metrikák, időtartomány, hiányzó adatok nem nullák, adatforrás és frissesség. AI cím/leírás/thumbnail/brand javaslat és A/B ötlet opcionális, draft-only, felhasználói jóváhagyás után explicit API-írás; nincs vidIQ kötelező függőség, fizetős AI vagy nem támogatott natív A/B ígéret.

**OAuth, biztonság, többfelhasználós szerződés.** Google Cloud projekt + Data API v3 és opcionális Analytics API engedélyezés, OAuth web client és ellenőrzött redirect, Authorization Code flow + state/CSRF, PKCE ahol támogatott, szerveroldali titkosított refresh/access token, minimális és lépcsőzetes scope (readonly, branding/write, upload, analytics), tényleges grant és `mine=true` csatorna-ownership validálása. Google app-verification/consent publishing és YouTube API audit követelményeit implementációkor ellenőrizni; külső felhasználóknál teszt-user vagy verification blocker egyértelmű. Egy Google-fiók több csatornáját külön azonosítani; tenant/site/user/connection/channel és role/RBAC minden read/write/job/asset előtt szerveroldalon ellenőrizve, callback és aszinkron job is. Token és secret nem kerülhet kliensbe, publikus API-ba, logba vagy Gitbe. Refresh lock, revoke, disconnect hatáselőnézet, retention és törlés a YouTube Developer Policies és Google User Data Policy szerint, szerkesztési audit érzékeny adatok nélkül. Nincs service accounttal helyettesített user consent. Cross-tenant IDOR, stale role, CSRF, replay, scope-downgrade és token leak negatív teszt kötelező.

**Mentés ≠ közzététel.** Import/előnézet/piszkozat nem indít provider-írást; jóváhagyás előtt pontos csatorna és érintett erőforrások, régi/új érték, várható quota, figyelmeztetés és explicit publish/apply. Szerveroldali idempotencia és műveleti ledger, szükség szerint per-channel soros queue, konkurens remote változásnál új diff; timeout után read-back, nem vak újraküldés. Részleges siker tételes státusz, biztonságos folytatás csak hiányzó tételekkel, visszaállítás csak ahol technikailag lehetséges és külön jóváhagyott. Siker csak provider-visszaigazolás és read-back után; nincs automatikus törlés, nincs nem kért metaadat-módosítás.

**Kvóta és 0 Ft.** Aktuális Google quota calculator szerint a többi endpoint közös alapkerete 10 000 egység/nap, search.list és videos.insert külön bucket (jelenleg 100 hívás/nap/projekt); channelBanners.insert, channels.update és channelSections írások jellemzően 50 egység/művelet. A tényleges Cloud Console kvóta a döntő, nem hardcode-olt ígéret. Per-project + per-tenant fair-use limitek, quota előbecslés, cache és lapozás, 403 quotaExceeded/429/5xx backoff jitter és Retry-After, határnál BLOCKED; tilos kvótát projektrotációval megkerülni. Költségkeret 0 Ft, sem fizetős API/AI, sem új fizetős Cloudflare/Google szolgáltatás, sem számlázás bekapcsolása engedély nélkül.

**Megvalósítási sorrend és elfogadás:** (1) meglévő YouTube adapter/OAuth/D1/admin kód audit, hiányzó capability-mátrix, read-only csatorna import és UI; (2) YT-A banner, branding és szekciók + fallback; (3) YT-B playlist; (4) YT-C videó/publikáció; (5) YT-D live/analitika/AI. A YT-A az új almodulon belüli prioritás, nem írja felül a fő roadmapet. Minden szelet külön unit, provider-mock, integration, mobil/desktop browser, hibás scope/quota/partial batch és két tenant A/B izoláció teszt, meglévő funkciók regressziója, titokmentes audit, exact-SHA kiadás és saját jogosult csatorna read-back/Studio vizuális ellenőrzés. Manuális vagy provider acceptance hiányában OPEN/NOT CERTIFIED; implementációt, CI-t vagy élesítést e tervmódosítás nem állít.

**Hivatalos források (2026-12-09):** [YouTube Data API](https://developers.google.com/youtube/data/reference/rest), [channels.update](https://developers.google.com/youtube/data/reference/rest/v3/channels/update), [channelBanners.insert](https://developers.google.com/youtube/data/reference/rest/v3/channelBanners/insert), [channelSections](https://developers.google.com/youtube/data/reference/rest/v3/channelSections), [quota](https://developers.google.com/youtube/data/determine_quota_cost), [Developer Policies](https://developers.google.com/youtube/terms/developer-policies/), [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [YouTube Analytics](https://developers.google.com/youtube/analytics), [YouTube Live](https://developers.google.com/youtube/v3/live/docs). A pontos írható mezők, scope-ok, kvóták és korlátozások fejlesztéskor újra validálandók.

#### 49.7.C. Teljes hivatalos platform-API lefedettség — YouTube, Twitch, Kick, TikTok (2026-12-09; tulajdonosi követelmény)

**SPEC ONLY / OPEN / NOT CERTIFIED.** A cél nem egy válogatott minimumlista: mind a négy platform minden, a Creator Platform alkalmazásának jogszerűen elérhető és engedélyezett API-művelete, eseménye, használható mezője és támogatott integrációs módja legyen megtervezve, nyilvántartva, majd megfelelő helyen megvalósítva és tesztelve. A korábban elkészült Twitch/Chatbot és YouTube Studio specifikáció, a 37.4 Kick és a meglévő INT-azonosítók, valamint a 396 stable ID változatlanok; e fejezet az elfogadási szerződésüket bővíti. Az új lefedettségi sorok alazonosítók, nem új fő roadmap-ID-k. A 77.44 aktív Visual Editor kurzor nem változik. A SANCI az első valódi felhasználó, nem globális account vagy kivétel.

**Kötelező teljes endpoint- és capability-regiszter (mind a négy platform).** Fejlesztés első lépése a szolgáltató aktuális hivatalos API reference, OpenAPI/discovery document (ahol van), scope/role lista, event reference, changelog, app review, terms és rate limits alapján verziózott géppel olvasható leltár. Minden HTTP method + útvonal/operation ID + API-verzió, minden event type/version/transport és minden támogatott SDK/kit vagy OAuth lifecycle kapjon saját sort; pagináció, mezők, optional/required paraméterek, conditional képességek és érvényes értékek, írásnál módosítható mező és destructive/irreversible jelleg külön. Az inventory metaadata: provider, hivatalos forrás URL és ellenőrzési dátum, auth/token típus, pontos scope/role/account/program/régió/app approval, quota/rate-limit, adatkezelés/retention, owner modul, tenant- és csatornaazonosítás, adapter és UI/automation consumer, teszt és evidence link, státusz. A hivatalos leltár és repo összevetését automatizált diff/gate ellenőrzi; új vagy változott endpoint nem maradhat besorolás nélkül, deprecated művelethez migráció/eltávolítási döntés. Hivatalos forrás hiánya esetén UNVERIFIED, nem feltételezett endpoint. A mostani fejezet erőforrás-/funkciócsalád katalógus és teljes-lefedettségi követelmény, nem kész tételes endpoint inventory vagy elvégzett audit.

**Képességbesorolás és készültség külön:** AVAILABLE (normál creator), CONDITIONAL (scope/role/account/region/verification), RESTRICTED (partner/business/research/extension/game/rights owner program), UNSUPPORTED (nincs hivatalos hozzáférés), DEPRECATED, UNVERIFIED. Minden AVAILABLE és a ténylegesen megszerezhető CONDITIONAL képesség teljes implementációs cél; jogosult speciális programokhoz RESTRICTED adapterterv, külön engedélyezési feltétel és 0 Ft kapu, nem kerülőút. Külön implementation NONE/PARTIAL/SOURCE_READY, unit/integration/browser eredmény, exact-SHA deploy, valódi provider acceptance; csak ezekkel CERTIFIED. Nincs hamis 100% a forráskód megléte alapján. Külön számláló: hivatalos aktív összes / besorolt / jogosult / implementált / tesztelt / élőben elfogadott / külső okból blokkolt. A 49.7.A Twitch 2026-12-08-i 147-es műveletszáma történeti baseline, nem örök nevező, és a benne lévő forrásjelölések nem acceptance.

**YT — YouTube teljes családlefedettség (49.7.B kibővítése):** Data API v3 valamennyi aktuális REST-erőforrása és művelete: activities, captions, channelBanners, channelSections, channels, commentThreads, comments, i18nLanguages/Regions, playlistImages (ha jogosult), playlistItems, playlists, search, subscriptions, thumbnails, videoCategories, videos (upload, update, delete, rate, getRating, reportAbuse és egyéb dokumentált műveletek jogosultság szerint), videoTrainability, members/membershipsLevels, superChatEvents, valamint a teljes Live Streaming API (broadcast CRUD/bind/transition/cuepoint, liveStreams CRUD, liveChatMessages list/streamList/insert/delete, liveChatBans, liveChatModerators, egyéb aktuális erőforrások). Tagság, monetáris adatok, moderation, feliratok letöltése, streamkulcs, partner/rights-owner hozzáférés külön capability. Analytics API reports.query teljes támogatott metrics/dimensions/filter kombináció, groups és groupItems; Reporting API reportTypes/jobs/reports, letöltés és adat-élettartam; Content ID csak igazolt partnerjoggal (assets/claims/policies/references és többi hivatalos erőforrás), nem általános creatorhoz. IFrame Player API/embed, subscribe gomb, hivatalos push/webhook ahol támogatott; privát Studio funkció, Shorts-besorolás, nem dokumentált név/avatar/CSS/komment vagy monetizációs beállítás nem ígérhető. Lejátszási lista, videó, arculat, live, közösség, statisztika, jogosult jogkezelés a megfelelő modulban. Forrás: [API-k](https://developers.google.com/youtube/apis), [REST referencia](https://developers.google.com/youtube/data/reference/rest), [Live](https://developers.google.com/youtube/v3/live/docs), [Analytics](https://developers.google.com/youtube/analytics/reference), [Reporting](https://developers.google.com/youtube/reporting), [Policies](https://developers.google.com/youtube/terms/developer-policies/).

**TW — Twitch teljes Helix + EventSub + Chat lefedettség (49.7.A meglévő checklist megőrzése és karbantartása):** Ads (schedule, snooze, commercial), Analytics (game/extension), Bits/Cheermotes/Power-ups/transactions, Content Classification Labels, Channel Points rewards és redemptions, Channels (metadata, editors, followed channels, followers), Charity, Chat (messages, announcements, chatters, settings, badges/emotes/colors, pinned message lifecycle, shoutout, shared session), Clips (live/VOD készítés, listázás, jogosult download), Conduits/shards, Drops/Entitlements, EventSub subscriptions, Extensions (minden dokumentált admin-, JWT-, konfiguráció-, broadcast- és interakciós művelet), Games/categories, Goals, Guest Star, Hype Train, Moderation (AutoMod, blocked terms, bans/timeouts, moderators/VIP, shield mode, warnings, chat message delete, unban requests, minden új művelet), Polls, Predictions, Raids, Schedule, Search, Streams/markers/stream key, Subscriptions, Teams, Users (profilmezők, block/unblock, jogosult account-műveletek), Videos, Whispers. Minden EventSub type/version külön (channel/chat/moderation/subscriptions/bits/points/polls/predictions/charity/stream/user/extension/drop és mindenkori új események), webhook/WebSocket/conduit és IRC kompatibilitás csak hivatalos szerződés alapján. OAuth token validation/refresh/revoke, bot identities és `channel:bot`/user scopes, bot account/mod role külön. Embeds, Drops, Extensions, game developer és organization képességek programjog szerint; sem natív teljes Creator Dashboard analytics, sem arculati írás nem állítható puszta Helix kapcsolatból. Forrás: [Helix](https://dev.twitch.tv/docs/api/reference/), [EventSub](https://dev.twitch.tv/docs/eventsub/reference/), [scope](https://dev.twitch.tv/docs/authentication/scopes/), [chat](https://dev.twitch.tv/docs/chat/), [developer docs](https://dev.twitch.tv/docs/).

**KI — Kick teljes hivatalos Public API lefedettség (37.4/INT-016):** OAuth 2.1/PKCE token, refresh, revoke/introspect aktuális verzió; Users, Channels (identity, metadata, stream title/category/egyéb dokumentált írható mezők), Categories, Livestreams aktuális v1/v2 list/filter/user-ID és támogatott metrikák, Chat send/delete, Moderation ban/timeout/unban és minden dokumentált moderation action, Events subscription list/create/delete és az összes dokumentált webhook type/version (chat, follow, subscription/renewal/gift, livestream state/metadata, moderation, rewards/redemptions és egyéb aktuális event), Public Key és signature verification, Channel Rewards CRUD, reward redemption list/accept/reject és egyéb dokumentált action; minden további hivatalos Swagger operation (pl. KICKs/ads/leaderboard csak ha valóban dokumentált és jogosult). A v1/v2 és OAuth introspection deprecation/changelog figyelése; streamkey:read külön érzékeny capability, alapértelmezésben kikapcsolt. Native VOD, klipkészítés/lista, profil-/bannerírás, feltöltés, adásütemezés, advanced analytics vagy embed csak igazolt hivatalos támogatással; egyébként kézi fallback, saját OBS felvételből jogszerű tartalom, külső link. Nincs nem hivatalos kick.com endpoint/scraping vagy auth megkerülés. Forrás: [hivatalos Swagger](https://api.kick.com/swagger/index.html), [Kick Dev Docs](https://github.com/KickEngineering/KickDevDocs), [changelog](https://github.com/KickEngineering/KickDevDocs/blob/main/changelog.md), [scopes](https://github.com/KickEngineering/KickDevDocs/blob/main/scopes/scopes.md).

**TT — TikTok teljes hivatalos termékcsalád-lefedettség:** Login Kit (web/mobile/desktop ahol releváns), token refresh/revoke és user info scope-ok; Display API video.list/query és user profile/statistics tényleges mezők; Embed Videos/Creator Profile/oEmbed ahol dokumentált; Content Posting API: creator_info, Direct Post video/photo, upload-to-inbox draft, file upload/pull-from-URL és verified domain, publish status/poll/webhook, privacy és comment/duet/stitch opciók a creator_info szerint, commercial content disclosure, AI-generated content jelölés ahol támogatott; audit, user explicit consent, nem auditált app korlátozás, rate-limit és natív UX guideline. Share Kit és Green Screen Kit külön platform/device/SDK feltételekkel; Data Portability API felhasználó által engedélyezett export, státusz, letöltés, revocation és régió/jogosultság szerint; Research API/Research Tools/VCE és Commercial Content API csak jogosult kutatási/átláthatósági célra, nem creator analytics helyettesítőjeként. TikTok API for Business külön approval/scope/account: Organic/Accounts API (engedélyezett posztok, profiladatok, insights, kommentek és válaszok, moderáció, mentions és webhooks); Business Messaging (beszélgetések, válaszok, welcome message, comment-to-message és egyéb dokumentált műveletek, opt-in és policy), Business Center/Marketing API (kampány/ad group/ad, reporting, creative assets, audience, catalog, events/pixel és a jogosult hivatalos termékek külön üzleti modulhoz, nem automatikus költés). Mini Games/Mini Dramas, Shop/egyéb külön developer termékek csak megfelelő külön app- és partnerjog, termékilleszkedés és költségkapu alapján; nyilvántartandók, nem összekeverendők a normál creator scope-okkal. TikTok LIVE chat/gift/follow/like, streamindítás és streamkey, profilkép/bio/név módosítás, meglévő post módosítása/törlése, teljes analytics csak konkrét hivatalos, hozzáférhető API/program esetén; egyébként disabled + indok + Studio/LIVE Studio kézi útvonal. Nem hivatalos LIVE scraping/WebSocket, session-cookie vagy hozzáférés-megkerülés tilos. A felhasználó saját tartalma jóváhagyott közzététellel, nem automatikus spam. Forrás: [Developer termékek](https://developers.tiktok.com/doc/), [Display](https://developers.tiktok.com/doc/display-api-get-started), [Content Posting](https://developers.tiktok.com/doc/content-posting-api-get-started), [sharing guideline](https://developers.tiktok.com/doc/content-sharing-guidelines), [Business API](https://business-api.tiktok.com/portal/docs), [Data Portability](https://developers.tiktok.com/doc/data-portability-api-get-started).

**Közös termék-UX:** Integrációkban csak account/connection és képesség/scope/egészség; négy önálló platformkezelő felület, platformonként releváns IA: csatorna/profil/arculat, élő adás, adásrend, chat/moderáció, közönség, natív interakciók és rewards, tartalom/klip/videó, komment, analitika, üzleti/monetizációs műveletek csak jogosultsággal, diagnosztika. Közös Chatbot Studio, Stream Studio, Tartalomstúdió, Automations, Brand Kit, Médiatár és Analitika használja ugyanazt a kanonikus provider adaptert, nem duplikált funkció vagy credential. Read-only, draft, publish és destructive műveletek elkülönítése, több csatorna és több tenant saját szerepkörrel; nincs automatikus reklámköltés, üzleti pénzügyi tranzakció vagy privát üzenetküldés külön explicit engedély nélkül. API capability és felhasználói grant alapján a nem elérhető gomb disabled/indok/megoldás, nem fake action. Platformonkénti quota, cache, per-tenant fair use, réteges backoff, idempotency, read-back és audit; 0 Ft plafon, külön felhasználói jóváhagyás minden költséghez. Adatvédelem, retention/delete/revoke, cross-tenant IDOR/role/scope/state/replay/secret negatív tesztek, webhook aláírás, rate limit és partial batch. Jogosult account nélkül mock/source PASS csak saját szintjén, valódi provider acceptance OPEN.

**Végrehajtási és folyamatos ellenőrzési szerződés:** 1. mind a négy hivatalos leltár géppel olvasható baseline-ja + source audit; 2. hiányzó/részleges sorok priorizált backlogja (kapcsolat és biztonság, csatorna/arculat, napi műveletek, tartalom, chat és események, analytics, program-specifikus képességek); 3. párhuzamos fejlesztés az ütközésmentes provider-adapter határokon, meglévő aktív főkurzor és kiadási kapuk tiszteletben tartásával; 4. funkciónként konkrét endpoint/scope/role/teszt/éles evidence és dokumentált blokk; 5. minden releváns fejlesztési futás frissítse a checklistet és changelog eltéréseket, a teljes inventory rendszeres review-ja új endpointok miatt. Nem engedélyezett műveletet nem kell és nem szabad implementáltként szimulálni, de a besorolása és fallbackje legyen teljes. A jelen terv-only commit nem igazol runtime fejlesztést, teljes tételes leltárt, CI-t, deploymentet vagy production acceptance-t.

#### 49.7.D. BotRix funkcióparitás és továbbfejlesztés — tulajdonosi követelmény (2026-12-20; OPEN / NOT CERTIFIED)

A tulajdonos a BotRix nyilvánosan igazolható ingyenes és prémium képességeinek teljes **funkcionális** lefedését, valamint azok bővítését kéri a Youfreely-ben. Ez az egyetlen MASTER 41. BotRix összefoglalójának részletes, azonos követelményű szerződése, a 49.7.A/C, 49.5/6/9/14/20/21, 54.5/7/9/12 és 75 fejezeteinek normatív pontosítása; nincs második backlog, új feature-ID, új aktív kurzor vagy automatikus készre minősítés. A 396 stabil ID és a 77.44 / WEB-011 → 77.44.7.D Visual Editor prioritása változatlan; előbb az Editor teljes elfogadása, aztán a 41/48.A sorrendje. Minden alábbi képesség azonos közös V3 Adminban, két külön Creator saját adataival, dokumentált külső jogosultság/kvóta mellett. Önálló saját megvalósítás és arculat, nem BotRix UI/kód/asset másolat, nem BotRix-fiók vagy fizetős API függőség.

**Forrás és státusz:** audit 2026-12-20, GitHub bázis `ee8a207a8ac8e5199a17b6eb6a2696120b69cffb`, a 12 aktív normatív rész, a 396-ID forrás- és acceptance-leltár, célzott aktuális runtime/UI források és a nyilvános versenytársi dokumentáció alapján. R = meglévő terv/forrásrész, teljes elfogadás nem igazolt; P = meglévő általános követelmény, tételes pontosítás szükséges; Ú = az aktív részekben nem talált önálló, tételes szerződés, most hozzáadva; K = külső feltétel, történeti, jövőbeli vagy biztonságos alternatíva szükséges. A címke forrásaudit, nem feature-acceptance státusz; a hiányzó találat nem bizonyít teljes runtime-hiányt. A részletes forrásnyom a [BotRix benchmark evidence-ben](../evidence/botrix-parity-audit-2026-12-20.md) van. A BR-01–18 csak benchmark-sorjelölés, nem új feature-ID. A tételes mátrix az itt felsorolt összes képességet kötelezővé teszi; az első implementáció előtt az aktuális dokumentált feature-katalógust (beleértve az elérhető free/premium, platform- és widgetváltozatokat) meg kell egyeztetni, a csak bejelentkezve látható vagy új, nem bizonyított funkciókat OPEN research-ként kiegészítve, nem találgatva.

| Funkciócsoport / stabil ID | Kiindulás és megvalósítandó minimum | Youfreely bővítés és konkrét acceptance |
|---|---|---|
| BR-01 Felhőbot, csatlakozás, identitás, platformok (INT-001–020, OBS-007, LIV-009) | R: központi/saját bot, Twitch grant/EventSub/recovery és target model. A target resolver jelenleg csak Twitch-et fogad el; YouTube/Kick/TikTok/Discord platformnév nem működő adapter. Támogatott provider-login/account-link, bot csatornához csatlakoztatása, státusz, identity váltás, jogkör, automatikus reconnect és providerfüggetlen közös config; Discord guild/role/channel, YouTube nyilvános és egyéb jogosult adásállapot. | Egy no-code varázsló és választott célcsatornák, explicit scope/role/revoke, teszt és külön aktiválás; több provider részleges siker és hiba külön látszik; ne küldjön duplán központi/saját bot vagy relay. Csak hivatalos API, live/chat/alerts valódi accounton. Trovo történeti kapcsolat: a livestream leállítását 2026-06-30-ra jelentették be; legacy import/archív azonosítás és disabled indok, új élő adapter csak új hivatalos, működő szolgáltatás igazolása esetén. TikTok LIVE külön jogosultsági kapu, BotRix ToS-említés nem igazolt teljes LIVE adapter. |
| BR-02 Parancsok, beépített katalógus és chatből admin (OBS-007, INT-011, AUT-004) | R/P: meglévő parancs, alias, cooldown, role, typed args, sim/draft/activation, Nightbot/SE import, korlátos subcommand. Kötelező képességek: followage/followers/subs/uptime, top/level/XP, watchtime/points, publikus commands, shoutout, title/category, counter, queue, song, point drop és közösségi műveletek; jogosult add/edit/delete/enable/disable parancs chatből. Az ismert BotRix aliasok opcionálisan importálhatók, magyar/egyedi név szerkeszthető. | Kereshető, tagelt többnyelvű starter pack, dinamikus command-role/cooldown/stream/game/channel feltétel és per-user/global limit, public command page csak opt-in és publikus parancsokkal. Chatből admin művelet hitelesített actor + role + revision CAS + audit; alapból csak vázlatot módosít, explicit aktiválás; tiltott role, aliasütközés, shared chat, uncertain write nem okoz mellékhatást. |
| BR-03 Teljes deklaratív változó- és számításkatalógus (OBS-007, AUT-003/004/009) | P/Ú: jelenlegi KNOWN_VARIABLES szűk lista; bővítendő input/sender/roles/mention strip/full args/pozicionális 1..n és fallback; csatorna/adás/follow/sub/uptime/title/commands; own/authorized target pont/level/XP/counter; random number/list/eligible viewer vagy megadott viewer fallback; bounded text-repeat; aritmetika/round, timezone+locale idő, countdown/up; URL encode/decode; platformfeltételes szöveg és belső mellékhatás rejtése a válaszból, nem az auditból. | Változóválasztó, typed argumentumok, nested expression és előnézet, magyar súgó és hibapozíció; egységes typed AST és output-size/steps/depth bound, no eval, no template injection; hiányzó API-adat unknown/fallback, nem 0/fake. Safe import a dokumentált BotRix változóformákból disabled draftként; nem támogatott konstrukció tételes hiba. ; 2026-12-27: 2–20 rögzített, command-local szó szerinti válasz, véletlen választás csak paraméter nélküli aláírt parancsra; mindkét admin, draft/activation fence, [Evidence](../evidence/2026-12-27-chatbot-fixed-reply-pool.md). V4 hordozható csomag külön pontos `replyPool` mezővel és letiltott célpiszkozattal; V1–V3 nem fokozza le a szöveglistát. [Evidence](../evidence/2026-12-27-chatbot-reply-pool-portable-v4.md). A globális idézet-CRUD és valódi live acceptance továbbra is OPEN. |
| BR-04 Tartós változók, JSON, számlálók, külső adat és játék API (OBS-007, AUT-004/006/011, INT-018/021) | Ú/P: execution-local, user/channel/global/session névterek, alapérték/list/read/set/delete, JSON mező read/set/unset, integer/decimal counter named és command-associated get/add/sub/set/reset; URL fetch/early fetch jellegű adatforrás és Riot/League ranked lookup dokumentált API-val. BotRix beta JS eval funkcionális célja csak biztonságos megfelelővel. | Típusos változó-adatlap, history/reset/atomic CAS, quota/retention, külön jogosult mutáció, egymással versenyző parancsok nem vesztenek számlálót. Felhasználói host helyett connector-owned allowlist, HTTPS, redirect/DNS/IP/SSRF/secret/timeout/size/rate-limit védelem, response schema, cache és előre lekért változó; nincs tetszőleges runtime URL, server eval, JS vagy arbitrary network. Developer-only isolated widget/automation sandbox csak külön biztonsági kapuval. Játékadapter katalógus bővíthető más hivatalos API-kra, 0 Ft/engedély hiányakor disabled. |
| BR-05 Időzítő, kulcsszó, chat- és eseményautomatikák (OBS-007, AUT-001–014, LIV-006) | R: interval/calendar/rotation/activity, FAQ/keyword flow; minden provider chat/stream/news/reward/milestone event, timer minimum chat activity, csoport/rotáció, offline/live, időzóna, keyword reply, first-chat welcome, follow/sub/gift/raid/chat alert. | Kódmentes feltételes gráf + delay/queue/cancel, per-target platformvariáns, dedup/loop fence, globális/néző cooldown és quiet hours, auditált pause/rollback/preview; report skipped/failed/confirmed, cap/DST/outage/restart teszt, nem küldünk bot-loopot vagy dupla értesítést. |
| BR-06 Moderáció és anti-spam (COM-009/012/020, OBS-007, INT-011/016) | R: link/phrase/caps/repetition/symbol/emote/flood/duplicate/long, allowlist, regular, role kivétel, dry-run, warn/delete/timeout/ban policy; managed enforcement és providerparitás külön nyitott. | Szabályonként test breakdown, warning/timeout lépcsők, védekezés link/Unicode/duplicate flood ellen, spam-mode, per-role bypass, kivétel, false-positive review és appeal, audit, natív AutoMod where allowed; két creator, valódi engedélyes sanction és negatív staff/shared/forged scope. |
| BR-07 Pont, XP, szintek, ranglista és watchtime (OBS-007, COM-010/019, LIV-004) | R/P: chataktivitás ledger, reward level, balance, history, leaderboard, admin adjustment; külön nézői XP és szint, konfigurálható progress/badge, bot parancsok és public ranglista, megfigyelhető jelenlét vagy hiteles nézési idő, per-role earn/bonus, mod pont hozzáadás/levonás/beállítás egy jogosult viewerhez vagy bounded jogosult cohorthoz. | Átlátható ledger és viewer opt-in/out, season/all-time ranglista, export/törlés, multi-platform identitás csak bizonyított account-link után, dupla chat/replay nem ad dupla pontot; pontosan külön actual watchtime (ha provider igazolja) és opt-in/aktivitási becslés, nincs hamis nézési idő, nézőszint ≠ pénz ≠ natív channel point. Tömeges korrekció preview/confirm/cap/CAS/reversal. |
| BR-08 Point drop / ponteső (OBS-007, COM-010/012, AUT-005/006) | P: [x] forrás, külön 0089 review-only ponteső-piszkozat könyvtár: egyedi claim név, összeg, időablak és nézői jogosultság, kézi vagy percre pontos tervezett idő, max igénylő, explicit create/update/cancel, tenant/host/actor/channel/revízió-, quota- és preview fence; [Evidence](../evidence/2026-12-27-community-point-drop-drafts.md). [x] külön 0090 review-only session/claim forrás: pontos creator launch/status/stop, immutable session snapshot, signed managed claim, one-account/site/session, idempotens atomikus virtual loyalty ledger, eligibility/cap/expiry és no-code panel; [Evidence](../evidence/2026-12-27-community-point-drop-runtime.md). [x] 0091 review-only explicit session OBS engedély/visszavonás, hitelesített token, exact aktuális activation, csak aggregált claim parancs, mennyiség, jogosultság és visszaszámlálás; [Evidence](../evidence/2026-12-27-community-point-drop-obs.md). [x] 0092 review-only önálló, külön explicit public grant/revoke és tenant-host/hosted slug olvasás, aktív időablak/activation, minimális aggregált látogatói kártya és API; [Evidence](../evidence/2026-12-27-community-point-drop-public.md). [x] 0093 review-only explicit exact draft/activation chatvezérlés, owner vagy külön engedélyezett signed moderator, own-channel/fresh role, atomic dedup start/stop receipt és no-code arm/revoke; [Evidence](../evidence/2026-12-27-community-point-drop-chat-controls.md). [x] külön explicit managed pointdrop.status fixed aggregate disclosure, owner/mod signed role, no-code disabled draft, no args/pontköltség/timer/flow/import, exact fresh session/count vagy hiány fence, one-shot reply; [Evidence](../evidence/2026-12-27-community-point-drop-status-command.md). [ ] Élő séma/flag/account és tényleges provider acceptance; Ú: mod/creator start/stop/status, beállítható claim parancs, eseményablak és pontösszeg, jogosult nézők, kézi/ütemezett drop; chat/overlay állapot. | Egy account egy claim, site-scoped drop ledger, explicit expiry és cancel, eligibility/cooldown/budget, atomic concurrent claim, duplicate webhook és channel váltás negatív teszt; időhátralévő és kiosztott mennyiség live; nem tét, nem vásárolható vagy pénzzé tehető. |
| BR-09 Jutalombolt és beváltás (OBS-007, COM-019, INT-018, AUT-004) | R/P: reward schema/stock/time, public projection, redemption reserve/resolve, managed viewer reward külön opt-in; [x] 0094 review-only exact revision public web grant, külön description opt-in, append-only publish/revoke, managed viewer reward activation, tenant-host/hosted slug, safe current aggregate catalogue/stock/card és no-code admin; [Evidence](../evidence/2026-12-27-community-reward-web-catalogue.md). [x] 0095 review-only saját, jogtisztázott raszter borító exact reward/grant verzió, R2 ETag és rights fence, külön no-code consent/revoke, same-host/hosted slug cover GET és 30mp dinamikus biztonságos katalógus; [Evidence](../evidence/2026-12-27-community-reward-web-covers.md). [x] 0096 review-only saját, önként kért Twitch-beváltásállapot; fix 20 saját rekord összesítés, külön no-code disclosure, exact néző/üzenet/release és D1 snapshot fence, nincs passzív pont vagy publikus lista. [Evidence](../evidence/2026-12-27-chatbot-reward-self-status.md). [x] 0097 review-only elkülönített Twitch nézői identitás, creator exact grant, browser-bound OAuth/PKCE, saját host/hosted slug, 15 perces elkülönített munkamenet és visszavonás/kvóták, no-code admin. [Evidence](../evidence/2026-12-27-twitch-viewer-identity-draft.md). [x] 0098 review-only külön creator private history grant; saját spendable SANCI pont és 20 saját beváltás státusz/cím/ár/idő, exact session/néző/host/grant/activation D1 fence, safe privát UI. [Evidence](../evidence/2026-12-27-twitch-viewer-private-history.md). [x] 0099 review-only webes beváltás source: külön creator grant, megerősített exact offer, idempotency, canonical ledger és v2/v3 guard compatibility; izolált Workerd/Chromium fókusz PASS; éles schema/flag/account acceptance továbbra is OPEN. [Evidence](../evidence/2026-12-27-twitch-viewer-web-redemption-draft.md). [ ] Élő séma/flag/account acceptance és viewer-specifikus webbeválthatóság; teljes publikus branded reward shop, chat és viewer felület, pontköltség, leírás/kép, készlet/cooldown/eligibility, user input, pending/fulfilled/canceled/refund/history; YouTube/Kick/Twitch saját jog szerint. | Összekötött shop+web+bot+OBS egy ledger, előnézet, explicit teljesítés, hiányzó készlet/elégtelen balance/dupla kattintás/uncertain effect nem kettős debit; jogszerű nem kereskedelmi jutalom; nem azonos a merch checkouttal. |
| BR-10 Játéksor, giveaway, poll, prediction és minijáték (COM-004/010/012, OBS-007, LIV-009) | R/P: queue join/leave/position/next/pause és giveaway; [x] saját, ingyenes, minden nézőnek nyitott határidős giveaway, exact signed join/status/leave, elkülönített runtime gate, canonical receipt, no-code disabled parancsok, nincs tét/pont/draw/publikálás; izolált Worker és Chromium fókusz PASS; éles flag/account acceptance OPEN. [Evidence](../evidence/2026-12-27-twitch-managed-free-giveaway.md). [x] 0100 review-only saját várólista-lista/összesítés, exact actor/session/host snapshot, megerősített remove/clear, immutable audit és canonical left status, utolsó 10 saját aggregált művelet; izolált Worker és Chromium fókusz PASS; éles schema/flag/account acceptance OPEN. [Evidence](../evidence/2026-12-27-twitch-managed-queue-maintenance.md). Tételes join-other jogosult mod művelet, [x] 0106 forrás, review-only saját, exact connection/session/host, tétmentes játéksor és minden nézőnek ingyenes giveaway draft/open/close/cancel, max queue, frozen eligibility és audit; [Evidence](../evidence/2026-12-27-community-round-authoring.md). [x] 0107 forrás, review-only saját, tétmentes privát draw/redraw, frozen eligibility, unique winner, szerver seed SHA-256 rejection és immutable audit; nincs közzététel. [Evidence](../evidence/2026-12-27-community-giveaway-draw.md). [x] 0108 forrás, review-only külön anonim publikus eredményengedély, latest draw, lejárat/revoke, custom/hosted slug, nincs nyertesnév. [Evidence](../evidence/2026-12-27-community-giveaway-public.md). [x] 0109 forrás, review-only külön anonim OBS eredménygrant capability token, latest draw, lejárat/revoke. [Evidence](../evidence/2026-12-27-community-giveaway-overlay.md). Éles 0106–0109 schema/flag/account acceptance OPEN. Nyertes név külön nézői hozzájárulás OPEN. [x] 0110 forrás, review-only saját, tétmentes privát helyi szavazáspiszkozat könyvtár: 2–4 opció, 15–600 mp, exact creator/host/session/grant, revision/CAS, no-code előnézet és mentés; nincs helyes válasz, indítás, pont vagy jutalom. [Evidence](../evidence/2026-12-27-community-poll-drafts.md). [x] 0111 forrás, review-only saját, helyi tétmentes szavazás indítás/lezárás, pontos aktuális draft revision és grant, egy nyitott forduló, időablak, quota, immutable audit és no-code megerősítés; [Evidence](../evidence/2026-12-27-community-poll-sessions.md). [x] 0112 forrás, review-only signed managed !szavazas / !szavaz A–D, egy választás/néző/forduló, exact event receipt, nincs pont, tét, nyertes vagy helyes válasz. [Evidence](../evidence/2026-12-27-community-poll-chat.md). [x] forrás, privát saját szavazási aggregátum: nyitott/lejárt csak szavazatszám, lezárt eloszlás, nincs helyes válasz vagy nézőlista, exact GET/no-code. [Evidence](../evidence/2026-12-27-community-poll-results.md). [x] 0113 forrás, review-only külön publikus szavazáskérdés és lezárt eredmény grant, exact custom host/hosted slug, lejárat/revoke, no-code, nincs személyes lista. [Evidence](../evidence/2026-12-27-community-poll-display.md). [x] 0114 forrás, review-only külön OBS szavazás grant, meglévő token mintavétel/újraellenőrzés, lejárat/revoke, no-code. [Evidence](../evidence/2026-12-27-community-poll-display.md). Éles 0110–0114 schema/flag/account acceptance OPEN. outcome prediction, [x] 0115 forrás, review-only saját, tétmentes privát vizuális választó 2–12 szabad címke, explicit preview/confirm, server CSPRNG SHA-256 rejection, visszaellenőrizhető zárt audit, animált és reduced-motion tárcsa, nincs résztvevő, tét, jutalom vagy publikálás. [Evidence](../evidence/2026-12-27-community-visual-choice.md). Éles 0115 schema/flag/account acceptance OPEN. kvíz, [x] 0101 review-only privát, tétmentes kvízkérdés-piszkozat könyvtár: 2–4 válasz, helyes opció, időkeret, append-only revision/CAS, exact creator/host/session/grant, no-code előnézet és mentés; nincs indítás/pont/jutalom. [Evidence](../evidence/2026-12-27-community-quiz-drafts.md). [x] 0102 review-only exact saját helyi kvízforduló indítás/lezárás, egy nyitott forduló, határidő, immutable audit és no-code megerősítés; [Evidence](../evidence/2026-12-27-community-quiz-sessions.md). [x] 0103 review-only exact saját signed managed !kviz / !valasz A–D, egy válasz/néző/forduló, atomic receipt, nincs pont/tét/helyes válasz disclosure, no-code disabled parancssablon; [Evidence](../evidence/2026-12-27-community-quiz-chat.md). [x] saját admin kvízeredmény aggregátum: nyitott/lejárt csak összes válasz, lezárt exact answer distribution+helyes opció, privát GET/no-code, nincs személyes lista. [Evidence](../evidence/2026-12-27-community-quiz-results.md). [x] 0104 review-only külön publikus kérdés és lezárt eredmény consent, latest grant/lejárat/revoke, custom host/hosted slug, safe anonim aggregate no-code, nincs személyes lista. [Evidence](../evidence/2026-12-27-community-quiz-public.md). [x] 0105 review-only külön OBS kérdés és lezárt eredmény grant, capability-token után mintavételezett safe aggregátum, lejárat/revoke, no-code külön preview/confirm. [Evidence](../evidence/2026-12-27-community-quiz-overlay.md). A hat kvízforrás-szelet közös exact helyi Worker/Chromium regressziója PASS; éles schema/flag/account acceptance OPEN. Dice/choice OPEN; a BotRix pontfogadás és slot/roulette állításait részben másodlagos forrás írja le. | Egy állapot chat/public/overlay/admin; párhuzamos join/draw/resolve, eredmény audit, cancel/undo és fairness. A meglévő non-money/no-betting termékhatár megmarad: kockázatmentes szavazás/prediction, elkülönített, semmire nem beváltható játékscore és veszteség nélküli játék; a 41. virtuális prediction-pontja nem a jutalombolt ledgerének tétje, sem pénz, sem beváltható pont tétje vagy cashout; BotRix tétvesztéses funkcióra biztonságos alternatíva és explicit eltérés, nem csendes paritás. |
| BR-11 Song/media request (OBS-007/008, AUT-004, RES-007) | P: [x] 0116 forrás, review-only privát, saját feltöltött és dokumentált használati jogú audio/video katalógus, exact asset/version, R2 HEAD ETag/mime/size, rights snapshot, külön stream-use consent és revoke, no-code preview; megadott időtartam még nem hitelesített, nincs külső letöltés/lejátszás/publikálás. [Evidence](../evidence/2026-12-27-community-media-request-catalog.md). [x] 0117 forrás, review-only signed managed !media azonosító csak saját explicit jogtisztázott katalogushoz, canonical receipt, saját néző/alias dedup, 1 órás lejárat, cap, exact rights/ETag HEAD, nincs pont, URL, automatikus lejátszás vagy publikálás. [Evidence](../evidence/2026-12-27-community-media-request-chat.md). [x] 0118 forrás, review-only privát, saját beérkező kérésmoderáció: pontos requester ID csak adminban, FIFO, approve/reject/cancel audit, lejárat, exact jog/ETag, no-code; jóváhagyás nem indít lejátszást. [Evidence](../evidence/2026-12-27-community-media-request-review.md). Éles 0116–0118 schema/flag/account acceptance OPEN. [x] 0119 forrás, review-only privát, lejáró lejátszás-előkészítés pontos jóváhagyott kérés, current asset/rights/ETag, saját creator actor/session/host context, explicit rights consent/revoke, no-code; még nincs bináris kiszolgálás vagy lejátszás. [Evidence](../evidence/2026-12-27-community-media-playback.md). [x] 0120 forrás, review-only saját, jogtisztázott feltöltés privát, same-session R2 stream Range/HEAD, feltételes ETag, exact grant/rights recheck, bounded byte/read quota; kézi natív lejátszó, nincs autoplay és törlés revoke/expiry/error esetén. [Evidence](../evidence/2026-12-27-community-media-playback-stream.md). [x] 0121 forrás, review-only külön OBS előkészítési consent, existing token exact hash és original actor/session/host, private playback grant, lejárat/revoke, safe sampled státuszkártya, nincs token létrehozás vagy automatikus lejátszás. [Evidence](../evidence/2026-12-27-community-media-obs-grant.md). [x] 0122 forrás, review-only OBS kívánt transport állapot: explicit start/pause/resume/stop/skip/volume, exact current grant/actor/token, immutable CAS és bounded quota, emergency stop, sampled stale-safe státusz; nincs tényleges lejátszásigazolás és nincs automatikus következő kérés. [Evidence](../evidence/2026-12-27-community-media-obs-transport.md). Éles 0119–0122 schema/flag/account acceptance OPEN. [x] forrás, Saját OBS byte stream külön runtime flag, bearer-only exact grant/transport verzió, csak kifejezett playing állapot, current original actor és rights, private quota, no-store, nincs provider vagy lejátszásigazolás; [Evidence](../evidence/2026-12-27-community-media-obs-stream.md). [x] forrás, OBS helyi natív player csak explicit current playing grant, bounded byte read, blob-only CSP, metadata duration ≤600mp, pause/resume/volume/stop, expiry/revoke/visibility/error clear, nincs automatikus következő kérés. [Evidence](../evidence/2026-12-27-community-media-obs-player.md). [x] forrás, 0123 review-only saját, jóváhagyott médiakérés prioritás −10–10, azonos értéknél FIFO, exact actor/host/session és request/catalog revision, append-only CAS és quota, no-code előnézet, nincs lejátszás/publikálás/pont. [Evidence](../evidence/2026-12-27-community-media-queue-priority.md). [x] forrás, 0124 review-only kiválasztott legfeljebb öt jóváhagyott cím külön nyilvános metadata-consent, exact revision és original actor/host/session, 15 perc/revoke, custom host/hosted slug, anonim JSON és látogatói címjegyzék, no-code kiválasztás/előnézet/engedély/revoke; nincs média vagy requester. [Evidence](../evidence/2026-12-27-community-media-queue-public.md). Éles OBS stream/player, 0123–0124 schema/flag/account acceptance OPEN. A tervben moderated media queue, most teljes kezelési szerződés: URL vagy keresés, request, now playing, public queue, skip/pause/resume/stop/volume, jogosult moderation toggle, approve/reject, requester, sorrend. | Legal/engedélyezett embed vagy saját Média, előnézet, explicit lejátszás, dedup, queue limit/user+duration cap, safe source allowlist és rights/error state; OBS player/caption; nincs jogosulatlan streamrip vagy letöltés. A zenekérés külön hangmix/mute, pontos queue állapot áthidaló újracsatlakozásnál. |
| BR-12 TTS, hang és chat-effekt (OBS-005/006/007/008) | R/P: első site overlay sound/chime/browser TTS boolean, volume/mute, HU/EN; teljes chat felolvasás és command/reward/event TTS, voice/language/rate/pitch/volume, role/points/level/cooldown/filter/blacklist, spam/vulgáris szöveg védelem. Standard browser/local voice és opcionális AI voice csak no-cost, consent, availability alapján; nem ígért felhős hangkvóta. | Queue, test voice, pause/skip/mute/emergency stop, transcript/captions, hang és vizuális fallback; csak opt-in per channel, input limit, replay nem indít kétszer, unavailable voice fallback és explicit source; jogosulatlan hangklónozás nélkül, user-generated content approval. |
| BR-13 Overlay/alert/widget katalógus, célok és subathon (OBS-001/005/006/008/010, LIV-004/006, SUP-003) | R/P/Ú: meglévő overlay event és preview, általános widget backlog. Kötelező no-code alert box (provider follow/sub/resub/gift/cheer/raid/tip/KICKs/reward/live és dokumentált egyéb event), chat, event list, latest/top labels, néző/follower/sub/egyéb hiteles count, cél/progress, timer/countdown, now-playing, poll/prediction, queue, giveaway, points/XP/leaderboard/drop, subathon; új: subathon event→időhozzáadás, max cap, pause/resume/end, manuális korrekció. | Brand Kit, Layout/Overlay Studio komponensei, animáció/media/sound/variáns/condition/placeholder, HTML/CSS/JSON opt-in safe markup, JS csak izolált későbbi sandbox; preview/test/replay nem éles, hozzáférés token rotate/revoke, reconnect és szerver-idő alapján timer megmarad reload/OBS-disconnect után; duplicate event nem ad dupla idő/jutalmat, hitelesített progress, akadálymentesség/reduced motion. BotRix által jövőbeliként leírt CSS/JS általános widget támogatás nem igazolt jelen képesség, nálunk tervezett biztonságos bővítés. |
| BR-14 Unified chat, egyedi/külső emote és browser companion (LIV-009, OBS-005/009, MKT-001/002, INT-013/016/018) | R/Ú: Unified Chat tervezett. BotRix Chrome-bővítményben chat TTS, egyedi/external emote, YouTube reward shop shortcut, Kick account/sub sync; régebbi listing clip-related funkció. Youfreely saját chat+overlay katalógus hivatalos native és jogosult third-party emote (pl. BTTV, 7TV, FFZ a saját aktuális licence/API szerint), creator saját emote/brand asset; integrált redeem, subscription state és clip action ahol hivatalos API támogatja. | Közös chat filter/platform badge/multi-target határozott routing, OBS dock, PWA/standalone megoldás első; csak ha szükséges, külön minimal-permission böngésző companion privacy/store/permission revocation kapuval (nem kér session cookie-t, DOM-scraping/auth bypass vagy automatikus tág host scope tilos). Valódi platformteszt + disconnection, emote licence/fallback, no script injection. |
| BR-15 Discord és közösségi értesítés (INT-015, COM-011, AUT-001–014, LIV-006) | R/P: live start és YouTube upload Discord guild/channel célhoz, role mention opt-in, chat alert és egyéb provider események; bot role/invite, permission/health. | Template + platformvariáns + időzóna/quiet hours, test és külön activate; live session és video ID dedup, replay/outage/backoff, stale és rate limit hiba, preview no send, role mention allowlist/no mass ping. Ugyanaz a post az oldal/Discord/bot felé csak explicit routinggal. |
| BR-16 Nyilvános és haladó developer API (DEV-001–006, OBS-007, COM-019, SEC-009) | P: DEV meglévő API/key/webhook követelmény; BotRix public commands/shop/leaderboard és Premium beta egyedi pont/loyalty read/add/remove. Részszelet: explicit parancsonkénti opt-in, aktivált közös bot kiadásból kizárólag ingyenes szerepkör nélküli szöveges parancsnév/alias/elérhetőség/cooldown; két Creator, verified host + regisztrált creator slug, v1 anonim API és külön parancslista, alapértelmezésben 404, nincs sablon/ID/provider adat vagy új migráció. [Evidence](../evidence/2026-12-26-twitch-chatbot-public-command-catalogue.md). Kötelező saját versioned read API a publikált parancslista/jutalom/ranglista részhez és privát scoped API pontok, jutalmak és későbbi dokumentált management műveletekhez. | OpenAPI, SDK/example, sandbox/dry-run, scoped token rotation/revoke, pagination, quota, audit, idempotency key és stale CAS, no private public leakage; webhook event catalog/diagnostics és külön írható grant. Alapfunkció minden Creator számára azonos, nem új fizetős szolgáltatás vagy SaaS tier. |
| BR-17 Tip/support page és alert (SUP-001–003, STO-021, OBS-006, INT-021) | R/P: támogatói oldal és provider-adapter terv; BotRix PayPal tip link, amount/message, public anonymity, payment alert. Saját brand oldalon opt-in tip/goal és provider checkout/link, valós provider success/pending/refund adat ha elérhető. | A fizetési szolgáltató díja és adatátadása világos, ne ígérjünk ingyenes tranzakciót, anonim csak publikus megjelenítés esetén; explicit creator onboarding és külön commerce/legal/cost approval, aláírt webhook és dupla alert/refund ellenőrzés. Új fizetős folyamat nem aktiválható e tervmódosítással. |
| BR-18 UX, onboarding/nyelvek/support és működtetés (ADM-008–013, INT-020, OBS-008, AUT-008/012) | R/P: közös admin, onboarding, lokalizáció, diagnosztika, import. Teljes BotRix workflow (quick provider login, egyszerű preset és haladó szerkesztés, public pages, export/import, help/feedback), honosított creator és viewer runtime, fizetős képességek funkcionális megfelelői is vizsgálva. | Saját EU/HU fókuszú no-code kezdés, Brand Kit minden bot-widgethez, átköltözés detached disabled draft és loss report, support summary, dark/mobile/keyboard, 5–10 perces első sikeres próba külső consent várakozás nélkül; adatvédelem, throttle és két creator parity. Saját központi feedback, régi config és user data megőrzése; parancs-/timer-/moderáció-/loyalty-/widget-analitika (usage, skipped/failed/confirmed, median/p95, reward completion, cohort csak adatvédelmi feltétellel), export, opcionális AI javaslat vázlatként emberi jóváhagyással, nem automatikus éles módosítás. |

**Mérés és DoD (összes BR sor):** az ID-khoz rendelt paraméter/role/capability/locale edge-case és platformmátrix (supported, permission required, external blocker, unsupported, verified) pontos UI-route, kód/schema/event/action/connector, pozitív/negatív teszt és aktuális exact-SHA evidence mellett; 1) előbb ledger/adapter/receipt/permission infrastruktúra újrahasználat; 2) Twitch napi parancs/mod/pont és közösségi funkciók; 3) YouTube/Kick/TikTok/Discord valódi adapterek; 4) overlay, media, browser/OBS eszközök; 5) közösség/loyalty/üzleti és DEV réteg a meglévő függőségi csoportban. Ezek feladatcsaládok, nem új aktív sorrend. Azonos fiókjogú régi és friss tenant összehasonlítása, colliding IDs, provider actor/scope/session revoke, nonce/replay, uncertain write, quota, reconnect, részleges siker, mobil/desktop és OBS tesztek; draft/preview ≠ activate/publish. Éles igazolás csak az exact forrás és jelenlegi release kapuk szerint. Minden sor saját céltesztje után jöhet a teljes BotRix funkcióparitás állítása, külső kizárások expliciten. Benchmark ugyanazon end-to-end feladatokkal (első botválasz, új parancs, timer módosítás, mod szabály, drop/queue/reward, overlay + OBS reconnect, external event), task completion/time/error rate és median/p95/p99 chat ingress→dispatch→provider confirmed→viewer-visible külön mérve; Twitch egyszerű cache/local parancsnál javasolt belső p95 < 1000 ms, de provider/network rate-limit miatt nem garantált end-to-end 1 s és nem mért eredmény. Queue/fairness és safety cap megtartandó. További cél: weboldal/Brand Kit/Editor/Community/OBS/Chatbot/Automations egy közös saját tenant-contextből, ugyanazon eseményből, dupla adatgazda nélkül. A BotRix free/premium funkciók lefedése nem jogosít fizetős infrastruktúrára, platformszabály megkerülésére vagy éles provider-küldésre. A 2026-12-20-i audit **dokumentációs követelmény**, runtime, teszt és éles elfogadás OPEN.

**Források:** [BotRix dokumentáció – commands, variables, API, alerts, widgets](https://botrix.live/docs/); [termékfunkciók](https://botrix.live/chat); [kiadó Chrome bővítménye](https://chromewebstore.google.com/detail/botrix/ipeogcankgfdmhlfdomjllhfckklcklf); [YouTube help](https://botrix.tawk.help/article/understanding-how-the-bot-works-on-youtube); [nyilvános reward shop példa](https://botrix.live/k/22hrs/shop); [tip oldal példa](https://botrix.live/y/%40johnwhatsgoingon/tip); [Trovo livestream megszüntetési közlemény összefoglaló](https://streamscharts.com/news/trovo-shut-down); [másodlagos Kick-bot összevetés – ellenőrzendő állítások](https://kickbot.com/guides/compare/best-kick-bots). Nem történt belépett BotRix/Premium panel audit; nem bizonyított termékfunkciókat nem tekintünk igazolt parity-követelménynek konkrét ellenőrzés nélkül, a teljes dokumentált funkciójegyzék rendszeres felülvizsgálata kötelező.


### 49.8. Tartalomstúdió
**Tulajdonosi határ:** A Tartalomstúdió a creator médiaprodukciós munkafolyamatainak, szerkesztési projektjeinek, tartalomnaptárának, csatornavariánsainak és közzétételi feladatainak gazdája. A bináris asset-regiszter a 49.4, a weboldal oldal-/navigációmodellje a 49.2, a provider-credential a 49.7 modulban marad. A 49.2-ben szereplő webes CMS-kollekciók strukturált webtartalmi modellje a WEB/DYN szerződéshez tartozik; a 49.8-ból kapcsolódó tartalom csak referenciával jelenhet meg az oldalon.
- **Tartalomkönyvtár:** videó, VOD, clip, Short/Reel, kép, hang, podcast, stream replay, szöveg és kampányanyag.
- **Szerkesztés:** timeline, vágás, trim, crop, aspect ratio, reframing, scene, B-roll, átmenet, hang, szín és brand overlay.
- **Felirat és transcript:** beszédfelismerés, speaker/fejezet, időzítés, felirat-stílus, fordítás, SRT/VTT és szerkeszthető szöveg.
- **AI clip finder:** highlight-javaslatok, kontextus és időbélyeg, chat/stream események összekapcsolása, manuális kiválasztás.
- **Thumbnail és grafika:** sablonok, variánsok, cím-/képkombinációk, platformonkénti méretek és preview.
- **Platformverziók:** hossz, képarány, cím, leírás, hashtag, thumbnail és CTA csatornánként.
- **Tartalomnaptár:** ötlet → draft → review → scheduled → published/failed, kampány és ismétlődő sorozat.
- **Közzététel:** közvetlen API-publikálás, ha engedélyezett; különben export és kézi publikálási útmutató.
- **Média- és jogkezelés:** felhasználási jog, zene, vendég-hozzájárulás, lejárat, forrás és eltávolítási kérés.

### 49.9. Közösség és rajongók
**Tulajdonosi határ:** A közösségi interakciók, moderációs ügyek és rajongói profilok felhasználói kezelőfelülete. A közös identitás és hitelesítés a 49.19 szerződését használja, a tagsági entitlement a 49.11-ből érkezik, a provider-összeköttetés a 49.7-ben marad; egyik sem másolható külön közösségi adattárolóba.
- **Fan account:** regisztráció, bejelentkezés, profil, preferenciák, adatletöltés/törlés és biztonsági beállítások.
- **Közösségi aktivitás:** kommentek, reakciók, szavazások, kérdések, beküldések, közösségi posztok.
- **Tagsági közösségi nézet:** a szintek, jogosultságok és entitlement a **49.11. Támogatás és tagság** modulból érkezik; itt a közösségi megjelenítés és hozzáférés-ellenőrzés marad.
- **Közösségi jutalmak:** jelvények, mérföldkövek, hűségpontok, kihívások és giveaway-szabályok.
- **Discord összekötés:** szerepkiosztás és visszavonás tagsági státusz alapján, botengedélyekkel és naplóval.
- **Moderáció:** szabályok, report queue, tiltás/korlátozás, fellebbezés, spamvédelem, AI-javaslat és emberi felülvizsgálat.

### 49.10. Bolt és kereskedelem
**Tulajdonosi határ:** ez a modul a creator saját termékkatalógusának, checkoutjának, rendelésének és digitális termékdeliveryjének gazdája. Tagság/előfizetés a 49.11, szponzoráció/affiliate üzleti folyamat a 49.12, összesített metrika a 49.13 modulhoz tartozik.
- **Termékkatalógus:** fizikai termék, merch, digitális letöltés, bundle, variáns, készlet, ár, adó- és szállítási szabályok.
- **Rendelések:** checkout, fizetési státusz, teljesítés, szállítás, visszatérítés, lemondás és rendeléshez kötött ügyfélszolgálat.
- **Promóciók:** kupon, ajándékkártya, árengedmény, termékcsomag és lejárat.
- **Digitális termékdelivery:** biztonságos letöltés, vásárlási entitlement és hozzáférés-visszavonás refund/chargeback esetén.
- **Termékoldalak:** lista, keresés, termékadat, média, SEO és Editor blokk; a termékadat a Store domainben marad.
- **Kereskedelmi megfelelőség:** payment/tax/VAT/invoicing/consumer-rights ellenőrzés a provider és jogi felülvizsgálat szerint.

### 49.11. Támogatás és tagság
**Tulajdonosi határ:** ez a modul a tip/support provider státusz, tagsági szintek, megújítás, perks és entitlement szabályok kanonikus gazdája. A Store termékrendelése és a Community felületi megjelenítése külön marad.
- **Támogatás:** egyszeri és visszatérő támogatás, célok, kampányhoz kötött support CTA, köszönőoldal/üzenet, provider-státusz.
- **Tagság:** szintek, billing period, előnyök, megújítás, lemondás, failed payment, refund/chargeback és entitlement lifecycle.
- **Member-only hozzáférés:** exkluzív tartalom/esemény és digitális hozzáférés; a COM/WEB felületek a kanonikus entitlementet fogyasztják.
- **Discord szerepszinkron:** tagsági entitlement alapján kiosztás/visszavonás, botengedélyekkel, retryval és auditnaplóval.
- **Supporter history:** privát támogatási előzmény, opt-in publikus felsorolás és adatvédelmi beállítások.

### 49.12. Szponzoráció és üzleti központ
**Tulajdonosi határ:** ez a modul a creator B2B üzleti kapcsolatainak, kampányainak, affiliate attribúciójának és szponzorációs deliverable-jeinek gazdája. Nem a Store rendelési adatforrása és nem az Analytics metrikatárolója.
- **Media kit és ajánlat:** exportálható press/media kit, rate card, üzleti dokumentum és ajánlat.
- **Kampánykezelés:** campaign cél, státusz, partner, deliverable, határidő, link/kód, jóváhagyás és eredményriport.
- **Affiliate:** partnerlink/kód, jutalék és konverzió kizárólag mérhető és jogszerű keretben.
- **Szponzori eszközök:** brand-safe assetek, kampányhoz rendelt tartalom/termék, linkek, UTM és riport.
- **Üzleti adatvédelem:** lead/deal dokumentumok külön jogosultsággal, hozzáférésnaplóval és retention policyvel.

### 49.13. Analitika és növekedés
**Tulajdonosi határ:** Az Analytics a mérési események, riportok, attribúció és aggregált olvasási modellek tulajdonosa; az eredeti rendelés, adás, tartalom, támogatás és kampány rekordja a saját domainjében marad. Nem elérhető vagy nem összehasonlítható provider-metrikából nem számolható tényként megjelenített összesítés.
- **Összesített dashboard:** platformonkénti nézettség, követők, engagement, streamidő, tartalomtípus és bevétel.
- **Adatminőség:** forrás, utolsó frissítés, becslés/valós adat, hiányzó és nem összehasonlítható metrikák jelzése.
- **Tartalomelemzés:** videó/clip összehasonlítás, megtartás és elérhető watch-time, publikálási idők, tesztelt variánsok.
- **Célok és kísérletek:** célkitűzés, mérföldkő, kísérlet, eredmény és következő javaslat.
- **SEO/AEO és webanalitika:** SEO teljesítménymutatók, keresési láthatóság, oldalmegtekintés, konverzió és kampány-UTM; canonical/robots/redirect metadata a WEB/SEO_PUBLICATION domain tulajdona.
- **Export és jelentés:** CSV/JSON, időszakos riport, forrásmegjelölés és csapatnak megosztható összefoglaló.

### 49.14. Automatizációk
**Tulajdonosi határ:** Az Automatizációk a workflow-definíció, trigger–feltétel–művelet kapcsolás, futási állapot és napló gazdája. Nem birtokolja az OBS-eszközt, külső accountot, tartalmat vagy rendelést; csak verziózott, jogosultságellenőrzött domain-actionökön keresztül működhet.
- **Workflow builder:** trigger → feltétel → művelet → eredmény/hibaág; vizuális építés és sablonok.
- **Triggerek:** stream online/offline, új follower/sub/event, tartalom státusz, időpont, rendelés, tagság, webhook és kézi indítás.
- **Akciók:** értesítés, draft készítés, címke, export, engedélyezett overlay/OBS művelet, publikálási előkészítés.
- **Biztonsági korlátok:** dry-run, idempotency, rate limit, jóváhagyás, retry, rollback és futási napló.
- **Hibakezelés:** időtúllépés, leállítás, újrapróbálás, hibás workflow karantén, értesítés és manuális helyreállítás.

### 49.15. SANCI AI
**Tulajdonosi határ:** A SANCI AI a modellkonfiguráció, költségkeret, memória-/adatengedély, javaslat, jóváhagyás és AI-futás kezelőfelülete. Az AI nem válik a weboldal, média, integráció, stream vagy kereskedelem párhuzamos adatgazdájává; az elfogadott műveletek ugyanazon domain API-kon és auditon mennek át.
- **AI Control Center:** modell/provider, költségkeret, kvóta, adatforrás, retention, memória, engedélyek és leállító kapcsoló.
- **AI chat és projektkontextus:** weboldal, brand, stream, tartalom, közösség és célok kontextusa jogosultság szerint.
- **Website Designer:** oldal/szekció/komponens létrehozás, design és responsive javítás, SEO/accessibility ellenőrzés.
- **Live Coach:** opt-in stream-/chat-/OBS-adatokból technikai figyelés, pillanatjelölés, javaslat és bizonytalanság jelzése.
- **Content Producer:** transcript, clip, vágás, felirat, fordítás, thumbnail, leírás, platformvariáns és export.
- **Community Assistant:** kérdések összegzése, moderációs javaslat, FAQ és tagsági/Discord művelet-előkészítés.
- **Business Analyst:** tartalom- és kampányteljesítmény, trendek, hipotézisek és mérhető kísérletek.
- **Automation Builder:** természetes nyelvből workflow draft, szimuláció, diff és jóváhagyás.
- **Multi-agent feladatok:** specialista feladatok összehangolása közös kontextussal, költségkorláttal és nyomon követhető eredménnyel.
- **Action safety:** az AI minden változtatást a domain API-n keresztül készít elő; kockázat szerint preview, diff, jóváhagyás, végrehajtás és rollback.

### 49.16. Globális keresés és parancspaletta
**Tulajdonosi határ:** a SEARCH domain a jogosultság- és site-scope szerint szűrt keresési index gazdája; a találat mindig a kanonikus domainrekordra navigál.
- **Globális kereső:** oldalak, assetek, tartalmak, termékek, kapcsolatok, workflow-k és beállítások keresése a felhasználó engedélyei szerint.
- **Command palette:** billentyűzetes műveletindítás és gyors navigáció; minden parancs a célmodul kanonikus műveletét hívja.
- **Mentett keresési/listanézetek:** szűrők, oszlopok, kedvencek és legutóbbi elemek; dashboard elrendezési preferenciái a SETTINGS domainben maradnak.
- **Indexfrissesség:** permission/site-váltás, törlés és domainmódosítás után index/cache invalidálás; stale állapot látható.

### 49.17. Értesítési központ
**Tulajdonosi határ:** a NOTIFICATION domain birtokolja az értesítést, kézbesítési próbálkozást és preferenciákat; a Dashboard csak összefoglalót jelenít meg.
- **Központ:** in-app/email/push kategóriák, prioritás, olvasott/olvasatlan állapot és forrásmodulra mutató link.
- **Preferenciák:** csatornánkénti opt-in/out, digest, csendes időszak, leiratkozás és adatvédelmi retention.
- **Delivery lifecycle:** queued/sent/delivered/failed ahol igazolható, retry, deduplikáció, rate limit és kézbesítési diagnosztika.
- **Domainkapcsolat:** stream, content, integration, automation, support és store eseményekből készül; nem saját üzleti eseményt talál ki.

### 49.18. Súgó és onboarding
**Tulajdonosi határ:** a HELP_CENTER domain birtokolja a súgócikkeket, fogalomtárat, onboarding progresszt és visszajelzést; az ADM shell kontextuális belépési pontot biztosít.
- **Kontextuális súgó:** az aktuális modulhoz/mezőhöz illeszkedő rövid útmutató és dokumentált korlátok.
- **Interaktív onboarding:** lépések, teljesítési állapot, kihagyás/újrakezdés és szerepkör/site-scope szerinti útvonal.
- **Fogalomtár és dokumentáció:** kereshető, verziózott leírások és hivatkozás a kapcsolódó funkciószerződésre.
- **Hibaelhárítás és technikai feedback:** emberi nyelvű magyarázat, diagnosztikai azonosító, hibajelentés/terméktámogatási kérés; ez nem a 49.11 fan-támogatási/tagsági pénzügyi domainje. Érzékeny adatot automatikusan redaktálni kell.

### 49.19. Beállítások, biztonság és adat
**Tulajdonosi határ:** A Beállítások a személyes és site-szintű konfiguráció, biztonsági policy, adatkezelési műveletek és naplók felülete. A csapatmeghívás/workspace-életciklus a 49.22, provider OAuth a 49.7, AI adat-/modellpreferenciák szakmai kezelése a 49.15 modulhoz tartozik, egységes jogosultsági ellenőrzéssel.
- **Profil és személyes preferenciák:** nyelv, időzóna, dátum/pénznem, accessibility és privacy preferenciák; aktív workspace/csapatkezelés a 49.22 modulhoz tartozik.
  - **49.19.Locale preferences (P09.5; 54.14.01):** Admin UI nyelve felhasználóhoz kötött preference, publikus oldal alapértelmezett és engedélyezett nyelve site-scoped; kérés-/látogatóválasztás felülírásának és fallback sorrendjét explicit szerződés szabályozza. LOC-001/003/004 csak fordítási és SEO-fogyasztó; nyelvváltás nem írhatja át a canonical tartalmat vagy a másik felület nyelvét. Negatív acceptance: Admin locale változás nem módosíthat public locale-t.
- **Jogosultsági policy és audit:** szerep-/műveletjogok szerveroldali szabályai; csapattag-meghívás és szerepkiosztás a 49.22 modulban történik.
- **Biztonság:** session, eszközök, jelszó/SSO későbbi támogatása, 2FA, rate limiting, secret rotation és gyanús aktivitás.
- **Adatkezelés:** export, törlés, retention, consent, cookie/adatvédelmi beállítások, adatfeldolgozók.
- **Biztonsági mentés:** konfiguráció és tartalom export, visszaállítási próba, verziózott backup és disaster recovery.
- **Állapot és naplók:** health, background job, queue, API-kvóta, hibák, események, auditálható adminműveletek.
- **SaaS csomag és használat:** csak összefoglaló/hivatkozás; a plan, usage, quota, billing és számla lifecycle kanonikus tulajdonosa a 49.22 modul.

### 49.20. Fejlesztői platform és API — későbbi platformfázis
**Tulajdonosi határ:** A fejlesztői platform a publikus fejlesztői API/SDK, kulcsok, kvóták és kompatibilitási szerződések gazdája. Nem váltja ki a belső domain API-kat; a provider-összeköttetések a 49.7, a külső bővítmények életciklusa a 49.21 modulban marad.
- **Dokumentált API:** verziózott endpointok, schema, hibakódok, auth és deprecation policy.
- **Integrációs SDK:** OAuth adapterek, webhook/event contractok, klienskönyvtár és példakód.
- **API key lifecycle:** létrehozás, scope, megjelenítés egyszer, rotáció, lejárat, visszavonás és audit.
- **Webhook registry/tester:** aláírás, retry, replay/delivery napló, tesztesemények és dead-letter diagnosztika.
- **Sandbox és developer tools:** elkülönített workspace, tesztadat, eseménynapló, API-kvóta és dokumentáció.
- **Külső integrációk:** rate limit, tenant/site scope, minimum jogosultság és biztonsági felülvizsgálat.

### 49.21. Bővítmények, widgetek és piactér — későbbi platformfázis
**Tulajdonosi határ:** A piactér és bővítménykezelő a harmadik féltől származó extension-manifest, telepítés, engedély, kompatibilitás és eltávolítás gazdája. A telepített kiegészítő nem hozhat létre jogosulatlan, párhuzamos tartalom-/fiók-/asset-tárolót; az eredeti domain- és API-szerződésekhez kapcsolódik.
- **Extension registry:** manifest, verzió, scope, permission, kompatibilitás, aláírás/eredet, frissítés és eltávolítás.
  - **49.21.Extension lifecycle (P06.1/P06.3/P09.1/P09.3; 54.7.11/54.16.02):** egyetlen közös manifest schema és provenance/signature ellenőrzés, install → activation → update/rollback → revoke/remove állapotgép, explicit capability/permission prompt, sandbox és kompatibilitási ellenőrzés. OBS/widget és Editor csak engedélyezett extensiont fogyaszt; provider OAuth marad 49.7-ben, API/SDK szerződés 49.20-ban. Negatív acceptance: manipulált manifest, revoked signer, jogosultság-eszkaláció, inkompatibilis verzió tiltása; stabil ID gap ellenőrzendő.
- **Widget/overlay SDK:** saját komponensek, konfigurációs séma, preview, események és verziózás.
- **Template/component marketplace:** sablonok, komponensek, overlayek és workflow-k; licenc, szerző, értékelés, frissítés és visszavonás.
- **Biztonságos bővítmény-életciklus:** permission review, izolált futtatás/sandbox, kompatibilitási teszt, supply-chain ellenőrzés, rollback és hozzáférés-visszavonás.
- **Marketplace üzleti modell:** díjazás/revenue-share és szerzői jogi/licencfeltételek csak külön jogi és pénzügyi felülvizsgálat után.

### 49.22. Csapat, több site és SaaS — tenant-alap most, fokozatos szolgáltatásindítás később
**Tulajdonosi határ:** A csapat és SaaS modul a workspace/site, tagság, meghívás, tenant-elválasztás, csomag és szervezeti jogosultság életciklusának gazdája. A felhasználói identitás, session és alapbiztonsági policy a 49.19-ben marad; a modul csak az ezekhez kötött workspace-hozzáférést kezeli.
- Több creator/site/workspace kezelése egy fiókból, egyértelmű aktív workspace választással.
- Meghívás, csapattagok, szerepek, projekt- és ügyfélhozzáférés, jóváhagyási folyamat.
- Agency/studio mód több creatorhoz, közös sablonok és ügyfél-specifikus brand.
- Előfizetés, csomagok, usage/kvóta, billing, számlázás, lemondás és adat-export.
- Tenant-izoláció, migráció, adatrezidencia és skálázási stratégia a jelenlegi fejlesztés kötelező alapja; a további alkotók éles felvétele csak igazolt biztonsági kapuk után történhet.
- **Munkaterület- és site-életciklus:** workspace/site választó, tulajdonos, alapértelmezett site, archiválás, átadás, domainhez kötött public URL és visszaállítás.
- **Csapattagság és biztonság:** meghívó lejárat/visszavonás, szerepkör és egyedi hozzáférés, aktivitásnapló, időszakos permission review; a session/auth továbbra is a 49.19 biztonsági szolgáltatása.
- **Kollaboráció:** revision conflict, szerkesztési jelenlét, review/approval, feladatok és értesítések ugyanazon Page Model és workflow domain fölött.
- **SaaS-csomagok:** entitlement, usage meter, quota, fair-use, billing webhook idempotencia, trial, upgrade/downgrade, szüneteltetés, lemondás, export és törlés; nincs második fizetési ledger.
- **Tenant isolation és support:** site-scoped D1/R2/cache/background job/webhook/export/restore, auditált és időben korlátozott support hozzáférés, adatrezidencia és migrációs stratégia.
- **Negatív acceptance:** cross-tenant ID/cache leak, role revoke, lejárt invite, billing replay, quota bypass, hibás site transfer, hiányos restore és audit nélküli admin hozzáférés.


---

## 50. Keresztmodulú, kötelező termékképességek

Ezek nem különálló menük: minden érintett modul közös követelményei.

1. **Többnyelvűség és nemzetköziesítés:** Admin és publikus web külön nyelve; locale-aware tartalom, dátum/időzóna/pénznem/számformátum; RTL; fordítási memória/szószedet; AI-fordítás emberi felülvizsgálattal; lokalizált SEO, Open Graph, alt text és URL; nyelvenkénti fallback.
2. **Akadálymentesség:** WCAG 2.2 AA cél; billentyűzet, fókusz, screen reader, kontraszt, reduced motion, felirat/átirat, érthető hibák, nagyítás és touch célterület.
3. **Reszponzivitás:** mobil, tablet, desktop, széles canvas és portrait/landscape; valódi mobil szerkesztési folyamat, nem csak összenyomott desktop.
4. **Megbízhatóság:** autosave státusz, offline/gyenge kapcsolat jelzése, konfliktusfeloldás, idempotens műveletek, retry, background job státusz és adatvesztés elleni védelem.
5. **Visszaállíthatóság:** undo/redo, verzióelőzmény, diff, restore, export/backup és törlés előtti függőségi ellenőrzés.
6. **Adat- és jogosultsági konzisztencia:** közös domain command, szerveroldali authorization, tenant/site scope, érzékeny adatok redakciója és követhető műveletnapló.
7. **Kereshetőség és felfedezhetőség:** globális keresés, modulon belüli keresés, szűrés, rendezés, címkék, kedvencek, recent items és üres állapotokból induló útmutatás.
8. **Értesítések:** egységes notification center, kategória, súlyosság, preferencia, digest és csendes időszak; ne legyen duplikált vagy félrevezető értesítés.
9. **Adatvédelem és tartalmi jogok:** consent, retention, export/delete, vendég-hozzájárulás, copyright, zenei licencek, személyes adatok és AI-feldolgozás szabályai.
10. **Teljesítmény és üzemeltetés:** Core Web Vitals, cache, image optimization, queue/worker limitek, observability, költség- és kvótafigyelés, backup/restore próba.
11. **Import/export és hordozhatóság:** oldal/content/media/brand/workflow export, CSV/JSON és támogatott szabványos formátumok; külső szolgáltatóhoz kötöttség csökkentése.
12. **Tesztelhetőség:** domain unit/integration, API authorization, migration, UI interaction, responsive/accessibility, end-to-end és éles smoke tesztek.
13. **AI átláthatóság:** generált tartalom jelölése, forrás és bizonytalanság, modell- és költséginformáció, jóváhagyás, módosítási diff és felhasználói visszajelzés.
14. **Felhasználóbarát hibaállapotok:** emberi nyelvű magyarázat, teendő, újrapróbálás és support/export lehetőség; technikai részletek a diagnosztikában maradnak.

---

## 51. Külső termékekből vizsgálandó funkcióminták

Az alábbiak kutatási alapok, nem automatikus implementációs döntések. A fejlesztés előtt az aktuális hivatalos dokumentációt, licenceket, API-korlátokat, biztonságot és kompatibilitást ellenőrizni kell.

- **OBS Studio:** scenes/sources, frontend API, plugin API, Python/Lua scripting, browser sources és WebSocket-vezérlés. Forrás: https://docs.obsproject.com/ és https://obsproject.com/kb/remote-control-guide.
- **Streamlabs:** alert box, chat box, event list, goals, tip jar, loyalty, media share, hotkeys, collab/dual output és widget témák. Forrás: https://support.streamlabs.com/hc/en-us/articles/14698267028379-New-to-Streamlabs-Start-Here és https://streamlabs.com/stream-widgets.
- **StreamElements:** overlay builder, custom widgets, alerts, chatbot commands/variables/timers/spam filters. Forrás: https://docs.streamelements.com/.
- **Restream:** többplatformos stream, unified chat, platformonkénti capability, analytics, replay/transcript és tartalék stream. Forrás: https://restream.io/live/multistreaming és https://support.restream.io/en/articles/2379624-what-is-restream-chat.
- **Webflow:** vizuális canvas, shared components/libraries, CMS, interakciók, staging/publishing, locale-onkénti tartalom és SEO. Forrás: https://webflow.com/feature/cms és https://help.webflow.com/hc/en-us/articles/33961240752147-Webflow-Localize-overview.
- **Framer:** AI segítségével létrehozott CMS-collectionök, draft/publish, lokalizáció, locale-onkénti meta és RTL. Forrás: https://www.framer.com/cms/ és https://www.framer.com/help/localization/.
- **Elementor:** kereshető widget-panel, globális widgetek, responsive beállítások, globális brand settings és theme builder. Forrás: https://developers.elementor.com/docs/editor/widgets-panel.html és https://elementor.com/products/website-builder/.
- **Descript:** transcript-alapú vágás, filler-word eltávolítás, zajjavítás, felirat, AI co-editor, remote recording és klipkészítés. Forrás: https://www.descript.com/features.
- **Fourthwall:** saját márkájú shop, tagsági szintek, digitális tartalom, tagsági analitika, Discord-integráció, kuponok és merchandise. Forrás: https://fourthwall.com/features és https://fourthwall.com/memberships.
- **Twitch Developer Platform:** EventSub, chat, extensions, API, authentication és platformonkénti engedélyek. Forrás: https://dev.twitch.tv/docs/ és https://dev.twitch.tv/docs/eventsub/.
- **W3C/WCAG:** akadálymentességi kritériumok és lokalizáció. Forrás: https://www.w3.org/WAI/standards-guidelines/wcag/.

### 51.1. A SANCI platform megkülönböztető értéke
Nem az a cél, hogy minden külső termék teljes másolata készüljön el. A cél az, hogy a creator egy közös Brand Kit, kanonikus adatok, Visual Editor, OBS/Stream Studio, tartalomgyártás, integrációk, közösség, commerce, automatizáció és AI segítségével egy összefüggő munkafolyamatot kapjon. A külső termékben talált jó funkció csak akkor kerül át, ha valódi felhasználói problémát old meg, jogszerűen megvalósítható és fenntartható.

---

## 52. Menütérkép felülvizsgálata a felhasználóval

A 49. fejezet a teljes javasolt menütérkép és funkciókatalógus. Ez az áttekintés nem lezárás: a felhasználói visszajelzés alapján új funkciót a megfelelő menüpont alá kell illeszteni, majd a kanonikus domain-, adat-, jogosultság-, teszt- és fázisleírást is frissíteni kell. Azonos képességet nem szabad párhuzamos menüben másik implementációként létrehozni.

A visszajelzés feldolgozási szabályai:
- **Kell:** bekerül a megfelelő menübe és a részletes funkciókatalógusba.
- **Máshova kell:** a felelősség szerinti modulba kerül, az eredeti helyről hivatkozással.
- **Nem kell:** csak explicit termékdöntéssel hagyható el; meg kell vizsgálni, érint-e más funkciót.
- **Később kell:** a teljes termékcél része marad, függőségekkel és fázissal.
- **Nem megvalósítható közvetlenül:** adapter, exportos alternatíva vagy korlátozás dokumentálása szükséges.
- A specifikációs menütérkép nem azonos az éles menüvel: későbbi fázis funkciója a tervben marad, de nem jelenhet meg működő éles menüpontként; a 49.UX.8 láthatósági szabálya kötelező.



---

## 53. Külső platformok összehasonlító elemzése és SANCI-döntések

**Cél:** a külső szolgáltatások ismert képességeiből követelményeket vezetünk le. Ez funkcionális benchmark, nem teljes körű jogi, biztonsági vagy API-audit, és nem állítja, hogy bármely felsorolt képesség már megvalósult a SANCI rendszerben.

### 53.1. Weboldalépítők: Webflow, Framer, Elementor

**Megfigyelt minták**
- Vizuális canvas, drag-and-drop, elem-/widget-könyvtár, rétegek/navigátor és kontextusfüggő tulajdonságok.
- Újrahasználható komponensek, globális stílusok/tokens, sablonok, dinamikus CMS-gyűjtemények és mezőkapcsolatok.
- Reszponzív breakpointok, előnézet, draft/staging és külön publikálás.
- Lokalizált tartalom, képek/alt szövegek, locale-specifikus SEO és közösségi metaadatok.
- AI-segítség a létrehozásban, de a szerkesztőnek továbbra is átlátható, kézzel javítható struktúrát kell adnia.

**SANCI-követelmény**
- Valódi Visual Editor: Element Library + Canvas + Layers/Outline + Inspector + breakpoint-váltó + preview.
- Egy Property Registry és egy Page Model; nincs párhuzamos régi szerkesztő.
- Külön fogalom legyen a site template, page template, section template, reusable component, symbol/instance és design token.
- A globális változtatás előtt mutassuk meg az érintett komponenseket; legyen diff és visszaállítás.
- A CMS/dinamikus blokkok kanonikus domainrekordokat jelenítsenek meg, ne másolják azokat a Page Modelbe.
- Lokalizáció locale-onkénti tartalom-, kép-, alt-text-, slug-, SEO- és Open Graph-értékekkel.

**Ne másoljuk át:** egy teljes külső builder belső architektúráját vagy annak licencelt komponenseit. A funkcionális mintát és a használhatósági elvet vesszük át.

### 53.2. OBS, Streamlabs, StreamElements és Stream Deck

**Megfigyelt minták**
- OBS scene/source vezérlés és állapot; WebSocket-alapú külső vezérlés.
- Browser source-ra épülő overlayek és widgetek; alert, event list, chat, célmérő, timer, címke és egyedi widget.
- Chatbot parancsok, változók, időzítők, spamvédelem, moderáció és interaktív modulok.
- Eseményfüggő alert-variánsok, hangeffektek, vizuális témák, hotkeyek és külső vezérlők.

**SANCI-követelmény**
- Külön OBS/Stream Tools modul; párosítás, kapcsolatdiagnosztika, scene/source állapot, csak támogatott vezérlési műveletek.
- Overlay Studio külön vászonnal, safe area-val, méret-/pozíciókezeléssel, browser-source URL-lel, előnézettel és verziózással.
- Widgetkönyvtár: alerts, event list, chat, goals, countdown/timer, now playing, sponsor panel, QR/link panel, poll, giveaway, viewer queue.
- Eseményszabályok: eseménytípus + feltétel + widget/akció + cooldown + teszt + napló.
- Chatbot: parancsok, aliasok, role/permission, változók, timer, spam/link filter, shoutout, FAQ, quote/counter és moderátori kontroll.
- Macro/shortcut/Stream Deck/MIDI/HTTP-webhook adapterek engedélyezett műveletlistával, dry-run-nal és visszajelzéssel.
- A weboldal ne állítsa, hogy közvetlenül irányít bármely OBS plugint. A dokumentált OBS WebSocket és browser source az alap; natív plugin vagy desktop companion külön projekt- és biztonsági döntés.

**Kritikus biztonsági döntés:** az OBS vezérlő ne legyen nyitott internetes végpont. A kapcsolatot hitelesíteni kell, a titkot védeni kell, veszélyes műveleteket pedig jogosultsághoz és explicit jóváhagyáshoz kell kötni.

### 53.3. Multistream és közös chat: Restream és hasonló szolgáltatások

**Megfigyelt minták**
- Több célplatform egy adásból, platformonkénti cím/leírás és célállapot.
- Egyesített chat és közös streamirányító felület.
- Analitika, felvétel/visszajátszás és tartalék stream, ha a szolgáltatás és a csomag támogatja.

**SANCI-követelmény**
- Platformonkénti capability-mátrix: streamelés, chat olvasás/írás, események, publikálás, analitika, jogosultság és limit.
- Multistream csak igazolt technikai útvonalon: külső szolgáltató adapterrel vagy későbbi, külön infrastruktúrával. A Cloudflare Worker önmagában nem videótranszkóder vagy RTMP-relay.
- Unified Chatban minden üzenethez forrásplatform, idő, author, moderációs státusz és küldési lehetőség jelölése.
- A válasz csak akkor küldhető ki, ha a platform és az engedélyezett scope támogatja; platformonkénti hibák és részleges siker látszódjanak.
- A tartalék stream/felvétel legyen opcionális, költség- és adatmegőrzési szabályokkal.

### 53.4. Tartalomgyártás: Descript és Canva

**Megfigyelt minták**
- Transcript-alapú videó-/hangvágás, automatikus átirat és felirat, zajcsökkentés, kiemelés- és klipjavaslat.
- Többrétegű timeline, sablonok, képarány-átalakítás, feliratstílusok, thumbnail/grafika és platformhoz igazított export.
- AI-műveletek természetes nyelvű instrukcióval, de visszavonható vagy ellenőrizhető eredménnyel.

**SANCI-követelmény**
- Tartalomkönyvtár és média-nyilvántartás; VOD/clip/Short/Reel/post/audio/podcast/campaign asset.
- Transcript, időbélyeg, speaker/fejezet, SRT/VTT, fordítás és kézzel javítható felirat.
- Highlight-kereső, amely időbélyeget, okot és forráseseményt ad; az AI-javaslat nem publikál automatikusan.
- Első vágóeszközök: trim, split, crop/reframe, képarány, felirat, hangszint, egyszerű átmenet, brand overlay, export preset.
- Komplex renderelésnél külön feldolgozó infrastruktúra/szolgáltató kell; a Worker nem hosszú videórenderelő.
- Minden generált fájlhoz forrás, licencek, generálási státusz, verzió és felhasználási jogok.

### 53.5. Monetizáció és közösség: Fourthwall, Patreon

**Megfigyelt minták**
- Többféle tagsági szint, havi/éves előfizetés, tagsági előnyök és exkluzív tartalom.
- Fizikai és digitális termékek, kuponok, promóciók, támogatás, termék- és tagsági analitika.
- Rajongói profilok, posztok, kommentek, pollok, csoportos chat/DM és Discord-szerepkapcsolás.

**SANCI-követelmény**
- Saját közösségi/fan fiók elkülönített jogosultsági és adatvédelmi határral.
- Termék-, rendelés-, payment-, entitlement- és tagság-domain külön; a vásárlás/tagság ad jogosultságot, nem a kliens által küldött állapot.
- Fizikai termék, digitális letöltés, bundle, kupon, támogatás, tagsági szint, exkluzív tartalom és Discord-role mapping.
- Fizetéshez külső, erre alkalmas szolgáltató és webhook-ellenőrzés kell; kártyaadatot a SANCI nem tárol.
- Refund, lemondás, sikertelen megújítás és chargeback következetesen frissítse a jogosultságot.
- Rajongói közösség nem válhat az Admin belső felületévé; külön publikus/member UI és moderációs felület szükséges.

### 53.6. Integrációs platformok: Zapier, Buffer és Hootsuite

**Megfigyelt minták**
- Trigger → feltétel → akció workflow, újrapróbálás, futási előzmény és külső webhook.
- Központi tartalomnaptár, csatornánként testreszabott poszt, időzítés, draft/approval és teljesítményadat.
- Közösségi említések/trendek figyelése és riportálás, ahol az API és a szolgáltatási hozzáférés ezt lehetővé teszi.

**SANCI-követelmény**
- Visual Workflow Builder: trigger, condition, action, branch, delay, approval, retry, timeout, dry-run, run log, disable és rollback/compensation ahol lehetséges.
- Triggerként csak hitelesített, deduplikált esemény; minden futás kapjon azonosítót.
- Tartalomnaptár csatornánkénti változattal, időzónával, preview-val, státuszokkal, jóváhagyással és sikertelen publikálás utáni újrapróbálással.
- A közvetlen publikálás szolgáltatónkénti képesség- és app-review-függő; ahol nincs engedély, export/kézi publikálási útvonal szükséges.
- Social listening és trendfigyelés csak jogszerű, ténylegesen elérhető API-adatból; ne ígérjünk teljes internetes megfigyelést.

### 53.7. Platform API-k: Twitch, YouTube, TikTok, Discord és Kick

**Kötelező szabály:** a szolgáltatónevek nem egyenértékű képességeket jelentenek. Minden adapterhez dokumentált capability-nyilvántartás szükséges, amely tartalmazza: olvasás, írás, publikálás, live/chat, analytics, webhook/event, engedély/scope, kvóta, review, region/account restrictions és fallback.

- **Twitch:** OAuth, EventSub, chat, live státusz, adásrend, elérhető videó/clip/analitika. Scope-minimalizálás, tokenvédelem és webhook-/WebSocket-kezelés szükséges.
- **YouTube:** csatorna, videó/playlist, live broadcast, feltöltés, metaadat és elérhető analitika. API-kvóta, OAuth, feltöltési állapot és projekt-ellenőrzési követelmények kezelendők.
- **TikTok:** profil és videó megjelenítése; Content Posting API külön engedélyezési és domain-/app-feltételekkel. A közvetlen publikálást és a draft-feltöltést külön képességként kell kezelni.
- **Discord:** OAuth, bot, guild/channel/role, webhook, események és tagság-jogosultság; minimális botjogosultság és szerveroldali ellenőrzés szükséges.
- **Kick (INT-016, 37.4):** az aktuális hivatalos OAuth 2.1/PKCE, Users/Channels/Livestreams, Chat, Events/webhook és engedélyezett moderáció/rewards/ads végpontok képesség- és scope-mátrixa szerint. Nem igazolt Schedule, VOD, feltöltés és beágyazás nem szimulálható. Az Integrációk az adatgazda; Live, Overlay, Chat, Automations és Editor csak jogosultság-ellenőrzött fogyasztó.

### 53.8. Megkülönböztető SANCI-érték

A platform ereje nem az, hogy mindenből legyen egy gyengébb másolat. A közös munkafolyamat a lényeg:
1. Egy Brand Kit szolgálja a weboldalt, overlayt, thumbnailt, posztot és terméket.
2. Egy tartalomrekord kapcsolja össze a VOD-ot, klipet, publikálási tervet, fordításokat és analitikát.
3. Egy adásrend táplálja a weboldalt, Dashboardot, emlékeztetőt és tartalomtervezést.
4. Egy jogosultsági/entitlement domain kapcsolja össze a vásárlást, tagságot, exkluzív tartalmat és Discord-szerepet.
5. Az automatizáció és az AI ugyanazokat a hitelesített domainműveleteket hívja, mint a kézi Admin.
6. Minden külső adatnál látszik a forrás, frissesség, jogosultság és hiba.
7. Minden kockázatos AI-/automatizációs műveletnél van preview, diff, jóváhagyás és napló.

---

## 54. Teljes, felülvizsgálatra szánt SANCI9517 funkciókatalógus

**Szerepe:** teljes lefedettségi/review checklist, nem önálló modulhierarchia és nem külön, második kanonikus funkciólista. Minden tételét a szemantikai audit során hozzá kell rendelni a 49. fejezet megfelelő tulajdonosmoduljához és — ahol már kiosztott — a 24. fejezet stabil funkcióazonosítójához. Ha itt önállóan szerepel egy képesség, de a kanonikus modulban nincs megfelelője, azt hiányként kell kezelni és a tulajdonosmodul alatt rögzíteni; ha ugyanaz a képesség több helyen szerepel, a többi előfordulás ellenőrző hivatkozás, nem külön implementáció. Nem jelenti, hogy minden elem az első kiadásba kerül, vagy hogy már implementált. A fázis a megvalósítás sorrendjét szabja meg, nem töröl funkciót a végső célból.

### 54.1. Admin alapélmény és Dashboard
- [ ] Egyetlen Admin shell és design system, oldalsáv, almenük, breadcrumbs, mobil navigáció kizárólag a 49.UX megjelenítési specifikációja szerint; a domainenkénti munkafelület feladatspecifikus. Minden hitelesített route-ról közvetlen Főoldal elérés, a 49.UX.4/7–8 teljes útvonalmátrixával.
- [ ] Áttekintő kártyák: weboldal, live, adásrend, kapcsolatok, tartalom, feladatok.
- [ ] Gyorsműveletek és legutóbbi aktivitás.
- [ ] Teendők, figyelmeztetések, hibák és elakadt folyamatok.
- [ ] Globális kereső, command palette, kedvencek, legutóbbi elemek.
- [ ] Kontextuális súgó, onboarding, üres állapotok és emberi nyelvű hibák.
- [ ] Értesítési központ, prioritások, digest és csendes időszak.
- [ ] Valós adatfrissesség, loading/empty/error/stale/partial állapot.

### 54.2. Saját weboldal és Visual Editor
- [ ] Oldal CRUD, hierarchia, slug, átnevezés, duplikálás, archiválás és törlés.
- [ ] Navigáció, dropdown/nested menü, footer, mobilmenü, belső/külső link.
- [ ] Egyetlen Visual Editor: elemkönyvtár, canvas, Layers/Outline, Inspector.
- [ ] Drag/drop, kijelölés, átrendezés, csoportosítás, duplicate, törlés, zoom/pan.
- [ ] Undo/redo, mentési állapot, konfliktusfeloldás, revision history és restore.
- [ ] Szöveg, heading, kép, videó/embed, gomb, link, ikon, lista, kártya, űrlap, divider, spacer, grid/flex/section/container.
- [ ] Dinamikus SANCI blokkok: live, következő stream, adásrend, játékprofil, videó/clip feed, social links, termék, tagság, támogatás és közösségi CTA.
- [ ] Desktop/tablet/mobile preview, breakpointonkénti override, öröklés és portrait/landscape.
- [ ] Globális design tokens: színek, fontok, tipográfia, spacing, border, radius, shadow, layout.
- [ ] Site/page/section/component sablonok, reusable komponensek, instance/override/detach, verziózás és rollback.
- [ ] Előnézet, draft, validálás, publikálás, visszavonás és publikált snapshot megőrzése.
- [ ] SEO: title, description, canonical, robots, Open Graph, social image, sitemap, robots.txt, structured data, redirect, 404.
- [ ] Domain/DNS/HTTPS státusz, favicon, brand assets, coming-soon/maintenance.
- [ ] Űrlapok, validáció, spamvédelem, adatkezelési hozzájárulás és beküldés-kezelés.
- [ ] Webes teljesítmény, képméretezés, lazy loading, cache és Core Web Vitals.

### 54.3. Brand Kit és Design Studio
- [ ] Logóvariánsok, színek, betűcsaládok, ikonstílus, vizuális szabályok.
- [ ] Overlay, thumbnail, intro/outro, watermark, social post, merch és email sablonok.
- [ ] Brand-safe színek/fontok és kontrasztellenőrzés.
- [ ] Globális és komponensszintű tokenek, theme-változatok és dark/light.
- [ ] SVG/PNG/WebP és megfelelő exportméretek.
- [ ] Licenc, forrás, tulajdonos, verzió és asset-használati helyek.
- [ ] Brand consistency ellenőrzés, AI-javaslat és kézi jóváhagyás.

### 54.4. Média- és erőforráskönyvtár
- [ ] Egy asset registry és asset ID, R2 bináris tárolással, D1 metaadattal.
- [ ] Képek, videók, hangok, ikonok, fontok, dokumentumok, thumbnailök és exportok.
- [ ] Egyenkénti/tömeges feltöltés, progress, cancel, retry és megszakadt feltöltés helyreállítása.
- [ ] MIME-/méretellenőrzés, feldolgozási státusz, preview/thumbnail és biztonsági ellenőrzés.
- [ ] Címke, keresés, gyűjtemény, alt text, licenc, forrás és crop/focal point.
- [ ] Használati helyek, függőségi figyelmeztetés és biztonságos archiválás/törlés.
- [ ] Metaadatmódosítások megjelenése minden hivatkozási helyen.

### 54.5. Kapcsolatok és integrációk
- [ ] Integrációs központ: Twitch, YouTube, TikTok, Discord, Kick és későbbi szolgáltatók.
- [ ] Connect/disconnect/reconnect, fiók-/csatornaválasztás, scope és lejárat.
- [ ] Tokenfrissítés, revoke, titkos tárolás, CSRF/state és site ownership.
- [ ] Capability/scope mátrix, API-kvóta, provider health és diagnosztika.
- [ ] Webhook aláírásellenőrzés, replay-védelem, deduplikáció, retry és dead-letter.
- [ ] Szinkronnapló, utolsó siker/hiba, kézi újraszinkron és konfliktusfeloldás.
- [ ] Későbbi email, naptár, fizetés, affiliate, CRM és cloud-storage adapterek.
- [ ] Nem támogatott funkció egyértelmű jelölése és alternatív folyamat.

### 54.6. Live, Stream Studio és adásrend
- [ ] Live/offline állapot és adatfrissesség platformonként.
- [ ] Cím, kategória/játék, kezdés, nézőszám és elérhető streammetrikák.
- [ ] Stream player/embed és offline fallback.
- [ ] Egyetlen adásrend-domain: események, ismétlődések, időzóna, ütközések.
- [ ] Draft/scheduled/confirmed/postponed/cancelled/completed állapot.
- [ ] Twitch/YouTube sync, irány/prioritás, konfliktuskezelés és szinkronelőzmény.
- [ ] Játékprofilok, kapcsolódó tartalom, publikus naptár, countdown és későbbi iCal.
- [ ] Stream előtti checklist, technikai próba, jegyzetek, markerek és highlight-pontok.
- [ ] Multistream célok és platformonkénti metadata csak igazolt capability szerint.
- [ ] Unified Chat, platformjelölés, moderációs státusz, küldési engedély és részleges hiba.
- [ ] Felvétel/backup/replay csak tényleges technikai lehetőség és tisztázott tárolási költség mellett.

### 54.7. OBS, overlayek, chatbot és stream-eszközök
- [ ] OBS-párosítás, hitelesítés, kapcsolatstátusz, reconnect és diagnosztika.
- [ ] Scene/source lista, állapot, scene-váltás, visibility, audio mute/volume a támogatott műveletek szerint.
- [ ] Overlay Studio, browser source, canvas, safe area, méret, pozíció, scene-variáns.
- [ ] Alert box és eseményvariánsok follow/sub/gift/cheer/raid/tip/purchase eseményekre, ha elérhetők.
- [ ] Event list, chat box, goal/progress, countdown/timer, now-playing, sponsor/QR/link widget.
- [ ] Poll, giveaway, loyalty/points, viewer queue és media request csak jogosultsággal és szabályokkal.
- [ ] Widgetteszt, preview, verziózás, rollback és megosztható overlay URL.
- [ ] Chatbot parancsok, aliasok, változók, timerek, quote/counter, shoutout és FAQ.
- [ ] Spam/linkvédelem, slow/follower/sub-only policy ahol a platform engedi, moderációs napló.
- [ ] Hotkey, Stream Deck/Macro Deck/MIDI/webhook adapter, allowlist, dry-run és végrehajtási eredmény.
- [ ] Plugin/widget registry, verzió, kompatibilitás, permission, eredet, frissítés és eltávolítás.
- [ ] Natív OBS plugin vagy desktop companion csak külön, dokumentált biztonsági tervvel.

### 54.8. Tartalomkönyvtár és Content Studio
- [ ] VOD, clip, highlight, long-form, Short/Reel, post, image, audio, podcast és replay.
- [ ] Közös content ID, platform ID, cím, leírás, thumbnail, időtartam, URL, státusz és jogadat.
- [ ] Keresés, szűrés, rendezés, bulk action, duplikáció-észlelés és gyűjtemények.
- [ ] Tartalomnaptár és státuszfolyam: idea/draft/review/ready/scheduled/publishing/published/failed.
- [ ] Transcript, időbélyeg, speaker/fejezet, felirat, SRT/VTT, fordítás és export.
- [ ] AI highlight/clip-javaslat forrás-időbélyeggel, indoklással és emberi választással.
- [ ] Videóvágás: trim/split/crop/reframe/aspect ratio, felirat, hang, átmenet és brand overlay.
- [ ] Thumbnail/grafika-sablon, variánsok, platformméretek és preview.
- [ ] Platformonkénti cím, leírás, hashtag, CTA, képarány és publikálási státusz.
- [ ] API-publikálás ahol engedélyezett; egyébként export és kézi közzétételi útmutató.
- [ ] Zene-/videójog, vendéghozzájárulás, lejárat, forrás és eltávolítási kérés.
- [ ] Tartalomból weboldali feed, social poszt és analitika ugyanazon canonical rekord alapján.

### 54.9. Közösség és rajongói fiókok
- [ ] Publikus fan regisztráció/bejelentkezés, profil, preferencia, adatletöltés/törlés.
- [ ] Posztok, kommentek, reakciók, pollok, kérdések, beküldések és események.
- [ ] Követés, értesítés, jelvény, mérföldkő, kihívás és közösségi jutalom.
- [ ] Tagsági szintek, exkluzív poszt/video/audio, member-only stream és archívum.
- [ ] Discord szerver/csatorna/role mapping entitlement alapján.
- [ ] Moderációs queue, report, appeal, korlátozás/tiltás, spamvédelem és audit.
- [ ] AI moderációs javaslat, bizonytalanság és emberi felülvizsgálat.
- [ ] Public/member-only/private hozzáférés szerveroldali ellenőrzése.
- [ ] Közösségi szabályzat, adatvédelmi és korhatár-/tartalmi szabályok.

### 54.10. Bolt, támogatás és bevétel
- [ ] Fizikai termék, merch, digitális termék, bundle, limited drop és preorder.
- [ ] Variánsok, SKU, ár/pénznem, készlet, kategória, kollekció, media és SEO.
- [ ] Terméklista, termékoldal, keresés, kosár, checkout-integráció és rendelés-visszaigazolás.
- [ ] Rendelésállapot, fizetés, teljesítés, tracking, cancel, refund és support.
- [ ] Kupon, ajándékkártya, promóció, kampány, bundle és lejárat.
- [ ] Biztonságos digitális delivery, entitlement és visszavonás refund/chargeback esetén.
- [ ] Egyszeri támogatás, visszatérő támogatás, célmérő és köszönőüzenet.
- [ ] Tagsági előnyök, kedvezmények, termékdrop és tagság–Discord összekapcsolás.
- [ ] Szponzorációs media kit, ajánlat, deliverable, határidő, kampánylink és riport.
- [ ] Affiliate link/kód, jutalék és konverzió csak mérhető/jogszerű keretben.
- [ ] Bevételi források, platformdíjak, refundok és export; nem könyvelési/adótanácsadási helyettesítő.
- [ ] Fizetési, adózási, számlázási, fogyasztóvédelmi és GDPR-követelmények ellenőrzése.

### 54.11. Analitika és növekedés
- [ ] Platformonkénti követő-/nézettség-/engagement-/streamidő-mutatók, ha elérhetők.
- [ ] Tartalom- és csatorna-összehasonlítás, trendek, időszakok és célok.
- [ ] Adatforrás, időbélyeg, frissesség, becsült/valós adat és hiányzó metrika jelzése.
- [ ] Webanalitika, UTM, konverzió, SEO és publikált oldalak teljesítménye.
- [ ] Thumbnail/cím/időzítés kísérletek és mérhető eredmények, ha elég adat áll rendelkezésre.
- [ ] Kampány-/szponzorriport, CSV/JSON export és időszakos jelentés.
- [ ] AI-elemzés hipotézisekkel, forrással és bizonytalansággal; nem garantált növekedési ígéret.

### 54.12. Automatizációk és workflow-k
- [ ] Vizuális trigger → condition → action → branch modell.
- [ ] Triggerek: stream, platformesemény, schedule, tartalom, rendelés, tagság, webhook, időzítés.
- [ ] Akciók: értesítés, draft, címke, export, overlay/OBS parancs, publikálási előkészítés.
- [ ] Sablonok, verziózás, aktiválás/leállítás és jogosultság.
- [ ] Dry-run, preview, jóváhagyás, idempotency, rate limit, retry, timeout és napló.
- [ ] Sikertelen ág, karantén, értesítés, kézi helyreállítás és rollback/kompenzáció.
- [ ] AI-ból létrehozott workflow először draft/szimuláció; csak jóváhagyás után éles.

### 54.13. SANCI AI és multimodális asszisztensek
- [ ] AI Control Center: provider/model, költségkeret, kvóta, retention, adatforrás és stop switch.
- [ ] Projekt-/brandkontextus jogosultsággal és megtekinthető forrásokkal.
- [ ] Website Designer: oldal/komponens/dizájn/responsive/SEO/accessibility javaslat.
- [ ] Live Coach: opt-in technikai jelzések, pillanatjelölés és stream-/chat-összegzés.
- [ ] Content Producer: transcript, clip, felirat, fordítás, thumbnail, cím és platformvariáns.
- [ ] Community Assistant: FAQ, összegzés, moderációs javaslat és tagsági művelet-előkészítés.
- [ ] Business Analyst: tartalom/kampány elemzés, hipotézis, mérhető teszt.
- [ ] Automation Builder: természetes nyelvből workflow-draft, szimuláció és diff.
- [ ] Kép-/grafika-/hang-/videógenerálás megfelelő külső modellel/szolgáltatóval, licenc- és költségkorláttal.
- [ ] AI-művelet domain API-n át; kockázati szint, preview, jóváhagyás, napló és visszaállítás.
- [ ] Generált tartalom jelölése, forrás és bizonytalanság, felhasználói visszajelzés.
- [ ] Manuális, AI nélküli út minden alapvető termékfolyamathoz.

### 54.14. Többnyelvűség és nemzetközi használat
- [ ] Admin és publikus web külön nyelvi beállítással.
- [ ] Magyar elsődleges nyelv, további nyelvek fokozatos bevezetése.
- [ ] Locale-onkénti oldal-/CMS-tartalom, menü, média, alt text, SEO és Open Graph.
- [ ] Lokalizált slug/URL, hreflang/canonical szabályok és nyelvi fallback.
- [ ] Dátum/idő/pénznem/szám lokalizáció, időzóna és nyári időszámítás.
- [ ] RTL layout, billentyűzet, font fallback és hosszabb fordítások tesztje.
- [ ] Fordítási memória/szószedet és AI-fordítás emberi jóváhagyással.
- [ ] Nyelvváltó, automatikus nyelvajánlás és felhasználói választás megőrzése.

### 54.15. Beállítások, biztonság, adatvédelem és megbízhatóság
- [ ] Profil, site/workspace, locale, timezone, dátum/pénznem és preferenciák.
- [ ] Szerepek: owner/admin/editor/moderator/analyst/commerce és modulonkénti engedély.
- [ ] Szerveroldali authorization, site/tenant izoláció és minimális jogosultság.
- [ ] Session, 2FA/SSO később, secret rotation, rate limit és gyanús aktivitás.
- [ ] Titok/token/payment adat redakció; titkosított token storage.
- [ ] Consent, cookie/privacy, retention, export/delete és adatfeldolgozók.
- [ ] Backup, restore próba, verziózott mentés, import/export és disaster recovery.
- [ ] Health, job queue, webhook, API-quota, error log és audit log.
- [ ] Idempotencia, retry, timeout, cache invalidation, stale-data és partial-failure kezelés.
- [ ] Undo/redo, revision diff, restore és törlés előtti függőségi vizsgálat.
- [ ] WCAG 2.2 AA cél, reduced motion, screen reader, kontraszt, fókusz és touch target.
- [ ] Mobil/tablet/desktop, gyenge hálózat, offline-jelzés és adatvesztés elleni védelem.
- [ ] Tesztek: domain, integration, authorization, migration, UI, accessibility, responsive, E2E és smoke.

### 54.16. Fejlesztői platform, bővítmények, csapat és SaaS
- [ ] Dokumentált API, webhook registry, API-key kezelés, tesztelő és sandbox.
- [ ] Extension/widget/overlay manifest, schema, permission, verzió és kompatibilitás.
- [ ] Eredet/licenc/aláírás, sandbox, felülvizsgálat, frissítés, eltávolítás és visszavonás.
- [ ] Template/component/overlay/workflow marketplace későbbi fázisban.
- [ ] Több site/workspace, aktív workspace választó, csapatmeghívás és szerepek.
- [ ] Agency/studio mód, ügyfélhozzáférés, közös sablonok és jóváhagyás.
- [ ] Későbbi SaaS billing, csomag, használati limit, számla, lemondás és adat-export.
- [ ] Tenant izoláció, migráció, skálázás, adatrezidencia és költségfelügyelet.

---

## 55. A teljes funkciólista értékelési szabályai

A felhasználói áttekintéskor minden egyes funkciót az alábbi döntések egyikével kell ellátni:
- **Kell az első használható kiadásba:** szükséges a teljes alapmunkafolyamathoz.
- **Kell, de későbbi fázisban:** a végső termék része, de függősége van.
- **Opcionális/integrációfüggő:** szolgáltatói API, hozzáférés, költség vagy technikai lehetőség határozza meg.
- **Nem kell:** csak explicit döntés után távolítható el a végső célból.
- **Másik modulba tartozik:** a felelősség szerinti egyetlen modulhoz kerül, a többi hely hivatkozik rá.

A megvalósítás sorrendjét a meglévő, működő kód, a felhasználói élmény, a biztonság és a függőségek alapján kell meghatározni. Minden képességhez később hozzá kell rendelni: canonical domain, adatmodell, API/command, jogosultság, UI-hely, külső függőség, teszt, státusz és elfogadási feltétel. A funkcióterv nem helyettesíti a kód és az éles működés igazolását.


---

## 56. Közös sablon-, ikon-, preset- és teljes személyre szabási rendszer

**Alapelv:** a SANCI9517-et a készítője saját brandjével is használhassa, de egy új felhasználó is teljesen a sajátjává alakíthassa. Ne legyen kötelező SANCI-logó, színvilág, előre eldöntött elrendezés vagy egyetlen munkamód. A közös infrastruktúra egységes; a felhasználó által látott megjelenés és a választható munkafolyamat testreszabható.

### 56.1. Közös design system és témarendszer
- [ ] Központi design tokenek: színek, fontok, tipográfiai skála, térközök, rácsok, szélességek, border, radius, shadow, elevation, animáció és fókuszstílus.
- [ ] Több theme-változat: világos, sötét, automatikus rendszerkövető, nagy kontrasztú és felhasználó által létrehozott témák. Adminban a 49.UX.4 szerint ezek egyetlen design system tokenvariánsai; külön Admin-shell, navigáció vagy alternatív Admin-dizájn nem hozható létre.
- [ ] Teljes theme editor: színpaletta, háttér, felület, szöveg, állapotok, linkek, gombok, mezők, grafikonok és overlay-színek szerkesztése.
- [ ] Témaváltozatok mentése, duplikálása, átnevezése, exportja/importja, előnézete és visszaállítása.
- [ ] Token-szintű öröklés: alap-téma → workspace/site téma → oldal/komponens override; feloldás/override-törlés egyértelmű művelettel.
- [ ] Kontraszt- és olvashatósági ellenőrzés; hibás kombinációra javaslat, de ne írja felül csendben a felhasználó döntését.
- [ ] Fontfeltöltés és fontlicenc nyilvántartás; biztonságos formátum- és fájlméret-ellenőrzés.
- [ ] A téma a weboldalon, Adminban, overlayeken, widgeteken, tartalomsablonokon és későbbi storefronton csak explicit, megfelelő felületspecifikus scope-ban alkalmazható; az Admin saját témája kötelezően elkülönített (49.UX), nem propagálódik az Editorba vagy a publikus brandbe. Közös registry megengedett, közös élő témaállapot nem.
- [ ] Téma importálásakor verzió-/kompatibilitásellenőrzés, ismeretlen tokenek kezelése és ütközés előnézete.

### 56.2. Saját márka és white-label használat
- [ ] Első indítási Brand Setup Wizard: márkanév, creator-/cégnév, rövid leírás, logó, favicon, profilkép, borítókép, fő színek, fontok, nyelv és időzóna.
- [ ] Saját logó feltöltése több változattal: teljes logó, ikon/jel, világos/sötét háttérhez való variáns, monokróm, favicon és social avatar.
- [ ] Saját domain és aldomain; DNS/HTTPS ellenőrzés és domainenkénti site beállítás, ahol a hosting modell támogatja.
- [ ] Saját márkanevek, szövegek, linkek, közösségi fiókok, CTA-k, footer, email-sablonok és megosztási kép.
- [ ] SANCI-brand megjelenítése konfigurálható legyen ott, ahol technikailag/jogilag eltávolítható; platformos biztonsági, jogi és szolgáltatói jelzéseket nem lehet megtévesztő módon elrejteni.
- [ ] Saját favikon, böngészőcím, metaadat, OG-kép, loading/empty/error állapotok és felhasználói értesítések brandelése.
- [ ] Brand Kit export/import és teljes brand preset, amely a témát, logókat, fontokat, ikonstílust és használati szabályokat együtt viheti át.
- [ ] Több márka/site egy workspace-ben későbbi fázisban, külön brand- és domainhatárokkal.
- [ ] Új felhasználónak semmit nem kell kézzel nulláról építenie: választhat sablont/presetet, majd minden elem módosítható.

### 56.3. Közös ikonrendszer
- [ ] Egyetlen kanonikus Icon Registry és Icon Picker az egész termékben.
- [ ] Kategóriák: navigáció, szerkesztés, média, streaming, platformok, közösség, bevétel, analitika, AI, állapotok, műveletek és akadálymentesség.
- [ ] Egységes ikonméret-, stroke-, kitöltés- és igazítási szabályok; opcionális outline/solid/duotone stílusok, ha az ikonforrás licenc és vizuális minőség szerint támogatja.
- [ ] Keresés név, kulcsszó, kategória és szinonima alapján; billentyűzetes navigáció és akadálymentes címkék.
- [ ] Saját SVG ikon importálása ellenőrzött SVG-szabályokkal; ne engedjünk futtatható/veszélyes SVG-tartalmat.
- [ ] Egyedi ikonok elnevezése, címkézése, cseréje, archiválása, exportja és workspace/site scope-ja.
- [ ] Az ikon választása közös Icon Registry és kompatibilis Picker-szerződés szerint történik Adminban, Visual Editorban, gombokban, menükben, overlayeken és widgetekben; a 49.UX Admin ikon- és komponensfrissítése nem módosítja az Editor saját Pickerét, ikoncsomagját vagy CSS/JS-ét.
- [ ] Ikonfallback és migráció, ha egy régi preset ikonja megszűnik; ne jelenjen meg üres/hibás jelölő.
- [ ] Ikon használati helyeinek keresése és biztonságos cseréje.

### 56.4. Közös sablonrendszer
- [ ] Egy Template Registry, stabil azonosítóval, verzióval, kompatibilitással, kategóriával, címkékkel, előnézeti képpel és licenc/eredet mezővel.
- [ ] Sablontípusok: teljes weboldal, oldal, szekció, komponens, navigáció, dashboard layout, stream overlay, widget, alert, chatbot parancscsomag, workflow, content post, thumbnail, video preset, email, termékoldal, közösségi oldal és Brand Kit.
- [ ] Sablon használat előtti preview és kipróbálás; ne írja felül a meglévő adatokat előzetes diff/figyelmeztetés nélkül.
- [ ] Sablon létrehozása meglévő felhasználói tartalomból, megosztás, duplikálás, átnevezés, export/import, archiválás és verziózás.
- [ ] Sablonfrissítési stratégia: eredeti követése, helyi másolat, kiválasztott módosítások átvétele; ne vesszen el a személyre szabás.
- [ ] Sablonok jelölése: hivatalos, közösségi, saját, importált, ellenőrzött, kompatibilitási problémás.
- [ ] Külső sablonhoz licenc, attribúció és felhasználási feltételek tárolása; más termék sablonjának/assetjének jogosulatlan másolása tilos.
- [ ] Keresés és szűrés cél, stílus, platform, nyelv, képarány, kategória, kompatibilitás és akadálymentesség szerint.
- [ ] Marketplace később; elsőként lokális/saját sablonkönyvtár és biztonságos import/export.

### 56.5. Preset rendszer – ne legyen összekeverve a sablonnal
- [ ] **Preset:** egy adott funkció gyors konfigurációja, pl. overlay méret/színek/animáció, export beállítás, editor layout, chatbot válaszkészlet vagy workflow-induló beállítás.
- [ ] **Template:** teljesebb kiinduló szerkezet/tartalom, amelyet a felhasználó tovább alakít.
- [ ] **Theme:** a vizuális megjelenés tokenjeinek és szabályainak csomagja.
- [ ] **Brand Kit:** a márkaelemek, logók, fontok, assetek és használati szabályok csomagja.
- [ ] **Component:** újrahasználható működő UI-/oldalelem; **icon** egy vizuális jel; **workflow** végrehajtható lépésekből álló folyamat.
- [ ] Preset mentése aktuális beállításból, alkalmazás, duplikálás, diff, visszaállítás, import/export és kompatibilitási jelölés.
- [ ] Preset-könyvtár kategóriánként: Visual Editor, responsive, overlay, alerts, chatbot, streaming, content export, subtitle, thumbnail, analytics, automation, AI, accessibility és performance.
- [ ] Preset paraméterezhető változókkal és validációval; a felhasználó alkalmazás előtt látja, mit fog módosítani.
- [ ] Preset nem tartalmazhat éles titkot, access tokent, privát URL-t vagy más workspace személyes adatát.
- [ ] Preset verzióváltásakor megmaradjon a korábban alkalmazott beállítás; legyen migráció vagy kézi javítási út.

### 56.6. Teljes személyre szabás – a platform legyen mindenkié
- [ ] Modulok és navigáció személyre szabása: sorrend, kedvencek, elrejtés/megmutatás és szerepkör szerinti láthatóság; kritikus biztonsági menük jogosultság alapján maradnak védettek.
- [ ] Dashboard widgetek hozzáadása/eltávolítása/átrendezése, mentett nézetek és több dashboard preset.
- [ ] Szerkesztői layout: panelek mérete, elhelyezése, dock/undock ahol támogatott, billentyűparancsok és compact/comfortable sűrűség.
- [ ] Oldal- és komponensszintű vizuális override-ok, öröklés és „visszaállítás a témára”.
- [ ] Saját gyorsműveletek, kedvencek, parancspaletta és workflow-indítók.
- [ ] Felhasználói preferenciák és workspace/site alapértelmezések külön kezelése.
- [ ] Minden felhasználói override megőrzése frissítéskor; frissítés nem nullázhatja le csendben a beállításokat.
- [ ] Kezdő/haladó mód: az alapélmény ne legyen túlzsúfolt, de a fejlett funkciók ne vesszenek el.
- [ ] Visszafordítható beállítások, élő preview, visszaállítás, exportálható profil és könnyű „reset to defaults”.
- [ ] Mobilon a fontos beállítások kezelhetők legyenek; az összetett szerkesztő reszponzív kezelőfelületet vagy célzott mobilmódot kapjon.

### 56.7. Onboarding és kezdőélmény
- [ ] Egyetlen célválasztó/preset registry (49.UX.6/8): streamer, tartalomgyártó, vállalkozás/üzlet, weboldalkészítő vagy egyéni használat alapválasztás; videókészítő, podcaster, közösségépítő, zenész, oktató, kisvállalkozás/brand és vegyes használat kompatibilis választható altípusok, nem második varázsló.
- [ ] A választás csak kezdőajánlásokat módosít; semmilyen funkciót nem töröl a rendszerből.
- [ ] Induló csomag: brand preset + weboldalsablon + dashboard layout + releváns integrációk + ajánlott workflow-k.
- [ ] Importálható saját brand/logó/szín és meglévő tartalom; később platformimport, ahol API engedi.
- [ ] Lépésenkénti ellenőrzőlista, haladásmentés, kihagyás és későbbi folytatás.
- [ ] Demóadatok és safe preview egyértelmű jelöléssel; demó soha ne keveredjen éles adatokkal.
- [ ] Kezdő mód mellett „haladó eszközök megjelenítése” lehetőség.
- [ ] Segítség és dokumentáció kontextushoz kötve; ne csak egy hosszú, egyszeri útmutató legyen.

### 56.8. Megosztás, import/export és biztonság
- [ ] Brand Kit, theme, icon pack, template, preset, editor layout és workflow export/import.
- [ ] Verzió, schema, kompatibilitás, dependency és licencek az exportcsomagban.
- [ ] Import előnézet: létrejövő/módosuló elemek, ütközések, hiányzó assetek és ismeretlen mezők.
- [ ] Import előtt validáció és méretkorlát; sikertelen import ne hagyjon félkész adatot.
- [ ] Megosztáskor a titkok, személyes adatok és privát tartalmak alapértelmezésben kimaradnak.
- [ ] Nyilvános megosztási link visszavonható; jogosultság, lejárat és hozzáférési napló opcionális.
- [ ] Harmadik féltől importált sablon/ikon/widget csak biztonsági, licenc- és kompatibilitási ellenőrzés után aktiválható.

### 56.9. Elfogadási kritériumok
A rendszer akkor tekinthető megfelelően személyre szabhatónak, ha:
1. Új felhasználó választhat teljes induló presetet, majd minden nem biztonságkritikus elemet módosíthat.
2. Saját logót, színeket, fontokat, témát, ikonkészletet és domaint tud beállítani az adott hosting-/csomagképességek szerint.
3. Ugyanaz a téma/brand explicit alkalmazással konzisztensen használható a támogatott publikus és streames felületeken a meglévő szerződés szerint; az Admin saját scope-ja független, a Visual Editor designját az Admin redesign nem módosíthatja.
4. A sablonok, ikonok és presetek központi regiszterből, verzióval és kompatibilitással működnek.
5. Egy preset vagy sablon alkalmazása előtt látszik a változás, és van helyreállítás.
6. Frissítés nem írja felül csendben a felhasználó saját beállításait.
7. A kezdő egyszerű élményt kap, a haladó felhasználó pedig eléri a mély testreszabást.
8. Az export/import licencet, biztonságot és személyes adatokat figyelembe véve működik.


---

## 57. Személyre szabhatósági architektúra: közös rendszer, saját identitás

Ez a fejezet a 56. fejezet szabályait pontosítja. A személyre szabás nem különálló, egymástól független beállítások gyűjteménye, hanem közös, verziózott és rétegezett konfigurációs rendszer.

### 57.1. Kanonikus erőforrás-típusok és határok
- [ ] **Design tokens/theme:** vizuális alapértékek és téma-variánsok.
- [ ] **Brand Kit:** logó, márkanév, színek, betűk, márkaeszközök és használati szabályok.
- [ ] **Icon Registry/Icon Pack:** ikonazonosítók, kategóriák, keresési címkék, stílusok és licenc.
- [ ] **Component Registry:** működő, újrahasználható UI-/Visual Editor komponensek, sémák, variánsok és instance properties.
- [ ] **Template Registry:** oldalak, szekciók, widget-összeállítások, dashboardok, overlayek, posztok és más tartalmi kiinduló struktúrák.
- [ ] **Preset Registry:** egy funkció beállításcsomagja, például export, overlay, chatbot, workflow vagy editor layout.
- [ ] **Workspace/User Preferences:** személyes munkafelület és preferenciák; nem módosítják automatikusan más felhasználók nézetét.
- [ ] **Site Configuration:** egy adott webhely domainje, publikus arculata, nyelvei és publikálási beállításai.
- [ ] **Extension Registry:** külső bővítmény manifestje, engedélyei, verziója, eredete és kompatibilitása.
- [ ] Az erőforrások stabil ID-t, owner/scope mezőt, verziót, sémát, létrehozási/frissítési adatot és életciklus-státuszt kapnak; a megjelenített név nem azonosító.

### 57.2. Hatókör és öröklési sorrend
- [ ] Legyen egy dokumentált konfigurációs feloldási sorrend, például: rendszer alapértéke → hivatalos preset/theme → workspace/site konfiguráció → oldal/komponens override → személyes UI-preferencia ott, ahol releváns.
- [ ] Az öröklés típusonként szabályozott legyen: a személyes Admin-sűrűség ne írja felül a publikus weboldal témáját; egy site logója ne változtassa meg egy másik site arculatát.
- [ ] Minden beállításnál látszódjon, hogy örökölt, helyileg beállított vagy felülírt érték-e.
- [ ] Legyen egy kattintásos „visszaállítás az örökölt értékre” és „visszaállítás alapértékre”, egyértelmű különbséggel.
- [ ] Több site/workspace esetén minden erőforrás a megfelelő scope-hoz kötődjön; a másik site adata nem szivároghat át.

### 57.3. Sablonfrissítés és felhasználói változtatások megőrzése
- [ ] A sablon/preset alkalmazása hozzon létre változás-előnézetet: új, módosított, eltávolított és ütköző elemek.
- [ ] A felhasználói változtatás és a sablon eredeti értéke külön követhető legyen.
- [ ] Frissítéskor legyen „minden elfogadása”, „kiválasztott módosítások”, „kihagyás” és konfliktusonkénti feloldás, ahol a struktúra ezt lehetővé teszi.
- [ ] Ha automatikus merge nem biztonságos, ne találgasson a rendszer: álljon meg, őrizze meg a meglévő állapotot és kérjen döntést.
- [ ] Törlés vagy schema-váltás előtt függőségi vizsgálat és mentés szükséges.
- [ ] A verzióváltás visszafordítható, naplózott és tesztelhető legyen.

### 57.4. Központi kereső és választó
- [ ] Egy egységes keresési élményben legyenek elérhetők a sablonok, presetek, ikonok, komponensek, témák és Brand Kitek, megfelelő szűrőkkel.
- [ ] Az adott szerkesztési kontextus csak releváns elemeket emeljen ki, de a teljes könyvtár kereshető maradjon.
- [ ] Minden elemhez előnézet, leírás, szerző/eredet, verzió, kompatibilitás, licenc és használati hely tartozzon.
- [ ] Legyen „saját”, „workspace”, „hivatalos” és később „közösségi/marketplace” könyvtár.
- [ ] A könyvtár ne terhelje túl az alapfelületet: kezdő nézetben ajánlott elemek, haladó nézetben részletes metaadatok és paraméterek.

### 57.5. Saját arculat és platformfüggetlen identitás
- [ ] A felhasználó ne legyen rákényszerítve a SANCI márkanévre a saját publikus weboldalán, overlayein, közösségi tartalmain vagy saját exportjain ott, ahol a termékfeltételek ezt megengedik.
- [ ] A SANCI saját belső Admin- és rendszerfelületei, valamint a felhasználó publikus brandje külön konfigurációs scope-ot kapnak.
- [ ] Legyen saját logó-/favicon-/social-avatar készlet, betűk, színpaletta, háttér, mozgásstílus, ikonstílus, gombstílus és hangulatpreset.
- [ ] A rendszernek legyen semleges, minimális márkájú induló megjelenése, amit a felhasználó saját márkájára alakíthat.
- [ ] White-label csak a technikai és üzleti feltételek szerint ígérhető; a szolgáltatói/jogi/security jelölések és harmadik fél kötelező attribúciói nem rejthetők el megtévesztően.

### 57.6. Egyediség a funkciókban, nem csak a színekben
- [ ] A felhasználó választhasson különböző navigációs modellek, oldalelrendezések, widget-kombinációk, tartalmi struktúrák és munkafolyamatok közül.
- [ ] A komponensek ne csak színezhetők legyenek: legyenek szerkeszthető tulajdonságaik, variánsaik, slotjaik és adatkapcsolataik.
- [ ] Legyen „gyors személyre szabás” (logó, színek, font, sablon) és „teljes testreszabás” (komponens-, layout-, adatmegjelenítési és workflow-beállítások).
- [ ] Egyedi CSS/JS vagy külső kód csak későbbi, explicit engedélyezési/sandbox terv mellett; ne kerülje meg a jogosultságokat, CSP-t vagy biztonsági határokat.
- [ ] A teljes személyre szabhatóság nem jelentheti a szerveroldali auth, adatvalidáció, audit, fizetési szabályok vagy adatvédelmi korlátok kikapcsolását.

### 57.7. Validáció és elfogadási tesztek
- [ ] Egy új felhasználó induló sablonból saját logós, saját témájú weboldalt és stream-asseteket tud készíteni anélkül, hogy a rendszer kódját módosítaná.
- [ ] A téma vagy Brand Kit változtatása minden hozzárendelt, támogatott helyen következetesen jelenik meg.
- [ ] A felhasználó által felülírt értékek egy hivatalos sablonfrissítés után megmaradnak.
- [ ] Egy site témájának/logójának módosítása nem érint más site-ot vagy másik felhasználót.
- [ ] Egy importált csomag nem tud titkot/hozzáférési tokent exportálni vagy szerveroldali jogosultságot megváltoztatni.
- [ ] Ismeretlen/hibás ikon vagy komponens helyén értelmes fallback és javítási lehetőség látszik.
- [ ] A teljes könyvtár billentyűzettel, képernyőolvasóval és mobil nézetben is használható a támogatott feladatokhoz.


---

## 58. Biztonság, adatvédelem és jogosultságok alapból

A személyre szabhatóság nem gyengítheti a biztonsági határokat; a platform személyes adatokat, médiát, integrációs tokeneket és később bevételi adatokat is kezelhet.

### 58.1. Identitás és hozzáférés
- [ ] Külön identitás és scope a felhasználói fióknak, workspace-nek, site-nak, publikus látogatónak és szolgáltatói adminnak.
- [ ] Indokolt szerepkörök: tulajdonos, admin, szerkesztő, tartalomkezelő, moderátor, elemző és csak olvasó; csak a szükséges szerepek kerüljenek az adott kiadásba.
- [ ] Szerveroldali jogosultság-ellenőrzés minden műveletnél és erőforrásnál; a rejtett UI-elem nem hozzáférés-védelem.
- [ ] Legkisebb szükséges jogosultság, visszavonható meghívók, lejáró megosztási linkek és biztonságos munkamenet-kezelés.
- [ ] Integrációs tokenek biztonságos tárolása, maszkolása, scope-korlátozása és visszavonása; titok nem kerülhet logba, exportba vagy kliensoldali payloadba.
- [ ] Külső szolgáltatói kapcsolat csak a jóváhagyott engedélyekhez adjon hozzáférést; egy integráció nem jelenthet általános hozzáférést a felhasználó minden adatához.

### 58.2. Audit és biztonsági események
- [ ] Naplózni kell a lényeges bejelentkezési, jogosultsági, integrációs, publikálási, exportálási, törlési és konfigurációs eseményeket.
- [ ] A napló rögzítse, ki, mikor, mely scope-ban, milyen műveletet végzett és mi lett az eredmény; titkokat és szükségtelen személyes adatot ne tároljon.
- [ ] Legyenek korrelálható hibajelzések, rate limit és visszaélésészlelési alapok.
- [ ] A hibaválasz ne fedjen fel belső stack trace-t, tokent, SQL-részletet vagy érzékeny rendszeradatot.
- [ ] A felhasználó számára érthető biztonsági események és aktív integrációk áttekintése legyen elérhető.

### 58.3. Feltöltés, import és bővítmények
- [ ] Fájloknál típus-, tartalom-, méret- és jogosultság-ellenőrzés; a fájlnév és MIME-header önmagában nem megbízható.
- [ ] Importcsomagok és külső bővítmények validálása, méretkorlát, függőségi ellenőrzés és hiba esetén atomikus visszagörgetés.
- [ ] Ismeretlen vagy aktív tartalom ne futhasson automatikusan; egyedi kód csak későbbi sandbox, explicit engedély és szűk képességek mellett.
- [ ] Minden publikus adat és felhasználói bemenet nem megbízható forrás; XSS, CSRF, jogosultság-megkerülés és adatok közötti szivárgás ellen tervezni és tesztelni kell.
- [ ] A biztonsági tesztek a többfelhasználós és több-site-os határokat is vizsgálják.

---

## 59. Megbízhatóság, mentés, visszaállítás és működtetés

A mentés nem tekinthető bizonyítottnak, amíg a visszaállítást nem teszteltük.

### 59.1. Adatok és helyreállítás
- [ ] Külön kezelendő a strukturált adat, a bináris média, a konfiguráció, a titok és a regenerálható gyorsítótár.
- [ ] Dokumentált mentési gyakoriság, megőrzési idő, felelős, valamint a valós képességekhez igazított RPO/RTO-cél.
- [ ] Visszaállítási próba külön környezetben és ellenőrzött adatintegritással; a „backup sikeres” üzenet önmagában nem elég.
- [ ] Felhasználói export és szolgáltatói katasztrófa-helyreállítás külön folyamat.
- [ ] Törlés előtt figyelmeztetés, függőségi áttekintés és ahol indokolt helyreállítási időablak; a jogi/adatvédelmi törlési kötelezettség ettől független.
- [ ] Migrációknál előzetes ellenőrzés, mentés és ahol lehetséges visszagörgetési terv szükséges.

### 59.2. Üzemeltetés és hibakezelés
- [ ] Egységes health/readiness ellenőrzések, strukturált hibák, korrelációs azonosítók és adatvédelmi szempontból biztonságos logolás.
- [ ] Követni kell a kritikus API-k hibaarányát, késleltetését, kvótáit, külső szolgáltatói hibáit és a tárhely-/feldolgozási fogyasztást.
- [ ] Érthető állapotok: mentve, mentés folyamatban, publikálva, szinkronizálás alatt, sikertelen és újrapróbálható.
- [ ] Kezelni kell a hálózati megszakítást, lejárt tokent, kvótakorlátot, duplikált webhookot, részleges importot és sikertelen publikálást.
- [ ] Idempotencia és deduplikáció szükséges ott, ahol az ismétlés dupla posztot, eseményt, fizetést vagy adatot okozhat.
- [ ] Kritikus rendszerekhez üzemeltetési runbook és incidenskezelési eljárás szükséges.

### 59.3. Teljesítmény és költség
- [ ] A publikus weboldal és a Creator Center teljesítménycéljai külön legyenek meghatározva.
- [ ] Médiaoptimalizálás, képméretek, lazy loading, cache-szabályok és mobil hálózat figyelembevétele.
- [ ] Külső API-, AI-, médiafeldolgozási és tárolási költségek mérhetők legyenek; költségkeret és figyelmeztetés nélkül ne induljon végtelen vagy meglepően drága automatizmus.
- [ ] Kvóták, háttérfeladat-sorok, újrapróbálási szabályok és túlterhelés esetén érthető, korlátozott működés.
- [ ] Minden teljesítmény- és költségállítást mérés igazoljon, ne feltételezés.

---

## 60. Hozzáférhetőség, mobilhasználat és lokalizáció

A vizuális szerkesztő és a személyre szabás akkor is használható maradjon, ha valaki billentyűzettel, képernyőolvasóval, nagyítással vagy kis kijelzőn dolgozik.

### 60.1. Hozzáférhetőség
- [ ] Cél a WCAG 2.2 AA követelményeinek figyelembevétele és ellenőrzése; megfelelőség nem állítható tesztelés nélkül.
- [ ] Billentyűzetes navigáció, látható fókusz, megfelelő kontraszt, szemantikus címsorok, címkézett vezérlők és érthető hibaüzenetek.
- [ ] Csökkentett mozgás preferencia; animációk és mozgó effektek kikapcsolása vagy mérséklése.
- [ ] A szín önmagában ne közvetítsen státuszt; ikonokhoz és nem szöveges vezérlőkhöz hozzáférhető név szükséges.
- [ ] Visual Editor: réteglista, fókuszkezelés, drag-and-drop alternatívák és billentyűzetes átrendezés.
- [ ] A publikus oldalakhoz hozzáférhetőségi ellenőrző és javítási javaslat; automatikus tökéletességet nem szabad ígérni.

### 60.2. Mobil és adaptív élmény
- [ ] A publikus weboldalak mobil-first és reszponzív módon készüljenek; különböző töréspontokon előnézet legyen.
- [ ] Az Admin és a Visual Editor összetett műveletei kapjanak célzott mobilkezelést; ne csak az asztali felület zsugorított változata legyen.
- [ ] Érintési célok, görgetés, modális ablakok és keskeny nézetek tesztelése.
- [ ] Lassú hálózat és kisebb teljesítményű eszköz esetén a legfontosabb feladatok maradjanak használhatók.

### 60.3. Nyelv, formátum és tartalom
- [ ] Magyar az elsődleges nyelv, de a felületi szövegek legyenek központilag fordíthatók, ne szétszórt kódliterálok.
- [ ] Külön kezelendő a felület nyelve, a publikus tartalom nyelve, a csatorna nyelve, a fordítás és az AI-kimenet nyelve.
- [ ] Dátum, időzóna, szám, pénznem, többes szám és időpont lokalizált legyen; az ütemezésben a helyi idő és UTC ne keveredjen.
- [ ] Fordítási hiány, fallback nyelv és fordítási státusz legyen felismerhető.
- [ ] Többnyelvű SEO (hreflang, canonical, metaadatok és oldalkapcsolatok) csak ellenőrzött konfigurációval publikálható.

---

## 61. Termékcsomagok, korlátok és későbbi többfelhasználós szolgáltatás

A termék több alkotót kiszolgáló Creator Platform. SANCI9517 az első alkotó és első tenant (site-default), nem minden későbbi alkotó identitása vagy globális adathozzáférési kivétel. A tenant-elválasztást most kell minden meglévő és új modulban biztosítani; az éles többalkotós bevezetés fokozatos, világos csomag-, jogosultság- és adathatárokkal történik.

### 61.1. Csomagok és funkciókorlátok
- [ ] A későbbi csomagokhoz mérhető korlátok tartozzanak: site-ok, tárhely, médiafeldolgozás, AI-használat, integrációk, csapattagok és automatizmusok.
- [ ] A funkcióelérhetőséget központi capability/entitlement réteg kezelje; ne legyen szétszórt, ellentmondásos csomagellenőrzés.
- [ ] A korlát elérésekor a felhasználó érthető tájékoztatást, fogyasztási adatot és szabályos alternatívát kapjon.
- [ ] Fizetős funkcióknál előre tervezendő a csomagváltás, lemondás, sikertelen fizetés, visszatérítés és adatmegőrzés.
- [ ] Ne kerüljön ki fizetési vagy előfizetési ígéret, amelyet a rendszer még nem tud megbízhatóan teljesíteni.

### 61.2. Workspace, csapat és szolgáltatói admin
- [ ] A személyes fiók, workspace, site, csapat és későbbi előfizetés kapcsolata explicit adatmodellben szerepeljen.
- [ ] A szolgáltatói admin ne kapjon automatikus, korlátlan betekintést a privát tartalmakba; a támogatási hozzáférés legyen indokolt, korlátozott és naplózott.
- [ ] Meghívás, szerepváltozás, tulajdonosváltás, kilépés, fióktörlés és workspace-megszüntetés külön folyamatot kapjon.
- [ ] Egy felhasználó több site-ja csak explicit megosztással használjon közös erőforrásokat.
- [ ] A több-bérlős (multi-tenant) modell minden szeletéhez két külön aktív site, egymástól független felhasználó, külön provider-identitás, valamint egymás azonosítóit, cookie-ját és URL-jét használó negatív teszt szükséges. A tenantot a hitelesített host-kötés, illetve a 48.A szerinti közös hoston a szerver által feloldott, lefoglalt útvonalhoz kötött munkamenet és aktív tagság határozza meg, nem a kérésben beküldött siteId. A két belépési mód azonos helyi jogosultsági és erőforrás-tulajdonosi ellenőrzésre vezet.
- [ ] Minden alkotó külön beállításokat, brandet, szerkesztett/publikált tartalmat, médiát, menetrendet, chatbot-konfigurációt, OAuth-kapcsolatot, közösségi állapotot, analitikát és naplókat kezel. A személyes fiókpreferencia ettől elkülönül; csak explicit közös sablon vagy auditált megosztás vihető át. A platformoperátor jogosultsága nem tenant-tagság.
- [ ] Közös infrastruktúra/bot használható, de csak hitelesített esemény-/regisztráció-/csatornaazonossággal, tenantonkénti végrehajtási és kvótakerettel, idempotenciával és ütközésvédelemmel. Idegen csatornára sem parancs, sem timer, sem pontjóváírás nem kerülhet.
- [ ] Aktiválási kapu: WEB-013 fokozatosan engedélyezett pontos route+metódus allowlist; hiteles hosthoz és site-hoz kötött session, aktív helyi szerep, azonos-origin írás, helyi beállítások és menetrend. Nem nyitjuk ki egyszerre a teljes Admin/Editor/API felületet. A meglévő első tenant és adatai megőrzendők.
- [ ] További kapuk: Editor és médiatár (R2/cache/preview/asset útvonalak), űrlapok és közösség, külön OAuth-visszahívási host/engedély, megosztott bot provider-pár ütközés és fair-use, site-szintű menetrend-import kulcsok és sync lock, meghívás/tenant létrehozás/domain verifikáció/archiválás/export. Az önkiszolgáló regisztráció és alap Admin-hozzáférés az első eredménycsoport saját biztonsági kapui után kötelező; a billing külön későbbi kapu. E felsorolás követelmény, nem kész állapot; a kanonikus fázis- és Editor-cursor nem változik.

### 61.3. Megvalósítási elv
- [ ] SaaS, piactér, csapatkezelés és fizetős csomagok a teljes célkép részei, de csak a függőségek, üzleti döntések és tesztek teljesülésekor aktiválhatók.
- [ ] Minden funkció kapjon állapotot, függőséget, hatókört és elfogadási feltételt; a „tervben szerepel” nem azonos a „kész” állapottal.
- [ ] Minden új funkció illeszkedjen a közös design-, adat-, jogosultság-, naplózási-, lokalizációs- és tesztelési alapokhoz.


---

## 62. Világszintű termékképességek és minőségi szerződés

Ez a fejezet a teljes termék hosszú távú, nemzetközi szintű képességeit egészíti ki. Nem külön terv és nem új, párhuzamos roadmap: a 54. fejezet funkciókatalógusát, az 50. fejezet keresztmodulú szabályait, valamint az 58–61. fejezet biztonsági, megbízhatósági, hozzáférhetőségi és platform-előfeltételeit egészíti ki. A képességek a függőségi sorrend szerint kerülnek megvalósításra; külső szolgáltatás, jog, költség vagy API-korlát miatt nem ígérhetünk nem igazolt funkciót.

### 62.1. Creator onboarding, tanulás és önkiszolgáló segítség

- [ ] Feladat-alapú első indítás: weboldal indítása, brand beállítása, integráció csatlakoztatása, első tartalom, első stream és publikálás.
- [ ] Opcionális lépésenkénti útmutatók, kipipálható checklisták, kihagyás és későbbi folytatás; a felhasználót nem kényszeríthetjük egyetlen merev onboarding-folyamatba.
- [ ] A felület az aktuális állapotból mutassa a következő hasznos lépést, de ne állítson késznek semmit pusztán azért, mert a checklistát kipipálták.
- [ ] Kontextuális súgó, fogalomtár, kereshető dokumentáció, rövid útmutatók, hibaelhárítás, billentyűparancsok és Visual Editor-tutorialok.
- [ ] Demo/tesztadatok elkülönített módban, egyértelmű megjelöléssel; a demoadatok nem kerülhetnek a valódi publikált oldalra vagy éles analitikába.
- [ ] Súgó és felhasználói visszajelzés nyelv szerint, képernyő-/műveletkontextussal, érzékeny adatok automatikus kitakarásával.
- [ ] A támogatási kérelemhez felhasználó által jóváhagyott diagnosztikai csomag készülhessen; titkok, tokenek, privát tartalom és szükségtelen személyes adatok nem kerülhetnek bele.

### 62.2. Munkafolyamatok, együttműködés és jóváhagyás

- [ ] Draft → review → approved → scheduled/published életciklus a tartalomhoz, oldalakhoz, kampányokhoz, sablonokhoz és automatizmusokhoz, ahol a modul ezt indokolja.
- [ ] Megjegyzések, feladatkiosztás, felelős, határidő, említés és döntési előzmény a későbbi csapatmódban; a személyes, egyfelhasználós működés emiatt nem válhat bonyolultabbá.
- [ ] Jóváhagyási szabályok szerepkör, tartalomtípus, kockázat és külső művelet alapján; a jóváhagyás mindig egy konkrét, verziózott változatra vonatkozzon.
- [ ] Ütközésfeloldás párhuzamos szerkesztésnél, világos jelzés arról, hogy mi változott, ki módosította és mi marad meg; csendes felülírás tilos.
- [ ] Verzió-diff, előnézet, visszaállítás és a publikált verzióhoz kapcsolódó bizonyíték; a restore ne írja át észrevétlenül a történeti auditot.
- [ ] Megosztási linkeknél scope, lejárat, visszavonás, hozzáférési napló és a privát/draft tartalom szivárgásának megakadályozása.

### 62.3. Minőségmérés, kísérletezés és fokozatos bevezetés

- [ ] Központi, típusos feature/capability-flag szerződés a későbbi funkciók fokozatos bevezetéséhez; a flag nem helyettesíti az authorizationt.
- [ ] Környezetenkénti konfiguráció, fokozatos rollout, gyors lekapcsolás és visszaállítási terv kockázatos változtatásokhoz.
- [ ] Kísérletek és A/B-tesztek csak megfelelő forgalom, adatvédelmi jogalap, mérési terv és előre rögzített siker-/leállítási feltétel mellett.
- [ ] A mérési eseményekhez név, cél, adatmezők, adatforrás, megőrzési idő és adatvédelmi besorolás tartozzon; ne gyűjtsünk „majd jó lesz valamire” jellegű adatot.
- [ ] Termékminőségi mutatók: sikeresen befejezett alapfolyamatok, hibaarány, mentési/publikálási sikertelenség, idő a feladat befejezéséig, hozzáférhetőségi hibák és támogatási visszajelzés.
- [ ] Az analitika ne használjon megtévesztő dark patternöket; a felhasználói beleegyezés, adatminimalizálás és kikapcsolási lehetőség megmarad.
- [ ] Minden kísérlet legyen megszüntethető úgy, hogy az adatok, URL-ek és felhasználói tartalmak ne sérüljenek.

### 62.4. Nemzetközi teljesítmény, SEO és tartalomminőség

- [ ] Publikus weboldal teljesítménycéljai mérhetőek legyenek: Core Web Vitals, első tartalom megjelenése, kép-/fontbetöltés, cache-hatékonyság és mobil hálózati használhatóság.
- [ ] CDN/cache invalidáció, domain- és locale-váltás, publikálás utáni frissülés és hiba esetén a legutolsó érvényes publikált állapot kezelése.
- [ ] Képek, videók, fontok és embedek méret-/formátumválasztása, lazy loading, alt text, poster/fallback és költségkorlát.
- [ ] SEO/AEO ellenőrzések: indexelhetőség, canonical, hreflang, structured data, OG-kép, sitemap, robots, redirect-lánc, broken link, duplikált metaadat és nem publikált tartalom kiszivárgása.
- [ ] Tartalomminőségi ellenőrzés: üres címsor, hiányzó alt text, hibás link, lejárt kampány, rossz locale, mobilos overflow, alacsony kontraszt és nem működő CTA.
- [ ] A figyelmeztetés és a publikálást blokkoló hiba legyen külön kezelve; a felhasználó értse, miért blokkol a rendszer és hogyan javíthatja.
- [ ] A nyelvi és régiós megjelenítés ne feltételezzen országot vagy jogi szabályt pusztán az IP-címből; a locale és timezone legyen felhasználó által felülbírálható.

### 62.5. Nyilvános API, webhooks és integrációs fejlesztői élmény

- [ ] Verziózott API-kontraktus, hitelesítés, scope, rate limit, pagination, idempotency key, egységes hibaformátum és deprecation-szabály.
- [ ] Interaktív API-dokumentáció, használható példák, sandbox/test credentials és webhook-eseménykatalógus csak akkor, amikor a nyilvános API valóban megvalósul.
- [ ] Webhook kézbesítési előzmény, aláírás-ellenőrzés, replay-védelem, retry, dead-letter és biztonságos kézi újrajátszás.
- [ ] API-kulcs létrehozás, scope-szűkítés, utolsó használat, rotáció, visszavonás és titok egyszeri megjelenítése.
- [ ] Import/export és integrációs adaptereknél séma-/verzióellenőrzés, előzetes dry-run, hibaösszegzés, részleges siker kezelése és idempotens újrapróbálás.
- [ ] Bővítményeknél képesség-alapú engedély, szűk sandbox, eredet/licenc, aláírás/ellenőrzés, kompatibilitás, felülvizsgálat, gyors visszavonás és a platform core-tól való izoláció.
- [ ] A külső fejlesztői felület nem adhat közvetlen hozzáférést D1/R2-hez, titkokhoz vagy belső admin műveletekhez; a domain API és authorization minden esetben kötelező.

### 62.6. Ügyféltámogatás, visszajelzés és incidenskommunikáció

- [ ] Beépített hibajelzés/visszajelzés, kategória, súlyosság, reprodukciós lépések, opcionális képernyőkép és felhasználói jóváhagyás.
- [ ] Nyomon követhető támogatási esetek, állapot, válasz, kapcsolódó verzió/hibaazonosító és felhasználó által látható következő lépés; személyes adatok megőrzése korlátozott.
- [ ] Szolgáltatói vagy platformszintű incidensnél a rendszer különböztesse meg a helyi konfigurációs hibát, a külső provider kiesését és a platform saját hibáját.
- [ ] Állapotoldal/karbantartási üzenet későbbi szolgáltatási fázisban; a kommunikáció legyen pontos, időbélyegzett és utólag frissíthető.
- [ ] Incidenskezelés: súlyosság, felelős, idővonal, hatókör, mitigáció, helyreállítás, utóelemzés és megelőző intézkedések.
- [ ] A support ne kérjen és ne jelenítsen meg jelszót, OAuth tokent, fizetési adatot vagy teljes privát tartalmat szükségtelenül.
- [ ] Felhasználói javaslatok és hibajegyek csoportosíthatók legyenek, de a népszerűség nem helyettesíti a biztonsági és adatvesztési prioritást.

### 62.7. Nemzetközi adatvédelem, bizalom és hordozhatóság

- [ ] Adatleltár: adatmező, cél, jogalap/hozzájárulás ahol szükséges, adatforrás, címzett, megőrzés, törlés és export.
- [ ] Adatfeldolgozói/provider-regiszter, adatátadási helyek és régiós korlátozások dokumentálása, ahol releváns és ellenőrizhető.
- [ ] Consent-, cookie-, marketing-, analitika- és AI-feldolgozási beállítások külön kezelése; egy általános checkbox nem fedhet le minden eltérő célt.
- [ ] Fiók-/workspace-/site-szintű adatexport és törlés, törlési folyamatállapot, jogszerű kivételek és a kapcsolódó külső szolgáltatók teendői.
- [ ] Adathordozhatósági csomaghoz verziózott manifest, séma, asset-lista, hivatkozás-ellenőrzés, ellenőrzőösszeg és helyreállítási útmutató.
- [ ] Export nem tartalmazhat titkot, sessiont, OAuth tokent vagy más felhasználó adatait; restore után a külső kapcsolatok újrahitelesítést igényelnek.
- [ ] A platform ne ígérjen automatikus jogi megfelelést; a támogatott technikai kontrollok és a felhasználó/szolgáltató felelőssége külön legyen dokumentálva.

### 62.8. SANCI AI minőségértékelés és irányítás

- [ ] Feladattípusonkénti értékelési tesztkészlet a weboldal-, kód-, tartalom-, fordítás-, moderációs és elemzési feladatokhoz.
- [ ] Mérni kell a strukturált kimenet érvényességét, tényhibát, forráskövetést, márkahangot, hozzáférhetőséget, költséget, késleltetést és biztonsági policy-követést.
- [ ] Modell-/prompt-/tool-változás előtt regressziós értékelés; a magas kockázatú feladatoknál tiltott és adversarial tesztek.
- [ ] AI-eredményhez eredetjelölés, verzió, használt források, bizonytalanság és a felhasználó által megtekinthető diff tartozzon, ahol ez értelmezhető.
- [ ] Prompt injection, rosszindulatú dokumentum-/webtartalom, jogosultság-kiterjesztés, adatkilépés és eszközhasználati visszaélés elleni védelem.
- [ ] A memória különíti el a felhasználó által megadott preferenciát, a megfigyelt adatot, a modell következtetését és a lejárt/érvénytelen információt.
- [ ] A felhasználó megtekintheti, javíthatja és törölheti a megőrzött AI-kontextust; az AI nem tanulhat titokból vagy jogosulatlanul elérhető adatokból.
- [ ] AI-kiesés vagy költséglimit esetén legyen világos fallback és a kritikus kézi folyamatok maradjanak működőképesek.

### 62.9. Világszintű kiadási és elfogadási kritériumok

Egy funkció csak a rá vonatkozó kritériumok bizonyítása után jelölhető késznek; a lista nem követeli meg, hogy minden későbbi platformképesség az első kiadás része legyen.

- [ ] Funkció- és adatgazda, célfelhasználó, engedélyezett szerepkörök, állapotok, függőségek és kockázati besorolás dokumentált.
- [ ] A fő sikeres folyamat, üres állapot, betöltés, részleges siker, hiba, újrapróbálás, visszavonás és törlés/archiválás tesztelt.
- [ ] Domain-szintű teszt, integrációs teszt és authorization teszt a kockázatnak megfelelően lefutott.
- [ ] UI-változtatásnál billentyűzet, screen reader-alapok, kontraszt, reduced motion, mobil/touch, keskeny viewport és hibaüzenetek ellenőrizve.
- [ ] Megosztott adatoknál minden érintett felületen ellenőrizve a mentés, újratöltés, előnézet, publikált állapot és cache invalidáció.
- [ ] Migrációnál előzetes állapotfelmérés, mentés, idempotencia, FK/ownership ellenőrzés és helyreállítási terv igazolt.
- [ ] Külső szolgáltatónál scope, quota, timeout, retry, provider outage, revoke/reconnect és policy-korlát ellenőrizve.
- [ ] Naplózás és metrikák hasznosak, de nem szivárogtatnak titkot vagy szükségtelen személyes adatot.
- [ ] Dokumentáció, felhasználói súgó és változásnapló frissítve; ismert korlát és rollback útvonal leírva.
- [ ] Éles/böngészős ellenőrzés csak ott jelölhető késznek, ahol ténylegesen lefutott; a CI nem helyettesíti a valódi felhasználói útvonalat.
- [ ] A lezárás után egyetlen következő aktív pont marad a MASTER-ben; a funkciókatalógus nem válik második roadmap-példánnyá.

### 62.10. A végső cél és a fázisok viszonya

- [ ] A teljes platformcél minden funkcióját megőrizzük, de a korai kiadásba csak a stabil, értékes és függőségekkel alátámasztott részek kerülnek.
- [ ] A nemzetközi szint nem jelent minden szolgáltató minden funkciójának vak utánzását: a termék a valós felhasználói érték, hozzáférhetőség, biztonság, fenntarthatóság és API-képesség alapján választ.
- [ ] A platformnak fokozatosan kell skálázhatóvá válnia; a multi-tenant, marketplace, billing és külső fejlesztői platform csak a szükséges izolációs, jogi, üzemeltetési és támogatási előfeltételek után kapcsolható be.
- [ ] A funkciók bővítése nem vezethet duplikált domainhez, második Visual Editorhoz, párhuzamos integrációs tokenrendszerhez vagy több, egymásnak ellentmondó tervhez.
- [ ] A végső funkciókatalógust a felhasználóval közösen lehet részletesen rangsorolni, de addig sem veszhetnek el a korábban rögzített, még meg nem valósított képességek.


## 63. MASTER-terv lezárási és fejlesztésindítási feltételek

> **2026-10-15, 4.3-as felülírási szabály:** a 63. fejezet ellenőrzési táblái, dátumozott checkpointjai és az ott szereplő korábbi aktív pontok történeti pillanatképek. Egyetlen jelenlegi aktív végrehajtási pont az F0.1, amelyet a fejléc és a 77. fejezet határoz meg. A régi auditkapuk nem akadályozzák a tényleges kódbaseline-t, de a bizonyítottan nyitott biztonsági és publish-conflict problémák az érintett kiadást továbbra is blokkolják.


Ez a fejezet határozza meg, mikor mondható ki, hogy a MASTER-terv elég teljes és egységes a következő fejlesztési pont végrehajtásához. A terv lezárása nem jelenti a teljes termék implementációjának lezárását.

### 63.0. Automatizált szerkezeti pillanatkép — 2026-10-14

A kanonikus `v2/foundation` terv teljes szövegén végzett, a 24. fejezetet forrásként kezelő determinisztikus ellenőrzés eredménye:

- A 24. fejezet `- PREFIX-NNN:` alakú elsődleges sorainak száma **396**, egyedi azonosítóinak száma **396**; a vizsgált sorok között nincs ismétlődő ID.
- A dokumentum egészében előforduló `PREFIX-NNN` alakú hivatkozások között **0 olyan azonosító** található, amely hiányzik a 24. fejezetből. Ez a vizsgálat csak erre a névformátumra és a teljes aktuális szövegre érvényes; más jelölésű történeti ID-ket külön kell ellenőrizni.
- A 49. fejezetben **22 számozott főmodul-cím** található (49.1–49.22). A menücímek száma nem bizonyítja, hogy minden capability megfelelő aloldalra van besorolva.
- A 63.52–63.54 történeti ledgerben jelzett 271/271 H19–H34 strukturális megfeleltetés továbbra is **külön, korábbi ellenőrzés eredménye**, nem jelen pillanatképben újraigazolt szemantikai PASS.

**Következtetés:** a fenti három aktuálisan vizsgált strukturális invariáns teljesül; ez nem helyettesíti a 396 képesség owner/UX/fázis/függőség/acceptance ellenőrzését, a forráshiány rendezését, a repo-kód vizsgálatát vagy a futó teszteket. Az A kapu **IN PROGRESS / NOT PASS** marad.

**Megismételhető ellenőrzési elv:** a 24. fejezet elsődleges sorait a `^- ([A-Z][A-Z0-9_]*-\\d{3}):` mintával számolni, egyediséget ellenőrizni; a teljes dokumentum `\\b[A-Z][A-Z0-9_]*-\\d{3}\\b` hivatkozásait a 24. fejezet halmazához hasonlítani; a 49. fejezet 49.1–49.22 címeit tételesen ellenőrizni. Új ID-k felvételekor ezt az ellenőrzést meg kell ismételni.

### 63.0.1. Funkcióazonosító-családok → kanonikus Admin-modulok — ellenőrzött besorolási alap

A 24. fejezet aktuális **396 egyedi ID-jának mind a 30 prefixcsaládját** a 49. fejezet megfelelő tulajdonosi moduljához vagy indokolt keresztmodulú minőségkapuhoz rendeztük. Ez **prefixcsalád-szintű navigációs besorolás**, nem a 396 egyedi sor szemantikai, fázis-, acceptance- vagy implementációs igazolása.

| ID-család | ID-k száma | Elsődleges Admin-modul / indokolt határ |
| --- | ---: | --- |
| ADM | 13 | 49.1 (Admin shell; keresés 49.16, értesítés 49.17, súgó 49.18 és beállítások 49.19 csak belépési pontként) |
| WEB | 32 | 49.2 |
| EDT | 44 | 49.2 / Visual Editor aloldal |
| DSN | 18 | 49.3 |
| RES | 16 | 49.4 |
| INT | 21 | 49.7 |
| LIV | 10 | 49.5 |
| OBS | 10 | 49.6 |
| SCH | 15 | 49.5 / Stream Planner és adásrend aloldal |
| CNT | 22 | 49.8 |
| COM | 20 | 49.9 |
| STO | 21 | 49.10 |
| SUP | 12 | 49.11 |
| ANL | 10 | 49.13 |
| CAM | 9 | 49.12 |
| AUT | 14 | 49.14 |
| AI | 21 | 49.15 |
| SEC | 12 | 49.19 |
| OPS | 11 | 49.19 / üzemeltetés és diagnosztika, technikai háttérszerződéssel |
| LOC | 6 | 49.19 / nyelvbeállítás; 49.2 és 49.8 lokalizált tartalmi belépési pontok |
| TEAM | 7 | 49.22 |
| MKT | 5 | 49.21 |
| QA | 10 | keresztmodulú minőségkapu, nem önálló Admin-főmodul |
| SET | 4 | 49.19 |
| DYN | 8 | 49.2 / webes CMS és dinamikus adatkapcsolatok |
| SEO | 5 | 49.2 / SEO és publikálás |
| DEV | 6 | 49.20 |
| SEARCH | 5 | 49.16 |
| NTF | 5 | 49.17 |
| HELP | 4 | 49.18 |

**Kötelező ellenőrzendő határok:** `SCH` nem a Visual Editorban, hanem a 49.5 Stream Plannerben szerkeszthető; `DYN` és `SEO` a 49.2 Weboldalhoz tartozik, nem a 49.8 videó-/posztgyártó Tartalomstúdióhoz; `CAM` a 49.12 szponzorációs üzleti munkafolyamat, `ANL` a 49.13 analitika; `LOC` keresztmodulú, nyelvi tartalmak külön tulajdonosi referenciával; `QA` nem külön zsúfoló menüpont, hanem minden releváns modulra érvényes kapu.

**Következő, még nyitott ellenőrzés:** minden egyes ID-hoz konkrét aloldal, owner, adat/API, jogosultság, fázis, függőség, pozitív/negatív teszt és bizonyíték tételes egyeztetése; az eltérő besorolású egyedi kivételek dokumentálása. A 00/A és 00.9.6.B forráshiány továbbra is nyitott; nincs audit-PASS.



## 49.UX — Teljes Admin UX és dizájn megújítása — jóváhagyott tulajdonosi irány (2026-12-09)

**Állapot: SPEC ONLY / OPEN / NOT CERTIFIED. Egyetlen hatályos Admin-dizájn és navigációs specifikáció, konszolidálva 2026-12-10.** A 49.UX.3 a navigáció, a 49.UX.4 az egyetlen vizuális rendszer, a 49.UX.5 a feladatspecifikus elrendezések, a 49.UX.7–9 az elfogadási és működési feltételek forrása. Minden más fejezet csak domain-, funkció-, adat-, biztonsági, fázis- vagy ellenőrzési követelményt adhat; eltérő admin megjelenést vagy menüt nem definiálhat. Kötelező megjelenítési és használhatósági pontosítás a meglévő 46., 49.1–49.22., 54.1., 56.1., 61.2. és ADM/UX/INT/COM/AUT/LIV/OBS/DSN/RES stb. követelményeihez. Nem új funkció-ID-katalógus és nem párhuzamos master. A 396 stabil feature-ID, a 22 domain, a backend domain ownership és a meglévő elfogadási/fázissorrend marad. Ez a legfrissebb, tulajdonos által jóváhagyott Admin megjelenítési döntés; a korábbi eltérő menü-elrendezések csak történeti referenciák. A 49.7.A–C platform-API, bot és scope szerződései változatlanul kötelezők.

### 49.UX.1 — Hatókör és jelenlegi forrásaudit

- Minden tenant Admin oldal, almenü, bejelentkezési/onboarding felület, navigáció, mobil/tablet/desktop elrendezés, dialógus, form, lista, üres/hiba/engedélyállapot és üzemeltetői Admin újragondolandó. A jelenlegi kezdőlap vizuális alapját és hasznos elemeit megtartjuk; csak a shellhez illesztés, tartalmi tisztítás és szerep szerinti adatösszesítés szükséges.
- **Kizárás:** Visual Editor (public/editor-v2, public/editor, editor runtime, vászon, Layers, Inspector, toolbar, saját theme, Page Model, Editor API/command/history/Save/Publish, renderer) változatlan. Az Admin csak a meglévő belépési útvonalat hivatkozza; nem injektál Admin CSS/JS-t az Editorba, és nem hoz létre második editort. A párhuzamos Editor fejlesztés, aktív 77.44 kurzor és elfogadási kapu változatlan. A publikus webhely dizájnja sem változik.
- Forrásból ismert problémák: public/admin-home.html saját nagy funkciókatalógust és tervezett kártyákat, public/admin-shell.js másik csoportosítást tartalmaz; public/admin-tenant-home.html egyszerűbb eltérő tenant felület; public/admin-tenant-twitch.html sok különálló műveleti csoport; public/admin-chatbot.html és public/admin-integrations.html részben átfedő műveletek; a közös shell CSS már tartalmaz sötét tokeneket és fókuszszabályokat, ezeket reuse-audittal kell továbbfejleszteni. A kódvizsgálat nem hitelesített élő UI- vagy teljes funkcióaudit.
- A SANCI az első normál tenant; a platform-operator külön, szerepkörrel védett és auditált felület. Sem globális név, sem fiók, sem első-site-specifikus fallback nem ad több jogot. Minden meglévő route/API, adat, beállítás, engedély, funkció és felhasználói munkafolyamat megőrzendő vagy bizonyított kompatibilis új útvonalra kerül.

### 49.UX.2 — Kötelező versenytársi benchmark és döntés

**2026-12-10, felhasználói jelzésekkel finomított kattintható terv (DESIGN ONLY / REVIEW DRAFT):** az aktuális bemutató egy rendszerben, 9 modulcsoportban mutat be 50 címezhető nézetet. Nem jelent új dizájnváltozatot, API-paritást vagy jóváhagyott implementációt. A 22 domain és 396 követelmény továbbra is a terv teljes leltára; az ennél kisebb képernyőszám nem von össze feladatokat egyetlen végtelen oldalba. A korábbi egyszerű kattintható minta már csak előzmény, nem párhuzamos célterv.

| Felhasználói jelzés vagy dokumentált súrlódás | Következmény a tervben |
| --- | --- |
| [Shopify közösségi jelzés](https://community.shopify.com/t/product-tab/581815): eltűnő sorrend vagy nézet visszatéréskor. | Munkaterületenként mentett szűrés, rendezés, oszloplista és sűrűség; visszalépés megtartja a nézetet. |
| [NightDev támogatási szál](https://community.nightdev.com/t/timers-arent-working/1534651011749117954): a parancs működik, de az időzítő nem fut le. | A listán szerepel a hiányzó előfeltétel. Próba, napló és csatornaengedélyek külön nézet; valós küldés nélküli válaszminta. |
| [YouTube mobilos visszajelzés](https://www.reddit.com/r/youtube/comments/1cughu8): alkotói opciók helye vagy elérhetősége nem egyértelmű. | Külön videótartalom és arculat; helyben el nem végezhető művelet mellett a szolgáltatói útvonal vagy hiányzó engedély látható. |
| [Twitch UserVoice](https://twitch.uservoice.com/forums/933484-creator-dashboard-stream-manager?category_id=405846&status_id=1541886) és [Buffer időzóna-súgó](https://support.buffer.com/en-us/articles/setting-up-your-timezones-and-posting-schedules-P4iSag90Fl). | Rendezhető adáspanelek és fix csatornaválasztó; a naptár heti/listanézetében mindig látható a megjelenített időzóna. |
| [Webflow CMS kiadási minta](https://webflow.com/updates/cms-draft-publishing-improvements). | Külön mentés, eszköz-előnézet és kiadás. Közzététel előtt egyértelmű cél: kiválasztott oldal vagy teljes webhely. A testreszabás nem módosítja a Visual Editort. |

**2026-12-11 — Látványterv v2, feladatok az elejétől a végéig.** Változatlan az 50 külön nézet és az egy admin-dizájn, nincs új éles funkció. A Kezdőlapból hét részletes minta érhető el: (1) oldal kiadási hatóköre és kötelező asztali/mobil ellenőrzés; (2) platform, formátum és mentett videópiszkozat; (3) botdiagnosztika hiányzó engedéllyel, elégtelen chataktivitással vagy sikeres próbával; (4) adásvázlat időponttal vagy anélkül, Europe/Budapest; (5) közös játék várólista és következő kör; (6) integrációs jogosultság és átjárás a platform saját kezelőnézetére; (7) termékkoncepció fotó-, készlet- és szállítási ellenőrzőlistával. A Fénykert munkaterület csak a rá vonatkozó mintákat mutatja, a SANCI próbaállapotát nem veszi át. A böngészős próba mind a hét folyamatot és a meglévő ötven nézet betöltését ellenőrizte. Ezek látványtervi szimulációk, nem API-, mobilkészülék- vagy többfelhasználós integrációs tesztek; a Visual Editor és az éles admin érintetlen.

**2026-12-11 — Űrlapbeérkező v3: kompakt feldolgozási lista.** Külön fejlécrész mutatja a kiválasztott űrlap új üzeneteit. A gyorsszűrők (Összes, Újak, Átnézve, Archivált) ugyanazt a szerveroldali lekérést és állapotot használják, mint a részletes szűrő; a keresőszöveg és az állapot együtt is alaphelyzetbe állítható. A sorok alapból csukva vannak, időponttal és állapottal. A kiválasztott üzenet adatai natív, billentyűzettel is használható lenyíló sorban jelennek meg; módosítás után a visszakereshető soron marad a fókusz. A meglévő mentett nézet, lapozás, CSV és törlési védelem változatlan. Az új dizájn a v3 közös színeit használja, nem módosítja a Visual Editort vagy a publikus oldalt.

**2026-12-11 — Űrlapbeérkező: mentett munkanézetek.** Az Admin/Szerkesztő legfeljebb öt elnevezett nézethez mentheti a kiválasztott űrlapot és a beküldések állapotát. A keresőbe írt nevet, e-mailt vagy üzenetrészletet és a beküldés tartalmát ez a funkció nem tárolja; betöltéskor a korábbi keresőszöveg törlődik. A nézet felhasználóhoz és webhelyhez kötött, a meglévő verziózott Admin-preferenciát használja és nem módosítja a Médiatár nézeteit. Eltűnt űrlapnál nem vált másik listára; mentett nézet törlése nem töröl beküldést. Publikálás, új migráció és Visual Editor-módosítás nincs. A teljes Admin-v3 átültetés változatlanul nyitott.

**2026-12-11 — Közvetlen feladatok az Admin kezdőlap keresőjében.** A SANCI kezdőlapon az ékezet- és szósorrendfüggetlen keresőből megnyitható a fájlfeltöltés, az új adás, az űrlapbeérkező és a közös arculat. A találatokat billentyűzettel és érintéssel lehet megnyitni. Csak az aktuális szerepkörhöz és a ténylegesen elérhető menühöz tartozó célok jelenhetnek meg; a keresés nem rejti el a főmenü elemeit és nem futtat mentést vagy publikálást. A meglévő funkciótérkép kereshető marad. Az Admin-aloldalak és a Visual Editor forrásai változatlanok. Ez a kezdőlap egy használhatósági szelete, nem a teljes v3 elfogadása.

**2026-12-11 — A v3 első mentett listanézetei: Médiatár.** A „Saját mentett nézetek” a keresőszöveget, az aktív/archivált állapotot, a mappát, a címkét és a gyűjteményt menti, listánként legfeljebb öt névvel. A beállítás felhasználóhoz és webhelyhez kötött, a meglévő verziózott Admin-preferencia tárolja. A normál téma- és profilmentés nem törli a nézeteket; eltűnt szűrő esetén a betöltés nem szélesíti a találatokat. A szűrők alaphelyzete megőrzi a nézeteket, egy mentett nézet törlése nem töröl médiafájlt. Nincs új adatbázis-migráció, publikálás, Visual Editor-módosítás vagy több modulra vonatkozó elfogadás.

**2026-12-11 — A v3 kapcsolódó nézetei és közvetlen feladatkeresése (részleges Admin-átültetés).** A megosztott Admin fejléc keresőjében a fájlfeltöltés, az új adás, az űrlapbeérkező és a közös arculat a meglévő kezelőeszközre ugrik. Az aloldalak tetején csak a ténylegesen létező és a szerepkör menüjében elérhető kapcsolódó munkaterületek láthatók. Ezek navigációs műveletek, nem mentenek, nem publikálnak és nem változtatják a platformkapcsolatokat. A Visual Editor minden útvonala továbbra is megkerüli a megosztott Admin felületet. Nem jelent teljes v3 funkciólefedettséget vagy fizikai mobilos elfogadást; a fejlesztési kurzor és a szerepkörök változatlanok.

**Korábbi döntés – a 2026-12-11-i videódöntés felülírta:** a SANCI Studio Admin v3 HTML prototípusa volt a kezdeti összehasonlítási alap. A jelenlegi, egyetlen vizuális irány a teljes `SANCI_Studio_v3_teljes_bemutato.mp4`; a HTML csak azzal egyező részleteknél kiegészítő minta. A [főterv döntése](../SANCI9517-CREATOR-PLATFORM-PLAN.md#admin-dizájn-a-jóváhagyott-v3-kiindulási-alap) és a következő videó-specifikáció az irányadó. Ez nem élesítési engedély vagy funkcionális elfogadás; a Visual Editor változatlan hatókörű.

**2026-12-11 — A teljes v3-bemutatóvideó az egyetlen vizuális irány.** A tulajdonos a `SANCI_Studio_v3_teljes_bemutato.mp4` teljes, 50 nézetet és 7 feladatfolyamot bemutató videóját jelölte ki az Admin képernyőinek egyetlen aktuális vizuális referenciájaként; a korábbi HTML-terv csak a videóval egyező elemek kiegészítő mintája. Más terv, régebbi képernyőkép vagy versenytársi példa nem válhat párhuzamos vizuális céllá. A szolgáltatói benchmark továbbra is csak használhatósági bizonyíték. Az éles felület a videó grafit navigációját, világos munkaterét, felső útvonal/keresősávját, aktuális modulcímet, feladatközpontú listát/naptárt/állapotnézetet és fókuszált dialógusokat valós adatokkal és meglévő tenant/jogosultsági határokkal valósítja meg; a feladatnak megfelelő layout javítható, az irány nem cserélhető le. A világos/sötét váltó ugyanazon Admin komponenseket használja, és csak az Adminhoz tartozó felhasználó–webhely preferenciát módosítja. Az Admin-modulok közötti útvonalváltás a szerepkörszűrt közös menüvel (és a globális keresővel) történik, nem oldaltartalomba ágyazott kapcsolódó modulokkal. A főoldal rövid, olvasási dashboard; nem tartalmaz teljes képességkatalógust vagy más modul műveleteit. Ez a döntés felülírja a korábbi, e szabállyal ellentétes, még nem elfogadott layoutekről szóló jegyzeteket; 22 domain, 396 feature-ID, funkciók, API-k, tenant-szabályok, a meglévő fejlesztési kurzor és elfogadási kritériumok változatlanok. Visual Editor, annak belső dizájnja és a publikus webhely kívül esik ezen a változtatáson.

**2026-12-12 — Tulajdonosi megerősítés: videóhű V3, funkcióteljes admin és ellenőrzött UX-benchmark (SPEC / OPEN / NOT CERTIFIED).** Ez a 49.UX meglévő követelményeinek kötelező megvalósítási pontosítása, nem új roadmap, dizájnverzió vagy feature-ID. Az újra megnyitott eredeti `SANCI_Studio_v3_teljes_bemutato(1).mp4` (1440×944, 513,5 s; SHA-256 `1eda5891f28b0fa1f976c1ea0ab2d8a753e7babbffac368ef1d4ceadea506e24`) az egyetlen vizuális cél. A videó 50 nézetet és 7 végigkattintott feladatot jelöl; mintaadatokkal készült, nem éles funkcióbizonyíték. A képkockákon ellenőrzött grafit oldalsáv, világos munkatér, kompakt táblázat, piros elsődleges művelet, középre zárt szerkesztő, több lépéses megerősítés, heti naptár, adásvezérlő és 390 px-es mobilnézet megőrzendő. A Fénykert és SANCI azonos design systemet kap, nem eltérő témakódot vagy felhasználóspecifikus üzleti logikát.

- **Képernyő-paritás:** minden már tervezett modul és almenü külön címezhető, feladatra szabott munkanézetet kap. A videóban szereplő Oldalak, Menü és lábléc, Előnézet és kiadások, Űrlapok, Videók és klipek, Tartalomnaptár, Gyűjtemények, Sablonkönyvtár, Adásvezérlő, Adásrend, platformkezelők, OBS, Bot állapota és próba, Parancsok, Moderáció, FAQ, Teszt/kiadás/napló, Közös játék, Nyereményjáték, Események és Discord, Termékek, Rendelések, Partnerek, Analitika, Integrációk, Automatizációk, Értesítések, AI, Csapat, Domain, Biztonság és Választható modulok meglévő követelményeit a saját funkcionális tervpontjaikhoz kell visszakötni. A videó látszatadatait és műveleteit nem kell szó szerint másolni; csak a kanonikus tervben vállalt és az adott szolgáltatónál engedélyezett funkció kerülhet élesbe. Nem létező API-funkció helyett egyértelmű unsupported/jogosultság állapot, szükség esetén hivatalos kezelőútvonal; nem hamis siker.
- **Közös listanézet:** a videó szerinti cím, elsődleges + Új gomb, kereső, szűrés, állapot, soronkénti művelet, lapozás és indokolt névvel mentett saját nézet. Szűrés hatókörét (aktuális oldal vagy teljes adatforrás) mindig jelölni kell; visszalépés és újratöltés őrizze meg a mentett nézetet. Tömeges műveletnél kiválasztott rekordok, pontos hatókör, előnézet, következmény és rekordonkénti eredmény. Nincs automatikus ismételt bizonytalan távoli írás.
- **Műveleti felület:** rövid hozzáadás/szerkesztés a V3 ablakban; összetett kiadás, videófeltöltés, adásindítás, botpróba, integráció és termék-előkészítés ellenőrizhető lépésekre bontott varázslóban vagy indokolt dedikált nézetben. Az űrlap csak a művelethez nyíljon meg; olvasási jogosultságnál a tényleges adatok továbbra is hozzáférhetők, az írás tiltott. A mentés, teszt, aktiválás és publikálás nem helyettesíti egymást.
- **Navigáció:** minden Admin-nézetből egyetlen lépéssel jogosult Főoldal, következetes útvonal, aktív almenü. A közös menü ne duplikálódjon a munkatérben; konkrét rekordhoz kapcsolódó feladatlink (pl. média használati helyének Editor-linkje) nem általános menüduplikáció, és megfelelő jogosultsággal megőrzendő. A Visual Editor és a publikus webhely megjelenése nem változik.

| Ellenőrzött külső minta (2026-12-12, hivatalos dokumentáció) | Átvétel a meglévő 49.UX/funkcionális pontokba, V3 megjelenéssel |
| --- | --- |
| [Nightbot – Commands](https://docs.nightbot.tv/control-panel/commands), [Timers](https://docs.nightbot.tv/control-panel/timers), [Setup](https://docs.nightbot.tv/setup) | Chatbot: alap és egyéni parancsok külön, név/válasz/szerepkör/cooldown, időzítő chataktivitási feltétele, a kihagyott futás érthető oka, gyors elérhetőség. A V3 próbája mutassa a tényleges előfeltételeket, ne küldjön éles üzenetet. |
| [StreamElements – Chatbot getting started](https://docs.streamelements.com/chatbot/getting-started), [Timers](https://docs.streamelements.com/chatbot/timers), [Loyalty](https://docs.streamelements.com/loyalty), [Giveaways](https://docs.streamelements.com/chatbot/modules/giveaways), [Dashboard](https://docs.streamelements.com/getting-started) | Alap/haladó beállítások, alias, cooldown, tervezett pontköltség és adásfeltétel; jogosultság és botcsatlakozás ellenőrzése; több üzenetes időzítő és aktivitási kapu, eseményfeed, hűségpont, sorsolás, overlay előnézet. Ezek csak a már vállalt képességeken és platformonkénti tényleges korlátokon belül vehetők át; eltérő platformra nem ígérhető automatikus paritás. |
| [Twitch – Creator Dashboard](https://help.twitch.tv/s/article/creator-dashboard?language=en_US), [Moderation Analytics](https://help.twitch.tv/s/article/moderation-analytics?language=en_US) | Adásvezérlő: gyors műveletek a kontextusban, chat és adásállapot egymás mellett, elkülönített moderációs áttekintés. Valódi heartbeat, időbélyeg és jogosultsági kapu; a tervezett művelet nem jelent aktív kapcsolatot. |
| [YouTube Studio – Navigation](https://support.google.com/youtube/answer/7548152), [Bulk changes](https://support.google.com/youtube/answer/6249768), [Analytics advanced mode](https://support.google.com/youtube/answer/9717005) | Videók és klipek: lista, rekordrészlet, gyorsművelet, kereső, bulk előnézet, analitika időszakkal és csoportosítással a már támogatott API-kon keresztül. Csak a tényleges saját erőforrás és visszaigazolt módosítás számít. |
| [Shopify – Saved views](https://help.shopify.com/en/manual/shopify-admin/productivity-tools/searching-filtering-views), [Product filters](https://help.shopify.com/en/manual/products/searching-filtering) | Oldalak, tartalom, médiatár, termékek, rendelések: visszatérő szűrők és oszlopok, mentett személyes listanézet, rekordonkénti és tömeges műveletek. A nézet mentése nem módosít üzleti rekordot; tenant/site-scope és érzékeny szűrők adatminimalizálása megmarad. |

**Kötelező végrehajtási és elfogadási kapu:** nagy, teljes modulblokkokban haladjunk; a meglévő 396 feature-ID és az aktív 77.44.7.D kurzor érintetlen. Minden videóreferencia-nézethez és a hét meglévő végigvezetett feladathoz legyen egyértelmű megfeleltetés a kanonikus feature-ID-kre, a tényleges route-ra, frontend és szerveroldali kódra, valamint elfogadási bizonyítékra. A nem megfeleltetett vagy nem működő nézet OPEN marad; a menü, modal vagy forráskód megléte nem PASS. Desktop 1440/1366 px, 390/320 px mobil, light/dark, billentyűzet, kontraszt, hosszú fordítás, loading/empty/error/permission/busy, mentés/megszakítás/frissítés, valós provider és két elkülönített tenant ütköző ID-val; ahol fizikai eszköz vagy éles provider nem igazolt, külön UNVERIFIED. Minden javításnál szükség szerint hasonlítsuk össze a konkrét videókockát a jelenlegi alkalmazással, és rögzítsük az eltérést, javítást, regressziót, exact-SHA kiadási és health/asset bizonyítékot. A felülvizsgálat dokumentációs mintákat ellenőrzött, nem hitelesített belépett versenytársi adminokat; külső dizájn, márka, zárt kód másolása és új fizetős szolgáltatás bevezetése nem része a döntésnek.

**2026-12-11 — Első vizuális v3-paritási kiadás: SANCI kezdőlap és közös Admin-keret.** A sötét grafit oldalsáv, a világos munkafelület, a következő valós adásból épülő sötét kiemelés, jobb oldali Teendők/Kapcsolatok és tömör Gyorselérés a rögzített v3 kompozíciót követi. Az adminisztrátori és szerkesztői navigáció a meglévő szerepköröket követi. Telefonon a panel egymás alá rendeződik, a zárt menü nem látszik, a sáv nem dupláz keresőgombot asztali nézetben. A kapcsolati kártya nem állít kitalált csatlakozási állapotot. Megmaradnak a mentett téma-, sűrűség- és gyorselérési beállítások, az éles adatok és a külön céloldalak. Ellenőrzési kapu: a rögzített v3-hoz viszonyított desktop és 320/390 px megjelenés, jogosultság, billentyűzet, üres és valós adatok. A következő vizuális felülvizsgálati blokk a Médiatár és Adásrend munkafelülete; a teljes Admin-paritás nem kész. A Visual Editor és a publikus webhely változatlan.

**2026-12-11 — V3 munkanézetek: Médiatár és Adásrend.** A Médiatárban a fájlfeltöltés saját fülre visz. A keresés és szűrők a lista előtt maradnak; a mappák/címkék kezelése és a tárhelyadatok külön összecsukható részeit nem kell minden keresésnél végiggörgetni. A mentett nézetek és a fájl életciklus-műveletei változatlanok. Az Adásrendben a teljes szélességű heti naptár az elsődleges; az új adás gomb a külön űrlaphoz ugrik, az archív lista lenyitható. Telefonon a napok egymás alatt maradnak. Ez nem változtat a mentési útvonalakon, az időzónán, a publikus webhelyen vagy a Visual Editoron. A többi funkció vizuális paritását külön kell ellenőrizni.

**2026-12-11 — V3 munkanézetek: Twitch, YouTube és Chatbot (PARTIAL / OPEN / NOT CERTIFIED).** A Twitch áttekintésén rövid, eszközre ugró feladatlista van (csatornaadatok, klipek/VOD, Stream Together, natív moderáció és bővítmények), a teljes navigáció és kereső megmarad. A YouTube megkülönbözteti a kapcsolati/írási állapotot, a csatorna arculatát és a tartalmi füleket. A nyilvános csatorna csak formailag érvényes, az aktuális fiókból olvasott azonosítóval nyitható meg. A Chatbot Studio a tényleges parancs- és időzítőnézeteket használja; a piszkozatmentés és éles aktiválás külön marad. A közös oldalsáv világos módban is megtartja a grafitszínét. A meglévő tenant- és provider-korlátok, valamint a Visual Editor érintetlenek. A böngészős próba helyi tesztadatokat használ, nem igazol tulajdonosi fiókos éles műveletet, teljes design-paritást vagy két éles fiók elfogadását.

**2026-12-11 — V3 munkanézetek: Integrációk és Oldalak (PARTIAL / OPEN / NOT CERTIFIED).** Az Integrációk kapcsolati táblája az API által visszaadott Twitch, YouTube és TikTok fiókokat, ellenőrzési időt és mentett állapotot mutatja. A sorművelet a meglévő kezelőpanelre visz; nem indít engedélyezést vagy ellenőrzést. Az Oldalak külön, editor-jogosultságos, olvasási nézet a főoldalról, cím- és útvonalkereséssel, külön élő/piszkozat/archív állapottal és a meglévő, hitelesített mentett előnézettel. Csak metaadatot olvas; a létrehozás és közzététel továbbra is a változatlan Visual Editorban történik. Új webhelyekhez a meglévő másodlagos tenant-gátat nem nyitottuk ki. A mintaképernyő teljes funkció- és eszközparitása, valamint a második valódi fiók elfogadása nyitott.

**2026-12-11 — V3 munkanézetek: Arculat és Közösség (PARTIAL / OPEN / NOT CERTIFIED).** Az Arculat közös stílusbeállításai mellett asztalon külön előnézet és mentett/éles verziójelzés látható; mobilon ugrópontok segítik a váltást. A piszkozat mentése és a minden hivatkozó élő oldalra ható stílusközzététel külön művelet, utóbbi hatókör-megerősítéssel. A Közösség felületén a közös játék és a nyereményjáték a meglévő kezelőben külön programválasztás, a Próba és Éles mód jól elkülönül. Üzemmód- vagy programváltás nem küld írást, és nem viszi át a nem mentett űrlapértékeket; az új vázlat űrlapja igény szerint nyitható. Az üres, még nem csatlakozott munkaterület betöltése már nem téveszthető össze a betöltés előtti állapottal: a vázlatűrlap megnyitható. A backend, a tenant-jogosultságok és a Visual Editor változatlanok. Nem állítunk új Discord-integrációt, teljes v3-paritást vagy második fiókos elfogadást.

**2026-12-11 — V3 ellenőrző kör: főoldal, közös Admin-keret és Oldalak (PARTIAL / OPEN / NOT CERTIFIED).** 1366 px-en a rögzített v3 referencia és az éles forrásból, tesztadatokkal betöltött munkafelületek összevetése alapján a három fő eltérés: kezdőlapi feladatút, valódi kapcsolati állapotot mutató kártya, valamint a listanézet és az oldalsáv arányai. A főoldal szerepkörszűrt, kattintható feladatutakat kap; ezek nem indítanak írást. Az Integrációk meglévő olvasó végpontjáról kapott állapotok adminnak jelennek meg, hiányzó adatból nem lesz aktív jelzés. Széles nézetben legalább három csempe három hasábot használ, két csempe továbbra is kényelmesen kitölti a sávot. A közös oldalsáv egységes 248 px-es ritmust és ikonokat kapott; az Oldalak táblában a cím és útvonal külön oszlop, mobilon egymás alatt. A különbségek között továbbra is nyitott az előnézet és kiadások egységes munkafolyamata, az Oldalak névvel menthető oszlopai/szűrői, a prototípus több külön modulja és az éles fizikai eszközös elfogadás. A Visual Editor érintetlen.

**2026-12-11 — Oldalak: v3 személyes listanézetek (PARTIAL / OPEN / NOT CERTIFIED).** Névenként menthető a keresés, az állapotszűrő, a sorrend, valamint az Útvonal és Módosítva oszlop ki/bekapcsolása. Webhelyenként, fiókonként legfeljebb öt nézet marad meg a meglévő verziózott Admin-preferenciában. Az eltérő fiók nem tölthet be és nem írhat az előző fiók adataival; a régi verzió nem írja felül az újat. Kötelezően megmarad cím, állapot és megtekintés; nincs tárolt oldaladat, publikálás, új tábla vagy Visual Editor-változás. A kiadási központ, natív oldal-beállítások és a teljes v3-prototípusparitás nyitott.

**2026-12-11 — Bejelentkezett v3 UI-audit (PARTIAL / OPEN / NOT CERTIFIED).** A teszt során megnyílt a Kezdőlap, Oldalak, Médiatár, Adásrend, Arculat, Űrlapok, Közösség, Integrációk, Twitch, YouTube és Chatbot a meglévő tulajdonosi munkamenetben. A Médiatár valódi hosszú neveinél az automatikus grid-oszlop meghaladta a kártyát: a gombok és választómezők egy része levágódott. A javítás méretkorlátot és tördelést ad; a média használata és az Oldalak oszlop-/nézetbeállítása natív, középre zárt, Escape-pel bezárható párbeszédablak. A média hivatkozása a kanonikus Admin belépési útvonalat használja a lezárt statikus cím helyett. A tulajdonosi munkamenetben a bot szimulációja visszaigazolta, hogy nem küldött Twitch-üzenetet, és saját YouTube-videók listája betöltött. Éles adat módosítása, tartalom közzététele, Visual Editor megnyitása és fizikai telefonos elfogadás nem történt ebben a körben.

**2026-12-11 — v3 Chatbot: új parancs párbeszédablak (PARTIAL / OPEN / NOT CERTIFIED).** A SANCI első munkaterület Parancsok nézetének régi azonnali, helyőrző parancsot beszúró gombját mezőkkel ellátott, mobilon is használható natív párbeszédablak váltja. Név, válasz, opcionális alias és adásfeltétel; ütközés, foglalt név és alapformátum jelzése a hozzáadás előtt. A „Próba üzenetküldés nélkül” az aktuális piszkozat és az elemet tartalmazó ideiglenes másolat alapján a meglévő szerveroldali szimulátort használja. A hozzáadás helyi; a külön „Hozzáadás és mentés” a verziózott kiszolgálói piszkozatot menti, az aktív kiadást nem módosítja. A meglévő szerkesztési, profil- és szimulátorútvonalak megmaradtak. A külön tenant kezelőoldal, a többi „Új elem” modal és a teljes v3 paritás nem kész. A Visual Editor változatlan.

**2026-12-11 — Látványterv v3, gyorsabb átjárás.** Az 50 nézet és a hét végigvezetett feladat megmarad. A Keresés nézetet vagy feladatot nyit, ékezet nélkül és több szóból is keres; nyilakkal és Enterrel használható. A kapcsolódó feladatnézetek a lap tetejéről érhetők el, a kezdőlapon az utoljára látogatott nézetek jelennek meg. A listák több névvel mentett saját nézetet kezelnek (keresőkifejezés, szűrők, oszlopok, rendezés, sűrűség), külön munkaterület és lista szerint. Ellenőrizve a prototípus böngészős próbáján: közvetlen feladatnyitás, két mentett videoszűrő váltása, megőrzés másik nézetre átlépve és újratöltéskor, Fénykert találatszűrése és mind az 50 nézet betöltése. Éles változás nincs.

A jelzések egyedi tapasztalatok, nem reprezentatív minta. A SANCI streamer és a Fénykert fotós előnézet ugyanazt a kezelőfelületet használja, külön mintaadatokkal és menükkel. Az előnézetben nincs bejelentkezés a szolgáltatókhoz, fizetés, botküldés vagy éles webhelymódosítás. Böngészőben ellenőrizve: 50 nézet betölt, működik a platformszűrő, a botszimuláció, az oldalcím mobilméretű előnézete és a munkaterület-váltás.


Nyilvános, elsődlegesen hivatalos termékdokumentációk ellenőrzése: 2026-12-09. Reprezentatív, funkciónkénti benchmark, nem valamennyi piaci szereplő belépett, fizetős vagy kísérleti felületének teljes auditja. A referenciák képesség- és UX-minták; nem másolunk logót, brandet, képernyőt vagy zárt kódot, és nem ígérünk API-paritást pusztán a natív UI alapján.

| Terület / referencia | Dokumentált minta | Saját Admin kötelező iránya |
|---|---|---|
| Shopify Admin | Állandó keresés, oldalsáv, store-váltó, rendelés/termék/ügyfél domainek | Egy közös navigációs registry, site switcher, Ctrl/Cmd+K, gyors elérés; saját funkciók és jogosultságszűrés. |
| Wix Dashboard / Wix Studio | Webhely- és workspace-váltás, helyi statisztika, feladatközpont | Első indítási célválasztás, site-szintű státusz és teendők, nem streamer-only Home. |
| WordPress | Oldalak, bejegyzések, médiatár, Site Health, szerepkörök | Weboldal/CMS listák és állapotok, hibákból konkrét javítási link, könnyű jogosultságkezelés. |
| Webflow | Site settings, CMS, asset szervezés, lokalizált oldalak/SEO | Strukturált CMS, erőforrás-választó, locale- és domainállapot; az Editor nem változik. |
| Twitch Creator Dashboard | Stream Manager, quick actions, csatornaszerepek, stream analytics | Élő munkafelület és natív műveletek, átrendezhető panelek; támogatott művelet a pontos csatornához kötve. |
| Kick Creator Dashboard | Élő állapot, adásonkénti és kategória analitika, jogosultsági mérföldkövek | Kick-specifikus résznézet, feature eligibility és állapot megjelenítése; natív-only funkcióhoz hivatalos deep link. |
| YouTube Studio | Dashboard, Content, Analytics, Customization, channel permissions | Videólisták, részletek, csatorna-arculat/branding kezelése az API-korlátok szerint, csapatjogok, állapotszűrés. |
| TikTok Studio | Tartalomkezelés, feltöltés, analitika, interakciók | Rövid videó workflow, előnézet és platformvalidáció, publikációs állapot, támogatott analitika. |
| StreamElements | Commands, timers, spam filters, modules, loyalty, overlays/alerts | Funkcionális chatbot-almenük, parancs/preset szerkesztés, célplatformválasztás, időzítő feltételek, közös jutalom/overlay link. |
| Nightbot | Egyszerű Join/setup, külön parancs- és spamkezelés, időzítőlista | Gyors beüzemelési út, átlátható táblázat, külön aktív/szünetel állapot, egyszerű és haladó beállítás. |
| Streamlabs Cloudbot | Default/custom commands, loyalty, queue, modulok | Bekapcsolható funkciócsomagok, előnézet, jogosultság, teszt és közösségi owner link; nincs második ledger. |
| Buffer | List/calendar/board és publikálási státuszok, jóváhagyási queue | Tartalomnaptár + lista/kanban, csatorna- és státuszszűrő, piszkozat/jóváhagyás/ütemezés/elküldve/hiba. |
| Metricool | Összesített és hálózat-specifikus analitika, közös dátumszűrő, riportok | Egy időszakvezérlő, provider drilldown, definíció és frissesség, összehasonlítás, export. |
| Discord | Onboarding, AutoMod, role/channel, Server Insights | Közösségi tagkezelés, szerepkörök, szabályok és moderációs beállítások; Discord kapcsolat az Integrációkban. |
| Patreon | Relationship manager, tagsági státuszok, tiers és insights | Tagprofil, szegmensek, tagsági szintek, jogosultság és megújulási/lemondási állapot. |
| Fourthwall | Creator dashboard, termék/rendelés/tagsági analitika, create action | Kreatív üzleti home, termékkártya, rendelési inbox, merchandising és digitális termék életciklus. |
| Google Analytics | Realtime és életciklus-riportok, áttekintés és drilldown | Valós idejű/korábbi adat elkülönítése, forrás/konverzió/retention riport, nincs hamis nullázás vagy összehasonlítás. |
| n8n | Workflow execution history és újrafuttatás/diagnosztika | Node-alapú automatizációs munkafelület a saját AUT fázisában, dry-run, step log és javítási út. Nem Visual Editor. |
| Zapier | Run history, hibastátusz, editorba vezető diagnosztika | Emberi nyelvű hiba, célzott hibás lépés, idempotens újrapróbálás és audit. |

Hivatalos források (ellenőrizve 2026-12-09):
- Shopify https://help.shopify.com/en/manual/shopify-admin/admin-search ; https://help.shopify.com/en/manual/shopify-admin/shopify-admin-overview ; Wix https://support.wix.com/en/article/about-your-wix-dashboard ; WordPress https://wordpress.org/documentation/article/administration-screens/ ; https://wordpress.org/documentation/article/roles-and-capabilities/ ; Webflow https://help.webflow.com/hc/en-us/articles/33961260162323-Intro-to-Webflow ; https://help.webflow.com/hc/en-us/articles/33961235760531-Localize-page-settings
- Twitch https://help.twitch.tv/s/article/creator-dashboard ; https://help.twitch.tv/s/article/channel-analytics ; https://help.twitch.tv/s/article/channel-page-setup ; Kick https://help.kick.com/en/articles/15201110-understanding-your-streamer-analytics ; https://help.kick.com/en/articles/15952303-kick-studio-web-go-live ; YouTube https://support.google.com/youtube/answer/7548152 ; https://support.google.com/youtube/answer/9481328 ; TikTok https://newsroom.tiktok.com/helping-creators-bring-creativity-to-life-with-tiktok-studio?lang=en
- StreamElements https://docs.streamelements.com/chatbot ; https://docs.streamelements.com/chatbot/getting-started ; https://docs.streamelements.com/chatbot/modules ; Nightbot https://docs.nightbot.tv/setup ; https://docs.nightbot.tv/control-panel/commands ; https://docs.nightbot.tv/control-panel/timers ; Streamlabs https://streamlabs.com/cloudbot/ ; https://support.streamlabs.com/hc/en-us/articles/50635570817435-Quick-Guide-Setting-Up-Streamlabs-Cloudbot
- Buffer https://support.buffer.com/en-us/articles/using-board-view-in-publish-xm45YDFTDM ; https://support.buffer.com/articles/how-to-use-buffers-calendar-feature-FSSKbH32DN ; Metricool https://help.metricool.com/get-to-know-metricool-p0zdh ; https://help.metricool.com/how-to-use-and-explore-the-analytics-tab-lmd52
- Discord https://support.discord.com/hc/en-us/articles/11074987197975-Community-Onboarding-FAQ ; https://support.discord.com/hc/en-us/articles/4421269296535-AutoMod-FAQ ; Patreon https://support.patreon.com/hc/en-us/articles/360045516212-How-to-use-your-Relationship-manager ; https://support.patreon.com/hc/en-us/articles/16722980483213-Enabling-paid-memberships ; Fourthwall https://help.fourthwall.com/getting-started/general-information/navigate-the-creator-dashboard ; https://help.fourthwall.com/manage-my-shop/shop-settings/view-orders
- GA https://support.google.com/analytics/answer/9212670 ; n8n https://docs.n8n.io/workflows/executions/all-executions/ ; Zapier https://help.zapier.com/hc/en-us/articles/8496291148685-View-and-manage-your-Zap-history

### 49.UX.3 — A 22 meglévő domain felhasználói csoportosítása

A 49.1–49.22 továbbra is kanonikus tulajdonosi felosztás. A következő 11 felső szintű **megjelenítési csoport** nem új domain vagy route-rendszer. A ritka és kiegészítő 49.16–18 funkciók globális headerből is megnyithatók. Az összes domain elérési helye dokumentált; a nem kész modul nincs aktívnak álcázva, engedély/scope hiánynál célzott magyarázat és csatlakozás/javítás.

| Főcsoport | Almenük / munkaterületek | Kanonikus owner |
|---|---|---|
| Áttekintés | Dashboard, teendők, legutóbbi aktivitás; értesítések gyorslink | 49.1; 49.17 |
| Weboldal | Visual Editor (változatlan link), oldalak, navigáció, CMS, sablonok, Brand Kit, Médiatár, űrlapok, SEO, domain és locale | 49.2–4 |
| Tartalom | Tartalomnaptár, videók/VOD, klipek/Shorts, posztok, piszkozat, publikálás, csatornamegjelenés, kommentek | 49.8; 49.7.B–C provider adapter; 49.2 CMS nem duplikált |
| Élő adás | Stream Studio, adásrend, Twitch/YouTube/Kick/TikTok natív műveletek, OBS, overlayek, riasztások | 49.5–6; 49.7.A–C |
| Chatbot | Áttekintés, parancs, időzítő, automatikus válasz, szabály/moderáció, esemény, szimulátor, napló, botbeállítás | 49.7.A; 49.14; közösségi adapter 49.9 |
| Közösség | Tagok, hűségpontok, jutalmak, nyereményjáték, Játéktér, Discord, közönség/e-mail, közösségi játékok | 49.9; 49.11 tagság domain link; chatbot csak adapter |
| Üzlet | Termék, merch, rendelés, digitális termék, támogatás, tagság, szponzor, kampány | 49.10–12 |
| Analitika | Áttekintés, webhely, platformok, tartalom, adás, bevétel, riportok | 49.13 |
| Automatizálás | Workflow, esemény, ütemezés, futási előzmény, AI-asszisztens | 49.14–15 |
| Integrációk | Kapcsolt fiókok, szolgáltatókatalógus, scope/role, állapot, leválasztás | 49.7; kizárólag kapcsolatkezelés |
| Beállítások | Profil, munkaterületek/csapat, jogosultság, megjelenés, nyelvek, biztonság, adatkezelés; haladó fejlesztői API és piactér, ha kész | 49.19–22 |

49.16 globális kereső/parancspaletta, 49.17 értesítési központ és 49.18 súgó/onboarding állandó header/menü entrypoint, nem új, duplikált üzleti modul. A csatorna-arculat/tartalom és adás/stream vezérlő a megfelelő natív provider action registryt közösen használhatja, de ugyanazon funkcióhoz egy kanonikus kezelőhely és domain command tartozik.

### 49.UX.4 — Közös vizuális és interaction system (Admin-only)

**2026-12-10 — Végleges tervezési prioritás: használhatóság és funkcionalitás > vizuális egységesség.** Egyetlen modern Admin-termékmegjelenés legyen, nem egyetlen kötelező oldalelrendezés. A 49.UX teljes szakaszában az egyedi munkafolyamat elsőbbséget élvez a formai azonossággal szemben: a táblázat, élő vezérlőpult, galéria, naptár, beállítóvarázsló, szerkesztési részlet és analitikai nézet önálló, célszerű kompozíciót kaphat, közös vizuális nyelvvel és állandó Főoldal eléréssel. A közös komponens reuse nem indok egy alkalmatlan komponens erőltetésére; új, szükséges komponens a közös rendszerbe kerül, nem külön dizájnba. A cél egy a jelenleginél lényegesen korszerűbb, nyugodt, gyors, igényes SaaS munkafelület; a díszítés nem csökkentheti a funkció felfedezhetőségét, sűrűségét vagy használhatóságát. A meglévő kezdőlap elfogadott alapja, Visual Editor és publikus webhely megőrzendő. A 49.UX.5 feladatspecifikus normái kötelezők, nem választható alternatív dizájnok.

**2026-12-10 — Tulajdonosi pontosítás: egyetlen Admin-dizájn, állandó Főoldal elérés (SPEC ONLY / OPEN).**
- Egyetlen kanonikus Admin design system, közös shell, navigációs registry, komponenskönyvtár és tokenforrás. A jelenlegi jóváhagyott Home vizuális alapját ebbe kell beilleszteni; nem maradhat mellette legacy vagy második választható Admin-dizájn. A régi megjelenítések történeti referenciák, kivezetendők kompatibilitási és funkcióparitás-ellenőrzéssel; a versenytársi minták csak feladatspecifikus inspirációk. A SANCI és minden további tenant ugyanazt a rendszert használja, jogosultságaik és adataik elkülönítésével. A világos/sötét/rendszer/nagy kontraszt, accent és engedélyezett tokenpreferenciák ugyanennek a design systemnek a variánsai, nem külön layoutok vagy párhuzamos implementációk. Táblázat, naptár, galéria és élő panel feladatspecifikus nézet, nem külön dizájn. Az operátori Admin a közös vizuális rendszert használja külön jogosultsági határral; az Editor és publikus webhely külön felület marad.
- **Kötelező Főoldal link:** minden bejelentkezett Admin oldalon, almenüben, rekordrészleten, beállítási és teljes képernyős munkanézetben állandó, egyetlen navigációs művelettel elérhető „Főoldal” (lokalizált Admin Home) link legyen. Desktopon a közös fejlécben mindig látható, az oldalsáv tetején is elérhető; mobilon a felső, sticky Admin-fejlécben közvetlen Főoldal link, teljes képernyőn és összecsukott drawer esetén is elérhető módon. Rögzített mobil alsó navigáció nem készül. Aktív állapot, hozzáférhető szöveg/név, billentyűzet, fókusz és 44 px mobil érintési cél. Breadcrumb és böngésző-vissza kiegészítő, nem helyettesítő; személyre szabás, fókuszmód és menü elrejtése sem tüntetheti el a Főoldal linket. A cél a szerver által feloldott aktuális tenant/workspace jogosult Admin kezdőlapja, soha nem hardcoded SANCI, publikus főoldal vagy idegen site. Az operátori route saját jogosult operátori főoldalára tér vissza. A link közvetlen deep linkről és frissítés után is működjön; betöltési/üres/hiba/permission állapotban a hitelesített shellből is elérhető. Lejárt session esetén biztonságos login, majd jogosult Home; külső OAuth és bejelentkezés előtti oldalak nem adnak hozzáférést védett Adminhoz.
- Mentetlen változásnál a Főoldal navigáció meglévő mentés/eldobás/mégse védelmet használ; nem publikál, nem aktivál és nem dob el adatot automatikusan. Függő távoli műveletet nem indít újra. A Visual Editor dizájnja, shellje, vászna, Inspector, CSS/JS és Save/Publish változatlan: a meglévő Admin-visszatérési belépési pontot kell ellenőrizni, hogy a jogosult Admin Home-ra vezet-e. Ha hiányzik, külön navigáció-only javításként, az Editor-redesign tilalmát megtartva és külön jóváhagyással tervezendő; Admin shell injektálása tilos.

- Semleges, modern SaaS arculat: egyetlen Admin-dizájn, új fióknál világos semleges alap, grafitos szöveg és visszafogott vörös. Korábbi mentett sötét preferencia megmarad. Sötét tokenek: háttér #101216, panel #1C1F26, kiemelt panel #252832, elválasztó #343843, szöveg #F4F4F7, másodlagos #A8ABB6, piros szöveg/fókusz #FF7B83, elsődleges kitöltés #B42332 fehér felirattal. Világos tokenek: háttér #F5F5F8, panel #FFFFFF, kiemelt panel #F0F0F5, elválasztó #D7D9E1, szöveg #20232B, másodlagos #555B68, piros #A51E2B fehér elsődleges felirattal. A dark/light accent-, CTA- és fókuszszínek WCAG AA-kontrasztot tartanak; system és nagy kontraszt ugyanennek a vizuális rendszernek hozzáférhetőségi tokenváltozata. Egyéni színpreferencia csak a meglévő token-szerződésben, nem külön arculati koncepció, alternatív navigáció vagy layout. WCAG 2.2 AA kontrasztmérés kötelező; a szükséges tokenkorrekciót kizárólag itt kell átvezetni; állapot nem csak színnel. Admin theme scope elkülönül a publikus Brand Kittől és Editortól; nem írja felül azokat.
- Egységes, jogszerűen használható vonalas ikoncsalád és szöveg; 4/8 px spacing skála, 8–12 px radius, visszafogott árnyék, rendszerfont vagy meglévő jóváhagyott font, 14–16 px alapszöveg, 20–28 px oldalfejléc, címleírás és elsődleges CTA. Minimális dekoráció, kevesebb felesleges kártya és ismétlődő cím. Egyetlen kiforrott vizuális irány: semleges grafitszürke felületek, visszafogott piros alap-accent a már rögzített tokenek szerint, finom kontrasztos felülethierarchia, jól olvasható tipográfia, nagyobb negatív tér a munkaszakaszok között, kompakt adatnézet szükség szerint, színnel és szöveggel jelölt állapotok, csak funkcionális mikroanimáció. Nincs marketinghero, mindenhová erőltetett kártya, neon, túlméretezett ikon, felesleges üres tér vagy üveg-effektus. A Home meglévő jóváhagyott vizuális karaktere megmarad, de nem kötelező azt a többi modulra másolni.
- Desktop: fix/összecsukható kb. 240–260 px bal sidebar, site-váltó, aktív csoport és almenü, sticky header keresővel, +Új, értesítések, súgó, profil; széles munkafelület, kontextusos breadcrumb, másodlagos detail drawer. Navigáció elrendezése és sűrűsége személyre szabható; a shell ne takarja a munkafelületet. Tablet: összecsukható sidebar, rugalmas két/egy oszlop. Mobil: drawer és felső sticky Admin-fejléc Menü/Főoldal eléréssel; nincs rögzített alsó menüsáv. A Keresés/Új/Jelzések feladatspecifikusan a felső fejlécben vagy az adott munkanézetben jelenik meg. Kártyás/stacked listák, 44 px érintési cél, látható mentés, nincs globális vízszintes overflow, virtuális billentyűzet és safe-area kezelése. A mobil főmenü nem a desktop összenyomása.
- Egységes komponensszerződés: button/link, toolbar, tabs, filter/search, list/table/card, pagination, badges, form label/help/validation, dialog/drawer, toast/inline error, skeleton, empty state, alert, status, confirmation, accessible chart/table alternative; modulonként saját layout a funkcióhoz. Külön primary/secondary/destructive művelet; alapbeállítások és haladó accordion; minta, reset, undo ahol biztonságos, mentetlen módosítás figyelmeztetés, idempotens újrapróbálás, Save nem Publish/Activate. A destructive/remote művelet pontos célja és következménye látszik, bulk művelet per-target eredménnyel és visszavonhatósággal ha lehetséges.
- Keresés tenant/szerepkör-szűrt menüket és jogosult rekordokat talál, magyar ékezetfüggetlen és lokalizált szinonimákkal, Ctrl/Cmd+K, billentyűzet, fókuszvisszaadás. Kedvencek és recent items account/workspace scope; nem indexel tokent, személyes adatot jogosultság nélkül vagy idegen site tartalmat.
- Státuszok: loading, üres, nincs kapcsolat, hiányzó jogosultság, unsupported, approval-required, pending, aktív, szünetel, stale, részleges, hiba. Nem keverjük a szerver snapshotot a live heartbeat-tel. Hibaüzenet: mi történt, mit tehet a felhasználó, újrapróbálás vagy pontos deep link; érzékeny diagnosztika redaktált. Nyers API/technikai részlet csak külön haladó panelen, ahol indokolt.
- Lokalizáció: HU/EN/DE/UKR meglévő terv szerint, i18n kulcsok, hosszú fordítások, dátum/időzóna/pénznem locale szerinti; WCAG 2.2 AA billentyűzet, fókusz, screen reader, reduced motion, high contrast. Minden ikon-gombnak neve, táblázat fejléc, form hibának programozott kötés, mobil drawer trap/restore; nincs hover-only kritikus művelet.

**2026-12-11 — Alapértelmezett hozzáadási minta (tulajdonosi döntés).** Az egyetlen elfogadott Admin-alap a SANCI Studio Admin v3. A részfeladatokhoz a működő Chatbot Studio „+ Új parancs” a referencia: a főnézetet a lista/naptár/állapot és a kontextushoz tartozó jól látható „+ Új …” gomb vezeti, nem egy állandóan nyitott űrlap. A rövid, önálló, valóban támogatott létrehozás középre zárt, címmel ellátott, mobilon görgethető párbeszédablakban történik. Kötelező mezők és érthető hibák az ablakban; az opcionális részletek csak kérésre nyílnak. Az ablak billentyűzetet és 320/390 px kijelzőt támogat; nyitáskor fókuszt kap, Mégse/Escape írás nélkül zár, a fókusz visszatér a kiváltó gombra vagy siker esetén az új rekordra. A hálózati mentés alatt nincs dupla beküldés, hiba esetén az adatok nem vesznek el, siker után a lista és a visszajelzés frissül. A piszkozat mentése nem aktiválás/publikálás; ahol a mentés közvetlenül hat az éles felületre, ezt a megerősítés előtt egyértelműen jelezni kell. Az adott művelet eredeti jogosultságát, tenant-korlátját, szerveroldali validációját és revízióvédelmét meg kell őrizni.

**2026-12-12 — V3 többfelhasználós parancsszerkesztő (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A jóváhagyott teljes bemutatóvideó és a már meglévő közös Admin keret alapján a secondary tenant Chatbot Studio új/szerkesztett szöveges parancsai natív párbeszédablakba kerülnek. A meglévő mezőazonosítók, validáció, pontköltség-kapuk, site-local API, piszkozatmentés és külön aktiválás változatlan. Az új regressziók a nyitás, Escape, hibás ismételt trigger, helyi piszkozat és mobil viewport feltételeit ellenőrzik. Ez forrásváltozás, a teljes teszt- és éles elfogadás nincs igazolva. A tulajdonos döntése szerint csak az alapértelmezett `v2/foundation` ágon dolgozunk; nincs új fejlesztési ág. A Visual Editor változatlan.

**2026-12-12 — V3 többfelhasználós időzítő, GYIK és moderációs szabály (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A lista/kereső/szűrő nézetből külön + Új gomb és natív, középre zárt szerkesztőablak nyílik; meglévő rekord szerkesztése ugyanabba az ablakba kerül. Escape és Mégse a formot üríti, hibánál az ablak nyitva marad, sikeres alkalmazás csak a helyi piszkozatot változtatja. Az eredeti mezők, korlátok, tenant- és revision-ellenőrzés, próbamoderáció és külön éles aktiválás megmarad. A böngészőteszteket az új feladatúthoz igazítottuk; futási/production bizonyíték még nincs. A teljes videó szerinti 50 nézet és a tervben vállalt funkciók külön-külön ellenőrzendők; nem hozható létre demó vagy párhuzamos admin-dizájn, nem zárható le teljes modul csak vizuális hasonlóság alapján. A Visual Editor nem érintett.

**2026-12-12 — V3 tenant kezdőlap: feladatközpontú áttekintés (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A videó szerinti grafit kiemelőblokk, valódi menetrendből számolt következő adás és összesítés, valamint kompakt adáslista; webhelyadat és adás létrehozás/szerkesztés natív párbeszédablakban. A menetrendi „élőnek jelölt” állapot kézi rekordállapot, nem Twitch heartbeat. A megjelenés továbbfejlesztéséhez a Nightbot és StreamElements dokumentált külön hozzáadási mintáját (https://docs.nightbot.tv/control-panel/timers ; https://docs.streamelements.com/chatbot/getting-started), valamint a YouTube Studio áttekintés/részlet munkafolyamatát (https://support.google.com/youtube/answer/7548152) használtuk használhatósági referenciaként, nem második dizájnként. Tenant, role, same-origin API és meglévő mentési logika változatlan. Az új regressziók a megnyitást, megszakítást, érvényes mentést, összesítést és viewer-korlátot célozzák. Futási és éles elfogadás még nincs igazolva; a teljes 50 nézet OPEN. A Visual Editor érintetlen.

**2026-12-12 — V3 Twitch Management: létrehozási párbeszédablakok (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A meglévő tenant Twitch műsorrend, szavazás, tipp és tiltott kifejezés létrehozása lista mellett + Új műveletből nyíló középre zárt natív ablak. A mezők és a meglévő Twitch consent, account-fence, friss snapshot és műveleti payload változatlan. Mégse/Escape helyi mezőket elvet; az érvénytelen bemenet helyben jelezhető. A valódi módosítás előtti ellenőrzés és fiókváltás a régi nézetet továbbra is kiüríti. A két tenant böngészőteszt útvonalát az ablaknyitáshoz igazítottuk; éles elfogadás nem igazolt. A V3 videó az egyetlen vizuális alap, a Visual Editor változatlan.

**2026-12-12 — V3 YouTube Management: listaalapú létrehozási és arculati műveletek (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** Az arculati adatok szerkesztése, új lejátszási lista, kezdőlapi szekció létrehozása/szerkesztése, ütemezett adás és OBS-bemenet létrehozása a közös Admin natív párbeszédablakát használja. Az űrlap csak megnyitáskor készül el, megszakításkor eltűnik, hibánál helyben marad, és a régi megerősített, channel/ETag-fenced API-művelet változatlan. Az eredeti mezők és jogosultsági korlátok megmaradnak. Izolált Chromium 320 px helper-próba PASS: fókusz, Escape, Mégse, visszaállítás, olvasási jogosultság és busy gate; a helper SHA-256 `5feac8ada62267da13c66b5570934786af48494bff18c526d894848ca9b7dd1e`. A teljes alkalmazás két tenantos böngészőtesztje `tests/browser/youtube-studio-v3-dialogs.test.mjs`, a meglévő Admin regressziós CI lépésben; futása és éles elfogadása még nem igazolt. A V3 videó marad az egyetlen vizuális alap, az INT-013 és a teljes 50 nézet OPEN; a Visual Editor és az aktív 77.44.7.D kurzor változatlan.

**2026-12-12 — V3 YouTube videókezelés és médiahasználati navigáció (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** Az előző YouTube V3 kétfelhasználós Chromium teszt a 433b9aae CI 49006594236 futásában PASS (Admin navigation and mobile browser regressions); ugyanott a média Worker teszt a korábbi verzió hivatkozására várva FAIL. A média használati helyek ablakában a konkrét saját oldal Editor-linkjét a közös shell általános menüduplikáció-szűrése többé nem távolítja el. Kizárólag az adott párbeszédablak pontos, azonos originű /admin/editor?pageId=... hivatkozása a kivétel; jogosultsági határ a szerveren változatlan. A real Worker regresszió külön ellenőrzi a hivatkozás célját és a többi generikus link elutasítását. A YouTube videólistán az aktuálisan lekért oldal címkeresője és láthatósági szűrője működik helyi olvasással, a találatszám jelzi az oldalkorlátot; videóadat, bélyegkép és közzétételi beállítás szerkesztése közös V3 párbeszédablakban, olvasási jogosultságnál a mezők továbbra is láthatók letiltva. A meglévő két tenantos teszt bővült szűréssel, megszakítással, megerősített módosítással és azonos logikai videó-ID elkülönítésével. Új tesztfutás és production deployment még nem igazolt. Az aktív kurzor, Visual Editor és teljes V3 elfogadás változatlan.

**2026-12-12 — V3 videószűrő regressziós javítás (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A 149ac958 commit 49007760758 Editor Core futásában a YouTube két tenantos böngészőteszt a Láthatóság szűrő pontos hozzáférhető címkéjénél időtúllépést jelzett. A szűrő egyértelmű explicit label-for/id kapcsolatot és aria-label nevet kapott, a JS cache-verzió frissült; az eredeti pontos getByLabel regresszió változatlan. A média real Worker teszt a korábbi hiba miatt ebben a futásban SKIPPED, nem PASS. Az új futás és éles elfogadás még nincs igazolva. A teljes V3 OPEN: minden 50 referencianézet és 7 feladatfolyam külön vizuális, funkcionális, mobil/billentyűzet, valós adatos és jogosultsági ellenőrzést igényel. A meglévő terv szerinti hiányzó modulok funkcióját is be kell fejezni; puszta navigáció vagy dialógus nem lezárás.

**2026-12-12 — V3 Brand Kit stílusmunkaterület és kiadási megerősítés (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** Az egyetlen V3 keretben a meglévő közös stílusmezők öt kategória választóval, egyidejű, helyi előnézettel, külön natív kiadási és visszaállítási hatókör-megerősítéssel használhatók. A rövid kategória-váltás nem ír szerverre; mentés alatt mezők, ismételt mentés, visszaállítás és bezárás zárolt, hogy ne vesszen el közben végzett módosítás. A helyi nem mentett stílus kizárólag igazolt actor+site kulcson állítható vissza, legacy site-only kulcsot nem olvasunk; a módosítás előtt ellenőrizzük a munkamenet személyét, a szerver meglévő role/revision/tenant kapuja változatlan. A visszaállítás csak piszkozat. A meglévő Brand Kit Chromium-próbát bővítettük kategóriaváltással, függő mentéssel, megszakítással, publikálás/visszaállítás elkülönítésével, azonos site-on fiókváltással és mobilnézettel, a meglévő Admin regressziós CI lépésben. Futási és éles elfogadás még nincs igazolva. Az Editor token-szerződés, forrás és publikus renderer változatlan; a V3 videó általános elrendezési mintáját a meglévő arculati funkcióhoz alkalmaztuk, nem állítunk külön teljes videóképernyő-paritást.

**2026-12-12 — V3 Médiatár rendezési munkafolyamat (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A meglévő mappa/címke/gyűjtemény kezelőben valódi rekordszámokkal külön kategória-szűrés, kompakt sorműveletek és közös natív átnevezési/törlési párbeszédablak. A törlés előtt látható a tagság/gyökérbe mozgatás és az R2-fájl megőrzése; Mégse/Escape nem ír, folyamatban lévő kérés alatt nincs ismételt beküldés, hiba helyben, igazolt írás után sikertelen frissítés külön jelzett. API és tenant határok változatlanok, új migráció nincs. A meglévő média-organization és workspace Chromium tesztek az Admin regressziós CI lépésbe kerültek, az előbbi új modal/szűrés/cancel/fókusz és valódi payload elvárásokat kapott. A f95803c Brand Kit CI 49009448229 futása két azonos sikerüzenet miatt strict locator hibával leállt; tesztben a fő státuszt célzottan ellenőrizzük és megvárjuk az ablak bezárását, nem lazítjuk a mentési assertiont. A mostani teszt és production még nem igazolt. A V3 videó egyetlen vizuális alap, a Visual Editor és teljes acceptance nyitott/változatlan.

**2026-12-12 — V3 Oldalak életciklus és kiadási áttekintés (SOURCE CANDIDATE / OPEN / NOT CERTIFIED).** A tényleges oldallistából számolt aktív/éles/eltérő piszkozat/piszkozat/archív állapotkártyák szűrnek, nem publikálnak. A meglévő mentett előnézet és éles megtekintés mellett konkrét oldalhoz tartozó Editor-belépés és külön párbeszédablakos cím/slug/leírás módosítás, másolás, szülőválasztás, archiválás és piszkozat-visszaállítás hívja a már létező /api/admin/pages életciklus-végpontot. Minden írás a betöltött owner, revision, page/list lifecycle tokenhez kötött, az actor újraellenőrzött; hiányzó fence adatoknál az olvasási lista megmarad, írás nem jelenik meg. A szerver meglévő hierarchia/menü, revision és tenant ellenőrzése változatlan. Az archiválás eltávolítja az élő elérhetőséget; másolat és visszaállítás nem publikál. Mégse/Escape írás nélkül, távoli művelet közbeni zárolás, 409-nél újratöltés szükséges. A böngészőteszt szimulált két actor, életciklus payloadok és 320 px layout ellenőrzésére bővült; a meglévő katalógus CI-be került. Az előző média commit 3 CI hibájának közös oka a régi cache-key assertion: az új belépési és organization verziót pontosan ellenőrizzük, a retention/recovery kulcsok változatlanok. Új CI és éles kiadás még nem igazolt. A külön menü/lábléc, kiadási központ, sablonkönyvtár és minden egyéb videónézet teljes elfogadása továbbra OPEN, Visual Editor változatlan.

**Kivétel és elfogadás:** nagy feltöltő, összetett import, összefüggő több lépéses munka vagy élő vezérlés maradhat dedikált nézetben; kereső, szűrő, gyors kapcsoló és kis beágyazott szerkesztés nem kerül kényszerből modalba. Az el nem készült művelethez nincs látszatgomb. Minden Admin-modulnál rögzítendő, mely „Új” művelet működik, melyik indokolt kivétel, és melyik hiányzik még. A következő elfogadási pont a külön tenant kezelőfolyamok, összetett Chatbot-folyamatok és szolgáltatói műveletek ellenőrzése; nem vonható le teljes v3-paritás a részkiadásból. Visual Editor, annak fájljai és a publikus webhely nem része a módosításnak.

### 49.UX.5 — Oldal- és almenü-specifikus felületminták

**Feladatút elsőbbsége (2026-12-10):** a [kanonikus MASTER funkciónkénti benchmarkja és útvonal-szerződése](../SANCI9517-CREATOR-PLATFORM-PLAN.md#admin-dizájn-a-jóváhagyott-v3-kiindulási-alap) irányadó. Saját, címezhető kezelőhely minden valódi feladatnak; nincs a modulokat összeöntő hosszú oldal. Az admin-nézetek személy/munkaterület szerint testreszabhatók, a publikus oldalak megjelenése külön Brand Kit és oldalszintű beállítás kérdése. Az Editor megjelenése és funkciószerződése nem változik.

**2026-12-10 — Ellenőrzött benchmark és a jelenlegi kódhoz viszonyított javítási prioritások.** A 49.UX.2 19 referenciájának iránya változatlan; az alábbi pontosítás nyilvános hivatalos termékdokumentációk és a jelenlegi admin forrás ellenőrzésén alapul, nem hitelesített versenytársi UI-teszt. A `public/admin-home.html` 24 munkaterületet bemutató katalógust és saját inline stílust tartalmaz; a `public/admin-tenant-home.html` külön szerkezetet és stílust használ; a `public/admin-chatbot.html` egy oldalon parancsot, moderációt, szimulátort, eseményeket, OBS-t, riasztásokat, hűségpontokat és jutalmakat sorol; a `public/admin-integrations.html` kapcsolatok mellett publikus számlálókat is tartalmaz. Ezek forrásauditból azonosított javítási célok, nem bizonyított élő UX-hibák. A megvalósítás során az eltérő legacy Home-ot és a regisztrációs `/creator/{slug}` dashboardot közös, tenant-ellenőrzött V3 Home-adapterre kell cserélni a 48.A szerint; a katalógust napi feladatokra és célzott modulokra bontani; a bot hosszú munkalapját funkcionális almenükre szétválasztani; a publikus számlálók kezelését jogosult Weboldal/Analitika tulajdonoshoz irányítani, meglévő route/API/feature megtartásával. Operátori beállítások csak operator scope-ban. Minden áthelyezéshez kompatibilis deep link és regresszió.

**2026-12-10 — Tulajdonosi pontosítás: csempés munkaközpont, rövid oldalak és eltérő feladatelrendezés.** A design nyelve egységes (grafit/szürke/visszafogott piros, közös Admin-menü és shell), de a funkciótartalom és a layout nem egyforma. A Főoldal első képernyőjén egy valódi, rangsorolt teendő és legfeljebb három folytatási sor jelenik meg; ha nincs teendő, csak valós gyorslinkek látszanak. A személyre szabható 3–6 elem másodlagos, nem kötelező kártyarács. A teljes képességtérkép kereshető, nem a napi munkafolyamat része. A hosszú, vegyes témájú oldalak funkcionális fülekre/alcsoportokra vagy saját útvonalakra bomlanak; táblák oldalszámozott/szűrhető listát, a ritka beállítások összecsukható szakaszt kapnak. A fülek nem rejthetnek el funkciót vagy jogosultság nélküli célt. Finom, rövid állapot- és fókuszanimáció engedélyezett, `prefers-reduced-motion` mellett kikapcsol; dekoratív mozgás és mobil alsó navigáció nincs. A desktop/tablet/mobil elrendezés a feladat természetéhez igazodik; a 320–1920 px, 200% zoom, helyi nézetváltás és hosszú tartalom tesztelendő.


**2026-12-11 — Tulajdonosi pontosítás: modulonként saját funkció, nincs oldalszintű kereszt-navigáció.** Minden Admin-oldal kizárólag a saját domainjének vezérlőit és feladatait tartalmazza; más modulra az egyetlen átjáró a közös, szerepkör szerint szűrt Admin-menü és annak globális keresője. A moduloldali „Kapcsolódó nézetek”, másik modulra ugró CTA-k és másik modul kezelővezérlőinek beágyazása nem használható, mert duplikálja és összekeveri a tulajdonosi határokat. Az aktív modulon belüli fülek/horgonyok, ugyanazon modul rekordrészletei, erőforrás-választók és a publikus webhelyre mutató ellenőrzőlinkek megmaradhatnak. A Főoldal saját feladata a tenant állapotának rövid, olvasási összesítése; nem tartalmaz más modulok írási/aktiválási vezérlőit vagy teljes képességkatalógust. E pontosítás a 49.UX.3/5/8 és a „releváns gyorsművelet” értelmezésében elsőbbséget élvez, a 22 domain/396 feature-ID, a jogosultságok, a teljes funkcióparitás, a Visual Editor és a publikus webhely tulajdonosi határa változatlan.

| Munkaterület | Ellenőrzött referencia és kötelező, feladatközpontú megoldás |
|---|---|
| Home és navigáció | Shopify keresés és billentyűparancs, Wix dashboard: mindig látható Home és aktuális workspace, kereshető funkciók, tényleges teendők, nem marketingkatalógus. |
| Weboldal/CMS/Brand/Média | Wix és Webflow gyűjteménylista/szűrés: oldalfa, szűrhető rekordlista, média galéria és használati helyek, szerkesztéshez egyértelmű CTA; a meglévő Visual Editor érintetlen. |
| Twitch/Kick/OBS/élő | Twitch Stream Manager gyorsművelet és rugalmas panelek, Kick adásonkénti analitika: élő vezérlőpult, látható célcsatorna, állapot és adatfrissesség; mobilon a kritikus műveletek kapnak elsőbbséget. |
| Chatbot | StreamElements és Nightbot: parancsok, időzítők, moderáció, presetek, naplók külön munkaterület; indulási varázsló és önálló tesztmód, válasz előnézet, egyszerű szerkesztés után opcionális haladó mezők. Hűség/jutalom/sorsolás közösségi owner link. |
| Tartalom és YouTube/TikTok | YouTube Studio elkülönített Content/Analytics/Customization, Buffer lista/naptár/board: platformonkénti tartalomlista, soron belüli művelet, szerkesztési részlet és előnézet, publikációs állapot, arculatkezelés külön feladatként, közös adatgazdával. |
| Analitika | Metricool dátumszűrő és táblázat/grafikon váltás, Kick stream-részletek: releváns adatok, nem üres/nullával kitöltött panelek, összehasonlítás, frissesség, definíció és drilldown. |
| Üzlet és közösség | Shopify mentett szűrők, kötegelt rendeléskezelés, valamint a korábbi Patreon/Fourthwall/Discord benchmark: termékgaléria, tag- és rendeléstábla, részletes eseményvonal, szponzorfolyamat, pontos célú műveletek. |
| Automatizálás/AI | n8n futáselőzmények és újrafuttatás: vizuális workflow és külön execution nézet, lépésenkénti hiba, redaktált input/output, explicit és biztonságos retry. |
| Integrációk és Beállítások | Kapcsolat, engedély és diagnosztika külön a tényleges platformkezeléstől; kontextusos beállítási alcsoportok, jogosultság/hatás és mentési állapot. Globális kereső, súgó, csapat, piactér és operator a saját feladatukhoz optimalizálva. |

Újraellenőrzött hivatalos források (2026-12-10): https://help.shopify.com/en/manual/shopify-admin/admin-search ; https://help.shopify.com/en/manual/fulfillment/managing-orders/viewing-orders/searching-orders ; https://dev.wix.com/docs/overview/site-features-tools/wix-dashboard ; https://help.webflow.com/hc/en-us/articles/33961289539347-Collection-items-overview ; https://help.twitch.tv/s/article/creator-dashboard ; https://help.kick.com/en/articles/15201110-understanding-your-streamer-analytics ; https://docs.streamelements.com/chatbot ; https://docs.streamelements.com/chatbot/getting-started ; https://docs.nightbot.tv/setup ; https://support.google.com/youtube/answer/7548152 ; https://support.buffer.com/en-us/articles/using-board-view-in-publish-xm45YDFTDM ; https://help.metricool.com/how-to-use-and-explore-the-analytics-tab-lmd52 ; https://docs.n8n.io/workflows/executions/all-executions/ ; UX-helyesség: https://www.nngroup.com/articles/ten-usability-heuristics/ és https://www.nngroup.com/articles/usability-101-introduction-to-usability/ . A benchmark nem igazolja a versenytársak teljes élő vagy előfizetéses funkciókészletét, felhasználói tesztjeit vagy API-paritást.

**Minden munkaterület kötelező használhatósági tervezése:** felhasználói cél → gyakori feladat → szükséges információ → elsődleges művelet → siker/hiba → visszatérés. A komponens és layout ebből következzen. A gyakori műveletek legyenek láthatóak, a ritka műveletek helyi menüben, a haladó mezők fokozatosan nyithatóak; ikon-only kritikus művelet és találgatást igénylő címke tilos. A felhasználó ne kényszerüljön a feladat elvégzéséhez szükségtelen oldalak közötti váltásra, újra adatbevitelre vagy vízszintes görgetésre. Legyen visszajelzés minden mentésről, műveletről és állapotról, pontos javítási út, kontextusmegőrzés és könnyű kilépés. Ne rejtsünk funkciót esztétikai célból. A mobil nézet önálló prioritásrenddel és érintési célokkal készüljön. A 49.UX.4 Home szerződése minden nézetben kötelező.

- **Home / 49.1**: a meglévő Főoldal útvonala és szerepe megmarad, de nem teljes funkciókatalógus: egy kiemelt teendő, legfeljebb három folytatási sor, rövid gyorslinkek. Opcionális metrika/grafikon csak valódi adatokból, a napi feladatok mögött jelenik meg. Üres új fióknál célhoz kötött onboarding; dashboard-kártyák reordering, elrejtés, visszaállítás. Minden kártya a kanonikus modulba visz.
- **Weboldal / 49.2**: oldalfa vagy kereshető táblázat slug/nyelv/draft/published/updated oszlopokkal; row actions, szűrők, bulk archive/restore amennyiben támogatott; navigáció kezelés fa + előnézet, CMS collection lista/részletek, sablonkatalógus privát/publikus scope és preview, SEO problémalista és domain/DNS/SSL állapot; űrlap inbox, form státusz, submission detail/export, privacy. Visual Editor csak eredeti belépési link; nem migráljuk ki a meglévő Editor-funkciókat és nem módosítjuk az Editor kódját.
- **Brand Kit / 49.3, Médiatár / 49.4**: brand logó/szín/font áttekintés előnézetekkel, külön publikus és admin téma; médiatár grid/list váltó, mappa/tag/keresés, feltöltési progress, részlet/használati helyek, archive/restore és kvóta, tenant asset picker változatlan szerződés. Meglévő assetek nem törlődnek.
- **Tartalom / 49.8**: platformfilter, thumbnail lista, részletpanelek és tömeges műveletek, klip/VOD/Shorts forrás és publikációs állapot; lista/naptár/kanban, draft/approval/scheduled/publishing/published/failed, per-target validáció és eredmény, platformonkénti cím/leírás/thumbnail/hashtag/visibility mező ahol támogatott; csatornamegjelenés és kommentek 49.7.B–C pontos API alapján, preview és kézi natív deep link ha nem támogatott. Kép/videófeltöltés és publikálás nem automatikusan indul megnyitáskor.
- **Élő / 49.5**: Stream Studio desktop választható/átrendezhető panelek (előnézet, chat, eseményfeed, metrikák, quick actions), adás előtti checklist, menetrend naptár/lista, platformválasztás és sync conflict; mobil élő állapot + kritikus gyorsgombok és chat. Natív Twitch/YouTube/Kick/TikTok saját subnav (áttekintés, adás, natív chat/moderáció, interakciók, schedule, channel/settings, események), csak provider-supported képességek. Tartalom- és analitika-domainekre deep link, nem új adatgazda. Raid/ban/ad/publish stb. külön célmegerősítés a szükséges szerződés szerint.
- **OBS / 49.6**: kapcsolat állapot, eszköz/jelenet/source listák, overlay és widget katalógus, konfiguráció/előnézet/tesztjelzés, URL-k kezelés és revoke; titkok nem jelennek meg listában. Az overlay művelet csak meglévő vagy saját OBS-domain szerződés alapján.
- **Chatbot / 49.7.A**: beüzemelési lépések (platform/csatorna → botidentitás → consent/role → kapcsolat → preset → dry-run → mentés → külön aktiválás), rövid health/teendő összefoglaló. Kereshető command list és timer list, enable/pause, alias/permission/cooldown/target, alap + haladó szerkesztő, változó-súgó, preset preview, import/export konfliktus, moderációs szabálylisták, döntési napló, flow/tesztchat, futási előzmény. Native moderation vs bot rule elkülönül, hűség/játék/jutalom deep link közösséghez; központi bot operator provisioning külön. Nem duplikáljuk a meglévő INT-011 runtime/adatgazdát.
- **Közösség / 49.9**: tagok keresése és szegmentálás, tagrészlet, kapcsolt identitások csak jogosult és igazolt esetben, queue/giveaway státusz és sorsolás napló, pont ledger és indokolt korrekció, reward katalógus/beváltási inbox, játék/idézet/moderáció, Discord guild/role/channel kezelés és kapcsolat deep link. E-mail és hozzájárulás esetén privacy/opt-out; tagsági pénzügy tulajdonosa 49.11. Élő sorsolás/nyertes és pontkorrekció auditált.
- **Üzlet / 49.10**: termék grid/list, kép, ár, inventory/variant, draft/published, szerkesztés és storefront preview; rendelési táblázat szűrés és timeline, fulfillment/refund csak engedélyezetten; digitális termék és letöltés/access. **49.11**: tagsági tier kártyák, taglista, státusz/entitlement, támogatás és bevételi állapot; **49.12**: sponsor CRM/kampány board, partnerprofil, deliverable, határidő, médiaajánlat és riport; nincs automatikus fizetős szolgáltatás.
- **Analitika / 49.13**: közös dátum- és platformfilter, előző időszak összehasonlítás, KPI definíció, frissesség és mértékegység; áttekintés → weboldal/stream/tartalom/közönség/bevétel → részlet/forrás; hozzáférhető chart + táblázat/export. Eltérő platformmetrikát nem összegezünk hamisan, hiányzó adat nem 0, pénznem és időzóna látszik.
- **Automatizáció / 49.14**: workflow lista, trigger/condition/action node nézet, előnézet, verzió/draft, dry-run input/output redaktálva, aktiválás külön, execution timeline/hibás lépés, retry csak idempotens és jogosult esetben. **AI / 49.15**: kontextusos asszisztens, javaslat/diff, forrás, költség/limit jelzés, explicit jóváhagyás íráshoz, audit és elutasítás; nincs csendes automatikus publikálás vagy jogosulatlan adatátadás. Nem nyúlunk a Visual Editorhoz.
- **Keresés / 49.16**: globális paletta és jogosult találatok csoportjai; **Értesítések / 49.17**: inbox szűrő, olvasott, prioritás, action deep link, értesítési beállítás; **Súgó / 49.18**: onboarding checklist, in-context útmutató, kereshető súgó, minták, hiba-javítási link, ne blokkolja a tapasztalt felhasználót.
- **Integrációk / 49.7**: szolgáltató-kártya logóval, magyarázat, connected accounts + channel picker, capability/scope csomag, ténylegesen megadott jog, részleges consent, expiry, refresh/re-auth/revoke és diagnosztika. Egyetlen connect flow, nincs stream/command/analytics CRUD ezen az oldalon, nincs secret/token a felületen. 49.7.C API-lefedettséghez per-operation támogatás/jog/korlát/hozzáférés, hivatalos deep link, világos disabled állapot.
- **Beállítások / 49.19**: bal settings subnav vagy mobil lista; account/profile, site/locale/appearance, security/session, export/delete/retention, audit, privacy, notification preferences; scope és hatás látható, veszélyes zóna külön. **49.22**: workspace switcher, members/invites/role matrix, saját site lista, per-tenant quota/eligibility; role revocation azonnali szerverellenőrzéssel. **49.20–21**: fejlesztői API/extension/marketplace csak saját fázis és permission szerint, app capability/permission preview, telepített elemek, log, revoke; nincs fake-ready vagy fizetős aktiválás. **Platform-operator**: külön szerepkör-gated shell, platform health/tenant lifecycle/credential management redaktálva, auditált, nem normál felhasználói menü és nem implicit private access.
- Minden fennmaradó meglévő admin route, modal, CRUD, edge case és legacy URL tételes route→domain→nézet→művelet→engedély→teszt leltárba kerül a megvalósítás előtt. Új részoldalak csak a meglévő domain tulajdonost használhatják, dashboard és más modulok csak gyorslinket/engedélyezett action entrypointot adnak. A teljes funkciólista továbbra is 49/54/396 contract; ez a UX specifikáció nem töröl egyetlen követelményt sem.

### 49.UX.6 — Moduláris személyre szabás

Első belépés: streamer, tartalomgyártó, vállalkozás/üzlet, weboldalkészítő vagy egyéni használat. A profil csak ajánlott menü- és dashboard-preset, nem szerepkör, nem előfizetés és nem automatikus jogosultság/OAuth. Streamer: Weboldal, Tartalom, Élő adás, Chatbot, Közösség, Analitika. Tartalomgyártó: Weboldal, Tartalom, Közösség, Analitika, Automatizálás. Vállalkozás: Weboldal, Tartalom, Üzlet, Analitika, Automatizálás. Weboldalkészítő: Weboldal, Tartalom, Analitika. Mindegyiknél Áttekintés, Integrációk, Beállítások; minden jogosult, kész modul később bekapcsolható, kedvencek, reorder, reset és modulkeresés. Preference user+workspace scope, közös workspace default opcionális jogosultsággal, tenant-váltáskor kontextus és cache ürítése; letiltott modul nem elérhetetlen adat, és UI preference nem authorization.

**Tapasztalati szint külön a creator-profillal:** Kezdő/Haladó/Profi a felület sűrűségét, útmutatását és a gyorselérés elrendezését állítja, a streamer/vállalkozás profil pedig ajánlott domain-csempéket ad. Egyik sem szerep, jogosultság, entitlement vagy szolgáltató-hozzáférés. A felhasználó kiválaszthatja a Home-on kiemelt, ténylegesen jogosult modulokat; a teljes, szerepkörszűrt menü mindegyik szinten megmarad. A választás account+site/workspace szerint szerveroldalon, D1-ben tárolandó verzióval és ütközésvédelemmel; böngésző localStorage nem elsődleges/kanonikus tárolás. A scope- és szerepkörváltás után a menü/csempe-hozzáférést újra ellenőrizni kell, másik fiók vagy tenant beállítása nem szivároghat át. A másik útvonalon alkalmazott sűrűségi mód nem változtathat meg funkciót, adatot vagy API-viselkedést.

### 49.UX.7 — Megvalósítási és elfogadási kapuk (a 49.UX.8 feloldási szabályaival együtt)

1. **UX leltár:** az összes meglévő admin route/HTML/JS/CSS és a 22 domain 396-feature keresztellenőrzése, régi route és művelet mapping, task journeys, kompetens benchmark gap-ek, desktop/mobil wireframe minden meglévő aloldalhoz és későbbi modulhoz. Minden route-hoz egyetlen jóváhagyandó célmegjelenés, nem párhuzamos alternatív dizájnok. A terv 49.UX.5 forrásauditját és UX prioritásait tényleges route-leltárral kell ellenőrizni. Még nem implementált funkciót OPEN-ként jelölni, nem látszatműködés. Felhasználói vélemények/hozzáférhető review-k és bejelentkezett vizuális audit külön ellenőrzési feladat, nem most igazolt.
2. **Közös shell:** egy permission-aware navigation registry, egyetlen admin-only design system és theme/component tokenforrás, dashboard csatlakoztatás, állandó Főoldal link minden Admin route-on, deep link/back-forward, mobil drawer, search. Reuse-first, licenc/security/bundle audit; új fizetős dependency nincs. Admin shell ne kerüljön az Editor entrypointra.
3. **Meglévő modulok teljes áttervezése:** integrációk, Twitch Management és Chatbot külön munkaterület; schedule, community, media, forms, design/brand, site settings, login/tenant home; majd a meglévő fázissorrend szerinti további modulok. Párhuzamos munka csak diszjunkt fájlokra; minden domain CRUD, permission, error és legacy URL működése bizonyítandó.
4. **Többfelhasználós UX:** az első és második tenant ugyanazon shell, account/workspace profil, role/permission, testreszabás; nincs hardcoded SANCI brand az idegen tenanton. Provider identity, colliding IDs, forged host, copied session, role revocation, OAuth state és cache/job isolation pozitív/negatív teszt. Meglévő legacy adatok megőrzése, fail-closed eligibility.
5. **Mérhető UX célok:** gyakori alapfeladat legfeljebb 3 navigációs döntés a Home-tól (nem az OAuth provider vagy kötelező consent lépéseit számolva); új felhasználó útmutatóval önálló kapcsolat, parancs/preset, oldal megnyitás, menetrend, média feltöltés; billentyűzet és touch; 320/390/768/1366/1920 CSS px valós böngésző teszt, nincs globális overflow, nincs elveszett fókusz, minden alapfunkció egyértelmű mentési státuszt ad. A színkontraszt WCAG 2.2 AA, 44px touch, reduced motion, üres/error/stale/failure/partial/permission állapotok tesztje; hosszú HU/EN/DE/UKR feliratok.
6. **Rövid, feladatspecifikus oldalak:** Főoldal csempékből nyitja a külön modulokat; nem teljes CRUD-ot egyetlen végtelen oldalon. A tervezett három élményszint külön is elfogadandó: ugyanazok a jogosult funkciók és menüelemek érhetők el, csak a kezdő útmutatás, kártyaszám és sűrűség változik. A kiválasztott csempekészlet csak gyorselérés. A szerződéses teszt igazolja a kezdőlap fókuszválasztását, szerveroldali fiók+site elkülönítést, stale mentési konfliktust, nincs localStorage-függőség, és role/site váltáskor nincs többlet-hozzáférés.
7. **Regresszió/kiadás:** admin route/API/CSRF/RBAC/tenant/browser, meglévő funkciók paritása, mentetlen adatok és race, provider capability, keresés/menü, responsive/a11y, Visual Editor izolációs diff és meglévő Editor regresszió, kanonikus terv/396 traceability/aktív kurzor. Az új admin nem írja át Editor CSS/JS/Page Model/route contractját. A publikus renderer nem módosul. Nincs új költség, fizetős upgrade, automatikus D1 migration, adatvesztés vagy provider permission aktiválás. A felület először jóváhagyható design/preview, majd a tulajdonos jóváhagyása és a meglévő release kapuk után kerül élesbe; a jelen döntés tervmódosításra szól, nem élő UI változtatásra.
8. **Definition of Done:** a látvány önmagában nem kész állapot. A meglévő és új célfelület összevetése azonos feladatokkal, referencia screenshotokkal, mért task success/time/hiba/felesleges lépések és mobil/desktop használhatóság alapján; a könnyű, gyors kezelés, funkcionalitás, hozzáférhetőség és adatbiztonság elsőbbséget élvez a vizuális konzisztenciával szemben. Kezdő és tapasztalt felhasználói walkthrough streamer és nem streamer profillal; a cél minden tesztelt elsődleges feladat sikeres, segítség nélküli teljesítése a szükséges beüzemelési súgóval, 0 kritikus használhatósági hiba, 0 funkcióvesztés, minden Admin route-on Home visszatérés. Mérések hiányában nem állítható bizonyított javulás. Teljes route/feature UX-mátrix minden meglévő és később engedélyezett modulhoz, valódi böngésző és két tenant teszt, kézi PC/Android elfogadás az Adminra, forrás/CI és release evidence; nincs aktív placeholder, duplikált menü, párhuzamos Admin-dizájn vagy jogosultság nélküli működés. Minden route-ról igazolt közvetlen Főoldal visszatérés, külön mentetlen módosítás és jogosultsági teszttel. Az Editor saját kézi acceptance időzítése érintetlen. Spec jóváhagyása nem funkcionális kész állapot. Dokumentáció-only módosítás nem igényel Worker deployt.



### 49.UX.8 — Ütközésfeloldás és modern, feladatközpontú Admin minőségkapu (2026-12-09)

**Elsőbbség és hatókör:** a 49.UX.1–9 az egyetlen normatív Admin-only vizuális/interaction/navigation specifikáció, a 46/54/56/57/72.4/76.03 és P2 értelmezésével együtt. A 49.1–49.22, 396 ID, API, backend, adat, RBAC, tenant, privacy, security, költség és fázis/aktív cursor szerződései változatlanul kötelezők és nem írhatók felül UI-döntéssel. A történeti 24 dashboardkártya, régi 12 feladatterület, 22 külön felső szintű menüpont vagy eltérő legacy tenant shell forrásleltár, nem új implementációs cél. A 22 domain továbbra is teljes értékű kötelező funkcionális határ, a 11 csoport csak felhasználói információs architektúra. A 77.2, 63.9–10, 72.4, P2/P5 és minden korábbi auditjegyzet ennek megfelelően értelmezendő. Ha új UX-igény ütközik egy korábbi funkciószerződéssel, az owner/route/permission megtartásával a 49.UX-ben pontosítandó; funkció nem törölhető hallgatólagosan. A Visual Editor és publikus webhely egyetlen fájlja, UI-témája, viselkedése vagy API-szerződése sem változhat az Admin-redesign következtében; külön jóváhagyott Editor/brand fejlesztések ettől függetlenek.

| Feloldott terület | Kötelező értelmezés |
|---|---|
| 3.2, P2, 46, 49, 72.4: menü | Egyetlen navigation registry és 11 megjelenítési csoport a 22 domainhez. Brand Kit/Média külön domain, Weboldal alatti külön munkaterület; Adásrend/OBS Élő adás alatt; Chatbot önálló főcsoport. 49.16–18 globális header/menü entrypoint, nem új főmenü. |
| 49.1, 54.1, 63.50.25–27: kezdőlap | A jelenlegi kezdőlap vizuális alapját, használható kártyáit és gyorslinkjeit megőrizzük; a hosszú képességbemutató katalógus kikerül a napi munkafelületről. Valós összesítés, max. 3–6 alapértelmezett elsődleges kártya (további widgetek személyre szabhatóak), nem teljes CRUD vagy marketingoldal. |
| 49.7.A–C, korábbi provider tabok | Integrációk csak kapcsolatok/scope/role/diagnosztika; natív provider stream, chat, szerepkör, interakció a platformkezelőben; csatorna-arculat/tartalom a Tartalom munkaterületen, natív platformoldalról pontos deep link. Analitika saját domain, provider oldalon összegzés + link. Saját bot-szabály a Chatbotban, közös loyalty/jutalom/sorsolás/Játéktér a Közösségben; natív Twitch reward/poll/prediction a provider ownernél. Tagság pénzügyi/entitlement CRUD az Üzlet 49.11-ben, Közösségben csak jogosult tagösszesítés és deep link. Egy action ID/owner és kanonikus szerkesztőhely, kontextusos shortcut ugyanazt a commandot használja. |
| 2.4, P5, 56, 57: témák | Egyetlen Admin design system; a témák csak tokenpreferenciák ugyanazon komponensek és navigáció felett, nem alternatív Admin-dizájnok. Admin-only design token és saját user/workspace megjelenési preferencia; külön public/Editor/overlay scope. Közös erőforrás-registry és explicit, kompatibilis theme/preset import megengedett, automatikus cross-surface propagation tiltott. A teljes korábbi testreszabási képesség megmarad a saját fázisában; a 49.UX első kiadás accent választója nem helyettesíti a tervezett teljes theme editort. |
| 56.7, 64.2, 49.UX.6: profil | Egy folytatható/átugorható onboarding állapot; alapcélok és választható altípusok közös preset registryből. Az ajánlás nem jogkör, előfizetés, aktiválás, provider consent vagy automatikus publikáció. Profilváltás és menü elrejtése adatvesztés nélkül; a modul tényleges pause/disable külön explicit domain action hatáselőnézettel. |
| P2, 52, 72.4: tervezett funkció | A terv teljes, az éles menu csak kész, jogosult és helyileg engedélyezett funkció. A kész, de csatlakozatlan/engedélyhiányos munkaterület értelmes setup state-tel vagy konkrét kapcsolati linkkel elérhető; unsupported/planned külön tájékoztatás a releváns capability katalógusban/súgóban, nem dead-end aktív menü. Jogosulatlan rekord/route keresőben sem jelenhet meg. |
| 49.UX.7 és release workflow | Admin preview és tulajdonosi jóváhagyás után runtime kiadás a meglévő kapukkal. A dokumentációs döntés nem automatikus deploy; nem halasztja a párhuzamos Editor vagy már jóváhagyott nem-redesign runtime fejlesztést. |

**Modern UX konkrét normák (az alapértelmezett nézet):**
- Feladatspecifikus kompozíció elsőbbsége: egyetlen vizuális terméknyelv nem jelent minden oldalra egyforma szerkezetet. Közös navigáció, Főoldal, állapotjelzések, szín-/tipográfiai alap és hozzáférhetőség; a munkaterület méretét, sűrűségét, paneljeit és műveleti sorrendjét a konkrét feladat határozza meg. Ha közös komponens erőltetése rontja a használhatóságot, feladatra szabott, újrahasználható megoldást kell tervezni. Nem lehet látszatra modern, de nehezen kezelhető.
- Feladatra optimalizált layout: oldalanként egy jól látható elsődleges művelet vagy egyértelmű elsődleges műveletcsoport; egyszerű név, rövid magyarázat, releváns adatok felül; táblázat ott, ahol összehasonlítunk, kártya ott, ahol vizuális választás kell, naptár időhöz, kanban életciklushoz, élő panelek közvetítéshez. Nincs mindenhová erőltetett kártyarács, egyforma hero, túlzott neon/animáció vagy felesleges modal. Haladó mezők fokozatosan nyithatók.
- Egységes komponensállapotok és helyi ergonomia: a lista szűrője, keresése, rendezése, oldalszáma, görgetési pozíciója és mentett nézete navigációkor megmarad ahol lehetséges; részletdrawer vagy teljes oldal a művelet méretéhez igazodva. Breadcrumb, egyértelmű aktív almenü, deep link és browser back/forward. A desktop menü és mobil drawer ugyanabból a registryből áll; +Új csak releváns és engedélyezett műveletet mutat. Nincs automatikus akció megnyitáskor.
- Gyorsaság: valós adatbetöltési állapot, korlátozott párhuzamos lekérés, listák lapozása/virtualizáció csak ha szükséges, cache csak scope-aware, stale jelöléssel; ne töltsük be az összes modul kódját/adatát a Home-on. Célmérés reprezentatív mobilon és desktopon: LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1 a 75. percentilis célértékeként, külön környezet/adatforrás/fixture dokumentálva; nem állítjuk elértnek mérés nélkül, külső API várakozása külön mérendő. Nincs fizetős monitoring előfeltétel.
- Formok: látható label, emberi nyelvű mezőszintű hiba és javítás, kötelező/opcionális jelölés, releváns default, progress, mentetlen módosítás védelme; mentés után állapot, hiba esetén bevitt adat megőrzése és biztonságos retry. Remote action külön megerősítés és tényleges eredmény, explicit uncertain state. Nem minden sikerhez popup.
- Mobil: 320 px-től a shell használható, kritikus műveletek 44 px érintési céllal, safe-area és billentyűzet mellett is elérhető elsődleges művelet; táblázatok prioritásos oszlopokkal vagy kártyává alakulnak, helyi vízszintes görgetés csak indokolt adatnézetben. Modals ne fedjék el a hibás mezőt/mentést; tablet és landscape külön vizsgálat. Desktop compact/comfortable, 200% zoom, hosszú fordítás, kontraszt, billentyűzet, fókusz, screen reader és reduced motion.
- Kezdő UX: üres fiók nem hiba; 1–3 releváns teendő, beüzemelési checklist, rövid magyar súgó, minta/preview egyértelmű demo jelöléssel, kihagyható és folytatható onboarding. Nincs kötelező Twitch-fiók vagy streamer profil egy vállalkozásnál. Haladó UX: shortcuts, bulk actions, saved filters, drag reordering hozzáférhető alternatívával, export és diagnosztika ahol a meglévő feature contract támogatja.
- **Elfogadási teszt (Főoldal, kötelező release gate):** az összes Admin route, almenü, rekordrészlet, hibaállapot és teljes képernyős nézet leltárából generált desktop/tablet/mobil Chromium útvonalmátrix ellenőrizze a közös design system használatát, a látható és hozzáférhető Főoldal linket, az egy művelettel elérhető helyes Home célt közvetlen URL-ről és navigáció után, összecsukott menüben és fókuszmódban is. Két tenant, szerepkör, workspace-váltás, lejárt session, operátor, mentetlen űrlap mentés/eldobás/mégse, billentyűzet és érintés. Új Admin route e teszt nélkül nem kész; nincs legacy shell vagy duplikált UI implementáció az aktív route-okon. Visual Editor meglévő kilépési út ellenőrzése külön, változatlan editor-dizájnnal.
- **Elfogadási teszt:** (A) 11 csoport egyetlen registryből, 22 domain mind elérési hellyel és egy action ownerrel, nincs párhuzamos szerkesztő vagy aktív placeholder; (B) 2 tenant, eltérő profil, role revoke, account switch, megőrzött preference, no unauthorized link/record; (C) célzott task walkthrough: új fiók → oldal megnyitás, médiafeltöltés, adásrend, integráció, chatbot preset, tartalom és rendelési nézet csak megvalósított/engedélyezett funkcióknál, ≤3 navigációs döntés a Home-tól a gyakori feladat elsődleges kezelőhelyéig, nem a teljes tranzakcióhoz; (D) 320/390/768/1366/1920 + 200% zoom, mobil landscape, a11y, hibajavítás, stale, permission és tényleges API eredmény; (E) design preview minden meglévő admin route-ra, legacy URL és meglévő funkcióparitás, Editor/public érintetlenség, repository CI, felhasználói PC/Android acceptance. A UX audit és a specifikáció OPEN / NOT CERTIFIED runtime szinten. A teljes 396-feature és 12-részes plan contract ellenőrzés szükséges; nincs új feature ID, külön roadmap vagy aktív kurzorváltás.



### 49.UX.9 — Jóváhagyott napi munkaélmény, biztonságos műveletek és felhasználói támogatás (2026-12-09)

**Tulajdonosi jóváhagyás: SPEC ONLY / OPEN / NOT CERTIFIED.** A 49.UX.1–8 folytatása, nem új menürendszer, domain vagy feature-ID-katalógus. Az alábbi követelmények a 49.1–49.22 meglévő tulajdonosaihoz tartoznak; a végrehajtási UX-leltárban a megfelelő meglévő 396 ID-hoz és annak route/API/teszt szerződéséhez rendelendők. Hiányzó backend-képességet nem lehet pusztán UI-val késznek minősíteni. Megvalósítás a meglévő fázis, jogosultság és költségkapuk szerint; nincs új előfizetés, automatikus külső adatküldés vagy jóváhagyatlan élesítés. A meglévő kezdőlap vizuális alapja megmarad, Visual Editor és publikus webhely teljesen kizárt.

| Kiegészítés | Tulajdonosi hely és kötelező működés |
|---|---|
| Intelligens napi munkaközpont | 49.1: profilhoz, engedélyezett modulhoz, aktuális site-hoz, tényleges feladathoz és adatfrissességhez igazított 1–3 prioritásos teendő, a 3–6 alapértelmezett főoldali kártya keretében. Készülő adás, lejáró kapcsolat, draft, sikertelen publikáció, rendelés, webhelyteendő csak releváns esetben. Magyarázat: miért jelenik meg, forrás/állapot és pontos deep link; jelzés elrejthető, későbbre tehető, frissíthető. Kezdés determinisztikus szabályokkal, nem kötelező AI vagy fizetős szolgáltatás. 49.15 AI csak saját fázisában és megfelelő jóváhagyással bővíthet. Nincs kitalált teendő, adat vagy automatikus művelet. |
| Élő adás mód | 49.5 Stream Studio meglévő munkanézetének opcionális fókuszprofilja. Stream preview, igazolt viewer/live állapot, jogosult chat és eseményfeed, bot health, OBS állapot, releváns gyorsművelet; csak elérhető adapter/képesség, frissesség és célcsatorna jelzése. Asztalon átrendezhető panelek, mobilon prioritásos státusz/chat/gyorsgombok. Egy kattintásos belépés/kilépés, mentetlen módosítás őrzése, adásindítás nem automatikus; többi adminfeladat háttérben, kritikus hiba és biztonsági jelzés nem rejthető el. A bot szerkesztése 49.7.A, kapcsolat 49.7, analitika 49.13; csak összesítés/deep link vagy közös jogosult action. |
| Beépített segítség | 49.18 és az érintett modul: emberi nyelvű, lokalizált mezőmagyarázat, például parancs cooldown, scope vagy publikációs állapot; rövid példa, ajánlott alapérték indoklása, konkrét javítási lépés és opcionális részletes súgó. Nem kell kötelezően tooltipet nyitni az alapvető információért; érintés/billentyűzet/screen reader, HU/EN/DE/UKR. Egy közös help registry, nem duplikált dokumentációs modulok. |
| Biztonságos tesztmód | A funkció saját domainje: chatbot szimuláció, overlay preview, automatizáció dry-run, publikálási előnézet, ahol az adott adapter/contract ezt biztosítja. Egyértelmű TESZT jelzés és szintetikus vagy jogosult redaktált mintaadat. Nincs éles chatküldés, rendelés, provider írás, webhook dispatch, consent, pénzmozgás vagy publikálás; nincs titok/idegen tenant adat. Ha szimuláció nem támogatott, ezt ki kell írni; tényleges provider próba csak külön explicit cél- és hatásjóváhagyással. Nem épül második runtime, nem módosul a Visual Editor preview. |
| Változások előnézete | 49.UX.4/8 és domain saját command: releváns módosítások összefoglalója/diff, érintett objektum/csatorna, előző/új érték, függőség, várható hatás, szükséges engedély és rollback-lehetőség. Kötegelt, távoli, aktiválási, publikálási és destruktív műveletnél kötelező a kockázathoz arányos előnézet/megerősítés; egyszerű helyi mentést nem terhelünk felesleges modallal. Verzió-/stale ütközésnél újraellenőrzés, nincs látszatsiker. Save ≠ Publish/Activate. |
| Beállítási állapotjelző | Modul saját setup checklistje, capability és dependency registryből: még nincs beállítva, hiányzó kapcsolat/scope, ellenőrzés alatt, kész, aktív, szünetel, részleges/hiba. Mi hiányzik, mi opcionális, melyik konkrét meglévő kezelőhelyen javítható. Százalék csak ismert feladatlista és világos nevező esetén, nem becsült működőképesség. Setup readiness ≠ runtime health ≠ acceptance. |
| Személyes munkanézetek | 49.19/49.22 user+workspace/site scope, 49.UX.6: menthető szűrők, sorrend, oszlopszélesség/láthatóság, dashboard- és Stream Studio-panelek, compact/comfortable, névvel ellátott profilok, visszaállítás és váltás. Meglévő preset registry és verziózott preferencia; egyéni módosítás nem változtatja más felhasználó vagy publikus site/Editor megjelenését. Scope-váltáskor régi state ürítése; aktuális permission újraellenőrzése. |
| Felületmélység-profilok | 49.19/49.22 személyes, tenantonként elkülönített `Kezdő / Haladó / Pro` megjelenítési profilok: a Kezdő irányított szöveget és alapértelmezett lépéseket, a Haladó részletesebb állapotot és opcionális mezőket, a Pro kompakt sűrűséget, billentyűparancsokat és meglévő bulk műveleteket mutathat. Mindhárom profil ugyanazt a kanonikus route/API/domain command készletet használja; nem feature entitlement, nem szerepkör, és nem rejthet el elérhető funkciót vagy biztonsági jelzést. A hiányzó előfeltételű vagy jogosultság nélküli művelet minden profilban azonos, valós állapotot és javítási útvonalat mutat. Váltás visszaállítható és csak a user+workspace/site scope-ot módosítja. |
| Választható funkciókészlet / fókuszprofil | 49.1/49.19: a felhasználó gyorselérési csomagot választhat (például Weboldal, Élő adás, Tartalom, Közösség vagy Üzlet), több csomag kombinálható. Ez csak a saját Home-csempéket, kedvenceket és munkanézeti fókuszt állítja; nem licenc, entitlement, role, hozzáférési szabály vagy adatgazda. A teljes jogosult modulnavigáció kereshető katalógusban mindig elérhető marad; jogosultság nélküli vagy még ki nem adott funkció nem választható aktívként, helyette valós állapot és útmutatás látszik. User+tenant/site scope, szerveroldali verziózott preferencia, visszaállítás, fiók/site-váltási izoláció és mobil/billentyűzetes kiválasztás kötelező. |
| Folytatás ott, ahol abbahagytad | 49.1/49.16/49.19: utolsó jogosult munkaterület és explicit mentett munkaállapot hivatkozása, rövid recent lista; helyreállított szűrő/nézet és szerveroldali draft referenciák. Visszavont szerep, törölt rekord, másik site vagy expirált session esetén biztonságos fallback; nem mentünk tokeneket, jelszót, nyers privát formértéket vagy más tenant draftot kliens storage-ba. Nem indít újra pending külső műveletet, nem auto-publish; a Visual Editor saját draft/recovery szerződése érintetlen. |
| Modulok állapotközpontja | 49.1 összesítő és 49.17 értesítési központ, 49.7/49.19 jogosult diagnosztikai deep linkek; egységes, de domain-owned health/failure események, severity, scope, timestamp, last success, stale és suggested recovery, deduplikált jelzések. Nem új főmenü vagy második monitor/adatforrás; tenant felület csak saját modulállapotot lát, operator diagnosztika külön. Retry csak a kanonikus idempotens actionnel. |
| Felhasználói visszajelzés | 49.18 súgó/támogatás alatt hibajelentés és ötlet, opcionális kontextus, előnézet és explicit beküldés, státusz ha ténylegesen biztosított. Alapértelmezésben nincs képernyőkép, chatlog, token, személyes vagy idegen site adat; a felhasználó választja a mellékletet, redakció, méretkorlát, retention, spamvédelem és jogosultság. Nincs automatikus publikus GitHub issue vagy külső szolgáltatásba küldés. Meglévő support csatorna újrahasználata; ha nincs kész backend, nem aktív látszatfunkció. |
| Újdonságok központja | 49.18 és opcionális 49.17 értesítés: verziózott, lokalizált, ténylegesen kiadott és az adott tenant számára elérhető funkciók, rövid leírás, súgó és deep link; olvasott/elrejtett állapot user scope-ban. Tervezett funkció külön jelölhető a súgóban, nem állítható elérhetőnek. Nem új főmenü, nincs kényszerített marketing-popup. |
| Zavartalan munkamód | 49.UX shell és 49.17: kézzel kapcsolható fókusznézet és opcionális csendes időszak, nem kritikus jelzések elhalasztása, felesleges panelek összecsukása. Látható állapot és könnyű kilépés. Biztonsági, adatvesztési, sürgős rendszer- és tranzakcióhibák továbbra is láthatók; értesítések nem törlődnek, jogosultság és háttérfolyamat nem változik. Nem kényszerített automatikus mód. |

**Feladatspecifikus nézetek – a 49.UX.5/8 kötelező pontosítása:** táblázat és opcionális részletpanel a parancsokhoz/időzítőkhöz, tagokhoz, rendelésekhez és naplókhoz; naptár + lista az adásrendhez és publikációhoz, időzóna és ütközésjelzés; galéria + lista a médiához, sablonhoz és termékhez, keresés és előnézet; kanban opcionális a kampány/tartalom munkafolyamathoz, státuszváltás ugyanazt a validált domain commandot használja, billentyűzetes és mobil alternatívával; élő, átrendezhető panelek a Stream Studiohoz; analitika grafikon és hozzáférhető táblázatos alternatíva; beállítások logikus helyi fülek. A nézetválasztás nem hoz létre új adattárolást vagy új szerkesztőt. Közös admin shell, komponensek és tokenek, külön feladatspecifikus layout. Nincs kötelező kanban/galéria mindenhol, nincs újabb top-level menüpont.

**Kötelező öt kérdés minden új vagy átalakított adminfunkció release acceptance során (a 49.UX.7–8 mellett):**
A végrehajtás előtt az érintett route-hoz egyetlen célképernyőt és feladatfolyamot kell kijelölni. A design review-ban az NN/g komplex alkalmazásokra vonatkozó használhatósági ellenőrzése is kötelező (https://www.nngroup.com/articles/usability-heuristics-complex-applications/): valós állapot láthatósága, érthető szavak, kontroll/kilépés, következetes műveletek, hibamegelőzés, felismerés az emlékezés helyett, kezdő/haladó hatékonyság, lényegre fókuszáló felület, helyreállítás és kereshető súgó. A Shopify mentett szűrői (https://help.shopify.com/en/manual/shopify-admin/productivity-tools/searching-filtering-views), a Twitch Stream Manager, YouTube Studio, StreamElements, Nightbot és Buffer dokumentált mintái a 49.UX.2/5-ben maradnak; egyik sem külön arculati alternatíva. Az észlelt problémákat súlyosság szerint dokumentálni és megoldani kell: blokkoló/adatvesztés/jogosultság P0, gyakori feladat akadálya P1, kisebb ergonómia P2; P0/P1 nyitott hibával nem fogadható el az érintett új dizájn. A régi és új felületet azonos feladat és eszköz alapján hasonlítjuk össze, nem pusztán screenshot szépsége alapján.
1. **Érthető?** Új felhasználó rövid kontextussúgóval azonosítja a célt, az elsődleges műveletet és az eredményt; nincs rejtett zsargon.
2. **Mobilon használható?** Valós 320/390 px és tablet/desktop teszt, 44 px kritikus touch target, billentyűzet, fókusz és 200% zoom; nincs elveszett mező vagy elérhetetlen mentés.
3. **Hatékony?** Gyakori feladat elsődleges kezelőhelye legfeljebb 3 navigációs döntésre a Home-tól, releváns gyorsművelet, felesleges modal/lépés nincs; a kötelező consent és biztonsági ellenőrzés megmarad.
4. **Helyreállítható?** Betöltési/üres/stale/partial/permission/error állapot; hiba esetén emberi nyelvű ok, megőrzött bevitel és pontos javítási út, safe retry vagy egyértelmű uncertain state. Tesztmód nem érinti az éles rendszert.
5. **Biztonságos több felhasználónál?** Két külön tenant, azonos logikai ID, szerepvisszavonás, site-váltás, cache/preferences/notification/recent/feedback izoláció; szerveroldali RBAC és capability minden írásnál, no secret, no cross-site leakage.

**Bizonyíték és függőségek:** a konkrét route és meglévő feature-ID mapping, screenshot/preview, pozitív/negatív browser és domain teszt, tényleges read/write hatás, több-tenant acceptance, mobil/PC felhasználói elfogadás és költségvizsgálat dokumentálása kötelező. Nincs automatikus prioritás- vagy funkciólezárás pusztán a terv szövege alapján; minden kiegészítés OPEN / NOT CERTIFIED. Az előző 49.UX.8 ütközésfeloldás, 11 menücsoport/22 domain, 396 stabil feature-ID, a 77.44 kurzor, Visual Editor/publikus scope, előzetes Admin preview és tulajdonosi runtime jóváhagyás változatlan.


**2026-12-10 — Közös Admin komponensréteg és felső mobilnavigáció (PARTIAL / OPEN / NOT CERTIFIED).** Az Admin-only `public/admin-design-system.css` konzisztens űrlap-, gomb-, tab-, táblázat-, állapot- és integrációs/Chatbot komponenseket ad a grafit/szürke/piros rendszerhez; az Admin shell mobil drawerje most a desktop breakpoint átlépésekor is bezáródik. A mobilmenü és Főoldal a felső shellben marad, rögzített alsó navigáció nincs. A Visual Editor route korai kilépése és az Editor saját megjelenése érintetlen. Runtime commitok: `ba6bce6bdeb454574b27839c2f3788fbfa1aa1d7`, majd `9ad9f47ba5b097af5de064c3a0568010369eec13`; hosted Worker source smoke a második commiton PASS, health HTTP 200 és `admin-shell.js` exact SHA-256 egyezés (`c1e54886e33e80d0295c5f15d72c59e5b14f23353fcd28883d274d2b88466285`). Cloudflare legutóbbi deployment `8b2307d4-068a-40e8-91d1-59880e6e0fb5`, verzió `dcbd71df-cb2e-4cb4-bb06-c2620515b6a3`, forgalom 100%. A CSS a deployment része, de exact-SHA byte-smoke-ja nem futott le: a CSS-t bevezető korábbi smoke a következő runtime commit miatt concurrency-cancelled lett; a második futás csak az általa módosított JS-t ellenőrizte. `npm run test:admin-home`, a két Admin shell/Home contract, `npm run typecheck`, `plan_contract.py`, canonical-plan és aktívpont-ellenőrzés PASS; a hosted Admin mobil/desktop navigációs browser step is PASS. A teljes Editor Core workflow még a külön Editor layout tesztnél fut; a F0 baseline külön, ettől független WEB-013 kontraktustesztje a négy YouTube feature flag hiánya miatt FAIL, ezért teljes CI PASS nincs állítva. Wrangler 4.130.0 dry-run: 532 asset, exit 0. Production D1 preflight csak SELECT, 640 sort olvasott, 0 írás; migráció és R2-művelet nincs, új költség 0 Ft. Admin 49.UX.1–9 továbbra OPEN; a teljes route/tenant, kontraszt, vizuális és kézi használhatósági elfogadás még hátra van. Részletek: [Admin redesign evidence](../evidence/admin-design-system-2026-12-10.json).

**2026-12-10 — Admin Média munkaterület-nézetek és személyes felületmélység (PARTIAL / OPEN / NOT CERTIFIED).** A 49.UX.5/9 feladatspecifikus mintája szerint a korábban egy hosszú oldalon egymás alatt lévő Médiatár / Feltöltés / Adatmegőrzés / Tárolóellenőrzés négy külön, billentyűzettel és böngésző-előzményekkel kezelhető munkafülre került. Az Admin grafit/szürke/visszafogott piros tokenek és meglévő média API/tenant jogosultsági határ maradt; a műveletek és adatok nem változtak, helyi tárolás nincs. 320/390/768/1366/1920 px, reduced-motion, billentyűzetes váltás és back/forward browser ellenőrzés a `tests/browser/admin-media-workspace.test.js` tesztben. Ezzel együtt a terv a Kezdő/Haladó/Pro felületmélység-profilokat user+workspace/site-szintű megjelenítési preferenciaként és a fókuszkészleteket gyorselérésként rögzíti; egyik sem jogosultság vagy feature entitlement. A kódbeli fülek a független alapfunkciót bizonyítják, a három komplexitási profil megvalósítása külön későbbi route/workspace-munka. A runtime commit `1753c69b58306cd4043feb8cad9a2391ae0c9ba8` elérte a production Worker-t; Cloudflare deployment `67e6ccfa-19fb-436f-8434-ac750ce3ab6e`, version `8ef40885-02a4-417a-9c86-8fa5333a602b`, 100% traffic. Az exact health HTTP 200; az új `admin-media-workspace.js` live SHA-256 `911eabc975f6fd316cf33c45077ba46b6c68491cc639f5f14bbcd53d14cea6cf` egyezik a commit assettel. A Hosted source smoke és canonical/active-point audit PASS; Editor Core a külön Admin Home desktop-breakpoint browser assertnél, F0 a WEB-013 activation-contract tesztnél FAIL, ezért teljes CI PASS nincs állítva. Az Admin Home nav breakpoint-fix a következő runtime commitban készül, saját új CI/kiadási bizonyítékkal. A teljes Admin redesign és média route Elfogadás továbbra OPEN. Részletek: [Admin media workspace evidence](../evidence/admin-media-workspace-2026-12-10.json).

**2026-12-10 — Admin Home mobil/tablet/desktop navigációs race fix (PARTIAL / OPEN / NOT CERTIFIED).** Az exact-SHA Editor Core CI a viewport 900 px fölé váltásakor azt jelezte, hogy az Admin Home sidebarja `inert` maradt. A közös navigációszinkron most a `matchMedia('(max-width: 900px)')` change eseményére és resize-re is reagál; desktopon visszaadja a navigációt, mobilon a zárt panel inert, a nyitott drawer modal/fókuszcsapdás marad. Nincs alsó mobil menü. Valós Chromium navigációs regresszió 2/2 PASS. A módosítás kizárólag Admin Home és teszt; a Visual Editor és a publikus webhely változatlan. A `20f28ffa191c4cea879957c44ccdb58ca3562735` runtime commit a GitHub `v2/foundation` ágon és élesben van: Cloudflare deployment `094be904-b3ea-44ef-8bf8-52f498582d39`, Worker-verzió `4b9de5a0-f67e-40b8-be2d-4fe390ea4993` (4681), forgalom 100%; exact-SHA production source smoke és health HTTP 200 PASS. Az admin HTML backing asset szándékosan védett: közvetlen útja HTTP 410, így nyers byte-hash nem kérhető le publikus úton; a route és navigációs regresszió automatizáltan ellenőrzött. Az exact-SHA Editor Core későbbi `web013-admin-link-report` böngészőtesztje egy összecsukott disclosure gyermekét próbálta megnyitás nélkül kattintani; a teszt a disclosure megnyitásával javítva, fókuszált Chromium 1/1 PASS, ez a test-only [skip ci] követőcommit része, nem runtime változás. A F0 baseline külön WEB-013 migrációs allowlist assertje négy YouTube readiness flaget hiányol; ez ettől független CI-fail. Twitch Integration még futott az evidence frissítésekor. Teljes CI PASS nincs állítva. Részletes bizonyíték: [Admin Home navigáció evidence](../evidence/admin-home-navigation-2026-12-10.json). A teljes Admin redesign és a két tenanttal végzett, összes route-ra kiterjedő elfogadás továbbra OPEN.

**2026-12-10 — Admin feladatnézetek és személyes felületmélység a teljes routed Adminban (PARTIAL / OPEN / NOT CERTIFIED).** A jelenlegi kód és a 49.UX.2/5/8 minták áttekintése alapján a napi feladatokhoz már külön kompozíciók vannak: Főoldal gyorselérés/kártyák, Média feladatfülek, Integrációk szolgáltatóválasztó, Twitch és YouTube helyi munkafülek, Chatbot Studio külön munkaterületek, Adásrend időalapú nézete. Ezeket nem alakítjuk egyforma, hosszú kártyarács-oldallá. Az Admin közös shelljében most megjelenik a Kezdő/Haladó/Pro felületválasztó a routed aloldalakon is. Betöltéskor előbb a hitelesített munkamenetet, majd `no-store` módban a user+site scope-ú `/api/admin/ui-preferences` rekordot olvassa; tulajdonos-eltérésnél fail-closed. Váltáskor az API revision/baseRevision szerződését használja, megőrzi a fókuszmodulokat, ütközésnél nem próbálkozik újra, fiók- vagy tenantváltásnál eltávolítja az előző nézetet. Nincs localStorage/sessionStorage, nincs API-, adatbázis- vagy entitlement-változás. A profilok csak a tartalom szélességét, tipográfiai ritmusát és sűrűségét változtatják; funkció, navigáció, jogosultsági jelzés és biztonsági állapot egyik módban sem rejtőzik el. A közös shell és a kártyák belépő/hover animációja finom, hover csak egérmutatón; `prefers-reduced-motion` felülírja. A Chatbot Studio régi lila belső kártya- és flow-graph színei a közös grafit/piros Admin-tokenekhez igazodnak, miközben a siker/figyelmeztetés szemantikus színkódja megmarad; sötét/világos Chromiumban és 320/390/768/1366/1920 px-en ellenőrizve. A 4/4 shell szerződés, 5/5 Chromium, `npm run test:admin-home` és typecheck PASS; a friss D1 preflight 0 írást mutatott, a Wrangler 4.130.0 száraz build exit 0. A `public/editor-v2/**`, `public/editor-v2/index.html`, Editor route, publikus oldal és Editor API változatlan; a shell már meglévő korai `/admin/editor` kizárása megmarad. A specifikációban szereplő NN/g, Shopify mentett nézetek, Wix/WordPress/Webflow feladatközpontú Admin, Twitch/YouTube Studio és StreamElements/Nightbot/Buffer/Metricool mintáit a saját projekt route-szerződései szerint értelmezzük, külső kódot/dependency-t nem veszünk át. A `tests/browser/admin-shell-experience.test.js` ellenőrzi a betöltési fail-closed állapotot, tulajdonos-egyezést, revisionnel mentést és focusModules-megőrzést, account-change/conflict viselkedést, a három profilt és az Editor kizárását; az `admin-shell.test.js` továbbra is ellenőrzi a meglévő útvonalakat és mobil/desktop navigációt. Részletek: [Admin workspaces and experience profiles evidence](../evidence/admin-experience-profiles-2026-12-10.json). Ez a közös shell viselkedésének részleges befejezése; minden Admin route task walkthrough-ja, kezdő/haladó információs segítsége, teljes viewport/a11y ellenőrzése és két valódi tenant acceptance-e nyitott. Nincs tervkurzor- vagy feature-ID-váltás.

**2026-12-10 — Admin felületmélység élesítésének CI-utókövetése (PARTIAL / OPEN / NOT CERTIFIED).** A `2b6cd3aa3d1a3d76c7db8b5f2a539c53bb19280f` commit és a Cloudflare `0d7958c1-5732-4da9-ae58-d4f569456729` deployment (`5726a036-a1a9-44a8-87ff-d3ba7c1c0575`, 100% traffic) éles; a health HTTP 200 és a három módosított publikus asset verziózott `?v=` útvonalon lekért SHA-256 egyezése közvetlenül igazolt. A GitHub production-source smoke 35 próbálkozás után FAIL: az általános `?release=<sha>` lekérés stale cache byte-okat adott, és az auth-védett `admin-design.html` backing útvonalat is raw assetként ellenőrizte (helyesen HTTP 410); ezt a workflow-hibát nem számolom production-source PASS-nak. A commit exact-SHA Editor Core, F0 és Twitch Integration workflow-ja összességében FAIL, ezért a teljes CI nem PASS: az Editor Core két, ettől a közös Admin shelltől független Twitch route/schedule tesztnél bukott (`400 !== 403`, illetve `TWITCH_SCHEDULE_STARTED`); az F0 teszt négy már konfigurált YouTube readiness kulcs és a 0075-ös legújabb kézi migration miatt elavult elvárást használt; a Twitch Chromium fixture-k a közös shell új session/preference olvasását nem válaszolták meg. A teszt-only utókövetésben a Web013 elvárásai a tényleges config/migration ledgerhez igazodnak, a két érintett Twitch fixture pedig a same-origin session és user-scoped preference válaszokat adja; célzott lokális tesztek: Web013 contract 2/2, mobil Chromium 2/2 PASS. A teljes `npm run test:web013` lokális futás nem fejeződött be, megszakítottam; ezért nem állítok teljes WEB-013 PASS-t. A javított teszt/dokumentáció [skip ci] módban a `9ebdc11d9f055e0ea0f41563e4f8c3638033d357` commitban felkerült; nem tartalmaz runtime forrást, Worker-deployt nem indított. Új workflow-rerun nem indult, mert az exact-SHA futás régi checkouton már lefutott, a javított változat test-only, és nincs bizonyított ingyenes dispatch keret. Részletek: [Admin workspaces and experience profiles evidence](../evidence/admin-experience-profiles-2026-12-10.json). A teljes Admin route redesign, route-onkénti help/a11y tesztek és két valódi tenant elfogadása továbbra OPEN; Visual Editor nincs módosítva. A production-smoke workflow cache-key/guard-path logikájának javítása és az azt igazoló új, hiteles workflow-futás külön nyitott munka.

**2026-12-11 — Admin v3 referencia élő, fiókhoz kötött téma-beállítása és preferenciafrissítési javítás (PARTIAL / OPEN / NOT CERTIFIED).** A tulajdonos által megadott `SANCI_Studio_Admin_v3.html` kattintható látványterv, nem hiteles adatforrás; a felületet a tényleges Admin route-okhoz, meglévő RBAC- és tenant-határokhoz igazítjuk. A runtime `00a6a34c9882b3ad8fe6c6ad22c3a0f43fe459ed` a közös Admin Home és routed shell világos/sötét témáját az addig használt helyi tárolás helyett a meglévő `admin_ui_preferences` API és D1 sor user+site scope-jához köti, migráció nélkül; a világos referencia a kezdő téma, a mentett sötét beállítás megmarad. A preferencia API-nál javult a revízió 0 utáni frissítés: a régi feltételes INSERT már nem teszi az összes későbbi mentést téves konfliktussá; a külön revision-ellenőrzött UPDATE és az ütközés/fiók- és webhelyváltási védelem regresszióval ellenőrzött. Az admin theme color metadata, hozzáférhető váltójelzés és shell-szín-tokenek is összehangoltak; az Editor belépőpontját és `public/editor-v2/**` állományait nem módosítottuk. `npm run test:admin-home` (21 szerződés/migráció + 2 route), `npm run test:admin-access` (3), `npm run test:admin-shell` (4 szerződés), az Admin shell Chromium (5), Admin Home Chromium (2), typecheck, traceability, kanonikus terv/aktív pont és `deploy:safe` migrációs kapu PASS. Az izolált, teljes Worker + D1/R2 + Editor mentés/újratöltés/publikálás browser lifecycle végül 1/1 PASS; a CI-ban futott előző media-teszt még a füles munkaterület bevezetése előtti sorrendet feltételezte, ezért a tesztet a felhasználói fülváltás szerint javítottuk. A production D1 előellenőrzés kizárólag SELECT-et futtatott: 77 alkalmazott migráció, meglévő preferenciasor, `rowsWritten=0`; D1 írás/migráció és R2 művelet nem történt. A `npm run deploy:safe` kiadás után a legutolsó Cloudflare Worker deployment `aeddb5f3-d1e1-426a-9df6-41acbd99506b`, verzió `8f3a13a7-62ae-4243-968b-bb4a9d48035b` (100% traffic); a health endpoint HTTP 200-at adott, de nem echozza vissza a forrás SHA-ját. Az élő, verziózott `admin-shell.css` és `admin-shell.js` SHA-256 hash-e rendre `48a3437b15584316659535a9e67b48c751d7a51b5d5388d63084b5bd3c470468` és `84a617387a7cfc79c7c4e82c15991bbecd752ea37094b8bd355cba17d49c15ed`, egyezik a forrással. A GitHub production-source smoke 35 próbálkozás után FAIL: `?release=<sha>` alatt CDN-cache-ből régi shell-asset byte érkezett és a védett `admin-design.html` nyers asset útja nem volt a 410-es allowlistben. A workflow már a forrásban módosult, hogy a védett Admin HTML-t 410-ként kezelje és a hivatkozott `?v=` cache key mellé commit-egyedi smoke query-t adjon; a workflow-szerződés tesztje 1/1 PASS, de a javított workflow-ra új GitHub-futtatást nem állítunk. A GitHub Editor Core régi forrású futása a media-workspace-teszt első feltöltési gombjánál FAIL lett, a teszt-only javítás utáni izolált teljes lifecycle lokálisan PASS; a Twitch Integration, F0, kanonikus terv és aktív pont audit exact-SHA futása PASS. Teljes GitHub CI PASS nincs állítva; a source-smoke workflow új igazoló futása nyitott. Részletes, státuszt és feloldatlan elfogadást is tartalmazó forrás: [Admin v3 live theme evidence](../evidence/admin-v3-live-theme-2026-12-11.json). A 49.UX.1–9 teljes átépítése, útvonalankénti walkthrough, mobil/a11y és két valódi tenant elfogadás nyitott; ez a részkiadás önmagában nem minősíti késznek az Admin redesign-t vagy a Visual Editort.

**2026-12-11 — Admin globális munkaterület-keresés és Kezdőlap kereső-összehangolás (PARTIAL / OPEN / NOT CERTIFIED).** A 49.16 és 49.UX.7.2 kereshetőségi hiányának első kódszelete: minden routed Admin aloldal felső sávjában azonos Ctrl/Cmd+K paletta, amely a már látható, szerepkörszűrt navigációs hivatkozásokból épül; a magyar ékezeteket figyelmen kívül hagyó keresés név/csoport/útvonal-alias alapján talál, nyílbillentyűvel és Enterrel választ, Escape-pal bezár és visszaadja a fókuszt. A nézet hozzáférhető dialog/combobox/listbox/live-status szemantikát és mobilon 44 px keresőgombot kapott. A már meglévő Home-szűrő ugyanazt a Ctrl/Cmd+K elérést és ékezet-normalizálást használja, tehát a gyorsbillentyű minden Admin-nézetből működik. Keresés csak meglévő útvonalra ad linket; nincs új route, endpoint, jogosultsági modell, adat/API, helyi tárolás, függőség, migration vagy provider-jog aktiválás. A shared shell CSS/JS cache-key `admin-shell-v6`/`admin-shell-v7`; az Editor route korai kilépése és minden `public/editor-v2/**` fájl változatlan. A shell contract, role-hidden Twitch negatív teszt, Home ékezetes mobilkereső Chromium, teljes Admin Home Chromium (2/2), shell Chromium (7/7), Home route/preference, Admin access, typecheck, `deploy:safe` migrációs kapu, source-smoke teszt, 396-forrásos traceability, plan contract/canonical/active-point és `git diff --check` lokálisan PASS. A production D1 preflight csak egy SELECT-et futtatott: 77 alkalmazott migráció, 1 admin preference sor, `rowsWritten=0`; R2-művelet és új díj 0. A `npx wrangler deploy --dry-run` exit 0. A runtime SHA `a6e153265ce42afba73a9285ae7046e69ab4b5e2` a `v2/foundation` ágon; Cloudflare deployment `8443bec8-ddf3-416e-9290-d86618a1d578`, Worker-verzió `0e0d9a93-6259-4b28-b276-ded126656e30` (4692), 100% traffic. `/api/health?release=<sha>` HTTP 200, a live versioned `admin-shell.css` és `admin-shell.js` hash rendre `273365e00b697caef5539209913f56f32dce697153ca639feac7788d5ada6fa8` és `7ced165317efa6bd626fdac4085aa41b108be051933222597b232364370e6c77`, mindkettő egyezik a forrással; a védett `/admin-home.html` backing út HTTP 410, a publikus URL-en közvetlen byte-ellenőrzés nem végezhető. Az első runtime commit canonical/active-point CI-je a Home HTML változás után elavult traceability fingerprint miatt fail lett; a gépi crosswalk regenerálása a `f36953b103f9fd88e5ca5b566e320dc5c4a7c7d9` docs-only utókövetésben javítva, annak Canonical Plan, Active Point és F0 exact-SHA futása PASS. Az utókövetés pushakor az Editor Core és Twitch Integration még futott, ezért teljes CI PASS nincs állítva. Részletek: [Admin global search evidence](../evidence/admin-global-search-2026-12-11.json). A teljes 49.UX.1–9 Admin áttervezés, minden route task walkthrough-ja, több-tenant acceptance, full viewport/a11y és tulajdonosi vizuális/PC/Android elfogadás OPEN marad; a keresőszekció önmagában nem zárja le a redesign-t.


## 48.A — Tulajdonosi végrehajtási egyszerűsítés (2026-12-13; hatályos munkaszervezés, termékelfogadás OPEN)

A teljes termékcél, a 396 stabil funkcióazonosító, a többfelhasználós szerződések, a jóváhagyott V3 Admin és a meglévő publikus brand irány megmarad. A 13 fájlos MASTER az egyetlen termékspecifikáció. A fejlesztés célja a felhasználó által használható, éles, végponttól végpontig lezárt munkafolyamat, nem a commitok, mikroszeletek vagy dokumentációs bejegyzések száma.

**Egy végrehajtási sor:** egyszerre egy elsődleges felhasználói eredmény legyen aktív, egy felelős integrátorral; legfeljebb két független részmunka, elkülönített fájlhatárral, kizárólag ugyanazon eredményhez. Éles adatírás, migráció, integráció és kiadás soros. Új funkciókutatás, esztétikai finomhangolás és független fejlesztés csak a sorra kerülő eredményhez, kivéve bizonyított kritikus production/biztonsági hibát. Már megkezdett release-jelölt biztonságos lezárása vagy visszaállítása nem új párhuzamos fejlesztési program. **2026-12-26 tulajdonosi pontosítás:** a Visual Editor Codex-fejlesztése mellett külön Twitch Management/Chatbot megvalósítási munkafolyamat engedélyezett, egymást nem felülíró fájlhatárokkal. A közös `v2/foundation` integráció és éles kiadás továbbra is soros, friss HEAD és változatlan biztonsági kapuk mellett; a hivatalos Editor-kurzor nem mozdul. A 2026-12-26 18:57 CET pontosítás szerint a külön munkafák helyi fejlesztése és az exact-SHA izolált, csak olvasó CI futhat párhuzamosan. Az előző runtime Cloudflare-buildje, 100%-os rolloutja és éles source-smoke visszaolvasása azonban lezárandó a következő runtime push előtt; deploy job nem futhat konkurensen, minden exact CI eredményt utólag is igazolni kell. Az ütközésmentes jelöltek egy közös, teljesen újratesztelt kiadásban integrálhatók a friss HEAD-re.

**Azonnali feladat:** az aktuális GitHub HEAD és az éles Worker/séma állapotának összevetése; a félbemaradt kiadások, a V3 menü és az Editor ismert, felhasználói folyamatot akadályozó hibáinak azonosítása; kizárólag az aktuális eredményt blokkoló javítások. A 77.44 / WEB-011 → 77.44.7.D hivatalos kurzor egyelőre OPEN marad. Az Admin közös shell és a Twitch/Chatbot folyamatban lévő release biztonsági rendezése nem indokol új, konkurens kurzort. Az új sorrendre való teljes kanonikus áttérés csak a kurzor és a kapcsolódó normatív fejezetek veszteségmentes, tesztelt egyeztetése után történhet.

**2026-12-14-i tulajdonosi döntés – többfelhasználós működés minden modulban (OPEN).** Ez a követelmény a teljes platformra, a meglévő funkciók módosításaira és minden új fejlesztésre érvényes. SANCI9517 az első Creator. Ugyanazok a jogosultsági szabályok vonatkoznak rá, mint a további alkotókra. A 49.22 és 61 szerinti önkiszolgáló indulás alapfolyamata az első eredménycsoportba kerül. A meghívás átmeneti belépési lehetőség. Az elfogadott végállapotban az üzemeltetőnek egyetlen regisztrációhoz sem kell meghívót, webhelyet, domaint, Workert vagy jogosultságot kézzel beállítania.

1. **Regisztráció és első belépés.** Az ellenőrzött regisztráció után a rendszer automatikusan létrehozza a fiókot, a saját munkateret és webhelyet, a tulajdonos helyi adminjogát, az Admin felületet, a Visual Editor kezdő piszkozatát, az üres médiatárat, a saját arculati és fiókbeállításokat, valamint a kezdetben leválasztott integrációkat. Az első beállítási varázsló végigvezeti az alkotót a testreszabáson. Külső fiók kapcsolásához külön hozzájárulás kell. A publikálás külön, kifejezett művelet.
   **Közös Admin és funkcióparitás (49.UX / WEB-013, OPEN).** A regisztrált, meghívott és saját domainről belépő Creator ugyanazt a V3 shellt, Home-ot, menüt, keresőt és modulimplementációkat használja, a saját site adataival. Azonos helyi szerepkör, moduljog és igazolt képesség azonos funkcióelérést jelent; az első tenant azonosítója önmagában nem jogosultság és nem menüszűrő. Az operátori `/admin/platform` elkülönített, auditált, nem Creator-képesség. A `/creator/{slug}` és a külön tenant HTML átmeneti kompatibilitási útvonalak, nem alternatív termékek; a meglévő fiókok, URL-ek, piszkozatok és publikált tartalmak megőrzendők. A kanonikus Admin-adapter a szerveren oldja fel a hitelesített site-ot, a route/metódus, szerepkör, erőforrás, CSRF, session-revokáció, R2/cache és provider OAuth kapuk megtartásával. A közös navigáció nem jelent új jogosultságot: nem kész vagy nem engedélyezett modul nem kaphat aktív, működőnek látszó hivatkozást; a hiányt pontos okkal kell jelezni, majd az adott modul eredménycsoportjában megvalósítani. A Visual Editor vizuális rendszere változatlan.
   **Fiókazonosság (2026-12-14, OPEN).** A regisztrációhoz egyedi e-mail-cím, egyedi nyilvános felhasználónév és külön jelszó kell. Ugyanazon a belépési űrlapon az e-mail-cím és a felhasználónév egyaránt használható a jelszó mellett. Az első tulajdonos meglévő fiókja és jogosultságai megmaradnak. Egy felhasználóhoz egy fiók tartozhat. Azonos e-mail-címmel vagy felhasználónévvel párhuzamos kérések esetén is csak egy fiók és egy induló munkatér jöhet létre. A postafiók tulajdonjogát külön kell ellenőrizni a helyreállítás előtt. Több különböző postafiók esetén az egy személyhez tartozást önmagában az e-mail vagy a robotellenőrzés nem igazolja.
2. **Automatikus cím.** A közös Cloudflare Worker alatt a Creator egyedi címet kap, például `/gamerpeti`. A címfoglalás egységesíti a neveket, védi a rendszerútvonalakat és a már létező címeket, ütközéskor szabad alternatívát kínál. A meglévő SANCI9517-linkek működése megmarad. Saját domain később, ellenőrzés után kapcsolható. A szerver az ellenőrzött gépnév és a lefoglalt útvonal alapján azonosítja a webhelyet. A webcím önmagában nem ad kezelési jogot.
3. **Elkülönítés.** A szerver minden védett műveletnél ellenőrzi a munkamenetet, az aktív tagságot és a helyi szerepkört. A tartalmak, fájlok, előnézetek, gyorsítótárak, személyes beállítások, integrációs kulcsok, statisztikák, háttérfeladatok, exportok és kvóták a megfelelő tulajdonoshoz tartoznak. Hiányzó vagy ellentmondó azonosításkor a rendszer megtagadja a hozzáférést. Másik alkotó adatai kizárólag kifejezett megosztással vagy publikálással érhetők el. A közös eredetű böngészős tárolást és a felhasználói tartalmak megjelenítését is el kell különíteni.
4. **Megbízható indulás.** Ismételt vagy párhuzamos regisztráció nem hozhat létre dupla munkateret. Megszakításkor a folyamat biztonságosan folytatható vagy visszavonható. Félkész webhely nem válhat nyilvánossá. A nyílt regisztráció előtt igazolni kell a visszaélések elleni védelmet és az ingyenes keret betartását.
5. **Elfogadási próba.** Két külön Creator kézi üzemeltetői lépés nélkül regisztrál, saját címet kap, belép, képet tölt fel, szerkeszt, ment, újranyit, előnézetet néz, publikál és visszaállít. Mindkét irányban próbálandó a másik privát tartalmának olvasása és módosítása, a másolt munkamenet, a címcsere, a fiókváltás és a jogosultság visszavonása. Egyik művelet sem szivárogtathat adatot vagy módosíthat idegen állapotot. Mindkét Creator azonos szerepkörrel és képességekkel ugyanazt a V3 Home-ot, menüt, globális keresést és aktív modulútvonalakat kapja; asztali és mobil böngészőben minden aktív hivatkozás saját adatot ad, nincs első-tenant fix hivatkozás vagy operátori hozzáférés. Külön ellenőrizendő a már regisztrált fiók migráció nélküli megnyitása, a régi deep link, az üres/leválasztott állapot, a tiltott route/metódus, a munkamenet-visszavonás és a fiókváltás utáni állapotürítés. Minden további modulnál ugyanez az elkülönítési és funkcióparitási próba része az elfogadásnak.

**A következő felhasználói eredmények függőségi csoportjai** (nem új funkcióazonosítók, nem párhuzamos master és nem készültségi állítás):
1. Stabil alap és saját brand-webhely: jogosultság/tenant-határok, közös Admin V3 navigáció, média, Editor teljes ismert funkció-életciklusa, mentés → újranyitás → előnézet → publikálás → visszaállítás; jelenlegi 77.44 elfogadási kapu.
2. Streamer napi működés: Twitch kapcsolat/scopes/EventSub, Twitch Management és chatbot együtt, parancs, moderáció, jogosultság, pontok és biztonságos élő teszt; a meglévő INT-011 és kapcsolódó ID-k szerint. A teljes hivatalos provider-képességjegyzékben külön az elérhető, engedélyköteles, nem támogatott és igazolt funkció.
3. Többi provider: YouTube (csatorna/videó), Kick, TikTok, Discord; szolgáltatónként teljes engedélyezett munkafolyamat a közös integrációs alap újrahasználatával, API-korlátok őszinte jelzésével.
4. Adás- és tartalomműködés: Stream Studio, OBS/overlay, menetrend, média, VOD/Shorts, Content Studio.
5. Közösség és üzlet: hűség, tagság, támogatás, szponzor, shop/merch, analitika, kampányok, automatizáció.
6. Teljes platform: az első csoportban megvalósított önkiszolgáló indulás bővítése, csapat, lokalizáció, marketplace, AI, további brand-profilok és fenntartható SaaS. Tenantizoláció, biztonság, akadálymentesség és 0 Ft fejlesztési keret már az első eredménytől kötelező, nem halasztható a hatodik csoportig.

**Egyetlen állapotnyilvántartás:** a meglévő 396 ID forrás-crosswalkja nem acceptance. A 2026-12-13-i olvasat 158 PARTIAL_SOURCE és 238 UNVERIFIED, mindkettő különbözik a hiányzótól vagy a kész funkciótól. A meglévő nyilvántartáshoz kapcsolt, ID-alapú rövid acceptance-nyilvántartást kell kialakítani (NEM VIZSGÁLT / HIÁNYZIK / RÉSZLEGES / IMPLEMENTÁLT, TESZTRE VÁR / ÉLESEN IGAZOLT / KÜLSŐ BLOKKOLÓ), külön forrás-, teszt- és release-bizonyítékkal. A régi crosswalk státuszait nem szabad automatikusan készültséggé átnevezni. A kritikus hibát először a tényleges kód/élő folyamat alapján igazoljuk; nem szükséges minden futásban az összes 396 funkciót újra auditálni.

**Kiadási szabály:** egy összefüggő, ellenőrizhető runtime változáscsomag, releváns regressziós tesztek, mérföldkőnként és kockázat alapján teljes kötelező kapuk, éles source SHA/health/asset ellenőrzés. Nem csökkenthető a tenant-, adat-, biztonsági vagy release-védelem. A normatív specifikáció marad a MASTER megfelelő fejezetében, a részletes futási napló a docs/evidence/ alatt; a központi MASTER-be ne másoljuk a teljes tesztnaplót. Rövid jelentés: egy aktuális eredmény, ténylegesen lezárt felhasználói folyamatok, nyitott hibák, commit, éles állapot, következő konkrét teendő. Teszt-, dokumentációs és release-ellenőrzési munka nem új termékfunkció.

**Veszteségmentes tervkarbantartás:** a központi master túlméretes. Az AGENTS.md szerint teljes, hash-ellenőrzött blob, egyetlen veszteségmentes diff, 12 rész, 396 ID és szerződés, régi szöveg archiválása, helyi plan-contract és canonical-plan CI szükséges az aktív kurzor vagy a központi fájl tényleges átrendezéséhez. Addig az itt rögzített munkaszervezés alkalmazható a meglévő kurzorral összhangban; nem törlünk funkciót vagy történeti bizonyítékot. A központi fájl rövid belépővé alakult; az eredeti teljes Git blob változatlan, hash-védett referencia-mellékletben marad, a 12 rész és 396 ID megmarad. A szerkezeti CI és a termék elfogadása külön kapu, a termék OPEN.


### 48.A. — 2026-12-22-i tulajdonosi pontosítás: Youfreely egyedi webhely, domain és későbbi csomagok (OPEN / NOT CERTIFIED)

**Hatály és sorrend.** A Youfreely nem kizárólag streamer-weboldalkészítő: bármely alkotó, vállalkozás, szolgáltató vagy ügynökség saját, önálló arculatú és webcímű honlapot készíthessen programozás nélkül. Ez a 48.A automatikus címének, a 49.22 workspace/site életciklusának, a 56.2 white-label szerződésének és a 61.1–61.3 csomagkövetelményeinek kötelező pontosítása. Meglévő ID-k: SET-001–004, WEB-002/009/010/012/013/028/030/031/032, DSN-001–018, SEO-001–005, TEAM-001/003/005/006/007 és SEC-002–003. Az eredeti 396 ID, az egyetlen kanonikus terv, a 77.44.7.D Editor-kurzor és a Save ≠ Publish elv változatlan. Az egyedi webcím kiemelt üzleti alapkövetelmény, nem halasztható a fizetős SaaS/billing befejezéséig. A stabil Editor után az első eredménycsoportban a webhely indítási/publikálási folyamat részeként kell lezárni a domainkezelés ingyenes keretben megoldható részét; külső domain/DNS/kvóta akadályát külön bizonyítani és dokumentálni kell. Addig az igazolt közös alap, a régi cím és a publikált tartalom működjön. Nem indul párhuzamos fejlesztési program.

**1. Egyedi webhely és márka (SET-001–003, DSN, WEB, SEO, TEAM-005/007).**
- Fiók → választható workspace → önálló site → oldalak és publikált revíziók → címek; a stabil belső site-azonosító független a nyilvános névtől, domaintől és a felhasználó belépési nevétől. A saját több ügyfélprojekt létrehozása, másolása, átadása, archiválása, visszaállítása és váltása ugyanazt a közös Editor/Admin kódot használja; külön Worker vagy adatbázis nem előfeltétel. Erőforrások csak explicit megosztással vihetők át.
- No-code Brand Setup Wizard: üres webhely vagy iparági/egyéni sablon; márkanév, logó/favikon, képek, saját font, ikon, szín-, tipográfia- és spacing-tokenek, komponensek/variánsok, témák, responsive stílus, animáció, navigáció, fejléc/lábléc, nyelv és lokális beállítások, URL-slug, funkcionális modulok és saját tartalom. Egy sablon nem kötött SANCI/Tina-brandhez; alkalmazása leválasztott, szerkeszthető másolat. Minden meglévő és új publikus elem, adatvezérelt blokk, üres/hiba/karbantartási állapot, űrlap, e-mail értesítéssablon, jogi oldal, link/CTA és SEO/beágyazás a megfelelő kanonikus modulban testre szabható legyen az engedélyezett szerződés keretein belül. Kötelező biztonsági, hozzájárulási, hozzáférhetőségi és szolgáltatói jelzést nem lehet megtévesztően kikapcsolni.
- A publikus webhely dizájnja, funkcióinak elrendezése, szövege és navigációja egyedi. Az Admin közös V3 shellje és a Visual Editor jóváhagyott saját UX-e nem sok külön kódolt változat; saját workspace-név/logó, téma, nyelv, kedvencek, kezdőnézet és személyes megjelenítés használható. A white-label nyilvános oldalon saját márkajelzés, opcionális/engedélyezett platform-brand eltávolítás; az adminfiók-, biztonsági és szolgáltatói azonosítás nem hamisítható. Publikálás, verziózás, visszavonás, előnézet és export/import ugyanazon Page Model és Resource Registry szerződésből működik.
- Általános üzleti sablonokban a streamer-modulok nem kötelezőek; a felhasználó választhassa a számára releváns funkciókat, az üres/leválasztott integráció ne jelenjen meg zavaró publikus statisztikaként. A jelen szakaszban hide/show és személyes preferencia nem jogosultsági kapu, a már kiadott Creator-funkciókat mindenki azonos módon eléri.

**2. Webcímek és önkiszolgáló domainkezelő (SET-004, WEB-002/012/013/028/030–032, SEO-001–005).**
- Minden site kapjon automatikus, egyedi, ingyenesen használható platformcímet (a meglévő útvonalas cím kompatibilis marad). A saját platformdomain rendelkezésre állásakor választható aldomain, pl. `marka.youfreely.com`; saját regisztrált domain, pl. `marka.hu`, `www.marka.hu`, `marka.eu`, illetve külső domain aldomainje. A példák nem lefoglalt vagy már működő domainek. Egy fiók több önálló webhelyét külön URL-lel, egy webhely több ellenőrzött aliasával és pontosan egy elsődleges címmel lehessen kezelni.
- Közös Admin → Webhelybeállítások → Domainek/webcímek: cím foglalása/ellenőrzése, hozzáadás, tulajdonjogi verifikáció, másolható és lokalizált DNS-útmutató (CNAME/TXT, gyökérdomainhez támogatott ALIAS/ANAME/flattening vagy igazolt alternatíva), automatikus és kézi újraellenőrzés, HTTPS/TLS kiállítás és megújítás, státusz/utolsó ellenőrzés/hiba és teendő, elsődleges cím kiválasztása, alias és www átirányítás, leválasztás/átadás/visszaállítás megerősítéssel, audit és hibaelhárítás. Az ügyfél vásárolt domainje külső regisztrátornál maradhat; a domainvásárlás/megújítás, domaintranszfer, regisztrátori számlázás és saját e-mail későbbi opcionális bővítés, nem feltétele a saját cím használatának. DNS módosításakor meglévő MX/SPF/DKIM vagy egyéb rekordok nem írhatók felül automatikusan.
- Állapotgép: requested/reserved → ownership pending → DNS pending → TLS pending → active; hiba, lejárat, felfüggesztett, leválasztott és újraellenőrizendő állapotok; csak szerveroldalon ellenőrzött tulajdonjog, routing és aktív TLS után engedélyezhető elsődleges cím. Idempotens műveletek, ütközésbiztos globális normalizált hostname egyediség (IDN/punycode, kisbetű, trailing dot, tiltott/foglalt platformnevek), lejáró ellenőrzések, újrapróbálás/limit, ellenőrzés nélküli domain-visszafoglalás és takeover megakadályozása. Pending/hibás/idegen/ismeretlen host fail-closed, soha nem eshet vissza az első tenant tartalmára.
- Közös Worker + D1 site/domain-registry + R2, ugyanaz a publikált renderer és explicit site-kulcsú cache; a domain nem ad auth jogot. A host→site feloldás hitelesített request-hoston nyugszik (nem kliens által hamisítható forwarded host vagy siteId); az idegen domaineken ne legyen megosztott admin-session/token, privát draft vagy OAuth callback. Elsődleges admin és provider callback maradjon a megbízható platformoriginen, más hostról szabályos, biztonságos belépési átmenettel. Same-origin/CSRF, session-revokáció, CORS, cookies, asset- és cache-izoláció; integrációs embed domainek külön ellenőrzése. A publikus renderer kizárólag az adott site kiadott tartalmát adhatja.
- Domainváltáskor az oldal útvonalai, média, navigáció, anchorok, formok, dinamikus adatok, canonical URL, OG, strukturált adatok, sitemap/robots és 301/308 átirányítások következetesen az elsődleges címhez igazodnak; path/query megtartás, redirect-loop/open redirect kizárása, cache invalidálás, SEO és régi deep linkek ellenőrzése. A cím módosítása nem publikál piszkozatot, a domain leválasztása nem töröl oldalt, és a régi alapcím megmarad biztonságos fallbackként. Nem érhető el másik site adminja vagy privát adata.
- Preferált infrastruktúra: a jelenlegi Workers/D1/R2 megtartása; saját platformzóna és szükség szerint wildcard DNS/route, külső hosztnevekhez Cloudflare for SaaS (Custom Hostnames, fallback origin, ownership verification, managed TLS). Előbb a tényleges zóna, API-scope, előfizetés, limit, DNS-szolgáltató és költség ellenőrzendő. A Cloudflare for SaaS apex proxying fizetős Enterprise-kiegészítő lehet; nem ígérünk univerzális ingyenes root-domain routingot. CNAME-flatteninget támogató DNS vagy ellenőrzött www + gyökérdomain-átirányítás az alternatíva. A dokumentált 100 hosztnévnyi included keret/overage ár és maximális limit változhat; a www és apex külön hostname lehet. Domainregisztráció, fizetős upgrade, számlázási adat és overage nem engedélyezett e döntéssel. A dokumentáció forrása: https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/ ; https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/getting-started/ ; https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/apex-proxying/ . Beállítások előtt a hatályos dokumentációt és élő account/zóna keretét újra ellenőrizni kell; 0 Ft plafon, kvótafoglalás, automatikus költési stop, lejárt/függő hostname kezelése, nincs hallgatólagos fizetős bővítés. A 2026-12-22-i zónalekérdezés üres volt a hozzáférhető fiókban; tényleges egyedi domaines élesítés még nem igazolt.

**3. Későbbi csomagok és felhasználónként testreszabható jogosultság/keret (TEAM-003/005/006/007, 61).** A tulajdonos kifejezetten későbbi különböző felhasználói csomagokat kér; ez a célkép jóváhagyása, nem a csomagok, számlázás vagy új fizetős szolgáltatás mostani aktiválása. A 2026-12-15-i közös Creator-paritás a mostani fejlesztés teljes időszakában változatlan. Egységes capability/entitlement modellre készítsük elő a site/workspace/feature azonosítókat; csak a megfelelő későbbi fázis és üzleti döntés után vezessünk be valós csomagkorlátot.
- Javasolt, még nem árazott konfigurálható csomagstruktúra: ingyenes/induló (platformcím, alap webhely és brand), saját domainre alkalmas webhelycsomag (legalább egy ellenőrzött saját hosztnév, HTTPS és alap SEO), bővített üzleti/creator csomag (további oldalak, dinamikus modulok/integrációk, tárhely/automatizáció/analitika), ügynökségi (több ügyfélsite, külön domainek, csapat, megosztott sablonok, opcionális white-label). A végleges csomagnevek, árak, ingyenes saját-domain lehetőség, keretek és felhasználói jogosultságok tulajdonosi üzleti döntések; a domain csatlakoztatása nem lehet kizárólag a legdrágább csomagban. Minden csomag testreszabható brandet és saját platformcímet adjon, a meglévő biztonság és adatvédelem mindenkinél azonos.
- Minden csomag, kiegészítő és egyedi felhasználói/workspace kivétel egyetlen verziózott, szerveroldali plan/capability/entitlement rétegen kezelhető legyen. Operátori konfiguráció: feature whitelist, webhely-/oldal-/domain-/alias-/tárhely-/sávszél-/forgalom-/integráció-/csapattag-/AI-/automatizáció-/export-/shop és más modulokhoz tartozó mérhető kvóták, engedélyezett add-on, trial és kivétel időtartama, érvényesség, audit/diff. A közös V3 UI az adott jogosultság állapotát és világos teendőt mutatja; szerveroldali enforcement minden API/job/webhook esetén, nincs client-only védelem vagy külön csomagonként kódolt alkalmazás. Jogosultság (ki teheti) ≠ entitlement (mire jogosult a csomag) ≠ provider engedély (milyen külső hozzáférés él) ≠ személyes megjelenítés.
- Csomagváltás, próbaidő, megszakadt fizetés, lemondás, számlázási/idempotencia és usage előrejelzés; downgrade esetén adatvesztés nélküli egyértelmű türelmi/korlátozott mód, export és domain kiválasztás/átirányítás/leválasztás. Meglévő domain és publikált tartalom nem tűnhet el váratlanul; egyértelmű előzetes értesítés, visszaállíthatóság és külön biztonságos életciklus. Domain-tulajdon és tartalom tulajdonjoga nem kerül a platformhoz előfizetés miatt. Költségkeret-kimerüléskor tiltott automatikus fizetős művelet helyett magyarázat és biztonságos alternatíva.

**4. Elfogadási kapuk — terv, nem készültség.**
- Pozitív: két független, eltérő iparágú Creator két külön branddel, webcímmel, saját adatokkal és közös V3 UI-val kézi kódírás nélkül site-ot hoz létre → szerkeszt → ment/újranyit → külön publikál → platformcímen elér → ellenőrzött domain DNS/TLS aktiválás → saját URL-en ugyanaz a kiadott oldal és aloldalak → elsődleges cím váltás → alias átirányítás → leválasztás/újracsatlakoztatás és export. Egy fiók több, külön site-jának váltása/másolása nem visz át titkot vagy idegen erőforrást. Ellenőrizni kell saját HTTPS-t, mobil/desktop, űrlap/media/nav/SEO/sitemap/cache, régi URL-ek, Save/Publish elkülönítés és domain lifecycle esetén a site-adatok változatlanságát.
- Negatív: domainütközés és párhuzamos foglalás, nem saját domain/téves DNS, pending/hibás TLS és visszavont tulajdon, tiltott/hamisított host, IDN/rezervált útvonal, cross-tenant read/write, copied session, role revoke, cache/asset/preview/OAuth leakage, hibás redirect, domain takeover/reclaim, SSRF, timeout/retry, szolgáltatói hiba, kvótaverseny és költségtúllépés. Későbbi csomagteszt: ugyanazon csomag azonos funkció, két eltérő csomag korlát- és API-negatív próba, egyedi entitlement lejárat/visszavonás, downgrade/upgrade és adatmegőrzés, számlázási webhook replay. A publikus site, domain és privát workspace adatainak elkülönítése minden esetben kötelező.
- Automatizált unit/API/D1/Worker/regresszió és valós browser, exact-SHA CI, éles két-site/domain DNS/HTTPS/SEO próba csak engedélyezett, igazolt 0 Ft keretben; bizonyítható külső dependency hiányakor OPEN/EXTERNAL_BLOCKER a megfelelő meglévő ID-n. A szerződés rögzítése nem implementáció, nem VERIFIED és nem módosít acceptance státuszt. A teljes jelenlegi Visual Editor és V3-paritás aktív elfogadási kapui, valamint az eredeti biztonsági és kiadási szabályok megmaradnak.
