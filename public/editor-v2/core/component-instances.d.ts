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
export interface LinkedComponentReference {
  version: 1;
  kind: 'pinned-instance';
  libraryId: string;
  revision: number;
  siteId: string;
  baseline: string;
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
  locallyModified: boolean;
  canRefresh: boolean;
  reason: string;
}
export function validateLibrarySnapshot(snapshot: unknown,siteId: string): LibrarySnapshot;
export function validateLibraryEntry(entry: unknown,siteId: string): LibraryEntry;
export function isLinkedComponentInstance(node: unknown): boolean;
export function libraryInstanceFingerprint(page: unknown,rootId: string): string;
export function makeLinkedComponentReference(page: unknown,rootId: string,entry: LibraryEntry,siteId: string): LinkedComponentReference;
export function getLibraryInstanceState(document: unknown,nodeId: string): LibraryInstanceState;
export interface LibraryInstanceComparison extends LibraryInstanceState {
  latestRevision: number;
  updateAvailable: boolean;
  currentNodeCount: number;
  latestNodeCount: number;
  structureChanged: boolean;
  contentChanged: boolean;
  styleChanged: boolean;
  currentTypes: Record<string,number>;
  latestTypes: Record<string,number>;
}
export function compareLibraryInstance(document: unknown,nodeId: string,entry: unknown): LibraryInstanceComparison;
