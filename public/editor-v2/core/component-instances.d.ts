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
  version: 1 | 2;
  kind: 'pinned-instance';
  libraryId: string;
  revision: number;
  siteId: string;
  baseline: string;
  sourceMap?: Record<string,string>;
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
export function validateLibrarySnapshot(snapshot: unknown,siteId: string): LibrarySnapshot;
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
export function createSavedTemplateTransfer(source: Omit<SavedTemplateTransfer,'format'|'version'|'schemaVersion'|'transferScope'> & {schemaVersion:number},siteId:string,transferScope?:'site'|'portable'):SavedTemplateTransfer;
export function validateSavedTemplateTransfer(manifest:unknown,siteId:string):SavedTemplateTransfer;

export const COMPONENT_CHECKPOINT_MAX_BYTES: number;
export interface ComponentCheckpoint {format:'sanci-editor-component-checkpoint';version:1;siteId:string;componentId:string;sourceRevision:number;snapshot:LibrarySnapshot}
export interface ComponentCheckpointComparison {currentRevision:number;sourceRevision:number;nameChanged:boolean;structureChanged:boolean;contentChanged:boolean;styleChanged:boolean;currentNodeCount:number;latestNodeCount:number;currentTypes:Record<string,number>;latestTypes:Record<string,number>}
export function validateComponentCheckpoint(checkpoint:unknown,siteId:string):ComponentCheckpoint;
export function createComponentCheckpoint(entry:LibraryEntry,siteId:string):ComponentCheckpoint;
export function compareComponentCheckpoint(current:LibraryEntry,checkpoint:unknown,siteId:string):ComponentCheckpointComparison;
export const COMPONENT_HISTORY_VERSION_LIMIT:number;
export interface ComponentHistoryItem {revision:number;name:string;updatedAt:string;archivedAt:string|null;captureKind:'baseline'|'create'|'change'|'archive'|'restore';recordedAt:string}
export interface ComponentHistoryList {id:string;siteId:string;currentRevision:number;items:ComponentHistoryItem[];historyStart:number|null;remainingVersions:number}
export function validateComponentHistoryList(value:unknown,context:{siteId:string;componentId:string;currentRevision:number}):ComponentHistoryList;
