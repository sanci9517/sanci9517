import {NAMED_MOTION_PRESET_LIMITS,isValidNamedMotionPresets,normalizeNamedMotionPresets,exportNamedMotionPresetLibrary,importNamedMotionPresetLibrary,planNamedMotionPresetImport,planNamedMotionPresetDuplicate,NAMED_MOTION_PRESET_TRANSFER_MAX_BYTES} from '../core/named-motion-presets.js?v=20261229-named-motion-duplicate-v1&yts=L&authored-breakpoints=v1';

// A lazy account-scoped library; no browser storage or automatic publication.
export function renderNamedMotionPresetLibrary({api,expectedOwner,onOwnerChanged,isCurrent,readDraft,onLoad,disabled=false}){
 const details=document.createElement('details');details.dataset.namedMotionPresets='1';
 const title=document.createElement('summary');title.textContent='Saját animációminták · fiók';details.append(title);
 const content=document.createElement('div');content.className='motion-keyframes-body';
 const help=document.createElement('p');help.className='content-field-help';help.textContent='A saját minták csak a fiókodhoz tartoznak. Betöltésük helyi idővonal, nem alkalmazás, mentés vagy publikálás.';
 const status=document.createElement('p');status.setAttribute('role','status');status.className='motion-keyframes-status';status.dataset.namedMotionStatus='1';
 const list=document.createElement('select');list.setAttribute('aria-label','Saját animációminta');list.dataset.namedMotionChoice='1';
 const name=document.createElement('input');name.type='text';name.maxLength=NAMED_MOTION_PRESET_LIMITS.labelLength;name.setAttribute('aria-label','Új animációminta neve');
 const row=document.createElement('div');row.className='motion-keyframes-actions';
 const button=(label,key,handler)=>{const b=document.createElement('button');b.type='button';b.className='secondary-action';b.textContent=label;b.dataset.namedMotionAction=key;b.onclick=handler;row.append(b);return b;};
 let owner=null,revision=null,items=[],busy=false,ready=false,generation=0,pendingImport=null;
 const transfer=document.createElement('details'),transferTitle=document.createElement('summary');transferTitle.textContent='Saját minták exportja / importja';transfer.append(transferTitle);
 const transferText=document.createElement('textarea');transferText.rows=4;transferText.maxLength=NAMED_MOTION_PRESET_TRANSFER_MAX_BYTES;transferText.spellcheck=false;transferText.setAttribute('aria-label','Saját minták JSON');transfer.append(transferText);
 const transferActions=document.createElement('div');transferActions.className='motion-keyframes-actions';transfer.append(transferActions);
 const transferButton=(label,key,handler)=>{const b=document.createElement('button');b.type='button';b.className='secondary-action';b.textContent=label;b.dataset.namedMotionAction=key;b.onclick=handler;transferActions.append(b);return b;};
 const exportAll=transferButton('Mentett minták exportja','export-all',()=>void exportLibrary());
 const inspectImport=transferButton('Import ellenőrzése','import-preview',()=>previewImport());
 const commitImport=transferButton('Jóváhagyott minták hozzáadása','import-apply',()=>void applyImport());
 transferText.oninput=()=>{pendingImport=null;redraw();};
 const current=()=>typeof expectedOwner==='string'&&Boolean(expectedOwner)&&details.isConnected&&isCurrent?.()===true;
 const selected=()=>items.find(item=>item.id===list.value);
 const report=message=>{status.textContent=message;};
 const clear=()=>{owner=null;revision=null;items=[];ready=false;pendingImport=null;transferText.value='';};
 const refresh=button('Fiókminták frissítése','refresh',()=>void loadAccount());
 const save=button('Mentés saját mintaként','save',()=>void saveCurrent());
 const duplicate=button('Kijelölt minta másolása','duplicate',()=>void duplicateSelected());
 const load=button('Minta betöltése a helyi idővonalba','load',()=>void loadSelected());
 const rename=button('Kijelölt minta átnevezése','rename',()=>void renameSelected());
 const replace=button('Kijelölt minta frissítése a helyi idővonallal','replace',()=>void replaceSelected());
 const remove=button('Kijelölt minta törlése','remove',()=>void removeSelected());
 function redraw(prefer=list.value){
  list.replaceChildren();for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;list.append(option);}
  if(items.some(item=>item.id===prefer))list.value=prefer;
  const blocked=disabled||busy||!ready||!current();list.disabled=blocked||!items.length;name.disabled=blocked;
  save.disabled=blocked||items.length>=NAMED_MOTION_PRESET_LIMITS.count;duplicate.disabled=blocked||!selected()||items.length>=NAMED_MOTION_PRESET_LIMITS.count;load.disabled=blocked||!selected();rename.disabled=blocked||!selected();replace.disabled=blocked||!selected();remove.disabled=blocked||!selected();refresh.disabled=disabled||busy||!current();transferText.disabled=blocked;exportAll.disabled=blocked||!items.length;inspectImport.disabled=blocked||!transferText.value.trim();commitImport.disabled=blocked||!pendingImport;
 }
 list.onchange=()=>redraw();
 function fail(error){
  if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.status===401||error?.status===403){clear();report('A fiók megváltozott; töltsd újra a saját munkaterületedet.');redraw();onOwnerChanged?.();}
  else if(error?.code==='PREFERENCES_CONFLICT'){clear();report('A minták időközben változtak. Frissítsd a listát.');}
  else report(error?.message||'A saját animációminták most nem érhetők el.');
 }
 async function sessionOwner(){const s=await api('/api/auth/session');if(s?.data?.authenticated!==true||typeof s.data.user?.id!=='string')throw Object.assign(new Error('Jelentkezz be a saját mintákhoz.'),{code:'PREFERENCES_OWNER_CHANGED'});if(s.data.user.id!==expectedOwner)throw Object.assign(new Error('A bejelentkezett fiók megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});return s.data.user.id;}
 async function loadAccount(){
  if(disabled||busy||!current()||typeof api!=='function')return;
  const ticket=++generation;busy=true;clear();redraw();report('A fiókminták betöltése…');
  try{const id=await sessionOwner();if(ticket!==generation||!current())return;const r=await api('/api/admin/editor/preferences');if(ticket!==generation||!current())return;
    const data=r?.data,rev=data?.revisions?.namedMotionPresets;
    if(data?.ownerUserId!==id||!Number.isSafeInteger(rev)||rev<0||!isValidNamedMotionPresets(data.namedMotionPresets))throw Object.assign(new Error('A fiókbeállítás nem igazolható.'),{code:'PREFERENCES_OWNER_CHANGED'});
    owner=id;revision=rev;items=normalizeNamedMotionPresets(data.namedMotionPresets);ready=true;report(items.length?`${items.length} saját minta.`:'Még nincs saját animációmintád.');
  }catch(error){if(ticket===generation&&current())fail(error);}finally{if(ticket===generation){busy=false;if(current())redraw();}}
 }
 async function persist(next,prefer){
  if(!ready||busy||disabled||!current())return false;
  if(!isValidNamedMotionPresets(next)){report('Érvénytelen név, ismétlődő minta vagy túl hosszú lista.');return false;}
  const ticket=++generation,loadedOwner=owner,loadedRevision=revision;busy=true;redraw();report('A saját minták mentése…');
  try{
   if(await sessionOwner()!==loadedOwner)throw Object.assign(new Error('A fiók megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});
   if(ticket!==generation||!current())return false;
   const response=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:loadedOwner,namedMotionPresets:next,baseRevisions:{namedMotionPresets:loadedRevision}})});
   if(ticket!==generation||!current())return false;
   const data=response?.data,rev=data?.revisions?.namedMotionPresets;if(data?.ownerUserId!==loadedOwner||rev!==loadedRevision+1||!isValidNamedMotionPresets(data.namedMotionPresets)||JSON.stringify(data.namedMotionPresets)!==JSON.stringify(next))throw Object.assign(new Error('A minták mentése nem igazolható.'),{code:'PREFERENCES_CONFLICT'});
   items=normalizeNamedMotionPresets(data.namedMotionPresets);revision=rev;pendingImport=null;report('A saját minták elmentve a fiókodhoz. Az oldal változatlan.');name.value='';return true;
  }catch(error){if(current())fail(error);return false;}finally{if(ticket===generation){busy=false;if(current())redraw(prefer);}}
 }
 async function exportLibrary(){
  if(disabled||busy||!ready||!current()||!items.length)return;
  const ticket=++generation;busy=true;redraw();
  try{if(await sessionOwner()!==owner)throw Object.assign(new Error('A fiók megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});if(ticket!==generation||!current())return;pendingImport=null;transferText.value=exportNamedMotionPresetLibrary(items);report('A mentett saját minták exportálva; a JSON másolható.');transferText.focus();transferText.select();}catch(error){if(current())fail(error);}finally{if(ticket===generation){busy=false;if(current())redraw();}}
 }
 function previewImport(){
  if(disabled||busy||!ready||!current())return;pendingImport=null;
  try{if(!globalThis.crypto?.randomUUID)throw new Error('A biztonságos mintaazonosító nem érhető el.');const imported=importNamedMotionPresetLibrary(transferText.value);const next=planNamedMotionPresetImport(items,imported,()=> 'motion-'+globalThis.crypto.randomUUID());pendingImport={owner,revision,next};report(`${imported.length} minta hozzáadható; még nincs mentve. A meglévő minták nem módosulnak.`);}catch(error){report(error.message);}redraw();
 }
 async function applyImport(){
  const pending=pendingImport;if(!pending||disabled||busy||!ready||!current()||pending.owner!==owner||pending.revision!==revision)return;
  if(await persist(pending.next,pending.next.at(-1)?.id)){transferText.value='';redraw();}
 }
 async function saveCurrent(){
  if(!ready||busy||disabled||!current())return;
  try{const timeline=readDraft?.();if(!timeline)throw new Error('Előbb hozz létre egy érvényes helyi idővonalat.');const label=name.value.trim();if(!label)throw new Error('Adj nevet a mintának.');if(!globalThis.crypto?.randomUUID)throw new Error('Ez a böngésző nem támogatja a biztonságos mintaazonosítót.');const id='motion-'+globalThis.crypto.randomUUID();await persist([...items,{id,label,timeline}],id);}catch(error){report(error.message);}
 }
 async function duplicateSelected(){
  const item=selected(),label=name.value.trim();if(!item||!ready||busy||disabled||!current())return;
  try{
   if(!globalThis.crypto?.randomUUID)throw new Error('Ez a böngésző nem támogatja a biztonságos mintaazonosítót.');
   const next=planNamedMotionPresetDuplicate(items,item.id,label,()=> 'motion-'+globalThis.crypto.randomUUID());
   await persist(next,next.at(-1).id);
  }catch(error){report(error.message);}
 }
 async function loadSelected(){
  const item=selected();if(!item||!ready||busy||disabled||!current())return;
  const ticket=++generation;busy=true;redraw();try{if(await sessionOwner()!==owner)throw Object.assign(new Error('A fiók megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});if(ticket!==generation||!current())return;onLoad(structuredClone(item.timeline));report('A minta a helyi idővonalba került; még nincs alkalmazva.');}catch(error){if(current())fail(error);}finally{if(ticket===generation){busy=false;if(current())redraw(item.id);}}
 }
 async function renameSelected(){const item=selected(),label=name.value.trim();if(!item||!ready||busy||disabled||!current())return;if(!label){report('Adj új nevet a kijelölt mintának.');return;}await persist(items.map(x=>x.id===item.id?{...x,label}:x),item.id);}
 async function replaceSelected(){const item=selected();if(!item||!ready||busy||disabled||!current())return;try{const timeline=readDraft?.();if(!timeline)throw new Error('Előbb hozz létre egy érvényes helyi idővonalat.');await persist(items.map(x=>x.id===item.id?{...x,timeline}:x),item.id);}catch(error){report(error.message);}}
 async function removeSelected(){const item=selected();if(!item||!ready||busy||disabled||!current())return;await persist(items.filter(x=>x.id!==item.id),'');}
 details.addEventListener('toggle',()=>{if(details.open&&!ready&&!busy)void loadAccount();});
 content.append(help,list,name,row,transfer,status);details.append(content);
 // The panel is attached after construction; loading remains explicit.
 list.disabled=name.disabled=save.disabled=duplicate.disabled=load.disabled=rename.disabled=replace.disabled=remove.disabled=true;refresh.disabled=disabled||!expectedOwner;transferText.disabled=exportAll.disabled=inspectImport.disabled=commitImport.disabled=true;if(!expectedOwner)report('Jelentkezz be, majd töltsd újra a szerkesztőt a saját mintákhoz.');
 return details;
}
