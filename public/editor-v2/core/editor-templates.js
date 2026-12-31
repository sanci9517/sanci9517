import {bindAuthoredViewport} from './authored-breakpoint-viewport.js';
import {remapPageMotionChains} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {sanciRouteForTemplate,sanciRouteForSlug,SANCI_SITE_SHELL_SLUG} from './sanci-brand-routes.js?v=20261205-route-shell-v1';
import {SANCI_SITE_SHELL_TEMPLATE,instantiateSanciSiteShell} from './sanci-site-shell.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { SCHEMA_VERSION, createDocument, createNode, createPage, NODE_TYPES } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { assertValidEditorDocument } from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { EDITOR_TEMPLATE_CATALOG as TEMPLATES } from './design-system/template-catalog.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&neutral-brand=v1';

import { SANCI_TEMPLATE_CATALOG, SANCI_TEMPLATE_SITE, instantiateSanciTemplate } from './sanci-native-templates.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { instantiateEditorBlock } from './editor-blocks.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v3';
import { isLinkedComponentInstance } from './component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v27';

// Shared starter examples must not claim the canonical creator's identity.
const scopedTemplateText = text => text==='SANCI9517 · STREAMER & CREATOR' ? 'SAJÁT MÁRKA · STREAMER & CREATOR' : text; // also handles a cached older shared catalog

export const SAVED_TEMPLATE_CATEGORIES=Object.freeze({page:'Általános oldal',landing:'Landing oldal',creator:'Creator / streamer',campaign:'Kampány',other:'Egyéb'});
const TEMPLATE_BY_ID = new Map(TEMPLATES.map(template => [template.id, template]));
const TEMPLATE_NODE_TYPES = new Set([NODE_TYPES.SECTION, NODE_TYPES.CONTAINER, NODE_TYPES.HEADING, NODE_TYPES.TEXT, NODE_TYPES.BUTTON]);

// Accent-insensitive multiword search, matching the existing palette convention.
const fold = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim();
export function filterEditorTemplates(query = '', category = 'all', options = {}) {
  const {siteId,customTemplates=[]}=options;
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  return listEditorTemplates({siteId,customTemplates}).filter(template => {
    if (category !== 'all' && template.category !== category && !(template.category==='custom'&&category==='custom:'+template.savedCategory)) return false;
    const haystack = fold([template.label, template.description, template.publicPath, SAVED_TEMPLATE_CATEGORIES[template.savedCategory], ...template.preview].join(' '));
    return tokens.every(token => haystack.includes(token));
  });
}

export function listEditorTemplates({siteId,customTemplates=[]}={}) {
  const shared=TEMPLATES.map(({ id, version, schemaVersion, label, description, preview, blocks }) => ({
    id, version, schemaVersion, label, description, preview: preview.map(text=>scopedTemplateText(text)), category: Array.isArray(blocks) ? "full" : "starter", scope:'factory', sectionCount: Array.isArray(blocks) ? blocks.length : null
  }));
  const saved=Array.isArray(customTemplates)?customTemplates.filter(item=>item&&item.siteId===siteId&&typeof item.id==='string').map(item=>({
    id:`saved:${item.id}`, sourceTemplateId:item.id, version:item.templateVersion, schemaVersion:item.schemaVersion,
    label:item.name, description:item.description||'Saját, ezen a webhelyen mentett oldalindító sablon.',
    preview:[SAVED_TEMPLATE_CATEGORIES[item.category]||SAVED_TEMPLATE_CATEGORIES.page,item.description||'Új, önálló piszkozatként alkalmazható.',`Sablonverzió ${item.templateVersion}`],
    category:'custom', savedCategory:Object.hasOwn(SAVED_TEMPLATE_CATEGORIES,item.category)?item.category:'page', scope:item.visibilityScope==='site'?'site':'user', sectionCount:null
  })):[];
  const brand=siteId===SANCI_TEMPLATE_SITE ? [...SANCI_TEMPLATE_CATALOG.map(({key,...item})=>({...item,preview:[...item.preview]})),{...SANCI_SITE_SHELL_TEMPLATE,preview:[...SANCI_SITE_SHELL_TEMPLATE.preview]}] : [];
  return [...shared,...saved,...brand];
}

export function instantiateEditorTemplate(templateId, { id, title, slug, siteId, bindPublicRoute=false } = {}) {
  // Built-in templates are shared read-only sources, but every installation is
  // a tenant-owned draft. Never create an ownerless document when the active
  // site context has not loaded yet; the server will independently verify the
  // authenticated membership when the draft is saved.
  if (typeof siteId !== 'string' || !siteId.trim() || siteId !== siteId.trim()) {
    throw new Error('Az aktív webhely nem érhető el. Töltsd újra az oldalt, mielőtt sablont alkalmazol.');
  }
  const sanci = siteId===SANCI_TEMPLATE_SITE ? SANCI_TEMPLATE_CATALOG.find(item=>item.id===templateId) : null;
  const shell=siteId===SANCI_TEMPLATE_SITE&&templateId===SANCI_SITE_SHELL_TEMPLATE.id;
  const template = sanci ?? (shell?SANCI_SITE_SHELL_TEMPLATE:TEMPLATE_BY_ID.get(templateId));
  if (!template) throw new Error('Ismeretlen vagy nem támogatott sablon.');
  if (template.version !== 1 || template.schemaVersion !== SCHEMA_VERSION) throw new Error('A sablon verziója nem kompatibilis ezzel az Editorral.');
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!cleanTitle || cleanTitle.length > 160) throw new Error('Az oldal neve 1–160 karakter legyen.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length > 80) throw new Error('A slug csak kisbetűt, számot és kötőjelet tartalmazhat.');

  const targetRoute=sanci?sanciRouteForTemplate(templateId):null;
  const reserved=sanciRouteForSlug(cleanSlug)||cleanSlug===SANCI_SITE_SHELL_SLUG;
  if(siteId===SANCI_TEMPLATE_SITE&&reserved&&!bindPublicRoute)throw new Error('Ez a slug fenntartott publikus cél. Válaszd az összekapcsolást a megfelelő SANCI-sablonnál.');
  if(bindPublicRoute&&(!(targetRoute&&targetRoute.slug===cleanSlug)&&!(shell&&cleanSlug===SANCI_SITE_SHELL_SLUG)))throw new Error('A publikus cél és a sablon nem egyezik.');
  if(shell)return instantiateSanciSiteShell({id,title:cleanTitle,slug:cleanSlug});
  if (sanci) {
    const doc=instantiateSanciTemplate(sanci.key,{id,title:cleanTitle,slug:cleanSlug});
    if(bindPublicRoute)doc.pages[doc.activePageId].metadata.sanciPublicRoute=targetRoute.path;
    return doc;
  }
  const page = createPage({ id, name: cleanTitle, slug: cleanSlug });
  page.settings.templateId = template.id;
  const document = createDocument(page, { modern: true });
  document.siteId=siteId;
  const targetPage = document.pages[page.id];
  if (Array.isArray(template.blocks)) {
    const root = targetPage.nodes[targetPage.rootId];
    Object.assign(root.style, {display:'flex',flexDirection:'column',gap:'24px',backgroundColor:'#0b1220',padding:'24px 12px'});
    let primaryHeading = false;
    for (const blockId of template.blocks) {
      const block = instantiateEditorBlock(blockId);
      const blockRoot = block.nodes[block.rootId];
      blockRoot.parentId = root.id;
      root.children.push(block.rootId);
      for (const node of Object.values(block.nodes)) {
        if (!primaryHeading && node.type === NODE_TYPES.HEADING) {
          node.props.level = 1;
          primaryHeading = true;
        }
        targetPage.nodes[node.id] = node;
      }
    }
    assertValidEditorDocument(document);
    return document;
  }
  const nodesByKey = new Map();
  for (const spec of template.nodes) {
    if (!spec || typeof spec.key !== 'string' || !spec.key || nodesByKey.has(spec.key) || !TEMPLATE_NODE_TYPES.has(spec.type)) throw new Error('A sablon node listája érvénytelen.');
    const props=structuredClone(spec.props || {});
    if(typeof props.text==='string')props.text=scopedTemplateText(props.text);
    const node = createNode(spec.type, {
      name: spec.name,
      props,
      style: structuredClone(spec.style || {}),
      metadata: { templateVersion: template.version }
    });
    nodesByKey.set(spec.key, { spec, node });
    targetPage.nodes[node.id] = node;
  }
  const parentsByKey = new Map();
  const attach = (parentKey, children) => {
    if (!Array.isArray(children)) throw new Error('A sablon gyermeklistája érvénytelen.');
    const siblings = new Set();
    for (const key of children) {
      if (typeof key !== 'string' || !nodesByKey.has(key) || siblings.has(key) || parentsByKey.has(key)) throw new Error('A sablon hierarchiája érvénytelen.');
      siblings.add(key);
      parentsByKey.set(key, parentKey);
    }
  };
  attach(null, template.rootChildren);
  for (const [key, { spec }] of nodesByKey) attach(key, spec.children || []);
  if (parentsByKey.size !== nodesByKey.size) throw new Error('A sablon minden eleme pontosan egyszer kapcsolódjon az oldalhoz.');
  const resolveChildren = keys => keys.map(key => nodesByKey.get(key).node.id);
  const root = targetPage.nodes[targetPage.rootId];
  root.children = resolveChildren(template.rootChildren);
  for (const { spec, node } of nodesByKey.values()) {
    node.children = resolveChildren(spec.children || []);
    const parentKey = parentsByKey.get(spec.key);
    const parent = parentKey === null ? root : nodesByKey.get(parentKey)?.node;
    if (!parent) throw new Error('A sablonban árva elem nem engedélyezett.');
    node.parentId = parent.id;
  }
  assertValidEditorDocument(document);
  return document;
}


/**
 * Apply a saved, site-local page template as an independent draft. Saved
 * templates are snapshots: this intentionally remaps every node and internal
 * interaction target and never creates a live link to the source page.
 */
export function instantiateSavedPageTemplate(template, { id, title, slug, siteId } = {}) {
  if (!template || typeof template !== 'object' || template.siteId !== siteId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(template.id || '')) ||
      template.schemaVersion !== SCHEMA_VERSION || !Number.isSafeInteger(template.templateVersion) || template.templateVersion < 1) {
    throw new Error('A mentett sablon nem ehhez a webhelyhez vagy Editor-sémához tartozik.');
  }
  return instantiateIndependentDraft(template.document,{id,title,slug,siteId,description:typeof template.description==='string'?template.description:'',templateId:`saved:${template.id}@${template.templateVersion}`});
}

/** Fork a local conflicting Page Model, never overwrite its source. */
export function instantiateConflictDraftCopy(source,{id,title,slug,siteId}={}){
  return instantiateIndependentDraft(source,{id,title,slug,siteId,description:source?.pages?.[source.activePageId]?.metadata?.description||''});
}

function instantiateIndependentDraft(source,{id,title,slug,siteId,description,templateId}){
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!cleanTitle || cleanTitle.length > 160) throw new Error('Az oldal neve 1–160 karakter legyen.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length > 80) throw new Error('A slug csak kisbetűt, számot és kötőjelet tartalmazhat.');
  if (!source || source.type !== 'sanci-page-document' || source.schemaVersion !== SCHEMA_VERSION ||
      source.siteId !== siteId || typeof source.activePageId !== 'string' ||
      !source.pages || Object.keys(source.pages).length !== 1 || !source.pages[source.activePageId]) {
    throw new Error('A sablon tartalma hiányos vagy érvénytelen.');
  }
  const original = source.pages[source.activePageId],registry=Object.hasOwn(original.settings??{},'authoredBreakpoints')?bindAuthoredViewport(source,{siteId,pageId:original.id,expectedDocumentRevision:source.revision,expectedPageRevision:original.revision}).registry:undefined;
  assertValidEditorDocument(source,{registry});
  const nodeIds = new Map(Object.keys(original.nodes).map(oldId => [oldId, crypto.randomUUID()]));
  const nodes = {};
  for (const [oldId, node] of Object.entries(original.nodes)) {
    const nextId = nodeIds.get(oldId);
    const copy = { ...structuredClone(node), id: nextId,
      parentId: node.parentId ? nodeIds.get(node.parentId) ?? null : null,
      children: node.children.map(childId => nodeIds.get(childId)) };
    if (Array.isArray(copy.interactions)) copy.interactions = copy.interactions.map(action =>
      action && typeof action === 'object' && nodeIds.has(action.targetId)
        ? { ...action, targetId: nodeIds.get(action.targetId) } : action);
    if (isLinkedComponentInstance(copy)) copy.component = null;
    nodes[nextId] = copy;
  }
  const pageId = id || crypto.randomUUID();
  const page = { ...structuredClone(original), id: pageId, name: cleanTitle, slug: cleanSlug,
    status: 'draft', rootId: nodeIds.get(original.rootId), nodes, revision: 1,
    settings: { ...structuredClone(original.settings || {}), ...(templateId?{templateId}:{}) },
    metadata: { ...structuredClone(original.metadata || {}), title: cleanTitle,
      description: typeof description === 'string' ? description : '', canonical: '' } };
  const chains=remapPageMotionChains(original,nodeIds,registry);if(chains)page.metadata.motionChains=chains;
  delete page.metadata.sanciPublicRoute;
  delete page.metadata.sanciSiteShell;
  const document = { ...structuredClone(source), siteId, activePageId: pageId, revision: 1, pages: { [pageId]: page } };
  assertValidEditorDocument(document,{registry});
  return document;
}
