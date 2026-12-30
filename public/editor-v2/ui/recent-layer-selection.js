export const MAX_RECENT_LAYERS=12;
function pathFor(page,id,pathModel){
 if(typeof id!=='string'||id===page?.rootId)return null;
 const path=pathModel(page,{ids:[id],primaryId:id});
 return path.kind==='selection'&&path.items.at(-1)?.id===id?path.items:null;
}
export function recentLayerSelection(page,previous,selection,pathModel){
 if(!page)return [];
 const ids=[],current=selection?.ids?.length===1?selection.primaryId:null;
 for(const id of [current,...(Array.isArray(previous)?previous.slice(0,MAX_RECENT_LAYERS):[])]){
  if(ids.includes(id)||!pathFor(page,id,pathModel))continue;
  ids.push(id);if(ids.length===MAX_RECENT_LAYERS)break;
 }
 return ids;
}
export function recentLayerItems(page,ids,allowed=null,pathModel){
 return (Array.isArray(ids)?ids:[]).slice(0,MAX_RECENT_LAYERS).flatMap(id=>{
  const path=pathFor(page,id,pathModel);return path?[{id,label:path.at(-1).label,parent:path.slice(0,-1).map(item=>item.label).join(' › '),available:!allowed||allowed.has(id)}]:[];
 });
}
const mounted=new WeakMap();
export function renderRecentLayerSelection(host,page,ids,{allowed=null,selected=null,onSelect,onClear,pathModel}={}){
 if(!host)return;
 const items=recentLayerItems(page,ids,allowed,pathModel),doc=host.ownerDocument,signature=JSON.stringify([page?.id,items,selected]);
 let view=mounted.get(host);
 if(view?.signature===signature){view.onSelect=onSelect;view.onClear=onClear;return}
 const open=view?.pageId===page?.id&&view.details.open,active=host.contains(doc.activeElement)?doc.activeElement:null,focused=active?.dataset?.recentLayerId;
 const details=doc.createElement('details');details.id='recentLayerSelection';details.className='recent-layer-selection';details.open=Boolean(open);
 const summary=doc.createElement('summary');summary.textContent='Legutóbb kijelölt rétegek ('+items.length+')';details.append(summary);
 const list=doc.createElement('div');list.className='recent-layer-list';
 view={signature,pageId:page?.id,details,onSelect,onClear};mounted.set(host,view);
 if(!items.length){const empty=doc.createElement('small');empty.textContent='A kijelölt rétegek itt jelennek meg az aktuális munkamenetben.';list.append(empty)}
 for(const item of items){const button=doc.createElement('button');button.type='button';button.dataset.recentLayerId=item.id;button.disabled=!item.available;button.setAttribute('aria-pressed',String(item.id===selected));button.textContent=item.label;button.title=item.parent+' › '+item.label;button.onclick=()=>view.onSelect?.(item.id);list.append(button)}
 const clear=doc.createElement('button');clear.type='button';clear.className='recent-layer-clear';clear.textContent='Előzmények törlése';clear.disabled=!items.length;clear.onclick=()=>view.onClear?.();list.append(clear);
 details.append(list);host.replaceChildren(details);
 if(focused){const target=list.querySelector('[data-recent-layer-id="'+CSS.escape(focused)+'"]');(target&&!target.disabled?target:summary).focus({preventScroll:true})}else if(active)summary.focus({preventScroll:true});
}
