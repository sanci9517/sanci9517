import {renderPropertyGroupPatchPreview} from './inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';
export function renderNamedStylePresets({items,selected,open=false,name='',scopeLabel='',sourceCount=0,sourceSkipped=0,applyCount=0,applySkipped=0,previewRows=[],ready=false,busy=false,editable=false,status='',allScopesOpen=false,allScopesPlan=null,onAllScopesOpen,onApplyAllScopes,transferOpen=false,importPreview=[],onTransferOpen,onExport,onImportFile,onImportApply,onImportCancel,onOpen,onSelect,onName,onSave,onRename,onDuplicate,onReplace,onDelete,onApply}){
 const panel=document.createElement('details');panel.id='inspectorNamedStylePresets';panel.className='inspector-group-copy inspector-named-property-presets';panel.open=open;
 const summary=document.createElement('summary');summary.textContent='Saját megjelenésminták ('+items.length+'/8)';panel.append(summary);summary.addEventListener('click',()=>{if(panel.isConnected)onOpen?.(!panel.open)});panel.ontoggle=()=>{if(panel.isConnected)onOpen(panel.open)};
 const small=text=>{const el=document.createElement('small');el.textContent=text;panel.append(el);return el};
 small('Színek, tipográfia, keret, árnyék és vizuális effektek együtt. Csak az aktuális szerkesztett töréspont értékei: nem ment méretet, pozíciót, térközt, elrendezést, tartalmat vagy webhelyfüggő hivatkozást.');
 const label=document.createElement('label');label.htmlFor='stylePresetLibrarySelect';label.textContent='Mentett megjelenésminta';
 const select=document.createElement('select');select.id='stylePresetLibrarySelect';select.disabled=!ready||busy||!items.length;
 if(!items.length){const option=document.createElement('option');option.value='';option.textContent='Nincs saját megjelenésminta';select.append(option)}
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.entries.length+' mező';select.append(option)}
 select.value=selected;select.onchange=()=>onSelect(select.value);panel.append(label,select);
 small('Forrás: '+scopeLabel+' · '+sourceCount+' menthető mező'+(sourceSkipped?' · '+sourceSkipped+' kihagyott mező':''));
 const nameLabel=document.createElement('label');nameLabel.htmlFor='stylePresetLibraryName';nameLabel.textContent='Minta neve';
 const input=document.createElement('input');input.type='text';input.id='stylePresetLibraryName';input.maxLength=60;input.value=name;input.disabled=!ready||busy;nameLabel.append(input);panel.append(nameLabel);
 const makeButton=(id,text,disabled,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.disabled=disabled;b.onclick=fn;panel.append(b);return b};
 const save=makeButton('saveNamedStylePreset','Aktuális megjelenés mentése',!ready||busy||!sourceCount||!name.trim(),onSave);
 const rename=makeButton('renameNamedStylePreset','Átnevezés',!ready||busy||!selected||!name.trim(),onRename);
 const duplicate=makeButton('duplicateNamedStylePreset','Duplikálás',!ready||busy||!selected||!name.trim(),onDuplicate);
 input.oninput=()=>{onName(input.value);save.disabled=!ready||busy||!sourceCount||!input.value.trim();rename.disabled=duplicate.disabled=!ready||busy||!selected||!input.value.trim()};
 makeButton('replaceNamedStylePreset','Minta frissítése az aktuális megjelenéssel',!ready||busy||!selected||!sourceCount,onReplace);
 makeButton('deleteNamedStylePreset','Minta törlése',!ready||busy||!selected,onDelete);
 small('Cél: '+scopeLabel+' · '+applyCount+' alkalmazható mező'+(applySkipped?' · '+applySkipped+' nem kompatibilis':'')+'. A meglévő, nem érintett mezők változatlanok.');
 const preview=renderPropertyGroupPatchPreview(previewRows,'namedStylePresetPatchPreview');if(preview)panel.append(preview);
 makeButton('applyNamedStylePreset','Megjelenés alkalmazása ('+applyCount+')',!ready||busy||!editable||!selected||!applyCount,onApply);
 const all=document.createElement('details');all.id='namedStylePresetAllScopes';all.className='named-property-preset-transfer';all.open=allScopesOpen;
 const allSummary=document.createElement('summary');allSummary.textContent='Megjelenés egységesítése minden törésponton';all.append(allSummary);
 all.ontoggle=()=>{if(all.isConnected)onAllScopesOpen?.(all.open)};
 const allHelp=document.createElement('small');allHelp.textContent='A minta kompatibilis vizuális mezői minden felsorolt saját törésponton felülírásra kerülnek. A többi érték változatlan. Egyetlen Visszavonás; az alkalmazás megerősítést kér.';all.append(allHelp);
 const targets=allScopesPlan?.targets??[],count=targets.reduce((sum,t)=>sum+t.rows.length,0),skipped=targets.reduce((sum,t)=>sum+t.skipped.length,0),statusLabel=document.createElement('small');statusLabel.id='namedStyleAllScopesStatus';statusLabel.textContent=targets.length+' töréspont · '+count+' mező'+(skipped?' · '+skipped+' kihagyás':'')+(targets.length&&!allScopesPlan?.valid?' · Nem kompatibilis minden célon':'');all.append(statusLabel);
 for(const [index,target] of targets.entries()){const row=document.createElement('section'),title=document.createElement('strong');title.textContent=target.label+' · '+target.rows.length+' mező';row.append(title);const preview=renderPropertyGroupPatchPreview(target.rows,'namedStyleAllScope-'+index);if(preview)row.append(preview);all.append(row)}
 const allApply=document.createElement('button');allApply.type='button';allApply.id='applyNamedStylePresetAllScopes';allApply.textContent='Alkalmazás minden töréspontra ('+targets.length+')';allApply.disabled=!ready||busy||!editable||!selected||!allScopesPlan?.valid;allApply.onclick=onApplyAllScopes;all.append(allApply);panel.append(all);

 const transfer=document.createElement('details');transfer.id='namedStylePresetTransfer';transfer.className='named-property-preset-transfer';transfer.open=transferOpen;
 const transferSummary=document.createElement('summary');transferSummary.textContent='Megjelenésminták exportja / importja';transfer.append(transferSummary);
 transfer.ontoggle=()=>{if(transfer.isConnected)onTransferOpen?.(transfer.open)};
 const help=document.createElement('small');help.textContent='Csak a hordozható értékek kerülnek a fájlba. Az import előnézet után, új azonosítókkal ad hozzá; meglévő mintát nem ír felül.';transfer.append(help);
 const download=document.createElement('button');download.id='exportNamedStylePresets';download.type='button';download.textContent='Megjelenésminták letöltése (JSON)';download.disabled=!ready||busy||!items.length;download.onclick=onExport;transfer.append(download);
 const fileLabel=document.createElement('label');fileLabel.htmlFor='importNamedStylePresetsFile';fileLabel.textContent='Importálandó JSON megjelenésmintafájl';
 const file=document.createElement('input');file.id='importNamedStylePresetsFile';file.type='file';file.accept='.json,application/json';file.disabled=!ready||busy;file.onchange=()=>{const chosen=file.files?.[0];if(chosen)onImportFile?.(chosen)};fileLabel.append(file);transfer.append(fileLabel);
 const importBox=document.createElement('div');importBox.id='namedStylePresetImportPreview';importBox.setAttribute('aria-live','polite');
 if(importPreview.length){const heading=document.createElement('small');heading.textContent=importPreview.length+' új megjelenésminta az előnézetben';importBox.append(heading);const list=document.createElement('ul');for(const item of importPreview){const row=document.createElement('li');row.textContent=item.label+' · '+item.count+' mező';list.append(row)}importBox.append(list)}
 transfer.append(importBox);
 for(const [id,text,handler] of [['applyNamedStylePresetsImport','Ellenőrzött megjelenésminták hozzáadása',onImportApply],['cancelNamedStylePresetsImport','Importelőnézet elvetése',onImportCancel]]){const button=document.createElement('button');button.type='button';button.id=id;button.textContent=text;button.disabled=!ready||busy||!importPreview.length;button.onclick=handler;transfer.append(button)}
 panel.append(transfer);
 const receipt=small(status||(ready?'Személyes fiókkönyvtár, a webhelyektől független.':'A személyes megjelenéskönyvtár nem érhető el.'));receipt.id='namedStylePresetStatus';receipt.setAttribute('role','status');
 return panel;
}

export function renderNamedStyleMultiApply({items,selected,open=false,ready=false,busy=false,targetLabel='',targets=[],onOpen,onSelect,onApply}){
 const section=document.createElement('details');section.id='inspectorNamedStyleMultiApply';section.className='inspector-group-copy inspector-named-property-presets';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Saját megjelenésminta a kijelölésre';section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen(section.open)};
 const description=document.createElement('small');description.textContent='Csak a szerkesztett töréspont vizuális mezői. Minden kijelölt elemnek alkalmazhatónak kell lennie; egy Visszavonás állítja vissza.';section.append(description);
 const label=document.createElement('label');label.htmlFor='stylePresetMultiSelect';label.textContent='Mentett megjelenésminta';
 const select=document.createElement('select');select.id='stylePresetMultiSelect';select.disabled=!ready||busy||!items.length;
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.entries.length+' mező';select.append(option)}
 select.value=selected;select.onchange=()=>onSelect(select.value);section.append(label,select);
 const valid=targets.filter(t=>t.valid),count=valid.reduce((sum,t)=>sum+t.rows.length,0),skipped=targets.reduce((sum,t)=>sum+t.skipped,0),status=document.createElement('small');status.id='namedStylePresetMultiStatus';status.setAttribute('role','status');status.textContent=targetLabel+' · '+valid.length+'/'+targets.length+' alkalmazható elem · '+count+' mező'+(skipped?' · '+skipped+' nem kompatibilis':'');section.append(status);
 const preview=document.createElement('details');preview.id='namedStylePresetMultiPreview';preview.className='property-group-patch-preview';
 const previewSummary=document.createElement('summary');previewSummary.textContent='Kijelölt elemek előnézete ('+targets.length+')';preview.append(previewSummary);
 for(const target of targets.slice(0,8)){const row=document.createElement('section'),title=document.createElement('strong');title.textContent=target.label+' · '+(target.valid?target.rows.length+' mező':'Nem alkalmazható');row.append(title);if(target.rows.length){const list=renderPropertyGroupPatchPreview(target.rows,'namedStylePresetMultiNode-'+target.index);if(list)row.append(list)}preview.append(row)}
 if(targets.length>8){const rest=document.createElement('small');rest.textContent=(targets.length-8)+' további elem, a fenti teljes darabszám tartalmazza őket.';preview.append(rest)}
 section.append(preview);
 const apply=document.createElement('button');apply.type='button';apply.id='applyNamedStylePresetMultiple';apply.textContent='Megjelenés alkalmazása ('+count+' mező)';apply.disabled=!ready||busy||!selected||!targets.length||valid.length!==targets.length;apply.onclick=onApply;section.append(apply);
 return section;
}
