import {renderPropertyGroupPatchPreview} from './inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';
export function renderNamedStylePresets({items,selected,open=false,name='',scopeLabel='',sourceCount=0,sourceSkipped=0,applyCount=0,applySkipped=0,previewRows=[],ready=false,busy=false,editable=false,status='',onOpen,onSelect,onName,onSave,onRename,onDuplicate,onReplace,onDelete,onApply}){
 const panel=document.createElement('details');panel.id='inspectorNamedStylePresets';panel.className='inspector-group-copy inspector-named-property-presets';panel.open=open;
 const summary=document.createElement('summary');summary.textContent='Saját megjelenésminták ('+items.length+'/8)';panel.append(summary);panel.ontoggle=()=>{if(panel.isConnected)onOpen(panel.open)};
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
 const receipt=small(status||(ready?'Személyes fiókkönyvtár, a webhelyektől független.':'A személyes megjelenéskönyvtár nem érhető el.'));receipt.id='namedStylePresetStatus';receipt.setAttribute('role','status');
 return panel;
}
