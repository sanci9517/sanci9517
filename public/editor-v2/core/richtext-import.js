import { normalizeRichTextCssColor as normalizeColor } from './richtext-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import { resolveRichTextLinkTarget, validatedLinkHref } from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import { RICH_TEXT_FONT_FAMILIES } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {fontAssetId} from './font-registry.js?v=20261222-res013-font-registry-v3';
import { parseTableTsv } from './table-tsv.js?v=20261222-res013-font-registry-v2';
import { readRichTextTableRows } from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';

const MAX_CLIPBOARD_CHARS = 250_000;
const MAX_IMPORT_DOM_NODES = 20_000;
const MAX_IMPORT_DOM_DEPTH = 64;
const MAX_TABLE_ROWS = 100;
const MAX_TABLE_COLUMNS = 24;
const MAX_TABLE_CELLS = 5_000;
const MAX_IMPORTED_BLOCKS = 5_000;
const MAX_LIST_ITEMS = 5_000;
const MAX_INLINE_RUNS = 5_000;
const MARK_ORDER = ['bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'code'];
const DROPPED_HTML_TAGS = new Set(['SCRIPT','STYLE','SVG','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','TEMPLATE','NOSCRIPT','META','LINK','IMG','VIDEO','AUDIO','CANVAS','PICTURE']);
const TEXT_BLOCK_TAGS = new Set(['P','H1','H2','H3','H4','H5','H6','BLOCKQUOTE','PRE']);
const BLOCK_WRAPPER_TAGS = new Set(['DIV','SECTION','ARTICLE','MAIN','HEADER','FOOTER','ASIDE','NAV','FIGURE','FIGCAPTION','ADDRESS','CENTER','DETAILS','SUMMARY','DL','DT','DD']);
const INLINE_BOUNDARY_TAGS = new Set([...TEXT_BLOCK_TAGS,...BLOCK_WRAPPER_TAGS,'LI','TR']);
const BLOCK_DESCENDANT_SELECTOR=[...TEXT_BLOCK_TAGS,...BLOCK_WRAPPER_TAGS,'UL','OL','TABLE','HR'].map(tag=>tag.toLowerCase()).join(',');
const DROPPED_HTML_SELECTOR=[...DROPPED_HTML_TAGS].map(tag=>tag.toLowerCase()).join(',');


function safeFontFamily(value) {
  const candidates = String(value ?? '').split(',').map(item => item.trim().replace(/^['\"]|['\"]$/g, ''));
  return candidates.map(candidate => RICH_TEXT_FONT_FAMILIES.find(family => family.toLowerCase() === candidate.toLowerCase())||(()=>{const id=candidate.match(/^creator-font-(.+)$/i)?.[1],token=id?`media:${id}`:'';return fontAssetId(token)?token:null})()).find(Boolean) ?? null;
}

function safeFontSize(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  const match = raw.match(/^(\d+(?:\.\d+)?)(px|pt)$/);
  if (!match) return null;
  const px = Math.round(Number(match[1]) * (match[2] === 'pt' ? 4 / 3 : 1));
  return px >= 8 && px <= 96 ? `${px}px` : null;
}

function styleFor(node, inherited) {
  const marks = new Set(inherited.marks);
  const styles = {...inherited.styles};
  const tag = node.tagName?.toUpperCase();
  if (['B', 'STRONG'].includes(tag)) marks.add('bold');
  if (['I', 'EM'].includes(tag)) marks.add('italic');
  if (tag === 'U') marks.add('underline');
  if (['S', 'STRIKE', 'DEL'].includes(tag)) marks.add('strikethrough');
  if (tag === 'SUB') marks.add('subscript');
  if (tag === 'SUP') marks.add('superscript');
  if (tag === 'CODE' || tag === 'KBD') marks.add('code');
  const declarations = node.getAttribute?.('style') || '';
  if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(declarations)) marks.add('bold');
  if (/font-style\s*:\s*italic/i.test(declarations)) marks.add('italic');
  // Child Office spans can explicitly cancel inherited bold/italic defaults.
  // Use the parsed declaration so the last valid CSS value (including the
  // normal reset) wins over an earlier declaration in the same style string.
  const weight=node.style?.fontWeight?.toLowerCase(),fontStyle=node.style?.fontStyle?.toLowerCase();
  if(weight==='normal'||(/^[1-9]\d{0,2}$/.test(weight||'')&&Number(weight)<600))marks.delete('bold');
  else if(weight==='bold'||weight==='bolder'||Number(weight)>=600)marks.add('bold');
  if(fontStyle==='normal')marks.delete('italic');
  else if(fontStyle==='italic'||fontStyle?.startsWith('oblique'))marks.add('italic');
  if (/text-decoration(?:-line)?\s*:[^;]*(underline)/i.test(declarations)) marks.add('underline');
  if (/text-decoration(?:-line)?\s*:[^;]*(line-through)/i.test(declarations)) marks.add('strikethrough');
  const color = declarations.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i)?.[1];
  const highlight = declarations.match(/(?:^|;)\s*background-color\s*:\s*([^;]+)/i)?.[1];
  const fontFamily = declarations.match(/(?:^|;)\s*font-family\s*:\s*([^;]+)/i)?.[1];
  const fontSize = declarations.match(/(?:^|;)\s*font-size\s*:\s*([^;]+)/i)?.[1];
  if (color && normalizeColor(color)) styles.color = normalizeColor(color);
  if (highlight && normalizeColor(highlight)) styles.backgroundColor = normalizeColor(highlight);
  if (fontFamily && safeFontFamily(fontFamily)) styles.fontFamily = safeFontFamily(fontFamily);
  if (fontSize && safeFontSize(fontSize)) styles.fontSize = safeFontSize(fontSize);
  if (tag === 'FONT') {
    const fontColor = normalizeColor(node.getAttribute('color'));
    if (fontColor) styles.color = fontColor;
    const face = safeFontFamily(node.getAttribute('face'));
    if (face) styles.fontFamily = face;
    const legacySize = Number(node.getAttribute('size'));
    if (Number.isInteger(legacySize) && legacySize >= 1 && legacySize <= 7) styles.fontSize = `${[8,10,13,16,18,24,32][legacySize-1]}px`;
  }
  return {marks: MARK_ORDER.filter(mark => marks.has(mark)), styles};
}

function safeLink(anchor) {
  const raw = anchor?.getAttribute?.('href');
  if (!raw) return null;
  try {
    const href = validatedLinkHref(raw);
    const target=anchor.getAttribute('target');
    const effectiveTarget=target==='_self'?'_self':resolveRichTextLinkTarget(href,target==='_blank'?'_blank':'auto');
    return {
      href,
      ...(effectiveTarget==='_self'&&target==='_self'?{target:'_self'}:effectiveTarget==='_blank'?{target:'_blank',rel:'noopener noreferrer'}:{}),
      ...(anchor.getAttribute('title') ? {title: anchor.getAttribute('title').slice(0, 256)} : {})
    };
  } catch { return null; }
}

function readInlineNodes(root, inherited = {marks: [], styles: {}}, inheritedLink = null, budget) {
  const result = [];
  let pendingBoundary = false;
  // Read the empty-block placeholder rule once per inline root. Querying for
  // every <br> made a large but valid pasted paragraph quadratic in its break
  // count, despite the aggregate DOM and inline-run limits below.
  const isSingleEmptyPlaceholderBreak = root?.querySelectorAll?.('br').length === 1 && root.textContent === '';
  const push = run => {
    if (budget.inlineRuns >= MAX_INLINE_RUNS) {
      throw new Error(`A beillesztett tartalom legfeljebb ${MAX_INLINE_RUNS} formázott szövegrészt tartalmazhat.`);
    }
    budget.inlineRuns++;
    result.push(run);
  };
  // Rich Text v1 cannot store nested paragraphs inside one cell, list item,
  // or quote. Preserve their reading boundaries as inline hard breaks instead
  // of silently concatenating adjacent words. Indentation whitespace between
  // these nested blocks isn't user content.
  const append = (run,explicitBreak=false) => {
    if(pendingBoundary){
      if(!run.text.trim()&&!explicitBreak)return;
      if(!result.at(-1)?.text.endsWith('\n')&&!run.text.startsWith('\n'))push({type:'text',text:'\n',marks:[]});
      pendingBoundary=false;
    }
    push(run);
  };
  const boundary=()=>{if(result.length)pendingBoundary=true};
  const visit = (node, context, link) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.nodeValue) return;
      const styles = Object.fromEntries(Object.entries(context.styles).filter(([, value]) => value));
      append({type: 'text', text: node.nodeValue, marks: [...context.marks], ...(Object.keys(styles).length ? {styles} : {}), ...(link ? {link} : {})});
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName.toUpperCase();
    if (DROPPED_HTML_TAGS.has(tag)) return;
    if (tag === 'BR') {
      // Preserve in-paragraph/LI/TD hard breaks as canonical inline newlines.
      // A single placeholder <br> in an otherwise empty block is not content.
      if (!isSingleEmptyPlaceholderBreak) {
        append({type:'text',text:'\n',marks:[...context.marks],
          ...(Object.keys(context.styles).length?{styles:{...context.styles}}:{}),
          ...(link?{link}:{})},true);
      }
      return;
    }
    const nestedBlock=INLINE_BOUNDARY_TAGS.has(tag);
    if(nestedBlock)boundary();
    const next = styleFor(node, context);
    const nextLink = tag === 'A' ? safeLink(node) : link;
    for (const child of node.childNodes) visit(child, next, nextLink);
    if(nestedBlock)boundary();
  };
  const rootContext = root?.nodeType === Node.ELEMENT_NODE ? styleFor(root, inherited) : inherited;
  const rootLink=root?.tagName==='A'?safeLink(root):inheritedLink;
  for (const child of root.childNodes ?? []) visit(child, rootContext, rootLink);
  return mergeRuns(result);
}

function mergeRuns(runs) {
  const result = [];
  for (const run of runs) {
    const previous = result.at(-1);
    const key = value => JSON.stringify({marks: value.marks, styles: value.styles ?? {}, link: value.link ?? null});
    if (previous && key(previous) === key(run)) previous.text += run.text;
    else result.push(run);
  }
  return result.length ? result : [{type: 'text', text: '', marks: []}];
}

function blockAlign(element) {
  const align = element.getAttribute('align') || element.style?.textAlign || '';
  return ['left', 'center', 'right', 'justify'].includes(align.toLowerCase()) ? align.toLowerCase() : undefined;
}

function assertClipboardTreeBudget(root) {
  const pending = [{node: root, depth: 0}];
  let visited = 0;
  while (pending.length) {
    const {node, depth} = pending.pop();
    visited++;
    if (visited > MAX_IMPORT_DOM_NODES) {
      throw new Error(`A beillesztett HTML legfeljebb ${MAX_IMPORT_DOM_NODES} DOM-elemet tartalmazhat.`);
    }
    if (depth > MAX_IMPORT_DOM_DEPTH) {
      throw new Error(`A beillesztett HTML legfeljebb ${MAX_IMPORT_DOM_DEPTH} szint mélységű lehet.`);
    }
    for (let index = node.childNodes.length - 1; index >= 0; index--) {
      pending.push({node: node.childNodes[index], depth: depth + 1});
    }
  }
}

function htmlTable(table, budget, inherited, inheritedLink, inheritedAlign) {
  const tableContext=styleFor(table,inherited);
  const tableAlign=blockAlign(table)||inheritedAlign;
  const {rows,grid}=readRichTextTableRows(table,(cell,row)=>{
    const group=row.parentElement;
    const groupContext=group&&group!==table?styleFor(group,tableContext):tableContext;
    const rowContext=styleFor(row,groupContext);
    const align=blockAlign(cell)||blockAlign(row)||(group&&group!==table?blockAlign(group):null)||tableAlign;
    return {header:cell.tagName==='TH',...(align?{align}:{}),children:readInlineNodes(cell,rowContext,inheritedLink,budget)};
  });
  // Count every covered slot, not just physical cells. A tiny merged source
  // must not bypass the clipboard's bounded aggregate grid limit.
  budget.tableCells+=grid.width*grid.height;
  if(budget.tableCells>MAX_TABLE_CELLS)throw new Error(`A beillesztett tartalom legfeljebb ${MAX_TABLE_CELLS} táblázatcellát tartalmazhat.`);
  return {type:'table',rows};
}

function listBlock(list, budget, inherited, inheritedLink) {
  const listItems = [...list.children].filter(child => child.tagName === 'LI');
  if (budget.listItems + listItems.length > MAX_LIST_ITEMS) {
    throw new Error(`A beillesztett lista legfeljebb ${MAX_LIST_ITEMS} elemet tartalmazhat.`);
  }
  budget.listItems += listItems.length;
  const context=styleFor(list,inherited);
  const items = listItems.map(item => ({children: readInlineNodes(item, context, inheritedLink, budget)}));
  return {type: list.tagName === 'OL' ? 'numbered-list' : 'bulleted-list', items: items.length ? items : [{children: [{type: 'text', text: '', marks: []}]}]};
}

function parseHtmlBlocks(root, budget) {
  const blocks = [];
  const hasText=children=>children.some(run=>run.text.trim()||run.text.includes('\n'));
  const hasSafeBreak=element=>[...element.querySelectorAll('br')].some(br=>!br.closest(DROPPED_HTML_SELECTOR));
  const append = block => {
    if (budget.blocks >= MAX_IMPORTED_BLOCKS) {
      throw new Error(`A beillesztett tartalom legfeljebb ${MAX_IMPORTED_BLOCKS} szövegblokkot tartalmazhat.`);
    }
    budget.blocks++;
    blocks.push(block);
  };
  // A clipboard fragment often starts with siblings of inline marks/links,
  // not whole paragraphs (e.g. copying half a sentence from a browser). Buffer
  // consecutive inlines into one paragraph, preserving the separating spaces
  // and anchors. Semantic block boundaries still produce separate blocks.
  const walk = (element, inherited={marks:[],styles:{}}, inheritedLink=null, inheritedAlign) => {
    const context=styleFor(element,inherited);
    const link=element.tagName==='A'?safeLink(element):inheritedLink;
    const align=blockAlign(element)||inheritedAlign;
    let pending=[];
    const flush=()=>{
      if(!pending.length)return;
      const nodes=pending;pending=[];
      if(nodes.every(node=>node.nodeType===Node.TEXT_NODE&&!node.nodeValue?.trim()))return;
      const fragment=document.createDocumentFragment();
      for(const node of nodes)fragment.append(node.cloneNode(true));
      const children=readInlineNodes(fragment,context,link,budget);
      if(hasText(children)||hasSafeBreak(fragment))append({type:'paragraph',...(align?{align}:{}),children});
    };
    const textBlock=(child,type,extra={})=>{
      const childAlign=type==='code'?null:blockAlign(child)||align;
      const children=readInlineNodes(child,context,link,budget);
      // A deliberately empty paragraph is valid clipboard spacing. Several
      // wrappers containing only discarded markup are not a text payload and
      // must not erase the selected editor text as a side effect.
      if(!hasText(children)&&child.querySelector(DROPPED_HTML_SELECTOR)&&!hasSafeBreak(child))return;
      append({type,...extra,...(childAlign?{align:childAlign}:{}),children});
    };
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE){if(child.nodeValue)pending.push(child);continue}
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toUpperCase();
      if (DROPPED_HTML_TAGS.has(tag)) continue;
      if (TEXT_BLOCK_TAGS.has(tag)) {
        flush();
        if(/^H[1-6]$/.test(tag))textBlock(child,'heading',{level:Number(tag.slice(1))});
        else if(tag==='P')textBlock(child,'paragraph');
        else if(tag==='BLOCKQUOTE')textBlock(child,'quote');
        else textBlock(child,'code');
      } else if (tag === 'UL' || tag === 'OL') {flush();append(listBlock(child,budget,context,link));}
      else if (tag === 'TABLE') {flush();const parsed=htmlTable(child,budget,context,link,align);if(parsed)append(parsed);}
      else if (tag === 'HR') {flush();append({type:'paragraph',children:[{type:'text',text:'',marks:[]}]});}
      else if (child.querySelector(BLOCK_DESCENDANT_SELECTOR)) {flush();walk(child,context,link,align);}
      else if (BLOCK_WRAPPER_TAGS.has(tag)) {flush();textBlock(child,'paragraph');}
      else pending.push(child);
    }
    flush();
  };
  walk(root);
  return blocks;
}

function fromPlainText(text, {detectTable = true} = {}) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  if (detectTable && lines.some(line => line.includes('\t'))) {
    // Reuse the authored-table parser so clipboard TSV decodes quoted tabs,
    // embedded line breaks, and doubled quotes instead of splitting cell data.
    // A single terminal newline is the clipboard's row terminator, not a new
    // empty record; preserve additional terminal blank rows as intentional data.
    const tableText=normalized.endsWith('\n')?normalized.slice(0,-1):normalized;
    const rows=parseTableTsv(tableText);
    // parseTableTsv treats one final row terminator as non-data. The legacy
    // clipboard contract has already removed its single terminator above, so a
    // remaining terminal newline represents an intentional extra blank row.
    if(tableText.endsWith('\n'))rows.push(['']);
    if (rows.length > MAX_TABLE_ROWS || Math.max(...rows.map(row => row.length)) > MAX_TABLE_COLUMNS) {
      throw new Error('A beillesztett táblázat legfeljebb 100 sort és 24 oszlopot tartalmazhat.');
    }
    const width = Math.max(...rows.map(row => row.length));
    return {
      schemaVersion: 1, type: 'richtext-document', blocks: [{
        type: 'table', rows: rows.map(row => ({cells: Array.from({length: width}, (_, index) => ({
          header: false, children: [{type: 'text', text: row[index] ?? '', marks: []}]
        }))}))
      }]
    };
  }
  if (lines.length > MAX_IMPORTED_BLOCKS) {
    throw new Error(`A beillesztett tartalom legfeljebb ${MAX_IMPORTED_BLOCKS} szövegblokkot tartalmazhat.`);
  }
  return {schemaVersion: 1, type: 'richtext-document', blocks: lines.map(line => ({
    type: 'paragraph', children: [{type: 'text', text: line, marks: []}]
  }))};
}

/** Convert Word/Excel clipboard HTML into a small, safe Page Model document. */
export function importRichTextClipboard({html = '', text = '', plainText = false} = {}) {
  const sourceText = String(text ?? '');
  // The explicit plain-text action ignores HTML entirely and never promotes
  // literal tabs to a table. Only the clipboard's actual text/plain data is
  // accepted; an HTML-only payload cannot erase the selected text.
  if(plainText===true){
    if(sourceText.length>MAX_CLIPBOARD_CHARS)throw new Error('A beillesztett tartalom túl nagy (maximum 250 kB).');
    if(!sourceText.length)throw new Error('A vágólapon nincs beilleszthető egyszerű szöveg.');
    return fromPlainText(sourceText,{detectTable:false});
  }
  const sourceHtml = String(html ?? '');
  if (sourceHtml.length > MAX_CLIPBOARD_CHARS || sourceText.length > MAX_CLIPBOARD_CHARS) {
    throw new Error('A beillesztett tartalom túl nagy (maximum 250 kB).');
  }
  if (sourceHtml.trim()) {
    const parsed = new DOMParser().parseFromString(sourceHtml, 'text/html');
    assertClipboardTreeBudget(parsed.body);
    const blocks = parseHtmlBlocks(parsed.body, {blocks: 0, listItems: 0, inlineRuns: 0, tableCells: 0});
    const hasUsableContent = blocks.some(block=>
      block.type === 'table' || block.type === 'bulleted-list' || block.type === 'numbered-list' ||
      block.children?.some(run=>String(run.text??'').length>0));
    if (hasUsableContent || (blocks.length>1))return {schemaVersion: 1, type: 'richtext-document', blocks};
  }
  // HTML containing only discarded elements (e.g. SCRIPT or IMG) or an
  // empty clipboard must not silently replace a nonempty selection with ''.
  if(!sourceText.length)throw new Error('A vágólapon nincs beilleszthető szöveg.');
  return fromPlainText(sourceText);
}

/**
 * A surface-local, one-shot choice. The native Ctrl/Cmd+Shift+V action is
 * intentionally not cancelled: its following paste event receives our safe
 * plain-text importer, even when the OS supplies both HTML and text/plain.
 * Short-lived shortcut intent cannot leak into a later ordinary paste.
 */
export function createRichTextPasteMode({now=Date.now}={}){
  let nextPlain=false,shortcutUntil=null;
  return {
    setNextPlain(value){nextPlain=value===true},
    handleKeydown(event){
      const key=String(event?.key??'').toLowerCase();
      if(key==='v'&&event.shiftKey&&(event.ctrlKey||event.metaKey)&&!event.altKey&&!event.isComposing){
        shortcutUntil=now()+2000;return true;
      }
      if(!['control','meta','shift','alt','altgraph'].includes(key))shortcutUntil=null;
      return false;
    },
    clearShortcut(){shortcutUntil=null},
    consume(){
      const plain=nextPlain||(shortcutUntil!==null&&now()<=shortcutUntil);
      nextPlain=false;shortcutUntil=null;return plain;
    }
  };
}
