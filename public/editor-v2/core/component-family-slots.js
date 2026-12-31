/** C1 candidate: separate versioned metadata only; no snapshot or Page Model
 * extension. Explicit text bindings are scoped to a verified family member
 * and exact master revision; incompatible/missing bindings are inert. */
import {isValidComponentFamilyRegistry,findComponentFamily} from './component-families.js?v=20261230-component-families-v5';
import {validateStoredLibrarySnapshot} from './component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v22';
import {componentFamilySlotField,isComponentFamilySlotNode} from './component-family-slot-fields.js?v=20261230-typed-slots-v10';
import {FAMILY_SLOT_LIMITS,emptyComponentFamilySlots,isValidComponentFamilySlots,normalizeComponentFamilySlots,slotArray as arr,slotId as id,slotRevision as revision,slotName as validName} from './component-family-slot-schema.js?v=20261231-family-slot-schema-v4';
export {FAMILY_SLOT_LIMITS,emptyComponentFamilySlots,isValidComponentFamilySlots,normalizeComponentFamilySlots};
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
function applyExplicitBindings(next,active,slot,bindings){
 if(!arr(bindings,1,FAMILY_SLOT_LIMITS.bindings)||new Set(bindings.map(b=>b?.componentId)).size!==bindings.length)throw Error('Válassz külön, egyedi mesterhozzárendeléseket.');
 for(const binding of bindings){
  if(!active?.members.some(m=>m.componentId===binding?.componentId))throw Error('A mester nem a család aktív tagjelöltje.');
  const replacing=slot.bindings.some(b=>b.componentId===binding.componentId&&b.masterRevision===binding.masterRevision);
  if(!replacing&&(slot.bindings.length>=FAMILY_SLOT_LIMITS.bindings||next.families.reduce((n,f)=>n+f.slots.reduce((m,s)=>m+s.bindings.length,0),0)>=FAMILY_SLOT_LIMITS.totalBindings))throw Error('Elérted a hozzárendelési kapacitást. Törölj egy már nem használt pontos mesterverzió-kötést; a régi példányokhoz szükséges kötéseket tartsd meg.');
  slot.bindings=slot.bindings.filter(b=>b.componentId!==binding.componentId||b.masterRevision!==binding.masterRevision);slot.bindings.push(structuredClone(binding));
 }
}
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
 }else if(action.type==='bind-master-map'){
  const assignments=action.assignments;
  if(!active||!family||!arr(assignments,1,FAMILY_SLOT_LIMITS.slots)||new Set(assignments.map(x=>x?.slotId)).size!==assignments.length)throw Error('Válassz külön, egyedi mezőhelyeket.');
  const master=assignments[0]?.binding;
  if(!master||!id(master.componentId)||!revision(master.masterRevision)||assignments.some(x=>!x?.binding||x.binding.componentId!==master.componentId||x.binding.masterRevision!==master.masterRevision))throw Error('A mezőhelyeknek ugyanahhoz a pontos mesterverzióhoz kell tartozniuk.');
  for(const entry of assignments){const slot=family.slots.find(s=>s.id===entry.slotId);if(!slot)throw Error('A szöveghely nem található.');applyExplicitBindings(next,active,slot,[entry.binding]);}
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
   applyExplicitBindings(next,active,slot,bindings);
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

/** Read-only snapshot check for a single authorized exact active master.
 * Returns only metadata/counts; independent checkpoint validation is still required. */
export function verifyComponentFamilySlotCoverage(registry,catalog,familyId,entry,siteId){
 if(!isValidComponentFamilySlots(registry)||!activeFamilyMember(catalog,familyId,entry))throw Error('A mester vagy a család nem ellenőrizhető.');
 const slots=registry.families.find(f=>f.familyId===familyId)?.slots||[],byKind=new Map();
 return {componentId:entry.id,revision:entry.revision,cells:slots.map(slot=>{
  if(!byKind.has(slot.kind))byKind.set(slot.kind,componentFamilySlotBindingOptions(catalog,familyId,entry,siteId,slot.kind));
  const options=byKind.get(slot.kind),current=slot.bindings.find(b=>b.componentId===entry.id&&b.masterRevision===entry.revision),compatible=Boolean(current&&options.some(o=>['componentId','masterRevision','nodeId','nodeType','field'].every(k=>o[k]===current[k])));
  return {slotId:slot.id,state:current?(compatible?'verified':'incompatible'):(options.length?'assignable':'no-layer'),optionCount:options.length};
 })};
}
