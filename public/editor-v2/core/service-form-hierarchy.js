// Service Forms render their separately versioned definition, never ordinary
// Page Model descendants. Historical drafts are readable/recoverable; only
// new hidden child links and publication of unresolved links are forbidden.
export const SERVICE_FORM_CHILD_MESSAGE='A bekötött űrlap alá helyezett oldalelemek nem jelennek meg a publikus oldalon. Helyezd át az elemeket az űrlap mellé; az űrlapmezőket a Tartalom panelen szerkeszd.';
export const isServiceFormNode=node=>node?.type==='form'&&node.metadata?.contentVersion===1;
export const serviceFormHasChildren=node=>isServiceFormNode(node)&&Array.isArray(node.children)&&node.children.length>0;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export function firstServiceFormWithChildren(page){
 if(!record(page?.nodes))return null;
 return Object.values(page.nodes).find(serviceFormHasChildren)||null;
}
// Only exact already-persisted parent/child links remain permissible in a
// repairable draft. Copying/replacing/rebinding a subtree cannot create more.
export function introducesServiceFormChildren(before,after){
 if(!record(after?.pages))return false;
 for(const [pageId,page] of Object.entries(after.pages)){
  if(!record(page?.nodes))continue;
  const oldPage=record(before?.pages)&&Object.hasOwn(before.pages,pageId)?before.pages[pageId]:null;
  for(const node of Object.values(page.nodes)){
   if(!serviceFormHasChildren(node))continue;
   const old=record(oldPage?.nodes)&&Object.hasOwn(oldPage.nodes,node.id)?oldPage.nodes[node.id]:null;
   if(!isServiceFormNode(old)||!Array.isArray(old.children))return true;
   const oldIds=new Set(old.children);
   if(node.children.some(child=>typeof child!=='string'||!oldIds.has(child)||!Object.hasOwn(oldPage.nodes,child)||oldPage.nodes[child]?.parentId!==node.id))return true;
  }
 }
 return false;
}
