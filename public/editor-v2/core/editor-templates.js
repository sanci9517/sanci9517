import {sanciRouteForTemplate,sanciRouteForSlug,SANCI_SITE_SHELL_SLUG} from './sanci-brand-routes.js?v=20261205-route-shell-v1';
import {SANCI_SITE_SHELL_TEMPLATE,instantiateSanciSiteShell} from './sanci-site-shell.js?v=20261205-runtime-parity-v1';
import { SCHEMA_VERSION, createDocument, createNode, createPage, NODE_TYPES } from './schema.js?v=20261205-runtime-parity-v1';
import { assertValidEditorDocument } from './validation.js?v=20261205-runtime-parity-v1';
import { EDITOR_TEMPLATE_CATALOG as TEMPLATES } from './design-system/template-catalog.js?v=20261205-runtime-parity-v1';

import { SANCI_TEMPLATE_CATALOG, SANCI_TEMPLATE_SITE, instantiateSanciTemplate } from './sanci-native-templates.js?v=20261205-runtime-parity-v1';
import { instantiateEditorBlock } from './editor-blocks.js?v=20261205-runtime-parity-v1';

// Shared starter examples must not claim the canonical creator's identity.
const scopedTemplateText = (text,siteId) => siteId===SANCI_TEMPLATE_SITE || text!=='SANCI9517 · STREAMER & CREATOR' ? text : 'SAJÁT MÁRKA · STREAMER & CREATOR';

const TEMPLATE_BY_ID = new Map(TEMPLATES.map(template => [template.id, template]));
const TEMPLATE_NODE_TYPES = new Set([NODE_TYPES.SECTION, NODE_TYPES.CONTAINER, NODE_TYPES.HEADING, NODE_TYPES.TEXT, NODE_TYPES.BUTTON]);

// Accent-insensitive multiword search, matching the existing palette convention.
const fold = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim();
export function filterEditorTemplates(query = '', category = 'all', {siteId} = {}) {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  return listEditorTemplates({siteId}).filter(template => {
    if (category !== 'all' && template.category !== category) return false;
    const haystack = fold([template.label, template.description, template.publicPath, ...template.preview].join(' '));
    return tokens.every(token => haystack.includes(token));
  });
}

export function listEditorTemplates({siteId}={}) {
  const shared=TEMPLATES.map(({ id, version, schemaVersion, label, description, preview, blocks }) => ({
    id, version, schemaVersion, label, description, preview: preview.map(text=>scopedTemplateText(text,siteId)), category: Array.isArray(blocks) ? "full" : "starter", sectionCount: Array.isArray(blocks) ? blocks.length : null
  }));
  return siteId===SANCI_TEMPLATE_SITE ? [...shared,...SANCI_TEMPLATE_CATALOG.map(({key,...item})=>({...item,preview:[...item.preview]})),{...SANCI_SITE_SHELL_TEMPLATE,preview:[...SANCI_SITE_SHELL_TEMPLATE.preview]}] : shared;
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
    if(typeof props.text==='string')props.text=scopedTemplateText(props.text,siteId);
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
