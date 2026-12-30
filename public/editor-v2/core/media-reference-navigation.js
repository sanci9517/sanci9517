/* Read-only draft media usage locations. The replacement scan remains the
 * canonical source of reference paths; navigation never trusts a caller's
 * selector or rewrites any Page Model value. */
import {listMediaReferenceSources} from './media-reference-replacement.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MEDIA_ASSET_ID} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MAX_PAGE_HIERARCHY_DEPTH} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

const DEVICE_LABELS=Object.freeze({desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'});
const MEDIA_TYPES=new Set(['image','video','audio']);
const REPEATERS=new Set(['gallery','carousel','accordion','dropdown']);
const DIRECT_FIELDS=Object.freeze({assetId:'Médiafájl',src:'Média URL',posterAssetId:'Borítókép',poster:'Borítókép URL',imageAssetId:'Kártyakép',imageSrc:'Kártyakép URL',iconAssetId:'Saját SVG ikon'});
const NO_KEYS=new Set(['__proto__','constructor','prototype']);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const samePath=(left,right)=>Array.isArray(left)&&Array.isArray(right)&&left.length===right.length&&left.every((part,index)=>part===right[index]);
const validPath=path=>Array.isArray(path)&&path.length>0&&path.length<=25&&path.every(part=>typeof part==='string'&&part.length>0&&part.length<=512&&!NO_KEYS.has(part)||Number.isSafeInteger(part)&&part>=0&&part<=1000);
const validId=value=>typeof value==='string'&&MEDIA_ASSET_ID.test(value);
const validRow=index=>Number.isSafeInteger(index)&&index>=0&&index<40;
const label=value=>typeof value==='string'&&value.trim()?value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,160):'';
const own=(value,key)=>value&&Object.hasOwn(value,key)?value[key]:undefined;

function mediaLayerAncestry(page,nodeId){
  const path=[],seen=new Set();let id=nodeId;
  while(typeof id==='string'&&id&&!NO_KEYS.has(id)&&!seen.has(id)&&seen.size<=MAX_PAGE_HIERARCHY_DEPTH){
    seen.add(id);
    const node=own(page.nodes,id);
    if(!record(node)||node.id!==id)return null;
    if(id===page.rootId){if(node.parentId!=null)return null;path.push({id,name:label(node.name)||label(node.type)||'Oldal gyökér',index:null});return path.reverse();}
    const parent=own(page.nodes,node.parentId);
    if(!record(parent)||!Array.isArray(parent.children))return null;
    const index=parent.children.indexOf(id);
    if(index<0||parent.children.lastIndexOf(id)!==index)return null;
    path.push({id,name:label(node.name)||label(node.type)||'Elem',index:index+1});id=node.parentId;
  }
  return null;
}
function inspectorRoute(node,path){
  const key=path.at(-1),authored=node.metadata?.contentVersion===1;
  const content=(fieldKey,fieldLabel,extra={})=>({tab:'content',device:null,fieldKind:'inspectorKey',key:fieldKey,label:fieldLabel,exact:true,...extra});
  if(path.length===2&&path[0]==='props'&&key==='assetId'&&authored&&node.type==='lottie')return content('props.assetId','Lottie animáció');
  if(path.length===2&&path[0]==='props'&&key==='assetId'&&authored&&node.type==='rive')return content('props.assetId','Rive animáció');
  if(path.length===2&&path[0]==='props'&&key==='posterAssetId'&&authored&&node.type==='iframe'&&node.props?.embedProvider==='tiktok')return content('props.posterAssetId','TikTok-borítókép');
  if(path.length===2&&path[0]==='props'&&key==='iconAssetId'&&node.type==='icon')return content('props.iconAssetId',DIRECT_FIELDS.iconAssetId);
  if(path.length===2&&path[0]==='props'&&MEDIA_TYPES.has(node.type)){
    if(key==='assetId'||key==='src'||node.type==='video'&&['posterAssetId','poster'].includes(key))return content('props.'+key,DIRECT_FIELDS[key]);
  }
  if(path.length===3&&path[0]==='props'&&path[1]==='cardContent'&&node.type==='card'&&node.metadata?.cardContentVersion===1&&node.props?.cardContent?.version===1&&['imageAssetId','imageSrc'].includes(key))return content('props.cardContent.'+key,DIRECT_FIELDS[key]);
  // Repeated fields deliberately share the registry route key. Scope the
  // target to the exact direct child fieldset, never the first matching row.
  if(path.length===4&&path[0]==='props'&&path[1]==='items'&&validRow(path[2])&&authored&&REPEATERS.has(node.type)&&['assetId','src'].includes(key)&&Array.isArray(node.props?.items)&&path[2]<node.props.items.length)return content(`props.items[].${key}`,`${path[2]+1}. elem · ${DIRECT_FIELDS[key]}`,{rowKind:'authored',rowIndex:path[2]});
  if(path.length===5&&path[0]==='props'&&path[1]==='contentModel'&&path[2]==='items'&&validRow(path[3])&&!authored&&node.metadata?.structuredContentVersion===1&&['gallery','carousel'].includes(node.type)&&key==='src'&&Array.isArray(node.props?.contentModel?.items)&&path[3]<node.props.contentModel.items.length)return content('props.contentModel.items[].src',`${path[3]+1}. elem · Kép URL`,{rowKind:'structured',rowIndex:path[3]});
  if(key==='backgroundAssetId'){
    if(path.length===3&&path[0]==='responsive'&&Object.hasOwn(DEVICE_LABELS,path[1]))return {tab:'design',device:path[1],fieldKind:'propertyId',key:'background.image',label:`Háttérkép · ${DEVICE_LABELS[path[1]]} felülírás`,exact:true};
    if(path.length===2&&path[0]==='style')return {tab:'design',device:'desktop',fieldKind:'propertyId',key:'background.image',label:'Háttérkép · alap stílus',exact:false,baseStyle:true};
  }
  return null;
}
function scopeMatches(document,report){
  const page=own(document?.pages,document?.activePageId);
  return Boolean(record(page)&&record(page.nodes)&&report?.complete===true&&typeof document.siteId==='string'&&document.siteId&&report.siteId===document.siteId&&report.pageId===document.activePageId&&report.revision===document.revision&&report.pageRevision===page.revision);
}
function targetFor(document,report,source,entry){
  if(!scopeMatches(document,report)||!validId(source?.id)||!record(entry)||typeof entry.nodeId!=='string'||!validPath(entry.path))return null;
  const page=document.pages[document.activePageId],node=own(page.nodes,entry.nodeId),layerPath=mediaLayerAncestry(page,entry.nodeId);
  if(!node||!layerPath)return null;
  const route=inspectorRoute(node,entry.path);
  const location=route?.label||'Nem címezhető mező (csak réteg)';
  return {
    nodeId:entry.nodeId,layerPath,layerLabel:layerPath.map(part=>part.index===null?part.name:`${part.name} [${part.index}]`).join(' › '),
    location,route,storedPath:entry.label,
    request:{siteId:report.siteId,pageId:report.pageId,revision:report.revision,pageRevision:report.pageRevision,assetId:source.id,nodeId:entry.nodeId,path:[...entry.path]}
  };
}
/** Enhance already-scanned UI rows without another full document scan. */
export function describeMediaReferenceNavigation(document,report,assetId,entry){
  if(!scopeMatches(document,report)||!validId(assetId))return null;
  const source=report.sources?.find(item=>item.id===assetId.toLowerCase()),current=[...(source?.references||[]),...(source?.blockers||[])].find(item=>item.nodeId===entry?.nodeId&&samePath(item.path,entry?.path));
  return current?targetFor(document,report,source,current):null;
}
/** Re-resolve the exact scoped locator immediately before navigation. An
 * old report, foreign page/site, stale revision, forged node/path or
 * incomplete scan cannot focus a different layer or Inspector control. */
export function resolveMediaReferenceNavigation(document,request){
  if(!record(request)||!validId(request.assetId)||!validPath(request.path)||typeof request.nodeId!=='string'||typeof request.siteId!=='string'||typeof request.pageId!=='string'||!Number.isSafeInteger(request.revision)||!Number.isSafeInteger(request.pageRevision))return null;
  const page=own(document?.pages,document?.activePageId);
  if(request.siteId!==document?.siteId||request.pageId!==document?.activePageId||request.revision!==document?.revision||request.pageRevision!==page?.revision)return null;
  const report=listMediaReferenceSources(document);
  return describeMediaReferenceNavigation(document,report,request.assetId,{nodeId:request.nodeId,path:request.path});
}
