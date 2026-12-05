import {canContain,getNode} from './schema.js?v=20261203-editor-pro-authoring-v1';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

// A preview must not advertise a placement the canonical hierarchy validator
// would reject. Return a bounded root-relative depth, or null for bad lineage.
function readableLineageDepth(page,node,forbiddenId=null){
 const seen=new Set();
 for(let cursor=node,depth=0;cursor;depth++){
  if(depth>MAX_PAGE_HIERARCHY_DEPTH||cursor.locked||seen.has(cursor.id)||cursor.id===forbiddenId)return null;
  seen.add(cursor.id);
  if(cursor.id===page.rootId)return cursor.parentId==null?depth:null;
  if(!cursor.parentId)return null;
  const parent=getNode(page,cursor.parentId);
  if(parent?.id!==cursor.parentId||!Array.isArray(parent.children)||!parent.children.includes(cursor.id))return null;
  cursor=parent;
 }
 return null;
}

function fitsSubtree(page,source,parentDepth){
 const pending=[[source, parentDepth+1]],seen=new Set();
 while(pending.length){
  const [node,depth]=pending.pop();
  if(depth>MAX_PAGE_HIERARCHY_DEPTH||seen.has(node.id)||seen.size>=MAX_PAGE_NODE_COUNT||
     !Array.isArray(node.children)||node.children.length>MAX_PAGE_NODE_COUNT)return false;
  seen.add(node.id);
  for(const id of node.children){
   const child=getNode(page,id);
   if(child?.id!==id||child.parentId!==node.id||!canContain(node,child.type))return false;
   pending.push([child,depth+1]);
  }
 }
 return true;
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
 if(!source||!target||source.id!==sourceId||target.id!==targetId||source.id===page.rootId||
  readableLineageDepth(page,source)===null)return null;
 const targetDepth=readableLineageDepth(page,target,sourceId);
 if(targetDepth===null)return null;
 const parent=placement==='inside'?target:getNode(page,target.parentId);
 if(!parent||!canContain(parent,source.type))return null;

 const siblings=parent.children;
 if(!Array.isArray(siblings))return null;
 let index=placement==='inside'?siblings.length:siblings.indexOf(target.id);
 if(index<0)return null;
 if(placement==='after')index++;
 if(parent.id!==source.parentId){
  if(!fitsSubtree(page,source,placement==='inside'?targetDepth:targetDepth-1))return null;
  return {type:'hierarchy.reparent',payload:{nodeId:sourceId,parentId:parent.id,index}};
 }
 const sourceIndex=siblings.indexOf(source.id);
 if(sourceIndex<0)return null;
 // The command inserts into the list *after* removing the source.
 if(sourceIndex<index)index--;
 if(sourceIndex===index)return null;
 return {type:'hierarchy.reorder',payload:{nodeId:sourceId,index}};
}

// Keyboard and Inspector move controls share the same validated reparent
// logic as pointer drop. Sibling reorder need not edit a locked sibling.
export function resolveLayerMove(page,nodeId,kind){
 if(!page)return null;
 const node=getNode(page,nodeId);
 if(!node||node.id!==nodeId||node.id===page.rootId||readableLineageDepth(page,node)===null)return null;
 const parent=getNode(page,node.parentId),siblings=parent?.children,index=siblings?.indexOf(nodeId)??-1;
 if(index<0)return null;
 if(kind==='up'&&index>0)return {type:'hierarchy.reorder',payload:{nodeId,index:index-1}};
 if(kind==='down'&&index<siblings.length-1)return {type:'hierarchy.reorder',payload:{nodeId,index:index+1}};
 if(kind==='indent'&&index>0)return resolveLayerDrop(page,nodeId,siblings[index-1],'inside');
 if(kind==='outdent'&&parent.id!==page.rootId)return resolveLayerDrop(page,nodeId,parent.id,'after');
 return null;
}
