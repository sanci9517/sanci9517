// Named CSS container queries: nearest opted-in ancestor's content-box inline
// size, independent of global viewport/device overrides. The authored node's
// normal layout remains the fallback when no ancestor or browser support.
export const CONTAINER_RESPONSIVE_TYPES=Object.freeze(['section','container','row','columns','flex','grid','stack','group','slot']);
export const CONTAINER_RESPONSIVE_THRESHOLDS=Object.freeze([360,480,640,800]);
export const CONTAINER_RESPONSIVE_MODES=Object.freeze({none:'Eredeti elrendezés',stack:'Egymás alatt',grid2:'Két oszlop'});
export const DEFAULT_CONTAINER_RESPONSIVE=Object.freeze({version:1,measure:false,threshold:480,mode:'none'});
export function normalizeContainerResponsive(value,node){
 if(value===undefined)return {...DEFAULT_CONTAINER_RESPONSIVE};
 if(!CONTAINER_RESPONSIVE_TYPES.includes(node?.type)||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!Object.hasOwn(DEFAULT_CONTAINER_RESPONSIVE,key))||value.version!==1||typeof value.measure!=='boolean'||!CONTAINER_RESPONSIVE_THRESHOLDS.includes(value.threshold)||typeof value.mode!=='string'||!Object.hasOwn(CONTAINER_RESPONSIVE_MODES,value.mode))throw new Error('Érvénytelen konténerszélesség-szabály');
 return {version:1,measure:value.measure,threshold:value.threshold,mode:value.mode};
}
export function containerResponsiveAttributes(node){
 let value;try{value=normalizeContainerResponsive(node?.metadata?.containerResponsive,node)}catch{return {}}
 return {...(value.measure?{'data-creator-container-measure':'1'}:{}),...(value.mode!=='none'?{'data-creator-container-rule':value.threshold+'-'+value.mode}:{})};
}

export function patchContainerResponsive(node,patch){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(key=>!['measure','threshold','mode'].includes(key)))throw new Error('Érvénytelen konténerszabály-módosítás');
 return normalizeContainerResponsive({...normalizeContainerResponsive(node?.metadata?.containerResponsive,node),...patch},node);
}
