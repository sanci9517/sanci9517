"""Public routes from the SANCI edition that help visitors find their next action."""
from pathlib import Path
import sys
from lxml import etree, html

A="/assets/sanci-v3/"
VISIBLE={"kozosseg","videok"}
CLIP="https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa"
PROGRAMS=(
 ("01","/jatekter/","Közös játék","A nézői körök menete: mikor és hogyan szállhatsz be a Twitch chaten."),
 ("02","/nyeremenyjatek/","Nyereményjáték","Itt találod az induló játékot, annak szabályait és később az eredményt."),
 ("03","/huseg/","Hűség","Hol gyűlnek a Twitch-pontok, és mit kérhetnél értük egy adásban?"),
)

def update(doc,page):
 if page not in VISIBLE:return
 head=doc.xpath("//head")[0]
 if not head.xpath('./link[@href="'+A+'discovery.css"]'):
  etree.SubElement(head,"link",rel="stylesheet",href=A+"discovery.css")
 if page=="kozosseg":
  main=doc.xpath("//main")[0]
  for old in main.xpath('//*[@id="kozossegi-programok"]'):
   old.getparent().remove(old)
  for old in main.xpath('.//a[@href="/jatekter/"]'):
   old.getparent().remove(old)
  cards="".join(f'<li><a href="{url}"><span class="program-index" aria-hidden="true">{i}</span><div><h3>{name}</h3><p>{copy}</p></div><span class="program-arrow" aria-hidden="true">→</span></a></li>' for i,url,name,copy in PROGRAMS)
  rail=html.fragment_fromstring(f'''
  <section class="wrap section program-directory" id="kozossegi-programok" aria-labelledby="program-directory-title">
   <p class="eyebrow">Közösségi programok</p><h2 id="program-directory-title">Amikor te is beszállnál.</h2>
   <ul class="program-directory-links">{cards}</ul>
  </section>''')
  before=main.xpath('./section[contains(concat(" ",normalize-space(@class)," ")," community ")]')[0]
  main.insert(main.index(before),rail)
 else:
  section=doc.xpath('//*[@aria-labelledby="video-pick"]')[0]
  if not section.xpath('.//a[@href="'+CLIP+'"]'):
   section.xpath('./div')[0].append(html.fragment_fromstring(f'<a class="textlink clip-original" href="{CLIP}">Megnézem a Twitchen</a>'))

if __name__=="__main__":
 directory=Path(sys.argv[1])
 for page in sorted(VISIBLE):
  file=directory/(page+".page")
  doc=html.fromstring(file.read_bytes(),parser=html.HTMLParser(encoding="UTF-8"))
  update(doc,page)
  file.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
