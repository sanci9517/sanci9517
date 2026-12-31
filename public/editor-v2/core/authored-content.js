import {isVisibleOnDevice} from './visibility.js?authored-breakpoints=v1';
import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {lottieFields,lottieDefaults,lottieIssue,lottieHtml} from './authored-lottie.js?v=20261222-res013-font-registry-v2&yts=L';
import {riveFields,riveDefaults,riveIssue,riveHtml} from './authored-rive.js?v=20261226-rive-v1&yts=L';
import {authorReducedMotion} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {DIVIDER_SHAPES,dividerShapeHtml} from './decorative-elements.js?v=20261222-res013-font-registry-v2&yts=L';
import {serviceFormHasChildren,SERVICE_FORM_CHILD_MESSAGE} from './service-form-hierarchy.js?v=20261225-form-hierarchy-v1&yts=L';
import {OFFICIAL_MARK_OPTIONS,officialPlatformMark} from './official-platform-marks.js?v=20261222-brand-marks-v1';
import {normalizeCustomAspectRatio,customAspectRatioForDevice} from './media-aspect-ratio.js?v=20261221-editor-image-aspect-ratio-v1';
import {ICON_CHOICES,iconById} from './icon-options.js?v=20261222-editor-icon-catalog-v1';
import {mediaPath} from './media-path.js?v=20261214-creator-media-v1';
import {twitchChatFields,twitchChatDefaults,twitchChatIssue,twitchChatHtml} from './authored-twitch-chat.js?v=20261205-public-parity-v1&twitch-consent=v1&twitch-adaptive=v7';
import {communityStateFields,communityStateDefaults,communityStateIssue,communityStateHtml} from './authored-community-state.js?v=20261205-public-parity-v1&visitor-mode=v1';
import {twitchFeedFields,twitchFeedDefaults,twitchFeedIssue,twitchFeedHtml} from './authored-twitch-feed.js?v=20261205-public-parity-v1&visitor-mode=v1';
import {youtubeFeedFields,youtubeFeedDefaults,youtubeFeedIssue,youtubeFeedHtml} from './authored-youtube-feed.js?v=20261222-res013-font-registry-v2&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&twitch-adaptive=v7&yts=L';
import {catalogFilterFields,catalogFilterAttributes,catalogFilterMarkup,activateCatalogFilters} from './catalog-filter.js?v=20261205-public-parity-v1';
import {liveFields,liveDefaults,liveIssue,liveHtml} from './authored-live-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1';
import {normalizeFormAppearance,formAppearanceAttributes,formAppearancePreviewMarkup} from './form-appearance.js?v=20261222-res013-font-registry-v2&checked-choice=v1';
import { navigationFields,navigationDefaults,navigationIssue,navigationHtml,activateNavigationContent } from './authored-navigation.js?v=20261231-dropdown-escape-v1';
import {renderOutlineIcon,OUTLINE_ICON_WEIGHTS} from './outline-icon.js?v=20261222-res013-font-registry-v2&yts=L';
import {activateDisclosurePanelMotion} from './disclosure-panel-motion.js?v=20261225-native-panel-v1&yts=L';
import {PANEL_MOTION_LABELS,isPanelMotionName} from './motion-style.js?v=20261225-native-panel-v1&yts=L';
import { modalFields,modalDefaults,modalIssue,modalHtml,activateModalContent } from './authored-modal.js?v=20261202-editor-widgets-v1&yts=L';
import { providerFields,providerDefaults,providerIssue,providerHtml,providerPosterAssetId } from './authored-provider-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import { creatorWidgetFields,creatorWidgetDefaults,creatorWidgetIssue,creatorWidgetHtml,activateCreatorWidgets } from './authored-creator-widgets.js?v=20261221-handwritten-invitation-v1';
import { validatedLinkHref } from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import { PAGE_ACTION_TIMER_DELAYS_MS, PAGE_ANCHOR_TARGET_TYPES, CAROUSEL_NAVIGATION_ACTIONS, TAB_NAVIGATION_ACTIONS, DISCLOSURE_GROUP_ACTIONS, applyDisclosureGroupAction, readClickSequence, createPageSequenceRunner, PAGE_VISIBILITY_ACTIONS, applyPageVisibility, relativeTabIndex, isPageActionAnchorId, pageInteractionAttributes, safePageInteraction } from './page-interactions.js?v=20261222-res013-font-registry-v2';
import { safeContentDomId, safePublishedMediaUrl as sharedPublishedMediaUrl, renderTableRows, activateTableSorting, handleTabNavigation, resetManualTabFocus, ORDERED_LIST_MARKERS, UNORDERED_LIST_MARKERS, normalizeListStart, listPresentation, DISCLOSURE_INITIAL_MODES, initialDisclosureIndexes, initialTabIndex } from './element-content.js?v=20261222-res013-font-registry-v2';
import { effectiveAnchorId } from './accessibility.js?v=20261203-editor-functional-batch-v1';
import { CAROUSEL_ROTATION_SECONDS, createCarouselRotationController } from './carousel-rotation.js?v=20261222-res013-font-registry-v2';
import { carouselDragIndex, createCarouselDragController } from './carousel-drag.js?v=20261222-res013-font-registry-v2';
import {legacyResponsiveImageSources,responsiveImageCandidates} from './legacy-media-source.js?v=20261222-res013-font-registry-v2&responsive-srcset=v2';

export {providerPosterAssetId};
export const CONTENT_VERSION=1;
const acceptedPublicFormSubmissions=new WeakSet();
export function emitAcceptedPublicFormSubmission(form){
  if(!form?.matches?.('.creator-public-form form[data-public-form-runtime="1"]'))return false;
  acceptedPublicFormSubmissions.add(form);
  form.dispatchEvent(new CustomEvent('creator:form-submission-succeeded',{bubbles:true}));
  return true;
}
// Shared by the editor picker and the server-side media upload/list contract.
export const IMAGE_MIMES=Object.freeze(['image/png','image/jpeg','image/gif','image/webp','image/svg+xml']);
export const PLAYABLE_MEDIA_MIMES=Object.freeze({audio:Object.freeze(['audio/mpeg','audio/ogg','audio/wav']),video:Object.freeze(['video/webm'])});
export const AUTHORED_TABLE_LIMITS=Object.freeze({rows:100,columns:16,cellCharacters:2000});
// Page Save/Publish currently caps the complete serialized Page Model at
// 180,000 characters. Reserve space for the node/document envelope and other
// content so a table cannot be valid in the Inspector but impossible to save.
export const MAX_AUTHORED_TABLE_JSON_CHARS=120_000;
// The TSV textarea has a larger input ceiling than the persisted table budget.
// Normalization below is authoritative and rejects oversized tables without
// relying on the browser's maxLength (which could silently truncate a paste).
export const MAX_AUTHORED_TABLE_TSV_CHARS=180_000;
const MEDIA_ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WEBVTT_LANGUAGE=/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const field=(key,label,type='text',extra={})=>({key,label,type,...extra});
const authoredIconOptions=Object.freeze(Object.fromEntries(ICON_CHOICES.map(({id,label})=>[id,label])));
const text=field('text','Szöveg','textarea',{max:20000});
const href=field('href','Hivatkozás','url',{help:'Belső /p/oldal vagy #azonosító, illetve teljes https://, http:// vagy mailto: cím. Üresen az elem nem navigál.'});
// The local SANCI glyph library is the sole source for inline decorative
// icons. A label stays real text; authoring cannot supply arbitrary SVG/URLs.
const linkGlyphOptions=Object.freeze({
  none:'Nincs',home:'Főoldal',calendar:'Naptár',video:'Videó',twitch:'Twitch',youtube:'YouTube',tiktok:'TikTok',
  team:'Közösség',game:'Játék',gift:'Ajándék',star:'Csillag',book:'Napló',play:'Lejátszás',shop:'Shop',
  user:'Személy',partners:'Együttműködés',mail:'Levél','format-team':'Csapat',
  'format-learning':'Tanulás','format-compass':'Felfedezés',...OFFICIAL_MARK_OPTIONS
});
const linkFields=[href,field('target','Megnyitás','select',{options:{_self:'Ebben az ablakban',_blank:'Új ablakban'}}),field('ariaLabel','Akadálymentes elnevezés','text',{max:160}),field('glyph','Díszítő piktogram','select',{options:linkGlyphOptions,help:'Helyi piktogramok és változtatás nélküli hivatalos platformjelzések. A hivatalos jelzés csak a megfelelő platformra mutató hivatkozás mellett látható; a felirat külön szerkeszthető.'})];
const linkStretched=field('linkStretched','A teljes kártyafelület hivatkozásként','boolean',{help:'Csak egyetlen, közvetlen hivatkozást tartalmazó passzív szülőszekción működik. Interaktív gyermek esetén csak a normál link marad kattintható.'});
const media=[field('src','Külső média címe','media-url',{help:'Régi vagy külső HTTPS-képforráshoz. A Médiatárból választott fájl lentebb rögzített assetazonosítót használ.'}),field('assetId','Médiatár','asset',{help:'A kiválasztott képet a webhely saját, hozzáférés-ellenőrzött Médiatára szolgálja ki. A piszkozat mentése nem teszi nyilvánossá.'})];
const externalMedia=[field('src','Külső média címe','media-url',{help:'HTTPS vagy webhelyen belüli, ellenőrzött médiaforrás.'})];
const playableAsset=(kind,label)=>field('assetId',label,'asset',{mimes:PLAYABLE_MEDIA_MIMES[kind],selectedKind:kind,help:`A kiválasztott ${kind==='video'?'videó':'hang'} a webhely hozzáférés-ellenőrzött Médiatárából töltődik be. A piszkozat mentése önmagában nem teszi nyilvánossá.`});
const focalFields=[field('focalX','Kivágás vízszintesen','range',{min:0,max:100,step:1,help:'A kép látható részét balról jobbra igazítja.'}),field('focalY','Kivágás függőlegesen','range',{min:0,max:100,step:1,help:'A kép látható részét felülről lefelé igazítja.'})];
const carouselRatioOptions=Object.freeze({auto:'Alapértelmezett (16:9)','16 / 9':'16:9','16 / 10':'16:10','4 / 3':'4:3','1 / 1':'1:1','3 / 4':'3:4'});
const customRatioFields=([label,tablet,mobile])=>[
  field('ratioCustom',label,'text',{customAspectRatio:true,max:20,help:'Például 720:580. Felülírja az előre megadott arányt; üresen a kiválasztott arány érvényes.'}),
  field('ratioTabletCustom',tablet,'text',{customAspectRatio:true,max:20,help:'Üresen az általános arányt használja.'}),
  field('ratioMobileCustom',mobile,'text',{customAspectRatio:true,max:20,help:'Üresen az általános arányt használja.'})
];
const carouselRatioForDevice=(props,device)=>customAspectRatioForDevice(props,device)||
  (props.ratio!=='auto'&&typeof props.ratio==='string'&&Object.hasOwn(carouselRatioOptions,props.ratio)?props.ratio:'');
const IMAGE_RATIOS=['16 / 9','4 / 3','1 / 1','3 / 4'];
const responsiveAssets=field('responsiveAssets','Képváltozatok','repeater',{maxItems:8,itemFields:[field('assetId','Változat a Médiatárból','asset'),field('width','Szélesség (px)','range',{min:320,max:7680,step:1,unit:'px',defaultValue:960,help:'A kép tényleges szélessége.'})],help:'Opcionális, legfeljebb 8 feltöltött változat. Minden fájl a webhely saját Médiatárában marad.'});
const responsiveSizes=field('sizes','Várható megjelenítési szélesség','select',{options:{'100vw':'Teljes szélesség','(max-width: 640px) 100vw, 50vw':'Két oszlop','(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw':'Három oszlop'},help:'A böngésző ennek alapján választ a megadott képváltozatok közül.'});
const responsiveImageItemFields=()=>[responsiveAssets,responsiveSizes];
const responsiveCandidateError=(value,baseAssetId)=>{
  if(!Array.isArray(value))return null;
  const candidates=value.filter(item=>item?.assetId),ids=candidates.map(item=>typeof item.assetId==='string'&&MEDIA_ASSET_ID.test(item.assetId)?item.assetId.toLowerCase():null),widths=candidates.map(item=>item?.width);
  const base=typeof baseAssetId==='string'&&MEDIA_ASSET_ID.test(baseAssetId)?baseAssetId.toLowerCase():null;
  return value.length>8||candidates.some(item=>!item||typeof item!=='object'||Array.isArray(item)||typeof item.assetId!=='string'||!MEDIA_ASSET_ID.test(item.assetId)||!Number.isInteger(item.width)||item.width<320||item.width>7680)||new Set([...(base?[base]:[]),...ids]).size!==candidates.length+(base?1:0)||new Set(widths).size!==candidates.length?'Legfeljebb 8 külön Médiatár-fájl és egyedi, 320–7680 px közötti szélesség adható meg.':null;
};
const responsiveCandidatePublishError=(value,baseAssetId)=>Array.isArray(value)&&value.some(item=>!item||typeof item!=='object'||Array.isArray(item)||typeof item.assetId!=='string'||!MEDIA_ASSET_ID.test(item.assetId)||!Number.isInteger(item.width)||item.width<320||item.width>7680)?'A közzétett képváltozat minden sora külön Médiatár-fájlt és érvényes szélességet igényel.':responsiveCandidateError(value,baseAssetId);
const validResponsiveSizes=value=>value===undefined||['100vw','(max-width: 640px) 100vw, 50vw','(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'].includes(value);
const imageFields=[...media,field('tabletAssetId','Tablet kép a Médiatárból','asset',{help:'Opcionális külön kivágás tabletre; üresen az alapképet használja.'}),field('mobileAssetId','Mobil kép a Médiatárból','asset',{help:'Opcionális külön kivágás mobilra; üresen az alapképet használja.'}),responsiveAssets,responsiveSizes,field('alt','Kép szöveges leírása','text',{max:500}),field('decorative','Csak díszítő kép','boolean'),field('caption','Képaláírás','textarea',{max:1000}),field('fit','Kép illesztése','select',{options:{cover:'Kitöltés, vágással',contain:'Teljes kép',fill:'Nyújtás',none:'Eredeti méret', 'scale-down':'Csak kicsinyítés'}}),field('ratio','Képarány','select',{options:{auto:'Eredeti','16 / 9':'16:9','4 / 3':'4:3','1 / 1':'Négyzet','3 / 4':'Álló 3:4'}}),...customRatioFields(['Egyedi képarány','Egyedi képarány tableten','Egyedi képarány mobilon']),...focalFields,field('loading','Betöltés','select',{options:{lazy:'Késleltetett',eager:'Azonnali'}})];
// New authored element families share the same Page Model, editable field
// registry and publication gate. No separate editor state or renderer.
const authoredExtensions=Object.freeze([
  {fields:lottieFields(field),defaults:lottieDefaults,issue:lottieIssue,html:lottieHtml},
  {fields:riveFields(field),defaults:riveDefaults,issue:riveIssue,html:riveHtml},
  {fields:navigationFields(field),defaults:navigationDefaults,issue:navigationIssue,html:navigationHtml},
  {fields:modalFields(field),defaults:modalDefaults,issue:modalIssue,html:modalHtml},
  {fields:providerFields(field),defaults:providerDefaults,issue:providerIssue,html:providerHtml},
  {fields:creatorWidgetFields(field),defaults:creatorWidgetDefaults,issue:creatorWidgetIssue,html:creatorWidgetHtml},
  {fields:liveFields(field),defaults:liveDefaults,issue:liveIssue,html:liveHtml},
  {fields:twitchFeedFields(field),defaults:twitchFeedDefaults,issue:twitchFeedIssue,html:twitchFeedHtml},
  {fields:youtubeFeedFields(field),defaults:youtubeFeedDefaults,issue:youtubeFeedIssue,html:youtubeFeedHtml},
  {fields:communityStateFields(field),defaults:communityStateDefaults,issue:communityStateIssue,html:communityStateHtml},
  {fields:twitchChatFields(field),defaults:twitchChatDefaults,issue:twitchChatIssue,html:twitchChatHtml}
]);
const extensionFields=Object.assign({},...authoredExtensions.map(extension=>extension.fields));
export const AUTHORED_ONLY_CONTENT_TYPES=Object.freeze(Object.keys(extensionFields));
const authoredExtensionFor=type=>authoredExtensions.find(extension=>Object.hasOwn(extension.fields,type));
const disclosureAppearance=field('appearance','Megjelenés','select',{options:{default:'Alapértelmezett',sanci:'SANCI · sötét, piros kiemeléssel'}});
const galleryColumns=Object.freeze({desktop:Object.freeze([2,3,4]),tablet:Object.freeze([1,2,3,4]),mobile:Object.freeze([1,2])});
const columnOptions=device=>Object.fromEntries(galleryColumns[device].map(count=>[count,count+' oszlop']));
// Keep existing authored zoom and wrapping behavior unless an author
// explicitly changes it. The picker is a modal-only presentation preference.
const lightboxFields=[
  field('lightboxMode','Kép nagyítása','select',{options:{arrows:'Nagyítás · nyílgombok',thumbnails:'Nagyítás · bélyegképes választó',disabled:'Kikapcsolva'},help:'A nagyított előnézet saját billentyűzetes vezérlést használ. Kikapcsolva a kép nem nyit modális ablakot.'}),
  field('lightboxWrap','Körkörös lapozás a nagyított nézetben','boolean',{help:'Kikapcsolva az első és utolsó képnél megáll. A galéria nagyított nézete nem módosítja a carousel saját lapozási módját.'})
];

const initialDisclosureMode=field('initialDisclosureMode','Kezdő nyitási mód','select',{options:DISCLOSURE_INITIAL_MODES,help:'Részenkénti módban a megjelölt részek nyílnak meg. Egyszerre egy nyitott rész esetén csak a sorrend szerinti első megjelölt, a többi választás megmarad.'});
const disclosureItemFields=[field('title','Rész címe'),text,field('openInitially','Kezdetben nyitva','boolean',{help:'Csak a részenkénti kezdőállapot módban érvényes.'}),...media,field('alt','Kép leírása'),field('decorative','Csak díszítő kép','boolean',{help:'Kapcsold be, ha a kép nem ad hozzá információt. A képernyőolvasók ilyenkor kihagyják.'}),field('caption','Képaláírás'),field('fit','Kép illesztése','select',{options:{cover:'Kitöltés, vágással',contain:'Teljes kép'}}),...focalFields,field('ctaLabel','Hivatkozás felirata','text',{max:120}),href,field('target','Megnyitás','select',{options:{_self:'Ebben az ablakban',_blank:'Új ablakban'}})];
export const CONTENT_FIELDS=Object.freeze({
  ...extensionFields,
  section:catalogFilterFields(field),grid:catalogFilterFields(field),
  heading:[text,field('level','Címsor szemantikai szintje','select',{options:{1:'H1 – főcím',2:'H2 – szakaszcím',3:'H3',4:'H4',5:'H5',6:'H6'}})],
  text:[text],button:[text,...linkFields,field('disabled','Gomb letiltva','boolean',{help:'A letiltott gomb nem nyit hivatkozást és nem futtat műveletet. A cél és a művelet megmarad, ha újra engedélyezed.'})],link:[text,...linkFields,linkStretched,field('twitchSiteConsentChannel','Twitch webhelyengedély csatornája','text',{max:25,help:'Csak a közzétett közös lábléc egyetlen hivatkozásán: Twitch-csatornanév (üres = kikapcsolva). A hivatkozás célja az adatvédelmi tájékoztató.'})],quote:[text,field('citation','Forrás / szerző')],badge:[text],icon:[field('icon','Ikon','select',{options:authoredIconOptions}),field('iconVariant','Ikon stílusa','select',{options:{glyph:'Klasszikus',outline:'Kontúros vektor'},help:'A beépített ikonok stílusa. A saját feltöltött SVG mindig változatlanul marad.'}),field('iconStrokeWidth','Ikon kontúrjának vastagsága','select',{options:OUTLINE_ICON_WEIGHTS,help:'A beépített kontúros ikonoknál érvényes.'}),field('ariaLabel','Ikon leírása','text',{max:160})],
  image:imageFields,video:[...externalMedia,playableAsset('video','Videó a Médiatárból'),field('poster','Külső borítókép címe','media-url',{help:'Meglévő HTTPS vagy belső kép-URL. A Médiatárból választott borítókép elsőbbséget kap.'}),field('posterAssetId','Borítókép a Médiatárból','asset',{help:'A videó továbbra is URL-ből játszódik le; csak a borítókép kerül a privát kép-Médiatárból az oldalra.'}),field('captionsAssetId','Felirat a Médiatárból','asset',{mimes:['text/vtt'],selectedKind:'text',help:'Opcionális WebVTT felirat. Csak a videó külön publikálásakor válik nyilvánossá.'}),field('captionsLanguage','Felirat nyelve (BCP 47)','text',{max:35,help:'A felirathoz szükséges nyelvkód, például hu vagy en-US.'}),field('controls','Lejátszó vezérlők','boolean'),field('muted','Némítás','boolean'),field('loop','Ismétlés','boolean'),field('autoplay','Automatikus indítás némítva','boolean')],audio:[...externalMedia,playableAsset('audio','Hang a Médiatárból'),field('captionsAssetId','Átirat / felirat a Médiatárból','asset',{mimes:['text/vtt'],selectedKind:'text',help:'Opcionális WebVTT átirat vagy felirat. Csak a hang külön publikálásakor válik nyilvánossá.'}),field('captionsLanguage','Átirat nyelve (BCP 47)','text',{max:35,help:'Az átirathoz szükséges nyelvkód, például hu vagy en-US.'}),field('controls','Lejátszó vezérlők','boolean'),field('loop','Ismétlés','boolean')],
  breadcrumb:[field('ariaLabel','Morzsamenü elnevezése','text',{max:160}),field('items','Útvonal elemei','repeater',{itemFields:[field('text','Oldal neve','text',{max:160}),field('href','Hivatkozás','url',{help:'A korábbi oldalakhoz adj meg hivatkozást. Az utolsó elem a jelenlegi oldal, ezért a felületen nem kattintható.'})]})],
  form:[],list:[field('ordered','Számozott lista','boolean'),field('orderedMarker','Számozott lista jelölése','select',{options:ORDERED_LIST_MARKERS,help:'A számozott listában érvényes.'}),field('unorderedMarker','Felsorolás jelölése','select',{options:UNORDERED_LIST_MARKERS,help:'A számozatlan listában érvényes.'}),field('listStart','Kezdősorszám','text',{max:4,listStart:true,help:'Számozott listához: 1–9999 vagy üres (automatikus kezdőérték).'}),field('listReversed','Fordított számozás','boolean',{help:'Számozott listában csökkenő sorrendű sorszámok, a tartalom sorrendje megmarad.'}),field('items','Listaelemek','repeater',{itemFields:[text,href]})],
  table:[field('caption','Táblázat címe'),field('header','Az első sor fejléc','boolean'),field('rowHeader','Az első oszlop sorfejléc','boolean'),field('sortable','Rendezhető oszlopok','boolean',{help:'Az első sor fejlécének bekapcsolásával a látogató az oszlop címére kattintva rendezhet. A harmadik kattintás visszaállítja az eredeti sorrendet.'}),field('rows','Táblázat sorai','table',{max:MAX_AUTHORED_TABLE_TSV_CHARS,help:'A menthető táblázattartalom legfeljebb 120 000 karakteres; ennél nagyobb adatnál csökkentsd a cellák vagy sorok tartalmát.'})],
  tabs:[field('ariaLabel','Fülcsoport elnevezése','text',{max:160}),disclosureAppearance,field('showPanelTitle','A fül címe a panelben is megjelenik','boolean'),field('tabActivation','Billentyűzetes fülváltás','select',{options:{automatic:'Automatikus – nyilakkal vált',manual:'Kézi – nyilak, majd Enter vagy Szóköz'}}),field('tabOrientation','Fülek elrendezése','select',{options:{horizontal:'Vízszintes',vertical:'Függőleges'},help:'Függőleges módban a fülek egymás alatt jelennek meg, és a fel/le nyilak mozgatják a fókuszt.'}),field('tabPanelMotion','Fülpanel animációja','select',{options:PANEL_MOTION_LABELS,help:'A valódi fülváltásnál jelenik meg. A régi panel azonnal eltűnik, csökkentett mozgásnál nincs effekt.'}),field('items','Fülek','repeater',{itemFields:[field('title','Fül címe'),text,field('openInitially','Kezdő fül','boolean',{help:'Ha több fül meg van jelölve, a sorrend szerinti első nyílik meg. Jelölés nélkül az első fül az alapértelmezett.'}),field('ctaLabel','Fül gombjának felirata','text',{max:120}),href,field('target','Megnyitás','select',{options:{_self:'Ebben az ablakban',_blank:'Új ablakban'}})]})],accordion:[field('ariaLabel','Harmonikacsoport elnevezése','text',{max:160}),disclosureAppearance,field('singleOpen','Egyszerre csak egy nyitott rész','boolean'),field('openFirst','Első rész kezdetben nyitva','boolean',{help:'Az első rész kapcsolója szerinti módban érvényes.'}),initialDisclosureMode,field('disclosurePanelMotion','Lenyitható panel animációja','select',{options:PANEL_MOTION_LABELS,help:'A natív nyitásnál jelenik meg; a bezárás és a fókusz azonnali, csökkentett mozgásnál nincs effekt.'}),field('items','Lenyitható részek','repeater',{itemFields:disclosureItemFields})],dropdown:[field('ariaLabel','Lenyitható csoport elnevezése','text',{max:160}),disclosureAppearance,field('singleOpen','Egyszerre csak egy nyitott rész','boolean'),field('openFirst','Első rész kezdetben nyitva','boolean',{help:'Az első rész kapcsolója szerinti módban érvényes.'}),initialDisclosureMode,field('disclosurePanelMotion','Lenyitható panel animációja','select',{options:PANEL_MOTION_LABELS,help:'A natív nyitásnál jelenik meg; a bezárás és a fókusz azonnali, csökkentett mozgásnál nincs effekt.'}),field('items','Lenyitható részek','repeater',{itemFields:disclosureItemFields})],
  gallery:[field('ariaLabel','Képgaléria elnevezése','text',{max:160}),field('columns','Oszlopok asztalon','select',{options:columnOptions('desktop')}),field('columnsTablet','Oszlopok tableten','select',{options:columnOptions('tablet')}),field('columnsMobile','Oszlopok telefonon','select',{options:columnOptions('mobile')}),...lightboxFields,field('items','Képek','repeater',{itemFields:[...media,field('tabletAssetId','Tablet kép a Médiatárból','asset',{help:'Opcionális külön kép tabletre; üresen az alapképet használja.'}),field('mobileAssetId','Mobil kép a Médiatárból','asset',{help:'Opcionális külön kép mobilra; üresen az alapképet használja.'}),...responsiveImageItemFields(),field('alt','Képleírás'),field('decorative','Csak díszítő kép','boolean',{help:'Kapcsold be, ha a kép nem ad hozzá információt. A képernyőolvasók ilyenkor kihagyják.'}),field('caption','Képaláírás'),field('fit','Kép illesztése','select',{options:{cover:'Kitöltés, vágással',contain:'Teljes kép'}}),...focalFields]})],
  carousel:[field('ariaLabel','Galéria elnevezése'),field('ratio','Diák képaránya','select',{options:carouselRatioOptions}),...customRatioFields(['Egyedi diaképarány','Egyedi diaképarány tableten','Egyedi diaképarány mobilon']),field('slidePicker','Közvetlen diaválasztó','boolean'),field('pickerStyle','Diaválasztó megjelenése','select',{options:{select:'Legördülő lista',pills:'Feliratos kapszulagombok',thumbnails:'Képes bélyegképgombok'},help:'A közvetlen diaválasztó bekapcsolásakor jelenik meg.'}),field('wrapNavigation','Körkörös lapozás','boolean'),field('autoRotate','Automatikus lapozás a nyilvános oldalon','boolean',{help:'Csak több diánál indul automatikusan. A látogató leállíthatja; fókusz, kézi lapozás és csökkentett mozgás esetén nem indul újra magától.'}),field('rotationSeconds','Lapozás időköze','select',{options:Object.fromEntries(CAROUSEL_ROTATION_SECONDS.map(seconds=>[seconds,`${seconds} másodperc`])),help:'Automatikus lapozásnál érvényes. Körkörös mód nélkül az utolsó dián megáll.'}),...lightboxFields,field('items','Lapozható képek','repeater',{itemFields:[...media,field('tabletAssetId','Tablet kép a Médiatárból','asset',{help:'Opcionális külön kép tabletre; üresen az alapképet használja.'}),field('mobileAssetId','Mobil kép a Médiatárból','asset',{help:'Opcionális külön kép mobilra; üresen az alapképet használja.'}),...responsiveImageItemFields(),field('alt','Képleírás'),field('decorative','Csak díszítő kép','boolean',{help:'Kapcsold be, ha a kép nem ad hozzá információt. A képernyőolvasók ilyenkor kihagyják.'}),field('caption','Képaláírás'),field('pickerLabel','Diaválasztó rövid felirata','text',{max:120,help:'Ha üres, a kapszula- és bélyegképgomb a képaláírást vagy a képleírást használja.'}),field('fit','Kép illesztése','select',{options:{cover:'Kitöltés, vágással',contain:'Teljes kép'}}),...focalFields]})],
  code:[field('code','Megjelenített kód','textarea',{max:20000}),field('wrap','Hosszú sorok tördelése','boolean')],tooltip:[field('text','Gomb felirata'),field('description','Magyarázat','textarea',{max:2000})],divider:[field('shape','Elválasztó alakja','select',{options:DIVIDER_SHAPES}),field('shapeHeight','Alakzat magassága','range',{min:8,max:160,step:1,unit:'px',integer:true}),field('shapeColor','Alakzat színe','color'),field('shapeFlip','Függőleges tükrözés','boolean')],spacer:[]
});
export const CONTENT_TYPES=Object.freeze(Object.keys(CONTENT_FIELDS).filter(type=>type!=='section'&&type!=='grid'));
const FOCAL_PRESETS=Object.freeze({center:[50,50],top:[50,0],bottom:[50,100],left:[0,50],right:[100,50]});
// Resolve a view without adding numeric axes to a persisted legacy image.
// Keep rendering and typed range edits on the same decimal-only input contract.
function readRangeNumber(value){
  if(typeof value==='number')return Number.isFinite(value)?value:NaN;
  if(typeof value!=='string'||!(/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/).test(value.trim()))return NaN;
  const number=Number(value);return Number.isFinite(number)?number:NaN;
}
export function imageFocalPosition(item={}){
  if(!item||typeof item!=='object'||Array.isArray(item))item={};
  const preset=typeof item.focalPoint==='string'&&Object.hasOwn(FOCAL_PRESETS,item.focalPoint)?FOCAL_PRESETS[item.focalPoint]:FOCAL_PRESETS.center;
  const axis=(value,fallback)=>{const number=readRangeNumber(value);return Number.isFinite(number)?Math.max(0,Math.min(100,number)):fallback};
  return {focalX:axis(item.focalX,preset[0]),focalY:axis(item.focalY,preset[1])};
}
export function contentProperties(node){
  const defaults={shape:'line',shapeHeight:64,shapeColor:'#94a3b8',shapeFlip:false,initialDisclosureMode:'fallback',orderedMarker:'decimal',unorderedMarker:'disc',listStart:'',listReversed:false,level:'2',columns:'3',columnsTablet:'2',columnsMobile:'1',lightboxMode:'arrows',lightboxWrap:true,controls:true,target:'_self',fit:'cover',ratio:'auto',focalPoint:'center',loading:'lazy',icon:'star',iconVariant:'glyph',iconStrokeWidth:'2',tabActivation:'automatic',tabOrientation:'horizontal',tabPanelMotion:'none',disclosurePanelMotion:'none',glyph:'none',linkStretched:false,disabled:false,pickerStyle:'select',autoRotate:false,rotationSeconds:'8'};
  const props={...Object.fromEntries((CONTENT_FIELDS[node.type]||[]).filter(field=>Object.hasOwn(defaults,field.key)).map(field=>[field.key,defaults[field.key]])),...authoredExtensionFor(node.type)?.defaults(node.type),...node.props};
  // A saved legacy Button is promoted when its typed content Inspector
  // is edited. Preserve its actual destination and new-window semantics when
  // authoring the disabled state; never silently lose the existing action.
  if(node.type==='button'&&!isAuthoredContent(node)){
    if(typeof node.props?.url==='string'&&node.props.url.trim())props.href=safeHref(node.props.url)||props.href;
    if(node.props?.newWindow===true)props.target='_blank';
  }
  if(node.type==='breadcrumb'&&!Object.hasOwn(node.props||{},'items'))props.items=[{text:'Jelenlegi oldal'}];
  if(['image','gallery','carousel'].includes(node.type)){
    const legacy=imageFocalPosition({focalPoint:props.focalPoint});
    props.focalX??=legacy.focalX;props.focalY??=legacy.focalY;
  }
  return props;
}
export const STRUCTURAL_TYPES=Object.freeze(['section','container','row','columns','flex','grid','stack','group','slot','card','panel','navbar','menu','footer','sidebar','absolute','sticky','overlay','component','custom']);
export function isAuthoredContent(node){return node?.metadata?.contentVersion===CONTENT_VERSION}
export function safeMediaUrl(value){
  const raw=String(value??'').trim();if(!raw)return '';
  const valid=validatedLinkHref(raw,{allowEditorMediaPreview:true});
  if(valid.startsWith('/')&&!valid.startsWith('//')&&!valid.startsWith('/\\'))return valid;
  const url=new URL(valid);if(url.protocol!=='https:')throw new Error('A médiaforrás csak HTTPS vagy belső útvonal lehet.');return valid;
}
// Keep the authored HTTPS-only source rules, but share the same pathname
// authorization guard with legacy/structured media and the backend.
function isEditorOnlyMediaUrl(value){
  const source=safeSrc(value);
  return Boolean(source&&!sharedPublishedMediaUrl(source));
}
function safePublishedMediaUrl(value){
  return sharedPublishedMediaUrl(safeSrc(value));
}
export function normalizeContentField(definition,value){
  if(definition.customAspectRatio===true)return normalizeCustomAspectRatio(value);
  if(definition.listStart===true)return normalizeListStart(value);
  if(definition.type==='boolean'){if(typeof value!=='boolean')throw new Error('Logikai érték szükséges.');return value}
  if(definition.type==='repeater'){
    const maxItems=Number.isInteger(definition.maxItems)?definition.maxItems:40;
    if(!Array.isArray(value)||value.length>maxItems)throw new Error(`Legfeljebb ${maxItems} elem adható meg.`);
    return value.map(item=>{if(!item||typeof item!=='object'||Array.isArray(item))throw new Error('Hibás listaelem.');const result={...item};for(const def of definition.itemFields)if(item[def.key]!==undefined)result[def.key]=normalizeContentField(def,item[def.key]);return result});
  }
  if(definition.type==='table'){
    if(!Array.isArray(value)||value.length>AUTHORED_TABLE_LIMITS.rows)throw new Error(`Legfeljebb ${AUTHORED_TABLE_LIMITS.rows} sor adható meg.`);
    const width=value[0]?.length;
    if(!Number.isInteger(width)||width<1||width>AUTHORED_TABLE_LIMITS.columns)throw new Error(`A táblázatban 1–${AUTHORED_TABLE_LIMITS.columns} oszlop használható.`);
    const rows=value.map(row=>{if(!Array.isArray(row)||row.length!==width)throw new Error('A táblázat sorainak azonos számú oszlopot kell tartalmazniuk.');return row.map(cell=>normalizeContentField({type:'text',max:AUTHORED_TABLE_LIMITS.cellCharacters},cell))});
    if(JSON.stringify(rows).length>MAX_AUTHORED_TABLE_JSON_CHARS)throw new Error(`A mentett táblázattartalom legfeljebb ${MAX_AUTHORED_TABLE_JSON_CHARS.toLocaleString('hu-HU')} karakter lehet.`);
    return rows;
  }
  if(definition.type==='range'){
    const number=readRangeNumber(value);
    if(!Number.isFinite(number)||(definition.integer===true&&!Number.isInteger(number))||number<(definition.min??0)||number>(definition.max??100))throw new Error(`Az érték ${definition.min??0} és ${definition.max??100} közé essen.`);
    return number;
  }
  if(definition.type==='color'){if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))throw new Error('Érvénytelen szín');return value.toLowerCase();}
  if(definition.type==='asset'){
    const result=String(value??'');if(result&&!MEDIA_ASSET_ID.test(result))throw new Error('Érvénytelen Médiatár-azonosító.');return result;
  }
  if(typeof value!=='string'&&typeof value!=='number')throw new Error('Szöveges érték szükséges.');
  const result=String(value);if(result.length>(definition.max||2048))throw new Error('Túl hosszú érték.');
  if(definition.type==='select'&&!Object.hasOwn(definition.options,result))throw new Error('Érvénytelen választás.');
  if(definition.type==='url')return result.trim()?validatedLinkHref(result):'';
  if(definition.type==='media-url')return safeMediaUrl(result);
  return result;
}
export function normalizeElementContent(node,patch){
  const fields=CONTENT_FIELDS[node?.type];if(!fields)throw new Error('Ehhez az elemhez még nincs tartalomszerződés.');
  if(!patch||typeof patch!=='object'||Array.isArray(patch))throw new Error('Hibás tartalommódosítás.');
  const props=contentProperties(node);
  for(const [key,value] of Object.entries(patch)){
    const definition=fields.find(item=>item.key===key);if(!definition)throw new Error('Ismeretlen tartalommező: '+key);
    props[key]=normalizeContentField(definition,value);
  }
  if(node.type==='link'&&props.twitchSiteConsentChannel!==undefined&&props.twitchSiteConsentChannel!==''&&!/^[A-Za-z0-9_]{3,25}$/.test(props.twitchSiteConsentChannel))throw new Error('Érvénytelen Twitch-csatornanév.');
  if(props.autoplay===true&&props.muted!==true)throw new Error('Automatikus videó csak némítva indulhat.');
  return props;
}
export function validateElementContent(node){
  if(!isAuthoredContent(node)||!CONTENT_FIELDS[node.type])return;
  if(node.type==='form')normalizeFormAppearance(node.props?.formAppearance);
  const patch=Object.fromEntries(CONTENT_FIELDS[node.type].filter(field=>node.props?.[field.key]!==undefined).map(field=>[field.key,node.props[field.key]]));
  const normalized=normalizeElementContent(node,patch);
  const responsiveRows=node.type==='image'?[normalized]:['gallery','carousel'].includes(node.type)?(Array.isArray(normalized.items)?normalized.items:[]):[];
  for(const item of responsiveRows){
    const candidateIssue=responsiveCandidateError(item?.responsiveAssets,item?.assetId);
    if(candidateIssue)throw new Error(candidateIssue);
    if(!validResponsiveSizes(item?.sizes))throw new Error('Válassz egy támogatott képszélesség-profilt.');
  }
  const props=contentProperties(node),hasAsset=id=>typeof id==='string'&&MEDIA_ASSET_ID.test(id);
  const assertPublicSource=(value,assetId,field)=>{
    if(!hasAsset(assetId)&&isEditorOnlyMediaUrl(safeSrc(value)||value))throw new Error(`${field}: a privát szerkesztői előnézet nem publikálható.`);
  };
  if(['image','video','audio'].includes(node.type))assertPublicSource(props.src,props.assetId,'src');
  if(node.type==='video')assertPublicSource(props.poster,props.posterAssetId,'poster');
  if(['gallery','carousel','accordion','dropdown'].includes(node.type))for(const [index,item] of (Array.isArray(props.items)?props.items:[]).entries()){
    if(item&&typeof item==='object'&&!Array.isArray(item))assertPublicSource(item.src,item.assetId,`items.${index}.src`);
  }
}
// Single source for the visible authored-content publication gate. The Inspector can
// read this without mutating a draft; the server uses the same decision.
// One authoritative source for the authored-content publication message and
// the Inspector target. Keep publication precedence identical to the server gate.
export function getPublicationContentGuidance(node,{pageNodes=null}={}){
  if(!isAuthoredContent(node)||!CONTENT_FIELDS[node?.type])return null;
  const p=contentProperties(node);
  const hasText=value=>typeof value==='string'?Boolean(value.trim()):typeof value==='number'&&Number.isFinite(value);
  const hasMediaSource=value=>typeof value==='string'&&Boolean(value.trim())&&Boolean(safePublishedMediaUrl(value));
  const hasAssetId=value=>typeof value==='string'&&MEDIA_ASSET_ID.test(value);
  const hasInvalidAssetId=value=>value!==undefined&&value!==null&&value!==''&&!hasAssetId(value);
  const items=Array.isArray(p.items)?p.items:[];
  const rows=Array.isArray(p.rows)?p.rows:[];
  let missing=null;
  const requireField=(fieldKey,message)=>{missing={fieldKey,message}};
  if(node.type==='image'){
    if(responsiveCandidatePublishError(p.responsiveAssets,p.assetId))requireField('responsiveAssets',responsiveCandidatePublishError(p.responsiveAssets,p.assetId));
    if(!validResponsiveSizes(p.sizes))requireField('sizes','Válassz egy támogatott képszélesség-profilt.');
  }
  if(['gallery','carousel'].includes(node.type))for(const [index,item] of items.entries()){
    if(responsiveCandidatePublishError(item?.responsiveAssets,item?.assetId))requireField(`items.${index}.responsiveAssets`,responsiveCandidatePublishError(item?.responsiveAssets,item?.assetId));
    if(!validResponsiveSizes(item?.sizes))requireField(`items.${index}.sizes`,'Válassz egy támogatott képszélesség-profilt.');
  }
  if(['image','video','audio'].includes(node.type)&&hasInvalidAssetId(p.assetId))requireField('assetId','A Médiatár-azonosító érvénytelen. Válassz új fájlt, vagy töröld a Médiatár-választást.');
  if(node.type==='video'&&hasInvalidAssetId(p.posterAssetId))requireField('posterAssetId','A borítókép Médiatár-azonosítója érvénytelen. Válassz új borítóképet, vagy töröld a választást.');
  if(['video','audio'].includes(node.type)&&!missing&&hasInvalidAssetId(p.captionsAssetId))requireField('captionsAssetId','A felirat Médiatár-azonosítója érvénytelen. Válassz WebVTT-fájlt, vagy töröld a választást.');
  if(['video','audio'].includes(node.type)&&!missing&&hasAssetId(p.captionsAssetId)&&!(typeof p.captionsLanguage==='string'&&WEBVTT_LANGUAGE.test(p.captionsLanguage)))requireField('captionsLanguage','Adj meg érvényes BCP 47 nyelvkódot a felirathoz.');
  if(['video','audio'].includes(node.type)&&!missing&&!hasAssetId(p.captionsAssetId)&&hasText(p.captionsLanguage))requireField('captionsAssetId','Nyelvkódot csak kiválasztott WebVTT-fájlhoz adhatsz meg.');
  if(['image','video','audio'].includes(node.type)&&!missing&&!hasMediaSource(p.src)&&!hasAssetId(p.assetId))requireField('src','Válassz Médiatár-fájlt vagy adj meg médiaforrást.');
  if(node.type==='video'&&!missing&&!hasAssetId(p.posterAssetId)&&isEditorOnlyMediaUrl(safeSrc(p.poster)||p.poster))requireField('poster','A szerkesztői előnézeti útvonal nem használható videó-borítóképként a publikált oldalon.');
  if(node.type==='image'&&(hasMediaSource(p.src)||hasAssetId(p.assetId)||hasAssetId(p.tabletAssetId)||hasAssetId(p.mobileAssetId))&&p.decorative!==true&&!hasText(p.alt))requireField('alt','Adj meg képleírást, vagy jelöld a képet díszítőnek.');
  if(node.type==='link'&&!safeHref(p.href))requireField('href','Adj meg hivatkozási célt.');
  if(node.type==='button'&&p.disabled!==true&&!safeHref(p.href)&&!safePageInteraction(node,pageNodes))requireField('href','Adj meg hivatkozási célt. Művelet nélküli gomb nem publikálható.');
  if(['link','button'].includes(node.type)&&!hasText(p.text))requireField('text','Adj meg látható feliratot.');
  if(node.type==='heading'&&!hasText(p.text))requireField('text','A címsor nem lehet üres.');
  if(['gallery','carousel'].includes(node.type)&&items.some(item=>item&&typeof item==='object'&&!Array.isArray(item)&&['assetId','tabletAssetId','mobileAssetId'].some(key=>hasInvalidAssetId(item[key]))))requireField('items','Egy kép Médiatár-azonosítója érvénytelen. Válassz új fájlt, vagy töröld az adott választást.');
  const hasIncompleteMediaItem=item=>!item||typeof item!=='object'||Array.isArray(item)||(!hasMediaSource(item.src)&&!hasAssetId(item.assetId))||!(item.decorative===true||hasText(item.alt)||hasText(item.caption));
  if(['gallery','carousel'].includes(node.type)&&!missing&&(!items.length||items.some(hasIncompleteMediaItem)))requireField('items','A képekhez Médiatár-fájl vagy forrás, és leírás vagy képaláírás szükséges, kivéve ha a képet díszítőnek jelölöd.');
  if(['tabs','accordion','dropdown'].includes(node.type)&&(!items.length||items.some(item=>!item||typeof item!=='object'||Array.isArray(item)||!hasText(item.title))))requireField('items','Legalább egy elnevezett rész szükséges.');
  if(node.type==='tabs'&&!missing&&items.some(item=>(hasText(item?.ctaLabel)||hasText(item?.href))&&(!hasText(item?.ctaLabel)||!safeHref(item?.href))))requireField('items','A fül hivatkozásához látható gombfelirat és érvényes cél szükséges.');
  if(['accordion','dropdown'].includes(node.type)&&!missing&&items.some(item=>hasInvalidAssetId(item?.assetId)||(hasText(item?.src)||hasAssetId(item?.assetId)||hasText(item?.alt)||hasText(item?.caption))&&hasIncompleteMediaItem(item)))requireField('items','A lenyitható rész képéhez érvényes képforrás és leírás vagy képaláírás szükséges.');
  if(['accordion','dropdown'].includes(node.type)&&!missing&&items.some(item=>(hasText(item?.ctaLabel)||hasText(item?.href))&&(!hasText(item?.ctaLabel)||!safeHref(item?.href))))requireField('items','A lenyitható rész hivatkozásához felirat és érvényes cél szükséges.');
  if(node.type==='table'&&(!rows.length||!rows.some(row=>Array.isArray(row)&&row.some(hasText))))requireField('rows','A táblázatnak legyen tartalma.');
  if(node.type==='form'&&(!/^[0-9a-f-]{36}$/i.test(String(p.formId||''))||p.formBindingVersion!==1))requireField('formId','Válassz egy mentett és publikált űrlapot.');
  if(node.type==='list'&&(!items.length||items.some(item=>!item||typeof item!=='object'||Array.isArray(item)||!hasText(item.text))))requireField('items','Adj meg legalább egy nem üres listaelemet.');
  if(node.type==='breadcrumb'){
    if(!items.length||items.some(item=>!item||typeof item!=='object'||Array.isArray(item)||!hasText(item.text)))requireField('items','Adj meg minden útvonalelemhez oldalnevet.');
    else if(items.slice(0,-1).some(item=>typeof item.href!=='string'||!safeHref(item.href)))requireField('items','Az aktuális oldal előtti minden útvonalelemhez adj meg érvényes hivatkozást.');
  }
  if(node.type==='tooltip'&&(!hasText(p.text)||!hasText(p.description)))requireField(!hasText(p.text)?'text':'description','Felirat és magyarázat is szükséges.');
  if(node.type==='audio'&&p.controls===false)requireField('controls','A hanglejátszó vezérlőit nem rejtheted el.');
  if(node.type==='video'&&p.controls===false&&!(p.autoplay&&p.muted))requireField('controls','Vezérlők nélküli háttérvideó csak némítva, automatikusan indulhat.');
  if(!missing){
    const extension=authoredExtensionFor(node.type);
    const issue=extension?.issue(node.type,p,{safeHref,hasText,hasAssetId,hasMediaSource});
    if(issue)requireField(issue.field,issue.message);
  }
  return missing?Object.freeze(missing):null;
}
export function getPublicationContentIssue(node,options){
  return getPublicationContentGuidance(node,options)?.message??null;
}

export function validatePageForPublication(page,{allowHistoricalServiceFormChildren=false,registry}={}){
  if(registry!==undefined&&!isCompiledAuthoredBreakpointRegistry(registry))throw Error('Érvénytelen szerkesztett töréspont-regiszter.');
  const scopes=registry?.ids??['desktop','tablet','mobile'];
  const seen=new Set();
  const pending=[{id:page.rootId,visible:scopes.map(()=>true)}];
  while(pending.length){
    const {id,visible}=pending.pop();
    if(seen.has(id))continue;
    seen.add(id);
    const node=page.nodes?.[id];if(!node)continue;
    if(!allowHistoricalServiceFormChildren&&serviceFormHasChildren(node)){const error=new Error(`${node.name||node.type}: ${SERVICE_FORM_CHILD_MESSAGE}`);error.nodeId=node.id;throw error;}
    const modes=scopes.map((device,index)=>visible[index]&&isVisibleOnDevice(node,device,registry));
    if(isAuthoredContent(node)&&modes.some(Boolean)){
      const missing=getPublicationContentIssue(node,{pageNodes:page.nodes});
      if(missing){const error=new Error(`${node.name||node.type}: ${missing}`);error.nodeId=node.id;throw error}
    }
    const children=Array.isArray(node.children)?node.children:[];
    for(let index=children.length-1;index>=0;index--)pending.push({id:children[index],visible:modes});
  }
}
export function contentDefaults(node,device='desktop'){
  if(node?.type==='root'&&node.metadata?.editorRootVersion===1)return {display:'block',backgroundColor:'#ffffff',color:'#182335',fontFamily:'system-ui',fontSize:'16px',lineHeight:'1.6'};
  if(!isAuthoredContent(node))return {};
  const common={fontFamily:'system-ui',fontSize:'16px',lineHeight:'1.6',color:'inherit'};
  if(['row','flex','navbar','menu'].includes(node.type))return {...common,display:'flex',flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:'16px',minHeight:'48px'};
  if(['grid','columns'].includes(node.type))return {...common,display:'grid',gridTemplateColumns:device==='mobile'?'1fr':'repeat(2, minmax(0, 1fr))',gap:'16px',minHeight:'48px'};
  if(node.type==='stack')return {...common,display:'flex',flexDirection:'column',gap:'16px',minHeight:'48px'};
  if(node.type==='absolute')return {...common,position:'absolute',left:'0px',top:'0px',width:'240px',minHeight:'48px'};
  if(node.type==='sticky')return {...common,position:'sticky',top:'0px',zIndex:'1',minHeight:'48px'};
  if(node.type==='overlay')return {...common,position:'absolute',left:'0px',top:'0px',width:'100%',height:'100%',backgroundColor:'#00000080',zIndex:'10'};
  if(['section','container','group','slot','footer','sidebar'].includes(node.type))return {...common,minHeight:'48px'};
  if(node.type==='icon')return {...common,fontSize:'32px',lineHeight:'1'};
  if(node.type==='heading'){
    const rawLevel=node.props?.level;
    const level=typeof rawLevel==='string'||typeof rawLevel==='number'?String(rawLevel):'2';
    return {...common,fontSize:({1:'48px',2:'36px',3:'28px',4:'24px',5:'20px',6:'18px'})[level]||'36px',fontWeight:'700',lineHeight:'1.2',margin:'0'};
  }
  if(node.type==='button')return {...common,display:'inline-flex',alignItems:'center',justifyContent:'center',padding:'12px 18px',backgroundColor:'#7047eb',color:'#ffffff',borderRadius:'10px',fontWeight:'600',textDecoration:'none'};
  if(node.type==='link')return {...common,textDecoration:'underline'};
  if(['card','panel'].includes(node.type))return {padding:'24px',borderWidth:'1px',borderStyle:'solid',borderColor:'#dce2eb',borderRadius:'16px',backgroundColor:'#ffffff',color:'#182335'};
  if(node.type==='spacer')return {height:'48px'};
  return common;
}
const renderableText=value=>typeof value==='string'?value:typeof value==='number'&&Number.isFinite(value)?String(value):'';
const displayText=value=>renderableText(value).trim();
const esc=value=>renderableText(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const safeHref=value=>{try{return value?validatedLinkHref(value):''}catch{return ''}};
const safeSrc=value=>{try{return typeof value==='string'?safeMediaUrl(value):''}catch{return ''}};
const trimmedText=value=>typeof value==='string'?value.trim():'';
const imageAlt=item=>item?.decorative===true?'':trimmedText(item?.alt);
const imageCaption=item=>trimmedText(item?.caption);
export function contentTag(node){const level=node.props?.level,number=typeof level==='string'||typeof level==='number'?Number(level):NaN;return node.type==='heading'?'h'+([1,2,3,4,5,6].includes(number)?number:2):['button','link'].includes(node.type)&&!(node.type==='button'&&node.props?.disabled===true)&&safeHref(node.props?.href)?'a':node.type==='button'?'button':node.type==='image'?'figure':node.type==='quote'?'blockquote':['footer','navbar','menu','sidebar'].includes(node.type)?{footer:'footer',navbar:'nav',menu:'nav',sidebar:'aside'}[node.type]:'div'}
export function contentAttributes(node,{pageNodes=null}={}){
  const p=node.props||{},a=node.accessibility||{},attributes={};
  const target=['_self','_blank'].includes(p.target)?p.target:'_self';
  const disabled=node.type==='button'&&p.disabled===true;
  if(['button','link'].includes(node.type)&&!disabled&&safeHref(p.href)){attributes.href=safeHref(p.href);attributes.target=target;if(target==='_blank')attributes.rel='noopener noreferrer'}
  if(node.type==='button'&&!attributes.href)attributes.type='button';
  if(disabled)attributes.disabled='';
  // Legacy snapshots can still carry ariaLabel/anchorId. Resolve them here,
  // once, so Editor canvas and published HTML share the same attributes.
  const legacyLabel=!['image','video','audio'].includes(node.type)?trimmedText(a.ariaLabel):'';
  const label=legacyLabel||trimmedText(p.ariaLabel)||trimmedText(a.label);
  if(label)attributes['aria-label']=String(label).slice(0,legacyLabel?250:160);
  if(node.type==='icon'){if(attributes['aria-label'])attributes.role='img';else attributes['aria-hidden']='true'}
  const anchor=effectiveAnchorId(node);
  if(anchor)attributes.id=anchor;
  if(['en','hu','de','fr','es','it','pt','pl','ja','ko','zh'].includes(a.lang))attributes.lang=a.lang;
  if(a.decorative===true)attributes['aria-hidden']='true';
  Object.assign(attributes,catalogFilterAttributes(node));
  if(pageNodes&&!disabled)Object.assign(attributes,pageInteractionAttributes(node,pageNodes));
  return attributes;
}
export function authoredNodeHtml(node,{childrenHtml='',device='desktop',editor=false,preview=false,privateDraftMedia=false,reducedMotion=false,pageId='',formPreviewDefinition=null,formPreviewStatus='',formCheckedPreview=false}={}){
  const p=contentProperties(node),text=esc(p.text??p.content??node.name??''),id='creator-'+safeContentDomId(node.id);
  // A bound, authenticated preview may resolve canonical media IDs privately.
  // Preview rendering is otherwise still visitor mode (including raw URL policy).
  const privateMedia=editor||(preview&&privateDraftMedia);
  const imageSource=item=>typeof item.assetId==='string'&&MEDIA_ASSET_ID.test(item.assetId)?mediaPath(item.assetId,privateMedia):editor?safeSrc(item.src):safePublishedMediaUrl(item.src);
  if(['section','grid'].includes(node.type))return catalogFilterMarkup(node,{editor,esc,childrenHtml});
  const extension=authoredExtensionFor(node.type);
  if(extension){
    const markup=extension.html(node,p,{esc,safeHref,id,editor,preview,device,mediaSrc:imageSource});
    if(typeof markup==='string')return markup;
  }
  const image=(item,allowResponsive=false)=>{const responsiveSources=allowResponsive?legacyResponsiveImageSources(item,{editor:privateMedia}):[],candidates=allowResponsive?responsiveImageCandidates(item,{editor:privateMedia}):[],src=imageSource(item),{focalX:x,focalY:y}=imageFocalPosition(item);if(!src)return `<span class="creator-media-empty">${editor?'Válassz képet a Médiatárból vagy adj meg képcímet.':'A kép nem érhető el.'}</span>`;const sources=responsiveSources.map(source=>`<source media="${source.media}" srcset="${esc(source.src)}" data-responsive-device="${source.device}">`).join('');const srcset=candidates.map(candidate=>`${esc(candidate.src)} ${candidate.width}w`).join(', '),sizeOptions=['100vw','(max-width: 640px) 100vw, 50vw','(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'],sizes=sizeOptions.includes(item.sizes)?item.sizes:'100vw',widths=srcset?` srcset="${srcset}" sizes="${esc(sizes)}"`:'';const img=`<img src="${esc(src)}"${widths} alt="${esc(imageAlt(item))}" loading="${item.loading==='eager'?'eager':'lazy'}" decoding="async" style="object-fit:${['cover','contain','fill','none','scale-down'].includes(item.fit)?item.fit:'cover'};object-position:${x}% ${y}%">`;return sources?`<picture>${sources}${img}</picture>`:img};
  const items=Array.isArray(p.items)?p.items.slice(0,40).map(item=>item&&typeof item==='object'&&!Array.isArray(item)?item:{}):[];
  const authoredLabel=trimmedText(p.ariaLabel).slice(0,160);
  const carouselName=authoredLabel||'Képgaléria';
  const galleryName=authoredLabel||'Képek';
  const tablistName=authoredLabel||'Fülek';
  if(['heading','text','button','link','badge'].includes(node.type)){
    if(['button','link'].includes(node.type)&&typeof p.glyph==='string'&&p.glyph!=='none'&&Object.hasOwn(linkGlyphOptions,p.glyph)){
      const official=Object.hasOwn(OFFICIAL_MARK_OPTIONS,p.glyph);const source=official?officialPlatformMark(p.glyph,p.href,p.text):'/assets/sanci-v3/glyphs/'+p.glyph+'.svg';if(!source)return text;return '<img class="creator-link-glyph'+(official?' creator-link-glyph-official':'')+'" src="'+esc(source)+'" alt="" aria-hidden="true" loading="eager" decoding="async">'+text;
    }
    return text;
  }
  if(node.type==='form'){
    const label=displayText(p.ariaLabel)||displayText(node.name)||'Kapcsolatfelvételi űrlap';
    const appearance=formAppearanceAttributes(p.formAppearance,{device});
    const attributes=appearance?' '+appearance:'';
    if(editor||!/^([0-9a-f-]{36})$/i.test(String(p.formId||''))||!/^([0-9a-f-]{36})$/i.test(String(pageId||'')))
      return `<div class="creator-form-preview"${attributes} role="group" aria-label="${esc(label)}"><strong>${esc(label)}</strong>${editor?`<p>${esc(formPreviewStatus||(p.formId?'A hozzárendelt űrlap előnézetének betöltése…':'Válassz vagy hozz létre űrlapot a Tartalom panelen.'))}</p>${formAppearancePreviewMarkup(formPreviewDefinition,{checkedPreview:formCheckedPreview===true})}`:'<p>A beküldési űrlap a publikált verziót használja.</p>'}</div>`;
    return `<div class="creator-public-form"${attributes} data-public-form-id="${esc(p.formId)}" data-public-page-id="${esc(pageId)}" role="region" aria-label="${esc(label)}"><p role="status" aria-live="polite">Űrlap betöltése…</p></div>`;
  }
  if(node.type==='quote'){const citation=displayText(p.citation);return `<div>${text}</div>${citation?`<cite>${esc(citation)}</cite>`:''}`}
  if(node.type==='icon'){const asset=typeof p.iconAssetId==='string'&&MEDIA_ASSET_ID.test(p.iconAssetId)?mediaPath(p.iconAssetId,privateMedia):'';return asset?`<img class="visual-custom-icon" src="${esc(asset)}" alt="" aria-hidden="true" decoding="async">`:p.iconVariant==='outline'?(renderOutlineIcon(iconById(p.icon).id,p.iconStrokeWidth)||`<span aria-hidden="true">${esc(iconById(p.icon).glyph)}</span>`):`<span aria-hidden="true">${esc(iconById(p.icon).glyph)}</span>`}
  if(node.type==='image'){
    const ratio=customAspectRatioForDevice(p,device)||(IMAGE_RATIOS.includes(p.ratio)?p.ratio:'');
    return `<figure class="creator-authored-image"><div class="creator-image-frame"${ratio?` style="aspect-ratio:${ratio}"`:''}>${image(p,true)}</div>${imageCaption(p)?`<figcaption>${esc(imageCaption(p))}</figcaption>`:''}</figure>`;
  }
  if(['video','audio'].includes(node.type)){
    const asset=typeof p.assetId==='string'&&MEDIA_ASSET_ID.test(p.assetId)?mediaPath(p.assetId,privateMedia):'';const src=asset||(editor?safeSrc(p.src):safePublishedMediaUrl(p.src));if(!src)return `<span class="creator-media-empty">${editor?'Válassz fájlt a Médiatárból vagy adj meg médiaforrást.':'A média nem érhető el.'}</span>`;
    const tag=node.type,poster=tag==='video'?imageSource({assetId:p.posterAssetId,src:p.poster}):'',backgroundAutoplay=tag==='video'&&p.autoplay===true&&p.muted===true,autoplay=backgroundAutoplay&&!editor&&reducedMotion!==true,suppressAutoplay=editor||reducedMotion===true,controls=p.controls!==false||(backgroundAutoplay&&suppressAutoplay),motionAttrs=backgroundAutoplay?` data-reduced-motion-autoplay="true" data-reduced-motion-controls="${p.controls!==false?'true':'false'}"`:'';const captionsId=['video','audio'].includes(tag)&&typeof p.captionsAssetId==='string'&&MEDIA_ASSET_ID.test(p.captionsAssetId)?p.captionsAssetId:'',captionsLanguage=captionsId&&typeof p.captionsLanguage==='string'&&WEBVTT_LANGUAGE.test(p.captionsLanguage)?p.captionsLanguage:'';const track=captionsId&&captionsLanguage?`<track kind="captions" src="${esc(mediaPath(captionsId,privateMedia))}" srclang="${esc(captionsLanguage)}" label="${esc((tag==='audio'?'Átirat':'Felirat')+' ('+captionsLanguage+')')}" default>`:'';return `<${tag} src="${esc(src)}" preload="metadata"${motionAttrs}${controls?' controls':''}${p.loop?' loop':''}${p.muted?' muted':''}${autoplay?' autoplay':''}${tag==='video'?' playsinline':''}${poster?` poster="${esc(poster)}"`:''}>${track}</${tag}>`;
  }
  if(node.type==='breadcrumb'){
    const name=contentAttributes(node)['aria-label']||'Morzsamenü';
    const crumbs=items.map((item,index)=>{
      const current=index===items.length-1,label=displayText(item.text),href=typeof item.href==='string'?safeHref(item.href):'';
      const separator=index?'<span class="creator-breadcrumb-separator" aria-hidden="true">/</span>':'';
      const value=esc(label||(editor?'Oldal neve':''));
      return `<li>${separator}${current?`<span aria-current="page">${value}</span>`:href&&label?`<a href="${esc(href)}">${value}</a>`:`<span>${value}</span>`}</li>`;
    }).join('');
    return `<nav class="creator-breadcrumb" aria-label="${esc(name)}"><ol role="list">${crumbs}</ol>${editor&&!items.length?'<p class="creator-breadcrumb-empty">Adj hozzá útvonalelemet a Tartalom panelen.</p>':''}</nav>`;
  }
  if(node.type==='list'){const {tag,attributes}=listPresentation(p);return `<${tag}${attributes}>${items.map(item=>{const href=safeHref(item.href),label=displayText(item.text);return `<li>${href?`<a href="${esc(href)}">${esc(label||'Hivatkozás')}</a>`:esc(item.text)}</li>`}).join('')}</${tag}>`;}
  if(node.type==='table'){
    const caption=trimmedText(p.caption),tableName=caption||'Táblázat';
    const rows=(Array.isArray(p.rows)?p.rows:[]).slice(0,100).map(row=>(Array.isArray(row)?row:[]).slice(0,16));
    return `<div class="creator-table-scroll" role="region" aria-label="${esc(tableName)}" tabindex="0"><table aria-label="${esc(tableName)}">${caption?`<caption>${esc(caption)}</caption>`:''}${renderTableRows(rows,{header:p.header===true,rowHeader:p.rowHeader===true,sortable:p.sortable===true,buttonClass:'creator-table-sort'})}</table></div>`;
  }
  if(node.type==='tabs'){const initial=initialTabIndex(items),panelMotion=isPanelMotionName(p.tabPanelMotion)&&p.tabPanelMotion!=='none'?` data-creator-tab-motion="${p.tabPanelMotion}"`:'';return `<div class="creator-tabs"${p.appearance==='sanci'?' data-appearance="sanci"':''}${panelMotion}><div role="tablist" aria-label="${esc(tablistName)}"${p.tabActivation==='manual'?' data-tab-activation="manual"':''}${p.tabOrientation==='vertical'?' aria-orientation="vertical" style="display:flex;flex-direction:column;align-items:stretch"':''}>${items.map((item,index)=>{const title=displayText(item?.title)||'Fül '+(index+1);return `<button type="button" role="tab" id="${id}-tab-${index}" aria-controls="${id}-panel-${index}" aria-selected="${index===initial}" tabindex="${index===initial?'0':'-1'}"${index===initial&&item.openInitially===true?' data-tab-initial="1"':''}>${esc(title)}</button>`}).join('')}</div>${items.map((item,index)=>`<div role="tabpanel" id="${id}-panel-${index}" aria-labelledby="${id}-tab-${index}" tabindex="0"${index!==initial?' hidden':''}>${p.showPanelTitle===true?`<h2 class="creator-tab-panel-title">${esc(displayText(item?.title)||'Fül '+(index+1))}</h2>`:''}${esc(item.text)}${safeHref(item.href)&&displayText(item.ctaLabel)?`<div class="creator-tab-action"><a href="${esc(safeHref(item.href))}" target="${item.target==='_blank'?'_blank':'_self'}"${item.target==='_blank'?' rel="noopener noreferrer"':''}>${esc(item.ctaLabel)}</a></div>`:''}</div>`).join('')}</div>`;}

  if(['accordion','dropdown'].includes(node.type)){
    const groupName=authoredLabel||(node.type==='accordion'?'Harmonika':'Lenyitható részek');
    // Native details name enforces single-open without event races and keeps
    // keyboard/Summary semantics intact on both canvas and published pages.
    const name=p.singleOpen===true?' name="creator-details-'+id+'"':'';
    const initiallyOpen=initialDisclosureIndexes(items,{mode:p.initialDisclosureMode,singleOpen:p.singleOpen,openFirst:p.openFirst});
    // This immutable authored bitset is distinct from the visitor's mutable
    // details.open state. Canvas redraw uses it to invalidate stale previews.
    const customDefaults=p.initialDisclosureMode==='custom'?` data-disclosure-defaults="${items.map((_,index)=>initiallyOpen.has(index)?'1':'0').join('')}"`:'';
    const panelMotion=isPanelMotionName(p.disclosurePanelMotion)&&p.disclosurePanelMotion!=='none'?` data-creator-disclosure-motion="${p.disclosurePanelMotion}"`:'';
    return `<div class="creator-accordion" data-creator-disclosure-type="${node.type}"${p.appearance==='sanci'?' data-appearance="sanci"':''}${customDefaults}${panelMotion} role="group" aria-label="${esc(groupName)}">${items.map((item,index)=>{const title=displayText(item?.title)||'Részletek',media=imageSource(item),url=safeHref(item.href),label=displayText(item.ctaLabel);const picture=media?`<figure class="creator-disclosure-media">${image(item)}${imageCaption(item)?`<figcaption>${esc(imageCaption(item))}</figcaption>`:''}</figure>`:'';const action=url&&label?`<div class="creator-disclosure-action"><a href="${esc(url)}" target="${item.target==='_blank'?'_blank':'_self'}"${item.target==='_blank'?' rel="noopener noreferrer"':''}>${esc(label)}</a></div>`:'';return `<details${name}${initiallyOpen.has(index)?' open':''}><summary>${esc(title)}</summary><div>${picture}${esc(item.text)}${action}</div></details>`}).join('')}</div>`;
  }
  if(['gallery','carousel'].includes(node.type)){
    const rotationSeconds=['string','number'].includes(typeof p.rotationSeconds)?String(p.rotationSeconds):'';
    const autoRotate=node.type==='carousel'&&p.autoRotate===true&&items.length>1&&CAROUSEL_ROTATION_SECONDS.includes(rotationSeconds);
    const rotationMarkup=autoRotate?` data-carousel-rotate="${rotationSeconds}"${editor||preview||reducedMotion?' data-carousel-rotate-manual="1"':''}`:'';
    const rotationControl=autoRotate?`<button type="button" class="creator-carousel-rotation" data-carousel-rotation aria-controls="${id}-carousel" hidden>Automatikus lapozás indítása</button>`:'';
    const galleryDevice=['mobile','tablet'].includes(device)?device:'desktop';
    const columnValue=p[galleryDevice==='mobile'?'columnsMobile':galleryDevice==='tablet'?'columnsTablet':'columns'];
    const columnCount=['string','number'].includes(typeof columnValue)?Number(columnValue):NaN;
    const columns=galleryColumns[galleryDevice].includes(columnCount)?columnCount:({desktop:3,tablet:2,mobile:1}[galleryDevice]);
    const lightboxMode=['arrows','thumbnails','disabled'].includes(p.lightboxMode)?p.lightboxMode:'arrows';
    const lightboxOptions=lightboxMode==='disabled'?'':(lightboxMode==='thumbnails'?' data-lightbox-mode="thumbnails"':'')+(p.lightboxWrap===false?' data-lightbox-no-wrap="1"':'');
    const carouselRatio=node.type==='carousel'?carouselRatioForDevice(p,device):'';
    const layout=node.type==='gallery'
      ?` role="region" aria-label="${esc(galleryName)}" style="grid-template-columns:repeat(${columns},minmax(0,1fr))"${lightboxOptions}`
      :` id="${id}-carousel" tabindex="0"${p.wrapNavigation===true?' data-carousel-wrap="1"':''}${rotationMarkup} role="region" aria-roledescription="képgaléria" aria-label="${esc(carouselName)}"${carouselRatio?` style="--creator-carousel-ratio:${carouselRatio}"`:''}${lightboxOptions}`;
    const figures=items.map((item,index)=>{
      const alt=imageAlt(item),caption=imageCaption(item),accessibleName=caption||alt||'kép',src=imageSource(item);
      const picture=lightboxMode==='disabled'?image(item,true):`<button type="button" class="creator-image-zoom" data-lightbox-src="${esc(src)}" data-lightbox-alt="${esc(alt||caption)}" data-lightbox-caption="${esc(caption)}"${editor||src?'':' disabled'} aria-haspopup="dialog" aria-label="${esc('Kép nagyítása: '+accessibleName)}">${image(item,true)}</button>`;
      return `<figure role="group" aria-roledescription="dia" aria-label="${index+1}. / ${items.length}. dia"${item.decorative===true?' data-creator-media-decorative="1"':''}>${picture}${caption?`<figcaption>${esc(caption)}</figcaption>`:''}</figure>`;
    }).join('');
    const singleSlide=items.length<=1;
    const hasPicker=node.type==='carousel'&&p.slidePicker===true&&!singleSlide;
    const thumbnails=hasPicker&&p.pickerStyle==='thumbnails';
    const useButtons=hasPicker&&(p.pickerStyle==='pills'||thumbnails);
    // Keep semantic buttons rather than introducing a second carousel or an
    // ARIA tab pattern. Both presentations share the same track, native
    // keyboard input, rotation, drag and restored selection state.
    const labels=useButtons?items.map((item,index)=>(trimmedText(item.pickerLabel).slice(0,120)||imageCaption(item).slice(0,120)||imageAlt(item).slice(0,120)||`${index+1}. kép`)):[];
    const thumbnail=(index,label)=>{
      // Only reuse the existing authorized slide source. No additional URL
      // property, generated files, or image transformation/request service.
      const source=imageSource(items[index]),src=source.length<=2048?source:'';
      return `<span class="creator-carousel-thumbnail-media" aria-hidden="true">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async" draggable="false">`:`<span class="creator-carousel-thumbnail-empty">${index+1}</span>`}</span><span class="creator-carousel-thumbnail-label">${esc(label)}</span>`;
    };
    const pills=useButtons?`<div class="creator-carousel-pills" role="group" data-carousel-pills${thumbnails?' data-carousel-picker-style="thumbnails"':''} aria-label="${esc(carouselName+' – kép kiválasztása')}">${labels.map((label,index)=>`<button type="button" data-carousel-pill-index="${index}" aria-controls="${id}-carousel" aria-current="${index===0?'true':'false'}"${labels.filter(value=>value===label).length>1?` aria-label="${esc(`${index+1}. ${label}`)}"`:''}>${thumbnails?thumbnail(index,label):esc(label)}</button>`).join('')}</div>`:'';
    const picker=hasPicker&&!useButtons?`<select data-carousel-index aria-controls="${id}-carousel" aria-label="Kép kiválasztása">${items.map((item,index)=>`<option value="${index}">${esc(`${index+1}. ${imageCaption(item)||imageAlt(item)||'Kép'}`)}</option>`).join('')}</select>`:'';
    const controls=node.type==='carousel'?`<div class="creator-carousel-controls"><button type="button" data-carousel-step="-1" aria-controls="${id}-carousel" aria-label="Előző kép"${singleSlide?' disabled':p.wrapNavigation===true?'':' aria-disabled="true"'}>←</button><span class="creator-carousel-status" data-carousel-status role="status" aria-live="polite" aria-atomic="true">1 / ${items.length}</span><button type="button" data-carousel-step="1" aria-controls="${id}-carousel" aria-label="Következő kép"${singleSlide?' disabled':''}>→</button>${picker}</div>`:'';
    return rotationControl+pills+`<div class="creator-${node.type}"${layout}>${figures}</div>${controls}`;
  }
  if(node.type==='code')return `<pre${p.wrap?' class="creator-code-wrap"':''}><code>${esc(p.code)}</code></pre>`;
  if(node.type==='tooltip'){const description=displayText(p.description);return `<span class="creator-tooltip"><button type="button"${description?` aria-describedby="${id}-tip"`:''}>${text}</button>${description?`<span role="tooltip" id="${id}-tip">${esc(description)}</span>`:''}</span>`}
  if(node.type==='divider'){const shape=dividerShapeHtml({version:1,thickness:2,lineStyle:'solid',color:p.shapeColor,shape:p.shape,shapeHeight:p.shapeHeight,shapeFlip:p.shapeFlip});return shape?'<div role="separator">'+shape+'</div>':'<hr>';}
  return childrenHtml;
}

const refreshPageActions=new WeakMap();
const stopPageSequences=new WeakMap();
const refreshCarouselRotation=new WeakMap();
const nativePointerPresses=new WeakMap();
function nativePointerPressRegistry(document){
  let registry=nativePointerPresses.get(document);if(registry)return registry;
  const owners=new Map();
  registry={owners};nativePointerPresses.set(document,registry);
  if(typeof document?.addEventListener!=='function')return registry;
  const clear=event=>{
    const owner=owners.get(event.pointerId);if(!owner)return;
    owners.delete(event.pointerId);
    if(![...owners.values()].includes(owner))owner.removeAttribute('data-creator-pointer-active');
  };
  const clearAll=()=>{for(const owner of new Set(owners.values()))owner.removeAttribute('data-creator-pointer-active');owners.clear()};
  document.addEventListener('pointerup',clear,true);document.addEventListener('pointercancel',clear,true);
  document.defaultView?.addEventListener('blur',clearAll);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clearAll()});
  return registry;
}
// One native dialog per document. The images belong to its exact, still-live
// Gallery/Carousel container. A responsive redraw, page change or Editor
// selection cannot leave an obsolete modal operating on another node.
const openImageLightboxes=new WeakMap();
function openAuthoredImageLightbox(root,zoom,{editorCanvas=false,privateDraftMedia=false}={}){
  const document=root.ownerDocument,view=document?.defaultView;
  const container=zoom?.closest?.('.creator-gallery,.creator-carousel');
  if(!document?.body||!container||!root.contains(container)||!container.contains(zoom)||zoom.disabled)return false;
  const existing=openImageLightboxes.get(document);
  if(existing?.open&&existing.isConnected)return false;
  const sourceFor=button=>{
    const source=button.dataset.lightboxSrc;
    if(editorCanvas)return safeSrc(source);
    // Only the Worker-bound saved draft renderer can opt into this exact
    // same-origin library UUID route. Raw, absolute, encoded, other admin
    // paths or a public DOM-injected URL never receive private media access.
    const prefix='/api/admin/media?id=';
    if(privateDraftMedia===true&&typeof source==='string'&&source.startsWith(prefix)&&MEDIA_ASSET_ID.test(source.slice(prefix.length)))return safeSrc(source);
    return safePublishedMediaUrl(source);
  };
  const choices=[...container.querySelectorAll(':scope > figure > .creator-image-zoom[data-lightbox-src]')]
    .filter(button=>!button.disabled&&button.closest('.creator-gallery,.creator-carousel')===container&&Boolean(sourceFor(button)))
    .slice(0,40).map(button=>({button,src:sourceFor(button),alt:button.dataset.lightboxAlt||'',caption:button.dataset.lightboxCaption||''}));
  let activeIndex=choices.findIndex(choice=>choice.button===zoom);
  if(activeIndex<0)return false;
  const rtl=view?.getComputedStyle?.(container).direction==='rtl',wrap=container.dataset.lightboxNoWrap!=='1';
  const dialog=document.createElement('dialog');dialog.className='creator-lightbox';dialog.setAttribute('aria-label','Kép előnézete');
  if(rtl)dialog.dir='rtl';
  const close=document.createElement('button');close.type='button';close.textContent='Bezárás';
  const img=document.createElement('img');img.className='creator-lightbox-image';
  const caption=document.createElement('p');caption.className='creator-lightbox-caption';
  const nav=document.createElement('div');nav.className='creator-lightbox-nav';
  const previous=document.createElement('button');previous.type='button';previous.textContent='←';previous.setAttribute('aria-label','Előző kép');
  const count=document.createElement('span');count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
  const next=document.createElement('button');next.type='button';next.textContent='→';next.setAttribute('aria-label','Következő kép');
  nav.append(previous,count,next);nav.hidden=choices.length<=1;
  const thumbnails=[];
  const thumbGroup=document.createElement('div');
  if(container.dataset.lightboxMode==='thumbnails'&&choices.length>1){
    thumbGroup.className='creator-lightbox-thumbnails';thumbGroup.setAttribute('role','group');thumbGroup.setAttribute('aria-label','Kép kiválasztása a nagyított nézetben');
    for(const [index,choice] of choices.entries()){
      const button=document.createElement('button');button.type='button';button.dataset.lightboxIndex=String(index);
      button.setAttribute('aria-label',`${index+1}. ${(choice.caption||choice.alt||'Kép').slice(0,160)}`);
      const thumb=document.createElement('img');thumb.src=choice.src;thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumb.draggable=false;
      const label=document.createElement('span');label.textContent=(choice.caption||choice.alt||`${index+1}. kép`).slice(0,160);
      button.append(thumb,label);button.addEventListener('click',()=>show(index));thumbGroup.append(button);thumbnails.push(button);
    }
  }
  const liveOrigin=()=>root.isConnected&&root.contains(container)&&choices.every(choice=>
    !choice.button.disabled&&choice.button.parentElement?.parentElement===container&&choice.button.closest('.creator-gallery,.creator-carousel')===container&&sourceFor(choice.button)===choice.src);
  let observer=null,closed=false;
  const cleanup=()=>{
    if(closed)return;closed=true;observer?.disconnect();
    const focused=document.activeElement,restore=focused===document.body||dialog.contains(focused)||focused===zoom;
    dialog.remove();if(openImageLightboxes.get(document)===dialog)openImageLightboxes.delete(document);
    if(restore&&zoom.isConnected&&root.contains(zoom))zoom.focus({preventScroll:true});
  };
  const dismiss=()=>{if(dialog.open)dialog.close();else cleanup()};
  function show(index){
    if(closed||!liveOrigin()){dismiss();return false}
    const length=choices.length;
    const desired=wrap?((index%length)+length)%length:Math.max(0,Math.min(length-1,index));
    activeIndex=desired;
    const selected=choices[activeIndex];img.src=selected.src;img.alt=selected.alt;
    caption.textContent=selected.caption;caption.hidden=!caption.textContent;
    count.textContent=(activeIndex+1)+' / '+length;
    if(!wrap){previous.setAttribute('aria-disabled',String(activeIndex===0));next.setAttribute('aria-disabled',String(activeIndex===length-1))}
    thumbnails.forEach((button,index)=>{button.setAttribute('aria-current',String(index===activeIndex));button.tabIndex=index===activeIndex?0:-1});
    revealSelectedThumbnail();
    return true;
  }
  function revealSelectedThumbnail(){
    const selected=thumbnails[activeIndex];if(!selected||!dialog.open)return;
    const groupRect=thumbGroup.getBoundingClientRect(),buttonRect=selected.getBoundingClientRect();
    const delta=buttonRect.left<groupRect.left?buttonRect.left-groupRect.left:buttonRect.right>groupRect.right?buttonRect.right-groupRect.right:0;
    if(delta)thumbGroup.scrollBy({left:delta,behavior:'auto'});
  }
  previous.onclick=()=>{if(previous.getAttribute('aria-disabled')!=='true')show(activeIndex-1)};
  next.onclick=()=>{if(next.getAttribute('aria-disabled')!=='true')show(activeIndex+1)};
  dialog.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||choices.length<=1)return;
    const fromThumbnail=thumbnails.includes(event.target);
    event.preventDefault();event.stopPropagation();
    const delta=event.key===(rtl?'ArrowLeft':'ArrowRight')?1:-1;
    if(show(event.key==='Home'?0:event.key==='End'?choices.length-1:activeIndex+delta)&&fromThumbnail)thumbnails[activeIndex]?.focus({preventScroll:true});
  });
  dialog.append(close,img,caption,nav);if(thumbnails.length)dialog.append(thumbGroup);
  document.body.append(dialog);openImageLightboxes.set(document,dialog);
  if(!show(activeIndex))return false;
  close.onclick=dismiss;
  dialog.onclick=event=>{if(event.target===dialog)dialog.close()};
  dialog.addEventListener('close',cleanup,{once:true});
  try{dialog.showModal();revealSelectedThumbnail();close.focus()}catch{cleanup();return false}
  if(view?.MutationObserver){
    observer=new view.MutationObserver(()=>{if(!liveOrigin())dismiss()});
    observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-lightbox-src','disabled']});
  }
  return true;
}

export function initContentInteractions(root,{refresh=false,reconcile=null,privateDraftMedia=false}={}){
  activateCreatorWidgets(root);
  activateCatalogFilters(root);
  activateTableSorting(root);
  // These controllers guard each actual host, not the root: responsive redraws
  // can insert new search, menu or modal widgets into an already wired canvas.
  activateNavigationContent(root);
  activateModalContent(root);
  activateDisclosurePanelMotion(root);
  if(root.dataset.contentInteractions==='1'){refreshCarouselRotation.get(root)?.();if(refresh||reconcile){stopPageSequences.get(root)?.();refreshPageActions.get(root)?.(reconcile)}return}
  root.dataset.contentInteractions='1';
  const view=root.ownerDocument?.defaultView,tabQueryKey='creator-tab',maxTabQueryEntries=40;
  const editorCanvas=Boolean(root.closest?.('.node-content'));
  const pointerPresses=nativePointerPressRegistry(root.ownerDocument);
  const pendingTimers=new Map();
  const visibilityOverrides=new WeakMap();
  const sequenceRunner=createPageSequenceRunner({
    schedule:(callback,delay)=>view.setTimeout(callback,delay),cancel:timer=>view?.clearTimeout?.(timer),
    valid:entry=>root.isConnected!==false&&root.contains(entry.source)&&!view?.document?.hidden&&entry.source.dataset.pageAction==='sequence'&&entry.source.dataset.pageActionEvent===entry.context.event&&entry.source.dataset.pageActionSequence===entry.context.raw&&!entry.source.closest?.('[hidden],[inert],[aria-hidden="true"]')&&(!entry.source.getClientRects||entry.source.getClientRects().length>0)&&
      (entry.context.event==='submit'?entry.source.dataset.contentType==='form':entry.source.matches('button[type="button"]:not(:disabled)')),
    execute:(entry,record)=>{
      if(record.condition){
        const target=root.querySelector(`[data-page-node-id="${record.targetId}"]`);if(!target)return false;
        let actual;
        if(record.condition==='if-open'||record.condition==='if-closed'){
          if(!['accordion','dropdown'].includes(target.dataset.contentType))return false;
          const group=target.querySelector('.creator-accordion');
          if(!group||group.closest('[data-page-node-id]')!==target)return false;
          actual=group.querySelectorAll(':scope > details')[record.itemIndex]?.open;
          if(typeof actual!=='boolean')return false;
          if(actual!==(record.condition==='if-open'))return true;
        }else{
          if(target.dataset.contentType!=='tabs')return false;
          const tab=tabsFor(target)[record.itemIndex];if(!tab||tab.disabled)return false;
          actual=tab.getAttribute('aria-selected');
          if(actual!=='true'&&actual!=='false')return false;
          if((actual==='true')!==(record.condition==='if-selected'))return true;
        }
      }
      return runPageAction(entry.source,{writeUrl:entry.context.writeUrl,step:record,acceptedSubmit:entry.context.acceptedSubmit});
    }
  });
  const stopSequences=()=>sequenceRunner.stop();stopPageSequences.set(root,stopSequences);
  if(view){view.addEventListener('pagehide',stopSequences);view.addEventListener('popstate',stopSequences);view.document?.addEventListener('visibilitychange',()=>{if(view.document.hidden)stopSequences()})}

  const cancelTimer=targetId=>{const entry=pendingTimers.get(targetId);if(!entry)return;view?.clearTimeout?.(entry.timer);pendingTimers.delete(targetId)};
  const cancelTimers=()=>{for(const targetId of pendingTimers.keys())cancelTimer(targetId)};
  const timerTriggerIsCurrent=entry=>{
    const source=entry.source;
    const style=view?.getComputedStyle?.(source);
    return root.isConnected!==false&&root.contains(source)&&!view?.document?.hidden&&
      source.isConnected!==false&&source.dataset.pageActionEvent==='timer'&&
      ['pageAction','pageActionTarget','pageActionIndex','pageActionDelayMs'].every(key=>source.dataset[key]===entry.snapshot[key])&&
      !source.disabled&&!source.closest?.('[hidden],[inert],[aria-hidden="true"]')&&
      (!style||style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse')&&
      (!source.getClientRects||source.getClientRects().length>0);
  };
  const cancelTimerForEvent=event=>{const target=event.target?.closest?.('[data-page-node-id]');if(target&&root.contains(target))cancelTimer(target.dataset.pageNodeId)};
  // A dismissed tooltip stays closed even while its trigger retains focus or
  // hover. Touch input uses an explicit toggle rather than sticky mobile hover.
  const tooltipActive=wrapper=>Boolean(wrapper&&!wrapper.hasAttribute('data-tooltip-dismissed')&&
    (wrapper.hasAttribute('data-tooltip-touch')?wrapper.hasAttribute('data-tooltip-open'):wrapper.matches(':hover,:focus-within')));
  const tooltipWrapper=target=>{
    const wrapper=target?.closest?.('.creator-tooltip');
    return wrapper&&root.contains(wrapper)?wrapper:null;
  };
  const tooltipEntered=(wrapper,event)=>wrapper&&(!event.relatedTarget||!wrapper.contains(event.relatedTarget));
  const dismissTooltip=wrapper=>{
    wrapper.removeAttribute('data-tooltip-open');
    wrapper.setAttribute('data-tooltip-dismissed','');
    scheduleTooltipPosition(wrapper);
  };
  const scheduleTooltipPosition=wrapper=>{
    if(!view||!wrapper)return;
    const request=view.requestAnimationFrame?.bind(view)||((callback)=>view.setTimeout(callback,0));
    request(()=>{
      if(!wrapper.isConnected)return;
      if(!tooltipActive(wrapper)){
        wrapper.removeAttribute('data-tooltip-placement');
        wrapper.style.removeProperty('--creator-tooltip-shift-x');
        wrapper.style.removeProperty('--creator-tooltip-shift-y');
        return;
      }
      const tooltip=wrapper.querySelector('[role="tooltip"]'),trigger=wrapper.querySelector('button');
      if(!tooltip||!trigger)return;
      const viewport=view.visualViewport,padding=8;
      const left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0;
      const right=left+(viewport?.width||view.innerWidth)-padding;
      const bottom=top+(viewport?.height||view.innerHeight)-padding;
      const triggerRect=trigger.getBoundingClientRect();
      wrapper.dataset.tooltipPlacement='above';
      wrapper.style.setProperty('--creator-tooltip-shift-x','0px');
      wrapper.style.setProperty('--creator-tooltip-shift-y','0px');
      let rect=tooltip.getBoundingClientRect();
      const spaceAbove=triggerRect.top-top-padding,spaceBelow=bottom-triggerRect.bottom;
      if(rect.top<top+padding&&spaceBelow>spaceAbove){
        wrapper.dataset.tooltipPlacement='below';
        rect=tooltip.getBoundingClientRect();
      }
      let shiftX=0,shiftY=0;
      if(rect.left+shiftX<left+padding)shiftX=left+padding-rect.left;
      if(rect.right+shiftX>right)shiftX+=right-(rect.right+shiftX);
      if(rect.top+shiftY<top+padding)shiftY=top+padding-rect.top;
      if(rect.bottom+shiftY>bottom)shiftY+=bottom-(rect.bottom+shiftY);
      wrapper.style.setProperty('--creator-tooltip-shift-x',`${shiftX}px`);
      wrapper.style.setProperty('--creator-tooltip-shift-y',`${shiftY}px`);
    });
  };
  const refreshVisibleTooltips=()=>{
    for(const wrapper of root.querySelectorAll('.creator-tooltip'))if(tooltipActive(wrapper))scheduleTooltipPosition(wrapper);
  };
  const parseTabEntry=value=>{
    if(typeof value!=='string'||value.length>128)return null;
    const separator=value.lastIndexOf(':');if(separator<1)return null;
    const targetId=value.slice(0,separator),indexText=value.slice(separator+1);
    if(!/^[A-Za-z0-9_-]{1,120}$/.test(targetId)||!/^(0|[1-9]\d{0,2})$/.test(indexText))return null;
    const index=Number(indexText);return Number.isSafeInteger(index)&&index<40?{targetId,index}:null;
  };
  const tabNode=tab=>tab?.closest?.('[data-page-node-id]');
  // Only the owning Page Model node may initialize a tab group. A containing
  // section/row must not overwrite a descendant's URL selection or history state.
  const tabsFor=target=>[...target.querySelectorAll('.creator-tabs [role="tab"]')].filter(tab=>!tabNode(tab)||tabNode(tab)===target);
  const writeTabUrlState=tab=>{
    if(editorCanvas||!view?.history?.pushState||!view.location)return;
    const node=tabNode(tab),group=tab.closest('.creator-tabs');
    const tabs=group?[...group.querySelectorAll('[role="tab"]')].filter(item=>item.closest('.creator-tabs')===group):[];
    const index=tabs.indexOf(tab),targetId=node?.dataset?.pageNodeId;
    if(typeof targetId!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(targetId)||index<0||index>=40)return;
    try{
      const url=new URL(view.location.href),entries=url.searchParams.getAll(tabQueryKey).map(parseTabEntry).filter(Boolean).filter(entry=>entry.targetId!==targetId);
      entries.push({targetId,index});url.searchParams.delete(tabQueryKey);
      for(const entry of entries.slice(-maxTabQueryEntries))url.searchParams.append(tabQueryKey,`${entry.targetId}:${entry.index}`);
      if(url.href!==view.location.href)view.history.pushState(view.history.state,'',url);
    }catch{/* URL state is an enhancement; a tab action still works without history support. */}
  };
  const activate=(tab,{writeUrl=true}={})=>{
    const group=tab.closest('.creator-tabs');if(!group)return;
    const buttons=[...group.querySelectorAll('[role="tab"]')].filter(item=>item.closest('.creator-tabs')===group);
    if(!buttons.includes(tab))return;
    const panels=[...group.querySelectorAll('[role="tabpanel"]')].filter(item=>item.closest('.creator-tabs')===group);
    const changed=tab.getAttribute('aria-selected')!=='true',motion=group.dataset?.creatorTabMotion;
    const animate=changed&&writeUrl&&!editorCanvas&&isPanelMotionName(motion)&&motion!=='none'&&!authorReducedMotion(root)&&view?.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
    for(const button of buttons){
      const selected=button===tab;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
      const panel=panels.find(item=>item.id===button.getAttribute('aria-controls'));if(!panel)continue;
      if(panel.dataset&&(!selected||changed))delete panel.dataset.creatorTabMotionActive;
      panel.hidden=!selected;
      if(selected&&animate&&panel.dataset)panel.dataset.creatorTabMotionActive=motion;
    }
    if(writeUrl)writeTabUrlState(tab);
  };
  const readTabUrlState=()=>{
    const entries=new Map();
    if(!view?.location)return entries;
    for(const value of new URL(view.location.href).searchParams.getAll(tabQueryKey).slice(-maxTabQueryEntries)){
      const entry=parseTabEntry(value);if(entry)entries.set(entry.targetId,entry.index);
    }
    return entries;
  };
  const applyTabUrlState=(entries=readTabUrlState(),skipIds=null)=>{
    if(!view?.location)return;
    for(const target of root.querySelectorAll('[data-page-node-id]')){
      if(skipIds?.has(target.dataset.pageNodeId))continue;
      const tabs=tabsFor(target);if(!tabs.length)continue;
      const requested=entries.get(target.dataset.pageNodeId),initial=tabs.findIndex(tab=>tab.getAttribute('data-tab-initial')==='1'),index=Number.isInteger(requested)&&requested>=0&&requested<tabs.length?requested:Math.max(0,initial);
      activate(tabs[index],{writeUrl:false});
    }
  };
  let lastAnchorHash='',anchorApplied=false;
  const resolvePageAnchor=anchor=>{
    if(!view||editorCanvas||!isPageActionAnchorId(anchor))return null;
    const doc=root.ownerDocument,target=doc.getElementById(anchor);
    // Verify the exact visible authored node in this root. Reject even legacy
    // DOM collisions (including shell IDs), and never treat a hash as a selector.
    if(!target||!root.contains(target)||!target.hasAttribute('data-page-node-id')||
      !PAGE_ANCHOR_TARGET_TYPES.includes(target.dataset.contentType)||doc.querySelectorAll(`[id="${anchor}"]`).length!==1||
      target.closest('[hidden],[inert],[aria-hidden="true"]')||!target.getClientRects().length||
      view.getComputedStyle(target).visibility!=='visible')return null;
    return target;
  };
  const focusPageAnchor=target=>{
    // Focus a heading/region without adding another permanent Tab stop.
    const temporary=!target.hasAttribute('tabindex')&&target.tabIndex<0;
    if(temporary)target.setAttribute('tabindex','-1');
    const cleanup=()=>{if(temporary&&target.getAttribute('tabindex')==='-1')target.removeAttribute('tabindex')};
    try{target.focus({preventScroll:true})}catch{target.focus?.()}
    if(temporary){if(root.ownerDocument.activeElement===target)target.addEventListener('blur',cleanup,{once:true});else cleanup()}
  };
  const jumpToPageAnchor=(target,{writeUrl=false,smooth=false}={})=>{
    if(resolvePageAnchor(target?.id)!==target)return false;
    if(writeUrl&&view.history?.pushState){
      try{
        const url=new URL(view.location.href);url.hash=target.id;
        if(url.href!==view.location.href)view.history.pushState(view.history.state,'',url);
      }catch{/* Focus and scroll remain useful when history is unavailable. */}
    }
    lastAnchorHash=view.location.hash;anchorApplied=true;
    focusPageAnchor(target);
    const behavior=smooth&&!authorReducedMotion(root)&&!view.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'smooth':'instant';
    try{target.scrollIntoView({behavior,block:'start',inline:'nearest'})}catch{target.scrollIntoView()}
    return true;
  };
  const applyAnchorFromUrl=(force=false)=>{
    if(!view||editorCanvas)return;
    const hash=view.location.hash;
    if(!force&&hash===lastAnchorHash&&anchorApplied)return;
    lastAnchorHash=hash;anchorApplied=false;
    let anchor;try{anchor=decodeURIComponent(hash.slice(1))}catch{return}
    const target=resolvePageAnchor(anchor);
    if(target)jumpToPageAnchor(target);
  };
  const runPageAction=(source,{writeUrl=true,step=null,acceptedSubmit=false}={})=>{
    if(!step&&source?.dataset?.pageAction==='sequence'){
      const event=source.dataset.pageActionEvent;
      if(!(event==='click'&&source.matches('button[type="button"]:not(:disabled)')||event==='submit'&&acceptedSubmit&&source.dataset.contentType==='form')||source.dataset.pageActionTarget!==undefined||source.dataset.pageActionIndex!==undefined)return false;
      const steps=readClickSequence(source.dataset.pageActionSequence,event);
      if(!steps||steps.some(record=>record.targetId===source.dataset.pageNodeId||!root.querySelector(`[data-page-node-id="${record.targetId}"]`)))return false;
      if(steps.some(record=>record.waitMs)&&(!view?.setTimeout||!view?.clearTimeout))return false;
      // No rollback of already executed visitor-side changes. Repeated
      // activation cancels the outstanding sequence before starting anew.
      return sequenceRunner.start(source,steps,{event,raw:source.dataset.pageActionSequence,writeUrl,acceptedSubmit});
    }
    const action=step?.action??source?.dataset?.pageAction,targetId=step?.targetId??source?.dataset?.pageActionTarget;
    const eventType=step?.event??source.dataset.pageActionEvent,actionIndex=step?step.itemIndex:source.dataset.pageActionIndex;
    if(!step&&(['click','focus','hover'].includes(eventType)||eventType==='submit'&&acceptedSubmit))stopSequences();
    const carouselNavigation=Object.hasOwn(CAROUSEL_NAVIGATION_ACTIONS,action);
    const tabNavigation=Object.hasOwn(TAB_NAVIGATION_ACTIONS,action);
    const disclosureGroup=DISCLOSURE_GROUP_ACTIONS.includes(action);
    const visibilityAction=PAGE_VISIBILITY_ACTIONS.includes(action);
    if((!carouselNavigation&&!tabNavigation&&!disclosureGroup&&!visibilityAction&&!['scroll-to','jump-to-anchor','select-tab','select-carousel-slide','open-disclosure','close-disclosure','toggle-disclosure'].includes(action))||typeof targetId!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(targetId))return false;
    // Page Model IDs use this strict allowlist, so an exact same-page selector
    // is safe and avoids allocating/scanning every page node per activation.
    const target=root.querySelector(`[data-page-node-id="${targetId}"]`);
    if(!target)return false;
    if(visibilityAction){
      if(actionIndex!==undefined||!(eventType==='click'&&source.matches('button[type="button"]:not(:disabled)')||eventType==='submit'&&acceptedSubmit&&source.dataset.contentType==='form'&&action==='show-element'))return false;
      return applyPageVisibility(action,target,source,visibilityOverrides);
    }
    if(action==='jump-to-anchor'){
      // Focus/hover/load/timer cannot unexpectedly navigate or steal focus.
      const event=eventType;
      if(!(event==='click'&&source.matches('button[type="button"]')||
           event==='submit'&&source.dataset.contentType==='form'))return false;
      return jumpToPageAnchor(target,{writeUrl,smooth:true});
    }
    if(action==='scroll-to'){
      const behavior=authorReducedMotion(root)||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
      try{target.scrollIntoView({behavior,block:'start'})}catch{target.scrollIntoView()}
      return true;
    }
    if(tabNavigation){
      if(eventType!=='click'||!source.matches('button[type="button"]:not(:disabled)')||actionIndex!==undefined||target.dataset.contentType!=='tabs')return false;
      const group=target.querySelector('.creator-tabs');
      if(!group||group.closest('[data-page-node-id]')!==target||target.closest('[hidden],[inert],[aria-hidden="true"]')||!group.getClientRects().length)return false;
      const tabs=tabsFor(target).filter(tab=>tab.closest('.creator-tabs')===group&&!tab.disabled);
      const index=relativeTabIndex(action,tabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true'),tabs.length);
      if(index<0)return false;
      cancelTimer(target.dataset.pageNodeId);
      activate(tabs[index],{writeUrl});
      return true;
    }
    if(carouselNavigation){
      // Only an authored native button can navigate relatively. Focus, timer,
      // hover, form results, stale index fields and nested/hidden widgets must
      // never gain an extra navigation operation through DOM reconciliation.
      if(eventType!=='click'||!source.matches('button[type="button"]:not(:disabled)')||actionIndex!==undefined||target.dataset.contentType!=='carousel')return false;
      const track=target.querySelector('.creator-carousel[role="region"]');
      if(!track||track.closest('[data-page-node-id]')!==target||target.closest('[hidden],[inert],[aria-hidden="true"]')||!track.getClientRects().length)return false;
      const figures=carouselFigures(track);if(figures.length<2)return false;
      const mode=CAROUSEL_NAVIGATION_ACTIONS[action];
      const desired=mode==='first'?0:mode==='last'?figures.length-1:carouselPosition(track,figures)+mode;
      // Reuse the native carousel controller's wrap/clamp and autoplay stop.
      // Instant discrete navigation keeps rapid repeated keyboard clicks exact.
      scrollCarousel(track,desired,{instant:true});
      updateCarouselStatus(track);
      return true;
    }
    if(disclosureGroup){
      if(eventType!=='click'||!source.matches('button[type="button"]:not(:disabled)')||actionIndex!==undefined||!['accordion','dropdown'].includes(target.dataset.contentType))return false;
      const group=target.querySelector('.creator-accordion');
      if(!group||group.closest('[data-page-node-id]')!==target||target.closest('[hidden],[inert],[aria-hidden="true"]')||!group.getClientRects().length)return false;
      return applyDisclosureGroupAction(action,[...group.querySelectorAll(':scope > details')]);
    }
    const index=Number(actionIndex);
    if(!Number.isInteger(index)||index<0)return false;
    if(action==='select-tab'){
      // Recheck the rendered target before touching visitor state. A valid
      // Page Model normally guarantees this shape, but stale or malformed
      // authored markup must not make an arbitrary node's nested tabs a target.
      if(target.dataset.contentType!=='tabs')return false;
      const group=target.querySelector('.creator-tabs');
      if(!group||group.closest('[data-page-node-id]')!==target)return false;
      const tabs=tabsFor(target).filter(tab=>tab.closest('.creator-tabs')===group);
      const tab=tabs[index];
      if(!tab||tab.disabled)return false;
      if(eventType!=='timer'&&eventType!=='load')cancelTimer(target.dataset.pageNodeId);
      activate(tab,{writeUrl});
      return true;
    }
    if(action==='select-carousel-slide'){
      if(target.dataset.contentType!=='carousel')return false;
      const track=target.querySelector('.creator-carousel[role="region"]');
      if(!track||track.closest('[data-page-node-id]')!==target||index>=carouselFigures(track).length)return false;
      scrollCarousel(track,index);
      return true;
    }
    if(!['accordion','dropdown'].includes(target.dataset.contentType))return false;
    const group=target.querySelector('.creator-accordion');
    // Never let an index resolve a nested/foreign widget's disclosure.
    if(!group||group.closest('[data-page-node-id]')!==target)return false;
    const items=group.querySelectorAll(':scope > details');
    const details=items[index];
    if(!details)return false;
    const willOpen=action==='open-disclosure'?true:action==='close-disclosure'?false:!details.open;
    if(willOpen&&details.hasAttribute('name')){
      for(const item of items)if(item!==details)item.open=false;
    }
    details.open=willOpen;
    return true;
  };
  const carouselFigures=track=>[...track.querySelectorAll(':scope > figure')];
  const carouselPosition=(track,figures)=>{
    const trackRect=track.getBoundingClientRect();
    const rtl=view?.getComputedStyle?.(track)?.direction==='rtl';
    const edge=rect=>rtl?rect.right:rect.left;
    let index=0,closest=Infinity;
    figures.forEach((figure,i)=>{const difference=Math.abs(edge(figure.getBoundingClientRect())-edge(trackRect));if(difference<closest){index=i;closest=difference}});
    return index;
  };
  let carouselRotation=null;
  const scrollCarousel=(track,key,{instant=false,automatic=false}={})=>{
    if(!track)return;
    if(!automatic)carouselRotation?.stop(track);
    const figures=carouselFigures(track);if(figures.length<2)return;
    const current=carouselPosition(track,figures),wrap=track.dataset.carouselWrap==='1';
    const rtl=view?.getComputedStyle?.(track)?.direction==='rtl';
    let desired=Number.isInteger(key)?key:key==='Home'?0:key==='End'?figures.length-1:current+(key==='ArrowRight'?(rtl?-1:1):(rtl?1:-1));
    desired=wrap?(desired+figures.length)%figures.length:Math.max(0,Math.min(figures.length-1,desired));
    const behavior=instant||authorReducedMotion(track)||view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    const trackRect=track.getBoundingClientRect(),slideRect=figures[desired].getBoundingClientRect();
    // Bounding rectangles are screen pixels, while scrollLeft is unscaled CSS
    // pixels. Undo the Editor canvas zoom before requesting a slide position.
    const scale=track.offsetWidth>0&&trackRect.width>0?trackRect.width/track.offsetWidth:1;
    const delta=(rtl?slideRect.right-trackRect.right:slideRect.left-trackRect.left)/scale;
    if(Math.abs(delta)<1)return false;
    track.scrollTo({left:track.scrollLeft+delta,behavior});return true;
  };
  const updateCarouselStatus=track=>{
    if(!track?.matches?.('.creator-carousel[role="region"]'))return;
    const figures=carouselFigures(track);if(!figures.length)return;
    const activeIndex=carouselPosition(track,figures);
    const controls=track.nextElementSibling,status=controls?.querySelector?.('[data-carousel-status]'),picker=controls?.querySelector?.('[data-carousel-index]');
    const message=`${activeIndex+1} / ${figures.length}`;
    if(status&&status.textContent!==message)status.textContent=message;
    if(picker)picker.value=String(activeIndex);
    const group=track.previousElementSibling;
    if(group?.matches('.creator-carousel-pills[data-carousel-pills]')){
      for(const button of group.querySelectorAll(':scope > button[data-carousel-pill-index]')){
        if(button.getAttribute('aria-controls')===track.id)button.setAttribute('aria-current',String(Number(button.dataset.carouselPillIndex)===activeIndex));
      }
    }
    if(figures.length>1&&track.dataset.carouselWrap!=='1'){
      controls?.querySelector('[data-carousel-step="-1"]')?.setAttribute('aria-disabled',String(activeIndex===0));
      controls?.querySelector('[data-carousel-step="1"]')?.setAttribute('aria-disabled',String(activeIndex===figures.length-1));
    }
  };
  carouselRotation=createCarouselRotationController(root,{figures:carouselFigures,position:carouselPosition,scrollTo:scrollCarousel,updateStatus:updateCarouselStatus,editor:editorCanvas});
  const drag=createCarouselDragController(root,{
    selector:'.creator-carousel[role="region"]',editor:editorCanvas,
    eligible:track=>carouselFigures(track).length>1,
    canStart:(track,target)=>{
      const figure=target.closest('figure'),zoom=target.closest('.creator-image-zoom');
      const plainImage=target.parentElement===figure&&target.matches('img,.creator-media-empty');
      return target===track||(figure?.parentElement===track&&(target===figure||zoom?.parentElement===figure||plainImage));
    },
    origin:track=>({startScroll:track.scrollLeft,startIndex:carouselPosition(track,carouselFigures(track)),
      scale:track.offsetWidth?track.getBoundingClientRect().width/track.offsetWidth||1:1}),
    move:(track,state)=>track.scrollTo({left:state.startScroll-state.dx/state.scale,behavior:'instant'}),
    prepare:(track,state)=>carouselDragIndex(state.startIndex,carouselPosition(track,carouselFigures(track)),
      state.dx,track.getBoundingClientRect().width,view?.getComputedStyle?.(track)?.direction==='rtl'),
    settle:(track,state,cancelled,desired)=>{
      const count=carouselFigures(track).length;
      scrollCarousel(track,cancelled?state.startIndex:desired,{instant:cancelled||desired<0||desired>=count});
      updateCarouselStatus(track);
    }
  });
  refreshCarouselRotation.set(root,()=>{drag.refresh();carouselRotation.refresh()});
  root.addEventListener('scroll',event=>{
    const track=event.target?.matches?.('.creator-carousel[role="region"]')?event.target:event.target?.closest?.('.creator-carousel[role="region"]');
    if(track&&root.contains(track))updateCarouselStatus(track);
  },true);
  root.addEventListener('change',event=>{
    const picker=event.target?.closest?.('select[data-carousel-index]');
    if(!picker||!root.contains(picker))return;
    const track=picker.closest('.creator-carousel-controls')?.previousElementSibling,index=Number(picker.value);
    if(track?.matches('.creator-carousel')&&Number.isInteger(index)&&index>=0&&index<carouselFigures(track).length)scrollCarousel(track,index);
  });
  const carouselPillContext=button=>{
    const group=button?.closest?.('.creator-carousel-pills[data-carousel-pills]'),track=group?.nextElementSibling;
    if(!group||!root.contains(group)||!track?.matches('.creator-carousel[role="region"]')||!root.contains(track))return null;
    const buttons=[...group.querySelectorAll(':scope > button[data-carousel-pill-index]')];
    const figures=carouselFigures(track),index=Number(button.dataset.carouselPillIndex);
    if(!buttons.includes(button)||buttons.length!==figures.length||figures.length<2||
      !Number.isInteger(index)||index<0||index>=figures.length||button!==buttons[index]||
      button.getAttribute('aria-controls')!==track.id)return null;
    return {track,buttons,index};
  };
  root.addEventListener('click',event=>{
    const button=event.target?.closest?.('button[data-carousel-pill-index]'),context=carouselPillContext(button);
    if(!context||button.disabled)return;
    scrollCarousel(context.track,context.index,{instant:true});
    updateCarouselStatus(context.track);
  });
  root.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const context=carouselPillContext(event.target?.closest?.('button[data-carousel-pill-index]'));
    if(!context)return;
    const rtl=view?.getComputedStyle?.(context.track)?.direction==='rtl';
    const step=(event.key==='ArrowRight'?1:-1)*(rtl?-1:1);
    const last=context.buttons.length-1;
    let desired=event.key==='Home'?0:event.key==='End'?last:context.index+step;
    desired=context.track.dataset.carouselWrap==='1'?(desired+context.buttons.length)%context.buttons.length:Math.max(0,Math.min(last,desired));
    if(desired===context.index)return;
    const next=context.buttons[desired];
    if(next.disabled||!carouselPillContext(next))return;
    event.preventDefault();
    next.focus();
    scrollCarousel(context.track,desired,{instant:true});
    updateCarouselStatus(context.track);
  });
  // Use document-level dismissal on real pages so a mouse-hover tooltip
  // can be dismissed with Escape even if focus is elsewhere. The Editor
  // canvas uses the existing local event boundary (no document listener per node).
  const tooltipEventBoundary=editorCanvas?root:root.ownerDocument;
  tooltipEventBoundary?.addEventListener?.('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented)return;
    let dismissed=false;
    for(const wrapper of root.querySelectorAll('.creator-tooltip'))if(tooltipActive(wrapper)){dismissTooltip(wrapper);dismissed=true;}
    if(dismissed)event.preventDefault();
  });
  // Escape closes the nearest authored Dropdown disclosure and returns focus
  // to its native summary. A child search gets first use of Escape to clear
  // its query; active tooltips likewise dismiss before the disclosure. Stop
  // the event after closing so Editor-level Escape cannot clear layer selection.
  tooltipEventBoundary?.addEventListener?.('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||event.ctrlKey||event.metaKey)return;
    const details=event.target?.closest?.('details'),group=details?.closest?.('.creator-accordion[data-creator-disclosure-type="dropdown"]');
    if(!details?.open||!group||!root.contains(details))return;
    if([...tooltipEventBoundary.querySelectorAll('.creator-tooltip')].some(tooltipActive))return;
    const summary=details.querySelector(':scope > summary');if(!summary)return;
    event.preventDefault();event.stopPropagation();details.open=false;summary.focus({preventScroll:true});
  });
  tooltipEventBoundary?.addEventListener?.('pointerdown',event=>{
    const inside=tooltipWrapper(event.target);
    for(const wrapper of root.querySelectorAll('.creator-tooltip[data-tooltip-open]'))if(wrapper!==inside)dismissTooltip(wrapper);
    if(inside&&event.pointerType==='touch'&&event.target?.closest?.('button')===inside.querySelector('button')){
      inside.setAttribute('data-tooltip-touch','');
    }
  });
  root.addEventListener('click',event=>{
    const wrapper=tooltipWrapper(event.target);
    if(!wrapper||event.target.closest('button')!==wrapper.querySelector('button'))return;
    if(event.detail===0){
      // Keyboard activation additionally reopens a previously dismissed tip.
      wrapper.removeAttribute('data-tooltip-touch');
      wrapper.removeAttribute('data-tooltip-open');
      wrapper.removeAttribute('data-tooltip-dismissed');
    }else if(wrapper.hasAttribute('data-tooltip-touch')){
      if(wrapper.hasAttribute('data-tooltip-open')){dismissTooltip(wrapper);return;}
      wrapper.removeAttribute('data-tooltip-dismissed');
      wrapper.setAttribute('data-tooltip-open','');
    }
    scheduleTooltipPosition(wrapper);
  });
  root.addEventListener('focusin',event=>{
    const wrapper=tooltipWrapper(event.target);
    if(tooltipEntered(wrapper,event)&&!wrapper.hasAttribute('data-tooltip-touch'))wrapper.removeAttribute('data-tooltip-dismissed');
    scheduleTooltipPosition(wrapper);
    cancelTimerForEvent(event);const actionSource=event.target?.closest?.('[data-page-action]');
    if(actionSource&&root.contains(actionSource)&&actionSource.dataset.pageActionEvent==='focus')runPageAction(actionSource);
  });
  root.addEventListener('creator:form-submission-succeeded',event=>{
    const form=event.target?.closest?.('.creator-public-form form[data-public-form-runtime="1"]');
    if(!form||!root.contains(form)||!acceptedPublicFormSubmissions.has(form))return;
    acceptedPublicFormSubmissions.delete(form);
    const actionSource=form.closest('[data-page-node-id][data-page-action]');
    // The accepted form result may reveal content, select a slide/tab, or
    // navigate to a same-page anchor. Closing/toggling is deliberately not a
    // result action, including if stale/mutated markup bypasses the schema.
    if(actionSource&&root.contains(actionSource)&&actionSource.dataset.contentType==='form'&&actionSource.dataset.pageActionEvent==='submit'&&
       ['scroll-to','jump-to-anchor','select-tab','select-carousel-slide','open-disclosure','show-element','sequence'].includes(actionSource.dataset.pageAction))runPageAction(actionSource,{acceptedSubmit:true});
  });
  root.addEventListener('focusout',event=>{
    const wrapper=tooltipWrapper(event.target);
    if(tooltipEntered(wrapper,event)&&wrapper.hasAttribute('data-tooltip-touch')){
      dismissTooltip(wrapper);wrapper.removeAttribute('data-tooltip-touch');
    }
    scheduleTooltipPosition(wrapper);
    if(event.target?.closest?.('.creator-tabs'))resetManualTabFocus(event);
  });
  root.addEventListener('pointerdown',event=>{
    cancelTimerForEvent(event);
    const control=event.target?.closest?.('button:not(:disabled),a[href]');
    if(!control||!root.contains(control))return;
    const owner=control.closest('.creator-state-enabled[data-node-id]');if(!owner)return;
    if(event.pointerType==='touch')owner.dataset.creatorTouchInput='1';
    const prior=pointerPresses.owners.get(event.pointerId);
    if(prior&&prior!==owner&&!([...pointerPresses.owners].some(([id,value])=>id!==event.pointerId&&value===prior)))prior.removeAttribute('data-creator-pointer-active');
    pointerPresses.owners.set(event.pointerId,owner);owner.dataset.creatorPointerActive='1';
  });
  root.addEventListener('pointerover',event=>{
    const tooltip=tooltipWrapper(event.target);
    if(tooltipEntered(tooltip,event)&&(event.pointerType==='mouse'||event.pointerType==='pen')){
      tooltip.removeAttribute('data-tooltip-touch');
      tooltip.removeAttribute('data-tooltip-open');
      tooltip.removeAttribute('data-tooltip-dismissed');
      scheduleTooltipPosition(tooltip);
    }
    if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
    const actionSource=event.target?.closest?.('[data-page-action]');
    if(!actionSource||!root.contains(actionSource)||actionSource.dataset.pageActionEvent!=='hover')return;
    // pointerover bubbles across descendants; only enter the authored trigger
    // once, and never turn a touch-generated pointer event into a hover action.
    if(event.relatedTarget&&actionSource.contains(event.relatedTarget))return;
    runPageAction(actionSource);
  });
  root.addEventListener('pointerout',event=>{
    const tooltip=event.target?.closest?.('.creator-tooltip');
    if(tooltip&&root.contains(tooltip)&&(!event.relatedTarget||!tooltip.contains(event.relatedTarget)))scheduleTooltipPosition(tooltip);
  });
  root.addEventListener('click',event=>{const selectedTab=event.target.closest('.creator-tabs [role="tab"]');if(selectedTab&&root.contains(selectedTab)){const target=selectedTab.closest('[data-page-node-id]');if(target)cancelTimer(target.dataset.pageNodeId)}const actionSource=event.target.closest('[data-page-action]'),actionEvent=actionSource?.dataset?.pageActionEvent;if(actionSource&&root.contains(actionSource)&&(actionEvent==='click'||actionEvent==='hover')&&runPageAction(actionSource))event.preventDefault();const zoom=event.target.closest('.creator-image-zoom[data-lightbox-src]');if(zoom&&root.contains(zoom))openAuthoredImageLightbox(root,zoom,{editorCanvas,privateDraftMedia});const tab=event.target.closest('.creator-tabs [role="tab"]');if(tab&&root.contains(tab))activate(tab);const step=event.target.closest('[data-carousel-step]');if(step&&root.contains(step)&&step.getAttribute('aria-disabled')!=='true'){const track=step.parentElement.previousElementSibling;if(track?.matches('.creator-carousel'))scrollCarousel(track,carouselPosition(track,carouselFigures(track))+Number(step.dataset.carouselStep))}});
  // The carousel region is intentionally keyboard-focusable. Arrow keys and
  // Home/End must operate the same viewport used by its visible buttons;
  // do not hijack keys while a nested image/lightbox button is focused.
  root.addEventListener('keydown',event=>{
    const track=event.target.closest('.creator-carousel[role="region"]');
    if(!track||!root.contains(track)||event.target!==track||carouselFigures(track).length<2||event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    if(scrollCarousel(track,event.key))event.preventDefault();
  });
  // Cosmetic panel motion never changes the tab's native state, focus or
  // URL. A focused panel remains fully visible, even mid-animation.
  const clearPanelMotion=event=>{
    const panel=event.target?.closest?.('[role="tabpanel"][data-creator-tab-motion-active]');
    if(panel&&root.contains(panel)&&(event.type==='focusin'||event.target===panel&&['creator-tab-panel-fade','creator-tab-panel-rise'].includes(event.animationName)))delete panel.dataset.creatorTabMotionActive;
  };
  root.addEventListener('focusin',clearPanelMotion);
  root.addEventListener('animationend',clearPanelMotion);
  root.addEventListener('animationcancel',clearPanelMotion);
  root.addEventListener('keydown',event=>{
    const tab=event.target.closest('.creator-tabs [role="tab"]');
    if(tab&&root.contains(tab))handleTabNavigation(event,tab,activate);
  });
  if(view&&!editorCanvas){
    view.addEventListener('resize',refreshVisibleTooltips);
    view.addEventListener('scroll',refreshVisibleTooltips,true);
    view.visualViewport?.addEventListener('resize',refreshVisibleTooltips);
    view.visualViewport?.addEventListener('scroll',refreshVisibleTooltips);
    const applyLoadBaseline=(urlState,skipIds=null)=>{
      const claimedTargets=new Set(urlState.keys());
      const loadTargets=new Set();
      for(const source of root.querySelectorAll('[data-page-action-event="load"]')){
        const targetId=source.dataset.pageActionTarget;
        if(typeof targetId!=='string'||claimedTargets.has(targetId)||loadTargets.has(targetId)||skipIds?.has(targetId))continue;
        if(runPageAction(source,{writeUrl:false})){loadTargets.add(targetId);claimedTargets.add(targetId)}
      }
      return loadTargets;
    };
    const initializePageActions=reconcileState=>{
      const urlState=readTabUrlState();
      if(reconcileState){
        // Only the renderer may reconcile an unchanged Page Model. Keep an
        // outstanding deadline without restarting timers on every breakpoint.
        // A removed/hidden/mismatched trigger revokes its pending action.
        for(const [targetId,entry] of pendingTimers){
          const id=entry.source.dataset.pageNodeId;
          const source=reconcileState.timerSourceIds.has(id)&&/^[A-Za-z0-9_-]{1,120}$/.test(id)
            ?root.querySelector(`[data-page-node-id="${id}"][data-page-action-event="timer"]`):null;
          const sameAction=source&&['pageAction','pageActionTarget','pageActionIndex','pageActionDelayMs'].every(key=>source.dataset[key]===entry.source.dataset[key]);
          if(sameAction)entry.source=source;else cancelTimer(targetId);
        }
        applyTabUrlState(urlState,reconcileState.preservedNodeIds);
        applyLoadBaseline(urlState,reconcileState.preservedNodeIds);
        applyAnchorFromUrl();
        return;
      }
      cancelTimers();
      applyTabUrlState(urlState);
      const loadTargets=applyLoadBaseline(urlState);
      applyAnchorFromUrl(true);
      if(!view.document?.hidden){
        for(const source of root.querySelectorAll('[data-page-action-event="timer"]')){
          const targetId=source.dataset.pageActionTarget,delayMs=Number(source.dataset.pageActionDelayMs);
          if(typeof targetId!=='string'||urlState.has(targetId)||loadTargets.has(targetId)||pendingTimers.has(targetId)||!PAGE_ACTION_TIMER_DELAYS_MS.includes(delayMs))continue;
          const entry={source,snapshot:Object.fromEntries(['pageAction','pageActionTarget','pageActionIndex','pageActionDelayMs'].map(key=>[key,source.dataset[key]])),timer:null};
          entry.timer=view.setTimeout(()=>{
            pendingTimers.delete(targetId);
            // A timer belongs to the exact authored trigger state that created
            // it. Detaching, hiding or editing that trigger revokes its action.
            if(timerTriggerIsCurrent(entry))runPageAction(entry.source,{writeUrl:false});
          },delayMs);
          pendingTimers.set(targetId,entry);
        }
      }
    };
    refreshPageActions.set(root,initializePageActions);initializePageActions();
    view.addEventListener('popstate',()=>{cancelTimers();const nextState=readTabUrlState();applyTabUrlState(nextState);applyLoadBaseline(nextState);applyAnchorFromUrl()});
    view.addEventListener('hashchange',()=>applyAnchorFromUrl());
    view.document?.addEventListener('visibilitychange',()=>{if(view.document.hidden)cancelTimers()});
    view.addEventListener('pagehide',cancelTimers);
  }
}
