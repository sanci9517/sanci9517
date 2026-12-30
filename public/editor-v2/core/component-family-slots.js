/** C1 candidate: separate versioned metadata only; no snapshot or Page Model
 * extension. Explicit text bindings are scoped to a verified family member
 * and exact master revision; incompatible/missing bindings are inert. */
import {isValidComponentFamilyRegistry,findComponentFamily} from './component-families.js?v=20261230-component-families-v3';
import {validateStoredLibrarySnapshot} from './component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v12';
import {FAMILY_SLOT_KINDS,componentFamilySlotField,isKnownComponentFamilySlotField,isComponentFamilySlotNode} from './component-family-slot-fields.js?v=20261230-typed-slots-v5';
export const FAMILY_SLOT_LIMITS=Object.freeze({families:16,slots:8,totalSlots:64,bindings:32,totalBindings:256,bytes:48000,maxRevision:2147483647});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const nodeId=/^[A-Za-z0-9_-]{1,120}$/u;
const forbidden=new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const arr=(x,min,max)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&Object.keys(x).length===x.length;
const id=x=>typeof x==='string'&&uuid.test(x);
const validNodeId=x=>typeof x==='string'&&nodeId.test(x)&&!forbidden.has(x);
const revision=x=>Number.isSafeInteger(x)&&x>0&&x<=FAMILY_SLOT_LIMITS.maxRevision;
const validName=x=>typeof x==='string'&&x===x.trim()&&x.length>=1&&x.length<=64&&!/[\u0000-\u001f\u007f<>]/u.test(x);
const fold=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU');
export const emptyComponentFamilySlots=()=>({version:1,revision:0,families:[]});
export function isValidComponentFamilySlots(value){
 if(!exact(value,['version','revision','families'])||value.version!==1||!Number.isSafeInteger(value.revision)||value.revision<0||value.revision>FAMILY_SLOT_LIMITS.maxRevision||!arr(value.families,0,FAMILY_SLOT_LIMITS.families)||(value.revision===0&&value.families.length))return false;
 const familyIds=new Set(),slotIds=new Set();let totalSlots=0,totalBindings=0;
 try{
  for(const family of value.families){
   if(!exact(family,['familyId','slots'])||!id(family.familyId)||familyIds.has(family.familyId)||!arr(family.slots,1,FAMILY_SLOT_LIMITS.slots))return false;
   familyIds.add(family.familyId);const names=new Set(),bindingFields=new Set();
   for(const slot of family.slots){
    if(!exact(slot,['id','name','kind','bindings'])||!id(slot.id)||slotIds.has(slot.id)||!validName(slot.name)||names.has(fold(slot.name))||!FAMILY_SLOT_KINDS.includes(slot.kind)||!arr(slot.bindings,0,FAMILY_SLOT_LIMITS.bindings))return false;
    names.add(fold(slot.name));slotIds.add(slot.id);totalSlots++;
    const boundRevisions=new Set();let boundType=null;
    for(const binding of slot.bindings){
     if(!exact(binding,['componentId','masterRevision','nodeId','nodeType','field'])||!id(binding.componentId)||!revision(binding.masterRevision)||!validNodeId(binding.nodeId)||!isKnownComponentFamilySlotField(binding.field)||componentFamilySlotField(slot.kind,binding.nodeType)!==binding.field||boundRevisions.has(JSON.stringify([binding.componentId,binding.masterRevision])))return false;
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
const isOwnActiveEntry=(entry)=>entry&&id(entry.id)&&revision(entry.revision)&&entry.archivedAt===null&&typeof entry.name==='string';
function activeFamilyMember(catalog,familyId,entry){
 if(!isValidComponentFamilyRegistry(catalog)||!isOwnActiveEntry(entry))return false;
 return findComponentFamily(catalog,entry.id)?.id===familyId;
}
/** Candidate list from a read-authorized exact immutable master. No current
 * content strings or raw snapshot are returned, only typed node identities. */
export function componentFamilySlotBindingOptions(catalog,familyId,entry,siteId,kind='plain-text'){
 if(!activeFamilyMember(catalog,familyId,entry))return [];
 const snapshot=validateStoredLibrarySnapshot(entry.snapshot,siteId,true);
 if(snapshot.name!==entry.name)throw Error('A mester neve vagy verziója megváltozott.');
 return Object.values(snapshot.clipboard.nodes).filter(node=>isComponentFamilySlotNode(kind,node)).map(node=>({componentId:entry.id,masterRevision:entry.revision,nodeId:node.id,nodeType:node.type,field:componentFamilySlotField(kind,node.type),name:String(node.name||node.type)}));
}
export function verifiedComponentFamilySlotBinding(catalog,familyId,entry,siteId,requestedNodeId,kind='plain-text'){
 const choice=componentFamilySlotBindingOptions(catalog,familyId,entry,siteId,kind).find(item=>item.nodeId===requestedNodeId);
 if(!choice)throw Error('A választott réteg nem kompatibilis aktív szöveghely.');
 const {name,...binding}=choice;return binding;
}
const cleanName=value=>{const name=typeof value==='string'?value.trim():'';if(!validName(name))throw Error('Adj meg érvényes szöveghelynevet.');return name};
/** Pure edit planner. Server must verify all newly bound IDs, revision and
 * snapshots in its own tenant fence before persistence. Removal works for
 * stale/inert declarations so archived content does not trap the user. */
export function editComponentFamilySlots(current,catalog,action,{makeId=()=>crypto.randomUUID()}={}){
 const next=normalizeComponentFamilySlots(current);
 if(!isValidComponentFamilyRegistry(catalog)||next.revision>=FAMILY_SLOT_LIMITS.maxRevision)throw Error('A családkatalógus nem érvényes vagy elérte a verziókorlátot.');
 let family=next.families.find(f=>f.familyId===action.familyId);const active=catalog.families.find(f=>f.id===action.familyId);
 if(action.type==='create'){
  if(!active)throw Error('A variánscsalád nem található.');
  if((family?.slots.length||0)>=FAMILY_SLOT_LIMITS.slots||next.families.reduce((n,f)=>n+f.slots.length,0)>=FAMILY_SLOT_LIMITS.totalSlots||!family&&next.families.length>=FAMILY_SLOT_LIMITS.families)throw Error('A mezőhely-katalógus elérte a kapacitását. Csak a felesleges hozzárendeléseket vagy mezőhelyeket töröld; a mesterek megmaradnak.');
  if(!family){family={familyId:action.familyId,slots:[]};next.families.push(family)}
  family.slots.push({id:makeId(),name:cleanName(action.name),kind:action.kind??'plain-text',bindings:[]});
 }else{
  const slot=family?.slots.find(s=>s.id===action.slotId);if(!slot)throw Error('A szöveghely nem található.');
  if(action.type==='delete'){family.slots=family.slots.filter(s=>s!==slot);if(!family.slots.length)next.families=next.families.filter(f=>f!==family);}
  else if(action.type==='rename')slot.name=cleanName(action.name);
  else if(action.type==='unbind'){
   const matches=slot.bindings.filter(b=>b.componentId===action.componentId);
   if(action.masterRevision===undefined){if(matches.length!==1)throw Error('Válaszd ki a törlendő pontos mesterverziót.');slot.bindings=slot.bindings.filter(b=>b!==matches[0]);}
   else{if(!revision(action.masterRevision)||!matches.some(b=>b.masterRevision===action.masterRevision))throw Error('A kiválasztott mesterverzió hozzárendelése nem található.');slot.bindings=slot.bindings.filter(b=>b.componentId!==action.componentId||b.masterRevision!==action.masterRevision);}
  }
  else if(action.type==='bind'||action.type==='bind-many'){
   const bindings=action.type==='bind'?[action.binding]:action.bindings;
   // A batch is explicit, only one selected revision per active family member.
   // Apply to a private clone and validate all declarations before one CAS write.
   if(!arr(bindings,1,FAMILY_SLOT_LIMITS.bindings)||new Set(bindings.map(b=>b?.componentId)).size!==bindings.length)throw Error('Válassz külön, egyedi mesterhozzárendeléseket.');
   for(const binding of bindings){
    if(!active?.members.some(m=>m.componentId===binding?.componentId))throw Error('A mester nem a család aktív tagjelöltje.');
    const replacing=slot.bindings.some(b=>b.componentId===binding.componentId&&b.masterRevision===binding.masterRevision);
    if(!replacing&&(slot.bindings.length>=FAMILY_SLOT_LIMITS.bindings||next.families.reduce((n,f)=>n+f.slots.reduce((m,s)=>m+s.bindings.length,0),0)>=FAMILY_SLOT_LIMITS.totalBindings))throw Error('Elérted a hozzárendelési kapacitást. Törölj egy már nem használt pontos mesterverzió-kötést; a régi példányokhoz szükséges kötéseket tartsd meg.');
    slot.bindings=slot.bindings.filter(b=>b.componentId!==binding.componentId||b.masterRevision!==binding.masterRevision);slot.bindings.push(structuredClone(binding));
   }
  }else throw Error('Ismeretlen szöveghelyművelet.');
 }
 next.revision++;
 return normalizeComponentFamilySlots(next);
}
/** Only explicit, exact, same-type source-to-target pairs are transferable.
 * No guess from layer name, order, similar master, or an out-of-date binding. */
export function resolveComponentFamilySlotPairs(slots,catalog,familyId,source,target,siteId){
 if(!isValidComponentFamilySlots(slots)||!activeFamilyMember(catalog,familyId,source)||!activeFamilyMember(catalog,familyId,target)||source.id===target.id)return [];
 const family=slots.families.find(f=>f.familyId===familyId);if(!family)return [];
 const sameBinding=(expected,option)=>['componentId','masterRevision','nodeId','nodeType','field'].every(key=>expected[key]===option[key]);
 const options=new Map();
 return family.slots.flatMap(slot=>{
  const a=slot.bindings.find(b=>b.componentId===source.id&&b.masterRevision===source.revision),b=slot.bindings.find(b=>b.componentId===target.id&&b.masterRevision===target.revision);
  if(!a||!b||a.nodeType!==b.nodeType)return [];
  if(!options.has(slot.kind))options.set(slot.kind,[componentFamilySlotBindingOptions(catalog,familyId,source,siteId,slot.kind),componentFamilySlotBindingOptions(catalog,familyId,target,siteId,slot.kind)]);
  const [sourceOptions,targetOptions]=options.get(slot.kind);
  if(!sourceOptions.some(option=>sameBinding(a,option))||!targetOptions.some(option=>sameBinding(b,option)))return [];
  return [{slotId:slot.id,name:slot.name,kind:slot.kind,source:structuredClone(a),target:structuredClone(b)}];
 });
}

/** Registry declaration coverage from exact current site-owned list metadata.
 * A declaration is not a guarantee of merge compatibility or a value read;
 * the existing checkpoint and master validators still independently fence it. */
export function summarizeComponentFamilySlotCoverage(registry,catalog,familyId,items){
 if(!isValidComponentFamilySlots(registry)||!isValidComponentFamilyRegistry(catalog)||!Array.isArray(items))return null;
 const family=catalog.families.find(f=>f.id===familyId);if(!family)return null;
 const slots=registry.families.find(f=>f.familyId===familyId)?.slots||[];
 let current=0,total=0,unavailable=0;
 const members=family.members.map(({componentId})=>{
  const matching=items.filter(item=>item?.id===componentId);
  const item=matching.length===1&&isOwnActiveEntry(matching[0])?matching[0]:null;
  if(!item)unavailable++;
  const cells=slots.map(slot=>{
   const bindings=slot.bindings.filter(binding=>binding.componentId===componentId);
   const exactCurrent=Boolean(item&&bindings.some(binding=>binding.masterRevision===item.revision));
   const previousCount=bindings.length-(exactCurrent?1:0);
   if(item){total++;if(exactCurrent)current++}
   return {slotId:slot.id,name:slot.name,kind:slot.kind,state:!item?'unavailable':exactCurrent?'current':previousCount?'historical':'missing',previousCount};
  });
  return {componentId,name:item?.name||'Nem elérhető tag',revision:item?.revision??null,available:Boolean(item),current:cells.filter(cell=>cell.state==='current').length,total:slots.length,cells};
 });
 return {current,total,unavailable,members};
}
