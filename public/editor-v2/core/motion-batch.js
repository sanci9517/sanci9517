import {getNode,getChildren} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {getProperty,listProperties} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';

import {MOTION_KEYFRAME_LIMITS,patchMotionKeyframes,resolveMotionKeyframes,validatePageMotionKeyframes,validateMotionTimeline} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';

const devices=new Set(['desktop','tablet','mobile']);
export const MOTION_BATCH_LIMIT=100;
const commonIds=['motion.entry','motion.duration','motion.easing','motion.trigger'];
const delayModes=new Set(['keep','zero','forward','reverse']);

// All sequence positions use the canonical sibling order, not click order.
// Values come only from the same finite authoring registry as a single node.
export function planBatchMotion(page,selection,device,settings){
 const reject=reason=>({actions:[],reason,orderedIds:[]});
 const ids=[...new Set(Array.isArray(selection?.ids)?selection.ids:[])];
 if(!page||!devices.has(device)||ids.length<2||ids.length>MOTION_BATCH_LIMIT)return reject('Válassz 2–100 módosítható elemet.');
 if(!settings||!delayModes.has(settings.delayMode))return reject('Érvénytelen animációs beállítás.');
 const patch={};
 for(const id of commonIds){
  const property=getProperty(id),value=settings[property?.key];
  if(!property?.options?.includes(value))return reject('Az animáció minden értéke az elérhető választásokból származzon.');
  patch[property.key]=value;
 }
 const nodes=[];
 for(const id of ids){
  const node=getNode(page,id);
  if(!node||node.id===page.rootId)return reject('A gyökérelem nem animálható csoportosan.');
  const properties=listProperties({nodeType:node.type});const entry=properties.find(property=>property.id==='motion.entry');if(!entry?.options?.includes(patch.animationName))return reject('A választott szövegmozgás csak szöveg és címsor elemen használható.');
  const available=new Set(properties.map(property=>property.id));
  if(commonIds.some(id=>!available.has(id))||(settings.delayMode!=='keep'&&!available.has('motion.delay')))return reject('A kijelölésben nem animálható elem is van.');
  let current=node;const seen=new Set();
  while(current){
   if(current.locked)return reject('Zárolt elem vagy szülő miatt a csoport nem módosítható.');
   if(seen.has(current.id))return reject('A réteghierarchia sérült.');
   seen.add(current.id);
   if(current.id===page.rootId)break;
   const parent=getNode(page,current.parentId);
   if(!parent?.children?.includes(current.id))return reject('A réteghierarchia sérült.');
   current=parent;
  }
  if(current?.id!==page.rootId)return reject('A réteghierarchia sérült.');
  if(resolveMotionKeyframes(node,device).timeline)return reject('A kijelölés egyéni idővonalat használ. Előbb kapcsold ki vagy állítsd vissza az egyéni idővonalat a külön csoportvezérlőben.');
  nodes.push(node);
 }
 const stagger=settings.delayMode==='forward'||settings.delayMode==='reverse';
 let ordered=nodes;
 const delays=getProperty('motion.delay')?.options??[];
 if(stagger){
  if(patch.animationName==='none'||patch.motionTrigger!=='on-load')return reject('Lépcsőzetes késleltetéshez válassz betöltéskor induló aktív animációt.');
  if(!nodes.every(node=>node.parentId===nodes[0].parentId))return reject('A lépcsőzetes animációhoz azonos szinten, ugyanabban a tárolóban jelölj ki elemeket.');
  const selected=new Set(ids);
  ordered=getChildren(page,nodes[0].parentId).filter(node=>selected.has(node.id));
  if(ordered.length!==ids.length)return reject('A réteghierarchia sérült.');
  if(settings.delayMode==='reverse')ordered.reverse();
  if(ordered.length>delays.length)return reject('A lépcsőzetes animáció legfeljebb '+delays.length+' elemet támogat.');
 }
 const actions=[];
 const sortedDelays=[...delays].sort((a,b)=>parseInt(a,10)-parseInt(b,10));
 for(const [index,node] of ordered.entries()){
  const values={...patch};
  if(stagger)values.animationDelay=sortedDelays[index];
  else if(settings.delayMode==='zero')values.animationDelay='0ms';
  // If the exact authored override already equals the requested value, don't
  // create a pointless history revision. Inherited values are deliberately
  // authored here so a later wider-device edit cannot silently change them.
  if(Object.entries(values).every(([key,value])=>node.responsive?.[device]?.[key]===value))continue;
  actions.push({type:'responsive.set',payload:{nodeId:node.id,device,patch:values}});
 }
 return {actions,reason:actions.length?'':'A kijelölt elemek már ezeket az animációs értékeket használják.',orderedIds:ordered.map(node=>node.id)};
}

// M2: group authoring clones a validated, *applied* primary-node timeline.
// All changes go through the existing canonical motion.keyframes.set command.
// No IDs, metadata, source page or unrelated styles are copied; the whole
// candidate page must satisfy the existing per-page animation budget.
export const CUSTOM_MOTION_STAGGER_STEPS=Object.freeze([50,80,100,150,200,250]);
const customModes=new Set(['copy','off','inherit']);
export function planBatchKeyframes(page,selection,device,settings={}){
 const reject=reason=>({actions:[],reason,orderedIds:[]});
 if(!settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).some(key=>!['mode','order','step'].includes(key)))return reject('Érvénytelen idővonalbeállítás.');
 const {mode='copy',order='together',step=100}=settings;
 const ids=[...new Set(Array.isArray(selection?.ids)?selection.ids:[])];
 if(!page||!devices.has(device)||ids.length<2||ids.length>MOTION_KEYFRAME_LIMITS.maxNodes)return reject('Válassz 2–64 módosítható elemet.');
 if(!customModes.has(mode)||!['together','forward','reverse'].includes(order)||!CUSTOM_MOTION_STAGGER_STEPS.includes(step))return reject('Érvénytelen idővonalbeállítás.');
 const nodes=[];
 for(const id of ids){
  const node=getNode(page,id);
  if(!node||node.id===page.rootId)return reject('A gyökérelem nem animálható.');
  if(!listProperties({nodeType:node.type}).some(property=>property.id==='motion.entry'))return reject('A kijelölésben nem animálható elem is van.');
  let current=node;const seen=new Set();
  while(current){
   if(current.locked)return reject('Zárolt elem vagy szülő miatt a csoport nem módosítható.');
   if(seen.has(current.id))return reject('A réteghierarchia sérült.');
   seen.add(current.id);
   if(current.id===page.rootId)break;
   const parent=getNode(page,current.parentId);
   if(!parent?.children?.includes(current.id))return reject('A réteghierarchia sérült.');
   current=parent;
  }
  if(current?.id!==page.rootId)return reject('A réteghierarchia sérült.');
  nodes.push(node);
 }
 let timeline=null,ordered=nodes;
 if(mode==='copy'){
  if(!ids.includes(selection?.primaryId))return reject('Nincs elsődleges kijelölt elem.');
  const source=getNode(page,selection.primaryId);
  timeline=resolveMotionKeyframes(source,device).timeline;
  if(!timeline)return reject('Az elsődleges kijelölt elemnek nincs érvényes alkalmazott idővonala ebben a nézetben.');
  try{validateMotionTimeline(timeline)}catch{return reject('Az elsődleges idővonal hibás.');}
  if(order!=='together'){
   if(timeline.trigger!=='on-load')return reject('A lépcsőzetes idővonal betöltéskor induló idővonalat igényel.');
   if(!nodes.every(node=>node.parentId===nodes[0].parentId))return reject('A lépcsőzetes idővonalhoz azonos tárolóban lévő elemeket jelölj ki.');
   const selected=new Set(ids);
   ordered=getChildren(page,nodes[0].parentId).filter(node=>selected.has(node.id));
   if(ordered.length!==ids.length)return reject('A réteghierarchia sérült.');
   if(order==='reverse')ordered.reverse();
   if((ordered.length-1)*step>MOTION_KEYFRAME_LIMITS.maxDelay)return reject('A lépcsőzetes késleltetés túllépi az 1000 ms-os határt. Válassz kisebb lépést vagy kevesebb elemet.');
  }
 }
 const actions=[],candidate={...page,nodes:{...page.nodes}};
 try{
  for(const [index,node] of ordered.entries()){
   if(mode==='inherit'&&!Object.hasOwn(node.metadata||{},'motionKeyframes'))continue;
   const value=mode==='copy'?{...structuredClone(timeline),delay:order==='together'?timeline.delay:index*step}:mode==='off'?null:undefined;
   const metadata=patchMotionKeyframes(node,device,value);
   if(JSON.stringify(metadata)===JSON.stringify(node.metadata))continue;
   candidate.nodes[node.id]={...node,metadata};
   actions.push({type:'motion.keyframes.set',payload:{nodeId:node.id,device,value}});
  }
  validatePageMotionKeyframes(candidate);
 }catch(error){return reject(error.message||'Érvénytelen egyéni idővonal.');}
 return {actions,reason:actions.length?'':'A kijelölt elemek idővonal-beállításai már megegyeznek.',orderedIds:ordered.map(node=>node.id)};
}
