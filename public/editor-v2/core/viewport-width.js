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
