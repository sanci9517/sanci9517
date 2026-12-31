import {parseInspectorGradient,formatInspectorGradient,MAX_GRADIENT_STOPS} from '../core/background-gradient.js?v=20261203-editor-pro-authoring-v1';
import {
  normalizeInspectorValue, getInspectorValueContract, INSPECTOR_FONTS, INSPECTOR_SHADOWS, INSPECTOR_SHADOW_BOUNDS,
  parseInspectorShadows, formatInspectorShadows, MAX_INSPECTOR_SHADOW_LAYERS, inspectorColorChannels, inspectorColorWithAlpha,
  parseInspectorFluidDimension,formatInspectorFluidDimension,fluidDimensionLimit
} from '../core/property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {TOKEN_SPECS,compatibleTokens,parseTokenReference,tokenReference,tokenValue,defaultTokens} from '../core/design-tokens.js?v=20261222-res013-font-registry-v2&yts=L';
import {IMAGE_MIMES,mediaAssetPicker} from './element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';
import {fontAssetId,fontAssetToken} from '../core/font-registry.js?v=20261222-res013-font-registry-v3';

// Scoped to a synchronous property callback/render only; never persists a
// selected layer between pages, sessions, users, or unrelated Inspector views.
let pendingShadowRender=null,pendingGradientRender=null,pendingBoxShortcutRender=null;
/** One property input. All changes go through the central command callback. */
export function renderPropertyInput(property, label, current, onChange, {
  tokens=defaultTokens(), command=property.command, key=property.key
}={}) {
  const binding=parseTokenReference(current),availableTokens=compatibleTokens(property);
  if(binding)current=tokenValue(tokens,binding);
  const malformedCurrent=current!==undefined&&current!==null&&typeof current!=='string'&&!(typeof current==='number'&&Number.isFinite(current));
  if(malformedCurrent)current='';
  const wrap = document.createElement('div');
  wrap.className = 'field typed-inspector-field';
  wrap.dataset.propertyId = property.id;
  if(command)wrap.dataset.propertyCommand=command;
  if(key)wrap.dataset.propertyKey=key;
  const heading = document.createElement('div');
  heading.className = 'property-heading';
  const title = document.createElement('label');
  title.textContent = label;
  const controlId = 'prop-' + property.id.replaceAll('.', '-') + '-' + Math.random().toString(36).slice(2, 7);
  title.id=controlId+'-label';
  title.htmlFor = controlId;
  const contract=getInspectorValueContract(property);
  const error = document.createElement('small');
  error.className = 'property-validation';
  error.id=controlId+'-validation';
  error.setAttribute('role', 'status');
  error.setAttribute('aria-live', 'polite');
  const validationControls=[];
  const associateValidation=control=>{
    control.setAttribute('aria-describedby',error.id);
    control.setAttribute('aria-required',String(contract.required===true));
    control.setAttribute('aria-invalid','false');
    validationControls.push(control);
    return control;
  };
  const save = (raw, options) => {
    try {
      const value = normalizeInspectorValue(property, raw);
      if(onChange(value,options)===false)throw new Error('A módosítás nem alkalmazható.');
      error.textContent = '';
      for(const control of validationControls)control.setAttribute('aria-invalid','false');
      return true;
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : 'Érvénytelen érték';
      for(const control of validationControls)control.setAttribute('aria-invalid','true');
      return false;
    }
  };
  const info = document.createElement('button');
  info.type = 'button';
  info.className = 'property-info-toggle';
  info.textContent = 'i';
  info.setAttribute('aria-label', label + ' magyarázata');
  info.setAttribute('aria-expanded', 'false');
  info.setAttribute('aria-controls',controlId+'-help');
  const help = document.createElement('small');
  help.className = 'property-help';
  help.id=controlId+'-help';
  help.hidden = true;
  help.textContent = property.help || describeProperty(property);
  info.onclick = () => {
    help.hidden = !help.hidden;
    info.setAttribute('aria-expanded', String(!help.hidden));
  };
  heading.append(title, info);
  wrap.append(heading, help);
  if(malformedCurrent){const note=document.createElement('small');note.className='content-field-help property-value-warning';note.setAttribute('role','status');note.textContent='A tárolt mező nem szöveges vagy véges numerikus érték. Új érték megadása helyettesíti.';wrap.append(note);}
  let tokenPicker=null;
  let commitColorPreset=null;
  let commitBoxPreset=null;
  // Imported unsupported values remain readable; a deliberate replacement is
  // required. A warning is not an in-progress invalid edit and must not block
  // navigation or saving an otherwise valid draft.
  const storedWarning=()=>{
    const note=document.createElement('small');note.className='content-field-help property-value-warning';
    note.setAttribute('role','status');note.hidden=true;return note;
  };
  const reportFailure=message=>{
    error.textContent=message;
    for(const control of validationControls)control.setAttribute('aria-invalid','true');
  };
  const reportBadNumber=control=>{
    if(!control?.validity?.badInput)return false;
    reportFailure('Adj meg egy érvényes számot.');
    return true;
  };
  if(availableTokens.length){
    const picker=associateValidation(document.createElement('select'));picker.className='property-token-picker';picker.setAttribute('aria-label',label+' közös stílusa');
    for(const [value,text] of [['','Egyedi érték'],...availableTokens.map(id=>[id,TOKEN_SPECS[id].label])]){const option=document.createElement('option');option.value=value;option.textContent=text;picker.append(option)}
    picker.value=binding||'';picker.onchange=()=>save(picker.value?tokenReference(picker.value):current);tokenPicker=picker;
    if(binding){const note=document.createElement('small');note.className='content-field-help';note.textContent='A Brand Kit közös értékét követi. Egyedi értékre váltva leválaszthatod.';wrap.append(note)}
  }
  const type = property.type;
  if (type === 'asset') {
    title.removeAttribute('for');
    const picker=mediaAssetPicker(current==='none'?'':current||'',id=>save(id||'none'),{
      disabled:Boolean(property.disabled),mimes:IMAGE_MIMES,ariaLabelledBy:title.id,ariaDescribedBy:error.id
    });
    const open=picker.querySelector('button[aria-controls]');
    if(open)associateValidation(open);
    wrap.append(picker);
    wrap.append(error);
    return wrap;
  }
  if (type === 'select' || type === 'font' || type === 'shadow') {
    const select = associateValidation(document.createElement('select'));
    select.id = controlId;
    const choices = type === 'font' ? INSPECTOR_FONTS : type === 'shadow' ? INSPECTOR_SHADOWS : property.options;
    for (const value of ['', ...choices]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value ? property.optionLabels?.[value] || property.presets?.find(preset=>preset.value===value)?.label || value : '— Válassz —';
      select.append(option);
    }
    if (current && !choices.includes(String(current))) {
      const custom = document.createElement('option');
      custom.value = current;
      custom.textContent = 'Jelenlegi egyedi érték';
      select.append(custom);
    }
    select.value = current || '';
    let syncShadow=null,syncGradient=null;
    select.onchange = () => {if(save(select.value)){syncShadow?.(select.value,true);syncGradient?.(select.value);}};
    const showCustomOption=(value,label)=>{
      let option=[...select.options].find(option=>option.value===value);
      if(!option){option=document.createElement('option');option.value=value;option.textContent=label;option.dataset.customEffect='true';select.append(option);}
      select.querySelectorAll('option[data-custom-effect]').forEach(other=>{if(other!==option)other.remove()});
      select.value=value;
    };
    wrap.append(select);
    if(type==='font'){
      const fontPicker=mediaAssetPicker(fontAssetId(current)||'',id=>{const next=id?fontAssetToken(id):'inherit';if(!save(next))return false;if(id)showCustomOption(next,'Saját betűtípus · Médiatár');else select.value=next;return true},{
        disabled:Boolean(property.disabled),mimes:['font/woff2'],selectedKind:'font',ariaLabelledBy:title.id,ariaDescribedBy:error.id
      });
      fontPicker.dataset.fontAssetPicker='true';
      const pickerLabel=document.createElement('small');pickerLabel.className='content-field-help';pickerLabel.textContent='Saját WOFF2 betűtípus';
      wrap.append(pickerLabel,fontPicker);
    }
    if(type==='shadow'&&contract.kind==='shadow'){
      const details=document.createElement('details');details.className='typed-shadow-controls';
      const summary=document.createElement('summary');summary.textContent='Egyedi árnyék';details.append(summary);
      const note=storedWarning();details.append(note);
      const layerBar=document.createElement('div');layerBar.className='typed-effect-actions';
      const layerList=document.createElement('div');layerList.className='typed-effect-actions';layerList.setAttribute('role','group');layerList.setAttribute('aria-label','Árnyékrétegek');
      const action=(caption,title)=>{const b=document.createElement('button');b.type='button';b.textContent=caption;b.title=title;b.setAttribute('aria-label',title);return b;};
      const add=action('+ Réteg','Árnyékréteg hozzáadása'),remove=action('Törlés','Kijelölt árnyékréteg törlése'),up=action('↑','Árnyékréteg előre'),down=action('↓','Árnyékréteg hátra');
      layerBar.append(add,remove,up,down);details.append(layerBar,layerList);
      const grid=document.createElement('div');grid.className='typed-box-controls';
      const inputs={};
      for(const [name,text] of [['x','X eltolás (px)'],['y','Y eltolás (px)'],['blur','Elmosás (px)'],['spread','Terjedés (px)']]){
        const field=document.createElement('label');field.className='typed-box-side';field.textContent=text;
        const input=associateValidation(document.createElement('input'));input.type='number';input.inputMode='decimal';input.step='any';
        const [min,max]=INSPECTOR_SHADOW_BOUNDS[name];input.min=String(min);input.max=String(max);
        input.setAttribute('aria-label',label+' – '+text);input.dataset.shadowPart=name;inputs[name]=input;
        field.append(input);grid.append(field);
      }
      const colorLabel=document.createElement('label');colorLabel.className='typed-box-side';colorLabel.textContent='Szín (HEX)';
      const color=associateValidation(document.createElement('input'));color.type='text';color.maxLength=9;color.setAttribute('aria-label',label+' – szín (HEX)');
      color.dataset.shadowPart='color';colorLabel.append(color);grid.append(colorLabel);
      const insetLabel=document.createElement('label');insetLabel.className='typed-box-side';insetLabel.textContent='Belső árnyék';
      const inset=associateValidation(document.createElement('input'));inset.type='checkbox';inset.setAttribute('aria-required','false');inset.setAttribute('aria-label',label+' – belső árnyék');inset.dataset.shadowPart='inset';insetLabel.prepend(inset);grid.append(insetLabel);
      details.append(grid);wrap.append(details);
      const defaultShadow=()=>({x:0,y:8,blur:24,spread:0,color:'#0005',inset:false});
      let layers=[],selectedIndex=pendingShadowRender?.value===current?pendingShadowRender.index:0;
      const read=()=>({...Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value])),color:color.value,inset:inset.checked});
      const invalid=()=>validationControls.some(control=>control.isConnected&&control.getAttribute('aria-invalid')==='true');
      function updateLayerControls(){
        const shadow=layers[selectedIndex]||defaultShadow();
        for(const [name,input] of Object.entries(inputs))input.value=String(shadow[name]);
        color.value=shadow.color;inset.checked=shadow.inset;
        // Keep the keyboard focus on the pressed layer/action button when
        // controls are regenerated, not on a newly-created field.
        const focused=document.activeElement?.dataset?.shadowLayer;
        layerList.replaceChildren();
        layers.forEach((entry,index)=>{
          const b=action(String(index+1),`Árnyékréteg ${index+1}`);b.dataset.shadowLayer=String(index);b.setAttribute('aria-pressed',String(selectedIndex===index));
          b.onclick=()=>{if(invalid())return;selectedIndex=index;updateLayerControls();};
          layerList.append(b);
        });
        if(focused!==undefined)layerList.querySelector(`[data-shadow-layer="${focused}"]`)?.focus({preventScroll:true});
        add.disabled=layers.length>=MAX_INSPECTOR_SHADOW_LAYERS;
        remove.disabled=!layers.length;up.disabled=selectedIndex<=0;down.disabled=selectedIndex>=layers.length-1;
      }
      syncShadow=(value,reset=false)=>{
        const parsed=parseInspectorShadows(value);
        layers=parsed||[];
        if(reset)selectedIndex=0;
        selectedIndex=Math.min(selectedIndex,Math.max(0,layers.length-1));
        note.hidden=Boolean(parsed)||!value;
        note.textContent=note.hidden?'':'A régi árnyék nem szerkeszthető részleteiben. Egy módosítás új, biztonságos árnyékot hoz létre.';
        updateLayerControls();
        if(layers.length&&!INSPECTOR_SHADOWS.includes(value))details.open=true;
      };
      function applyLayers(next,index=selectedIndex,focusLabel=null){
        try{
          const value=formatInspectorShadows(next);
          const previous=pendingShadowRender;pendingShadowRender={value,index,focusLabel};
          let saved;try{saved=save(value,{separateHistory:Boolean(focusLabel)});}finally{pendingShadowRender=previous;}
          if(!saved)return false;
          selectedIndex=index;showCustomOption(value,'Egyedi árnyék');syncShadow(value);return true;
        }catch(e){reportFailure(e instanceof Error?e.message:'Érvénytelen árnyék');return false;}
      }
      const commit=()=>{const next=layers.slice();next[selectedIndex]=read();applyLayers(next);};
      add.onclick=()=>{if(!invalid()&&layers.length<MAX_INSPECTOR_SHADOW_LAYERS)applyLayers([...layers,defaultShadow()],layers.length,add.getAttribute('aria-label'))};
      remove.onclick=()=>{if(!invalid()&&layers.length)applyLayers(layers.filter((_,index)=>index!==selectedIndex),Math.max(0,selectedIndex-1),remove.getAttribute('aria-label'))};
      const move=direction=>{
        if(invalid())return;
        const to=selectedIndex+direction;if(to<0||to>=layers.length)return;
        const next=layers.slice();[next[selectedIndex],next[to]]=[next[to],next[selectedIndex]];applyLayers(next,to,(direction<0?up:down).getAttribute('aria-label'));
      };
      up.onclick=()=>move(-1);down.onclick=()=>move(1);
      for(const input of [...Object.values(inputs),color,inset]){
        input.onchange=commit;
        input.onkeydown=event=>{if(input.type!=='checkbox'&&event.key==='Enter'){event.preventDefault();input.blur()}};
      }
      syncShadow(current);
      if(pendingShadowRender?.value===current&&pendingShadowRender.focusLabel){
        const label=pendingShadowRender.focusLabel;
        requestAnimationFrame(()=>{
          if(!wrap.isConnected||document.activeElement!==document.body)return;
          const target=[...layerBar.querySelectorAll('button')].find(button=>button.getAttribute('aria-label')===label&&!button.disabled)||layerList.querySelector('[aria-pressed="true"]')||add;
          if(!target.disabled)target.focus({preventScroll:true});
        });
      }
    }
    if(property.customGradient){
      const details=document.createElement('details');details.className='typed-gradient-controls';
      const summary=document.createElement('summary');summary.textContent='Egyedi színátmenet';details.append(summary);
      const note=storedWarning();details.append(note);
      const angleLabel=document.createElement('label');angleLabel.className='typed-box-side';angleLabel.textContent='Irány (°)';
      const angle=associateValidation(document.createElement('input'));angle.type='number';angle.min='0';angle.max='360';angle.step='.001';angle.inputMode='decimal';angle.dataset.gradientAngle='true';angle.setAttribute('aria-label',label+' – irány (°)');angleLabel.append(angle);details.append(angleLabel);
      const stops=document.createElement('div');stops.className='typed-gradient-stops';details.append(stops);
      const actions=document.createElement('div');actions.className='typed-effect-actions';
      const add=document.createElement('button');add.type='button';add.textContent='+ Színpont';add.setAttribute('aria-label','Színpont hozzáadása');actions.append(add);details.append(actions);
      wrap.append(details);
      const initial=()=>({angle:135,stops:[{color:'#7047eb',position:0},{color:'#17b8a6',position:100}]});
      let gradient=initial();
      const invalid=()=>validationControls.some(control=>control.isConnected&&control.getAttribute('aria-invalid')==='true');
      const read=()=>({angle:angle.value,stops:[...stops.children].map(row=>({color:row.querySelector('[data-gradient-color]').value,position:row.querySelector('[data-gradient-position]').value}))});
      function updateGradientControls(){
        angle.value=String(gradient.angle);stops.replaceChildren();
        gradient.stops.forEach((stop,index)=>{
          const row=document.createElement('div');row.className='typed-gradient-stop';
          const field=(caption,type,key,value)=>{
            const fieldLabel=document.createElement('label');fieldLabel.className='typed-box-side';fieldLabel.textContent=caption;
            const input=associateValidation(document.createElement('input'));input.type=type;input.dataset[key]=String(index);input.value=String(value);input.setAttribute('aria-label',label+' – '+caption+' '+(index+1));
            if(type==='number'){input.min='0';input.max='100';input.step='.001';input.inputMode='decimal';}else input.maxLength=9;
            input.onchange=commit;input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();input.blur();}};
            fieldLabel.append(input);row.append(fieldLabel);return input;
          };
          field('Szín (HEX)','text','gradientColor',stop.color);field('Hely (%)','number','gradientPosition',stop.position);
          const remove=document.createElement('button');remove.type='button';remove.textContent='−';remove.setAttribute('aria-label','Színpont '+(index+1)+' törlése');remove.disabled=gradient.stops.length<=2;
          remove.onclick=()=>{if(!invalid())applyGradient({...read(),stops:read().stops.filter((_,i)=>i!==index)},true,remove.getAttribute('aria-label'));};row.append(remove);stops.append(row);
        });
        add.disabled=gradient.stops.length>=MAX_GRADIENT_STOPS;
      }
      syncGradient=value=>{
        const parsed=parseInspectorGradient(value);
        gradient=parsed||initial();note.hidden=Boolean(parsed)||!value||value==='none';
        note.textContent=note.hidden?'':'A régi színátmenet csak új érvényes színátmenettel helyettesíthető.';
        updateGradientControls();
        if(parsed&&!property.options.includes(value))details.open=true;
      };
      function applyGradient(model,rebuild=false,focusLabel=null){
        try{
          const value=formatInspectorGradient(model);
          const previous=pendingGradientRender;pendingGradientRender={value,focusLabel};
          let saved;try{saved=save(value,{separateHistory:Boolean(focusLabel)});}finally{pendingGradientRender=previous;}
          if(!saved)return false;
          gradient=parseInspectorGradient(value);showCustomOption(value,'Egyedi színátmenet');
          note.hidden=true;details.open=true;
          if(rebuild)updateGradientControls();
          return true;
        }catch(e){reportFailure(e instanceof Error?e.message:'Érvénytelen színátmenet');return false;}
      }
      function commit(){applyGradient(read());}
      angle.onchange=commit;angle.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();angle.blur();}};
      add.onclick=()=>{
        if(invalid()||gradient.stops.length>=MAX_GRADIENT_STOPS)return;
        const model=read();let at=0,biggest=-1;
        model.stops.slice(0,-1).forEach((stop,index)=>{const gap=Number(model.stops[index+1].position)-Number(stop.position);if(gap>biggest){biggest=gap;at=index;}});
        const start=model.stops[at],end=model.stops[at+1];
        model.stops.splice(at+1,0,{color:start.color,position:Math.round((Number(start.position)+Number(end.position))*500)/1000});
        applyGradient(model,true,add.getAttribute('aria-label'));
      };
      syncGradient(current);
      if(pendingGradientRender?.value===current&&pendingGradientRender.focusLabel){
        const label=pendingGradientRender.focusLabel;
        requestAnimationFrame(()=>{
          if(!wrap.isConnected||document.activeElement!==document.body)return;
          const target=[...details.querySelectorAll('button')].find(button=>button.getAttribute('aria-label')===label&&!button.disabled)||(!add.disabled?add:summary);
          target.focus({preventScroll:true});
        });
      }
    }
  } else if (type === 'color') {
    const controls = document.createElement('div');
    controls.className = 'typed-color-controls';
    const picker = associateValidation(document.createElement('input'));
    picker.type = 'color';
    picker.id = controlId;
    picker.setAttribute('aria-label', label + ' színválasztó');
    const hex = associateValidation(document.createElement('input'));
    hex.type = 'text';
    hex.value = current || '';
    hex.placeholder = '#RRGGBB vagy transparent';
    hex.setAttribute('aria-label', label + ' HEX');
    const indicator=document.createElement('small');
    indicator.className='typed-color-status';
    indicator.setAttribute('role','status');
    const alphaLabel=document.createElement('label');alphaLabel.className='typed-box-side';alphaLabel.textContent='Szín fedettsége (%)';
    const alpha=associateValidation(document.createElement('input'));alpha.type='range';alpha.min='0';alpha.max='100';alpha.step='1';
    alpha.className='typed-color-alpha';alpha.setAttribute('aria-required','false');alpha.setAttribute('aria-label',label+' fedettsége');
    const alphaValue=document.createElement('output');alphaValue.setAttribute('aria-hidden','true');
    alphaLabel.append(alpha,alphaValue);
    let lastValidColor=null;
    const sync=value=>{
      const channels=inspectorColorChannels(value);
      lastValidColor=channels;
      picker.value=channels?.rgb||'#808080';
      hex.value=value;
      const percentage=channels?Math.round(channels.alpha*100/255):100;
      alpha.value=String(percentage);alphaValue.textContent=percentage+'%';
      alpha.setAttribute('aria-valuetext',percentage+'% fedettség');
      // An unknown legacy value cannot be altered through a made-up RGB.
      // Choose a valid HEX/színválasztó first, then its alpha is editable.
      alpha.disabled=!channels;
      const transparent=Boolean(channels?.transparent);
      const hasAlpha=channels&&!transparent&&/^#[0-9a-f]{4}(?:[0-9a-f]{4})?$/i.test(String(value));
      picker.classList.toggle('color-preview-limited',transparent||Boolean(hasAlpha));
      indicator.textContent=transparent?'Átlátszó szín – a színválasztó RGB-előnézete nem mérvadó.':
        hasAlpha?'Az átlátszóságot a HEX-mező őrzi; a színválasztó csak RGB-t mutat.':value&&!channels?'A régi érték nem HEX szín. Új szín kiválasztása helyettesíti.':!channels?'Fedettséghez előbb válassz színt.':'';
      for(const button of wrap.querySelectorAll('.property-preset-color')){
        button.setAttribute('aria-pressed',String(button.dataset.value===value));
      }
    };
    const commitColor=value=>{
      // Invalid values stay visible with validation feedback. The previous
      // swatch and Page Model value must not change until validation succeeds.
      if(save(value))sync(value);
    };
    picker.onchange=()=>commitColor(inspectorColorWithAlpha(picker.value,lastValidColor?.transparent?255:lastValidColor?.alpha??255));
    hex.onchange=()=>commitColor(hex.value);
    alpha.oninput=()=>{alphaValue.textContent=alpha.value+'%';alpha.setAttribute('aria-valuetext',alpha.value+'% fedettség')};
    alpha.onchange=()=>commitColor(inspectorColorWithAlpha(lastValidColor?.rgb||picker.value,Math.round(Number(alpha.value)*255/100)));
    sync(current||'');
    controls.append(picker,hex);
    wrap.append(controls,alphaLabel,indicator);
    // Presets use the same sync pathway as the picker and HEX entry.
    wrap.dataset.colorField='true';
    commitColorPreset=commitColor;
  } else if (type === 'box') {
    // A typed number + unit per side: no CSS syntax needed on mobile.
    // The stored value remains the same four-part CSS shorthand.
    const sidesOf=value=>{
      const parts=normalizeInspectorValue(property,value).split(' ');
      return parts.length===1?[parts[0],parts[0],parts[0],parts[0]]:
        parts.length===2?[parts[0],parts[1],parts[0],parts[1]]:
        parts.length===3?[parts[0],parts[1],parts[2],parts[1]]:parts.slice(0,4);
    };
    let values,unsupported=false;
    try{values=sidesOf(current||'0');}catch{values=['0','0','0','0'];unsupported=true;}
    const warning=storedWarning();warning.hidden=!unsupported;
    if(unsupported){warning.textContent='A korábbi térköz nem bontható biztonságosan négy oldalra. Válassz egy gyorsbeállítást vagy kezdj új, nullás térközzel.';wrap.append(warning);}
    const sideControls=[];
    const grid = document.createElement('div');
    grid.className = 'typed-box-controls';
    const boxUnits = ['px','%','rem','em','vw','vh'];
    const isMargin=property.key==='margin';
    ['Felül','Jobb','Alul','Bal'].forEach((side,i) => {
      const field=document.createElement('div');
      field.className='typed-box-side';
      const sideLabel=document.createElement('strong');
      sideLabel.textContent=side;
      const controls=document.createElement('div');
      controls.className='typed-box-entry';
      const number=associateValidation(document.createElement('input'));
      number.type='number';number.inputMode='decimal';number.step='any';
      if(!isMargin)number.min='0';
      number.setAttribute('aria-label',label+' – '+side+' értéke');
      const unit=associateValidation(document.createElement('select'));
      unit.setAttribute('aria-label',label+' – '+side+' mértékegysége');
      for(const choice of [...boxUnits,...(isMargin?['auto']:[])]) {
        const option=document.createElement('option');
        option.value=choice;option.textContent=choice==='auto'?'Auto':choice;
        unit.append(option);
      }
      const existing=values[i]||'0';
      const parsed=existing.match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i);
      const isAuto=existing==='auto'&&isMargin;
      number.value=isAuto?'':parsed?.[1]??'0';
      unit.value=isAuto?'auto':boxUnits.includes(parsed?.[2])?parsed[2]:'px';
      number.disabled=isAuto||unsupported;unit.disabled=unsupported;
      sideControls.push({number,unit});
      const commit=()=>{
        if(reportBadNumber(number))return;
        if(unit.value==='auto'&&isMargin){values[i]='auto';number.disabled=true;number.value='';}
        else {
          number.disabled=false;
          if(number.value===''){reportFailure('A térköz számértéke nem lehet üres.');return;}
          const numberValue=Number(number.value);
          // Canonical zero is valid with any selected unit.
          values[i]=numberValue===0?'0':number.value+unit.value;
        }
        if(save(values.join(' ')))syncSides(values);
      };
      number.onchange=commit;
      number.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();number.blur()}};
      unit.onchange=()=>{
        if(unit.value!=='auto'&&!number.value)number.value='0';
        commit();
      };
      controls.append(number,unit);
      field.append(sideLabel,controls);
      grid.append(field);
    });
    wrap.append(grid);
    const syncSides=next=>{
      values=[...next];unsupported=false;warning.hidden=true;
      all.disabled=symmetric.disabled=Boolean(property.disabled)||Boolean(binding);
      for(const [{number,unit},value] of sideControls.map((controls,i)=>[controls,values[i]])){
        const parsed=value.match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i);
        const isAuto=value==='auto'&&isMargin;
        number.value=isAuto?'':parsed?.[1]??'0';unit.value=isAuto?'auto':boxUnits.includes(parsed?.[2])?parsed[2]:'px';
        unit.disabled=Boolean(property.disabled)||Boolean(binding);number.disabled=isAuto||unit.disabled;
      }
    };
    commitBoxPreset=(value,focusLabel=null)=>{
      const previous=pendingBoxShortcutRender;pendingBoxShortcutRender=focusLabel?{propertyId:property.id,focusLabel}:null;
      let saved;try{saved=save(value);}finally{pendingBoxShortcutRender=previous;}
      if(saved){syncSides(sidesOf(value));for(const button of wrap.querySelectorAll('.property-preset[data-value]'))button.setAttribute('aria-pressed',String(button.dataset.value===value));}
    };
    const shortcuts=document.createElement('div');shortcuts.className='property-presets box-side-shortcuts';shortcuts.setAttribute('role','group');shortcuts.setAttribute('aria-label',label+' oldalak összehangolása');
    const shortcut=(text,handler)=>{const button=document.createElement('button');button.type='button';button.className='box-side-shortcut';button.textContent=text;button.onclick=event=>handler(event.detail===0&&document.activeElement===button?text:null);shortcuts.append(button);return button;};
    const all=shortcut('Felül → mind a négy',focusLabel=>{if(!unsupported)commitBoxPreset(values[0],focusLabel)});
    const symmetric=shortcut('Szemközti oldalak egyezzenek',focusLabel=>{if(!unsupported)commitBoxPreset(values[0]+' '+values[1],focusLabel)});
    all.disabled=symmetric.disabled=unsupported;
    if(unsupported)shortcut('Új, nullás térköz',()=>commitBoxPreset('0'));
    wrap.append(shortcuts);
    // Keyboard shortcut activation can replace this Inspector synchronously.
    // Re-focus only the same still-rendered enabled shortcut, and never steal a
    // later explicit focus change. The normal value command remains unchanged.
    if(pendingBoxShortcutRender?.propertyId===property.id){
      const label=pendingBoxShortcutRender.focusLabel;
      requestAnimationFrame(()=>{
        if(!wrap.isConnected||document.activeElement!==document.body)return;
        const target=[...shortcuts.querySelectorAll('button')].find(button=>button.textContent===label&&!button.disabled);
        if(target?.getClientRects().length)target.focus({preventScroll:true});
      });
    }
  } else if (type === 'dimension') {
    const controls=document.createElement('div');controls.className='dimension-controls';
    const contract=getInspectorValueContract(property);
    const match=String(current??'').trim().match(/^(-?(?:\d+(?:\.\d*)?|\.\d+))([a-z%]*)$/i);
    const keywords=[...(property.units?.includes('auto')?['auto']:[]),...(contract.intrinsicKeywords||[])];
    const special=keywords.includes(String(current??'').trim());
    const number=associateValidation(document.createElement('input'));number.type='number';number.inputMode='decimal';
    number.step=String(contract.step??'any');
    if(Number.isFinite(contract.min))number.min=String(contract.min);
    else if(contract.negative===false)number.min='0';
    if(Number.isFinite(contract.max))number.max=String(contract.max);
    number.value=special?'':match?.[1]??'';number.setAttribute('aria-label',label+' értéke');
    const unit=associateValidation(document.createElement('select'));unit.setAttribute('aria-label',label+' mértékegysége');
    const blank=document.createElement('option');blank.value='';blank.textContent='Egység';unit.append(blank);
    for(const choice of property.units||[]){if(choice==='0')continue;const option=document.createElement('option');option.value=choice;option.textContent=choice==='auto'?'Auto':choice;unit.append(option)}
    for(const choice of contract.intrinsicKeywords||[]){const option=document.createElement('option');option.value=choice;option.textContent=({'min-content':'Min. tartalom','max-content':'Max. tartalom','fit-content':'Tartalomhoz igazítás',none:'Nincs korlát'})[choice];unit.append(option);}
    if(special)unit.value=String(current).trim();
    else if(match){const selected=match[2]||'px';if([...unit.options].some(option=>option.value===selected))unit.value=selected;else unit.value=''}
    else unit.value=(property.units||[]).find(choice=>choice!=='auto'&&choice!=='0')||'';
    const syncUnitBound=()=>{if(contract.maxByUnit){const maximum=contract.maxByUnit[unit.value];if(Number.isFinite(maximum))number.max=String(maximum);else number.removeAttribute('max');}};syncUnitBound();
    const currentText=typeof current==='string'||typeof current==='number'?String(current):'';
    if(currentText){try{normalizeInspectorValue(property,currentText)}catch{
      const note=storedWarning();note.hidden=false;note.textContent='A régi érték nem állítható be ezzel a számos vezérlővel: '+currentText.slice(0,80)+'. Új érték megadása helyettesíti.';wrap.append(note);
    }}
    number.disabled=special;
    unit.onchange=()=>{
      syncUnitBound();number.disabled=keywords.includes(unit.value);
      if(keywords.includes(unit.value)){number.value='';save(unit.value);}
      else if(number.value){if(unit.value)save(number.value+unit.value);else reportFailure('Válassz mértékegységet.');}
      // Unit-only edits on an unfilled field are preparatory; no model write.
    };
    number.onchange=()=>{
      if(keywords.includes(unit.value))return;
      if(reportBadNumber(number))return;
      if(!number.value){reportFailure('A méret nem lehet üres; az örökléshez használd a visszaállítást.');return;}
      if(!unit.value){reportFailure('Válassz mértékegységet.');return;}
      save(number.value+unit.value);
    };
    number.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();number.blur()}};
    controls.append(number,unit);wrap.append(controls);
    const note=document.createElement('small');note.className='property-unit-hint';
    note.textContent='Az egység módosítása megváltoztathatja a tényleges méretet.';wrap.append(note);
    if(contract.fluidFunctions){
      const details=document.createElement('details');details.className='typed-fluid-controls';
      const summary=document.createElement('summary');summary.textContent='Folyékony méret (clamp / min / max)';details.append(summary);
      const explanation=document.createElement('small');explanation.className='content-field-help';explanation.textContent='A méret automatikusan alkalmazkodik. A clamp minimuma és maximuma azonos egységű legyen. A vw a nézet szélességének 1%-a; az alap és a korlátok igazodjanak az elem szerepéhez.';details.append(explanation);
      const modeBar=document.createElement('div');modeBar.className='property-presets';modeBar.setAttribute('role','group');modeBar.setAttribute('aria-label',label+' folyékony mód');details.append(modeBar);
      const fields=document.createElement('div');details.append(fields);
      const active=parseInspectorFluidDimension(property,currentText);
      const defaultFormula=mode=>{
        const font=property.key==='fontSize',spacing=['gap','rowGap','columnGap'].includes(property.key);
        if(mode==='clamp')return {mode,terms:font?[{number:1,unit:'rem'},{number:.9,unit:'rem',viewport:.4},{number:2,unit:'rem'}]:spacing?[{number:8,unit:'px'},{number:2,unit:'vw'},{number:32,unit:'px'}]:[{number:120,unit:'px'},{number:50,unit:'vw'},{number:800,unit:'px'}]};
        return {mode,terms:font?[{number:1.5,unit:'rem'},{number:4,unit:'vw'}]:spacing?[{number:24,unit:'px'},{number:4,unit:'vw'}]:[{number:480,unit:'px'},{number:90,unit:'vw'}]};
      };
      const makeButton=(caption,handler)=>{const button=document.createElement('button');button.type='button';button.className='property-preset';button.textContent=caption;button.onclick=handler;return button;};
      const buttons=new Map();let mode=null;
      const clearValidation=()=>{error.textContent='';for(const control of validationControls)control.setAttribute('aria-invalid','false');};
      function editFormula(formula){
        clearValidation();mode=formula.mode;fields.replaceChildren();
        for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(key===mode));
        const rows=[];let viewportInput=null,viewportToggle=null;
        const names=mode==='clamp'?['Minimum','Köztes méret','Maximum']:['Első méret','Második méret'];
        for(const [index,term] of formula.terms.entries()){
          const caption=document.createElement('label');caption.className='typed-box-side';caption.textContent=names[index];
          const row=document.createElement('div');row.className='typed-box-controls';
          const n=associateValidation(document.createElement('input'));n.type='number';n.inputMode='decimal';n.min='0';n.step='.0001';n.value=String(term.number);n.dataset.fluidNumber=String(index);n.setAttribute('aria-label',label+' – '+names[index]+' értéke');
          const u=associateValidation(document.createElement('select'));u.dataset.fluidUnit=String(index);u.setAttribute('aria-label',label+' – '+names[index]+' egysége');
          for(const unit of contract.fluidUnits){const op=document.createElement('option');op.value=unit;op.textContent=unit;u.append(op);}
          u.value=term.unit;n.max=String(fluidDimensionLimit(property,u.value));u.onchange=()=>{n.max=String(fluidDimensionLimit(property,u.value));};
          row.append(n,u);caption.append(row);fields.append(caption);rows.push({n,u});
          if(mode==='clamp'&&index===1&&contract.fluidUnits.includes('vw')){
            const toggleLabel=document.createElement('label');toggleLabel.className='typed-box-side';toggleLabel.textContent='Köztes méret: alap + képernyőarány';
            viewportToggle=associateValidation(document.createElement('input'));viewportToggle.type='checkbox';viewportToggle.checked=term.viewport!==undefined;viewportToggle.dataset.fluidViewportToggle='true';viewportToggle.setAttribute('aria-required','false');viewportToggle.setAttribute('aria-label',label+' – alap és képernyőarány összeadása');toggleLabel.prepend(viewportToggle);fields.append(toggleLabel);
            const vpLabel=document.createElement('label');vpLabel.className='typed-box-side';vpLabel.textContent='Hozzáadott képernyőarány (vw)';
            viewportInput=associateValidation(document.createElement('input'));viewportInput.type='number';viewportInput.min='0';viewportInput.max=String(fluidDimensionLimit(property,'vw'));viewportInput.step='.0001';viewportInput.value=String(term.viewport??2);viewportInput.dataset.fluidViewport='true';viewportInput.setAttribute('aria-label',label+' – hozzáadott képernyőarány');vpLabel.append(viewportInput);fields.append(vpLabel);
            const sync=()=>{vpLabel.hidden=!viewportToggle.checked;viewportInput.disabled=!viewportToggle.checked;};viewportToggle.onchange=sync;sync();
          }
        }
        const actions=document.createElement('div');actions.className='property-presets';
        const apply=makeButton('Folyékony méret alkalmazása',()=>{
          const terms=rows.map(({n,u},index)=>({number:n.value,unit:u.value,...(index===1&&viewportToggle?.checked?{viewport:viewportInput.value}:{})}));
          try{save(formatInspectorFluidDimension(property,{mode,terms}),{separateHistory:true});}catch(e){reportFailure(e instanceof Error?e.message:'Érvénytelen folyékony méret');}
        });apply.dataset.fluidApply='true';
        const cancel=makeButton('Mégse',()=>{clearValidation();fields.replaceChildren();mode=null;details.open=false;for(const button of buttons.values())button.setAttribute('aria-pressed','false');});
        actions.append(apply,cancel);fields.append(actions);
      }
      for(const [mode,caption] of [['clamp','Korlátozott · clamp'],['min','Kisebbik · min'],['max','Nagyobbik · max']]){
        const button=makeButton(caption,()=>editFormula(active?.mode===mode?active:defaultFormula(mode)));button.dataset.fluidMode=mode;button.setAttribute('aria-pressed','false');buttons.set(mode,button);modeBar.append(button);
      }
      if(active){number.placeholder='Folyékony méret';details.open=true;editFormula(active);}
      wrap.append(details);
    }

  } else {
    const contract=getInspectorValueContract(property);
    if(contract.multiline){
      const textarea=associateValidation(document.createElement('textarea'));
      textarea.id=controlId;textarea.rows=4;textarea.value=current??'';
      textarea.className='typed-inspector-textarea';
      textarea.onchange=()=>save(textarea.value);
      wrap.append(textarea);
    }else{
      const input = associateValidation(document.createElement('input'));
      input.id = controlId;
      input.type = type === 'number' ? 'number' : 'text';
      input.value = current ?? '';
      if(Number.isInteger(contract.maxLength))input.maxLength=contract.maxLength;
      if (type === 'number') {
        if(Number.isFinite(contract.min))input.min=String(contract.min);
        if(Number.isFinite(contract.max))input.max=String(contract.max);
        // The declared step is an arrow-key increment, not a precision limit.
        // CSS decimal presets such as opacity .75 and line-height 1.25 remain valid.
        input.step='any';
        // Decimal keyboards generally retain a minus key, which matters for the
        // signed z-index range even though its valid values are whole numbers.
        input.inputMode='decimal';
      }
      input.onchange = () => {
        if(type==='number'&&reportBadNumber(input))return;
        save(input.value);
      };
      input.onkeydown = event => {
        if(event.key === 'Enter') {event.preventDefault();input.blur();return}
        if(type!=='number'||!['ArrowUp','ArrowDown'].includes(event.key))return;
        event.preventDefault();
        const increment=typeof contract.step==='number'&&contract.step>0?contract.step:1;
        const current=Number(input.value);
        const direction=event.key==='ArrowUp'?1:-1;
        let next=(Number.isFinite(current)?current:0)+direction*increment;
        if(Number.isFinite(contract.min))next=Math.max(contract.min,next);
        if(Number.isFinite(contract.max))next=Math.min(contract.max,next);
        input.value=String(Number(next.toPrecision(12)));
        save(input.value);
      };
      wrap.append(input);
    }
  }
  // Choice controls already expose every available option. Repeating the same
  // values as chips makes the Inspector longer without adding a faster choice.
  const choiceControl = ['select', 'font', 'shadow'].includes(type);
  if(property.presets?.length && !choiceControl && !['size.width','size.height'].includes(property.id)){
    const group=document.createElement('div');group.className='property-presets';group.setAttribute('role','group');group.setAttribute('aria-label',label+' gyorsbeállítások');
    for(const preset of property.presets){
      const button=document.createElement('button');button.type='button';button.className='property-preset';
      button.textContent=preset.label;button.dataset.value=preset.value;
      button.setAttribute('aria-pressed',String(String(current??'')===preset.value));
      if(type==='color'){button.classList.add('property-preset-color');button.style.setProperty('--preset-color',preset.value==='transparent'?'transparent':preset.value);button.title=preset.label+' · '+preset.value}
      button.onclick=()=>type==='color'?commitColorPreset(preset.value):type==='box'?commitBoxPreset(preset.value):save(preset.value);group.append(button);
    }
    wrap.append(group);
  }
  if(tokenPicker)wrap.append(tokenPicker);
  wrap.append(error);
  if(binding)for(const input of wrap.querySelectorAll('input,select:not(.property-token-picker),textarea,.property-presets button,.typed-shadow-controls button,.typed-gradient-controls button,.typed-fluid-controls button'))input.disabled=true;
  // A locked node is read-only, including presets and token bindings. Keep the
  // explanation toggle available so its settings remain understandable.
  if(property.disabled)for(const control of wrap.querySelectorAll('input,select,textarea,button:not(.property-info-toggle)'))control.disabled=true;
  return wrap;
}

function describeProperty(property) {
  const help = {
    'content.text':'Ez az elem látható szövege. Írd át a tartalmat anélkül, hogy a betűtípusát vagy a stílusát megváltoztatnád. A Rich Text teljes formázását a Tartalom fülön végezheted.',
    'content.href':'Ide kerül a kattintás célja. Belső oldalnál használj például /p/kezdolap alakot; külső weboldalnál teljes https:// címet. Nem változtatja meg a publikálást.',
    'size.width':'Az elem vízszintes mérete. Az „auto” a tartalomhoz igazodik, a px rögzített méret, a % pedig a szülőelem szélességének aránya. Példa: 320px vagy 100%. Mobilon külön értéket állíthatsz be.',
    'size.height':'Az elem függőleges mérete. Az „auto” a tartalom alapján nő; px rögzített, vh pedig a böngészőablak magasságához igazodik. Hosszabb szövegnél általában az auto ad biztonságos eredményt.',
    'size.minWidth':'Az elem legkisebb szélessége. Megakadályozza, hogy a tartalom túl keskenyre zsugorodjon; például egy gombnál vagy kártyánál hasznos.',
    'size.maxWidth':'Az elem legnagyobb szélessége. A 100% mobilon a szülőnél nem engedi szélesebbre nőni; 720px körüli korlát hosszabb szövegnél olvashatóbb sort adhat.',
    'size.minHeight':'Az elem legkisebb magassága. Rövid tartalom esetén is megtartja a kívánt térközt; a tartalom ettől még növelheti a magasságot.',
    'size.maxHeight':'Az elem legnagyobb magassága. Korlátozza a növekedést; ha a tartalom hosszabb, ellenőrizd a Túlcsordulás beállítást is.',
    'spacing.margin':'Az elem körüli külső távolság. A felső, jobb, alsó és bal érték külön állítható. Példa: 16px minden oldalon vagy 0 auto vízszintes középre igazításhoz.',
    'spacing.padding':'Az elem keretén belüli távolság, a tartalom és a szél között. Nagyobb érték tágasabb kártyát vagy gombot ad. A negatív belső térköz nem engedélyezett.',
    'layout.display':'Az elem és gyermekei elrendezését választja ki. A Blokk egymás alá helyez, a Flex egy sorba vagy oszlopba rendez, a Rács sorokra és oszlopokra oszt. A gyermekek igazítása ezek után állítható.',
    'layout.overflow':'Azt szabályozza, mi történjen, ha a tartalom túlnyúlik az elemen. A Látható megőrzi, a Levágás elrejti a kilógó részt, a Görgethető belső görgetést adhat.',
    'position.position':'A Normál folyás a dokumentum rendes helyén hagyja az elemet. A Mozgatható relatív eltolást enged; a Réteg kivonja a normál elrendezésből; a Ragadós görgetéskor egy határnál megáll. A Réteg és Ragadós beállításnál ellenőrizd mobilon is az átfedést.',
    'position.x':'Vízszintes eltolás a normál helyéről. Pozitív érték jobbra, negatív balra mozgat. Ha az elem a fehér oldal szélén kívülre kerül, a szerkesztő munkaterülete követi, hogy vissza tudd hozni.',
    'position.y':'Függőleges eltolás a normál helyéről. Pozitív érték lefelé, negatív felfelé mozgat. A szülőelemhez képest értelmeződik; ellenőrizd a többi eszköznézetet is.',
    'position.zIndex':'Az egymást fedő elemek sorrendje. Magasabb szám az elem elé helyezi az alacsonyabb számúakat. Két elem csak megfelelő pozicionálás mellett hasonlítható össze.',
    'typography.fontFamily':'A szöveg betűcsaládja. A rendszerbetű gyorsan betölt, a Georgia vagy monospace karakteresebb hangulatú. A betűk végső alakja az olvasó eszközén enyhén eltérhet.',
    'typography.fontSize':'A betű mérete. px rögzített, rem a webhely alap betűméretéhez, vw a képernyő szélességéhez igazodik. Példák: 16px törzsszöveghez, 32px címhez. Telefonon ellenőrizd az olvashatóságot.',
    'typography.fontWeight':'A betű vastagsága: 300 vékony, 400 normál, 600 félkövér, 700 erős. Ha egy betűcsalád nem tartalmazza a kért súlyt, a böngésző közeli változatot jeleníthet meg.',
    'typography.fontStyle':'A Normál egyenes, a Dőlt megdöntött betűket használ. Rövid kiemeléshez vagy idézethez hasznos; nagy szövegrészen csökkentheti az olvashatóságot.',
    'typography.lineHeight':'A sorok közötti függőleges távolság aránya. 1.4–1.6 általában kényelmes törzsszöveghez, kisebb érték tömör címhez illik.',
    'typography.letterSpacing':'A betűk közötti távolság. Kis pozitív érték levegősebb címet, negatív érték szorosabb megjelenést ad. Törzsszövegnél maradj visszafogott.',
    'typography.wordSpacing':'A szavak közötti távolságot növeli vagy csökkenti az alap betűközön felül. A 0 az alapérték; például 2px levegősebb mondatot ad. Túl nagy vagy negatív értéknél telefonon nehezebbé válhat az olvasás.',
    'typography.textIndent':'A bekezdés első sorának behúzása. Például 1em egy betűméretnyi beljebb kezdést ad; negatív értéknél az első sor kilóghat. Nem helyettesíti az egész elem belső térközét.',
    'typography.textAlign':'A szöveg vízszintes igazítása az elemben. A Sorkizárt mindkét szélt kiegyenlíti, ami keskeny telefonos oszlopban nagy hézagokat okozhat.',
    'typography.textTransform':'A megjelenített betűk kis- és nagybetűs alakja. Nem írja át az eredeti tartalmat: a Nagybetűs például vizuálisan nagybetűt mutat, miközben a mentett szöveg változatlan.',
    'typography.textDecoration':'Vizuális vonalat ad a szöveghez: aláhúzás, áthúzás vagy felső vonal. A link aláhúzását ne rejtsd el, ha ez az egyetlen jelzi, hogy kattintható.',
    'background.color':'Az elem háttérszíne. A színválasztó vagy HEX-kód ugyanazt az értéket állítja; az áttetsző opciónál a mögöttes szín látszik. A kontrasztot a szöveggel együtt ellenőrizd.',
    'background.image':'A webhely Médiatárából választhatsz dekoratív háttérképet. A kép csak külön Publish után jelenik meg a publikus oldalon.',
    'border.width':'A keret vastagsága. A 0 eltünteti, 1px finom elválasztó, 2px vagy több hangsúlyosabb szegély. A stílushoz és színhez a Szegély csoport tartozik.',
    'border.style':'A keret vonalának formája. Folytonos a szokásos keret; szaggatott vagy pontozott vonal inkább szerkesztői vagy különleges jelölésre való.',
    'border.color':'A keret színe. A szöveghez és háttérhez képest legyen jól látható, de ne versenyezzen a tartalommal.',
    'radius.all':'Mind a négy sarkot egyszerre kerekíti. 8–16px jellemző kártyához; a 999px pill alakot ad. A sarokcsoport külön mezőivel az egyes sarkok eltérhetnek.',
    'radius.topLeft':'Csak a bal felső sarkot kerekíti. A négy külön sarokmezővel egyedi keretformát készíthetsz, például egy oldalon erősebben lekerekített kártyát. Ha a Lekerekítés mező is kapott értéket, ez az egyedi sarok azt felülírja.',
    'radius.topRight':'Csak a jobb felső sarkot kerekíti. Nézd meg, hogy összhangban marad-e a többi sarokkal; a teljes Lekerekítés alapértékét ez az egyedi érték felülírja.',
    'radius.bottomRight':'Csak a jobb alsó sarkot kerekíti. A teljes Lekerekítés mező alapértéke felülírható ezzel az egyedi értékkel, így egyedi kártyaformát készíthetsz.',
    'radius.bottomLeft':'Csak a bal alsó sarkot kerekíti. A teljes Lekerekítés mező alapértéke felülírható ezzel az egyedi értékkel; ellenőrizd az összes nézetben az eredményt.',
    'shadow.box':'Az elem mögötti árnyékot választja ki. A nagyobb, sötétebb árnyék jobban kiemel, de zsúfolt felületen elvonhatja a figyelmet.',
    'opacity.value':'Az elem és tartalma átlátszósága 0 és 1 között. 1 teljesen látható, 0 teljesen átlátszó. Az egész elemet halványítja, a gyermekeket is.',
    'flex.direction':'A Flex gyermekek sorrendjének iránya. Sorban egymás mellé, oszlopban egymás alá rendez. A fordított opciók megfordítják a vizuális irányt.',
    'flex.justify':'A gyermekeket a fő irány mentén rendezi el. A space-between a szélső elemeket a két szélhez tolja, a center középre helyez.',
    'flex.align':'A gyermekek keresztirányú igazítása. A stretch kitölti a rendelkezésre álló helyet; a center középre, a baseline a szöveg alapvonalára igazít.',
    'flex.wrap':'Ha nincs elég hely, az elemek új sorba törjenek-e. A wrap mobil nézetben gyakran jobb, mint a zsugorítás.',
    'flex.gap':'Az elrendezett gyermekek közötti távolság. Nem ad plusz teret a konténer külső széléhez; arra a Belső térköz mező való.',
    'flex.grow':'Azt szabályozza, mennyire vegyen fel szabad helyet a gyermek a Flex konténerben. 0 nem növekszik, 1 a többi 1-es gyermekkel egyenlően osztozik.',
    'flex.shrink':'Azt szabályozza, mennyire zsugorodhat a gyermek, ha kevés a hely. 0 megtartja a méretet és kilóghat; 1 engedi a zsugorodást.',
    'flex.basis':'A Flex gyermek kiinduló mérete a növekedés és zsugorodás előtt. Auto a saját méretéből indul, százalék a konténerhez viszonyít.',
    'flex.alignSelf':'Csak ezt az egy gyermeket igazítja felül a szülő közös Elem igazítása beállításához képest. Használd például egy kiemelt gomb középre helyezésére úgy, hogy a többi elem helye ne változzon.',
    'grid.columns':'A Grid oszlopainak száma és szélessége. A 2 oszlopos preset egyenlő oszlopokat készít; mobilon válassz külön egyszerűbb kiosztást.',
    'grid.rows':'A Grid sorainak méretezése. Az Auto a tartalomhoz igazodik, az 1fr a szabad hely arányos részét foglalja el.',
    'grid.column':'A gyermek helye az oszloprácsban: az 1–4 érték az adott oszlopba teszi. Az „1 / -1” a teljes rácsszélességen átível; a pozíció az aktuális reszponzív nézet sajátja.',
    'grid.row':'A gyermek helye a sorrácsban: az 1–4 érték az adott sorba teszi. Az „1 / -1” az összes soron átível; ütköző elemek egymást fedhetik, ezért ellenőrizd az előnézetet.',
    'grid.rowGap':'A Grid sorai közötti távolság, px/rem/em vagy százalék formájában. Ez csak függőleges közöket ad; az oszlopok közötti távolságot külön, az Oszlopköz mező szabályozza.',
    'grid.columnGap':'A Grid oszlopai közötti vízszintes távolság, px/rem/em vagy százalék formájában. A sorok közötti távolságot külön, a Sorköz mező szabályozza.',
    'advanced.nodeName':'Belső technikai név a vászon réteglistájában. Az olvasó által látott szöveget a Tartalom mezőben módosítsd.'
  };
  return help[property.id] || `${property.label || 'Ez a beállítás'} a kijelölt elem megjelenését szabályozza. A változás az aktuális nézetben látszik; tablet- és mobilnézetben külön értéket is megadhatsz. Próbáld ki, majd ellenőrizd az előnézetben és mentés után a publikált oldalon.`;
}
