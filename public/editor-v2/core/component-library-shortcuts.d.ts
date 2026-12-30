export type ComponentShortcutRef={siteId:string;componentId:string};
export const MAX_COMPONENT_FAVORITES:number;export const MAX_COMPONENT_RECENTS:number;
export function validComponentShortcutRef(value:unknown):value is ComponentShortcutRef;
export function isValidComponentShortcutRefs(value:unknown,limit:number):value is ComponentShortcutRef[];
export function normalizeComponentShortcutRefs(value:unknown,limit:number):ComponentShortcutRef[];
export function componentShortcutIds(refs:ComponentShortcutRef[],siteId:string):string[];
export function toggleComponentFavorite(refs:ComponentShortcutRef[],ref:ComponentShortcutRef):ComponentShortcutRef[];
export function recordComponentRecent(refs:ComponentShortcutRef[],ref:ComponentShortcutRef):ComponentShortcutRef[];
export function orderComponentShortcutEntries<T extends {id:string;name:string}>(items:T[],mode:string,favorites?:string[],recents?:string[]):T[];
