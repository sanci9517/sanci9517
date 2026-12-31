/** Pure bounded slot registry schema shared by browser and Worker. */
import {FAMILY_SLOT_KINDS,componentFamilySlotField,isKnownComponentFamilySlotField} from './component-family-slot-fields.js?v=20261230-typed-slots-v10';
export const FAMILY_SLOT_LIMITS=Object.freeze({families:16,slots:16,totalSlots:64,bindings:32,totalBindings:256,bytes:48000,maxRevision:2147483647});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const nodeId=/^[A-Za-z0-9_-]{1,120}$/u;
const forbidden=new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const slotArray=(x,min,max)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&Object.keys(x).length===x.length;
export const slotId=x=>typeof x==='string'&&uuid.test(x);
const validNodeId=x=>typeof x==='string'&&nodeId.test(x)&&!forbidden.has(x);
export const slotRevision=x=>Number.isSafeInteger(x)&&x>0&&x<=FAMILY_SLOT_LIMITS.maxRevision;
export const slotName=x=>typeof x==='string'&&x===x.trim()&&x.length>=1&&x.length<=64&&!/[\u0000-\u001f\u007f<>]/u.test(x);
const fold=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU');
export const emptyComponentFamilySlots=()=>({version:1,revision:0,families:[]});
export function isValidComponentFamilySlots(value){
 if(!exact(value,['version','revision','families'])||value.version!==1||!Number.isSafeInteger(value.revision)||value.revision<0||value.revision>FAMILY_SLOT_LIMITS.maxRevision||!slotArray(value.families,0,FAMILY_SLOT_LIMITS.families)||(value.revision===0&&value.families.length))return false;
 const familyIds=new Set(),slotIds=new Set();let totalSlots=0,totalBindings=0;
 try{
  for(const family of value.families){
   if(!exact(family,['familyId','slots'])||!slotId(family.familyId)||familyIds.has(family.familyId)||!slotArray(family.slots,1,FAMILY_SLOT_LIMITS.slots))return false;
   familyIds.add(family.familyId);const names=new Set(),bindingFields=new Set();
   for(const slot of family.slots){
    if(!exact(slot,['id','name','kind','bindings'])||!slotId(slot.id)||slotIds.has(slot.id)||!slotName(slot.name)||names.has(fold(slot.name))||!FAMILY_SLOT_KINDS.includes(slot.kind)||!slotArray(slot.bindings,0,FAMILY_SLOT_LIMITS.bindings))return false;
    names.add(fold(slot.name));slotIds.add(slot.id);totalSlots++;
    const boundRevisions=new Set();let boundType=null;
    for(const binding of slot.bindings){
     if(!exact(binding,['componentId','masterRevision','nodeId','nodeType','field'])||!slotId(binding.componentId)||!slotRevision(binding.masterRevision)||!validNodeId(binding.nodeId)||!isKnownComponentFamilySlotField(binding.field)||componentFamilySlotField(slot.kind,binding.nodeType)!==binding.field||boundRevisions.has(JSON.stringify([binding.componentId,binding.masterRevision])))return false;
     // Multiple exact historical versions can coexist; types must remain compatible.
     if(boundType&&boundType!==binding.nodeType)return false;
     boundType=binding.nodeType;boundRevisions.add(JSON.stringify([binding.componentId,binding.masterRevision]));totalBindings++;
     const key=JSON.stringify([binding.componentId,binding.masterRevision,binding.nodeId,binding.field]);
     if(bindingFields.has(key))return false;bindingFields.add(key);
    }
   }
  }
  return totalSlots<=FAMILY_SLOT_LIMITS.totalSlots&&totalBindings<=FAMILY_SLOT_LIMITS.totalBindings&&new TextEncoder().encode(JSON.stringify(value)).byteLength<=FAMILY_SLOT_LIMITS.bytes;
 }catch{return false;}
}
export function normalizeComponentFamilySlots(value){
 if(!isValidComponentFamilySlots(value))throw Error('Érvénytelen komponenscsalád-szöveghely katalógus.');
 return structuredClone(value);
}
