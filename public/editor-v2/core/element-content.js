/* WEB-011 77.44 — canonical, versioned static content for Editor and public renderer.
   Normalization remains DOM-free; interaction controllers activate only in a renderer. */
import { CAROUSEL_ROTATION_SECONDS, createCarouselRotationController } from './carousel-rotation.js?v=20261222-res013-font-registry-v2';
import { carouselDragIndex, createCarouselDragController } from './carousel-drag.js?v=20261222-res013-font-registry-v2';
export const STRUCTURED_TYPES=Object.freeze(['list','table','tabs','accordion','gallery','carousel']);
export const isStructuredType=type=>STRUCTURED_TYPES.includes(type);
const text=(v,max=2000)=>(v===null||v===undefined||typeof v==='object'?'':String(v)).slice(0,max);
export function safeMediaUrl(value){
 const raw=typeof value==='string'?value.trim():'';
 if(!raw||raw.startsWith('//')||/[\u0000-\u001f\u007f\\]/.test(raw)||!(/^(https?:\/\/|\/(?!\/))/.test(raw)))return '';
 try{const url=new URL(raw,'https://sanci.invalid');return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?raw:''}catch{return ''}
}
/** Public-only media contract. Keep safeMediaUrl for authenticated Editor previews.
 * Inspect the pathname of absolute and relative sources, without reserializing
 * decoded paths (which re-encodes spaces/Unicode and can make valid URLs loop).
 * Private route names are ASCII, so decode percent octets only for the guard;
 * the original, safe URL is returned unchanged. */
export function safePublishedMediaUrl(value){
 const url=safeMediaUrl(value);
 if(!url)return '';
 try{
  let path=new URL(url,'https://sanci.invalid').pathname;
  const isEditorMediaPath=value=>{
   // Match every layer conservatively: if a proxy reparses a decoded URL,
   // the WHATWG parser strips tab/CR/LF and treats ?/# as delimiters.
   const forward=value.replace(/[\t\r\n]/g,'').replace(/\\/g,'/').replace(/\/+/g,'/').split(/[?#]/,1)[0];
   if(/^\/api\/admin(?:\/|$)/i.test(forward))return true;
   const segments=[];
   for(const part of forward.split('/')){
    if(!part||part==='.')continue;
    if(part==='..')segments.pop();else segments.push(part);
   }
   return /^\/api\/admin(?:\/|$)/i.test('/'+segments.join('/'));
  };
  for(let pass=0;pass<10;pass++){
   if(isEditorMediaPath(path))return '';
   const decoded=path.replace(/%([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
   if(decoded===path)return url;
   path=decoded;
  }
  // Fail closed on unusually nested encodings, irrespective of origin.
  return '';
 }catch{return ''}
}
export function createElementContent(type){
 switch(type){
 case 'list':return {version:1,items:['Első pont','Második pont','Harmadik pont'],ordered:false};
 case 'table':return {version:1,rows:[['Oszlop 1','Oszlop 2'],['Adat 1','Adat 2']]};
 case 'tabs':return {version:1,items:[{label:'Első fül',content:'Első fül tartalma'},{label:'Második fül',content:'Második fül tartalma'}]};
 case 'accordion':return {version:1,items:[{label:'Első kérdés',content:'Első válasz'},{label:'Második kérdés',content:'Második válasz'}]};
 case 'gallery':return {version:1,items:[{src:'',alt:'',caption:''}]};
 case 'carousel':return {version:1,items:[{label:'Első dia',content:'Kiemelt tartalom',src:'',alt:''},{label:'Második dia',content:'További részletek',src:'',alt:''}]};
 default:throw Error('Unsupported structured element');
 }
}
const optionalBoolean=(value,key)=>{if(!Object.hasOwn(value,key))return {};if(typeof value[key]!=='boolean')throw Error('Invalid structured option: '+key);return {[key]:value[key]}};
// Native list markers and counter controls are shared by both versioned
// content profiles. Keep their options independently so switching between
// ordered/unordered lists does not discard the author's chosen appearance.
export const ORDERED_LIST_MARKERS=Object.freeze({decimal:'1, 2, 3', 'lower-alpha':'a, b, c', 'upper-alpha':'A, B, C', 'lower-roman':'i, ii, iii', 'upper-roman':'I, II, III'});
export const UNORDERED_LIST_MARKERS=Object.freeze({disc:'Teli kör',circle:'Üres kör',square:'Négyzet'});
export const DISCLOSURE_INITIAL_MODES=Object.freeze({fallback:'Az első rész kapcsolója szerint',custom:'Részenként kijelölt kezdőállapot'});
/** Native details initial state. Selection lives with each row, so an
 * authorial reorder or duplication cannot create a stale numeric index. */
export function initialDisclosureIndexes(items,{mode='fallback',singleOpen=false,openFirst=false}={}){
 const rows=Array.isArray(items)?items:[];
 if(mode!=='custom')return new Set(openFirst===true&&rows.length?[0]:[]);
 const selected=new Set();
 for(let index=0;index<rows.length;index++){
  if(rows[index]?.openInitially!==true)continue;
  selected.add(index);if(singleOpen===true)break;
 }
 return selected;
}

export function normalizeListStart(value){
 // Empty means use native numbering (start at one, or at length if reversed).
 if(value==='')return '';
 if((typeof value!=='string'&&typeof value!=='number')||!(/^[1-9][0-9]{0,3}$/).test(String(value)))throw Error('A kezdősorszám legyen üres vagy 1–9999 közötti egész szám.');
 return String(value);
}
const listMarkerOption=(value,key,options)=>{
 if(!Object.hasOwn(value,key))return {};
 if(typeof value[key]!=='string'||!Object.hasOwn(options,value[key]))throw Error('Invalid list marker: '+key);
 return {[key]:value[key]};
};
/** All attribute values are constants or validated decimal strings. The
 * original default markup remains unchanged for existing documents. */
export function listPresentation(props={}){
 const ordered=props.ordered===true,tag=ordered?'ol':'ul';
 const nativeTypes={decimal:'1','lower-alpha':'a','upper-alpha':'A','lower-roman':'i','upper-roman':'I'};
 const marker=ordered?props.orderedMarker:props.unorderedMarker;
 let attributes='';
 if(ordered){
  if(typeof marker==='string'&&Object.hasOwn(nativeTypes,marker)&&marker!=='decimal')attributes+=` type="${nativeTypes[marker]}"`;
  try{const start=normalizeListStart(props.listStart??'');if(start)attributes+=` start="${start}"`;}catch{/* old malformed data retains the native default */}
  if(props.listReversed===true)attributes+=' reversed';
 }else if(typeof marker==='string'&&Object.hasOwn(UNORDERED_LIST_MARKERS,marker)&&marker!=='disc')attributes+=` style="list-style-type:${marker}"`;
 return {tag,attributes};
}

// First explicitly marked tab wins; deletion and reorder keep a usable default.
export function initialTabIndex(items){
 const index=Array.isArray(items)?items.findIndex(item=>item?.openInitially===true):-1;
 return index<0?0:index;
}
export function normalizeElementContent(type,value){
 if(!isStructuredType(type))throw Error('Unsupported structured element');
 if(!value||typeof value!=='object'||value.version!==1||!Array.isArray(value.items??value.rows))throw Error('Invalid structured content');
 if(type==='table'){
  if(!value.rows.length||value.rows.length>40)throw Error('Table must have 1–40 rows');
  const width=value.rows[0]?.length;
  if(!Number.isInteger(width)||width<1||width>12)throw Error('Table must have 1–12 columns');
  return {version:1,rows:value.rows.map(row=>{if(!Array.isArray(row)||row.length!==width)throw Error('Table width mismatch');return row.map(cell=>text(cell,500))}),...optionalBoolean(value,'rowHeader'),...optionalBoolean(value,'sortable'),...(Object.hasOwn(value,'caption')?{caption:text(value.caption,500)}:{})};
 }
 if(!value.items.length||value.items.length>40)throw Error('Element must have 1–40 items');
 if(type==='list'){
  return {version:1,ordered:Boolean(value.ordered),items:value.items.map(item=>text(item,800)),...listMarkerOption(value,'orderedMarker',ORDERED_LIST_MARKERS),...listMarkerOption(value,'unorderedMarker',UNORDERED_LIST_MARKERS),...optionalBoolean(value,'listReversed'),...(Object.hasOwn(value,'listStart')?{listStart:normalizeListStart(value.listStart)}:{})};
 }
 if(type==='gallery'){
  return {version:1,items:value.items.map(item=>({src:text(item?.src,2048).trim(),alt:text(item?.alt,250),caption:text(item?.caption,500)}))};
 }
 if(type==='carousel'){
  if(Object.hasOwn(value,'rotationSeconds')&&!CAROUSEL_ROTATION_SECONDS.includes(value.rotationSeconds))throw Error('Invalid carousel rotation interval');
  return {version:1,items:value.items.map(item=>({label:text(item?.label,120),content:text(item?.content,3000),src:text(item?.src,2048).trim(),alt:text(item?.alt,250)})),...optionalBoolean(value,'slidePicker'),...optionalBoolean(value,'wrapNavigation'),...optionalBoolean(value,'autoRotate'),...(Object.hasOwn(value,'rotationSeconds')?{rotationSeconds:value.rotationSeconds}:{})};
 }
 const result={version:1,items:value.items.map(item=>({label:text(item?.label,120),content:text(item?.content,3000),...(['accordion','tabs'].includes(type)&&item&&typeof item==='object'?optionalBoolean(item,'openInitially'):{})}))};
 if(type==='accordion'&&Object.hasOwn(value,'initialDisclosureMode')){if(typeof value.initialDisclosureMode!=='string'||!Object.hasOwn(DISCLOSURE_INITIAL_MODES,value.initialDisclosureMode))throw Error('Invalid disclosure initial mode');result.initialDisclosureMode=value.initialDisclosureMode;}
 if(type==='tabs'&&Object.hasOwn(value,'tabActivation')){if(!['automatic','manual'].includes(value.tabActivation))throw Error('Invalid tab activation');result.tabActivation=value.tabActivation;}
 if(type==='tabs'&&Object.hasOwn(value,'tabOrientation')){if(!['horizontal','vertical'].includes(value.tabOrientation))throw Error('Invalid tab orientation');result.tabOrientation=value.tabOrientation;}
 return result;
}
/** Return repeater indexes whose persisted row cannot be represented without
 * coercing an object/array into empty strings. Keep this separate from the
 * tolerant renderer normalizer so legacy content remains safely renderable,
 * while the Inspector can require an explicit destructive repair first. */
export function malformedElementContentRowIndexes(type,value){
 if(!isStructuredType(type))return [];
 if(type==='table'){
  if(!Array.isArray(value?.rows))return [];
  return value.rows.flatMap((row,index)=>!Array.isArray(row)||row.some(cell=>cell!==null&&cell!==undefined&&typeof cell==='object')?[index]:[]);
 }
 if(!Array.isArray(value?.items))return [];
 const objectRowTypes=new Set(['tabs','accordion','gallery','carousel']);
 return value.items.flatMap((item,index)=>{
  if(type==='list')return item===null||typeof item==='object'?[index]:[];
  if(!objectRowTypes.has(type))return [];
  if(!item||typeof item!=='object'||Array.isArray(item))return [index];
  const fields=type==='tabs'||type==='accordion'?['label','content']:
   type==='gallery'?['src','alt','caption']:['label','content','src','alt'];
  return fields.some(key=>item[key]!==undefined&&item[key]!==null&&typeof item[key]==='object')?[index]:[];
 });
}
export function validateElementContent(type,value){
 let model;try{model=normalizeElementContent(type,value)}catch{return 'INVALID_STRUCTURED_CONTENT'}
 if(type==='gallery'){
  for(const item of model.items){
   if(!safePublishedMediaUrl(item.src))return 'INVALID_GALLERY_IMAGE';
   if(!item.alt.trim())return 'GALLERY_ALT_REQUIRED';
  }
 }
 if(type==='carousel'){
  for(const item of model.items){
   if(!item.label.trim()||!item.content.trim())return 'INCOMPLETE_CAROUSEL_SLIDE';
   if(item.src&&!safePublishedMediaUrl(item.src))return 'INVALID_CAROUSEL_IMAGE';
   if(item.src&&!item.alt.trim())return 'CAROUSEL_ALT_REQUIRED';
  }
 }
 if(type==='tabs'||type==='accordion'){
  if(model.items.some(item=>!item.label.trim()||!item.content.trim()))return 'INCOMPLETE_INTERACTIVE_CONTENT';
 }
 if(type==='table'&&model.rows.some(row=>row.every(cell=>!cell.trim())))return 'EMPTY_TABLE_ROW';
 return null;
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeContentDomId=v=>{
 const id=typeof v==='string'?v:'node';
 // Sanitizing/truncating arbitrary Page Model IDs is not injective: e.g. "a/b"
 // and "a?b" both become "a-b". Keep safe IDs readable and encode unsafe IDs
 // into a bounded, namespaced value whose suffix depends on the complete input.
 // Reserve room for the emitted "tab-" namespace plus the "-t39"/"-p39"
 // suffix used by the maximum supported 40-item tabs collection.
 if(/^[a-zA-Z0-9_-]{1,87}$/.test(id))return `safe-${id}`;
 let left=0x811c9dc5,right=0x9e3779b9;
 for(const char of id){
  const point=char.codePointAt(0);
  left=Math.imul(left^point,0x01000193);
  right=Math.imul(right^(point+(left>>>0)),0x85ebca6b);
 }
 const prefix=Array.from(id).slice(0,8).map(char=>char.codePointAt(0).toString(16)).join('-')||'empty';
 const suffix=`${(left>>>0).toString(36)}-${(right>>>0).toString(36)}`;
 return `encoded-${prefix}-${suffix}`;
};
/** Shared semantic table markup for both existing content profiles.
 * Sorting is opt-in, transient and uses native buttons; it never mutates the Page Model. */
export function renderTableRows(rows,{header=false,rowHeader=false,sortable=false,buttonClass='visual-table-sort'}={}){
 const body=Array.isArray(rows)?rows:[];
 const safeClass=buttonClass==='creator-table-sort'?'creator-table-sort':'visual-table-sort';
 // Malformed imported cells may be objects: do not stringify or invoke custom conversion.
 const cellText=value=>typeof value==='string'?value:typeof value==='number'&&Number.isFinite(value)?String(value):'';
 const headRow=header&&body.length?body[0]:null;
 const head=headRow?`<thead><tr>${(Array.isArray(headRow)?headRow:[]).map((cell,index)=>`<th scope="col">${sortable?`<button type="button" class="${safeClass}" data-content-sort-column="${index}" aria-label="Rendezés: ${esc(cellText(cell).slice(0,2000).trim()||'Oszlop '+(index+1))}">${esc(cellText(cell))} <span aria-hidden="true" data-content-sort-icon>↕</span></button>`:esc(cellText(cell))}</th>`).join('')}</tr></thead>`:'';
 return head+`<tbody>${(headRow?body.slice(1):body).map(row=>`<tr>${(Array.isArray(row)?row:[]).map((cell,index)=>rowHeader&&index===0?`<th scope="row">${esc(cellText(cell))}</th>`:`<td>${esc(cellText(cell))}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
const tableInteractionRoots=new WeakSet();
const tableSortState=new WeakMap();
export function activateTableSorting(root){
 if(tableInteractionRoots.has(root))return;
 tableInteractionRoots.add(root);
 root.addEventListener('click',event=>{
  const button=event.target?.closest?.('button[data-content-sort-column]');
  if(!button||!root.contains(button))return;
  const th=button.closest('th'),table=th?.closest('table'),body=table?.tBodies?.[0];
  const column=Number(button.dataset.contentSortColumn);
  if(!body||!table.tHead?.contains(th)||!Number.isInteger(column)||column<0||column>=th.parentElement.cells.length)return;
  const state=tableSortState.get(body)||{original:[...body.rows],column:-1,direction:''};
  if(state.column!==column)state.direction='ascending';
  else state.direction=state.direction==='ascending'?'descending':state.direction==='descending'?'':'ascending';
  state.column=column;tableSortState.set(body,state);
  const collator=new Intl.Collator('hu',{numeric:true,sensitivity:'base'});
  const liveRows=new Set(body.rows);
  // Preserve the authorial order for equal values and allow the third press to restore it.
  const ordered=state.original.filter(row=>liveRows.has(row));
  for(const row of liveRows)if(!ordered.includes(row))ordered.push(row);
  const sorted=state.direction?ordered.map((row,index)=>({row,index,value:row.cells[column]?.textContent?.trim()||''})).sort((a,b)=>{
   const delta=collator.compare(a.value,b.value)*(state.direction==='descending'?-1:1);
   return delta||a.index-b.index;
  }).map(item=>item.row):ordered;
  body.append(...sorted);
  for(const control of table.tHead.querySelectorAll('[data-content-sort-column]')){
   const active=control===button&&state.direction;const heading=control.closest('th');
   if(active)heading.setAttribute('aria-sort',state.direction);else heading.removeAttribute('aria-sort');
   const icon=control.querySelector('[data-content-sort-icon]');if(icon)icon.textContent=active?(state.direction==='ascending'?'↑':'↓'):'↕';
  }
 });
}
/** Native button activation handles Enter/Space; arrows implement the ARIA
 * tablist roving-focus pattern, without taking page keys in a one-tab group. */
export function handleTabNavigation(event,tab,select){
 const list=tab?.closest?.('[role="tablist"]');
 if(!list||event.altKey||event.ctrlKey||event.metaKey)return false;
 const vertical=list.getAttribute('aria-orientation')==='vertical';
 // Horizontal tabs follow the actual rendered writing direction, including inherited RTL.
 const rtl=!vertical&&(list.ownerDocument?.defaultView?.getComputedStyle(list)?.direction==='rtl');
 const forward=vertical?'ArrowDown':rtl?'ArrowLeft':'ArrowRight',backward=vertical?'ArrowUp':rtl?'ArrowRight':'ArrowLeft';
 if(![forward,backward,'Home','End'].includes(event.key))return false;
 const tabs=[...list.querySelectorAll('[role="tab"]')].filter(item=>item.closest('[role="tablist"]')===list&&!item.disabled);
 if(tabs.length<2)return false;
 const index=tabs.indexOf(tab);if(index<0)return false;
 const next=tabs[event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key===forward?1:-1)+tabs.length)%tabs.length];
 event.preventDefault();event.stopPropagation();
 if(list.dataset.tabActivation==='manual')tabs.forEach(item=>{item.tabIndex=item===next?0:-1});else select(next);
 next.focus();return true;
}
export function resetManualTabFocus(event){
 const list=event.target?.closest?.('[role="tablist"]');
 // Never let an inner tablist's focusout reset an enclosing manual tablist.
 if(!list||list.dataset.tabActivation!=='manual'||(event.relatedTarget?.nodeType&&list.contains(event.relatedTarget)))return;
 for(const tab of list.querySelectorAll('[role="tab"]')){
  if(tab.closest('[role="tablist"]')===list)tab.tabIndex=tab.getAttribute('aria-selected')==='true'?0:-1;
 }
}
export function renderElementContent(type,value,nodeId,{ariaLabel:rawAriaLabel,singleOpen:rawSingleOpen,openFirst:rawOpenFirst,preview=false,reducedMotion=false}={}){
 let m;try{m=normalizeElementContent(type,value)}catch{return '<div class="visual-structured-error">A tartalom hiányos</div>'}
 const regionLabel=text(rawAriaLabel,160).trim();
 if(type==='list'){
  const {tag,attributes}=listPresentation(m);return `<${tag} class="visual-structured-list"${attributes}>${m.items.map(i=>`<li>${esc(i)}</li>`).join('')}</${tag}>`;
 }
 if(type==='table'){
  const name=regionLabel||m.caption?.trim()||'Táblázat';
  return `<div class="visual-structured-table-scroll" tabindex="0" role="region" aria-label="${esc(name)}"><table class="visual-structured-table" aria-label="${esc(name)}">${m.caption?`<caption>${esc(m.caption)}</caption>`:''}${renderTableRows(m.rows,{header:true,rowHeader:m.rowHeader===true,sortable:m.sortable===true})}</table></div>`;
 }
 if(type==='carousel'){
  const carouselId=`carousel-${safeContentDomId(nodeId)}`,wrap=m.wrapNavigation!==false,count=m.items.length;
  const selector=m.slidePicker===true&&count>1?`<select data-structured-carousel-index aria-controls="${carouselId}" aria-label="Dia kiválasztása">${m.items.map((item,i)=>`<option value="${i}">${esc(`${i+1}. ${item.label}`)}</option>`).join('')}</select>`:'';
  const autoRotate=m.autoRotate===true&&count>1;
  const rotation=autoRotate?`<button type="button" class="creator-carousel-rotation" data-carousel-rotation aria-controls="${carouselId}" hidden>Automatikus lapozás indítása</button>`:'';
  return `<section class="visual-structured-carousel" id="${carouselId}" data-structured-carousel${autoRotate?` data-carousel-rotate="${m.rotationSeconds??'8'}"${preview||reducedMotion?' data-carousel-rotate-manual="1"':''}`:''}${wrap?'':' data-carousel-no-wrap'}${count>1?' tabindex="0"':''} role="region" aria-roledescription="carousel" aria-label="${esc(regionLabel||'Képkörhinta')}">${rotation}<div class="visual-carousel-track">${m.items.map((item,i)=>{const src=safePublishedMediaUrl(item.src);return `<article class="visual-carousel-slide" role="group" aria-roledescription="dia" aria-label="${i+1}. / ${count}. dia"${i===0?'':' hidden'}>${src?`<img src="${esc(src)}" alt="${esc(item.alt)}" loading="lazy">`:''}<h3>${esc(item.label)}</h3><p>${esc(item.content)}</p></article>`}).join('')}</div><div class="visual-carousel-controls"><button type="button" class="visual-carousel-prev" aria-controls="${carouselId}" aria-label="Előző dia"${count===1?' disabled':wrap?'':' aria-disabled="true"'}>‹</button><span class="visual-carousel-count" aria-live="polite">1 / ${count}</span><button type="button" class="visual-carousel-next" aria-controls="${carouselId}" aria-label="Következő dia"${count===1?' disabled':''}>›</button>${selector}</div></section>`;
 }
 if(type==='accordion'){
  const singleOpen=rawSingleOpen===true;
  const openFirst=rawOpenFirst===undefined||rawOpenFirst===true;
  const name=singleOpen?` name="structured-accordion-${safeContentDomId(nodeId)}"`:'';
  const initiallyOpen=initialDisclosureIndexes(m.items,{mode:m.initialDisclosureMode,singleOpen,openFirst});
  return `<div class="visual-structured-accordion" role="group" aria-label="${esc(regionLabel||'Részletek')}">${m.items.map((item,i)=>`<details${name}${initiallyOpen.has(i)?' open':''}><summary>${esc(item.label)}</summary><div class="visual-structured-panel">${esc(item.content)}</div></details>`).join('')}</div>`;
 }
 if(type==='tabs'){
  const prefix='tab-'+safeContentDomId(nodeId);
  const initial=initialTabIndex(m.items);
  return `<div class="visual-structured-tabs" data-structured-tabs><div role="tablist" aria-label="${esc(regionLabel||'Tartalomfülek')}"${m.tabActivation==='manual'?' data-tab-activation="manual"':''}${m.tabOrientation==='vertical'?' aria-orientation="vertical" style="display:flex;flex-direction:column;align-items:stretch"':''}>${m.items.map((item,i)=>`<button type="button" role="tab" id="${prefix}-t${i}" aria-controls="${prefix}-p${i}" aria-selected="${i===initial}" tabindex="${i===initial?0:-1}">${esc(item.label)}</button>`).join('')}</div>${m.items.map((item,i)=>`<div role="tabpanel" id="${prefix}-p${i}" aria-labelledby="${prefix}-t${i}" tabindex="0"${i===initial?'':' hidden'} class="visual-structured-panel">${esc(item.content)}</div>`).join('')}</div>`;
 }
 return `<div class="visual-structured-gallery" data-structured-gallery role="region" aria-label="${esc(regionLabel||'Képgaléria')}">${m.items.map((item,i)=>{const url=safePublishedMediaUrl(item.src);return url?`<button type="button" class="visual-gallery-thumb" data-gallery-index="${i}" aria-label="Kép megnyitása: ${esc(item.alt)}"><img src="${esc(url)}" alt="${esc(item.alt)}" loading="lazy">${item.caption?`<span>${esc(item.caption)}</span>`:''}</button>`:`<div class="visual-gallery-empty">Kép URL megadása szükséges</div>`}).join('')}<dialog class="visual-gallery-dialog" aria-label="Galéria nagyított képe"><button type="button" class="visual-gallery-close" aria-label="Bezárás">×</button><button type="button" class="visual-gallery-prev" aria-label="Előző kép">‹</button><img alt=""><button type="button" class="visual-gallery-next" aria-label="Következő kép">›</button><p></p></dialog></div>`;
}
const legacyCarouselState=new WeakMap(),legacyCarouselControllers=new WeakMap();
const legacySelector='[data-structured-carousel][data-carousel-rotate]';
const legacyRotationButton=host=>{
 const button=host.firstElementChild;
 return button?.matches('button[data-carousel-rotation]')&&button.getAttribute('aria-controls')===host.id?button:null;
};
const legacyCarouselAdapter={
 trackSelector:legacySelector,buttonFor:legacyRotationButton,
 trackForButton:button=>button.parentElement?.matches(legacySelector)&&legacyRotationButton(button.parentElement)===button?button.parentElement:null,
 trackForInteraction:target=>target?.closest?.('button[data-carousel-rotation]')?null:target?.closest?.(legacySelector),
 statusFor:host=>host.querySelector('.visual-carousel-count'),
 entered:host=>host.matches(':hover,:focus-within'),
 wraps:host=>!host.hasAttribute('data-carousel-no-wrap')
};
export function activateStructuredContent(root){
 activateTableSorting(root);
 for(const host of root.querySelectorAll('[data-structured-tabs]')){
  if(host.dataset.activated)continue;host.dataset.activated='1';
  const tabs=[...host.querySelectorAll('[role="tab"]')].filter(tab=>tab.closest('[data-structured-tabs]')===host);
  const panels=[...host.querySelectorAll('[role="tabpanel"]')].filter(panel=>panel.closest('[data-structured-tabs]')===host);
  const select=tab=>{
   if(!tabs.includes(tab))return;
   for(const item of tabs){
    const selected=item===tab;
    item.setAttribute('aria-selected',String(selected));item.tabIndex=selected?0:-1;
    const panel=panels.find(candidate=>candidate.id===item.getAttribute('aria-controls'));
    if(panel)panel.hidden=!selected;
   }
  };
  tabs.forEach(tab=>{
   tab.addEventListener('click',()=>select(tab));
   tab.addEventListener('keydown',event=>handleTabNavigation(event,tab,select));
  });
  host.addEventListener('focusout',resetManualTabFocus);
 }
 for(const host of root.querySelectorAll('[data-structured-carousel]')){
  if(host.dataset.activated)continue;host.dataset.activated='1';
  const slides=[...host.querySelectorAll('.visual-carousel-slide')],prev=host.querySelector('.visual-carousel-prev'),next=host.querySelector('.visual-carousel-next'),counter=host.querySelector('.visual-carousel-count'),picker=host.querySelector('[data-structured-carousel-index]');
  if(slides.length<=1)continue;
  const wrap=!host.hasAttribute('data-carousel-no-wrap');
  let selected=0;
  const show=(index,{automatic=false}={})=>{
   if(!automatic)legacyCarouselControllers.get(root)?.rotation.stop(host);
   selected=wrap?(index+slides.length)%slides.length:Math.max(0,Math.min(slides.length-1,index));
   slides.forEach((el,i)=>el.hidden=i!==selected);counter.textContent=`${selected+1} / ${slides.length}`;
   if(picker)picker.value=String(selected);
   if(!wrap){prev.setAttribute('aria-disabled',String(selected===0));next.setAttribute('aria-disabled',String(selected===slides.length-1))}
  };
  legacyCarouselState.set(host,{slides,position:()=>selected,show});
  prev.addEventListener('click',()=>show(selected-1));next.addEventListener('click',()=>show(selected+1));
  picker?.addEventListener('change',()=>{const index=Number(picker.value);if(Number.isInteger(index)&&index>=0&&index<slides.length)show(index)});
  host.addEventListener('keydown',e=>{
   // Native selects use the same keys for their own options; never steal those.
   if(e.target!==host&&e.target!==prev&&e.target!==next||e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   const rtl=host.ownerDocument.defaultView?.getComputedStyle(host).direction==='rtl';
   e.preventDefault();show(e.key==='Home'?0:e.key==='End'?slides.length-1:selected+(e.key==='ArrowRight'?(rtl?-1:1):(rtl?1:-1)));
  });
 }
 let controllers=legacyCarouselControllers.get(root);
 if(controllers){controllers.drag.refresh();controllers.rotation.refresh()}
 else{
  const editor=Boolean(root.closest?.('.node-content'));
  const rotation=createCarouselRotationController(root,{
   figures:host=>legacyCarouselState.get(host)?.slides??[],
   position:host=>legacyCarouselState.get(host)?.position()??0,
   scrollTo:(host,index,options)=>legacyCarouselState.get(host)?.show(index,options),
   updateStatus:()=>{},editor,adapter:legacyCarouselAdapter
  });
  const drag=createCarouselDragController(root,{
   selector:'[data-structured-carousel]>.visual-carousel-track',editor,
   eligible:track=>(legacyCarouselState.get(track.parentElement)?.slides.length??0)>1,
   canStart:(track,target)=>target===track||target.parentElement===track||target.matches('img')&&target.parentElement?.parentElement===track,
   origin:track=>({startIndex:legacyCarouselState.get(track.parentElement).position()}),
   prepare:(track,state)=>carouselDragIndex(state.startIndex,state.startIndex,state.dx,track.getBoundingClientRect().width,track.ownerDocument.defaultView?.getComputedStyle(track).direction==='rtl'),
   settle:(track,state,cancelled,desired)=>{if(!cancelled)legacyCarouselState.get(track.parentElement)?.show(desired)}
  });
  controllers={rotation,drag};legacyCarouselControllers.set(root,controllers);
 }
  for(const host of root.querySelectorAll('[data-structured-gallery]')){
  if(host.dataset.activated)continue;host.dataset.activated='1';
  const dialog=host.querySelector('dialog'),big=dialog?.querySelector('img'),caption=dialog?.querySelector('p'),close=dialog?.querySelector('.visual-gallery-close');
  if(!dialog||typeof dialog.showModal!=='function')continue;
  const images=[...host.querySelectorAll('.visual-gallery-thumb')];
  const prev=dialog.querySelector('.visual-gallery-prev'),next=dialog.querySelector('.visual-gallery-next');
  if(!images.length){prev.hidden=true;next.hidden=true;continue}
  if(images.length===1){prev.hidden=true;next.hidden=true}
  let selected=0,lastButton=null;
  const show=index=>{
   selected=(index+images.length)%images.length;
   const img=images[selected].querySelector('img');
   big.src=img.src;big.alt=img.alt;caption.textContent=images[selected].querySelector('span')?.textContent||'';
  };
  images.forEach((button,index)=>button.addEventListener('click',()=>{
   lastButton=button;show(index);dialog.showModal();close.focus();
  }));
  if(images.length>1){
   prev.addEventListener('click',()=>show(selected-1));
   next.addEventListener('click',()=>show(selected+1));
   dialog.addEventListener('keydown',e=>{
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
     e.preventDefault();show(e.key==='Home'?0:e.key==='End'?images.length-1:selected+(e.key==='ArrowRight'?1:-1));
    }
   });
  }
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{big.removeAttribute('src');lastButton?.focus()});
 }
}
