import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
import type {BreakpointReviewBinding} from './authored-breakpoint-page-review.js';
export type AuthoredViewportBinding={readonly siteId:string;readonly pageId:string;readonly documentRevision:number;readonly pageRevision:number;readonly registry:CompiledAuthoredBreakpoints};
export function bindAuthoredViewport(document:unknown,binding:BreakpointReviewBinding):AuthoredViewportBinding;
export function authoredViewportAtWidth(context:unknown,width:unknown):{readonly width:number;readonly physicalDevice:'desktop'|'tablet'|'mobile';readonly authoredScope:string;readonly legacyAuthoredDefaults:string}|null;

export function bindProjectedAuthoredViewport(page:unknown,binding:{pageId:string;pageRevision:number}):AuthoredViewportBinding;
