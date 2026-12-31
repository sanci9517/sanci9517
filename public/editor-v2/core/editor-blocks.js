import {bindAuthoredViewport} from './authored-breakpoint-viewport.js';
import {validateLibrarySnapshot} from './component-instances.js?authored-breakpoints=v2';
/*
 * Reusable blocks are detached snapshots of ordinary Page Model nodes. No DOM
 * import, code execution or implicit master linkage. Persistent snapshots use
 * the separate component-instances admission contract.
 */
import { SCHEMA_VERSION, canContain, createDocument, createNode, createPage, getNode, getPage } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { assertValidEditorDocument } from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { CONTENT_TYPES, normalizeElementContent } from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import { normalizeScheduleConfig } from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import { createNodeClipboard, isNodeClipboardForPage } from './node-clipboard.js?v=20261217-clipboard-tenant-fence-v1&authored-breakpoints=v1';
import { hasPublicNodeCapability } from './capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v3';
import { EDITOR_BLOCK_CATALOG as BLOCKS, EDITOR_BLOCK_CATEGORIES, DETACHED_BLOCK_VERSION, getEditorBlockTemplate } from './design-system/block-catalog.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';

const FORMAT = 'sanci-editor-detached-block';
const MAX_CUSTOM_BLOCK_NODES = 200;
const MAX_CUSTOM_BLOCK_CHARS = 600_000;
const MAX_CUSTOM_BLOCK_DEPTH = 64;
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const BLOCK_NODE_TYPES = new Set(['component','section','container','grid','footer','text','heading','button','link','schedule','list','accordion','tabs','table']);

export function listEditorBlockCategories() {
  return EDITOR_BLOCK_CATEGORIES.map(({id,label})=>({id,label}));
}

export function listEditorBlocks() {
  return BLOCKS.map(({id,version,schemaVersion,label,description,preview,category,categoryLabel}) => ({
    id,version,schemaVersion,label,description,category,categoryLabel,preview:[...preview]
  }));
}

function assertSubtree(block,registry) {
  // Validate exactly the same document structure that a command will insert.
  // A temporary canonical root also detects missing references, cycles and
  // invalid page interactions before the caller can attach any nodes.
  const page = createPage({name:'Blokk ellenőrzés',slug:'blokk-ellenorzes'});
  const root = block.nodes[block.rootId];
  const parent = page.nodes[page.rootId];
  parent.children.push(root.id);
  root.parentId = parent.id;
  Object.assign(page.nodes, block.nodes);
  if(registry)page.settings.authoredBreakpoints=structuredClone(registry.registry);
  try { assertValidEditorDocument(createDocument(page,{modern:true}),{registry}); }
  finally { root.parentId = null; }
  return block;
}

/** Instantiate an inert versioned template into newly allocated ordinary nodes.
 * Returned root.parentId is null; insertion must run through the command engine.
 */
export function instantiateEditorBlock(templateId) {
  const template = getEditorBlockTemplate(templateId);
  if (!template || template.version !== DETACHED_BLOCK_VERSION || template.schemaVersion !== SCHEMA_VERSION) {
    throw new Error('Ismeretlen vagy nem kompatibilis blokksablon.');
  }
  const byKey = new Map(), nodes = {};
  const build = (spec,parent) => {
    if (!spec || typeof spec.key !== 'string' || byKey.has(spec.key) ||
      !BLOCK_NODE_TYPES.has(spec.type) || (parent && !canContain(parent,spec.type))) {
      throw new Error('Érvénytelen blokksablon-hierarchia.');
    }
    const node = createNode(spec.type,{
      name:spec.name,
      parentId:parent?.id ?? null,
      style:structuredClone(spec.style ?? {}),
      responsive:{desktop:{},tablet:{},mobile:{},...structuredClone(spec.responsive ?? {})},
      props:structuredClone(spec.props ?? {}),
      metadata:spec.type==='schedule'?{}:{contentVersion:1}
    });
    if (spec.type==='schedule') node.props.schedule=normalizeScheduleConfig(node.props.schedule);
    else if (CONTENT_TYPES.includes(spec.type)) node.props=normalizeElementContent(node,node.props);
    if (!parent) Object.assign(node.metadata,{
      detachedBlockVersion:DETACHED_BLOCK_VERSION,blockKind:'template',blockTemplateId:template.id
    });
    byKey.set(spec.key,{spec,node});
    nodes[node.id]=node;
    if (parent) parent.children.push(node.id);
    for (const child of spec.children ?? []) build(child,node);
    return node;
  };
  const root=build(template.root,null);
  for (const {spec,node} of byKey.values()) {
    if (!spec.interaction) continue;
    const {targetKey,...interaction}=spec.interaction;
    const target=byKey.get(targetKey)?.node;
    if (!target) throw new Error('A blokksablon műveletének célja hiányzik.');
    node.interactions=[{...interaction,targetId:target.id}];
  }
  return assertSubtree({rootId:root.id,nodes});
}

function requireScope(document,siteId) {
  const scope=typeof siteId==='string'&&siteId.trim()?siteId:null;
  if (!scope || scope !== document?.siteId) throw new Error('A saját blokkhoz az aktuális webhely-azonosító szükséges.');
  return scope;
}

function blockAuthoredContext(document){const page=getPage(document);return Object.hasOwn(page?.settings??{},'authoredBreakpoints')?bindAuthoredViewport(document,{siteId:document.siteId,pageId:page.id,expectedDocumentRevision:document.revision,expectedPageRevision:page.revision}):undefined;}
function validateSnapshot(snapshot, document, siteId) {
  const scope=requireScope(document,siteId),page=getPage(document),context=blockAuthoredContext(document);
  const c=snapshot?.clipboard;
  if (snapshot?.format!==FORMAT || snapshot.version!==(context?2:DETACHED_BLOCK_VERSION) ||
      !page || c?.siteId!==scope || !isNodeClipboardForPage(c,page.id,scope,context) ||
      c.rootIds.length!==1 || typeof snapshot.name!=='string' || !snapshot.name.trim() ||
      snapshot.name.length>160) {
    throw new Error('A saját blokk csak a létrehozó webhelyen használható.');
  }

  let nodeCount=0;
  for (const id in c.nodes) if (Object.hasOwn(c.nodes,id) && ++nodeCount>MAX_CUSTOM_BLOCK_NODES) {
    throw new Error('A saját blokk legfeljebb '+MAX_CUSTOM_BLOCK_NODES+' elemet tartalmazhat.');
  }
  const rootId=c.rootIds[0],source=c.nodes;
  const visit=(id,parent,depth,seen) => {
    const node=typeof id==='string'&&Object.hasOwn(source,id)?source[id]:null;
    if (!record(node) || node.id!==id || node.type==='root' || node.locked ||
        !Array.isArray(node.children) || node.children.length>MAX_CUSTOM_BLOCK_NODES ||
        !hasPublicNodeCapability(node) || node.component!=null ||
        seen.has(id) || depth>MAX_CUSTOM_BLOCK_DEPTH ||
        (parent && (node.parentId!==parent.id || !canContain(parent,node.type)))) {
      throw new Error('A saját blokk sérült, zárolt, túl mély vagy nem támogatott elemet tartalmaz.');
    }
    seen.add(id);
    for (const interaction of Array.isArray(node.interactions)?node.interactions:[]) {
      if (!Object.hasOwn(source,interaction?.targetId)) {
        throw new Error('A saját blokk oldalinterakcióinak céljai a kijelölt blokkon belül legyenek.');
      }
    }
    for (const childId of node.children) visit(childId,node,depth+1,seen);
  };
  const seen=new Set();
  visit(rootId,null,0,seen);
  if (seen.size!==nodeCount) throw new Error('A saját blokk árva elemet tartalmaz.');
  let chars;
  try { chars=JSON.stringify(snapshot).length; }
  catch { throw new Error('A saját blokk nem menthető adatformátumot tartalmaz.'); }
  if (chars>MAX_CUSTOM_BLOCK_CHARS) throw new Error('A saját blokk túl nagy.');
  if(context)validateLibrarySnapshot(snapshot,scope,context.registry);
  return c;
}

// Admission check before cloning so an oversized selection is not copied into
// a second large in-memory tree before the snapshot bounds are enforced.
function assertCaptureBounds(page, rootIds, wrapper=false) {
  const pending=rootIds.map(id=>({id,depth:wrapper?1:0}));
  let count=wrapper?1:0,chars=0;
  while(pending.length){
    const {id,depth}=pending.pop(),node=getNode(page,id);
    if(!node || depth>MAX_CUSTOM_BLOCK_DEPTH) throw new Error('A kijelölt blokk túl mély vagy sérült.');
    if(++count>MAX_CUSTOM_BLOCK_NODES) throw new Error('A saját blokk legfeljebb '+MAX_CUSTOM_BLOCK_NODES+' elemet tartalmazhat.');
    try { chars+=JSON.stringify(node).length; }
    catch { throw new Error('A kijelölt blokk nem menthető adatformátumot tartalmaz.'); }
    if(chars>MAX_CUSTOM_BLOCK_CHARS) throw new Error('A saját blokk túl nagy.');
    for(const childId of node.children) pending.push({id:childId,depth:depth+1});
  }
}

/** Capture independent selected subtrees, in canvas order, without changing
 * the source page. A synthetic neutral-flow container preserves the existing
 * single-root snapshot and server admission contract for multi-selection.
 */
export function captureEditorSelection(document,nodeIds,{siteId=document?.siteId,name}={}) {
  const scope=requireScope(document,siteId),page=getPage(document);
  if(!page||!Array.isArray(nodeIds)||!nodeIds.length||nodeIds.some(id=>typeof id!=='string'||id===page.rootId||!getNode(page,id)))throw new Error('Jelölj ki legalább egy újrahasználható elemet vagy szekciót.');
  const context=blockAuthoredContext(document);assertValidEditorDocument(document,{registry:context?.registry});
  const selected=new Set(nodeIds);
  const roots=[...selected].filter(id=>{
    for(let parent=getNode(page,id)?.parentId;parent;parent=getNode(page,parent)?.parentId)if(selected.has(parent))return false;
    return true;
  });
  assertCaptureBounds(page,roots,roots.length>1);
  const clipboard=createNodeClipboard(page,[...selected],{siteId:scope,authoredContext:context});
  const first=clipboard.nodes[clipboard.rootIds[0]];
  const fallback=clipboard.rootIds.length===1?(first.name?.trim()||first.type):clipboard.rootIds.length+' kijelölt elem';
  const label=typeof name==='string'&&name.trim()?name.trim():fallback.slice(0,160);
  if(label.length>160)throw new Error('A blokk neve legfeljebb 160 karakter lehet.');
  if(clipboard.rootIds.length>1){
    // Deterministic identity for repeat captures of the same selection; never
    // collide with a real source node. The wrapper is detached data only.
    const sorted=[...clipboard.rootIds].sort();
    const base='selection-'+sorted[0].slice(0,100);
    let id=base,index=0;while(Object.hasOwn(page.nodes,id))id=base+'-'+(++index);
    const wrapper=createNode('container',{id,name:'Kijelölt elemek',parentId:null,style:{display:'block',minWidth:'0'},metadata:{contentVersion:1,layoutVersion:1},children:[...clipboard.rootIds]});
    for(const rootId of clipboard.rootIds){
      const child=clipboard.nodes[rootId];
      if(!canContain(wrapper,child.type))throw new Error('A kijelölt elemek nem helyezhetők közös blokkba.');
      child.parentId=id;
    }
    clipboard.nodes[id]=wrapper;clipboard.rootIds=[id];
  }
  const snapshot={format:FORMAT,version:context?2:DETACHED_BLOCK_VERSION,name:label,clipboard};
  validateSnapshot(snapshot,document,scope);
  return snapshot;
}

/** Preserve the public single-root capture API and existing callers. */
export function captureEditorBlock(document,rootId,{siteId=document?.siteId}={}) {
  return captureEditorSelection(document,[rootId],{siteId});
}

/** Copy one captured block into fresh IDs. Internal declarative action targets
 * are remapped; the command later remaps canonical anchors against the target
 * page, attaches the wrapper and records one history operation.
 */
export function instantiateCustomEditorBlock(snapshot,document,{siteId=document?.siteId}={}) {
  const source=validateSnapshot(snapshot,document,siteId);
  const wrapper=createNode('custom',{
    name:snapshot.name.slice(0,146)+' – saját blokk',
    style:{display:'block',minWidth:'0'},
    metadata:{contentVersion:1,detachedBlockVersion:DETACHED_BLOCK_VERSION,blockKind:'selection'}
  });
  const idMap=new Map(Object.keys(source.nodes).map(id=>[id,createNode(source.nodes[id].type).id]));
  const nodes={[wrapper.id]:wrapper},oldRootId=source.rootIds[0];
  for (const [id,original] of Object.entries(source.nodes)) {
    const copy=structuredClone(original);
    copy.id=idMap.get(id);
    copy.parentId=id===oldRootId?wrapper.id:idMap.get(original.parentId);
    copy.children=original.children.map(childId=>idMap.get(childId));
    if (Array.isArray(copy.interactions)) copy.interactions=copy.interactions.map(interaction=>({
      ...interaction,targetId:idMap.get(interaction.targetId)
    }));
    // Legacy aliases describe the same public anchor; normalize only the copy,
    // allowing the command's canonical anchor remapper to handle both versions.
    if (!copy.accessibility?.id && typeof copy.accessibility?.anchorId==='string' &&
        /^[A-Za-z][\w-]{0,79}$/.test(copy.accessibility.anchorId)) {
      copy.accessibility={...copy.accessibility,id:copy.accessibility.anchorId};
      delete copy.accessibility.anchorId;
    }
    nodes[copy.id]=copy;
  }
  wrapper.children=[idMap.get(oldRootId)];
  return assertSubtree({rootId:wrapper.id,nodes},blockAuthoredContext(document)?.registry);
}
