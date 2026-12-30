// Canonical read/patch planner. The caller supplies the existing registry,
// typed normalizer and responsive source resolver; no parallel style store.
import {INSPECTOR_COPY_GROUP_IDS} from '../core/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1';
export {INSPECTOR_COPY_GROUP_IDS};
function groupProperties(group,properties){
 if(!INSPECTOR_COPY_GROUP_IDS.includes(group)||!Array.isArray(properties))return [];
 const keys=new Set();
 return properties.filter(p=>p?.group===group&&p.responsive===true&&p.command==='responsive.set'&&typeof p.id==='string'&&typeof p.key==='string'&&!['__proto__','prototype','constructor'].includes(p.key)&&!keys.has(p.key)&&keys.add(p.key));
}
export function inspectorGroupCopyOptions(groups,properties){
 return (Array.isArray(groups)?groups:[]).filter(g=>groupProperties(g.id,properties).length).map(g=>({id:g.id,label:g.label}));
}
export function captureInspectorPropertyGroup(group,properties,{readValue,normalize,isRelevant=()=>true}={}){
 const entries=[];
 for(const p of groupProperties(group,properties)){
  if(!isRelevant(p))continue;
  const raw=readValue(p);if(raw===undefined||raw===null||raw==='')continue;
  try{const value=normalize(p,raw);if(typeof value==='string'&&value.length<=2048)entries.push(Object.freeze({id:p.id,key:p.key,value}))}catch{/* legacy invalid values are not copied */}
 }
 return Object.freeze({group,entries:Object.freeze(entries)});
}
export function planInspectorGroupPaste(snapshot,properties,{normalize,isRelevant=()=>true}={}){
 const group=snapshot?.group,known=new Map(groupProperties(group,properties).map(p=>[p.id,p]));
 const entries=Array.isArray(snapshot?.entries)?snapshot.entries:[];
 const patch={},skipped=[],seen=new Set();
 for(const entry of entries.slice(0,128)){
  const p=known.get(entry?.id);
  if(!p||p.key!==entry.key||seen.has(p.key)||!isRelevant(p)||typeof entry.value!=='string'||entry.value.length>2048){skipped.push(String(entry?.id||''));continue}
  try{patch[p.key]=normalize(p,entry.value);seen.add(p.key)}catch{skipped.push(p.id)}
 }
 return {patch,skipped,valid:Object.keys(patch).length>0};
}
export function renderInspectorGroupCopy({options,selected,open=false,sourceLabel,targetLabel,copyCount=0,clipboardLabel='',pasteCount=0,skipped=0,previewRows=[],copyDisabled=false,pasteDisabled=false,onOpen,onSelect,onCopy,onPaste}){
 const section=document.createElement('details');section.id='inspectorGroupCopy';section.className='inspector-group-copy';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Tulajdonságcsoport másolása';section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen(section.open)};
 const description=document.createElement('small');description.textContent='Csak a kiválasztott csoport érvényes beállításait másolja. A beillesztés a cél szerkesztett töréspontjára ír; a szűkebb nézetek örökölhetik.';section.append(description);
 const label=document.createElement('label');label.htmlFor='inspectorGroupCopySelect';label.textContent='Másolandó csoport';
 const select=document.createElement('select');select.id='inspectorGroupCopySelect';
 for(const item of options){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;select.append(option)}
 select.value=selected;select.disabled=!options.length;select.onchange=()=>onSelect(select.value);section.append(label,select);
 const copy=document.createElement('button');copy.type='button';copy.id='inspectorGroupCopyButton';copy.textContent='Csoport másolása ('+copyCount+')';copy.disabled=copyDisabled||!copyCount;copy.title='Forrás stílusnézet: '+sourceLabel;copy.onclick=onCopy;section.append(copy);
 const receipt=document.createElement('small');receipt.id='inspectorGroupCopyReceipt';receipt.setAttribute('role','status');receipt.textContent=clipboardLabel?(clipboardLabel+' · cél: '+targetLabel+(skipped?' · '+skipped+' nem alkalmazható mező':'')):'Nincs másolt csoport.';section.append(receipt);
 const preview=renderPropertyGroupPatchPreview(previewRows,'inspectorGroupPatchPreview');if(preview)section.append(preview);
 const paste=document.createElement('button');paste.type='button';paste.id='inspectorGroupPasteButton';paste.textContent='Másolt csoport beillesztése ('+pasteCount+')';paste.disabled=pasteDisabled||!pasteCount;paste.onclick=onPaste;section.append(paste);
 return section;
}

// Pure presentation-only diff. It explains the authored target values, not
// guessed computed CSS defaults. Even equal inherited values create an override.
export function inspectorGroupPatchPreview(patch,properties,readCurrent){
 const known=new Map((Array.isArray(properties)?properties:[]).filter(p=>p?.responsive&&p.command==='responsive.set').map(p=>[p.key,p]));
 const format=(property,value)=>{
  if(value===undefined||value===null||value==='')return 'Alapértelmezett';
  if(property.type==='asset')return value==='none'?'Nincs':'Médiatár-kép';
  if(property.type==='font'&&String(value).startsWith('media:'))return 'Saját font';
  return String(value).slice(0,512);
 };
 return Object.entries(patch??{}).flatMap(([key,value])=>{
  const property=known.get(key);if(!property)return [];
  const current=readCurrent(property)||{},same=String(current.value??'')===String(value);
  return [{id:property.id,label:property.label,from:format(property,current.value),to:format(property,value),origin:current.own?'Saját érték':current.value!==undefined?'Örökölt / alapstílus':'Alapértelmezett',effect:same?(current.own?'Azonos saját érték':'Azonos megjelenés, új saját érték'):'Új saját érték'}];
 });
}
export function renderPropertyGroupPatchPreview(rows,id){
 if(!Array.isArray(rows)||!rows.length)return null;
 const details=document.createElement('details');details.id=id;details.className='property-group-patch-preview';
 const summary=document.createElement('summary');summary.textContent='Érintett mezők előnézete ('+rows.length+')';details.append(summary);
 const list=document.createElement('ul');
 for(const item of rows){const row=document.createElement('li');row.dataset.previewPropertyId=item.id;const title=document.createElement('strong');title.textContent=item.label;const value=document.createElement('span');value.textContent=item.from+' → '+item.to;const note=document.createElement('small');note.textContent=item.origin+' · '+item.effect;row.append(title,value,note);list.append(row)}
 details.append(list);return details;
}
