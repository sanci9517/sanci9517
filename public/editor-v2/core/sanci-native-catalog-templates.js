/* SANCI-owned, declarative shop/merch and journal article templates.
 * Content and assets transcribed from the corresponding _sanci-v3-pages.
 * No fetching, HTML injection, commerce checkout or production mutation. */
const PRODUCTS = [
  {
    "key": "kapucnis",
    "category": "ruhazat",
    "label": "Kapucnis pulcsi",
    "title": "Kapucnis pulóver",
    "summary": "Fekete pulóver, kis mellkasi emblémával és nagyobb jellel a hátán.",
    "description": "Fekete pulóver, kis mellkasi emblémával és nagyobb jellel a hátán. Digitális termékterv.",
    "eyebrow": "SANCI Shop / első darab",
    "lede": "Kis jel elöl, nagy hátprint.",
    "copy": "Grafitfekete alap, kenguruzseb és ezüst-piros embléma. Sem elöl, sem hátul nincs névfelirat.",
    "noteTitle": "Nem a méretcímke a lényeg.",
    "note": "A kész pulóveren mérjük le a szélességet és a hosszt. A centis adatokat majd össze tudod hasonlítani egy olyan pulcsival, ami most is jól áll rajtad.",
    "facts": [
      [
        "Szín",
        "Grafitfekete"
      ],
      [
        "Méret / változat",
        "S–XXL"
      ],
      [
        "Logó és részletek",
        "Kis elülső és nagy hátsó SANCI-logó"
      ],
      [
        "Tervezett kivitel",
        "Vastagabb pulcsianyag, hímzés elöl, próba­nyomat hátul"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-hoodie-front.webp",
    "alt": "Fekete kapucnis pulóver elölről, kis emblémával",
    "related": [
      "polo",
      "sapka",
      "matrica"
    ]
  },
  {
    "key": "polo",
    "category": "ruhazat",
    "label": "Póló",
    "title": "Grafit póló",
    "summary": "Egyenes szabású grafit póló, kis mellkasi emblémával.",
    "description": "Egyenes szabású grafit póló, kis mellkasi emblémával. Digitális termékterv.",
    "eyebrow": "Ruházat / Dark Depth",
    "lede": "A visszafogottabb darab, mellkasi logóval.",
    "copy": "Elöl egy kisebb SANCI-logó. A többit nem kell teleírni. A szabást és a címkét a próbadarabon ellenőrizzük.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Szabás, centiben mért szélesség és hossz, anyagösszetétel, mosási próba.",
    "facts": [
      [
        "Szín",
        "Fekete"
      ],
      [
        "Méret / változat",
        "S–XXL"
      ],
      [
        "Logó és részletek",
        "Mellkasi SANCI-logó"
      ],
      [
        "Tervezett kivitel",
        "Pamut póló, szitanyomat vagy transzfer próba"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-tee.webp",
    "alt": "Egyenes szabású grafit póló, kis mellkasi emblémával.",
    "related": [
      "kapucnis",
      "sapka",
      "jelveny"
    ]
  },
  {
    "key": "sapka",
    "category": "kiegeszitok",
    "label": "Sapka",
    "title": "Emblémás sapka",
    "summary": "Hatpaneles fekete sapka, ezüst-piros emblémával.",
    "description": "Hatpaneles fekete sapka, ezüst-piros emblémával. Digitális termékterv.",
    "eyebrow": "Kiegészítők / Dark Depth",
    "lede": "Fekete alap, ezüst és piros előlap.",
    "copy": "Fekete napellenző, elöl a jel. Hímzett mintát próbálnék hozzá; a szálak és a részletek méretét a gyártási minta fogja megmutatni.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Fejkörfogat-tartomány, záródás és a hímzett minta olvashatósága.",
    "facts": [
      [
        "Szín",
        "Grafit"
      ],
      [
        "Méret / változat",
        "Állítható"
      ],
      [
        "Logó és részletek",
        "Elülső hímzett SANCI-jel"
      ],
      [
        "Tervezett kivitel",
        "Hatpaneles sapka, próbahímzéssel"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-cap.webp",
    "alt": "Hatpaneles fekete sapka, ezüst-piros emblémával.",
    "related": [
      "kapucnis",
      "jelveny",
      "matrica"
    ]
  },
  {
    "key": "egerpad",
    "category": "setup",
    "label": "Setup",
    "title": "Grafit egérpad",
    "summary": "Széles textil egérpad, piros szegéllyel és sarokemblémával.",
    "description": "Széles textil egérpad, piros szegéllyel és sarokemblémával. Digitális termékterv.",
    "eyebrow": "Setup / Dark Depth",
    "lede": "Sötét pálya, szabadon hagyott közepe.",
    "copy": "A grafika két oldalra kerül, hogy középen ne versenyezzen semmi a billentyűzettel és az egérrel. A felületet és a varrást a próbadarabon választanám ki.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Pontos méret és vastagság, felület, csúszásgátlás és széleldolgozás.",
    "facts": [
      [
        "Szín",
        "Fekete / piros"
      ],
      [
        "Méret / változat",
        "900 × 400 mm"
      ],
      [
        "Logó és részletek",
        "SANCI-logó a jobb alsó sarokban"
      ],
      [
        "Tervezett kivitel",
        "Textil felület, varrott szél"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-desk.webp",
    "alt": "Széles textil egérpad, piros szegéllyel és sarokemblémával.",
    "related": [
      "bogre",
      "matrica",
      "aszi-pluss"
    ]
  },
  {
    "key": "matrica",
    "category": "kiegeszitok",
    "label": "Matricacsomag",
    "title": "Matricaszett",
    "summary": "A körjel három változata: színes, monokróm és piros kontúros.",
    "description": "A körjel három változata: színes, monokróm és piros kontúros. Digitális termékterv.",
    "eyebrow": "Kiegészítők / Dark Depth",
    "lede": "Három eltérő jel egy csomagban.",
    "copy": "A teljes SANCI-logó, a kör alakú jel és egy kis „Egy kör még.” felirat. A ragasztót és a felületet külön ki kell próbálni.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Darabok mérete, a ragasztó nyoma és a felület tartóssága.",
    "facts": [
      [
        "Szín",
        "Ezüst / piros"
      ],
      [
        "Méret / változat",
        "3 darab"
      ],
      [
        "Logó és részletek",
        "Teljes logó, körjel és felirat"
      ],
      [
        "Tervezett kivitel",
        "Matt matrica, ragasztási próba"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-stickers.webp",
    "alt": "A körjel három változata: színes, monokróm és piros kontúros.",
    "related": [
      "jelveny",
      "egerpad",
      "aszi-pluss"
    ]
  },
  {
    "key": "jelveny",
    "category": "kiegeszitok",
    "label": "Fémjelvény",
    "title": "Fémjelvény",
    "summary": "Kör alakú, ezüst-piros emblémás kitűző.",
    "description": "Kör alakú, ezüst-piros emblémás kitűző. Digitális termékterv.",
    "eyebrow": "Kiegészítők / Dark Depth",
    "lede": "Ezüst SANCI-logó, piros perem. Táskára vagy dzsekire.",
    "copy": "A teljes SANCI-logó egy sötétezüst fémjelvényen, vékony vörös kerettel. A rögzítés hátulra kerül, hogy elöl semmi ne takarja a jelet.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Olvasható marad-e a logó, nem éles-e a perem, és stabilan zár-e a hátlap.",
    "facts": [
      [
        "Szín",
        "Sötétezüst / vörös"
      ],
      [
        "Méret / változat",
        "32 mm"
      ],
      [
        "Logó és részletek",
        "Eredeti SANCI-logó, vörös kontúr"
      ],
      [
        "Tervezett kivitel",
        "Zománcozott fém, hátul záródó rögzítés"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-pin.webp",
    "alt": "Kör alakú, ezüst-piros emblémás kitűző.",
    "related": [
      "sapka",
      "matrica",
      "kapucnis"
    ]
  },
  {
    "key": "bogre",
    "category": "setup",
    "label": "Kerámia bögre",
    "title": "Matt fekete bögre",
    "summary": "Fekete kerámiabögre, színes körjellel.",
    "description": "Fekete kerámiabögre, színes körjellel. Digitális termékterv.",
    "eyebrow": "Setup / Dark Depth",
    "lede": "Matt fekete bögre a hosszabb estékhez.",
    "copy": "Az eredeti SANCI-logó az egyik oldalon. A fül mellett egy piros vonal marad; a másik oldal üres.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Kényelmes-e a fül, milyen a nyomat a matt felületen és mit bír a mosási próba.",
    "facts": [
      [
        "Szín",
        "Matt fekete / ezüst"
      ],
      [
        "Méret / változat",
        "330 ml"
      ],
      [
        "Logó és részletek",
        "Ezüst SANCI-logó, piros vonal"
      ],
      [
        "Tervezett kivitel",
        "Kerámia, matt fekete külső"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "shop-photo-mug.webp",
    "alt": "Fekete kerámiabögre, színes körjellel.",
    "related": [
      "egerpad",
      "matrica",
      "aszi-pluss"
    ]
  },
  {
    "key": "aszi-pluss",
    "category": "figurak",
    "label": "Plüssfigura",
    "title": "Aszi-plüss",
    "summary": "Grafitszürke figura, puha headsettel és hímzett pixelszemekkel.",
    "description": "Grafitszürke figura, puha headsettel és hímzett pixelszemekkel. Digitális termékterv.",
    "eyebrow": "Figurák / Dark Depth",
    "lede": "A grafitszürke kő duótárs, piros szélű kapucniban.",
    "copy": "Aszi, az avatárom, puha változatban. A kövecs formáját, a kapucnit, a lapos headsetet mikrofonnal és a mosolygós, törtfehér pixelszemeket tartottam meg. A szem és a mosoly hímzés lenne, a headset pedig nem levehető kemény műanyag, hanem a figurához varrt puha rátét.",
    "noteTitle": "Mit ellenőrzünk a mintán?",
    "note": "Az avatár arányai, a hímzett arc olvashatósága, a rávarrt kapucni és headset tartóssága.",
    "facts": [
      [
        "Szín",
        "Grafit / fekete / piros"
      ],
      [
        "Méret / változat",
        "Kb. 23 cm"
      ],
      [
        "Logó és részletek",
        "Hímzett arc, kis SANCI-jelölés terve"
      ],
      [
        "Tervezett kivitel",
        "Puha plüss, varrott kapucni és headset"
      ],
      [
        "Készlet",
        "Nincs valódi készlet · csak látványterv"
      ]
    ],
    "image": "aszi-pluss.webp",
    "alt": "Grafitszürke figura, puha headsettel és hímzett pixelszemekkel.",
    "related": [
      "egerpad",
      "bogre",
      "matrica"
    ]
  }
];

const ARTICLES = [
  {
    "key": "duo-jelzes",
    "label": "Fortnite · Duó",
    "title": "Három mondat duóban.",
    "intro": "A társad nem ugyanazt látja, amit te. Az a jó jelzés, amelyiktől tudja, mit csináljon a következő pár másodpercben.",
    "sections": [
      [
        "„Ketten vannak a tetőn.”",
        "A „vigyázz” önmagában kevés. Mondd meg, hányan vannak és hol. Ha nem biztos, hogy ugyanazt a helyet nézitek, jelöld meg a játékban."
      ],
      [
        "„Várj, nincs még rálátásom.”",
        "Ha neked tiszta a lövés, attól még a társad lehet, hogy fedezék mögött áll. Egy rövid visszajelzéssel elkerülhető, hogy ketten induljatok két külön harcba."
      ],
      [
        "„Most vissza.”",
        "Ha változik a terv, mondd ki rögtön. A meccs után el lehet mondani, miért; közben a következő közös lépés számít."
      ]
    ]
  },
  {
    "key": "egy-valtoztatas",
    "label": "Játék · Napló",
    "title": "Egy változtatás.\nHárom kör.",
    "intro": "Könnyű minden rossz meccs után mást hibáztatni. A következő körre legyen egy döntés, amin tényleg tudsz változtatni.",
    "sections": [
      [
        "Válassz valamit, amit észreveszel.",
        "Nem az a feladat, hogy háromszor nyerj. Lehet a kérdés ennyi: megnéztem a kijáratot, mielőtt belementem egy harcba? Volt tervem a következő két lépésre? Kártyajátékban el tudtam mondani magamnak, miért most használom el ezt a lapot?"
      ],
      [
        "Az első kör az alap, nem a bizonyíték.",
        "Az elsőben csak vedd észre, mi történik. A másodikban próbálj ki egy másik megoldást. A harmadikban nézd meg, át tudod-e vinni másik helyzetbe. Ne cseréld közben a fél beállításodat: akkor a végén azt sem tudod, mi segített."
      ],
      [
        "Az adás végén egy mondat elég.",
        "Mi marad a következő alkalomra? Ha azt tudod mondani, hogy hamarabb néztél kiutat, vagy nem lőtted el túl korán a jó lapot, van mire visszaemlékezni. A többit nem kell egy este alatt megjavítani."
      ]
    ]
  },
  {
    "key": "harom-masodperc",
    "label": "Videóvágás · Napló",
    "title": "Az első három\nmásodperc.",
    "intro": "A néző nem látta a meccs elejét. Adj neki egy kapaszkodót, mielőtt megtörténik az, ami miatt kivágtad a jelenetet.",
    "sections": [
      [
        "Kezdj ott, ahol kiderül, mi a tét.",
        "Válassz egy mondatot vagy képkockát, ami megmagyarázza a helyzetet. Két ember maradt? Egyetlen lap fordíthat? Már a képen legyen érthető, mire érdemes figyelni."
      ],
      [
        "Ne vágd el a reakciót.",
        "A jó pillanat nem mindig az eredményjelző. Sokszor az teszi a klipet sajátoddá, amit mondasz utána, vagy az a kis csend, amikor te sem hiszed el, mi történt."
      ],
      [
        "Próbáld ki először hang nélkül.",
        "Ha így sem érthető, mi változott, előbb igazíts a kezdésen vagy adj egy rövid feliratot. Nem kell öt effekt. Egy tiszta nyitás és egy jó befejezés többet ér."
      ]
    ]
  },
  {
    "key": "hearthstone-elso-pakli",
    "label": "Hearthstone · Napló",
    "title": "Egy pakli, több parti.",
    "intro": "Kezdőként könnyű a paklit lecserélni, amikor kikapsz. Attól viszont nem derül ki, mi történt az előző partiban.",
    "sections": [
      [
        "Az első kéz már egy döntés.",
        "Mielőtt lapot cserélsz, nézd meg, mit tudsz tényleg kijátszani az első két körben. Egy erős, drága lap lehet jó később, de nem segít, ha addig csak passzolsz."
      ],
      [
        "Az asztalt nézd, ne csak a sebzést.",
        "Mielőtt az ellenfél hősét ütnéd, nézd meg, mi marad előtte a következő körre. Ha egy lényét most leszeded, lehet, hogy több sebzést spórolsz, mint amennyit most be tudnál vinni."
      ],
      [
        "Vesztes partiból is maradjon egy kérdés.",
        "Volt olyan lap, amit két körrel korábban kellett volna kijátszani? Ha több partiban is ugyanaz a lap marad a kezedben, nézd meg, mikor volna jó letenni. Csak utána érdemes eldönteni, hogy cseréled-e."
      ]
    ]
  },
  {
    "key": "indie-elso-este",
    "label": "Játékok · Napló",
    "title": "Az első este egy új játékban.",
    "intro": "Nem kell rögtön végigjátszani valamit. Nekem elsőre az számít, hogy eszembe jut-e másnap egy hely, ahová visszamennék.",
    "sections": [
      [
        "Mit tanít az első pálya?",
        "Szeretem, amikor az első szoba nem egy beállításlista. Legyen benne egy ugrás, egy ajtó, valami, amit ki tudok próbálni. Abból hamar kiderül, hogy jó érzés-e egyáltalán mozogni benne."
      ],
      [
        "Van kedvem letérni?",
        "Ha a fő út mellett látok egy erdőt, egy lezárt lépcsőt vagy egy fura alakot, hadd menjek oda. Egyetlen ilyen részlet többet ér, mint tíz jel, ami mind ugyanarra terel."
      ],
      [
        "Miért indítanám el újra?",
        "Nem azért, mert már elkezdtem. Hanem mert ki akarok próbálni egy másik megközelítést, vagy még mindig nem tudom, mi van amögött az ajtó mögött. Ha adásban játszom, kíváncsi vagyok arra is, ti mit vettetek észre, amit én elsőre nem."
      ]
    ]
  }
];


const CATEGORY_LABELS = Object.freeze({
  ruhazat:'Ruházat',
  kiegeszitok:'Kiegészítők',
  setup:'Setup',
  figurak:'Figurák'
});
const HOODIE_IMAGES = [
  {file:'shop-photo-hoodie-front.webp',alt:'Fekete kapucnis pulóver elölről, kis emblémával',caption:'01 / 03 · Elöl',pickerLabel:'Elöl'},
  {file:'shop-photo-hoodie-back.webp',alt:'A fekete pulóver háta, nagy körjellel',caption:'02 / 03 · Hátul',pickerLabel:'Hátul'},
  {file:'shop-photo-hoodie-mark.webp',alt:'Az ezüst-piros körjel és a pulóver anyaga közelről',caption:'03 / 03 · Logó',pickerLabel:'Logó'}
];
const MERCH_IMAGES = [
  {file:'sanci-kapucni.webp',alt:'A fekete, kapucnis SANCI-pulcsi látványterve hátulról',caption:'Hátulnézet · látványterv',pickerLabel:'Teljes kép'},
  {file:'sanci-kapucni-logo.webp',alt:'A háton lévő SANCI-logó nagyított részlete',caption:'Ugyanaz a látványterv, közelebbről',pickerLabel:'Logó közelről'}
];
const NOT_FOR_SALE = 'Látványterv · még nem rendelhető';
const CATALOG_NOTICE = 'Digitális termékkatalógus. A képek látványtervek, a termékek még nem rendelhetők.';
const MEASURE_QUESTION = 'Hogyan mérjem le a saját pulcsimat?';
const MEASURE_ANSWER = 'Fektesd le, ne húzd meg. Mérd meg hónaljtól hónaljig, majd a vállától az aljáig. A végleges terméknél ugyanezeket a méreteket jelöljük.';

// Keep the source site's original composition in ordinary Inspector-editable
// primitives. No copied HTML or route-specific renderer CSS is needed.
export function catalogTemplates({ASSET, h, p, section, image}) {
  const productMap = new Map(PRODUCTS.map(product=>[product.key,product]));
  const anchor=(spec,id)=>({...spec,accessibility:{id}});
  const ink='#f7f3f5', muted='#c0bbc4', pink='#ff8194';
  const rail={width:'100%',maxWidth:'1240px',margin:'0 auto',minWidth:'0',minHeight:'0'};
  const flow={display:'flex',flexDirection:'column',alignItems:'stretch',gap:'12px',minWidth:'0',minHeight:'0'};
  const border=color=>({borderWidth:'1px',borderStyle:'solid',borderColor:color});
  const cut=(name,color)=>section(name,[],{width:'100%',height:'1px',minHeight:'1px',backgroundColor:color});
  const title=(name,text,level=1,style={},responsive={})=>h(name,text,level,{
    fontFamily:'Bricolage Grotesque',fontSize:level===1?'clamp(3rem, 6.3vw, 6.1rem)':'clamp(2rem, 4vw, 4rem)',
    fontWeight:'800',color:ink,letterSpacing:level===1?'-0.08em':'-0.055em',lineHeight:level===1?'0.95':'1.04',
    margin:'0',overflowWrap:'anywhere',...style
  },responsive);
  const copy=(name,text,style={})=>p(name,text,{fontFamily:'Inter',fontSize:'16px',fontWeight:'400',lineHeight:'1.6',color:muted,margin:'0',...style});
  const lead=(name,text,style={})=>copy(name,text,{fontSize:'clamp(1rem, 1.6vw, 1.26rem)',lineHeight:'1.63',color:'#ddd5df',...style});
  const eyebrow=(name,text,style={})=>copy(name,text,{color:pink,fontSize:'13px',fontWeight:'700',letterSpacing:'0.13em',lineHeight:'1.4',textTransform:'uppercase',...style});
  const textLink=(name,text,href,style={},ariaLabel='')=>({type:'link',name,props:{text,href,target:'_self',...(ariaLabel?{ariaLabel}:{})},style:{
    display:'flex',alignItems:'center',alignSelf:'flex-start',width:'auto',fontFamily:'Inter',fontSize:'16px',fontWeight:'700',lineHeight:'1.4',
    color:'#ffc8d4',backgroundColor:'transparent',padding:'8px 0',minHeight:'44px',textDecoration:'underline',...style}});
  const primary=(name,text,href)=>textLink(name,text,href,{
    padding:'11px 16px',borderRadius:'4px',minHeight:'46px',fontSize:'15px',backgroundColor:'#fa536c',color:'#11090d',textDecoration:'none'
  });
  const grid=(name,children,columns,tablet=columns,mobile='minmax(0, 1fr)',style={},responsive={})=>section(name,children,
    {...rail,display:'grid',gridTemplateColumns:columns,gap:'18px',alignItems:'stretch',...style},
    {tablet:{gridTemplateColumns:tablet,...responsive.tablet},mobile:{gridTemplateColumns:mobile,gap:'14px',...responsive.mobile}});
  const productImage=(name,file,alt,props={},style={})=>image(name,ASSET+file,alt,{
    width:'100%',minWidth:'0',margin:'0',fontFamily:'Inter',fontSize:'14px',color:'#f1c8d3',overflow:'hidden',...style
  },{fit:'contain',ratio:'1 / 1',...props});
  const gallery=(label,items,ratio)=>({
    type:'carousel',name:label,
    props:{ariaLabel:label,ratio,slidePicker:true,pickerStyle:'pills',wrapNavigation:false,
      items:items.map(item=>({src:ASSET+item.file,alt:item.alt,caption:item.caption,pickerLabel:item.pickerLabel,fit:'contain'}))},
    style:{width:'100%',minWidth:'0',alignSelf:'flex-start',fontFamily:'Inter',color:'#f1c8d3',borderRadius:'14px',overflow:'hidden',...border('#54434e'),backgroundColor:'#211922'}
  });
  const faq=(label,question,answer)=>({type:'accordion',name:label,
    props:{ariaLabel:label,singleOpen:true,openFirst:false,items:[{title:question,text:answer}]},
    style:{width:'100%',minWidth:'0',maxWidth:'688px',fontFamily:'Inter',fontSize:'16px',color:ink}
  });
  const facts=(name,entries)=>grid(name,entries.map(([key,value])=>section(key,[
    copy(key+' · megnevezés',key,{color:'#ffb1c2',fontSize:'13px',fontWeight:'700',lineHeight:'1.4'}),
    copy(key+' · érték',value,{color:'#f8e6ec',lineHeight:'1.5',overflowWrap:'anywhere'})
  ],{...flow,gap:'4px',padding:'16px',backgroundColor:'#211920'})),
  'repeat(5, minmax(0, 1fr))','repeat(3, minmax(0, 1fr))','minmax(0, 1fr)',{
    gap:'1px',backgroundColor:'#604351',...border('#604351'),margin:'16px 0 0'
  },{mobile:{gap:'1px'}});
  const merchSpecs=(name,entries)=>section(name,entries.flatMap(([key,value])=>[
    cut(key+' · elválasztó','#4b3b48'),grid(key+' · adatsor',[
      copy(key+' · megnevezés',key,{color:'#dc96aa'}),copy(key+' · érték',value,{color:ink})
    ],'minmax(0, 1fr) minmax(0, 1.65fr)','minmax(0, 1fr) minmax(0, 1.65fr)','minmax(0, 1fr) minmax(0, 1.65fr)',{gap:'11px',padding:'12px 0'},{mobile:{gap:'11px'}})
  ]),{...flow,gap:'0',margin:'4px 0 0'});
  const productCard=(product)=>{
    // The true, visible link remains a direct child in the Layer tree. The
    // renderer can stretch its hit area over a verified passive card while
    // the Canvas still allows individual image/text/CTA selection.
    const action=textLink('Részletek: '+product.title,'Részletek ↗','/shop/'+product.key+'/',{
      color:'#ffc1d0',fontSize:'13px',padding:'5px 0',minHeight:'32px',margin:'0 18px 18px',textDecoration:'none'
    },'Részletek: '+product.title);
    action.props.linkStretched=true;
    action.responsive={tablet:{margin:'0 13px 13px'},mobile:{margin:'0 10px 10px'}};
    const node=section(product.title+' · kártya',[
      productImage(product.title+' · képe',product.image,'',{decorative:true,fit:'cover'},{backgroundColor:'#3a3839'}),
      section(product.title+' · kártyaszöveg',[
        eyebrow(product.title+' · kategóriacímke',product.label,{color:'#ffafc0',fontSize:'clamp(0.65rem, 1.1vw, 0.72rem)'}),
        title(product.title+' · terméknév',product.title,3,{fontSize:'clamp(1rem, 1.95vw, 1.65rem)',lineHeight:'1.12',letterSpacing:'-0.035em'}),
        copy(product.title+' · rövid leírás',product.summary,{fontSize:'clamp(0.82rem, 1.3vw, 0.92rem)',color:'#e3d8da',lineHeight:'1.4',margin:'6px 0 8px',overflowWrap:'anywhere'})
      ],{...flow,alignItems:'flex-start',flexGrow:'1',gap:'3px',padding:'18px 18px 0'},{tablet:{padding:'13px 13px 0'},mobile:{padding:'10px 10px 0'}}),
      action
    ],{...flow,gap:'0',padding:'0',height:'100%',position:'relative',borderRadius:'9px',overflow:'hidden',backgroundColor:'#1a181b',...border('#42363a')});
    return {...node,props:{...node.props,filterCategory:CATEGORY_LABELS[product.category]}};
  };
  const cards=(label,products)=>grid(label,products.map(productCard),'repeat(4, minmax(0, 1fr))','repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))',{
    gap:'18px',margin:'12px 0 0'
  },{tablet:{gap:'14px'},mobile:{gap:'8px'}});
  const catalogHeading=(name,text)=>title(name,text,2,{fontSize:'clamp(2rem, 4.6vw, 4.45rem)',letterSpacing:'-0.065em'});
  const block=(name,children,style={},responsive={})=>section(name,children,{...rail,...flow,...style},responsive);
  const routeNote=(name,children)=>block(name,[cut(name+' · elválasztó','#51404e'),...children],{
    gap:'12px',padding:'0 0 34px'
  },{mobile:{padding:'0 0 22px'}});

  function shop(){
    const catalogueGrid=cards('8 termékterv · kártyarács',PRODUCTS);
    const heroArt=image('Kollekció kampányképe',ASSET+'shop-photo-hero.webp','Fekete kapucnis pulóver és sapka, ezüst-piros körjellel',
      {width:'100%',height:'100%',minWidth:'0',overflow:'hidden',backgroundColor:'#252326'},{ratio:'4 / 3',fit:'cover',focalX:72,loading:'eager'});
    heroArt.responsive={mobile:{order:'-1',height:'auto'}};
    return [
      grid('Dark Depth · kollekció nyitóblokk',[
        section('Shop kampányszöveg',[
          eyebrow('Kollekciószám','01 / Első kollekció'),title('Kollekció címe','Dark Depth.',1,{fontSize:'clamp(2.6rem, 6.6vw, 6.7rem)',lineHeight:'0.98'}),
          lead('Kollekció rövid leírása','Fekete alap, ezüst-piros körjel. Ruhák és kiegészítők ugyanabból a kollekcióból.',{maxWidth:'420px',margin:'4px 0 6px'}),
          primary('A teljes kollekció','A teljes kollekció','#kollekcio'),copy('Vásárlási állapot',CATALOG_NOTICE,{fontSize:'14px',color:'#ddd3d5',maxWidth:'350px',lineHeight:'1.55'})
        ],{...flow,justifyContent:'center',alignSelf:'center',gap:'12px',padding:'56px 30px 56px 60px'},{tablet:{padding:'32px 20px 32px 35px'},mobile:{padding:'20px'}}),
        heroArt
      ],'minmax(0, 1.05fr) minmax(0, 1.25fr)','minmax(0, 1.05fr) minmax(0, 1.25fr)','minmax(0, 1fr)',{
        gap:'0',minHeight:'320px',backgroundColor:'#201c1e',borderRadius:'14px',overflow:'hidden',margin:'14px auto 0'
      },{mobile:{gap:'0',minHeight:'0',margin:'0 auto'}}),
      anchor(block('Dark Depth kollekció',[
        eyebrow('Termékkategóriák','Ruházat · kiegészítők · setup'),catalogHeading('Katalógus címe','Dark Depth kollekció'),
        {...catalogueGrid,props:{...catalogueGrid.props,filterEnabled:true,filterLabel:'Termékkategóriák',filterAllLabel:'Mind'}}
      ],{gap:'7px',padding:'30px 0 36px'},{mobile:{padding:'20px 0'}}),'kollekcio'),
      block('Aszi · kiemelt termékterv',[
        cut('Aszi · elválasztó','#553943'),grid('Aszi · kép és szöveg',[
          productImage('Aszi · kiemelt kép','aszi-pluss.webp','Aszi-plüss · látványterv',{fit:'cover'},{borderRadius:'12px',...border('#744c5b')}),
          section('Aszi · történet és részletek',[
            eyebrow('Aszi címkéje','ASZI / AZ AVATÁRTÓL A PLÜSSIG'),title('Aszi címe','Egy puha duótárs.',2),
            lead('Aszi ajánlója','A mosolygós szem marad. A grafitból plüss lesz, a headsetből puha rátét.',{maxWidth:'450px'}),
            copy('Aszi gyártási állapot','Kb. 23 cm-es figura terve. Nincs még gyártás vagy készlet.',{maxWidth:'450px'}),
            primary('Megnézem Aszit','Megnézem Aszit ↗','/shop/aszi-pluss/')
          ],{...flow,justifyContent:'center'})
        ],'minmax(0, 1.05fr) minmax(0, 1fr)','minmax(0, 1.05fr) minmax(0, 1fr)','minmax(0, 1fr)',{
          gap:'60px',alignItems:'center'
        },{tablet:{gap:'32px'},mobile:{gap:'20px'}})
      ],{gap:'30px'})
    ];
  }
  function productDetail(product){
    const isHoodie=product.key==='kapucnis';
    const visual=isHoodie?gallery('Pulcsinézetek',HOODIE_IMAGES,'1 / 1'):
      productImage(product.title+' · látványterv',product.image,product.alt,{loading:'eager',caption:'Digitális látványterv'},
        {alignSelf:'flex-start',backgroundColor:'#211922',borderRadius:'14px',...border('#54434e')});
    const overview=section(product.title+' · részletes leírás',[
      eyebrow('Termék címkéje',product.eyebrow),title('Terméknév',product.title,1,{fontSize:'clamp(3.2rem, 5.3vw, 5.45rem)',textWrap:'balance'},{tablet:{fontSize:'clamp(3rem, 6.1vw, 6.9rem)'},mobile:{fontSize:'clamp(3rem, 12vw, 5.25rem)'}}),
      lead('Termék rövid kiemelése',product.lede),copy('Termék leírása',product.copy),
      copy('Minta és elérhetőség',NOT_FOR_SALE,{color:'#ffc1cf',fontSize:'14px',fontWeight:'700',lineHeight:'1.45'}),
      ...(isHoodie?[
        merchSpecs('Pulóver · állapotadatok',[['Színterv','Grafitfekete'],['A következő lépés','Fizikai próbadarab és valódi fotók']]),
        textLink('Méretinformáció','Hogy fogom tudni, melyik méret jó?','#meret')
      ]:[])
    ],{...flow,justifyContent:'center',alignSelf:'center',gap:'14px'});
    const note=routeNote('Mintadarab · tudnivalók',[
      ...(isHoodie?[eyebrow('Méretezés címkéje','A vásárlás előtt')]:[]),
      title('Minta címének szerkesztése',product.noteTitle,2,{margin:'14px 0 0',fontSize:'clamp(2rem, 3.65vw, 3.55rem)'}),
      copy('A mintadarab ellenőrzése',product.note,{maxWidth:'580px'}),
      ...(isHoodie?[faq('Méretezési súgó',MEASURE_QUESTION,MEASURE_ANSWER)]:[])
    ]);
    return [
      block('Visszalépés a Shopba',[textLink('Visszalépés a Shopba','← Vissza a kollekcióhoz','/shop/#kollekcio',{fontSize:'15px'})]),
      grid(product.title+' · termékbemutató',[visual,overview],'minmax(0, 1fr) minmax(0, 0.82fr)','minmax(0, 1fr) minmax(0, 0.82fr)','minmax(0, 1fr)',{
        gap:'clamp(1.25rem, 7vw, 6rem)',alignItems:'center',padding:'12px 0 38px'
      },{tablet:{gap:'38px'},mobile:{gap:'20px',padding:'0 0 22px'}}),
      isHoodie?anchor(note,'meret'):note,
      block('Minta / termékadatok',[
        cut('Termékadatok · elválasztó','#654553'),eyebrow('Termékadatok felirata','MINTA / TERMÉKADATOK',{margin:'16px 0 0'}),title('Adatlap címe','A terv részletei',2),
        facts('Műszaki és készletadatok',product.facts)
      ],{gap:'8px',padding:'0 0 30px'},{mobile:{padding:'0 0 20px'}}),
      block('Kapcsolódó termékkártyák',[
        catalogHeading('Ajánló címe','A kollekcióból még'),cards('Kapcsolódó termékkártyák',product.related.map(key=>productMap.get(key)))
      ])
    ];
  }
  function merch(){
    return [
      grid('Merch · pulóver előnézet',[
        gallery('Pulcsirészletek',MERCH_IMAGES,'16 / 10'),
        section('Pulóver · leírás',[
          eyebrow('Merch címke','Dark Depth · rejtett merch-előnézet'),title('Merch főcíme','A pulcsi.',1,{fontSize:'clamp(3.2rem, 7vw, 7rem)'}),
          lead('Merch rövid leírása','Fekete kapucni. Grafitszürke felület. Hátul a saját jel.'),
          copy('Merch története','Olyat szeretnék, amit felvennék akkor is, ha aznap nincs adás. Ha lesz belőle igazi pulcsi, itt fogod látni az első mintát.'),
          merchSpecs('Elérhetőség',[['Most','Látványterv, nem rendelhető'],['A következő lépés','Próbadarab és valódi képek']]),
          primary('Megnézem a pulcsit a Shopban','Megnézem a pulcsit a Shopban','/shop/')
        ],{...flow,justifyContent:'center',gap:'14px'},{mobile:{order:'-1'}})
      ],'minmax(0, 1fr) minmax(0, 0.82fr)','minmax(0, 1fr) minmax(0, 0.82fr)','minmax(0, 1fr)',{
        alignItems:'center',gap:'clamp(1.25rem, 7vw, 6rem)',padding:'30px 0 36px'
      },{tablet:{gap:'38px'},mobile:{gap:'20px',padding:'10px 0 22px'}}),
      routeNote('Anyag és mérettábla · gyártás előtt',[
        eyebrow('A gyártási terv címkéje','Ami még nincs eldöntve',{margin:'16px 0 0'}),
        title('A gyártási terv címe','A látványterven a dizájn látszik. A minta mutatja, milyen hordani.',2,{fontSize:'clamp(2rem, 3.65vw, 3.55rem)',maxWidth:'900px'}),
        copy('A gyártási terv részletei','A szabást, az anyagot és a méretet csak tényleges mintadarab után írom ki. Ár, rendelés és megjelenési dátum addig nem kerül ide.',{maxWidth:'580px'}),
        faq('Mérettábla súgó','Honnan tudom majd, melyik méret jó?','Egy saját pulcsidat is megmérheted: fektesd le, és mérd meg hónaljtól hónaljig, majd válltól az aljáig. A végleges terméknél ehhez centis mérettáblát teszek ide.')
      ])
    ];
  }
  function article(story){
    return [
      grid('Naplóírás · kétoszlopos cikk',[
        section('Cikk nyitóblokk',[
          eyebrow('Cikk témája',story.label),title('Cikk címe',story.title,1,{fontSize:'clamp(3.2rem, 7vw, 6.5rem)',lineHeight:'0.91',letterSpacing:'-0.079em',margin:'8px 0 10px'}),
          lead('Cikk bevezetője',story.intro)
        ],{...flow,gap:'4px',justifyContent:'flex-start'}),
        grid('Cikk törzse · kiemelő vonal és szöveg',[
          section('Cikk · rózsaszín oldalsáv',[],{width:'2px',minWidth:'2px',minHeight:'0',backgroundColor:'#a85870'}),
          section('Cikk törzse',[
            ...story.sections.flatMap(([heading,body],index)=>[
              title('Cikk '+(index+1)+'. alcíme',heading,2,{fontSize:'clamp(1.45rem, 3vw, 2.6rem)',lineHeight:'1.12',letterSpacing:'-0.035em',margin:index?'20px 0 0':'0'}),
              copy('Cikk '+(index+1)+'. bekezdése',body,{fontSize:'16px',lineHeight:'1.63'})
            ]),
            textLink('Vissza a Naplóba','Vissza a Naplóba','/naplo/')
          ],{...flow,padding:'3px 0',gap:'9px'})
        ],'2px minmax(0, 1fr)','2px minmax(0, 1fr)','2px minmax(0, 1fr)',{gap:'24px'},{mobile:{gap:'12px'}})
      ],'minmax(0, 0.92fr) minmax(0, 1.08fr)','minmax(0, 0.92fr) minmax(0, 1.08fr)','minmax(0, 1fr)',{
        maxWidth:'1080px',alignItems:'start',gap:'clamp(26px, 7vw, 96px)',padding:'50px 0'
      },{tablet:{gap:'32px',padding:'30px 0'},mobile:{gap:'15px',padding:'24px 0'}})
    ];
  }

  return [
    {id:'sanci-native-shop',key:'shop',label:'SANCI · Shop – Dark Depth kollekció',description:'A pulcsi, amiből kiindultam. És pár dolog, amit szívesen látnék mellette a saját setupomban.',preview:['Dark Depth','8 termékterv','Aszi-plüss'],sectionCount:3,sections:shop},
    ...PRODUCTS.map(product=>({
      id:'sanci-native-shop-'+product.key,key:'shop-'+product.key,label:'SANCI · Shop – '+product.title,
      description:product.description,preview:[product.title,product.noteTitle,'A terv részletei','A kollekcióból még'],
      sectionCount:5,sections:()=>productDetail(product)
    })),
    {id:'sanci-native-merch',key:'merch',label:'SANCI · Merch – rejtett előnézet',description:'Fekete kapucni. Grafitszürke felület. Hátul a saját jel.',preview:['A pulcsi.','Pulcsirészletek','Mintadarab és méret'],sectionCount:2,sections:merch},
    ...ARTICLES.map(story=>({
      id:'sanci-native-journal-'+story.key,key:'journal-'+story.key,label:'SANCI · Napló – '+story.title.replace(/\n/g,' '),
      description:story.intro,preview:[story.title.replace(/\n/g,' '),...story.sections.map(([heading])=>heading)],sectionCount:1,
      sections:()=>article(story)
    }))
  ];
}
