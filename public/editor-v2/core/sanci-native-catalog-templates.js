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
    "title": "Egy változtatás. Három kör.",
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
    "title": "Az első három másodperc.",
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
  {file:'shop-photo-hoodie-front.webp',alt:'Fekete kapucnis pulóver elölről, kis emblémával',caption:'01 / 03 · Elöl'},
  {file:'shop-photo-hoodie-back.webp',alt:'A fekete pulóver háta, nagy körjellel',caption:'02 / 03 · Hátul'},
  {file:'shop-photo-hoodie-mark.webp',alt:'Az ezüst-piros körjel és a pulóver anyaga közelről',caption:'03 / 03 · Logó'}
];
const MERCH_IMAGES = [
  {file:'sanci-kapucni.webp',alt:'A fekete, kapucnis SANCI-pulcsi látványterve hátulról',caption:'Hátulnézet · látványterv'},
  {file:'sanci-kapucni-logo.webp',alt:'A háton lévő SANCI-logó nagyított részlete',caption:'Ugyanaz a látványterv, közelebbről'}
];
const NOT_FOR_SALE = 'Látványterv · még nem rendelhető';
const CATALOG_NOTICE = 'Digitális termékkatalógus. A képek látványtervek, a termékek még nem rendelhetők.';
const MEASURE_QUESTION = 'Hogyan mérjem le a saját pulcsimat?';
const MEASURE_ANSWER = 'Fektesd le, ne húzd meg. Mérd meg hónaljtól hónaljig, majd a vállától az aljáig. A végleges terméknél ugyanezeket a méreteket jelöljük.';

export function catalogTemplates({
  C, ASSET, rail, flow, card, mobilePad, h, p, micro, section, link, image, grid
}) {
  const productMap = new Map(PRODUCTS.map(product=>[product.key,product]));
  const anchor=(spec,id)=>({...spec,accessibility:{id}});
  const title=(name,text,level=1)=>h(name,text,level,{fontSize:level===1?'64px':'40px',letterSpacing:'-0.045em',lineHeight:'1.1'},{tablet:{fontSize:level===1?'48px':'32px'},mobile:{fontSize:level===1?'36px':'27px'}});
  const lead=(name,text)=>p(name,text,{fontSize:'20px',color:C.white,lineHeight:'1.5'});
  const productImage=(name,file,alt,props={})=>image(name,ASSET+file,alt,{width:'100%',maxWidth:'100%',borderRadius:'12px'},{fit:'contain',ratio:'1 / 1',...props});
  const gallery=(label,items)=>({
    type:'carousel',name:label,
    props:{ariaLabel:label,slidePicker:true,wrapNavigation:false,
      items:items.map(item=>({src:ASSET+item.file,alt:item.alt,caption:item.caption,fit:'contain'}))},
    style:{width:'100%',minWidth:'0',border:'1px solid '+C.line,borderRadius:'12px'}
  });
  const faq=(label,question,answer)=>({type:'accordion',name:label,
    props:{ariaLabel:label,singleOpen:true,openFirst:false,items:[{title:question,text:answer}]},
    style:{width:'100%',minWidth:'0'}
  });
  const facts=(name,entries)=>grid(name,entries.map(([key,value])=>section(key,[
    micro(key+' · megnevezés',key),p(key+' · érték',value,{color:C.white})
  ],{...flow,padding:'16px',backgroundColor:C.card,border:'1px solid '+C.line,borderRadius:'8px'})),
  'repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))');
  const productCard=(product)=>{
    const node=section(product.title+' · kártya',[
      productImage(product.title+' · képe',product.image,'',{decorative:true,fit:'cover'}),
      micro(product.title+' · kategóriacímke',product.label),
      h(product.title+' · terméknév',product.title,3,{fontSize:'23px'},{mobile:{fontSize:'19px'}}),
      p(product.title+' · rövid leírás',product.summary,{fontSize:'15px'}),
      link('Részletek: '+product.title,'/shop/'+product.key+'/')
    ],{...card,padding:'12px',gap:'8px'},{mobile:{padding:'10px'}});
    return {...node,props:{...node.props,filterCategory:CATEGORY_LABELS[product.category]}};
  };
  const cards=(label,products,columns='repeat(4, minmax(0, 1fr))')=>{
    const node=grid(label,products.map(productCard),columns,'repeat(2, minmax(0, 1fr))');
    // Keep card contents fully native and editable. The renderer's generic
    // filter may use these categories; without it all product cards remain visible.
    return {...node,responsive:{...node.responsive,mobile:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))',gap:'8px'}}};
  };

  function shop(){
    const catalogueGrid=cards('8 termékterv · kártyarács',PRODUCTS);
    return [
      grid('Dark Depth · kollekció nyitóblokk',[
        section('Shop kampányszöveg',[
          micro('Kollekciószám','01 / Első kollekció'),title('Kollekció címe','Dark Depth.'),
          lead('Kollekció rövid leírása','Fekete alap, ezüst-piros körjel. Ruhák és kiegészítők ugyanabból a kollekcióból.'),
          link('A teljes kollekció','#kollekcio',true),p('Vásárlási állapot',CATALOG_NOTICE,{fontSize:'15px'})
        ],{...card,justifyContent:'center',backgroundColor:C.ink},mobilePad),
        image('Kollekció kampányképe',ASSET+'shop-photo-hero.webp','Fekete kapucnis pulóver és sapka, ezüst-piros körjellel',
          {width:'100%',height:'100%',borderRadius:'16px'},{ratio:'4 / 3',fit:'cover',focalX:72,loading:'eager'})
      ],'minmax(0, 1fr) minmax(0, 1.15fr)'),
      anchor(section('Dark Depth kollekció',[
        micro('Termékkategóriák','Ruházat · kiegészítők · setup'),title('Katalógus címe','Dark Depth kollekció',2),
        {...catalogueGrid,props:{...catalogueGrid.props,filterEnabled:true,filterLabel:'Termékkategóriák',filterAllLabel:'Mind'}}
      ],{...rail,...flow}),'kollekcio'),
      grid('Aszi · kiemelt termékterv',[
        productImage('Aszi · kiemelt kép','aszi-pluss.webp','Aszi-plüss · látványterv'),
        section('Aszi · történet és részletek',[
          micro('Aszi címkéje','ASZI / AZ AVATÁRTÓL A PLÜSSIG'),title('Aszi címe','Egy puha duótárs.',2),
          lead('Aszi ajánlója','A mosolygós szem marad. A grafitból plüss lesz, a headsetből puha rátét.'),
          p('Aszi gyártási állapot','Kb. 23 cm-es figura terve. Nincs még gyártás vagy készlet.'),
          link('Megnézem Aszit','/shop/aszi-pluss/',true)
        ],{...card,justifyContent:'center'},mobilePad)
      ])
    ];
  }
  function productDetail(product){
    const isHoodie=product.key==='kapucnis';
    const visual=isHoodie?gallery('Pulcsinézetek',HOODIE_IMAGES):
      productImage(product.title+' · látványterv',product.image,product.alt,{loading:'eager',caption:'Digitális látványterv'});
    const overview=section(product.title+' · részletes leírás',[
      micro('Termék címkéje',product.eyebrow),title('Terméknév',product.title),
      lead('Termék rövid kiemelése',product.lede),p('Termék leírása',product.copy),
      micro('Minta és elérhetőség',NOT_FOR_SALE),
      ...(isHoodie?[
        facts('Pulóver · állapotadatok',[['Színterv','Grafitfekete'],['A következő lépés','Fizikai próbadarab és valódi fotók']]),
        link('Hogy fogom tudni, melyik méret jó?','#meret')
      ]:[])
    ],{...card,justifyContent:'center'},mobilePad);
    const note=section('Mintadarab · tudnivalók',[
      ...(isHoodie?[micro('Méretezés címkéje','A vásárlás előtt')]:[]),
      title('Minta címének szerkesztése',product.noteTitle,2),p('A mintadarab ellenőrzése',product.note),
      ...(isHoodie?[faq('Méretezési súgó',MEASURE_QUESTION,MEASURE_ANSWER)]:[])
    ],{...rail,...card},mobilePad);
    return [
      section('Visszalépés a Shopba',[link('← Vissza a kollekcióhoz','/shop/#kollekcio')],{...rail}),
      grid(product.title+' · termékbemutató',[visual,overview],'minmax(0, 1fr) minmax(0, 1fr)'),
      isHoodie?anchor(note,'meret'):note,
      section('Minta / termékadatok',[
        micro('Termékadatok felirata','MINTA / TERMÉKADATOK'),title('Adatlap címe','A terv részletei',2),
        facts('Műszaki és készletadatok',product.facts)
      ],{...rail,...flow}),
      section('Kapcsolódó termékkártyák',[
        title('Ajánló címe','A kollekcióból még',2),cards('Kapcsolódó termékkártyák',product.related.map(key=>productMap.get(key)),'repeat(3, minmax(0, 1fr))')
      ],{...rail,...flow})
    ];
  }
  function merch(){
    return [
      grid('Merch · pulóver előnézet',[
        gallery('Pulcsirészletek',MERCH_IMAGES),
        section('Pulóver · leírás',[
          micro('Merch címke','Dark Depth · rejtett merch-előnézet'),title('Merch főcíme','A pulcsi.'),
          lead('Merch rövid leírása','Fekete kapucni. Grafitszürke felület. Hátul a saját jel.'),
          p('Merch története','Olyat szeretnék, amit felvennék akkor is, ha aznap nincs adás. Ha lesz belőle igazi pulcsi, itt fogod látni az első mintát.'),
          facts('Elérhetőség',[['Most','Látványterv, nem rendelhető'],['A következő lépés','Próbadarab és valódi képek']]),
          link('Megnézem a pulcsit a Shopban','/shop/',true)
        ],{...card,justifyContent:'center'},mobilePad)
      ]),
      section('Anyag és mérettábla · gyártás előtt',[
        micro('A gyártási terv címkéje','Ami még nincs eldöntve'),
        title('A gyártási terv címe','A látványterven a dizájn látszik. A minta mutatja, milyen hordani.',2),
        p('A gyártási terv részletei','A szabást, az anyagot és a méretet csak tényleges mintadarab után írom ki. Ár, rendelés és megjelenési dátum addig nem kerül ide.'),
        faq('Mérettábla súgó','Honnan tudom majd, melyik méret jó?','Egy saját pulcsidat is megmérheted: fektesd le, és mérd meg hónaljtól hónaljig, majd válltól az aljáig. A végleges terméknél ehhez centis mérettáblát teszek ide.')
      ],{...rail,...card},mobilePad)
    ];
  }
  function article(story){
    return [
      grid('Naplóírás · kétoszlopos cikk',[
        section('Cikk nyitóblokk',[
          micro('Cikk témája',story.label),title('Cikk címe',story.title),
          lead('Cikk bevezetője',story.intro)
        ],{...flow,justifyContent:'flex-start'}),
        section('Cikk törzse',[
          ...story.sections.flatMap(([heading,body],index)=>[
            h('Cikk '+(index+1)+'. alcíme',heading,2,{fontSize:'28px'},{mobile:{fontSize:'24px'}}),
            p('Cikk '+(index+1)+'. bekezdése',body,{fontSize:'17px',lineHeight:'1.65'})
          ]),
          link('Vissza a Naplóba','/naplo/')
        ],{...card,gap:'18px'},mobilePad)
      ],'minmax(0, .92fr) minmax(0, 1.08fr)','minmax(0, 1fr)')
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
      id:'sanci-native-journal-'+story.key,key:'journal-'+story.key,label:'SANCI · Napló – '+story.title,
      description:story.intro,preview:[story.title,...story.sections.map(([heading])=>heading)],sectionCount:1,
      sections:()=>article(story)
    }))
  ];
}
