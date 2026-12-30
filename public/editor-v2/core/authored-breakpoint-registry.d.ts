export const AUTHORED_BREAKPOINT_VERSION:1;
export const MAX_AUTHORED_BREAKPOINTS:6;
export const MIN_AUTHORED_BREAKPOINT_WIDTH:240;
export const MAX_AUTHORED_BREAKPOINT_WIDTH:2560;
export const LEGACY_AUTHORED_SCOPE_IDS:readonly ['desktop','tablet','mobile'];
export type AuthoredBreakpoint={readonly id:string;readonly label:string;readonly maxWidth:number|null};
export type AuthoredBreakpointRegistry={readonly version:1;readonly scopes:readonly AuthoredBreakpoint[]};
export const DEFAULT_AUTHORED_BREAKPOINTS:AuthoredBreakpointRegistry;
export function parseAuthoredBreakpointRegistry(input?:unknown):AuthoredBreakpointRegistry;
export function authoredBreakpointId(randomId:unknown):string|null;
export type AuthoredResponsiveResolution={value:string|number|undefined;source:string|null;inherited:boolean};
export type AuthoredVisibilityResolution={visible:boolean;source:string|null;inherited:boolean};
export interface CompiledAuthoredBreakpoints{
 readonly registry:AuthoredBreakpointRegistry;readonly ids:readonly string[];
 scopeForWidth(width:unknown):string|null;
 cascadeForScope(id:unknown):readonly string[];
 legacyScopeForScope(id:unknown):string|null;
 resolveResponsiveValue(map:unknown,property:unknown,id:unknown):AuthoredResponsiveResolution;
 resolveVisibility(map:unknown,id:unknown):AuthoredVisibilityResolution;
 isValidResponsiveMap(map:unknown):boolean;
 isValidVisibilityMap(map:unknown):boolean;
}
export function isCompiledAuthoredBreakpointRegistry(value:unknown):value is CompiledAuthoredBreakpoints;
export function compileAuthoredBreakpointRegistry(input?:unknown):CompiledAuthoredBreakpoints;
export function compareAuthoredBreakpointRegistries(before?:unknown,after?:unknown):{added:string[];removed:string[];changedBounds:{id:string;before:number|null;after:number|null}[];renamed:{id:string;before:string;after:string}[];compatibleForTransfer:boolean};
