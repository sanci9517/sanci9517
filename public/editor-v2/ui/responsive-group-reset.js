import {hasResponsiveOverride,VIEWPORTS} from '../core/responsive.js?v=20261203-editor-components-responsive-v2';

/**
 * Reset just this Inspector group for the current breakpoint.
 * Returns canonical Editor commands; Undo grouping belongs to executeBatch.
 */
export function responsiveGroupResetActions(node,properties,device,{registry}={}){
  if(!node?.id||!(registry?.ids??VIEWPORTS).includes(device))return [];
  const seen=new Set(),actions=[];
  for(const property of properties||[]){
    if(!property?.responsive)continue;
    const key=property.key||property.id?.split('.')[1];
    if(!key||seen.has(key)||!(registry?Object.hasOwn(node.responsive?.[device]??{},key):hasResponsiveOverride(node.responsive,key,device)))continue;
    seen.add(key);
    actions.push({type:'responsive.set',payload:{nodeId:node.id,device,patch:{[key]:undefined}}});
  }
  return actions;
}

/** Explicit registered scalar breakpoint overrides only; never content, states, assets or inherited values. */
export function planResponsiveScopeActions(nodes,{source,target,mode='copy',propertiesFor,normalizeValue,isLocked=()=>false,registry}={}){
  const known=registry?.ids??VIEWPORTS;
  if(!Array.isArray(nodes)||!nodes.length||nodes.length>1000||!known.includes(source)||!known.includes(target)||!['copy','clear'].includes(mode)||(mode==='copy'?source===target:source!==target)||typeof propertiesFor!=='function'||typeof normalizeValue!=='function')throw Error('Érvénytelen nézetművelet.');
  const actions=[],changes=[],skipped=[],seen=new Set();
  for(const node of nodes){
    if(!node?.id||seen.has(node.id))throw Error('Érvénytelen kijelölés.');
    seen.add(node.id);
    if(isLocked(node))throw Error('A kijelölés zárolt elemet tartalmaz.');
    const props=new Map(propertiesFor(node).filter(p=>p.responsive&&p.command==='responsive.set'&&typeof p.key==='string'&&/^[a-z][a-zA-Z0-9_]{0,127}$/.test(p.key)&&!Object.hasOwn(Object.prototype,p.key)&&p.type!=='asset').map(p=>[p.key,p]));
    const from=node.responsive?.[source]??{},to=node.responsive?.[target]??{},patch={};
    for(const [key,value] of Object.entries(from)){
      const p=props.get(key);
      if(!p){skipped.push({nodeId:node.id,key,reason:'Nem támogatott vagy médiafüggő mező'});continue}
      const own=Object.hasOwn(to,key),before=own?to[key]:undefined;
      if(mode==='clear'){
        patch[key]=undefined;
        changes.push({nodeId:node.id,key,label:p.label,before,after:undefined,operation:'inherit'});
        continue;
      }
      if(typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value))||typeof value==='string'&&!value.trim()){
        skipped.push({nodeId:node.id,key,reason:'Érvénytelen forrásérték'});continue;
      }
      let normalized;
      try{normalized=normalizeValue(p,value);if(normalized===undefined||normalized===null||normalized==='')throw Error('Invalid')}catch{skipped.push({nodeId:node.id,key,reason:'Érvénytelen forrásérték'});continue}
      const after=normalized===String(value).trim()?value:normalized;
      if(own&&Object.is(before,after))continue;
      patch[key]=after;
      changes.push({nodeId:node.id,key,label:p.label,before,after,operation:'set'});
    }
    if(Object.keys(patch).length)actions.push({type:'responsive.set',payload:{nodeId:node.id,device:target,patch}});
  }
  return {actions,changes,skipped};
}
