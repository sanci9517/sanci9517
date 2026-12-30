import {validateMotionTimeline} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';

// Private account preferences: bounded, data-only timelines with no Page
// Model IDs, media, provider dependencies, markup, or executable strings.
export const NAMED_MOTION_PRESET_LIMITS=Object.freeze({count:8,labelLength:60,bytes:6000});
const idPattern=/^motion-[a-z0-9][a-z0-9-]{0,47}$/;
const hasOwn=(value,key)=>Object.hasOwn(value,key);
const exactRecord=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(key=>hasOwn(value,key)&&hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));
export function isValidNamedMotionPresets(value){
 if(!Array.isArray(value)||value.length>NAMED_MOTION_PRESET_LIMITS.count||Reflect.ownKeys(value).length!==value.length+1)return false;
 const ids=new Set(),labels=new Set();
 try{
  for(let i=0;i<value.length;i++){
   if(!hasOwn(value,String(i))||!hasOwn(Object.getOwnPropertyDescriptor(value,String(i)),'value'))return false;
   const item=value[i];if(!exactRecord(item,['id','label','timeline'])||typeof item.id!=='string'||!idPattern.test(item.id)||ids.has(item.id)||typeof item.label!=='string'||item.label!==item.label.trim()||!item.label||item.label.length>NAMED_MOTION_PRESET_LIMITS.labelLength||/[\u0000-\u001f\u007f]/u.test(item.label))return false;
   const name=item.label.normalize('NFKC').toLowerCase();if(labels.has(name))return false;ids.add(item.id);labels.add(name);validateMotionTimeline(item.timeline);
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength<=NAMED_MOTION_PRESET_LIMITS.bytes;
 }catch{return false;}
}
export function normalizeNamedMotionPresets(value){return isValidNamedMotionPresets(value)?structuredClone(value):[];}

// Duplicate one private preset into the same bounded account library. The new
// value is detached, receives a fresh identity, and never touches a Page Model.
export function planNamedMotionPresetDuplicate(existing,sourceId,label,makeId){
 if(!isValidNamedMotionPresets(existing)||typeof sourceId!=='string'||typeof label!=='string'||typeof makeId!=='function')throw new Error('Érvénytelen saját animációminta.');
 const source=existing.find(item=>item.id===sourceId),name=label.trim();
 if(!source)throw new Error('A kijelölt minta már nem található.');
 if(!name||name.length>NAMED_MOTION_PRESET_LIMITS.labelLength||/[\u0000-\u001f\u007f]/u.test(name))throw new Error('Adj érvényes nevet a másolatnak.');
 if(existing.length>=NAMED_MOTION_PRESET_LIMITS.count)throw new Error('A saját minták elérték a 8 elemes korlátot.');
 const normalized=name.normalize('NFKC').toLowerCase();
 if(existing.some(item=>item.label.normalize('NFKC').toLowerCase()===normalized))throw new Error('Már létezik ilyen nevű saját minta. Adj másik nevet.');
 const id=makeId();
 if(typeof id!=='string'||!idPattern.test(id)||existing.some(item=>item.id===id))throw new Error('Nem sikerült új, egyedi mintaazonosítót létrehozni.');
 const next=[...structuredClone(existing),{id,label:name,timeline:structuredClone(source.timeline)}];
 if(!isValidNamedMotionPresets(next))throw new Error('A másolat túllépné a saját minták méretkorlátját.');
 return next;
}

export const NAMED_MOTION_PRESET_TRANSFER_KIND='sanci-editor-named-motion-presets';
export const NAMED_MOTION_PRESET_TRANSFER_MAX_BYTES=6500;
export function exportNamedMotionPresetLibrary(items){
 if(!isValidNamedMotionPresets(items))throw new Error('Érvénytelen saját animációminta-lista.');
 return JSON.stringify({kind:NAMED_MOTION_PRESET_TRANSFER_KIND,version:1,items:normalizeNamedMotionPresets(items)});
}
export function importNamedMotionPresetLibrary(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NAMED_MOTION_PRESET_TRANSFER_MAX_BYTES)throw new Error('A minta-fájl túl hosszú vagy érvénytelen.');
 let value;try{value=JSON.parse(text);}catch{throw new Error('Érvénytelen JSON minta-fájl.');}
 if(!exactRecord(value,['kind','version','items'])||value.kind!==NAMED_MOTION_PRESET_TRANSFER_KIND||value.version!==1||!isValidNamedMotionPresets(value.items))throw new Error('Nem támogatott animációminta-fájl.');
 return normalizeNamedMotionPresets(value.items);
}
export function planNamedMotionPresetImport(existing,imported,makeId){
 if(!isValidNamedMotionPresets(existing)||!isValidNamedMotionPresets(imported)||!imported.length||typeof makeId!=='function')throw new Error('Nincs érvényes importálható minta.');
 const labels=new Set(existing.map(item=>item.label.normalize('NFKC').toLowerCase()));
 if(imported.some(item=>labels.has(item.label.normalize('NFKC').toLowerCase())))throw new Error('Már létezik ilyen nevű saját minta. Nevezd át az ütköző mintát, majd próbáld újra.');
 const next=[...normalizeNamedMotionPresets(existing),...imported.map(item=>({id:makeId(),label:item.label,timeline:structuredClone(item.timeline)}))];
 if(!isValidNamedMotionPresets(next))throw new Error('Az import túllépi a saját minták korlátját.');
 return next;
}
