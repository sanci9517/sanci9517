import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
export function validateElementContent(node: any): void;
export function isAuthoredContent(node: any): boolean;
export function validatePageForPublication(page:any,options?:{allowHistoricalServiceFormChildren?:boolean;registry?:CompiledAuthoredBreakpoints}):void;
export function normalizeElementContent(node: any, patch: Record<string, unknown>): Record<string, unknown>;
export function safeMediaUrl(value: unknown): string;
export const CONTENT_TYPES: readonly string[];
export const IMAGE_MIMES: readonly string[];

export function imageFocalPosition(item?: {focalPoint?: unknown; focalX?: unknown; focalY?: unknown}): {focalX:number; focalY:number};
export function getPublicationContentIssue(node: any): string | null;
export function getPublicationContentGuidance(node:any): Readonly<{fieldKey:string;message:string}> | null;

export function providerPosterAssetId(type:unknown,props:unknown):string;
