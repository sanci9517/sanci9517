import {isCompiledAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
import {validateInspectorStyleContract} from './inspector-style-contract.js?authored-breakpoints=v1';
import {validateAccessibility} from './accessibility.js?v=20261203-editor-functional-batch-v1';
/*
 * Sanci9517 Visual Editor v2 — canonical validation helpers.
 *
 * Validation is shared by the UI, persistence layer and future AI command layer.
 * A document must be structurally valid before it may be saved or published.
 */

import { getNode, validateDocument, normalizeRichText } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { validateElementContent as validateStructuredContent,isStructuredType } from './element-content.js?v=20261222-res013-font-registry-v2';
import { validateElementContent as validateAuthoredContent } from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {validateStateStyles} from './state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {validatePageMotionKeyframes} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_NODE_COUNT,MAX_PAGE_CHILD_REFERENCE_COUNT,hasExcessPageNodes,hasExcessPageChildReferences} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

export function findReachableNodeIds(page) {
  const reachable = new Set();
  if (typeof page?.rootId !== 'string' || !getNode(page, page.rootId)) return reachable;
  // Persisted Page Models are untrusted input. Keep the walk iterative so an
  // unusually deep but otherwise readable tree cannot exhaust the JS stack.
  const pending = [page.rootId];
  while (pending.length) {
    const nodeId = pending.pop();
    if (typeof nodeId !== 'string' || !nodeId || reachable.has(nodeId)) continue;
    const node = getNode(page, nodeId);
    if (!node) continue;
    reachable.add(nodeId);
    const children = Array.isArray(node.children) ? node.children : [];
    // Reverse-push to preserve the recursive walk's insertion order.
    for (let index = children.length - 1; index >= 0; index--) pending.push(children[index]);
  }
  return reachable;
}

// The Editor's layer tree and mutation helpers are intentionally recursive.
// Reject persisted trees before they reach those consumers while allowing
// comfortably more nesting than real page layouts need.
export function validateHierarchy(page) {
  const errors = [];
  if (!page) return ['page is required'];
  if (hasExcessPageNodes(page.nodes)) return [`maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`];
  if (hasExcessPageChildReferences(page.nodes)) return [`maximum page child reference count exceeded (${MAX_PAGE_CHILD_REFERENCE_COUNT})`];

  const visiting = new Set();
  const visited = new Set();

  let depthErrorReported = false;
  const stack = [{ nodeId: page.rootId, depth: 0, entered: false }];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    const { nodeId } = frame;

    if (!frame.entered) {
      if (typeof nodeId !== 'string' || !nodeId) {
        errors.push('invalid node id in hierarchy');
        stack.pop();
        continue;
      }
      if (visiting.has(nodeId)) {
        errors.push(`cycle detected at node: ${nodeId}`);
        stack.pop();
        continue;
      }
      if (visited.has(nodeId)) {
        stack.pop();
        continue;
      }

      const node = getNode(page, nodeId);
      if (!node) {
        errors.push(`missing node: ${nodeId}`);
        stack.pop();
        continue;
      }

      frame.entered = true;
      frame.children = Array.isArray(node.children) ? node.children : [];
      frame.childIndex = 0;
      frame.siblingIds = new Set();
      visiting.add(nodeId);
      if (frame.depth > MAX_PAGE_HIERARCHY_DEPTH && !depthErrorReported) {
        errors.push(`maximum hierarchy depth exceeded (${MAX_PAGE_HIERARCHY_DEPTH})`);
        depthErrorReported = true;
      }
      if (!Array.isArray(node.children)) errors.push(`invalid children collection at node: ${nodeId}`);
      continue;
    }

    if (frame.childIndex >= frame.children.length) {
      visiting.delete(nodeId);
      visited.add(nodeId);
      stack.pop();
      continue;
    }

    const childId = frame.children[frame.childIndex++];
    if (typeof childId !== 'string' || !childId) {
      errors.push(`invalid child id at node: ${nodeId}`);
      continue;
    }
    if (frame.siblingIds.has(childId)) {
      errors.push(`duplicate child id at node: ${nodeId}`);
      continue;
    }
    frame.siblingIds.add(childId);
    const child = getNode(page, childId);
    if (!child) {
      errors.push(`missing child ${childId} referenced by ${nodeId}`);
      continue;
    }
    if (child.parentId !== nodeId) {
      const declaredParent = typeof child.parentId === 'string' ? child.parentId : '[invalid parent id]';
      errors.push(`parent mismatch: ${childId} declares ${declaredParent}, expected ${nodeId}`);
    }
    stack.push({ nodeId: childId, depth: frame.depth + 1, entered: false });
  }

  for (const [nodeId, node] of Object.entries(page.nodes ?? {})) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      errors.push(`invalid node record: ${nodeId}`);
      continue;
    }
    if (!visited.has(nodeId)) {
      errors.push(`orphan node: ${nodeId}`);
    }
    if (nodeId === page.rootId && node.parentId !== null) {
      errors.push('root parentId must be null');
    }
    if (nodeId !== page.rootId && !node.parentId) {
      errors.push(`non-root node has no parent: ${nodeId}`);
    }
  }

  return errors;
}

export function validateRichTextNode(node) {
  if (node?.type !== 'richtext') return [];
  try { normalizeRichText(node.props?.richText); return []; }
  catch (error) { return [`invalid richtext node ${node.id}: ${error instanceof Error ? error.message : String(error)}`]; }
}

export function validateEditorDocument(document,{allowInvalidPageInteractions=false}={}) {
  const pageErrors = validateDocument(document);
  // Persisted page actions can become unsupported after a schema/registry
  // upgrade. The Editor may opt into loading them for recovery, but all
  // commands, persistence and publication use the strict default.
  const errors = allowInvalidPageInteractions
    ? pageErrors.filter(error => !/: invalid page interaction: /.test(error))
    : pageErrors;
  for (const [pageKey, page] of Object.entries(document?.pages ?? {})) {
    const pageId=typeof page?.id==='string'&&page.id?page.id:pageKey;
    if (hasExcessPageNodes(page?.nodes)) {
      errors.push(`page ${pageId}: maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`);
      continue;
    }
    errors.push(...validateHierarchy(page).map((error) => `page ${pageId}: ${error}`));
    if(!page||typeof page!=='object'||Array.isArray(page))continue;
    for (const node of Object.values(page.nodes ?? {})) errors.push(...validateRichTextNode(node).map((error) => `page ${pageId}: ${error}`));
  }
  return [...new Set(errors)];
}

export function assertValidEditorDocument(document,{allowInvalidAuthoredContent=false,allowInvalidPageInteractions=false,registry}={}) {
  if(registry!==undefined&&(!isCompiledAuthoredBreakpointRegistry(registry)||Object.keys(document?.pages??{}).length!==1))throw Error('Érvénytelen szerkesztett töréspont-regiszter.');
  for(const page of Object.values(document?.pages||{})){
    if(!page||typeof page!=='object'||Array.isArray(page))continue;
    if(hasExcessPageNodes(page.nodes))throw new Error(`Invalid editor document: maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`);
    const authored=Object.hasOwn(page.settings??{},'authoredBreakpoints');
    if(registry!==undefined){if(!authored||page.settings.authoredBreakpoints===undefined||!compareAuthoredBreakpointRegistries(page.settings.authoredBreakpoints,registry.registry).compatibleForTransfer)throw Error('Érvénytelen szerkesztett töréspont-regiszter.');}
    else if(authored)throw Error('A szerkesztett töréspontok még nem engedélyezettek.');
    validateAccessibility(page);
    validatePageMotionKeyframes(page,registry);
    for(const node of Object.values(page.nodes||{})){
      // Let validateEditorDocument report malformed persisted records through
      // the normal validation path instead of throwing while inspecting them.
      if(!node||typeof node!=='object'||Array.isArray(node))continue;
      if(node.metadata?.structuredContentVersion===1&&isStructuredType(node.type))validateStructuredContent(node.type,node.props?.contentModel);
      if(!allowInvalidAuthoredContent)validateAuthoredContent(node);
      validateStateStyles(node,registry);
      if(registry!==undefined&&(!registry.isValidResponsiveMap(node.responsive)||!registry.isValidVisibilityMap(node.visibility)||!validateInspectorStyleContract(node,registry)))throw Error('Érvénytelen szerkesztett töréspont-érték.');
      if(node.component?.kind==='pinned-instance'&&(node.component.version===3?(registry===undefined||!compareAuthoredBreakpointRegistries(node.component.registry,registry.registry).compatibleForTransfer):(registry!==undefined&&!compareAuthoredBreakpointRegistries(undefined,registry.registry).compatibleForTransfer)))throw Error('A kapcsolt komponens töréspontjai eltérnek.');
      if(registry===undefined&&(Object.keys(node.responsive??{}).some(scope=>scope.startsWith('bp_'))||Object.keys(node.visibility??{}).some(scope=>scope.startsWith('bp_'))))throw Error('A szerkesztett töréspontok még nem engedélyezettek.');
    }
  }
  const errors = validateEditorDocument(document,{allowInvalidPageInteractions});
  if (errors.length) {
    throw new Error(`Invalid editor document: ${errors.join('; ')}`);
  }
  return document;
}
