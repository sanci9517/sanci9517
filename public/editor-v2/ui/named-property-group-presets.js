import {renderPropertyGroupPatchPreview} from './inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';
// Named preset browser controls; all validation, account writes and Page Model
// mutations are owned by the shared contract and caller.
export function renderNamedPropertyGroupPresets({items,selected,open=false,name='',groupLabel='',sourceCount=0,skipped=0,sourceLabel='',targetLabel='',applyCount=0,applySkipped=0,previewRows=[],busy=false,ready=false,editable=false,status='',canReplace=false,transferOpen=false,importPreview=[],onOpen,onSelect,onName,onSave,onRename,onDuplicate,onDelete,onApply,onReplace,onTransferOpen,onExport,onImportFile,onImportApply,onImportCancel}){
 const section=document.createElement('details');section.id='inspectorNamedPropertyPresets';section.className='inspector-named-property-presets';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Saját hordozható tulajdonságminták ('+items.length+'/8)';section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen(section.open)};
 const description=document.createElement('small');description.textContent='Személyes fiókkönyvtár. A site-specifikus média-, saját font- és tokenhivatkozások nem menthetők. A minta beillesztése a kijelölt stílusnézetre hat.';section.append(description);
 const label=document.createElement('label');label.htmlFor='propertyPresetLibrarySelect';label.textContent='Mentett minta';
 const select=document.createElement('select');select.id='propertyPresetLibrarySelect';select.disabled=!ready||busy||!items.length;
 if(!items.length){const empty=document.createElement('option');empty.textContent='Nincs saját minta';empty.value='';select.append(empty)}
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.entries.length+' mező';select.append(option)}
 select.value=selected;select.onchange=()=>onSelect(select.value);section.append(label,select);
 const source=document.createElement('small');source.textContent=groupLabel+' · '+sourceLabel+': '+sourceCount+' menthető mező'+(skipped?' · '+skipped+' kihagyott site-függő vagy túl hosszú mező':'');section.append(source);
 const nameLabel=document.createElement('label');nameLabel.htmlFor='propertyPresetLibraryName';nameLabel.textContent='Új vagy módosított minta neve';
 const input=document.createElement('input');input.type='text';input.id='propertyPresetLibraryName';input.maxLength=60;input.value=name;input.disabled=!ready||busy;nameLabel.append(input);section.append(nameLabel);
 const makeButton=(id,text,disabled,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.disabled=disabled;b.onclick=fn;section.append(b);return b};
 const save=makeButton('saveNamedPropertyGroupPreset','Aktuális csoport mentése',!ready||busy||!sourceCount||!name.trim(),onSave);
 const rename=makeButton('renameNamedPropertyGroupPreset','Átnevezés',!ready||busy||!selected||!name.trim(),onRename);
 const duplicate=makeButton('duplicateNamedPropertyGroupPreset','Duplikálás',!ready||busy||!selected||!name.trim(),onDuplicate);
 input.oninput=()=>{onName(input.value);save.disabled=!ready||busy||!sourceCount||!input.value.trim();rename.disabled=duplicate.disabled=!ready||busy||!selected||!input.value.trim()};
 makeButton('replaceNamedPropertyGroupPreset','Kijelölt minta frissítése a csoporttal',!ready||busy||!selected||!canReplace,onReplace);
 makeButton('deleteNamedPropertyGroupPreset','Minta törlése',!ready||busy||!selected,onDelete);
 const target=document.createElement('small');target.textContent='Cél: '+targetLabel+' · '+applyCount+' alkalmazható mező'+(applySkipped?' · '+applySkipped+' nem kompatibilis':'');section.append(target);
 const patchPreview=renderPropertyGroupPatchPreview(previewRows,'namedPropertyPresetPatchPreview');if(patchPreview)section.append(patchPreview);
 makeButton('applyNamedPropertyGroupPreset','Minta alkalmazása ('+applyCount+')',!ready||busy||!editable||!selected||!applyCount,onApply);
 const transfer=document.createElement('details');transfer.id='namedPropertyPresetTransfer';transfer.className='named-property-preset-transfer';transfer.open=transferOpen;
 const transferSummary=document.createElement('summary');transferSummary.textContent='Minták exportja / importja';transfer.append(transferSummary);
 transfer.ontoggle=()=>{if(transfer.isConnected)onTransferOpen?.(transfer.open)};
 const transferHelp=document.createElement('small');transferHelp.textContent='Az export kizárólag saját hordozható értékcsomagokat tartalmaz. Az import előnézetet ad, és külön jóváhagyással, új azonosítókkal ad hozzá; meglévő mintát nem ír felül.';transfer.append(transferHelp);
 const download=document.createElement('button');download.type='button';download.id='exportNamedPropertyPresets';download.textContent='Saját minták letöltése (JSON)';download.disabled=!ready||busy||!items.length;download.onclick=onExport;transfer.append(download);
 const fileLabel=document.createElement('label');fileLabel.htmlFor='importNamedPropertyPresetsFile';fileLabel.textContent='Importálandó JSON mintafájl';
 const file=document.createElement('input');file.id='importNamedPropertyPresetsFile';file.type='file';file.accept='.json,application/json';file.disabled=!ready||busy;file.onchange=()=>{const chosen=file.files?.[0];if(chosen)onImportFile?.(chosen)};fileLabel.append(file);transfer.append(fileLabel);
 const preview=document.createElement('div');preview.id='namedPropertyPresetImportPreview';preview.setAttribute('aria-live','polite');
 if(importPreview.length){const heading=document.createElement('small');heading.textContent=importPreview.length+' új minta az előnézetben';preview.append(heading);const list=document.createElement('ul');for(const item of importPreview){const row=document.createElement('li');row.textContent=item.label+' · '+item.groupLabel+' · '+item.count+' mező';list.append(row)}preview.append(list)}
 transfer.append(preview);
 for(const [id,text,handler] of [['applyNamedPropertyPresetsImport','Ellenőrzött minták hozzáadása',onImportApply],['cancelNamedPropertyPresetsImport','Importelőnézet elvetése',onImportCancel]]){const button=document.createElement('button');button.type='button';button.id=id;button.textContent=text;button.disabled=!ready||busy||!importPreview.length;button.onclick=handler;transfer.append(button)}
 section.append(transfer);
 const receipt=document.createElement('small');receipt.id='namedPropertyGroupPresetStatus';receipt.setAttribute('role','status');receipt.textContent=status||(ready?'A könyvtár a fiókodhoz tartozik.':'A személyes mintakönyvtár nem érhető el.');section.append(receipt);
 return section;
}

// Named presets in the shared Inspector: one explicit batch, with counts and
// no implicit changes to the personal preset library.
export function renderNamedPropertyPresetMultiApply({items,selected,open=false,ready=false,busy=false,targetLabel='',targets=[],onOpen,onSelect,onApply}){
 const section=document.createElement('details');section.id='inspectorNamedPropertyMultiApply';section.className='inspector-named-property-presets inspector-group-copy';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Saját tulajdonságminta a kijelölésre';section.append(summary);section.ontoggle=()=>{if(section.isConnected)onOpen(section.open)};
 const description=document.createElement('small');description.textContent='A személyes minta csak a cél szerkesztett töréspontjára ír. Minden kijelölt elemnek alkalmazhatónak kell lennie; egyetlen Visszavonás állítja vissza.';section.append(description);
 const label=document.createElement('label');label.htmlFor='propertyPresetMultiSelect';label.textContent='Mentett hordozható minta';
 const select=document.createElement('select');select.id='propertyPresetMultiSelect';select.disabled=!ready||busy||!items.length;
 if(!items.length){const empty=document.createElement('option');empty.value='';empty.textContent='Nincs saját minta';select.append(empty)}
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.entries.length+' mező';select.append(option)}
 select.value=selected;select.onchange=()=>onSelect(select.value);section.append(label,select);
 const valid=targets.filter(t=>t.valid),count=valid.reduce((sum,t)=>sum+t.rows.length,0),skipped=targets.reduce((sum,t)=>sum+t.skipped,0),status=document.createElement('small');status.id='namedPropertyPresetMultiStatus';status.setAttribute('role','status');status.textContent=targetLabel+' · '+valid.length+'/'+targets.length+' alkalmazható elem · '+count+' mező'+(skipped?' · '+skipped+' nem kompatibilis':'');section.append(status);
 const preview=document.createElement('details');preview.id='namedPropertyPresetMultiPreview';preview.className='property-group-patch-preview';
 const previewSummary=document.createElement('summary');previewSummary.textContent='Kijelölt elemek előnézete ('+targets.length+')';preview.append(previewSummary);
 for(const target of targets.slice(0,8)){const row=document.createElement('section'),title=document.createElement('strong');title.textContent=target.label+' · '+(target.valid?target.rows.length+' mező':'Nem alkalmazható');row.append(title);if(target.rows.length){const list=renderPropertyGroupPatchPreview(target.rows,'namedPropertyPresetMultiNode-'+target.index);if(list)row.append(list)}preview.append(row)}
 if(targets.length>8){const rest=document.createElement('small');rest.textContent=(targets.length-8)+' további elem, a fenti teljes darabszám tartalmazza őket.';preview.append(rest)}
 section.append(preview);
 const apply=document.createElement('button');apply.type='button';apply.id='applyNamedPropertyPresetMultiple';apply.textContent='Saját minta alkalmazása ('+count+' mező)';apply.disabled=!ready||busy||!selected||!targets.length||valid.length!==targets.length;apply.onclick=onApply;section.append(apply);
 return section;
}
