import {normalizeRichText} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {renderRichTextEditor,richTextToPlainText,richTextEditorToDocument,readRichTextInlineContainer} from './richtext-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {textOffsetWithin} from './richtext-selection-offset.js';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {validateRichTextTables} from './richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';

const inlineDocument=children=>({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children}]});
const textLength=runs=>runs.reduce((sum,run)=>sum+run.text.length,0);

/** Immutable exact UTF-16 splice. Prefix, pasted and suffix runs remain
 * separate so a native caret can be restored outside any link/mark wrapper. */
export function spliceRichTextInlineRuns(existing,from,to,incoming){
  if(!Array.isArray(existing)||!Array.isArray(incoming))throw new Error('Érvénytelen szövegszakasz.');
  const source=normalizeRichText(inlineDocument(existing)).blocks[0].children;
  const inserted=normalizeRichText(inlineDocument(incoming)).blocks[0].children.filter(run=>run.text.length>0);
  if(!inserted.length)throw new Error('A vágólapon nincs beilleszthető szöveg.');
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from||to>textLength(source))throw new Error('Érvénytelen szövegkijelölés.');
  // The importer has already sanitized URLs; retain this defense for
  // direct callers too. Unsafe links become inert text, never an anchor.
  for(const run of [...source,...inserted])if(run.link){
    try{run.link.href=validatedLinkHref(run.link.href)}catch{delete run.link}
  }
  const prefix=[],suffix=[];
  let offset=0;
  for(const run of source){
    const end=offset+run.text.length;
    const before=run.text.slice(0,Math.max(0,Math.min(run.text.length,from-offset)));
    const after=run.text.slice(Math.max(0,Math.min(run.text.length,to-offset)));
    if(before)prefix.push({...run,text:before});
    if(after)suffix.push({...run,text:after});
    offset=end;
  }
  return {runs:[...prefix,...inserted,...suffix],caretChildIndex:prefix.length+inserted.length};
}

function replaceInlineSelection(target,range,incoming,selection){
  const from=textOffsetWithin(target,range.startContainer,range.startOffset);
  const to=textOffsetWithin(target,range.endContainer,range.endOffset);
  const result=spliceRichTextInlineRuns(readRichTextInlineContainer(target),from,to,incoming);
  const temporary=target.ownerDocument.createElement('div');
  renderRichTextEditor(temporary,inlineDocument(result.runs));
  const children=[...temporary.firstChild.childNodes];
  // Render first, mutate only the validated inline container and leave all
  // list/table geometry, block identity and outer attributes intact.
  target.replaceChildren(...children);
  const caret=target.ownerDocument.createRange();
  caret.setStart(target,result.caretChildIndex);caret.collapse(true);
  selection.removeAllRanges();selection.addRange(caret);
  return true;
}

/**
 * Insert a sanitized Rich Text document at the active native selection.
 * Within LI/TH/TD cells only inline content is inserted; new block elements
 * there would corrupt the list or table. A multi-block payload is flattened
 * into readable text inside that single item/cell, never into nested tables.
 * Cross-cell and cross-item replacement is refused before any DOM mutation.
 */
export function pasteRichTextDocument(editor,documentModel){
  const selection=window.getSelection();
  const range=selection?.rangeCount?selection.getRangeAt(0):null;
  // Mobile toolbars/IME may leave the native selection in another control.
  // Never guess a paste location or silently append to the end of the page.
  if(!range||!editor.contains(range.startContainer)||!editor.contains(range.endContainer)){
    throw new Error('A beillesztés helye elveszett. Érintsd meg a kívánt szövegrészt, majd próbáld újra.');
  }
  const model=normalizeRichText(documentModel);
  // Also protect direct callers: a single empty text block carries no paste
  // data and must never erase a noncollapsed selection. Deliberate multi-
  // paragraph spacing and empty table/list structures remain supported.
  if(model.blocks.length===1&&['paragraph','heading','quote','code'].includes(model.blocks[0].type)&&
     !model.blocks[0].children?.some(run=>String(run.text??'').length>0)){
    throw new Error('A vágólapon nincs beilleszthető szöveg.');
  }
  const imported=document.createElement('div');
  renderRichTextEditor(imported,model);
  const incoming=[...imported.childNodes];
  if(!incoming.length)return false;
  const lastInserted=incoming.at(-1);
  const restoreCaret=()=>{
    if(!lastInserted?.isConnected)return false;
    const caret=document.createRange();
    // A structural wrapper is not a valid native typing location. For a
    // pasted table or list, continue in its final actual physical cell/item.
    const editable=lastInserted.tagName==='TABLE'?[...lastInserted.querySelectorAll('td,th')].at(-1):
      ['UL','OL'].includes(lastInserted.tagName)?lastInserted.lastElementChild:lastInserted;
    if(!editable)return false;
    caret.selectNodeContents(editable);
    caret.collapse(false);
    selection.removeAllRanges();selection.addRange(caret);
    return true;
  };

  const nestedTarget=container=>{
    if(!container||!editor.contains(container))return null;
    const element=container.nodeType===Node.ELEMENT_NODE?container:container.parentElement;
    const nested=element?.closest('li,th,td');
    return nested&&editor.contains(nested)?nested:null;
  };
  const startNested=range&&nestedTarget(range.startContainer);
  const endNested=range&&nestedTarget(range.endContainer);
  if(startNested||endNested){
    if(!startNested||!endNested||startNested!==endNested){
      throw new Error('Több listaelem vagy táblázatcella közötti beillesztés nem támogatott. Jelölj ki egyetlen elemet vagy cellát.');
    }
    const runs=model.blocks.length===1&&['paragraph','heading','quote','code'].includes(model.blocks[0].type)
      ?model.blocks[0].children
      :[{type:'text',text:richTextToPlainText(model),marks:[]}];
    return replaceInlineSelection(startNested,range,runs,selection);
  }

  // The start/end nodes can both be ordinary paragraphs while the selection
  // crosses an intervening table or list. The old top-level replacement then
  // deleted that entire structured block as an accidental side effect.
  // Likewise, a collapsed caret on a UL/TABLE/TR/TBODY wrapper is not inside
  // an editable LI/TD/TH and must never receive arbitrary paragraph markup.
  const structuralAncestor=container=>{
    const element=container?.nodeType===Node.ELEMENT_NODE?container:container?.parentElement;
    const structure=element?.closest('ul,ol,table,.richtext-invalid-table');
    return structure&&editor.contains(structure)?structure:null;
  };
  if(structuralAncestor(range.startContainer)||structuralAncestor(range.endContainer)){
    throw new Error('A lista vagy táblázat szerkezetén kívülre eső kurzorhely nem szerkeszthető. Válassz egy szövegrészt vagy cellát.');
  }
  if(!range.collapsed&&[...editor.children].some(block=>
    (['UL','OL','TABLE'].includes(block.tagName)||block.classList.contains('richtext-invalid-table'))&&range.intersectsNode(block))){
    throw new Error('A kijelölés listát vagy táblázatot is érint. A beillesztéshez jelölj ki csak szövegbekezdéseket; a strukturált elem változatlan maradt.');
  }

  // A new top-level table's logical cells add to the existing document.
  // Existing table blocks cannot be removed by this paste path, so preflight
  // the combined grid budget before deleting or inserting any DOM nodes.
  validateRichTextTables({blocks:[...richTextEditorToDocument(editor).blocks,...model.blocks]});

  const topLevel=node=>{
    let current=node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement;
    while(current?.parentElement&&current.parentElement!==editor)current=current.parentElement;
    return current?.parentElement===editor?current:null;
  };
  // Pasting a single text block *within* a paragraph/heading/quote/code
  // should replace only the selected inline characters. Splitting the
  // destination into three sibling paragraphs changes spacing and editing
  // semantics even when the clipboard contains just one paragraph.
  // Preserve the destination block type/alignment and imported inline marks.
  const firstBlock=topLevel(range.startContainer);
  const lastBlock=topLevel(range.endContainer);
  if(firstBlock&&firstBlock===lastBlock&&
     /^(?:P|H[1-6]|BLOCKQUOTE|PRE)$/.test(firstBlock.tagName)&&
     model.blocks.length===1&&['paragraph','heading','quote','code'].includes(model.blocks[0].type)){
    return replaceInlineSelection(firstBlock,range,model.blocks[0].children,selection);
  }

  // Multiple imported blocks still split the surrounding top-level blocks.
  // This retains the original explicit paragraph/list/table paste behavior.
  // A caret between top-level blocks is an insertion point, not a request
  // to replace the following whole block (especially offset 0 on mobile).
  if(range.startContainer===editor&&range.endContainer===editor){
    const fragment=document.createDocumentFragment();fragment.append(...incoming);
    range.deleteContents();range.insertNode(fragment);
    restoreCaret();return true;
  }
  const startBlock=range&&range.startContainer===editor?editor.childNodes[range.startOffset]:(range&&editor.contains(range.startContainer)?topLevel(range.startContainer):null);
  const endBlock=range&&range.endContainer===editor?editor.childNodes[Math.max(0,range.endOffset-1)]:(range&&editor.contains(range.endContainer)?topLevel(range.endContainer):null);
  if(!startBlock||!endBlock){editor.append(...incoming);restoreCaret();return true}
  const children=[...editor.childNodes],first=children.indexOf(startBlock),last=children.indexOf(endBlock);
  if(first<0||last<first)return false;
  const prefix=document.createDocumentFragment(),suffix=document.createDocumentFragment();
  if(range.startContainer!==editor){
    const prefixRange=document.createRange();prefixRange.selectNodeContents(startBlock);
    prefixRange.setEnd(range.startContainer,range.startOffset);
    prefix.append(prefixRange.cloneContents());
  }
  if(range.endContainer!==editor){
    const suffixRange=document.createRange();suffixRange.selectNodeContents(endBlock);
    suffixRange.setStart(range.endContainer,range.endOffset);
    suffix.append(suffixRange.cloneContents());
  }
  const meaningful=(fragment,sourceBlock)=>{
    if([...fragment.childNodes].some(node=>node.nodeType===Node.TEXT_NODE?Boolean(node.nodeValue):Boolean(node.textContent)))return true;
    // A hard break can be the whole selected prefix/suffix (for example
    // replacing the text after Shift+Enter). Its cloned <br> has no
    // textContent, but it is still real content in the source block. Keep
    // the empty wrapper so splitting a multi-block paste cannot erase it.
    const sourceBreaks=sourceBlock?.querySelectorAll('br').length??0;
    const sourceHasHardBreak=sourceBreaks>1||Boolean(sourceBlock?.textContent);
    return Boolean(sourceHasHardBreak&&sourceBreaks&&fragment.querySelector('br'));
  };
  const fragment=document.createDocumentFragment();
  if(meaningful(prefix,startBlock)){
    const wrapper=startBlock.cloneNode(false);
    wrapper.removeAttribute('data-rich-block');
    fragment.append(wrapper);
    wrapper.append(prefix);
  }
  fragment.append(...incoming);
  if(meaningful(suffix,endBlock)){
    const wrapper=endBlock.cloneNode(false);
    wrapper.removeAttribute('data-rich-block');
    wrapper.append(suffix);fragment.append(wrapper);
  }
  startBlock.before(fragment);
  for(const block of children.slice(first,last+1))block.remove();
  // Keep the native caret *inside* the last inserted Rich Text block.
  // A detached marker between blocks left subsequent typing at a root edge.
  restoreCaret();
  return true;
}
