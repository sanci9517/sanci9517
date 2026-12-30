import {bindProjectedAuthoredViewport} from '../../../public/editor-v2/core/authored-breakpoint-viewport.js';
import type {CompiledAuthoredBreakpoints} from '../../../public/editor-v2/core/authored-breakpoint-registry.js';
import {validatePublicSanciShell} from '../../../public/editor-v2/core/sanci-site-shell.js';
import {sanciPageRoute,sanciRouteForPath} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import {resolveNodeStyle} from '../../../public/editor-v2/core/canvas-engine.js';
import {isVisibleOnDevice,safeNodeChildIds,VISIBILITY_DEVICES} from '../../../public/editor-v2/core/visibility.js';
import {MAX_PAGE_NODE_COUNT} from '../../../public/editor-v2/core/hierarchy-limits.js';
const structural=new Set(['root','section','container','row','columns','grid','flex','stack','group','slot','navbar','footer']);

const esc=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function literal(value:unknown,limit:number):string|null{
 return typeof value==='string'&&value.trim()&&value.length<=limit&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)?value:null;
}
function visible(node:any,device:string,registry?:CompiledAuthoredBreakpoints):boolean{
 if(!isVisibleOnDevice(node,device,registry)||node.accessibility?.decorative===true||node.accessibility?.hidden===true)return false;
 const style=resolveNodeStyle(node,device,registry);
 return style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse'&&style.contentVisibility!=='hidden'&&!(style.opacity!==undefined&&style.opacity!==''&&Number(style.opacity)===0);
}
function descendants(page:Record<string,any>,nodeId:string,device:string,allowMenu=false,registry?:CompiledAuthoredBreakpoints){
 const result:any[]=[],seen=new Set<string>();
 const visit=(id:string)=>{if(seen.has(id))return;if(seen.size>=MAX_PAGE_NODE_COUNT)throw Error('node-limit');seen.add(id);const node=page.nodes?.[id];if(!node||!visible(node,device,registry)||node.interactions?.length||Object.keys(node.dataBindings??{}).length)return;result.push(node);if(structural.has(node.type)||(allowMenu&&node.type==='menu'))for(const child of safeNodeChildIds(node))visit(child);};
 visit(nodeId);return result;
}
function registryFor(page:Record<string,any>):CompiledAuthoredBreakpoints|undefined{
 return Object.hasOwn(page.settings??{},'authoredBreakpoints')?bindProjectedAuthoredViewport(page,{pageId:page.id,pageRevision:page.revision}).registry:undefined;
}
function common(page:Record<string,any>,nodeId:string){
 const registry=registryFor(page),sets=(registry?.ids??VISIBILITY_DEVICES).map(device=>descendants(page,nodeId,device,true,registry));
 return sets[0].filter(node=>sets.every(nodes=>nodes.some(other=>other.id===node.id)));
}
function link(node:any,route:string){
 if(node?.type!=='link'||node.props?.twitchSiteConsentChannel||node.interactions?.length||node.props?.target&&node.props.target!=='_self'||!sanciRouteForPath(node.props?.href))return null;
 const text=literal(node.props?.text,120);if(!text)return null;const href=node.props.href;
 return '<a href="'+esc(href)+'"'+(href===route?' aria-current="page"':'')+'>'+esc(text)+'</a>';
}

/** Small, inert server projection, not a second flexible Editor renderer.
 * Only the already validated same-site published page and shell can supply it.
 * It deliberately omits dynamic content, scripts, media, arbitrary styles,
 * hidden/breakpoint-only nodes, custom/external URLs and consent interactions.
 * If the current model cannot provide an unambiguous heading and common home
 * link, leave the existing recoverable loading path unchanged. */
export function renderSanciInitialMarkup(page:Record<string,any>,shell:Record<string,any>,route:string):string|null{
 try{
  if(sanciPageRoute(page,'site-default')?.path!==route||page.settings?.access!=='public'||Object.values(page.settings?.customCode??{}).some(value=>value!==''))return null;
  const regions=validatePublicSanciShell(shell,{siteId:'site-default',registry:registryFor(shell)});if(!regions)return null;
  if(Object.keys(shell.nodes).some(id=>Object.hasOwn(page.nodes,id)))return null;
  const registry=registryFor(page),headings=(registry?.ids??VISIBILITY_DEVICES).map(device=>descendants(page,page.rootId,device,false,registry).filter(n=>n.type==='heading'&&Number(n.props?.level)===1));
  if(headings.some(list=>list.length!==1)||!headings.every(list=>list[0].id===headings[0][0].id))return null;
  const h=literal(headings[0][0].props?.text,500);if(!h)return null;
  const header=common(shell,regions.headerId),homes=header.filter(n=>n.type==='link'&&n.props?.href==='/'&&link(n,route));
  if(homes.length!==1)return null;const home=link(homes[0],route)!;
  const menuNodes=regions.menuId?common(shell,regions.menuId):[],menuIds=new Set(menuNodes.map(n=>n.id));
  const primary=header.filter(n=>n.id!==homes[0].id&&!menuIds.has(n.id)).map(n=>link(n,route)).filter(Boolean);
  const menu=menuNodes.filter(n=>n.id!==homes[0].id).map(n=>link(n,route)).filter(Boolean);
  const label=regions.menuLabelId?literal(shell.nodes[regions.menuLabelId]?.props?.text,120):null;
  const navigation=primary.join('')+(label&&menu.length?'<details><summary>'+esc(label)+'</summary><nav aria-label="'+esc(label)+'">'+menu.join('')+'</nav></details>':'');
  if(!navigation)return null;
  const html='<div id="sanci-document-intro"><div role="banner" class="sanci-document-intro-bar">'+home+'<div class="sanci-document-intro-nav">'+navigation+'</div></div><div role="main" class="sanci-document-intro-copy"><h1>'+esc(h)+'</h1><noscript><p>Az oldal további tartalmához engedélyezd a JavaScriptet, majd töltsd újra.</p></noscript></div></div>';
  return new TextEncoder().encode(html).length<=16000?html:null;
 }catch{return null;}
}
