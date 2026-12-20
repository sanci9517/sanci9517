export function layerIsolationScope(page,selectedIds){
 const nodes=page?.nodes;if(!nodes||typeof nodes!=='object')return new Set();
 const visible=new Set(),visitedDescendants=new Set();
 const visit=id=>{
  if(visitedDescendants.has(id)||!nodes[id])return;
  visitedDescendants.add(id);visible.add(id);
  const children=Array.isArray(nodes[id].children)?nodes[id].children:[];
  for(const childId of children)visit(childId);
 };
 for(const id of selectedIds||[]){
  let node=nodes[id],pathGuard=new Set();
  while(node&&!pathGuard.has(node.id)){
   pathGuard.add(node.id);visible.add(node.id);
   node=node.parentId?nodes[node.parentId]:null;
  }
  visit(id);
 }
 return visible;
}
