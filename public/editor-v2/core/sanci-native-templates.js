import {SANCI_BRAND_ROUTES} from './sanci-brand-routes.js?v=20261205-route-shell-v1';
/* SANCI-owned, declarative template content. No networking or publishing. */
import {createPage, createDocument, createNode} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {normalizeElementContent, CONTENT_FIELDS} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {normalizeScheduleConfig} from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {catalogTemplates} from './sanci-native-catalog-templates.js?v=20261205-runtime-parity-v1';
import {creatorTemplates} from './sanci-native-creator-templates.js?v=20261205-runtime-parity-v1';
import {assertValidEditorDocument} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';

const C = Object.freeze({base:'#09090c', card:'#16161d', line:'#38363f', white:'#f8f6fa', muted:'#c9c4ce', red:'#ff5669', ink:'#3a1622'});
const TWITCH='https://www.twitch.tv/sanci9517';
const YOUTUBE='https://www.youtube.com/@sanci9517vod';
const TIKTOK='https://www.tiktok.com/@sanci9517twitch';
const headline = {fontFamily:'Bricolage Grotesque',fontSize:'32px',fontWeight:'800',lineHeight:'1.08',letterSpacing:'-0.035em',margin:'0',color:C.white};
const copy = {fontFamily:'Inter',fontSize:'17px',lineHeight:'1.55',margin:'0',color:C.muted};
const flow = {display:'flex',flexDirection:'column',gap:'14px',minWidth:'0'};
const rail = {width:'100%',maxWidth:'1140px',margin:'0 auto',minWidth:'0'};
const centered = {alignItems:'center',textAlign:'center'};
const card = {...flow,padding:'24px',border:'1px solid '+C.line,borderRadius:'20px',backgroundColor:C.card};
const mobilePad = {mobile:{padding:'18px'}};
const h=(name,text,level,style={},responsive={})=>({type:'heading',name,props:{text,level},style:{...headline,...style},responsive});
const p=(name,text,style={})=>({type:'text',name,props:{text},style:{...copy,...style}});
const micro=(name,text)=>p(name,text,{color:C.red,fontSize:'13px',fontWeight:'700',letterSpacing:'0.08em'});
const section=(name,children,style={},responsive={})=>({type:'section',name,children,style,responsive});
const link=(text,href,primary=false,glyph='none')=>({type:'link',name:text,props:{text,href,target:'_self',glyph},
 style:{display:'inline-block',padding:'10px 14px',borderRadius:'12px',fontFamily:'Inter',fontWeight:'700',lineHeight:'1.35',
 backgroundColor:primary?C.red:C.card,color:primary?C.base:C.white,border:'1px solid '+(primary?C.red:C.line)}});
const image=(name,src,alt,style={},props={})=>({type:'image',name,props:{src,alt,...props},style});
const ASSET='/assets/sanci-v3/';
const grid=(name,children,columns='repeat(2, minmax(0, 1fr))',tablet=columns)=>section(name,children,
 {...rail,display:'grid',gridTemplateColumns:columns,gap:'18px',alignItems:'stretch'},
 {tablet:{gridTemplateColumns:tablet},mobile:{gridTemplateColumns:'minmax(0, 1fr)',gap:'14px'}});
const innerCard=(name,children)=>section(name,children,card,mobilePad);
const next=(mode,emptyText,config={})=>({type:'schedule',name:mode==='next'?'Adásrendből: következő adás':'Adásrendből: a hét közvetítései',
 props:{schedule:{version:1,mode,limit:mode==='next'?1:7,emptyText,...config}},style:{width:'100%',minWidth:'0'}});
const signature=()=>h('Sanci · akadálymentes főcím','Sanci',1,
 {position:'absolute',width:'1px',height:'1px',overflow:'hidden',fontSize:'1px',color:'#00000000'});
const top=(label,title,intro)=>section(title,[micro('Szakaszjelölő',label),h(title,title,1,{fontSize:'58px'},{tablet:{fontSize:'48px'},mobile:{fontSize:'38px'}}),
 p('Bevezető',intro,{maxWidth:'650px'})],{...rail,...card,...centered,padding:'48px 24px'},{mobile:{padding:'34px 18px'}});

const anchor=(spec,id)=>({...spec,accessibility:{...spec.accessibility,id}});
const actions=(name,children)=>section(name,children,{display:'flex',flexWrap:'wrap',gap:'10px',alignItems:'center'});
const subnav=(name,items,current)=>section(name,items.map(([label,href])=>link(label,href,href===current)),
 {...rail,display:'flex',flexWrap:'wrap',gap:'8px',justifyContent:'center'});
const aboutLinks=[['Rólam','/rolam/'],['Műsorok','/musorok/']];
const contactLinks=[['Kapcsolat','/kapcsolat/'],['Együttműködés','/egyuttmukodes/']];
const glyph=(id,size='56px')=>image('Eredeti SANCI-ikon · '+id,ASSET+'glyphs/'+id+'.svg','',
 {width:size,height:size,flexShrink:'0'},{decorative:true,fit:'contain',ratio:'1 / 1'});
const titleBlock=(name,label,title,children,style={})=>section(name,[
 micro(name+' · címke',label),h(name+' · címsor',title,2),...children
],{...rail,...card,...style},mobilePad);
function home() {
 const channel=(id,title,copyText,cta,href)=>section(title+' kiemeléshely',[
   section(title+' ikon háttere',[glyph(id,'60px')],{backgroundColor:id==='youtube'?'#6c2b38':'#322743',borderRadius:'12px',display:'flex',alignItems:'center',justifyContent:'center',minHeight:'108px'}),
   section(title+' kiemelés szerkeszthető szövege',[h(title+' címsor',title,3,{fontSize:'24px'}),p(title+' leírás',copyText),link(cta,href)],flow)
 ],{...card,display:'grid',gridTemplateColumns:'minmax(0, 1fr) minmax(0, 2fr)',alignItems:'center',padding:'14px'},{mobile:{gridTemplateColumns:'minmax(0, 1fr) minmax(0, 2fr)',padding:'12px'}});
 return [
  section('Nyitóblokk',[
   image('Nyitókép · Dark Depth orbit',ASSET+'orbit-san.webp','',{position:'absolute',top:'0px',left:'0px',width:'100%',height:'100%',opacity:'0.67',zIndex:'0'},{decorative:true,fit:'cover',loading:'eager',ratio:'auto'}),
   section('Nyitóblokk szerkeszthető feliratai',[
    micro('Márkafelirat','Magyar gaming stream'),signature(),
    image('Animált SANCI-aláírás',ASSET+'sanci-signature.svg','',{width:'100%',maxWidth:'390px',margin:'0 auto'},{decorative:true,fit:'contain',loading:'eager'}),
    p('Jelmondat','Egy kör még.',{fontFamily:'Bricolage Grotesque',fontSize:'42px',fontWeight:'800',color:C.white}),
    p('Nyitószöveg','Fortnite, Hearthstone és bármi, amiről azt hiszem, belefér még egy kör.',{maxWidth:'540px'}),
   ],{...flow,...centered,position:'relative',zIndex:'1',width:'100%'})
  ],{...card,width:'100%',...centered,position:'relative',overflow:'hidden',backgroundColor:'#101014',padding:'78px 24px',border:'0',borderRadius:'0'},{mobile:{padding:'42px 18px'}}),
  grid('Főoldali páros: adás és napló',[
    anchor(section('Következő adás',[
      h('Adáskártya címe','Következő adás',2,{fontSize:'25px'}),
      section('Képes adáskártya',[
       image('Eredeti adáskártya háttérképe',ASSET+'depth-world.webp','',{width:'100%',height:'100%',minHeight:'160px',borderRadius:'12px'},{decorative:true,fit:'cover',ratio:'auto',loading:'eager'}),
       section('Adáskártya adatai',[micro('Adáskártya címkéje','Adásrend'),next('next','Nézd meg, mikor jövök legközelebb.'),link('Adásrend megnyitása','/adasrend/',true)],flow)
      ],{...card,padding:'12px',display:'grid',gridTemplateColumns:'minmax(0, 1fr) minmax(0, 1fr)'},{mobile:{gridTemplateColumns:'minmax(0, 1fr)'}})
    ],flow),'kovetkezo-adas'),
    anchor(section('Most Sancinál',[
      h('Naplókártya címe','Most Sancinál',2,{fontSize:'25px'}),
      innerCard('Kiemelt naplóírás',[
       micro('Napló témája','A naplóból · Vágás'),
       h('Kiemelt naplóbejegyzés','Az első három másodperc',3,{fontSize:'24px'}),
       p('Naplóajánló','Adás közben egyértelmű, miért jó egy jelenet. A klip nézője viszont nem látta, mi történt előtte. Így adok neki kapaszkodót.'),
       link('Elolvasom a Naplóban','/naplo/harom-masodperc/')
      ])
    ],flow),'most-sancinal')
   ],'minmax(0, 1.48fr) minmax(0, 1fr)','minmax(0, 1fr)'),
  anchor(section('Kiemelések és csatornák',[
    h('Kiemelések címe','Kiemelések',2,{fontSize:'25px'}),
    grid('Kiemeléshelyek',[
      channel('youtube','YouTube','Vágott videók, Shorts és teljes adások.','Videók és formátumok','/youtube/'),
      channel('tiktok','TikTok','Rövid jelenetek a streamekből.','TikTok a SANCI-oldalon','/tiktok/')]),
    h('Csatornalinkek címe','Itt találsz meg',3,{fontSize:'22px'}),
    section('Hivatalos csatornalinkek',[link('Twitch',TWITCH,false,'twitch'),link('YouTube',YOUTUBE,false,'youtube'),link('TikTok',TIKTOK,false,'tiktok')],
      {display:'flex',flexWrap:'wrap',gap:'8px',justifyContent:'center'}),
  ],{...rail,...flow}),'kiemelesek'),
  anchor(section('Szponzoráció · alapállapot valódi partner nélkül',[
    {type:'sponsor',name:'Mozgó, megállítható szponzorációs felhívás',props:{title:'Szponzoráció',headingLevel:'2',sponsorPurpose:'invitation',ctaLabel:'Együttműködés',href:'/egyuttmukodes/',sponsorLayout:'loop',sponsorMotionSpeed:'normal',sponsorMotionGap:'wide',sponsorEdgeFade:'soft',items:[]},style:{width:'100%',minWidth:'0'}},
  ],{...rail,...card},mobilePad),'szponzoracios-sav')
 ];
}
function about() {
 return [
  subnav('Rólam · aloldalak',aboutLinks,'/rolam/'),
  top('Rólam / SANCI','Szia, Sanci vagyok.', 'Szia! Sándor vagyok. Adás elején általában csendesebb vagyok, de ha valaki bedob valamit a chaten, hamar belelendülök.'),
  titleBlock('A stream mögött','A stream mögött','A következő körben mást próbálok.',[
    p('Játék és chat','Nem csak a nyertes meccsek miatt ülök le játszani. Néha a Fortnite kap el, máskor egy új paklit próbálgatok Hearthstone-ban, vagy belenézek egy indie játékba. Szeretem, ha a chatből jön az ötlet, merre menjünk tovább.'),
    {type:'quote',name:'Személyes mottó',props:{text:'Tökéletes nincs. Mindig van jobb.'},style:{...headline,fontSize:'29px',borderLeft:'4px solid '+C.red,padding:'16px'}},
    link('Ilyen egy adás','/twitch/',true)
  ]),
  titleBlock('Két műszak között','Két műszak között','Munka után, amikor belefér.',[
    p('Munka és tervek','Munka mellett építem a csatornát. Két műszakban dolgozom, ezért akkor írok ki adást, amikor már biztosan belefér. Most a vágást tanulom, és szeretnék idővel több játékot rendesen bemutatni: mit szeretek bennük, mivel küszködtem, és kinek ajánlanám.'),
    p('A csatorna kezdete','Jó lenne úgy visszanézni erre az időszakra, hogy néhányan még emlékeznek, milyen volt az elején. Ha csak benézel, vagy bedobsz egy játékötletet a chatbe, már annak is örülök.'),
    {type:'dropdown',name:'Lenyitható pulcsiterv képpel és linkkel',props:{ariaLabel:'Pulcsiterv',appearance:'sanci',singleOpen:false,openFirst:false,items:[{title:'Egy apróság a pulcsiról',src:ASSET+'sanci-kapucni.webp',alt:'Kapucnis SANCI-figura, hátulról',text:'Ez még csak terv. A logót már kipróbáltam pulcsin, itt ilyen lenne hátulról.',ctaLabel:'Megnézem a tervet',href:'/merch/',fit:'contain',target:'_self'}]},style:{width:'100%',minWidth:'0'}}
  ]),
 ];
}
function schedule(){
 return [
  top('SANCI műsornaptár','Adásrend.', 'A játék változhat, az időpont itt lesz. A meghirdetett adásokat magyar idő szerint látod.'),
  section('Következő adás és kiemelt klip',[next('next','Most nincs kiírt következő adás.',{showCalendarExport:true,showEndTime:true,showStatus:true,showNotes:true}),
   grid('Korábbi műsor ajánló',[
    image('Klip az egyik adásból',ASSET+'depth-world.webp','Klip az egyik adásból',{width:'100%',borderRadius:'16px'},{fit:'cover',ratio:'16 / 9'}),
    section('Amíg jön a következő kör',[micro('Műsor címkéje','Adásrend'),h('Ajánló címe','Amíg jön a következő kör.',2),p('Ajánló','Nézz bele egy korábbi adásba.'),link('Korábbi adások és klipek','/twitch/'),link('Ugrás a heti beosztásra','#heti-menetrend')],flow)
   ])],{...rail,...card},mobilePad),
  anchor(titleBlock('Heti adásrend','Heti menetrend','Melyik nap?',[
   micro('Időzóna','Europe/Budapest'),next('week','Erre a hétre még nincs meghirdetett adás.',{limit:50,statuses:['scheduled','live','completed'],weekView:'week',allowWeekViewToggle:true,showCalendarExport:true,showEndTime:true,showStatus:true,showNotes:true}),
   p('Menetrend megjegyzés','Csak a biztos időpontok kerülnek ide. Ha nincs meghirdetett adás, később nézz vissza.')
  ]),'heti-menetrend'),
  titleBlock('Visszanézés','Nem érsz rá?','Visszanézés.',[
   p('Twitch archívum','A korábbi élő adásokat a Twitch archívumában találod.'),
   link('Megnézem a korábbi adásokat',TWITCH+'/videos')
  ])
 ];
}
const PUBLIC_CONTACT='mailto:sandor.bogadi95@gmail.com';
const businessTopic=PUBLIC_CONTACT+'?subject=SANCI%20egy%C3%BCttm%C5%B1k%C3%B6d%C3%A9s';
const siteIssue=PUBLIC_CONTACT+'?subject=SANCI%20oldalhiba';
const info=(name,label,title,description,action)=>innerCard(name,[
 micro(name+' · témacímke',label),h(name+' · címsor',title,3,{fontSize:'22px'}),p(name+' · szöveg',description),
 ...(action?[link(...action)]:[])
]);
function journal(){
 const articles=[
  ['Haladás','Játék','Három kör, egyetlen cél','Válassz egy dolgot, és nézd meg, mi történik három meccsen. Ne mindent egyszerre javíts.','/naplo/egy-valtoztatas/'],
  ['Pakli','Hearthstone','Egy pakli, több játék','Kezdőként egy paklin könnyebb észrevenni, min múlt a parti.','/naplo/hearthstone-elso-pakli/'],
  ['Klip','Vágás','Egy jelenet, nem két óra','Jelöld meg adás közben, amit visszanéznél. A vágásnál már tudod, honnan indulj.','/naplo/harom-masodperc/'],
  ['Új játék','Indie játékok','Az első este egy új játékban','Miért indítanám el másnap is? Három dolog, amit az első pályán figyelek.','/naplo/indie-elso-este/'],
 ];
 return [
  section('Napló nyitóblokk',[micro('Napló címkéje','Napló / SANCI'),h('Napló főcíme','A meccs után.',1,{fontSize:'64px',color:'#2d2029'},{mobile:{fontSize:'40px'}}),
   p('Napló bevezető','Amit egy meccsből, egy új játékból vagy a vágásból megtanultam. Magamnak is elteszem, hogy legyen mihez visszanyúlni a következő kör előtt.',{maxWidth:'650px',color:'#4b3744'}),
   link('Ugrás az írásokhoz','#naplo-irasok')],{...rail,...card,...centered,backgroundColor:'#cec6bb',padding:'56px 24px'},{mobile:{padding:'32px 18px'}}),
  titleBlock('Kiemelt naplóírás','Fortnite · Duó','Három mondat. Egy jobb kör.',[
    p('Kiemelt írás ajánlója','Mit látsz, mit kérsz, és mikor változik a terv? Nem kell folyamatosan beszélni. A jó jelzésből a társad tudja, mi legyen a következő lépés.'),
    link('Elolvasom a Naplóban','/naplo/duo-jelzes/',true),
  ],{backgroundColor:C.ink}),
  anchor(section('Naplóírások',[
   micro('Naplóírások címkéje','A naplóból'),h('Naplóírások címe','Mit próbálj ki?',2),
   grid('Naplókártyák',articles.map(([id,label,title,description,url])=>info(id,label,title,description,['Elolvasom: '+title,url]))),
  ],{...rail,...flow}),'naplo-irasok'),
 ];
}
function partnership(){
 return [
  subnav('Kapcsolat · aloldalak',contactLinks,'/egyuttmukodes/'),
  section('Együttműködés nyitóblokk',[micro('Márkafelirat','Együttműködés'),h('Főcím','Csináljunk együtt valamit.',1,{fontSize:'58px'},{mobile:{fontSize:'38px'}}),
   p('Bevezető','Akkor működik jól egy közös adás vagy videó, ha a téma hozzám is passzol, és a nézőknek is van benne valami érdekes.',{maxWidth:'650px'}),
   actions('Megkeresési lehetőségek',[link('Beszéljünk az ötletedről',businessTopic,true),link('Mutass egy példát','#pelda')])],{...rail,...card,...centered,padding:'48px 24px'},mobilePad),
  section('Ajánlati formátumok',[
   micro('Formátumok címkéje','Márkáknak · ajánlati formátumok'),h('Formátumok címe','Mit csinálhatunk együtt?',2),
   p('Formátumok megjegyzése','Ezek ötletek közös munkára, nem korábbi kampányok.'),
   grid('Három ajánlati formátum',[
    info('Élő','ÉLŐ','Közös játékkihívás','Egy játékhoz illő, könnyen követhető kihívás, amit a nézők is megértenek menet közben.'),
    info('Teszt','TESZT','Eszköz adás közben','Megmutatom, mit tud a saját játékom vagy vágásom közben, és azt is, hol jön ki a határa.'),
    info('Klip','RÖVID','Az adásból klip','Az adás egy jó jelenetéből külön rövid videót vágok, ami azoknak is érthető, akik nem látták az élőt.'),
   ],'repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))'),
  ],{...rail,...flow}),
  titleBlock('Üzleti megkeresés','Együttműködés','Induljunk az ötletedből.',[
   p('Megkeresés útmutatója','Írd meg, mire gondoltál, mikorra kellene, és van-e valami, aminek mindenképp szerepelnie kell. Onnan már könnyebb kitalálni, mi fér bele egy adásba vagy videóba.'),
   link('Írok e-mailt',PUBLIC_CONTACT,true),
  ],{backgroundColor:C.ink}),
  anchor(section('Kampányminta',[
   micro('Minta jelölése','Kampányminta · nem futó kampány'),h('Kampányminta címe','Így nézne ki egy közös adás.',2),
   grid('Kampány három fázisa',[
    info('1 · Adás előtt','Adás előtt','Mi lesz a kihívás?','Rövid beharangozó és pontos időpont az Adásrendben.'),
    info('2 · Élőben','Élőben','A közös kör','A játék és a partner szerepe egyetlen könnyen követhető szabályban.'),
    info('3 · Adás után','Adás után','A pillanat, ami megmarad','Külön vágott klip. Elérés és nézési idő csak akkor, ha valóban mérhető.'),
   ],'repeat(3, minmax(0, 1fr))','minmax(0, 1fr)'),
  ],{...rail,...flow}),'pelda'),
  titleBlock('Átláthatóság','A nézők felé','Legyen egyértelmű, mi fizetett.',[
   p('Fizetett együttműködés jelölése','Ha egy adás együttműködésben készül, ezt a nézők látni fogják. A megjelenés módját, a későbbi felhasználást és azt, hogy mit tudunk mérni, előre egyeztetjük.'),
  ])
 ];
}
function contact(){
 return [
  subnav('Kapcsolat · aloldalak',contactLinks,'/kapcsolat/'),
  top('Kapcsolat / SANCI','Írj, ha van egy ötleted.','Üzleti megkeresés és általános kérdés egy helyen.'),
  section('Kapcsolati lehetőségek',[
   h('Kapcsolati lehetőségek címe','Miben keresel?',2),
   grid('Három kapcsolati út',[
    info('Közösség','Nézőknek','Discord','Beszélgetés és közös játék az adások között.',['Közösség','/kozosseg/']),
    info('Üzleti email','Márkáknak','Üzleti e-mail','Írd meg az ötletet, a közönséget és az időzítést.',['E-mailt írok',PUBLIC_CONTACT]),
    info('Hibajelzés','Oldalhiba','Valami nem működik?','Írd meg, melyik oldalon, milyen eszközön és mire nyomtál rá. Képernyőkép is segít, ha nincs rajta személyes adat.',['Jelzem a hibát',siteIssue]),
   ],'repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))'),
  ],{...rail,...flow}),
 ];
}
const initialTemplates = Object.freeze({
 home:{title:'SANCI · Főoldal',description:'Magyar gaming stream, a következő adás és a SANCI-csatornák.',sections:home},
 about:{title:'SANCI · Rólam',description:'Ismerd meg Sancit és a csatornát.',sections:about},
 schedule:{title:'SANCI · Adásrend',description:'A SANCI-csatorna tervezett élő közvetítései.',sections:schedule},
 journal:{description:'SANCI napló: játék, adás és videóvágás.',sections:journal},
 partnership:{description:'Játékbemutatók, közös adások és vágott videók a SANCI-csatornával.',sections:partnership},
 contact:{description:'Közösség, üzleti megkeresés és hibajelzés.',sections:contact},
});

export const SANCI_TEMPLATE_SITE = 'site-default';
const initialCatalog = [
 {id:'sanci-native-home',key:'home',label:'SANCI · Főoldal',description:'Nyitóblokk, következő adás, naplóajánló és csatornák.',preview:['Sanci · Egy kör még.','Következő adás és Most Sancinál','Kiemelések és szponzoráció'],sectionCount:4},
 {id:'sanci-native-about',key:'about',label:'SANCI · Rólam',description:'Személyes bemutatkozás, játék és közösség.',preview:['Szia, Sanci vagyok.','A stream mögött','Két műszak között'],sectionCount:4},
 {id:'sanci-native-schedule',key:'schedule',label:'SANCI · Adásrend',description:'A következő adás és a heti program a webhely Adásrendjéből.',preview:['Következő adás','A heti program','Visszanézés'],sectionCount:4},
 {id:'sanci-native-journal',key:'journal',label:'SANCI · Napló',description:'Kiemelt írás és válogatott cikkek, saját szerkeszthető kártyákkal.',preview:['A meccs után.','Kiemelt írás','Játék és vágás'],sectionCount:3},
 {id:'sanci-native-partnership',key:'partnership',label:'SANCI · Együttműködés',description:'Közös adás, kipróbálás, rövid videó és üzleti kapcsolat.',preview:['Mit csinálhatunk együtt?','Kampányminta','Üzleti megkeresés'],sectionCount:6},
 {id:'sanci-native-contact',key:'contact',label:'SANCI · Kapcsolat',description:'Közösségi útvonal, üzleti e-mail és hibajelzés.',preview:['Miben keresel?','Közösség, üzleti e-mail, oldalhiba'],sectionCount:3}
];
const helpers={C,ASSET,TWITCH,YOUTUBE,TIKTOK,rail,flow,centered,card,mobilePad,h,p,micro,section,link,image,grid,innerCard,top,info,next};
const additions=[...creatorTemplates(helpers),...catalogTemplates(helpers)];
const templates=Object.freeze({...initialTemplates,...Object.fromEntries(additions.map(item=>[item.key,item]))});
const pathFor=key=>SANCI_BRAND_ROUTES.find(r=>r.key===key)?.path;
export const SANCI_TEMPLATE_CATALOG=Object.freeze([...initialCatalog,...additions.map(({sections,...item})=>item)].map(item=>Object.freeze({...item,publicPath:pathFor(item.key),preview:Object.freeze(item.preview),version:1,schemaVersion:1,category:'sanci'})));

export function instantiateSanciTemplate(key,{id,title,slug}){
 if (!Object.hasOwn(templates,key)) throw new Error('Ismeretlen SANCI-sablon.');
 const {description,sections}=templates[key];
 const page=createPage({id,name:title,slug});
 page.metadata.description=description;
 page.settings.templateId='sanci-native-'+key;
 const document=createDocument(page,{modern:true});
 const model=document.pages[page.id],root=model.nodes[model.rootId];
 Object.assign(root.style,{...flow,gap:'26px',padding:'28px 24px 48px',backgroundColor:C.base,color:C.white});
 root.responsive.mobile={padding:'16px 14px 28px',gap:'18px'};
 function attach(spec,parent) {
  const {type,name,style={},props={},responsive={},children=[],accessibility={},metadata={},dataBindings,visibility,states}=spec;
  const node=createNode(type,{name,parentId:parent.id,style:structuredClone(style),props:structuredClone(props),accessibility:structuredClone(accessibility),
   ...(dataBindings?{dataBindings:structuredClone(dataBindings)}:{}),...(visibility?{visibility:structuredClone(visibility)}:{}),...(states?{states:structuredClone(states)}:{}),
   responsive:{desktop:{},tablet:{},mobile:{},...structuredClone(responsive)},
   metadata:{...(type==='schedule'?{}:{contentVersion:1}),...(Object.keys(accessibility).length?{a11yVersion:1}:{}),...structuredClone(metadata)}});
  if(type==='schedule') node.props.schedule=normalizeScheduleConfig(node.props.schedule);
  if(Object.hasOwn(CONTENT_FIELDS,type)) node.props=normalizeElementContent(node,node.props);
  model.nodes[node.id]=node; parent.children.push(node.id);
  for (const child of children) attach(child,node);
 }
 for (const spec of sections()) attach(spec,root);
 assertValidEditorDocument(document);
 if (new TextEncoder().encode(JSON.stringify(document)).length>175000) throw Error('A sablon túllépte a méretkeretet.');
 return document;
}
