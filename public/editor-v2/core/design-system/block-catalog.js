/*
 * Curated, detached Page Model patterns. They adapt responsive hero,
 * feature-card, and album-grid layout ideas from Bootstrap 5.3's open examples
 * (https://getbootstrap.com/docs/5.3/examples/; MIT-licensed toolkit,
 * https://github.com/twbs/bootstrap/blob/v5.3.8/LICENSE). The actual content,
 * colors, styles and node implementation are original, with no imported HTML,
 * Bootstrap runtime, remote assets, or executable snippets.
 */
import { SCHEMA_VERSION } from '../schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';

export const DETACHED_BLOCK_VERSION = 1;

const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
};

const surface = {
  display:'flex',flexDirection:'column',gap:'20px',maxWidth:'1180px',margin:'0 auto',
  width:'100%',padding:'48px 32px',borderRadius:'24px',backgroundColor:'#10192b',
  color:'#f8fafc',border:'1px solid #283951'
};
const blockResponsive = { tablet:{padding:'36px 24px'},mobile:{padding:'28px 18px',gap:'18px',borderRadius:'16px'} };
// Full-width editorial sections join cleanly even on a light authored page;
// the inner content cards retain their intentionally rounded visual surfaces.
const editorialResponsive = {...blockResponsive,mobile:{...blockResponsive.mobile,borderRadius:'0'}};
const grid = (columns='repeat(2, minmax(0, 1fr))') => ({display:'grid',gridTemplateColumns:columns,gap:'16px',alignItems:'stretch',minWidth:'0'});
const collapse = {mobile:{gridTemplateColumns:'minmax(0, 1fr)'}};
const card = {display:'flex',flexDirection:'column',gap:'10px',padding:'22px',borderRadius:'16px',border:'1px solid #35465e',backgroundColor:'#1a263b',minWidth:'0',color:'#f8fafc'};
const column = (gap='14px') => ({display:'flex',flexDirection:'column',gap,minWidth:'0'});
const eyebrow = (key,text,style={}) => ({
  key,type:'text',name:'Szekció felirat',props:{text},
  style:{color:'#a9c5ff',fontSize:'13px',fontWeight:'700',letterSpacing:'0.08em',margin:'0',...style}
});
const heading = (key,text,level=2,style={},responsive=level===2?{tablet:{fontSize:'38px'},mobile:{fontSize:'30px'}}:{}) => ({
  key,type:'heading',name:text,props:{text,level},style:{
    color:'#f8fafc',fontWeight:'700',fontSize:level===2?'46px':'22px',
    lineHeight:'1.15',margin:'0',...style
  },responsive
});
const body = (key,text,style={}) => ({
  key,type:'text',name:'Szöveg',props:{text},
  style:{color:'#d0daeb',fontSize:'16px',lineHeight:'1.6',margin:'0',...style}
});
const action = (key,text,targetKey,style={}) => ({
  key,type:'button',name:text,props:{text,href:''},
  style:{alignSelf:'flex-start',backgroundColor:'#a9c5ff',color:'#14213a',fontWeight:'700',borderRadius:'12px',padding:'12px 20px',...style},
  interaction:{schemaVersion:1,event:'click',action:'scroll-to',targetKey}
});
const section = (key,name,children,style={},responsive={}) => ({
  key,type:'section',name,children,style,responsive
});
const infoCard = (key,label,title,description) => section(key,title,[
  eyebrow(key+'-label',label),heading(key+'-title',title,3),body(key+'-body',description)
],card,{mobile:{padding:'18px'}});
export const EDITOR_BLOCK_CATEGORIES=freeze([
  {id:'creator',label:'Alkotói és stream'},
  {id:'business',label:'Üzlet és márka'},
  {id:'content',label:'Tartalom és bemutatás'},
  {id:'contact',label:'Kapcsolat és navigáció'}
]);
const CATEGORY_LABELS=new Map(EDITOR_BLOCK_CATEGORIES.map(item=>[item.id,item.label]));
const block = (id,category,label,description,preview,children,style={},responsive=blockResponsive) => ({
  id,category,categoryLabel:CATEGORY_LABELS.get(category),version:DETACHED_BLOCK_VERSION,schemaVersion:SCHEMA_VERSION,label,description,preview,
  root:{key:'block',type:'component',name:label,children,style:{...surface,...style},responsive}
});

export const EDITOR_BLOCK_CATALOG = freeze([
  block('creator-hero','creator','Creator nyitóblokk','Kétoszlopos nyitó szekció működő, oldalon belüli gombbal.',
    ['Játék. Élmény. Közösség.','Két oszlop • mobilon egymás alatt'],[
      section('hero-grid','Nyitóblokk elrendezése',[
        section('hero-copy','Bemutatkozás',[
          eyebrow('hero-label','CREATOR STUDIO'),
          heading('hero-title','Játék. Élmény. Közösség.',2,{fontSize:'62px',letterSpacing:'-0.035em'},{tablet:{fontSize:'46px'},mobile:{fontSize:'36px'}}),
          body('hero-intro','Hely a közös élményeknek, a játékoknak és az élő közvetítéseknek.',{fontSize:'18px',maxWidth:'600px'}),
          action('hero-jump','Ismerd meg a közösségi teret','hero-panel')
        ],{...column('18px'),justifyContent:'center'}),
        section('hero-panel','Közösségi tér',[
          eyebrow('panel-label','A KÖZÖS ÉLMÉNYRŐL'),
          heading('panel-title','Good games, good company.',3,{fontSize:'28px'}),
          body('panel-intro','A játékok mellett a beszélgetések és a közös pillanatok is számítanak.'),
          body('panel-note','ÉLŐ ADÁSOK / TARTALMAK / KÖZÖSSÉG',{fontSize:'13px',fontWeight:'700',color:'#a9c5ff',letterSpacing:'0.04em'})
        ],{...card,backgroundColor:'#213346',justifyContent:'center',padding:'28px'},{mobile:{padding:'20px'}})
      ],grid('minmax(0, 2fr) minmax(0, 1fr)'),collapse)
    ],{backgroundColor:'#111b30'}),
  block('schedule-board','creator','Élő menetrend','Az aktuális webhely valódi, dinamikus adásrendje, nem kézzel kitöltött mintadátumok.',
    ['Következő közvetítések','Az Adásrendből töltődik be'],[
      eyebrow('schedule-label','ADÁSREND'),
      heading('schedule-title','Következő közvetítések'),
      body('schedule-intro','Az aktuális programban találod a tervezett és élő adásokat.'),
      {key:'schedule',type:'schedule',name:'Dinamikus adásrend',props:{schedule:{version:1,mode:'upcoming',limit:6,emptyText:'Jelenleg nincs ütemezett adás.'}},style:{width:'100%',minWidth:'0'}}
    ]),
  block('content-grid','creator','Tartalomkártyák','Háromoszlopos szerkeszthető témarács; nem tartalmaz kitalált videókat, statisztikát vagy linket.',
    ['Fedezd fel a tartalmakat!','3 tartalomkártya'],[
      eyebrow('content-label','TARTALMAK'),
      heading('content-title','Találd meg a neked szóló tartalmat'),
      section('cards','Tartalomrács',[
        infoCard('streams','ÉLŐ','Közvetítések','Közös játék és beszélgetés élőben.'),
        infoCard('videos','VIDEÓ','Visszanézés','Hosszabb tartalmak és emlékezetes játékpillanatok.'),
        infoCard('clips','RÖVID','Klipek','Rövid, könnyen megosztható pillanatok.')
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ]),
  block('creator-about','creator','Bemutatkozás','Hangulatos, kétoszlopos alkotói profil, fotó vagy személyes állítás nélkül.',
    ['A játék összehoz','Rövid bemutatkozás és értékek'],[
      section('about-grid','Bemutatkozó elrendezés',[
        section('about-hero','Alkotói történet',[
          eyebrow('about-label','A CSATORNÁRÓL'),heading('about-title','A játék összehoz'),
          body('about-story','Egy hely, ahol a játékszeretet, a kikapcsolódás és a közös élmények találkoznak.',{fontSize:'18px'})
        ],{...column(),justifyContent:'center'}),
        section('about-values','Közösségi értékek',[
          heading('values-title','Ami számít',3),
          {key:'values',type:'list',name:'Értékek listája',props:{ordered:false,items:[{text:'Tisztelet és jó hangulat'},{text:'Nyitottság és közös tanulás'},{text:'Élmények megosztása'}]},style:{color:'#d0daeb',margin:'0'}}
        ],card)
      ],grid(),collapse)
    ]),
  block('community-callout','creator','Közösségi felhívás','Felhívás és valóban megnyitható közösségi szabályok.',
    ['Legyen helyed a közösségben','Működő ugrógomb és lenyitható szabályok'],[
      eyebrow('community-label','KÖZÖSSÉG'),heading('community-title','Legyen helyed a közösségben'),
      body('community-copy','A jó hangulat közös ügyünk. Ismerd meg a beszélgetések alapjait.'),
      action('community-action','Közösségi alapelvek','rules'),
      {key:'rules',type:'accordion',name:'Közösségi alapelvek',props:{ariaLabel:'Közösségi alapelvek',singleOpen:false,openFirst:true,items:[
        {title:'Tisztelet',text:'Beszélgessünk egymással kulturáltan, még akkor is, ha nem értünk egyet.'},
        {title:'Biztonság',text:'Tartsuk tiszteletben egymás magánszféráját; ne osszunk meg másokról személyes adatot.'},
        {title:'Közös élmény',text:'Adjunk teret a kérdéseknek, az új tagoknak és a jó hangulatnak.'}
      ]},style:{padding:'18px',borderRadius:'16px',backgroundColor:'#1a263b',color:'#f8fafc'}}
    ],{backgroundColor:'#15283c'}),
  block('partner-intro','business','Partneri és üzleti blokk','Kétoszlopos együttműködési bemutatkozás – kitalált partnerek és eredmények nélkül.',
    ['Együtt alkotva','Kapcsolódási lehetőségek'],[
      eyebrow('partner-label','ÜZLETI KAPCSOLATOK'),heading('partner-title','Együtt alkotva'),
      body('partner-copy','A tartalom és a közösség lehetőséget ad kreatív együttműködésekre.'),
      section('partner-cards','Együttműködési témák',[
        infoCard('creative','KREATÍV','Közös tartalom','Együttműködés játékos, szórakoztató vagy edukatív tartalmakban.'),
        infoCard('events','KÖZÖSSÉGI','Közös esemény','Egy közös program, kihívás vagy beszélgetés koncepciója.')
      ],grid(),collapse)
    ]),
  block('creator-faq','contact','Gyakori kérdések','Bővíthető, billentyűzettel is használható harmonika ténylegesen működő kérdésekkel.',
    ['Gyakori kérdések','3 lenyitható válasz'],[
      eyebrow('faq-label','SEGÍTSÉG'),heading('faq-title','Gyakori kérdések'),
      {key:'faq',type:'accordion',name:'Gyakori kérdések és válaszok',props:{ariaLabel:'Gyakori kérdések',singleOpen:true,openFirst:false,items:[
        {title:'Hol találom a következő adásokat?',text:'Nézd meg az aktuális Adásrendet. A program változhat, ezért érdemes mindig a friss információt ellenőrizni.'},
        {title:'Mit tegyek, ha módosul a program?',text:'Keresd a legfrissebb programot a csatornán vagy az aktuális menetrendben.'},
        {title:'Hogyan kapcsolódhatok be?',text:'Az elérhető közösségi felületeken tartsd tiszteletben a szabályokat és a többi tagot.'}
      ]},style:{padding:'18px',borderRadius:'16px',backgroundColor:'#1a263b',color:'#f8fafc'}}
    ]),
  block('creator-footer','contact','Creator lábléc','Szemantikus lábléc saját márkaszöveggel és működő kezdőlap linkkel.',
    ['CREATOR STUDIO','Kezdőlap • szerkeszthető lábléc'],[
      {key:'footer',type:'footer',name:'Lábléc tartalma',style:{...grid(),alignItems:'center'},responsive:collapse,children:[
        section('footer-brand','Márkaszöveg',[
          heading('footer-title','CREATOR STUDIO',3,{fontSize:'20px'}),
          body('footer-text','Játék. Élmény. Közösség.',{fontSize:'14px'})
        ],column('8px')),
        {key:'footer-home',type:'link',name:'Kezdőlap hivatkozás',props:{text:'Kezdőlap',href:'/'},style:{color:'#a9c5ff',fontWeight:'600',justifySelf:'end'},responsive:{mobile:{justifySelf:'start'}}}
      ]}
    ],{padding:'28px 32px',borderRadius:'18px'}),
  block('creator-media-kit','business','Alkotói médiacsomag','Professzionális médiacsomag valós ajánlható formátumok szabad szerkesztéséhez, kitalált nézettség és ügyfélreferencia nélkül.',
    ['Alkotói médiacsomag','Együttműködési témák és formátumok'],[
      eyebrow('kit-label','MÉDIACSOMAG / EGYÜTTMŰKÖDÉS',{color:'#a7f3d0'}),
      section('kit-grid','Médiacsomag elrendezése',[
        section('kit-intro','Bemutatkozó médiacsomag',[
          heading('kit-title','Közös ötletekből születnek a jó tartalmak.',2,{fontSize:'56px',letterSpacing:'-0.035em'},{tablet:{fontSize:'42px'},mobile:{fontSize:'34px'}}),
          body('kit-copy','A médiacsomag megmutatja, milyen témákra, formátumokra és közös projektekre érdemes együttműködést tervezni.',{fontSize:'18px'}),
          action('kit-jump','Együttműködési formák','kit-formats',{backgroundColor:'#a7f3d0',color:'#102a22'})
        ],{...column('18px'),justifyContent:'center'}),
        section('kit-formats','Együttműködési formák',[
          eyebrow('kit-formats-label','VÁLASZTHATÓ KONCEPCIÓK',{color:'#a7f3d0'}),
          heading('kit-formats-title','Tartalom és közösség',3,{fontSize:'27px'}),
          {key:'kit-format-list',type:'list',name:'Együttműködési formátumok',props:{ordered:false,items:[
            {text:'Élő tartalmi koncepció'}, {text:'Visszanézhető videós formátum'}, {text:'Közösségi program vagy kihívás'}
          ]},style:{color:'#e4f6ed',lineHeight:'1.7',margin:'0'}},
          body('kit-note','A konkrét tartalom, időpont, feltételek és vállalások mindig közös egyeztetés alapján alakulnak.',{fontSize:'14px',color:'#bcdfce'})
        ],{...card,backgroundColor:'#1a342d',border:'1px solid #396754',padding:'28px',justifyContent:'center'},{mobile:{padding:'20px'}})
      ],grid('minmax(0, 3fr) minmax(0, 2fr)'),collapse)
    ],{backgroundColor:'#13231f',border:'1px solid #396754',borderRadius:'0'},editorialResponsive),
  block('highlight-editorial','content','Kiemelt tartalmak – magazin','Magazinszerű kiemelés és valódi, lapozható témaválasztó; a saját videók és klipek később illeszthetők be, nincs kitalált borító vagy lejátszó.',
    ['Élő adások, videók és klipek','Szerkeszthető kiemelés és témaválasztó'],[
      eyebrow('highlight-label','TARTALOMVÁLOGATÁS',{color:'#ffc4c8'}),
      heading('highlight-title','A legjobb pillanatokat érdemes újra átélni.',2,{fontSize:'48px'},{tablet:{fontSize:'38px'},mobile:{fontSize:'30px'}}),
      section('highlight-grid','Kiemelt tartalom elrendezése',[
        section('highlight-feature','Kiemelt szerkesztői cikk',[
          eyebrow('highlight-feature-label','KIEMELT VÁLOGATÁS',{color:'#ffc4c8'}),
          heading('highlight-feature-title','Egy pillanat, amelyre emlékezni fogsz',3,{fontSize:'31px',lineHeight:'1.2'}),
          body('highlight-feature-note','Az élő közvetítésekből, játékokból és beszélgetésekből születő emlékezetes élmények helye.'),
          action('highlight-jump','Tartalomtípusok böngészése','highlight-tabs',{backgroundColor:'#ffc4c8',color:'#301b26'})
        ],{...card,backgroundColor:'#492b3e',border:'1px solid #855b72',padding:'30px',justifyContent:'center',minHeight:'230px'},{mobile:{padding:'20px',minHeight:'0'}}),
        section('highlight-navigation','Tartalomválogató',[
          heading('highlight-nav-title','Mit nézzek?',3,{fontSize:'25px'}),
          {key:'highlight-tabs',type:'tabs',name:'Kiemelt tartalmak kategóriái',props:{ariaLabel:'Tartalmak kategóriái',items:[
            {title:'Élő adás',text:'Fedezd fel az élő közvetítések jellegét és a közös játék élményét.'},
            {title:'Videó',text:'A hosszabb videós tartalmak teret adnak a történeteknek, a játékoknak és a beszélgetéseknek.'},
            {title:'Klip',text:'Egy emlékezetes pillanatból rövid, önállóan is élvezhető tartalom születhet.'}
          ]},style:{width:'100%',minWidth:'0',color:'#fff4f5',backgroundColor:'#321f2a',borderRadius:'12px',padding:'12px'}}
        ],{...card,backgroundColor:'#321f2a',border:'1px solid #70455b',justifyContent:'center'},{mobile:{padding:'16px'}})
      ],grid('minmax(0, 3fr) minmax(0, 2fr)'),collapse)
    ],{backgroundColor:'#251921',border:'1px solid #70455b',borderRadius:'0'},editorialResponsive),
  block('community-guide','creator','Közösségi útmutató','Három valóban működő, oldalon belüli navigációs gomb a csatlakozás, élő adás és beszélgetés szerkeszthető útmutatóihoz.',
    ['Találd meg a helyed!','Működő navigáció, valódi célpontok'],[
      eyebrow('guide-label','KÖZÖSSÉGI ÚTMUTATÓ',{color:'#d3c4ff'}),
      heading('guide-title','Találd meg a saját helyed!'),
      body('guide-copy','Ismerd meg a közösségi élmény három fontos részét.'),
      section('guide-nav','Gyors navigáció',[
        action('guide-live-jump','Élő adások','guide-live',{backgroundColor:'#d3c4ff',color:'#211a36'}),
        action('guide-talk-jump','Beszélgetés','guide-talk',{backgroundColor:'#d3c4ff',color:'#211a36'}),
        action('guide-join-jump','Csatlakozás','guide-join',{backgroundColor:'#d3c4ff',color:'#211a36'})
      ],{display:'flex',flexDirection:'row',flexWrap:'wrap',gap:'10px',alignItems:'flex-start',minWidth:'0'},{mobile:{flexDirection:'column'}}),
      section('guide-steps','Közösségi útvonalak',[
        section('guide-live','Élő adások útmutatója',[
          eyebrow('guide-live-label','01 / EGYÜTT JÁTSZANI',{color:'#d3c4ff'}),heading('guide-live-title','Élő adások',3),
          body('guide-live-copy','Az aktuális adásrend segít megtalálni a következő közös pillanatot. Az időpont változhat, ezért mindig ellenőrizd a friss információt.')
        ],{...card,backgroundColor:'#29223e',border:'1px solid #58497b'}),
        section('guide-talk','Beszélgetések útmutatója',[
          eyebrow('guide-talk-label','02 / KAPCSOLÓDNI',{color:'#d3c4ff'}),heading('guide-talk-title','Beszélgetés',3),
          body('guide-talk-copy','Kérdezz, ossz meg élményeket, és adj teret mások véleményének is. A tisztelet a jó közösség alapja.')
        ],{...card,backgroundColor:'#29223e',border:'1px solid #58497b'}),
        section('guide-join','Csatlakozási útmutató',[
          eyebrow('guide-join-label','03 / KÖZÖSSÉGGÉ VÁLNI',{color:'#d3c4ff'}),heading('guide-join-title','Csatlakozás',3),
          body('guide-join-copy','A csatlakozás előtt tájékozódj az adott felület szabályairól, és mindig őrizd meg saját és mások személyes adatainak biztonságát.')
        ],{...card,backgroundColor:'#29223e',border:'1px solid #58497b'})
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ],{backgroundColor:'#171d33',border:'1px solid #58497b',borderRadius:'0'},editorialResponsive),
  block('stream-news','creator','Stream hírek és következő adás','Szerkeszthető hírszakasz és a webhely valódi következő adásának dinamikus megjelenítése. Nincsenek kitalált események vagy időpontok.',
    ['A következő közös pillanat','Valódi Adásrend • következő adás'],[
      section('news-grid','Stream hírek elrendezése',[
        section('news-main','Adásinformációk',[
          eyebrow('news-label','AKTUÁLIS ADÁSINFORMÁCIÓK',{color:'#8ce9f1'}),
          heading('news-title','A következő közös pillanat'),
          body('news-copy','Tervezd a következő közös játékot az aktuális adásrend alapján.'),
          {key:'news-schedule',type:'schedule',name:'Következő valódi adás',props:{schedule:{version:1,mode:'next',limit:1,showStatus:true,showNotes:true,emptyText:'Jelenleg nincs bejelentett következő adás.'}},style:{width:'100%',minWidth:'0'}}
        ],{...column('16px'),justifyContent:'center'}),
        section('news-notes','Programinformációk',[
          eyebrow('news-notes-label','TUDNIVALÓK',{color:'#8ce9f1'}),heading('news-notes-title','Mindig a friss program a mérvadó',3,{fontSize:'28px'}),
          {key:'news-faq',type:'accordion',name:'Adásinformációk részletei',props:{ariaLabel:'Adásinformációk',singleOpen:false,openFirst:true,items:[
            {title:'Mikor indul a következő adás?',text:'A legközelebbi tervezett adást az aktuális menetrend mutatja, ha van közzétett időpont.'},
            {title:'Változhat az időpont?',text:'Igen, ezért a frissített menetrendet és a csatorna aktuális információit érdemes figyelni.'}
          ]},style:{backgroundColor:'#153440',color:'#f8fafc',minWidth:'0',padding:'10px',borderRadius:'12px'}}
        ],{...card,backgroundColor:'#153440',border:'1px solid #34606b',padding:'22px'},{mobile:{padding:'16px'}})
      ],grid('minmax(0, 3fr) minmax(0, 2fr)'),collapse)
    ],{backgroundColor:'#10252e',border:'1px solid #34606b',borderRadius:'0'},editorialResponsive),
  block('collaboration-cta','business','Üzleti megkeresés – brief','Kiemelt partneri felhívás és gyakorlati, szerkeszthető brief-útmutató–valós kapcsolati adat megadása előtt sem használ hibás linket.',
    ['Van egy jó ötleted?','Működő CTA • együttműködési brief'],[
      section('brief-intro','Kreatív megkeresés',[
        eyebrow('brief-label','KREATÍV PARTNERI MEGKERESÉS',{color:'#ffe3a3'}),
        heading('brief-title','Van egy jó ötleted? Beszéljünk róla!',2,{fontSize:'54px',letterSpacing:'-0.03em',textAlign:'center',maxWidth:'760px'},{tablet:{fontSize:'40px'},mobile:{fontSize:'32px'}}),
        body('brief-copy','Egy átgondolt megkeresés segít tisztázni, milyen közös tartalom vagy projekt illik a közönséghez és a célokhoz.',{fontSize:'18px',maxWidth:'650px',textAlign:'center'}),
        action('brief-jump','A megkeresés útmutatója','brief-checklist',{backgroundColor:'#ffe3a3',color:'#382914',alignSelf:'center'})
      ],{...column('16px'),alignItems:'center',textAlign:'center',padding:'12px 0 16px'},{mobile:{padding:'0 0 8px',gap:'12px'}}),
      section('brief-grid','Üzleti megkeresés elrendezése',[
        section('brief-guidance','Jó együttműködési alap',[
          eyebrow('brief-guide-label','A KÖZÖS CÉL',{color:'#ffe3a3'}),
          heading('brief-guide-title','Közös megértés, tiszta keretek',3,{fontSize:'27px'}),
          body('brief-guide-copy','A pontos cél, a jól körülhatárolt feladat és az átlátható egyeztetés segíti a sikeres együttműködés tervezését.',{color:'#f6e8cd'})
        ],{...card,backgroundColor:'#342a1d',border:'1px solid #7d6139',padding:'26px'},{mobile:{padding:'20px'}}),
        section('brief-checklist','Megkeresési brief',[
          eyebrow('brief-list-label','KÜLDÉS ELŐTT',{color:'#ffe3a3'}),
          heading('brief-list-title','Mit érdemes megadni?',3,{fontSize:'27px'}),
          {key:'brief-list',type:'list',name:'Üzleti megkeresés ellenőrzőlistája',props:{ordered:true,items:[
            {text:'A projekt célja és rövid bemutatása'}, {text:'A tervezett tartalom vagy esemény formátuma'}, {text:'A tervezett ütemezés és fontos határidők'}, {text:'Az egyeztetéshez szükséges kapcsolati adatok'}
          ]},style:{color:'#f6e8cd',lineHeight:'1.8',margin:'0'}}
        ],{...card,backgroundColor:'#41321d',border:'1px solid #7d6139',padding:'26px'},{mobile:{padding:'20px'}})
      ],grid('minmax(0, 2fr) minmax(0, 3fr)'),collapse)
    ],{backgroundColor:'#2a2216',border:'1px solid #7d6139',borderRadius:'0'},editorialResponsive),
  // Brand and general-site patterns. Content is deliberately neutral editable
  // starter copy; no stock media, sample client names, engagement figures,
  // invented prices, external URLs, or implied real existing relationships.
  block('service-overview','business','Szolgáltatások – áttekintés','Három önálló, szerkeszthető szolgáltatáskártya, reszponzív elrendezéssel.',
    ['Szolgáltatások','3 → 2 → 1 oszlop • önálló kártyák'],[
      heading('service-title','Miben tudunk segíteni?'),
      body('service-intro','Mutasd be a webhely valódi szolgáltatásait, és azok előnyeit.'),
      section('service-grid','Szolgáltatáskártyák',[
        section('service-one','Első szolgáltatás',[heading('service-one-title','Első szolgáltatás',3),body('service-one-text','A szolgáltatás rövid, személyre szabható bemutatása.')],card),
        section('service-two','Második szolgáltatás',[heading('service-two-title','Második szolgáltatás',3),body('service-two-text','Írd le, milyen feladatra ad megoldást ez a szolgáltatás.')],card),
        section('service-three','Harmadik szolgáltatás',[heading('service-three-title','Harmadik szolgáltatás',3),body('service-three-text','Mutasd be, milyen igény esetén érdemes ezt választani.')],card)
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ],{backgroundColor:'#152336',borderRadius:'0'},editorialResponsive),
  block('offer-comparison','business','Ajánlat- és csomag-összehasonlítás','Valódi szerkeszthető, akadálymentes összehasonlító táblázat; nincs kitalált ár vagy vállalás.',
    ['Csomagok összehasonlítása','Sor- és oszlopfejléc, mobilon görgethető'],[
      eyebrow('offer-label','AJÁNLATOK'),heading('offer-title','Hasonlítsd össze a lehetőségeket'),
      {key:'offer-table',type:'table',name:'Csomagok összehasonlítása',props:{caption:'Csomagok összehasonlítása',header:true,rowHeader:true,sortable:false,rows:[
        ['Szempont','Alapcsomag','Bővített csomag','Egyedi ajánlat'],['Ár','Nincs megadva','Nincs megadva','Egyeztetés'],['Tartalom','Meghatározandó','Meghatározandó','Egyedi'],['Átfutási idő','Egyeztetés','Egyeztetés','Egyeztetés']
      ]},style:{width:'100%',minWidth:'0',backgroundColor:'#17293b',borderRadius:'12px',color:'#f8fafc',padding:'12px'}},
      body('offer-note','A tartalmat és feltételeket a közzététel előtt a saját valós ajánlatod szerint töltsd ki.',{fontSize:'14px'})
    ],{backgroundColor:'#122435',borderRadius:'0'},editorialResponsive),
  block('portfolio-case','content','Portfólió – esettanulmány','Projektbemutató külön kihívás, megoldás és eredmény mezőkkel, feltölthető vizuális helyfoglalóval.',
    ['Projekt bemutatása','Vizuális hely • szerkeszthető esettanulmány'],[
      section('case-grid','Esettanulmány elrendezése',[
        section('case-visual','Projekt vizuális helye',[
          body('case-visual-label','Projektkép vagy videó helye',{fontSize:'14px',fontWeight:'700',textAlign:'center'})
        ],{...card,minHeight:'280px',alignItems:'center',justifyContent:'center',backgroundColor:'#34314d',border:'2px dashed #766b9f'},{tablet:{minHeight:'220px'},mobile:{minHeight:'180px',padding:'18px'}}),
        section('case-detail','Projekt részletei',[
          eyebrow('case-label','PORTFÓLIÓ',{color:'#d3c4ff'}),heading('case-title','Projekt címe'),
          heading('case-challenge','A kiinduló feladat',3),body('case-challenge-text','Mutasd be a projekt valódi célját és a megoldandó problémát.'),
          heading('case-result','A megoldás és az eredmény',3),body('case-result-text','Írd le, hogyan valósult meg a projekt, és milyen igazolható eredményt hozott.')
        ],column('12px'))
      ],grid('minmax(0, 2fr) minmax(0, 3fr)'),collapse)
    ],{backgroundColor:'#201c32',border:'1px solid #514668',borderRadius:'0'},editorialResponsive),
  block('process-roadmap','content','Folyamat – három lépés','Számozott folyamatábra, önálló szerkeszthető szakaszokkal és mobilon lineáris olvasási sorrenddel.',
    ['A folyamat lépései','01 → 02 → 03'],[
      heading('roadmap-title','Így épül fel a folyamat'),
      section('roadmap-grid','Számozott folyamat',[
        section('roadmap-first','Első lépés',[heading('roadmap-first-number','01 / TERVEZÉS',3,{color:'#f9cd94',fontSize:'17px'}),body('roadmap-first-text','Az igények, célok és a megvalósítás kereteinek meghatározása.')],{...card,border:'1px solid #9a7646'}),
        section('roadmap-second','Második lépés',[heading('roadmap-second-number','02 / MEGVALÓSÍTÁS',3,{color:'#f9cd94',fontSize:'17px'}),body('roadmap-second-text','A jóváhagyott terv alapján történő munka és egyeztetés.')],{...card,border:'1px solid #9a7646'}),
        section('roadmap-third','Harmadik lépés',[heading('roadmap-third-number','03 / ÁTADÁS',3,{color:'#f9cd94',fontSize:'17px'}),body('roadmap-third-text','Az eredmények áttekintése és a következő lépések egyeztetése.')],{...card,border:'1px solid #9a7646'})
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'minmax(0, 1fr)'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ],{backgroundColor:'#302719',border:'1px solid #725a34',borderRadius:'0'},editorialResponsive),
  block('sponsor-logo-grid','business','Szponzor- és partnerlogó helyek','Hat külön szerkeszthető logóhely 6/3/2 oszlopban. Valós partnerlogókat a saját Médiatárból illeszthetsz be; egyetlen kitalált márka sincs.',
    ['Partnerek és támogatók','6 → 3 → 2 logóhely'],[
      heading('sponsor-title','Partnerek és támogatók',2,{textAlign:'center'}),
      section('sponsor-places','Logóhelyek',Array.from({length:6},(_,index)=>{
        const key='sponsor-'+(index+1),label='Logóhely '+(index+1);
        return section(key,label,[body(key+'-label',label,{fontSize:'14px',fontWeight:'700',textAlign:'center'})],
          {display:'flex',justifyContent:'center',alignItems:'center',minHeight:'86px',padding:'10px',border:'1px dashed #7b8fa8',borderRadius:'10px',backgroundColor:'#1a263b',minWidth:'0'},
          {mobile:{minHeight:'72px'}});
      }),grid('repeat(6, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(3, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'}}),
      body('sponsor-note','A logóhelyek nem jelentenek fennálló partnerkapcsolatot. Cseréld le őket a saját, engedélyezett partnerlogóidra.',{fontSize:'14px',textAlign:'center'})
    ],{backgroundColor:'#111e30',borderRadius:'0',padding:'36px 24px'},editorialResponsive),
  block('metric-highlights','business','Eredmények és mérőszámok','Három különálló, szerkeszthető mérőszámkiemelés. A számok nincs megadva állapotban indulnak, nem automatikus vagy kitalált statisztikák.',
    ['Mérföldkövek','3 szerkeszthető mérőszám • nincs kitalált szám'],[
      heading('metrics-title','Eredmények számokban'),
      section('metrics-grid','Mérőszámok',[
        section('metric-a','Első mérőszám',[heading('metric-a-label','Első mérőszám',3),body('metric-a-value','—',{fontSize:'44px',lineHeight:'1',fontWeight:'700',color:'#9de7de'})],{...card,textAlign:'center'}),
        section('metric-b','Második mérőszám',[heading('metric-b-label','Második mérőszám',3),body('metric-b-value','—',{fontSize:'44px',lineHeight:'1',fontWeight:'700',color:'#9de7de'})],{...card,textAlign:'center'}),
        section('metric-c','Harmadik mérőszám',[heading('metric-c-label','Harmadik mérőszám',3),body('metric-c-value','—',{fontSize:'44px',lineHeight:'1',fontWeight:'700',color:'#9de7de'})],{...card,textAlign:'center'})
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}}),
      body('metric-note','Csak ellenőrzött adatot, a releváns időpontot és szükség esetén forrást jeleníts meg.',{fontSize:'14px'})
    ],{backgroundColor:'#102b2b',border:'1px solid #34606b',borderRadius:'0'},editorialResponsive),
  block('product-spotlight','content','Termékbemutató – kiemelés','Termékleírás, szerkeszthető jellemzőlista és külön vizuális terület; nem hoz létre terméket, árat vagy vásárlási linket.',
    ['Kiemelt termék','Képhely • leírás • tulajdonságok'],[
      section('product-grid','Termékbemutató elrendezése',[
        section('product-visual','Termékvizuál helye',[body('product-visual-label','Termékfotó helye',{fontWeight:'700',textAlign:'center'})],{...card,minHeight:'300px',alignItems:'center',justifyContent:'center',border:'2px dashed #8ca4a9',backgroundColor:'#243d43'},{tablet:{minHeight:'220px'},mobile:{minHeight:'190px'}}),
        section('product-detail','Termék részletei',[
          eyebrow('product-label','KIEMELT TERMÉK',{color:'#a7eceb'}),heading('product-title','Termék neve'),
          body('product-description','Írd le a termék használatát, jellemzőit vagy anyagát.'),
          {key:'product-facts',type:'list',name:'Termékjellemzők',props:{ordered:false,items:[{text:'Első termékjellemző'},{text:'Második termékjellemző'},{text:'Harmadik termékjellemző'}]},style:{color:'#d0daeb',lineHeight:'1.6',margin:'0'}},
          body('product-availability','Ár és elérhetőség: nincs megadva.',{fontWeight:'700',color:'#a7eceb'})
        ],{...column(),justifyContent:'center'})
      ],grid(),collapse)
    ],{backgroundColor:'#13272c',border:'1px solid #365c65',borderRadius:'0'},editorialResponsive),
  block('event-agenda','content','Eseményprogram – napirend','Natív, szerkeszthető programtábla dátum és konkrét időpont nélkül; helyi eseményekhez, konferenciához vagy webinárhoz.',
    ['Az esemény programja','Szerkeszthető napirend, nincs kitalált időpont'],[
      eyebrow('event-label','PROGRAM'),heading('event-title','Az esemény programja'),
      {key:'event-table',type:'table',name:'Esemény napirendje',props:{caption:'Esemény napirendje',header:true,rowHeader:true,sortable:false,rows:[
        ['Időpont','Programpont','Részletek'],['Egyeztetés','Megnyitó','Bemutatkozás'],['Egyeztetés','Fő program','Téma és tudnivalók'],['Egyeztetés','Zárás','Összefoglalás']
      ]},style:{width:'100%',minWidth:'0',backgroundColor:'#2b2235',borderRadius:'12px',color:'#f8fafc',padding:'12px'}},
      body('event-note','Töltsd ki a valós időpontokat és a pontos programpontokat a közzététel előtt.',{fontSize:'14px'})
    ],{backgroundColor:'#221b2c',border:'1px solid #58497b',borderRadius:'0'},editorialResponsive),
  block('article-outline','content','Hosszú cikk – tartalomjegyzék','Szerkeszthető cikkstruktúra három működő, oldalon belüli szakaszugrással; a célpontok minden beszúrásnál új, független node-ok.',
    ['Tartalomjegyzék • bevezetés • részletek','3 valódi navigációs művelet'],[
      heading('article-title','Cikk címe'),
      section('article-grid','Cikk és tartalomjegyzék',[
        section('article-nav','Tartalomjegyzék',[
          heading('article-nav-title','Tartalomjegyzék',3),
          action('article-jump-intro','Bevezetés','article-intro'),
          action('article-jump-detail','Részletek','article-detail'),
          action('article-jump-summary','Összefoglalás','article-summary')
        ],{...card,alignSelf:'start'}),
        section('article-body','Cikk tartalma',[
          heading('article-intro','Bevezetés',3),body('article-intro-text','Mutasd be röviden a témát és a cikk célját.'),
          heading('article-detail','Részletek',3),body('article-detail-text','Ide kerülhet a részletes, saját szerkesztésű tartalom.'),
          heading('article-summary','Összefoglalás',3),body('article-summary-text','Fogalmazd meg a cikk legfontosabb tanulságait.')
        ],{...column('18px'),maxWidth:'760px'})
      ],grid('minmax(0, 1fr) minmax(0, 3fr)'),{tablet:{gridTemplateColumns:'minmax(0, 1fr)'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ],{backgroundColor:'#182333',borderRadius:'0'},editorialResponsive),
  block('contact-directory','contact','Kapcsolati információk','Külön szerkeszthető elérhetőségi és ügyintézési információk. Nincsenek kitalált e-mail-címek, telefonszámok vagy inaktív űrlapok.',
    ['Kapcsolat','Elérhetőségek • gyakorlati tudnivalók'],[
      heading('contact-title','Lépj kapcsolatba velünk'),
      section('contact-grid','Kapcsolati információk elrendezése',[
        section('contact-channels','Elérhetőségek',[heading('contact-channels-title','Elérhetőségek',3),{key:'contact-list',type:'list',name:'Kapcsolati adatok',props:{ordered:false,items:[{text:'E-mail: nincs megadva'},{text:'Telefon: nincs megadva'},{text:'Cím: nincs megadva'}]},style:{lineHeight:'1.8',margin:'0',color:'#d0daeb'}}],card),
        section('contact-hours','Tudnivalók',[heading('contact-hours-title','Ügyintézés',3),body('contact-hours-text','Írd le a tényleges elérhetőségi időt és a megkeresések módját.')],card)
      ],grid(),collapse),
      body('contact-note','A publikálás előtt töltsd ki azokat a valós elérhetőségeket, amelyeket nyilvánosan meg szeretnél jeleníteni.',{fontSize:'14px'})
    ],{backgroundColor:'#172a35',borderRadius:'0'},editorialResponsive)
]);

const BY_ID = new Map(EDITOR_BLOCK_CATALOG.map(block => [block.id,block]));
export function getEditorBlockTemplate(id) { return BY_ID.get(id) ?? null; }

/** Shared render/public capability gate. Merely naming an imported legacy
 * placeholder 'component' or 'custom' never enables its new renderer. The
 * marker describes detached editable children, not shared-master linkage.
 */
export function isDetachedReusableBlock(node) {
  if (!node || node.metadata?.contentVersion !== 1 || node.metadata?.detachedBlockVersion !== DETACHED_BLOCK_VERSION ||
      node.component !== null || !Array.isArray(node.children) || node.children.length === 0) return false;
  if (node.type === 'component') return node.metadata.blockKind === 'template' &&
    typeof node.metadata.blockTemplateId === 'string' && BY_ID.has(node.metadata.blockTemplateId);
  return node.type === 'custom' && node.metadata.blockKind === 'selection';
}
