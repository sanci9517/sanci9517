import {isValidComponentFamilyRegistry} from '../core/component-families.js?v=20261231-component-families-v7';
const slotKindLabel=kind=>kind==='link-url'?'Hivatkozás':kind==='desktop-text-color'?'Asztali szövegszín':kind==='tablet-text-color'?'Tablet szövegszín':kind==='mobile-text-color'?'Telefonos szövegszín':kind==='desktop-font-size'?'Asztali betűméret':kind==='tablet-font-size'?'Tablet betűméret':kind==='mobile-font-size'?'Telefonos betűméret':kind==='desktop-background-color'?'Asztali háttérszín':kind==='tablet-background-color'?'Tablet háttérszín':kind==='mobile-background-color'?'Telefonos háttérszín':kind==='desktop-border-width'?'Asztali szegélyvastagság':kind==='desktop-border-style'?'Asztali szegélystílus':kind==='desktop-border-color'?'Asztali szegélyszín':kind==='desktop-border-radius'?'Asztali lekerekítés':kind==='tablet-border-width'?'Tablet szegélyvastagság':kind==='tablet-border-style'?'Tablet szegélystílus':kind==='tablet-border-color'?'Tablet szegélyszín':kind==='tablet-border-radius'?'Tablet lekerekítés':kind==='mobile-border-width'?'Telefonos szegélyvastagság':kind==='mobile-border-style'?'Telefonos szegélystílus':kind==='mobile-border-color'?'Telefonos szegélyszín':kind==='mobile-border-radius'?'Telefonos lekerekítés':kind==='desktop-font-weight'?'Asztali betűvastagság':kind==='tablet-font-weight'?'Tablet betűvastagság':kind==='mobile-font-weight'?'Telefonos betűvastagság':'Szöveg';
const slotLayerLabel=kind=>kind==='link-url'?'hivatkozásréteg':kind==='desktop-text-color'?'asztali színréteg':kind==='tablet-text-color'?'tablet színréteg':kind==='mobile-text-color'?'telefonos színréteg':kind==='desktop-font-size'?'asztali betűméret-réteg':kind==='tablet-font-size'?'tablet betűméret-réteg':kind==='mobile-font-size'?'telefonos betűméret-réteg':kind==='desktop-background-color'?'asztali háttérszínréteg':kind==='tablet-background-color'?'tablet háttérszínréteg':kind==='mobile-background-color'?'telefonos háttérszínréteg':kind==='desktop-border-width'?'asztali szegélyvastagságréteg':kind==='desktop-border-style'?'asztali szegélystílusréteg':kind==='desktop-border-color'?'asztali szegélyszínréteg':kind==='desktop-border-radius'?'asztali lekerekítésréteg':kind==='tablet-border-width'?'tablet szegélyvastagságréteg':kind==='tablet-border-style'?'tablet szegélystílusréteg':kind==='tablet-border-color'?'tablet szegélyszínréteg':kind==='tablet-border-radius'?'tablet lekerekítésréteg':kind==='mobile-border-width'?'telefonos szegélyvastagságréteg':kind==='mobile-border-style'?'telefonos szegélystílusréteg':kind==='mobile-border-color'?'telefonos szegélyszínréteg':kind==='mobile-border-radius'?'telefonos lekerekítésréteg':kind==='desktop-font-weight'?'asztali vastagságréteg':kind==='tablet-font-weight'?'tablet vastagságréteg':kind==='mobile-font-weight'?'telefonos vastagságréteg':'szövegréteg';
const slotLayerTitle=kind=>kind==='link-url'?'Mester hivatkozásrétegeinek betöltése':kind==='desktop-text-color'?'Mester asztali színrétegeinek betöltése':kind==='tablet-text-color'?'Mester tablet színrétegeinek betöltése':kind==='mobile-text-color'?'Mester telefonos színrétegeinek betöltése':kind==='desktop-font-size'?'Mester asztali betűméret-rétegeinek betöltése':kind==='tablet-font-size'?'Mester tablet betűméret-rétegeinek betöltése':kind==='mobile-font-size'?'Mester telefonos betűméret-rétegeinek betöltése':kind==='desktop-background-color'?'Mester asztali háttérszínrétegeinek betöltése':kind==='tablet-background-color'?'Mester tablet háttérszínrétegeinek betöltése':kind==='mobile-background-color'?'Mester telefonos háttérszínrétegeinek betöltése':kind==='desktop-border-width'?'Mester asztali szegélyvastagságrétegeinek betöltése':kind==='desktop-border-style'?'Mester asztali szegélystílusrétegeinek betöltése':kind==='desktop-border-color'?'Mester asztali szegélyszínrétegeinek betöltése':kind==='desktop-border-radius'?'Mester asztali lekerekítésrétegeinek betöltése':kind==='tablet-border-width'?'Mester tablet szegélyvastagságrétegeinek betöltése':kind==='tablet-border-style'?'Mester tablet szegélystílusrétegeinek betöltése':kind==='tablet-border-color'?'Mester tablet szegélyszínrétegeinek betöltése':kind==='tablet-border-radius'?'Mester tablet lekerekítésrétegeinek betöltése':kind==='mobile-border-width'?'Mester telefonos szegélyvastagságrétegeinek betöltése':kind==='mobile-border-style'?'Mester telefonos szegélystílusrétegeinek betöltése':kind==='mobile-border-color'?'Mester telefonos szegélyszínrétegeinek betöltése':kind==='mobile-border-radius'?'Mester telefonos lekerekítésrétegeinek betöltése':kind==='desktop-font-weight'?'Mester asztali betűvastagság-rétegeinek betöltése':kind==='tablet-font-weight'?'Mester tablet betűvastagság-rétegeinek betöltése':kind==='mobile-font-weight'?'Mester telefonos betűvastagság-rétegeinek betöltése':'Mester szövegrétegeinek betöltése';
import {FAMILY_SLOT_LIMITS,isValidComponentFamilySlots,editComponentFamilySlots,componentFamilySlotBindingOptions,summarizeComponentFamilySlotCoverage,verifyComponentFamilySlotCoverage} from '../core/component-family-slots.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&family-slots=v1&slot-overrides=v27';
const API='/api/admin/editor-components';
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(text,action)=>{const e=node('button',text);e.type='button';e.dataset.slotAction=action;return e};
const label=(caption,control)=>{const e=node('label');e.className='component-library-field';e.append(node('span',caption),control);return e};
const select=(id,options,value='')=>{const e=node('select');e.id=id;for(const [v,t] of options){const o=node('option',t);o.value=v;e.append(o)}e.value=value;return e};
const input=(id,value='')=>{const e=node('input');e.type='text';e.id=id;e.value=value;e.maxLength=64;e.autocomplete='off';return e};
const note=text=>{const e=node('p',text);e.className='component-library-note';return e};
const box=text=>{const e=node('section');e.className='component-library-box';e.append(node('h4',text));return e};
const messages={COMPONENT_FAMILY_SLOTS_CONFLICT:'A család, szöveghely vagy mesterverzió időközben változott. Frissítsd a katalógust.',COMPONENT_FAMILY_SLOTS_UNAVAILABLE:'A szöveghely-katalógus nem érhető el.',COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE:'A mesterverzió vagy szövegmező nem aktív és kompatibilis.',INVALID_COMPONENT_FAMILY_SLOTS:'Érvénytelen vagy túl nagy szöveghely-katalógus.'};

export function filterComponentFamilySlotKindOptions(options,query='',scope='all'){
 const fold=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU');
 const terms=fold(query).trim().split(/\s+/u).filter(Boolean);if(!['all','universal','desktop','tablet','mobile'].includes(scope))return [];
 return options.filter(([kind,title])=>{const match=/^(desktop|tablet|mobile)-/u.exec(kind),kindScope=match?.[1]||'universal';return (scope==='all'||scope===kindScope)&&terms.every(term=>fold(kind+' '+title).includes(term));});
}
export function filterComponentFamilyMasterMapRows(rows,selected,query='',mode='all'){
 const fold=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU');const terms=fold(query).trim().split(/\s+/u).filter(Boolean);
 if(!['all','unbound','current','staged','incompatible'].includes(mode))return [];
 return rows.filter(row=>{const state=mode==='all'||mode==='unbound'&&!row.current&&row.options.length>0||mode==='current'&&Boolean(row.current)||mode==='staged'&&Boolean(selected[row.slotId])||mode==='incompatible'&&!row.options.length;return state&&terms.every(term=>fold(row.name+' '+row.kind+' '+slotKindLabel(row.kind)).includes(term));});
}
export function createComponentFamilySlotLibrary({getContext,fetcher,onAuthError}){
 const element=node('details');element.id='componentFamilySlotLibrary';element.className='component-library-box component-family-slot-library';element.hidden=true;
 const summary=node('summary','Névvel ellátott mezőhelyek: szöveg, hivatkozás, tipográfia');
 const status=note('Nyisd meg a szöveghely-katalógust.'),alert=note(''),reload=button('Szöveghely-katalógus frissítése','reload'),body=node('div');
 status.id='componentFamilySlotStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');alert.id='componentFamilySlotError';alert.setAttribute('role','alert');alert.hidden=true;alert.className='component-library-error';
 element.append(summary,note('Jelöld meg, melyik mester melyik szöveg-, hivatkozás- vagy megjelenésrétege felel meg ugyanannak a helynek. Az új mesterverzió hozzárendelése megőrzi a korábbi rögzített verziókat; csak a külön megerősített kompatibilis saját értékek maradnak meg variánscserekor. A deklaráció nem módosít példányt vagy oldalt.'),status,alert,reload,body);
 let key=null,generation=0,controller=null,catalog=null,registry=null,available=false,busy=false,disposed=false,familyId='',slotId='',componentId='',bindingOptions=[],batchOptions=[],batchSelected={},mapMasterId='',masterMapRows=[],masterMapSelected={},coverageOpen=false,coverageMember='',coverageScan=null,scanRunning=false,renderKey='';
 const ctx=()=>getContext()||{},scope=c=>c?.active&&!c.archiveView&&c.scope?.ownerId&&c.scope?.siteId?JSON.stringify([c.scope.ownerId,c.scope.siteId]):null;
 const current=(stamp,expected)=>!disposed&&stamp===generation&&key===expected&&scope(ctx())===expected;
 const error=text=>{alert.textContent=text||'';alert.hidden=!text};
 const clearBatch=()=>{batchOptions=[];batchSelected={}};
 const clearMap=()=>{mapMasterId='';masterMapRows=[];masterMapSelected={}};
 const clearBinding=()=>{componentId='';bindingOptions=[];clearBatch();clearMap()};
 function reset(next){generation++;controller?.abort();key=next;catalog=registry=null;available=busy=false;familyId=slotId='';clearBinding();coverageOpen=false;coverageMember='';coverageScan=null;scanRunning=false;renderKey='';body.replaceChildren();error('');status.textContent='Nyisd meg a szöveghely-katalógust.';}
 async function request(c,{detailId,mutation,signal}={}){
  const q=new URLSearchParams({expectedOwnerId:c.scope.ownerId,expectedSiteId:c.scope.siteId});if(detailId)q.set('id',detailId);else if(!mutation)q.set('familySlots','1');
  const response=await fetcher(mutation?API:API+'?'+q,{credentials:'same-origin',cache:'no-store',signal,...(mutation?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...mutation,expectedOwnerId:c.scope.ownerId,expectedSiteId:c.scope.siteId})}:{})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.ok!==true){const e=Error(messages[result?.error?.code]||result?.error?.message||'A szöveghely művelete nem sikerült.');e.code=result?.error?.code;e.status=response.status;throw e}
  if(detailId)return result.data;
  if(result.data?.siteId!==c.scope.siteId||!isValidComponentFamilyRegistry(result.data.catalog)||!isValidComponentFamilySlots(result.data.registry))throw Error('Érvénytelen vagy másik webhelyhez tartozó válasz.');
  return result.data;
 }
 function accept(data){
  catalog=structuredClone(data.catalog);registry=structuredClone(data.registry);available=true;
  const ids=new Set([...catalog.families.map(f=>f.id),...registry.families.map(f=>f.familyId)]);
  if(!ids.has(familyId))familyId=ids.values().next().value||'';
  const slots=registry.families.find(f=>f.familyId===familyId)?.slots||[];if(!slots.some(s=>s.id===slotId))slotId=slots[0]?.id||'';
  clearBinding();coverageScan=null;
 }
 function fail(e,stamp,expected){if(!current(stamp,expected)||e.name==='AbortError')return;if(['COMPONENT_OWNER_CHANGED','COMPONENT_SITE_CHANGED'].includes(e.code)||[401,403].includes(e.status)){reset(null);onAuthError?.(e);return}available=false;clearBinding();coverageScan=null;error(e.message);status.textContent='A szöveghely-katalógus nem módosítható. Frissítsd a listát.';}
 async function load(){
  const c=ctx(),expected=scope(c);if(!expected||expected!==key||busy||!c.listAvailable||c.busy)return;
  controller?.abort();const abort=new AbortController();controller=abort;const stamp=generation;busy=true;error('');status.textContent='Szöveghely-katalógus betöltése…';render(true);
  try{const data=await request(c,{signal:abort.signal});if(!current(stamp,expected))return;accept(data);status.textContent=registry.revision+'. szöveghely-katalógusverzió';}
  catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 async function mutate(action){
  const c=ctx(),expected=scope(c);if(!expected||expected!==key||busy||!available||!registry||!catalog||!c.listAvailable||c.busy)return;
  let candidate;try{candidate=editComponentFamilySlots(registry,catalog,action)}catch(e){error(e.message);return}
  const stamp=generation,abort=new AbortController();controller=abort;busy=true;error('');status.textContent='Szöveghely mentése…';render(true);
  try{
   const data=await request(c,{signal:abort.signal,mutation:{action:'family-slots-save',expectedRevision:registry.revision,expectedFamilyRevision:catalog.revision,families:candidate.families}});
   if(!current(stamp,expected))return;
   if(JSON.stringify(data.registry)!==JSON.stringify(candidate)||data.catalog.revision!==catalog.revision)throw Error('A mentett szöveghely nem egyezik az elküldött változattal.');
   accept(data);status.textContent='Szöveghelyek mentve · '+registry.revision+'. verzió. A példány és az oldal változatlan.';
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 async function loadLayers(){
  const c=ctx(),expected=scope(c),id=componentId,chosenFamily=familyId,chosenSlot=slotId,entry=(c.items||[]).find(e=>e.id===id);
  if(!expected||expected!==key||busy||!available||!entry||!c.listAvailable||c.busy)return;
  const stamp=generation,abort=new AbortController();controller=abort;busy=true;bindingOptions=[];clearBatch();error('');status.textContent='A mester rétegeinek ellenőrzése…';render(true);
  try{
   const master=await request(c,{detailId:id,signal:abort.signal});
   if(!current(stamp,expected)||familyId!==chosenFamily||slotId!==chosenSlot||componentId!==id)return;
   if(master?.id!==id||master.revision!==entry.revision||master.archivedAt!==null)throw Error('A mesterverzió megváltozott. Frissítsd a katalógust.');
   const kind=registry.families.find(f=>f.familyId===familyId)?.slots.find(s=>s.id===slotId)?.kind;
   bindingOptions=componentFamilySlotBindingOptions(catalog,familyId,master,c.scope.siteId,kind);const fieldLabel=slotLayerLabel(kind);status.textContent=bindingOptions.length?bindingOptions.length+' kompatibilis '+fieldLabel+'. Válassz egyet.':'A mesterben nincs kompatibilis '+fieldLabel+'.';
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 async function loadBatchLayers(){
  const c=ctx(),expected=scope(c),chosenFamily=familyId,chosenSlot=slotId,active=catalog?.families.find(f=>f.id===chosenFamily),slot=registry?.families.find(f=>f.familyId===chosenFamily)?.slots.find(s=>s.id===chosenSlot);
  if(!expected||expected!==key||busy||!available||!active||!slot||!c.listAvailable||c.busy)return;
  const members=(c.items||[]).filter(item=>active.members.some(m=>m.componentId===item.id)&&item.archivedAt===null);
  if(members.length<2||new Set(members.map(item=>item.id)).size!==members.length)return;
  const stamp=generation,abort=new AbortController();controller=abort;busy=true;componentId='';bindingOptions=[];clearBatch();error('');status.textContent='A saját mesterek kompatibilis rétegeinek ellenőrzése…';render(true);
  try{
   const rows=[];
   for(const item of members){
    const master=await request(c,{detailId:item.id,signal:abort.signal});
    if(!current(stamp,expected)||familyId!==chosenFamily||slotId!==chosenSlot)return;
    if(master?.id!==item.id||master.revision!==item.revision||master.archivedAt!==null)throw Error('Egy mesterverzió megváltozott. Frissítsd a katalógust.');
    rows.push({id:item.id,name:item.name,revision:item.revision,options:componentFamilySlotBindingOptions(catalog,chosenFamily,master,c.scope.siteId,slot.kind)});
   }
   batchOptions=rows;status.textContent='A mesterek ellenőrizve. Válassz külön réteget azokhoz, amelyeket módosítani szeretnél.';
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 function batchBindings(c,active){
  const rows=batchOptions.filter(row=>batchSelected[row.id]);
  if(!rows.length)return [];
  return rows.map(row=>{
   if(!active?.members.some(m=>m.componentId===row.id)||!(c.items||[]).some(item=>item.id===row.id&&item.revision===row.revision&&item.archivedAt===null))throw Error('Egy mesterverzió megváltozott. Töltsd újra a mestereket.');
   const found=row.options.find(option=>option.nodeId===batchSelected[row.id]);if(!found)throw Error('Válassz újra kompatibilis réteget.');
   const {name,...binding}=found;return binding;
  });
 }
 async function loadMasterMap(){
  const c=ctx(),expected=scope(c),chosenFamily=familyId,chosenMaster=mapMasterId,entry=(c.items||[]).find(e=>e.id===chosenMaster&&e.archivedAt===null),active=catalog?.families.find(f=>f.id===chosenFamily),slots=registry?.families.find(f=>f.familyId===chosenFamily)?.slots||[];
  if(!expected||expected!==key||busy||!available||!entry||!active?.members.some(m=>m.componentId===chosenMaster)||!slots.length||!c.listAvailable||c.busy)return;
  const stamp=generation,abort=new AbortController();controller=abort;busy=true;masterMapRows=[];masterMapSelected={};error('');status.textContent='A mester összes mezőhelyének ellenőrzése…';render(true);
  try{const master=await request(c,{detailId:chosenMaster,signal:abort.signal});if(!current(stamp,expected)||familyId!==chosenFamily||mapMasterId!==chosenMaster)return;
   if(master?.id!==chosenMaster||master.revision!==entry.revision||master.archivedAt!==null)throw Error('A mesterverzió megváltozott. Frissítsd a katalógust.');
   masterMapRows=slots.map(slot=>({slotId:slot.id,name:slot.name,kind:slot.kind,masterId:master.id,revision:master.revision,options:componentFamilySlotBindingOptions(catalog,chosenFamily,master,c.scope.siteId,slot.kind),current:slot.bindings.find(b=>b.componentId===master.id&&b.masterRevision===master.revision)?.nodeId||''}));
   status.textContent='Minden mezőhely ellenőrizve. Csak az általad kiválasztott rétegek lesznek mentve.';
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 function masterMapAssignments(c,active){
  const rows=masterMapRows.filter(row=>masterMapSelected[row.slotId]);
  if(!rows.length)return [];
  return rows.map(row=>{
   if(row.masterId!==mapMasterId||!active?.members.some(m=>m.componentId===row.masterId)||!(c.items||[]).some(e=>e.id===row.masterId&&e.revision===row.revision&&e.archivedAt===null))throw Error('A mesterverzió megváltozott. Töltsd újra a mezőhelyeket.');
   const found=row.options.find(o=>o.nodeId===masterMapSelected[row.slotId]);if(!found)throw Error('Válassz újra kompatibilis réteget.');
   const {name,...binding}=found;return {slotId:row.slotId,binding};
  });
 }
  function coverageFingerprint(c,selectedFamily=familyId){
  const summary=summarizeComponentFamilySlotCoverage(registry,catalog,selectedFamily,c.items||[]);
  return summary?JSON.stringify([key,selectedFamily,catalog.revision,registry.revision,summary.members.map(m=>[m.componentId,m.revision,m.available,m.name])]):null;
 }
 async function scanCoverage(){
  const c=ctx(),expected=scope(c),chosenFamily=familyId,initial=coverageFingerprint(c,chosenFamily),summary=summarizeComponentFamilySlotCoverage(registry,catalog,chosenFamily,c.items||[]);
  if(!expected||expected!==key||busy||!available||!initial||!summary?.members.some(m=>m.available)||!c.listAvailable||c.busy)return;
  controller?.abort();const stamp=generation,abort=new AbortController();controller=abort;busy=true;scanRunning=true;coverageScan=null;error('');status.textContent='Aktuális rétegek ellenőrzése…';render(true);
  try{
   const rows=[],members=summary.members.filter(m=>m.available);
   for(const [i,member] of members.entries()){
    if(!current(stamp,expected)||abort.signal.aborted||familyId!==chosenFamily||coverageFingerprint(ctx(),chosenFamily)!==initial)return;
    status.textContent='Mesterek ellenőrzése: '+(i+1)+'/'+members.length;
    const master=await request(c,{detailId:member.componentId,signal:abort.signal});
    if(!current(stamp,expected)||abort.signal.aborted||familyId!==chosenFamily||coverageFingerprint(ctx(),chosenFamily)!==initial)return;
    if(master?.id!==member.componentId||master.revision!==member.revision||master.archivedAt!==null)throw Error('Egy mesterverzió megváltozott. Frissítsd a katalógust.');
    rows.push(verifyComponentFamilySlotCoverage(registry,catalog,chosenFamily,master,c.scope.siteId));
   }
   if(current(stamp,expected)&&!abort.signal.aborted&&coverageFingerprint(ctx(),chosenFamily)===initial){coverageScan={fingerprint:initial,rows};status.textContent='Ellenőrzés kész; a mesterek és az oldal változatlanok.';}
  }catch(e){if(!abort.signal.aborted)fail(e,stamp,expected)}
  finally{if(current(stamp,expected)){scanRunning=false;busy=false;if(!coverageScan&&available)status.textContent='Az ellenőrzés elvetve; nincs mentés. Frissítsd vagy indítsd újra.';render(true)}}
 }
  function render(force=false){
  const c=ctx(),items=c.items||[],ready=Boolean(key&&available&&registry&&catalog&&!busy&&c.listAvailable&&!c.busy);
  reload.disabled=!key||busy||!c.listAvailable||c.busy;
  const currentFingerprint=coverageFingerprint(c);if(coverageScan&&coverageScan.fingerprint!==currentFingerprint)coverageScan=null;const signature=JSON.stringify([key,registry?.revision,catalog?.revision,familyId,slotId,componentId,bindingOptions,batchOptions,batchSelected,mapMasterId,masterMapRows,masterMapSelected,coverageScan,scanRunning,available,busy,c.busy,c.listAvailable,items.map(x=>[x.id,x.revision,x.name,x.archivedAt])]);if(!force&&signature===renderKey)return;renderKey=signature;body.replaceChildren();
  if(!catalog||!registry){body.append(note('Betöltés után a családok és a szöveghelyek jelennek meg.'));return}
  const choices=[...catalog.families.map(f=>[f.id,f.name]),...registry.families.filter(f=>!catalog.families.some(x=>x.id===f.familyId)).map(f=>[f.familyId,'Nem elérhető család (takarítás)'])];
  if(!choices.length){body.append(note('Előbb hozz létre egy komponens-variánscsaládot.'));return}
  const familySelect=select('componentFamilySlotFamily',choices,familyId);familySelect.onchange=()=>{familyId=familySelect.value;slotId=registry.families.find(f=>f.familyId===familyId)?.slots[0]?.id||'';clearBinding();coverageMember='';coverageScan=null;render(true)};body.append(label('Variánscsalád',familySelect));
  const active=catalog.families.find(f=>f.id===familyId),slots=registry.families.find(f=>f.familyId===familyId)?.slots||[],slot=slots.find(s=>s.id===slotId);
  const createBox=box('Új mezőhely'),name=input('componentFamilySlotName'),kindOptions=[['plain-text','Szöveg'],['link-url','Hivatkozás (HTTPS / belső útvonal)'],['desktop-text-color','Asztali szövegszín (HEX)'],['tablet-text-color','Tablet szövegszín (HEX)'],['mobile-text-color','Telefonos szövegszín (HEX)'],['desktop-font-size','Asztali betűméret (px)'],['tablet-font-size','Tablet betűméret (px)'],['mobile-font-size','Telefonos betűméret (px)'],['desktop-background-color','Asztali háttérszín (HEX)'],['tablet-background-color','Tablet háttérszín (HEX)'],['mobile-background-color','Telefonos háttérszín (HEX)'],['desktop-border-radius','Asztali lekerekítés (px / 0)'],['desktop-border-color','Asztali szegélyszín (HEX)'],['desktop-border-style','Asztali szegélystílus (öt választás)'],['desktop-border-width','Asztali szegélyvastagság (0–128 px)'],['tablet-border-radius','Tablet lekerekítés (px / 0)'],['tablet-border-color','Tablet szegélyszín (HEX)'],['tablet-border-style','Tablet szegélystílus (öt választás)'],['tablet-border-width','Tablet szegélyvastagság (0–128 px)'],['mobile-border-radius','Telefonos lekerekítés (px / 0)'],['mobile-border-color','Telefonos szegélyszín (HEX)'],['mobile-border-style','Telefonos szegélystílus (öt választás)'],['mobile-border-width','Telefonos szegélyvastagság (0–128 px)'],['desktop-font-weight','Asztali betűvastagság (300–900)'],['tablet-font-weight','Tablet betűvastagság (300–900)'],['mobile-font-weight','Telefonos betűvastagság (300–900)']],kind=select('componentFamilySlotKind',kindOptions,'plain-text'),create=button('Mezőhely létrehozása','create');
  const totalSlots=registry.families.reduce((n,f)=>n+f.slots.length,0),totalBindings=registry.families.reduce((n,f)=>n+f.slots.reduce((m,s)=>m+s.bindings.length,0),0);const familyExists=registry.families.some(f=>f.familyId===familyId);
  const atSlotLimit=slots.length>=FAMILY_SLOT_LIMITS.slots||totalSlots>=FAMILY_SLOT_LIMITS.totalSlots||!familyExists&&registry.families.length>=FAMILY_SLOT_LIMITS.families;const typeQuery=input('componentFamilySlotKindSearch');typeQuery.type='search';typeQuery.placeholder='Pl. mobil szegély';typeQuery.setAttribute('aria-label','Mezőhelytípus keresése');const typeScope=select('componentFamilySlotKindScope',[['all','Minden nézet'],['universal','Szöveg és hivatkozás'],['desktop','Asztali'],['tablet','Tablet'],['mobile','Telefonos']],'all'),typeClear=button('Típuskeresés törlése','clear-slot-kind-filter'),typeCount=note('');typeCount.setAttribute('role','status');typeCount.setAttribute('aria-live','polite');let visibleKinds=kindOptions;
  const syncCreate=()=>{create.disabled=!active||atSlotLimit||!visibleKinds.some(([value])=>value===kind.value);};
  const filterKinds=()=>{const previous=kind.value;visibleKinds=filterComponentFamilySlotKindOptions(kindOptions,typeQuery.value,typeScope.value);kind.replaceChildren();if(!visibleKinds.some(([value])=>value===previous)){const placeholder=node('option',visibleKinds.length?'Válassz típust…':'Nincs találat');placeholder.value='';kind.append(placeholder)}for(const [value,title] of visibleKinds){const option=node('option',title);option.value=value;kind.append(option)}kind.value=visibleKinds.some(([value])=>value===previous)?previous:'';kind.disabled=!visibleKinds.length;typeClear.disabled=!typeQuery.value&&typeScope.value==='all';typeCount.textContent=visibleKinds.length+' / '+kindOptions.length+' mezőhelytípus';syncCreate();};
  typeQuery.oninput=filterKinds;typeScope.onchange=filterKinds;kind.onchange=syncCreate;typeClear.onclick=()=>{typeQuery.value='';typeScope.value='all';filterKinds();};filterKinds();create.onclick=()=>{if(create.disabled||!visibleKinds.some(([value])=>value===kind.value))return;void mutate({type:'create',familyId,name:name.value,kind:kind.value});};createBox.append(label('Mezőhely neve',name),label('Típuskeresés',typeQuery),label('Nézet szűrése',typeScope),typeClear,typeCount,label('Mezőhely típusa',kind),create,note('Család: '+slots.length+'/'+FAMILY_SLOT_LIMITS.slots+' mezőhely · Katalógus: '+totalSlots+'/'+FAMILY_SLOT_LIMITS.totalSlots+(atSlotLimit?' · Kapacitáskorlát elérve.':'')));body.append(createBox);
  const coverage=summarizeComponentFamilySlotCoverage(registry,catalog,familyId,items);
  if(coverage&&slots.length){
   const board=node('details');board.id='componentFamilySlotCoverage';board.className='component-library-box component-family-slot-coverage';board.open=coverageOpen;
   board.append(node('summary','Mezőhely-lefedettség: '+coverage.current+'/'+coverage.total+' aktuális kötés'+(coverage.unavailable?' · '+coverage.unavailable+' nem elérhető mester':'')),note('A katalógus pontos verzióhoz kötött deklarációit mutatja, nem ígér automatikus kompatibilitást. A csere előtti külön ellenőrzés továbbra is szükséges.'));
   const verify=button('Aktuális mesterkötések ellenőrzése','verify-coverage');verify.disabled=!coverage.members.some(m=>m.available);verify.onclick=()=>void scanCoverage();board.append(verify);
   if(scanRunning){const cancel=button('Ellenőrzés megszakítása','cancel-coverage');cancel.onclick=()=>controller?.abort();board.append(cancel);}
   if(coverageScan){
    const cells=coverageScan.rows.flatMap(row=>row.cells),count=state=>cells.filter(cell=>cell.state===state).length;
    board.append(note('Ellenőrzött: '+count('verified')+' · inkompatibilis: '+count('incompatible')+' · hozzárendelhető: '+count('assignable')+' · nincs kompatibilis réteg: '+count('no-layer')),note('Pillanatnyi pontos mesterverziók; a csere előtti külön ellenőrzést nem helyettesíti.'));
   }
   board.ontoggle=()=>{if(board.isConnected)coverageOpen=board.open};
   for(const member of coverage.members){
    const row=node('details');row.dataset.coverageMaster=member.componentId;row.className='component-family-slot-coverage-member';row.name='component-family-slot-coverage-members';row.open=member.componentId===coverageMember&&coverageOpen;
    row.append(node('summary',member.name+(member.available?' · '+member.revision+'. verzió · '+member.current+'/'+member.total:' · Nem elérhető')));
    row.ontoggle=()=>{if(row.isConnected){if(row.open)coverageMember=member.componentId;else if(coverageMember===member.componentId)coverageMember=''}};
    for(const cell of member.cells){
     const labelText=cell.state==='current'?'Aktuális kötés':cell.state==='historical'?'Csak korábbi kötés':cell.state==='missing'?'Nincs kötés':'Nem elérhető';
     const item=button(cell.name+' · '+labelText,'coverage-jump');item.dataset.coverageSlot=cell.slotId;item.dataset.coverageState=cell.state;item.disabled=!member.available;
     item.onclick=()=>{slotId=cell.slotId;clearBinding();componentId=member.componentId;render(true);requestAnimationFrame(()=>{const target=body.querySelector('#componentFamilySlotMaster');target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true})})};
     const line=node('div');line.className='component-family-slot-coverage-cell';line.append(item);const verified=coverageScan?.rows.find(r=>r.componentId===member.componentId)?.cells.find(x=>x.slotId===cell.slotId);if(verified){line.dataset.coverageVerification=verified.state;line.append(note(({verified:'Ellenőrzött aktuális kötés',incompatible:'A jelenlegi kötés nem kompatibilis',assignable:'Van kompatibilis réteg, válassz kötést','no-layer':'Nincs kompatibilis réteg'})[verified.state]+' · '+verified.optionCount+' lehetőség'));}if(cell.previousCount)line.append(note(cell.previousCount+' korábbi rögzített verzió'));row.append(line);
    }
    board.append(row);
   }
   body.append(board);
  }
  if(active&&slots.length>=2){
   const members=items.filter(item=>item.archivedAt===null&&active.members.some(m=>m.componentId===item.id));
   if(members.length){
    const mapBox=box('Egy mester összes mezőhelyének hozzárendelése'),mapMaster=select('componentFamilySlotMapMaster',[['','Válassz saját aktív mestert…'],...members.map(i=>[i.id,i.name+' · '+i.revision+'. verzió'])],mapMasterId),mapLoad=button('Mester összes kompatibilis mezőhelyének betöltése','load-master-map');
    mapLoad.disabled=!mapMasterId;mapMaster.onchange=()=>{mapMasterId=mapMaster.value;masterMapRows=[];masterMapSelected={};render(true)};mapLoad.onclick=()=>void loadMasterMap();mapBox.append(note('Egyetlen pontos mesterverzióhoz több külön mezőhelyet választhatsz. A nem kiválasztott és korábbi rögzített kötések megmaradnak.'),label('Mesterkomponens',mapMaster),mapLoad);
    if(masterMapRows.length){
     const resultNote=note('0 kiválasztott mezőhely'),save=button('Kiválasztott mezőhelyek mentése a mesterhez','bind-master-map');save.disabled=true;
     // A layer-level shortcut only stages previously unbound compatible choices. It never writes or replaces an existing mapping.
     const layers=new Map();for(const row of masterMapRows)if(!row.current)for(const option of row.options){if(!layers.has(option.nodeId))layers.set(option.nodeId,option.name+' · '+option.nodeType);}
     const quickLayer=select('componentFamilySlotQuickLayer',[['','Válassz kompatibilis réteget…'],...layers],''),stage=button('Üres kompatibilis mezőhelyek kiválasztása','stage-layer-map'),clear=button('Kiválasztások törlése (mentés nélkül)','clear-master-map'),stagedNote=note('A gyors kiválasztás nem ment: a meglévő és a kézzel kiválasztott kötések megmaradnak.');stagedNote.setAttribute('role','status');stagedNote.setAttribute('aria-live','polite');stage.disabled=true;const fields=[],mapRows=[];
     quickLayer.disabled=!ready||!layers.size;quickLayer.onchange=()=>{stage.disabled=!ready||!layers.has(quickLayer.value)};mapBox.append(label('Gyors rétegválasztás',quickLayer),stage,clear,stagedNote);
     const syncFields=()=>{for(const field of fields)field.value=masterMapSelected[field.dataset.slotMapId]||'';};
     const mapQuery=input('componentFamilySlotMapSearch');mapQuery.type='search';mapQuery.placeholder='Pl. szegély';mapQuery.setAttribute('aria-label','Mestermezőhelyek keresése');const mapMode=select('componentFamilySlotMapFilter',[['all','Minden mezőhely'],['unbound','Üres kompatibilis'],['current','Mentett aktuális'],['staged','Kiválasztott módosítások'],['incompatible','Nincs kompatibilis réteg']],'all'),review=button('Minden kijelölés áttekintése','review-master-map'),mapCount=note('');mapCount.setAttribute('role','status');mapCount.setAttribute('aria-live','polite');mapBox.append(label('Mezőhelyek keresése',mapQuery),label('Hozzárendelés szűrése',mapMode),review,mapCount);
     const applyMapFilter=()=>{const visible=new Set(filterComponentFamilyMasterMapRows(masterMapRows,masterMapSelected,mapQuery.value,mapMode.value).map(row=>row.slotId));let hiddenSelected=0;for(const {row,wrapper} of mapRows){wrapper.hidden=!visible.has(row.slotId);if(wrapper.hidden&&masterMapSelected[row.slotId])hiddenSelected++;}mapCount.textContent=visible.size+' / '+masterMapRows.length+' mezőhely látható'+(hiddenSelected?' · '+hiddenSelected+' kijelölés rejtett; mentés előtt tekintsd át.':'');review.disabled=!ready||hiddenSelected===0;return hiddenSelected;};
     mapQuery.oninput=()=>update();mapMode.onchange=()=>update();review.onclick=()=>{if(!ready||scope(ctx())!==key)return;mapQuery.value='';mapMode.value='staged';update();};
     stage.onclick=()=>{const latest=ctx(),chosen=quickLayer.value;if(!ready||scope(latest)!==key||busy||latest.busy||!available||!latest.listAvailable||!layers.has(chosen))return;let added=0,blocked=0;for(const row of masterMapRows){if(row.current||masterMapSelected[row.slotId]||!row.options.some(o=>o.nodeId===chosen))continue;masterMapSelected[row.slotId]=chosen;try{const assignments=masterMapAssignments(latest,catalog?.families.find(f=>f.id===familyId));editComponentFamilySlots(registry,catalog,{type:'bind-master-map',familyId,assignments});added++;}catch{delete masterMapSelected[row.slotId];blocked++;}}syncFields();stagedNote.textContent=added+' új kiválasztás · '+blocked+' ütközés vagy korlát miatt kihagyva. Még nincs mentés.';update();};
     clear.onclick=()=>{if(!ready||scope(ctx())!==key||busy)return;masterMapSelected={};syncFields();stagedNote.textContent='A kijelölések törölve; a mentett kötések változatlanok.';update();};
     const update=()=>{const count=Object.values(masterMapSelected).filter(Boolean).length,hiddenSelected=applyMapFilter();clear.disabled=!ready||count===0;let valid=false;try{const assignments=masterMapAssignments(c,active);if(assignments.length){editComponentFamilySlots(registry,catalog,{type:'bind-master-map',familyId,assignments});valid=true}}catch(e){resultNote.textContent=e.message;save.disabled=true;return;}resultNote.textContent=count+' kiválasztott mezőhely · egyetlen katalógusmentés';save.disabled=!ready||!valid||hiddenSelected>0;};
     for(const row of masterMapRows){
      const field=select('componentFamilySlotMap-'+row.slotId,[['','Nem módosítom'],...row.options.map(o=>[o.nodeId,o.name+' · '+o.nodeType+(o.nodeId===row.current?' · jelenlegi':'')])],masterMapSelected[row.slotId]||'');field.dataset.slotMapId=row.slotId;field.disabled=!row.options.length;fields.push(field);field.onchange=()=>{masterMapSelected[row.slotId]=field.value;update()};const wrapper=node('div');wrapper.className='component-family-map-row';wrapper.append(label(row.name+' · '+slotKindLabel(row.kind),field));if(!row.options.length)wrapper.append(note('Ehhez a mezőhelyhez nincs kompatibilis réteg.'));mapRows.push({row,wrapper});mapBox.append(wrapper);
     }
     save.onclick=()=>{if(save.disabled)return;try{const assignments=masterMapAssignments(ctx(),active);if(assignments.length)void mutate({type:'bind-master-map',familyId,assignments})}catch(e){error(e.message);clearMap();render(true)}};mapBox.append(resultNote,save);update();
    }
    body.append(mapBox);
   }
  }
  if(slots.length){const chooser=select('componentFamilySlotSelect',slots.map(s=>[s.id,s.name+' · '+slotKindLabel(s.kind)]),slotId);chooser.onchange=()=>{slotId=chooser.value;clearBinding();render(true)};body.append(label('Mentett mezőhely',chooser))}
  if(slot){
   const slotBox=box(slot.name+' · '+slotKindLabel(slot.kind)),rename=input('componentFamilySlotRename',slot.name),renameBtn=button('Mezőhely átnevezése','rename'),del=button('Mezőhely törlése','delete');renameBtn.onclick=()=>void mutate({type:'rename',familyId,slotId,name:rename.value});del.onclick=()=>{if(confirm('Törlöd a mezőhely hozzárendeléseit? A mesterek és példányok megmaradnak.'))void mutate({type:'delete',familyId,slotId})};slotBox.append(label('Név',rename),renameBtn,del);
   const currentCount=slot.bindings.filter(b=>active?.members.some(m=>m.componentId===b.componentId)&&items.some(i=>i.id===b.componentId&&i.revision===b.masterRevision)).length;slotBox.append(note('Hozzárendelések: '+slot.bindings.length+'/'+FAMILY_SLOT_LIMITS.bindings+' · '+currentCount+' aktuális · '+(slot.bindings.length-currentCount)+' korábbi/nem elérhető · Katalógus: '+totalBindings+'/'+FAMILY_SLOT_LIMITS.totalBindings));
   for(const binding of slot.bindings){const item=items.find(i=>i.id===binding.componentId),member=active?.members.some(m=>m.componentId===binding.componentId);const row=box((member&&item?item.name:'Nem elérhető tag')+' · '+binding.masterRevision+'. verzió');row.append(note(binding.nodeType+' / '+binding.nodeId+(!member||!item?' · Nem elérhető tag':item.revision!==binding.masterRevision?' · Korábbi, rögzített verzió':' · Aktuális verzió')));const remove=button('Hozzárendelés törlése','unbind');remove.onclick=()=>void mutate({type:'unbind',familyId,slotId,componentId:binding.componentId,masterRevision:binding.masterRevision});row.append(remove);slotBox.append(row)}
   if(active){
    const members=items.filter(item=>active.members.some(m=>m.componentId===item.id));const master=select('componentFamilySlotMaster',[['','Válassz saját aktív mestert…'],...members.map(i=>[i.id,i.name+' · '+i.revision+'. verzió'])],componentId);
    master.onchange=()=>{componentId=master.value;bindingOptions=[];clearBatch();render(true)};
    const load=button(slotLayerTitle(slot.kind),'load-layers');load.disabled=!componentId;load.onclick=()=>void loadLayers();slotBox.append(label('Mesterkomponens',master),load);
    if(bindingOptions.length){const layers=select('componentFamilySlotLayer',[['','Válassz kompatibilis réteget…'],...bindingOptions.map(b=>[b.nodeId,b.name+' · '+b.nodeType])],'');const bind=button('Mezőhely hozzárendelése','bind');const capacity=note('');bind.disabled=true;layers.onchange=()=>{const selected=bindingOptions.find(b=>b.nodeId===layers.value),replacing=selected&&slot.bindings.some(b=>b.componentId===selected.componentId&&b.masterRevision===selected.masterRevision),full=!replacing&&(slot.bindings.length>=FAMILY_SLOT_LIMITS.bindings||totalBindings>=FAMILY_SLOT_LIMITS.totalBindings);bind.disabled=!selected||!ready||full;capacity.textContent=selected&&full?'A kötési kapacitás megtelt. Csak már nem használt korábbi kötést törölj.':''};bind.onclick=()=>{const current=bindingOptions.find(b=>b.nodeId===layers.value);if(current&&!bind.disabled){const {name,...binding}=current;void mutate({type:'bind',familyId,slotId,binding})}};slotBox.append(label('Kompatibilis réteg',layers),bind,capacity)}
    if(members.length>=2){
     const bulk=box('Több mester hozzárendelése egy mentésben'),openBatch=button('Kompatibilis rétegek betöltése minden saját mesterhez','load-batch');
     bulk.append(note('Minden kiválasztott mester pontos aktuális verziója külön ellenőrzött. A nem kiválasztott rétegek és korábbi rögzített verziók megmaradnak.'),openBatch);
     openBatch.onclick=()=>void loadBatchLayers();
     if(batchOptions.length){
      const selectedNote=note('0 kiválasztott mester'),saveBatch=button('Kiválasztott mezőhelyek mentése egyben','bind-many');saveBatch.disabled=true;
      const updateBatch=()=>{const count=Object.values(batchSelected).filter(Boolean).length;let valid=false;try{const bindings=batchBindings(c,active);if(bindings.length){editComponentFamilySlots(registry,catalog,{type:'bind-many',familyId,slotId,bindings});valid=true}}catch(e){selectedNote.textContent=e.message;saveBatch.disabled=true;return}
       selectedNote.textContent=count+' kiválasztott mester · egyetlen katalógusmentés';saveBatch.disabled=!ready||!valid;
      };
      for(const row of batchOptions){
       const field=select('componentFamilySlotBatch-'+row.id,[['','Nem módosítom'],...row.options.map(option=>[option.nodeId,option.name+' · '+option.nodeType])],batchSelected[row.id]||'');field.dataset.slotBatchMaster=row.id;
       field.disabled=!row.options.length;field.onchange=()=>{batchSelected[row.id]=field.value;updateBatch()};bulk.append(label(row.name+' · '+row.revision+'. verzió',field));if(!row.options.length)bulk.append(note('Nincs kompatibilis réteg ebben a mesterverzióban.'));
      }
      saveBatch.onclick=()=>{if(saveBatch.disabled)return;try{const bindings=batchBindings(ctx(),active);if(bindings.length)void mutate({type:'bind-many',familyId,slotId,bindings})}catch(e){error(e.message);clearBatch();render(true)}};
      bulk.append(selectedNote,saveBatch);updateBatch();
     }
     slotBox.append(bulk);
    }
   }
   body.append(slotBox);
  }
  if(!ready)for(const e of body.querySelectorAll('button,input,select'))if(!(scanRunning&&e.dataset.slotAction==='cancel-coverage'))e.disabled=true;
 }
 function refresh(){if(disposed)return;const c=ctx(),next=scope(c);if(key!==next)reset(next);element.hidden=!next;if(!next)return;if(element.open&&!registry&&!busy&&c.listAvailable&&!c.busy)void load();else render()}
 summary.addEventListener('click',()=>{if(!element.open)void load()});element.ontoggle=()=>{if(element.open)void load()};reload.onclick=()=>void load();
 return {element,refresh,invalidate(){reset(scope(ctx()));refresh()},destroy(){disposed=true;reset(null);element.remove()}};
}
