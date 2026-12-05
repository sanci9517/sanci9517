/* SANCI-owned, declarative template content. No networking or publishing. */
import {createPage, createDocument, createNode} from './schema.js?v=20261203-editor-pro-authoring-v1';
import {normalizeElementContent, CONTENT_TYPES} from './authored-content.js?v=20261203-integrations-tiktok-player-v1';
import {normalizeScheduleConfig} from './schedule-schema.js';
import {assertValidEditorDocument} from './validation.js?v=20261205-motion-components-v1';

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
const rise = {animationName:'sanci-entry-rise',animationDuration:'420ms',animationDelay:'0ms',animationTimingFunction:'ease-out'};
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
const signature=()=>h('Sanci · főcím','Sanci',1,
 {fontFamily:'Georgia',fontStyle:'italic',letterSpacing:'-0.045em',fontSize:'92px',...rise},
 {tablet:{fontSize:'72px'},mobile:{fontSize:'62px'}});
const top=(label,title,intro)=>section(title,[micro('Szakaszjelölő',label),h(title,title,1,{fontSize:'50px'},{mobile:{fontSize:'38px'}}),
 p('Bevezető',intro,{maxWidth:'650px'})],{...rail,...card,...centered,padding:'48px 24px'},{mobile:{padding:'34px 18px'}});

function home() {
 return [
  section('Nyitóblokk',[
   image('SANCI-logó',ASSET+'sanci-logo.webp','',{width:'72px',height:'72px'},{decorative:true,fit:'contain',loading:'eager'}),
   micro('Márkafelirat','Magyar gaming stream'),signature(),p('Jelmondat','Egy kör még.',{fontSize:'24px',fontWeight:'700',color:C.white}),
   p('Nyitószöveg','Fortnite, Hearthstone és bármi, amiről azt hiszem, belefér még egy kör.',{maxWidth:'540px'}),
  ],{...rail,...card,...centered,backgroundColor:C.ink,padding:'52px 24px'},{mobile:{padding:'36px 18px'}}),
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
  top('Adásrend','Mikor találkozunk?', 'Itt látod, mikor jövök legközelebb, és milyen adások vannak tervben.'),
  section('Következő adás',[h('Következő adás címe','Következő adás',2),next('next','Most nincs kiírt következő adás.')],{...rail,...card},mobilePad),
  section('Heti adásrend',[h('Heti adásrend címe','A heti program',2),next('week','Erre a hétre még nincs meghirdetett adás.'),
   link('Twitch-csatorna',TWITCH)],{...rail,...card},mobilePad),
 ];
}
const templates = Object.freeze({
 home:{title:'SANCI · Főoldal',description:'Magyar gaming stream, a következő adás és a SANCI-csatornák.',sections:home},
 about:{title:'SANCI · Rólam',description:'Ismerd meg Sancit és a csatornát.',sections:about},
 schedule:{title:'SANCI · Adásrend',description:'A SANCI-csatorna tervezett élő közvetítései.',sections:schedule},
});

export const SANCI_TEMPLATE_SITE = 'site-default';
export const SANCI_TEMPLATE_CATALOG = Object.freeze([
 {id:'sanci-native-home',key:'home',label:'SANCI · Főoldal',description:'Nyitóblokk, következő adás, naplóajánló és csatornák.',preview:['Sanci · Egy kör még.','Következő adás és Most Sancinál','Kiemelések és szponzoráció'],sectionCount:4},
 {id:'sanci-native-about',key:'about',label:'SANCI · Rólam',description:'Személyes bemutatkozás, játék és közösség.',preview:['Szia, Sanci vagyok!','Mivel találkozol nálam?'],sectionCount:2},
 {id:'sanci-native-schedule',key:'schedule',label:'SANCI · Adásrend',description:'A következő adás és a heti program a webhely Adásrendjéből.',preview:['Következő adás','A heti program'],sectionCount:3}
].map(item=>Object.freeze({...item,preview:Object.freeze(item.preview),version:1,schemaVersion:1,category:'sanci'})));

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
  const {type,name,style={},props={},responsive={},children=[]}=spec;
  const node=createNode(type,{name,parentId:parent.id,style:{...style},props:{...props},
   responsive:{desktop:{},tablet:{},mobile:{},...structuredClone(responsive)},
   metadata:type==='schedule'?{}:{contentVersion:1}});
  if(type==='schedule') node.props.schedule=normalizeScheduleConfig(node.props.schedule);
  if(CONTENT_TYPES.includes(type)) node.props=normalizeElementContent(node,node.props);
  model.nodes[node.id]=node; parent.children.push(node.id);
  for (const child of children) attach(child,node);
 }
 for (const spec of sections()) attach(spec,root);
 assertValidEditorDocument(document);
 if (new TextEncoder().encode(JSON.stringify(document)).length>175000) throw Error('A sablon túllépte a méretkeretet.');
 return document;
}
