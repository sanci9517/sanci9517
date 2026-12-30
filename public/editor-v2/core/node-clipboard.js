import {authoredViewportAtWidth} from './authored-breakpoint-viewport.js';
import {compareAuthoredBreakpointRegistries} from './authored-breakpoint-registry.js';
const FORMAT = 'sanci-editor-node-clipboard';
const validRevision=value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647;
const reserved=value=>Object.keys(value??{}).some(key=>key.startsWith('bp_'));
const hasCustom=node=>reserved(node?.responsive)||reserved(node?.visibility)||reserved(node?.metadata?.motionKeyframes)||Object.values(node?.states??{}).some(reserved)||node?.metadata?.inspectorStyleContract?.fields?.some?.(value=>typeof value==='string'&&value.startsWith('bp_'));
const customPage=page=>Object.hasOwn(page?.settings??{},'authoredBreakpoints')||reserved(page?.metadata?.motionChains)||Object.values(page?.nodes??{}).some(hasCustom);
const validContext=(context,pageId,siteId)=>Boolean(authoredViewportAtWidth(context,0)&&context.pageId===pageId&&context.siteId===siteId);


function selectedAncestor(page, node, selected) {
  let parentId = node?.parentId;
  while (parentId) {
    if (selected.has(parentId)) return true;
    parentId = page.nodes[parentId]?.parentId ?? null;
  }
  return false;
}

function hasLockedAncestor(page, node) {
  let current = node;
  while (current) {
    if (current.locked) return true;
    current = current.parentId ? page.nodes[current.parentId] : null;
  }
  return false;
}

/** Snapshot selected top-level subtrees for the editor's site-scoped clipboard. */
export function createNodeClipboard(page, nodeIds, { siteId = null,authoredContext } = {}) {
  if (!page?.id || !page?.rootId || !page?.nodes || !Array.isArray(nodeIds)) {
    throw new Error('Érvénytelen oldal vagy kijelölés a másoláshoz.');
  }
  if(authoredContext===undefined?customPage(page):!validContext(authoredContext,page.id,siteId)||authoredContext.pageRevision!==page.revision||!compareAuthoredBreakpointRegistries(page.settings?.authoredBreakpoints,authoredContext.registry.registry).compatibleForTransfer)throw Error('A töréspont és a webhely pontos másolási kötése szükséges.');
  if (nodeIds.some((id) => typeof id !== 'string' || !Object.hasOwn(page.nodes,id))) {
    throw new Error('A kijelölés érvénytelen vagy hiányzó elemet tartalmaz.');
  }
  const selected = new Set(nodeIds);
  if (!selected.size || selected.has(page.rootId)) throw new Error('Jelölj ki legalább egy másolható elemet.');
  if ([...selected].some((id) => hasLockedAncestor(page, page.nodes[id]))) {
    throw new Error('A zárolt vagy zárolt őselem alatti elemek nem másolhatók.');
  }

  const roots = [...selected]
    .filter((id) => !selectedAncestor(page, page.nodes[id], selected));
  if (!roots.length) throw new Error('A kijelölt elemek nem másolhatók.');

  // Follow canvas/layer order, rather than modifier-key selection order.
  const rootSet = new Set(roots);
  const orderedRoots = [];
  const visitOrder = (id) => {
    if (rootSet.has(id)) orderedRoots.push(id);
    for (const childId of page.nodes[id]?.children ?? []) visitOrder(childId);
  };
  visitOrder(page.rootId);

  const nodes = {};
  const visitSubtree = (id) => {
    if (nodes[id]) return;
    const node = page.nodes[id];
    if (!node || hasLockedAncestor(page, node)) throw new Error('A kijelölés zárolt vagy hiányzó elemet tartalmaz.');
    nodes[id] = structuredClone(node);
    for (const childId of node.children ?? []) visitSubtree(childId);
  };
  for (const id of orderedRoots) visitSubtree(id);

  const scope = typeof siteId === 'string' && siteId.trim() ? siteId : null;
  return structuredClone({ format: FORMAT, version: authoredContext===undefined?1:2, siteId: scope, pageId: page.id, ...(authoredContext===undefined?{}:{pageRevision:page.revision,documentRevision:authoredContext.documentRevision,registry:authoredContext.registry.registry}), rootIds: orderedRoots, nodes });
}

export function isNodeClipboardForPage(clipboard, pageId, siteId = null,authoredContext) {
  if (clipboard?.format !== FORMAT || clipboard.version !== (authoredContext===undefined?1:2) || typeof clipboard.pageId !== 'string' ||
      !Array.isArray(clipboard.rootIds) || clipboard.rootIds.length === 0 ||
      !clipboard.nodes || typeof clipboard.nodes !== 'object' || Array.isArray(clipboard.nodes)) return false;
  const sourceSiteId = typeof clipboard.siteId === 'string' && clipboard.siteId.trim() ? clipboard.siteId : null;
  const targetSiteId = typeof siteId === 'string' && siteId.trim() ? siteId : null;
  // Neither a same-page ID nor two missing scopes establish tenant ownership.
  // Require the server-provided site on every paste path, including a colliding
  // page ID after an account/site switch.
  if(!(sourceSiteId&&targetSiteId&&sourceSiteId===targetSiteId))return false;
  if(authoredContext===undefined)return !Object.hasOwn(clipboard,'registry')&&!Object.values(clipboard.nodes).some(hasCustom);
  try{return Reflect.ownKeys(clipboard).length===9&&['format','version','siteId','pageId','pageRevision','documentRevision','registry','rootIds','nodes'].every(key=>Object.hasOwn(clipboard,key)&&Object.getOwnPropertyDescriptor(clipboard,key)?.enumerable===true&&Object.hasOwn(Object.getOwnPropertyDescriptor(clipboard,key),'value'))&&clipboard.registry!==undefined&&validContext(authoredContext,pageId,targetSiteId)&&validRevision(clipboard.pageRevision)&&validRevision(clipboard.documentRevision)&&compareAuthoredBreakpointRegistries(clipboard.registry,authoredContext.registry.registry).compatibleForTransfer&&Object.values(clipboard.nodes).every(node=>authoredContext.registry.isValidResponsiveMap(node?.responsive)&&authoredContext.registry.isValidVisibilityMap(node?.visibility));}catch{return false;}
}
