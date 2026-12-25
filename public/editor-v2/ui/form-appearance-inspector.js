import {DEFAULT_FORM_APPEARANCE,FORM_APPEARANCE_PRESETS,normalizeFormAppearance} from '../core/form-appearance.js?v=20261222-res013-font-registry-v2&checked-choice=v1';

// Page Model control, deliberately independent of the Forms definition editor.
export function renderFormAppearanceInspector(node,{onChange=()=>{},locked=false}={}){
 const root=document.createElement('section');root.className='form-appearance-inspector';
 const heading=document.createElement('h3');heading.textContent='Űrlap megjelenése';
 const intro=document.createElement('p');intro.className='content-field-help';intro.textContent='Az oldal vizuális beállításai. Nem módosítják az űrlap mezőit, hozzájárulását vagy beküldési adatait. Az oldal Save / Publish műveletével menthetők és tehetők közzé.';
 const actions=document.createElement('div');actions.className='form-appearance-actions';
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Megjelenés testreszabása';
 const reset=document.createElement('button');reset.type='button';reset.textContent='Eredeti megjelenés';
 const status=document.createElement('small');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const fields=document.createElement('div');fields.className='form-appearance-fields';
 actions.append(toggle,reset);root.append(heading,intro,actions,fields,status);
 let value=null,invalid=false;
 try{value=normalizeFormAppearance(node.props?.formAppearance)}catch{invalid=true;status.textContent='Az űrlap megjelenése érvénytelen; állítsd vissza vagy válassz új megjelenést.'}
 const controls=[];
 const fieldset=caption=>{const el=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=caption;el.append(legend);fields.append(el);return el};
 const hint=(parent,caption)=>{const small=document.createElement('small');small.textContent=caption;parent.append(small)};
 const get=(config,path)=>path.reduce((current,key)=>current?.[key],config);
 const set=(config,path,newValue)=>path.length===1?{...config,[path[0]]:newValue}:{...config,[path[0]]:{...config[path[0]],[path[1]]:newValue}};
 const refresh=()=>{
  const active=value!==null;
  fields.hidden=!active;toggle.hidden=active;reset.hidden=!active&&!invalid;
  toggle.disabled=locked;reset.disabled=locked;
  for(const control of controls){control.input.value=String(get(value||DEFAULT_FORM_APPEARANCE,control.path));control.input.disabled=locked}
 };
 const commit=next=>{
  if(locked)return;
  try{
   const normalized=normalizeFormAppearance(next);
   if(onChange(normalized)===false){status.textContent='A megjelenés most nem módosítható.';refresh();return;}
   value=normalized;invalid=false;status.textContent=normalized?'Módosítva · az oldal mentése és publikálása külön szükséges.':'Az eredeti űrlapmegjelenés visszaállítva.';refresh();
  }catch{status.textContent='Érvénytelen beállítás; az előző érték megmaradt.';refresh()}
 };
 const field=(parent,caption,path,{type='number',options,min,max}={})=>{
  const label=document.createElement('label');label.className='form-appearance-field';
  const text=document.createElement('span');text.textContent=caption;
  const input=document.createElement(options?'select':'input');input.setAttribute('aria-label',caption);
  input.dataset.inspectorCommand='element.update';input.dataset.inspectorKey=`props.formAppearance.${path.join('.')}`;
  if(options)for(const [v,name] of options){const option=document.createElement('option');option.value=String(v);option.textContent=name;input.append(option)}
  else{input.type=type;if(type==='number'){input.min=String(min);input.max=String(max);input.step='1'}}
  controls.push({path,input});label.append(text,input);parent.append(label);
  input.addEventListener('change',()=>{
   if(input.type==='number'&&!input.value.trim()){status.textContent='A számmező nem maradhat üresen.';refresh();return;}
   const old=get(value||DEFAULT_FORM_APPEARANCE,path),next=typeof old==='number'?Number(input.value):input.value;
   commit(set(value||DEFAULT_FORM_APPEARANCE,path,next));
  });
 };
 const presets=fieldset('Gyors stílus');
 const buttons=document.createElement('div');buttons.className='form-appearance-actions';presets.append(buttons);
 for(const [key,caption] of [['dark','Sötét'],['light','Világos'],['contrast','Nagy kontraszt']]){
  const button=document.createElement('button');button.type='button';button.textContent=caption;button.disabled=locked;
  button.addEventListener('click',()=>commit(FORM_APPEARANCE_PRESETS[key]));buttons.append(button);
 }
 const layout=fieldset('Reszponzív elrendezés');
 const columns=n=>Array.from({length:n},(_,i)=>[i+1,`${i+1} oszlop`]);
 for(const [device,caption,max] of [['desktop','Asztali oszlopok',3],['tablet','Tablet oszlopok',3],['mobile','Mobil oszlopok',2]])field(layout,caption,['columns',device],{options:columns(max)});
 field(layout,'Mezőcímke elhelyezése',['labelPosition'],{options:[['stacked','Mező fölött'],['inline','Mező mellett (széles nézet)']]});
 hint(layout,'Oldalsó címke széles, 1–2 oszlopos űrlapnál jelenik meg. Szűk blokknál a mezők automatikusan egymás alá rendeződnek. Az összetett mezők, a csatolás és a hozzájárulás teljes szélességűek.');
 const spacing=fieldset('Méret, térköz és keretek');
 for(const [key,caption,min,max] of [['fieldGap','Mezők közötti távolság (px)',4,48],['fieldPadding','Mező belső térköze (px)',4,24],['borderWidth','Mezőkeret vastagsága (px)',1,3],['radius','Mező lekerekítése (px)',0,40],['panelPadding','Panel belső térköze (px)',0,48],['panelRadius','Panel lekerekítése (px)',0,40],['panelWidth','Panel max. szélessége (px)',280,1440]])field(spacing,caption,[key],{min,max});
 const palette=fieldset('Színpaletta');
 for(const [key,caption] of [['panelColor','Panel háttérszíne'],['inputColor','Mező háttérszíne'],['borderColor','Mezőkeret színe'],['accentColor','Gomb és kiemelés színe']])field(palette,caption,[key],{type:'color'});
 hint(palette,'A felirat, a fókuszjelzés és szükség esetén a keret színe automatikusan igazodik az olvasható kontraszthoz.');
 const submit=fieldset('Küldésgomb');
 field(submit,'Küldésgomb igazítása',['submitAlign'],{options:[['start','Balra / elejére'],['center','Középre'],['end','Jobbra / végére'],['stretch','Teljes szélesség']]});
 field(submit,'Küldésgomb stílusa',['submitVariant'],{options:[['solid','Kitöltött'],['outline','Körvonalas']]});
 toggle.addEventListener('click',()=>commit(DEFAULT_FORM_APPEARANCE));reset.addEventListener('click',()=>commit(null));
 refresh();return root;
}
