export const PAGE_VIEW_TRANSITIONS=Object.freeze({none:'Nincs', 'nav-fade':'Fejléc áttűnése'});
export function normalizePageViewTransition(value){
 if(value===undefined)return 'none';
 if(typeof value!=='string'||!Object.hasOwn(PAGE_VIEW_TRANSITIONS,value))throw new Error('Érvénytelen oldalváltási effekt');
 return value;
}
