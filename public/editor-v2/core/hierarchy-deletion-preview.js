import {PAGE_ACTIONS} from './page-interactions.js?v=20261222-res013-font-registry-v1';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import {collectPageAnchorReferences} from './page-anchor-references.js?v=20261220-edt011-anchor-deletion-v1';

const MAX_REFERENCES=5000;
const MAX_REFERENCE_SCAN=50000;
const MAX_PREVIEW_LINES=8;

/**
 * Read-only plan for deleting one or more layer roots. The current Page Model
 * dependencies that structural deletion cleans up are Page Action node IDs
 * and supported same-page anchor links. Malformed or unbounded references are
 * deliberately not previewable.
 */
export function buildHierarchyDeletionPreview(page,rootIds){
  if(!page||typeof page!=='object'||!page.nodes||typeof page.nodes!=='object'||Array.isArray(page.nodes)||
     !Array.isArray(rootIds)||rootIds.length<1||Object.keys(page.nodes).length>MAX_PAGE_NODE_COUNT){
    return {complete:false,reason:'A rétegszerkezet nem vizsgálható teljesen.',nodeIds:[],references:[]};
  }
  const nodeIds=new Set(),pending=[...new Set(rootIds)];
  while(pending.length){
    const id=pending.pop();
    if(typeof id!=='string'||nodeIds.has(id))return {complete:false,reason:'A rétegszerkezet hiányos vagy körkörös.',nodeIds:[],references:[]};
    const node=page.nodes[id];
    if(!node||node.id!==id||!Array.isArray(node.children))return {complete:false,reason:'A törlendő réteg vagy alréteg hiányzik.',nodeIds:[],references:[]};
    nodeIds.add(id);
    if(nodeIds.size>MAX_PAGE_NODE_COUNT)return {complete:false,reason:'A vizsgálati korlát túllépve.',nodeIds:[],references:[]};
    for(const childId of node.children)pending.push(childId);
  }
  const references=[];let scanned=0;
  for(const source of Object.values(page.nodes)){
    if(!source||typeof source!=='object'||Array.isArray(source)||typeof source.id!=='string')return {complete:false,reason:'A rétegnyilvántartás hibás; a függőségi előnézet nem teljes.',nodeIds:[...nodeIds],references:[]};
    if(source.interactions===undefined)continue;
    if(!Array.isArray(source.interactions))return {complete:false,reason:'Egy réteg oldalinterakciói nem vizsgálhatók teljesen.',nodeIds:[...nodeIds],references:[]};
    for(const interaction of source.interactions){
      scanned++;
      if(scanned>MAX_REFERENCE_SCAN)return {complete:false,reason:'Az oldalinterakciók vizsgálati korlátja túllépve.',nodeIds:[...nodeIds],references:[]};
      if(!interaction||typeof interaction!=='object'||Array.isArray(interaction)||typeof interaction.targetId!=='string')
        return {complete:false,reason:'Egy oldalinterakció hibás; a függőségi előnézet nem teljes.',nodeIds:[...nodeIds],references:[]};
      if(!nodeIds.has(interaction?.targetId))continue;
      if(references.length>=MAX_REFERENCES)return {complete:false,reason:'Túl sok hivatkozás van az előnézet korlátjához.',nodeIds:[...nodeIds],references:[]};
      references.push({
        sourceId:source.id,
        sourceName:typeof source.name==='string'&&source.name.trim()?source.name:'Névtelen réteg',
        targetId:interaction.targetId,
        targetName:typeof page.nodes[interaction.targetId]?.name==='string'&&page.nodes[interaction.targetId].name.trim()?page.nodes[interaction.targetId].name:'Névtelen réteg',
        actionLabel:PAGE_ACTIONS[interaction?.action]?.label||'Hibás vagy nem támogatott művelet',
        event:typeof interaction?.event==='string'?interaction.event:'ismeretlen esemény'
      });
    }
  }
  const anchors=collectPageAnchorReferences(page,nodeIds);
  if(!anchors.complete)return {complete:false,reason:anchors.reason,nodeIds:[...nodeIds],references:[],anchorReferences:[]};
  const anchorReferences=anchors.references.map(reference=>({
    ...reference,
    sourceName:typeof page.nodes[reference.sourceId]?.name==='string'&&page.nodes[reference.sourceId].name.trim()?page.nodes[reference.sourceId].name:'Névtelen réteg',
    targetName:typeof page.nodes[reference.targetId]?.name==='string'&&page.nodes[reference.targetId].name.trim()?page.nodes[reference.targetId].name:'Névtelen réteg',
    location:reference.path.join('.').replaceAll('.href','.hivatkozás').replaceAll('.url','.hivatkozás')
  }));
  return {complete:true,nodeIds:[...nodeIds],references,anchorReferences};
}

export function formatHierarchyDeletionPreview(preview){
  if(!preview?.complete)return preview?.reason||'A hivatkozások teljes listája nem áll rendelkezésre; a törlés megszakadt.';
  const lines=[`${preview.nodeIds.length} réteg kerül törlésre a piszkozatból.`];
  if(!preview.references.length)lines.push('A vizsgált oldalinterakciók között nincs hivatkozás a törölt rétegekre.');
  else{
    lines.push(`${preview.references.length} oldalinterakció-hivatkozás változik:`);
    for(const reference of preview.references.slice(0,MAX_PREVIEW_LINES))
      lines.push(`• ${reference.sourceName} → ${reference.targetName}: ${reference.actionLabel}`);
    if(preview.references.length>MAX_PREVIEW_LINES)lines.push(`… és további ${preview.references.length-MAX_PREVIEW_LINES} hivatkozás.`);
  }
  const anchorReferences=preview.anchorReferences||[];
  if(!anchorReferences.length)lines.push('A vizsgált azonos oldali horgonyhivatkozások között nincs cél a törölt rétegekre.');
  else{
    lines.push(`${anchorReferences.length} azonos oldali horgonyhivatkozás célja törlődik:`);
    for(const reference of anchorReferences.slice(0,MAX_PREVIEW_LINES))lines.push(`• ${reference.sourceName} → ${reference.targetName} (#${reference.anchorId})`);
    if(anchorReferences.length>MAX_PREVIEW_LINES)lines.push(`… és további ${anchorReferences.length-MAX_PREVIEW_LINES} horgonyhivatkozás.`);
  }
  lines.push('A Page Action célok és az érintett piszkozatbeli horgonyhivatkozások atomikusan feloldódnak. A nyilvános oldal csak külön Publish után változik.');
  return lines.join('\n');
}
