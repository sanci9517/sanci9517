import {PAGE_ACTIONS} from './page-interactions.js?v=20261208-editor-d-function-v3';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

const MAX_REFERENCES=5000;
const MAX_PREVIEW_LINES=8;

/**
 * Read-only plan for deleting one or more layer roots. The current Page Model
 * dependency that element.delete cleans up is Page Actions' node target ID.
 * A malformed tree or unbounded reference set is deliberately not previewable.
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
  const references=[];
  for(const source of Object.values(page.nodes)){
    if(!source||typeof source.id!=='string'||!Array.isArray(source.interactions))continue;
    for(const interaction of source.interactions){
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
  return {complete:true,nodeIds:[...nodeIds],references};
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
  lines.push('A hivatkozó műveletek a piszkozatból eltávolításra kerülnek. A nyilvános oldal csak külön Publish után változik.');
  return lines.join('\n');
}
