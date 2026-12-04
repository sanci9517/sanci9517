"""Promote sanitized, named surfaces from the owner's approved SANCI edition.
Usage: python scripts/sanci-brand/prepare.py /path/to/approved/dist
Twitch and schedule use the Worker at runtime. Preview tools are never copied.
"""
from pathlib import Path
import re, shutil, sys
from lxml import html, etree
SOURCE=Path(sys.argv[1]).resolve()
ROOT=Path(__file__).resolve().parents[2]
FILES=ROOT/'public/_sanci-v3-pages'; ASSETS=ROOT/'public/assets/sanci-v3'
PUBLIC='https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev'
T='https://www.twitch.tv/sanci9517'
YT='https://www.youtube.com/@sanci9517vod'
TT='https://www.tiktok.com/@sanci9517'
VICTORY='/media/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc'
BASE={'','twitch','youtube','tiktok','videok','adasrend','kozosseg','rolam','musorok','naplo','egyuttmukodes','kapcsolat','shop','merch','jatekter','nyeremenyjatek','huseg'}
pages=sorted(BASE|{'shop/'+k for k in ('kapucnis','polo','sapka','egerpad','matrica','jelveny','bogre','aszi-pluss')}|{'naplo/'+k for k in ('egy-valtoztatas','harom-masodperc','hearthstone-elso-pakli','indie-elso-este','duo-jelzes')})
use_js={'signal.js','studio.js','brand.js'}
files={'dark-depth-hero.webp','event-storm.webp'}
def frag(markup):return html.fragments_fromstring(markup)
def add(el,markup):
 for part in frag(markup):el.append(part)
def clear_main(doc):doc.xpath('//main')[0].clear();m=doc.xpath('//main')[0];m.set('id','main');m.set('tabindex','-1');return m
def section(title,k,content):return f'<section class="wrap section release-section"><p class="eyebrow">{k}</p><h1>{title}<span>.</span></h1>{content}</section>'
def remove(node):
 if node.getparent() is not None:node.getparent().remove(node)
for page in pages:
 src=SOURCE/page/'index.html'; doc=html.fromstring(src.read_bytes(),parser=html.HTMLParser(encoding='UTF-8'))
 for el in doc.xpath('//a[@href="/tervezoi/"]|//script[@type="application/json"]'):remove(el)
 for el in doc.xpath('//script[@src]'):
  if el.get('src').split('/')[-1] not in use_js:remove(el)
 for el in doc.xpath('//link[@rel="stylesheet"]'):
  if el.get('href').endswith(('/arena.css','/playlab.css')) and page not in ('huseg','jatekter','nyeremenyjatek'):remove(el)
 if page not in ('youtube','tiktok','twitch'):
  for el in doc.xpath('//link[contains(@href,"video-wall.css")]'):remove(el)
 for el in doc.xpath('//*[@hidden and @data-next-calendar]'):remove(el)
 for el in doc.xpath('//a[@href="https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/admin"]'):el.set('href','/admin');el.set('aria-label','Admin')
 for el in doc.xpath('//source[@src="/assets/victory.mp4"]'):
  el.set('src',VICTORY);el.set('type','video/webm')
 if page=='':
  for el in doc.xpath('//section[@id="szponzoracios-sav"]'):
   parent=el.getparent();idx=parent.index(el);remove(el)
   parent.insert(idx,frag('<section id="szponzoracios-sav" class="wrap route-note"><p class="eyebrow">Márkáknak</p><h2>Dolgozzunk együtt.</h2><a class="textlink" href="/egyuttmukodes/">Együttműködés</a></section>')[0])
 if page=='adasrend':
  for el in doc.xpath('//noscript'):el.text='Az adásrend frissítéséhez JavaScript szükséges. Az adásokat a Twitch csatornán is megtalálod.'
  for el in doc.xpath('//*[contains(@class,"agenda-records")]|//*[contains(@class,"preview-note")]'):remove(el)
  d=doc.xpath('//*[@id="agenda-detail"]')[0];d.clear();d.set('id','agenda-detail');d.set('aria-live','polite');d.text='Az aktuális adásrend betöltése…'
  add(doc.xpath('//*[@id="kovetkezo-adas"]//div[contains(@class,"actions")]')[0],'<button type="button" class="btn ghost" data-release-ics hidden>Naptárba mentem</button>')
  add(doc.xpath('//main')[0],'<section class="wrap section agenda-records" id="adas-reszletei" hidden aria-labelledby="release-event-title"><h2 id="release-event-title"></h2><div data-release-event></div></section>')
 if page=='twitch':
  etree.SubElement(doc.xpath('//head')[0],'link',rel='stylesheet',href='/assets/sanci-twitch-studio.css?v=5')
  for el in doc.xpath('//*[contains(@class,"wall-latest")]'):remove(el)
  old=doc.xpath('//*[contains(concat(" ",normalize-space(@class)," ")," watch-state ")]')[0]
  old.text='Élő állapot lekérése…';old.set('data-release-live','');old.set('role','status')
  sel=doc.xpath('//*[@data-wall="twitch"]')[0];sel.set('data-dd-role','clips')
  for el in doc.xpath('//*[@data-feature-label]'):el.text='SANCI válogatása'
  add(doc.xpath('//main')[0],'<section class="wrap release-section"><a class="textlink" href="/p/twitch">Twitch: korábbi kiemelések</a></section>')
 if page in ('youtube','tiktok'):
  m=clear_main(doc)
  if page=='youtube':
   branches=[('yt-videos','Videók','Vágott videók a YouTube-csatornán.',YT+'/videos'),('yt-shorts','Shorts','Rövid jelenetek a YouTube-on.',YT+'/shorts'),('yt-streams','Teljes adások','Teljes visszanézések a YouTube-csatornán.',YT+'/streams')]
   tabs=''.join(f'<button id="tab-{k}" role="tab" type="button" aria-controls="{k}" aria-selected="{str(i==0).lower()}" tabindex="{0 if i==0 else -1}">{l}</button>' for i,(k,l,_,_) in enumerate(branches))
   panes=''.join(f'<article id="{k}" role="tabpanel" aria-labelledby="tab-{k}" class="card"'+(' hidden' if i else '')+f'><h2>{l}</h2><p>{d}</p><a class="btn" href="{u}">Megnyitom a YouTube-on</a></article>' for i,(k,l,d,u) in enumerate(branches))
   add(m,section('Vágva és egészben','SANCI / YOUTUBE','<p class="lede">Vágott videók, rövid jelenetek és teljes adások. A videók most a csatornán nézhetők.</p>')+f'<section class="wrap section"><div class="pillset" data-pill role="tablist" aria-label="YouTube videóformátum">{tabs}</div>{panes}<noscript><p><a href="{YT}/shorts">Shorts</a> · <a href="{YT}/streams">Teljes adások</a></p></noscript></section>')
  else:add(m,section('Egy gyors jelenet','SANCI / TIKTOK',f'<p class="lede">Pár másodperc az adásból. A rövid jeleneteket most közvetlenül a TikTokon találod.</p><a class="btn" href="{TT}">Megnézem a TikTok-profilt</a>'))
 if page=='shop' or page.startswith('shop/'):
  for el in doc.xpath('//*[@data-cart-count]/ancestor::a|//form|//noscript|//*[contains(@class,"shop-readiness")]|//*[contains(@class,"shop-price")]'):remove(el)
  for el in doc.xpath('//*[contains(@class,"catalog-bottom")]/span|//*[contains(@class,"shop-disclaimer")]'):remove(el)
  for el in doc.xpath('//*[@data-shop-filters]'):el.set('hidden','')
  for el in doc.xpath('//a[contains(@href,"probakosar")]'):remove(el)
  if page=='shop': add(doc.xpath('//section[contains(@class,"shop-mast")]//div[contains(@class,"shop-hero")]/div')[0],'<p class="shop-disclaimer">Merchkollekció terve. Egyelőre nincs rendelés vagy készlet.</p>')
 if page in ('jatekter','nyeremenyjatek'):
  m=clear_main(doc)
  if page=='jatekter':add(m,section('Jössz egy körre?','SANCI / KÖZÖS JÁTÉK','<p class="lede">Ha lesz közös játék, az időpont és a csatlakozás módja az Adásrendben jelenik meg. Most nincs nyitott jelentkezés.</p><a class="btn" href="/adasrend/">Adásrend megnyitása</a>'))
  else:add(m,section('Nyereményjáték','SANCI / KÖZÖSSÉG','<p class="lede">Jelenleg nincs aktív nyereményjáték. Ha indul egy, itt lesz a nevezés és a szabályzat.</p><a class="textlink" href="/kozosseg/">Vissza a közösséghez</a>'))
 if page=='huseg':
  for el in doc.xpath('//*[@id="eszkozok"]'):remove(el)
  for el in doc.xpath('//*[contains(@class,"loyalty-ticket")]/p'):
   if 'ELŐNÉZET' in el.text_content():el.text='● MÉG NEM AKTÍV'
   elif 'jutalomötleteket' in el.text_content():el.text='A SANCI hűségprogram még nem indult el. Lent láthatod, mit tervezek.'
 # Only use CSS/JS and assets referenced by the approved launch routes.
 for el in doc.iter():
  for key in ('href','src','poster'):
   url=el.get(key,'')
   if url.startswith('/assets/') and not url.startswith('/assets/sanci-twitch-studio.css'):
    rel=url[8:].split('?')[0];files.add(rel)
    el.set(key,'/assets/sanci-v3/'+rel)
 for el in doc.xpath('//meta[@name="robots"]'):el.set('content','index,follow')
 head=doc.xpath('//head')[0]
 heading=' '.join(doc.xpath('//main//h1')[0].text_content().split())
 desc=(doc.xpath('//main//*[contains(concat(" ",normalize-space(@class)," ")," lede ")]') or doc.xpath('//main//p[not(@class="eyebrow")]'))
 description=' '.join(desc[0].text_content().split())[:155] if desc else 'SANCI magyar gaming stream, adásrend és közösség.'
 canonical=PUBLIC+('/'+page+'/' if page else '/')
 etree.SubElement(head,'link',rel='canonical',href=canonical)
 for k,v in [('description',description),('og:title',heading+' | SANCI'),('og:description',description),('og:url',canonical),('og:image',PUBLIC+'/assets/sanci-v3/dark-depth-hero.webp')]:
  etree.SubElement(head,'meta',attrib={('property' if k.startswith('og:') else 'name'):k,'content':v})
 if page in ('','twitch','adasrend','shop'):
  etree.SubElement(head,'script',type='module',src='/assets/sanci-v3/release.js')
 etree.SubElement(head,'link',rel='stylesheet',href='/assets/sanci-v3/release.css')
 out=FILES/((page or 'home')+'.page');out.parent.mkdir(parents=True,exist_ok=True)
 out.write_bytes(etree.tostring(doc,method='html',encoding='UTF-8',doctype='<!doctype html>'))
# CSS paths within a directory stay relative. Never include old ICS, mock JSON or test movies.
for f in tuple(files):
 if not f.endswith('.css'):continue
 css=(SOURCE/'assets'/f).read_text()
 for val in re.findall(r'url\(\s*["\']?([^\)"\']+)',css):
  val=val.strip().split('?')[0]
  if val.startswith('/assets/'):files.add(val[8:])
  elif not val.startswith(('/', 'data:', 'http', '#')):files.add(str(Path(f).parent/val))
for f in sorted(files):
 path=SOURCE/'assets'/f
 assert path.is_file(), f
 dest=ASSETS/f;dest.parent.mkdir(parents=True,exist_ok=True)
 if f.endswith('.css'):dest.write_text(path.read_text().replace('/assets/','/assets/sanci-v3/'))
 elif f=='signal.js':dest.write_text(re.sub(r'const week=q.*?(?=const animate=)', '', path.read_text(), flags=re.S))
 else:shutil.copyfile(path,dest)
print(len(pages),'sanitized pages,',len(files),'referenced design assets')
