"""Public copy for the SANCI edition. No live entries, draws, accounts, or demo data."""
from pathlib import Path
import sys
from lxml import etree, html

TWITCH = "https://www.twitch.tv/sanci9517"
YOUTUBE = "https://www.youtube.com/@sanci9517vod"
TIKTOK = "https://www.tiktok.com/@sanci9517twitch"
PROFILE = dict(zip(("Twitch", "YouTube", "TikTok"), (TWITCH, YOUTUBE, TIKTOK)))
PAGES = {"jatekter": "Közös játék", "nyeremenyjatek": "Nyereményjáték", "huseg": "Hűség"}
INSTRUCTIONS = {
 "jatekter": (
  "Jössz egy körre?", "Itt találod a nézői köröket, amikor megnyitom őket. Nem kell profinak lenned: az a lényeg, hogy legyen kedvünk együtt játszani.",
  "Most zárva a jelentkezés", "A következő adás nem jelent automatikusan közös játékot. A chatparancsot csak a meghirdetett nézői körökben használhatod.",
  "Megnézem az Adásrendet", "/adasrend/",
  "Így kerülsz sorra", [
    ("Nézd meg, melyik a nézői adás.", "Az Adásrendben külön jelzem, ha lehet csatlakozni. Ott lesz a játék, az időpont és az is, melyik platformról lehet beszállni."),
    ("Jelentkezz, amikor megnyitom.", "Amikor itt nyitva látod a jelentkezést, a Twitch-chatben a !kor paranccsal állhatsz sorba. Egy Twitch-fiókkal egyszer jelentkezhetsz."),
    ("Várd meg, amíg szólok.", "Ha rád kerül a sor, a chaten jelzem, hogyan lépj be a játékba. A tervezett !kilep paranccsal lemondhatod a helyed; így beférhet a következő."),
  ],
  "Milyen körökre számíthatsz?", [
    ("Csapatban", "Duo, squad vagy más kooperatív játék. Előre szólok, melyik játék kell hozzá, és hogy működik-e a keresztplatformos csatlakozás."),
    ("A chat is játszik", "Lehet olyan kör is, amihez nem kell telepítened semmit. Szavazással vagy egy közös kihívással a chat is alakíthatja az adást."),
  ],
  [
    ("Kell előfizetés vagy csatornapont?", "Nem. A közös játék nem fizetős helyfoglalás. A nézői kör és a nyereményjáték két külön dolog."),
    ("Mi van, ha többen jelentkeznek, mint ahány hely van?", "Az adott adás előtt jelzem, hogy sorrendben vagy rotációval játszunk. Egy jelentkezés nem garantál helyet."),
    ("Hol írjam meg a játékosnevemet?", "Csak a kiválasztás után add meg a kért játékosnevet ott, ahol ezt a moderátor jelzi. E-mailt vagy jelszót ne írj a chatbe."),
  ]),
 "nyeremenyjatek": (
  "Nyereményjáték", "A nyereményjáték nem ugyanaz, mint egy közös meccs. Ha indul egy, itt előre láthatod, mit lehet nyerni, ki nevezhet és meddig.",
  "Nincs aktív nyereményjáték", "Most nincs nevezés, sorsolás vagy közzétett nyertes. Az induló játék saját feltételei ezen az oldalon jelennek meg.",
  "Mire figyeljek?", "#kerdesek",
  "A nevezéstől az eredményig", [
    ("Nézd meg, mire nevezel.", "A játéknál feltüntetem a nyereményt, a részvételi feltételeket, a határidőt és azt, hogyan lehet átvenni."),
    ("A meghirdetett módon nevezz.", "A részvételhez az adott játék leírását kövesd. Egy közös meccsre küldött jelentkezés nem nevezés."),
    ("Itt keresd az eredményt.", "Az adott játéknál teszem közzé az eredményt és az átvétel módját. A határidőt és az esetleges újrasorsolás feltételeit előre leírom."),
  ],
  "Két dolog, amit érdemes tudni", [
    ("A pont nem sorsjegy", "A SANCI hűségpont nem növeli a nyerési esélyt. A nézői körökben való részvétel sem jelent nevezést."),
    ("Vigyázz az álprofilokra", "Nyeremény miatt ne küldj jelszót, belépési kódot vagy kártyaadatot. Ha gyanús üzenetet kapsz, a hivatalos SANCI-elérhetőségen ellenőrizd."),
  ],
  [
    ("Hol lesznek a teljes feltételek?", "Az aktív játéknál, még a nevezés előtt. A korhatárt, a jogosult országokat és a kiválasztás módját mindig az adott szabályzat rögzíti."),
    ("Mikor kértek szállítási adatot?", "Csak akkor lehet rá szükség, ha nyertél, a nyereményt küldeni kell, és az átvételi tájékoztató ezt előírja. Címet ne írj nyilvános chatbe."),
    ("Mi történik, ha a nyertes nem jelentkezik?", "Az adott játék szabályzata mondja meg, meddig lehet visszajelezni és mikor kerülhet sor újrasorsolásra."),
  ]),
 "huseg": (
  "Beleszólhatsz, mi legyen a következő kör", "A Hűség lényege nem a ranglista. A Twitch csatornapontjaival később ötletet adhatsz, megszavazhatsz egy témát, vagy bedobhatsz egy kihívást.",
  "A SANCI jutalmak még nem indultak el", "Az alábbiak tervezett jutalmak. Most nincs itt pontszámla, pontár, beváltás vagy nyerhető tárgy.",
  "Megnézem a jutalomötleteket", "#otletek",
  "Hol gyűlik és hol használhatod?", [
    ("A Twitch csatornán nézd az élőt.", "Ha a Csatornapont elérhető és engedélyezett, bejelentkezve a Twitch oldalán vagy alkalmazásában gyűjthetsz. A SANCI-oldalon beágyazott lejátszóban nem gyűlik pont."),
    ("Keresd a chat alján a pontikont.", "A saját egyenlegedet és az elérhető opciókat is ott látod. Nem kell új fiókot létrehoznod ezen az oldalon."),
    ("A Twitchen váltsd be.", "Ott derül ki, mi érhető el az adott adásban. A pontért itt nem jár előny sem a közös játékban, sem a nyereményjátékban."),
  ],
  "Mit kérhetnél a pontjaidért?", [
    ("Mi legyen a következő játék?", "Bedobhatsz egy játékot a következő szavazásra. A chat a műsorba beleférő ötletekből választ."),
    ("Adj egy szabályt a következő körre.", "Például próbáljak meg egy pályát rövidítés nélkül, vagy menjek egy meccset egy szokatlan összeállítással."),
    ("Nézzünk vissza egy jelenetet.", "Kiválaszthatsz egy friss pillanatot, és elmondom, mit láttam játék közben, meg mit csinálnék másképp."),
  ],
  [
    ("Akkor is gyűlhet pont, ha nem írok a chatbe?", "Igen, ha a Twitch Csatornapont elérhető. A nézés is számít. Külön SANCI chatpontokat nem osztunk az elküldött üzenetekért."),
    ("Felhasználhatom a pontokat a Shopban?", "Nem. A pont nem pénz, nem váltható át, és nem lehet vele nevezni a nyereményjátékra."),
    ("Hol írja le a Twitch a részleteket?", 'A <a href="https://help.twitch.tv/s/article/viewer-channel-point-guide">Twitch nézői útmutatójában</a> megtalálod a gyűjtés és a beváltás aktuális feltételeit.'),
  ]),
}

def update(doc, page):
 if page == "":
  for link in doc.xpath('//section[contains(concat(" ",normalize-space(@class)," ")," channel-strip ")]//a'):
   name = link.xpath("./span/strong")[0].text
   link.set("href", PROFILE[name])
   link.set("aria-label", f"{name}: SANCI profil")
  return
 if page not in PAGES:
  return
 title, intro, status, status_copy, cta, target, step_title, steps, idea_title, ideas, faqs = INSTRUCTIONS[page]
 nav = "".join(f'<a href="/{slug}/"'+(' aria-current="page"' if slug==page else '')+f'>{label}</a>' for slug,label in PAGES.items())
 step_cards = "".join(f"<li><h3>{heading}</h3><p>{copy}</p></li>" for heading,copy in steps)
 idea_cards = "".join(f"<article><h3>{heading}</h3><p>{copy}</p></article>" for heading,copy in ideas)
 questions = "".join(f"<details><summary>{question}</summary><p>{answer}</p></details>" for question,answer in faqs)
 extra_url,extra_label = {
  "jatekter": (TWITCH,"Irány a Twitch"),
  "nyeremenyjatek": ("/kapcsolat/","SANCI-elérhetőség"),
  "huseg": (TWITCH,"SANCI a Twitchen"),
 }[page]
 main = doc.xpath("//main")[0]
 main.clear()
 main.attrib.update({"id": "main", "tabindex": "-1", "class": "participate"})
 markup = f'''
 <section class="participate-hero" aria-labelledby="participate-title"><div class="wrap participate-head">
  <div><p class="eyebrow">SANCI / {PAGES[page]}</p><h1 id="participate-title">{title}</h1>
   <p class="lede">{intro}</p><div class="participate-actions"><a class="btn" href="{target}">{cta}</a>
   <a class="textlink" href="{extra_url}">{extra_label}</a></div>
  </div>
  <aside class="participate-status"{' data-community-state="'+('game' if page=='jatekter' else 'giveaway')+'"' if page in ('jatekter','nyeremenyjatek') else ''}><p class="eyebrow">Jelenlegi állapot</p><p class="participate-state">{status}</p><p>{status_copy}</p></aside>
 </div></section>
 <nav class="wrap participate-nav" aria-label="Közösségi programok">{nav}</nav>
 <section class="wrap participate-section" aria-labelledby="lepesek"><p class="eyebrow">01 / Menet</p><h2 id="lepesek">{step_title}</h2><ol class="participate-grid participate-steps">{step_cards}</ol></section>
 <section class="wrap participate-section" id="otletek" aria-labelledby="otletek-cim"><p class="eyebrow">02 / {"Terv" if page=="huseg" else "Tudnivalók"}</p><h2 id="otletek-cim">{idea_title}</h2><div class="participate-grid participate-ideas">{idea_cards}</div></section>
 <section class="wrap participate-section" id="kerdesek" aria-labelledby="kerdesek-cim"><p class="eyebrow">03 / A részletek</p><h2 id="kerdesek-cim">Gyakori kérdések</h2><div class="participate-faq">{questions}</div></section>
 '''
 main.extend(html.fragments_fromstring(markup))
 head = doc.xpath("//head")[0]
 if not head.xpath('./link[@href="/assets/sanci-v3/community.css"]'):
  etree.SubElement(head,"link",rel="stylesheet",href="/assets/sanci-v3/community.css")
 if page in ("jatekter","nyeremenyjatek"):
  etree.SubElement(head,"script",type="module",src="/assets/sanci-v3/community-participation.js?v=2")
 titles = doc.xpath("//head/title")
 if titles: titles[0].text = PAGES[page] + " | SANCI"
 for node in head.xpath('./meta[@name="description" or @property="og:description"]'):
  node.set("content", intro)
 for node in head.xpath('./meta[@property="og:title"]'):
  node.set("content", PAGES[page]+" | SANCI")

if __name__ == "__main__":
 directory = Path(sys.argv[1])
 for slug in ("home", *PAGES):
  path = directory/(slug+".page")
  doc=html.fromstring(path.read_bytes(), parser=html.HTMLParser(encoding="UTF-8"))
  update(doc,"" if slug=="home" else slug)
  path.write_bytes(etree.tostring(doc, method="html",encoding="UTF-8",doctype="<!doctype html>"))
