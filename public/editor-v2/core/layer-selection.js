import {getNode,getChildren} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {isVisibleOnDevice} from './visibility.js?authored-breakpoints=v1';

// Selection operations are non-mutating and canonical tree order is preserved.
// Root is never added to a multi-selection.
export function layerSelectionPlan(page,selection,mode,matchingIds=[]){
 if(!page)return [];
 const primary=getNode(page,selection?.primaryId),selected=new Set(selection?.ids||[]);
 const valid=id=>id!==page.rootId&&getNode(page,id)?.id===id;
 const ordered=ids=>[...new Set(ids)].filter(valid);
 if(mode==='clear')return [];
 if(mode==='matches')return ordered(matchingIds);
 if(mode==='children')return primary?ordered(getChildren(page,primary.id).map(node=>node.id)):[];
 if(mode==='siblings'||mode==='invert'){
  const parentId=primary?.id===page.rootId?page.rootId:primary?.parentId;
  if(!parentId)return [];
  const siblings=ordered(getChildren(page,parentId).map(node=>node.id));
  return mode==='siblings'?siblings:siblings.filter(id=>!selected.has(id));
 }
 return [];
}

// Bulk mutations may not skip locked nodes or silently alter the root. When
// unlocking a selected parent and child, process ancestors first; locking does
// the reverse so every action crosses the unchanged canonical lock guard.
export function planBulkLayerChange(page,selection,kind,device='desktop'){
 const ids=[...new Set(selection?.ids||[])],selected=new Set(ids);
 if(!page||!ids.length||!['show','hide','lock','unlock'].includes(kind))return {actions:[],reason:'Nincs módosítható kijelölés.'};
 const items=[];
 for(const id of ids){
  const node=getNode(page,id);
  if(!node||node.id===page.rootId)return {actions:[],reason:'Az oldal gyökere nem módosítható együtt más rétegekkel.'};
  const ancestors=[],seen=new Set([id]);let cursor=node;
  while(cursor.parentId){
   const parent=getNode(page,cursor.parentId);
   if(!parent||seen.has(parent.id)||!parent.children?.includes(cursor.id))return {actions:[],reason:'A réteghierarchia sérült.'};
   ancestors.push(parent);seen.add(parent.id);cursor=parent;
  }
  if(cursor.id!==page.rootId)return {actions:[],reason:'A réteghierarchia sérült.'};
  if(kind==='show'||kind==='hide'){
   const visible=kind==='show';
   if(isVisibleOnDevice(node,device)===visible)continue;
   if(node.locked||ancestors.some(parent=>parent.locked))return {actions:[],reason:'Zárolt vagy zárolt tároló alatti réteg nem módosítható.'};
   items.push({depth:ancestors.length,action:{type:'element.visibility.set',payload:{nodeId:id,device,visible}}});
  }else{
   const locked=kind==='lock';
   if(Boolean(node.locked)===locked)continue;
   if(ancestors.some(parent=>parent.locked&&(locked||!selected.has(parent.id))))return {actions:[],reason:'Előbb oldd fel a kijelölésen kívüli zárolt szülőréteget.'};
   items.push({depth:ancestors.length,action:{type:'element.lock.set',payload:{nodeId:id,locked}}});
  }
 }
 if(kind==='lock')items.sort((a,b)=>b.depth-a.depth);
 if(kind==='unlock')items.sort((a,b)=>a.depth-b.depth);
 return {actions:items.map(item=>item.action),reason:items.length?'':'A kijelölt rétegek már ebben az állapotban vannak.'};
}
