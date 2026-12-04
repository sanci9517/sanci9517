"""Generate compact primary navigation and meaningful local subpage navigation."""
from pathlib import Path
import sys
from lxml import etree, html
from community import TIKTOK

ASSET = "/assets/sanci-v3"
ITEMS = (
 ("/","Főoldal","home"), ("/adasrend/","Adásrend","calendar"),
 ("/twitch/","Twitch","twitch"),
 ("/youtube/","YouTube","youtube"), ("/tiktok/","TikTok","tiktok"),
 ("/kozosseg/","Közösség","team"), ("/jatekter/","Közös játék","game"),
 ("/nyeremenyjatek/","Nyereményjáték","gift"), ("/huseg/","Hűség","star"),
 ("/naplo/","Napló","book"), ("/musorok/","Műsorok","play"),
 ("/shop/","Shop","shop"),
 ("/rolam/","Rólam","user"), ("/egyuttmukodes/","Együttműködés","partners"),
 ("/kapcsolat/","Kapcsolat","mail"),
)
INDEX = {url: (url,label,name) for url,label,name in ITEMS}
PRIORITIES = ("/adasrend/","/shop/")
CHANNELS = ("/twitch/","/youtube/","/tiktok/")
PRIMARY = (PRIORITIES[0],*CHANNELS,PRIORITIES[1])
MORE = ("/kozosseg/","/naplo/","/rolam/","/kapcsolat/")
FAMILIES = (
 ("Közösségi programok", ("/kozosseg/","/jatekter/","/nyeremenyjatek/","/huseg/")),
 ("Bemutatkozás és műsorok", ("/rolam/","/musorok/")),
 ("Kapcsolat és együttműködés", ("/kapcsolat/","/egyuttmukodes/")),
)
PARENTS = {child: routes[0] for _,routes in FAMILIES for child in routes[1:]}
TIKTOK_DESCRIPTION = "Rövid jelenetek és adáspillanatok. A videókat a TikTok-profilomon találod."

def icon(name):
 return (f'<svg class="nav-glyph" viewBox="0 0 24 24" width="24" height="24" '
         f'aria-hidden="true" focusable="false"><use href="{ASSET}/nav-icons.svg#{name}"></use></svg>')

def link(item, page, cls=""):
 url, label, name = item
 current = "/" + page + "/" if page else "/"
 state = (' aria-current="page"' if url == current else
          ' data-nav-section="current"' if url != "/" and (current.startswith(url) or PARENTS.get(current) == url) else '')
 return f'<a href="{url}"{cls}{state}>{icon(name)}<span>{label}</span></a>'

def update_shell(doc, page):
 header = doc.xpath("//header[@id='top']")[0]
 primary = header.xpath(".//nav[contains(@class,'primary-v3')]")[0]
 primary.attrib["aria-label"] = "Gyorselérés"
 primary[:] = [html.fragment_fromstring(link(INDEX[url],page)) for url in PRIMARY]
 tools = header.xpath(".//div[contains(@class,'navtools-v3')]")[0]
 agenda = html.fragment_fromstring(link(INDEX['/adasrend/'],page,' class="mobile-agenda"'))
 tools.replace(tools.xpath("./a[contains(@class,'mobile-agenda')]")[0], agenda)
 for old in tools.xpath("./a[contains(concat(' ',normalize-space(@class),' '),' mobile-shop ')]"):
  tools.remove(old)
 agenda.addnext(html.fragment_fromstring(link(INDEX['/shop/'],page,' class="mobile-shop"')))
 nav = header.xpath(".//nav[@id='sanci-directory']")[0]
 nav.set("aria-label","Oldalak és csatornák")
 ul = etree.Element("ul", attrib={"class":"nav-directory-list", "role":"list"})
 for url in (*PRIORITIES,*CHANNELS,*MORE):
  li = etree.SubElement(ul,"li")
  li.append(html.fragment_fromstring(link(INDEX[url],page)))
 nav[:] = [ul]
 nav.text = None
 head = doc.xpath("//head")[0]
 sheets=head.xpath(f"./link[starts-with(@href,'{ASSET}/desktop.css')]")
 if sheets:
  sheets[0].set("href",f"{ASSET}/desktop.css?v=center1")
 else:
  etree.SubElement(head,"link",rel="stylesheet",href=f"{ASSET}/desktop.css?v=center1")
 for script in head.xpath(f"./script[starts-with(@src,'{ASSET}/release.js')]"):
  script.set("src",f"{ASSET}/release.js?v=center1")
def update_context(doc,page):
 main = doc.xpath("//main")[0]
 for old in main.xpath("./nav[contains(concat(' ',normalize-space(@class),' '),' subnav-v3 ') or contains(concat(' ',normalize-space(@class),' '),' participate-nav ')]"):
  main.remove(old)
 current = "/" + page + "/" if page else "/"
 for label, routes in FAMILIES:
  if current not in routes:
   continue
  links = ''.join(f'<li>{link(INDEX[u],page)}</li>' for u in routes)
  bar = html.fragment_fromstring(f'<nav class="wrap subnav-v3" aria-label="{label}"><ul role="list">{links}</ul></nav>')
  main.insert(0,bar)
  break

def update(doc,page):
 update_shell(doc,page)
 if not page:
  for a in doc.xpath("//div[@class='channel-strip-links']/a"):
   name = a.xpath("./span/strong")[0].text
   if not a.xpath("./svg"):
    a.insert(0,html.fragment_fromstring(icon(name.lower())))
   if name == "TikTok":
    a.attrib.update({"href":TIKTOK, "aria-label":"TikTok: SANCI profil"})
    a.xpath(".//*[@class='channel-label']")[0].text = "Rövid jelenetek"
  deck = doc.xpath("//section[@id='friss']")[0]
  card = deck.xpath(".//article[@id='kiemelt-klip']//div[@class='story-copy']")
  source = "https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa"
  if card and not card[0].xpath("./a"):
   card[0].append(html.fragment_fromstring(f'<a href="{source}" class="story-cta">Megnyitás a Twitchen</a>'))
 if page == "tiktok":
  intro = doc.xpath("//main//*[contains(@class,'release-section')]")[0]
  intro.xpath("./p[@class='lede']")[0].text = TIKTOK_DESCRIPTION
  for a in intro.xpath("./a"):
   intro.remove(a)
  intro.append(html.fragment_fromstring(f'<a class="btn" href="{TIKTOK}">Megnézem a TikTok-profilt</a>'))

if __name__ == "__main__":
 root = Path(sys.argv[1])
 for f in sorted(root.rglob("*.page")):
  page = "" if f.stem == "home" else f.relative_to(root).with_suffix("").as_posix()
  doc = html.fromstring(f.read_bytes(), parser=html.HTMLParser(encoding="UTF-8"))
  update_shell(doc,page)
  update_context(doc,page)
  f.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
