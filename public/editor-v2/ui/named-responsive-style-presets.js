import {renderPropertyGroupPatchPreview} from './inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';
export function renderNamedResponsiveStylePresets({items,selected,open=false,name='',sourceScopes=[],sourceReady=false,sourceSkipped=0,targetPlan=null,ready=false,busy=false,editable=false,status='',transferOpen=false,importPreview=[],onOpen,onSelect,onName,onSave,onRename,onDuplicate,onReplace,onDelete,onApply,onTransferOpen,onExport,onImportFile,onImportApply,onImportCancel}){
 const section=document.createElement('details');section.id='inspectorNamedResponsiveStylePresets';section.className='inspector-group-copy inspector-named-property-presets';section.open=open;
 const summary=document.createElement('summary');summary.textContent='Töréspontonként eltérő megjelenésminták ('+items.length+'/8)';section.append(summary);summary.addEventListener('click',()=>{if(section.isConnected)onOpen?.(!section.open)});section.ontoggle=()=>{if(section.isConnected)onOpen?.(section.open)};
 const small=text=>{const el=document.createElement('small');el.textContent=text;section.append(el);return el};
 small('Egyetlen minta elmenti a különböző méretű nézetek feloldott vizuális értékeit. A céloldal szabványos és egyedi töréspontjainak sorrendje és szélességhatára egyezzen. Tartalom, elrendezés, méret, térköz és webhelyfüggő hivatkozások nem kerülnek a mintába.');
 const selectLabel=document.createElement('label');selectLabel.htmlFor='responsiveStylePresetLibrarySelect';selectLabel.textContent='Mentett többnézetes megjelenésminta';
 const select=document.createElement('select');select.id='responsiveStylePresetLibrarySelect';select.disabled=!ready||busy||!items.length;
 if(!items.length){const option=document.createElement('option');option.value='';option.textContent='Nincs saját többnézetes minta';select.append(option)}
 for(const item of items){const option=document.createElement('option');option.value=item.id;option.textContent=item.label+' · '+item.scopes.length+' töréspont';select.append(option)}
 select.value=selected;select.onchange=()=>onSelect?.(select.value);section.append(selectLabel,select);
 const sourceStatus=small(sourceScopes.length?sourceScopes.length+' forrás töréspont'+(sourceSkipped?' · '+sourceSkipped+' kihagyott mező':''):'A forrásnézetek előnézete lenyitáskor készül el.');sourceStatus.id='responsiveStyleSourceStatus';
 if(sourceScopes.length){const sourceList=document.createElement('ul');sourceList.className='responsive-style-scope-summary';for(const s of sourceScopes){const row=document.createElement('li');row.textContent=s.label+' · '+(s.maxWidth===null?'felső határ nélkül':'≤ '+s.maxWidth+' px')+' · '+s.count+' mező';sourceList.append(row)}section.append(sourceList)}
 const nameLabel=document.createElement('label');nameLabel.htmlFor='responsiveStylePresetLibraryName';nameLabel.textContent='Minta neve';
 const input=document.createElement('input');input.type='text';input.id='responsiveStylePresetLibraryName';input.maxLength=60;input.value=name;input.disabled=!ready||busy;nameLabel.append(input);section.append(nameLabel);
 const makeButton=(id,text,disabled,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.disabled=disabled;b.onclick=fn;section.append(b);return b};
 const save=makeButton('saveNamedResponsiveStylePreset','Eltérő nézetek mentése egy mintába',!ready||busy||!sourceReady||!name.trim(),onSave);
 const rename=makeButton('renameNamedResponsiveStylePreset','Átnevezés',!ready||busy||!selected||!name.trim(),onRename);
 const duplicate=makeButton('duplicateNamedResponsiveStylePreset','Duplikálás',!ready||busy||!selected||!name.trim(),onDuplicate);
 input.oninput=()=>{onName?.(input.value);save.disabled=!ready||busy||!sourceReady||!input.value.trim();rename.disabled=duplicate.disabled=!ready||busy||!selected||!input.value.trim()};
 makeButton('replaceNamedResponsiveStylePreset','Minta frissítése az aktuális eltérő nézetekkel',!ready||busy||!selected||!sourceReady,onReplace);
 makeButton('deleteNamedResponsiveStylePreset','Minta törlése',!ready||busy||!selected,onDelete);
 const targets=targetPlan?.targets??[],count=targets.reduce((sum,t)=>sum+t.rows.length,0),skipped=targets.reduce((sum,t)=>sum+t.skipped.length,0);
 const targetStatus=small(targetPlan?.blocked?'Zárolt vagy csak olvasható cél; az alkalmazás nem indítható.':!targetPlan?'A célértékek előnézete lenyitáskor készül el.':selected&&!targetPlan.compatible?'A cél töréspontjainak sorrendje vagy szélességhatára nem egyezik a mentett mintával.':targets.length+' cél töréspont · '+count+' mező'+(skipped?' · '+skipped+' kihagyás':'')+(targets.length&&!targetPlan?.valid?' · Legalább egy cél nem alkalmazható':''));
 targetStatus.id='responsiveStyleTargetStatus';targetStatus.setAttribute('role','status');
 const preview=document.createElement('details');preview.id='responsiveStyleTargetPreview';preview.className='property-group-patch-preview';
 const previewSummary=document.createElement('summary');previewSummary.textContent='Eltérő célértékek előnézete ('+targets.length+' töréspont)';preview.append(previewSummary);
 for(const [index,target] of targets.entries()){const row=document.createElement('section'),title=document.createElement('strong');title.textContent=target.label+' · '+(target.maxWidth===null?'felső határ nélkül':'≤ '+target.maxWidth+' px')+' · '+target.rows.length+' mező';row.append(title);const diff=renderPropertyGroupPatchPreview(target.rows,'responsiveStyleScopeDiff-'+index);if(diff)row.append(diff);preview.append(row)}
 if(targets.length)section.append(preview);
 makeButton('applyNamedResponsiveStylePreset','Eltérő megjelenés alkalmazása minden töréspontra',!ready||busy||!editable||!selected||!targetPlan?.valid,onApply);
 const transfer=document.createElement('details');transfer.id='namedResponsiveStylePresetTransfer';transfer.className='named-property-preset-transfer';transfer.open=transferOpen;
 const transferSummary=document.createElement('summary');transferSummary.textContent='Többnézetes minták exportja / importja';transfer.append(transferSummary);
 transfer.ontoggle=()=>{if(transfer.isConnected)onTransferOpen?.(transfer.open)};
 const help=document.createElement('small');help.textContent='Adatfájl, nem oldal vagy kód. A töréspontok szélességhatárait és a hordozható értékeket tartalmazza; az import előnézet után új mintát ad hozzá.';transfer.append(help);
 const download=document.createElement('button');download.id='exportNamedResponsiveStylePresets';download.type='button';download.textContent='Többnézetes minták letöltése (JSON)';download.disabled=!ready||busy||!items.length;download.onclick=onExport;transfer.append(download);
 const fileLabel=document.createElement('label');fileLabel.htmlFor='importNamedResponsiveStylePresetsFile';fileLabel.textContent='Importálandó JSON mintafájl';
 const file=document.createElement('input');file.id='importNamedResponsiveStylePresetsFile';file.type='file';file.accept='.json,application/json';file.disabled=!ready||busy;file.onchange=()=>{const chosen=file.files?.[0];if(chosen)onImportFile?.(chosen)};fileLabel.append(file);transfer.append(fileLabel);
 const importBox=document.createElement('div');importBox.id='namedResponsiveStylePresetImportPreview';importBox.setAttribute('aria-live','polite');
 if(importPreview.length){const list=document.createElement('ul');for(const item of importPreview){const row=document.createElement('li');row.textContent=item.label+' · '+item.scopes+' töréspont';list.append(row)}importBox.append(list)}transfer.append(importBox);
 for(const [id,text,handler] of [['applyNamedResponsiveStylePresetsImport','Ellenőrzött minták hozzáadása',onImportApply],['cancelNamedResponsiveStylePresetsImport','Importelőnézet elvetése',onImportCancel]]){const button=document.createElement('button');button.type='button';button.id=id;button.textContent=text;button.disabled=!ready||busy||!importPreview.length;button.onclick=handler;transfer.append(button)}
 section.append(transfer);
 const receipt=small(status||(ready?'Személyes, webhelyfüggetlen, többnézetes mintakönyvtár.':'A többnézetes mintakönyvtár nem érhető el.'));receipt.id='responsiveStylePresetStatus';receipt.setAttribute('role','status');return section;
}
