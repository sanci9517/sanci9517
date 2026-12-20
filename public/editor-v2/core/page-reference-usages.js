import {PAGE_ACTIONS} from './page-interactions.js?v=20261208-editor-d-function-v3';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import {collectPageAnchorReferences} from './page-anchor-references.js?v=20261220-edt011-anchor-deletion-v1';

const MAX_REFERENCES=5000;
const MAX_REFERENCE_SCAN=50000;

function isRecord(value){return Boolean(value&&typeof value==='object'&&!Array.isArray(value))}
function failure(reason){return {complete:false,reason,references:[]}}

/** Read-only inventory of Page Actions and same-page anchor links to one node. */
export function collectPageReferenceUsages(page,targetId){
  if(!page||!isRecord(page.nodes)||Object.keys(page.nodes).length>MAX_PAGE_NODE_COUNT||typeof targetId!=='string'||!page.nodes[targetId])
    return failure('Az oldal hivatkozásai nem vizsgálhatók teljesen.');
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
      references.push({kind:'page-action',sourceId:source.id,sourceName:typeof source.name==='string'&&source.name.trim()?source.name:'Névtelen réteg',targetId,action:PAGE_ACTIONS[action.action]?.label||'Hibás vagy nem támogatott művelet',event:typeof action.event==='string'?action.event:'ismeretlen esemény'});
    }
  }
  const anchors=collectPageAnchorReferences(page,new Set([targetId]));
  if(!anchors.complete)return failure(anchors.reason||'Az oldalbeli horgonyhivatkozások nem vizsgálhatók teljesen.');
  if(references.length+anchors.references.length>MAX_REFERENCES)return failure('Túl sok hivatkozás van az előnézet korlátjához.');
  for(const reference of anchors.references)references.push({kind:'anchor',sourceId:reference.sourceId,sourceName:typeof page.nodes[reference.sourceId]?.name==='string'&&page.nodes[reference.sourceId].name.trim()?page.nodes[reference.sourceId].name:'Névtelen réteg',targetId:reference.targetId,anchorId:reference.anchorId,location:reference.path.join('.').replaceAll('.href','.hivatkozás').replaceAll('.url','.hivatkozás')});
  references.sort((a,b)=>a.sourceName.localeCompare(b.sourceName,'hu')||a.sourceId.localeCompare(b.sourceId)||a.kind.localeCompare(b.kind));
  return {complete:true,targetId,targetName:typeof page.nodes[targetId].name==='string'&&page.nodes[targetId].name.trim()?page.nodes[targetId].name:'Névtelen réteg',references};
}
