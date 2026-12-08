import {getNode,getChildren} from './schema.js?v=20261208-template-portability-v1';
import {getProperty,listProperties} from './property-registry.js?v=20261208-template-portability-v1';

const devices=new Set(['desktop','tablet','mobile']);
export const MOTION_BATCH_LIMIT=100;
const commonIds=['motion.entry','motion.duration','motion.easing','motion.trigger'];
const delayModes=new Set(['keep','zero','forward','reverse']);

// All sequence positions use the canonical sibling order, not click order.
// Values come only from the same finite authoring registry as a single node.
export function planBatchMotion(page,selection,device,settings){
 const reject=reason=>({actions:[],reason,orderedIds:[]});
 const ids=[...new Set(selection?.ids??[])];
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
  const available=new Set(listProperties({nodeType:node.type}).map(property=>property.id));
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
