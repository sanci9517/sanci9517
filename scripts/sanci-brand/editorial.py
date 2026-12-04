"""Public editorial hierarchy: featured media, planned streams and one clear next step."""
from pathlib import Path
import sys
from lxml import etree, html
from community import TWITCH, TIKTOK
from navigation import icon

PAGES = ("", "adasrend", "egyuttmukodes", "youtube", "tiktok", "naplo", "kapcsolat", "rolam")
CLIP = TWITCH + "/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa"
MEDIA = "/media/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc"
POSTER = "/assets/sanci-v3/clip-victory.webp"
TITLE = "Sanci | Magyar gaming stream, klipek és adásrend"
DESCRIPTION = "Nézd meg, mikor jön a következő Twitch-adás, vagy indíts el egy kiemelt klipet Sanci magyar gaming csatornájáról."

def add(parent, markup):
 parent.append(html.fragment_fromstring(markup))

def update(doc, page):
 if page not in PAGES:
  return
 main = doc.xpath("//main")[0]
 if page in ("", "adasrend"):
  for script in doc.xpath("//script[@src='/assets/sanci-v3/release.js']"):
   script.set("src","/assets/sanci-v3/release.js?v=editorial1")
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
  etree.SubElement(doc.xpath("//head")[0], "link", rel="stylesheet", href="/assets/sanci-v3/home-grid.css?v=1", media="(min-width:721px)")
  main.xpath(".//p[@class='signal-intro']")[0].text = "Fortnite, Hearthstone és néha egy játék, amiről előtte semmit sem tudtam."
  old = main.xpath("./section[@id='friss']")[0]
  new = html.fragment_fromstring(f'''
<section class="wrap section home-spotlight" id="friss" aria-labelledby="fresh-title">
 <article id="kiemelt-klip" class="front-panel" tabindex="-1" aria-labelledby="fresh-title">
  <div class="video-box"><video controls playsinline preload="none" poster="{POSTER}" aria-label="A kör vége, Fortnite-klip"><source src="{MEDIA}" type="video/webm"></video></div>
  <div class="front-panel-copy">
   <p class="eyebrow">Kiemelt Twitch-klip · 6 mp</p>
   <h2 id="fresh-title">A kör vége<span>.</span></h2>
   <p>Egy Fortnite-meccs utolsó hat másodperce.</p>
   <a class="textlink" href="{CLIP}">Megnyitás a Twitchen</a>
  </div>
 </article>
</section>
''')
  main.replace(old,new)
  for panel in main.xpath("./section[@class='brand-board' or contains(@class,'play-path') or @id='szponzoracios-sav']"):
   main.remove(panel)
  outlet = main.xpath("./section[contains(@class,'channel-strip')]")[0]
  label = outlet.xpath(".//h2")[0]
  label.text = "A csatornáim"
  for duplicate in outlet.xpath(".//p[@class='eyebrow']"):
   duplicate.getparent().remove(duplicate)
 elif page == "adasrend":
  main.set("class","editorial-schedule")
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
