import {admittedAuthoredBreakpointContext,readableAuthoredBreakpointContext} from './authored-breakpoint-security.ts';
import type {CompiledAuthoredBreakpoints} from '../../public/editor-v2/core/authored-breakpoint-registry.js';
import {normalizeContainerResponsive} from '../../public/editor-v2/core/container-responsive.js';
import {normalizePageViewTransition} from '../../public/editor-v2/core/page-view-transition.js';
import {isSanciSiteShell,sanciRouteForSlug,sanciPageRoute,SANCI_SITE_SHELL_SLUG} from '../../public/editor-v2/core/sanci-brand-routes.js';
import {validatePublicSanciShell} from '../../public/editor-v2/core/sanci-site-shell.js';
import {hasContentProfile} from '../../public/editor-v2/core/content-profiles.js';
import {validateElementContent,safePublishedMediaUrl} from '../../public/editor-v2/core/element-content.js';
import {isSupportedIcon} from '../../public/editor-v2/core/icon-options.js';
import {normalizeDividerStyle} from '../../public/editor-v2/core/decorative-elements.js';
import {normalizeCardContent} from '../../public/editor-v2/core/card-content.js';
import {normalizeCountdownContent} from '../../public/editor-v2/core/countdown-content.js';
import {normalizeSocialLinks} from '../../public/editor-v2/core/social-links.js';
import {normalizeEmbedContent} from '../../public/editor-v2/core/creator-embed.js';
import {normalizeCodeSnippet} from '../../public/editor-v2/core/code-snippet.js';
import {validateAccessibility,effectiveAnchorId} from '../../public/editor-v2/core/accessibility.js';
import {validateStateStyles} from '../../public/editor-v2/core/state-styles.js';
import {validatePageMotionKeyframes} from '../../public/editor-v2/core/motion-keyframes.js';
import {validatePageForPublication,validateElementContent as validateAuthoredElementContent} from '../../public/editor-v2/core/authored-content.js';
import {hasPublicNodeCapability} from '../../public/editor-v2/core/capability-matrix.js';
import {validateInspectorStyleContract,validateDesignControlStyles} from '../../public/editor-v2/core/inspector-style-contract.js';
import {MEDIA_ASSET_ID} from '../../public/editor-v2/core/background-asset.js';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_CHILD_REFERENCE_COUNT,hasExcessPageNodes,hasExcessPageChildReferences} from '../../public/editor-v2/core/hierarchy-limits.js';
import {isLinkedComponentInstance} from '../../public/editor-v2/core/component-instances.js';

import {validateRichTextTables} from '../../public/editor-v2/core/richtext-table-grid.js';
import {normalizeRichText} from '../../public/editor-v2/core/schema.js';

function validateNodeRichTextTables(node:any):boolean{try{if(node?.type==='richtext')validateRichTextTables(node.props?.richText);return true}catch{return false}}
// Old Page Model text nodes may not have a structured Rich Text value yet.
// Once a value is present, however, its schema envelope must be one the
// current Editor and public renderer understand. Keep block/content repair
// separate so historical but recoverable content can still be saved.
function validateNodeRichTextSchema(node:any):boolean{
 if(node?.type!=='richtext'||node.props?.richText==null)return true;
 const value=node.props.richText;
 return Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&value.schemaVersion===1&&value.type==='richtext-document');
}
// Draft Save deliberately tolerates recoverable inner-content errors so the
// author can repair them. Publish must enforce the same block, inline, mark,
// style and table schema as the Editor normalizer before snapshotting it.
function validateNodeRichTextPublishSchema(node:any):boolean{
 if(node?.type!=='richtext'||node.props?.richText==null)return true;
 try{normalizeRichText(node.props.richText);return true}catch{return false}
}

// A saved draft may intentionally contain incomplete content, unsupported
// legacy node types, or recoverable field values. It must still be one
// structurally traversable page: never persist cycles, orphan/duplicate links,
// a forged root or unrelated page records under the requested row ID.
export function validateDraftStructure(document:any,pageId:string):string|null{
 const record=(value:unknown):value is Record<string,any>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
 if(!record(document)||document.type!=='sanci-page-document'||document.schemaVersion!==1||document.activePageId!==pageId||
    !record(document.pages)||Object.keys(document.pages).length!==1||!Object.hasOwn(document.pages,pageId))return 'INVALID_EDITOR_DOCUMENT';
 const page=document.pages[pageId];
 if(!record(page)||page.id!==pageId||typeof page.rootId!=='string'||!page.rootId||!record(page.nodes))return 'INVALID_EDITOR_DOCUMENT';
 try{normalizePageViewTransition(page.metadata?.viewTransition)}catch{return 'INVALID_EDITOR_CONTENT'}
 const nodes=page.nodes;
 if(hasExcessPageNodes(nodes))return 'EDITOR_NODE_LIMIT_EXCEEDED';
 if(hasExcessPageChildReferences(nodes))return 'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED';
 let registry:CompiledAuthoredBreakpoints|undefined;try{registry=admittedAuthoredBreakpointContext(document,pageId,document.siteId)}catch(cause){return cause instanceof Error&&cause.message==='AUTHORED_BREAKPOINTS_UNAVAILABLE'?cause.message:'INVALID_EDITOR_CONTENT';}
 if(!Object.hasOwn(nodes,page.rootId)||!record(nodes[page.rootId])||nodes[page.rootId].type!=='root'||nodes[page.rootId].parentId!==null)return 'INVALID_EDITOR_HIERARCHY';
 const visited=new Set<string>(),pending=[{id:page.rootId,depth:0}];
 while(pending.length){
  const {id,depth}=pending.pop()!;
  if(visited.has(id)||depth>MAX_PAGE_HIERARCHY_DEPTH||!Object.hasOwn(nodes,id))return 'INVALID_EDITOR_HIERARCHY';
  const node=nodes[id];
  if(!record(node)||node.id!==id||typeof node.type!=='string'||!node.type||!Array.isArray(node.children)||(id!==page.rootId&&node.type==='root'))return 'INVALID_EDITOR_HIERARCHY';
  if(!validateNodeRichTextSchema(node))return 'UNSUPPORTED_RICH_TEXT_SCHEMA';
  if(!validateNodeRichTextTables(node))return 'INVALID_RICH_TEXT_TABLE';
  if(!validateDesignControlStyles(node,registry))return 'INVALID_INSPECTOR_STYLE';
  try{validateStateStyles(node,registry);normalizeContainerResponsive(node.metadata?.containerResponsive,node)}catch{return 'INVALID_EDITOR_CONTENT'}
  if(node.type==='divider'){
   const props=node.props??{};
   try{
    if(node.metadata?.decorativeVersion===1&&props.decoration&&['shape','shapeHeight','shapeFlip'].some(key=>Object.hasOwn(props.decoration,key)))normalizeDividerStyle(props.decoration);
    if(node.metadata?.contentVersion===1&&['shape','shapeHeight','shapeColor','shapeFlip'].some(key=>Object.hasOwn(props,key)))validateAuthoredElementContent(node);
   }catch{return 'INVALID_EDITOR_CONTENT'}
  }
  visited.add(id);
  for(const childId of node.children){
   if(typeof childId!=='string'||!childId||!Object.hasOwn(nodes,childId)||!record(nodes[childId])||nodes[childId].parentId!==id)return 'INVALID_EDITOR_HIERARCHY';
   pending.push({id:childId,depth:depth+1});
  }
 }
 if(visited.size!==Object.keys(nodes).length)return 'INVALID_EDITOR_HIERARCHY';
 try{validatePageMotionKeyframes(page,registry)}catch{return 'INVALID_MOTION_KEYFRAMES'}
 return null;
}

function validateScheduleConfig(config:any):boolean{
 if(!config||typeof config!=='object'||config.version!==1)return false;
 if(!['upcoming','all','next','week'].includes(config.mode))return false;
 if(!Number.isInteger(config.limit)||config.limit<1||config.limit>50)return false;
 if(!Array.isArray(config.statuses)||config.statuses.length===0||config.statuses.some((v:any)=>!['scheduled','live','completed','cancelled'].includes(v)))return false;
 if(!Array.isArray(config.platforms)||config.platforms.length>20||config.platforms.some((v:any)=>typeof v!=='string'||!v.trim()||v.trim().length>40))return false;
 if(!['asc','desc'].includes(config.order))return false;
 if(config.showArtwork!==undefined&&typeof config.showArtwork!=='boolean')return false;
 for(const key of ['showTitle','showPlatform','showTime','showEndTime','showStatus','showNotes','showLink'])if(typeof config[key]!=='boolean')return false;
 if(typeof config.emptyText!=='string'||!config.emptyText.trim()||config.emptyText.trim().length>200)return false;
 return true;
}

// Only newly authored media nodes use this content contract. Existing saved
// documents remain readable and publishable until explicitly migrated.
function validMediaSource(value:unknown):boolean{
 return Boolean(safePublishedMediaUrl(value));
}
function validateBackgroundAssets(node:any,registry?:CompiledAuthoredBreakpoints):string|null{
 for(const scope of [node.style,...(registry?.ids??["desktop","tablet","mobile"]).map(id=>node.responsive?.[id])]){
  const id=scope?.backgroundAssetId;
  if(id!==undefined&&id!==null&&id!==''&&id!=='none'&&(typeof id!=='string'||!MEDIA_ASSET_ID.test(id)))return 'INVALID_BACKGROUND_ASSET';
 }
 return null;
}
// Corrupt JSON may contain {toString:null}; Publish must reject it as content,
// never throw or turn an object into an accessible label.
function hasVisibleContentText(value:unknown):boolean{
 return typeof value==='string'?Boolean(value.trim()):typeof value==='number'&&Number.isFinite(value);
}
function validateMediaNode(node:any):string|null{
 if(node?.type==='icon'&&node.props?.iconAssetId!==undefined&&node.props.iconAssetId!==null&&node.props.iconAssetId!==''&&(typeof node.props.iconAssetId!=='string'||!MEDIA_ASSET_ID.test(node.props.iconAssetId)))return 'INVALID_ICON_ASSET';
 if(node?.type==='video'||node?.type==='audio'){
  const captions=node.props?.captionsAssetId,language=node.props?.captionsLanguage;
  const error=node.type==='video'?'INVALID_VIDEO_CAPTIONS':'INVALID_AUDIO_CAPTIONS';
  if(captions!==undefined&&captions!==null&&captions!==''&&(typeof captions!=='string'||!MEDIA_ASSET_ID.test(captions)||typeof language!=='string'||!/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language)))return error;
  if((captions===undefined||captions===null||captions==='')&&language!==undefined&&language!==null&&language!=='')return error;
 }
 if(!hasContentProfile(node,'media-v1'))return null;
 if(node.props?.assetId!==undefined&&typeof node.props.assetId==='string'&&MEDIA_ASSET_ID.test(node.props.assetId)){}else if(!validMediaSource(node.props?.src))return 'INVALID_MEDIA_SOURCE';
 if(node.type==='image'&&!node.accessibility?.decorative&&!hasVisibleContentText(node.props?.alt))return 'IMAGE_ALT_REQUIRED';
 // Keep the legacy media-v1 publication contract aligned with the Inspector's
 // supported playback modes. A hidden player must remain usable and autoplay
 // must never publish without mute consent.
 if(node.type==='audio'&&node.props?.controls===false)return 'AUDIO_CONTROLS_REQUIRED';
 if(node.type==='video'){
  const poster=node.props?.poster;
  if(!(typeof node.props?.posterAssetId==='string'&&MEDIA_ASSET_ID.test(node.props.posterAssetId))&&poster!==undefined&&poster!==null&&poster!==''&&!validMediaSource(poster))return 'INVALID_MEDIA_SOURCE';
  if(node.props?.autoplay===true&&node.props?.muted!==true)return 'VIDEO_AUTOPLAY_REQUIRES_MUTED';
  if(node.props?.controls===false&&!(node.props?.autoplay===true&&node.props?.muted===true))return 'VIDEO_CONTROLS_REQUIRED';
 }
 return null;
}
function hasPublicRendererContract(node:any):boolean{
 return hasPublicNodeCapability(node);
}

export function validatePublishDocument(document:any,pageId:string,{allowHistoricalServiceFormChildren=false,immutablePublishedRead=false}={}){const page=document?.pages?.[pageId];if(!(document&&document.type==='sanci-page-document'&&document.schemaVersion===1&&document.activePageId===pageId&&page?.id===pageId&&page.rootId&&page.nodes&&typeof page.nodes==='object'&&!Array.isArray(page.nodes)))return 'INVALID_EDITOR_DOCUMENT';try{normalizePageViewTransition(page.metadata?.viewTransition)}catch{return 'INVALID_EDITOR_CONTENT'};if(document.siteId==='site-default'&&sanciRouteForSlug(page.slug)&&!sanciPageRoute(page,document.siteId))return 'INVALID_SANCI_ROUTE_BINDING';if(hasExcessPageNodes(page.nodes))return 'EDITOR_NODE_LIMIT_EXCEEDED';if(hasExcessPageChildReferences(page.nodes))return 'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED';let registry:CompiledAuthoredBreakpoints|undefined;try{registry=(immutablePublishedRead?readableAuthoredBreakpointContext:admittedAuthoredBreakpointContext)(document,pageId,document.siteId)}catch(cause){return cause instanceof Error&&cause.message==='AUTHORED_BREAKPOINTS_UNAVAILABLE'?cause.message:'INVALID_EDITOR_CONTENT';}if(document.siteId==='site-default'&&page.slug===SANCI_SITE_SHELL_SLUG&&(!isSanciSiteShell(page,document.siteId)||!validatePublicSanciShell(page,{siteId:document.siteId,registry})))return 'INVALID_SANCI_SITE_SHELL';try{validatePageMotionKeyframes(page,registry)}catch{return 'INVALID_MOTION_KEYFRAMES'};try{validateAccessibility(page)}catch{return 'INVALID_EDITOR_ACCESSIBILITY'};try{validatePageForPublication(page,{allowHistoricalServiceFormChildren,registry})}catch{return 'INCOMPLETE_EDITOR_CONTENT'};const nodes=page.nodes;const ids=Object.keys(nodes);if(!ids.length||!nodes[page.rootId])return 'INVALID_PAGE_ROOT';const seen=new Set<string>();const anchors=new Set<string>();for(const id of ids){if(seen.has(id))return 'DUPLICATE_NODE_ID';seen.add(id);const node=nodes[id];if(!node||node.id!==id)return 'INVALID_NODE';if(!validateNodeRichTextSchema(node))return 'UNSUPPORTED_RICH_TEXT_SCHEMA';if(!validateNodeRichTextTables(node))return 'INVALID_RICH_TEXT_TABLE';if(!validateNodeRichTextPublishSchema(node))return 'INVALID_RICH_TEXT_CONTENT';if(!hasPublicRendererContract(node))return 'UNSUPPORTED_EDITOR_NODE_TYPE';if(isLinkedComponentInstance(node)&&node.component.siteId!==document.siteId)return 'COMPONENT_SITE_SCOPE_MISMATCH';try{validateAuthoredElementContent(node);validateStateStyles(node,registry);normalizeContainerResponsive(node.metadata?.containerResponsive,node)}catch{return 'INVALID_EDITOR_CONTENT'};if(!validateInspectorStyleContract(node,registry))return 'INVALID_INSPECTOR_STYLE';const backgroundError=validateBackgroundAssets(node,registry);if(backgroundError)return backgroundError;const legacyAnchor=node.accessibility?.anchorId;if(legacyAnchor&&(typeof legacyAnchor!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(legacyAnchor)))return 'INVALID_ELEMENT_ANCHOR';const anchor=effectiveAnchorId(node);if(anchor){if(anchors.has(anchor))return 'DUPLICATE_ELEMENT_ANCHOR';anchors.add(anchor)}if(hasContentProfile(node,'schedule')&&!validateScheduleConfig(node.props?.schedule))return 'INVALID_SCHEDULE_CONFIG';const mediaError=validateMediaNode(node);if(mediaError)return mediaError;if(hasContentProfile(node,'divider-v1')){try{normalizeDividerStyle(node.props?.decoration)}catch{return 'INVALID_DIVIDER_CONFIG';}}if(hasContentProfile(node,'card-v1')){try{normalizeCardContent(node.props?.cardContent)}catch{return 'INVALID_CARD_CONTENT';}}if(hasContentProfile(node,'countdown-v1')){try{normalizeCountdownContent(node.props?.countdown)}catch{return 'INVALID_COUNTDOWN_CONTENT';}}if(hasContentProfile(node,'social-v1')){try{normalizeSocialLinks(node.props?.socialLinks)}catch{return 'INVALID_SOCIAL_LINKS';}}if(hasContentProfile(node,'embed-v1')){try{normalizeEmbedContent(node.props?.embedContent)}catch{return 'INVALID_EMBED_CONTENT';}}if(hasContentProfile(node,'code-v1')){try{normalizeCodeSnippet(node.props?.codeSnippet)}catch{return 'INVALID_CODE_SNIPPET';}}if(hasContentProfile(node,'basic-v1')){if(['badge','quote'].includes(node.type)&&!hasVisibleContentText(node.props?.text))return 'EMPTY_BASIC_CONTENT';if(node.type==='icon'&&!isSupportedIcon(node.props?.icon))return 'INVALID_ICON_TYPE';}if(hasContentProfile(node,'structured-v1')){const structuredError=validateElementContent(node.type,node.props?.contentModel);if(structuredError)return structuredError;}if(id===page.rootId){if(node.parentId!==null&&node.parentId!==undefined&&node.parentId!=='')return 'INVALID_ROOT_PARENT'}else{if(typeof node.parentId!=='string'||!nodes[node.parentId])return 'INVALID_NODE_PARENT';const parent=nodes[node.parentId];if(!Array.isArray(parent.children)||!parent.children.includes(id))return 'INVALID_PARENT_CHILD_LINK'}}for(const id of ids){const node=nodes[id];for(const childId of Array.isArray(node.children)?node.children:[]){if(!nodes[childId]||nodes[childId].parentId!==id)return 'INVALID_CHILD_LINK'}}const visited=new Set<string>();const pending:{id:string;depth:number}[]=[{id:page.rootId,depth:0}];while(pending.length){const current=pending.pop()!;if(visited.has(current.id)||current.depth>MAX_PAGE_HIERARCHY_DEPTH)return 'INVALID_HIERARCHY';visited.add(current.id);const children=Array.isArray(nodes[current.id].children)?nodes[current.id].children:[];for(let index=children.length-1;index>=0;index--)pending.push({id:children[index],depth:current.depth+1})}if(visited.size!==ids.length)return 'INVALID_HIERARCHY';return null}
