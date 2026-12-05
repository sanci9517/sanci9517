/* SANCI-owned, declarative template content. No networking or publishing. */
import {createPage, createDocument, createNode} from './schema.js?v=20261205-public-parity-v1';
import {normalizeElementContent, CONTENT_FIELDS} from './authored-content.js?v=20261205-public-parity-v1';
import {normalizeScheduleConfig} from './schedule-schema.js';
import {catalogTemplates} from './sanci-native-catalog-templates.js?v=20261205-public-parity-v1';
import {creatorTemplates} from './sanci-native-creator-templates.js?v=20261205-public-parity-v1';
import {assertValidEditorDocument} from './validation.js?v=20261205-public-parity-v1';

const C = Object.freeze({base:'#09090c', card:'#16161d', line:'#38363f', white:'#f8f6fa', muted:'#c9c4ce', red:'#ff5669', ink:'#3a1622'});
const TWITCH='https://www.twitch.tv/sanci9517';
const YOUTUBE='https://www.youtube.com/@sanci9517vod';
const TIKTOK='https://www.tiktok.com/@sanci9517twitch';
const headline = {fontSize:'32px',fontWeight:'700',lineHeight:'1.15',margin:'0',color:C.white};
const copy = {fontSize:'17px',lineHeight:'1.55',margin:'0',color:C.muted};
const flow = {display:'flex',flexDirection:'column',gap:'14px',minWidth:'0'};
const rail = {width:'100%',maxWidth:'1140px',margin:'0 auto',minWidth:'0'};
const centered = {alignItems:'center',textAlign:'center'};
const card = {...flow,padding:'24px',border:'1px solid '+C.line,borderRadius:'20px',backgroundColor:C.card};
const mobilePad = {mobile:{padding:'18px'}};
const h=(name,text,level,style={},responsive={})=>({type:'heading',name,props:{text,level},style:{...headline,...style},responsive});
const p=(name,text,style={})=>({type:'text',name,props:{text},style:{...copy,...style}});
const micro=(name,text)=>p(name,text,{color:C.red,fontSize:'13px',fontWeight:'700',letterSpacing:'0.08em'});
const section=(name,children,style={},responsive={})=>({type:'section',name,children,style,responsive});
const link=(text,href,primary=false)=>({type:'link',name:text,props:{text,href,target:'_self'},
 style:{display:'inline-block',padding:'10px 14px',borderRadius:'12px',fontWeight:'700',lineHeight:'1.35',
 backgroundColor:primary?C.red:C.card,color:primary?C.base:C.white,border:'1px solid '+(primary?C.red:C.line)}});
const image=(name,src,alt,style={},props={})=>({type:'image',name,props:{src,alt,...props},style});
const ASSET='/assets/sanci-v3/';
const grid=(name,children,columns='repeat(2, minmax(0, 1fr))',tablet=columns)=>section(name,children,
 {...rail,display:'grid',gridTemplateColumns:columns,gap:'18px',alignItems:'stretch'},
 {tablet:{gridTemplateColumns:tablet},mobile:{gridTemplateColumns:'minmax(0, 1fr)',gap:'14px'}});
const innerCard=(name,children)=>section(name,children,card,mobilePad);
const next=(mode,emptyText)=>({type:'schedule',name:mode==='next'?'Adásrendből: következő adás':'Adásrendből: a hét közvetítései',
 props:{schedule:{version:1,mode,limit:mode==='next'?1:7,emptyText}},style:{width:'100%',minWidth:'0'}});
const signature=()=>h('Sanci · akadálymentes főcím','Sanci',1,
 {position:'absolute',width:'1px',height:'1px',overflow:'hidden',fontSize:'1px',color:'#00000000'});
const top=(label,title,intro)=>section(title,[micro('Szakaszjelölő',label),h(title,title,1,{fontSize:'50px'},{mobile:{fontSize:'38px'}}),
 p('Bevezető',intro,{maxWidth:'650px'})],{...rail,...card,...centered,padding:'48px 24px'},{mobile:{padding:'34px 18px'}});

function home() {
 return [
  section('Nyitóblokk',[
   image('Nyitókép · Dark Depth orbit',ASSET+'orbit-san.webp','',{position:'absolute',top:'0px',left:'0px',width:'100%',height:'100%',opacity:'0.45',zIndex:'0'},{decorative:true,fit:'cover',loading:'eager',ratio:'auto'}),
   section('Nyitóblokk szerkeszthető feliratai',[
    micro('Márkafelirat','Magyar gaming stream'),signature(),
    image('Animált SANCI-aláírás',ASSET+'sanci-signature.svg','',{width:'100%',maxWidth:'390px',margin:'0 auto'},{decorative:true,fit:'contain',loading:'eager'}),
    p('Jelmondat','Egy kör még.',{fontSize:'32px',fontWeight:'700',color:C.white}),
    p('Nyitószöveg','Fortnite, Hearthstone és bármi, amiről azt hiszem, belefér még egy kör.',{maxWidth:'540px'}),
   ],{...flow,...centered,position:'relative',zIndex:'1',width:'100%'})
  ],{...rail,...card,...centered,position:'relative',overflow:'hidden',backgroundColor:C.base,padding:'52px 24px'},{mobile:{padding:'36px 18px'}}),
  grid('Főoldali páros: adás és napló',[
    innerCard('Következő adás',[
      h('Adáskártya címe','Következő adás',2),next('next','A következő adás időpontját még nem írtam ki.'),
      link('Adásrend megnyitása','/adasrend/',true)]),
    innerCard('Most Sancinál',[
      h('Naplókártya címe','Most Sancinál',2),micro('Napló témája','A naplóból · Vágás'),
      h('Kiemelt naplóbejegyzés','Az első három másodperc',3,{fontSize:'22px'}),
      p('Naplóajánló','Adás közben egyértelmű, miért jó egy jelenet. A klip nézője viszont nem látta, mi történt előtte. Így adok neki kapaszkodót.'),
      link('Elolvasom a Naplóban','/naplo/harom-masodperc/')])
   ],'minmax(0, 6fr) minmax(0, 5fr)','minmax(0, 1fr)'),
  section('Kiemelések és csatornák',[
    h('Kiemelések címe','Kiemelések',2),
    grid('Kiemeléshelyek',[
      innerCard('YouTube kiemeléshely',[
        h('YouTube címsor','YouTube',3,{fontSize:'22px'}),p('YouTube leírás','Vágott videók, Shorts és teljes adások.'),
        link('Videók és formátumok','/youtube/')]),
      innerCard('TikTok kiemeléshely',[
        h('TikTok címsor','TikTok',3,{fontSize:'22px'}),p('TikTok leírás','Rövid jelenetek a streamekből.'),
        link('TikTok a SANCI-oldalon','/tiktok/')])]),
    h('Csatornalinkek címe','Itt találsz meg',3,{fontSize:'22px'}),
    section('Hivatalos csatornalinkek',[link('Twitch',TWITCH),link('YouTube',YOUTUBE),link('TikTok',TIKTOK)],
      {display:'flex',flexWrap:'wrap',gap:'8px',justifyContent:'center'}),
  ],{...rail,...flow,...centered}),
  section('Szponzoráció · alapállapot valódi partner nélkül',[
    h('Szponzoráció címe','Szponzoráció',2,{fontFamily:'Georgia',fontStyle:'italic'}),
    link('Együttműködés','/egyuttmukodes/'),
  ],{...rail,...card,...centered},mobilePad),
 ];
}
function about() {
 return [
  top('Rólam','Szia, Sanci vagyok!', 'Munka mellett építem a csatornát. Szeretek játszani, most tanulom, hogyan lesz egy jó adásból olyan videó, amit később is érdemes megnézni.'),
  grid('Rólam: játék és közösség',[
   innerCard('Játék és tervek',[h('Játék és tervek címe','Mivel találkozol nálam?',2),
    p('Játékok','Van, hogy Fortnite-ozom, máskor Hearthstone-t vagy valami egészen mást veszek elő. Idővel több játékot is szeretnék bemutatni.')]),
   innerCard('Közösség',[h('Közösségi rész címe','Jó társaságban még egy kör',2),
    p('Közösségi szöveg','Nekem a közösség a lényeg. Ha van kivel együtt játszani és beszélgetni, a többi majd alakul.'),
    link('Közösség','/kozosseg/')]),
  ]),
 ];
}
function schedule(){
 return [
  top('SANCI Műsornaptár','Adásrend.', 'A játék változhat, az időpont itt lesz. A meghirdetett adásokat magyar idő szerint látod.'),
  section('Következő adás és kiemelt klip',[h('Következő adás címe','Következő adás',2),next('next','Most nincs kiírt következő adás.'),
   grid('Korábbi műsor ajánló',[
    image('Fortnite klip borítója',ASSET+'clip-victory.webp','Egy korábbi Fortnite adás jelenete',{width:'100%'},{fit:'cover',ratio:'16 / 9'}),
    innerCard('Amíg jön a következő kör',[h('Ajánló címe','Amíg jön a következő kör.',3),p('Ajánló','Nézz bele egy korábbi adásba.'),link('Korábbi adások és klipek','/twitch/'),link('Ugrás a heti beosztásra','#heti-beosztas')])
   ])],{...rail,...card},mobilePad),
  {...section('Heti adásrend',[micro('Időzóna','Europe/Budapest'),h('Heti adásrend címe','Melyik nap?',2),next('week','Erre a hétre még nincs meghirdetett adás.'),
   p('Menetrend megjegyzés','Csak a biztos időpontok kerülnek ide. Ha nincs meghirdetett adás, később nézz vissza.'),h('Visszanézés címe','Visszanézés.',2),
   link('Megnézem a korábbi adásokat','/twitch/#korabbi-adasok')],{...rail,...card},mobilePad),accessibility:{id:'heti-beosztas'}},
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
  ['Haladás','Játék','Három kör, egyetlen cél','Válassz egy dolgot, és nézd meg, mi történik három meccsen.','/naplo/egy-valtoztatas/'],
  ['Pakli','Hearthstone','Egy pakli, több játék','Kezdőként egy paklin könnyebb észrevenni, min múlt a parti.','/naplo/hearthstone-elso-pakli/'],
  ['Klip','Vágás','Egy jelenet, nem két óra','Jelöld meg adás közben, amit visszanéznél. A vágásnál már tudod, honnan indulj.','/naplo/harom-masodperc/'],
  ['Új játék','Indie játékok','Az első este egy új játékban','Miért indítanám el másnap is? Három dolog, amit az első pályán figyelek.','/naplo/indie-elso-este/'],
 ];
 return [
  top('Napló','A meccs után.','Amit egy meccsből, egy új játékból vagy a vágásból megtanultam. Magamnak is elteszem, hogy legyen mihez visszanyúlni a következő kör előtt.'),
  section('Kiemelt naplóírás',[
    micro('A kiemelt írás témája','Fortnite · Duó'),h('Kiemelt írás címe','Három mondat. Egy jobb kör.',2),
    p('Kiemelt írás ajánlója','Mit látsz, mit kérsz, és mikor változik a terv? A jó jelzésből a társad tudja, mi legyen a következő lépés.'),
    link('Elolvasom: Három mondat. Egy jobb kör.','/naplo/duo-jelzes/',true),
  ],{...rail,...card,backgroundColor:C.ink},mobilePad),
  section('Naplóírások',[
   h('Naplóírások címe','Mit próbálj ki?',2),
   grid('Naplókártyák',articles.map(([id,label,title,description,url])=>info(id,label,title,description,['Elolvasom: '+title,url]))),
  ],{...rail,...flow}),
 ];
}
function partnership(){
 return [
  top('Együttműködés','Csináljunk együtt valamit.','Akkor működik jól egy közös adás vagy videó, ha a téma hozzám is passzol, és a nézőknek is van benne valami érdekes.'),
  section('Ajánlati formátumok',[
   h('Formátumok címe','Mit csinálhatunk együtt?',2),
   p('Formátumok megjegyzése','Ezek ötletek közös munkára, nem korábbi kampányok.'),
   grid('Három ajánlati formátum',[
    info('Élő','ÉLŐ','Közös játékkihívás','Egy játékhoz illő kihívás, amit a nézők is megértenek menet közben.'),
    info('Teszt','TESZT','Eszköz adás közben','Megmutatom, mit tud a saját játékom vagy vágásom közben, és azt is, hol jön ki a határa.'),
    info('Klip','RÖVID','Az adásból klip','Egy jó jelenetből külön videót vágok, ami azoknak is érthető, akik nem látták az élőt.'),
   ],'repeat(3, minmax(0, 1fr))','repeat(2, minmax(0, 1fr))'),
  ],{...rail,...flow}),
  section('Kampányminta és átláthatóság',[
   h('Kampányminta címe','Így nézne ki egy közös adás.',2),
   p('Kampányminta leírása','Adás előtt rövid beharangozó és pontos időpont, élőben a közös kihívás, utána egy külön vágott klip. Elérést csak akkor közlök, ha mérhető.'),
   p('Fizetett együttműködés jelölése','Ha az adás fizetett együttműködésben készül, ezt a nézők látni fogják. A megjelenés és a későbbi felhasználás részleteit előre megbeszéljük.'),
  ],{...rail,...card},mobilePad),
  section('Üzleti megkeresés',[
   h('Megkeresés címe','Induljunk az ötletedből.',2),
   p('Megkeresés útmutatója','Írd meg, mire gondoltál, mikorra kellene, és minek kell mindenképp szerepelnie benne.'),
   link('Beszéljünk az ötletedről',businessTopic,true),
  ],{...rail,...card,...centered,backgroundColor:C.ink},mobilePad),
 ];
}
function contact(){
 return [
  top('Kapcsolat','Írj, ha van egy ötleted.','Üzleti megkeresés és általános kérdés egy helyen.'),
  section('Kapcsolati lehetőségek',[
   h('Kapcsolati lehetőségek címe','Miben keresel?',2),
   grid('Három kapcsolati út',[
    info('Közösség','Nézőknek','Közösség és Discord','Beszélgetés és közös játék az adások között.',['Közösség megnyitása','/kozosseg/']),
    info('Üzleti email','Márkáknak','Üzleti e-mail','Írd meg az ötletet, kinek szól és mikorra tervezed.',['Üzleti e-mailt írok',businessTopic]),
    info('Hibajelzés','Oldalhiba','Valami nem működik?','Írd meg az oldal címét, milyen eszközön nézted és mire nyomtál rá. Képernyőkép is segít, ha nincs rajta személyes adat.',['Jelzem a hibát',siteIssue]),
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
 {id:'sanci-native-about',key:'about',label:'SANCI · Rólam',description:'Személyes bemutatkozás, játék és közösség.',preview:['Szia, Sanci vagyok!','Mivel találkozol nálam?'],sectionCount:2},
 {id:'sanci-native-schedule',key:'schedule',label:'SANCI · Adásrend',description:'A következő adás és a heti program a webhely Adásrendjéből.',preview:['Következő adás','A heti program'],sectionCount:3},
 {id:'sanci-native-journal',key:'journal',label:'SANCI · Napló',description:'Kiemelt írás és válogatott cikkek, saját szerkeszthető kártyákkal.',preview:['A meccs után.','Kiemelt írás','Játék és vágás'],sectionCount:3},
 {id:'sanci-native-partnership',key:'partnership',label:'SANCI · Együttműködés',description:'Közös adás, kipróbálás, rövid videó és üzleti kapcsolat.',preview:['Mit csinálhatunk együtt?','Kampányminta','Üzleti megkeresés'],sectionCount:4},
 {id:'sanci-native-contact',key:'contact',label:'SANCI · Kapcsolat',description:'Közösségi útvonal, üzleti e-mail és hibajelzés.',preview:['Miben keresel?','Közösség, üzleti e-mail, oldalhiba'],sectionCount:2}
];
const helpers={C,ASSET,TWITCH,YOUTUBE,TIKTOK,rail,flow,centered,card,mobilePad,h,p,micro,section,link,image,grid,innerCard,top,info,next};
const additions=[...creatorTemplates(helpers),...catalogTemplates(helpers)];
const templates=Object.freeze({...initialTemplates,...Object.fromEntries(additions.map(item=>[item.key,item]))});
const publicPaths={home:'/',about:'/rolam/',schedule:'/adasrend/',journal:'/naplo/',partnership:'/egyuttmukodes/',contact:'/kapcsolat/',shows:'/musorok/',community:'/kozosseg/',game:'/jatekter/',giveaway:'/nyeremenyjatek/',loyalty:'/huseg/'};
const pathFor=key=>publicPaths[key]||(key.startsWith('shop-')?'/shop/'+key.slice(5)+'/':key.startsWith('journal-')?'/naplo/'+key.slice(8)+'/':'/'+key+'/');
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
