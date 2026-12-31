/*
 * Page-scoped literal Find/Replace. The preview is read-only and produces
 * canonical command payloads; the caller must rebuild it from the live page
 * immediately before an atomic executeBatch, never mutate the Page Model here.
 */
import {createDocument,getNode,normalizeRichText} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {validateHierarchy,assertValidEditorDocument} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {AUTHORED_TABLE_LIMITS,CONTENT_FIELDS,isAuthoredContent,normalizeContentField,validateElementContent as validateAuthoredContent} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {isStructuredType,normalizeElementContent as normalizeStructuredContent} from './element-content.js?v=20261222-res013-font-registry-v2';
import {LAYOUT_TYPES} from './layout-types.js?v=20261203-editor-functional-batch-v1';

export const TEXT_REPLACE_LIMITS=Object.freeze({
  searchLength:256,replacementLength:2000,matchCount:5000,actionCount:1000,
  plainTextLength:20000,richTextLength:120000,layerNameLength:500,pageBytes:180000,previewLength:160
});
const PLAIN_TYPES=new Set(['heading','text','button','link']);
// Explicit static content paths only. Never infer searchable data from arbitrary
// string props: a provider identifier, binding, URL, or user-supplied code must
// not become a replace target merely because it is a string.
const AUTHORED_SEARCH_TYPES=new Set(['quote','badge','image','tooltip','breadcrumb','list','table','tabs','accordion','dropdown','gallery','carousel']);
const SEARCHABLE_TEXT_TYPES=new Set(['text','textarea']);
const LEGACY_STRUCTURED_FIELDS=Object.freeze({
  tabs:{label:120,content:3000},accordion:{label:120,content:3000},
  gallery:{alt:250,caption:500},carousel:{label:120,content:3000,alt:250}
});
const record=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const escaped=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const utf8Length=value=>new TextEncoder().encode(JSON.stringify(value)).length;
const truncated=(value,max=TEXT_REPLACE_LIMITS.previewLength)=>value.length>max?value.slice(0,max-1)+'…':value;

// Normalizing legacy Rich Text must not silently alter metadata/styles/link
// attributes unrelated to this operation. Key order is not content.
function sameModelValue(a,b){
  const stack=[[a,b]];
  while(stack.length){
    const [left,right]=stack.pop();
    if(left===right)continue;
    if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
    const keys=Object.keys(left),other=Object.keys(right);
    if(keys.length!==other.length)return false;
    for(const key of keys){
      if(!Object.hasOwn(right,key))return false;
      stack.push([left[key],right[key]]);
    }
  }
  return true;
}

function sample(value,index){
  const max=TEXT_REPLACE_LIMITS.previewLength;
  const start=Math.max(0,index-36);
  const end=Math.min(value.length,start+Math.max(1,max-2));
  // A short window keeps the match visible even far into a long text node.
  return (start?'…':'')+value.slice(start,end)+(end<value.length?'…':'');
}

const WORD_CHARACTER=/[\p{L}\p{N}\p{M}\p{Pc}]/u;
const lastCharacter=value=>Array.from(value.slice(-2)).at(-1)||'';
const firstCharacter=value=>{const code=value.codePointAt(0);return code===undefined?'':String.fromCodePoint(code)};
function findLiteral(value,matcher,replacement,maxLength,budget,{previous='',following=''}={}){
  matcher.lastIndex=0;
  let match,count=0,changes=0,projected=value.length,last=0,firstIndex=-1;
  const spans=[];
  while((match=matcher.exec(value))){
    if(budget.wholeWord){
      const end=match.index+match[0].length;
      const before=match.index?lastCharacter(value.slice(Math.max(0,match.index-2),match.index)):lastCharacter(previous);
      const after=end<value.length?firstCharacter(value.slice(end,end+2)):firstCharacter(following);
      if(WORD_CHARACTER.test(before)||WORD_CHARACTER.test(after))continue;
    }
    if(firstIndex<0)firstIndex=match.index;
    if(++budget.count>TEXT_REPLACE_LIMITS.matchCount)throw new Error('Túl sok találat; szűkítsd a keresést (legfeljebb 5000 találat).');
    count++;
    if(match[0]!==replacement){
      changes++;
      projected+=replacement.length-match[0].length;
      spans.push([match.index,match[0].length]);
    }
  }
  if(!count)return {count:0,changes:0,value};
  // Do not allocate a huge result and truncate authored content. A match can
  // be reported as invalid without producing an executable command.
  const index=spans[0]?.[0]??firstIndex;
  const before=sample(value,index);
  if(projected>maxLength)return {count,changes,invalid:true,before,after:before};
  if(!changes)return {count,changes,value,before,after:before};
  const parts=[];
  for(const [offset,length] of spans){
    parts.push(value.slice(last,offset),replacement);
    last=offset+length;
  }
  parts.push(value.slice(last));
  const result=parts.join('');
  return {count,changes,value:result,before,after:sample(result,index)};
}

// Every canonical inline array is visited independently. No matching across
// style boundaries, table cells, hard block boundaries, or list items.
function inlineCollections(document){
  if(!Array.isArray(document?.blocks))return [];
  const arrays=[];
  for(const block of document.blocks){
    if(block?.type==='table'){
      for(const row of Array.isArray(block.rows)?block.rows:[])for(const cell of Array.isArray(row?.cells)?row.cells:[])if(Array.isArray(cell?.children))arrays.push(cell.children);
    }else if(block?.type==='bulleted-list'||block?.type==='numbered-list'){
      for(const item of Array.isArray(block.items)?block.items:[]){
        const children=Array.isArray(item)?item:item?.children;
        if(Array.isArray(children))arrays.push(children);
      }
    }else if(Array.isArray(block?.children))arrays.push(block.children);
  }
  return arrays;
}

function plainPlan(node,matcher,replacement,budget){
  const value=node.props?.text??node.props?.content??node.name??'';
  if(typeof value!=='string')return null;
  const found=findLiteral(value,matcher,replacement,TEXT_REPLACE_LIMITS.plainTextLength,budget);
  if(!found.count)return null;
  if(found.invalid)return {...found,reason:'A szöveg túl hosszú lenne (legfeljebb 20 000 karakter).'};
  if(!found.changes)return found;
  const props={...node.props,text:found.value,content:found.value};
  try{validateAuthoredContent({...node,props})}catch{
    return {...found,invalid:true,reason:'A csere nem felel meg az elem tartalomszerződésének.'};
  }
  return {...found,props,action:{type:'element.content.set',payload:{nodeId:node.id,content:found.value}}};
}
function richPlan(node,matcher,replacement,budget){
  const source=node.props?.richText;
  const arrays=inlineCollections(source);
  let count=0,changes=0,projected=0,first=null,invalid=false;
  const patches=[];
  for(const inlines of arrays){
    // Neighboring runs form one visual word even when marks or links differ.
    // Matching still never replaces across run, list item or table cell boundaries.
    let previous='',following='';const rightContext=new Array(inlines.length);
    for(let i=inlines.length-1;i>=0;i--){rightContext[i]=following;const run=inlines[i];if(run?.type!=='text'||typeof run.text!=='string')following='';else if(run.text)following=firstCharacter(run.text)}
    for(let i=0;i<inlines.length;i++){
      const run=inlines[i];
      if(run?.type!=='text'||typeof run.text!=='string'){previous='';continue}
      const found=findLiteral(run.text,matcher,replacement,TEXT_REPLACE_LIMITS.richTextLength,budget,{previous,following:rightContext[i]});
      if(run.text)previous=lastCharacter(run.text);
      projected+=(found.value??run.text).length;
      count+=found.count;changes+=found.changes;
      if(found.count&&(!first||found.changes&&!first.changes))first=found;
      if(found.invalid)invalid=true;
      if(found.changes)patches.push(found.value);
      else patches.push(null);
    }
  }
  if(!count)return null;
  const summary={count,changes,before:first.before,after:first.after};
  if(invalid||projected>TEXT_REPLACE_LIMITS.richTextLength)return {...summary,invalid:true,reason:'A Rich Text tartalom túl hosszú lenne.'};
  if(!changes)return summary;
  try{
    // Commands use normalizeRichText. Require its source normalization to
    // preserve everything except key order before allowing bulk replacement.
    const normalized=normalizeRichText(source);
    if(!sameModelValue(source,normalized))throw new Error('Non-canonical source');
    let index=0;
    for(const inlines of inlineCollections(normalized))for(const run of inlines){
      if(run?.type!=='text'||typeof run.text!=='string')continue;
      const value=patches[index++];
      if(value!==null)run.text=value;
    }
    const document=normalizeRichText(normalized);
    return {...summary,props:{...node.props,richText:document},action:{type:'richtext.content.set',payload:{nodeId:node.id,document}}};
  }catch{
    return {...summary,invalid:true,reason:'A Rich Text tartalma előbb egyedi helyreállítást igényel.'};
  }
}

// A slot holds a canonical field definition or the explicit legacy limit.
// Record the precise path for the preview without touching foreign metadata.
function authoredSlots(node){
  const slots=[],props=node.props??{};
  for(const definition of CONTENT_FIELDS[node.type]??[]){
    const value=props[definition.key];
    if(SEARCHABLE_TEXT_TYPES.has(definition.type)&&typeof value==='string'){
      slots.push({path:[definition.key],label:definition.label,value,max:definition.max??2048});
    }else if(definition.type==='repeater'&&Array.isArray(value)){
      for(let index=0;index<value.length;index++){
        const item=value[index];
        if(!record(item))continue;
        for(const child of definition.itemFields){
          if(SEARCHABLE_TEXT_TYPES.has(child.type)&&typeof item[child.key]==='string'){
            slots.push({path:[definition.key,index,child.key],label:`${index+1}. elem / ${child.label}`,value:item[child.key],max:child.max??2048});
          }
        }
      }
    }else if(definition.type==='table'&&Array.isArray(value)){
      for(let row=0;row<value.length;row++)if(Array.isArray(value[row]))for(let col=0;col<value[row].length;col++)if(typeof value[row][col]==='string'){
        slots.push({path:[definition.key,row,col],label:`${row+1}. sor / ${col+1}. oszlop`,value:value[row][col],max:AUTHORED_TABLE_LIMITS.cellCharacters});
      }
    }
  }
  return slots;
}
function legacyStructuredSlots(node){
  const slots=[],model=node.props?.contentModel;
  if(!record(model)||model.version!==1)return slots;
  const slot=(path,label,value,max)=>{if(typeof value==='string')slots.push({path:['contentModel',...path],label,value,max})};
  if(node.type==='table'){
    slot(['caption'],'Táblázat címe',model.caption,500);
    if(Array.isArray(model.rows))for(let row=0;row<model.rows.length;row++)if(Array.isArray(model.rows[row]))for(let col=0;col<model.rows[row].length;col++)
      slot(['rows',row,col],`${row+1}. sor / ${col+1}. oszlop`,model.rows[row][col],500);
  }else if(Array.isArray(model.items)){
    for(let i=0;i<model.items.length;i++){
      const item=model.items[i];
      if(node.type==='list')slot(['items',i],`${i+1}. listaelem`,item,800);
      else if(record(item))for(const [key,max] of Object.entries(LEGACY_STRUCTURED_FIELDS[node.type]??{}))
        slot(['items',i,key],`${i+1}. elem / ${{label:'Cím',content:'Tartalom',alt:'Képleírás',caption:'Képaláírás'}[key]}`,item[key],max);
    }
  }
  return slots;
}
function structuredPlan(node,matcher,replacement,budget){
  const authored=isAuthoredContent(node)&&AUTHORED_SEARCH_TYPES.has(node.type);
  const legacy=!authored&&node.metadata?.structuredContentVersion===1&&isStructuredType(node.type);
  if(!authored&&!legacy)return null;
  const slots=authored?authoredSlots(node):legacyStructuredSlots(node);
  let count=0,changes=0,invalid=false,first=null;
  const patches=[],fields=[];
  for(const slot of slots){
    const found=findLiteral(slot.value,matcher,replacement,slot.max,budget);
    if(!found.count)continue;
    count+=found.count;changes+=found.changes;
    if(!first||found.changes&&!first.changes)first=found;
    if(found.invalid)invalid=true;
    fields.push({label:slot.label,count:found.count,before:found.before,after:found.after});
    if(found.changes&&!found.invalid)patches.push([slot.path,found.value]);
  }
  if(!count)return null;
  const summary={count,changes,before:first.before,after:first.after,fields};
  if(invalid)return {...summary,invalid:true,reason:'Legalább egy tartalommező túllépné a megengedett hosszt.'};
  if(!changes)return summary;
  try{
    const props=structuredClone(node.props);
    // Keep the entire node atomic. A malformed legacy model requires explicit
    // repair; neither its normalizer nor a replacement may discard content.
    if(legacy&&!sameModelValue(props.contentModel,normalizeStructuredContent(node.type,props.contentModel)))throw new Error('Legacy repair required');
    for(const [path,value] of patches){
      let target=props;
      for(const key of path.slice(0,-1))target=target[key];
      target[path.at(-1)]=value;
    }
    if(authored){
      // Check just the touched top-level values for lossless normalization.
      for(const key of new Set(patches.map(([path])=>path[0]))){
        const definition=CONTENT_FIELDS[node.type].find(field=>field.key===key);
        if(!sameModelValue(props[key],normalizeContentField(definition,props[key])))throw new Error('Non-canonical field');
      }
      validateAuthoredContent({...node,props});
    }else if(!sameModelValue(props.contentModel,normalizeStructuredContent(node.type,props.contentModel)))throw new Error('Non-canonical model');
    return {...summary,props,action:{type:'element.update',payload:{nodeId:node.id,patch:{props}}}};
  }catch{return {...summary,invalid:true,reason:'A strukturált tartalom előbb egyedi helyreállítást igényel.'};}
}

// Some legacy renderers consume the name as a text fallback or a native
// brand decoration selector. A bulk rename must not silently change those.
const LEGACY_BRAND_TYPES=new Set(['live','twitch','youtube','tiktok','discord','streamcount','followers','subs','vod','support','community','gamecard','gamelist']);
const LEGACY_NAME_INDEPENDENT_TYPES=new Set(['image','video','audio','icon','divider','spacer','badge','quote','schedule']);
const VERSIONED_NAME_INDEPENDENT=Object.freeze({code:'codeSnippetVersion',embed:'embedContentVersion',social:'socialLinksVersion',countdown:'countdownVersion',card:'cardContentVersion'});
const NATIVE_SCOPE_NAME=/^SANCI (?:DARK DEPTH · |V4 \| )/;
function layerNameAffectsPresentation(node,nextName,{nativeScope,managed}){
  const p=node.props??{};
  if((nativeScope&&['section','button','video'].includes(node.type))||(node.type==='section'&&NATIVE_SCOPE_NAME.test(nextName)))return true;
  if(isAuthoredContent(node)){
    if(node.type==='form')return typeof p.ariaLabel!=='string'||!p.ariaLabel.trim();
    if(['heading','text','button','link','badge','quote'].includes(node.type))return p.text==null&&p.content==null;
    // Rich Text without a document uses a legacy textual fallback.
    if(node.type==='richtext')return !p.richText&&p.text==null;
    return false;
  }
  if(LEGACY_BRAND_TYPES.has(node.type))return Boolean(p.text&&(p.text===node.name||p.text===nextName));
  if(LEGACY_NAME_INDEPENDENT_TYPES.has(node.type))return false;
  if(node.type==='richtext'&&p.richText)return false;
  if(isStructuredType(node.type)&&p.contentModel)return false;
  if(Object.hasOwn(VERSIONED_NAME_INDEPENDENT,node.type)&&node.metadata?.[VERSIONED_NAME_INDEPENDENT[node.type]]===1)return false;
  if(managed&&LAYOUT_TYPES.includes(node.type))return false;
  // Unmanaged containers may expose their name when all children are hidden.
  // Unknown legacy types are also conservatively treated as text fallbacks.
  return p.text==null;
}

function layerNamePlan(node,matcher,replacement,budget,context){
  if(typeof node.name!=='string')return null;
  const found=findLiteral(node.name,matcher,replacement,TEXT_REPLACE_LIMITS.layerNameLength,budget);
  if(!found.count)return null;
  if(found.invalid)return {...found,reason:'A rétegnév legfeljebb 500 karakter lehet.'};
  if(!found.changes)return found;
  if(!found.value.trim()||found.value!==found.value.trim()||/[\u0000-\u001f\u007f]/.test(found.value))return {...found,invalid:true,reason:'A rétegnév nem lehet üres, vezérlőkarakteres, illetve nem kezdődhet vagy végződhet szóközzel.'};
  if(layerNameAffectsPresentation(node,found.value,context))return {...found,invalid:true,reason:'Ez a rétegnév tartalmi vagy megjelenítési szerepet is betölt. Ellenőrizd és módosítsd egyenként.'};
  return {...found,nodePatch:{name:found.value},action:{type:'element.update',payload:{nodeId:node.id,patch:{name:found.value}}}};
}

/**
 * @param {object} page Current canonical Page Model.
 * @param {{search:string,replacement?:string,caseSensitive?:boolean,wholeWord?:boolean,target?:'content'|'names',selectionIds?:string[]|null}} options
 * selectionIds null searches the current page; otherwise searches the selected
 * roots and descendants exactly once. Content mode only visits supported static
 * fields; names mode only edits non-root layer names. Neither mode edits hrefs,
 * metadata, data sources or embeds.
 */
export function planPageTextReplace(page,{search,replacement='',caseSensitive=false,wholeWord=false,target='content',selectionIds=null}={}){
  if(typeof search!=='string'||!search.length||search.length>TEXT_REPLACE_LIMITS.searchLength)throw new Error('A keresett szöveg 1–256 karakter legyen.');
  if(typeof replacement!=='string'||replacement.length>TEXT_REPLACE_LIMITS.replacementLength)throw new Error('A csere szövege legfeljebb 2000 karakter lehet.');
  if(typeof caseSensitive!=='boolean'||typeof wholeWord!=='boolean')throw new Error('Érvénytelen keresési beállítás.');
  if(!['content','names'].includes(target))throw new Error('Érvénytelen keresési cél.');
  if(!record(page)||typeof page.id!=='string'||!page.id||!record(page.nodes)||validateHierarchy(page).length||Object.entries(page.nodes).some(([id,node])=>node.id!==id))throw new Error('A lap szerkezete nem érvényes; a keresés nem indítható.');
  // The actual server enforces the 180k UTF-8 envelope on Save/Publish. The
  // read-only planner additionally rejects extremely large unpersisted input.
  if(utf8Length(page)>1000000)throw new Error('A lap túl nagy a biztonságos szövegcseréhez.');
  if(selectionIds!==null&&(!Array.isArray(selectionIds)||selectionIds.length>TEXT_REPLACE_LIMITS.actionCount||selectionIds.some(id=>!getNode(page,id))))throw new Error('A kijelölt réteg már nem elérhető.');
  const selection=selectionIds===null?null:new Set(selectionIds);
  const matcher=new RegExp(escaped(search),caseSensitive?'gu':'giu');
  const budget={count:0,wholeWord},results=[],actions=[],nextNodes={...page.nodes};
  let changeCount=0,blockedCount=0,blockedNodeCount=0,unchangedCount=0;
  const nativeScope=target==='names'&&Object.values(page.nodes).some(node=>node.type==='section'&&NATIVE_SCOPE_NAME.test(node.name??''));
  const stack=[{id:page.rootId,selected:selection===null,locked:false,managed:false}];
  while(stack.length){
    const item=stack.pop(),node=getNode(page,item.id);
    const selected=item.selected||selection?.has(item.id);
    const locked=item.locked||Boolean(node.locked);
    const managed=item.managed||isAuthoredContent(node)||(LAYOUT_TYPES.includes(node.type)&&node.metadata?.layoutVersion===1);
    for(let i=node.children.length-1;i>=0;i--)stack.push({id:node.children[i],selected,locked,managed});
    if(!selected)continue;
    const found=target==='names'?(node.id===page.rootId?null:layerNamePlan(node,matcher,replacement,budget,{nativeScope,managed})):node.type==='richtext'?richPlan(node,matcher,replacement,budget):PLAIN_TYPES.has(node.type)?plainPlan(node,matcher,replacement,budget):structuredPlan(node,matcher,replacement,budget);
    if(!found)continue;
    let status='ready',reason='';
    if(!found.changes){status='unchanged';reason='A szöveg változatlan marad.';unchangedCount+=found.count;}
    else if(locked){status='locked';reason='Zárolt elem vagy zárolt szülő.';}
    else if(target==='content'&&node.dataBindings&&Object.keys(node.dataBindings).length){status='invalid';reason='Adatforráshoz kötött elem; a szövege egyenként szerkeszthető.';}
    else if(found.invalid||!found.action){status='invalid';reason=found.reason||'A tartalom nem módosítható.';}
    if(status==='ready'){
      actions.push(found.action);
      changeCount+=found.changes;unchangedCount+=found.count-found.changes;
      nextNodes[node.id]={...node,...(found.nodePatch??{props:found.props})};
    }else if(status!=='unchanged'){
      blockedCount+=found.count;blockedNodeCount++;
    }
    results.push({nodeId:node.id,name:truncated(typeof node.name==='string'?node.name:node.type,120),type:node.type,count:found.count,
      before:found.before,after:found.after,...(found.fields?{fields:found.fields}:{}),status,reason});
  }
  if(actions.length>TEXT_REPLACE_LIMITS.actionCount)throw new Error('Túl sok módosítandó elem; szűkítsd a keresést.');
  if(actions.length){
    const candidate=createDocument({...page,nodes:nextNodes});
    if(utf8Length(candidate)>TEXT_REPLACE_LIMITS.pageBytes)throw new Error('A csere után a lap meghaladná a 180 KB-os mentési korlátot.');
    // Use the canonical command validator rather than a parallel model schema.
    try{assertValidEditorDocument(candidate)}catch{throw new Error('A csere után a lap nem felelne meg a szerkesztő tartalmi ellenőrzésének.');}
  }
  return {results,actions,matchCount:budget.count,changeCount,changedNodeCount:actions.length,blockedCount,blockedNodeCount,unchangedCount};
}
