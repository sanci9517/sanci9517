# 49.UX.5 – v3 Moderáció és GYIK

Állapot: megvalósított részblokk; teljes v3 elfogadás továbbra is nyitott.

A kanonikus SANCI Studio v3 látványterv `moderation` és `keywords` nézete adja a két kompakt listát. A referenciában szereplő példaadatok nem kerülnek az éles adminba. A szabályok és válaszok a betöltött munkaterület piszkozatából jönnek; a piszkozatban „Engedélyezett” nem azonos az aktív kiadással.

- **Moderáció és szűrők** (`/admin/chatbot#bot-moderation`): szabály, eseményküszöb, következmény, piszkozatállapot és billentyűvel nyitható részletek. A meglévő középre helyezett létrehozó ablak megmaradt. Próbalabor, üzemmód, kivételek, csomagok és döntési összesítés külön lenyitható. A saját bot éles jogosultsági és aktiválási folyamata változatlan.
- **GYIK és kulcsszavak** (`/admin/chatbot#cb-flow-faq`): célzott nézet keresővel, állapotszűrővel és tömör eredménytáblával. A jobbára ritka műveletek (sorrend, állapot, gráf) soronként nyílnak; a mintaillesztés és a kötegelt bevitel külön nyitható. Az **Új válasz** középre nyílik; az azonos kulcsszó, érvénytelen sablon, elavult piszkozat és túllépett kapacitás nem eredményez hozzáadást. Az új sor mindig kikapcsolt, még nem mentett piszkozat. A gráfra navigálás és a böngésző-vissza megmarad.

Chromium-próba: 320, 390 és 1280 px; fókusz, billentyű, Escape, áttekinthető lista, hibás és duplikált kulcsszó, fordítható letiltott piszkozat, helyi próba, átjárás a munkanézetek között. A két elkülönített munkaterület tesztje mesterséges, nem két éles fiók. A Visual Editor, a publikus webhely és az adatbázisséma változatlan.
