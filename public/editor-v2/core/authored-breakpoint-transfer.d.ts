import type {BreakpointReviewBinding} from './authored-breakpoint-page-review.js';
import {compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
export type AuthoredBreakpointTransferReview={siteId:string;source:{pageId:string;documentRevision:number;pageRevision:number};target:{pageId:string;documentRevision:number;pageRevision:number};changes:ReturnType<typeof compareAuthoredBreakpointRegistries>;compatibleRegistry:boolean;representableByLegacyGeometry:boolean;requiresExplicitMapping:boolean};
export function reviewAuthoredBreakpointTransfer(sourceDocument:unknown,sourceBinding:BreakpointReviewBinding,targetDocument:unknown,targetBinding:BreakpointReviewBinding):AuthoredBreakpointTransferReview;
