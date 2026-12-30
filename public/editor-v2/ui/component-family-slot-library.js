import {isValidComponentFamilyRegistry} from '../core/component-families.js?v=20261230-component-families-v1';
import {FAMILY_SLOT_LIMITS,isValidComponentFamilySlots,editComponentFamilySlots,componentFamilySlotBindingOptions} from '../core/component-family-slots.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&family-slots=v1&slot-overrides=v5';
const API='/api/admin/editor-components';
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(text,action)=>{const e=node('button',text);e.type='button';e.dataset.slotAction=action;return e};
const label=(caption,control)=>{const e=node('label');e.className='component-library-field';e.append(node('span',caption),control);return e};
const select=(id,options,value='')=>{const e=node('select');e.id=id;for(const [v,t] of options){const o=node('option',t);o.value=v;e.append(o)}e.value=value;return e};
const input=(id,value='')=>{const e=node('input');e.type='text';e.id=id;e.value=value;e.maxLength=64;e.autocomplete='off';return e};
const note=text=>{const e=node('p',text);e.className='component-library-note';return e};
const box=text=>{const e=node('section');e.className='component-library-box';e.append(node('h4',text));return e};
const messages={COMPONENT_FAMILY_SLOTS_CONFLICT:'A család, szöveghely vagy mesterverzió időközben változott. Frissítsd a katalógust.',COMPONENT_FAMILY_SLOTS_UNAVAILABLE:'A szöveghely-katalógus nem érhető el.',COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE:'A mesterverzió vagy szövegmező nem aktív és kompatibilis.',INVALID_COMPONENT_FAMILY_SLOTS:'Érvénytelen vagy túl nagy szöveghely-katalógus.'};
export function createComponentFamilySlotLibrary({getContext,fetcher,onAuthError}){
 const element=node('details');element.id='componentFamilySlotLibrary';element.className='component-library-box component-family-slot-library';element.hidden=true;
 const summary=node('summary','Névvel ellátott mezőhelyek: szöveg, hivatkozás, szín');
 const status=note('Nyisd meg a szöveghely-katalógust.'),alert=note(''),reload=button('Szöveghely-katalógus frissítése','reload'),body=node('div');
 status.id='componentFamilySlotStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');alert.id='componentFamilySlotError';alert.setAttribute('role','alert');alert.hidden=true;alert.className='component-library-error';
 element.append(summary,note('Jelöld meg, melyik mester melyik szöveg-, hivatkozás- vagy asztali színrétege felel meg ugyanannak a helynek. Az új mesterverzió hozzárendelése megőrzi a korábbi rögzített verziókat; csak a külön megerősített kompatibilis saját értékek maradnak meg variánscserekor. A deklaráció nem módosít példányt vagy oldalt.'),status,alert,reload,body);
 let key=null,generation=0,controller=null,catalog=null,registry=null,available=false,busy=false,disposed=false,familyId='',slotId='',componentId='',bindingOptions=[],renderKey='';
 const ctx=()=>getContext()||{},scope=c=>c?.active&&!c.archiveView&&c.scope?.ownerId&&c.scope?.siteId?JSON.stringify([c.scope.ownerId,c.scope.siteId]):null;
 const current=(stamp,expected)=>!disposed&&stamp===generation&&key===expected&&scope(ctx())===expected;
 const error=text=>{alert.textContent=text||'';alert.hidden=!text};
 const clearBinding=()=>{componentId='';bindingOptions=[]};
 function reset(next){generation++;controller?.abort();key=next;catalog=registry=null;available=busy=false;familyId=slotId='';clearBinding();renderKey='';body.replaceChildren();error('');status.textContent='Nyisd meg a szöveghely-katalógust.';}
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
  clearBinding();
 }
 function fail(e,stamp,expected){if(!current(stamp,expected)||e.name==='AbortError')return;if(['COMPONENT_OWNER_CHANGED','COMPONENT_SITE_CHANGED'].includes(e.code)||[401,403].includes(e.status)){reset(null);onAuthError?.(e);return}available=false;clearBinding();error(e.message);status.textContent='A szöveghely-katalógus nem módosítható. Frissítsd a listát.';}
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
  const stamp=generation,abort=new AbortController();controller=abort;busy=true;bindingOptions=[];error('');status.textContent='A mester rétegeinek ellenőrzése…';render(true);
  try{
   const master=await request(c,{detailId:id,signal:abort.signal});
   if(!current(stamp,expected)||familyId!==chosenFamily||slotId!==chosenSlot||componentId!==id)return;
   if(master?.id!==id||master.revision!==entry.revision||master.archivedAt!==null)throw Error('A mesterverzió megváltozott. Frissítsd a katalógust.');
   const kind=registry.families.find(f=>f.familyId===familyId)?.slots.find(s=>s.id===slotId)?.kind;
   bindingOptions=componentFamilySlotBindingOptions(catalog,familyId,master,c.scope.siteId,kind);const fieldLabel=kind==='link-url'?'hivatkozásréteg':kind==='desktop-text-color'?'asztali színréteg':'szövegréteg';status.textContent=bindingOptions.length?bindingOptions.length+' kompatibilis '+fieldLabel+'. Válassz egyet.':'A mesterben nincs kompatibilis '+fieldLabel+'.';
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){busy=false;render(true)}}
 }
 function render(force=false){
  const c=ctx(),items=c.items||[],ready=Boolean(key&&available&&registry&&catalog&&!busy&&c.listAvailable&&!c.busy);
  reload.disabled=!key||busy||!c.listAvailable||c.busy;
  const signature=JSON.stringify([key,registry?.revision,catalog?.revision,familyId,slotId,componentId,bindingOptions,available,busy,c.busy,c.listAvailable,items.map(x=>[x.id,x.revision,x.name])]);if(!force&&signature===renderKey)return;renderKey=signature;body.replaceChildren();
  if(!catalog||!registry){body.append(note('Betöltés után a családok és a szöveghelyek jelennek meg.'));return}
  const choices=[...catalog.families.map(f=>[f.id,f.name]),...registry.families.filter(f=>!catalog.families.some(x=>x.id===f.familyId)).map(f=>[f.familyId,'Nem elérhető család (takarítás)'])];
  if(!choices.length){body.append(note('Előbb hozz létre egy komponens-variánscsaládot.'));return}
  const familySelect=select('componentFamilySlotFamily',choices,familyId);familySelect.onchange=()=>{familyId=familySelect.value;slotId=registry.families.find(f=>f.familyId===familyId)?.slots[0]?.id||'';clearBinding();render(true)};body.append(label('Variánscsalád',familySelect));
  const active=catalog.families.find(f=>f.id===familyId),slots=registry.families.find(f=>f.familyId===familyId)?.slots||[],slot=slots.find(s=>s.id===slotId);
  const createBox=box('Új mezőhely'),name=input('componentFamilySlotName'),kind=select('componentFamilySlotKind',[['plain-text','Szöveg'],['link-url','Hivatkozás (HTTPS / belső útvonal)'],['desktop-text-color','Asztali szövegszín (HEX)']],'plain-text'),create=button('Mezőhely létrehozása','create');
  const totalSlots=registry.families.reduce((n,f)=>n+f.slots.length,0),totalBindings=registry.families.reduce((n,f)=>n+f.slots.reduce((m,s)=>m+s.bindings.length,0),0);const familyExists=registry.families.some(f=>f.familyId===familyId);
  const atSlotLimit=slots.length>=FAMILY_SLOT_LIMITS.slots||totalSlots>=FAMILY_SLOT_LIMITS.totalSlots||!familyExists&&registry.families.length>=FAMILY_SLOT_LIMITS.families;create.disabled=!active||atSlotLimit;create.onclick=()=>void mutate({type:'create',familyId,name:name.value,kind:kind.value});createBox.append(label('Mezőhely neve',name),label('Mezőhely típusa',kind),create,note('Család: '+slots.length+'/'+FAMILY_SLOT_LIMITS.slots+' mezőhely · Katalógus: '+totalSlots+'/'+FAMILY_SLOT_LIMITS.totalSlots+(atSlotLimit?' · Kapacitáskorlát elérve.':'')));body.append(createBox);
  if(slots.length){const chooser=select('componentFamilySlotSelect',slots.map(s=>[s.id,s.name+' · '+(s.kind==='link-url'?'Hivatkozás':s.kind==='desktop-text-color'?'Asztali szövegszín':'Szöveg')]),slotId);chooser.onchange=()=>{slotId=chooser.value;clearBinding();render(true)};body.append(label('Mentett mezőhely',chooser))}
  if(slot){
   const slotBox=box(slot.name+' · '+(slot.kind==='link-url'?'Hivatkozás':slot.kind==='desktop-text-color'?'Asztali szövegszín':'Szöveg')),rename=input('componentFamilySlotRename',slot.name),renameBtn=button('Mezőhely átnevezése','rename'),del=button('Mezőhely törlése','delete');renameBtn.onclick=()=>void mutate({type:'rename',familyId,slotId,name:rename.value});del.onclick=()=>{if(confirm('Törlöd a mezőhely hozzárendeléseit? A mesterek és példányok megmaradnak.'))void mutate({type:'delete',familyId,slotId})};slotBox.append(label('Név',rename),renameBtn,del);
   const currentCount=slot.bindings.filter(b=>active?.members.some(m=>m.componentId===b.componentId)&&items.some(i=>i.id===b.componentId&&i.revision===b.masterRevision)).length;slotBox.append(note('Hozzárendelések: '+slot.bindings.length+'/'+FAMILY_SLOT_LIMITS.bindings+' · '+currentCount+' aktuális · '+(slot.bindings.length-currentCount)+' korábbi/nem elérhető · Katalógus: '+totalBindings+'/'+FAMILY_SLOT_LIMITS.totalBindings));
   for(const binding of slot.bindings){const item=items.find(i=>i.id===binding.componentId),member=active?.members.some(m=>m.componentId===binding.componentId);const row=box((member&&item?item.name:'Nem elérhető tag')+' · '+binding.masterRevision+'. verzió');row.append(note(binding.nodeType+' / '+binding.nodeId+(!member||!item?' · Nem elérhető tag':item.revision!==binding.masterRevision?' · Korábbi, rögzített verzió':' · Aktuális verzió')));const remove=button('Hozzárendelés törlése','unbind');remove.onclick=()=>void mutate({type:'unbind',familyId,slotId,componentId:binding.componentId,masterRevision:binding.masterRevision});row.append(remove);slotBox.append(row)}
   if(active){
    const members=items.filter(item=>active.members.some(m=>m.componentId===item.id));const master=select('componentFamilySlotMaster',[['','Válassz saját aktív mestert…'],...members.map(i=>[i.id,i.name+' · '+i.revision+'. verzió'])],componentId);
    master.onchange=()=>{componentId=master.value;bindingOptions=[];render(true)};
    const load=button(slot.kind==='link-url'?'Mester hivatkozásrétegeinek betöltése':slot.kind==='desktop-text-color'?'Mester asztali színrétegeinek betöltése':'Mester szövegrétegeinek betöltése','load-layers');load.disabled=!componentId;load.onclick=()=>void loadLayers();slotBox.append(label('Mesterkomponens',master),load);
    if(bindingOptions.length){const layers=select('componentFamilySlotLayer',[['','Válassz kompatibilis réteget…'],...bindingOptions.map(b=>[b.nodeId,b.name+' · '+b.nodeType])],'');const bind=button('Mezőhely hozzárendelése','bind');const capacity=note('');bind.disabled=true;layers.onchange=()=>{const selected=bindingOptions.find(b=>b.nodeId===layers.value),replacing=selected&&slot.bindings.some(b=>b.componentId===selected.componentId&&b.masterRevision===selected.masterRevision),full=!replacing&&(slot.bindings.length>=FAMILY_SLOT_LIMITS.bindings||totalBindings>=FAMILY_SLOT_LIMITS.totalBindings);bind.disabled=!selected||!ready||full;capacity.textContent=selected&&full?'A kötési kapacitás megtelt. Csak már nem használt korábbi kötést törölj.':''};bind.onclick=()=>{const current=bindingOptions.find(b=>b.nodeId===layers.value);if(current&&!bind.disabled){const {name,...binding}=current;void mutate({type:'bind',familyId,slotId,binding})}};slotBox.append(label('Kompatibilis réteg',layers),bind,capacity)}
   }
   body.append(slotBox);
  }
  if(!ready)for(const e of body.querySelectorAll('button,input,select'))e.disabled=true;
 }
 function refresh(){if(disposed)return;const c=ctx(),next=scope(c);if(key!==next)reset(next);element.hidden=!next;if(!next)return;if(element.open&&!registry&&!busy&&c.listAvailable&&!c.busy)void load();else render()}
 summary.addEventListener('click',()=>{if(!element.open)void load()});element.ontoggle=()=>{if(element.open)void load()};reload.onclick=()=>void load();
 return {element,refresh,destroy(){disposed=true;reset(null);element.remove()}};
}
