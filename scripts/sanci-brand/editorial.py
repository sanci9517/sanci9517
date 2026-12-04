"""Public editorial hierarchy: featured media, planned streams and one clear next step."""
from pathlib import Path
import sys
from lxml import etree, html
from community import TWITCH, TIKTOK
from navigation import icon

PAGES = ("", "videok", "adasrend", "egyuttmukodes", "youtube", "tiktok", "naplo", "kapcsolat")
CLIP = TWITCH + "/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa"
MEDIA = "/media/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc"
POSTER = "/assets/sanci-v3/clip-victory.webp"
TITLE = "Sanci | Magyar gaming stream, klipek és adásrend"
DESCRIPTION = "Magyar gaming stream Sancival. Nézz meg egy kiemelt klipet, keresd meg a következő Twitch-adást, vagy olvass a játékokról a Naplóban."

SIGNAL_ANCHOR = " addEventListener('popstate',()=>select(urlIndex(),false,false));"
SIGNAL_ENHANCEMENT = ''' if(tablist.classList.contains('front-tabs')){
  const primary=q('[data-primary-action]');
  primary?.addEventListener('click',e=>{
   if(primary.getAttribute('href')!=='#kiemelt-klip'||current===0)return;
   e.preventDefault();
   const url=new URL(location.href);
   url.searchParams.delete(key);url.hash='kiemelt-klip';
   history.pushState(null,'',url);
   select(0,false,false,true);
   const target=q('#kiemelt-klip');
   target?.focus({preventScroll:true});target?.scrollIntoView();
  });
 }
'''
def enhance_signal(signal):
 if SIGNAL_ENHANCEMENT not in signal:
  assert SIGNAL_ANCHOR in signal, "Expected shared tab script"
  signal = signal.replace(SIGNAL_ANCHOR,SIGNAL_ENHANCEMENT+SIGNAL_ANCHOR,1)
 return signal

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
  for script in doc.xpath("//script[@src='/assets/sanci-v3/signal.js']"):
   script.set("src","/assets/sanci-v3/signal.js?v=editorial1")
  doc.xpath("//title")[0].text = TITLE
  for el in doc.xpath("//meta[@name='description' or @property='og:description']"):
   el.set("content",DESCRIPTION)
  for el in doc.xpath("//meta[@property='og:title']"):
   el.set("content",TITLE)
  main.xpath(".//p[@class='signal-intro']")[0].text = "Fortnite, Hearthstone és néha egy játék, amiről előtte semmit sem tudtam. Nézz be, ha van kedved egy körhöz."
  old = main.xpath("./section[@id='friss']")[0]
  new = html.fragment_fromstring(f'''
<section class="wrap section front-screen" id="friss" aria-labelledby="fresh-title">
 <div class="front-screen-head" id="kiemelt-klip" tabindex="-1">
  <div><p class="eyebrow">Az adásokból</p><h2 id="fresh-title">Egy kör, háromféleképp.</h2></div>
  <div class="pillset front-tabs" data-pill role="tablist" aria-label="Kiemelt tartalmak">
   <button id="front-tab-clip" role="tab" type="button" aria-controls="front-clip" aria-selected="true" tabindex="0">{icon('video')}<span>Klip</span></button>
   <button id="front-tab-vod" role="tab" type="button" aria-controls="front-vod" aria-selected="false" tabindex="-1">{icon('play')}<span>Adások</span></button>
   <button id="front-tab-log" role="tab" type="button" aria-controls="front-log" aria-selected="false" tabindex="-1">{icon('book')}<span>Napló</span></button>
  </div>
 </div>
 <article id="front-clip" class="front-panel" role="tabpanel" aria-labelledby="front-tab-clip">
  <div class="video-box"><video controls playsinline preload="none" poster="{POSTER}" aria-label="A kör vége, Fortnite-klip"><source src="{MEDIA}" type="video/webm"></video></div>
  <div class="front-panel-copy"><p class="eyebrow">Twitch-klip · 6 mp</p><h3>A kör vége.</h3><p>Egy Fortnite-meccs utolsó hat másodperce.</p>
   <a class="textlink" href="{CLIP}">Megnyitás a Twitchen</a>
  </div>
 </article>
 <article id="front-vod" class="front-panel" role="tabpanel" aria-labelledby="front-tab-vod" hidden>
  <div class="front-type-art" aria-hidden="true">{icon('play')}<span>Replay</span></div>
  <div class="front-panel-copy"><p class="eyebrow">Teljes adások</p><h3>Az egész este érdekel?</h3><p>A korábbi élő adásokat nem vágom rövidre: az elejétől visszanézheted őket.</p>
   <a class="textlink" href="{TWITCH}/videos">Visszanézés a Twitchen</a>
  </div>
 </article>
 <article id="front-log" class="front-panel" role="tabpanel" aria-labelledby="front-tab-log" hidden>
  <div class="front-type-art front-log-art" aria-hidden="true">{icon('book')}<span>Napló</span></div>
  <div class="front-panel-copy"><p class="eyebrow">Hearthstone</p><h3>Egy pakli, több parti.</h3><p>Miért nem cserélem le az első paklimat csak azért, mert megint ugyanott akadtam el?</p>
   <a class="textlink" href="/naplo/hearthstone-elso-pakli/">Elolvasom</a>
  </div>
 </article>
 <noscript><p class="front-fallback"><a href="{TWITCH}/videos">Korábbi adások</a> · <a href="/naplo/">Napló</a></p></noscript>
</section>
''')
  main.replace(old,new)
  board = main.xpath("./section[@class='brand-board']")[0]
  paths = main.xpath("./section[contains(@class,'play-path')]")[0]
  main.remove(paths)
  channels = main.xpath("./section[contains(@class,'channel-strip')]")[0]
  main.remove(channels)
  board.addprevious(channels)
 elif page == "videok":
  clip = main.xpath("./section[contains(@class,'video-directory-preview')]")[0]
  clip.set("id","video-kiemeles")
  clip.xpath(".//video")[0].set("preload","none")
  directory = main.xpath("./section[contains(concat(' ',normalize-space(@class),' '),' video-directory ')]")[0]
  main.remove(clip)
  directory.addprevious(clip)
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
  add(main,'<section class="wrap platform-rail" aria-labelledby="tiktok-rail"><div><p class="eyebrow">Tovább néznél?</p><h2 id="tiktok-rail">Egy perced van, vagy egy egész estéd?</h2></div><a class="textlink" href="/videok/">Kiemelt klip és többi csatorna</a><a class="textlink" href="/adasrend/">Következő adások</a></section>')
 elif page == "naplo":
  hero = main.xpath("./section[1]/div")[0]
  add(hero,'<a class="textlink editorial-example" href="#naplo-irasok">Ugrás az írásokhoz</a>')
  main.xpath("./section[last()]")[0].set("id","naplo-irasok")
 elif page == "kapcsolat":
  main.set("class","editorial-contact")

if __name__ == "__main__":
 root = Path(sys.argv[1])
 for key in PAGES:
  f = root / ((key or "home") + ".page")
  doc = html.fromstring(f.read_bytes(), parser=html.HTMLParser(encoding="UTF-8"))
  update(doc,key)
  f.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
