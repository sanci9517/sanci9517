import {createCompositionInputs} from './composition-inputs.js?v=20261202-editor-feature-batch-v1';
import {ICON_CHOICES,isSupportedIcon} from '../core/icon-options.js?v=20261222-editor-icon-catalog-v1';
import {mediaAssetPicker} from './element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';

export function renderBasicContentInspector(node,apply,{pending=()=>{}}={}){
 const model={...(node.props||{})},composition=createCompositionInputs(pending);
 const section=document.createElement('section');section.className='basic-content-inspector';
 const route=(control,key)=>{control.dataset.inspectorCommand='element.update';control.dataset.inspectorKey='props.'+key;return control;};
 const save=(patch,options)=>{
  const next={...model,...patch},result=apply(next,options);
  if(result!==false)Object.assign(model,next);
  return result;
 };
 const text=(label,key,multiline=false)=>{
  const wrap=route(document.createElement('label'),key);wrap.className='field';wrap.append(document.createTextNode(label));
  const input=document.createElement(multiline?'textarea':'input');input.value=model[key]||'';input.disabled=Boolean(node.locked);input.setAttribute('aria-label',label);
  wrap.append(input,composition.attach(input,(value,options)=>save({[key]:value},options)));section.append(wrap);
 };
 if(node.type==='badge')text('Címke szövege','text');
 else if(node.type==='quote'){
  text('Idézet szövege','text',true);text('Forrás vagy szerző','attribution');
 }else{
  const searchLabel=document.createElement('label');searchLabel.className='field icon-search-field';searchLabel.append(document.createTextNode('Ikon keresése'));
  const search=document.createElement('input');search.type='search';search.autocomplete='off';search.setAttribute('aria-label','Ikon keresése');search.disabled=Boolean(node.locked);searchLabel.append(search);section.append(searchLabel);
  const select=route(document.createElement('select'),'icon');select.setAttribute('aria-label','Ikon');select.disabled=Boolean(node.locked);
  const preview=document.createElement('div');preview.className='icon-choice-preview';preview.setAttribute('role','img');
  const previewGlyph=document.createElement('span');previewGlyph.className='icon-choice-preview-glyph';previewGlyph.setAttribute('aria-hidden','true');
  const previewLabel=document.createElement('span');previewLabel.className='icon-choice-preview-label';preview.append(previewGlyph,previewLabel);section.append(preview);
  const currentIcon=typeof model.icon==='string'&&model.icon?model.icon:'star';
  const hasUnsupportedIcon=!isSupportedIcon(currentIcon);
  const searchKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('hu').replace(/[^a-z0-9]/g,'');
  const renderChoices=()=>{
   const selected=select.value||currentIcon,query=searchKey(search.value);
   const previewChoice=ICON_CHOICES.find(icon=>icon.id===selected);
   previewGlyph.textContent=previewChoice?.glyph||'◇';
   previewLabel.textContent=previewChoice?.label||`Nem támogatott ikon (${selected.slice(0,80)})`;
   preview.setAttribute('aria-label',`Ikon előnézete: ${previewLabel.textContent}`);
   select.replaceChildren();
   if(hasUnsupportedIcon){const legacy=document.createElement('option');legacy.value=currentIcon;legacy.disabled=true;legacy.textContent=`Nem támogatott ikon (${currentIcon.slice(0,80)})`;select.append(legacy)}
   const matches=ICON_CHOICES.filter(icon=>!query||searchKey(`${icon.id} ${icon.label} ${icon.category}`).includes(query));
   for(const category of [...new Set(matches.map(icon=>icon.category))]){
    const group=document.createElement('optgroup');group.label=category;
    for(const {id,label} of matches.filter(icon=>icon.category===category))group.append(Object.assign(document.createElement('option'),{value:id,textContent:label}));
    select.append(group);
   }
   if(!matches.length){const empty=document.createElement('option');empty.disabled=true;empty.textContent='Nincs ilyen ikon';empty.value='';select.append(empty)}
   const selectedStillVisible=[...select.options].some(option=>option.value===selected);
   if(!selectedStillVisible&&isSupportedIcon(selected)){
    const selectedIcon=ICON_CHOICES.find(icon=>icon.id===selected),group=document.createElement('optgroup');group.label='Kiválasztott ikon';group.append(Object.assign(document.createElement('option'),{value:selectedIcon.id,textContent:selectedIcon.label}));select.append(group);
   }
   select.value=selected;
   const count=matches.length;search.setAttribute('aria-description',`${count} ikon található.`);
  };
  select.value=currentIcon;renderChoices();
  let unsupportedNotice;
  if(hasUnsupportedIcon){
   unsupportedNotice=document.createElement('p');unsupportedNotice.className='property-validation';
   unsupportedNotice.setAttribute('role','status');
   unsupportedNotice.textContent='A korábban mentett ikonazonosító nem támogatott. Válassz egy elérhető ikont a javításhoz; a megnyitás nem módosítja a piszkozatot.';
   section.append(unsupportedNotice);
  }
  select.onchange=()=>{
   if(save({icon:select.value,iconAssetId:''})===false)select.value=model.icon||'star';
   else if(unsupportedNotice)unsupportedNotice.hidden=isSupportedIcon(model.icon);
  };
  search.oninput=renderChoices;
  text('Ikon leírása','label');section.append(select);
  const customLabel=document.createElement('p');customLabel.className='content-field-help';customLabel.textContent='Saját SVG ikon (a Médiatárból)';section.append(customLabel);
  section.append(mediaAssetPicker(typeof model.iconAssetId==='string'?model.iconAssetId:'',(id)=>save({iconAssetId:id}),{disabled:Boolean(node.locked),mimes:['image/svg+xml'],ariaLabelledBy:null}));
 }
 return section;
}
