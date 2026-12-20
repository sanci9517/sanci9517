import {effectiveAnchorId} from './accessibility.js?v=20261203-editor-functional-batch-v1';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

const MAX_REFERENCES=5000;
const MAX_REFERENCE_SCAN=50000;

function isRecord(value){return Boolean(value&&typeof value==='object'&&!Array.isArray(value))}
function fragmentId(href){
  if(typeof href!=='string'||!href.startsWith('#')||href.length<2)return '';
  let value;try{value=decodeURIComponent(href.slice(1))}catch{return ''}
  return /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(value)?value:'';
}
function failure(reason){return {complete:false,reason,references:[]}}

/**
 * Find supported same-page anchor links that would lose their target when a
 * Page Model subtree is removed. Paths are restricted to the same typed link
 * fields that remapDuplicateAnchors rewrites; arbitrary text is never scanned.
 */
export function collectPageAnchorReferences(page,deletedNodeIds){
  if(!page||!isRecord(page.nodes)||Object.keys(page.nodes).length>MAX_PAGE_NODE_COUNT||!(Array.isArray(deletedNodeIds)||deletedNodeIds instanceof Set)||
     (deletedNodeIds instanceof Set?deletedNodeIds.size===0:deletedNodeIds.length===0))
    return failure('Az oldalbeli horgonyhivatkozások nem vizsgálhatók teljesen.');
  const deleted=deletedNodeIds instanceof Set?new Set(deletedNodeIds):new Set(deletedNodeIds),nodes=Object.values(page.nodes);
  const targetByAnchor=new Map(),anchorOwners=new Map();
  for(const node of nodes){
    if(!isRecord(node)||typeof node.id!=='string'||page.nodes[node.id]!==node)
      return failure('A horgonyokhoz tartozó rétegnyilvántartás hibás.');
    const anchor=effectiveAnchorId(node);if(!anchor)continue;
    const owners=anchorOwners.get(anchor)||[];owners.push(node.id);anchorOwners.set(anchor,owners);
    if(deleted.has(node.id)&&!targetByAnchor.has(anchor))targetByAnchor.set(anchor,node.id);
  }
  for(const id of deleted)if(!page.nodes[id])return failure('A törlendő réteg vagy alréteg hiányzik.');
  if(!targetByAnchor.size)return {complete:true,references:[]};

  const references=[];let scanned=0,failureReason='';
  const spend=()=>{scanned++;if(scanned<=MAX_REFERENCE_SCAN)return true;failureReason='A hivatkozásvizsgálati korlát túllépve.';return false};
  const add=(source,href,path,kind='field',labelPath=null)=>{
    if(!spend())return false;
    const anchorId=fragmentId(href);if(!anchorId||!targetByAnchor.has(anchorId))return true;
    // A same-ID survivor makes the fragment's post-delete target ambiguous.
    if((anchorOwners.get(anchorId)||[]).some(id=>!deleted.has(id))){failureReason='A horgonyhivatkozás duplikált célra mutat, ezért nem oldható fel biztonságosan.';return false}
    if(references.length>=MAX_REFERENCES){failureReason='Túl sok horgonyhivatkozás van az előnézet korlátjához.';return false}
    references.push({sourceId:source.id,targetId:targetByAnchor.get(anchorId),anchorId,href,path,kind,labelPath});
    return true;
  };
  const scanRich=(source,value,path,seen)=>{
    if(!value||typeof value!=='object')return true;
    if(seen.has(value)||!spend())return false;
    seen.add(value);
    if(isRecord(value.link)&&typeof value.link.href==='string'&&!add(source,value.link.href,[...path,'link','href'],'richtext'))return false;
    const entries=Array.isArray(value)?value.entries():Object.entries(value);
    for(const [key,child] of entries){
      if(key==='link'&&isRecord(value.link))continue;
      if(!scanRich(source,child,[...path,key],seen))return false;
    }
    return true;
  };

  for(const source of nodes){
    if(deleted.has(source.id))continue;
    if(source.props!==undefined&&!isRecord(source.props))return failure('Egy megmaradó réteg tulajdonságai nem vizsgálhatók teljesen.');
    const props=source.props||{};
    for(const field of ['href','url']){
      if(typeof props[field]==='string'&&!add(source,props[field],['props',field],'field',field==='href'&&typeof props.ctaLabel==='string'?['props','ctaLabel']:null))
        return failure(failureReason);
    }
    if(isRecord(props.cardContent)&&typeof props.cardContent.actionHref==='string'&&
       !add(source,props.cardContent.actionHref,['props','cardContent','actionHref'],'field',typeof props.cardContent.actionLabel==='string'?['props','cardContent','actionLabel']:null))
      return failure(failureReason);
    if(props.items!==undefined&&!Array.isArray(props.items))return failure('Egy réteg ismétlődő hivatkozásmezője nem vizsgálható teljesen.');
    if((props.items?.length||0)>MAX_REFERENCE_SCAN-scanned)return failure('A hivatkozásvizsgálati korlát túllépve.');
    for(let index=0;index<(props.items?.length||0);index++){
      if(!spend())return failure(failureReason);
      const item=props.items[index];if(!isRecord(item))continue;
      for(const field of ['href','url'])if(typeof item[field]==='string'&&
        !add(source,item[field],['props','items',String(index),field],'field',field==='href'&&typeof item.ctaLabel==='string'?['props','items',String(index),'ctaLabel']:null))
        return failure(failureReason);
    }
    if(props.richText!==undefined){
      if(!isRecord(props.richText)&&!Array.isArray(props.richText))return failure('A formázott szöveg hivatkozásai nem vizsgálhatók teljesen.');
      if(!scanRich(source,props.richText,['props','richText'],new WeakSet()))return failure(failureReason||'A formázott szöveg hivatkozásai nem vizsgálhatók teljesen.');
    }
  }
  return {complete:true,references};
}

function pathOwner(root,path){
  let value=root;
  for(const key of path){if(!value||typeof value!=='object')return null;value=value[key]}
  return value;
}

/** Remove links to anchors that are removed in the same atomic command. */
export function detachPageAnchorReferences(page,deletedNodeIds,assertSourceMutable=()=>{}){
  const result=collectPageAnchorReferences(page,deletedNodeIds);
  if(!result.complete)throw new Error(result.reason||'Page anchor dependencies are not fully inspectable');
  const prepared=[];
  for(const reference of result.references){
    const source=page.nodes[reference.sourceId];if(!source)throw new Error('Page anchor source disappeared during deletion');
    assertSourceMutable(source);
    const owner=pathOwner(source,reference.kind==='richtext'?reference.path.slice(0,-2):reference.path.slice(0,-1));
    if(!owner)throw new Error('Page anchor reference changed during deletion');
    if(reference.kind==='richtext'){
      if(owner.link?.href!==reference.href)throw new Error('Page anchor reference changed during deletion');
      prepared.push({owner,reference});
    }else{
      const field=reference.path.at(-1);
      if(owner[field]!==reference.href)throw new Error('Page anchor reference changed during deletion');
      const labelOwner=reference.labelPath?pathOwner(source,reference.labelPath.slice(0,-1)):null;
      if(reference.labelPath&&(!labelOwner||typeof labelOwner[reference.labelPath.at(-1)]!=='string'))
        throw new Error('Page anchor label changed during deletion');
      prepared.push({owner,field,labelOwner,labelField:reference.labelPath?.at(-1),source,
        convertLinkNode:source.type==='link'&&reference.path.length===2&&reference.path[1]==='href'});
    }
  }
  for(const entry of prepared){
    if(entry.reference){delete entry.owner.link;continue}
    entry.owner[entry.field]='';
    if(entry.labelOwner&&entry.labelField)entry.labelOwner[entry.labelField]='';
    if(entry.convertLinkNode)entry.source.type='text';
  }
  return result.references.length;
}
