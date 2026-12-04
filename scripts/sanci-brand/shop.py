"""Campaign and product mockups for the public SANCI edition (not commerce)."""
from pathlib import Path
import sys
from lxml import etree, html

A="/assets/sanci-v3/"
PRODUCTS={
 "kapucnis":("Kapucnis pulóver","Fekete pulóver, kis mellkasi emblémával és nagyobb jellel a hátán.","hoodie-front"),
 "polo":("Grafit póló","Egyenes szabású grafit póló, kis mellkasi emblémával.","tee"),
 "sapka":("Emblémás sapka","Hatpaneles fekete sapka, ezüst-piros emblémával.","cap"),
 "egerpad":("Grafit egérpad","Széles textil egérpad, piros szegéllyel és sarokemblémával.","desk"),
 "matrica":("Matricaszett","A körjel három változata: színes, monokróm és piros kontúros.","stickers"),
 "jelveny":("Fémjelvény","Kör alakú, ezüst-piros emblémás kitűző.","pin"),
 "bogre":("Matt fekete bögre","Fekete kerámiabögre, színes körjellel.","mug"),
 "aszi-pluss":("Aszi-plüss","Grafitszürke figura, puha headsettel és hímzett pixelszemekkel.",None),
}

def withclass(c): return 'contains(concat(" ",normalize-space(@class)," ")," '+c+' ")'
def first(doc,c): return doc.xpath('//*['+withclass(c)+']')[0]
def replace(target,markup): target.getparent().replace(target,html.fragment_fromstring(markup))
def image(el, name, alt):
 el.attrib.update({"src":A+"shop-photo-"+name+".webp", "width":("350" if name.endswith("-mark") else "619"),"height":("350" if name.endswith("-mark") else "619"),"alt":alt})

def update(doc,page):
 if page!="shop" and not page.startswith("shop/"): return
 body=doc.xpath("//body")[0]
 cls=body.get("class","").split()
 if "shop-edition" not in cls: body.set("class"," ".join([*cls,"shop-edition"]))
 head=doc.xpath("//head")[0]
 if not head.xpath('./link[@href="'+A+'shop-edition.css"]'):
  etree.SubElement(head,"link",rel="stylesheet",href=A+"shop-edition.css")
 for card in doc.xpath('//li['+withclass('catalog-card')+']'):
  a=card.xpath('./a')[0]
  sku=a.get('href').strip('/').split('/')[-1]
  title,detail,photo=PRODUCTS[sku]
  cover=a.xpath('./img')[0]
  if photo: image(cover,photo,"")
  else: cover.attrib.update({"width":"1000","height":"1000","alt":""})
  a.xpath('.//h3')[0].text=title
  label=a.xpath('.//p['+withclass('eyebrow')+']')[0]
  label.text=(label.text or '').split(' · ')[0]
  a.xpath('.//p[not('+withclass('eyebrow')+')]')[0].text=detail
 if page=="shop":
  mast=doc.xpath('//*['+withclass("shop-mast")+' or '+withclass("shop-campaign")+']')[0]
  replace(mast,f'''
  <section class="shop-campaign wrap" aria-labelledby="shop-heading">
   <div class="shop-campaign-art"><img src="{A}shop-photo-hero.webp"
    srcset="{A}shop-photo-hero-640.webp 640w, {A}shop-photo-hero.webp 1280w" sizes="(max-width: 700px) 100vw, 75vw"
    width="1280" height="853" alt="Fekete kapucnis pulóver és sapka, ezüst-piros körjellel" fetchpriority="high"></div>
   <div class="shop-campaign-copy"><p class="eyebrow">01 / Első kollekció</p><h1 id="shop-heading">Dark Depth<span>.</span></h1>
   <p class="lede">Fekete alap, ezüst-piros körjel. Ruhák és kiegészítők ugyanabból a kollekcióból.</p>
   <a class="btn" href="#kollekcio">A teljes kollekció</a>
   <p class="shop-disclaimer">Digitális termékkatalógus. A képek látványtervek, a termékek még nem rendelhetők.</p></div>
  </section>''')
  catalog=first(doc,"catalog")
  catalog.xpath('.//h2')[0].text='Dark Depth kollekció'
  catalog.xpath('.//*[@data-filter-status]')[0].text='8 termékterv'
  catalog.xpath('.//p['+withclass('eyebrow')+']')[0].text='Ruházat · kiegészítők · setup'
  for el in head.xpath('./meta[@property="og:image"]'):
   el.set("content","https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev"+A+"shop-photo-hero.webp")
 else:
  sku=page.split("/")[-1]; title,detail,photo=PRODUCTS[sku]
  copy=first(doc,"merch-copy")
  h1=copy.xpath(".//h1")[0]; h1.clear(keep_tail=True); h1.set("id","merch-title"); h1.text=title
  if photo:
   if sku=="kapucnis":
    image(doc.xpath('//*[@id="hood-front"]/img')[0],photo,"Fekete kapucnis pulóver elölről, kis emblémával")
    image(doc.xpath('//*[@id="hood-back"]/img')[0],"hoodie-back","A fekete pulóver háta, nagy körjellel")
    image(doc.xpath('//*[@id="hood-mark"]//img')[0],"hoodie-mark","Az ezüst-piros körjel és a pulóver anyaga közelről")
    for p in copy.xpath('./p['+withclass('lede')+']'): p.text="Kis jel elöl, nagy hátprint."
    note=copy.xpath('./p[not(@class)]')
    if note: note[0].text="Grafitfekete alap, kenguruzseb és ezüst-piros embléma. Sem elöl, sem hátul nincs névfelirat."
    gallery=first(doc,"merch-gallery")
    for old in gallery.xpath('./noscript'): old.getparent().remove(old)
    gallery.append(html.fragment_fromstring(f'<noscript><p><a href="{A}shop-photo-hoodie-back.webp">Hátulnézet</a> · <a href="{A}shop-photo-hoodie-mark.webp">Logó közelről</a></p></noscript>'))
   else:
    main=doc.xpath("//main")[0]
    image(main.xpath('.//figure//img')[0],photo,detail)
   for el in head.xpath('./meta[@property="og:image"]'):
    el.set("content","https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev"+A+"shop-photo-"+photo+".webp")
  else:
   feat=doc.xpath('//main//figure//img')[0];feat.attrib.update({"width":"1000","height":"1000","alt":detail})
  for el in head.xpath('./title'): el.text=title+" | SANCI Shop"
  for el in head.xpath('./meta[@name="description" or @property="og:description"]'):el.set("content",detail+" Digitális termékterv.")
  for el in head.xpath('./meta[@property="og:title"]'):el.set("content",title+" | SANCI Shop")

if __name__=="__main__":
 directory=Path(sys.argv[1])
 for page in ("shop",*("shop/"+k for k in PRODUCTS)):
  path=directory/(page+".page")
  doc=html.fromstring(path.read_bytes(),parser=html.HTMLParser(encoding="UTF-8"))
  update(doc,page)
  path.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
