/* WEB-011 77.44 — canonical, versioned static content for Editor and public renderer.
   This module has no DOM dependencies. Only explicit new/edited nodes opt into v1. */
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
export function normalizeElementContent(type,value){
 if(!isStructuredType(type))throw Error('Unsupported structured element');
 if(!value||typeof value!=='object'||value.version!==1||!Array.isArray(value.items??value.rows))throw Error('Invalid structured content');
 if(type==='table'){
  if(!value.rows.length||value.rows.length>40)throw Error('Table must have 1–40 rows');
  const width=value.rows[0]?.length;
  if(!Number.isInteger(width)||width<1||width>12)throw Error('Table must have 1–12 columns');
  return {version:1,rows:value.rows.map(row=>{if(!Array.isArray(row)||row.length!==width)throw Error('Table width mismatch');return row.map(cell=>text(cell,500))})};
 }
 if(!value.items.length||value.items.length>40)throw Error('Element must have 1–40 items');
 if(type==='list'){
  return {version:1,ordered:Boolean(value.ordered),items:value.items.map(item=>text(item,800))};
 }
 if(type==='gallery'){
  return {version:1,items:value.items.map(item=>({src:text(item?.src,2048).trim(),alt:text(item?.alt,250),caption:text(item?.caption,500)}))};
 }
 if(type==='carousel')return {version:1,items:value.items.map(item=>({label:text(item?.label,120),content:text(item?.content,3000),src:text(item?.src,2048).trim(),alt:text(item?.alt,250)}))};
 return {version:1,items:value.items.map(item=>({label:text(item?.label,120),content:text(item?.content,3000)}))};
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
export function renderElementContent(type,value,nodeId,{ariaLabel:rawAriaLabel,singleOpen:rawSingleOpen,openFirst:rawOpenFirst}={}){
 let m;try{m=normalizeElementContent(type,value)}catch{return '<div class="visual-structured-error">A tartalom hiányos</div>'}
 const regionLabel=text(rawAriaLabel,160).trim();
 if(type==='list'){
  const tag=m.ordered?'ol':'ul';return `<${tag} class="visual-structured-list">${m.items.map(i=>`<li>${esc(i)}</li>`).join('')}</${tag}>`;
 }
 if(type==='table')return `<div class="visual-structured-table-scroll" tabindex="0" role="region" aria-label="${esc(regionLabel||'Táblázat')}"><table class="visual-structured-table" aria-label="${esc(regionLabel||'Táblázat')}"><thead><tr>${m.rows[0].map(v=>`<th scope="col">${esc(v)}</th>`).join('')}</tr></thead><tbody>${m.rows.slice(1).map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 if(type==='carousel'){const carouselId=`carousel-${safeContentDomId(nodeId)}`;return `<section class="visual-structured-carousel" id="${carouselId}" data-structured-carousel role="region" aria-roledescription="carousel" aria-label="${esc(regionLabel||'Képkörhinta')}"><div class="visual-carousel-track">${m.items.map((item,i)=>{const src=safePublishedMediaUrl(item.src);return `<article class="visual-carousel-slide" role="group" aria-roledescription="dia" aria-label="${i+1}. / ${m.items.length}. dia"${i===0?'':' hidden'}>${src?`<img src="${esc(src)}" alt="${esc(item.alt)}" loading="lazy">`:''}<h3>${esc(item.label)}</h3><p>${esc(item.content)}</p></article>`}).join('')}</div><div class="visual-carousel-controls"><button type="button" class="visual-carousel-prev" aria-controls="${carouselId}" aria-label="Előző dia"${m.items.length===1?' disabled':''}>‹</button><span class="visual-carousel-count" aria-live="polite">1 / ${m.items.length}</span><button type="button" class="visual-carousel-next" aria-controls="${carouselId}" aria-label="Következő dia"${m.items.length===1?' disabled':''}>›</button></div></section>`}
 if(type==='accordion'){
  const singleOpen=rawSingleOpen===true;
  const openFirst=rawOpenFirst===undefined||rawOpenFirst===true;
  const name=singleOpen?` name="structured-accordion-${safeContentDomId(nodeId)}"`:'';
  return `<div class="visual-structured-accordion" role="group" aria-label="${esc(regionLabel||'Részletek')}">${m.items.map((item,i)=>`<details${name}${openFirst&&i===0?' open':''}><summary>${esc(item.label)}</summary><div class="visual-structured-panel">${esc(item.content)}</div></details>`).join('')}</div>`;
 }
 if(type==='tabs'){
  const prefix='tab-'+safeContentDomId(nodeId);
  return `<div class="visual-structured-tabs" data-structured-tabs><div role="tablist" aria-label="${esc(regionLabel||'Tartalomfülek')}">${m.items.map((item,i)=>`<button type="button" role="tab" id="${prefix}-t${i}" aria-controls="${prefix}-p${i}" aria-selected="${i===0}" tabindex="${i===0?0:-1}">${esc(item.label)}</button>`).join('')}</div>${m.items.map((item,i)=>`<div role="tabpanel" id="${prefix}-p${i}" aria-labelledby="${prefix}-t${i}" tabindex="0"${i===0?'':' hidden'} class="visual-structured-panel">${esc(item.content)}</div>`).join('')}</div>`;
 }
 return `<div class="visual-structured-gallery" data-structured-gallery role="region" aria-label="${esc(regionLabel||'Képgaléria')}">${m.items.map((item,i)=>{const url=safePublishedMediaUrl(item.src);return url?`<button type="button" class="visual-gallery-thumb" data-gallery-index="${i}" aria-label="Kép megnyitása: ${esc(item.alt)}"><img src="${esc(url)}" alt="${esc(item.alt)}" loading="lazy">${item.caption?`<span>${esc(item.caption)}</span>`:''}</button>`:`<div class="visual-gallery-empty">Kép URL megadása szükséges</div>`}).join('')}<dialog class="visual-gallery-dialog" aria-label="Galéria nagyított képe"><button type="button" class="visual-gallery-close" aria-label="Bezárás">×</button><button type="button" class="visual-gallery-prev" aria-label="Előző kép">‹</button><img alt=""><button type="button" class="visual-gallery-next" aria-label="Következő kép">›</button><p></p></dialog></div>`;
}
export function activateStructuredContent(root){
 for(const host of root.querySelectorAll('[data-structured-tabs]')){
  if(host.dataset.activated)continue;host.dataset.activated='1';
  const tabs=[...host.querySelectorAll('[role="tab"]')],panels=[...host.querySelectorAll('[role="tabpanel"]')];
  const select=index=>{tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;panels[i].hidden=i!==index});tabs[index]?.focus()};
  tabs.forEach((tab,i)=>{
   tab.addEventListener('click',()=>select(i));
   tab.addEventListener('keydown',e=>{
    const next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null;
    if(next!==null){e.preventDefault();select(next)}
   });
  });
 }
 for(const host of root.querySelectorAll('[data-structured-carousel]')){
  if(host.dataset.activated)continue;host.dataset.activated='1';
  const slides=[...host.querySelectorAll('.visual-carousel-slide')],prev=host.querySelector('.visual-carousel-prev'),next=host.querySelector('.visual-carousel-next'),counter=host.querySelector('.visual-carousel-count');
  if(slides.length<=1)continue;
  let selected=0;
  const show=index=>{selected=(index+slides.length)%slides.length;slides.forEach((el,i)=>el.hidden=i!==selected);counter.textContent=`${selected+1} / ${slides.length}`};
  prev.addEventListener('click',()=>show(selected-1));next.addEventListener('click',()=>show(selected+1));
  host.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(selected+(e.key==='ArrowRight'?1:-1))}});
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
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();show(selected+(e.key==='ArrowRight'?1:-1));
    }
   });
  }
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{big.removeAttribute('src');lastButton?.focus()});
 }
}
