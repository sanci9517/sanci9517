import {canContain,getNode} from './schema.js?v=20261203-editor-pro-authoring-v1';

function readableLineage(page,node,forbiddenId=null){
 const seen=new Set();
 for(let cursor=node;cursor;){
  if(cursor.locked||seen.has(cursor.id)||cursor.id===forbiddenId)return false;
  seen.add(cursor.id);
  if(cursor.id===page.rootId)return cursor.parentId==null;
  if(!cursor.parentId)return false;
  const parent=getNode(page,cursor.parentId);
  if(!parent?.children?.includes(cursor.id))return false;
  cursor=parent;
 }
 return false;
}

// Pointer geometry chooses placement; the same pure resolver serves mouse
// and touch and still routes changes through the existing history commands.
export function layerDropIntent(page,sourceId,targetId,clientY,rect){
 const source=getNode(page,sourceId),target=getNode(page,targetId);
 if(!source||!target)return null;
 if(target.id===page.rootId)return 'inside';
 const inside=canContain(target,source.type);
 if(!Number.isFinite(clientY)||clientY===0||!(rect?.height>0))return inside?'inside':'before';
 const ratio=(clientY-rect.top)/rect.height;
 if(inside&&ratio>=.25&&ratio<=.75)return 'inside';
 return ratio<.5?'before':'after';
}

export function resolveLayerDrop(page,sourceId,targetId,placement){
 if(!page||!['before','after','inside'].includes(placement))return null;
 const source=getNode(page,sourceId),target=getNode(page,targetId);
 if(!source||!target||source.id===page.rootId||!readableLineage(page,source)||
  !readableLineage(page,target,sourceId))return null;
 const parent=placement==='inside'?target:getNode(page,target.parentId);
 if(!parent||!canContain(parent,source.type))return null;

 const siblings=parent.children;
 if(!Array.isArray(siblings))return null;
 let index=placement==='inside'?siblings.length:siblings.indexOf(target.id);
 if(index<0)return null;
 if(placement==='after')index++;
 if(parent.id!==source.parentId)return {type:'hierarchy.reparent',payload:{nodeId:sourceId,parentId:parent.id,index}};
 const sourceIndex=siblings.indexOf(source.id);
 if(sourceIndex<0)return null;
 // The command inserts into the list *after* removing the source.
 if(sourceIndex<index)index--;
 if(sourceIndex===index)return null;
 return {type:'hierarchy.reorder',payload:{nodeId:sourceId,index}};
}
