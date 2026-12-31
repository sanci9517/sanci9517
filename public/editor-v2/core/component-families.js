/** Site-owned family catalog. This manifest is metadata only, separate from
 * immutable component snapshots, revisions, Page Model and portable exports. */
export const FAMILY_LIMITS=Object.freeze({families:16,axes:3,values:8,members:32,totalMembers:100,bytes:48000,maxRevision:2147483647});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const arr=(x,min,max)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&Object.keys(x).length===x.length;
const name=(v,max)=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=max&&!/[\u0000-\u001f\u007f<>]/u.test(v);
const id=v=>typeof v==='string'&&uuid.test(v);
const fold=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU');
export const emptyComponentFamilyRegistry=()=>({version:1,revision:0,families:[]});
export function isValidComponentFamilyRegistry(raw){
 if(!exact(raw,['version','revision','families'])||raw.version!==1||!Number.isInteger(raw.revision)||raw.revision<0||raw.revision>FAMILY_LIMITS.maxRevision||!arr(raw.families,0,FAMILY_LIMITS.families)||(raw.revision===0&&raw.families.length))return false;
 const componentIds=new Set(),familyIds=new Set(),familyNames=new Set();
 try{
  for(const f of raw.families){
   if(!exact(f,['id','name','axes','members'])||!id(f.id)||!name(f.name,64)||familyIds.has(f.id)||familyNames.has(fold(f.name))||!arr(f.axes,1,FAMILY_LIMITS.axes)||!arr(f.members,0,FAMILY_LIMITS.members))return false;
   familyIds.add(f.id);familyNames.add(fold(f.name));
   const axisIds=new Set(),axisNames=new Set(),valueIds=new Set();
   for(const a of f.axes){if(!exact(a,['id','label','values'])||!id(a.id)||!name(a.label,48)||axisIds.has(a.id)||axisNames.has(fold(a.label))||!arr(a.values,2,FAMILY_LIMITS.values))return false;axisIds.add(a.id);axisNames.add(fold(a.label));
    const labels=new Set();for(const v of a.values){if(!exact(v,['id','label'])||!id(v.id)||!name(v.label,48)||valueIds.has(v.id)||labels.has(fold(v.label)))return false;valueIds.add(v.id);labels.add(fold(v.label))}
   }
   const tuples=new Set();for(const m of f.members){if(!exact(m,['componentId','coordinates'])||!id(m.componentId)||componentIds.has(m.componentId)||!arr(m.coordinates,f.axes.length,f.axes.length))return false;
    const tuple=[];for(let i=0;i<f.axes.length;i++){const c=m.coordinates[i],axis=f.axes[i];if(!exact(c,['axisId','valueId'])||c.axisId!==axis.id||!axis.values.some(v=>v.id===c.valueId))return false;tuple.push(c.valueId)}
    const key=JSON.stringify(tuple);if(tuples.has(key))return false;tuples.add(key);componentIds.add(m.componentId);
   }
  }
  return componentIds.size<=FAMILY_LIMITS.totalMembers&&new TextEncoder().encode(JSON.stringify(raw)).byteLength<=FAMILY_LIMITS.bytes;
 }catch{return false}
}
export function normalizeComponentFamilyRegistry(value){if(!isValidComponentFamilyRegistry(value))throw Error('Érvénytelen komponens-variánscsalád katalógus.');return structuredClone(value)}
export function componentFamilyMemberIds(registry){return registry.families.flatMap(f=>f.members.map(m=>m.componentId))}
export function findComponentFamily(registry,componentId){return registry.families.find(f=>f.members.some(m=>m.componentId===componentId))??null}
export function componentFamilyMemberLabel(family,member){return family.axes.map((a,i)=>a.label+': '+(a.values.find(v=>v.id===member.coordinates[i]?.valueId)?.label??'—')).join(' · ')}
export function filterComponentFamilyEntries(items,family){if(!family)return items.slice();const ids=new Set(family.members.map(m=>m.componentId));return items.filter(item=>ids.has(item.id))}
const clean=(value,max)=>{const v=typeof value==='string'?value.trim():'';if(!name(v,max))throw Error('Adj meg érvényes nevet.');return v};
const axisFrom=(label,values,makeId)=>({id:makeId(),label:clean(label,48),values:values.map(v=>({id:makeId(),label:clean(v,48)}))});
/** Portable metadata only. Deliberately excludes all registry, owner, member,
 * checkpoint and slot IDs. Imports produce an empty family with fresh IDs;
 * neither a foreign master nor its snapshot can be bound by this format. */
export const FAMILY_BLUEPRINT_MAX_BYTES=16000;
export function isValidComponentFamilyBlueprint(raw){
 if(!exact(raw,['format','version','name','axes'])||raw.format!=='youfreely-component-family-blueprint'||raw.version!==1||!name(raw.name,64)||!arr(raw.axes,1,FAMILY_LIMITS.axes))return false;
 try{
  const axes=new Set();for(const a of raw.axes){if(!exact(a,['label','values'])||!name(a.label,48)||axes.has(fold(a.label))||!arr(a.values,2,FAMILY_LIMITS.values))return false;axes.add(fold(a.label));const values=new Set();for(const v of a.values){if(!name(v,48)||values.has(fold(v)))return false;values.add(fold(v))}}
  return new TextEncoder().encode(JSON.stringify(raw)).byteLength<=FAMILY_BLUEPRINT_MAX_BYTES;
 }catch{return false}
}
export function createComponentFamilyBlueprint(registry,familyId){
 const current=normalizeComponentFamilyRegistry(registry),family=current.families.find(f=>f.id===familyId);if(!family)throw Error('A variánscsalád nem található.');
 const result={format:'youfreely-component-family-blueprint',version:1,name:family.name,axes:family.axes.map(a=>({label:a.label,values:a.values.map(v=>v.label)}))};
 if(!isValidComponentFamilyBlueprint(result))throw Error('Érvénytelen családsablon.');return result;
}
export function parseComponentFamilyBlueprint(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>FAMILY_BLUEPRINT_MAX_BYTES)throw Error('A családsablon túl nagy vagy hibás.');
 let value;try{value=JSON.parse(text)}catch{throw Error('A családsablon nem érvényes JSON.');}
 if(!isValidComponentFamilyBlueprint(value))throw Error('Nem támogatott vagy érvénytelen Youfreely családsablon.');return structuredClone(value);
}
/** Build a candidate only; the server decides revision and active membership. */
export function editComponentFamilyRegistry(current,action,{makeId=()=>crypto.randomUUID()}={}){
 const next=normalizeComponentFamilyRegistry(current);if(next.revision>=FAMILY_LIMITS.maxRevision)throw Error('A családkatalógus elérte a verziókorlátot.');
 const families=next.families,f=families.find(x=>x.id===action.familyId);let selected=action.familyId??null;
 if(action.type==='create'){
  const newFamily={id:makeId(),name:clean(action.name,64),axes:[axisFrom(action.axisLabel,action.values,makeId)],members:[]};families.push(newFamily);selected=newFamily.id;
 }else if(action.type==='import-blueprint'){
  if(!isValidComponentFamilyBlueprint(action.blueprint))throw Error('Érvénytelen családsablon.');
  const existing=new Set(families.flatMap(f=>[f.id,...f.axes.flatMap(a=>[a.id,...a.values.map(v=>v.id)])]));
  const fresh=()=>{const v=makeId();if(!id(v)||existing.has(v))throw Error('Nem sikerült új azonosítót létrehozni.');existing.add(v);return v};
  const newFamily={id:fresh(),name:clean(action.name,64),axes:action.blueprint.axes.map(a=>axisFrom(a.label,a.values,fresh)),members:[]};families.push(newFamily);selected=newFamily.id;
 }else{
  if(!f)throw Error('A variánscsalád nem található.');
  const axis=f.axes.find(a=>a.id===action.axisId);
  switch(action.type){
   case 'rename':f.name=clean(action.name,64);break;
   case 'delete':next.families=families.filter(x=>x.id!==f.id);selected=null;break;
   case 'add-axis':if(f.members.length)throw Error('Új tengely csak tag nélküli családhoz adható.');f.axes.push(axisFrom(action.axisLabel,action.values,makeId));break;
   case 'rename-axis':if(!axis)throw Error('A tengely nem található.');axis.label=clean(action.label,48);break;
   case 'remove-axis':if(!axis||f.members.length)throw Error('Tengely csak tag nélküli családból távolítható el.');f.axes=f.axes.filter(a=>a.id!==axis.id);break;
   case 'add-value':if(!axis)throw Error('A tengely nem található.');axis.values.push({id:makeId(),label:clean(action.label,48)});break;
   case 'rename-value':{const v=axis?.values.find(x=>x.id===action.valueId);if(!v)throw Error('Az érték nem található.');v.label=clean(action.label,48);break}
   case 'remove-value':if(!axis||f.members.some(m=>m.coordinates.some(c=>c.axisId===axis.id&&c.valueId===action.valueId)))throw Error('A használt variánsérték nem törölhető.');axis.values=axis.values.filter(v=>v.id!==action.valueId);break;
   case 'set-member':{const entry={componentId:action.componentId,coordinates:structuredClone(action.coordinates)};const at=f.members.findIndex(m=>m.componentId===entry.componentId);if(at>=0)f.members[at]=entry;else f.members.push(entry);break}
   case 'remove-member':if(!f.members.some(m=>m.componentId===action.componentId))throw Error('A komponens nem tag.');f.members=f.members.filter(m=>m.componentId!==action.componentId);break;
   default:throw Error('Ismeretlen családművelet.');
  }
 }
 next.revision++;
 if(!isValidComponentFamilyRegistry(next))throw Error('Érvénytelen vagy duplikált név/tengelyérték, komponens, kombináció vagy túllépett könyvtárkorlát.');
 return {registry:next,selected};
}

/** Read-only finite combination matrix. Only existing exact tuples count as
 * occupied; unavailable/duplicate catalogue matches are not active masters.
 * Empty tuples are suggestions for explicit later assignment, never writes. */
export function summarizeComponentFamilyCombinations(registry,familyId,items,filters={},stateFilter='all'){
 if(!isValidComponentFamilyRegistry(registry)||!Array.isArray(items)||!record(filters)||!['all','occupied','empty','unavailable'].includes(stateFilter))return null;
 const family=registry.families.find(f=>f.id===familyId);if(!family)return null;
 if(Object.keys(filters).some(axisId=>!family.axes.some(a=>a.id===axisId&&a.values.some(v=>v.id===filters[axisId]))))return null;
 const key=coords=>JSON.stringify(coords.map(c=>c.valueId)),occupied=new Map(family.members.map(m=>[key(m.coordinates),m]));
 let combinations=[[]];for(const axis of family.axes){combinations=combinations.flatMap(coords=>axis.values.map(v=>[...coords,{axisId:axis.id,valueId:v.id}]))}
 const rows=combinations.map(coordinates=>{
  const member=occupied.get(key(coordinates)),matching=member?items.filter(i=>i?.id===member.componentId):[];
  const item=matching.length===1&&matching[0].archivedAt===null&&Number.isSafeInteger(matching[0].revision)&&matching[0].revision>0&&typeof matching[0].name==='string'?matching[0]:null;
  return {coordinates,label:componentFamilyMemberLabel(family,{coordinates}),state:!member?'empty':item?'occupied':'unavailable',componentId:item?.id??null,componentName:item?.name??null};
 });
 const counts={total:rows.length,occupied:rows.filter(r=>r.state==='occupied').length,empty:rows.filter(r=>r.state==='empty').length,unavailable:rows.filter(r=>r.state==='unavailable').length};
 return {...counts,rows:rows.filter(r=>(stateFilter==='all'||r.state===stateFilter)&&r.coordinates.every(c=>!Object.hasOwn(filters,c.axisId)||filters[c.axisId]===c.valueId))};
}

/** Read-only portable human-readable coverage report, never a registry import.
 * CSV cells are quoted and formula-like text is explicitly neutralized. */
export function createComponentFamilyCombinationCsv(registry,familyId,items,filters={},stateFilter='all'){
 const matrix=summarizeComponentFamilyCombinations(registry,familyId,items,filters,stateFilter),family=matrix&&registry.families.find(f=>f.id===familyId);if(!matrix||!family)throw Error('A kombinációs lefedettség nem ellenőrizhető.');
 const cell=value=>{let text=String(value??'');if(/^[\s]*[=+\-@]/u.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
 const render=values=>values.map(cell).join(';');const headers=['Család',...family.axes.map(a=>a.label),'Állapot','Saját aktív mester'];
 const rows=matrix.rows.map(row=>{const values=row.coordinates.map((coord,i)=>family.axes[i].values.find(v=>v.id===coord.valueId)?.label??'');const status=row.state==='occupied'?'Aktív':row.state==='empty'?'Üres':'Nem elérhető';return render([family.name,...values,status,row.state==='occupied'?row.componentName:'']);});
 return '\ufeff'+[render(headers),...rows].join('\r\n')+'\r\n';
}
