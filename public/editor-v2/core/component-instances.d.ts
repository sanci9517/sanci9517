import type {CompiledAuthoredBreakpoints,AuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
export const LIBRARY_SNAPSHOT_MAX_BYTES: number;
export interface LibrarySnapshot {
  format: 'sanci-editor-detached-block';
  version: 1;
  name: string;
  clipboard: {
    format: 'sanci-editor-node-clipboard';
    version: 1;
    siteId: string;
    pageId: string;
    rootIds: string[];
    nodes: Record<string, any>;
  };
}
export const PORTABLE_COMPONENT_TRANSFER_MAX_BYTES: number;
export interface PortableComponentTransfer {format:'sanci-editor-portable-component';version:1;transferScope:'portable';snapshot:LibrarySnapshot}
export function createPortableComponentTransfer(snapshot:unknown,siteId:string):PortableComponentTransfer;
export function validatePortableComponentTransfer(input:unknown):PortableComponentTransfer;
export function materializePortableComponentTransfer(input:unknown,siteId:string):LibrarySnapshot;
export interface LinkedComponentReference {
  version: 1 | 2 | 3;
  kind: 'pinned-instance';
  libraryId: string;
  revision: number;
  siteId: string;
  baseline: string;
  sourceMap?: Record<string,string>;
  registry?: AuthoredBreakpointRegistry;
}
export interface LibraryEntry {
  id: string;
  name?: string;
  revision: number;
  archivedAt?: string | null;
  snapshot: LibrarySnapshot;
}
export interface LibraryInstanceState {
  linked: boolean;
  libraryId: string | null;
  revision: number | null;
  baseline: string | null;
  locallyModified: boolean;
  canRefresh: boolean;
  canMerge: boolean;
  reason: string;
}
export type AuthoredLibrarySnapshot=Omit<LibrarySnapshot,'version'|'clipboard'>&{version:2;clipboard:Omit<LibrarySnapshot['clipboard'],'version'>&{version:2;documentRevision:number;pageRevision:number;registry:AuthoredBreakpointRegistry}};
export function validateLibrarySnapshot(snapshot: unknown,siteId: string,targetRegistry:CompiledAuthoredBreakpoints): AuthoredLibrarySnapshot;
export function validateLibrarySnapshot(snapshot: unknown,siteId: string): LibrarySnapshot;
export function validateStoredLibrarySnapshot(snapshot:unknown,siteId:string,allowAuthored:boolean):LibrarySnapshot|AuthoredLibrarySnapshot;
export function validateLibraryEntry(entry: unknown,siteId: string,registry:CompiledAuthoredBreakpoints): Omit<LibraryEntry,'snapshot'>&{snapshot:AuthoredLibrarySnapshot};
export function validateLibraryEntry(entry: unknown,siteId: string): LibraryEntry;
export function isLinkedComponentInstance(node: unknown): boolean;
export function libraryInstanceFingerprint(page: unknown,rootId: string): string;
export function makeLinkedComponentReference(page: unknown,rootId: string,entry: LibraryEntry,siteId: string): LinkedComponentReference;
export function getLibraryInstanceState(document: unknown,nodeId: string): LibraryInstanceState;
export interface LibraryInstanceSnapshotComparison extends LibraryInstanceState {
  latestRevision: number;
  currentNodeCount: number;
  latestNodeCount: number;
  structureChanged: boolean;
  contentChanged: boolean;
  styleChanged: boolean;
  currentTypes: Record<string,number>;
  latestTypes: Record<string,number>;
}
export interface LibraryInstanceComparison extends LibraryInstanceSnapshotComparison {
  mergeSummary?:{preserved:number;masterApplied:number;agreed:number};
  structuralSummary?:LibraryInstanceStructuralSummary;
  conflictCount?:number;
  conflicts?:string[];
  conflictOptions?:LibraryInstanceConflictOption[];
  resolutionSummary?:{local:number;master:number};
  updateAvailable: boolean;
  expectation: LibraryAlternativeSwitchExpectation | null;
}
export interface LibraryInstanceStructuralSummary {added:number;removed:number;reparented:number;reorderedParents:number}
export interface LibraryInstanceConflictOption {id:string;label:string;base:string;local:string;master:string}
export interface LibraryInstanceConflictResolution {id:string;choice:'local'|'master'}
export const COMPONENT_FIELD_CONFLICT_LIMIT:number;
export interface LibraryAlternativeSwitchExpectation {
  siteId: string;
  pageId: string;
  pageRevision: number;
  documentRevision: number;
  nodeId: string;
  libraryId: string;
  revision: number;
  baseline: string;
  parentId: string;
  index: number;
  lineage: string[];
  sourceTree: string;
  targetLibraryId: string;
  targetRevision: number;
  targetSnapshot: string;
  baseRevision?: number;
  baseSnapshot?: string;
  mergedSourceMap?: Record<string,string>;
  conflictResolutions?: LibraryInstanceConflictResolution[];
}
export interface LibraryInstanceAlternativeComparison extends LibraryInstanceSnapshotComparison {
  targetLibraryId: string;
  canSwitch: boolean;
  expectation: LibraryAlternativeSwitchExpectation | null;
}
export function compareLibraryInstanceAlternative(document: unknown,nodeId: string,entry: unknown): LibraryInstanceAlternativeComparison;
export function compareLibraryInstance(document: unknown,nodeId: string,entry: unknown,baseEntry?:unknown,resolutions?:LibraryInstanceConflictResolution[]): LibraryInstanceComparison;
export function planLibraryInstanceMerge(document:unknown,nodeId:string,entry:unknown,baseEntry:unknown,resolutions?:LibraryInstanceConflictResolution[]):{nodes?:Record<string,any>;removedNodeIds?:string[];reference?:LinkedComponentReference;summary:{preserved:number;masterApplied:number;agreed:number};structuralSummary:LibraryInstanceStructuralSummary;conflictCount:number;conflicts:string[];conflictOptions?:LibraryInstanceConflictOption[];resolutionChoices?:LibraryInstanceConflictResolution[];resolutionSummary?:{local:number;master:number}};
export function assertLibraryInstanceReplacementExpectation(comparison:LibraryInstanceComparison|LibraryInstanceAlternativeComparison,expected:unknown):void;
export const COMPONENT_BATCH_REFRESH_LIMIT:number;
export interface LibraryBatchRefreshSource {nodeId:string;libraryId:string;revision:number;baseline:string;parentId:string;index:number;lineage:string[];sourceTree:string}
export interface LibraryBatchRefreshExpectation {siteId:string;pageId:string;pageRevision:number;documentRevision:number;targetLibraryId:string;targetRevision:number;targetSnapshot:string;sources:LibraryBatchRefreshSource[]}
export interface LibraryBatchRefreshItem {nodeId:string;name:string;revision:number|null;latestRevision:number;canRefresh:boolean;reason:string;structureChanged?:boolean;contentChanged?:boolean;styleChanged?:boolean;currentNodeCount?:number;latestNodeCount?:number}
export interface LibraryBatchRefreshComparison {canRefresh:boolean;reason:string;items:LibraryBatchRefreshItem[];expectation:LibraryBatchRefreshExpectation|null;projectedNodeCount:number}
export function compareLibraryInstanceBatch(document:unknown,nodeIds:string[],entry:unknown):LibraryBatchRefreshComparison;
export function assertLibraryInstanceBatchExpectation(document:unknown,nodeIds:string[],entry:unknown,expected:unknown):LibraryBatchRefreshComparison;


export const SAVED_TEMPLATE_TRANSFER_MAX_BYTES: number;
export interface SavedTemplateTransfer {format:'sanci-editor-page-template';version:1;transferScope?:'portable';siteId:string;schemaVersion:1;name:string;description:string;category:string;document:any}
export type AuthoredSavedTemplateTransfer=Omit<SavedTemplateTransfer,'version'|'transferScope'>&{version:2};
export function createSavedTemplateTransfer(source: Omit<SavedTemplateTransfer,'format'|'version'|'schemaVersion'|'transferScope'> & {schemaVersion:number},siteId:string,transferScope:'site',targetRegistry:CompiledAuthoredBreakpoints):AuthoredSavedTemplateTransfer;
export function validateSavedTemplateTransfer(manifest:unknown,siteId:string,targetRegistry:CompiledAuthoredBreakpoints):AuthoredSavedTemplateTransfer;
export function createSavedTemplateTransfer(source: Omit<SavedTemplateTransfer,'format'|'version'|'schemaVersion'|'transferScope'> & {schemaVersion:number},siteId:string,transferScope?:'site'|'portable'):SavedTemplateTransfer;
export function validateSavedTemplateTransfer(manifest:unknown,siteId:string):SavedTemplateTransfer;


export const COMPONENT_CHECKPOINT_MAX_BYTES: number;
export interface ComponentCheckpoint {format:'sanci-editor-component-checkpoint';version:1|2;siteId:string;componentId:string;sourceRevision:number;snapshot:LibrarySnapshot|AuthoredLibrarySnapshot}
export interface ComponentCheckpointComparison {currentRevision:number;sourceRevision:number;nameChanged:boolean;structureChanged:boolean;contentChanged:boolean;styleChanged:boolean;currentNodeCount:number;latestNodeCount:number;currentTypes:Record<string,number>;latestTypes:Record<string,number>}
export function validateComponentCheckpoint(checkpoint:unknown,siteId:string,allowAuthored?:boolean):ComponentCheckpoint;
export function createComponentCheckpoint(entry:Omit<LibraryEntry,'snapshot'>&{snapshot:LibrarySnapshot|AuthoredLibrarySnapshot},siteId:string,allowAuthored?:boolean):ComponentCheckpoint;
export function compareComponentCheckpoint(current:Omit<LibraryEntry,'snapshot'>&{snapshot:LibrarySnapshot|AuthoredLibrarySnapshot},checkpoint:unknown,siteId:string,allowAuthored?:boolean):ComponentCheckpointComparison;
export const COMPONENT_HISTORY_VERSION_LIMIT:number;
export interface ComponentHistoryItem {revision:number;name:string;updatedAt:string;archivedAt:string|null;captureKind:'baseline'|'create'|'change'|'archive'|'restore';recordedAt:string}
export interface ComponentHistoryList {id:string;siteId:string;currentRevision:number;items:ComponentHistoryItem[];historyStart:number|null;remainingVersions:number}
export function validateComponentHistoryList(value:unknown,context:{siteId:string;componentId:string;currentRevision:number}):ComponentHistoryList;
export interface LibraryFamilyTextOverride {slotId:string;name:string;sourceNodeId:string;targetNodeId:string;targetNodeType:string;value:string;mirrorContent:boolean;field?:'href'|'desktop-color'|'tablet-color'|'mobile-color'|'desktop-font-size'|'tablet-font-size'|'mobile-font-size'|'desktop-background-color'|'tablet-background-color'|'mobile-background-color'|'desktop-border-radius'|'tablet-border-radius'|'mobile-border-radius'|'desktop-font-weight'|'tablet-font-weight'|'mobile-font-weight'|'desktop-border-color'|'tablet-border-color'|'mobile-border-color'|'desktop-border-width'|'tablet-border-width'|'mobile-border-width'|'desktop-border-style'|'tablet-border-style'|'mobile-border-style';kind?:'link-url'|'desktop-text-color'|'tablet-text-color'|'mobile-text-color'|'desktop-font-size'|'tablet-font-size'|'mobile-font-size'|'desktop-background-color'|'tablet-background-color'|'mobile-background-color'|'desktop-border-radius'|'tablet-border-radius'|'mobile-border-radius'|'desktop-font-weight'|'tablet-font-weight'|'mobile-font-weight'|'desktop-border-color'|'tablet-border-color'|'mobile-border-color'|'desktop-border-width'|'tablet-border-width'|'mobile-border-width'|'desktop-border-style'|'tablet-border-style'|'mobile-border-style'}
export function planLibraryFamilyTextOverrideSwitch(document:unknown,nodeId:string,entry:unknown,baseEntry:unknown,pairs:unknown):{overrides:LibraryFamilyTextOverride[];expectation:LibraryAlternativeSwitchExpectation;target:LibraryEntry};
export function compareLibraryFamilyTextOverrideSwitch(document:unknown,nodeId:string,entry:unknown,baseEntry:unknown,pairs:unknown):LibraryInstanceSnapshotComparison&{targetLibraryId:string;canSwitch:boolean;preservedTextSlots:LibraryFamilyTextOverride[];expectation:LibraryAlternativeSwitchExpectation};
