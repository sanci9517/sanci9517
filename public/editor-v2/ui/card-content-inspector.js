import {defaultCardContent,CARD_VARIANTS,cardActionValidationError} from '../core/card-content.js?v=20261222-res013-font-registry-v2';
import {createCompositionInputs} from './composition-inputs.js?v=20261202-editor-feature-batch-v1';
import {IMAGE_MIMES,mediaAssetPicker,setMediaAssetPickerSelection} from './element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';

export function renderCardInspector(node,update,{pending=()=>{}}={}){
 const model={...defaultCardContent(),...(node.props?.cardContent||{})};
 const invalidCtaValue=Boolean(cardActionValidationError(model));
 const composition=createCompositionInputs(pending);
 const section=document.createElement('section');section.className='card-content-inspector';
 const route=(control,key)=>{control.dataset.inspectorCommand='element.update';control.dataset.inspectorKey='props.cardContent.'+key;return control;};
 section.append(Object.assign(document.createElement('h3'),{textContent:'Kártya tartalma'}));
 if(invalidCtaValue){
  const warning=document.createElement('p');warning.className='property-validation card-content-inspector-error';warning.setAttribute('role','alert');
  warning.textContent='A mentett kártyagomb tartalma hibás vagy nem támogatott. A javításig az eredeti adatot változatlanul őrizzük.';section.append(warning);
  const repair=document.createElement('button');repair.type='button';repair.className='card-content-recovery';repair.dataset.cardAction='repair-invalid-cta';repair.textContent='A hibás kártyagomb eltávolítása és javítása';repair.disabled=Boolean(node.locked);
  repair.onclick=()=>{if(!repair.disabled)save({actionLabel:'',actionHref:'',newWindow:false});};section.append(repair);
 }
 let picker;
 const save=(patch,options)=>{
  const next={...model,...patch},previousAsset=model.imageAssetId;
  const result=update(next,options);
  if(result!==false){
   Object.assign(model,next);
   // A live URL edit clears only the picker view, without a second command
   // or replacing the composing text field. Structural picker edits rerender.
   if(previousAsset!==model.imageAssetId&&picker?.isConnected)setMediaAssetPickerSelection(picker,model.imageAssetId);
  }
  return result;
 };
 const text=(label,key,{multiline=false,source=false,trim=false}={})=>{
  const wrap=route(document.createElement('label'),key);wrap.className='field';wrap.append(Object.assign(document.createElement('span'),{textContent:label}));
  const input=document.createElement(multiline?'textarea':'input');input.value=typeof model[key]==='string'?model[key]:'';input.disabled=Boolean(node.locked);
  input.setAttribute('aria-label',label);
  wrap.append(input,composition.attach(input,(value,options)=>save({[key]:trim?value.trim():value,...(source?{imageAssetId:''}:{})},options)));
  section.append(wrap);
 };
 text('Kártya címe','title');text('Rövid leírás','description',{multiline:true});
 const variant=document.createElement('select');variant.setAttribute('aria-label','Kártya megjelenése');variant.disabled=Boolean(node.locked);
 const labels={solid:'Telített',outline:'Körvonal',glass:'Üveghatás'};
 for(const value of CARD_VARIANTS)variant.append(Object.assign(document.createElement('option'),{value,textContent:labels[value]}));
 route(variant,'variant');variant.value=model.variant;variant.onchange=()=>{if(save({variant:variant.value})===false)variant.value=model.variant;};
 const imageField=document.createElement('div');imageField.className='field';
 const imageLabel=Object.assign(document.createElement('span'),{id:'card-media-label-'+crypto.randomUUID(),textContent:'Kártyakép a Médiatárból'});imageField.append(imageLabel);
 picker=mediaAssetPicker(model.imageAssetId||'',(id,asset)=>{
  const alt=typeof asset?.altText==='string'?asset.altText.trim().slice(0,250):'';
  return save({imageAssetId:id,imageSrc:'',...(alt&&!model.imageAlt.trim()?{imageAlt:alt}:{})})!==false;
 },{disabled:Boolean(node.locked),mimes:IMAGE_MIMES,ariaLabelledBy:imageLabel.id});route(picker,'imageAssetId');
 section.append(variant,imageField,picker);
 text('Kép URL (opcionális)','imageSrc',{source:true,trim:true});text('Kép leírása','imageAlt');
 text('Gomb felirata (opcionális)','actionLabel');text('Gomb hivatkozása','actionHref',{trim:true});
 const check=document.createElement('input');check.type='checkbox';check.checked=Boolean(model.newWindow);check.disabled=Boolean(node.locked);
 check.onchange=()=>{if(save({newWindow:check.checked})===false)check.checked=Boolean(model.newWindow);};
 const label=route(document.createElement('label'),'newWindow');label.className='inspector-toggle';label.append(check,document.createTextNode('Gomb megnyitása új lapon'));section.append(label);
 return section;
}
