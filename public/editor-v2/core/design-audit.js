import {motionAuditFacts,MOTION_AUDIT_BUDGET} from './motion-audit.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';
/* Read-only draft diagnostics. A Page Model audit cannot replace a rendered
 * DOM, network, assistive-technology, or site-wide accessibility audit. */
import {findReachableNodeIds,validateHierarchy} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {effectiveAnchorId,opaqueContrast} from './accessibility.js?v=20261203-editor-functional-batch-v1';
import {VISIBILITY_DEVICES,isVisibleOnDevice} from './visibility.js?v=20261112-safe-node-children&authored-breakpoints=v1';
import {resolveNodeStyle} from './canvas-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {VIEWPORT_WIDTHS,normalizeViewportWidths} from './viewport-width.js?v=20261203-editor-save-workspace-v1';
import {contentTag,contentAttributes,contentProperties,isAuthoredContent,getPublicationContentGuidance} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {legacyImageSource,legacyImagePresentation,legacyPlayableSource} from './legacy-media-source.js?v=20261222-res013-font-registry-v2&image-ratio=v1';
import {validatedLinkHref} from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {normalizePageInteractions} from './page-interactions.js?v=20261222-res013-font-registry-v2';
import {hasPublicNodeCapability} from './capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v3';
import {normalizeCardContent} from './card-content.js?v=20261222-res013-font-registry-v2';
import {collectPageRouteLinks} from './page-reference-usages.js?v=20261231-stable-route-catalog-v4';
import {MAX_PAGE_NODE_COUNT} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';

export const DESIGN_AUDIT_LIMITS=Object.freeze({issueRows:200,modelChars:1000000,richTextParts:10000,catalogPages:1000});
const DEVICES=VISIBILITY_DEVICES;
const SHELL_ANCHORS=new Set(['public-menu','page-title','page-description','content-canvas']);
const SEVERITIES=['error','warning','info'];
const MASK_ALL=7;
const record=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const visibleText=value=>typeof value==='string'?value.trim():typeof value==='number'&&Number.isFinite(value)?String(value):'';
const nameOf=node=>(visibleText(node?.name)||visibleText(node?.type)||'Oldal').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120);
const devicesFromMask=mask=>DEVICES.filter((_,index)=>mask&(1<<index));
const px=value=>typeof value==='string'&&/^\d+(?:\.\d+)?px$/.test(value.trim())?Number.parseFloat(value):null;
const hexRgb=value=>{
  if(typeof value!=='string'||!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value))return null;
  const h=value.length===4?value.slice(1).split('').map(v=>v+v).join(''):value.slice(1);
  return `rgb(${[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).join(', ')})`;
};
function contrastPair(style){
  // Only an explicitly solid color pair; never assume a background behind
  // gradients, images, overlays, tokens, transparent paint or inheritance.
  if(style.background||style.backgroundGradient||style.backgroundImage&&style.backgroundImage!=='none'||style.filter&&style.filter!=='none'||style.mixBlendMode&&style.mixBlendMode!=='normal'||style.opacity!==undefined&&Number(style.opacity)!==1)return null;
  const foreground=hexRgb(style.color),background=hexRgb(style.backgroundColor);
  return foreground&&background?opaqueContrast(foreground,background):null;
}
function validFragment(value){
  if(typeof value!=='string'||!value.trim().startsWith('#'))return '';
  try{
    const href=validatedLinkHref(value);
    const id=decodeURIComponent(href.slice(1));
    // Only canonical anchor IDs are checked. Shell-/widget-generated IDs,
    // browser text fragments and external path/fragment links are not audited.
    return /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(id)?id:'';
  }catch{return ''}
}
function isMalformedSamePageFragment(value){
  if(typeof value!=='string')return false;
  const hash=value.indexOf('#'),route=hash<0?'':value.slice(0,hash);
  if(hash<0||route&&(!route.startsWith('/')||route.startsWith('//')))return false;
  try{return !/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(decodeURIComponent(value.slice(hash+1)))}catch{return true}
}
function excludedAnchor(id){return SHELL_ANCHORS.has(id)||id.toLowerCase()==='top'||id.startsWith('creator-')||id.startsWith('visual-')}
function validHref(value){if(typeof value!=='string'||!value.trim())return '';try{return validatedLinkHref(value)}catch{return ''}}

// Read structured inlines without recursive generic property scans; never
// follow arbitrary URLs, provider metadata, embed data, or model extensions.
function richParts(source,budget){
  const headings=[],fragments=[],invalidFragments=[];let emptyHeading=false;
  const spend=()=>{if(budget.remaining<=0){budget.incomplete=true;return false}budget.remaining--;return true};
  const inlines=children=>{
    if(!Array.isArray(children))return;
    for(const run of children){
      if(!spend())return;
      if(run?.type==='text'&&typeof run.text==='string'){
        const href=run.link?.href,fragment=validFragment(href);
        if(fragment)fragments.push(fragment);else if(isMalformedSamePageFragment(href))invalidFragments.push(true);
      }
    }
  };
  if(!Array.isArray(source?.blocks))return {headings,fragments,emptyHeading};
  for(const block of source.blocks){
    if(!spend())break;
    if(block?.type==='table'){
      for(const row of Array.isArray(block.rows)?block.rows:[]){
        if(!spend())break;
        for(const cell of Array.isArray(row?.cells)?row.cells:[]){if(!spend())break;inlines(cell?.children);if(budget.incomplete)break}
      }
    }else if(['bulleted-list','numbered-list'].includes(block?.type)){
      for(const item of Array.isArray(block.items)?block.items:[]){if(!spend())break;inlines(Array.isArray(item)?item:item?.children)}
    }else{
      if(block?.type==='heading'&&Number.isInteger(block.level)&&block.level>=1&&block.level<=6){
        headings.push(block.level);
        if(Array.isArray(block.children)&&block.children.length<=budget.remaining&&!block.children.some(run=>run?.type==='text'&&visibleText(run.text)))emptyHeading=true;
      }
      inlines(block?.children);
    }
    if(budget.incomplete)break;
  }
  return {headings,fragments,invalidFragments,emptyHeading};
}
const WIDGET_HEADING_TYPES=new Set(['support','community','gamecard','gamelist','sponsor','business','about']);
function inspectContent(node,budget){
  const authored=isAuthoredContent(node),p=authored?contentProperties(node):node.props??{},headings=[],links=[],invalidFragments=[];let emptyHeading=false;
  const addLink=value=>{const id=validFragment(value);if(id)links.push(id);else if(isMalformedSamePageFragment(value))invalidFragments.push(true)};
  if(node.type==='heading'){
    const numeric=authored?Number(contentTag(node).slice(1)):p.level;
    headings.push(Number.isInteger(numeric)&&numeric>=1&&numeric<=6?numeric:2);
    emptyHeading=!visibleText(authored?p.text??p.content??node.name:p.text??node.name)&&!contentAttributes(node)['aria-label'];
  }else if(node.type==='richtext'){
    const rich=richParts(p.richText,budget);headings.push(...rich.headings);links.push(...rich.fragments);invalidFragments.push(...rich.invalidFragments);emptyHeading=rich.emptyHeading;
  }else if(node.type==='card'&&!authored&&node.metadata?.cardContentVersion===1){
    try{const card=normalizeCardContent(p.cardContent);headings.push(3);addLink(card.actionHref)}catch{/* Invalid card renders recovery placeholder. */}
  }else if(authored&&WIDGET_HEADING_TYPES.has(node.type)){
    const parsed=typeof p.headingLevel==='string'||typeof p.headingLevel==='number'?Number(p.headingLevel):NaN,level=[2,3,4,5,6].includes(parsed)?parsed:2;
    if(visibleText(p.title))headings.push(level);
    if(Array.isArray(p.items))for(const item of p.items.slice(0,40)){
      // Widget entry headings render for these repeater types.
      if(['gamelist','sponsor','support','community'].includes(node.type)&&visibleText(item?.title))headings.push(Math.min(6,level+1));
      if(['gamelist','sponsor','support','community'].includes(node.type)&&visibleText(item?.title))addLink(item.href);
    }
    if(['gamecard','business','about'].includes(node.type)&&visibleText(p.ctaLabel))addLink(p.href);
  }else if(['button','link','submit'].includes(node.type)){
    if(authored&&node.type!=='submit')addLink(p.href);
    else if(!authored)addLink(p.url||p.href);
  }else if(authored&&['list','breadcrumb','pagination'].includes(node.type)&&Array.isArray(p.items)){
    const items=p.items.slice(0,40);
    for(let i=0;i<items.length;i++){
      const item=items[i];if(!record(item))continue;
      if(node.type==='breadcrumb'&&(i===items.length-1||!visibleText(item.text)))continue;
      if(node.type==='pagination'&&(item.current===true||!visibleText(item.text)))continue;
      addLink(item.href);
    }
  }else if(authored&&node.type==='sanci-button'&&visibleText(p.text))addLink(p.href);
  else if(authored&&node.type==='modal'&&visibleText(p.linkText))addLink(p.href);
  return {headings,fragments:[...new Set(links)],invalidFragments,emptyHeading};
}

/**
 * Static Page Model checks only, using the current draft. `complete` indicates
 * bounded rule traversal, not site/WCAG acceptance. `truncated` means some
 * bounded issue rows were omitted; totals count all emitted issues.
 * `viewportWidths` optionally uses the account's representative device widths.
 */
export function auditPageDesign(page,{viewportWidths=VIEWPORT_WIDTHS,getFormReadiness=null,pageCatalog=null}={}){
  const counts={error:0,warning:0,info:0},rows={error:[],warning:[],info:[]};let checkedNodeCount=0,complete=true,sequence=0;
  const add=(code,severity,node,mask,message,field=null)=>{
    counts[severity]++;
    if(rows[severity].length<DESIGN_AUDIT_LIMITS.issueRows)rows[severity].push({id:`design-${++sequence}`,code,severity,nodeId:node?.id??null,name:nameOf(node),message,devices:devicesFromMask(mask),field});
  };
  const finish=()=>{
    const issues=SEVERITIES.flatMap(key=>rows[key]).slice(0,DESIGN_AUDIT_LIMITS.issueRows);
    return {issues,counts,checkedNodeCount,complete,truncated:issues.length<SEVERITIES.reduce((sum,key)=>sum+counts[key],0)};
  };
  try{
    if(!record(page)||typeof page.id!=='string'||!page.id||!record(page.nodes)||validateHierarchy(page).length||Object.entries(page.nodes).some(([id,node])=>node.id!==id)){
      complete=false;add('invalid-hierarchy','error',null,0,'A lap szerkezete nem ellenőrizhető. Javítsd a modellhibát az ellenőrzés előtt.');return finish();
    }
    if(JSON.stringify(page).length>DESIGN_AUDIT_LIMITS.modelChars){complete=false;add('model-too-large','warning',null,0,'A lap túl nagy ehhez a helyi ellenőrzéshez.');return finish()}
  }catch{complete=false;add('invalid-model','error',null,0,'A lap formátuma nem ellenőrizhető.');return finish()}
  const root=page.nodes[page.rootId],widths=normalizeViewportWidths(viewportWidths),ordered=[],anchors=new Map();
  const pending=root.children.slice().reverse().map(id=>({id,parentMask:MASK_ALL}));
  while(pending.length){
    const {id,parentMask}=pending.pop(),node=page.nodes[id];let ownMask=0;
    for(let index=0;index<DEVICES.length;index++)if(isVisibleOnDevice(node,DEVICES[index]))ownMask|=1<<index;
    const mask=parentMask&ownMask;
    ordered.push({node,mask,parentMask,ownMask});
    const anchor=effectiveAnchorId(node);
    if(anchor){const list=anchors.get(anchor)||[];list.push({node,mask});anchors.set(anchor,list)}
    for(let i=node.children.length-1;i>=0;i--)pending.push({id:node.children[i],parentMask:mask});
  }
  checkedNodeCount=ordered.length;
  // Duplicate anchor IDs are a publish gate regardless of visibility, but
  // distinguish shell-reserved IDs and never include the authored raw ID.
  for(const [anchor,targets] of anchors){
    if(targets.length>1)for(const {node,mask} of targets)add('duplicate-anchor','error',node,mask,'Ugyanazt az oldalbeli azonosítót több réteg használja. Adj mindegyiknek egyedi azonosítót.','accessibility.id');
    if(SHELL_ANCHORS.has(anchor))for(const {node,mask} of targets)add('reserved-anchor','warning',node,mask,'Az azonosító ütközik a nyilvános oldal egy technikai azonosítójával.','accessibility.id');
  }
  const visibilityById=new Map(ordered.map(({node,mask})=>[node.id,mask]));
  if(pageCatalog!==null){
    const catalogIsValid=Array.isArray(pageCatalog)&&pageCatalog.length>0&&pageCatalog.length<=DESIGN_AUDIT_LIMITS.catalogPages;
    const bySlug=new Map(),pageIds=new Set();let activePageCount=0;
    if(catalogIsValid)for(const entry of pageCatalog){
      if(!record(entry)||typeof entry.id!=='string'||typeof entry.slug!=='string'||!entry.slug||!record(entry.page)||entry.page.id!==entry.id||!record(entry.page.nodes)||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)||pageIds.has(entry.id)||Object.keys(entry.page.nodes).length>MAX_PAGE_NODE_COUNT||validateHierarchy(entry.page).length||Object.entries(entry.page.nodes).some(([id,node])=>!record(node)||node.id!==id)){
        complete=false;continue;
      }
      pageIds.add(entry.id);
      if(entry.id===page.id){activePageCount++;if(entry.page!==page)complete=false}
      const values=bySlug.get(entry.slug)||[];values.push(entry);bySlug.set(entry.slug,values);
    }
    if(!catalogIsValid||activePageCount!==1||!complete){
      complete=false;add('route-catalog-unavailable','info',null,0,'A keresztoldali útvonalak/horgonyok vizsgálatához az oldalkatalógus nem teljes vagy nem egyezik az aktív piszkozattal.');
    }else{
      const routeLinks=collectPageRouteLinks(page);
      if(!routeLinks.complete){complete=false;add('route-links-unavailable','info',null,0,'A keresztoldali hivatkozások szerkezete nem vizsgálható teljesen.');}
      else for(const reference of routeLinks.references){
        const source=page.nodes[reference.sourceId],sourceMask=visibilityById.get(reference.sourceId)||0,targets=bySlug.get(reference.targetSlug)||[];
        if(!source||!sourceMask)continue;
        if(targets.length!==1){
          const code=targets.length?'ambiguous-route-page':'missing-route-page';
          add(code,targets.length?'error':'warning',source,sourceMask,targets.length?'A /p/'+reference.targetSlug+' útvonal több piszkozatoldalhoz tartozik. Javítsd az oldalútvonalat.':'A /p/'+reference.targetSlug+' céloldal nem található a webhely piszkozatoldalai között. Ellenőrizd az útvonalat.','href');
          continue;
        }
        if(!reference.targetAnchorId)continue;
        const target=targets[0].page,reachable=findReachableNodeIds(target),matching=[...reachable].map(id=>target.nodes[id]).filter(node=>effectiveAnchorId(node)===reference.targetAnchorId);
        if(!matching.length)add('missing-route-anchor','warning',source,sourceMask,'A /p/'+reference.targetSlug+' céloldalon nincs a #'+reference.targetAnchorId+' horgony. Ellenőrizd a céloldal piszkozatát.','href');
        else if(matching.length>1)add('ambiguous-route-anchor','error',source,sourceMask,'A /p/'+reference.targetSlug+' céloldalon több réteg használja a #'+reference.targetAnchorId+' horgonyt.','href');
      }
    }
  }
  const budget={remaining:DESIGN_AUDIT_LIMITS.richTextParts,incomplete:false};
  const headingOrders=DEVICES.map(()=>[]);
  const motionCounters=DEVICES.map(()=>({automatic:0,lottie:0,rive:0,filter:0})),movingAncestors=new Map();
  for(const {node,mask,parentMask,ownMask} of ordered){
    if(!hasPublicNodeCapability(node))add('unsupported-public-node','error',node,mask,'A réteg a jelenlegi nyilvános megjelenítő szerződése szerint nem publikálható. Ellenőrizd az elem típusát és tartalmi verzióját.');
    // Page-action target admission is independent of literal href links.
    if(node.interactions!=null){
      try{
        const actions=normalizePageInteractions(node.interactions,node,page.nodes);
        for(const action of actions)if(['scroll-to','jump-to-anchor'].includes(action.action)){
          const invisible=mask&~(visibilityById.get(action.targetId)||0);
          if(invisible)add('hidden-action-target','warning',node,invisible,'Az oldalművelet célrétege ezeken az eszközökön rejtett.','interactions');
        }
      }catch{add('invalid-page-action','error',node,mask,'Az oldalművelet a jelenlegi cél- vagy eseményszerződés szerint érvénytelen. Ellenőrizd a beállításait.','interactions')}
    }
    const hidden=parentMask&~ownMask;
    if(hidden)add('responsive-hidden','info',node,hidden,mask?'A réteg ezeken az eszközökön el van rejtve a modellben.':'A réteg nincs látható eszköznézetben; ellenőrizd, hogy szándékos-e.','visibility');
    if(!mask)continue;
    const dynamic=record(node.dataBindings)&&Object.keys(node.dataBindings).length>0;
    const authored=isAuthoredContent(node),p=node.props??{};
    if(dynamic)add('bound-content-not-checked','info',node,mask,'Adatforráshoz kötött réteg; a dinamikus tartalmat ez a helyi ellenőrzés nem értékeli.');
    if(!dynamic){
      if(node.type==='form'&&authored&&p.formBindingVersion===1&&typeof p.formId==='string'&&typeof getFormReadiness==='function'){
        const readiness=getFormReadiness(p.formId);
        if(!readiness||!readiness.formStatus)add('form-readiness-unverified','warning',node,mask,'A hozzárendelt űrlap publikálási állapota nem igazolt. Nyisd meg az űrlap Tartalom paneljét.','formId');
        else if(readiness.formStatus!=='published'||!Number.isSafeInteger(readiness.publishedVersion)||readiness.publishedVersion<1)add('form-not-published','error',node,mask,'A hozzárendelt űrlap még nincs használható állapotban a látogatói beküldéshez. Publikáld külön az űrlapot.','formId');
        else if(readiness.currentVersion!==readiness.publishedVersion||readiness.dirty===true)add('form-draft-ahead','warning',node,mask,'Az űrlapnak újabb piszkozata van. A látogatói beküldés a korábbi publikált űrlapverziót használja.','formId');
      }
      let guidance=null;
      if(authored){
        try{guidance=getPublicationContentGuidance(node,{pageNodes:page.nodes})}catch{complete=false;add('unreadable-content','warning',node,mask,'Az elem tartalma nem ellenőrizhető a jelenlegi formátumban.')}
        if(guidance){
          const code=node.type==='image'&&guidance.fieldKey==='alt'?'image-alt':node.type==='image'&&guidance.fieldKey==='src'?'missing-media':'publication-content';
          add(code,'error',node,mask,guidance.message,guidance.fieldKey);
        }
      }else if(node.type==='image'){
        const source=legacyImageSource(p),cfg=legacyImagePresentation(p);
        if(!source)add('missing-media','warning',node,mask,'A képnek nincs a nyilvános megjelenítőben használható forrása.','src');
        else if(!cfg.decorative&&!visibleText(cfg.alt))add('image-alt','warning',node,mask,'A képnek nincs képleírása, és nincs díszítőnek jelölve.','alt');
      }else if(['video','audio'].includes(node.type)&&!legacyPlayableSource(p))add('missing-media','warning',node,mask,'A médiaelemnek nincs a nyilvános megjelenítőben használható forrása.','src');
      // Mirror native authored/legacy link semantics and aria labels. Legacy
      // buttons without href render a <div>, not a control.
      if(['button','link','submit'].includes(node.type)){
        const control=authored?['a','button'].includes(contentTag(node)):Boolean(validHref(p.url||p.href));
        const text=authored?p.text??p.content??node.name:p.text??node.name;
        if(control&&!visibleText(text)&&!contentAttributes(node)['aria-label']&&guidance?.fieldKey!=='text')add('missing-accessible-name','warning',node,mask,'A gombnak vagy hivatkozásnak nincs látható felirata vagy akadálymentes neve.','text');
      }
      const content=inspectContent(node,budget);let missing=0,invisible=0,missingCount=0;
      if(content.emptyHeading&&guidance?.fieldKey!=='text')add('empty-heading','warning',node,mask,'Egy címsor felirat vagy akadálymentes név nélkül szerepel a követett tartalomban.','text');
      if(content.invalidFragments.length)add('invalid-anchor-link','warning',node,mask,'A hivatkozásban hibás az oldalbeli horgonyazonosító. Használj betűvel kezdődő azonosítót, amely csak betűt, számot, - vagy _ jelet tartalmaz.','href');
      for(const fragment of content.fragments){
        const targets=anchors.get(fragment);
        if(!targets){if(!excludedAnchor(fragment)){missing|=mask;missingCount++}continue}
        const targetMask=targets.reduce((combined,target)=>combined|target.mask,0);
        invisible|=mask&~targetMask;
      }
      if(missing)add('missing-anchor','warning',node,missing,`${missingCount} hivatkozási horgonyhoz nincs cél a jelenlegi Page Modelben. Ellenőrizd a hivatkozási célt.`,'href');
      if(invisible)add('hidden-anchor-target','warning',node,invisible,'A hivatkozás célrétege ezeken az eszközökön rejtett.','href');
      for(let index=0;index<DEVICES.length;index++)if(mask&(1<<index))for(const level of content.headings)headingOrders[index].push({node,level});
    }
    let widthRisk=0,contrastRisk=0,minContrast=Infinity,snapRisk=0,denseRisk=0,nestedMotion=0,rapidMotion=0,layoutMotion=0,outerMask=0;
    const ancestorMask=movingAncestors.get(node.parentId)||0;
    for(let index=0;index<DEVICES.length;index++)if(mask&(1<<index)){
      const device=DEVICES[index],style=resolveNodeStyle(node,device),minWidth=px(style.minWidth);
      const motion=motionAuditFacts(node,device,style),bit=1<<index;if(motion.automatic)motionCounters[index].automatic++;if(motion.vectorKind)motionCounters[index][motion.vectorKind]++;if(motion.filter)motionCounters[index].filter++;if(motion.outer){outerMask|=bit;if(ancestorMask&bit)nestedMotion|=bit;}if(motion.rapid)rapidMotion|=bit;if(motion.layoutRisk)layoutMotion|=bit;
      // A width alone can be shrunk by flex/max-width. Only a fixed pixel
      // minimum is a model-level risk; actual DOM clipping/scrolling is not measured.
      if(minWidth!==null&&minWidth>widths[device])widthRisk|=1<<index;
      if(style.display==='grid'&&['row dense','column dense'].includes(style.gridAutoFlow))denseRisk|=1<<index;
      if(typeof style.scrollSnapType==='string'&&style.scrollSnapType!=='none'){
        const [axis]=style.scrollSnapType.split(' '),scrollable=value=>['auto','scroll'].includes(value);
        const overflow=typeof style.overflow==='string'?style.overflow.split(/\s+/):['visible'];
        let x=style.overflowX||overflow[0],y=style.overflowY||overflow[1]||overflow[0];
        // CSS computes visible to auto when the opposite axis scrolls.
        if(x==='visible'&&['auto','scroll','hidden'].includes(y))x='auto';
        if(y==='visible'&&['auto','scroll','hidden'].includes(x))y='auto';
        if((axis==='x'&&!scrollable(x))||(axis==='y'&&!scrollable(y))||(axis==='both'&&(!scrollable(x)||!scrollable(y))))snapRisk|=1<<index;
      }
      const ratio=!dynamic&&['heading','text','button','link'].includes(node.type)?contrastPair(style):null;
      if(ratio!==null&&ratio<3){contrastRisk|=1<<index;minContrast=Math.min(minContrast,ratio)}
    }
    movingAncestors.set(node.id,(ancestorMask|outerMask)&mask);
    if(nestedMotion)add('nested-motion-risk','warning',node,nestedMotion,'A réteg és egy szülője is automatikus elmozdulást használ. Ellenőrizd az összeadódó mozgást, fókuszt és mobilnézetet.','animationName');
    if(rapidMotion)add('rapid-opacity-risk','warning',node,rapidMotion,'A kulcskockák gyors, nagy átlátszóság-változásokat ismételhetnek. Lassítsd vagy egyszerűsítsd a mozgást; ez nem villogásmérés.','motionKeyframes');
    if(layoutMotion)add('motion-layout-shift-risk','warning',node,layoutMotion,'Az automatikus háttérvideó mérete metaadat-betöltéskor változhat. Adj meg előre stabil keretméretet; ez nem mért CLS-érték.','height');
    if(snapRisk)add('scroll-snap-no-scroll','warning',node,snapRisk,'Az illesztéshez megadott görgetési tengely nem görgethető a beállított túlcsordulás alapján. Ellenőrizd a tényleges tartalmat és a billentyűzetes görgetést.','scrollSnapType');
    if(denseRisk)add('dense-grid-reading-order','info',node,denseRisk,'A sűrű rácselhelyezés vizuálisan eltérhet a valódi olvasási és fókuszsorrendtől. Ellenőrizd a billentyűzetes bejárást.','gridAutoFlow');
    if(widthRisk)add('min-width-risk','warning',node,widthRisk,'A beállított minimális szélesség nagyobb az adott előnézeti nézet szélességénél. Ellenőrizd a tényleges tördelést és görgetést.','minWidth');
    if(contrastRisk)add('solid-contrast-risk','warning',node,contrastRisk,`A beállított egyszínű előtér/háttér kontrasztaránya akár ${minContrast.toFixed(2)}:1. Ellenőrizd a tényleges megjelenítést.`,'color');
  }
  let budgetMask=0,lottieMask=0,riveMask=0,filterMask=0;for(let i=0;i<DEVICES.length;i++){if(motionCounters[i].automatic>MOTION_AUDIT_BUDGET[DEVICES[i]])budgetMask|=1<<i;if(motionCounters[i].lottie>MOTION_AUDIT_BUDGET.lottie)lottieMask|=1<<i;if(motionCounters[i].rive>MOTION_AUDIT_BUDGET.rive)riveMask|=1<<i;if(motionCounters[i].filter>MOTION_AUDIT_BUDGET.filters[DEVICES[i]])filterMask|=1<<i;}
  if(budgetMask)add('motion-work-budget','warning',null,budgetMask,'Normál mozgás esetén sok automatikus animációs réteg indulhat ezen a nézeten. Ellenőrizd a tényleges egyidejű mozgást; ez tervezési ajánlás, nem teljesítménymérés.','animationName');
  if(filterMask)add('motion-filter-budget','warning',null,filterMask,'Több dekoratív festési effekt lehet aktív, mint a megjelenítő külön effektkerete (asztali 2, tablet/mobil 1). A többlet statikusan jelenhet meg; ez nem mért teljesítményérték.','motionKeyframes');
  if(lottieMask)add('lottie-render-budget','warning',null,lottieMask,'A megjelenítő legfeljebb '+MOTION_AUDIT_BUDGET.lottie+' Lottie vektorlejátszót indít; ezen a nézeten több ilyen réteg látható. Csökkentsd a számukat vagy oszd több oldalra.','assetId');
  if(riveMask)add('rive-render-budget','warning',null,riveMask,'A megjelenítő legfeljebb '+MOTION_AUDIT_BUDGET.rive+' Rive állapotgépet indít; ezen a nézeten több ilyen réteg látható. Csökkentsd a számukat vagy oszd több oldalra.','assetId');
  // Aggregate per-node results across devices; DOM order (not CSS visual order)
  // is the relevant reading sequence. Only supported static heading sources
  // contribute, and the shell may add its own H1 or provider-generated headings.
  let noH1=0;const extraH1=new Map(),skipLevels=new Map();
  for(let index=0;index<DEVICES.length;index++){
    const order=headingOrders[index];let last=0,h1=0;
    for(const {node,level} of order){
      if(level===1&&++h1>1)extraH1.set(node.id,(extraH1.get(node.id)||0)|(1<<index));
      if(last&&level>last+1)skipLevels.set(node.id,(skipLevels.get(node.id)||0)|(1<<index));
      last=level;
    }
    if(!h1)noH1|=1<<index;
  }
  if(!budget.incomplete&&noH1)add('missing-h1','info',null,noH1,'A követett szerkesztett címsorok között nincs H1. A nyilvános oldal technikai fejléce tartalmazhat H1-et.','level');
  for(const [id,mask] of extraH1)add('multiple-h1','warning',page.nodes[id],mask,'Több H1 szerepel a követett szerkesztett címsorokban; ellenőrizd az oldal hierarchiáját.','level');
  for(const [id,mask] of skipLevels)add('heading-order','warning',page.nodes[id],mask,'A követett szerkesztett címsorok egy lefelé haladó szintet átugranak. Ellenőrizd a szemantikai hierarchiát.','level');
  if(budget.incomplete){complete=false;add('richtext-limit','info',null,0,'A Rich Text ellenőrzés elérte a helyi méretkorlátot; a jelentés részleges.')}
  return finish();
}
