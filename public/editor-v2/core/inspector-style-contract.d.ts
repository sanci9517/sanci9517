import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
export function validateInspectorStyleContract(node: unknown,registry?:CompiledAuthoredBreakpoints): boolean;
export function validateDesignControlStyles(node: unknown,registry?:CompiledAuthoredBreakpoints): boolean;
export function trackInspectorStylePatch(node:unknown,scope:string,patch:Record<string,unknown>,registry?:CompiledAuthoredBreakpoints):void;
