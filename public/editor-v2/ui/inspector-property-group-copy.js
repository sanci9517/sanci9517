// Canonical read/patch planner. The caller supplies the existing registry,
// typed normalizer and responsive source resolver; no parallel style store.
export const INSPECTOR_COPY_GROUP_IDS=Object.freeze(['layout','size','spacing','flex','grid','position','typography','background','border','radius','shadow','opacity','transform','filter']);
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
export function renderInspectorGroupCopy({options,selected,open=false,sourceLabel,targetLabel,copyCount=0,clipboardLabel='',pasteCount=0,skipped=0,copyDisabled=false,pasteDisabled=false,onOpen,onSelect,onCopy,onPaste}){
 const section=document.createElement('details');section.id='inspectorGroupCopy';section.className='inspector-group-copy';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Tulajdonságcsoport másolása';section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen(section.open)};
 const description=document.createElement('small');description.textContent='Csak a kiválasztott csoport érvényes beállításait másolja. A beillesztés a cél szerkesztett töréspontjára ír; a szűkebb nézetek örökölhetik.';section.append(description);
 const label=document.createElement('label');label.htmlFor='inspectorGroupCopySelect';label.textContent='Másolandó csoport';
 const select=document.createElement('select');select.id='inspectorGroupCopySelect';
 for(const item of options){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;select.append(option)}
 select.value=selected;select.disabled=!options.length;select.onchange=()=>onSelect(select.value);section.append(label,select);
 const copy=document.createElement('button');copy.type='button';copy.id='inspectorGroupCopyButton';copy.textContent='Csoport másolása ('+copyCount+')';copy.disabled=copyDisabled||!copyCount;copy.title='Forrás stílusnézet: '+sourceLabel;copy.onclick=onCopy;section.append(copy);
 const receipt=document.createElement('small');receipt.id='inspectorGroupCopyReceipt';receipt.setAttribute('role','status');receipt.textContent=clipboardLabel?(clipboardLabel+' · cél: '+targetLabel+(skipped?' · '+skipped+' nem alkalmazható mező':'')):'Nincs másolt csoport.';section.append(receipt);
 const paste=document.createElement('button');paste.type='button';paste.id='inspectorGroupPasteButton';paste.textContent='Másolt csoport beillesztése ('+pasteCount+')';paste.disabled=pasteDisabled||!pasteCount;paste.onclick=onPaste;section.append(paste);
 return section;
}
