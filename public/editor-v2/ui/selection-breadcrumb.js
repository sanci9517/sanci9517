import {getNode} from '../core/schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_NODE_COUNT,MAX_PAGE_CHILD_REFERENCE_COUNT} from '../core/hierarchy-limits.js';

// Derive the path from the existing Page Model and selection, never a second
// hierarchy or persisted editor preference. Malformed or detached paths fail
// closed instead of navigating to an unrelated node.
export function selectionBreadcrumbModel(page,selection){
  const empty={kind:'empty',items:[],count:0};
  const unavailable={kind:'unavailable',items:[],count:0};
  if(!page||!Array.isArray(selection?.ids)||!selection.ids.length)return empty;
  if(selection.ids.length>MAX_PAGE_NODE_COUNT)return unavailable;
  const ids=[...new Set(selection.ids)].filter(id=>getNode(page,id)?.id===id);
  if(!ids.length)return empty;
  const primaryId=ids.includes(selection.primaryId)?selection.primaryId:ids.at(-1);
  const path=[],seen=new Set();let id=primaryId,childReferences=0;
  for(let depth=0;depth<=MAX_PAGE_HIERARCHY_DEPTH;depth++){
    const node=getNode(page,id);
    if(!node||node.id!==id||seen.has(id))return {...unavailable,count:ids.length};
    seen.add(id);
    const name=typeof node.name==='string'?node.name.trim():'';
    const type=typeof node.type==='string'?node.type.trim():'';
    path.push({id,label:(name||type||'Elem').slice(0,240)});
    if(id===page.rootId){
      if(node.parentId!==null&&node.parentId!==undefined)return {...unavailable,count:ids.length};
      return {kind:'selection',items:path.reverse(),count:ids.length};
    }
    const parent=getNode(page,node.parentId);
    if(!parent||parent.id!==node.parentId||!Array.isArray(parent.children)||
       parent.children.length>MAX_PAGE_CHILD_REFERENCE_COUNT-childReferences||!parent.children.includes(id))return {...unavailable,count:ids.length};
    childReferences+=parent.children.length;
    id=parent.id;
  }
  return {...unavailable,count:ids.length};
}

const renderedByHost=new WeakMap();

/** Render the named editor navigation landmark with native keyboard buttons. */
export function renderSelectionBreadcrumb(host,page,selection,{onSelect}={}){
  if(!host)return;
  const model=selectionBreadcrumbModel(page,selection),doc=host.ownerDocument;
  const signature=JSON.stringify([page?.id,model]);
  const previous=renderedByHost.get(host);
  if(previous?.signature===signature){previous.onSelect=onSelect;return}
  const session={signature,onSelect};renderedByHost.set(host,session);
  const focused=host.contains(doc.activeElement)?doc.activeElement:null;
  const previousId=focused?.dataset?.breadcrumbNodeId;
  const targets=new Map();let current=null;
  host.setAttribute('aria-label','Kijelölési útvonal');
  host.replaceChildren();
  if(model.kind==='selection'){
    const list=doc.createElement('ol');list.className='selection-breadcrumb-list';
    for(const [index,item] of model.items.entries()){
      const li=doc.createElement('li');li.className='selection-breadcrumb-item';
      if(index>0){const separator=doc.createElement('span');separator.className='selection-breadcrumb-separator';separator.textContent='›';separator.setAttribute('aria-hidden','true');li.append(separator)}
      const last=index===model.items.length-1;
      const control=doc.createElement(last?'span':'button');
      control.className='selection-breadcrumb-label';control.dataset.breadcrumbNodeId=item.id;
      control.textContent=item.label;control.title=item.label;
      if(last){control.setAttribute('aria-current','location');control.tabIndex=-1;current=control}
      else{
        control.type='button';control.setAttribute('aria-label',`${item.label} kijelölése`);
        control.onclick=()=>session.onSelect?.(item.id);
      }
      targets.set(item.id,control);li.append(control);list.append(li);
    }
    host.append(list);
  }
  if(model.kind!=='selection'||model.count>1){
    const status=doc.createElement('span');status.className='selection-breadcrumb-status';status.setAttribute('role','status');
    status.textContent=model.kind==='empty'?'Nincs kijelölt elem':model.kind==='unavailable'?'A kijelölési útvonal nem érhető el.':`${model.count} elem kijelölve · Elsődleges útvonal`;
    status.tabIndex=-1;host.append(status);if(!current)current=status;
  }
  // Replacing a focused ancestor button makes the selected location current.
  // Restore focus to that crumb, or the new current item, without stealing it
  // from an Inspector, Canvas, or Layers action which initiated this render.
  if(focused){const next=targets.get(previousId)||current;if(next){next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})}}
  else host.scrollLeft=host.scrollWidth;
}
