/* Editor and public preview share the actual CSS viewport boundaries. This
 * setting is view-only: it does not enter the Page Model or publish a page. */
export const VIEWPORT_WIDTHS=Object.freeze({desktop:1440,tablet:768,mobile:390});
export const MIN_PREVIEW_WIDTH=240;
export const MAX_PREVIEW_WIDTH=2560;
export function deviceForViewportWidth(width){return width<=700?'mobile':width<=900?'tablet':'desktop'}
export function normalizePreviewWidth(value){
 if(typeof value==='string'&&!/^\d{3,4}$/.test(value.trim()))return null;
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const width=Number(value);
 return Number.isInteger(width)&&width>=MIN_PREVIEW_WIDTH&&width<=MAX_PREVIEW_WIDTH?width:null;
}

// Account UI preferences accept only integer widths within the device's real
// CSS breakpoint. Unknown keys never enter the stored preference payload.
export function isValidViewportWidths(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 return Object.entries(value).every(([device,width])=>Object.hasOwn(VIEWPORT_WIDTHS,device)&&
  typeof width==='number'&&normalizePreviewWidth(width)===width&&deviceForViewportWidth(width)===device);
}
export function normalizeViewportWidths(value){
 const normalized={...VIEWPORT_WIDTHS};
 if(isValidViewportWidths(value))Object.assign(normalized,value);
 return normalized;
}

// One catalog drives editable Canvas width presets and bound saved-draft dimensions.
export const PREVIEW_HEIGHTS=Object.freeze({desktop:900,tablet:1024,mobile:844});
export const PREVIEW_DEVICE_LABELS=Object.freeze({desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'});
export const PREVIEW_DEVICE_PRESETS=Object.freeze([
 ['compact-phone','Kis telefon',320,568],
 ['standard-phone','Telefon',390,844],
 ['large-phone','Nagy telefon',430,932],
 ['compact-tablet','Kis tablet',768,1024],
 ['large-tablet','Nagy tablet',834,1194],
 ['laptop','Laptop',1366,768],
 ['desktop','Asztali',1440,900],
 ['wide-desktop','Széles asztali',1920,1080]
].map(([id,label,width,height])=>Object.freeze({id,label,width,height})));
export const MAX_CUSTOM_DEVICE_PRESETS=12;
const CUSTOM_PRESET_ID=/^custom-[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/u;
const CUSTOM_PRESET_LABEL_MAX=32;
export function isValidCustomDevicePresets(value){
 if(!Array.isArray(value)||value.length>MAX_CUSTOM_DEVICE_PRESETS)return false;
 const ids=new Set(),labels=new Set();
 return value.every(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.id!=='string'||!CUSTOM_PRESET_ID.test(item.id)||
   typeof item.label!=='string'||item.label!==item.label.trim()||item.label.length<1||item.label.length>CUSTOM_PRESET_LABEL_MAX||/[\u0000-\u001f\u007f]/u.test(item.label)||
   normalizePreviewWidth(item.width)!==item.width||normalizePreviewWidth(item.height)!==item.height||
   PREVIEW_DEVICE_PRESETS.some(preset=>preset.id===item.id))return false;
  const label=item.label.toLocaleLowerCase();
  if(ids.has(item.id)||labels.has(label))return false;
  ids.add(item.id);labels.add(label);return true;
 });
}
export function normalizeCustomDevicePresets(value){
 if(!isValidCustomDevicePresets(value))return [];
 return value.map(({id,label,width,height})=>({id,label,width,height}));
}
export function customDevicePresetId(randomId){
 const source=typeof randomId==='string'?randomId:'';
 const safe=source.replace(/[^A-Za-z0-9._:-]/gu,'').slice(0,64);
 return safe?`custom-${safe}`:null;
}
export function previewDimensions(width,height){
 const w=normalizePreviewWidth(width),h=normalizePreviewWidth(height);
 return w===null||h===null?null:{width:w,height:h,device:deviceForViewportWidth(w)};
}
export function comparisonViewports(remembered){
 return Object.keys(VIEWPORT_WIDTHS).map(device=>{
  const size=remembered[device],valid=previewDimensions(size?.width,size?.height);
  return valid?.device===device?valid:{device,width:VIEWPORT_WIDTHS[device],height:PREVIEW_HEIGHTS[device]};
 });
}

/** Accept only known, device-consistent widths from an outer preview URL. */
export function previewWidthsFromParams(params){
 const widths={};
 for(const device of Object.keys(VIEWPORT_WIDTHS)){
  const width=normalizePreviewWidth(params.get(device+'Width'));
  if(width!==null&&deviceForViewportWidth(width)===device)widths[device]=width;
 }
 return widths;
}

/** Heights are viewport preferences, not breakpoints; reject non-integer or out-of-range values. */
export function previewHeightsFromParams(params){
 const heights={};
 for(const device of Object.keys(VIEWPORT_WIDTHS)){
  const height=normalizePreviewWidth(params.get(device+'Height'));
  if(height!==null)heights[device]=height;
 }
 return heights;
}
