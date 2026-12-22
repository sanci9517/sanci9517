import {createCompositionInputs} from './composition-inputs.js?v=20261202-editor-feature-batch-v1';
/* Inspector-only controls for canonical static content. All edits call the command API. */
import {createElementContent,normalizeElementContent,isStructuredType,malformedElementContentRowIndexes,ORDERED_LIST_MARKERS,UNORDERED_LIST_MARKERS,DISCLOSURE_INITIAL_MODES} from '../core/element-content.js?v=20261222-res013-font-registry-v1';
import { CAROUSEL_ROTATION_SECONDS } from '../core/carousel-rotation.js?v=20261222-res013-font-registry-v1';
const focusRequests=new WeakMap();
const typeLabels={list:'Lista',table:'Táblázat',tabs:'Fülek',accordion:'Lenyitható blokkok',gallery:'Galéria',carousel:'Tartalom-carousel'};
function recoverAndRestoreFocus(section,nodeId,button,update){
 const doc=section.ownerDocument;
 if(!doc)return update();
 const ownedFocus=doc.activeElement===button;
 const request=ownedFocus?{}:null;
 if(request)focusRequests.set(doc,request);
 const result=update();
 const schedule=doc.defaultView?.requestAnimationFrame?.bind(doc.defaultView);
 if(result===false||!request||section.isConnected||!schedule)return result;
 schedule(()=>{
  if(focusRequests.get(doc)!==request||doc.activeElement!==doc.body)return;
  const current=[...doc.querySelectorAll('#inspectorBody .structured-inspector')].find(view=>view.dataset.nodeId===nodeId);
  const target=current?.querySelector('.structured-item .structured-input input:not(:disabled),.structured-item .structured-input textarea:not(:disabled)');
  if(target?.getClientRects().length)target.focus({preventScroll:true});
 });
 return result;
}
export function renderStructuredInspector(node,update,{pending=()=>{},updateProperties=()=>false}={}){
 const composition=createCompositionInputs(pending);
 if(!isStructuredType(node.type))return null;
 const hasSavedContent=Object.hasOwn(node.props||{},'contentModel');
 const savedModel=hasSavedContent?node.props.contentModel:null;
 const malformedRows=hasSavedContent?malformedElementContentRowIndexes(node.type,savedModel):[];
 if(malformedRows.length){
  let normalized;try{normalized=normalizeElementContent(node.type,savedModel)}catch{normalized=null}
  if(normalized){
   const section=document.createElement('section');section.className='structured-inspector';section.dataset.nodeId=node.id;
   const title=document.createElement('h3');title.textContent=typeLabels[node.type];section.append(title);
   const warning=document.createElement('p');warning.className='property-validation structured-inspector-error';warning.setAttribute('role','alert');
   warning.textContent=`A mentett ismétlődő tartalom ${malformedRows.map(index=>index+1).join(', ')}. sora nem támogatott adatformátumú. Javítás előtt a többi mező is zárolva marad, hogy egy mentés se törölje csendben ezeket az adatokat.`;section.append(warning);
   const collectionKey=node.type==='table'?'rows':'items';
   const repair=document.createElement('button');repair.type='button';repair.className='structured-action';repair.dataset.structuredAction='repair-invalid-rows';repair.dataset.inspectorCommand='element.update';repair.dataset.inspectorKey=`props.contentModel.${collectionKey}`;repair.textContent='Hibás sorok cseréje alapértékre';repair.disabled=Boolean(node.locked);
   repair.onclick=()=>{
    if(repair.disabled)return;
    const defaults={list:()=>'',table:()=>Array.from({length:normalized.rows[0].length},(_,index)=>`Oszlop ${index+1}`),tabs:()=>({label:'Új fül',content:'Írd ide a tartalmat'}),accordion:()=>({label:'Új kérdés',content:'Írd ide a választ'}),gallery:()=>({src:'',alt:'',caption:''}),carousel:()=>({label:'Új dia',content:'Írd ide a tartalmat',src:'',alt:''})};
    const bad=new Set(malformedRows),rows=normalized[collectionKey].map((item,index)=>bad.has(index)?defaults[node.type]():item);
    recoverAndRestoreFocus(section,node.id,repair,()=>update(normalizeElementContent(node.type,{...normalized,[collectionKey]:rows})));
   };
   section.append(repair);return section;
  }
 }
 let model;try{model=normalizeElementContent(node.type,hasSavedContent?node.props.contentModel:createElementContent(node.type))}
 catch{
  // Never turn a malformed persisted model into defaults during an unrelated
  // edit. Keep the damaged content visible as a read-only warning until the
  // user explicitly chooses the destructive recovery action.
  const section=document.createElement('section');section.className='structured-inspector';section.dataset.nodeId=node.id;
  const title=document.createElement('h3');title.textContent=typeLabels[node.type];section.append(title);
  const warning=document.createElement('p');warning.className='property-validation structured-inspector-error';warning.setAttribute('role','alert');
  warning.textContent='A mentett tartalom hibás vagy nem támogatott formátumú. Az adatvesztés elkerülésére a mezők zárolva vannak.';section.append(warning);
  const reset=document.createElement('button');reset.type='button';reset.className='structured-action';reset.dataset.structuredAction='reset-invalid';reset.textContent='Alapértelmezett tartalom visszaállítása';reset.disabled=Boolean(node.locked);
  reset.onclick=()=>{if(!reset.disabled)recoverAndRestoreFocus(section,node.id,reset,()=>update(createElementContent(node.type)));};section.append(reset);
  return section;
 }
 const section=document.createElement('section');section.className='structured-inspector';section.dataset.nodeId=node.id;
 const route=(control,key)=>{control.dataset.inspectorCommand='element.update';control.dataset.inspectorKey='props.contentModel.'+key;return control;};
 const title=document.createElement('h3');title.textContent=typeLabels[node.type];section.append(title);
 const help=document.createElement('p');help.className='structured-inspector-help';
 help.textContent='A változtatások piszkozatban maradnak. A publikus oldal csak külön publikálás után frissül.';section.append(help);
 const save=(next,options)=>{
  const normalized=normalizeElementContent(node.type,next),result=update(normalized,options);
  if(result!==false)model=normalized;
  return result;
 };
 const structural=(next,target)=>save(next)===false?null:target;
 const action=(key,label,fn,disabled=false,kind='')=>{
  const button=route(document.createElement('button'),key);button.type='button';button.className='structured-action';button.textContent=label;button.disabled=Boolean(node.locked||disabled);
  if(kind)button.dataset.structuredAction=kind;
  button.onclick=()=>{
   if(button.disabled)return;
   const doc=section.ownerDocument,ownedFocus=doc.activeElement===button,request={};focusRequests.set(doc,request);
   const target=fn();
   if(!ownedFocus||!target||section.isConnected)return;
   const current=[...doc.querySelectorAll('#inspectorBody .structured-inspector')].find(view=>view.dataset.nodeId===node.id);
   if(!current)return;
   // Bind to the exact replacement view. A newer action, selection or render
   // invalidates the request, even when it selects the same node again.
   requestAnimationFrame(()=>{
    if(focusRequests.get(doc)!==request||!current.isConnected||doc.activeElement!==doc.body||current.closest('#rightDock')?.classList.contains('closed'))return;
    const row=current.querySelectorAll('.structured-item')[target.row];
    const moves=[...(row?.querySelectorAll('[data-structured-action="up"]:not(:disabled),[data-structured-action="down"]:not(:disabled)')||[])];
    const preferred=moves.find(move=>move.dataset.structuredAction===target.action);
    const field=row?.querySelectorAll('.structured-input input:not(:disabled),.structured-input textarea:not(:disabled)')[target.col??0];
    const control=(target.action?(preferred||moves[0]||field):field);
    if(control?.getClientRects().length)control.focus({preventScroll:false});
   });
  };return button;
 };
 const input=(key,name,value,onChange,multi=false,maxLength=500)=>{
  const label=route(document.createElement('label'),key);label.className='field structured-input';
  const caption=document.createElement('span');caption.textContent=name;
  const editor=document.createElement(multi?'textarea':'input');editor.value=value??'';editor.disabled=Boolean(node.locked);editor.maxLength=maxLength;editor.setAttribute('aria-label',name);
  label.append(caption,editor,composition.attach(editor,onChange));return label;
 };
 if(['table','tabs','accordion','gallery','carousel'].includes(node.type)){
  const accessibleName=input('ariaLabel','Akadálymentes elnevezés',typeof node.props?.ariaLabel==='string'?node.props.ariaLabel:'',(value,options)=>updateProperties({ariaLabel:value},options),false,160);
  accessibleName.dataset.inspectorKey='props.ariaLabel';
  section.append(accessibleName);
 }
 if(node.type==='accordion'){
  for(const [key,name,checked] of [
   ['singleOpen','Egyszerre csak egy nyitott rész',node.props?.singleOpen===true],
   ['openFirst','Első rész kezdetben nyitva',node.props?.openFirst===undefined||node.props.openFirst===true]
  ]){
   const field=document.createElement('label');field.dataset.inspectorCommand='element.update';field.dataset.inspectorKey=`props.${key}`;field.className='inspector-toggle';
   const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=checked;checkbox.disabled=Boolean(node.locked);checkbox.setAttribute('aria-label',name);
   checkbox.onchange=()=>{if(checkbox.disabled||updateProperties({[key]:checkbox.checked})===false)checkbox.checked=checked;};
   field.append(checkbox,document.createTextNode(name));section.append(field);
  }
 }
 // Options are ordinary draft commands; keep the controls mounted during
 // a change so keyboard and touch users do not lose their Inspector focus.
 const toggleModel=(key,name,defaultValue=false)=>{
  const field=route(document.createElement('label'),key);field.className='inspector-toggle';
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.disabled=Boolean(node.locked);
  checkbox.setAttribute('aria-label',name);checkbox.checked=model[key]===undefined?defaultValue:model[key]===true;
  checkbox.onchange=()=>{if(checkbox.disabled||save({...model,[key]:checkbox.checked},{render:false})===false)checkbox.checked=model[key]===undefined?defaultValue:model[key]===true;};
  field.append(checkbox,document.createTextNode(name));section.append(field);
 };
 if(node.type==='accordion'){
  const field=route(document.createElement('label'),'initialDisclosureMode');field.className='field structured-input';
  const caption=document.createElement('span');caption.textContent='Kezdő nyitási mód';
  const select=document.createElement('select');select.disabled=Boolean(node.locked);select.setAttribute('aria-label',caption.textContent);
  for(const [value,title] of Object.entries(DISCLOSURE_INITIAL_MODES)){const option=document.createElement('option');option.value=value;option.textContent=title;select.append(option);}
  select.value=model.initialDisclosureMode??'fallback';select.onchange=()=>{if(select.disabled||save({...model,initialDisclosureMode:select.value},{render:false})===false)select.value=model.initialDisclosureMode??'fallback';};
  field.append(caption,select);section.append(field);
  const help=document.createElement('small');help.className='structured-inspector-help';help.textContent='Részenkénti módban a megjelölt részek nyílnak meg. Egyszerre csak egy nyitott rész esetén a sorrend szerinti első megjelölt nyílik; a többi választás megmarad. Az első rész kapcsolója csak a másik módban érvényes.';section.append(help);
 }
 if(node.type==='table'){
  section.append(input('caption','Táblázat címe',model.caption??'',(value,options)=>save({...model,caption:value},{...options,render:false}),false,500));
  toggleModel('rowHeader','Az első oszlop sorfejléc');
  toggleModel('sortable','Rendezhető oszlopok');
 }
 if(node.type==='tabs'){
  for(const [key,name,defaultValue,options] of [
   ['tabActivation','Billentyűzetes fülváltás','automatic',[['automatic','Automatikus – nyilakkal vált'],['manual','Kézi – nyilak, majd Enter vagy Szóköz']]],
   ['tabOrientation','Fülek elrendezése','horizontal',[['horizontal','Vízszintes'],['vertical','Függőleges']]]
  ]){
   const field=route(document.createElement('label'),key);field.className='field structured-input';
   const caption=document.createElement('span');caption.textContent=name;
   const select=document.createElement('select');select.disabled=Boolean(node.locked);select.setAttribute('aria-label',name);
   for(const [value,title] of options){const option=document.createElement('option');option.value=value;option.textContent=title;select.append(option);}
   select.value=model[key]??defaultValue;select.onchange=()=>{if(select.disabled||save({...model,[key]:select.value},{render:false})===false)select.value=model[key]??defaultValue;};
   field.append(caption,select);section.append(field);
  }
 }
 if(node.type==='carousel'){
  toggleModel('slidePicker','Közvetlen diaválasztó');
  toggleModel('wrapNavigation','Körkörös lapozás',true);
  toggleModel('autoRotate','Automatikus lapozás');
  const field=route(document.createElement('label'),'rotationSeconds');field.className='field structured-input';
  const caption=document.createElement('span');caption.textContent='Lapozási időköz';
  const select=document.createElement('select');select.disabled=Boolean(node.locked);select.setAttribute('aria-label',caption.textContent);
  for(const value of CAROUSEL_ROTATION_SECONDS){const option=document.createElement('option');option.value=value;option.textContent=value+' mp';select.append(option)}
  select.value=model.rotationSeconds??'8';select.onchange=()=>{if(select.disabled||save({...model,rotationSeconds:select.value},{render:false})===false)select.value=model.rotationSeconds??'8'};
  field.append(caption,select);section.append(field);

 }
 const tools=document.createElement('div');tools.className='structured-actions';
 if(node.type==='list'){
  const ordered=route(document.createElement('label'),'ordered');ordered.className='inspector-toggle';
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=model.ordered;checkbox.disabled=Boolean(node.locked);
  checkbox.onchange=()=>{if(save({...model,ordered:checkbox.checked})===false)checkbox.checked=model.ordered;};
  ordered.append(checkbox,document.createTextNode('Számozott lista'));section.append(ordered);
  for(const [key,name,options,defaultValue] of [['orderedMarker','Számozott lista jelölése',ORDERED_LIST_MARKERS,'decimal'],['unorderedMarker','Felsorolás jelölése',UNORDERED_LIST_MARKERS,'disc']]){
   const field=route(document.createElement('label'),key);field.className='field structured-input';
   const caption=document.createElement('span');caption.textContent=name;
   const select=document.createElement('select');select.disabled=Boolean(node.locked);select.setAttribute('aria-label',name);
   for(const [value,title] of Object.entries(options)){const option=document.createElement('option');option.value=value;option.textContent=title;select.append(option);}
   select.value=model[key]??defaultValue;select.onchange=()=>{if(select.disabled||save({...model,[key]:select.value},{render:false})===false)select.value=model[key]??defaultValue;};
   field.append(caption,select);section.append(field);
  }
  section.append(input('listStart','Kezdősorszám',model.listStart??'',(value,options)=>save({...model,listStart:value},{...options,render:false}),false,4));
  toggleModel('listReversed','Fordított számozás');
  const listHelp=document.createElement('small');listHelp.className='structured-inspector-help';
  listHelp.textContent='A jelölés a választott listatípusban érvényes. Számozott listánál a kezdősorszám 1–9999 lehet; üresen automatikus. Fordított számozásnál a tartalom sorrendje nem változik.';section.append(listHelp);
 }
 if(node.type==='table'){
  const cols=model.rows[0].length;
  tools.append(action('rows','＋ Sor',()=>structural({...model,rows:[...model.rows,Array(cols).fill('')]},{row:model.rows.length}),model.rows.length>=40,'add-row'),
   action('rows','＋ Oszlop',()=>structural({...model,rows:model.rows.map(r=>[...r,''])},{row:0,col:cols}),cols>=12,'add-column'),
   action('rows','− Utolsó oszlop',()=>structural({...model,rows:model.rows.map(r=>r.slice(0,-1))},{row:0,col:cols-2}),cols<=1,'remove-column'));
  section.append(tools);
  model.rows.forEach((row,ri)=>{
   const item=document.createElement('fieldset');item.className='structured-item';const legend=document.createElement('legend');legend.textContent=ri===0?'Fejléc':`Sor ${ri}`;item.append(legend);
   row.forEach((v,ci)=>item.append(input('rows[][]',`Oszlop ${ci+1}`,v,(val,options)=>{const rows=model.rows.map(r=>[...r]);rows[ri][ci]=val;return save({...model,rows},options)})));
   // Keep the table header fixed while allowing data rows to be inserted,
   // rearranged and removed without losing any neighboring cell values.
   item.append(action('rows','＋ Sor alá',()=>{
    const rows=model.rows.map(r=>[...r]);rows.splice(ri+1,0,Array(cols).fill(''));
    return structural({...model,rows},{row:ri+1});
   },model.rows.length>=40,'insert-row'));
   if(ri>0)item.append(
    action('rows','＋ Sor másolata alá',()=>{
     const rows=model.rows.map(r=>[...r]);rows.splice(ri+1,0,[...rows[ri]]);
     return structural({...model,rows},{row:ri+1});
    },model.rows.length>=40,'duplicate-row'),
    action('rows','↑ Sor fel',()=>{
     const rows=model.rows.map(r=>[...r]);[rows[ri-1],rows[ri]]=[rows[ri],rows[ri-1]];
     return structural({...model,rows},{row:ri-1,action:'up'});
    },ri<=1,'up'),
    action('rows','↓ Sor le',()=>{
     const rows=model.rows.map(r=>[...r]);[rows[ri],rows[ri+1]]=[rows[ri+1],rows[ri]];
     return structural({...model,rows},{row:ri+1,action:'down'});
    },ri===model.rows.length-1,'down')
   );
   item.append(action('rows','Sor törlése',()=>structural({...model,rows:model.rows.filter((_,i)=>i!==ri)},{row:Math.min(ri,model.rows.length-2)}),model.rows.length===1||ri===0,'remove-row'));
   section.append(item);
  });
 }else{
  const items=model.items;
  const defaults={list:()=>'',tabs:()=>({label:'Új fül',content:'Írd ide a tartalmat'}),accordion:()=>({label:'Új kérdés',content:'Írd ide a választ'}),gallery:()=>({src:'',alt:'',caption:''}),carousel:()=>({label:'Új dia',content:'Írd ide a tartalmat',src:'',alt:''})};
  tools.append(action('items','＋ Új elem',()=>structural({...model,items:[...model.items,defaults[node.type]()]},{row:model.items.length}),items.length>=40,'add'));
  section.append(tools);
  items.forEach((entry,i)=>{
   const item=document.createElement('fieldset');item.className='structured-item';
   const legend=document.createElement('legend');legend.textContent=`Elem ${i+1}`;item.append(legend);
   const change=(patch,options)=>save({...model,items:model.items.map((v,index)=>index===i?(node.type==='list'?patch:{...v,...patch}):v)},options);
   if(node.type==='list')item.append(input('items[]','Szöveg',entry,(val,options)=>change(val,options),true,800));
   if(['tabs','accordion','carousel'].includes(node.type)){
    item.append(input('items[].label',node.type==='tabs'?'Fül neve':'Cím',entry.label,(val,options)=>change({label:val},options),false,120));
    item.append(input('items[].content','Tartalom',entry.content,(val,options)=>change({content:val},options),true,3000));
   }
   if(['accordion','tabs'].includes(node.type)){
    const field=route(document.createElement('label'),'items[].openInitially');field.className='inspector-toggle';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.disabled=Boolean(node.locked);checkbox.checked=entry.openInitially===true;checkbox.setAttribute('aria-label',node.type==='tabs'?'Kezdő fül':'Kezdetben nyitva');
    checkbox.onchange=()=>{if(checkbox.disabled||change({openInitially:checkbox.checked},{render:false})===false)checkbox.checked=model.items[i]?.openInitially===true;};
    field.append(checkbox,document.createTextNode(node.type==='tabs'?'Kezdő fül (az első megjelölt nyílik meg)':'Kezdetben nyitva'));item.append(field);
   }
   if(node.type==='carousel'){
    item.append(input('items[].src','Kép URL (opcionális)',entry.src,(val,options)=>change({src:val.trim()},options),false,2048));
    item.append(input('items[].alt','Kép leírása',entry.alt,(val,options)=>change({alt:val},options),false,250));
   }
   if(node.type==='gallery'){
    item.append(input('items[].src','Kép URL',entry.src,(val,options)=>change({src:val.trim()},options),false,2048));
    item.append(input('items[].alt','Kép leírása (alt)',entry.alt,(val,options)=>change({alt:val},options),false,250));
    item.append(input('items[].caption','Képaláírás',entry.caption,(val,options)=>change({caption:val},options),false,500));
   }
   const controls=document.createElement('div');controls.className='structured-actions';
   controls.append(
    action('items','↑ Fel',()=>{const copy=[...model.items];[copy[i-1],copy[i]]=[copy[i],copy[i-1]];return structural({...model,items:copy},{row:i-1,action:'up'})},i===0,'up'),
    action('items','↓ Le',()=>{const copy=[...model.items];[copy[i+1],copy[i]]=[copy[i],copy[i+1]];return structural({...model,items:copy},{row:i+1,action:'down'})},i===items.length-1,'down'),
    action('items','＋ Beszúrás alá',()=>{const copy=[...model.items];copy.splice(i+1,0,defaults[node.type]());return structural({...model,items:copy},{row:i+1})},items.length>=40,'insert'),
    action('items','＋ Másolat alá',()=>{const copy=[...model.items];copy.splice(i+1,0,structuredClone(copy[i]));return structural({...model,items:copy},{row:i+1})},items.length>=40,'duplicate'),
    action('items','× Törlés',()=>structural({...model,items:model.items.filter((_,index)=>index!==i)},{row:Math.min(i,model.items.length-2)}),items.length<=1,'remove')
   );item.append(controls);section.append(item);
  });
 }
 const note=document.createElement('small');note.className='structured-inspector-help';note.textContent=node.type==='gallery'?'Publikálás előtt minden képhez URL és képleírás szükséges.':['tabs','accordion','carousel'].includes(node.type)?'Minden címhez tartalom szükséges a publikáláshoz.':'Az elemek sorrendje a publikus oldalon is megmarad.';
 section.append(note);
 return section;
}
