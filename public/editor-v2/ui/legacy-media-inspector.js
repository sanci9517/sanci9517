import {normalizeCustomAspectRatio} from '../core/media-aspect-ratio.js?v=20261221-editor-image-aspect-ratio-v1';
import {legacyMediaInspectorValues,legacyImagePresentation,legacyImageCaption} from '../core/legacy-media-source.js?v=20261222-res013-font-registry-v2&image-ratio=v1&responsive-assets=v1';
import {safeMediaUrl} from '../core/element-content.js?v=20261222-res013-font-registry-v2';
import {createCompositionInputs} from './composition-inputs.js?v=20261202-editor-feature-batch-v1';
import {IMAGE_MIMES,mediaAssetPicker,setMediaAssetPickerSelection} from './element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';

export function renderLegacyMediaInspector(node,apply,{pending=()=>{}}={}){
 const model={...(node.props||{})},composition=createCompositionInputs(pending);
 const enforcePlaybackSafety=node.metadata?.editorContentVersion===1;
 const route=(control,key)=>{control.dataset.inspectorCommand='element.update';control.dataset.inspectorKey='props.'+key;return control;};
 let sourcePicker,posterPicker,captionsPicker;
 const textInputs=new Map();
 const save=(patch,options,origin)=>{
  const before=legacyMediaInspectorValues(model);
  const next={...model,...patch},oldSource=model.assetId,oldPoster=model.posterAssetId,oldCaptions=model.captionsAssetId;
  const result=apply(next,options);
  if(result!==false){
   Object.assign(model,next);
   const current=legacyMediaInspectorValues(model);
   if(origin!=='assetId'&&oldSource!==model.assetId&&sourcePicker?.isConnected)setMediaAssetPickerSelection(sourcePicker,current.assetId);
   if(origin!=='posterAssetId'&&oldPoster!==model.posterAssetId&&posterPicker?.isConnected)setMediaAssetPickerSelection(posterPicker,current.posterAssetId);
   if(origin!=='captionsAssetId'&&oldCaptions!==model.captionsAssetId&&captionsPicker?.isConnected)setMediaAssetPickerSelection(captionsPicker,model.captionsAssetId);
   for(const key of ['src','poster','alt']){
    const input=textInputs.get(key);
    if(key!==origin&&input?.isConnected&&before[key]!==current[key])composition.setCommitted(input,current[key]);
   }
   refreshWarnings();
  }
  return result;
 };
 const update=(key,value)=>save({[key]:value});
 const updateMediaUrl=(key,assetKey,value,options)=>{
  const normalized=value.trim();
  if(normalized&&!safeMediaUrl(normalized))throw new Error('Adj meg HTTP(S)-címet vagy / jellel kezdődő webhelyútvonalat.');
  return save({[key]:normalized,[assetKey]:''},options,key);
 };
 const text=(label,key,value,onChange)=>{
  const wrap=route(document.createElement('label'),key);wrap.className='field';wrap.append(document.createTextNode(label));
  const input=document.createElement('input');input.value=value??'';input.disabled=Boolean(node.locked);input.setAttribute('aria-label',label);
  textInputs.set(key,input);wrap.append(input,composition.attach(input,onChange));return wrap;
 };
 const section=document.createElement('section');section.className='legacy-media-inspector';
 const mediaLabel={image:'Kép',video:'Videó',audio:'Hang'}[node.type];
 const mediaPickerLabel=label=>{
   const field=document.createElement('div');field.className='field';
   const title=document.createElement('span');title.id='legacy-media-label-'+crypto.randomUUID();title.textContent=label;field.append(title);section.append(field);return title.id;
 };
 const values=legacyMediaInspectorValues(model);
 section.append(text(mediaLabel+' URL','src',values.src,(value,options)=>updateMediaUrl('src','assetId',value,options)));
 if(node.type==='image'){
   const sourceLabelId=mediaPickerLabel('Kép a Médiatárból');
   section.append(sourcePicker=mediaAssetPicker(values.assetId,(id,asset)=>{
     const alt=typeof asset?.altText==='string'?asset.altText.trim().slice(0,250):'';
     const caption=typeof asset?.caption==='string'?asset.caption.trim().slice(0,500):'';
     // Only one source is active after a user edit. A persisted dual-source
     // document is not rewritten merely by opening the Inspector.
     return save({assetId:id,src:'',...(id&&alt&&model.decorative!==true&&!legacyMediaInspectorValues(model).alt.trim()?{alt}:{}),...(id&&caption&&!legacyImageCaption(model).trim()?{caption}:{})},undefined,'assetId');
   },{disabled:Boolean(node.locked),mimes:IMAGE_MIMES,ariaLabelledBy:sourceLabelId}));route(sourcePicker,'assetId');
   for(const [device,label] of [['tablet','Tablet kép a Médiatárból'],['mobile','Mobil kép a Médiatárból']]){
     const responsiveLabelId=mediaPickerLabel(label);
     const variantKey=device+'AssetId';const key=variantKey;
     const picker=mediaAssetPicker(typeof model[variantKey]==='string'?model[variantKey]:'',(id)=>{
       return save({[variantKey]:id},undefined,key);
     },{disabled:Boolean(node.locked),mimes:IMAGE_MIMES,ariaLabelledBy:responsiveLabelId});
     picker.dataset.inspectorCommand='element.update';picker.dataset.inspectorKey='props.'+key;section.append(picker);
   }
   section.append(text('Kép leírása (alt)','alt',values.alt,(value,options)=>save({alt:value},options,'alt')));
   section.append(text('Képaláírás (opcionális)','caption',legacyImageCaption(model),(value,options)=>save({caption:value},options)));
   const objectFit=route(document.createElement('select'),'objectFit');objectFit.setAttribute('aria-label','Kép illesztése');
   for(const [value,label] of [['cover','Kitöltés (vágással)'],['contain','Teljes kép (vágás nélkül)'],['fill','Nyújtás'],['none','Eredeti méret'],['scale-down','Csak kicsinyítés']]){
     const option=document.createElement('option');option.value=value;option.textContent=label;objectFit.append(option)
   }
   const appearance=legacyImagePresentation({...model,ratioCustom:undefined});
   objectFit.value=appearance.fit;
   objectFit.disabled=Boolean(node.locked);objectFit.onchange=()=>{if(update('objectFit',objectFit.value)===false)objectFit.value=appearance.fit;};section.append(objectFit);
   const ratio=route(document.createElement('select'),'ratio');ratio.setAttribute('aria-label','Képarány');
   for(const [value,label] of [['auto','Eredeti'],['16 / 9','16:9 – széles'],['4 / 3','4:3'],['1 / 1','1:1 – négyzet'],['3 / 4','3:4 – álló']]){
     const option=document.createElement('option');option.value=value;option.textContent=label;ratio.append(option);
   }
   ratio.value=appearance.ratio;ratio.disabled=Boolean(node.locked);ratio.onchange=()=>{if(update('ratio',ratio.value)===false)ratio.value=appearance.ratio;};section.append(ratio);
   for(const [key,label,help] of [
     ['ratioCustom','Egyedi képarány','Például 720:580. Üresen a kiválasztott képarány érvényes.'],
     ['ratioTabletCustom','Egyedi képarány tableten','Üresen az általános képarányt használja.'],
     ['ratioMobileCustom','Egyedi képarány mobilon','Üresen az általános képarányt használja.']
   ]){
     const row=text(label,key,typeof model[key]==='string'?model[key]:'',(value,options)=>save({[key]:normalizeCustomAspectRatio(value)},options,key));
     const input=row.querySelector('input');input.maxLength=20;
     const hint=document.createElement('small');hint.id='legacy-image-ratio-'+crypto.randomUUID();hint.textContent=help;row.append(hint);
     const described=input.getAttribute('aria-describedby');input.setAttribute('aria-describedby',[described,hint.id].filter(Boolean).join(' '));
     section.append(row);
   }
   for(const [key,label,value] of [['focalX','Kivágás vízszintesen',appearance.focalX],['focalY','Kivágás függőlegesen',appearance.focalY]]){
     const row=route(document.createElement('label'),key);row.className='inspector-image-focal';
     const title=document.createElement('span');title.textContent=label;
     const range=document.createElement('input');range.type='range';range.min='0';range.max='100';range.step='1';
     range.value=String(value);range.setAttribute('aria-label',label);range.disabled=Boolean(node.locked);
     const output=document.createElement('output');output.textContent=range.value+'%';
     range.oninput=()=>{output.textContent=range.value+'%'};
     range.onchange=()=>{if(update(key,Number(range.value))===false){range.value=String(value);output.textContent=range.value+'%';}};
     row.append(title,range,output);section.append(row);
   }
   const loading=route(document.createElement('select'),'loading');loading.setAttribute('aria-label','Kép betöltése');
   for(const [value,label] of [['lazy','Késleltetett betöltés'],['eager','Azonnali betöltés']]){
     const option=document.createElement('option');option.value=value;option.textContent=label;loading.append(option);
   }
   loading.value=appearance.loading;loading.disabled=Boolean(node.locked);loading.onchange=()=>{if(update('loading',loading.value)===false)loading.value=appearance.loading;};section.append(loading);
   const decoration=route(document.createElement('label'),'decorative');decoration.className='inspector-toggle';
   const decorative=document.createElement('input');decorative.type='checkbox';
   decorative.setAttribute('aria-label','Csak díszítő kép');decorative.checked=appearance.decorative;decorative.disabled=Boolean(node.locked);
   decorative.onchange=()=>{if(update('decorative',decorative.checked)===false)decorative.checked=appearance.decorative;};
   decoration.append(decorative,document.createTextNode('Csak díszítő kép (üres alt szöveg)'));section.append(decoration);
 }else{
   const isVideo=node.type==='video';
   const playableMimes=isVideo?['video/webm']:['audio/mpeg','audio/ogg','audio/wav'];
   const sourceLabelId=mediaPickerLabel((isVideo?'Videó':'Hang')+' a Médiatárból');
   section.append(sourcePicker=mediaAssetPicker(values.assetId,id=>save({assetId:id,src:''},undefined,'assetId'),{disabled:Boolean(node.locked),mimes:playableMimes,selectedKind:isVideo?'video':'audio',ariaLabelledBy:sourceLabelId}));route(sourcePicker,'assetId');
   const toggles=[
     ['controls','Lejátszóvezérlők megjelenítése',model?.controls!==false],
     ['loop','Folyamatos ismétlés',model?.loop===true],
     ...(isVideo?[
       ['muted','Videó némítása',model?.muted===true],
       ['autoplay','Automatikus videóindítás (csak némítva)',model?.autoplay===true]
     ]:[])
   ];
   for(const [key,labelText,checked] of toggles){
     const row=route(document.createElement('label'),key);row.className='inspector-toggle';
     const input=document.createElement('input');input.type='checkbox';
     input.checked=checked;input.disabled=Boolean(node.locked);
     input.setAttribute('aria-label',labelText);
     input.onchange=()=>{if(update(key,input.checked)===false)input.checked=checked;};
     row.append(input,document.createTextNode(labelText));section.append(row);
   }
   if(isVideo){
     section.append(text('Videó borítókép URL','poster',values.poster,(value,options)=>updateMediaUrl('poster','posterAssetId',value,options)));
     const posterLabelId=mediaPickerLabel('Videó borítóképe a Médiatárból');
     section.append(posterPicker=mediaAssetPicker(values.posterAssetId,id=>save({posterAssetId:id,poster:''},undefined,'posterAssetId'),{disabled:Boolean(node.locked),mimes:IMAGE_MIMES,ariaLabelledBy:posterLabelId}));route(posterPicker,'posterAssetId');
   }
   const captionLabelId=mediaPickerLabel(isVideo?'Videó felirata a Médiatárból':'Hang átirata / felirata a Médiatárból');
   section.append(captionsPicker=mediaAssetPicker(model.captionsAssetId,id=>save({captionsAssetId:id,captionsLanguage:id?(typeof model.captionsLanguage==='string'&&model.captionsLanguage.trim()?model.captionsLanguage:'hu'):''},undefined,'captionsAssetId'),{disabled:Boolean(node.locked),mimes:['text/vtt'],selectedKind:'text',ariaLabelledBy:captionLabelId}));route(captionsPicker,'captionsAssetId');
   section.append(text('Felirat nyelve (BCP 47)','captionsLanguage',typeof model.captionsLanguage==='string'?model.captionsLanguage:'',(value,options)=>save({captionsLanguage:value.trim()},options,'captionsLanguage')));
   const notice=document.createElement('small');notice.className='content-field-help';
   notice.textContent='A felirat vagy átirat a mentés után is piszkozat marad; csak a külön közzétett médiaelemen jelenik meg. Példa nyelvkód: hu vagy en-US.';
   section.append(notice);
 }
 const help=document.createElement('p');help.className='content-field-help';
 help.textContent='HTTPS/HTTP hivatkozás vagy / jellel kezdődő webhelyútvonal használható. A szerkesztő és a publikus oldal ugyanúgy ellenőrzi.';
 section.append(help);
 const warnings=document.createElement('div');section.append(warnings);
 const warningIds=new Map();
 const warning=(text,keys,{publicationOnly=false}={})=>{
  const message=document.createElement('p');
  if(!warningIds.has(text))warningIds.set(text,'legacy-media-validation-'+crypto.randomUUID());
  message.id=warningIds.get(text);message.className='property-validation';message.setAttribute('role','status');
  // These messages describe already persisted model values, not a pending
  // composition/input candidate. Keep them visible and linked to fields, but
  // do not trap the user on a legacy element when they select another layer.
  message.dataset.validationKind=publicationOnly?'publication':'stored';message.textContent=text;
  for(const key of keys){
   const routeControl=section.querySelector(`[data-inspector-key="props.${key}"]`);
   if(!routeControl)continue;
   const controls=routeControl.matches('input,select,textarea,button')?[routeControl]:routeControl.querySelectorAll('input:not([type="hidden"]),select,textarea,button[aria-controls]');
   for(const control of controls){
    const ids=(control.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
    if(!ids.includes(message.id))control.setAttribute('aria-describedby',[...ids,message.id].join(' '));
   }
  }
  return message;
 };
 function refreshWarnings(){
  for(const old of warnings.querySelectorAll('[id]'))for(const control of section.querySelectorAll('[aria-describedby]')){
   const ids=(control.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==old.id);
   if(ids.length)control.setAttribute('aria-describedby',ids.join(' '));else control.removeAttribute('aria-describedby');
  }
  const nextWarnings=document.createElement('div');
  const values=legacyMediaInspectorValues(model);
    const usedFields=['src','assetId',...(node.type==='image'?['alt']:node.type==='video'?['poster','posterAssetId']:[])];
    if(values.invalidFields.some(key=>usedFields.includes(key))){
      const invalid=values.invalidFields.filter(key=>usedFields.includes(key));
      const message=warning('Sérült médiaadat található az elemben. A hibás mező üresen jelenik meg; válassz fájlt vagy adj meg új értéket a javításhoz. A megnyitás nem módosítja a mentett adatot.',invalid);
      message.classList.add('legacy-media-type-warning');nextWarnings.append(message);
    }
    if(node.type==='video'||node.type==='audio'){
        const captionLabel=node.type==='video'?'videó feliratához':'hang átiratához / feliratához';
        const captionsId=typeof model?.captionsAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(model.captionsAssetId);
        const captionsLanguage=typeof model?.captionsLanguage==='string'&&/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(model.captionsLanguage);
        const hasCaption=Boolean(model?.captionsAssetId),hasLanguage=Boolean(model?.captionsLanguage);
        if(hasCaption&&(!captionsId||!captionsLanguage)||!hasCaption&&hasLanguage)nextWarnings.append(warning(`A ${captionLabel} válassz WebVTT-fájlt és adj meg érvényes nyelvkódot, például hu vagy en-US.`,['captionsAssetId','captionsLanguage'],{publicationOnly:true}));
        if(node.type==='video'){
        const poster=values.poster.trim();
        if(poster&&!safeMediaUrl(poster)&&!model?.posterAssetId){
          nextWarnings.append(warning('Érvénytelen borítókép URL. Használj biztonságos HTTPS vagy belső képútvonalat.',['poster','posterAssetId']));
        }
        if(enforcePlaybackSafety&&model?.autoplay===true&&model?.muted!==true){
          nextWarnings.append(warning('Az automatikus videóindítás csak némítva publikálható.',['autoplay','muted'],{publicationOnly:true}));
        }
        if(enforcePlaybackSafety&&model?.controls===false&&!(model?.autoplay===true&&model?.muted===true)){
          nextWarnings.append(warning('A videó vezérlői csak némítva induló háttérvideónál rejthetők el.',['controls','autoplay','muted'],{publicationOnly:true}));
        }
        }
    }
    if(enforcePlaybackSafety&&node.type==='audio'&&model?.controls===false){
        nextWarnings.append(warning('A hanglejátszó vezérlőit nem rejtheted el.',['controls'],{publicationOnly:true}));
    }
    const source=values.src.trim();
    if(source&&!safeMediaUrl(source)){
      nextWarnings.append(warning('Ez a média-URL nem biztonságos vagy nem támogatott; a publikus oldalon sem töltődik be.',['src','assetId']));
    }

  if(warnings.textContent!==nextWarnings.textContent)warnings.replaceChildren(...nextWarnings.childNodes);
 }
 refreshWarnings();return section;
}
