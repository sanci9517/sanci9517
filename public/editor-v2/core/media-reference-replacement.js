/* One-page, draft-only media reference replacement plan. Not a binary repair,
 * cross-page migration, string search/replace, or publishing operation. */
import {MEDIA_ASSET_ID} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {IMAGE_MIMES,PLAYABLE_MEDIA_MIMES} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {MAX_PAGE_NODE_COUNT,MAX_PAGE_HIERARCHY_DEPTH} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

const MAX_VISITS=20000,MAX_DEPTH=24,MAX_REFERENCES=200,MAX_SOURCES=200;
const DEVICES=['desktop','tablet','mobile'];
const REPEATERS=new Set(['gallery','carousel','accordion','dropdown']);
const LEGACY_STRUCTURED=new Set(['gallery','carousel']);
const ID_FIELDS=new Set(['assetId','imageAssetId','posterAssetId','backgroundAssetId','iconAssetId','mediaId']);
const URL_FIELDS=new Set(['src','poster','imageSrc','backgroundImage']);
const UUID_PATTERN='[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const LOCAL_ROUTE=new RegExp(`^/media/(${UUID_PATTERN})$`,'i');
const ROUTE_LIKE=new RegExp(`/media/(${UUID_PATTERN})(?=$|[^0-9a-f-])`,'ig');
const PRIVATE_LIKE=new RegExp(`/api/admin/media\\?[^#\\s]*?\\bid=(${UUID_PATTERN})(?=$|[^0-9a-f-])`,'ig');
const UUID_LIKE=new RegExp(UUID_PATTERN,'ig');
const own=(record,key)=>record&&Object.hasOwn(record,key)?record[key]:undefined;
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const canonicalId=value=>typeof value==='string'&&MEDIA_ASSET_ID.test(value)?value.toLowerCase():null;
const mimesFor=family=>family==='animation'?['application/json']:family==='image'?IMAGE_MIMES:PLAYABLE_MEDIA_MIMES[family]||[];
const pathKey=path=>JSON.stringify(path);
const pathName=path=>path.reduce((text,key)=>typeof key==='number'?`${text}[${key+1}]`:text?`${text}.${key}`:key,'');
function valuesAt(node,path){let current=node;for(const key of path){if(!current||typeof current!=='object'||!Object.hasOwn(current,key))return undefined;current=current[key]}return current;}

// Only statically rendered, canonical Page Model media properties. Unknown
// metadata, custom content, absolute URLs and dynamic/binding paths never
// become mutation targets. A stale/ambiguous override also blocks the batch.
function allowedFields(node,page){
  const fields=new Map();
  const add=(path,family,mode,override=null)=>fields.set(pathKey(path),{family,mode,override});
  const imagePair=(prefix,id='assetId',src='src',family='image')=>{
    add([...prefix,id],family,'id');add([...prefix,src],family,'url',[...prefix,id]);
  };
  if(['image','video','audio'].includes(node.type))imagePair(['props'],'assetId','src',node.type);
  if(node.type==='video')imagePair(['props'],'posterAssetId','poster','image');
  if(node.type==='card'&&node.metadata?.cardContentVersion===1&&node.props?.cardContent?.version===1)imagePair(['props','cardContent'],'imageAssetId','imageSrc');
  const authored=node.metadata?.contentVersion===1;
  if(authored&&node.type==='lottie')add(['props','assetId'],'animation','id');
  if(authored&&node.type==='rive')add(['props','assetId'],'animation','id');
  if(authored&&node.type==='iframe'&&node.props?.embedProvider==='tiktok')add(['props','posterAssetId'],'image','id');
  if(node.type==='icon')add(['props','iconAssetId'],'image','id');
  if(authored&&REPEATERS.has(node.type)&&Array.isArray(node.props?.items)&&node.props.items.length<=40){
    node.props.items.forEach((item,index)=>{if(isRecord(item))imagePair(['props','items',index]);});
  }
  if(!authored&&LEGACY_STRUCTURED.has(node.type)&&node.props?.contentModel?.version===1&&Array.isArray(node.props.contentModel.items)&&node.props.contentModel.items.length<=40){
    node.props.contentModel.items.forEach((item,index)=>{if(isRecord(item))add(['props','contentModel','items',index,'src'],'image','url');});
  }
  if(node.id!==page.rootId||node.metadata?.rootStyleVersion===1||node.metadata?.editorRootVersion===1){
    add(['style','backgroundAssetId'],'image','id');
    for(const device of DEVICES)add(['responsive',device,'backgroundAssetId'],'image','id');
  }
  return fields;
}
function editableNode(page,node){
  const seen=new Set();let current=node;
  while(current){
    if(!isRecord(current)||typeof current.id!=='string'||seen.has(current.id)||seen.size>MAX_PAGE_HIERARCHY_DEPTH)return 'Érvénytelen elemhierarchia.';
    seen.add(current.id);
    if(current.locked===true)return 'Zárolt elem vagy szülőelem.';
    if(current.component!=null)return 'Kapcsolt komponens; először külön ellenőrizd a példányt.';
    if(current.id===page.rootId)return current.parentId==null?null:'Érvénytelen elemhierarchia.';
    if(typeof current.parentId!=='string'||!Object.hasOwn(page.nodes,current.parentId))return 'Leválasztott vagy érvénytelen elem.';
    const parent=page.nodes[current.parentId];
    if(!Array.isArray(parent.children)||!parent.children.includes(current.id))return 'Leválasztott vagy érvénytelen elem.';
    current=parent;
  }
  return 'Érvénytelen elemhierarchia.';
}
function candidates(value,path){
  if(typeof value!=='string')return [];
  const key=path.at(-1),dynamic=['dataBindings','interactions','states','component'].includes(path[0]);
  const exact=canonicalId(value);
  if(exact&&(ID_FIELDS.has(key)||dynamic||/assetid$/i.test(String(key))))return [{id:exact,mode:'id'}];
  const local=LOCAL_ROUTE.exec(value);
  if(local&&(URL_FIELDS.has(key)||dynamic||path[0]==='props'||path[0]==='style'||path[0]==='responsive'))return [{id:local[1].toLowerCase(),mode:'url'}];
  // Detect unsupported URL forms, including absolute/foreign URLs, query or
  // fragment, dynamic templates, arbitrary legacy props and CSS expressions.
  if(URL_FIELDS.has(key)||dynamic||ID_FIELDS.has(key)||/assetid$/i.test(String(key))||path[0]==='props'||path[0]==='style'||path[0]==='responsive'){
    const IDs=new Set();let decoded=value;
    for(let depth=0;depth<3;depth++){
      for(const match of [...decoded.matchAll(ROUTE_LIKE),...decoded.matchAll(PRIVATE_LIKE)])IDs.add(match[1].toLowerCase());
      if(dynamic||ID_FIELDS.has(key)||/assetid$/i.test(String(key)))for(const match of decoded.matchAll(UUID_LIKE))IDs.add(match[0].toLowerCase());
      try{const next=decodeURIComponent(decoded);if(next===decoded)break;decoded=next;}catch{break;}
    }
    return [...IDs].map(id=>({id,mode:'ambiguous'}));
  }
  return [];
}
function context(document){
  const siteId=document?.siteId,pageId=document?.activePageId,page=document?.pages&&typeof pageId==='string'&&own(document.pages,pageId);
  if(typeof siteId!=='string'||!siteId||!isRecord(page)||page.id!==pageId||!isRecord(page.nodes)||typeof page.rootId!=='string'||!Object.hasOwn(page.nodes,page.rootId)||!Number.isSafeInteger(document.revision)||!Number.isSafeInteger(page.revision))return null;
  return {siteId,pageId,page,revision:document.revision,pageRevision:page.revision};
}
export function listMediaReferenceSources(document,{selectionIds=null}={}){
  const scope=context(document);
  if(!scope)return {complete:false,reason:'Az aktív oldal és webhely nem ellenőrizhető.',sources:[]};
  const {siteId,pageId,page,revision,pageRevision}=scope;
  const selected=selectionIds===null?null:new Set(Array.isArray(selectionIds)&&selectionIds.length<=200?selectionIds.filter(id=>typeof id==='string'&&Object.hasOwn(page.nodes,id)):[]);
  if(selected&&selected.size===0)return {siteId,pageId,revision,pageRevision,complete:false,reason:'Jelölj ki legalább egy érvényes réteget a kijelölt rétegek cseréjéhez.',sources:[]};
  const sources=new Map();let visited=0,nodes=0,complete=true;
  const report=(node,path,value,candidate,allowed,nodeBlock)=>{
    let source=sources.get(candidate.id);
    if(!source){if(sources.size>=MAX_SOURCES){complete=false;return;}source={id:candidate.id,references:[],blockers:[],families:new Set()};sources.set(candidate.id,source);}
    if(source.references.length+source.blockers.length>=MAX_REFERENCES){complete=false;return;}
    const base={nodeId:node.id,nodeName:typeof node.name==='string'&&node.name?node.name:node.type,path:[...path],label:pathName(path),from:value};
    let reason=nodeBlock||(!allowed||allowed.mode!==candidate.mode?'Nem támogatott vagy nem egyértelmű hivatkozás.':'');
    if(!reason&&candidate.mode==='url'&&allowed.override){
      const override=valuesAt(node,allowed.override);
      if(override!==undefined&&override!==null&&override!==''&&canonicalId(override)!==candidate.id)reason='Eltérő Médiatár-azonosító írja felül az URL-t.';
    }
    if(reason){source.blockers.push({...base,reason});return;}
    source.families.add(allowed.family);source.references.push({...base,family:allowed.family,mode:allowed.mode});
  };
  for(const nodeId in page.nodes){
    if(!Object.hasOwn(page.nodes,nodeId))continue;
    if(selected&&!selected.has(nodeId))continue;
    if(++nodes>MAX_PAGE_NODE_COUNT){complete=false;break;}
    const node=page.nodes[nodeId];
    if(!isRecord(node)||node.id!==nodeId||['__proto__','constructor','prototype'].includes(nodeId)){complete=false;break;}
    const allowed=allowedFields(node,page);
    const nodeBlock=editableNode(page,node)||(node.dataBindings!=null&&(!isRecord(node.dataBindings)||Object.keys(node.dataBindings).length)?'Dinamikus adatkapcsolathoz tartozó elem.':'');
    const seen=new Set();
    const walk=(value,path,depth)=>{
      if(!complete)return;
      if(++visited>MAX_VISITS||depth>MAX_DEPTH){complete=false;return;}
      if(typeof value==='string'){for(const candidate of candidates(value,path))report(node,path,value,candidate,allowed.get(pathKey(path)),nodeBlock);return;}
      if(value===null||typeof value!=='object')return;
      if(seen.has(value)||!Array.isArray(value)&&!isRecord(value)){complete=false;return;}
      seen.add(value);
      for(const key in value){if(!Object.hasOwn(value,key))continue;walk(value[key],[...path,Array.isArray(value)&&/^\d+$/.test(key)?Number(key):key],depth+1);if(!complete)break;}
      seen.delete(value);
    };
    // These are reference-bearing Page Model sections. Never inspect other
    // pages, history snapshots, site registry or arbitrary document metadata.
    for(const key of ['props','style','responsive','states','dataBindings','interactions','component','metadata'])walk(own(node,key),[key],0);
    if(!complete)break;
  }
  const reason=complete?'':'A hivatkozások vizsgálata elérte a biztonsági korlátot; nincs automatikus csere.';
  const result=[...sources.values()].map(({families,...source})=>{
    const family=families.size===1?[...families][0]:null;
    const compatible=Boolean(family&&source.references.length&&!source.blockers.length&&complete);
    return {...source,family,mimes:family?[...mimesFor(family)]:[],eligible:compatible,
      reason:reason||(!source.references.length?'Nincs egyértelmű statikus média-hivatkozás.':families.size!==1?'Eltérő médiatípusok; a mezőket külön kell javítani.':source.blockers.length?'Nem minden hivatkozás módosítható biztonságosan.':''),
      expected:{siteId,pageId,revision,pageRevision,oldId:source.id,selectionIds:selected?[...selected].sort():null,signature:JSON.stringify(source.references.map(({nodeId,path,from})=>[nodeId,path,from]))}};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {siteId,pageId,revision,pageRevision,complete,reason,sources:result};
}
export function scanMediaReferenceReplacement(document,oldId,options={}){
  const id=canonicalId(oldId),report=listMediaReferenceSources(document,options);
  return report.sources.find(source=>source.id===id)||{id,eligible:false,reason:report.reason||'A hivatkozás már nincs ezen az oldalon.',references:[],blockers:[],mimes:[],family:null,expected:null};
}
/** Called only inside the canonical command transaction. All validation and
 * path resolution completes before the first assignment; no supplied path is
 * trusted. The UI obtains the replacement via a same-site active HEAD probe. */
export function replacePageMediaReferences(document,{oldId,replacement,expected,confirm,selectionIds=null}={}){
  if(confirm!==true)throw new Error('A hivatkozáscseréhez külön megerősítés szükséges.');
  const plan=scanMediaReferenceReplacement(document,oldId,{selectionIds});
  if(!plan.eligible)throw new Error(plan.reason);
  if(!isRecord(expected)||Object.entries(plan.expected).some(([key,value])=>Array.isArray(value)?JSON.stringify(expected[key])!==JSON.stringify(value):expected[key]!==value))throw new Error('Az oldal vagy a hivatkozások időközben változtak. Ellenőrizd újra.');
  const id=canonicalId(replacement?.id);
  if(!isRecord(replacement)||!id||id===plan.id||replacement.siteId!==plan.expected.siteId||replacement.active!==true||!plan.mimes.includes(replacement.mimeType))throw new Error('Csak azonos webhelyhez tartozó, aktív és megfelelő típusú médiafájl választható.');
  const page=document.pages[plan.expected.pageId],nodes={...page.nodes},copies=new Map();
  // Copy on write also isolates externally constructed Page Models whose
  // nested objects alias another page or node. No mutation occurs until the
  // entire replacement plan has been verified on these detached copies.
  const assignments=plan.references.map(ref=>{
    if(!copies.has(ref.nodeId))copies.set(ref.nodeId,structuredClone(page.nodes[ref.nodeId]));
    const node=copies.get(ref.nodeId),parent=valuesAt(node,ref.path.slice(0,-1)),key=ref.path.at(-1);
    if(!parent||!Object.hasOwn(parent,key)||parent[key]!==ref.from)throw new Error('A hivatkozás időközben megváltozott.');
    return {parent,key,value:ref.mode==='url'?`/media/${id}`:id};
  });
  for(const {parent,key,value} of assignments)parent[key]=value;
  for(const [nodeId,node] of copies)nodes[nodeId]=node;
  document.pages={...document.pages,[plan.expected.pageId]:{...page,nodes}};
  return {count:assignments.length,nodes:copies.size};
}
