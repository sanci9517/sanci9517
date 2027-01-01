import {bindProjectedAuthoredViewport,authoredViewportAtWidth} from '../editor-v2/core/authored-breakpoint-viewport.js';
import {authoredScheduleForeground,authoredScheduleSurface} from '../editor-v2/core/schedule-presentation.js?v=20261229-w15-list-v1&schedule=day-layout-v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&twitch-adaptive=v7&authored-breakpoints=v1';
import {mountLottieVectors} from '../editor-v2/core/lottie-vector-runtime.js?v=20261222-res013-font-registry-v2&yts=L&retry=edt042-v2&authored-breakpoints=v1';
import {mountRiveVectors} from '../editor-v2/core/rive-runtime.js?v=20261226-rive-v1&yts=L&retry=edt042-v2&authored-breakpoints=v1';
import {createSanciRouteArrival} from './sanci-route-arrival.js?v=20261225-sanci-arrival-v1';
import {siteMotionPolicy,visitorMotionTokens} from '../editor-v2/core/site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {containerResponsiveAttributes} from '../editor-v2/core/container-responsive.js?v=20261222-res013-font-registry-v2&yts=L';
import {readHydrationJson} from './page-hydration.js?v=20261222-hydration-v1';
import {stretchedLinkAttributes} from '../editor-v2/core/stretched-link.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {sanciRouteForSlug,sanciRouteForPath,sanciPageRoute,isSanciSiteShell,SANCI_SITE_SHELL_SLUG} from '../editor-v2/core/sanci-brand-routes.js?v=20261205-route-shell-v1';
import {validatePublicSanciShell,activateSanciSiteShell,applySanciShellCurrentRoute} from '../editor-v2/core/sanci-site-shell.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {activateTwitchChats} from '../editor-v2/core/authored-twitch-chat.js?v=20261205-public-parity-v1&twitch-consent=v1&twitch-adaptive=v7';
import {activateCommunityStates} from '../editor-v2/core/authored-community-state.js?v=20261205-public-parity-v1&visitor-mode=v1';
import {activateTwitchFeeds} from '../editor-v2/core/authored-twitch-feed.js?v=20261205-public-parity-v1&visitor-mode=v1';
import {activateYoutubeFeeds} from '../editor-v2/core/authored-youtube-feed.js?v=20261222-res013-font-registry-v2&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&twitch-adaptive=v7&yts=L';
import {activateLiveContent} from '../editor-v2/core/authored-live-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1';
/* Sanci9517 canonical public Page Model renderer — Editor v2 compatible. */
import {MAX_FORM_EMAIL_LENGTH,validHttpUrlFieldValue,validPhoneFieldValue,validEmailFieldValue} from "../editor-v2/core/form-field-validation.js?v=20261203-editor-components-responsive-v2";
import {hasFormCondition,evaluateFormFieldVisibility} from "../editor-v2/core/form-conditions.js?v=20261222-res013-font-registry-v2";
import {VIEWPORT_WIDTHS,MIN_PREVIEW_WIDTH,MAX_PREVIEW_WIDTH,deviceForViewportWidth,normalizePreviewWidth,PREVIEW_HEIGHTS,PREVIEW_DEVICE_LABELS,PREVIEW_DEVICE_PRESETS,previewDimensions,comparisonViewports,previewWidthsFromParams,previewHeightsFromParams} from "../editor-v2/core/viewport-width.js?v=20261230-editor-compare-dimensions-v1";
import { resolveNodeStyle, STYLE_MAP, needsRelativeOffsetPosition, legacyBackgroundColor, safeCssText, textPresentationStyle } from "../editor-v2/core/canvas-engine.js?v=20261223-d06-root-layout-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1";
import {hasAuthoredParityStyle,authoredHeadingUsesInheritedPresentation,parityComputedValue,validParityContentWidth,PUBLIC_PARITY_STYLE_KEYS,PUBLIC_PARITY_AUTHORED_STYLE_KEYS} from "../editor-v2/core/structure-diagnostics.js?v=20261224-editor-d06-parity-style-catalog-v2&d06-manual-repair=v1&inherited-heading=v2&authored-breakpoints=v1";
import {mountPublishedSvgDraw} from '../editor-v2/core/svg-line-draw.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {mountPublishedTextReveal} from '../editor-v2/core/text-reveal.js?v=20261222-res013-font-registry-v2&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import { isAllowlistedMotionStyle, motionTriggerForStyle } from "../editor-v2/core/motion-style.js?v=20261205-motion-components-v1&yts=L";
import {resolveMotionKeyframes,mountPublishedMotionKeyframes} from "../editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1";
import {richTextTableGrid,MAX_RICH_TEXT_TABLE_CELLS,MAX_RICH_TEXT_TABLE_ROWS,MAX_RICH_TEXT_TABLE_COLUMNS} from '../editor-v2/core/richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';
import { fontFamilyStack, isFontFamily, collectFontAssetIds, mediaFontFaceRule, normalizeMediaFontFace } from "../editor-v2/core/font-registry.js?v=20261222-res013-font-registry-v4";
import { resolveRichTextLinkTarget } from "../editor-v2/core/richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L";
import { LAYOUT_TYPES, isRenderManagedLayout } from "../editor-v2/core/layout-presets.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1";
import {isStructuredType,renderElementContent,activateStructuredContent,safeMediaUrl,safePublishedMediaUrl} from "../editor-v2/core/element-content.js?v=20261222-res013-font-registry-v2";
import {legacyImageSource,legacyResponsiveImageSources,responsiveImageCandidates,legacyPlayableSource,legacyPlaybackSettings,legacyImagePresentation,legacyImageCaption,applyReducedMotionVideoPlayback} from "../editor-v2/core/legacy-media-source.js?v=20261222-res013-font-registry-v2&responsive-srcset=v2";
import {iconById} from "../editor-v2/core/icon-options.js";
import {mediaPath} from "../editor-v2/core/media-path.js?v=20261214-creator-media-v1";
import {dividerShapeHtml,normalizeDividerStyle} from "../editor-v2/core/decorative-elements.js?v=20261222-res013-font-registry-v2&yts=L";
import {normalizeCardContent,cardImageSrc} from "../editor-v2/core/card-content.js?v=20261222-res013-font-registry-v2";
import {renderCountdownContent,activateCountdowns} from "../editor-v2/core/countdown-content.js?v=20261116-countdown-malformed-text-fallback-v1";
import {renderSocialLinksHtml} from "../editor-v2/core/social-links.js";
import {renderEmbedHtml,activateEmbeds,readTwitchSessionConsent,activateTwitchSiteConsent} from "../editor-v2/core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7";
import {renderCodeSnippet,activateCodeBlocks} from "../editor-v2/core/code-snippet.js";
import {isAuthoredContent,CONTENT_TYPES,contentTag,contentAttributes,authoredNodeHtml,initContentInteractions,emitAcceptedPublicFormSubmission} from "../editor-v2/core/authored-content.js?v=20261224-d06-icon-media-v1&private-draft-media=v2&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&private-lightbox=v1&authored-breakpoints=v1&dropdown-escape=v1";
import {defaultTokens,applyTokenVariables} from "../editor-v2/core/design-tokens.js?v=20261222-res013-font-registry-v2&yts=L";
import {isVisibleOnDevice,collectVisibleDescendants,safeNodeChildIds} from "../editor-v2/core/visibility.js?v=20261112-safe-node-children&authored-breakpoints=v1";
import {applyStateStyles,hasStateStyles} from "../editor-v2/core/state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1";
import {currentBudapestDate,currentBudapestMonday,shiftScheduleWeek,renderScheduleWeek,weekScheduleDays,scheduleCalendarFile} from "../editor-v2/core/schedule-week.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1";
import {scheduleUsesDayPicker,normalizeScheduleConfig} from "../editor-v2/core/schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1";
import {scheduleSourceKey as scheduleKey,fetchPublicSchedule,renderScheduleList} from "../editor-v2/core/domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1";
import {backgroundImageValue,legacyBackgroundCompound,MEDIA_ASSET_ID} from "../editor-v2/core/background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1";
import {decorateSanciShowcase} from "./sanci-showcase.js?v=20261116-home-live-artwork-v1";
import {decorateSanciNative,appendSanciSchedulePick,isSanciClipSource} from "./sanci-native-polish.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1";
(()=>{
 const reducedMotionQuery=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 let currentAuthorMotionPolicy='system';const prefersReducedMotion=()=>reducedMotionQuery?.matches===true||currentAuthorMotionPolicy==='static';
 // Draft preview may show authenticated assets without granting public access
 // to media that has not yet passed the separate Publish gate.
 const creatorSnapshot=document.body.dataset.creatorSnapshot==='1';
 const previewMedia = creatorSnapshot?document.body.dataset.creatorDraft==='1':new URL(location.href).searchParams.get('preview')==='1';
 const sanciArrival=createSanciRouteArrival({preview:previewMedia||creatorSnapshot,reducedQuery:reducedMotionQuery});
 // Only the Worker-issued exact draft envelope can opt authored media into
 // the authenticated route. Public snapshots never use this path.
 const privateDraftMedia=previewMedia&&!creatorSnapshot&&Boolean(document.querySelector('meta[name="sanci-draft-page-id"]')?.content)&&/^[a-f0-9]{64}$/.test(document.querySelector('meta[name="sanci-draft-binding"]')?.content||'');
 const creatorPreviewScope=creatorSnapshot&&previewMedia
   ?location.pathname.match(/^(\/creator\/[a-z0-9-]+)\/preview$/)?.[1]
   :null;
 const creatorPublicScope=creatorSnapshot&&!previewMedia
   ?document.body.dataset.creatorMedia?.match(/^(\/creator\/[a-z0-9-]+)\/published-media\/$/)?.[1]
   :null;
 function fetchScopedSchedule(config,week){
   if(!creatorSnapshot)return fetchPublicSchedule(config,week);
   const scope=creatorPreviewScope||creatorPublicScope;
   if(!scope)return Promise.resolve([]);
   const endpoint=scope+(creatorPreviewScope?"/editor-schedule":"/published-schedule");
   return fetchPublicSchedule(config,week,{fetchImpl:(input,options)=>{
     const query=new URL(input,location.href).search;
     return fetch(endpoint+query,{...options,credentials:creatorPreviewScope?'same-origin':'omit'});
   }});
 }
 function scheduleArtworkPaths(html){
   return creatorPreviewScope
     ?html.replace(/src="\/media\/([0-9a-f-]{36})"/g,`src="${creatorPreviewScope}/media?id=$1"`)
     :html;
 }
 const esc=v=>{const text=v===null||v===undefined||typeof v==='object'?'':String(v);return text.replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))};
 const safeUrl=v=>{const raw=previewMedia?safeMediaUrl(v):safePublishedMediaUrl(v);if(!raw)return '';try{return new URL(raw,location.origin).href}catch{return''}};
 const safeRichUrl=v=>{const raw=typeof v==='string'?v.trim():'';if(!raw||/[\u0000-\u001f\u007f\\]/.test(raw)||raw.startsWith('//'))return'';if(raw.startsWith('#')&&raw.length>1)return raw;if(raw.startsWith('/')&&!raw.startsWith('//'))return raw;try{const u=new URL(raw);return !u.username&&!u.password&&['http:','https:','mailto:'].includes(u.protocol)?raw:''}catch{return''}};
 const sanci={live:['🔴','Twitch Live','Élő adás állapota'],twitch:['🎮','Twitch Player','Twitch élő közvetítés'],youtube:['▶️','YouTube','Videók és feltöltések'],tiktok:['♪','TikTok','Rövid klipek és tartalmak'],discord:['👥','Discord','Közösség és beszélgetés'],schedule:['📅','Menetrend','Következő adások és időpontok'],streamcount:['📊','Stream statisztika','Aktuális adásstatisztikák'],followers:['👤','Követők','Követőszám'],subs:['⭐','Feliratkozók','Feliratkozói információk'],vod:['🎥','VOD','Korábbi adások'],support:['🤝','Támogatás','A csatorna támogatási lehetőségei'],community:['👥','Közösség',document.body.dataset.sanciShell==='1'?'Csatlakozz a Sanci9517 közösséghez':'Csatlakozz a közösséghez'],gamecard:['🎮','Játékkártya','Kiemelt játék'],gamelist:['🕹️','Játéklista','Játszott és tervezett játékok']};
 function sanciBlock(n){const d=sanci[n.type]||['✦',n.name||n.type,document.body.dataset.sanciShell==='1'?'Sanci9517 tartalom':'Tartalom'];const text=n.props?.text&&n.props.text!==n.name?n.props.text:'';return `<div class="visual-sanci-icon">${d[0]}</div><div class="visual-sanci-copy"><strong>${esc(text||d[1])}</strong><span>${esc(d[2])}</span></div>`}
 function style(n,pageContext=null,{rawCss=false}={}){
  const cssValue=rawCss?value=>String(value):esc;
  const scope=authorScope(pageContext),values=resolveNodeStyle(n,scope.device,scope.registry);let out='';
  // The legacy branded .visual-heading and global h1/h2/h3 defaults must
  // not override an actual authored root/ancestor foreground. Explicit
  // responsive color/shadow declarations below retain their normal precedence.
  if(authoredHeadingUsesInheritedPresentation(pageContext,n,scope.device,scope.registry))out+='color:inherit;text-shadow:inherit;';
  if(n.metadata?.layoutVersion!==1&&!isAuthoredContent(n)&&isRenderManagedLayout(n,pageContext))out+='gap:normal;';
  // The default Schedule paints a dark surface. Use its light text fallback
  // only when neither it nor its authored ancestors supply a foreground.
  if(n.type==='schedule'&&!authoredScheduleForeground(pageContext,n,scope.device,scope.registry)&&!values.background&&!values.backgroundColor&&!values.backgroundImage)out+='color:#f7f9ff;';
  const legacyRoot=n.type!=='root'||n.metadata?.rootStyleVersion===1||n.metadata?.editorRootVersion===1;
  const legacyCompound=legacyRoot?legacyBackgroundCompound(values.background):null;
  const legacyBackground=legacyRoot&&!legacyCompound?legacyBackgroundColor(values.background):'';
  if(legacyBackground)out+=`background:${cssValue(legacyBackground)};`;
  else if(legacyCompound?.color)out+=`background-color:${cssValue(legacyCompound.color)};`;
  // Preserve legacy shorthand defaults while allowing Inspector longhands to override them.
  const border=safeCssText(values.border);
  if(border&&CSS.supports('border',border))out+=`border:${cssValue(border)};`;
  for(const [key,property] of Object.entries(STYLE_MAP)){
    if(['backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat'].includes(key))continue;
   if(!isAllowlistedMotionStyle(key,values[key]))continue;
   const cssProperty=property.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
   const value=values[key];if(value===undefined||value===null||value==='')continue;
   const text=key==='fontFamily'?fontFamilyStack(value):safeCssText(value);if(!text||/[\u0000-\u001f\u007f;]/.test(text)||!CSS.supports(cssProperty,text))continue;
   // The legacy mobile shell uses important physical fallback dimensions.
   // An explicitly authored logical size must still win in its mapped axis,
   // including when the node inherits a vertical writing mode from its parent.
   const logicalMobile=currentDevice==='mobile'&&/^(?:min|max)?(?:inline|block)Size$/i.test(key);
   out+=`${cssProperty}:${cssValue(text)}${logicalMobile?' !important':''};`;
   if(currentDevice==='mobile'){if(key==='width')out+=`--editor-mobile-width:${cssValue(text)};`;if(key==='minWidth')out+=`--editor-mobile-min-width:${cssValue(text)};`;if(key==='maxWidth')out+=`--editor-mobile-max-width:${cssValue(text)};`;if(key==='height')out+=`--editor-mobile-height:${cssValue(text)};`;if(key==='minHeight')out+=`--editor-mobile-min-height:${cssValue(text)};`;if(key==='position')out+=`--editor-mobile-position:${cssValue(needsRelativeOffsetPosition(values)?'relative':text)};`}
  }
  // The text leaf is the public content itself; Canvas applies these exact
  // declarations to its non-editing content child, never the selection chrome.
  const presentation=textPresentationStyle(n,values);
  if(values.display!=='none'&&!presentation.WebkitLineClamp)for(const [property,text] of Object.entries(presentation)){
    const cssProperty=property.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
    if(CSS.supports(cssProperty,text))out+=`${cssProperty}:${cssValue(text)};`;
  }
  // Keep drag/Inspector offsets identical to the Editor canvas. left/top do
  // not move a static element in CSS, while the canvas engine promotes it to
  // relative positioning for the same Page Model value.
  if(needsRelativeOffsetPosition(values))out+='position:relative;';
   for(const [legacy,property] of [['background','background']]){
   const value=safeCssText(values[legacy]);
   if(legacyRoot&&!legacyBackground&&!legacyCompound&&value&&CSS.supports(property,value))out+=`${property}:${cssValue(value)};`;
  }
   const background=backgroundImageValue(values,{legacyBackground:legacyRoot,editor:previewMedia});
   const hasCanonicalImage=values.backgroundImage!==undefined&&values.backgroundImage!==null&&values.backgroundImage!=='';
   // A Schedule's default painted gradient is a fallback, not an overlay on an explicit solid fill.
   const scheduleSolidFill=n.type==='schedule'&&isAllowlistedMotionStyle('backgroundColor',values.backgroundColor)&&CSS.supports('background-color',safeCssText(values.backgroundColor));
   if(background!=='none'||hasCanonicalImage||scheduleSolidFill)out+=`background-image:${cssValue(background)};`;
   const hasAsset=typeof values.backgroundAssetId==='string'&&MEDIA_ASSET_ID.test(values.backgroundAssetId);
   for(const [key,property,fallback] of [['backgroundSize','background-size','cover'],['backgroundPosition','background-position','center center'],['backgroundRepeat','background-repeat','no-repeat']]){
    const value=safeCssText(values[key])||(hasAsset?fallback:'');
    if(value&&CSS.supports(property,value))out+=`${property}:${cssValue(value)};`;
   }
  const radius=safeCssText(values.radius),fontSize=safeCssText(values.fontSize);
  if(radius!==''&&Number.isFinite(Number(radius)))out+=`border-radius:${Math.max(0,Number(radius))}px;`;
  if(fontSize!==''&&Number.isFinite(Number(fontSize)))out+=`font-size:${Math.max(8,Number(fontSize))}px;`;
  for(const [key,property] of [['x','left'],['y','top']]){
   const value=safeCssText(values[key]);if(value&&CSS.supports(property,value)){out+=`${property}:${cssValue(value)};`;if(currentDevice==='mobile')out+=`--editor-mobile-${property}:${cssValue(value)};`;}
  }
  return out;
 }
 // The geometry box may have an explicit height larger than the requested
 // line count. Clamping that box paints later text below the ellipsis. Use
 // a separate naturally sized content surface, preserving the full source
 // text and outer semantic heading / authored dimensions.
 function plainTextLeaf(node,markup,page){
  const scope=authorScope(page),values=resolveNodeStyle(node,scope.device,scope.registry),presentation=textPresentationStyle(node,values);
  if(values.display==='none'||!presentation.WebkitLineClamp)return markup;
  const declarations=Object.entries(presentation).map(([property,value])=>property.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())+':'+esc(value)).join(';');
  return `<span class="public-plain-text-clamp" style="${declarations};max-block-size:calc(${presentation.WebkitLineClamp} * 1lh);">${markup}</span>`;
 }
 function richTextHtml(value){
  if(value?.type!=='richtext-document'||value.schemaVersion!==1||!Array.isArray(value.blocks))return'';
  const inlines=items=>(Array.isArray(items)?items:[]).map(item=>{
   const runText=typeof item?.text==='string'?item.text:typeof item?.text==='number'&&Number.isFinite(item.text)?String(item.text):'';
   let label=esc(runText);
   // A page style can override .visual-text white-space. Keep explicit
   // Shift+Enter / clipboard hard breaks visible without changing textContent
   // (a <br> element would lose the canonical \\n on DOM roundtrip).
   if(runText.includes('\n'))label=`<span style="white-space:pre-wrap">${label}</span>`;
   for(const [mark,tag] of [['bold','strong'],['italic','em'],['underline','u'],['strikethrough','s'],['subscript','sub'],['superscript','sup'],['code','code']])if(Array.isArray(item?.marks)&&item.marks.includes(mark))label=`<${tag}>${label}</${tag}>`;
   const safeColor=value=>typeof value==='string'&&/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)?value:'';
   const styles=[];const color=safeColor(item?.styles?.color),highlight=safeColor(item?.styles?.backgroundColor);if(color)styles.push(`color:${color}`);if(highlight)styles.push(`background-color:${highlight}`);const fontSize=typeof item?.styles?.fontSize==='string'&&/^(?:[8-9]|[1-8]\d|9[0-6])px$/.test(item.styles.fontSize)?item.styles.fontSize:'';if(fontSize)styles.push(`font-size:${fontSize}`);const fontFamily=isFontFamily(item?.styles?.fontFamily)?item.styles.fontFamily:'';if(fontFamily)styles.push(`font-family:${esc(fontFamilyStack(fontFamily))}`);if(styles.length)label=`<span style="${styles.join(';')}">${label}</span>`;
   const href=typeof item?.link?.href==='string'?safeRichUrl(item.link.href):'';
   if(!href)return label;
   const requestedTarget=['_self','_blank'].includes(item.link.target)?item.link.target:'auto';
   const target=resolveRichTextLinkTarget(href,requestedTarget);
   const targetAttributes=target==='_blank'?' target="_blank" rel="noopener noreferrer"':' target="_self"';
   const title=typeof item.link.title==='string'?` title="${esc(item.link.title)}"`:'';
   return `<a href="${esc(href)}"${targetAttributes}${title}>${label}</a>`;
  }).join('');
  let tableSlots=0;
  return value.blocks.map(block=>{
   if(!block||typeof block!=='object'||Array.isArray(block))return '';
   if(block?.type==='table'){
    const sourceRows=block.rows;let slots,rows=sourceRows;
    try{const {width,height}=richTextTableGrid(sourceRows);slots=width*height}
    catch{
     // Published legacy unmerged tables predate rectangular validation. A
     // malformed row must not hide surviving safe cells or break the page.
     // This is read-only recovery, never a model repair. Native span fields
     // require the strict geometry check above and must fail closed.
     if(!Array.isArray(sourceRows)||!sourceRows.length||sourceRows.length>MAX_RICH_TEXT_TABLE_ROWS)return '';
     let width=0;
     for(const row of sourceRows){
      const cells=Array.isArray(row?.cells)?row.cells:[];
      if(cells.length>MAX_RICH_TEXT_TABLE_COLUMNS||cells.some(cell=>cell&&typeof cell==='object'&&(Object.hasOwn(cell,'rowSpan')||Object.hasOwn(cell,'colSpan'))))return '';
      width=Math.max(width,cells.length);
     }
     if(!width)return '';
     slots=width*sourceRows.length;
     rows=sourceRows.map(row=>({cells:(Array.isArray(row?.cells)?row.cells:[]).map(cell=>cell&&typeof cell==='object'&&!Array.isArray(cell)?cell:{})}));
    }
    tableSlots+=slots;if(tableSlots>MAX_RICH_TEXT_TABLE_CELLS)return '';
    return `<div class="visual-richtext-table-wrap"><table class="visual-richtext-table"><tbody>${rows.map(row=>`<tr>${row.cells.map(cell=>{const tag=cell.header?'th':'td',align=['left','center','right','justify'].includes(cell.align)?` style="text-align:${cell.align}"`:'';const spanAttrs=(cell.rowSpan>1?` rowspan="${cell.rowSpan}"`:'')+(cell.colSpan>1?` colspan="${cell.colSpan}"`:'');return `<${tag}${align}${spanAttrs}>${inlines(cell.children)}</${tag}>`}).join('')}</tr>`).join('')}</tbody></table></div>`;
   }
   if(block?.type==='bulleted-list'||block?.type==='numbered-list'){
    const tag=block.type==='bulleted-list'?'ul':'ol';
    const items=Array.isArray(block.items)?block.items:[];
    return `<${tag}>${items.map(item=>`<li>${inlines(Array.isArray(item)?item:item?.children)}</li>`).join('')}</${tag}>`;
   }
   const tag=block?.type==='heading'&&Number.isInteger(block.level)&&block.level>=1&&block.level<=6?`h${block.level}`:block?.type==='quote'?'blockquote':block?.type==='code'?'pre':'p';
   const align=['left','center','right','justify'].includes(block?.align)?` style="text-align:${block.align}"`:'';
   return `<${tag}${align}>${inlines(block?.children)}</${tag}>`;
  }).join('');
 }
 function renderNodeHtml(page,id,managed,seen){const n=page.nodes?.[id];if(!n||!authoredVisible(page,n))return'';const t=esc(n.props?.text??n.name??'');const p=n.props||{};
  // These two published library references grant media visibility, but the
  // public SANCI player owns activation. Editor and previews still show native videos.
  if(document.body.dataset.sanciShell==='1'&&location.pathname.replace(/\/$/,'')==='/p/twitch'&&
     new URLSearchParams(location.search).get('preview')!=='1'&&isSanciClipSource(n))
   return '<div class="visual-editor-node" hidden aria-hidden="true"></div>';
  // Leaf nodes must not consume descendants from other valid branches.
  // Resolve children only for templates that actually output them.
  let childCache;const children=()=>childCache??=(safeNodeChildIds(n).map(child=>nodeHtml(page,child,managed,seen)).join(''));const st=style(n,page);if(n.metadata?.contentVersion===1&&isAuthoredContent(n)){const tag=contentTag(n),attrs=Object.entries({...contentAttributes(n,{pageNodes:page.nodes}),...stretchedLinkAttributes(n,page.nodes,authorScope(page)),'data-page-node-id':n.id}).map(([key,value])=>' '+key+'="'+esc(value)+'"').join('');let markup=authoredNodeHtml(n,{childrenHtml:CONTENT_TYPES.includes(n.type)?'':children(),device:currentDevice,preview:previewMedia,privateDraftMedia,reducedMotion:prefersReducedMotion(),pageId:page.id});if(['accordion','dropdown'].includes(n.type)){const nested=children();const closing='</div></details>';if(markup.includes(closing))markup=markup.replace(closing,()=>nested+closing);else markup+=nested;}else if(n.type==='tooltip')markup+=children();return '<'+tag+' class="visual-editor-node creator-node" data-content-type="'+esc(n.type)+'"'+attrs+' style="'+st+'">'+plainTextLeaf(n,markup,page)+'</'+tag+'>'}if(n.type==='schedule')return scheduleHtml(n,children(),page);if(sanci[n.type])return `<section class="visual-editor-node visual-sanci-block" style="${st}">${sanciBlock(n)}${children()}</section>`;if(isStructuredType(n.type)&&p.contentModel)return `<section class="visual-editor-node visual-structured" style="${st}">${renderElementContent(n.type,p.contentModel,n.id,{ariaLabel:p.ariaLabel,singleOpen:p.singleOpen,openFirst:p.openFirst,preview:previewMedia,reducedMotion:prefersReducedMotion()})}</section>`;if(n.type==='code'&&n.metadata?.codeSnippetVersion===1)
 return `<section class="visual-editor-node visual-code-container" style="${st}">${renderCodeSnippet(p.codeSnippet)}${children()}</section>`;
if(n.type==='embed'&&n.metadata?.embedContentVersion===1)
 return `<section class="visual-editor-node visual-creator-embed" style="${st}">${renderEmbedHtml(p.embedContent)}${children()}</section>`;
if(n.type==='social'&&n.metadata?.socialLinksVersion===1)
 return `<section class="visual-editor-node visual-social" style="${st}">${renderSocialLinksHtml(p.socialLinks)}${children()}</section>`;
if(n.type==='countdown'&&n.metadata?.countdownVersion===1)
 return `<section class="visual-editor-node visual-countdown" style="${st}">${renderCountdownContent(p.countdown)}</section>`;
if(n.type==='card'&&n.metadata?.cardContentVersion===1){
 let cfg;try{cfg=normalizeCardContent(p.cardContent)}
 catch{return `<article class="visual-editor-node visual-card" style="${st}"><p>Hiányos kártyatartalom – javítsd a szerkesztőben.</p></article>`}
 const cardSrc=cardImageSrc(cfg);const media=cardSrc?`<img class="visual-card-media" src="${esc(cardSrc)}" alt="${esc(cfg.imageAlt)}" loading="lazy">`:'';
 const description=cfg.description?`<p class="visual-card-description">${esc(cfg.description)}</p>`:'';
 const action=cfg.actionHref?`<a class="visual-card-action" href="${esc(safeRichUrl(cfg.actionHref))}"${cfg.newWindow?' target="_blank" rel="noopener noreferrer"':''}>${esc(cfg.actionLabel)}</a>`:'';
 return `<article class="visual-editor-node visual-card visual-card-${cfg.variant}" style="${st}">${media}<h3 class="visual-card-title">${esc(cfg.title)}</h3>${description}${children()}${action}</article>`;
}if(n.type==='badge')return `<span class="visual-editor-node visual-badge" style="${st}">${esc(p.text??'')}</span>`;
 if(n.type==='quote')return `<blockquote class="visual-editor-node visual-quote" style="${st}"><p>${esc(p.text??'')}</p>${p.attribution?`<footer><cite>${esc(p.attribution)}</cite></footer>`:''}</blockquote>`;
 if(n.type==='icon'){
  const icon=iconById(p.icon),name=contentAttributes(n)['aria-label']||(typeof p.label==='string'&&p.label.trim())||icon.label;
  const semantics=n.accessibility?.decorative===true?' aria-hidden="true"':` role="img" aria-label="${esc(name)}"`;
  const custom=typeof p.iconAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.iconAssetId)?`<img class="visual-custom-icon" src="${esc(mediaPath(p.iconAssetId,previewMedia))}" alt="" aria-hidden="true" decoding="async">`:icon.glyph;
  return `<span class="visual-editor-node visual-icon"${semantics} style="${st}">${custom}</span>`;
 }
 if(n.type==='heading'){const level=Number.isInteger(p.level)&&p.level>=1&&p.level<=6?p.level:2;return `<h${level} class="visual-editor-node visual-heading" style="${st}">${plainTextLeaf(n,t,page)}</h${level}>`}if(n.type==='richtext')return `<div class="visual-editor-node visual-text visual-richtext" style="${st}">${p.richText?richTextHtml(p.richText):t}</div>`;if(n.type==='text')return `<div class="visual-editor-node visual-text" style="${st}">${plainTextLeaf(n,t,page)}</div>`;if(['button','submit'].includes(n.type)){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-button" style="${st}">${t}</div>`}if(n.type==='link'){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-text" style="${st}">${t}</div>`}if(n.type==='image'){
  const u=safeUrl(legacyImageSource(p,{editor:previewMedia})),cfg=legacyImagePresentation(p,{device:currentDevice}),caption=legacyImageCaption(p);
  if(!u)return `<div class="visual-editor-node visual-card" style="${st}">Kép</div>`;
  const candidates=responsiveImageCandidates(p,{editor:previewMedia}),srcset=candidates.map(candidate=>`${esc(candidate.src)} ${candidate.width}w`).join(', '),sizeOptions=['100vw','(max-width: 640px) 100vw, 50vw','(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'],sizes=sizeOptions.includes(p.sizes)?p.sizes:'100vw',responsiveAttrs=srcset?` srcset="${srcset}" sizes="${esc(sizes)}"`:'';
  const imageBody=`<img class="visual-image" style="object-fit:${cfg.fit};object-position:${cfg.objectPosition};aspect-ratio:${cfg.ratio};${cfg.customRatio?'max-height:none;':''}" src="${esc(u)}"${responsiveAttrs} alt="${esc(cfg.alt)}"${cfg.decorative?' role="presentation"':''} loading="${cfg.loading}">`;
  const imageSources=legacyResponsiveImageSources(p,{editor:previewMedia}).map(source=>`<source media="${source.media}" srcset="${esc(source.src)}" data-responsive-device="${source.device}">`).join('');
  const image=imageSources?`<picture>${imageSources}${imageBody}</picture>`:imageBody;
  return caption?`<figure class="visual-editor-node visual-image-figure" style="margin:0;max-width:100%;${st}"><span style="display:block;max-width:100%;">${image}</span><figcaption style="display:block;padding-top:.5em;font-size:.85em;opacity:.8;white-space:pre-wrap;overflow-wrap:anywhere;">${esc(caption)}</figcaption></figure>`:imageSources?`<picture class="visual-editor-node visual-image" style="${st}">${imageSources}${imageBody}</picture>`:`<img class="visual-editor-node visual-image" style="object-fit:${cfg.fit};object-position:${cfg.objectPosition};aspect-ratio:${cfg.ratio};${cfg.customRatio?'max-height:none;':''}${st}" src="${esc(u)}" alt="${esc(cfg.alt)}"${cfg.decorative?' role="presentation"':''} loading="${cfg.loading}">`;
}if(n.type==='video'){
  const u=safeUrl(legacyPlayableSource(p,{editor:previewMedia})),cfg=legacyPlaybackSettings(p,{video:true,editor:previewMedia,reducedMotion:prefersReducedMotion()}),poster=safeUrl(cfg.poster);
  const captionsId=typeof p.captionsAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.captionsAssetId)?p.captionsAssetId:'';
  const captionsLanguage=typeof p.captionsLanguage==='string'&&/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(p.captionsLanguage)?p.captionsLanguage:'';
  const captionsSource=captionsId&&captionsLanguage?safeUrl(legacyPlayableSource({assetId:captionsId},{editor:previewMedia})):'';
  const captionsTrack=captionsSource?`<track kind="captions" src="${esc(captionsSource)}" srclang="${esc(captionsLanguage)}" label="Felirat (${esc(captionsLanguage)})" default>`:'';
  const motionAttrs=p.autoplay===true&&p.muted===true?` data-reduced-motion-autoplay="true" data-reduced-motion-controls="${p.controls!==false?'true':'false'}"`:'';
  return u?`<video class="visual-editor-node visual-video" style="${st}" src="${esc(u)}"${motionAttrs}${cfg.controls?' controls':''}${cfg.loop?' loop':''}${cfg.muted?' muted':''}${cfg.autoplay?' autoplay':''}${poster?` poster="${esc(poster)}"`:''} playsinline preload="metadata">${captionsTrack}</video>`:`<div class="visual-editor-node visual-card" style="${st}">Videó még nincs beállítva</div>`;
}if(n.type==='audio'){
  const u=safeUrl(legacyPlayableSource(p)),cfg=legacyPlaybackSettings(p);
  const captionsId=typeof p.captionsAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p.captionsAssetId)?p.captionsAssetId:'';
  const captionsLanguage=typeof p.captionsLanguage==='string'&&/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(p.captionsLanguage)?p.captionsLanguage:'';
  const captionsSource=captionsId&&captionsLanguage?safeUrl(legacyPlayableSource({assetId:captionsId},{editor:previewMedia})):'';
  const captionsTrack=captionsSource?`<track kind="captions" src="${esc(captionsSource)}" srclang="${esc(captionsLanguage)}" label="Átirat (${esc(captionsLanguage)})" default>`:'';
  return u?`<audio class="visual-editor-node visual-audio" style="${st}" src="${esc(u)}"${cfg.controls?' controls':''}${cfg.loop?' loop':''} preload="none">${captionsTrack}</audio>`:`<div class="visual-editor-node visual-card" style="${st}">Hang még nincs beállítva</div>`;
}if(n.type==='divider'){
 if(n.metadata?.decorativeVersion===1){
  const cfg=normalizeDividerStyle(p.decoration);
  const shape=dividerShapeHtml(cfg);if(shape)return `<div class="visual-editor-node visual-divider" role="separator" style="${st}">${shape}</div>`;
  // The decoration profile provides defaults; shared responsive Inspector
  // styles must come last so explicit border width/style/color edits survive
  // into the published renderer just as they do on the Editor canvas.
  return `<hr class="visual-editor-node visual-divider" role="separator" style="border:0;border-top:${cfg.thickness}px ${cfg.lineStyle} ${cfg.color};${st}">`;
 }
 // Preserve the versionless fallback appearance but let explicitly saved
 // shared Inspector border properties override it, as on versioned dividers.
 return `<hr class="visual-editor-node" style="border:0;border-top:1px solid rgba(255,255,255,.16);${st}">`;
}if(n.type==='spacer'){
 const hasExplicitSpacerSize=/(?:^|;)(?:height|min-height|max-height|aspect-ratio):/.test(st);
 // Keep the legacy empty-space placeholder only when the Page Model has no
 // explicit responsive size; otherwise the fallback would cap Inspector edits.
 const legacyMinimum=hasExplicitSpacerSize?'':'min-height:60px;';
 return n.metadata?.spacerVersion===1
  ?`<div class="visual-editor-node visual-layout-managed visual-spacer" aria-hidden="true" style="min-height:0;${st}"></div>`
  :`<div class="visual-editor-node" style="${legacyMinimum}${st}"></div>`;
}if(managed&&LAYOUT_TYPES.includes(n.type))return `<section class="visual-editor-node visual-layout" style="${st}">${children()}</section>`;return `<section class="visual-editor-node visual-card" style="${st}">${children()||`<strong>${t}</strong>`}</section>`}
 function nodeHtml(page,id,managed=false,seen=new Set([page?.rootId])){
  // Persisted legacy trees may contain cycles and duplicate child references.
  // Match Canvas visibility's single-visit policy without modifying the model.
  if(seen.has(id))return '';
  const node=page.nodes?.[id];if(!node||!authoredVisible(page,node))return '';
  seen.add(id);
  managed=managed||isRenderManagedLayout(node,page)||isAuthoredContent(node);
  let html=renderNodeHtml(page,id,managed,seen);if(!html)return html;
  const scope=authorScope(page);
  if(resolveMotionKeyframes(node,scope.device,scope.registry).timeline)html=html.replace(/^<([a-z0-9]+)(?=[ >])/,'<$1 data-motion-keyframes="1"');
  const motionTrigger=motionTriggerForStyle(resolveNodeStyle(node,scope.device,scope.registry));
  if(motionTrigger)html=html.replace(/^<([a-z0-9]+)(?=[ >])/,`<$1 data-motion-trigger="${motionTrigger}"`);
  html=html.replace(/^<([a-z0-9]+)(?=[ >])/,`<$1 data-node-id="${esc(id)}"`);
  for(const [key,value] of Object.entries(containerResponsiveAttributes(node)))html=html.replace(/^<([a-z0-9]+)(?=[ >])/,`<$1 ${key}="${value}"`);
  if(node.metadata?.stateVersion===1)html=html.replace('class="','class="creator-state-enabled ');
  const opening=html.match(/^<([a-z0-9]+)\b([^>]*)>/i),tag=opening?.[1]?.toLowerCase(),attrs=opening?.[2]||'';
  if(hasStateStyles(node,'focus-visible',scope.device,scope.registry)&&!/\baria-hidden\s*=\s*["']?true\b/i.test(attrs)){
   const alreadyFocusable=/\btabindex\s*=|\bcontenteditable\s*=\s*["']?true\b/i.test(attrs)||['button','input','select','textarea','summary','iframe','object','embed'].includes(tag)||(['audio','video'].includes(tag)&&/\bcontrols(?:\s|=|$)/i.test(attrs))||(['a','area'].includes(tag)&&/\bhref\s*=/i.test(attrs));
   if(!alreadyFocusable)html=html.replace(/^<([a-z0-9]+)(?=\s|>)/i,'<$1 tabindex="0"');
  }
  // Root attributes for legacy elements use the same mapping as Editor canvas.
  // Authored elements already receive these attributes in renderNodeHtml.
  if(!isAuthoredContent(node)){
   const attrs=contentAttributes(node);
   // Legacy native Rich Text keeps its dedicated renderer and content model.
   // Expose its exact root identity only for named, non-decorative anchors;
   // the shared action runtime still checks visibility, uniqueness and scope.
   if(node.type==='richtext'&&node.metadata?.contentVersion==null&&attrs.id&&node.accessibility?.decorative!==true){
    html=html.replace(/^<([a-z0-9]+)(?=[ >])/,`<$1 data-page-node-id="${esc(node.id)}" data-content-type="richtext"`);
   }
   for(const key of ['id','aria-label','lang']){
    if(key==='aria-label'&&node.type==='icon'&&node.accessibility?.decorative===true)continue;
    const value=attrs[key];if(value===undefined)continue;
    const opening=html.match(/^<[a-z0-9]+\b[^>]*>/i)?.[0]||'';
    if([...opening.matchAll(/\s([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g)].some(match=>match[1].toLowerCase()===key))continue;
    html=html.replace(/^<([a-z0-9]+)/,`<$1 ${key}="${esc(value)}"`);
   }
  }
  const safeHex=value=>typeof value==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)?value:'';
  for(const [value,klass,variable] of [
   [node.states?.hover?.backgroundColor,'visual-hover-bg','--sanci-hover-bg'],
   [node.states?.hover?.color,'visual-hover-text','--sanci-hover-color'],
   [node.states?.focus?.outlineColor,'visual-focus-outline','--sanci-focus-outline']
  ]){
   const color=safeHex(value);if(!color)continue;
   html=html.replace('class="',`class="${klass} `);
   html=html.replace('style="',`style="${variable}:${color};`);
  }
  return managed?html.replace('class="','class="visual-layout-managed '):html;
 }
 function ensureStyle(){if(document.getElementById('visual-editor-renderer-style'))return;const s=document.createElement('style');s.id='visual-editor-renderer-style';s.textContent='.visual-hover-bg:hover{background-color:var(--sanci-hover-bg)!important}.visual-hover-text:hover{color:var(--sanci-hover-color)!important}.visual-focus-outline:focus-visible{outline:3px solid var(--sanci-focus-outline)!important;outline-offset:3px}.visual-heading,.visual-button{white-space:pre-wrap}.visual-badge{display:inline-flex;align-items:center;padding:6px 12px;border:1px solid currentColor;border-radius:999px;font-weight:700;font-size:.85em;max-width:100%;overflow-wrap:anywhere}.visual-code-container{min-width:0;max-width:100%}.visual-code-figure{--code-bg:#0f172a;--code-text:#e2e8f0;--code-line:#64748b;margin:0;max-width:100%;min-width:0;border:1px solid #475569;border-radius:14px;overflow:hidden;background:var(--code-bg);color:var(--code-text);font-family:ui-monospace,SFMono-Regular,Consolas,monospace}.visual-code-light{--code-bg:#f8fafc;--code-text:#0f172a;--code-line:#64748b}.visual-code-figure figcaption{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;min-height:54px;padding:8px 14px;border-bottom:1px solid #64748b70;font:600 13px/1.4 system-ui}.visual-code-title{flex:1;min-width:110px;overflow-wrap:anywhere}.visual-code-language{padding:4px 8px;border:1px solid #64748b70;border-radius:6px;font-size:12px}.visual-code-copy{min-height:44px;min-width:86px;padding:6px 12px;border:1px solid #64748b;border-radius:8px;background:#334155;color:#fff;cursor:pointer;font:600 13px system-ui}.visual-code-copy:focus-visible{outline:3px solid #60a5fa;outline-offset:2px}.visual-code-figure pre{box-sizing:border-box;margin:0;padding:14px 18px;max-width:100%;overflow:auto;tab-size:2;white-space:pre;font:400 13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace}.visual-code-figure pre:focus-visible{outline:2px solid #60a5fa;outline-offset:-3px}.visual-code-figure code{display:block;width:max-content;min-width:100%;font:inherit}.visual-code-line{display:block;min-height:1.6em}.visual-code-numbered .visual-code-line:before{content:attr(data-line);display:inline-block;width:3em;margin-right:1.25em;padding-right:.75em;border-right:1px solid #64748b70;text-align:right;user-select:none;color:var(--code-line)}.visual-code-wrap pre{white-space:pre-wrap;overflow-wrap:anywhere}.visual-code-wrap code{width:100%;white-space:pre-wrap;overflow-wrap:anywhere}.visual-code-wrap .visual-code-line{white-space:pre-wrap;overflow-wrap:anywhere}.code-preview .visual-code-copy{pointer-events:none}.visual-creator-embed{max-width:100%;min-width:0}.visual-embed-player{position:relative;width:100%;max-width:100%;aspect-ratio:16/9;min-height:200px;overflow:hidden;border-radius:14px;border:1px solid #64748b;background:linear-gradient(135deg,#172139,#080c15);color:#fff}.visual-embed-classic{aspect-ratio:4/3}.visual-embed-square{aspect-ratio:1}.visual-embed-portrait{aspect-ratio:9/16;max-width:480px}.visual-embed-load{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;position:absolute;inset:0;width:100%;height:100%;border:0;padding:20px;background:transparent;color:#f8fafc;cursor:pointer;text-align:center;font:700 clamp(14px,2vw,20px)/1.4 system-ui}.visual-embed-load>span:first-child{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:#dc2626;color:#fff;font-size:28px}.visual-embed-load small{display:block;max-width:460px;margin:8px auto 0;font-size:12px;font-weight:400;line-height:1.4;color:#cbd5e1}.visual-embed-load:focus-visible,.visual-embed-external:focus-visible{outline:3px solid #60a5fa;outline-offset:-4px}.visual-embed-load:hover{background:rgba(255,255,255,.06)}.visual-embed-frame{display:block;width:100%;height:100%;min-height:200px;border:0}.visual-embed-empty{min-height:180px;padding:28px;border:1px dashed #64748b;border-radius:14px;background:rgba(71,85,105,.13);color:inherit;display:grid;place-items:center;text-align:center;overflow-wrap:anywhere}.visual-embed-external{display:flex;align-items:center;justify-content:center;width:100%;height:100%;padding:24px;color:#fff;text-align:center;text-decoration:underline}.embed-preview .visual-embed-player{pointer-events:none}@media(prefers-reduced-motion:reduce){.visual-embed-load{transition:none}}.visual-social{min-width:0;max-width:100%}.visual-social-nav{width:100%;max-width:100%}.visual-social-list{list-style:none;display:flex;flex-wrap:wrap;gap:12px;align-items:stretch;margin:0;padding:0}.visual-social-item{min-width:0}.visual-social-link{display:flex;align-items:center;justify-content:center;gap:9px;min-height:44px;padding:10px 16px;max-width:100%;border-radius:999px;border:1px solid rgba(148,163,184,.55);background:rgba(30,41,59,.85);color:#f8fafc;text-decoration:none;font:600 14px/1.45 system-ui;overflow-wrap:anywhere;transition:background-color .15s ease,transform .15s ease}.visual-social-link:hover{background:#334155;transform:translateY(-1px)}.visual-social-link:focus-visible{outline:3px solid #60a5fa;outline-offset:3px}.visual-social-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:20px;font-size:1.2em}.visual-social-text{min-width:0}.visual-social-cards .visual-social-link{border-radius:14px;padding:18px 22px;box-shadow:0 3px 14px rgba(0,0,0,.15)}.visual-social-minimal .visual-social-link{background:transparent;border-color:transparent;border-radius:6px;padding:8px 10px;text-decoration:underline;text-underline-offset:3px}.visual-social-stack .visual-social-list{flex-direction:column}.visual-social-stack .visual-social-item{width:100%}.visual-social-grid .visual-social-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr))}.visual-social-grid .visual-social-link{height:100%}.visual-social-missing{opacity:.68;cursor:not-allowed;flex-wrap:wrap}.visual-social-missing small{font:400 11px system-ui;color:#cbd5e1}.visual-social-empty{padding:14px;color:#cbd5e1}.social-preview .visual-social-nav{pointer-events:none}@media(prefers-reduced-motion:reduce){.visual-social-link{transition:none}.visual-social-link:hover{transform:none}}.visual-countdown{padding:18px 20px;border:1px solid #64748b;border-radius:14px;background:rgba(15,23,42,.75);color:#f8fafc;max-width:100%;overflow-wrap:anywhere}.visual-countdown-content{display:grid;gap:10px;text-align:center}.visual-countdown-heading{font-size:clamp(1rem,2vw,1.5rem)}.visual-countdown-clock{display:block;font-variant-numeric:tabular-nums;font-size:clamp(1.1rem,3vw,1.8rem);font-weight:800;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.visual-card-outline{background:transparent;border:2px solid currentColor}.visual-card-glass{background:rgba(255,255,255,.10);backdrop-filter:blur(12px)}.visual-card-media{display:block;width:100%;max-height:380px;object-fit:cover;border-radius:12px;margin:0 0 12px}.visual-card-title{margin:0 0 8px;font-size:1.3em;line-height:1.3}.visual-card-description{margin:0 0 12px;white-space:pre-wrap;overflow-wrap:anywhere}.visual-card-action{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin-top:12px;padding:8px 16px;border-radius:8px;background:#fff;color:#101828;font-weight:700;text-decoration:none}.visual-card-action:focus-visible{outline:3px solid #60a5fa;outline-offset:2px}.visual-quote{border-left:4px solid currentColor;padding:8px 18px;margin:0;font-style:italic}.visual-quote p{margin:0 0 8px}.visual-quote cite{font-size:.85em;font-weight:600}.visual-icon{display:inline-flex;align-items:center;justify-content:center;font-size:1.6em;line-height:1;min-width:1em;min-height:1em}.visual-custom-icon{display:inline-block;width:1em;height:1em;object-fit:contain;vertical-align:middle}.visual-structured{min-width:0}.visual-structured-list{padding-left:1.5em}.visual-carousel-slide[hidden]{display:none!important}.visual-carousel-slide{padding:20px;border:1px solid #64748b;border-radius:12px;background:rgba(127,127,127,.08)}.visual-carousel-slide img{display:block;max-width:100%;max-height:400px;object-fit:contain;margin:auto}.visual-carousel-slide h3{margin:12px 0 6px}.visual-carousel-slide p{white-space:pre-wrap}.visual-carousel-controls{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:12px}.visual-carousel-controls button{min-width:44px;min-height:44px;border:1px solid #64748b;border-radius:8px;background:#334155;color:#fff;cursor:pointer}.visual-structured-table-scroll{max-width:100%;overflow:auto}.visual-structured-table{border-collapse:collapse;width:100%}.visual-structured-table th,.visual-structured-table td{border:1px solid currentColor;padding:8px 12px;text-align:left}.visual-structured-accordion details{padding:8px 0;border-bottom:1px solid rgba(127,127,127,.3)}.visual-structured-accordion summary{cursor:pointer;padding:8px}.visual-structured-tabs [role=tablist]{display:flex;gap:8px;flex-wrap:wrap}.visual-structured-tabs [role=tab]{cursor:pointer;border:1px solid #818a9a;border-radius:8px;padding:9px 14px;background:transparent;color:inherit}.visual-structured-tabs [role=tab][aria-selected=true]{background:#334155;color:#fff}.visual-structured-panel{padding:14px 6px;white-space:pre-wrap}.visual-structured-tabs [hidden]{display:none!important}.visual-structured-gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}.visual-gallery-thumb{border:1px solid #94a3b8;border-radius:8px;overflow:hidden;background:transparent;color:inherit;cursor:zoom-in;padding:0}.visual-gallery-thumb img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}.visual-gallery-thumb span{display:block;padding:8px}.visual-gallery-dialog{max-width:95vw;max-height:95vh;border:none;border-radius:12px;padding:24px;background:#121a2b;color:#fff}.visual-gallery-dialog::backdrop{background:rgba(0,0,0,.78)}.visual-gallery-dialog img{display:block;max-width:85vw;max-height:75vh;object-fit:contain}.visual-gallery-close{position:absolute;right:10px;top:10px;font-size:25px;cursor:pointer}.visual-gallery-prev,.visual-gallery-next{min-width:44px;min-height:44px;padding:8px 12px;margin:8px;border:1px solid #64748b;border-radius:8px;background:#1f2937;color:#fff;cursor:pointer}.visual-gallery-empty{padding:30px;background:#38465e;color:#fff}.visual-video,.visual-audio{display:block;width:100%}.visual-video{max-height:80vh}.visual-editor-canvas{display:flex;flex-direction:column;gap:18px;min-height:400px}.visual-editor-node{box-sizing:border-box}.visual-layout-managed{position:relative;min-width:0}.visual-layout{margin:0;padding:0;border:0}.visual-text{white-space:pre-wrap}.visual-text table{border-collapse:collapse;max-width:100%;font:inherit;color:inherit}.visual-text th,.visual-text td{padding:8px 10px;border:1px solid currentColor;text-align:left;vertical-align:top}.visual-richtext-table-wrap{max-width:100%;overflow:auto}.visual-richtext-table{min-width:320px}.visual-richtext-table th{font-weight:700;background:rgba(127,127,127,.12)}.visual-heading{color:#fff;line-height:1.05;margin:0}.visual-button{display:inline-flex;align-items:center;justify-content:center;padding:12px 18px;border-radius:10px;background:#f5f5f7;color:#101016;text-decoration:none;font-weight:850}.visual-image{display:block;width:100%;max-height:620px;object-fit:cover;border-radius:16px}.visual-card{padding:24px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:linear-gradient(135deg,rgba(14,22,38,.92),rgba(8,14,25,.88))}.visual-sanci-block{display:flex;align-items:center;gap:16px;padding:22px;border:1px solid rgba(225,6,0,.28);border-radius:18px;background:linear-gradient(145deg,rgba(34,18,24,.94),rgba(10,10,14,.96));box-shadow:0 18px 48px rgba(0,0,0,.24)}.visual-sanci-icon{width:52px;height:52px;display:grid;place-items:center;flex:none;border-radius:14px;background:linear-gradient(145deg,rgba(225,6,0,.22),rgba(109,18,33,.2));border:1px solid rgba(225,6,0,.28);font-size:25px}.visual-sanci-copy{display:flex;flex-direction:column;gap:5px}.visual-sanci-copy strong{font-size:18px;color:#fff}.visual-sanci-copy span{font-size:13px;color:#aeb8c8}.visual-schedule{padding:22px;border:1px solid rgba(225,6,0,.28);border-radius:18px;background:linear-gradient(145deg,rgba(34,18,24,.94),rgba(10,10,14,.96));box-shadow:0 18px 48px rgba(0,0,0,.24)}.visual-schedule-header{font-size:18px;color:#fff;margin-bottom:12px}.visual-schedule-card{padding:16px;margin-top:10px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(0,0,0,.12)}.visual-schedule-title{display:block;color:#fff;font-size:16px}.visual-schedule-meta{display:flex;flex-wrap:wrap;gap:10px;margin-top:7px;color:#aeb8c8;font-size:13px}.visual-schedule-status{display:inline-block;margin-top:8px;color:#dce2ee;font-size:12px}.visual-schedule-notes{margin:8px 0 0;color:#c6cedb;font-size:13px;white-space:pre-wrap}.visual-schedule-link{display:inline-flex;margin-top:10px;color:#fff;text-decoration:none;font-size:12px}.visual-schedule-empty{color:#aeb8c8;font-size:14px;padding:12px 0}.visual-schedule-error{margin:10px 0 0;padding:12px 14px;border:1px solid #987451;border-radius:10px;background:#392a20;color:#fff0d8;font-size:14px;line-height:1.5}.creator-form{display:grid;gap:16px;max-width:720px;padding:clamp(20px,4vw,36px);border:1px solid rgba(148,163,184,.28);border-radius:18px;background:rgba(15,23,42,.72);color:inherit}.creator-form h2{margin:0 0 4px}.creator-form-field{display:grid;gap:7px;min-width:0}.creator-form-field>span{font-weight:700}.creator-form-radio-group{min-width:0;margin:0;padding:12px 14px;border:1px solid #64748b;border-radius:10px}.creator-form-radio-group legend{padding:0 6px;font-weight:700}.creator-form-radio-option{display:flex;align-items:flex-start;gap:10px;min-height:44px;min-width:0}.creator-form-radio-option>span{flex:1 1 0;min-width:0;white-space:normal;overflow-wrap:anywhere}.creator-form-radio-option input{width:20px;height:20px;flex:none}.creator-form-checkbox-group{margin:0;padding:12px 14px;border:1px solid #64748b;border-radius:10px}.creator-form-checkbox-group>span{font-weight:700}.creator-form-checkbox-option{display:grid;grid-template-columns:20px minmax(0,1fr);align-items:start;gap:10px;min-height:44px}.creator-form-checkbox-option>span{grid-column:2;min-width:0;white-space:normal;overflow-wrap:anywhere}.creator-form-checkbox-option input{width:20px;height:20px;flex:none}.creator-form-field input,.creator-form-field textarea,.creator-form-field select{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border:1px solid #64748b;border-radius:9px;background:#0b1220;color:inherit;font:inherit}.creator-form-field input[type=range]{padding:0;accent-color:#e14d61}.creator-form-slider-value{font-variant-numeric:tabular-nums;font-weight:700}.creator-form-field textarea{min-height:120px;resize:vertical}.creator-form-field small{color:#aeb8c8}.creator-form-field input:focus-visible,.creator-form-field textarea:focus-visible,.creator-form-field select:focus-visible,.creator-form-checkbox input:focus-visible,.creator-form-consent input:focus-visible,.creator-form button:focus-visible{outline:3px solid #60a5fa;outline-offset:2px}.creator-form-checkbox,.creator-form-consent{display:flex;align-items:flex-start;gap:10px;line-height:1.5}.creator-form-consent-wrap{display:grid;gap:6px}.creator-form-consent-wrap>a{justify-self:start;margin-left:30px;color:#ffaaa6}.creator-form-checkbox>span,.creator-form-checkbox-option>span,.creator-form-consent>span{flex:1 1 0;min-width:0;white-space:normal;overflow-wrap:anywhere}.creator-form-checkbox input,.creator-form-consent input{flex:none;min-width:20px;min-height:20px;margin:1px 0 0}.creator-form button{justify-self:start;min-width:120px;min-height:46px;padding:10px 18px;border:1px solid rgba(225,6,0,.45);border-radius:10px;background:linear-gradient(135deg,#e10600,#6d1221);color:#fff;font:700 14px system-ui;cursor:pointer}.creator-form button:disabled{opacity:.65;cursor:wait}.creator-form-status{min-height:1.5em;margin:0}.creator-form-honeypot{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.preview-toolbar{position:sticky;top:0;z-index:10000;display:flex;align-items:center;justify-content:center;gap:8px;padding:10px;background:#090d16;color:#dce2ee;border-bottom:1px solid rgba(255,255,255,.12);font:600 13px system-ui}.preview-toolbar button{border:1px solid rgba(255,255,255,.15);background:#111827;color:#dce2ee;border-radius:8px;padding:8px 12px;cursor:pointer}.preview-toolbar button.active{background:#f5f5f7;color:#101016}.preview-shell{display:flex;justify-content:center;min-height:calc(100vh - 53px);padding:24px;background:#05070c}.preview-frame{width:1440px;max-width:100%;min-height:calc(100vh - 101px);background:#0b1020;box-shadow:0 12px 50px rgba(0,0,0,.35);overflow:hidden}.preview-frame.preview-mobile{width:390px}.preview-frame.preview-tablet{width:768px}.preview-frame.preview-desktop{width:1440px}.preview-frame>.site-header,.preview-frame>.page,.preview-frame>.footer{width:100%;box-sizing:border-box}.preview-frame .wrap{box-sizing:border-box}@media(max-width:700px){.builder-section,.builder-card{padding:20px}.builder-columns{grid-template-columns:1fr!important}.content-canvas.visual-editor-canvas:not(.visual-root-authored){display:block!important;min-height:0!important}.content-canvas.visual-editor-canvas>.visual-editor-node:not(.visual-layout-managed){position:var(--editor-mobile-position,relative)!important;left:var(--editor-mobile-left,0)!important;top:var(--editor-mobile-top,auto)!important;width:var(--editor-mobile-width,100%)!important;min-width:var(--editor-mobile-min-width,0)!important;max-width:var(--editor-mobile-max-width,100%)!important;height:var(--editor-mobile-height,auto)!important;min-height:var(--editor-mobile-min-height,80px)!important;margin:0 0 16px}.content-canvas.visual-editor-canvas>.visual-editor-node:not(.visual-layout-managed):nth-last-child(1 of .visual-editor-node){margin-bottom:0}.content-canvas.visual-editor-canvas .visual-editor-node>.visual-editor-node:not(.visual-layout-managed){position:var(--editor-mobile-position,relative)!important;left:var(--editor-mobile-left,0)!important;top:var(--editor-mobile-top,auto)!important;width:var(--editor-mobile-width,100%)!important;max-width:var(--editor-mobile-max-width,100%)!important;height:var(--editor-mobile-height,auto)!important;margin:0 0 12px}}';s.textContent+='.creator-form-error-summary{margin:0 0 1rem;padding:1rem 1.1rem;border:2px solid #b42318;border-radius:12px;background:#fff4f2;color:#5b1711}.creator-form-error-summary h3{margin:0 0 .65rem;font-size:1rem}.creator-form-error-summary ul{margin:0;padding-left:1.35rem}.creator-form-error-summary li+li{margin-top:.4rem}.creator-form-error-summary a{color:inherit;text-decoration:underline;text-underline-offset:2px}.creator-form-error-summary a:focus-visible{outline:3px solid #b42318;outline-offset:3px}.creator-form-field-error{display:block;margin-top:.35rem;color:#a32118;font-weight:650}';s.textContent+='.creator-table-sort,.visual-table-sort{display:inline-flex;align-items:center;gap:7px;min-height:44px;max-width:100%;border:0;background:transparent;color:inherit;text-align:inherit;font:inherit;cursor:pointer;overflow-wrap:anywhere}.creator-table-sort:focus-visible,.visual-table-sort:focus-visible{outline:2px solid currentColor;outline-offset:2px}.creator-carousel-controls,.visual-carousel-controls{flex-wrap:wrap}[data-carousel-index],[data-structured-carousel-index]{min-height:44px;max-width:100%;border:1px solid #64748b;border-radius:7px;background:#334155;color:#fff;padding:6px}.preview-width-form{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.preview-width-form input{width:88px;min-height:44px;padding:4px 8px;font:inherit}.preview-width-form button,.creator-form-retry{min-height:44px;padding:6px 12px}.preview-width-error:not(:empty){flex-basis:100%}.creator-form[aria-busy=true]{cursor:progress}';s.textContent+="@media(max-width:280px){.site-header .nav{gap:6px;min-height:60px;height:auto;flex-wrap:wrap;padding-block:6px}.site-header .nav>.brand{flex:1 1 0;min-width:0;max-width:100%;overflow:hidden}.site-header .nav .brand-logo{max-width:100%;width:100%;height:auto}.site-header .nav-actions{flex:0 0 auto;min-width:0;margin-inline-start:auto}.site-header .menu-button{max-width:100%;flex-shrink:0}.site-header .header-cta,.site-header .public-header-status{display:none}}.creator-sponsor-invitation[data-invitation-paused] .creator-invitation-window{overflow-x:auto;overflow-y:hidden;mask-image:none;scrollbar-width:thin;overscroll-behavior-inline:contain}.creator-sponsor-invitation[data-invitation-paused] .creator-invitation-rail{animation-name:none;animation-play-state:paused;transform:none}.creator-sponsor-invitation[data-invitation-paused] .creator-invitation-rail>div+div{display:none}.creator-invitation-manual-controls{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}.creator-invitation-manual-controls[hidden]{display:none!important}.creator-invitation-manual-controls button{min-width:44px;min-height:44px;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer}@media(prefers-reduced-motion:reduce){.creator-invitation-manual-controls{display:none!important}}";document.head.appendChild(s)}
 let currentDevice=deviceForViewportWidth(window.innerWidth),currentAuthorViewportWidth=window.innerWidth,activeAuthorPage=null;
 const authoredBindings=new WeakMap();
 function authorScope(page,width=currentAuthorViewportWidth){
  if(!page||!Object.hasOwn(page.settings??{},'authoredBreakpoints'))return {device:currentDevice,registry:undefined};
  let context=authoredBindings.get(page);if(!context){context=bindProjectedAuthoredViewport(page,{pageId:page.id,pageRevision:page.revision});authoredBindings.set(page,context);}
  const scope=authoredViewportAtWidth(context,width);if(!scope)throw Error('invalid-authored-viewport');return {device:scope.authoredScope,registry:context.registry};
 }
 function authoredVisible(page,node){const scope=authorScope(page);return isVisibleOnDevice(node,scope.device,scope.registry);}
 function visibleDescendants(page){const scope=authorScope(page);return collectVisibleDescendants(page,scope.device,scope.registry);}
 function authoredStyles(root,page){const scope=authorScope(page);applyStateStyles(root,page,scope.device,scope.registry);}
 function authoredMotion(root,page){const scope=authorScope(page);return mountPublishedMotionKeyframes(root,page,scope.device,scope.registry,currentDevice);}

 let scheduleCache=new Map();
 const paritySchedulePresentation=new Map();
 const parityParams=new URL(location.href).searchParams;
 const collectParitySchedules=parityParams.get("preview")==="1"&&parityParams.get("embed")==="1"&&/^sanci9517-editor-parity-[a-f0-9]{64}$/.test(parityParams.get("inspectChannel")||"")&&Boolean(document.querySelector('meta[name="sanci-draft-page-id"]')?.content)&&/^[a-f0-9]{64}$/.test(document.querySelector('meta[name="sanci-draft-binding"]')?.content||"");
 let scheduleFailures=new Set();
 let scheduleWeekByNode=new Map();
 const scheduleWeekViewByNode=new Map();
 const schedulePickedDayByNode=new Map();
 let schedulePageId=null;
 let scheduleActiveNodes=new Map();
 const scheduleWeekPending=new Map();
 const publicFontDescriptors=new Map();
 let publicFontDescriptorScope='',renderPublicFontFaces=()=>{};
 function syncPublicFontFaces(documentModel,preview){
  let sheet=document.getElementById('published-media-font-faces');if(!sheet){sheet=document.createElement('style');sheet.id='published-media-font-faces';document.head.append(sheet)}
  const creatorScope=preview?creatorPreviewScope:creatorPublicScope;
  const scope=(creatorScope||'default')+'|'+(preview?'draft':'published');
  if(scope!==publicFontDescriptorScope){publicFontDescriptors.clear();publicFontDescriptorScope=scope}
  const ids=[...collectFontAssetIds(documentModel)];
  sheet.dataset.fontAssetIds=ids.join(',');
  const paths=new Map(ids.map(id=>{const url=creatorScope?(preview?creatorScope+'/media?id='+id:creatorScope+'/published-media/'+id):preview?'/api/admin/media?id='+id:'/media/'+id;const descriptorUrl=creatorScope?(preview?creatorScope+'/media?fontDescriptor=1&id='+id:creatorScope+'/published-media/'+id+'?fontDescriptor=1'):preview?'/api/admin/media?fontDescriptor=1&id='+id:'/media/'+id+'?fontDescriptor=1';return[id,{url,descriptorUrl}]}));
  // A denied or unavailable descriptor never creates a speculative binary
  // request. The authored fallback stack remains usable without the WOFF2.
  renderPublicFontFaces=()=>{const css=ids.map(id=>{const entry=publicFontDescriptors.get(id);return entry?.face?mediaFontFaceRule(id,paths.get(id).url,entry.face):''}).join('');if(sheet.textContent!==css)sheet.textContent=css};
  renderPublicFontFaces();
  for(const id of ids){
   if(publicFontDescriptors.has(id))continue;
   const pending={};publicFontDescriptors.set(id,pending);
   fetch(paths.get(id).descriptorUrl,{credentials:'same-origin',headers:{Accept:'application/json'}})
    .then(response=>response.ok?response.json():null).then(payload=>{
     if(publicFontDescriptors.get(id)!==pending)return;
     const face=payload?.data;
     if(face?.id===id&&face.fontWeight&&['normal','italic'].includes(face.fontStyle))pending.face=normalizeMediaFontFace(face);
     renderPublicFontFaces();
    }).catch(()=>{if(publicFontDescriptors.get(id)===pending)renderPublicFontFaces()});
  }
 }
 let pageLoadToken=0;
 let cleanupMotionKeyframes=()=>{};
 const scheduleConfig=value=>normalizeScheduleConfig(value??{});
 function unavailableScheduleHtml(n,childrenHtml='',pageContext=null){return '<section class="visual-editor-node visual-schedule"'+scheduleForegroundAttribute(n,pageContext)+' style="'+style(n,pageContext)+'"><div class="visual-schedule-header"><strong>Adásrend</strong></div><p class="visual-schedule-error" role="status">Az adásrend átmenetileg nem tölthető be. Kérjük, próbáld meg később.</p>'+childrenHtml+'</section>'}
 const currentScheduleView=(nodeId,cfg)=>{
  const saved=scheduleWeekViewByNode.get(nodeId);
  if(!cfg.allowWeekViewToggle){scheduleWeekViewByNode.delete(nodeId);return cfg.weekView}
  return saved?.initial===cfg.weekView?saved.view:cfg.weekView;
 };
 function scheduleWeekMarkup(nodeId,cfg,weekStart,{initial=false}={}){
  const key=scheduleKey(cfg,weekStart),failed=scheduleFailures.has(key)||!scheduleCache.has(key),items=failed?[]:(scheduleCache.get(key)||[]),now=Date.now(),view=currentScheduleView(nodeId,cfg),selectedDay=schedulePickedDayByNode.get(nodeId);
  if(collectParitySchedules)paritySchedulePresentation.set(nodeId,{key,failed,items,weekStart,view,selectedDay,dayPicker:creatorSnapshot,initial,now});
  const notice=failed?'<p class="visual-schedule-error" role="status">'+(initial?'Az adásrend most nem tölthető be. A hetet újra kiválasztva ismét próbálkozhatsz.':'A heti adások nem tölthetők be. Próbáld újra.')+'</p>':'';
  return notice+scheduleArtworkPaths(renderScheduleWeek(items,weekStart,cfg,currentBudapestDate(new Date(now)),{unavailable:failed,view,dayPicker:creatorSnapshot,selectedDay,now}));
 }
 function scheduleObservation(cfg,weekStart){
  const key=scheduleKey(cfg,weekStart);
  return scheduleFailures.has(key)||!scheduleCache.has(key)?'unavailable':scheduleCache.get(key).length?'ready':'empty';
 }
 function scheduleForegroundAttribute(n,pageContext){const scope=authorScope(pageContext);return (authoredScheduleForeground(pageContext,n,scope.device,scope.registry)?' data-schedule-authored-foreground="1"':'')+(authoredScheduleSurface(n,scope.device,scope.registry)?' data-schedule-authored-surface="1"':'');}
 function scheduleHtml(n,childrenHtml='',pageContext=null){
  let cfg;try{cfg=scheduleConfig(n.props?.schedule)}catch{return unavailableScheduleHtml(n,childrenHtml,pageContext)}
  const weekStart=cfg.mode==='week'?(scheduleWeekByNode.get(n.id)||currentBudapestMonday()):null;
  const attrs=' class="visual-editor-node visual-schedule" data-schedule-node="'+esc(n.id)+'" data-creator-schedule-state="'+scheduleObservation(cfg,weekStart)+'" style="'+style(n,pageContext)+'"';
  const authoredForeground=scheduleForegroundAttribute(n,pageContext);
  if(cfg.mode==='week')return '<section'+attrs+authoredForeground+' data-schedule-week-node="'+esc(n.id)+'">'+scheduleWeekMarkup(n.id,cfg,weekStart,{initial:true})+childrenHtml+'</section>';
  const key=scheduleKey(cfg,weekStart),failed=scheduleFailures.has(key)||!scheduleCache.has(key),items=failed?[]:(scheduleCache.get(key)||[]),now=Date.now();
  if(collectParitySchedules)paritySchedulePresentation.set(n.id,{key,failed,items,weekStart,now});
  if(failed||!scheduleCache.has(key))return unavailableScheduleHtml(n,childrenHtml,pageContext).replace('<section ', '<section data-creator-schedule-state="unavailable" ');
  return '<section'+attrs+authoredForeground+'>'+(cfg.hideHeading===true?'':'<div class="visual-schedule-header"><strong>Adásrend</strong></div>')+scheduleArtworkPaths(renderScheduleList(items,cfg,{now}))+(cfg.showCalendarExport?'<p class="sanci-week-export-status" role="status" aria-live="polite"></p>':'')+childrenHtml+'</section>';
 }
 // Local calendar file from the already-visible, validated public projection.
 // No API call, provider operation or stored selection on display/export clicks.
 function saveScheduleCalendar(host,items,cfg,filename){
  const status=host.querySelector('.sanci-week-export-status');
  let objectUrl=null,link=null;
  try{
   const file=scheduleCalendarFile(items,cfg);
   if(!file){if(status)status.textContent='Nincs már menthető jövőbeli adás.';return}
   objectUrl=URL.createObjectURL(new Blob([file],{type:'text/calendar;charset=utf-8'}));
   link=document.createElement('a');link.href=objectUrl;link.download=filename;document.body.append(link);link.click();
   if(status)status.textContent='Naptárfájl elkészült.';
  }catch{if(status)status.textContent='A naptárfájl nem menthető.'}
  finally{link?.remove();if(objectUrl)setTimeout(()=>URL.revokeObjectURL(objectUrl),20000)}
 }
 // Preserve actual authored child DOM (and its listeners) during a schedule-only refresh.
 function replaceScheduleWeekMarkup(host,markup){
  const authoredChildren=Array.from(host.children).filter(child=>child.hasAttribute('data-node-id'));
  host.innerHTML=markup;
  host.append(...authoredChildren);
 }
 // Week/view navigation updates only the selected Schedule node. Selection
 // survives responsive redraws on this page and is never persisted as a draft.

 const scheduleCanvas=document.getElementById('content-canvas');
 scheduleCanvas?.addEventListener('keydown',event=>{
  if(!(event.target instanceof Element))return;
  const button=event.target.closest('button[data-schedule-pick-day]');
  if(!button||button.disabled||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return;
  const buttons=[...button.closest('.sanci-week-strip').querySelectorAll('button[data-schedule-pick-day]')];
  const i=buttons.indexOf(button), j={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}[event.key];
  if(!Number.isInteger(j))return;
  event.preventDefault();
  buttons[j]?.click();
 });
 scheduleCanvas?.addEventListener('click',async event=>{
  const target=event.target;
  if(!(target instanceof Element))return;
  const button=target.closest('button[data-schedule-week-action],button[data-schedule-week-view],button[data-schedule-pick-day],button[data-schedule-event-export],button[data-schedule-week-export]');
  const host=button?.closest('section[data-schedule-node]');
  if(!button||!host||button.disabled)return;
  const nodeId=host.dataset.scheduleNode,node=scheduleActiveNodes.get(nodeId);
  if(!node||scheduleWeekPending.has(nodeId))return;
  let cfg;try{cfg=scheduleConfig(node.props?.schedule)}catch{return}
  const previous=cfg.mode==='week'?(scheduleWeekByNode.get(nodeId)||currentBudapestMonday()):null;
  if(button.hasAttribute('data-schedule-event-export')||button.hasAttribute('data-schedule-week-export')){
   if(!cfg.showCalendarExport)return;
   const key=scheduleKey(cfg,previous);if(scheduleFailures.has(key))return;
   const cached=scheduleCache.get(key)||[];
   const visible=cfg.mode==='week'?weekScheduleDays(cached,previous).flatMap(day=>day.items):cached;
   if(button.hasAttribute('data-schedule-event-export'))saveScheduleCalendar(host,visible.filter(item=>item.id===button.dataset.scheduleEventExport),cfg,'sanci-adas.ics');
   else if(cfg.mode==='week')saveScheduleCalendar(host,visible,cfg,'sanci-adasrend-'+previous+'.ics');
   return;
  }
  if(cfg.mode!=='week')return;
  const pickedDay=button.dataset.schedulePickDay;
  if(pickedDay){
   if(!scheduleUsesDayPicker(cfg,creatorSnapshot)||currentScheduleView(nodeId,cfg)!=='week'||!weekScheduleDays([],previous).some(d=>d.date===pickedDay))return;
   schedulePickedDayByNode.set(nodeId,pickedDay);
   replaceScheduleWeekMarkup(host,scheduleWeekMarkup(nodeId,cfg,previous));appendSanciSchedulePick(host);
   host.querySelector('button[data-schedule-pick-day="'+pickedDay+'"]')?.focus();return;
  }
  const view=button.dataset.scheduleWeekView;
  if(view){
   if(!cfg.allowWeekViewToggle||!['week','list'].includes(view))return;
   scheduleWeekViewByNode.set(nodeId,{initial:cfg.weekView,view});
   replaceScheduleWeekMarkup(host,scheduleWeekMarkup(nodeId,cfg,previous));appendSanciSchedulePick(host);
   host.querySelector('button[data-schedule-week-view="'+view+'"]')?.focus();return;
  }
  const action=button.dataset.scheduleWeekAction;
  let selected;try{selected=action==='today'?currentBudapestMonday():action==='previous'?shiftScheduleWeek(previous,-1):action==='next'?shiftScheduleWeek(previous,1):null}catch{return}
  if(!selected)return;
  // Repeated navigation remains bounded; no unbounded client cache or date
  // probing outside the owner API's supported calendar period.
  if(selected<'2000-01-03'||selected>'2100-12-27')return;
  const key=scheduleKey(cfg,selected),token=pageLoadToken;
  scheduleWeekPending.set(nodeId,token);
  host.setAttribute('aria-busy','true');
  host.querySelectorAll('button[data-schedule-week-action],button[data-schedule-week-view],button[data-schedule-pick-day],button[data-schedule-event-export],button[data-schedule-week-export]').forEach(b=>{if(b.closest('section[data-schedule-node]')===host)b.disabled=true});
  try{
   if(!scheduleCache.has(key)){
    host.dataset.creatorScheduleState='loading';
    const items=await fetchScopedSchedule(cfg,selected);
    if(token===pageLoadToken){scheduleCache.set(key,items);
     if(scheduleCache.size>128){const active=new Set([...scheduleActiveNodes.values()].map(entry=>{try{const config=scheduleConfig(entry.props?.schedule);return scheduleKey(config,config.mode==='week'?(scheduleWeekByNode.get(entry.id)||currentBudapestMonday()):null)}catch{return ''}}));const oldest=[...scheduleCache.keys()].find(candidate=>candidate!==key&&!active.has(candidate));if(oldest)scheduleCache.delete(oldest);}}
   }
   if(token===pageLoadToken)scheduleFailures.delete(key);
  }catch{if(token===pageLoadToken){scheduleFailures.add(key);if(scheduleFailures.size>128)scheduleFailures.delete(scheduleFailures.values().next().value)}}
  finally{
   if(scheduleWeekPending.get(nodeId)===token)scheduleWeekPending.delete(nodeId);
   if(token===pageLoadToken&&host.isConnected){
    scheduleWeekByNode.set(nodeId,selected);
    if(selected!==previous)schedulePickedDayByNode.delete(nodeId);
    replaceScheduleWeekMarkup(host,scheduleWeekMarkup(nodeId,cfg,selected));
    host.dataset.creatorScheduleState=scheduleObservation(cfg,selected);
    appendSanciSchedulePick(host);
    host.removeAttribute('aria-busy');
    host.querySelector('button[data-schedule-week-action="'+action+'"]')?.focus();
   }
  }
 });

 // The authenticated shell pins the exact draft shown by this toolbar. Every
 // iframe/JSON request carries the same binding, even after changing viewport.
 function applyPreviewBinding(query,fallback=query){
  const binding=document.querySelector('meta[name="sanci-draft-binding"]')?.content||fallback.get('binding');
  const pageId=document.querySelector('meta[name="sanci-draft-page-id"]')?.content||fallback.get('pageId');
  if(binding)query.set('binding',binding);
  if(pageId)query.set('pageId',pageId);
  if(!creatorSnapshot&&fallback.get('shellDraft')==='1'){
   const shellBinding=document.querySelector('meta[name="sanci-draft-shell-binding"]')?.content;
   query.set('shellDraft','1');
   if(shellBinding)query.set('shellBinding',shellBinding);
  }
 }
 function setupPreview(){
  const params=new URL(location.href).searchParams;
  // Only the authenticated outer toolbar mounts comparison frames. Each
  // embedded document remains the existing public renderer at its real size.
  if(!previewMedia||params.get('preview')!=='1'||params.get('embed')==='1')return false;
  const body=document.body,toolbar=document.createElement('div'),shell=document.createElement('div');
  toolbar.className='preview-toolbar';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Előnézeti képernyőméret');
  toolbar.innerHTML='<span>Mentett piszkozat előnézete</span><button type="button" data-preview-device="desktop">Asztali</button><button type="button" data-preview-device="tablet">Tablet</button><button type="button" data-preview-device="mobile">Mobil</button><form class="preview-width-form"><label for="previewWidth">Szélesség (px)</label><input id="previewWidth" type="number" inputmode="numeric" step="1" required><label for="previewHeight">Magasság (px)</label><input id="previewHeight" type="number" inputmode="numeric" step="1" required><button type="submit">Alkalmaz</button><span class="preview-width-error" role="status" aria-live="polite"></span></form><label class="preview-preset-label" for="previewPreset">Képernyőminta</label><select id="previewPreset"><option value="">Egyedi méret</option></select><button id="previewRotate" type="button">Elforgatás</button><button id="previewCompare" type="button" aria-pressed="false">Három nézet összehasonlítása</button><span id="previewCompareStatus" role="status" aria-live="polite"></span>';
  const styles=document.createElement('style');styles.textContent='.preview-toolbar{flex-wrap:wrap;justify-content:flex-start}.preview-toolbar .preview-width-form{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.preview-toolbar input,.preview-toolbar select{max-width:100%;min-height:40px;padding:5px 8px;box-sizing:border-box;border:1px solid #536078;border-radius:6px;background:#111827;color:#e8eff9;font:inherit}.preview-toolbar input{width:88px}.preview-toolbar button{min-height:40px}.preview-toolbar button:disabled,.preview-toolbar select:disabled{opacity:.55}.preview-toolbar [aria-invalid=true]{outline:2px solid #f87171}.preview-toolbar #previewCompareStatus{font-size:12px;flex-basis:100%}.preview-shell.preview-comparison{align-items:flex-start;gap:16px;box-sizing:border-box;overflow-x:auto;min-width:0}.preview-comparison-card{flex:1 0 220px;min-width:220px;max-width:none;display:grid;gap:8px;align-content:start;color:#e8eff9}.preview-comparison-card>header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;font:600 13px system-ui}.preview-comparison-card button{min-height:40px;border:1px solid #536078;border-radius:6px;padding:6px 10px;background:#111827;color:#e8eff9;cursor:pointer}.preview-comparison-stage{position:relative;overflow:hidden;background:#0b1020;border:1px solid #536078;border-radius:6px;box-sizing:content-box}.preview-comparison-stage iframe{position:absolute;inset:0 auto auto 0;transform-origin:top left;max-width:none;border:0;background:#fff}.preview-comparison-scale,.preview-comparison-scope{font-size:12px;color:#aebbd0}.preview-comparison-scope{flex-basis:100%;overflow-wrap:anywhere}';
  document.head.append(styles);
  shell.className='preview-shell';shell.style.justifyContent='flex-start';shell.style.overflowX='auto';
  body.replaceChildren(toolbar,shell);
  if(body.dataset.pageHydration)body.dataset.pageHydration="ready";
  const widthInput=toolbar.querySelector('#previewWidth'),heightInput=toolbar.querySelector('#previewHeight'),widthError=toolbar.querySelector('.preview-width-error'),presetSelect=toolbar.querySelector('#previewPreset'),rotate=toolbar.querySelector('#previewRotate'),compare=toolbar.querySelector('#previewCompare'),compareStatus=toolbar.querySelector('#previewCompareStatus');
  for(const field of [widthInput,heightInput]){field.min=String(MIN_PREVIEW_WIDTH);field.max=String(MAX_PREVIEW_WIDTH)}
  for(const preset of PREVIEW_DEVICE_PRESETS){const option=document.createElement('option');option.value=preset.id;option.textContent=preset.label+' · '+preset.width+' × '+preset.height; presetSelect.append(option)}
  // An exact binding comes from the Worker-issued meta, never from a
  // client-supplied snapshot or a new unbound draft fetch.
  const binding=document.querySelector('meta[name="sanci-draft-binding"]')?.content;
  const pageId=document.querySelector('meta[name="sanci-draft-page-id"]')?.content;
  const canCompare=/^[a-f0-9]{64}$/.test(binding||'')&&Boolean(pageId);
  const perfButton=document.createElement('button'),perfStatus=document.createElement('span');
  perfButton.id='previewPerformance';perfButton.type='button';perfButton.textContent='Teljesítményminta (3 mp)';perfButton.disabled=!canCompare;perfButton.title='Helyi böngészős minta, nem látogatói analitika. Nem mér induló betöltést.';
  perfStatus.id='previewPerformanceStatus';perfStatus.setAttribute('role','status');perfStatus.setAttribute('aria-live','polite');perfStatus.style.cssText='font-size:12px;flex-basis:100%;overflow-wrap:anywhere;min-height:1.2em';
  toolbar.insertBefore(perfButton,compareStatus);toolbar.append(perfStatus);
  let perfCancel=null,perfTicket=0,perfRunning=false;
  function resetPerformance(message=''){const cancel=perfCancel;perfCancel=null;perfTicket++;perfRunning=false;cancel?.();perfButton.textContent='Teljesítményminta (3 mp)';perfStatus.textContent=message}
  perfButton.onclick=async()=>{
   if(perfRunning){resetPerformance('A mérés megszakadt.');return;}
   if(!canCompare||comparison)return;
   const frame=shell.querySelector('iframe.preview-viewport');if(!frame)return;
   const ticket=++perfTicket;perfRunning=true;perfButton.textContent='Mérés megszakítása';perfStatus.textContent='Helyi 3 másodperces minta folyamatban. Maradj ezen a lapon.';
   try{
    const module=await import('../editor-v2/core/preview-performance.js?v=20261222-res013-font-registry-v2&yts=L');
    if(ticket!==perfTicket)return;
    const cancel=module.measurePreviewFrame(frame,{binding,pageId},{onResult:result=>{if(ticket!==perfTicket)return;perfRunning=false;perfCancel=null;perfButton.textContent='Teljesítményminta (3 mp)';perfStatus.textContent=module.formatPreviewPerformance(result)}});
    if(perfRunning&&ticket===perfTicket)perfCancel=cancel;
   }catch{if(ticket===perfTicket)resetPerformance('A helyi teljesítményminta nem érhető el.');}
  };
  window.addEventListener('pagehide',()=>resetPerformance(),{once:true});
  compare.disabled=!canCompare;if(!canCompare)compare.title='Az összehasonlításhoz nyisd meg a mentett piszkozatot a szerkesztőből.';
  if(!creatorSnapshot&&body.dataset.sanciShell==='1'&&canCompare&&location.pathname!=='/p/'+SANCI_SITE_SHELL_SLUG){
   const useShellDraft=params.get('shellDraft')==='1';
   const shellToggle=document.createElement('button');shellToggle.type='button';shellToggle.id='previewShellDraft';
   shellToggle.textContent='Mentett fejléc- és láblécpiszkozat';shellToggle.setAttribute('aria-pressed',String(useShellDraft));
   shellToggle.title='Csak az előnézetben látszik. Nem tesz közzé változtatásokat.';
   shellToggle.addEventListener('click',()=>{
    const url=new URL(location.href);
    url.searchParams.set('binding',binding);url.searchParams.set('pageId',pageId);
    url.searchParams.delete('shellBinding');
    if(useShellDraft)url.searchParams.delete('shellDraft');else url.searchParams.set('shellDraft','1');
    location.assign(url);
   });
   toolbar.insertBefore(shellToggle,compareStatus);
  }
  const requestedWidths=previewWidthsFromParams(params),requestedHeights=previewHeightsFromParams(params);
  const remembered=Object.fromEntries(Object.keys(VIEWPORT_WIDTHS).map(device=>[device,{width:requestedWidths[device]??VIEWPORT_WIDTHS[device],height:requestedHeights[device]??PREVIEW_HEIGHTS[device]}]));
  let activeDevice='desktop',comparison=false,resizeObserver=null,comparisonCards=[];const frameObservers=new Set();
  const setStatus=message=>{compareStatus.textContent=message};
  function embeddedUrl(size){
   const url=new URL(location.href);
   url.searchParams.set('preview','1');url.searchParams.set('device',size.device);url.searchParams.set('width',String(size.width));url.searchParams.set('height',String(size.height));
   for(const key of ['embed','compare','desktopWidth','tabletWidth','mobileWidth','desktopHeight','tabletHeight','mobileHeight'])url.searchParams.delete(key);applyPreviewBinding(url.searchParams);
   return url;
  }
  function outerPreviewUrl(size,compared){
   const url=embeddedUrl(size);
   // These are view preferences only. Exact Worker-issued draft binding and
   // page identity still pin the snapshot; never send sibling preferences to embeds.
   if(canCompare){
    if(compared)url.searchParams.set('compare','1');
    for(const viewport of comparisonViewports(remembered)){
     url.searchParams.set(viewport.device+'Width',String(viewport.width));
     url.searchParams.set(viewport.device+'Height',String(viewport.height));
    }
   }
   return url;
  }
  function detachFrameObservers(){for(const stop of frameObservers)stop();frameObservers.clear()}
  window.addEventListener('pagehide',detachFrameObservers,{once:true});
  function frameFor(size,onScope){
   const iframe=document.createElement('iframe');iframe.className='preview-viewport';
   iframe.title=PREVIEW_DEVICE_LABELS[size.device]+' előnézet, '+size.width+' × '+size.height+' px';
   iframe.dataset.previewViewport=size.device;iframe.referrerPolicy='no-referrer';
   iframe.style.cssText='display:block;width:'+size.width+'px;height:'+size.height+'px;max-width:none;border:0;background:#fff';
   let observer=null;
   const inspectScope=()=>{
    observer?.disconnect();observer=null;onScope?.(null);
    if(!canCompare||!onScope)return;
    try{
     const doc=iframe.contentDocument;
     if(!doc||doc.location.origin!==location.origin||doc.querySelector('meta[name="sanci-draft-binding"]')?.content!==binding||doc.querySelector('meta[name="sanci-draft-page-id"]')?.content!==pageId||iframe.contentWindow.innerWidth!==size.width||iframe.contentWindow.innerHeight!==size.height)return;
     const canvas=doc.getElementById('content-canvas');if(!canvas)return;
     const update=()=>{
      if(!iframe.isConnected||iframe.contentDocument!==doc)return;
      const label=canvas.dataset.previewAuthorScope;
      onScope(canvas.dataset.previewPerfReady==='1'&&typeof label==='string'&&label.trim()===label&&label.length>0&&label.length<=64&&!/[\p{Cc}\p{Cf}]/u.test(label)?label:null);
     };
     observer=new MutationObserver(update);observer.observe(canvas,{attributes:true,attributeFilter:['data-preview-author-scope','data-preview-perf-ready']});update();
    }catch{onScope(null)}
   };
   iframe.addEventListener('load',inspectScope);
   frameObservers.add(()=>{iframe.removeEventListener('load',inspectScope);observer?.disconnect();observer=null});
   const embedded=embeddedUrl(size);embedded.searchParams.set('embed','1');iframe.src=embedded.toString();
   return iframe;
  }
  function stopComparison(){
   resizeObserver?.disconnect();resizeObserver=null;detachFrameObservers();comparisonCards=[];comparison=false;
   shell.classList.remove('preview-comparison');compare.setAttribute('aria-pressed','false');
   for(const field of [widthInput,heightInput,presetSelect,rotate])field.disabled=false;
   toolbar.querySelector('.preview-width-form button').disabled=false;
  }
  function updateInputs(size){
   widthInput.value=String(size.width);heightInput.value=String(size.height);
   widthError.textContent='';for(const field of [widthInput,heightInput])field.removeAttribute('aria-invalid');
   presetSelect.value=PREVIEW_DEVICE_PRESETS.find(p=>p.width===size.width&&p.height===size.height)?.id||'';
   toolbar.querySelectorAll('[data-preview-device]').forEach(button=>{
    const active=button.dataset.previewDevice===size.device&&!comparison;
    button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
   });
  }
  function setDevice(device,width=remembered[device]?.width,height=remembered[device]?.height){
   const size=previewDimensions(width,height);
   if(!size||size.device!==device)return false;
   resetPerformance();perfButton.disabled=!canCompare;stopComparison();remembered[device]={width:size.width,height:size.height};activeDevice=device;currentDevice=device;currentAuthorViewportWidth=size.width;
   updateInputs(size);
   const frame=document.createElement('div');frame.className='preview-frame preview-'+device;
   frame.style.cssText='flex:0 0 auto;max-width:none;margin:0 auto;overflow:visible;min-height:0;width:'+size.width+'px';
   const status=PREVIEW_DEVICE_LABELS[device]+' · '+size.width+' × '+size.height+' CSS px · mentett piszkozat.';
   frame.append(frameFor(size,label=>{if(!comparison&&activeDevice===size.device)setStatus(status+(canCompare?' Stílus: '+(label??'—'):''))}));shell.replaceChildren(frame);
   const url=outerPreviewUrl(size,false);history.replaceState(null,'',url.toString());
   setStatus(status+(canCompare?' Stílus: —':''));
   return true;
  }
  function resizeComparison(){
   for(const {card,stage,iframe,size,scaleLabel} of comparisonCards){
    const scale=Math.min(1,Math.max(1,card.clientWidth-2)/size.width);
    stage.style.width=(size.width*scale)+'px';stage.style.height=(size.height*scale)+'px';
    iframe.style.transform='scale('+scale+')';scaleLabel.textContent='Megjelenítési nagyítás: '+Math.round(scale*100)+'%';
   }
  }
  function showComparison(){
   if(!canCompare||comparison)return;
   resetPerformance('Teljesítményminta egyetlen aktív nézetben indítható.');perfButton.disabled=true;stopComparison();comparison=true;compare.setAttribute('aria-pressed','true');shell.classList.add('preview-comparison');
   for(const field of [widthInput,heightInput,presetSelect,rotate])field.disabled=true;
   toolbar.querySelector('.preview-width-form button').disabled=true;
   toolbar.querySelectorAll('[data-preview-device]').forEach(button=>{button.classList.remove('active');button.setAttribute('aria-pressed','false')});
   const cards=[];
   for(const size of comparisonViewports(remembered)){
    const card=document.createElement('section');card.className='preview-comparison-card';card.dataset.previewDeviceCard=size.device;
    const header=document.createElement('header'),label=document.createElement('strong'),open=document.createElement('button');
    label.textContent=PREVIEW_DEVICE_LABELS[size.device]+' · '+size.width+' × '+size.height+' px';
    open.type='button';open.textContent='Nagy nézet';open.setAttribute('aria-label',PREVIEW_DEVICE_LABELS[size.device]+' megnyitása teljes méretben');open.onclick=()=>setDevice(size.device,size.width,size.height);
    const authoredLabel=document.createElement('small');authoredLabel.className='preview-comparison-scope';authoredLabel.dataset.previewAuthoredScope=size.device;authoredLabel.textContent='Stílus: —';
    header.append(label,authoredLabel,open);
    const stage=document.createElement('div');stage.className='preview-comparison-stage';
    const iframe=frameFor(size,label=>{authoredLabel.textContent='Stílus: '+(label??'—')}),scaleLabel=document.createElement('small');scaleLabel.className='preview-comparison-scale';
    stage.append(iframe);card.append(header,stage,scaleLabel);cards.push(card);comparisonCards.push({card,stage,iframe,size,scaleLabel});
   }
   shell.replaceChildren(...cards);resizeComparison();const url=outerPreviewUrl({device:activeDevice,...remembered[activeDevice]},true);history.replaceState(null,'',url.toString());
   if(typeof ResizeObserver==='function'){resizeObserver=new ResizeObserver(resizeComparison);for(const {card} of comparisonCards)resizeObserver.observe(card)}
   setStatus('Ugyanaz a mentett piszkozat három valódi CSS nézetben. A képek arányosan kicsinyítettek; a töréspontok valódi szélességen működnek. A Stílus a tényleges szerkesztett töréspont; a nem mentett szerkesztések nem jelennek meg.');
  }
  compare.onclick=()=>{if(comparison)setDevice(activeDevice);else showComparison()};
  toolbar.querySelectorAll('[data-preview-device]').forEach(button=>button.onclick=()=>setDevice(button.dataset.previewDevice));
  function applyDimensions(){
   const size=previewDimensions(widthInput.value,heightInput.value);
   if(!size){for(const field of [widthInput,heightInput]){if(normalizePreviewWidth(field.value)===null)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid')}widthError.textContent='Mindkét méret 240–2560 közötti egész szám legyen.';return false}
   return setDevice(size.device,size.width,size.height);
  }
  toolbar.querySelector('.preview-width-form').addEventListener('submit',event=>{event.preventDefault();applyDimensions()});
  presetSelect.onchange=()=>{const preset=PREVIEW_DEVICE_PRESETS.find(p=>p.id===presetSelect.value);if(preset)setDevice(deviceForViewportWidth(preset.width),preset.width,preset.height)};
  rotate.onclick=()=>{const {width,height}=remembered[activeDevice];setDevice(deviceForViewportWidth(height),height,width)};
  window.addEventListener('resize',()=>{if(comparison)resizeComparison()},{passive:true});
  const requestedWidth=normalizePreviewWidth(params.get('width')),requestedDevice=requestedWidth===null?(Object.hasOwn(VIEWPORT_WIDTHS,params.get('device'))?params.get('device'):'desktop'):deviceForViewportWidth(requestedWidth);
  const initialWidth=requestedWidth??remembered[requestedDevice].width,initialHeight=normalizePreviewWidth(params.get('height'))??remembered[requestedDevice].height;
  if(params.get('compare')==='1'&&canCompare){activeDevice=requestedDevice;remembered[requestedDevice]={width:initialWidth,height:initialHeight};updateInputs({device:requestedDevice,width:initialWidth,height:initialHeight});showComparison()}
  else setDevice(requestedDevice,initialWidth,initialHeight);
  return true;
 }
 async function sendEditorParitySnapshot(page,slug,canvas){
  const params=new URL(location.href).searchParams,channelName=params.get('inspectChannel');
  if(params.get('preview')!=='1'||params.get('embed')!=='1'||!/^sanci9517-editor-parity-[a-f0-9]{64}$/.test(channelName||'')||
     !page?.id||!page?.rootId||document.querySelector('meta[name="sanci-draft-page-id"]')?.content!==page.id||
     !/^[a-f0-9]{64}$/.test(document.querySelector('meta[name="sanci-draft-binding"]')?.content||''))return;
  const device=currentDevice,width=window.innerWidth,height=window.innerHeight,root=canvas;
  if(!root||!Number.isInteger(width)||width<MIN_PREVIEW_WIDTH||width>MAX_PREVIEW_WIDTH)return;
  // The comparison measures its real bound draft viewport, not a frame
  // before intrinsic image dimensions are known. Only private same-origin
  // library images are eagerly loaded here, never in the published visitor.
  if(privateDraftMedia){
   const images=[...canvas.querySelectorAll('img')].filter(img=>{const src=img.getAttribute('src')||'';return /^\/api\/admin\/media\?id=[0-9a-f-]{36}$/i.test(src)});
   for(const img of images)img.loading='eager';
   let timer;
   try{await Promise.race([Promise.allSettled(images.map(img=>img.decode())),new Promise(resolve=>{timer=setTimeout(resolve,3000)})])}finally{clearTimeout(timer)}
   // A stalled/broken image remains its real measured size; do not pretend
   // it loaded or adjust the comparison tolerance.
   if(!root.isConnected)return;
  }
  // Measure only after the hydration cover is withdrawn. Its temporary
  // overflow:hidden otherwise suppresses the classic viewport scrollbar.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  // Use the rendered font faces for parity, not a transient fallback while
  // a webfont is loading. Timeout fails closed rather than inventing geometry.
  if(document.fonts?.ready){let fontTimer;try{const ready=await Promise.race([document.fonts.ready.then(()=>true),new Promise(resolve=>{fontTimer=setTimeout(()=>resolve(false),5000)})]);if(!ready)return;}finally{clearTimeout(fontTimer)}}
  if(!root.isConnected||currentDevice!==device||window.innerWidth!==width||window.innerHeight!==height)return;
  const contentWidth=document.documentElement.clientWidth;if(!validParityContentWidth(width,contentWidth))return;
  const origin=root.getBoundingClientRect(),nodes=[];
  const elements=[{id:page.rootId,element:root},...[...canvas.querySelectorAll('[data-node-id]')].filter(element=>element.dataset.nodeId!==page.rootId).map(element=>({id:element.dataset.nodeId,element}))];
  for(const {id,element} of elements){
   if(!id)continue;const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
   const surface=element.querySelector(':scope > .public-plain-text-clamp');const surfaceStyle=surface?getComputedStyle(surface):null;
   const computed={};for(const key of PUBLIC_PARITY_STYLE_KEYS)computed[key]=PUBLIC_PARITY_AUTHORED_STYLE_KEYS.includes(key)&&!hasAuthoredParityStyle(page,page.nodes?.[id],key,authorScope(page).device,authorScope(page).registry)?'':parityComputedValue(style,key,surfaceStyle);
   nodes.push({id,rect:{left:rect.left-origin.left,top:rect.top-origin.top,width:rect.width,height:rect.height},display:style.display,position:style.position,style:computed});
   if(nodes.length>500)return;
  }
  if(!nodes.some(node=>node.id===page.rootId))return;
  const schedules=nodes.filter(({id})=>page.nodes?.[id]?.type==='schedule').map(({id})=>[id,paritySchedulePresentation.get(id)]);
  try{
   const channel=new BroadcastChannel(channelName);
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    try{channel.postMessage({type:'sanci-public-parity',pageId:page.id,slug,rootId:page.rootId,device,width,height,contentWidth,nodes,schedules})}finally{channel.close()}
   }));
  }catch{}
 }
 const FORM_UPLOAD_MIMES=['image/jpeg','image/png','image/webp','application/pdf'];
 const FORM_UPLOAD_MAX_BYTES=5*1024*1024;
 const FORM_UPLOAD_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 function publicFormsUrl(formId,pageId){
  if(creatorSnapshot&&!creatorPublicScope)throw new Error('form-scope-unavailable');
  const endpoint=creatorSnapshot?creatorPublicScope+'/published-forms':'/api/public/forms';
  return endpoint+'?formId='+encodeURIComponent(formId)+'&pageId='+encodeURIComponent(pageId);
 }
 function formUploadUrl(formId,pageId,fieldId,upload){
  const query=new URLSearchParams({formId,pageId,fieldId});
  if(upload)query.set('uploadId',upload.uploadId);
  if(creatorSnapshot&&!creatorPublicScope)throw new Error('form-scope-unavailable');
  const endpoint=creatorSnapshot?creatorPublicScope+'/published-form-uploads':'/api/public/forms/uploads';
  return endpoint+'?'+query.toString();
 }
 async function discardPublicFormUpload(formId,pageId,fieldId,upload){
  if(!upload?.uploadId||!upload?.uploadToken)return false;
  try{const response=await fetch(formUploadUrl(formId,pageId,fieldId,upload),{method:'DELETE',credentials:'same-origin',cache:'no-store',headers:{'X-Form-Upload-Token':upload.uploadToken}});return response.ok}catch{return false}
 }
 async function createPublicFormUpload(formId,pageId,fieldId,file,formVersion){
  const body=new FormData();body.append('file',file,file.name);
  const response=await fetch(formUploadUrl(formId,pageId,fieldId),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'X-Form-Version':String(formVersion)},body});
  const payload=await response.json().catch(()=>null),data=payload?.data;
  if(payload?.error?.code==='FORM_PUBLICATION_CHANGED')throw new Error('FORM_PUBLICATION_CHANGED');
  if(!response.ok||payload?.ok!==true||!data||!FORM_UPLOAD_ID.test(data.uploadId||'')||
     typeof data.uploadToken!=='string'||data.uploadToken.length<16||data.uploadToken.length>512||
     typeof data.displayName!=='string'||!data.displayName.trim()||Array.from(data.displayName).length>120||
     !FORM_UPLOAD_MIMES.includes(data.mimeType)||data.mimeType!==file.type.toLowerCase()||data.sizeBytes!==file.size){
   throw new Error('A kiválasztott fájl feltöltése nem sikerült. Próbáld újra.')
  }
  return {file,uploadId:data.uploadId,uploadToken:data.uploadToken,displayName:data.displayName,mimeType:data.mimeType,sizeBytes:data.sizeBytes};
 }

 const publicFormMountSelector='[data-public-form-id][data-public-page-id]';
 let nextPublicFormInstanceId=0,lastRenderedFormPage=null;
 function publicFormMountKey(mount){
  const nodeId=mount.closest('[data-page-node-id]')?.dataset.pageNodeId;
  return nodeId?JSON.stringify([mount.dataset.publicPageId,mount.dataset.publicFormId,nodeId]):null;
 }
 function capturePublicForms(host,pageSignature,preview){
  const saved=new Map();
  if(!preview&&lastRenderedFormPage===pageSignature){
   for(const mount of host.querySelectorAll(publicFormMountSelector)){
    const key=publicFormMountKey(mount),form=mount.querySelector('form[data-public-form-runtime="1"]');
    if(key&&form)saved.set(key,{form,state:mount.dataset.creatorFormState,focused:form.contains(document.activeElement)?document.activeElement:null});
   }
  }
  lastRenderedFormPage=preview?null:pageSignature;
  return saved;
 }
 // Preserve leaf component DOM state across an exact-snapshot responsive
 // redraw. Geometry remains newly rendered; identity, selection, sorting and
 // directly bound legacy controls stay intact only for unchanged content.
 const preservedComponentSelector=['.creator-tabs','.creator-accordion','.creator-carousel','.creator-table-scroll','.visual-structured-tabs','.visual-structured-accordion','.visual-structured-carousel','.visual-structured-table-scroll'].map(selector=>':scope > '+selector).join(',');
 let lastRenderedComponentPage=null,componentStateByNode=new Map();
 function captureCarouselPositions(host){
  const positions=new Map();
  for(const track of host?.querySelectorAll('.creator-carousel[role="region"]')||[]){
   const node=track.closest('[data-node-id]'),position=track.nextElementSibling?.querySelector('[data-carousel-status]')?.textContent?.split('/')[0]?.trim(),index=Number(position)-1;
   if(node&&Number.isInteger(index)&&index>=0&&index<track.children.length)positions.set(node.dataset.nodeId,index);
  }
  return positions;
 }
 function capturePublicComponents(host,pageSignature,preview,carouselPositions){
  const samePage=!preview&&lastRenderedComponentPage===pageSignature;
  if(!samePage)componentStateByNode=new Map();
  const saved=componentStateByNode,timerSourceIds=new Set();
  // Retain hidden-breakpoint components, but never restore stale hidden focus.
  for(const entry of saved.values())entry.focused=null;
  if(samePage)for(const source of host.querySelectorAll('[data-page-action-event="timer"][data-page-node-id]'))timerSourceIds.add(source.dataset.pageNodeId);
  for(const node of host.querySelectorAll('[data-node-id]')){
   const component=node.querySelector(preservedComponentSelector);
   if(!component)continue;
   const track=component.matches('.creator-carousel')?component:null;
   const rememberedSlide=track&&carouselPositions?.get(node.dataset.nodeId);
   // A direct embedded draft preview re-renders on viewport resize. Preserve
   // only carousel position there; other preview state still starts fresh.
   if(!samePage&&(!track||!Number.isInteger(rememberedSlide)))continue;
   if(preview){
    // Keep the freshly rendered slide markup and responsive styles. Reusing
    // the previous carousel children here would retain the prior breakpoint's
    // authored image ratio even though the Page Model was rendered for the new
    // device scope.
    saved.set(node.dataset.nodeId,{preserveCarouselPositionOnly:true,slide:rememberedSlide});
    continue;
   }
   let slide=null;
   if(track){
    const controls=track.nextElementSibling;
    const position=controls?.querySelector('[data-carousel-status]')?.textContent?.split('/')[0]?.trim();
    const selected=Number(position)-1;
    if(Number.isInteger(selected)&&selected>=0&&selected<track.children.length)slide=selected;
    if(Number.isInteger(rememberedSlide)&&rememberedSlide>=0&&rememberedSlide<track.children.length)slide=rememberedSlide;
   }
   const tabs=[...component.querySelectorAll('[role="tab"]')].map(tab=>[tab,tab.tabIndex]);
   saved.set(node.dataset.nodeId,{children:[...node.childNodes],track,slide,tabs,focused:node.contains(document.activeElement)?document.activeElement:null});
  }
  lastRenderedComponentPage=preview?null:pageSignature;
  return {saved,samePage,timerSourceIds};
 }
 function restorePublicComponents(host,saved){
  for(const node of host.querySelectorAll('[data-node-id]')){
   const entry=saved.get(node.dataset.nodeId);if(!entry)continue;
   if(entry.preserveCarouselPositionOnly){
    const track=node.querySelector('.creator-carousel[role="region"]'),figure=track?.querySelectorAll(':scope > figure')[entry.slide];
    if(track&&figure&&track.offsetWidth>0){
     const controls=track.nextElementSibling,trackRect=track.getBoundingClientRect(),slideRect=figure.getBoundingClientRect(),rtl=getComputedStyle(track).direction==='rtl';
     const scale=trackRect.width>0?trackRect.width/track.offsetWidth:1;
     const delta=(rtl?slideRect.right-trackRect.right:slideRect.left-trackRect.left)/scale;
     track.scrollTo({left:track.scrollLeft+delta,behavior:'instant'});
     const status=controls?.querySelector('[data-carousel-status]'),picker=controls?.querySelector('[data-carousel-index]'),count=track.children.length;
     if(status)status.textContent=`${entry.slide+1} / ${count}`;
     if(picker)picker.value=String(entry.slide);
     const pills=track.previousElementSibling;
     if(pills?.matches('[data-carousel-pills]'))for(const button of pills.querySelectorAll(':scope > button[data-carousel-pill-index]'))if(button.getAttribute('aria-controls')===track.id)button.setAttribute('aria-current',String(Number(button.dataset.carouselPillIndex)===entry.slide));
     if(count>1&&track.dataset.carouselWrap!=='1'){
      controls?.querySelector('[data-carousel-step="-1"]')?.setAttribute('aria-disabled',String(entry.slide===0));
      controls?.querySelector('[data-carousel-step="1"]')?.setAttribute('aria-disabled',String(entry.slide===count-1));
     }
    }
    continue;
   }
   node.replaceChildren(...entry.children);
   for(const [tab,tabIndex] of entry.tabs)tab.tabIndex=tabIndex;
   if(entry.track&&entry.slide!==null){
    const track=entry.track,figure=track.querySelectorAll(':scope > figure')[entry.slide];
    if(figure&&track.offsetWidth>0){
     const trackRect=track.getBoundingClientRect(),slideRect=figure.getBoundingClientRect(),rtl=getComputedStyle(track).direction==='rtl';
     const scale=trackRect.width>0?trackRect.width/track.offsetWidth:1;
     const delta=(rtl?slideRect.right-trackRect.right:slideRect.left-trackRect.left)/scale;
     track.scrollTo({left:track.scrollLeft+delta,behavior:'instant'});
     const controls=track.nextElementSibling,status=controls?.querySelector('[data-carousel-status]'),picker=controls?.querySelector('[data-carousel-index]');
     const count=track.children.length;
     if(status)status.textContent=`${entry.slide+1} / ${count}`;
     if(picker)picker.value=String(entry.slide);
     const pills=track.previousElementSibling;
     if(pills?.matches('[data-carousel-pills]'))for(const button of pills.querySelectorAll(':scope > button[data-carousel-pill-index]'))if(button.getAttribute('aria-controls')===track.id)button.setAttribute('aria-current',String(Number(button.dataset.carouselPillIndex)===entry.slide));
     if(count>1&&track.dataset.carouselWrap!=='1'){
      controls?.querySelector('[data-carousel-step="-1"]')?.setAttribute('aria-disabled',String(entry.slide===0));
      controls?.querySelector('[data-carousel-step="1"]')?.setAttribute('aria-disabled',String(entry.slide===count-1));
     }
    }
   }
   if(entry.focused&&!entry.focused.disabled&&document.activeElement===document.body)entry.focused.focus({preventScroll:true});
  }
 }
 function restorePublicForms(host,saved){
  for(const mount of host.querySelectorAll(publicFormMountSelector)){
   const entry=saved.get(publicFormMountKey(mount));if(!entry)continue;
   mount.replaceChildren(entry.form);mount.dataset.formInitialized='1';setPublicFormState(mount,entry.state);
   if(entry.focused&&!entry.focused.disabled&&document.activeElement===document.body)entry.focused.focus({preventScroll:true});
  }
 }
 // The single-valued lifecycle marker lives on the actual Form mount, never
 // the Page Model. It contains no submitted values, provider codes or IDs.
 const publicFormStates=new Set(['loading','submitting','success','error']);
 function setPublicFormState(mount,state){
  if(!mount?.isConnected)return;
  if(publicFormStates.has(state))mount.dataset.creatorFormState=state;else delete mount.dataset.creatorFormState;
 }
 async function activatePublicForms(host,{preview=false}={}){
 if(preview){for(const mount of host.querySelectorAll("[data-public-form-id][data-public-page-id]")){const note=document.createElement("p");note.setAttribute("role","note");note.textContent="Az űrlap beküldése előnézetben ki van kapcsolva.";setPublicFormState(mount);mount.replaceChildren(note)}return}

 // Load independent instances concurrently; a stalled form cannot hold a
 // neighboring form in a false idle state or delay its controls.
 await Promise.all([...host.querySelectorAll(publicFormMountSelector)].map(async mount=>{
  if(!mount.isConnected||mount.dataset.formInitialized==='1')return;
  mount.dataset.formInitialized='1';mount.setAttribute('aria-busy','true');setPublicFormState(mount,'loading');
  const loading=document.createElement('p');loading.setAttribute('role','status');loading.textContent='Űrlap betöltése…';mount.replaceChildren(loading);
  const formId=mount.dataset.publicFormId,pageId=mount.dataset.publicPageId;
  const showError=(retryable=true)=>{if(!mount.isConnected)return;mount.removeAttribute('aria-busy');setPublicFormState(mount,'error');mount.replaceChildren();const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Az űrlap most nem érhető el. Próbáld újra később.';mount.append(message);if(retryable){const retry=document.createElement('button');retry.type='button';retry.className='creator-form-retry';retry.textContent='Űrlap újrapróbálása';retry.addEventListener('click',()=>{if(!mount.isConnected)return;delete mount.dataset.formInitialized;void activatePublicForms(host)});mount.append(retry)}};
  if(!/^[0-9a-f-]{36}$/i.test(formId||'')||!/^[0-9a-f-]{36}$/i.test(pageId||'')){showError(false);return}
  try{
   const response=await fetch(publicFormsUrl(formId,pageId),{cache:'no-store',credentials:'same-origin'});
   const payload=await response.json().catch(()=>null);
   if(!response.ok||payload?.ok!==true||!Array.isArray(payload.data?.definition?.fields)||!Number.isSafeInteger(payload.data.version)||payload.data.version<1)throw new Error('form-load-failed');
   if(!mount.isConnected)return;
   const data=payload.data,definition=data.definition,formVersion=data.version,form=document.createElement('form');form.className='creator-form';form.noValidate=true;form.dataset.publicFormRuntime='1';const formInstanceId=++nextPublicFormInstanceId;
   const heading=document.createElement('h2');heading.textContent=definition.name;form.append(heading);
   const errorSummary=document.createElement('div');errorSummary.className='creator-form-error-summary';errorSummary.setAttribute('role','alert');errorSummary.setAttribute('aria-live','assertive');errorSummary.setAttribute('aria-atomic','true');errorSummary.tabIndex=-1;errorSummary.hidden=true;
   const errorHeading=document.createElement('h3');errorHeading.textContent='Ellenőrizd az űrlap hibáit';errorSummary.append(errorHeading);
   const errorList=document.createElement('ul');errorSummary.append(errorList);form.append(errorSummary);
   const fieldControls=new Map();
   const fileUploadStatuses=new Map();
   const fileUploads=new Map();
   const fieldWrappers=new Map();
   for(const [fieldIndex,field] of definition.fields.entries()){
    const label=document.createElement(field.type==='checkbox'||field.type==='radio'||field.type==='checkbox_group'?'div':'label');label.className='creator-form-field';
    const fieldDomId='creator-form-'+formInstanceId+'-field-'+fieldIndex;label.id=fieldDomId;fieldWrappers.set(field.id,label);
    const caption=document.createElement('span');caption.textContent=field.label;caption.id=fieldDomId+'-label';label.append(caption);if(field.type==='radio'){label.className='creator-form-radio-group';label.setAttribute('role','group');label.setAttribute('aria-labelledby',caption.id)}if(field.type==='checkbox_group'){label.className='creator-form-field creator-form-checkbox-group';label.setAttribute('role','group');label.setAttribute('aria-labelledby',caption.id)}
    let control,sliderOutput=null;
    if(field.type==='file'){
     control=document.createElement('input');control.type='file';control.accept=FORM_UPLOAD_MIMES.join(',');control.multiple=false;
     const uploadStatus=document.createElement('small');uploadStatus.className='creator-form-upload-status';uploadStatus.setAttribute('role','status');uploadStatus.setAttribute('aria-live','polite');uploadStatus.setAttribute('aria-atomic','true');uploadStatus.textContent='Egy fájl, legfeljebb 5 MiB. JPEG, PNG, WebP vagy PDF. A fájl nem jelenik meg előnézetként.';
     fileUploadStatuses.set(field.id,uploadStatus);
    }else if(field.type==='textarea')control=document.createElement('textarea');
    else if(field.type==='radio'){
     for(const [optionIndex,value] of (field.options||[]).entries()){const optionLabel=document.createElement('label');optionLabel.className='creator-form-radio-option';const option=document.createElement('input');option.type='radio';option.id=fieldDomId+'-'+optionIndex;option.name=field.id;option.value=value;option.required=field.required===true;option.defaultChecked=option.checked=field.defaultValue===value;const optionText=document.createElement('span');optionText.textContent=value;optionLabel.append(option,optionText);label.append(optionLabel)}
     if(field.helpText){const help=document.createElement('small');help.id=fieldDomId+'-help';help.textContent=field.helpText;label.append(help);for(const input of label.querySelectorAll('input[type="radio"]'))input.setAttribute('aria-describedby',help.id)}
     control=label;
    }else if(field.type==='checkbox_group'){
     for(const [optionIndex,value] of (field.options||[]).entries()){const optionLabel=document.createElement('label');optionLabel.className='creator-form-checkbox-option';const option=document.createElement('input');option.type='checkbox';option.id=fieldDomId+'-'+optionIndex;option.name=field.id;option.value=value;option.defaultChecked=option.checked=Array.isArray(field.defaultValue)&&field.defaultValue.includes(value);option.setAttribute('aria-label',field.label+': '+value);const optionText=document.createElement('span');optionText.textContent=value;optionLabel.append(option,optionText);label.append(optionLabel)}
     if(field.helpText){const help=document.createElement('small');help.id=fieldDomId+'-help';help.textContent=field.helpText;label.append(help);label.setAttribute('aria-describedby',help.id);for(const input of label.querySelectorAll('input[type="checkbox"]'))input.setAttribute('aria-describedby',help.id)}
     control=label;
    }else if(field.type==='select'){
     control=document.createElement('select');const empty=document.createElement('option');empty.value='';empty.textContent='Válassz…';empty.defaultSelected=empty.selected=!Object.hasOwn(field,'defaultValue');control.append(empty);
     for(const value of field.options||[]){const option=document.createElement('option');option.value=value;option.textContent=value;option.defaultSelected=option.selected=field.defaultValue===value;control.append(option)}
    }else{control=document.createElement('input');control.type=field.type==='email'?'email':field.type==='tel'?'tel':field.type==='url'?'url':field.type==='number'?'number':field.type==='date'?'date':field.type==='datetime'?'datetime-local':field.type==='checkbox'?'checkbox':field.type==='slider'?'range':'text';if(field.type==='datetime')control.step='60';if(field.type==='date'||field.type==='datetime'){if(typeof field.minDate==='string')control.min=field.minDate;if(typeof field.maxDate==='string')control.max=field.maxDate}if(field.type==='number'){control.step='any';if(Number.isFinite(field.min))control.min=String(field.min);if(Number.isFinite(field.max))control.max=String(field.max)}if(field.type==='slider'){control.min=String(field.min);control.max=String(field.max);control.step=String(field.step);control.value=String(field.defaultValue??(field.min+field.max)/2);control.defaultValue=control.value;sliderOutput=document.createElement('output');sliderOutput.className='creator-form-slider-value';sliderOutput.setAttribute('aria-label',field.label+' aktuális értéke');sliderOutput.setAttribute('aria-live','polite');sliderOutput.textContent=control.value;control.addEventListener('input',()=>{sliderOutput.textContent=control.value})}}
    if(field.type==='checkbox'){control.defaultChecked=control.checked=field.defaultValue===true}else if(field.type==='number'&&typeof field.defaultValue==='number'){control.defaultValue=String(field.defaultValue)}else if(field.type!=='radio'&&field.type!=='checkbox_group'&&field.type!=='select'&&field.type!=='slider'&&typeof field.defaultValue==='string'){control.defaultValue=field.defaultValue}
    control.name=field.id;control.required=field.required===true;control.setAttribute('aria-label',field.label);if(field.type==='checkbox_group'){const first=control.querySelector('input[type="checkbox"]');if(first)first.dataset.formCheckboxGroup='1'}
    if(field.type!=='radio'&&control!==label)control.id=fieldDomId+'-control';
    if(sliderOutput)sliderOutput.htmlFor=control.id;
    if(field.type==='email')control.autocomplete='email';else if(field.type==='tel')control.autocomplete='tel';else if(field.type==='url')control.autocomplete='url';
    if(field.type==='checkbox'){
     const checkboxLabel=document.createElement('label');checkboxLabel.className='creator-form-checkbox';const checkboxText=document.createElement('span');checkboxText.textContent=' '+field.label;
     checkboxLabel.append(control,checkboxText);label.replaceChildren(checkboxLabel);
     if(field.helpText){const help=document.createElement('small');help.id=fieldDomId+'-help';help.textContent=field.helpText;label.append(help);control.setAttribute('aria-describedby',help.id)}
    }else if(field.type!=='radio'&&field.type!=='checkbox_group'){
     if(field.type==='email')control.maxLength=Math.min(Number.isInteger(field.maxLength)?field.maxLength:MAX_FORM_EMAIL_LENGTH,MAX_FORM_EMAIL_LENGTH);
     else if(['text','tel','url','textarea'].includes(field.type))control.maxLength=Number.isInteger(field.maxLength)?field.maxLength:field.type==='textarea'?4000:field.type==='tel'?40:500;
     if(['text','email','tel','url','textarea'].includes(field.type)&&Number.isInteger(field.minLength))control.minLength=field.minLength;
     if(field.helpText){const help=document.createElement('small');help.id=fieldDomId+'-help';help.textContent=field.helpText;label.append(control,help);control.setAttribute('aria-describedby',help.id)}else label.append(control);
     if(sliderOutput)label.append(sliderOutput);
    }
    fieldControls.set(field.id,control);form.append(label);
    if(field.type==='file'){
     const uploadStatus=fileUploadStatuses.get(field.id);uploadStatus.id=fieldDomId+'-upload-status';const describedBy=new Set((control.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));describedBy.add(uploadStatus.id);control.setAttribute('aria-describedby',[...describedBy].join(' '));label.append(uploadStatus);
     control.addEventListener('change',()=>{
      const file=control.files?.[0]||null,previous=fileUploads.get(field.id);
      if(previous&&previous.file!==file){fileUploads.delete(field.id);void discardPublicFormUpload(formId,pageId,field.id,previous)}
      control.setCustomValidity('');
      if(!file){uploadStatus.textContent='Egy fájl, legfeljebb 5 MiB. JPEG, PNG, WebP vagy PDF. A fájl nem jelenik meg előnézetként.';return}
      if(file.size<1||file.size>FORM_UPLOAD_MAX_BYTES){control.setCustomValidity('A fájl mérete 1 bájt és 5 MiB között lehet.');uploadStatus.textContent='A kiválasztott fájl túl nagy vagy üres.';return}
      if(!FORM_UPLOAD_MIMES.includes(String(file.type||'').toLowerCase())){control.setCustomValidity('A fájltípus nem támogatott.');uploadStatus.textContent='Csak JPEG, PNG, WebP vagy PDF tölthető fel.';return}
      uploadStatus.textContent=`${file.name} · ${Math.ceil(file.size/1024)} KiB · beküldéskor biztonságosan feltöltjük.`;
     });
    }
   }
   const consentWrap=document.createElement('div');consentWrap.className='creator-form-consent-wrap';consentWrap.id='creator-form-'+formInstanceId+'-consent';
   const consentLabel=document.createElement('label');consentLabel.className='creator-form-consent';
   const consent=document.createElement('input');consent.type='checkbox';consent.required=true;consent.name='consentAccepted';
   const consentCopy=document.createElement('span');consentCopy.textContent=definition.consent.text;
   consentLabel.append(consent,consentCopy);consentWrap.append(consentLabel);
   if(definition.consent.privacyUrl){const privacy=document.createElement('a');privacy.href=definition.consent.privacyUrl;privacy.textContent='Adatkezelési tájékoztató';privacy.rel='noopener noreferrer';consentWrap.append(privacy)}
   form.append(consentWrap);
   const trapWrap=document.createElement('div');trapWrap.className='creator-form-honeypot';trapWrap.setAttribute('aria-hidden','true');
   const trap=document.createElement('input');trap.type='text';trap.name='website';trap.tabIndex=-1;trap.autocomplete='off';trapWrap.append(trap);form.append(trapWrap);
   const status=document.createElement('p');status.className='creator-form-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');const failureMessage=typeof definition.errorMessage==='string'&&definition.errorMessage.trim()?definition.errorMessage.trim():'A beküldést most nem tudtuk fogadni. Ellenőrizd az adatokat, majd próbáld újra.';
   const submit=document.createElement('button');submit.type='submit';submit.textContent=typeof definition.submitLabel==='string'&&definition.submitLabel.trim()&&definition.submitLabel.length<=120?definition.submitLabel.trim():'Küldés';form.append(submit,status);mount.replaceChildren(form);mount.removeAttribute('aria-busy');setPublicFormState(mount);
   // Responsive redraw preserves the form but replaces the outer mount.
   // Resolve its current location, not the original loader's detached mount.
   const formMount=()=>form.closest(publicFormMountSelector);
   const formState=value=>setPublicFormState(formMount(),value);
   // Keep one opaque request key for a retry after an ambiguous network
   // failure. A changed payload or accepted submission starts a new attempt.
   let pendingSubmission=null;
   let submissionInFlight=false;
   const validationMessage=(control,label)=>{
    const validity=control.validity;
    if(control.dataset.formCheckboxGroup==='1'&&validity.customError)return `A(z) „${label}” mezőnél jelölj be legalább egy lehetőséget.`;
    if(validity.valueMissing)return label==='Adatkezelési hozzájárulás'?'A beküldéshez el kell fogadnod az adatkezelési feltételeket.':`A(z) „${label}” mező kitöltése kötelező.`;
    if(validity.typeMismatch&&control.type==='email')return `A(z) „${label}” mezőben adj meg érvényes e-mail címet.`;
    if(validity.typeMismatch&&control.type==='url')return `A(z) „${label}” mezőben adj meg érvényes webcímet.`;
    if(validity.badInput)return `A(z) „${label}” mezőben ellenőrizd a megadott értéket.`;
    if(validity.customError&&control.type==='file')return control.validationMessage||`A(z) „${label}” mezőben válassz támogatott fájlt.`;
    if(validity.customError)return control.validationMessage;
    if(validity.tooShort&&Number.isInteger(control.minLength)&&control.minLength>=0)return `A(z) „${label}” mező legalább ${control.minLength} karakter legyen.`;
    if(validity.rangeUnderflow)return control.type==='number'?`A(z) „${label}” mező értéke nem lehet kisebb a megadott minimumnál.`:`A(z) „${label}” mező értéke nem lehet korábbi a megadott minimumnál.`;
    if(validity.rangeOverflow)return control.type==='number'?`A(z) „${label}” mező értéke nem lehet nagyobb a megadott maximumnál.`:`A(z) „${label}” mező értéke nem lehet későbbi a megadott maximumnál.`;
    if(validity.tooLong)return `A(z) „${label}” mező legfeljebb ${control.maxLength} karakter lehet.`;
    return `A(z) „${label}” mező értéke nem megfelelő.`;
   };
    const syncTextValidity=()=>{for(const field of definition.fields){
     if(!['text','email','tel','url','textarea'].includes(field.type))continue;
     const control=fieldControls.get(field.id);if(!control)continue;
     const value=control.value.trim(),label=field.label;let error='';
     if(field.required&&!value)error=`A(z) „${label}” mező kitöltése kötelező.`;
     else if(value){
      if(Number.isInteger(field.minLength)&&value.length<field.minLength)error=`A(z) „${label}” mező legalább ${field.minLength} karakter legyen.`;
      else if(value.length>control.maxLength)error=`A(z) „${label}” mező legfeljebb ${control.maxLength} karakter lehet.`;
      else if(field.type==='email'&&!validEmailFieldValue(value))error=`A(z) „${label}” mezőben adj meg érvényes e-mail címet.`;
      else if(field.type==='tel'&&!validPhoneFieldValue(value))error=`A(z) „${label}” mezőben adj meg érvényes telefonszámot.`;
      else if(field.type==='url'&&!validHttpUrlFieldValue(value))error=`A(z) „${label}” mezőben adj meg érvényes HTTP vagy HTTPS webcímet.`;
      else if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))error=`A(z) „${label}” mező nem támogatott karaktert tartalmaz.`;
     }
     control.setCustomValidity(error);
    }syncCheckboxGroupValidity()};
    const controlsForField=(fieldId)=>{const control=fieldControls.get(fieldId);if(control?.classList?.contains('creator-form-radio-group'))return [...control.querySelectorAll('input[type="radio"]')];if(control?.classList?.contains('creator-form-checkbox-group'))return [...control.querySelectorAll('input[type="checkbox"]')];return control?[control]:[]};
    const syncCheckboxGroupValidity=()=>{for(const field of definition.fields){if(field.type!=='checkbox_group')continue;const controls=controlsForField(field.id);if(!controls.length)continue;controls[0].setCustomValidity(field.required&&!controls.some(input=>input.checked)?'Jelölj be legalább egy lehetőséget.':'')}};
    const conditionValue=(source)=>{
     if(!source)return undefined;
     const control=fieldControls.get(source.id);
     if(source.type==='checkbox')return control?.checked===true;
     if(source.type==='radio')return control?.querySelector('input[type="radio"]:checked')?.value||'';
     if(source.type==='checkbox_group')return [...(control?.querySelectorAll('input[type="checkbox"]:checked')||[])].map(input=>input.value);
     return control?.value||'';
    };
    const resetConditionalField=(field,control,wrapper)=>{
     const value=Object.hasOwn(field,'defaultValue')?field.defaultValue:undefined;
     if(field.type==='checkbox'){
      control.checked=value===true;
      return;
     }
     if(field.type==='checkbox_group'){
      const selected=new Set(Array.isArray(value)?value:[]);
      for(const input of control.querySelectorAll('input[type="checkbox"]'))input.checked=selected.has(input.value);
      return;
     }
     if(field.type==='radio'){
      for(const input of control.querySelectorAll('input[type="radio"]'))input.checked=input.value===value;
      return;
     }
     // Sliders already start at the configured midpoint when no explicit
     // default exists. Hiding one clears the live value, so restore that same
     // initial value after the condition becomes true again.
     const nextValue=value===undefined&&field.type==='slider'
      ?(Number(field.min)+Number(field.max))/2
      :value;
     if(nextValue!==undefined)control.value=String(nextValue);
     if(field.type==='slider'){
      const output=wrapper.querySelector('.creator-form-slider-value');
      if(output)output.textContent=control.value;
     }
    };
    const clearFieldError=(wrapper,controls)=>{
     wrapper.querySelector('.creator-form-field-error')?.remove();
     const wrapperIds=(wrapper.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==wrapper.id+'-error');if(wrapperIds.length)wrapper.setAttribute('aria-describedby',wrapperIds.join(' '));else wrapper.removeAttribute('aria-describedby');
     for(const control of controls){control.removeAttribute('aria-invalid');const ids=(control.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==wrapper.id+'-error');if(ids.length)control.setAttribute('aria-describedby',ids.join(' '));else control.removeAttribute('aria-describedby')}
    };
    const updateConditionalFields=()=>{
     for(const field of definition.fields){
      if(!hasFormCondition(field))continue;
      const wrapper=fieldWrappers.get(field.id),control=fieldControls.get(field.id);
      if(!wrapper||!control)continue;
      const visible=evaluateFormFieldVisibility(definition,field,conditionValue);
      const wasVisible=!wrapper.hidden;
      wrapper.hidden=!visible;
      const controls=controlsForField(field.id);
      for(const item of controls){
       item.disabled=!visible;
       if(!visible){if(item.type==='checkbox'||item.type==='radio')item.checked=false;else item.value='';}
      }
      if(!visible&&field.type==='file'){
       const pending=fileUploads.get(field.id);
       if(pending){
        fileUploads.delete(field.id);
        const uploadStatus=fileUploadStatuses.get(field.id);
        if(uploadStatus)uploadStatus.textContent='A feltétel miatt rejtett; a függő feltöltés törlése folyamatban.';
        void discardPublicFormUpload(formId,pageId,field.id,pending).then(deleted=>{if(uploadStatus&&wrapper.hidden)uploadStatus.textContent=deleted?'A feltétel miatt rejtett; a függő feltöltés törölve.':'A feltétel miatt rejtett; a függő feltöltés lejáratkor törlődik.'});
       }
       const uploadStatus=fileUploadStatuses.get(field.id);
       if(uploadStatus&&!pending)uploadStatus.textContent='A feltétel miatt ez a mező rejtett.';
      }
      if(!visible)clearFieldError(wrapper,controls);
      else if(!wasVisible)resetConditionalField(field,control,wrapper);
     }
    };
    updateConditionalFields();
    const updateValidationErrors=({focus=false}={})=>{
    const errors=[];
     const clearError=clearFieldError;
    syncTextValidity();
    const addError=(id,label,wrapper,controls,target)=>{
     clearError(wrapper,controls);
     const error=document.createElement('small');error.className='creator-form-field-error';error.id=wrapper.id+'-error';error.setAttribute('aria-live','polite');error.textContent=validationMessage(target,label);wrapper.append(error);
     if(wrapper.getAttribute('role')==='group'){const ids=new Set((wrapper.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));ids.add(error.id);wrapper.setAttribute('aria-describedby',[...ids].join(' '))}
     for(const control of controls){control.setAttribute('aria-invalid','true');const ids=(control.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);if(!ids.includes(error.id))ids.push(error.id);control.setAttribute('aria-describedby',ids.join(' '))}
     errors.push({id,label,message:error.textContent,wrapper,target});
    };
    for(const [fieldId,wrapper] of fieldWrappers){
     const value=fieldControls.get(fieldId),field=definition.fields.find(candidate=>candidate.id===fieldId),controls=controlsForField(fieldId);
      if(wrapper.hidden){clearError(wrapper,controls);continue;}
     const invalid=field?.type==='checkbox_group'?(field.required&&!controls.some(control=>control.checked)?controls[0]:null):controls.find(control=>control&&!control.validity.valid);
     if(invalid)addError(fieldId,definition.fields.find(field=>field.id===fieldId)?.label||fieldId,wrapper,controls,invalid);else clearError(wrapper,controls);
    }
    if(!consent.validity.valid)addError('consentAccepted','Adatkezelési hozzájárulás',consentWrap,[consent],consent);else clearError(consentWrap,[consent]);
    errorList.replaceChildren();
    for(const item of errors){const row=document.createElement('li'),link=document.createElement('a');link.href='#'+item.wrapper.id;link.textContent=`${item.label}: ${item.message}`;link.addEventListener('click',event=>{event.preventDefault();item.target.focus()});row.append(link);errorList.append(row)}
    errorSummary.hidden=errors.length===0;
    if(focus&&errors.length)errorSummary.focus();
    return errors.length===0;
   };
    const onFormEdit=()=>{updateConditionalFields();syncTextValidity();if(!errorSummary.hidden)updateValidationErrors();
     const current=formMount()?.dataset.creatorFormState;
     if(!submissionInFlight&&(current==='success'||(current==='error'&&errorSummary.hidden))){formState();status.textContent=''}
    };
    form.addEventListener('input',onFormEdit);
    form.addEventListener('change',onFormEdit);
   const prepareFileUploads=async()=>{
    const selected=definition.fields.filter(field=>field.type==='file'&&!fieldWrappers.get(field.id)?.hidden&&(fieldControls.get(field.id)?.files?.[0]||fileUploads.has(field.id)));
    if(selected.length>3){status.textContent='Egy beküldéshez legfeljebb három fájl csatolható.';return null}
    const uploads=[];
    for(const field of selected){
     const control=fieldControls.get(field.id),file=control?.files?.[0],existing=fileUploads.get(field.id);
     if(existing&&existing.file===file){uploads.push({fieldId:field.id,uploadId:existing.uploadId,uploadToken:existing.uploadToken});continue}
     if(!file)continue;
     try{
      const uploaded=await createPublicFormUpload(formId,pageId,field.id,file,formVersion);
      fileUploads.set(field.id,uploaded);
      fileUploadStatuses.get(field.id).textContent=`${uploaded.displayName} · ${Math.ceil(uploaded.sizeBytes/1024)} KiB · feltöltve, küldésre vár.`;
      uploads.push({fieldId:field.id,uploadId:uploaded.uploadId,uploadToken:uploaded.uploadToken});
     }catch(error){
      if(error?.message==='FORM_PUBLICATION_CHANGED'){
       status.textContent='Az űrlap időközben megváltozott. A folytatáshoz frissítsd az oldalt és ellenőrizd az új adatkezelési feltételeket.';
       return null;
      }
      fileUploadStatuses.get(field.id).textContent='A fájl feltöltése nem sikerült. Ellenőrizd a fájlt, majd próbáld újra.';
      // Upload failures are transient and happen after native form validation.
      // Keep the live status/described-by error, but do not leave a customError
      // on the file input: the browser would block the next submit event before
      // prepareFileUploads() can retry the same selected file.
      status.textContent='A fájl biztonságos feltöltése nem sikerült. Próbáld újra.';
      return null;
     }
    }
    return uploads;
   };
   form.addEventListener('submit',async event=>{
     event.preventDefault();if(submissionInFlight||!form.isConnected)return;updateConditionalFields();syncTextValidity();if(!form.checkValidity()){status.textContent='';formState('error');updateValidationErrors({focus:true});return}updateValidationErrors();submissionInFlight=true;formState('submitting');form.setAttribute('aria-busy','true');const disabledBeforeSubmit=[...form.elements].map(control=>control.disabled);for(const control of form.elements)control.disabled=true;status.textContent='Küldés…';
    try{
     const uploads=await prepareFileUploads();
     if(!uploads||!form.isConnected){formState('error');return}
     const uploadIds=new Map(uploads.map(upload=>[upload.fieldId,upload.uploadId]));
     const values=Object.fromEntries([...fieldControls].filter(([id])=>!fieldWrappers.get(id)?.hidden).map(([id,control])=>{const field=definition.fields.find(candidate=>candidate.id===id);return [id,field?.type==='file'?(uploadIds.has(id)?[uploadIds.get(id)]:[]):control.classList?.contains('creator-form-radio-group')?(control.querySelector('input:checked')?.value||''):control.classList?.contains('creator-form-checkbox-group')?[...control.querySelectorAll('input[type="checkbox"]:checked')].map(input=>input.value):control.type==='checkbox'?control.checked:control.value]}));
     const fingerprint=JSON.stringify({values,consentAccepted:consent.checked});
     if(!pendingSubmission||pendingSubmission.fingerprint!==fingerprint)pendingSubmission={fingerprint,key:crypto.randomUUID()};
     const result=await fetch(publicFormsUrl(formId,pageId),{
      method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Idempotency-Key':pendingSubmission.key,'X-Form-Version':String(formVersion)},
      body:JSON.stringify({values,...(definition.fields.some(field=>field.type==='file')?{uploads}:{}),consentAccepted:consent.checked,website:trap.value})
     });
     const resultPayload=await result.json().catch(()=>null);
     if(!form.isConnected)return;
     if(!result.ok||resultPayload?.ok!==true||resultPayload?.data?.submitted!==true){
      formState('error');
      if(resultPayload?.error?.code==='FORM_PUBLICATION_CHANGED'){
       status.textContent='Az űrlap időközben megváltozott. A folytatáshoz frissítsd az oldalt és ellenőrizd az új adatkezelési feltételeket.';
       return;
      }
      if(result.status===409)pendingSubmission={fingerprint,key:crypto.randomUUID()};
      status.textContent=result.status===400?'A beküldés egy vagy több mezőjét ellenőrizd, majd próbáld újra.':result.status===409?'A beküldési adatok megváltoztak. Küldd el újra az űrlapot.':failureMessage;return;
     }
      pendingSubmission=null;
      fileUploads.clear();
      form.reset();
      for(const uploadStatus of fileUploadStatuses.values())uploadStatus.textContent='Egy fájl, legfeljebb 5 MiB. JPEG, PNG, WebP vagy PDF. A fájl nem jelenik meg előnézetként.';
      updateConditionalFields();errorSummary.hidden=true;errorList.replaceChildren();for(const [fieldId,wrapper] of fieldWrappers)clearFieldError(wrapper,controlsForField(fieldId));clearFieldError(consentWrap,[consent]);status.textContent=typeof resultPayload.data?.message==='string'?resultPayload.data.message:'Köszönöm, a beküldés megérkezett.';
     formState('success');emitAcceptedPublicFormSubmission(form);
    }catch{formState('error');status.textContent=failureMessage}
    finally{[...form.elements].forEach((control,index)=>{control.disabled=disabledBeforeSubmit[index]});updateConditionalFields();form.removeAttribute('aria-busy');submissionInFlight=false}
   });
  }catch{showError()}
 }));
}
 // The old HTML header/footer remain a reliable fallback. The shared
 // snapshot is rendered by the same typed renderer as page content, and
 // becomes visible only after both regions validate and render successfully.
 let shellMotionCleanup=()=>{},activeSiteTwitchConsent=null,activeSiteTwitchPresentation=null;
 // Presentation state only: the validated native footer controller continues
 // owning consent, storage, trusted user decisions and media subscribers. Never
 // replay a click or decision to restore an open panel after DOM replacement.
 function siteTwitchPresentation(controller,footer,regions,page,fixed){
  if(!controller||!footer||!regions?.twitchConsentId||(!fixed&&typeof page.id!=='string'))return null;
  const panelId='twitch-site-consent-'+String(regions.twitchConsentId).replace(/[^A-Za-z0-9_-]/g,''),panel=document.getElementById(panelId);
  const triggers=[...footer.querySelectorAll('button[data-page-node-id]')].filter(el=>el.dataset.pageNodeId===regions.twitchConsentId&&el.getAttribute('aria-controls')===panelId);
  if(triggers.length!==1||!panel?.isConnected||!panel.classList.contains('twitch-site-consent-preferences')||panel.getAttribute('role')!=='group')return null;
  const trigger=triggers[0],actions=[...panel.querySelectorAll('button,a[href]')];
  if(actions.length<3||actions.length>4||actions[0]?.tagName!=='BUTTON'||actions[1]?.tagName!=='BUTTON'||actions.slice(2).some(el=>el.tagName!=='A'))return null;
  const controls=[trigger,...actions],key=JSON.stringify(['site-default',location.origin,location.pathname,fixed?'fixed':page.id,regions.twitchConsentId,controller.channel,actions.map(el=>[el.tagName,el.tagName==='A'?el.href:null])]);
  return {controller,footer,panel,trigger,controls,key};
 }
 function captureSiteTwitchPresentation(){
  const p=activeSiteTwitchPresentation;if(!p||p.controller!==activeSiteTwitchConsent||!p.footer.isConnected||!p.panel.isConnected||!p.trigger.isConnected)return null;
  const open=!p.panel.hidden;if(p.trigger.getAttribute('aria-expanded')!==String(open))return null;
  return {key:p.key,decision:p.controller.read(),open,inFooter:p.footer.contains(p.panel),focus:p.controls.indexOf(document.activeElement)};
 }
 function restoreSiteTwitchPresentation(p,previous){
  if(!p||!previous||p.key!==previous.key||p.controller.read()!==previous.decision)return;
  // Same validated document, native site/channel and consent decision. The
  // new controller's toggle reads these same presentation-only DOM attributes.
  if(previous.inFooter)p.footer.append(p.panel);
  else if(p.footer.contains(p.panel)){const header=document.querySelector('body > header[data-native-sanci-shell-region="header"]');if(header)header.after(p.panel);}
  p.panel.hidden=!previous.open;p.panel.style.display=previous.open?'':'none';p.trigger.setAttribute('aria-expanded',String(previous.open));
  const target=p.controls[previous.focus],current=document.activeElement;
  if(target?.isConnected&&(previous.focus===0||previous.open)&&(!current||current===document.body||current===document.documentElement))target.focus({preventScroll:true});
 }
 function renderSharedSiteShell(shell,page,tokens,preview,fixed=false,draftShell=false){
  const previousTwitchPresentation=captureSiteTwitchPresentation();
  shellMotionCleanup();shellMotionCleanup=()=>{};activeSiteTwitchConsent?.dispose();activeSiteTwitchConsent=null;activeSiteTwitchPresentation=null;
  for(const old of document.querySelectorAll('[data-native-sanci-shell-region]'))old.remove();
  for(const old of document.querySelectorAll('[data-sanci-shell-fallback]')){old.hidden=false;old.removeAttribute('data-sanci-shell-fallback')}
  if((!fixed&&document.body.dataset.sanciShell!=='1')||!shell)return;
  const regions=validatePublicSanciShell(shell,{siteId:'site-default',registry:authorScope(shell).registry});
  if(!regions||Object.keys(shell.nodes).some(id=>Object.hasOwn(page.nodes,id)))return;
  const fallbackHeader=document.querySelector(fixed?'body > header.mast.mast-v3':'header.site-header'),fallbackFooter=document.querySelector(fixed?'body > footer.footer.sanci-foot':'footer.footer');
  if(!fallbackHeader||!fallbackFooter)return;
  const prepared=[];
  try{
   const existingIds=new Set([...document.querySelectorAll('[id]')].map(element=>element.id));
   for(const [name,id,fallback] of [['header',regions.headerId,fallbackHeader],['footer',regions.footerId,fallbackFooter]]){
    const wrapper=document.createElement(name);wrapper.dataset.nativeSanciShellRegion=name;wrapper.className='native-sanci-shell-region';
    const html=nodeHtml(shell,id,true,new Set([shell.rootId]));if(!html)return;
    wrapper.innerHTML=html;
    if(draftShell)for(const img of wrapper.querySelectorAll('img[src]')){
     const id=/^\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(img.getAttribute('src')||'')?.[1];
     if(id)img.src='/api/admin/media?id='+id;
    }
    applyTokenVariables(wrapper,tokens);authoredStyles(wrapper,shell);
    // Never steal an existing page anchor (including the hidden fallback).
    for(const element of wrapper.querySelectorAll('[id]')){if(existingIds.has(element.id))return;existingIds.add(element.id)}
    if(name==='header'&&regions.menuId&&!activateSanciSiteShell(wrapper,shell,regions))return;
    if(!preview)applySanciShellCurrentRoute(wrapper,location.pathname);
    else if(draftShell){const canonical=sanciPageRoute(page,'site-default');if(canonical)applySanciShellCurrentRoute(wrapper,canonical.path);}
    prepared.push({wrapper,fallback});
   }
   for(const {wrapper,fallback} of prepared){fallback.before(wrapper);fallback.hidden=true;fallback.dataset.sanciShellFallback='1';initContentInteractions(wrapper,{refresh:true})}
   if(!preview&&!creatorSnapshot&&regions.twitchConsentId){
    const footer=prepared.find(({wrapper})=>wrapper.dataset.nativeSanciShellRegion==='footer')?.wrapper;
    activeSiteTwitchConsent=activateTwitchSiteConsent(footer,regions,{onTwitchPage:location.pathname==='/twitch/'||page.slug==='sanci-route-twitch'});
    activeSiteTwitchPresentation=siteTwitchPresentation(activeSiteTwitchConsent,footer,regions,page,fixed);
    restoreSiteTwitchPresentation(activeSiteTwitchPresentation,previousTwitchPresentation);
   }
   const cleanups=prepared.map(({wrapper})=>authoredMotion(wrapper,shell));shellMotionCleanup=()=>cleanups.forEach(cleanup=>cleanup());
   return true;
  }catch{for(const {wrapper,fallback} of prepared){wrapper.remove();fallback.hidden=false;fallback.removeAttribute('data-sanci-shell-fallback')}}
 }
 function applyNativeRouteFrame(page,route,preview){
  const bound=sanciPageRoute(page,'site-default');
  const nativeRoute=Boolean((route&&bound?.path===route.path)||(preview&&document.body.dataset.sanciShell==='1'&&bound));
  const shellPreview=Boolean(preview&&document.body.dataset.sanciShell==='1'&&isSanciSiteShell(page,'site-default')&&validatePublicSanciShell(page,{siteId:'site-default',registry:authorScope(page).registry}));
  document.body.classList.toggle('sanci-native-route',nativeRoute);
  document.body.classList.toggle('sanci-shell-preview',shellPreview);
  const ownHeading=visibleDescendants(page).some(n=>n.type==='heading'&&Number(n.props?.level)===1);
  const hero=document.querySelector('.content-hero'),back=document.querySelector('.content-back');
  if(hero)hero.hidden=shellPreview||(nativeRoute&&ownHeading);if(back)back.hidden=nativeRoute||shellPreview;
  return shellPreview;
 }
function enhanceInvitationManualScroll(root){
 for(const host of root.querySelectorAll('.creator-sponsor-invitation:not([data-invitation-editor])')){
  const toggle=host.querySelector('button[data-invitation-toggle]'),viewport=host.querySelector('.creator-invitation-window');
  if(!toggle||!viewport||host.querySelector('.creator-invitation-manual-controls'))continue;
  const controls=document.createElement('div');controls.className='creator-invitation-manual-controls';controls.setAttribute('role','group');controls.setAttribute('aria-label','Szponzorsáv kézi görgetése');
  for(const [direction,label] of [[-1,'Sáv balra'],[1,'Sáv jobbra']]){
   const button=document.createElement('button');button.type='button';button.textContent=direction<0?'←':'→';button.setAttribute('aria-label',label);
   button.addEventListener('click',()=>viewport.scrollBy({left:direction*Math.max(44,viewport.clientWidth*.8),behavior:'auto'}));controls.append(button);
  }
  viewport.after(controls);
  const sync=()=>{const paused=toggle.getAttribute('aria-pressed')==='true';controls.hidden=!paused;if(!paused)viewport.scrollLeft=0;};
  toggle.addEventListener('click',sync);sync();
 }
}
 // Canonical visual pages reveal only after the authored content, tokens and
 // shared shell are ready. Keep the error screen neutral rather than flashing
 // the old fallback chrome. A late successful load may still recover.
 function captureInitialNavigationFocus(){
  if(document.body.dataset.sanciDocumentIntro!=='1')return null;
  const active=document.activeElement,scope=active?.closest?.('#sanci-document-intro [role=banner],body > header[data-native-sanci-shell-region=header]');
  if(!scope||!['A','SUMMARY'].includes(active.tagName))return null;
  return {href:active.tagName==='A'?active.getAttribute('href'):null,summary:active.tagName==='SUMMARY',inMenu:Boolean(active.closest('details')),menuOpen:Boolean(scope.querySelector('details[open]'))};
 }
 function handoffInitialNavigationFocus(snapshot){
  if(document.body.dataset.sanciDocumentIntro!=='1')return;
  document.getElementById('sanci-document-intro')?.remove();
  if(document.body.dataset.pageHydration==='ready')delete document.body.dataset.sanciDocumentIntro;
  if(!snapshot)return;
  const header=document.querySelector('body > header[data-native-sanci-shell-region=header]');if(!header)return;
  const details=header.querySelector('details.sanci-shell-directory');if(details&&snapshot.menuOpen)details.open=true;
  const target=snapshot.summary?details?.querySelector('summary'):[...header.querySelectorAll('a[href]')].find(link=>link.getAttribute('href')===snapshot.href&&Boolean(link.closest('details'))===snapshot.inMenu&&link.getClientRects().length);
  if(target?.getClientRects().length)target.focus({preventScroll:true});
 }
 function settlePageHydration(errorMessage='',retry=true){
  const body=document.body;
  if(body.dataset.sanciShell!=='1'||!body.dataset.pageHydration)return;
  if(!errorMessage){body.dataset.pageHydration='ready';return;}
  const message=document.getElementById('public-page-loading-message');
  if(!message)return;
  message.textContent=errorMessage;
  const retryLink=document.getElementById('public-page-loading-retry');
  if(retryLink)retryLink.hidden=!retry;
  body.dataset.pageHydration='failed';
 }
 async function loadPage(carouselPositions=null){const loadToken=++pageLoadToken,failures=new Set(),nextScheduleCache=new Map();const declaredRoute=!previewMedia&&document.body.dataset.sanciShell==='1'?sanciRouteForSlug(document.querySelector('meta[name="sanci-page-slug"]')?.content):null;const route=declaredRoute?.path===location.pathname?declaredRoute:null;const raw=route?.slug||(location.pathname.startsWith('/p/')?location.pathname.slice(3).split('/')[0]:'');const title=document.getElementById('page-title'),desc=document.getElementById('page-description'),canvas=document.getElementById('content-canvas');const params=new URL(location.href).searchParams,preview=previewMedia;let previewStatus=0;try{const slug=decodeURIComponent(raw||'home').trim();if(preview&&canvas){delete canvas.dataset.previewPerfReady;delete canvas.dataset.previewAuthorScope;}if(!slug){previewStatus=404;throw new Error('missing-slug')}const query=new URLSearchParams({slug});if(preview){query.set('preview','1');applyPreviewBinding(query,params)}else if(document.body.dataset.sanciShell==='1')query.set('siteShell','1');const canonicalElement=!preview&&route&&document.body.dataset.pageHydration==='pending'?document.getElementById('sanci-canonical-snapshot'):null;
 const canonicalInitial=canonicalElement?.tagName==='SCRIPT'&&canonicalElement.type==='application/json'&&canonicalElement.dataset.route===route.path&&canonicalElement.textContent.length<=2160000?canonicalElement:null;
 const embedded=document.body.dataset.creatorSnapshot==='1'?document.getElementById('creator-snapshot'):canonicalInitial;
 // The canonical public presentation endpoint exposes only this host's published
 // design tokens. Start it alongside the Page Model request (and any schedule
 // hydration), but retain exact draft-binding validation before preview reads.
 const publicTokensTask=!preview&&!embedded&&document.body.dataset.sanciShell==='1'?readHydrationJson('/api/public/presentation',{timeoutMs:4000}).catch(()=>null):null;
 const result=embedded?{status:200,payload:{ok:true,data:JSON.parse(embedded.textContent)}}:await readHydrationJson('/api/public/pages?'+query);previewStatus=result.status;const payload=result.payload;if(previewStatus!==200||payload?.ok!==true)throw new Error('page-unavailable');if(loadToken!==pageLoadToken)return;const p=payload.data||{},c=p.content||{};
const draftShell=preview&&!creatorSnapshot&&params.get('shellDraft')==='1';
const expectedShellBinding=document.querySelector('meta[name="sanci-draft-shell-binding"]')?.content;
if(draftShell&&(!/^[a-f0-9]{64}$/.test(expectedShellBinding||'')||p.preview?.shellBinding!==expectedShellBinding)){previewStatus=409;throw new Error('stale-shell-preview');}
document.body.classList.toggle('sanci-editorial-page',document.body.dataset.sanciShell==='1'&&c.metadata?.sanciEditorialVersion===1);const isSanciShowcase=document.body.dataset.sanciShell==='1'&&c.metadata?.sanciEditorialVersion===1&&c.metadata?.heroOverlayVersion===1;document.body.toggleAttribute('data-sanci-showcase-ready',isSanciShowcase);if(isSanciShowcase){document.body.dataset.sanciShowcase='depth-v2';document.body.dataset.sanciPage=slug;}else{delete document.body.dataset.sanciShowcase;delete document.body.dataset.sanciPage;}const canonicalShell=document.body.dataset.sanciShell==='1';const pageTitle=typeof p.title==='string'&&p.title.trim()?p.title.trim():(canonicalShell?'Sanci9517':'Tartalom');document.title=canonicalShell?pageTitle+' — Sanci9517':pageTitle;title.textContent=pageTitle;desc.textContent=p.description||'';ensureStyle();const rootId=c.rootId;const page=c;if(!rootId||!page.nodes?.[rootId]||Object.hasOwn(page.settings??{},'authoredBreakpoints')&&p.id!==page.id)throw new Error('invalid-document');if(Object.hasOwn(page.settings??{},'authoredBreakpoints'))authorScope(page);activeAuthorPage=page;syncPublicFontFaces(page,preview);const root=page.nodes[rootId];if(route&&sanciPageRoute(page,'site-default')?.path!==route.path)throw new Error('invalid-bound-route');const shellPreview=applyNativeRouteFrame(page,route,preview);
 // The document contains the exact validated published page and shell. Reveal
 // only after the authored chrome has rendered; avoid the legacy placeholder.
 // External schedule data may still be pending, but never hides the whole page.
 if(canonicalInitial){
   if(p.slug!==route.slug||p.id!==page.id||!p.tokens||!validatePublicSanciShell(p.siteShell,{siteId:'site-default',registry:authorScope(p.siteShell).registry}))throw new Error('invalid-initial-snapshot');
   const initialTokens=visitorMotionTokens(p.tokens,window);
   currentAuthorMotionPolicy=siteMotionPolicy(initialTokens);
   const initialFocus=captureInitialNavigationFocus();
   const initialShell=visibleDescendants(page).some(n=>n.type==='schedule')&&renderSharedSiteShell(p.siteShell,page,initialTokens,false);
   if(initialShell){
     const hero=document.querySelector('.content-hero');if(hero)hero.hidden=false;
     // Published title metadata can be generic even when the authored page has
     // a specific H1 (e.g. "Új oldal" vs "Adásrend."). Use the actual visible
     // authored heading text for the temporary, plain-text page introduction.
     const heading=visibleDescendants(page).find(node=>node.type==='heading'&&Number(node.props?.level)===1&&typeof node.props?.text==='string'&&node.props.text.trim());
     if(heading)title.textContent=heading.props.text;
     applyTokenVariables(canvas,initialTokens);document.body.dataset.pageHydration='initial';handoffInitialNavigationFocus(initialFocus);
   }
 }
 const scheduleScope=page.id??p.id??p.slug??slug;if(schedulePageId!==scheduleScope){schedulePageId=scheduleScope;scheduleWeekByNode.clear();scheduleWeekViewByNode.clear();schedulePickedDayByNode.clear();scheduleWeekPending.clear()}const scheduleNodes=visibleDescendants(page).filter(n=>n.type==='schedule');for(const node of scheduleNodes){let key;try{const cfg=scheduleConfig(node.props?.schedule);const weekStart=cfg.mode==='week'?(scheduleWeekByNode.get(node.id)||currentBudapestMonday()):null;key=scheduleKey(cfg,weekStart);if(!nextScheduleCache.has(key)&&!failures.has(key)){nextScheduleCache.set(key,await fetchScopedSchedule(cfg,weekStart))}}catch{if(key)failures.add(key)}if(loadToken!==pageLoadToken)return}scheduleCache=nextScheduleCache;scheduleFailures=failures;scheduleActiveNodes=new Map(scheduleNodes.map(node=>[node.id,node]));canvas.className='content-canvas visual-editor-canvas';canvas.style.cssText='';canvas.removeAttribute('data-node-id');

// Explicit root editing opts into the same responsive style as the canvas.
// The canvas keeps its technical ID; explicit root accessibility owns only these attributes.
for(const key of ['aria-label','lang']){const value=root.metadata?.a11yVersion===1?contentAttributes(root)[key]:undefined;if(value===undefined)canvas.removeAttribute(key);else canvas.setAttribute(key,value)}
if(root.metadata?.rootStyleVersion===1||root.metadata?.editorRootVersion===1){canvas.classList.add('visual-root-authored');if(root.metadata?.stateVersion===1)canvas.classList.add('creator-state-enabled');canvas.style.cssText=style(root,page,{rawCss:true});canvas.dataset.nodeId=root.id;const frame=canvas.closest('.preview-frame');if(frame){frame.style.maxWidth='none';frame.style.flex='0 0 auto';frame.style.margin='0 auto';frame.parentElement.style.overflowX='auto';frame.parentElement.style.justifyContent='flex-start'}}
let tokens=embedded&&p.tokens?p.tokens:defaultTokens(),confirmedMotionPolicy=canonicalInitial?siteMotionPolicy(tokens):null;try{const tokenUrl='/api/public/presentation'+(preview?'?preview=1':'');const tokenResult=embedded?{status:200,payload:{}}:publicTokensTask?await publicTokensTask:await readHydrationJson(tokenUrl,{timeoutMs:4000});if(tokenResult?.status===200&&tokenResult.payload?.data?.tokens){tokens=tokenResult.payload.data.tokens;confirmedMotionPolicy=siteMotionPolicy(tokens)}}catch{}if(loadToken!==pageLoadToken)return;if(!preview){tokens=visitorMotionTokens(tokens,window);if(confirmedMotionPolicy!==null)confirmedMotionPolicy=siteMotionPolicy(tokens);}currentAuthorMotionPolicy=siteMotionPolicy(tokens);applyTokenVariables(canvas,tokens);const pageSignature=JSON.stringify([p.id,page]);const preservedForms=capturePublicForms(canvas,pageSignature,preview),preservedComponents=capturePublicComponents(canvas,pageSignature,preview,carouselPositions);const rendered=new Set([page.rootId]);cleanupMotionKeyframes();cleanupMotionKeyframes=()=>{};paritySchedulePresentation.clear();canvas.innerHTML=safeNodeChildIds(root).map(id=>nodeHtml(page,id,false,rendered)).join('')||'<div class="builder-text">Az oldalnak még nincs tartalma.</div>';restorePublicForms(canvas,preservedForms);restorePublicComponents(canvas,preservedComponents.saved);authoredStyles(canvas,page);const reconcile=preservedComponents.samePage&&canvas.dataset.contentInteractions==='1';if(reconcile)initContentInteractions(canvas,{privateDraftMedia:preview&&privateDraftMedia,reconcile:{preservedNodeIds:new Set(preservedComponents.saved.keys()),timerSourceIds:preservedComponents.timerSourceIds}});const initialFocus=captureInitialNavigationFocus();const appliedShell=renderSharedSiteShell(shellPreview?null:p.siteShell,page,tokens,preview,false,draftShell);if(canonicalInitial){title.textContent=pageTitle;applyNativeRouteFrame(page,route,preview);}
if(draftShell&&!appliedShell){previewStatus=409;throw new Error('invalid-shell-preview');}if(shellPreview)activateSanciSiteShell(canvas,page,validatePublicSanciShell(page,{siteId:'site-default',registry:authorScope(page).registry}));if(!reconcile)initContentInteractions(canvas,{refresh:true,privateDraftMedia:preview&&privateDraftMedia});enhanceInvitationManualScroll(canvas);activateStructuredContent(canvas);activateCountdowns(canvas);const twitchConsentScope=!preview&&(!creatorSnapshot||creatorPublicScope)?{pageId:p.id,siteScope:creatorPublicScope||''}:undefined;const readScopedTwitchConsent=(view,scope,channel,remember=false)=>{const site=remember&&activeSiteTwitchConsent?.applies(scope,channel)?activeSiteTwitchConsent.read():'';return site==='allow'?'joint':site==='deny'?'':readTwitchSessionConsent(view,scope,channel,remember)};const twitchChatConsent=activateTwitchChats(canvas,{preview,twitchConsentScope,readTwitchConsent:readScopedTwitchConsent});activateEmbeds(canvas,{twitchChatConsent,twitchConsentScope,twitchSiteConsent:activeSiteTwitchConsent});activateCodeBlocks(canvas);activatePublicForms(canvas,{preview});activateLiveContent(canvas,{slug:p.slug||slug,preview:preview||(creatorSnapshot&&!creatorPublicScope),scope:creatorPublicScope||''});activateTwitchFeeds(canvas,{preview,enabled:document.body.dataset.sanciShell==='1'});activateYoutubeFeeds(canvas,{pageId:p.id,preview,scope:creatorPublicScope||'',enabled:!creatorSnapshot||Boolean(creatorPublicScope)});activateCommunityStates(canvas,{preview,enabled:document.body.dataset.sanciShell==='1'});decorateSanciShowcase(canvas,page,{slug,enabled:isSanciShowcase});decorateSanciNative(canvas,page,{slug,enabled:!preview&&document.body.dataset.sanciShell==='1'});const cleanupKeyframes=authoredMotion(canvas,page);const cleanupReveal=mountPublishedTextReveal(canvas,page,currentDevice,{resolveStyle:(node)=>{const scope=authorScope(page);return resolveNodeStyle(node,scope.device,scope.registry)},resolveTimeline:(node)=>{const scope=authorScope(page);return resolveMotionKeyframes(node,scope.device,scope.registry).timeline}});const cleanupSvgDraw=mountPublishedSvgDraw(canvas,page,currentDevice,{resolveStyle:(node)=>{const scope=authorScope(page);return resolveNodeStyle(node,scope.device,scope.registry)},resolveTimeline:(node)=>{const scope=authorScope(page);return resolveMotionKeyframes(node,scope.device,scope.registry).timeline}});const cleanupLottie=mountLottieVectors(canvas,{editor:preview,privateMedia:preview&&(privateDraftMedia||Boolean(creatorPreviewScope)),scope:p.id,device:currentDevice});const cleanupRive=mountRiveVectors(canvas,{editor:preview,privateMedia:preview&&(privateDraftMedia||Boolean(creatorPreviewScope)),scope:p.id,device:currentDevice});cleanupMotionKeyframes=()=>{cleanupKeyframes();cleanupReveal();cleanupSvgDraw();cleanupLottie();cleanupRive()};if(preview){const scope=authorScope(page);canvas.dataset.previewAuthorScope=scope.registry?.registry.scopes.find(row=>row.id===scope.device)?.label??PREVIEW_DEVICE_LABELS[currentDevice];canvas.dataset.previewPerfReady='1';}settlePageHydration();handoffInitialNavigationFocus(initialFocus);sendEditorParitySnapshot(page,p.slug||slug,canvas);sanciArrival.settle({page,header:route&&appliedShell?document.querySelector('body > header[data-native-sanci-shell-region=header]'):null,confirmedPolicy:confirmedMotionPolicy});}catch(e){if(loadToken!==pageLoadToken)return;sanciArrival.reset();document.body.classList.remove('sanci-native-route','sanci-shell-preview');const errorHero=document.querySelector('.content-hero'),errorBack=document.querySelector('.content-back');if(errorHero)errorHero.hidden=false;if(errorBack)errorBack.hidden=false;renderSharedSiteShell(null,{},defaultTokens(),preview);cleanupMotionKeyframes();cleanupMotionKeyframes=()=>{};desc.textContent='';lastRenderedFormPage=null;lastRenderedComponentPage=null;componentStateByNode.clear();if(preview){title.textContent='Az előnézet nem érhető el';const messages={409:'A piszkozat időközben megváltozott. Nyisd meg újra az előnézetet a szerkesztőből.',401:'A munkamenet lejárt. Jelentkezz be újra.',403:'Nincs jogosultságod az előnézethez.',404:'Az oldal hiányzik vagy át lett nevezve. Nyisd meg újra az előnézetet a szerkesztőből.'};canvas.innerHTML='<div class="content-error"><h1>Az előnézet nem érhető el</h1><p></p></div>';canvas.querySelector('.content-error p').textContent=messages[previewStatus]||'Az előnézet nem tölthető be. Próbáld újra a szerkesztőből.'}else if(previewStatus===404){title.textContent='Az oldal nem található';canvas.innerHTML='<div class="content-error"><h1>404</h1><p>Ez az oldal nem létezik, vagy nincs publikálva.</p></div>'}else{title.textContent='Az oldal most nem érhető el';canvas.innerHTML='<div class="content-error" role="status"><p>Most nem sikerült betölteni az oldalt.</p></div>'}
 if(![400,401,403,404,409].includes(previewStatus)){const retry=document.createElement('button');retry.type='button';retry.className='builder-button';retry.textContent='Újrapróbálás';retry.addEventListener('click',()=>location.reload(),{once:true});canvas.querySelector('.content-error')?.append(retry);}
 settlePageHydration(canvas.querySelector('.content-error p')?.textContent||'Az oldal most nem érhető el',![400,401,403,404,409].includes(previewStatus));
 }}
 // The fixed edition never enters the native page loader, preview setup or
 // provider activation. It owns only the two shared, published chrome regions.
 const staticSnapshot=document.getElementById('sanci-static-shell-snapshot');
 if(staticSnapshot){
  const route=sanciRouteForPath(location.pathname),marker=route?.path==='/'?'home':route?.path.slice(1,-1);
  if(previewMedia||!route||staticSnapshot.tagName!=='SCRIPT'||staticSnapshot.type!=='application/json'||staticSnapshot.dataset.sanciRoute!==route.path||document.body.dataset.page!==marker||document.getElementById('content-canvas')||staticSnapshot.textContent.length>1080000)return;
  let snapshot;try{snapshot=JSON.parse(staticSnapshot.textContent);if(!validatePublicSanciShell(snapshot,{siteId:'site-default',registry:authorScope(snapshot).registry}))return}catch{return}
  ensureStyle();let tokens=defaultTokens();tokens.motion.policy='static';
  const render=()=>{const renderedTokens=visitorMotionTokens(tokens,window);currentAuthorMotionPolicy=siteMotionPolicy(renderedTokens);return renderSharedSiteShell(snapshot,{nodes:{}},renderedTokens,false,true);};
  if(!render())return;
  // Preserve the immediate authored header/footer and open menus; suppress
  // decorative motion until the existing published token response is known.
  readHydrationJson('/api/public/presentation',{timeoutMs:4000}).then(({status,payload})=>{
   if(status===200&&payload?.data?.tokens)tokens=payload.data.tokens;
   else tokens=defaultTokens();
  }).catch(()=>{tokens=defaultTokens()}).finally(()=>{
   const renderedTokens=visitorMotionTokens(tokens,window);currentAuthorMotionPolicy=siteMotionPolicy(renderedTokens);
   const regions=[...document.querySelectorAll('body > [data-native-sanci-shell-region]')];
   for(const region of regions){applyTokenVariables(region,renderedTokens);authoredStyles(region,snapshot);}
   shellMotionCleanup();
   const cleanups=regions.map(region=>authoredMotion(region,snapshot));shellMotionCleanup=()=>cleanups.forEach(cleanup=>cleanup());
  });
  window.addEventListener('resize',()=>{const next=deviceForViewportWidth(window.innerWidth),before=authorScope(snapshot).device,after=authorScope(snapshot,window.innerWidth).device;currentAuthorViewportWidth=window.innerWidth;if(next!==currentDevice||before!==after){currentDevice=next;render()}});
  return;
 }
 const rendererParams=new URL(location.href).searchParams;
 // The authenticated outer preview owns its fixed-size iframe and reloads the
 // iframe when a device preset changes. A direct embedded draft preview has no
 // toolbar, so it must follow real browser resizes like the public renderer.
 if(rendererParams.get('preview')!=='1'||rendererParams.get('embed')==='1')window.addEventListener('resize',()=>{if(!activeAuthorPage)return;const next=deviceForViewportWidth(window.innerWidth),before=authorScope(activeAuthorPage).device,after=authorScope(activeAuthorPage,window.innerWidth).device;currentAuthorViewportWidth=window.innerWidth;if(next!==currentDevice||before!==after){const carouselPositions=captureCarouselPositions(document.getElementById('content-canvas'));currentDevice=next;loadPage(carouselPositions)}});
if(reducedMotionQuery){const updateVideoPlayback=()=>applyReducedMotionVideoPlayback(document.getElementById('content-canvas'),{reducedMotion:prefersReducedMotion()});if(typeof reducedMotionQuery.addEventListener==='function')reducedMotionQuery.addEventListener('change',updateVideoPlayback);else reducedMotionQuery.addListener?.(updateVideoPlayback)}
 ensureStyle();if(!setupPreview())loadPage();document.documentElement.dataset.pageRendererStarted='1';
})();

;(()=>{if(document.body.dataset.creatorSnapshot==='1'||new URLSearchParams(location.search).has('preview'))return;
 const build=async()=>{try{const r=await fetch('/api/public/navigation?placement=footer',{cache:'no-store',credentials:'omit'});if(!r.ok)return;const data=(await r.json()).data;if(!Array.isArray(data?.items)||!data.items.length)return;
 const nav=document.createElement('nav');nav.setAttribute('aria-label','Lábléc navigáció');nav.id='published-footer-navigation';nav.style.cssText='max-width:1180px;margin:auto;padding:16px;';let count=0;
 const list=(items,depth=1)=>{const ul=document.createElement('ul');ul.style.cssText='display:flex;flex-wrap:wrap;gap:8px 20px;list-style:none;padding:0;';if(depth>4||!Array.isArray(items))return ul;
 for(const item of items){if(!item||++count>100||typeof item.href!=='string'||typeof item.label!=='string')continue;let u;try{u=new URL(item.href,location.origin)}catch{continue}
 if(item.type==='page'){if(u.origin!==location.origin||!u.pathname.startsWith('/p/'))continue;}else if(item.type==='external'){if(u.protocol!=='https:'||u.username||u.password)continue;}else continue;
 const li=document.createElement('li'),a=document.createElement('a');a.textContent=item.label;a.href=u.href;a.style.cssText='display:inline-flex;min-height:44px;align-items:center;color:inherit;overflow-wrap:anywhere;';if(item.type==='external')a.rel='noopener noreferrer';if(item.type==='page'&&u.pathname===location.pathname)a.setAttribute('aria-current','page');li.append(a);const children=list(item.children,depth+1);if(children.childElementCount)li.append(children);ul.append(li);}
 return ul;};const links=list(data.items);if(!links.childElementCount||document.getElementById(nav.id))return;nav.append(links);const wrapper=document.createElement('footer');wrapper.dataset.publishedFooterLinks='1';wrapper.append(nav);document.body.append(wrapper);
 }catch{}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else void build();
})();
