/** Strict portable family metadata v2. No master/slot IDs, bindings, values,
 * snapshots, resource refs or owner/site identifiers cross the file boundary. */
import {FAMILY_BLUEPRINT_MAX_BYTES,isValidComponentFamilyBlueprint,createComponentFamilyBlueprint,editComponentFamilyRegistry,isValidComponentFamilyRegistry} from './component-families.js?v=20261231-component-families-v7';
import {FAMILY_SLOT_LIMITS,isValidComponentFamilySlots} from './component-family-slot-schema.js?v=20261231-family-slot-schema-v4';
import {FAMILY_SLOT_KINDS} from './component-family-slot-fields.js?v=20261230-typed-slots-v10';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const folded=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu');
const name=s=>typeof s==='string'&&s===s.trim()&&s.length>=1&&s.length<=64&&!/[\u0000-\u001f\u007f<>]/u.test(s);
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(s);
const v1=x=>({format:x.format,version:1,name:x.name,axes:x.axes});
export function isValidComponentFamilyBlueprintV2(raw){
 if(!exact(raw,['format','version','name','axes','slots'])||raw.version!==2||!isValidComponentFamilyBlueprint(v1(raw))||!Array.isArray(raw.slots)||raw.slots.length<1||raw.slots.length>FAMILY_SLOT_LIMITS.slots||Object.keys(raw.slots).length!==raw.slots.length)return false;
 try{const names=new Set();for(const slot of raw.slots){if(!exact(slot,['name','kind'])||!name(slot.name)||!FAMILY_SLOT_KINDS.includes(slot.kind)||names.has(folded(slot.name)))return false;names.add(folded(slot.name));}return new TextEncoder().encode(JSON.stringify(raw)).byteLength<=FAMILY_BLUEPRINT_MAX_BYTES;}catch{return false}
}
export function parsePortableFamilyBlueprint(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>FAMILY_BLUEPRINT_MAX_BYTES)throw Error('A családsablon túl nagy vagy hibás.');
 let value;try{value=JSON.parse(text)}catch{throw Error('A családsablon nem érvényes JSON.');}
 if(!isValidComponentFamilyBlueprint(value)&&!isValidComponentFamilyBlueprintV2(value))throw Error('Nem támogatott vagy érvénytelen Youfreely családsablon.');return structuredClone(value);
}
export function createComponentFamilyBlueprintV2(catalog,registry,familyId){
 if(!isValidComponentFamilyRegistry(catalog)||!isValidComponentFamilySlots(registry))throw Error('A család vagy mezőhely-katalógus nem ellenőrizhető.');
 const metadata=createComponentFamilyBlueprint(catalog,familyId),slots=registry.families.find(f=>f.familyId===familyId)?.slots??[];
 const result={...metadata,version:2,slots:slots.map(s=>({name:s.name,kind:s.kind}))};
 if(!isValidComponentFamilyBlueprintV2(result))throw Error('Nincs exportálható mezőhely; használd az alap családsablont.');return result;
}
const idsOf=(catalog,registry)=>new Set([...catalog.families.flatMap(f=>[f.id,...f.axes.flatMap(a=>[a.id,...a.values.map(v=>v.id)])]),...registry.families.flatMap(f=>[f.familyId,...f.slots.map(s=>s.id)])]);
export function planComponentFamilyBlueprintV2Import(catalog,registry,blueprint,newName,{makeId=()=>crypto.randomUUID()}={}){
 if(!isValidComponentFamilyRegistry(catalog)||!isValidComponentFamilySlots(registry)||!isValidComponentFamilyBlueprintV2(blueprint)||registry.revision>=FAMILY_SLOT_LIMITS.maxRevision)throw Error('Érvénytelen családsablon vagy katalógus.');
 const existing=idsOf(catalog,registry),fresh=()=>{const x=makeId();if(!uuid(x)||existing.has(x))throw Error('Nem sikerült új azonosítót létrehozni.');existing.add(x);return x};
 const result=editComponentFamilyRegistry(catalog,{type:'import-blueprint',name:newName,blueprint:v1(blueprint)},{makeId:fresh});
 const next=structuredClone(registry);next.revision++;next.families.push({familyId:result.selected,slots:blueprint.slots.map(s=>({id:fresh(),name:s.name,kind:s.kind,bindings:[]}))});
 if(!isValidComponentFamilySlots(next))throw Error('A mezőhely-katalógus elérte a korlátot vagy érvénytelen.');
 return {catalog:result.registry,registry:next,familyId:result.selected};
}
export function matchesComponentFamilyBlueprintV2Receipt(previousCatalog,previousRegistry,receipt,blueprint,newName){
 if(!receipt||!isValidComponentFamilyRegistry(receipt.catalog)||!isValidComponentFamilySlots(receipt.registry)||receipt.catalog.revision!==previousCatalog.revision+1||receipt.registry.revision!==previousRegistry.revision+1)return false;
 try{
  const family=receipt.catalog.families.at(-1),slots=receipt.registry.families.at(-1);if(!family||!slots||family.id!==receipt.familyId||slots.familyId!==family.id||family.members.length||slots.slots.some(s=>s.bindings.length))return false;
  if(JSON.stringify(receipt.catalog.families.slice(0,-1))!==JSON.stringify(previousCatalog.families)||JSON.stringify(receipt.registry.families.slice(0,-1))!==JSON.stringify(previousRegistry.families))return false;
  const old=idsOf(previousCatalog,previousRegistry),newIds=[family.id,...family.axes.flatMap(a=>[a.id,...a.values.map(v=>v.id)]),...slots.slots.map(s=>s.id)];if(new Set(newIds).size!==newIds.length||newIds.some(x=>old.has(x)))return false;
  const expected={format:blueprint.format,version:2,name:newName.trim(),axes:blueprint.axes.map(a=>({label:a.label,values:a.values.slice()})),slots:blueprint.slots.map(x=>({name:x.name,kind:x.kind}))};return JSON.stringify(createComponentFamilyBlueprintV2(receipt.catalog,receipt.registry,family.id))===JSON.stringify(expected);
 }catch{return false}
}
