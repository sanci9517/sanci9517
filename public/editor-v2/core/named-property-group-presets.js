// Named private personal presets are portable typed values only. Site resource
// references, dynamic token aliases, page/node IDs and executable strings are
// deliberately excluded; the existing Page Model command applies the values.
export const INSPECTOR_COPY_GROUP_IDS=Object.freeze(['layout','size','spacing','flex','grid','position','typography','background','border','radius','shadow','opacity','transform','filter']);
export const NAMED_PROPERTY_GROUP_PRESET_LIMITS=Object.freeze({count:8,labelLength:60,entryCount:48,valueLength:512,bytes:6000});
const limits=NAMED_PROPERTY_GROUP_PRESET_LIMITS;
const idPattern=/^property-[a-z0-9][a-z0-9-]{0,47}$/;
const plainLabel=value=>typeof value==='string'&&value===value.trim()&&value.length>0&&value.length<=limits.labelLength&&!/[\u0000-\u001f\u007f]/u.test(value);
const labelKey=value=>value.normalize('NFKC').toLowerCase();
const exactRecord=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));
const strictArray=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,i)=>Object.hasOwn(value,String(i))&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,String(i)),'value')).every(Boolean);
function portableEntry(group,entry,{lookup,normalize}={}){
 if(!exactRecord(entry,['id','key','value'])||typeof entry.id!=='string'||typeof entry.key!=='string'||typeof entry.value!=='string'||entry.value.length>limits.valueLength)return null;
 if(!INSPECTOR_COPY_GROUP_IDS.includes(group)||['__proto__','prototype','constructor'].includes(entry.key)||/\b(?:url|var)\s*\(|(?:media|data|https?):/iu.test(entry.value))return null;
 const property=typeof lookup==='function'?lookup(entry.id):null;
 if(!property||property.id!==entry.id||property.key!==entry.key||property.group!==group||property.responsive!==true||property.command!=='responsive.set'||property.type==='asset')return null;
 try{const value=normalize(property,entry.value);if(value!==entry.value)return null;return {id:entry.id,key:entry.key,value}}catch{return null}
}
export function portablePropertyGroupSnapshot(snapshot,contract){
 const group=snapshot?.group,entries=[],skipped=[],seen=new Set();
 if(!INSPECTOR_COPY_GROUP_IDS.includes(group)||!Array.isArray(snapshot?.entries))return {group:null,entries,skipped};
 for(const entry of snapshot.entries.slice(0,128)){
  const value=portableEntry(group,entry,contract);
  if(!value||seen.has(value.key)||entries.length>=limits.entryCount){skipped.push(typeof entry?.id==='string'?entry.id:'');continue}
  seen.add(value.key);entries.push(value);
 }
 return {group,entries,skipped};
}
export function isValidNamedPropertyGroupPresets(value,contract){
 if(!strictArray(value,limits.count))return false;
 const ids=new Set(),labels=new Set();
 try{
  for(const item of value){
   if(!exactRecord(item,['id','label','group','entries'])||typeof item.id!=='string'||!idPattern.test(item.id)||ids.has(item.id)||!plainLabel(item.label)||labels.has(labelKey(item.label))||!INSPECTOR_COPY_GROUP_IDS.includes(item.group)||!strictArray(item.entries,limits.entryCount)||!item.entries.length)return false;
   const portable=portablePropertyGroupSnapshot(item,contract);
   if(portable.skipped.length||portable.entries.length!==item.entries.length)return false;
   ids.add(item.id);labels.add(labelKey(item.label));
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength<=limits.bytes;
 }catch{return false}
}
export function normalizeNamedPropertyGroupPresets(value,contract){return isValidNamedPropertyGroupPresets(value,contract)?structuredClone(value):[]}
function check(existing,contract){if(!isValidNamedPropertyGroupPresets(existing,contract))throw Error('Érvénytelen saját property-minta lista.')}
function finish(next,contract){if(!isValidNamedPropertyGroupPresets(next,contract))throw Error('A minta érvénytelen, ütközik vagy túllépi a személyes könyvtár korlátját.');return next}
export function createNamedPropertyGroupPreset(existing,snapshot,label,makeId,contract){
 check(existing,contract);
 const portable=portablePropertyGroupSnapshot(snapshot,contract);
 if(!portable.entries.length)throw Error('Nincs menthető hordozható tulajdonság.');
 const item={id:makeId(),label:String(label??'').trim(),group:portable.group,entries:portable.entries};
 return finish([...structuredClone(existing),item],contract);
}
export function renameNamedPropertyGroupPreset(existing,id,label,contract){
 check(existing,contract);if(!existing.some(item=>item.id===id))throw Error('A minta nem található.');
 return finish(existing.map(item=>item.id===id?{...structuredClone(item),label:String(label??'').trim()}:structuredClone(item)),contract);
}
export function duplicateNamedPropertyGroupPreset(existing,id,label,makeId,contract){
 check(existing,contract);const item=existing.find(item=>item.id===id);if(!item)throw Error('A minta nem található.');
 return createNamedPropertyGroupPreset(existing,item,label,makeId,contract);
}
export function removeNamedPropertyGroupPreset(existing,id,contract){
 check(existing,contract);if(!existing.some(item=>item.id===id))throw Error('A minta nem található.');
 return finish(existing.filter(item=>item.id!==id).map(item=>structuredClone(item)),contract);
}

// Export/import uses a strictly typed, portable, versioned data envelope.
// Imported IDs are never reused against the destination account library.
export const NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND='youfreely-named-property-group-presets';
export const NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES=6500;
export function exportNamedPropertyGroupPresetLibrary(items,contract){
 check(items,contract);
 return JSON.stringify({kind:NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND,version:1,items:normalizeNamedPropertyGroupPresets(items,contract)});
}
export function importNamedPropertyGroupPresetLibrary(text,contract){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES)throw Error('A mintafájl túl hosszú vagy érvénytelen.');
 let value;try{value=JSON.parse(text)}catch{throw Error('Érvénytelen JSON mintafájl.')}
 if(!exactRecord(value,['kind','version','items'])||value.kind!==NAMED_PROPERTY_GROUP_PRESET_TRANSFER_KIND||value.version!==1||!isValidNamedPropertyGroupPresets(value.items,contract)||!value.items.length)throw Error('A fájl nem tartalmaz támogatott, hordozható tulajdonságmintákat.');
 return normalizeNamedPropertyGroupPresets(value.items,contract);
}
export function planNamedPropertyGroupPresetImport(existing,imported,makeId,contract){
 check(existing,contract);check(imported,contract);
 if(!imported.length||typeof makeId!=='function')throw Error('Nincs érvényes importálható minta.');
 const labels=new Set(existing.map(item=>labelKey(item.label)));
 if(imported.some(item=>labels.has(labelKey(item.label))))throw Error('Már létezik ilyen nevű saját minta. Nevezd át az ütköző mintát, majd próbáld újra.');
 const next=[...structuredClone(existing),...imported.map(item=>({...structuredClone(item),id:makeId()}))];
 return finish(next,contract);
}
export function replaceNamedPropertyGroupPreset(existing,id,snapshot,contract){
 check(existing,contract);
 const current=existing.find(item=>item.id===id);if(!current)throw Error('A minta nem található.');
 if(snapshot?.group!==current.group)throw Error('A kijelölt minta csak azonos csoport friss értékeivel cserélhető.');
 const portable=portablePropertyGroupSnapshot(snapshot,contract);
 if(!portable.entries.length)throw Error('Nincs menthető hordozható tulajdonság.');
 return finish(existing.map(item=>item.id===id?{...structuredClone(item),entries:portable.entries}:structuredClone(item)),contract);
}
