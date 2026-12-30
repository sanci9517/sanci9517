import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
/** Shared, DOM-independent responsive CSS value resolver used by server-side
 * published-document visibility checks. */
export function resolveNodeStyle(node:Record<string,unknown>,device?:string,registry?:CompiledAuthoredBreakpoints):Record<string,unknown>;
