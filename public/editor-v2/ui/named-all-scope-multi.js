import {renderPropertyGroupPatchPreview} from './inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';

// One receipt for every selected target. Detailed fields are lazily mounted
// only after the user expands a target, keeping large selections bounded.
export function renderNamedAllScopeMultiApply({kind,items,selected,open=false,ready=false,busy=false,targets=[],selectionCount,limit,onOpen,onSelect,onApply}){
 const layout=kind==='layout',prefix=layout?'namedLayout':'namedResponsiveStyle',title=layout?'Saját elrendezésminta a kijelölésre':'Saját többnézetes megjelenésminta a kijelölésre';
 const section=document.createElement('details');section.id=layout?'inspectorNamedLayoutMultiApply':'inspectorNamedResponsiveStyleMultiApply';section.className='inspector-group-copy inspector-named-property-presets';section.open=open;
 const summary=document.createElement('summary');summary.textContent=title;section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen?.(section.open)};
 const description=document.createElement('small');description.textContent=(layout?'A tárolók elrendezése változik, a saját méret, pozíció, vizuális megjelenés és tartalom nem.':'Csak a vizuális beállítások módosulnak, a méret, elrendezés és tartalom nem.')+' Minden kiválasztott cél minden szerkesztett töréspontjára. Legfeljebb '+limit+' elem, egy Visszavonás.';section.append(description);
 const label=document.createElement('label');label.htmlFor=prefix+'MultiSelect';label.textContent='Mentett saját minta';const select=document.createElement('select');select.id=label.htmlFor;select.disabled=!ready||busy||!items.length;
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.scopes.length+' töréspont';select.append(option)}select.value=selected;select.onchange=()=>onSelect?.(select.value);section.append(label,select);
 const valid=targets.filter(t=>t.valid),count=valid.reduce((sum,t)=>sum+t.targets.reduce((n,s)=>n+s.rows.length,0),0),scopes=valid.reduce((sum,t)=>sum+t.targets.length,0),overflow=selectionCount>limit;
 const status=document.createElement('small');status.id=prefix+'MultiStatus';status.setAttribute('role','status');status.textContent=overflow?'Túl sok kijelölt elem ('+selectionCount+'). Legfeljebb '+limit+' elem választható.':valid.length+'/'+selectionCount+' alkalmazható elem · '+scopes+' cél töréspont · '+count+' mező. Minden célnak kompatibilisnek kell lennie.';section.append(status);
 const preview=document.createElement('details');preview.id=prefix+'MultiPreview';preview.className='property-group-patch-preview';
 const previewSummary=document.createElement('summary');previewSummary.textContent='Kijelölt elemek előnézete ('+selectionCount+')';preview.append(previewSummary);
 for(const [index,target] of targets.entries()){
  const entry=document.createElement('details');entry.className='named-all-scope-multi-target';entry.dataset.targetNode=target.id;
  const heading=document.createElement('summary');heading.textContent=target.label+' · '+(target.valid?(target.targets.length+' töréspont · '+target.targets.reduce((n,s)=>n+s.rows.length,0)+' mező'):target.blocked?'Zárolt vagy csak olvasható':'Nem kompatibilis');entry.append(heading);
  if(target.valid){
   // Scope headers are available even in the same task as programmatic open.
   // Defer the field diff DOM until the target is opened, but hydrate inside
   // the user activation before the native asynchronous toggle event.
   const parts=target.targets.map(scope=>{const part=document.createElement('section'),name=document.createElement('strong');name.textContent=scope.label+' · '+scope.rows.length+' mező';part.append(name);entry.append(part);return part});
   let hydrated=false;const hydrate=()=>{if(hydrated)return;hydrated=true;for(const [scopeIndex,scope] of target.targets.entries()){const rows=renderPropertyGroupPatchPreview(scope.rows,prefix+'Multi-'+index+'-'+scopeIndex);if(rows)parts[scopeIndex].append(rows)}};
   heading.addEventListener('click',()=>{if(!entry.open)hydrate()});entry.ontoggle=()=>{if(entry.open)hydrate()};
  }
  preview.append(entry);
 }
 if(targets.length)section.append(preview);
 const apply=document.createElement('button');apply.type='button';apply.id=layout?'applyNamedLayoutPresetMultiple':'applyNamedResponsiveStylePresetMultiple';apply.textContent=(layout?'Elrendezés':'Megjelenés')+' alkalmazása minden kijelölt elemre';apply.disabled=!ready||busy||!selected||overflow||selectionCount<2||valid.length!==selectionCount;apply.onclick=onApply;section.append(apply);return section;
}
