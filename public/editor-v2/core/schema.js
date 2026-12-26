import {normalizeContainerResponsive} from './container-responsive.js?v=20261222-res013-font-registry-v2&yts=L';
import {normalizePageViewTransition} from './page-view-transition.js?v=20261222-res013-font-registry-v2&yts=L';
import {isServiceFormNode} from './service-form-hierarchy.js?v=20261225-form-hierarchy-v1&yts=L';
import { createDefaultScheduleConfig, normalizeScheduleConfig } from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import { normalizePageInteractions } from './page-interactions.js?v=20261222-res013-font-registry-v2';
import {FONT_FAMILIES,isFontFamily} from './font-registry.js?v=20261222-res013-font-registry-v3';
import { MAX_PAGE_NODE_COUNT, MAX_PAGE_CHILD_REFERENCE_COUNT, hasExcessPageNodes, hasExcessPageChildReferences } from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import { validateRichTextTables } from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';

/*
 * Sanci9517 Visual Editor v2 — Page Model schema
 *
 * This is the only canonical editor document shape. The editor never treats
 * rendered HTML as its source of truth. Every mutation must preserve the
 * invariants validated by this module.
 */

export const SCHEMA_VERSION = 1;
export const DOCUMENT_TYPE = 'sanci-page-document';

export const NODE_TYPES = Object.freeze({
  ROOT: 'root',
  SECTION: 'section',
  CONTAINER: 'container',
  ROW: 'row',
  COLUMNS: 'columns',
  FLEX: 'flex',
  GRID: 'grid',
  STACK: 'stack',
  GROUP: 'group',
  SLOT: 'slot',
  HEADING: 'heading',
  TEXT: 'text',
  RICHTEXT: 'richtext',
  LINK: 'link',
  BUTTON: 'button',
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  LOTTIE: 'lottie',
  RIVE: 'rive',
  ICON: 'icon',
  DIVIDER: 'divider',
  SPACER: 'spacer',
  CARD: 'card',
  LIST: 'list',
  TABLE: 'table',
  TABS: 'tabs',
  ACCORDION: 'accordion',
  DROPDOWN: 'dropdown',
  BREADCRUMB: 'breadcrumb',
  PAGINATION: 'pagination',
  SEARCH: 'search',
  COUNTDOWN: 'countdown',
  MODAL: 'modal',
  NAVBAR: 'navbar',
  MENU: 'menu',
  FOOTER: 'footer',
  SIDEBAR: 'sidebar',
  FORM: 'form',
  INPUT: 'input',
  TEXTAREA: 'textarea',
  CHECKBOX: 'checkbox',
  RADIO: 'radio',
  SELECT: 'select',
  SLIDER: 'slider',
  FILE: 'file',
  SUBMIT: 'submit',
  GALLERY: 'gallery',
  CAROUSEL: 'carousel',
  EMBED: 'embed',
  IFRAME: 'iframe',
  CODE: 'code',
  SOCIAL: 'social',
  LIVE: 'live',
  TWITCH: 'twitch',
  YOUTUBE: 'youtube',
  TIKTOK: 'tiktok',
  DISCORD: 'discord',
  SCHEDULE: 'schedule',
  STREAM_COUNT: 'streamcount',
  FOLLOWERS: 'followers',
  SUBS: 'subs',
  VOD: 'vod',
  TWITCH_FEED: 'twitchfeed',
  YOUTUBE_FEED: 'youtubefeed',
  COMMUNITY_STATE: 'communitystate',
  TWITCH_CHAT: 'twitchchat',
  SUPPORT: 'support',
  COMMUNITY: 'community',
  GAME_CARD: 'gamecard',
  GAME_LIST: 'gamelist',
  COMPONENT: 'component',
  CUSTOM: 'custom',
  BADGE: 'badge',
  QUOTE: 'quote',
  PANEL: 'panel',
  OVERLAY: 'overlay',
  ABSOLUTE: 'absolute',
  STICKY: 'sticky',
  TOOLTIP: 'tooltip',
  SHORTS: 'shorts',
  SPONSOR: 'sponsor',
  BUSINESS: 'business',
  ABOUT: 'about',
  SANCI_BUTTON: 'sanci-button'
});

const LEAF_TYPES = new Set([
  NODE_TYPES.LIVE,
  NODE_TYPES.STREAM_COUNT,
  NODE_TYPES.HEADING,
  NODE_TYPES.TEXT,
  NODE_TYPES.RICHTEXT,
  NODE_TYPES.LINK,
  NODE_TYPES.BUTTON,
  NODE_TYPES.IMAGE,
  NODE_TYPES.VIDEO,
  NODE_TYPES.AUDIO,
  NODE_TYPES.LOTTIE,
  NODE_TYPES.RIVE,
  NODE_TYPES.ICON,
  NODE_TYPES.DIVIDER,
  NODE_TYPES.SPACER,
  NODE_TYPES.LIST,
  NODE_TYPES.TABLE,
  NODE_TYPES.TABS,
  NODE_TYPES.ACCORDION,
  NODE_TYPES.GALLERY,
  NODE_TYPES.CAROUSEL,
  NODE_TYPES.BADGE,
  NODE_TYPES.QUOTE,
  NODE_TYPES.INPUT,
  NODE_TYPES.TEXTAREA,
  NODE_TYPES.CHECKBOX,
  NODE_TYPES.RADIO,
  NODE_TYPES.SELECT,
  NODE_TYPES.SLIDER,
  NODE_TYPES.FILE,
  NODE_TYPES.SUBMIT,
  NODE_TYPES.COUNTDOWN,
  NODE_TYPES.FOLLOWERS,
  NODE_TYPES.SUBS,
  // Authored widgets render their typed content, not Page Model children.
  NODE_TYPES.PAGINATION,
  NODE_TYPES.SEARCH,
  NODE_TYPES.MODAL,
  NODE_TYPES.YOUTUBE,
  NODE_TYPES.TWITCH,
  NODE_TYPES.VOD,
  NODE_TYPES.TWITCH_FEED,
  NODE_TYPES.YOUTUBE_FEED,
  NODE_TYPES.COMMUNITY_STATE,
  NODE_TYPES.TWITCH_CHAT,
  NODE_TYPES.SHORTS,
  NODE_TYPES.IFRAME,
  NODE_TYPES.TIKTOK,
  NODE_TYPES.DISCORD,
  NODE_TYPES.SUPPORT,
  NODE_TYPES.COMMUNITY,
  NODE_TYPES.GAME_CARD,
  NODE_TYPES.GAME_LIST,
  NODE_TYPES.SPONSOR,
  NODE_TYPES.BUSINESS,
  NODE_TYPES.ABOUT,
  NODE_TYPES.SANCI_BUTTON
]);

export const RICH_TEXT_SCHEMA_VERSION = 1;
export const RICH_TEXT_TYPE = 'richtext-document';

export const RICH_TEXT_BLOCK_TYPES = Object.freeze(new Set([
  'paragraph', 'heading', 'quote', 'code', 'bulleted-list', 'numbered-list', 'table'
]));

export const RICH_TEXT_MARKS = Object.freeze(new Set([
  'bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'code'
]));

// Keep imported and editor-authored font choices predictable and safe in both
// the editable DOM and the public renderer. These include common Office fonts.
export const RICH_TEXT_FONT_FAMILIES = FONT_FAMILIES;

export function createEmptyRichText() {
  return {
    schemaVersion: RICH_TEXT_SCHEMA_VERSION,
    type: RICH_TEXT_TYPE,
    blocks: [{
      type: 'paragraph',
      children: [{ type: 'text', text: '', marks: [] }]
    }]
  };
}

export function normalizeRichText(value) {
  if (!value || typeof value !== 'object') throw new Error('Rich Text document must be an object');
  if (value.schemaVersion !== RICH_TEXT_SCHEMA_VERSION) throw new Error('Unsupported Rich Text schema version');
  if (value.type !== RICH_TEXT_TYPE) throw new Error('Invalid Rich Text document type');
  if (!Array.isArray(value.blocks) || value.blocks.length === 0) throw new Error('Rich Text blocks are required');

  validateRichTextTables(value);
  const blocks = value.blocks.map((block) => {
    if (!block || typeof block !== 'object' || !RICH_TEXT_BLOCK_TYPES.has(block.type)) {
      throw new Error('Invalid Rich Text block type');
    }
    if (block.type === 'heading') {
      if (![1, 2, 3, 4, 5, 6].includes(block.level)) throw new Error('Heading level must be 1-6');
    }
    if (block.type === 'bulleted-list' || block.type === 'numbered-list') {
      if (!Array.isArray(block.items) || block.items.length === 0) throw new Error('List items are required');
      return {
        type: block.type,
        items: block.items.map((item) => normalizeRichTextInlineChildren(Array.isArray(item) ? item : item?.children))
      };
    }
    if (block.type === 'table') {
      const rows = block.rows.map(row => ({cells:row.cells.map(cell => ({
        header: Boolean(cell.header),
        ...(['left', 'center', 'right', 'justify'].includes(cell.align) ? { align: cell.align } : {}),
        ...(cell.rowSpan>1?{rowSpan:cell.rowSpan}:{}),
        ...(cell.colSpan>1?{colSpan:cell.colSpan}:{}),
        children: normalizeRichTextInlineChildren(cell.children)
      }))}));
      return { type: 'table', rows };
    }
    return {
      type: block.type,
      ...(block.type === 'heading' ? { level: block.level } : {}),
      ...(['paragraph', 'heading', 'quote'].includes(block.type) && ['left', 'center', 'right', 'justify'].includes(block.align) ? { align: block.align } : {}),
      children: normalizeRichTextInlineChildren(block.children)
    };
  });

  return {
    schemaVersion: RICH_TEXT_SCHEMA_VERSION,
    type: RICH_TEXT_TYPE,
    blocks
  };
}

function normalizeRichTextInlineChildren(children) {
  if (!Array.isArray(children) || children.length === 0) {
    return [{ type: 'text', text: '', marks: [] }];
  }
  return children.map((inline) => {
    if (!inline || inline.type !== 'text' || typeof inline.text !== 'string') {
      throw new Error('Invalid Rich Text inline node');
    }
    const marks = [...new Set(Array.isArray(inline.marks) ? inline.marks : [])];
    if (marks.some((mark) => !RICH_TEXT_MARKS.has(mark))) throw new Error('Invalid Rich Text mark');
    const result = { type: 'text', text: inline.text, marks };
    if (inline.styles != null) {
      if (!inline.styles || typeof inline.styles !== 'object' || Array.isArray(inline.styles)) throw new Error('Invalid Rich Text inline styles');
      const styles = {};
      for (const key of ['color', 'backgroundColor']) {
        if (inline.styles[key] == null || inline.styles[key] === '') continue;
        const color = String(inline.styles[key]).trim();
        if (!/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)) throw new Error('Rich Text colors must be safe hexadecimal colors');
        styles[key] = color.toLowerCase();
      }
      if (inline.styles.fontSize != null && inline.styles.fontSize !== '') {
        const size = String(inline.styles.fontSize).trim();
        if (!/^(?:[8-9]|[1-8]\d|9[0-6])px$/.test(size)) throw new Error('Rich Text font size must be between 8px and 96px');
        styles.fontSize = size;
      }
      if (inline.styles.fontFamily != null && inline.styles.fontFamily !== '') {
        const family = String(inline.styles.fontFamily).trim();
        if (!isFontFamily(family)) throw new Error('Unsupported Rich Text font family');
        styles.fontFamily = family;
      }
      if (Object.keys(styles).length) result.styles = styles;
    }
    if (inline.link != null) {
      if (!inline.link || typeof inline.link !== 'object' || typeof inline.link.href !== 'string' || !inline.link.href.trim()) {
        throw new Error('Invalid Rich Text link');
      }
      const target=inline.link.target==null||inline.link.target===''?null:String(inline.link.target);
      if(target!==null&&!['_self','_blank'].includes(target))throw new Error('Rich Text link target must be _self or _blank');
      result.link={href:inline.link.href,
        ...(target==='_self'?{target:'_self'}:{}),
        ...(target==='_blank'?{target:'_blank',rel:'noopener noreferrer'}:{}),
        ...(inline.link.title?{title:String(inline.link.title).slice(0,256)}:{})
      };
    }
    return result;
  });
}

export const DEFAULT_RESPONSIVE = Object.freeze({
  desktop: {},
  tablet: {},
  mobile: {}
});

export function createId(prefix = 'node') {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function createNode(type = NODE_TYPES.CONTAINER, overrides = {}) {
  return {
    id: createId('node'),
    type,
    name: type,
    parentId: null,
    children: [],
    props: type === NODE_TYPES.SCHEDULE ? { schedule: createDefaultScheduleConfig() } : {},
    style: {},
    responsive: {
      desktop: {},
      tablet: {},
      mobile: {}
    },
    states: {},
    visibility: { desktop: true, tablet: true, mobile: true },
    locked: false,
    component: null,
    dataBindings: type === NODE_TYPES.SCHEDULE ? { schedule: { source: 'schedule_items', version: 1 } } : {},
    interactions: [],
    accessibility: {},
    metadata: {},
    ...overrides
  };
}

export function createPage({ id = createId('page'), name = 'Új oldal', slug = 'uj-oldal' } = {}) {
  const root = createNode(NODE_TYPES.ROOT, {
    id: createId('root'),
    name: 'Oldal gyökér'
  });

  return {
    id,
    name,
    slug,
    status: 'draft',
    metadata: {
      title: name,
      description: '',
      canonical: '',
      openGraph: {}
    },
    settings: {
      templateId: null,
      access: 'public',
      customCode: { head: '', bodyStart: '', bodyEnd: '' }
    },
    schemaVersion: SCHEMA_VERSION,
    rootId: root.id,
    nodes: { [root.id]: root },
    revision: 0
  };
}

export function createDocument(page = createPage(), {modern=false}={}) {
  if(modern)page={...page,nodes:{...page.nodes,[page.rootId]:{...page.nodes[page.rootId],metadata:{...page.nodes[page.rootId].metadata,editorRootVersion:1}}}};
  return {
    schemaVersion: SCHEMA_VERSION,
    type: DOCUMENT_TYPE,
    siteId: null,
    activePageId: page.id,
    pages: { [page.id]: page },
    metadata: {},
    revision: 0
  };
}

export function isLeafType(type) {
  return LEAF_TYPES.has(type);
}

export function cloneDocument(document) {
  return structuredClone(document);
}

// Corrupted imported models can contain inherited property names as IDs.
function ownRecordValue(record, id) {
  if (!record || typeof record !== 'object' || Array.isArray(record)
      || typeof id !== 'string' || !Object.hasOwn(record, id)) return null;
  const value = record[id];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

export function getPage(document, pageId = document?.activePageId) {
  return ownRecordValue(document?.pages, pageId);
}

export function getNode(page, nodeId) {
  return ownRecordValue(page?.nodes, nodeId);
}

export function getChildren(page, nodeId) {
  const node = getNode(page, nodeId);
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.map((id) => getNode(page, id)).filter(Boolean);
}

export function canContain(parent, childType) {
  if (!parent) return false;
  if (isLeafType(parent.type) || isServiceFormNode(parent)) return false;
  if (childType === NODE_TYPES.ROOT) return false;
  return true;
}

// Never invoke authored object conversion hooks while reporting a validation error.
function safeModelDiagnostic(value) {
  if (value === null || value === undefined || ['string', 'number', 'boolean', 'bigint'].includes(typeof value)) return String(value);
  return '[invalid]';
}

export function validatePage(page) {
  const errors = [];
  const seen = new Set();

  if (!page || typeof page !== 'object') {
    return ['page must be an object'];
  }

  if (!page.id || !page.rootId) errors.push('page.id and page.rootId are required');
  try{normalizePageViewTransition(page.metadata?.viewTransition)}catch{errors.push('invalid page view transition')}
  const nodes = page.nodes && typeof page.nodes === 'object' && !Array.isArray(page.nodes) ? page.nodes : null;
  if (!nodes) errors.push('page.nodes must be an object');
  const nodeLimitExceeded = Boolean(nodes && hasExcessPageNodes(nodes));
  if (nodeLimitExceeded) errors.push(`maximum page node count exceeded (${MAX_PAGE_NODE_COUNT})`);
  const childReferenceLimitExceeded = Boolean(nodes && !nodeLimitExceeded && hasExcessPageChildReferences(nodes));
  if (childReferenceLimitExceeded) errors.push(`maximum page child reference count exceeded (${MAX_PAGE_CHILD_REFERENCE_COUNT})`);

  // Do not perform type-specific work on oversized input. The node-count guard
  // is an admission check, not a best-effort diagnostic pass.
  if (nodeLimitExceeded || childReferenceLimitExceeded) return errors;

  for (const [id, node] of Object.entries(nodes ?? {})) {
    if (seen.has(id)) errors.push(`duplicate node id: ${id}`);
    seen.add(id);
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      errors.push(`invalid node: ${id}`);
      continue;
    }

    if (!node.id || node.id !== id) errors.push(`node id mismatch: ${id}`);
    if (!node.type) errors.push(`node type missing: ${id}`);
    try{normalizeContainerResponsive(node.metadata?.containerResponsive,node)}catch{errors.push('invalid container responsive rule: '+id)}
    if (node.type === NODE_TYPES.SCHEDULE) {
      try {
        normalizeScheduleConfig(node.props?.schedule);
      } catch (error) {
        errors.push(`invalid schedule config: ${id}: ${safeModelDiagnostic(error instanceof Error ? error.message : error)}`);
      }
    }
    try {
      normalizePageInteractions(node.interactions, node, nodes ?? {});
    } catch (error) {
      errors.push(`invalid page interaction: ${id}: ${safeModelDiagnostic(error instanceof Error ? error.message : error)}`);
    }
    if (!Array.isArray(node.children)) errors.push(`children must be an array: ${id}`);

    for (const childId of Array.isArray(node.children) ? node.children : []) {
      const child = getNode(page, childId);
      if (!child) errors.push(`missing child ${safeModelDiagnostic(childId)} referenced by ${id}`);
      else if (child.parentId !== id) errors.push(`parent mismatch: ${safeModelDiagnostic(childId)} -> ${id}`);
    }
  }

  const root = getNode(page, page.rootId);
  if (!root) errors.push('root node missing');
  else if (root.parentId !== null) errors.push('root parentId must be null');

  return errors;
}

export function validateDocument(document) {
  const errors = [];
  if (!document || typeof document !== 'object') return ['document must be an object'];
  if (document.type !== DOCUMENT_TYPE) errors.push(`invalid document type: ${safeModelDiagnostic(document.type)}`);
  if (document.schemaVersion !== SCHEMA_VERSION) errors.push(`unsupported schema version: ${safeModelDiagnostic(document.schemaVersion)}`);
  const pages = document.pages && typeof document.pages === 'object' && !Array.isArray(document.pages) ? document.pages : null;
  if (!pages) errors.push('document.pages must be an object');
  if (!document.activePageId || !getPage(document, document.activePageId)) {
    errors.push('activePageId must reference an existing page');
  }

  for (const [id, page] of Object.entries(pages ?? {})) {
    if (page && typeof page === 'object' && !Array.isArray(page) && page.id !== id) {
      errors.push(`page ${safeModelDiagnostic(page.id)}: page id mismatch: ${safeModelDiagnostic(page.id)} != ${safeModelDiagnostic(id)}`);
    }
    errors.push(...validatePage(page).map((error) => `page ${safeModelDiagnostic(page?.id ?? id)}: ${error}`));
  }

  return errors;
}
