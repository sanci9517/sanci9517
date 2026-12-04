"""Public SANCI editorial pass. Kept separate from integrations and checkout."""
from copy import deepcopy
from lxml import etree, html
from navigation import icon

PAGES = ("", "twitch", "youtube", "tiktok", "kozosseg", "jatekter", "nyeremenyjatek", "huseg", "egyuttmukodes", "rolam", "naplo")
CHANNELS = (
 ("/twitch/", "https://www.twitch.tv/sanci9517", "Twitch", "twitch"),
 ("/youtube/", "https://www.youtube.com/@sanci9517vod", "YouTube", "youtube"),
 ("/tiktok/", "https://www.tiktok.com/@sanci9517twitch", "TikTok", "tiktok"),
)

def fragment(markup):
 return html.fragment_fromstring(markup)

def one(el, query):
 return el.xpath(query)[0]

def edit(el, query, value):
 node = one(el, query)
 for child in list(node):
  node.remove(child)
 node.text = value
 return node

def add_home_now(doc, main, head):
 title = one(main, ".//h1[@id='home-title']")
 signature = deepcopy(one(doc, "//svg[@class='signature']"))
 signature.set("class", "home-signature")
 signature.set("aria-hidden", "true")
 signature.tail = None
 title[:] = []
 title.text = None
 title.append(fragment('<span class="stream-sr">Sanci</span>'))
 title.append(signature)
 etree.SubElement(head, "link", rel="stylesheet", href="/assets/sanci-v3/home-now.css?v=2")
 schedule = one(main, "./section[@id='kovetkezo-adas']")
 pair = fragment('<div class="home-duo"></div>')
 schedule.addprevious(pair)
 pair.append(schedule)
 pair.append(fragment('''<section class="wrap home-block home-now" id="most-sancinal" aria-labelledby="home-now-title">
 <h2 id="home-now-title">Most Sancinál</h2>
 <article class="home-now-card">
  <p class="eyebrow">A naplóból · Vágás</p>
  <h3>Az első három másodperc</h3>
  <p>Adás közben egyértelmű, miért jó egy jelenet. A klip nézője viszont nem látta, mi történt előtte. Így adok neki kapaszkodót.</p>
  <a class="textlink" href="/naplo/harom-masodperc/">Elolvasom a Naplóban <span aria-hidden="true">↗</span></a>
 </article>
 </section>'''))

def update(doc, page):
 if page not in PAGES:
  return
 head = one(doc, "//head")
 etree.SubElement(head, "link", rel="stylesheet", href="/assets/sanci-v3/editorial-pass.css?v=1")
 main = one(doc, "//main")
 main.set("data-editorial-pass", page or "home")
 if page == "":
  add_home_now(doc, main, head)
  intro = one(main, ".//p[@class='signal-intro']")
  intro.text = "Fortnite, Hearthstone és bármi, amiről azt hiszem, belefér még egy kör."
  for (internal, _, name, _), node in zip(CHANNELS[1:],main.xpath(".//article[@data-featured-platform]")):
   a = one(node, ".//a")
   a.set("href", internal)
   edit(node, ".//a", f"Videók és formátumok" if name == "YouTube" else "TikTok a SANCI-oldalon")
  sponsor = one(main, "./section[@id='szponzoracios-sav']")
  labels = "".join("<span>Szponzoráció <b>✦</b></span>" for _ in range(4))
  sponsor[:] = [fragment(f'''<div class="pass-sponsor">
   <h2 class="stream-sr" id="home-sponsors-title">Szponzoráció</h2>
   <div class="pass-sponsor-window" aria-hidden="true"><div class="pass-sponsor-track"><div>{labels}</div><div>{labels}</div></div></div>
   <div class="pass-sponsor-meta"><a class="textlink" href="/egyuttmukodes/">Együttműködés</a>
   <label class="pass-motion"><input type="checkbox"> Sáv megállítása</label></div>
  </div>''')]
  links = "".join(f'<a href="{href}">{icon(key)}<span>{label}</span></a>' for _, href, label, key in CHANNELS)
  one(main, "./section[@id='kiemelesek']").append(fragment(f'<nav class="pass-channels" aria-labelledby="pass-channels-title"><h3 id="pass-channels-title">Itt találsz meg</h3><div>{links}</div></nav>'))
 elif page == "rolam":
  edit(main, ".//p[@class='lede']", "Szia! Sándor vagyok. Adás elején általában csendesebb vagyok, de ha valaki bedob valamit a chaten, hamar belelendülök.")
  copy = one(main, ".//div[@class='personalcopy']")
  edit(copy, "./h2", "A következő körben mást próbálok.")
  edit(copy, "./p[not(@class)][1]", "Nem csak a nyertes meccsek miatt ülök le játszani. Néha a Fortnite kap el, máskor egy új paklit próbálgatok Hearthstone-ban, vagy belenézek egy indie játékba. Szeretem, ha a chatből jön az ötlet, merre menjünk tovább.")
  note = one(main, ".//section[contains(@class,'route-note')]")
  edit(note, "./h2", "Munka után, amikor belefér.")
  edit(note, "./p[not(@class)]", "Munka mellett építem a csatornát. Két műszakban dolgozom, ezért akkor írok ki adást, amikor már biztosan belefér. Most a vágást tanulom, és szeretnék idővel több játékot rendesen bemutatni: mit szeretek bennük, mivel küszködtem, és kinek ajánlanám.")
  old = one(main, ".//a[@class='merch-tease']")
  old.getparent().remove(old)
  note.append(fragment('<p>Jó lenne úgy visszanézni erre az időszakra, hogy néhányan még emlékeznek, milyen volt az elején. Ha csak benézel, vagy bedobsz egy játékötletet a chatbe, már annak is örülök.</p>'))
  note.append(fragment('''<details class="pass-hood">
   <summary>Egy apróság a pulcsiról</summary>
   <div><img src="/assets/sanci-v3/sanci-kapucni.webp" alt="Kapucnis SANCI-figura, hátulról" loading="lazy" decoding="async">
   <p>Ez még csak terv. A logót már kipróbáltam pulcsin, itt ilyen lenne hátulról.</p><a class="textlink" href="/merch/">Megnézem a tervet</a></div>
  </details>'''))
 elif page == "egyuttmukodes":
  edit(main, ".//h1", "Csináljunk együtt valamit.")
  edit(main, ".//p[@class='lede']", "Akkor működik jól egy közös adás vagy videó, ha a téma hozzám is passzol, és a nézőknek is van benne valami érdekes.")
  edit(main, ".//div[@class='partner-top']/p[not(@class)]", "Ezek ötletek közös munkára, nem korábbi kampányok.")
  edit(main, ".//div[@class='partnerlist']/article[last()]//p", "Az adás egy jó jelenetéből külön rövid videót vágok, ami azoknak is érthető, akik nem látták az élőt.")
  edit(main, ".//section[@id='pelda']/h2", "Így nézne ki egy közös adás.")
  edit(main, ".//section[contains(@class,'partner-proof')]//p[not(@class)]", "Írd meg, mire gondoltál, mikorra kellene, és van-e valami, aminek mindenképp szerepelnie kell. Onnan már könnyebb kitalálni, mi fér bele egy adásba vagy videóba.")
 elif page == "twitch":
  edit(main, ".//p[@class='lede']", "Itt találod az élőt és a chatet. Ha épp nincs adás, nézd meg a kiemelt klipet vagy válassz egy korábbi streamet.")
  hero = one(main, "./section[contains(@class,'watch-hero')]")
  hero.addnext(fragment('''<section class="wrap section pass-twitch-stage" aria-labelledby="pass-twitch-title">
   <p class="eyebrow">A csatornán</p><h2 id="pass-twitch-title">Élő adás és chat</h2>
   <p>A Twitch csak akkor töltődik be, ha kéred. Írni a chatbe Twitch-fiókkal tudsz.</p>
   <div class="pass-twitch-actions"><button class="btn" type="button" data-load-twitch hidden aria-expanded="false" aria-controls="pass-twitch-frames">Lejátszó és chat betöltése</button>
   <a class="textlink" href="https://www.twitch.tv/sanci9517">Megnyitom a Twitchen</a></div>
   <div class="pass-twitch-frames" id="pass-twitch-frames" hidden></div>
  </section>'''))
  etree.SubElement(head,"script",type="module",src="/assets/sanci-v3/twitch-stage.js?v=1")
  edit(main, ".//p[@data-feature-label]", "A kör vége")
  # The title remains the accessible source of the selected clip, no duplicated caption.
  duplicate = one(main, ".//p[@data-feature-label]")
  duplicate.set("hidden","")
  one(main, "./section[@data-wall='twitch']").set("id", "kiemelt-klip")
  links = one(main, ".//nav[@class='lab-links']")
  links.set("class", "lab-links twitch-archive-links")
  one(links, "./a[1]").set("href", "#korabbi-adasok")
  etree.SubElement(head, "link", rel="stylesheet", href="/assets/sanci-v3/twitch-archive.css?v=1")
  one(head, ".//script[contains(@src,'/release.js')]").set("src", "/assets/sanci-v3/release.js?v=vod2")
  clip = one(main, "./section[@id='kiemelt-klip']")
  clip.addnext(fragment('''<section class="wrap section twitch-vod-shelf" id="korabbi-adasok" data-twitch-vods aria-labelledby="twitch-vod-title">
 <div class="wall-head"><p class="eyebrow">Visszanéző</p><h2 id="twitch-vod-title">Korábbi adások</h2><p class="twitch-vod-intro">Itt találod a teljes adásokat, amíg visszanézhetők a Twitchen.</p></div>
 <div class="twitch-vod-panel">
  <p class="twitch-vod-status" data-vod-status role="status">Nézd meg, van-e visszanézhető adás. Ha nincs, a kiemelt klipet addig is megnézheted.</p>
  <div class="twitch-vod-actions"><button class="twitch-vod-load" type="button" data-vod-load hidden>Adások betöltése</button><a class="textlink" href="#kiemelt-klip">Megnézem a kiemelt klipet</a></div>
  <noscript><p><a class="textlink" href="https://www.twitch.tv/sanci9517/videos">Megnézem az adásokat a Twitchen</a></p></noscript>
 </div>
 <div class="twitch-vod-grid" data-vod-grid hidden></div>
</section>'''))
 elif page == "kozosseg":
  edit(main, ".//p[@class='lede']", "Van, aki csak nézi az adást, más inkább beszáll egy körre. Itt megtalálod, melyikhez hol érdemes kezdeni.")
  edit(main, ".//section[contains(@class,'faq')]/h2", "Gyakori kérdések")
  edit(main, ".//section[contains(@class,'faq')]/p", "Akkor is benézhetsz, ha még senkit nem ismersz, vagy csak olvasnál.")
 elif page in ("jatekter","nyeremenyjatek","huseg"):
  intro = one(main, ".//div[contains(@class,'participate-head')]//p[@class='lede']")
  if page == "jatekter":
   intro.text = "Ha nézői kört hirdetek, itt látod, hogyan tudsz beszállni. Nem kell profinak lenned, és előfizetés sem kell."
  elif page == "nyeremenyjatek":
   intro.text = "Ha lesz nyereményjáték, itt találod a nyereményt, a feltételeket, a határidőt és később az eredményt."
  else:
   intro.text = "Ha a Twitch-csatornapont elérhető, a nézéssel gyűjtött pontokért beleszólhatsz, mi legyen egy következő körben. Az itteni jutalmak egyelőre ötletek."
 elif page == "naplo":
  edit(main, ".//p[@class='lede']", "Amit egy meccsből, egy új játékból vagy a vágásból megtanultam. Magamnak is elteszem, hogy legyen mihez visszanyúlni a következő kör előtt.")
 elif page == "youtube":
  edit(main, ".//p[@class='lede']", "Ha csak pár perced van, ott vannak a rövid videók. Ha lemaradtál egy adásról, az egész streamet is visszanézheted a YouTube-on.")
 elif page == "tiktok":
  edit(main, ".//p[@class='lede']", "Rövid pillanatok az adásokból. Ha valamire még másnap is emlékszem, jó eséllyel abból lesz egy rövid videó.")
