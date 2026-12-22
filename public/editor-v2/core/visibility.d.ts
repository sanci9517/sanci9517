export const VISIBILITY_DEVICES:readonly string[];
export function safeNodeChildIds(node:any):string[];
export function isVisibleOnDevice(node:any,device?:string):boolean;
export function normalizeVisibility(value:any):Record<string,boolean>;
export function getNodeVisibilityState(page:any,nodeId:string,device?:string):{ownVisible:boolean;effectiveVisible:boolean;hiddenByAncestorId:string|null};
export function collectVisibleDescendants(page:any,device?:string):any[];
