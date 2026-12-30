import {inspectAuthoredBreakpointPage,planAuthoredBreakpointChange} from './authored-breakpoint-page-review.js';

const own=(record,key)=>Object.hasOwn(record,key);
const fail=()=>{throw new RangeError('A töréspont átvezetése nem teljes vagy meglévő értékkel ütközik.');};
// A detached, lossless geometry candidate. Every deleted scope must have an
// explicit destination or have no stored references. Don't overwrite a target
// property even if the current scalar looks equal, don't silently drop values,
// and don't create any actual command/history/revision or Save side effect.
export function previewAuthoredBreakpointMigration(document,binding,nextRegistry,remap={}){
 const plan=planAuthoredBreakpointChange(document,{...binding,nextRegistry});
 if(!remap||typeof remap!=='object'||Array.isArray(remap)||!([Object.prototype,null].includes(Object.getPrototypeOf(remap))))return fail();
 const required=new Set(plan.affectedReferences.map(item=>item.scopeId));
 const nextIds=new Set(plan.nextRegistry.scopes.map(item=>item.id)),targets=new Set();
 if(Reflect.ownKeys(remap).length!==required.size)return fail();
 for(const source of Reflect.ownKeys(remap)){
  const d=Object.getOwnPropertyDescriptor(remap,source);if(typeof source!=='string'||!d?.enumerable||!own(d,'value')||!required.has(source)||typeof d.value!=='string'||!nextIds.has(d.value)||targets.has(d.value))return fail();targets.add(d.value);
 }
 const candidate=structuredClone(document),page=candidate.pages[binding.pageId];
 const move=(map,from,to,perField=false)=>{
  if(!map||!own(map,from))return;
  if(perField){const entries=Object.entries(map[from]);if(entries.length){if(!own(map,to))map[to]={};for(const [field,value] of entries){if(own(map[to],field))return fail();map[to][field]=value;}}}
  else{if(own(map,to))return fail();map[to]=map[from];}
  delete map[from];
 };
 // Do not require a mapping for an empty responsive scope. Such a container
 // has no direct stored reference and can be removed without value loss.
 for(const from of plan.changes.removed){
  const to=remap[from];
  for(const node of Object.values(page.nodes)){
   if(own(node.responsive,from)){if(to)move(node.responsive,from,to,true);else if(!Object.keys(node.responsive[from]).length)delete node.responsive[from];else return fail();}
   for(const state of Object.values(node.states)){if(own(state,from)){if(to)move(state,from,to,true);else if(!Object.keys(state[from]).length)delete state[from];else return fail();}}
   if(to){if(node.visibility!==false)move(node.visibility,from,to);move(node.metadata?.motionKeyframes,from,to);const contract=node.metadata?.inspectorStyleContract;if(contract){const fields=contract.fields.map(value=>value.startsWith(from+':')?to+value.slice(from.length):value);if(new Set(fields).size!==fields.length)return fail();contract.fields=fields;}}
  }
  if(to)move(page.metadata.motionChains,from,to);
 }
 page.settings.authoredBreakpoints=structuredClone(plan.nextRegistry);
 const after=inspectAuthoredBreakpointPage(candidate,binding);
 if(after.references.some(item=>plan.changes.removed.includes(item.scopeId)))return fail();
 return {document:candidate,changes:plan.changes,movedReferences:plan.affectedReferences.length,requiresGeometryPreview:plan.requiresGeometryPreview};
}
