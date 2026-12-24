# D-06 — Editor új piszkozat létrehozása, automatikus Worker-próbák

## Eredmény

A korábbi kézi megfigyelés szerint az új Creator-piszkozat létrehozását az Editor elutasította. A jelenlegi forrásállapoton mindkét releváns Chromium út sikeres:

- `tests/browser/editor-template-start.test.js`: **1/1 PASS**. A kiválasztott sablonból leválasztott, új azonosítójú piszkozat készül; a forrásoldal nem módosul és nincs automatikus publikálás.
- `tests/browser/creator-workspace.test.mjs`: **1/1 PASS** valódi Worker + Miniflare/D1 fixture-rel (224.9 s). A második Creator (`bravo`) saját oldaláról indít új oldalt: a `POST /creator/bravo/editor-pages` HTTP 200, az Editor az új `pageId`-val nyílik meg, a rekord Bravo `site_id`-jához tartozik, nem publikált, a publikus URL HTTP 404. A teszt a másik tenant hozzáférését is elutasítja.

Mindkét teszt a `0e6c78b5b35c1607ced3b28f80d588cbac05c3ef` repository HEAD forrásából futott. Ez a két automatizált teszt a helyi/Miniflare tenant-fixture működését igazolja; nem állítja, hogy a korábban kézzel jelentett elutasítás ugyanazon kiadáson reprodukálódott, és nem igazolja az éles adminbelépést.

## Kapcsolódó D-06 automatikus regressziók

- [Három viewport, Canvas–Public CSS összevetés és read-only viselkedés](editor-d06-preview-compare-readonly-2026-12-24.md): **1/1 + 9/9 PASS**.
- [X-ray Grid sor- és oszlopköz](editor-d06-xray-row-gap-2026-12-24.md): **2/2 PASS**.
- [Réteg Ctrl+C/Ctrl+V, Clipboard API nélkül, tenant-izoláció](editor-d06-node-clipboard-browser-2026-12-24.md): **3/3 PASS**.

## Éles állapot és határ

Az owner által közölt aktív éles Worker-forrás `d4bbedbdbe0f3fb5f5a81a0fb9be2fab35c4e533`, Worker-verzió `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0`, 100% forgalom; health és öt publikus oldal HTTP 200. A most futtatott tesztek lokális fixture-öket használnak; nem végeztek éles D1/R2 írást, nem változtattak runtime-ot és nem indítottak deployt.

A D-06 és a Visual Editor teljes elfogadása **OPEN / NOT CERTIFIED** marad. Aszi éles adminbelépése és a korábban jelzett kézi újoldal-létrehozási hiba reprodukciója/éles ellenőrzése nincs igazolva.
