// A shortcut panel navigates the existing controls; it never duplicates values
// or creates an alternate command/store. Caller owns scoped preference writes.
export function renderInspectorShortcuts({fields,favorites,recents,open=false,selected='',describe,onOpen,onSelect,onToggle,onJump,status='',canToggle=true}){
 const panel=document.createElement('details');panel.id='inspectorPropertyShortcuts';panel.className='inspector-property-shortcuts';panel.open=open;
 const summary=document.createElement('summary');summary.textContent=`Kedvenc és legutóbbi beállítások (${favorites.length} / ${recents.length})`;panel.append(summary);
 panel.addEventListener('toggle',()=>onOpen(panel.open));
 const help=document.createElement('p');help.className='inspector-shortcuts-help';help.textContent='Személyes, fiókhoz tartozó gyorshivatkozások. Nem változtatják meg az oldal vagy az elemek stílusát.';panel.append(help);
 const current=new Set(fields),options=[...new Set([...fields,...favorites])];
 const label=document.createElement('label');label.htmlFor='inspectorPinSelect';label.textContent='Tulajdonság a kedvencekhez';
 const select=document.createElement('select');select.id='inspectorPinSelect';select.disabled=!options.length||!canToggle;
 for(const id of options){const option=document.createElement('option');option.value=id;option.textContent=describe(id)+(current.has(id)?'':' · másik elem/fül');select.append(option)}
 if(!options.length){const option=document.createElement('option');option.textContent='Nincs elérhető tulajdonság';option.value='';select.append(option)}
 if(options.includes(selected))select.value=selected;
 const toggle=document.createElement('button');toggle.type='button';toggle.id='inspectorPinToggle';toggle.className='subtle-btn';
 const sync=()=>{const favorite=favorites.includes(select.value);toggle.disabled=!select.value||!canToggle;toggle.textContent=favorite?'Eltávolítás a kedvencekből':'Kedvenchez adás';toggle.setAttribute('aria-pressed',String(favorite));toggle.setAttribute('aria-label',(favorite?'Eltávolítás a kedvencekből: ':'Kedvenchez adás: ')+(select.value?describe(select.value):'nincs tulajdonság'))};
 select.onchange=()=>{onSelect(select.value);sync()};toggle.onclick=()=>{if(!toggle.disabled)onToggle(select.value)};sync();
 const controls=document.createElement('div');controls.className='inspector-shortcuts-controls';controls.append(label,select,toggle);panel.append(controls);
 const list=(title,ids,kind)=>{const region=document.createElement('section');region.className='inspector-shortcuts-list';region.setAttribute('aria-label',title);const heading=document.createElement('strong');heading.textContent=title;region.append(heading);if(!ids.length){const empty=document.createElement('small');empty.textContent='Még nincs beállítás.';region.append(empty)}for(const id of ids){const button=document.createElement('button');button.type='button';button.className='inspector-shortcut-link';button.dataset.shortcutKind=kind;button.dataset.shortcutProperty=id;button.textContent=describe(id);button.disabled=!current.has(id);button.title=button.disabled?'Ehhez válaszd ki a megfelelő elemet vagy Inspector fület.':'Ugrás a meglévő tulajdonságvezérlőhöz';button.onclick=()=>onJump(id);region.append(button)}return region};
 panel.append(list('Kedvencek',favorites,'favorite'),list('Legutóbb használt',recents,'recent'));
 const receipt=document.createElement('small');receipt.id='inspectorPropertyPreferenceStatus';receipt.className='inspector-shortcuts-status';receipt.setAttribute('role','status');receipt.setAttribute('aria-live','polite');receipt.textContent=status;panel.append(receipt);return panel;
}
