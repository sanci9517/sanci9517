import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
export const VISIBILITY_DEVICES:readonly string[];
export function safeNodeChildIds(node:any):string[];
export function isVisibleOnDevice(node:any,device?:string,registry?:CompiledAuthoredBreakpoints):boolean;
export function normalizeVisibility(value:any,registry?:CompiledAuthoredBreakpoints):Record<string,boolean>;
export function getNodeVisibilityState(page:any,nodeId:string,device?:string,registry?:CompiledAuthoredBreakpoints):{ownVisible:boolean;effectiveVisible:boolean;hiddenByAncestorId:string|null};
export function collectVisibleDescendants(page:any,device?:string,registry?:CompiledAuthoredBreakpoints):any[];
