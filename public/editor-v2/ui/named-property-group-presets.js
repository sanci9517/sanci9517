// Named preset browser controls; all validation, account writes and Page Model
// mutations are owned by the shared contract and caller.
export function renderNamedPropertyGroupPresets({items,selected,open=false,name='',groupLabel='',sourceCount=0,skipped=0,sourceLabel='',targetLabel='',applyCount=0,applySkipped=0,busy=false,ready=false,editable=false,status='',onOpen,onSelect,onName,onSave,onRename,onDuplicate,onDelete,onApply}){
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
 makeButton('deleteNamedPropertyGroupPreset','Minta törlése',!ready||busy||!selected,onDelete);
 const target=document.createElement('small');target.textContent='Cél: '+targetLabel+' · '+applyCount+' alkalmazható mező'+(applySkipped?' · '+applySkipped+' nem kompatibilis':'');section.append(target);
 makeButton('applyNamedPropertyGroupPreset','Minta alkalmazása ('+applyCount+')',!ready||busy||!editable||!selected||!applyCount,onApply);
 const receipt=document.createElement('small');receipt.id='namedPropertyGroupPresetStatus';receipt.setAttribute('role','status');receipt.textContent=status||(ready?'A könyvtár a fiókodhoz tartozik.':'A személyes mintakönyvtár nem érhető el.');section.append(receipt);
 return section;
}
