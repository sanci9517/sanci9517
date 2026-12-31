import {isServiceFormNode} from './service-form-hierarchy.js?v=20261225-form-hierarchy-v1&yts=L';
import {canContain,getNode} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

// A single bounded placement planner is used by previews, keyboard/Inspector
// moves and the command engine, including programmatic callers. All IDs are
// resolved against the passed active page, never a global node index.
function assertChildList(page,parent){
 const siblings=parent?.children;
 if(!Array.isArray(siblings)||siblings.length>=MAX_PAGE_NODE_COUNT)throw Error('Invalid hierarchy child list');
 const ids=new Set();
 for(const id of siblings){
  const child=getNode(page,id);
  if(!child||child.id!==id||ids.has(id)||child.parentId!==parent.id||(!canContain(parent,child.type)&&!isServiceFormNode(parent)))throw Error('Invalid hierarchy child relationship');
  ids.add(id);
 }
 return siblings;
}

function lineageDepth(page,node,forbiddenId=null){
 const seen=new Set();
 for(let cursor=node,depth=0;cursor;depth++){
  if(cursor.id===forbiddenId)throw Error('Cannot reparent a node into its own descendant');
  if(depth>MAX_PAGE_HIERARCHY_DEPTH||seen.has(cursor.id))throw Error('Invalid hierarchy lineage');
  if(cursor.locked)throw Error(`Node is locked: ${cursor.id}`);
  seen.add(cursor.id);
  if(cursor.id===page.rootId){
   if(cursor.parentId!==null)throw Error('Invalid root parent');
   return depth;
  }
  const parent=getNode(page,cursor.parentId);
  if(!parent||parent.id!==cursor.parentId||!assertChildList(page,parent).includes(cursor.id))throw Error('Invalid hierarchy lineage');
  cursor=parent;
 }
 throw Error('Invalid hierarchy lineage');
}

function assertSubtreeFits(page,source,parentDepth){
 const pending=[[source,parentDepth+1]],seen=new Set();
 let edges=0;
 while(pending.length){
  const [node,depth]=pending.pop();
  if(depth>MAX_PAGE_HIERARCHY_DEPTH)throw Error(`Maximum hierarchy depth exceeded (${MAX_PAGE_HIERARCHY_DEPTH})`);
  if(seen.has(node.id)||seen.size>=MAX_PAGE_NODE_COUNT)throw Error('Invalid hierarchy subtree');
  seen.add(node.id);
  const children=assertChildList(page,node);
  edges+=children.length;
  if(edges>=MAX_PAGE_NODE_COUNT)throw Error('Maximum hierarchy child reference count exceeded');
  for(const id of children)pending.push([getNode(page,id),depth+1]);
 }
}

// index is the final insertion index *after* removing the source if it is
// already a child of that parent. An omitted index explicitly appends; all
// other invalid indices are rejected rather than silently clamped.
export function planHierarchyPlacement(page,sourceId,parentId,index){
 const source=getNode(page,sourceId),parent=getNode(page,parentId);
 if(!source||source.id!==sourceId)throw Error('Node not found or invalid hierarchy source');
 if(source.id===page.rootId||!source.parentId)throw Error('Root cannot be reparented or reordered');
 lineageDepth(page,source);
 if(!parent||parent.id!==parentId||!canContain(parent,source.type))throw Error('Invalid reparent target');
 const parentDepth=lineageDepth(page,parent,sourceId),siblings=assertChildList(page,parent);
 const sameParent=source.parentId===parent.id,oldIndex=sameParent?siblings.indexOf(source.id):-1;
 if(sameParent&&oldIndex<0)throw Error('Invalid hierarchy source relationship');
 const maxIndex=siblings.length-(sameParent?1:0),finalIndex=index===undefined?maxIndex:index;
 if(!Number.isSafeInteger(finalIndex)||finalIndex<0||finalIndex>maxIndex)throw Error('Invalid hierarchy insertion index');
 assertSubtreeFits(page,source,parentDepth);
 return {parentId:parent.id,index:finalIndex,sameParent,noOp:sameParent&&oldIndex===finalIndex};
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
 if(!source||!target||source.id!==sourceId||target.id!==targetId||source.id===target.id)return null;
 const parent=placement==='inside'?target:getNode(page,target.parentId);
 if(!parent||parent.id!==(placement==='inside'?targetId:target.parentId)||!Array.isArray(parent.children)||parent.children.length>=MAX_PAGE_NODE_COUNT)return null;
 const siblings=parent.children;
 // A locked sibling may be an insertion anchor; it is not being modified.
 // Its parent and the source still have to be unlocked, just as in a keyboard move.
 let index=placement==='inside'?siblings.length:siblings.indexOf(target.id);
 if(index<0)return null;
 if(placement==='after')index++;
 if(parent.id===source.parentId){
  const oldIndex=siblings.indexOf(source.id);
  if(oldIndex<0)return null;
  if(oldIndex<index)index--;
 }
 try{
  const planned=planHierarchyPlacement(page,sourceId,parent.id,index);
  if(planned.noOp)return null;
  return planned.sameParent?{type:'hierarchy.reorder',payload:{nodeId:sourceId,index:planned.index}}:
   {type:'hierarchy.reparent',payload:{nodeId:sourceId,parentId:planned.parentId,index:planned.index}};
 }catch{return null}
}

// Keyboard and Inspector move controls share the same validated placement
// logic as pointer drop. Sibling reorder need not edit a locked sibling.
export function resolveLayerMove(page,nodeId,kind){
 if(!page)return null;
 const node=getNode(page,nodeId);
 if(!node||node.id!==nodeId||node.id===page.rootId)return null;
 const parent=getNode(page,node.parentId),siblings=parent?.children;
 if(!parent||parent.id!==node.parentId||!Array.isArray(siblings)||siblings.length>=MAX_PAGE_NODE_COUNT)return null;
 const index=siblings.indexOf(nodeId);
 if(index<0)return null;
 if(kind==='up'&&index>0)return resolveLayerDrop(page,nodeId,siblings[index-1],'before');
 if(kind==='down'&&index<siblings.length-1)return resolveLayerDrop(page,nodeId,siblings[index+1],'after');
 if(kind==='indent'&&index>0)return resolveLayerDrop(page,nodeId,siblings[index-1],'inside');
 if(kind==='outdent'&&parent.id!==page.rootId)return resolveLayerDrop(page,nodeId,parent.id,'after');
 return null;
}
