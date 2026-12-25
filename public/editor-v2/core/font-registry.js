/*
 * One bounded typography registry shared by the Inspector, Rich Text, Canvas
 * and published renderer. Bundled files are first-party, local WOFF2 assets;
 * system entries do not claim a downloadable asset. Missing native weights or
 * italics may be synthesized by CSS, so the registry records source coverage
 * separately from the safe authored weight/style range.
 */
const system=(family,label,fallback)=>({family,label,source:'system',fallback,weights:'100 900',styles:Object.freeze(['normal','italic']),synthesis:true});
const bundled=(family,label,assets,weights, fallback)=>({family,label,source:'bundled',assets:Object.freeze(assets),weights,styles:Object.freeze(['normal','italic']),synthesis:true,fallback});

export const FONT_REGISTRY=Object.freeze([
  system('inherit','Öröklött','inherit'),
  system('system-ui','Rendszer','system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'),
  bundled('Inter','SANCI · Inter',['/assets/sanci-v3/type/inter-latin.woff2','/assets/sanci-v3/type/inter-latin-ext.woff2'],'400 700','Inter, ui-sans-serif, system-ui, sans-serif'),
  bundled('Bricolage Grotesque','SANCI · Bricolage Grotesque',['/assets/sanci-v3/type/bricolage-latin.woff2','/assets/sanci-v3/type/bricolage-latin-ext.woff2'],'600 800','"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif'),
  bundled('Caveat','Kézírás · Caveat',['/assets/sanci-v3/type/caveat-latin.woff2','/assets/sanci-v3/type/caveat-latin-ext.woff2'],'600 600','Caveat, "Comic Sans MS", cursive'),
  system('Arial','Arial','Arial, Helvetica, sans-serif'),
  system('Aptos','Aptos','Aptos, "Segoe UI", sans-serif'),
  system('Calibri','Calibri','Calibri, "Segoe UI", sans-serif'),
  system('Cambria','Cambria','Cambria, Georgia, serif'),
  system('Georgia','Georgia','Georgia, "Times New Roman", serif'),
  system('Tahoma','Tahoma','Tahoma, Verdana, sans-serif'),
  system('Trebuchet MS','Trebuchet MS','"Trebuchet MS", Arial, sans-serif'),
  system('Verdana','Verdana','Verdana, Geneva, sans-serif'),
  system('Times New Roman','Times New Roman','"Times New Roman", Times, serif'),
  system('Courier New','Courier New','"Courier New", Courier, monospace'),
  system('monospace','Monospace','ui-monospace, SFMono-Regular, Consolas, monospace'),
  system('sans-serif','Sans serif','ui-sans-serif, system-ui, sans-serif'),
  system('serif','Serif','ui-serif, Georgia, serif')
].map(entry=>Object.freeze(entry)));

const byFamily=new Map(FONT_REGISTRY.map(entry=>[entry.family,entry]));
export const FONT_FAMILIES=Object.freeze(FONT_REGISTRY.map(entry=>entry.family));
export const FONT_OPTIONS=Object.freeze(FONT_REGISTRY.filter(entry=>entry.family!=='inherit').map(entry=>Object.freeze([entry.label,entry.family])));
const FONT_ASSET_TOKEN=/^media:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
export function fontAssetId(value){return typeof value==='string'?value.match(FONT_ASSET_TOKEN)?.[1]?.toLowerCase()||null:null}
export function fontAssetToken(id){return typeof id==='string'&&FONT_ASSET_TOKEN.test('media:'+id)?'media:'+id.toLowerCase():null}
export function isFontFamily(value){return typeof value==='string'&&(byFamily.has(value)||fontAssetId(value)!==null)}
export function collectFontAssetIds(value,out=new Set(),depth=0){
  if(depth>32||!value||typeof value!=='object')return out;
  if(Array.isArray(value)){for(const item of value)collectFontAssetIds(item,out,depth+1);return out}
  for(const [key,item] of Object.entries(value)){
    if(key==='fontFamily'){const id=fontAssetId(item);if(id)out.add(id)}
    if(item&&typeof item==='object')collectFontAssetIds(item,out,depth+1);
  }
  return out;
}
export function fontFamilyStack(family){
  const assetId=fontAssetId(family);
  if(assetId)return `"creator-font-${assetId}", system-ui, sans-serif`;
  const entry=byFamily.get(family);
  return entry?.fallback||'system-ui, sans-serif';
}
export function getFontDefinition(family){return byFamily.get(family)||null;}
export function normalizeMediaFontFace(value){
  const rawWeight=value&&typeof value.fontWeight==='string'?value.fontWeight.trim():'';
  const weights=/^(?:[1-9]\d{0,2}|1000)(?: (?:[1-9]\d{0,2}|1000))?$/.test(rawWeight)&&(!rawWeight.includes(' ')||Number(rawWeight.split(' ')[0])<Number(rawWeight.split(' ')[1]));
  return Object.freeze({fontWeight:weights?rawWeight:'400',fontStyle:value?.fontStyle==='italic'?'italic':'normal'});
}
export function mediaFontFaceRule(id,url,descriptor){
  if(!fontAssetToken(id)||typeof url!=='string'||!/^\/[a-z0-9/_?=&-]+$/i.test(url))return '';
  const face=normalizeMediaFontFace(descriptor);
  return `@font-face{font-family:"creator-font-${id.toLowerCase()}";src:url("${url}") format("woff2");font-style:${face.fontStyle};font-weight:${face.fontWeight};font-display:swap}`;
}
