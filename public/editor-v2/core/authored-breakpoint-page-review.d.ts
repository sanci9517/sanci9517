import type {AuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
export const MAX_BREAKPOINT_REVIEW_REFERENCES:8000;
export type BreakpointReviewBinding={pageId:string;siteId:string;expectedDocumentRevision:number;expectedPageRevision:number};
export type BreakpointReviewReference={scopeId:string;kind:'responsive'|'visibility'|'state'|'motion'|'chain'|'inspector-contract';nodeId:string;path:string};
export type BreakpointReview={siteId:string;pageId:string;documentRevision:number;pageRevision:number;registry:AuthoredBreakpointRegistry;references:BreakpointReviewReference[]};
export function inspectAuthoredBreakpointPage(document:unknown,binding:BreakpointReviewBinding):BreakpointReview;
export function planAuthoredBreakpointChange(document:unknown,binding:BreakpointReviewBinding&{nextRegistry:unknown}):BreakpointReview&{nextRegistry:AuthoredBreakpointRegistry;changes:ReturnType<typeof compareAuthoredBreakpointRegistries>;affectedReferences:BreakpointReviewReference[];requiresExplicitReferenceMigration:boolean;requiresGeometryPreview:boolean};
