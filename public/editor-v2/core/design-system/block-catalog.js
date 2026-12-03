/*
 * Curated, detached Page Model patterns. They adapt responsive hero,
 * feature-card, and album-grid layout ideas from Bootstrap 5.3's open examples
 * (https://getbootstrap.com/docs/5.3/examples/; MIT-licensed toolkit,
 * https://github.com/twbs/bootstrap/blob/v5.3.8/LICENSE). The actual content,
 * colors, styles and node implementation are original, with no imported HTML,
 * Bootstrap runtime, remote assets, or executable snippets.
 */
import { SCHEMA_VERSION } from '../schema.js?v=20261203-editor-save-workspace-v1';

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
const block = (id,label,description,preview,children,style={},responsive=blockResponsive) => ({
  id,version:DETACHED_BLOCK_VERSION,schemaVersion:SCHEMA_VERSION,label,description,preview,
  root:{key:'block',type:'component',name:label,children,style:{...surface,...style},responsive}
});

export const EDITOR_BLOCK_CATALOG = freeze([
  block('creator-hero','Creator nyitóblokk','Kétoszlopos nyitó szekció működő, oldalon belüli gombbal.',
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
  block('schedule-board','Élő menetrend','Az aktuális webhely valódi, dinamikus adásrendje, nem kézzel kitöltött mintadátumok.',
    ['Következő közvetítések','Az Adásrendből töltődik be'],[
      eyebrow('schedule-label','ADÁSREND'),
      heading('schedule-title','Következő közvetítések'),
      body('schedule-intro','Az aktuális programban találod a tervezett és élő adásokat.'),
      {key:'schedule',type:'schedule',name:'Dinamikus adásrend',props:{schedule:{version:1,mode:'upcoming',limit:6,emptyText:'Jelenleg nincs ütemezett adás.'}},style:{width:'100%',minWidth:'0'}}
    ]),
  block('content-grid','Tartalomkártyák','Háromoszlopos szerkeszthető témarács; nem tartalmaz kitalált videókat, statisztikát vagy linket.',
    ['Fedezd fel a tartalmakat!','3 tartalomkártya'],[
      eyebrow('content-label','TARTALMAK'),
      heading('content-title','Találd meg a neked szóló tartalmat'),
      section('cards','Tartalomrács',[
        infoCard('streams','ÉLŐ','Közvetítések','Közös játék és beszélgetés élőben.'),
        infoCard('videos','VIDEÓ','Visszanézés','Hosszabb tartalmak és emlékezetes játékpillanatok.'),
        infoCard('clips','RÖVID','Klipek','Rövid, könnyen megosztható pillanatok.')
      ],grid('repeat(3, minmax(0, 1fr))'),{tablet:{gridTemplateColumns:'repeat(2, minmax(0, 1fr))'},mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ]),
  block('creator-about','Bemutatkozás','Hangulatos, kétoszlopos alkotói profil, fotó vagy személyes állítás nélkül.',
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
  block('community-callout','Közösségi felhívás','Felhívás és valóban megnyitható közösségi szabályok.',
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
  block('partner-intro','Partneri és üzleti blokk','Kétoszlopos együttműködési bemutatkozás – kitalált partnerek és eredmények nélkül.',
    ['Együtt alkotva','Kapcsolódási lehetőségek'],[
      eyebrow('partner-label','ÜZLETI KAPCSOLATOK'),heading('partner-title','Együtt alkotva'),
      body('partner-copy','A tartalom és a közösség lehetőséget ad kreatív együttműködésekre.'),
      section('partner-cards','Együttműködési témák',[
        infoCard('creative','KREATÍV','Közös tartalom','Együttműködés játékos, szórakoztató vagy edukatív tartalmakban.'),
        infoCard('events','KÖZÖSSÉGI','Közös esemény','Egy közös program, kihívás vagy beszélgetés koncepciója.')
      ],grid(),collapse)
    ]),
  block('creator-faq','Gyakori kérdések','Bővíthető, billentyűzettel is használható harmonika ténylegesen működő kérdésekkel.',
    ['Gyakori kérdések','3 lenyitható válasz'],[
      eyebrow('faq-label','SEGÍTSÉG'),heading('faq-title','Gyakori kérdések'),
      {key:'faq',type:'accordion',name:'Gyakori kérdések és válaszok',props:{ariaLabel:'Gyakori kérdések',singleOpen:true,openFirst:false,items:[
        {title:'Hol találom a következő adásokat?',text:'Nézd meg az aktuális Adásrendet. A program változhat, ezért érdemes mindig a friss információt ellenőrizni.'},
        {title:'Mit tegyek, ha módosul a program?',text:'Keresd a legfrissebb programot a csatornán vagy az aktuális menetrendben.'},
        {title:'Hogyan kapcsolódhatok be?',text:'Az elérhető közösségi felületeken tartsd tiszteletben a szabályokat és a többi tagot.'}
      ]},style:{padding:'18px',borderRadius:'16px',backgroundColor:'#1a263b',color:'#f8fafc'}}
    ]),
  block('creator-footer','Creator lábléc','Szemantikus lábléc saját márkaszöveggel és működő kezdőlap linkkel.',
    ['CREATOR STUDIO','Kezdőlap • szerkeszthető lábléc'],[
      {key:'footer',type:'footer',name:'Lábléc tartalma',style:{...grid(),alignItems:'center'},responsive:collapse,children:[
        section('footer-brand','Márkaszöveg',[
          heading('footer-title','CREATOR STUDIO',3,{fontSize:'20px'}),
          body('footer-text','Játék. Élmény. Közösség.',{fontSize:'14px'})
        ],column('8px')),
        {key:'footer-home',type:'link',name:'Kezdőlap hivatkozás',props:{text:'Kezdőlap',href:'/'},style:{color:'#a9c5ff',fontWeight:'600',justifySelf:'end'},responsive:{mobile:{justifySelf:'start'}}}
      ]}
    ],{padding:'28px 32px',borderRadius:'18px'}),
  block('creator-media-kit','Alkotói médiacsomag','Professzionális médiacsomag valós ajánlható formátumok szabad szerkesztéséhez, kitalált nézettség és ügyfélreferencia nélkül.',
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
  block('highlight-editorial','Kiemelt tartalmak – magazin','Magazinszerű kiemelés és valódi, lapozható témaválasztó; a saját videók és klipek később illeszthetők be, nincs kitalált borító vagy lejátszó.',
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
  block('community-guide','Közösségi útmutató','Három valóban működő, oldalon belüli navigációs gomb a csatlakozás, élő adás és beszélgetés szerkeszthető útmutatóihoz.',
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
  block('stream-news','Stream hírek és következő adás','Szerkeszthető hírszakasz és a webhely valódi következő adásának dinamikus megjelenítése. Nincsenek kitalált események vagy időpontok.',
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
  block('collaboration-cta','Üzleti megkeresés – brief','Kiemelt partneri felhívás és gyakorlati, szerkeszthető brief-útmutató–valós kapcsolati adat megadása előtt sem használ hibás linket.',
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
    ],{backgroundColor:'#2a2216',border:'1px solid #7d6139',borderRadius:'0'},editorialResponsive)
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
