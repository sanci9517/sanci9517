import {hasAuthoredState,bindAuthoredState} from './authored-breakpoint-state-capability.js';
import {compileAuthoredBreakpointRegistry,isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
/* Sanci9517 Visual Editor v2 — isolated editor state. */

import { cloneDocument, createDocument, getPage, getNode } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { assertValidEditorDocument } from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';

export const HISTORY_LIMIT = 100;
export const canAuthorBreakpoints=state=>hasAuthoredState(state)&&state?.persistence?.authoredFrozen!==true;
export function authoredRegistryForState(state,document=state?.document){
 const page=getPage(document);if(!page||!Object.hasOwn(page.settings??{},'authoredBreakpoints'))return undefined;
 if(!hasAuthoredState(state)||page.settings.authoredBreakpoints===undefined)throw Error('A szerkesztett töréspont parancs nincs engedélyezve.');
 return compileAuthoredBreakpointRegistry(page.settings.authoredBreakpoints);
}


export function createEditorState(document = createDocument(),{allowInvalidAuthoredContent=false,allowInvalidPageInteractions=false,registry,enableAuthoredBreakpoints=false}={}) {
  // Persisted documents may predate the current authored-content rules. Let
  // the Editor load those drafts so the author can repair the affected field;
  // normal commands and publication continue to use strict validation.
  assertValidEditorDocument(document,{allowInvalidAuthoredContent,allowInvalidPageInteractions,registry});

  const state={
    document: cloneDocument(document),
    selection: { ids: [], primaryId: null },
    viewport: { device: 'desktop', zoom: 1 },
    history: {
      past: [],
      future: [],
      limit: HISTORY_LIMIT,
      transaction: null,
      // Local history identities are independent of the server CAS revision.
      position: 0,
      nextPosition: 1,
      savedPosition: 0,
      savedRevision: document.revision ?? 0,
      coalesceEpoch: 0
    },
    persistence: {
      dirty: false,
      saving: false,
      lastSavedRevision: document.revision ?? 0,
      error: null,
      conflict: null,
      recovery: null,
      operation: null,
      expectedParentPageId: null
    },
    recovery: { available: false, key: null },
    ui: { panel: 'inspector', commandPalette: false },
    runtime: { activeCommand: null, lastError: null }
  };
  if(registry!==undefined&&isCompiledAuthoredBreakpointRegistry(registry)||enableAuthoredBreakpoints===true&&typeof document.siteId==='string'&&document.siteId.trim())bindAuthoredState(state);return state;
}

export function cloneState(state) {
  const copy=structuredClone(state);if(hasAuthoredState(state))bindAuthoredState(copy);return copy;
}

export function activePage(state) {
  return getPage(state.document, state.document.activePageId);
}

export function selectedNodes(state) {
  const page = activePage(state);
  if (!page) return [];
  return state.selection.ids.map((id) => getNode(page,id)).filter(Boolean);
}

export function setSelection(state, ids, primaryId = null) {
  const page = activePage(state);
  const valid = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => Boolean(getNode(page,id)));
  state.selection = {
    ids: valid,
    primaryId: valid.includes(primaryId) ? primaryId : (valid.at(-1) ?? null)
  };
}

export function clearSelection(state) {
  state.selection = { ids: [], primaryId: null };
}

// Only an acknowledged Save/Publish updates this baseline. A server revision
// alone is not a local history position (Undo restores older model revisions).
export function refreshHistoryDirty(state) {
  state.persistence.dirty = state.history.position !== state.history.savedPosition ||
    state.history.savedRevision !== state.persistence.lastSavedRevision;
}

export function markSaved(state, revision = state.document.revision ?? 0, {historyPosition=state.history.position}={}) {
  if(state.history.transaction)throw new Error('Cannot save an active history transaction');
  if(!Number.isSafeInteger(revision)||revision<0)throw new Error('Invalid saved revision');
  if(!Number.isSafeInteger(historyPosition)||historyPosition<0||historyPosition>=state.history.nextPosition)throw new Error('Invalid saved history position');
  state.history.savedPosition = historyPosition;
  state.history.savedRevision = revision;
  state.history.coalesceEpoch++;
  state.persistence.saving = false;
  state.persistence.error = null;
  state.persistence.lastSavedRevision = revision;
  refreshHistoryDirty(state);
}
