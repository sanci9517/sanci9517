import {PAGE_ACTIONS} from './page-interactions.js?v=20261222-res013-font-registry-v2';
import {effectiveAnchorId} from './accessibility.js?v=20261203-editor-functional-batch-v1';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import {collectPageAnchorReferences} from './page-anchor-references.js?v=20261220-edt011-anchor-deletion-v1';
import {socialLinkUrl} from './social-links.js';

const MAX_REFERENCES=5000;
const MAX_REFERENCE_SCAN=50000;
const MAX_CATALOG_PAGES=1000;

function isRecord(value){return Boolean(value&&typeof value==='object'&&!Array.isArray(value))}
function failure(reason){return {complete:false,reason,references:[]}}
function pageName(page){return typeof page?.name==='string'&&page.name.trim()?page.name.trim():'Névtelen oldal'}
function nodeName(node){return typeof node?.name==='string'&&node.name.trim()?node.name.trim():'Névtelen réteg'}

function normalizeTrustedOrigins(value){
  const values=typeof value==='string'?[value]:value instanceof Set||Array.isArray(value)?[...value]:[];
  const origins=new Set();
  for(const candidate of values){
    if(typeof candidate!=='string'||candidate.length>512)continue;
    try{const url=new URL(candidate);if(/^https?:$/.test(url.protocol)&&!url.username&&!url.password)origins.add(url.origin)}catch{}
  }
  return origins;
}

function routeTarget(href,allowPageOnly=false,origin=null,routePaths=null){
  if(typeof href!=='string')return null;
  let absoluteOrigin='';
  if(/^https?:\/\//i.test(href)){
    try{const absolute=new URL(href),origins=origin instanceof Set?origin:normalizeTrustedOrigins(origin);if(!origins.has(absolute.origin)||absolute.username||absolute.password)return null;absoluteOrigin=absolute.origin;href=absolute.pathname+absolute.search+absolute.hash}catch{return null}
  }
  const hash=href.indexOf('#');if(hash===0||hash===href.length-1||(!allowPageOnly&&hash<1))return null;
  const route=hash<0?href:href.slice(0,hash),query=route.indexOf('?'),path=query<0?route:route.slice(0,query);
  let slug,anchorId=null;try{
    if(path.startsWith('/p/'))slug=decodeURIComponent(path.slice(3));
    else if(routePaths instanceof Map)slug=routePaths.get(path);
    else return null;
    if(hash>=0)anchorId=decodeURIComponent(href.slice(hash+1));
  }catch{return null}
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||(anchorId!==null&&!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(anchorId)))return null;
  return {slug,anchorId,displayHref:absoluteOrigin+path+(hash<0?'':href.slice(hash))};
}
function routeAnchor(href,origin){const target=routeTarget(href,false,origin);return target?.anchorId?target:null}

/**
 * Read-only inventory of typed links from every supported href field to one
 * canonical /p/<slug> route, optionally with an anchor. The shared counter bounds all pages and
 * rich-text trees together. Malformed or incomplete snapshots fail closed.
 */
function collectPageRouteUsages(page,targetSlug,targetAnchorId,budget,includePageOnly,origin){
  if(!page||!isRecord(page.nodes)||Object.keys(page.nodes).length>MAX_PAGE_NODE_COUNT)return failure('Az oldalbeli útvonalhivatkozások nem vizsgálhatók teljesen.');
  const inventoryAll=targetSlug===null&&targetAnchorId===null;
  if(!inventoryAll&&(typeof targetSlug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetSlug)))return failure('A céloldal útvonala hibás.');
  if(!inventoryAll&&(typeof targetAnchorId!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(targetAnchorId)))return failure('A célhorgony hibás.');
  if(!budget||!Number.isSafeInteger(budget.scanned)||budget.scanned<0)return failure('A hivatkozásvizsgálati számláló hibás.');
  const trustedOrigins=origin instanceof Set?origin:normalizeTrustedOrigins(origin);
  const references=[];
  const inspect=(source,href,path)=>{
    budget.scanned++;
    if(budget.scanned>MAX_REFERENCE_SCAN)return 'A hivatkozásvizsgálati korlát túllépve.';
    const target=includePageOnly?routeTarget(href,true,trustedOrigins):routeAnchor(href,trustedOrigins);
    if(!target||(!inventoryAll&&(target.slug!==targetSlug||target.anchorId!==targetAnchorId)))return null;
    if(references.length>=MAX_REFERENCES)return 'Túl sok útvonalhivatkozás van az előnézet korlátjához.';
    references.push({sourceId:source.id,sourceName:nodeName(source),targetSlug:target.slug,targetAnchorId:target.anchorId,href,displayHref:target.displayHref,path,
      location:path.join('.').replaceAll('.href','.hivatkozás').replaceAll('.url','.hivatkozás')});
    return null;
  };
  const inspectOptional=(source,value,path)=>{
    if(value===undefined)return null;
    if(typeof value!=='string')return 'Egy hivatkozásmező hibás; a lista teljessége nem garantálható.';
    return inspect(source,value,path);
  };
  for(const source of Object.values(page.nodes)){
    if(!isRecord(source)||typeof source.id!=='string'||page.nodes[source.id]!==source)
      return failure('A rétegnyilvántartás hibás; a hivatkozáslista hiányos lehet.');
    if(source.props!==undefined&&!isRecord(source.props))return failure('Egy réteg tulajdonságai nem vizsgálhatók teljesen.');
    const props=source.props||{};
    for(const field of ['href','url']){
      const error=inspectOptional(source,props[field],['props',field]);if(error)return failure(error);
    }
    if(props.cardContent!==undefined){
      if(!isRecord(props.cardContent))return failure('A kártyahivatkozás nem vizsgálható teljesen.');
      const error=inspectOptional(source,props.cardContent.actionHref,['props','cardContent','actionHref']);if(error)return failure(error);
    }
    if(props.items!==undefined){
      if(!Array.isArray(props.items)||props.items.length>MAX_REFERENCE_SCAN-budget.scanned)return failure('Egy ismétlődő hivatkozáslista nem vizsgálható teljesen.');
      for(let index=0;index<props.items.length;index++){
        const item=props.items[index];if(!isRecord(item))return failure('Egy ismétlődő hivatkozáselem hibás.');
        for(const field of ['href','url']){
          const error=inspectOptional(source,item[field],['props','items',String(index),field]);if(error)return failure(error);
        }
      }
    }
    if(props.socialLinks!==undefined){
      if(!isRecord(props.socialLinks)||!Array.isArray(props.socialLinks.items)||props.socialLinks.items.length>12)
        return failure('A közösségi hivatkozáslista nem vizsgálható teljesen.');
      for(let index=0;index<props.socialLinks.items.length;index++){
        const item=props.socialLinks.items[index];
        if(!isRecord(item))return failure('Egy közösségi hivatkozáselem hibás.');
        if(item.href!==undefined&&typeof item.href!=='string')return failure('Egy közösségi hivatkozásmező hibás; a lista teljessége nem garantálható.');
        const href=socialLinkUrl(item.href,item.platform);
        if(!href)continue;
        const error=inspect(source,href,['props','socialLinks','items',String(index),'href']);if(error)return failure(error);
      }
    }
    if(props.richText!==undefined){
      if(!isRecord(props.richText)&&!Array.isArray(props.richText))return failure('A formázott szöveg hivatkozásai nem vizsgálhatók teljesen.');
      const pending=[{value:props.richText,path:['props','richText']}],seen=new WeakSet();
      while(pending.length){
        const {value,path}=pending.pop();
        if(!value||typeof value!=='object')continue;
        if(seen.has(value))return failure('A formázott szöveg szerkezete nem vizsgálható teljesen.');
        seen.add(value);budget.scanned++;
        if(budget.scanned>MAX_REFERENCE_SCAN)return failure('A hivatkozásvizsgálati korlát túllépve.');
        if(isRecord(value.link)){
          const error=inspectOptional(source,value.link.href,[...path,'link','href']);if(error)return failure(error);
        }else if(value.link!==undefined)return failure('A formázott hivatkozás szerkezete hibás.');
        const entries=Array.isArray(value)?value.entries():Object.entries(value);
        for(const [key,child] of entries){
          if(key==='link')continue;
          if(child&&typeof child==='object')pending.push({value:child,path:[...path,String(key)]});
        }
      }
    }
  }
  return {complete:true,references};
}

export function collectPageRouteAnchorUsages(page,targetSlug,targetAnchorId,budget={scanned:0},origin=null){
  return collectPageRouteUsages(page,targetSlug,targetAnchorId,budget,false,origin);
}

/** Read-only, bounded inventory used by the page audit to validate internal
 * route anchors against the tenant's complete draft-page catalog. */
export function collectPageRouteAnchorLinks(page,budget={scanned:0},origin=null){
  return collectPageRouteAnchorUsages(page,null,null,budget,origin);
}

/** Read-only inventory of canonical internal page routes, including links
 * without a fragment. Used to check page targets independently of anchors. */
export function collectPageRouteLinks(page,budget={scanned:0},origin=null){
  return collectPageRouteUsages(page,null,null,budget,true,origin);
}

/** Read-only incoming route inventory for a page slug change. Every page in
 * the supplied tenant catalog must be valid; partial results could hide a
 * draft link that the slug change would strand. */
export function collectPageSlugUsages(pageCatalog,targetPageId,targetSlug,origin=null){
  if(!Array.isArray(pageCatalog)||pageCatalog.length<1||pageCatalog.length>MAX_CATALOG_PAGES||
    typeof targetPageId!=='string'||!targetPageId||typeof targetSlug!=='string'||!/^([a-z0-9]+(?:-[a-z0-9]+)*)$/.test(targetSlug))
    return failure('Az oldalútvonal-hivatkozások nem vizsgálhatók teljesen.');
  const trustedOrigins=origin instanceof Set?origin:normalizeTrustedOrigins(origin),ids=new Set(),slugs=new Map();let targets=0;
  for(const item of pageCatalog){
    if(!isRecord(item)||typeof item.id!=='string'||!item.id||ids.has(item.id)||typeof item.slug!=='string'||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)||!isRecord(item.page)||item.page.id!==item.id||item.page.slug!==item.slug||
      !isRecord(item.page.nodes)||Object.keys(item.page.nodes).length>MAX_PAGE_NODE_COUNT)
      return failure('Az oldalkatalógus hiányos vagy hibás; részleges lista nem jeleníthető meg.');
    ids.add(item.id);const matches=slugs.get(item.slug)||[];matches.push(item);slugs.set(item.slug,matches);
    if(item.id===targetPageId&&item.slug===targetSlug)targets++;
  }
  if(targets!==1||!ids.has(targetPageId)||[...slugs.values()].some(items=>items.length!==1))return failure('A céloldal útvonala hiányzik vagy nem egyedi.');
  const references=[],budget={scanned:0};
  for(const item of pageCatalog){
    const result=collectPageRouteLinks(item.page,budget,trustedOrigins);
    if(!result.complete)return failure(result.reason||'Az oldalútvonal-hivatkozások nem vizsgálhatók teljesen.');
    for(const reference of result.references){
      if(reference.targetSlug!==targetSlug)continue;
      if(references.length>=MAX_REFERENCES)return failure('Túl sok oldalútvonal-hivatkozás van az előnézet korlátjához.');
      references.push({sourcePageId:item.id,sourcePageName:pageName(item.page),sourceId:reference.sourceId,sourceName:reference.sourceName,
        href:reference.href,displayHref:reference.displayHref,location:reference.location,targetSlug});
    }
  }
  references.sort((a,b)=>a.sourcePageName.localeCompare(b.sourcePageName,'hu')||a.sourceName.localeCompare(b.sourceName,'hu')||a.sourceId.localeCompare(b.sourceId));
  return {complete:true,targetPageId,targetSlug,references};
}

/** Read-only incoming route inventory for immutable published snapshots. The
 * server supplies only tenant-scoped snapshots and the expected site ID. */
export function collectPublishedPageSlugUsages(snapshots,targetSlug,siteId,origin=null){
  if(!Array.isArray(snapshots)||snapshots.length>MAX_CATALOG_PAGES||
    typeof targetSlug!=='string'||!/^([a-z0-9]+(?:-[a-z0-9]+)*)$/.test(targetSlug)||
    typeof siteId!=='string'||!siteId)return failure('A publikált oldalútvonalak nem vizsgálhatók teljesen.');
  const ids=new Set(),slugs=new Set(),catalog=[];
  for(const item of snapshots){
    if(!isRecord(item)||typeof item.id!=='string'||!item.id||ids.has(item.id)||
      typeof item.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)||slugs.has(item.slug)||
      !isRecord(item.document))return failure('A publikált oldalkatalógus hiányos vagy hibás.');
    const document=item.document,page=document.pages?.[item.id];
    if(document.type!=='sanci-page-document'||document.schemaVersion!==1||document.siteId!==siteId||
      document.activePageId!==item.id||!isRecord(page)||page.id!==item.id||page.slug!==item.slug||!isRecord(page.nodes))
      return failure('Egy publikált Page Model nem egyezik az oldal tenantjával vagy útvonalával.');
    ids.add(item.id);slugs.add(item.slug);catalog.push({id:item.id,slug:item.slug,title:typeof item.title==='string'?item.title:'',page});
  }
  const references=[],budget={scanned:0},trustedOrigins=origin instanceof Set?origin:normalizeTrustedOrigins(origin);
  for(const item of catalog){
    const result=collectPageRouteLinks(item.page,budget,trustedOrigins);
    if(!result.complete)return failure(result.reason||'A publikált oldalútvonalak nem vizsgálhatók teljesen.');
    for(const reference of result.references){
      if(reference.targetSlug!==targetSlug)continue;
      if(references.length>=MAX_REFERENCES)return failure('Túl sok publikált útvonalhivatkozás van az előnézet korlátjához.');
      references.push({sourcePageId:item.id,sourcePageName:item.title.trim()||pageName(item.page),sourceId:reference.sourceId,
        sourceName:reference.sourceName,href:reference.href,displayHref:reference.displayHref,location:reference.location,targetSlug});
    }
  }
  references.sort((a,b)=>a.sourcePageName.localeCompare(b.sourcePageName,'hu')||a.sourceName.localeCompare(b.sourceName,'hu')||a.sourceId.localeCompare(b.sourceId));
  return {complete:true,targetSlug,references};
}

/** Read-only inventory of Page Actions and anchors to one layer on one page. */
/** Read-only references from tenant header/footer navigation snapshots. The
 * menu has no editable layer source, so results are informational only. */
export function collectNavigationRouteAnchorUsages(tree,targetSlug,targetAnchorId,placement='navigation',origin=null,version='draft',routePaths=null){
  if(!isRecord(tree)||tree.schemaVersion!==1||!Array.isArray(tree.items)||
    typeof targetSlug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetSlug)||
    typeof targetAnchorId!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(targetAnchorId)||
    !['navigation','footer'].includes(placement)||!['draft','published'].includes(version))return failure('A navigációs hivatkozások nem vizsgálhatók teljesen.');
  const trustedOrigins=origin instanceof Set?origin:normalizeTrustedOrigins(origin),references=[],ids=new Set(),pending=[{items:tree.items,depth:1,path:[]}];let scanned=0;
  while(pending.length){
    const {items,depth,path}=pending.pop();if(depth>5||!Array.isArray(items))return failure('A navigációs fa nem vizsgálható teljesen.');
    for(let index=0;index<items.length;index++){
      const item=items[index];scanned++;
      if(scanned>100||!isRecord(item)||typeof item.id!=='string'||!item.id||item.id.length>128||ids.has(item.id)||!Array.isArray(item.children))return failure('A navigációs lista hibás vagy túllépte a vizsgálati korlátot.');
      ids.add(item.id);if(item.label!==undefined&&typeof item.label!=='string')return failure('A navigációs felirat nem vizsgálható teljesen.');
      if(item.type==='page'){
        if(typeof item.pageId!=='string'||!item.pageId||item.url!==undefined)return failure('Egy oldalmenüpont hibás.');
      }else if(item.type==='external'){
        if(typeof item.url!=='string'||item.url.length>2048||typeof item.label!=='string')return failure('Egy külső navigációs hivatkozás hibás.');
        try{const url=new URL(item.url);if(url.protocol!=='https:'||!url.hostname||url.username||url.password)return failure('Egy külső navigációs hivatkozás nem biztonságos.')}catch{return failure('Egy külső navigációs hivatkozás nem olvasható.')}
        const target=routeTarget(item.url,false,trustedOrigins,routePaths);
        if(target?.slug===targetSlug&&target.anchorId===targetAnchorId){
          if(references.length>=MAX_REFERENCES)return failure('Túl sok navigációs hivatkozás van az előnézet korlátjához.');
          const placementName=placement==='footer'?'Lábléc':'Fejléc',versionName=version==='published'?'közzétett':'piszkozat';
          references.push({kind:'site-navigation',sourceId:`${placement}:${version}:${item.id}`,sourceName:item.label.trim()||'Névtelen menüpont',sourcePageName:`${placementName} ${versionName}-navigáció`,href:item.url,displayHref:target.displayHref,location:`${placement}.${version}.${path.concat(index).join('.')}`});
        }
      }else return failure('Egy navigációs menüpont típusa nem támogatott.');
      if(item.children.length)pending.push({items:item.children,depth:depth+1,path:path.concat(index)});
    }
  }
  references.sort((a,b)=>a.sourcePageName.localeCompare(b.sourcePageName,'hu')||a.sourceName.localeCompare(b.sourceName,'hu')||a.sourceId.localeCompare(b.sourceId));
  return {complete:true,references};
}

export function collectPageReferenceUsages(page,targetId,pageCatalog=[],origin=null){
  if(!page||!isRecord(page.nodes)||Object.keys(page.nodes).length>MAX_PAGE_NODE_COUNT||typeof targetId!=='string'||!page.nodes[targetId])
    return failure('Az oldal hivatkozásai nem vizsgálhatók teljesen.');
  if(!Array.isArray(pageCatalog)||pageCatalog.length>MAX_CATALOG_PAGES)return failure('Az oldalkatalógus nem vizsgálható teljesen.');
  const trustedOrigins=origin instanceof Set?origin:normalizeTrustedOrigins(origin);
  const references=[];let scanned=0;
  for(const source of Object.values(page.nodes)){
    if(!isRecord(source)||typeof source.id!=='string'||page.nodes[source.id]!==source)
      return failure('A rétegnyilvántartás hibás; a hivatkozáslista hiányos lehet.');
    if(source.interactions===undefined)continue;
    if(!Array.isArray(source.interactions))return failure('Egy réteg oldalinterakciói nem vizsgálhatók teljesen.');
    for(const action of source.interactions){
      scanned++;
      if(scanned>MAX_REFERENCE_SCAN)return failure('A hivatkozásvizsgálati korlát túllépve.');
      if(!isRecord(action)||typeof action.targetId!=='string')return failure('Egy oldalinterakció hibás; a lista teljessége nem garantálható.');
      if(action.targetId!==targetId)continue;
      if(references.length>=MAX_REFERENCES)return failure('Túl sok hivatkozás van az előnézet korlátjához.');
      references.push({kind:'page-action',sourceId:source.id,sourceName:nodeName(source),targetId,action:PAGE_ACTIONS[action.action]?.label||'Hibás vagy nem támogatott művelet',event:typeof action.event==='string'?action.event:'ismeretlen esemény'});
    }
  }
  const anchors=collectPageAnchorReferences(page,new Set([targetId]));
  if(!anchors.complete)return failure(anchors.reason||'Az oldalbeli horgonyhivatkozások nem vizsgálhatók teljesen.');
  if(references.length+anchors.references.length>MAX_REFERENCES)return failure('Túl sok hivatkozás van az előnézet korlátjához.');
  for(const reference of anchors.references)references.push({kind:'anchor',sourceId:reference.sourceId,sourceName:nodeName(page.nodes[reference.sourceId]),targetId:reference.targetId,anchorId:reference.anchorId,location:reference.path.join('.').replaceAll('.href','.hivatkozás').replaceAll('.url','.hivatkozás')});

  const targetAnchorId=effectiveAnchorId(page.nodes[targetId]);
  const catalog=pageCatalog.length?pageCatalog:[{id:page.id,slug:page.slug,title:page.name,page}];
  if(targetAnchorId){
    if(!Array.isArray(catalog)||catalog.length>MAX_CATALOG_PAGES)return failure('Az oldalkatalógus nem vizsgálható teljesen.');
    const entries=new Map();let targetSlugCount=0;
    for(const item of catalog){
      if(!isRecord(item)||typeof item.id!=='string'||entries.has(item.id)||typeof item.slug!=='string'||!isRecord(item.page)||!isRecord(item.page.nodes)||item.page.id!==item.id||Object.keys(item.page.nodes).length>MAX_PAGE_NODE_COUNT)
        return failure('Az oldalkatalógus hiányos vagy hibás; részleges lista nem jeleníthető meg.');
      if(item.id===page.id&&item.page.nodes[targetId]!==page.nodes[targetId])return failure('A célréteg oldalkatalógus-pillanatképe eltér az aktív piszkozatétól.');
      if(item.slug===page.slug)targetSlugCount++;
      entries.set(item.id,item);
    }
    if(targetSlugCount!==1)return failure('A céloldal útvonala hiányzik vagy nem egyedi.');
    if(!entries.has(page.id))return failure('A céloldal hiányzik az oldalkatalógusból.');
    const budget={scanned};
    for(const item of catalog){
      const result=collectPageRouteAnchorUsages(item.page,page.slug,targetAnchorId,budget,trustedOrigins);
      if(!result.complete)return failure(result.reason||'Az oldalhivatkozások nem vizsgálhatók teljesen.');
      for(const reference of result.references){
        if(references.length>=MAX_REFERENCES)return failure('Túl sok hivatkozás van az előnézet korlátjához.');
        references.push({kind:'page-link',sourcePageId:item.id,sourcePageName:typeof item.title==='string'&&item.title.trim()?item.title.trim():pageName(item.page),sourceId:reference.sourceId,sourceName:reference.sourceName,targetId,anchorId:targetAnchorId,href:reference.href,displayHref:reference.displayHref,location:reference.location});
      }
    }
  }
  references.sort((a,b)=>(a.sourcePageName||pageName(page)).localeCompare(b.sourcePageName||pageName(page),'hu')||a.sourceName.localeCompare(b.sourceName,'hu')||a.sourceId.localeCompare(b.sourceId)||a.kind.localeCompare(b.kind));
  return {complete:true,targetId,targetName:nodeName(page.nodes[targetId]),references};
}

/** Complete draft route inventory must be based on a single, unchanged own
 * Editor context and list snapshot. A view switch, local edit, lost scope or
 * malformed/foreign response aborts rather than approving a partial inventory. */
export class PageRouteCatalogError extends Error{
  constructor(code,message){super(message);this.name='PageRouteCatalogError';this.code=code;}
}
const ROUTE_CATALOG_FEEDBACK=Object.freeze({
  ACTIVE_UNAVAILABLE:'Az aktív oldal nem tölthető be az útvonalvizsgálathoz.',
  CONTEXT_CHANGED:'A szerkesztett oldal, módosítás vagy fiók közben megváltozott. Ellenőrizd a kiválasztást, és próbáld újra.',
  LIST_UNAVAILABLE:'A teljes saját oldalkatalógus nem érhető el. Frissítsd az oldalakat és próbáld újra.',
  PAGE_UNAVAILABLE:'Egy saját oldal dokumentuma nem ellenőrizhető. Frissítsd az oldalakat és próbáld újra.',
});
const routeCatalogError=code=>new PageRouteCatalogError(code,ROUTE_CATALOG_FEEDBACK[code]);
/** Only server-authored fixed categories are displayed; arbitrary API or Error text is never exposed. */
export function pageRouteCatalogFeedback(error){return error instanceof PageRouteCatalogError&&Object.hasOwn(ROUTE_CATALOG_FEEDBACK,error.code)?ROUTE_CATALOG_FEEDBACK[error.code]:'';}
const routeCatalogCanonical=(doc,id)=>Boolean(doc?.type==='sanci-page-document'&&doc?.schemaVersion===1&&doc?.activePageId===id&&isRecord(doc.pages?.[id]));
const routeCatalogRows=rows=>{
  if(!Array.isArray(rows)||!rows.length||rows.length>MAX_CATALOG_PAGES)throw routeCatalogError('LIST_UNAVAILABLE');
  const ids=new Set();return rows.map(item=>{
    if(!isRecord(item)||typeof item.id!=='string'||!item.id||ids.has(item.id)||typeof item.slug!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug))throw routeCatalogError('LIST_UNAVAILABLE');
    if(item.revision!==undefined&&item.revision!==null&&(!Number.isSafeInteger(item.revision)||item.revision<0))throw routeCatalogError('LIST_UNAVAILABLE');
    ids.add(item.id);return {id:item.id,slug:item.slug,title:typeof item.title==='string'?item.title:'',revision:item.revision??null,lifecycleToken:item.lifecycleToken??null,listLifecycleToken:item.listLifecycleToken??null};
  });
};
export async function readStablePageRouteCatalog({getContext,refreshCatalog,getCatalog,fetchDocument}){
  const initial=getContext(),doc=initial?.document,id=initial?.pageId;
  if(!initial?.editor||!routeCatalogCanonical(doc,id))throw routeCatalogError('ACTIVE_UNAVAILABLE');
  const scope=initial.scope||null,siteId=scope?.siteId??doc.siteId??null;
  if(siteId&&doc.siteId!==siteId)throw routeCatalogError('ACTIVE_UNAVAILABLE');
  const content=JSON.stringify(doc),scopeKey=JSON.stringify(scope),activeSavedRevision=initial.savedRevision??null;
  const assertStable=()=>{const current=getContext();if(current?.editor!==initial.editor||current.pageId!==id||JSON.stringify(current.scope||null)!==scopeKey||JSON.stringify(current.document)!==content||(current.savedRevision??null)!==activeSavedRevision)throw routeCatalogError('CONTEXT_CHANGED');};
  try{await refreshCatalog();}catch{throw routeCatalogError('LIST_UNAVAILABLE');}assertStable();
  const list=routeCatalogRows(getCatalog()),listKey=JSON.stringify(list);
  if(!list.some(row=>row.id===id))throw routeCatalogError('LIST_UNAVAILABLE');
  const result=await Promise.all(list.map(async item=>{
    let document=doc,version=activeSavedRevision;if(item.id!==id){let snapshot;try{snapshot=await fetchDocument(item.id);}catch{throw routeCatalogError('PAGE_UNAVAILABLE');}document=snapshot?.document;version=snapshot?.version;}
    if(item.revision!==null&&version!==item.revision)throw routeCatalogError('CONTEXT_CHANGED');
    if(!routeCatalogCanonical(document,item.id)||siteId&&document.siteId!==siteId)throw routeCatalogError('PAGE_UNAVAILABLE');
    const model=document.pages[item.id];if(model.id!==item.id||model.slug!==item.slug)throw routeCatalogError('PAGE_UNAVAILABLE');
    return {id:item.id,slug:model.slug,title:model.name??item.title,page:model};
  }));
  assertStable();if(JSON.stringify(routeCatalogRows(getCatalog()))!==listKey)throw routeCatalogError('CONTEXT_CHANGED');
  // Re-read the authoritative list after document reads; a changed revision, lifecycle token or scope aborts, never hides the change.
  try{await refreshCatalog();}catch{throw routeCatalogError('LIST_UNAVAILABLE');}
  assertStable();if(JSON.stringify(routeCatalogRows(getCatalog()))!==listKey)throw routeCatalogError('CONTEXT_CHANGED');
  return result;
}
