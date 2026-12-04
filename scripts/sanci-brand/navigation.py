"""Generate one flat public disclosure and the labelled SANCI shortcuts."""
from pathlib import Path
import sys
from lxml import etree, html
from community import TIKTOK

ASSET = "/assets/sanci-v3"
ITEMS = (
 ("/","Főoldal","home"), ("/adasrend/","Adásrend","calendar"),
 ("/videok/","Videók","video"), ("/twitch/","Twitch","twitch"),
 ("/youtube/","YouTube","youtube"), ("/tiktok/","TikTok","tiktok"),
 ("/kozosseg/","Közösség","team"), ("/jatekter/","Közös játék","game"),
 ("/nyeremenyjatek/","Nyereményjáték","gift"), ("/huseg/","Hűség","star"),
 ("/naplo/","Napló","book"), ("/musorok/","Műsorok","play"),
 ("/shop/","Shop","shop"),
 ("/rolam/","Rólam","user"), ("/egyuttmukodes/","Együttműködés","partners"),
 ("/kapcsolat/","Kapcsolat","mail"),
)
SHORTCUTS = (1, 2, 6, 13)
TIKTOK_DESCRIPTION = "Rövid jelenetek és adáspillanatok. A videókat a TikTok-profilomon találod."

def icon(name):
 return (f'<svg class="nav-glyph" viewBox="0 0 24 24" width="24" height="24" '
         f'aria-hidden="true" focusable="false"><use href="{ASSET}/nav-icons.svg#{name}"></use></svg>')

def link(item, page, cls=""):
 url, label, name = item
 current = "/" + page + "/" if page else "/"
 state = (' aria-current="page"' if url == current else
          ' data-nav-section="current"' if url != "/" and current.startswith(url) else '')
 return f'<a href="{url}"{cls}{state}>{icon(name)}<span>{label}</span></a>'

def update(doc, page):
 header = doc.xpath("//header[@id='top']")[0]
 primary = header.xpath(".//nav[contains(@class,'primary-v3')]")[0]
 primary.attrib["aria-label"] = "Gyorselérés"
 primary[:] = [html.fragment_fromstring(link(ITEMS[i],page)) for i in SHORTCUTS]
 tools = header.xpath(".//div[contains(@class,'navtools-v3')]")[0]
 agenda = html.fragment_fromstring(link(ITEMS[1],page,' class="mobile-agenda"'))
 tools.replace(tools.xpath("./a[contains(@class,'mobile-agenda')]")[0], agenda)
 nav = header.xpath(".//nav[@id='sanci-directory']")[0]
 nav.set("aria-label","Minden oldal")
 ul = etree.Element("ul", attrib={"class":"nav-directory-list", "role":"list"})
 for item in ITEMS:
  li = etree.SubElement(ul,"li")
  li.append(html.fragment_fromstring(link(item,page)))
 nav[:] = [ul]
 nav.text = None
 head = doc.xpath("//head")[0]
 if not head.xpath(f"./link[@href='{ASSET}/desktop.css']"):
  etree.SubElement(head,"link",rel="stylesheet",href=f"{ASSET}/desktop.css")
 if not page:
  for a in doc.xpath("//div[@class='channel-strip-links']/a"):
   name = a.xpath("./span/strong")[0].text
   if not a.xpath("./svg"):
    a.insert(0,html.fragment_fromstring(icon(name.lower())))
   if name == "TikTok":
    a.attrib.update({"href":TIKTOK, "aria-label":"TikTok: SANCI profil"})
    a.xpath(".//*[@class='channel-label']")[0].text = "Rövid jelenetek"
  deck = doc.xpath("//section[@id='friss']")[0]
  card = deck.xpath(".//article[@id='kiemelt-klip']//div[@class='story-copy']")[0]
  source = "https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa"
  if not card.xpath("./a"):
   card.append(html.fragment_fromstring(f'<a href="{source}" class="story-cta">Megnyitás a Twitchen</a>'))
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
  update(doc,page)
  if page == "tiktok":
   desc = doc.xpath("//main//p[@class='lede']")[0].text
   for m in doc.xpath("//meta[@name='description' or @property='og:description']"):
    m.set("content",desc)
  f.write_bytes(etree.tostring(doc,method="html",encoding="UTF-8",doctype="<!doctype html>"))
