/*
 * Curated, detached Page Model patterns. They adapt responsive hero,
 * feature-card, and album-grid layout ideas from Bootstrap 5.3's open examples
 * (https://getbootstrap.com/docs/5.3/examples/; MIT-licensed toolkit,
 * https://github.com/twbs/bootstrap/blob/v5.3.8/LICENSE). The actual content,
 * colors, styles and node implementation are original, with no imported HTML,
 * Bootstrap runtime, remote assets, or executable snippets.
 */
import { SCHEMA_VERSION } from '../schema.js?v=20261202-editor-advanced-v1';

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
const grid = (columns='repeat(2, minmax(0, 1fr))') => ({display:'grid',gridTemplateColumns:columns,gap:'16px',alignItems:'stretch',minWidth:'0'});
const collapse = {mobile:{gridTemplateColumns:'minmax(0, 1fr)'}};
const card = {display:'flex',flexDirection:'column',gap:'10px',padding:'22px',borderRadius:'16px',border:'1px solid #35465e',backgroundColor:'#1a263b',minWidth:'0',color:'#f8fafc'};
const column = (gap='14px') => ({display:'flex',flexDirection:'column',gap,minWidth:'0'});
const eyebrow = (key,text) => ({
  key,type:'text',name:'Szekció felirat',props:{text},
  style:{color:'#a9c5ff',fontSize:'13px',fontWeight:'700',letterSpacing:'0.08em',margin:'0'}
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
const action = (key,text,targetKey) => ({
  key,type:'button',name:text,props:{text,href:''},
  style:{alignSelf:'flex-start',backgroundColor:'#a9c5ff',color:'#14213a',fontWeight:'700',borderRadius:'12px',padding:'12px 20px'},
  interaction:{schemaVersion:1,event:'click',action:'scroll-to',targetKey}
});
const section = (key,name,children,style={},responsive={}) => ({
  key,type:'section',name,children,style,responsive
});
const infoCard = (key,label,title,description) => section(key,title,[
  eyebrow(key+'-label',label),heading(key+'-title',title,3),body(key+'-body',description)
],card,{mobile:{padding:'18px'}});
const block = (id,label,description,preview,children,style={}) => ({
  id,version:DETACHED_BLOCK_VERSION,schemaVersion:SCHEMA_VERSION,label,description,preview,
  root:{key:'block',type:'component',name:label,children,style:{...surface,...style},responsive:blockResponsive}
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
    ],{padding:'28px 32px',borderRadius:'18px'})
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
