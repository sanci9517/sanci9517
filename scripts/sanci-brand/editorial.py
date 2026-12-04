"""Public editorial hierarchy: featured media, planned streams and one clear next step."""
from pathlib import Path
import sys
from lxml import etree, html
from community import TIKTOK
from navigation import icon

PAGES = ("", "adasrend", "egyuttmukodes", "youtube", "tiktok", "naplo", "kapcsolat", "rolam")
TITLE = "Sanci | Magyar gaming stream és adásrend"
DESCRIPTION = "A következő Twitch-adás időpontja, Sanci YouTube- és TikTok-csatornája, valamint együttműködési lehetőségek."

def add(parent, markup):
 parent.append(html.fragment_fromstring(markup))

def update(doc, page):
 if page not in PAGES:
  return
 main = doc.xpath("//main")[0]
 if page in ("", "adasrend"):
  for art in main.xpath(".//img[@data-next-cover]"):
   art.set("src","/assets/sanci-v3/depth-world.webp")
   art.attrib.pop("width",None)
   art.attrib.pop("height",None)
 if not page:
  doc.xpath("//title")[0].text = TITLE
  for el in doc.xpath("//meta[@name='description' or @property='og:description']"):
   el.set("content",DESCRIPTION)
  for el in doc.xpath("//meta[@property='og:title']"):
   el.set("content",TITLE)
  main.set("class","home-core")
  for script in doc.xpath("//script[@src='/assets/sanci-v3/signal.js']"):
   script.set("src", "/assets/sanci-v3/signal.js?v=editorial1")
  etree.SubElement(doc.xpath("//head")[0], "link", rel="stylesheet", href="/assets/sanci-v3/home-grid.css?v=center1")
  tools = doc.xpath("//header[@id='top']//div[contains(@class,'navtools-v3')]")[0]
  tools.insert(tools.index(tools.xpath("./details")[0]),html.fragment_fromstring(
   '<span class="header-live" data-header-live="" data-stream-state="unknown" role="status" aria-atomic="true" title="Twitch: állapot nem elérhető"><i aria-hidden="true"></i><span class="stream-sr">Twitch: </span><span class="header-live-label">Nincs adat</span></span>'))
  hero = main.xpath("./section[contains(@class,'studio-signal')]")[0]
  copy = hero.xpath(".//div[@class='signal-copy']")[0]
  copy.xpath("./p[@class='signal-intro']")[0].text = "Fortnite, Hearthstone és néha egy játék, amiről előtte semmit sem tudtam."
  for action in copy.xpath("./a[@data-primary-action]"):
   copy.remove(action)
  card = hero.xpath(".//article[@data-next-card]")[0]
  right = hero.xpath(".//div[@class='signal-right']")[0]
  right.getparent().remove(right)
  schedule = html.fragment_fromstring('<section class="wrap home-block home-next" id="kovetkezo-adas" aria-labelledby="home-next-title"><h2 id="home-next-title">Következő adás</h2></section>')
  schedule.append(card)
  hero.addnext(schedule)
  for panel in main.xpath("./section[@id='friss' or @class='brand-board' or contains(@class,'play-path') or @id='szponzoracios-sav' or contains(@class,'channel-strip')]"):
   main.remove(panel)
  channels = (
   ("youtube","YouTube","Vágott videók, Shorts és teljes adások.","https://www.youtube.com/@sanci9517vod"),
   ("tiktok","TikTok","Rövid jelenetek a streamekből.",TIKTOK),
  )
  highlights = html.fragment_fromstring('<section class="wrap home-block home-highlights" id="kiemelesek" aria-labelledby="home-highlights-title"><h2 id="home-highlights-title">Kiemelések</h2><div class="home-highlight-list"></div></section>')
  for key, name, description, href in channels:
   add(highlights[1],f'''<article class="home-highlight home-highlight--{key}" data-featured-platform="{key}">
     <div class="home-highlight-art" aria-hidden="true">{icon(key)}</div>
     <div class="home-highlight-copy">
      <h3>{name}</h3><p>{description}</p>
      <a class="textlink" href="{href}">Csatorna megnyitása<span class="stream-sr">: {name}</span></a>
     </div>
    </article>''')
  add(main,'''<section class="wrap home-block home-sponsor" id="szponzoracios-sav" aria-labelledby="home-sponsors-title">
    <div class="home-sponsor-band"><h2 id="home-sponsors-title">Szponzoráció</h2>
    <a class="textlink" href="/egyuttmukodes/">Együttműködés</a></div>
   </section>''')
  main.insert(main.index(main[-1]),highlights)
 elif page == "adasrend":
  main.set("class","editorial-schedule")
  fallback = main.xpath(".//a[@data-next-link]")[0]
  fallback.set("href", "/twitch/")
  fallback.text = "Korábbi adások és klipek"
  calendar = main.xpath(".//section[@aria-labelledby='weekly-title']")[0]
  calendar.set("id","heti-menetrend")
  actions = main.xpath(".//div[contains(@class,'agenda-feature-copy')]//div[@class='actions']")[0]
  add(actions,'<a class="textlink" href="#heti-menetrend">Ugrás a heti beosztásra</a>')
 elif page == "egyuttmukodes":
  hero = main.xpath("./section[1]/div")[0]
  cta = main.xpath(".//a[starts-with(@href,'mailto:')]")[0]
  url = cta.get("href")
  add(hero,f'<a class="btn editorial-inquiry" href="{url}?subject=SANCI%20egy%C3%BCttm%C5%B1k%C3%B6d%C3%A9s">Beszéljünk az ötletedről</a>')
  main.xpath(".//section[contains(@class,'campaign')]")[0].set("id","pelda")
  add(hero,'<a class="textlink editorial-example" href="#pelda">Mutass egy példát</a>')
 elif page == "youtube":
  main.set("class","editorial-platform editorial-youtube")
  main.xpath("./section[2]")[0].set("class","wrap section format-picker")
  main.xpath("./section[2]")[0].set("aria-label","YouTube videóformátumok")
 elif page == "tiktok":
  main.set("class","editorial-platform editorial-tiktok")
  intro = main.xpath("./section[1]")[0]
  path = intro.xpath("./a")[0]
  add(intro,f'<p class="platform-handle">{icon("tiktok")}<span>{TIKTOK.rsplit("/",1)[1]}</span></p>')
  handle = intro.xpath("./p[@class='platform-handle']")[0]
  path.addprevious(handle)
 elif page == "naplo":
  hero = main.xpath("./section[1]/div")[0]
  add(hero,'<a class="textlink editorial-example" href="#naplo-irasok">Ugrás az írásokhoz</a>')
  main.xpath("./section[last()]")[0].set("id","naplo-irasok")
 elif page == "rolam":
  copy = main.xpath(".//div[@class='personalcopy']")[0]
  copy.xpath("./a")[0].addprevious(html.fragment_fromstring('<blockquote class="about-motto">Tökéletes nincs. <strong>Mindig van jobb.</strong></blockquote>'))
 elif page == "kapcsolat":
  main.set("class","editorial-contact")

if __name__ == "__main__":
 root = Path(sys.argv[1])
 for key in PAGES:
  f = root / ((key or "home") + ".page")
  doc = html.fromstring(f.read_bytes(), parser=html.HTMLParser(encoding="UTF-8"))
  update(doc,key)
  f.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
