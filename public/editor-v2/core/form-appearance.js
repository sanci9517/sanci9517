// Page Model visual presentation only. The first-party Forms definition,
// validation, consent, uploads, values and publish lifecycle stay server-owned.
export const DEFAULT_FORM_APPEARANCE=Object.freeze({
 version:1,columns:Object.freeze({desktop:2,tablet:1,mobile:1}),labelPosition:'stacked',
 fieldGap:16,fieldPadding:12,borderWidth:1,radius:10,panelPadding:24,panelRadius:18,panelWidth:720,
 panelColor:'#0f172a',inputColor:'#0b1220',borderColor:'#64748b',accentColor:'#e10600',submitAlign:'start',submitVariant:'solid'
});
export const FORM_APPEARANCE_PRESETS=Object.freeze({
 dark:DEFAULT_FORM_APPEARANCE,
 light:Object.freeze({...DEFAULT_FORM_APPEARANCE,panelColor:'#ffffff',inputColor:'#f8fafc',borderColor:'#64748b',accentColor:'#2563eb'}),
 contrast:Object.freeze({...DEFAULT_FORM_APPEARANCE,panelColor:'#000000',inputColor:'#000000',borderColor:'#ffffff',accentColor:'#facc15',borderWidth:2,radius:4,panelRadius:4,submitAlign:'stretch'})
});
const DEVICES=['desktop','tablet','mobile'];
const LIMITS=Object.freeze({fieldGap:[4,48],fieldPadding:[4,24],borderWidth:[1,3],radius:[0,40],panelPadding:[0,48],panelRadius:[0,40],panelWidth:[280,1440]});
const ENUMS=Object.freeze({labelPosition:['stacked','inline'],submitAlign:['start','center','end','stretch'],submitVariant:['solid','outline']});
const COLORS=['panelColor','inputColor','borderColor','accentColor'];
const HEX=/^#[0-9a-f]{6}$/i;
const record=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const fail=key=>{throw new Error(`Érvénytelen űrlapmegjelenés: ${key}`)};
function bounded(value,min,max,key){if(!Number.isInteger(value)||value<min||value>max)fail(key);return value}

// A missing/null property preserves the existing runtime styling verbatim.
// Only JSON data is accepted; no unrestricted CSS, selectors, HTML, hidden
// controls or field/consent values can enter the appearance contract.
export function normalizeFormAppearance(value){
 if(value===undefined||value===null)return null;
 if(!record(value)||!Object.hasOwn(value,'version')||value.version!==1)fail('version');
 if(Object.keys(value).some(key=>!Object.hasOwn(DEFAULT_FORM_APPEARANCE,key)))fail('ismeretlen mező');
 const result={...DEFAULT_FORM_APPEARANCE,columns:{...DEFAULT_FORM_APPEARANCE.columns}};
 if(Object.hasOwn(value,'columns')){
  if(!record(value.columns)||Object.keys(value.columns).some(key=>!DEVICES.includes(key)))fail('columns');
  for(const device of DEVICES)if(Object.hasOwn(value.columns,device))result.columns[device]=bounded(value.columns[device],1,device==='mobile'?2:3,`columns.${device}`);
 }
 for(const [key,[min,max]] of Object.entries(LIMITS))if(Object.hasOwn(value,key))result[key]=bounded(value[key],min,max,key);
 for(const [key,allowed] of Object.entries(ENUMS))if(Object.hasOwn(value,key)){
  if(!allowed.includes(value[key]))fail(key);result[key]=value[key];
 }
 for(const key of COLORS)if(Object.hasOwn(value,key)){
  if(typeof value[key]!=='string'||!HEX.test(value[key]))fail(key);result[key]=value[key].toLowerCase();
 }
 return result;
}

function luminance(color){
 const channel=c=>{const x=parseInt(c,16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
 return .2126*channel(color.slice(1,3))+.7152*channel(color.slice(3,5))+.0722*channel(color.slice(5,7));
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function textColor(background){return contrast('#ffffff',background)>=contrast('#000000',background)?'#ffffff':'#000000'}

// An allowlisted serialization. Color corrections keep the label, controls,
// error message and CTA readable even when the editor picks identical colors.
export function formAppearanceAttributes(value,{device='desktop'}={}){
 let style;
 try{style=normalizeFormAppearance(value)}catch{return ''}
 if(!style)return '';
 const columns=style.columns[DEVICES.includes(device)?device:'desktop'];
 const panelText=textColor(style.panelColor), inputText=textColor(style.inputColor);
 const buttonColor=style.submitVariant==='outline'&&contrast(style.accentColor,style.panelColor)<4.5?panelText:style.accentColor;
 const controlBorder=contrast(style.borderColor,style.inputColor)>=3&&contrast(style.borderColor,style.panelColor)>=3?style.borderColor:panelText;
 const accent=contrast(style.accentColor,style.panelColor)>=3?style.accentColor:panelText;
 const buttonText=style.submitVariant==='solid'?textColor(buttonColor):buttonColor;
 const variables={
  columns,gap:`${style.fieldGap}px`,padding:`${style.fieldPadding}px`,border:`${style.borderWidth}px`,radius:`${style.radius}px`,
  'panel-padding':`${style.panelPadding}px`,'panel-radius':`${style.panelRadius}px`,'panel-width':`${style.panelWidth}px`,
  'panel-bg':style.panelColor,'input-bg':style.inputColor,'control-border':controlBorder,'panel-text':panelText,'input-text':inputText,
  accent,'button-bg':style.submitVariant==='solid'?buttonColor:'transparent','button-border':style.submitVariant==='outline'?buttonColor:accent,'button-text':buttonText,
  'input-scheme':inputText==='#ffffff'?'dark':'light','panel-scheme':panelText==='#ffffff'?'dark':'light','submit-align':style.submitAlign
 };
 return `data-form-appearance="1" data-form-columns="${columns}" data-form-label-position="${style.labelPosition}" style="${Object.entries(variables).map(([key,v])=>`--sanci-form-${key}:${v}`).join(';')}"`;
}

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const CAPTION_TYPES=['text','email','tel','url','number','date','datetime','slider','file'];
const scalar=value=>typeof value==='string'||typeof value==='number'?String(value):'';
const boundedPreviewText=value=>esc(scalar(value).slice(0,4000));
const SAMPLE=Object.freeze({name:'Mintaűrlap',fields:[{id:'sample1',type:'text',label:'Név'},{id:'sample2',type:'email',label:'E-mail'},{id:'sample3',type:'textarea',label:'Üzenet'}],consent:{text:'Az adatkezelési tájékoztatót elfogadom.'}});
function fieldMarkup(field){
 if(!record(field))return '';
 const caption=boundedPreviewText(field.label),help=field.helpText?`<small>${boundedPreviewText(field.helpText)}</small>`:'';
 const defaultValue=field.defaultValue, textValue=boundedPreviewText(defaultValue);
 const options=Array.isArray(field.options)?field.options.slice(0,20).filter(v=>typeof v==='string'):[];
 const disabled=' disabled tabindex="-1"';
 if(field.type==='radio'||field.type==='checkbox_group'){
  const radio=field.type==='radio',group=radio?'creator-form-radio-group':'creator-form-field creator-form-checkbox-group',optionClass=radio?'creator-form-radio-option':'creator-form-checkbox-option';
  const checked=value=>radio?defaultValue===value:Array.isArray(defaultValue)&&defaultValue.includes(value);
  return `<div class="${group}">${radio?`<legend>${caption}</legend>`:`<span>${caption}</span>`}${options.map(value=>`<label class="${optionClass}"><input type="${radio?'radio':'checkbox'}"${disabled}${checked(value)?' checked':''}><span>${boundedPreviewText(value)}</span></label>`).join('')}${help}</div>`;
 }
 if(field.type==='checkbox')return `<div class="creator-form-field"><label class="creator-form-checkbox"><input type="checkbox"${disabled}${defaultValue===true?' checked':''}><span>${caption}</span></label>${help}</div>`;
 let input='',extra='';
 if(field.type==='textarea')input=`<textarea${disabled}>${textValue}</textarea>`;
 else if(field.type==='select')input=`<select${disabled}><option${defaultValue===undefined?' selected':''}>Válassz…</option>${options.map(value=>`<option${defaultValue===value?' selected':''}>${boundedPreviewText(value)}</option>`).join('')}</select>`;
 else if(CAPTION_TYPES.includes(field.type)){
  const type=field.type==='datetime'?'datetime-local':field.type==='slider'?'range':field.type;
  if(type==='range'){
   const finite=(v,fallback)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
   const min=finite(field.min,0),max=finite(field.max,100),step=finite(field.step,1),value=finite(defaultValue,(min+max)/2);
   input=`<input type="range"${disabled} min="${min}" max="${max}" step="${step}" value="${value}">`;
   extra=`<output class="creator-form-slider-value">${value}</output>`;
  }else if(type==='file'){
   input=`<input type="file"${disabled}>`;
   extra='<small class="creator-form-upload-status">Egy fájl, legfeljebb 5 MiB. JPEG, PNG, WebP vagy PDF. A fájl nem jelenik meg előnézetként.</small>';
  }else input=`<input type="${type}"${disabled} value="${textValue}">`;
 }else return '';
 return `<label class="creator-form-field"><span>${caption}</span>${input}${help}${extra}</label>`;
}

// This is an inert visual mirror of an authenticated Forms draft; it does not
// fetch anything itself, bind input names, execute conditions or emit a form.
// When no definition is available, the preview is explicitly a generic sample.
export function formAppearancePreviewMarkup(definition){
 const actual=record(definition)&&Array.isArray(definition.fields)&&record(definition.consent);
 const source=actual?definition:SAMPLE;
 const fields=source.fields.slice(0,24),shown=[],visible=new Map();
 for(const field of fields){
  if(!record(field))continue;
  let isVisible=true;
  if(record(field.condition)){
   const dependency=fields.find(candidate=>candidate?.id===field.condition.fieldId);
   const value=dependency&&visible.get(dependency.id)!==false?(dependency.defaultValue??(dependency.type==='checkbox'?false:dependency.type==='checkbox_group'?[]:'')):undefined;
   isVisible=Array.isArray(value)?value.includes(field.condition.equals):value===field.condition.equals;
  }
  visible.set(field.id,isVisible);
  if(isVisible)shown.push(fieldMarkup(field));
 }
 const conditional=fields.some(f=>record(f?.condition));
 const submitLabel=typeof source.submitLabel==='string'&&source.submitLabel.trim()&&source.submitLabel.length<=120?source.submitLabel.trim():'Küldés';
 const note=actual?'Űrlappiszkozat · vizuális előnézet, beküldés nélkül.':'Minta-mezők · csak vizuális előnézet, nem a hozzárendelt űrlap.';
 return `<p class="creator-form-appearance-note">${note}${conditional?' A feltételes mezők az alapértékek szerinti kezdeti állapotban láthatók.':''}</p><section inert aria-hidden="true" class="creator-form creator-form-appearance-preview"><h2>${boundedPreviewText(source.name)}</h2>${shown.join('')}<div class="creator-form-consent-wrap"><label class="creator-form-consent"><input type="checkbox" disabled tabindex="-1"><span>${boundedPreviewText(source.consent.text)}</span></label>${source.consent.privacyUrl?'<span class="creator-form-appearance-privacy">Adatkezelési tájékoztató</span>':''}</div><button type="button" disabled tabindex="-1">${boundedPreviewText(submitLabel)}</button><p class="creator-form-status"></p></section>`;
}
