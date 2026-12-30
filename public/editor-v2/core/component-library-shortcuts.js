// User-private, lookup-only shortcuts. Never resolve a reference except
// against the current authenticated site's verified active component list.
export const MAX_COMPONENT_FAVORITES=32,MAX_COMPONENT_RECENTS=16;
const site=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
const component=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const refKey=v=>JSON.stringify([v.siteId,v.componentId.toLowerCase()]);
export function validComponentShortcutRef(v){return plain(v)&&Object.keys(v).length===2&&Object.hasOwn(v,'siteId')&&Object.hasOwn(v,'componentId')&&typeof v.siteId==='string'&&site.test(v.siteId)&&typeof v.componentId==='string'&&component.test(v.componentId)}
export function isValidComponentShortcutRefs(value,limit){
 if(!Array.isArray(value)||!Number.isInteger(limit)||value.length>limit||Object.keys(value).length!==value.length)return false;
 const seen=new Set();for(const ref of value){if(!validComponentShortcutRef(ref)||seen.has(refKey(ref)))return false;seen.add(refKey(ref))}return new TextEncoder().encode(JSON.stringify(value)).byteLength<=6144;
}
export function normalizeComponentShortcutRefs(value,limit){return isValidComponentShortcutRefs(value,limit)?value.map(ref=>({siteId:ref.siteId,componentId:ref.componentId.toLowerCase()})):[]}
export function componentShortcutIds(refs,siteId){return refs.filter(ref=>ref.siteId===siteId).map(ref=>ref.componentId.toLowerCase())}
export function toggleComponentFavorite(refs,ref){
 if(!validComponentShortcutRef(ref)||!isValidComponentShortcutRefs(refs,MAX_COMPONENT_FAVORITES))throw Error('Érvénytelen komponenshivatkozás.');
 const key=refKey(ref),current=normalizeComponentShortcutRefs(refs,MAX_COMPONENT_FAVORITES);
 if(current.some(r=>refKey(r)===key))return current.filter(r=>refKey(r)!==key);
 if(current.length>=MAX_COMPONENT_FAVORITES)throw Error('Legfeljebb 32 saját komponenskedvenc menthető.');
 return [...current,{siteId:ref.siteId,componentId:ref.componentId.toLowerCase()}];
}
export function recordComponentRecent(refs,ref){
 if(!validComponentShortcutRef(ref)||!isValidComponentShortcutRefs(refs,MAX_COMPONENT_RECENTS))throw Error('Érvénytelen komponenshivatkozás.');
 const key=refKey(ref);return [{siteId:ref.siteId,componentId:ref.componentId.toLowerCase()},...normalizeComponentShortcutRefs(refs,MAX_COMPONENT_RECENTS).filter(r=>refKey(r)!==key)].slice(0,MAX_COMPONENT_RECENTS);
}
export function orderComponentShortcutEntries(items,mode,favorites=[],recents=[]){
 const fav=new Set(favorites),rank=new Map(recents.map((id,i)=>[id,i]));
 const current=items.map((item,index)=>({item,index,id:String(item.id).toLowerCase()}));
 if(mode==='favorites')return current.filter(x=>fav.has(x.id)).map(x=>x.item);
 if(mode==='recent')return current.filter(x=>rank.has(x.id)).sort((a,b)=>rank.get(a.id)-rank.get(b.id)).map(x=>x.item);
 if(mode==='name')return current.sort((a,b)=>String(a.item.name).localeCompare(String(b.item.name),'hu',{sensitivity:'base'})||a.index-b.index).map(x=>x.item);
 return items.slice();
}
