# Éles SANCI: oldalsorrend, térközök és méretek

A tulajdonos az éles főoldal kompozícióját, felső fejlécét és látványát kívánja megtartani. Nem kérte a privát bal oldali navigációs látványterv publikálását. A beavatkozás az éles 30 oldal navigációjára és a közös asztali elrendezési szabályokra korlátozódik.

- Asztali gyorselérés: Adásrend, Videók, Közösség, Rólam. A lenyíló menüben Napló, Shop, Kapcsolat. Mobilon a fejlécben az Adásrend elöl marad, a másik hat tétel a menüben érhető el. A logó visszavisz a főoldalra.
- A kapcsolódó oldalak külön helyi navigációt kapnak: Videók → Twitch, YouTube, TikTok; Közösség → Közös játék, Nyereményjáték, Hűség; Rólam → Műsorok; Kapcsolat → Együttműködés. Az aktív főoldal és az aktuális aloldal megkülönböztetett. A Shop alkategóriái és termékei továbbra is a saját katalógusban vannak. A rejtett Merch-előnézet nem kerül a globális menübe.
- Közös asztali tartalomszél, fejezetköz, kártyaköz és címméret; egyforma ikon- és menüsorméretek, 44 px minimális magasság. A főoldali kép, kiemelt klip, csatornalinkek, elrendezés sorrendje és az Adásrend tartalma változatlan. Az adminisztráció és az integráció nem módosult.
- Ellenőrzés: 28 célzott publikus teszt; TypeScript; 17 tervszerződés-teszt és 396 forrástérkép; 30 helyi navigációs kimenet reprodukálható. Chrome: 30 oldal asztali szélességi ellenőrzése és 320/768/1024/1920 px-es főoldal; mobil és asztali menü, Escape, Videók → TikTok és Közösség → Közös játék. 983 hivatkozásban nem találtunk törött helyi célt. SELECT-only D1 preflight: 40 olvasott, 0 módosított sor. Biztonságos Wrangler dry run sikeres.

## Éles visszaellenőrzés

- Runtime `df17c5230916b5c943f41bb25005ebf73e2ac98b`; ellenőrzött tree `fe934d110ce1addadaf22bf6697ffe11ac0a5f27`. A Workers Builds rekordja stopped, a Workers deployment API a `fb949d6b-6243-421e-95ea-a2dc8d31f3ac` kiadást és `4309400c-a546-41e7-87ba-0ab8f3b2196b` verziót mutatja 100%-os forgalommal, 17:09:32 UTC-tól. Nem indult ismételt kiadás.
- SHA-256: mind a 30 publikus HTML, valamint a közös desktop.css egyezett az éles visszaolvasáskor, 31/31. A health válasz sikeres. A főoldali main HTML-fája változatlan. Éles Chrome: három 44 px-es asztali menüsor; Escape; Közösség → Közös játék és aktív jelzés.
- F0, kanonikus terv, aktív tervpont és Twitch Integration Check sikeres. A teljes Editor Core elfogadás nem része ennek a kiadásnak.
