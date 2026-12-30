// Personal appearance presets: intentionally separate from property-group
// presets and from the site-bound all-breakpoint appearance clipboard.
import {portablePropertyGroupSnapshot} from './named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1';
export const NAMED_STYLE_PRESET_LIMITS=Object.freeze({count:8,entryCount:64,labelLength:60,bytes:6000});
const limits=NAMED_STYLE_PRESET_LIMITS;
// Explicit typed appearance keys only. No position, size, spacing, layout,
// media asset, resource ID, event, content or motion properties.
const keys=new Set([
 'color','backgroundColor','backgroundImage','backgroundBlendMode','backgroundOrigin','backgroundClip',
 'borderWidth','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth',
 'borderStyle','borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle',
 'borderColor','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor',
 'borderRadius','borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius',
 'boxShadow','opacity','filter','backdropFilter','mixBlendMode','isolation',
 'fontFamily','fontSize','fontWeight','fontStyle','fontVariantNumeric','fontKerning','fontOpticalSizing',
 'fontVariantCaps','fontVariantLigatures','direction','textAlignLast','whiteSpace','textOverflow','lineClamp',
 'lineHeight','letterSpacing','textAlign','textTransform','textDecoration','textDecorationStyle',
 'textDecorationColor','textDecorationThickness','textUnderlineOffset','textWrap','overflowWrap','wordBreak',
 'hyphens','wordSpacing','textIndent','textShadow','webkitTextStrokeWidth','webkitTextStrokeColor','paintOrder','textOrientation'
]);
const groups=new Set(['typography','background','border','radius','shadow','opacity','filter']);
export const isPortableAppearanceProperty=p=>Boolean(p&&groups.has(p.group)&&keys.has(p.key)&&p.responsive===true&&p.command==='responsive.set'&&p.type!=='asset');
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===k.length&&k.every(key=>Object.hasOwn(v,key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,key),'value'));
const strictArray=(v,max)=>Array.isArray(v)&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.hasOwn(v,String(i))&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,String(i)),'value')).every(Boolean);
const labelKey=v=>v.normalize('NFKC').toLowerCase();
const validLabel=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=limits.labelLength&&!/[\u0000-\u001f\u007f]/u.test(v);
export function portableStyleSnapshot(entries,contract){
 const result=[],skipped=[],seen=new Set();
 if(!Array.isArray(entries))return {entries:result,skipped};
 for(const entry of entries.slice(0,128)){
  let item=null;
  try{
   if(exact(entry,['id','key','value'])&&typeof entry.id==='string'&&typeof entry.key==='string'&&typeof entry.value==='string'){
    const p=contract.lookup(entry.id);
    // Property-group validation remains canonical for relevant typed values.
    if(isPortableAppearanceProperty(p)&&p.key===entry.key&&!seen.has(entry.key)&&result.length<limits.entryCount)
     item=portablePropertyGroupSnapshot({group:p.group,entries:[entry]},contract).entries[0]??null;
   }
  }catch{}
  if(!item){skipped.push(typeof entry?.id==='string'?entry.id:'');continue}
  seen.add(item.key);result.push(item);
 }
 return {entries:result,skipped};
}
export function isValidNamedStylePresets(items,contract){
 if(!strictArray(items,limits.count))return false;
 const ids=new Set(),labels=new Set();
 try{
  for(const item of items){
   if(!exact(item,['id','label','version','entries'])||item.version!==1||typeof item.id!=='string'||!/^style-[a-z0-9][a-z0-9-]{0,47}$/.test(item.id)||ids.has(item.id)||!validLabel(item.label)||labels.has(labelKey(item.label))||!strictArray(item.entries,limits.entryCount)||!item.entries.length)return false;
   const portable=portableStyleSnapshot(item.entries,contract);
   if(portable.skipped.length||portable.entries.length!==item.entries.length)return false;
   ids.add(item.id);labels.add(labelKey(item.label));
  }
  return new TextEncoder().encode(JSON.stringify(items)).byteLength<=limits.bytes;
 }catch{return false}
}
export const normalizeNamedStylePresets=(items,contract)=>isValidNamedStylePresets(items,contract)?structuredClone(items):[];
function validate(items,contract){if(!isValidNamedStylePresets(items,contract))throw Error('Érvénytelen megjelenésminta, névütközés vagy könyvtárkorlát.');return items}
export function editNamedStylePresets(existing,{action,id,label,entries,makeId},contract){
 validate(existing,contract);
 const current=existing.find(item=>item.id===id),name=String(label??'').trim();
 if(action!=='create'&&!current)throw Error('A megjelenésminta nem található.');
 if(action==='create'||action==='duplicate'){
  const source=action==='duplicate'?current.entries:portableStyleSnapshot(entries,contract).entries;
  if(!source.length)throw Error('Nincs menthető hordozható megjelenési mező.');
  const item={id:makeId(),label:name,version:1,entries:structuredClone(source)};
  return {items:validate([...structuredClone(existing),item],contract),selected:item.id};
 }
 if(action==='remove')return {items:validate(existing.filter(item=>item.id!==id).map(item=>structuredClone(item)),contract),selected:''};
 if(action!=='rename'&&action!=='replace')throw Error('Nem támogatott mintaművelet.');
 const values=action==='replace'?portableStyleSnapshot(entries,contract).entries:current.entries;
 if(!values.length)throw Error('Nincs menthető hordozható megjelenési mező.');
 return {items:validate(existing.map(item=>item.id===id?{...structuredClone(item),label:action==='rename'?name:item.label,entries:structuredClone(values)}:structuredClone(item)),contract),selected:id};
}
export function planNamedStylePreset(preset,properties,{normalize,isRelevant=()=>true}={}){
 const known=new Map((Array.isArray(properties)?properties:[]).filter(isPortableAppearanceProperty).map(p=>[p.id,p]));
 const patch={},skipped=[],seen=new Set();
 for(const entry of (Array.isArray(preset?.entries)?preset.entries:[]).slice(0,limits.entryCount)){
  const p=known.get(entry?.id);
  if(!p||p.key!==entry.key||seen.has(p.key)||!isRelevant(p)||typeof entry.value!=='string'){skipped.push(String(entry?.id||''));continue}
  try{
   const value=normalize(p,entry.value);
   // Apply only exact canonical portable values (including at the target).
   if(portableStyleSnapshot([{id:p.id,key:p.key,value}],{lookup:()=>p,normalize}).entries.length!==1||value!==entry.value)throw Error('Invalid appearance');
   patch[p.key]=value;seen.add(p.key);
  }catch{skipped.push(p.id)}
 }
 return {patch,skipped,valid:Object.keys(patch).length>0};
}

export const NAMED_STYLE_PRESET_TRANSFER_KIND='youfreely-named-style-presets';
export const NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES=6500;
export function exportNamedStylePresetLibrary(items,contract){
 validate(items,contract);
 return JSON.stringify({kind:NAMED_STYLE_PRESET_TRANSFER_KIND,version:1,items:normalizeNamedStylePresets(items,contract)});
}
export function importNamedStylePresetLibrary(text,contract){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES)throw Error('A megjelenésmintafájl túl hosszú vagy érvénytelen.');
 let value;try{value=JSON.parse(text)}catch{throw Error('Érvénytelen JSON megjelenésmintafájl.')}
 if(!exact(value,['kind','version','items'])||value.kind!==NAMED_STYLE_PRESET_TRANSFER_KIND||value.version!==1||!isValidNamedStylePresets(value.items,contract)||!value.items.length)throw Error('A fájl nem tartalmaz támogatott, hordozható megjelenésmintákat.');
 return normalizeNamedStylePresets(value.items,contract);
}
export function planNamedStylePresetImport(existing,imported,makeId,contract){
 validate(existing,contract);validate(imported,contract);
 if(!imported.length||typeof makeId!=='function')throw Error('Nincs érvényes importálható megjelenésminta.');
 const labels=new Set(existing.map(item=>labelKey(item.label)));
 if(imported.some(item=>labels.has(labelKey(item.label))))throw Error('Már létezik ilyen nevű megjelenésminta. Nevezd át az ütköző mintát, majd próbáld újra.');
 return validate([...structuredClone(existing),...imported.map(item=>({...structuredClone(item),id:makeId()}))],contract);
}

// Explicit destination scope IDs come from the already bound target Page
// Model registry, never from a portable personal preset. The same compatible
// appearance keys must be applicable in every destination scope.
export function planNamedStylePresetAllScopes(preset,properties,{scopeIds,normalize,isRelevant=()=>true}={}){
 const invalid={valid:false,targets:[]};
 if(!Array.isArray(scopeIds)||scopeIds.length<3||scopeIds.length>6||new Set(scopeIds).size!==scopeIds.length||!['desktop','tablet','mobile'].every(id=>scopeIds.includes(id))||scopeIds.some(id=>typeof id!=='string'||! /^(?:desktop|tablet|mobile|bp_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.test(id)))return invalid;
 const targets=scopeIds.map(device=>({device,...planNamedStylePreset(preset,properties,{normalize,isRelevant:property=>isRelevant(property,device)})}));
 const signature=t=>Object.keys(t.patch).sort().join('|');
 return {valid:targets.every(t=>t.valid&&signature(t)===signature(targets[0])),targets};
}
