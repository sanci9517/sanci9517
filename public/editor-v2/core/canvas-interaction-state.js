// Editor-only transient DOM state; never write this to the canonical Page Model.
// Preserve interaction previews across Inspector-triggered canvas re-renders,
// while letting changed authored defaults (singleOpen/openFirst/custom rows) take precedence.
const interactiveHost=node=>node.querySelector(':scope > .creator-content-host');
// Repeater items have no persistent item ID in the v1 Page Model. Match a
// unique visible title/body instead of a stale position when reordered. If
// an item was edited or duplicated, prefer the unambiguous surviving field;
// otherwise retain the legacy positional fallback.
const identity=(title,body)=>({title:title?.textContent||'',body:body?.textContent||''});
const uniqueIndex=(previous,items)=>{
  if(!previous)return -1;
  for(const same of [
    item=>item.title===previous.title&&item.body===previous.body,
    item=>Boolean(previous.title)&&item.title===previous.title,
    item=>Boolean(previous.body)&&item.body===previous.body
  ]){
    const hits=items.map((item,index)=>same(item)?index:-1).filter(index=>index>=0);
    if(hits.length===1)return hits[0];
  }
  return -1;
};
const tabItems=host=>[...host.querySelectorAll('.creator-tabs [role="tab"]')].map(tab=>
  identity(tab,host.querySelector('[role="tabpanel"][id="'+tab.getAttribute('aria-controls')+'"]')));
const detailsItems=host=>[...host.querySelectorAll('.creator-accordion > details')].map(el=>
  identity(el.querySelector('summary'),el.querySelector(':scope > div')));
const detailsDefaults=host=>host.querySelector('.creator-accordion')?.getAttribute('data-disclosure-defaults')??null;
// The bitset represents authored initial state, never the transient open
// property. Reordering two flagged rows in single-open mode may produce the
// same bitset at the same positions, yet select a different authored row.
function unchangedDetailsDefaults(entry,host,currentItems){
  const defaults=detailsDefaults(host);
  if(entry.detailsDefaults!==defaults)return false;
  if(defaults===null)return true;
  for(let index=0;index<defaults.length;index++){
    if(defaults[index]!=='1')continue;
    const matched=uniqueIndex(entry.detailsItems?.[index],currentItems);
    if(matched>=0&&defaults[matched]!=='1')return false;
  }
  return true;
}

const carouselTrack=host=>host.querySelector('.creator-carousel');
const carouselItems=track=>[...track?.querySelectorAll(':scope > figure')||[]].map(figure=>identity(figure.querySelector('figcaption'),{textContent:figure.querySelector('img')?.getAttribute('alt')||figure.querySelector('[data-lightbox-alt]')?.dataset.lightboxAlt||''}));
function carouselIndex(track){
  const rect=track?.getBoundingClientRect();if(!rect)return -1;
  const rtl=getComputedStyle(track).direction==='rtl',edge=value=>rtl?value.right:value.left;
  let nearest=-1,distance=Infinity;[...track.querySelectorAll(':scope > figure')].forEach((figure,index)=>{const d=Math.abs(edge(figure.getBoundingClientRect())-edge(rect));if(d<distance){nearest=index;distance=d}});return nearest;
}
function restoreCarousel(track,index){
  const slides=[...track.querySelectorAll(':scope > figure')];if(!slides.length)return;
  const target=slides[Math.max(0,Math.min(slides.length-1,index))],rect=track.getBoundingClientRect(),slide=target.getBoundingClientRect(),rtl=getComputedStyle(track).direction==='rtl',scale=rect.width/track.offsetWidth||1;
  track.scrollTo({left:track.scrollLeft+(rtl?slide.right-rect.right:slide.left-rect.left)/scale,behavior:'instant'});
  const active=Math.max(0,carouselIndex(track)),controls=track.nextElementSibling,picker=controls?.querySelector('[data-carousel-index]'),status=controls?.querySelector('[data-carousel-status]');
  if(picker)picker.value=String(active);if(status)status.textContent=`${active+1} / ${slides.length}`;
  // A fresh canvas rebuild can restore the same physical scroll position
  // without dispatching a scroll event. Reapply the visible pill selection
  // and bounded step state here instead of depending on browser timing.
  const pills=track.previousElementSibling;
  if(pills?.matches('.creator-carousel-pills[data-carousel-pills]')){
    for(const button of pills.querySelectorAll(':scope > button[data-carousel-pill-index]')){
      if(button.getAttribute('aria-controls')===track.id)button.setAttribute('aria-current',String(Number(button.dataset.carouselPillIndex)===active));
    }
  }
  if(slides.length>1&&track.dataset.carouselWrap!=='1'){
    controls?.querySelector('[data-carousel-step="-1"]')?.setAttribute('aria-disabled',String(active===0));
    controls?.querySelector('[data-carousel-step="1"]')?.setAttribute('aria-disabled',String(active===slides.length-1));
  }
}
const findFocus=(host,active)=>{
  if(!active||!host.contains(active))return null;
  for(const [type,selector] of [
    ['tab','.creator-tabs [role="tab"]'],
    ['summary','.creator-accordion summary'],
    ['carousel','.creator-carousel[role="region"]'],
    ['image','.creator-image-zoom'],['carouselPicker','[data-carousel-index]'],['carouselPill','.creator-carousel-pills [data-carousel-pill-index]']
  ]){
    const elements=[...host.querySelectorAll(selector)];
    const index=elements.indexOf(active);
    if(index>=0)return {type,index};
  }
  return null;
};
export function captureCanvasInteractionState(root){
  if(!root)return null;
  const active=document.activeElement,entries=[];
  for(const node of root.querySelectorAll('.node[data-node-id]')){
    const host=interactiveHost(node);
    if(!host)continue;
    const type=node.dataset.contentType;
    if(!['tabs','accordion','dropdown','carousel'].includes(type))continue;
    const entry={id:node.dataset.nodeId,type,focus:findFocus(host,active)};
    if(type==='tabs'){
      entry.activeTab=[...host.querySelectorAll('.creator-tabs [role="tab"]')].findIndex(tab=>tab.getAttribute('aria-selected')==='true');
      entry.tabItems=tabItems(host);
      entry.activeIdentity=entry.tabItems[entry.activeTab]||null;
    }else if(type==='accordion'||type==='dropdown'){
      entry.detailsDefaults=detailsDefaults(host);
      entry.detailsConfig=entry.detailsDefaults===null?(node.dataset.detailsBehavior||''):(node.dataset.detailsBehavior||'').split(':',1)[0];
      entry.detailsOpen=[...host.querySelectorAll('.creator-accordion > details')].map(el=>el.open);
      entry.detailsItems=detailsItems(host);
    }else if(type==='carousel'){
      const track=carouselTrack(host);entry.carouselIndex=carouselIndex(track);entry.carouselItems=carouselItems(track);entry.carouselIdentity=entry.carouselItems[entry.carouselIndex]||null;
    }
    entries.push(entry);
  }
  return entries;
}
export function restoreCanvasInteractionState(root,entries){
  if(!root||!Array.isArray(entries))return;
  const nodes=new Map([...root.querySelectorAll('.node[data-node-id]')].map(node=>[node.dataset.nodeId,node]));
  let focusTarget=null;
  for(const entry of entries){
    const node=nodes.get(entry.id);
    if(!node||node.dataset.contentType!==entry.type)continue;
    const host=interactiveHost(node);
    if(!host)continue;
    if(entry.type==='tabs'){
      const tabs=[...host.querySelectorAll('.creator-tabs [role="tab"]')];
      if(tabs.length&&Number.isInteger(entry.activeTab)&&entry.activeTab>=0){
        const matched=uniqueIndex(entry.activeIdentity,tabItems(host));
        const index=matched>=0?matched:Math.min(entry.activeTab,tabs.length-1);
        for(const [i,tab] of tabs.entries()){
          const selected=i===index;
          tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
          const panel=host.querySelector('[role="tabpanel"][id="'+tab.getAttribute('aria-controls')+'"]');
          if(panel)panel.hidden=!selected;
        }
      }
    }else if(entry.type==='accordion'||entry.type==='dropdown'){
      const details=[...host.querySelectorAll('.creator-accordion > details')];
      const currentItems=detailsItems(host),config=detailsDefaults(host)===null?(node.dataset.detailsBehavior||''):(node.dataset.detailsBehavior||'').split(':',1)[0];
      if(entry.detailsConfig===config&&Array.isArray(entry.detailsOpen)&&unchangedDetailsDefaults(entry,host,currentItems)){
        const open=details.map(()=>false);
        for(const [index,wasOpen] of entry.detailsOpen.entries()){
          if(!wasOpen)continue;
          const matched=uniqueIndex(entry.detailsItems?.[index],currentItems);
          const target=matched>=0?matched:entry.detailsOpen.length===details.length?index:-1;
          if(target>=0&&target<open.length)open[target]=true;
        }
        // Programmatic exclusivity is reapplied atomically: details with the
        // same native name cannot accidentally leave two open on a re-render.
        details.forEach(el=>{el.open=false});
        if(details.some(el=>el.hasAttribute('name'))){
          const selected=open.findIndex(Boolean);
          if(selected>=0)details[selected].open=true;
        }else details.forEach((el,i)=>{el.open=open[i]});
      }
    }else if(entry.type==='carousel'){
      const track=carouselTrack(host);
      if(track&&Number.isInteger(entry.carouselIndex)&&entry.carouselIndex>=0){const matched=uniqueIndex(entry.carouselIdentity,carouselItems(track));restoreCarousel(track,matched>=0?matched:entry.carouselIndex);}
    }
    if(entry.focus){
      const selectors={tab:'.creator-tabs [role="tab"]',summary:'.creator-accordion summary',carousel:'.creator-carousel[role="region"]',image:'.creator-image-zoom',carouselPicker:'[data-carousel-index]',carouselPill:'.creator-carousel-pills [data-carousel-pill-index]'};
      const targets=[...host.querySelectorAll(selectors[entry.focus.type]||'[data-unmatched]')];
      let focusIndex=entry.focus.index;
      if(entry.focus.type==='tab'&&entry.tabItems){
        const matched=uniqueIndex(entry.tabItems[focusIndex],tabItems(host));
        if(matched>=0)focusIndex=matched;
      }
      if(entry.focus.type==='summary'&&entry.detailsItems){
        const matched=uniqueIndex(entry.detailsItems[focusIndex],detailsItems(host));
        if(matched>=0)focusIndex=matched;
      }
      if(entry.focus.type==='carouselPill'&&entry.carouselItems){
        const matched=uniqueIndex(entry.carouselItems[focusIndex],carouselItems(carouselTrack(host)));
        if(matched>=0)focusIndex=matched;
      }
      const nextFocus=targets[focusIndex];
      if(entry.focus.type==='tab'&&nextFocus?.closest('[data-tab-activation="manual"]'))for(const tab of nextFocus.closest('[role="tablist"]').querySelectorAll('[role="tab"]'))tab.tabIndex=tab===nextFocus?0:-1;
      focusTarget=nextFocus||focusTarget;
    }
  }
  // Focus only when the old canvas itself held it. Inspector inputs must
  // never lose focus to a newly created canvas node while the user types.
  if(focusTarget&&document.activeElement===document.body)focusTarget.focus({preventScroll:true});
}
