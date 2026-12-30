import type {BreakpointReviewBinding} from './authored-breakpoint-page-review.js';
import {compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
export function previewAuthoredBreakpointMigration<T>(document:T,binding:BreakpointReviewBinding,nextRegistry:unknown,remap?:unknown):{document:T;changes:ReturnType<typeof compareAuthoredBreakpointRegistries>;movedReferences:number;requiresGeometryPreview:boolean};
