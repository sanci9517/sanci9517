import { NODE_TYPES } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {FONT_OPTIONS,isFontFamily} from './font-registry.js?v=20261222-res013-font-registry-v3';
import { normalizeInspectorValue } from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {isSafeResponsivePropertyKey} from './responsive.js?v=20261203-editor-components-responsive-v2';
import { LAYOUT_TYPES, GRID_TRACK_LIMIT, gridTrackList, GRID_FLOW_TRACKS, GRID_SIDEBAR_TRACKS } from './layout-types.js?v=20261203-editor-functional-batch-v1';
import { MOTION_STYLE_OPTIONS, MOTION_STYLE_LABELS, MOTION_TRIGGER_OPTIONS } from './motion-style.js?v=20261205-motion-components-v1&yts=L';
import {isMotionEntryAllowed} from './motion-capabilities.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&yts=L';

// The authored root is rendered inside a normal-flow `.content-page` wrapper,
// so it can never be a flex/grid item in the published page structure.
const nonRootNodeTypes = Object.freeze(Object.values(NODE_TYPES).filter(type=>type!==NODE_TYPES.ROOT));
const plainTextNodeTypes=Object.freeze([NODE_TYPES.TEXT,NODE_TYPES.HEADING]);

const range = (start,end) => Array.from({length:end-start+1},(_,index)=>start+index);
const gridColumnChoices=[['1 oszlop','1fr'],['Egy rugalmas oszlop','minmax(0, 1fr)'],['SANCI · 45 / 55','minmax(0, 0.92fr) minmax(0, 1.08fr)'],['SANCI · 46 / 54','minmax(0, 1.05fr) minmax(0, 1.25fr)'],['SANCI · 51 / 49','minmax(0, 1.05fr) minmax(0, 1fr)'],['SANCI · 55 / 45','minmax(0, 1fr) minmax(0, 0.82fr)'],['SANCI · 38 / 62','minmax(0, 1fr) minmax(0, 1.65fr)'],['SANCI · 37 / 63','minmax(0, 0.73fr) minmax(0, 1.27fr)'],['SANCI · 67 / 33','minmax(0, 1.65fr) minmax(0, 0.8fr)'],['SANCI · 62 / 38','minmax(0, 1.65fr) minmax(0, 1fr)'],['SANCI · 60 / 40','minmax(0, 1.48fr) minmax(0, 1fr)'],['SANCI · 50 / 50','minmax(0, 1fr) minmax(0, 1fr)'],['Tartalom és oldalsáv',GRID_SIDEBAR_TRACKS.right],['Oldalsáv és tartalom',GRID_SIDEBAR_TRACKS.left],...range(2,GRID_TRACK_LIMIT).map(n=>[`${n} oszlop`,gridTrackList(n)]),['Automatikus · minimum 160 px',GRID_FLOW_TRACKS.compact],['Automatikus · minimum 240 px',GRID_FLOW_TRACKS.spacious]];
const gridRowChoices=[['Automatikus','auto'],['Egy sor','1fr'],...range(2,GRID_TRACK_LIMIT).map(n=>[`${n} sor`,gridTrackList(n)])];
const placementChoices=(kind)=>[['Automatikus','auto'],...range(1,GRID_TRACK_LIMIT).map(n=>[`${n}. ${kind}`,String(n)]),...range(2,GRID_TRACK_LIMIT).map(n=>[`${n} ${kind} ${kind==='oszlop'?'széles':'magas'}`,`auto / span ${n}`]),[kind==='oszlop'?'Teljes sor':'Teljes oszlop','1 / -1']];
const gridColumnPlacementChoices=placementChoices('oszlop'),gridRowPlacementChoices=placementChoices('sor');
const valuesOf=choices=>choices.map(([,value])=>value);
const spacingChoices=['0','4px','8px','12px','16px','20px','24px','32px','40px','48px','64px','80px','96px','128px','1rem','2rem','4rem','5%','10%'];
const scrollOffsetChoices=['0','4px','8px','12px','16px','24px','32px','48px','64px','96px','128px'];
const borderWidthChoices=['0',...range(1,16).map(n=>n+'px'),'20px','24px','32px'];
const designControl=(id,key,group,label,options,help,extra={})=>({id,key,group,label,type:'select',options,help,appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',...extra});

/*
 * Sanci9517 Visual Editor v2 — Property Registry
 *
 * The registry is the extensibility boundary for the Inspector. New editable
 * properties should be added here instead of creating another hardcoded
 * Inspector branch. Rendering and mutation remain owned by the Core command API.
 */

const groups = Object.freeze([
  { id: 'content', label: 'Tartalom', order: 10 },
  { id: 'layout', label: 'Elrendezés', order: 20 },
  { id: 'size', label: 'Méret', order: 30 },
  { id: 'spacing', label: 'Térközök', order: 40 },
  { id: 'flex', label: 'Flex', order: 50 },
  { id: 'grid', label: 'Grid', order: 60 },
  { id: 'position', label: 'Pozíció', order: 70 },
  { id: 'typography', label: 'Tipográfia', order: 80 },
  { id: 'background', label: 'Háttér', order: 90 },
  { id: 'border', label: 'Szegély', order: 100 },
  { id: 'radius', label: 'Lekerekítés', order: 110 },
  { id: 'shadow', label: 'Árnyék', order: 120 },
  { id: 'opacity', label: 'Átlátszóság', order: 130 },
  { id: 'transform', label: 'Transzformáció', order: 140 },
  { id: 'filter', label: 'Szűrők', order: 150 },
  { id: 'animation', label: 'Animáció', order: 160 },
  { id: 'interaction', label: 'Interakció', order: 170 },
  { id: 'responsive', label: 'Responsive', order: 180 },
  { id: 'accessibility', label: 'Akadálymentesítés', order: 190 },
  { id: 'seo', label: 'SEO', order: 200 },
  { id: 'data', label: 'Adat', order: 210 },
  { id: 'advanced', label: 'Haladó', order: 220 }
]);

const properties = [
  { id: 'content.text', key: 'text', group: 'content', label: 'Szöveg', type: 'text', command: 'element.content.set', responsive: false, appliesTo: ['heading', 'text', 'button', 'link'] },
  { id: 'content.href', key: 'href', group: 'content', label: 'Link / URL', type: 'url', command: 'content.properties.set', responsive: false, appliesTo: ['link', 'button'] },
  { id: 'size.width', key: 'width', group: 'size', label: 'Szélesség', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], intrinsicKeywords: ['min-content', 'max-content', 'fit-content'], units: ['auto', 'px', '%', 'vw', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'size.height', key: 'height', group: 'size', label: 'Magasság', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], units: ['auto', 'px', '%', 'vh', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'size.minWidth', key: 'minWidth', group: 'size', label: 'Min. szélesség', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], intrinsicKeywords: ['min-content', 'max-content', 'fit-content'], units: ['px', '%', 'vw', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'size.maxWidth', key: 'maxWidth', group: 'size', label: 'Max. szélesség', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], intrinsicKeywords: ['min-content', 'max-content', 'fit-content', 'none'], units: ['px', '%', 'vw', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'size.minHeight', key: 'minHeight', group: 'size', label: 'Min. magasság', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], units: ['px', '%', 'vh', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'size.maxHeight', key: 'maxHeight', group: 'size', label: 'Max. magasság', type: 'dimension', fluidUnits: ['px', '%', 'vw', 'rem'], units: ['px', '%', 'vh', 'rem'], responsive: true, command: 'responsive.set' },
  // Logical sizes use the element's computed writing mode; they override the
  // corresponding physical declaration in the shared renderer and resize UI.
  ...[['inlineSize','Sorirányú méret'],['blockSize','Blokkirányú méret'],['minInlineSize','Min. sorirányú méret'],['maxInlineSize','Max. sorirányú méret'],['minBlockSize','Min. blokkirányú méret'],['maxBlockSize','Max. blokkirányú méret']].map(([key,label])=>({
    id:'size.'+key,key,group:'size',label,type:'dimension',fluidUnits:['px','%','vw','rem'],units:[...(!/^(?:min|max)/.test(key)?['auto']:[]),'px','%','vw','vh','rem'],intrinsicKeywords:['min-content','max-content','fit-content',...(key.startsWith('max')?['none']:[])],appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',
    help:'A méret az írásirány tengelyéhez igazodik. Ha meg van adva, a megfelelő fizikai szélességet vagy magasságot felülírja. A vászon átméretezése ezt a logikai mezőt követi; ellenőrizd a töréspontokat.'
  })),
  designControl('typography.writingMode','writingMode','typography','Szöveg és elrendezés tengelye',['horizontal-tb','vertical-rl','vertical-lr'],'A sorok és blokkok tengelyét állítja át, például függőleges szöveghez. A logikai méretek és térközök követik az irányt; a fizikai vászonfogantyúk továbbra is vízszintesen és függőlegesen működnek.'),

  { id: 'spacing.margin', key: 'margin', group: 'spacing', label: 'Külső térköz', type: 'box', responsive: true, command: 'responsive.set' },
  { id: 'spacing.padding', key: 'padding', group: 'spacing', label: 'Belső térköz', type: 'box', responsive: true, command: 'responsive.set' },
  { id: 'layout.display', key: 'display', group: 'layout', label: 'Megjelenítés', type: 'select', options: ['block', 'flex', 'grid', 'inline', 'inline-block', 'none'], responsive: true, command: 'responsive.set' },
  // The authored page root must keep document-level scrolling; both the
  // static template and runtime renderer enforce visible overflow there.
  // Do not advertise an Inspector control whose published value cannot apply.
  { id: 'layout.overflow', key: 'overflow', group: 'layout', label: 'Túlcsordulás', type: 'select', options: ['visible', 'hidden', 'clip', 'auto', 'scroll'], responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes },
  { id: 'position.position', key: 'position', group: 'position', label: 'Pozícionálás', type: 'select', options: ['static', 'relative', 'absolute', 'fixed', 'sticky'], responsive: true, command: 'responsive.set' },
  { id: 'position.x', key: 'x', group: 'position', label: 'X pozíció', type: 'dimension', units: ['px', '%', 'vw', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'position.y', key: 'y', group: 'position', label: 'Y pozíció', type: 'dimension', units: ['px', '%', 'vh', 'rem'], responsive: true, command: 'responsive.set' },
  { id: 'position.zIndex', key: 'zIndex', group: 'position', label: 'Z-index', type: 'number', responsive: true, command: 'responsive.set' },
  { id: 'typography.fontFamily', key: 'fontFamily', group: 'typography', label: 'Betűtípus', type: 'font', responsive: true, command: 'responsive.set' },
  { id: 'typography.fontSize', key: 'fontSize', group: 'typography', label: 'Betűméret', type: 'dimension', fluidUnits: ['px', 'rem', 'em', 'vw'], units: ['px', 'rem', 'em', 'vw'], responsive: true, command: 'responsive.set' },
  { id: 'typography.fontWeight', key: 'fontWeight', group: 'typography', label: 'Vastagság', type: 'select', options: ['300', '400', '500', '600', '700', '800', '900'], responsive: true, command: 'responsive.set' },
  { id: 'typography.fontStyle', key: 'fontStyle', group: 'typography', label: 'Dőlt betű', type: 'select', options: ['normal', 'italic'], responsive: true, command: 'responsive.set' },
  { id: 'typography.lineHeight', key: 'lineHeight', group: 'typography', label: 'Sormagasság', type: 'number', responsive: true, command: 'responsive.set' },
  { id: 'typography.letterSpacing', key: 'letterSpacing', group: 'typography', label: 'Betűköz', type: 'dimension', units: ['px', 'rem', 'em'], responsive: true, command: 'responsive.set' },
  { id: 'typography.textAlign', key: 'textAlign', group: 'typography', label: 'Igazítás', type: 'select', options: ['left', 'center', 'right', 'justify'], responsive: true, command: 'responsive.set' },
  { id: 'typography.textTransform', key: 'textTransform', group: 'typography', label: 'Kis- és nagybetűk', type: 'select', options: ['none', 'uppercase', 'lowercase', 'capitalize'], responsive: true, command: 'responsive.set' },
  { id: 'typography.textDecoration', key: 'textDecoration', group: 'typography', label: 'Szöveg aláhúzása', type: 'select', options: ['none', 'underline', 'line-through', 'overline'], responsive: true, command: 'responsive.set' },
  { id: 'typography.color', key: 'color', group: 'typography', label: 'Szöveg alapszíne', type: 'color', help: 'Az egész elem szövegének színe. A Rich Texten belül külön színezett szavak megtartják saját színüket; a kijelölt szövegrész formázásának törlésével visszatérhetsz ehhez az alaphoz.', responsive: true, command: 'responsive.set' },
  { id: 'typography.textWrap', key: 'textWrap', group: 'typography', label: 'Sortörés módja', type: 'select', options: ['wrap','balance','pretty','nowrap'], optionLabels:{wrap:'Normál tördelés',balance:'Kiegyensúlyozott címsor',pretty:'Szebb bekezdéstördelés',nowrap:'Egyetlen sor'}, help:'A kiegyensúlyozott tördelés a címsor sorait hasonló hosszúságúra alakítja. A szebb tördelés a bekezdés végén kerüli a magányos szavakat. A böngésző támogatásától függ; az egyetlen sor keskeny mobilon kilóghat.', responsive:true, command:'responsive.set' },
  { id: 'typography.overflowWrap', key:'overflowWrap', group:'typography', label:'Hosszú szavak törése', type:'select', options:['normal','anywhere','break-word'], optionLabels:{normal:'Normál szóhatárok',anywhere:'Szükség esetén bárhol','break-word':'Kilógó szó törése'}, help:'Hosszú címek, felhasználónevek és URL-ek ne tolják szét a kártyát. A „Szükség esetén bárhol” lehetővé teszi a hosszú szó megtörését, ha másképp nem férne el a rendelkezésre álló szélességben.',responsive:true,command:'responsive.set' },
  { id:'typography.wordSpacing',key:'wordSpacing',group:'typography',label:'Szóközök távolsága',type:'dimension',units:['px','rem','em'],responsive:true,command:'responsive.set' },
  { id:'typography.textIndent',key:'textIndent',group:'typography',label:'Első sor behúzása',type:'dimension',units:['px','rem','em','%'],responsive:true,command:'responsive.set' },
  { id:'typography.textShadow',key:'textShadow',group:'typography',label:'Szövegárnyék',type:'select',options:['none','0 2px 8px #0006','0 4px 16px #000a','0 0 16px #7c3aed80'],optionLabels:{none:'Nincs','0 2px 8px #0006':'Finom kontraszt','0 4px 16px #000a':'Videó feletti kiemelés','0 0 16px #7c3aed80':'Lila fényudvar'},help:'A betűk mögé ad árnyékot, például fotó vagy videó feletti felirat olvashatóságához. Az árnyék nem helyettesíti a megfelelő színkontrasztot; mobilon is ellenőrizd az olvashatóságot.',responsive:true,command:'responsive.set' },
  { id: 'background.color', key: 'backgroundColor', group: 'background', label: 'Háttérszín', type: 'color', responsive: true, command: 'responsive.set' },
  { id: 'background.image', key: 'backgroundAssetId', group: 'background', label: 'Háttérkép', type: 'asset', responsive: true, command: 'responsive.set', help:'A webhely Médiatárából választott kép dekoratív háttérként jelenik meg. Asztali, tablet és mobil nézetben külön képet választhatsz, vagy örökölheted a szélesebb nézetét. A Kép eltávolítása csak az aktuális nézeten rejti el az örökölt képet; az Öröklés visszaállítása újra megjelenítheti. A mentés nem publikál.' },
  { id: 'background.size', key: 'backgroundSize', group: 'background', label: 'Háttérkép illesztése', type: 'select', options:['cover','contain','auto'], optionLabels:{cover:'Kitöltés, képkivágással',contain:'Teljes kép megjelenítése',auto:'Eredeti méret'}, responsive:true, command:'responsive.set', help:'A Kitöltés befedi az elemet, de levághat a kép széleiből. A Teljes kép minden részt megmutat; üres sávok maradhatnak. Nézetenként külön állítható.' },
  { id: 'background.position', key: 'backgroundPosition', group: 'background', label: 'Háttérkép fókusza', type: 'select', options:['center center','center top','center bottom','left center','right center'], optionLabels:{'center center':'Középen','center top':'Fent középen','center bottom':'Lent középen','left center':'Bal középen','right center':'Jobb középen'}, responsive:true, command:'responsive.set', help:'Megadja, a kép melyik részét tartsuk szem előtt, amikor a Kitöltés levágja a széleit. Például portrénál a Fent középen választás segít, hogy az arc mobilon is látható maradjon.' },
  { id: 'background.repeat', key: 'backgroundRepeat', group: 'background', label: 'Háttérkép ismétlése', type: 'select', options:['no-repeat','repeat','repeat-x','repeat-y'], optionLabels:{'no-repeat':'Ne ismétlődjön',repeat:'Minden irányban','repeat-x':'Vízszintesen','repeat-y':'Függőlegesen'}, responsive:true, command:'responsive.set', help:'Az ismétlés kis mintázatképeknél hasznos: a minta vízszintesen, függőlegesen vagy mindkét irányban folytatódhat. Fotóhoz a Ne ismétlődjön beállítás ajánlott, és a Kitöltés illesztés gyakran jobb.' },
  { id: 'border.width', key: 'borderWidth', group: 'border', label: 'Szegélyvastagság', type: 'dimension', units: ['0', 'px'], responsive: true, command: 'responsive.set' },
  { id: 'border.style', key: 'borderStyle', group: 'border', label: 'Szegélystílus', type: 'select', options: ['none', 'solid', 'dashed', 'dotted','double'], responsive: true, command: 'responsive.set' },
  { id: 'border.color', key: 'borderColor', group: 'border', label: 'Szegélyszín', type: 'color', responsive: true, command: 'responsive.set' },
  { id: 'radius.all', key: 'borderRadius', group: 'radius', label: 'Lekerekítés', type: 'dimension', units: ['0', 'px', 'rem', '%'], responsive: true, command: 'responsive.set' },
  { id: 'radius.topLeft', key: 'borderTopLeftRadius', group: 'radius', label: 'Bal felső sarok', type: 'dimension', units: ['0', 'px', 'rem', '%'], responsive: true, command: 'responsive.set' },
  { id: 'radius.topRight', key: 'borderTopRightRadius', group: 'radius', label: 'Jobb felső sarok', type: 'dimension', units: ['0', 'px', 'rem', '%'], responsive: true, command: 'responsive.set' },
  { id: 'radius.bottomRight', key: 'borderBottomRightRadius', group: 'radius', label: 'Jobb alsó sarok', type: 'dimension', units: ['0', 'px', 'rem', '%'], responsive: true, command: 'responsive.set' },
  { id: 'radius.bottomLeft', key: 'borderBottomLeftRadius', group: 'radius', label: 'Bal alsó sarok', type: 'dimension', units: ['0', 'px', 'rem', '%'], responsive: true, command: 'responsive.set' },
  { id: 'shadow.box', key: 'boxShadow', group: 'shadow', label: 'Árnyék', type: 'shadow', responsive: true, command: 'responsive.set', help:'Válassz kész árnyékot, vagy állíts be egyedi külső/belső árnyékot X/Y eltolással, elmosással, terjedéssel, HEX színnel és alfa-csatornával. Legfeljebb négy, egymás elé rendezhető árnyékréteg használható, nézetenként külön.' },
  { id: 'opacity.value', key: 'opacity', group: 'opacity', label: 'Átlátszóság', type: 'number', responsive: true, command: 'responsive.set' },
  { id: 'flex.direction', key: 'flexDirection', group: 'flex', label: 'Irány', type: 'select', options: ['row', 'column', 'row-reverse', 'column-reverse'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex']}, responsive: true, command: 'responsive.set' },
  { id: 'flex.justify', key: 'justifyContent', group: 'flex', label: 'Elosztás a főirány mentén', type: 'select', options: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly', 'stretch', 'start', 'end'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex','grid']}, responsive: true, command: 'responsive.set' },
  { id: 'flex.align', key: 'alignItems', group: 'flex', label: 'Elemek igazítása', type: 'select', options: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline','start','end'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex','grid']}, responsive: true, command: 'responsive.set' },
  { id: 'flex.wrap', key: 'flexWrap', group: 'flex', label: 'Tördelés', type: 'select', options: ['nowrap', 'wrap', 'wrap-reverse'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex']}, responsive: true, command: 'responsive.set' },
  { id: 'flex.gap', key: 'gap', group: 'flex', label: 'Elemköz', type: 'dimension', fluidUnits: ['px', 'rem', 'em', '%', 'vw'], units: ['px', 'rem', 'em', '%'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex','grid']}, responsive: true, command: 'responsive.set' },
  { id: 'flex.grow', key: 'flexGrow', group: 'flex', label: 'Növekedés', type: 'number', responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['flex']} },
  { id: 'flex.shrink', key: 'flexShrink', group: 'flex', label: 'Zsugorodás', type: 'number', responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['flex']} },
  { id: 'flex.basis', key: 'flexBasis', group: 'flex', label: 'Alapméret', type: 'dimension', fluidUnits: ['px', '%', 'rem', 'vw'], units: ['auto', 'px', '%', 'rem'], responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['flex']} },
  { id: 'flex.alignSelf', key: 'alignSelf', group: 'flex', label: 'Saját igazítás', type: 'select', options: ['auto', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline'], responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['flex','grid']} },
  { id: 'flex.order', key: 'order', group: 'flex', label: 'Vizuális sorrend', type: 'number', defaultValue: '0', responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['flex','grid']}, help:'A kisebb számú elem jelenik meg előbb a Flex/Grid elrendezésben. A 0 az alapérték; -1 előre, 1 hátra helyezi az azonos alapértékű testvérek között. Minden nézethez külön beállíthatod. A rétegfa, olvasási és billentyűzetes fókuszsorrend változatlan; valódi tartalmi átrendezéshez a Rétegek panelt használd.' },
  { id: 'grid.columns', key: 'gridTemplateColumns', group: 'grid', label: 'Oszlopok', type: 'select', options: valuesOf(gridColumnChoices), appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['grid']}, responsive: true, command: 'responsive.set' },
  { id: 'grid.rows', key: 'gridTemplateRows', group: 'grid', label: 'Sorok', type: 'select', options: valuesOf(gridRowChoices), appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['grid']}, responsive: true, command: 'responsive.set' },
  { id: 'grid.column', key: 'gridColumn', group: 'grid', label: 'Oszlophely / szélesség', type: 'select', options: valuesOf(gridColumnPlacementChoices), help:'Válassz rácsoszlopot, teljes sort, vagy egymás melletti oszlopok számát (átívelő szélességet). Nézetenként külön állítható.', responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['grid']} },
  { id: 'grid.row', key: 'gridRow', group: 'grid', label: 'Sorhely / magasság', type: 'select', options: valuesOf(gridRowPlacementChoices), help:'Válassz kezdő sort, teljes oszlopot, vagy egymás alatti sorok számát (átívelő magasságot). Nézetenként külön állítható; az átfedések ellenőrzéséhez nézd meg a vásznat.', responsive: true, command: 'responsive.set', appliesTo: nonRootNodeTypes, layoutContext:{kind:'item',parentModes:['grid']} },
  { id: 'grid.rowGap', key: 'rowGap', group: 'grid', label: 'Sorköz', type: 'dimension', fluidUnits: ['px', 'rem', 'em', '%', 'vw'], units: ['px', 'rem', 'em', '%'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex','grid']}, responsive: true, command: 'responsive.set' },
  { id: 'grid.columnGap', key: 'columnGap', group: 'grid', label: 'Oszlopköz', type: 'dimension', fluidUnits: ['px', 'rem', 'em', '%', 'vw'], units: ['px', 'rem', 'em', '%'], appliesTo: LAYOUT_TYPES, layoutContext:{kind:'container',modes:['flex','grid']}, responsive: true, command: 'responsive.set' },
  {id:'size.aspectRatio',key:'aspectRatio',group:'size',label:'Oldalarány',type:'select',options:['auto','1 / 1','16 / 9','4 / 3','3 / 4','21 / 9','9 / 16','3 / 2','2 / 3','4 / 5'],responsive:true,command:'responsive.set',help:'A szélesség és magasság arányát szabályozza. Rögzített szélesség és magasság mellett azok az értékek az irányadók. Telefonon külön felülírható.'},
  {id:'transform.rotate',key:'rotate',group:'transform',label:'Forgatás',type:'dimension',units:['deg'],responsive:true,command:'responsive.set',help:'Az elemet a középpontja körül forgatja, fokban megadva (-360–360). A normál elrendezésben elfoglalt helyét nem változtatja meg; figyeld az átfedéseket és a vászon szélét.'},
  {id:'transform.scale',key:'scale',group:'transform',label:'Vizuális nagyítás',type:'number',responsive:true,command:'responsive.set',help:'1 az eredeti méret, 1.1 tíz százalékkal nagyobb, 0.9 kisebb. Csak a vizuális méret változik, a szomszédos elemek helye megmarad. .1–4 tartományban állítható.'},
  {id:'filter.effect',key:'filter',group:'filter',label:'Képhatás',type:'select',options:['none','grayscale(1)','sepia(.7)','blur(2px)','contrast(1.2)','brightness(1.15)','brightness(.75)','saturate(.6)','saturate(1.5)','hue-rotate(25deg)','hue-rotate(180deg)','contrast(1.2) saturate(1.3)'],optionLabels:{none:'Nincs','grayscale(1)':'Fekete-fehér','sepia(.7)':'Meleg tónus','blur(2px)':'Finom elmosás','contrast(1.2)':'Erősebb kontraszt','brightness(1.15)':'Világosítás','brightness(.75)':'Sötétítés','saturate(.6)':'Visszafogott színek','saturate(1.5)':'Élénk színek','hue-rotate(25deg)':'Enyhe színeltolás','hue-rotate(180deg)':'Ellenkező színtónus','contrast(1.2) saturate(1.3)':'Kontrasztos, élénk'},responsive:true,command:'responsive.set',help:'Vizuális hatás az egész elemre és gyermekeire. Szövegen az elmosás ronthatja az olvashatóságot. Nem módosítja az eredeti médiafájlt.'},
  {id:'animation.transition',key:'transition',group:'animation',label:'Állapotváltás',type:'select',options:MOTION_STYLE_OPTIONS.transition,optionLabels:MOTION_STYLE_LABELS.transition,responsive:true,command:'responsive.set',help:'A szín, méret és más vizuális állapotváltás átmenete. A célzott beállítás csak a megnevezett vizuális tulajdonságokat változtatja. Csökkentett mozgást kérő eszközön a rendszer kikapcsolja az átmenetet.'},
  {id:'motion.entry',key:'animationName',group:'animation',label:'Mozgás típusa',type:'select',options:MOTION_STYLE_OPTIONS.animationName,defaultValue:'none',optionLabels:MOTION_STYLE_LABELS.animationName,responsive:true,command:'responsive.set',help:'Alapból nincs mozgás. Válassz rövid belépő vagy egyszeri figyelemfelkeltő presetet; nincs végtelen animáció. A láthatóvá váláskor indított mozgás az elem saját görgetési konténerét követi. Csökkentett mozgásnál kikapcsol.'},
  {id:'motion.duration',key:'animationDuration',group:'animation',label:'Mozgás időtartama',type:'select',options:MOTION_STYLE_OPTIONS.animationDuration,defaultValue:'280ms',optionLabels:MOTION_STYLE_LABELS.animationDuration,responsive:true,command:'responsive.set',help:'Az egyszeri animáció hossza, 120–800 ms között. Alapértéke 280 ms. A rövid, véges mozgás célja, hogy ne zavarja a szöveg olvasását és a navigációt.'},
  {id:'motion.delay',key:'animationDelay',group:'animation',label:'Mozgás késleltetése',type:'select',options:MOTION_STYLE_OPTIONS.animationDelay,defaultValue:'0ms',optionLabels:MOTION_STYLE_LABELS.animationDelay,responsive:true,command:'responsive.set',help:'A betöltéskor futó mozgás legfeljebb 1000 ms késleltetést kaphat. A láthatóvá váláskor indított mozgás a görgetéshez kötött, ezért modern böngészőben nem használja ezt a késleltetést.'},
  {id:'motion.easing',key:'animationTimingFunction',group:'animation',label:'Mozgás ritmusa',type:'select',options:MOTION_STYLE_OPTIONS.animationTimingFunction,defaultValue:'ease-out',optionLabels:MOTION_STYLE_LABELS.animationTimingFunction,responsive:true,command:'responsive.set',help:'A hat ellenőrzött ritmus szabja meg, hogyan gyorsul vagy lassul a rövid mozgás. Az alapérték természetes lassulás; egyedi CSS, kód és végtelen ismétlés nem engedélyezett.'},
  {id:'motion.trigger',key:'motionTrigger',group:'animation',label:'Mozgás indítása',type:'select',options:MOTION_TRIGGER_OPTIONS,defaultValue:'on-load',optionLabels:{'on-load':'Betöltéskor','in-view':'Láthatóvá váláskor'},responsive:true,command:'responsive.set',help:'A mozgás az oldal betöltésekor, vagy a saját görgetési nézetbe lépéskor indul. Régebbi böngészőben biztonságos betöltéskori mozgásra vált.'},
  {id:'background.gradient',key:'backgroundImage',group:'background',label:'Háttérátmenet',type:'select',customGradient:true,options:['none','linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)','linear-gradient(135deg, #111827 0%, #475569 100%)','linear-gradient(135deg, #fb7185 0%, #fbbf24 100%)','linear-gradient(180deg, #ffffff 0%, #e0e7ff 100%)'],optionLabels:{none:'Nincs','linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)':'Alkotói lila–menta','linear-gradient(135deg, #111827 0%, #475569 100%)':'Éjféli grafit','linear-gradient(135deg, #fb7185 0%, #fbbf24 100%)':'Naplemente','linear-gradient(180deg, #ffffff 0%, #e0e7ff 100%)':'Világos levendula'},responsive:true,command:'responsive.set',help:'A háttérszín fölé, a kiválasztott háttérkép alá kerülő színátmenet. A Nincs csak az átmenetet kapcsolja ki, a Médiatár-kép külön mezőben törölhető.'},
  // Native CSS effects inspired by Tailwind's MIT-licensed utility groups.
  // The Page Model stores finite choices, not generated utilities or arbitrary CSS.
  {id:'transform.origin',key:'transformOrigin',group:'transform',label:'Forgatás és nagyítás középpontja',type:'select',options:['50% 50%','0% 50%','100% 50%','50% 0%','50% 100%','0% 0%','100% 0%','0% 100%','100% 100%'],optionLabels:{'50% 50%':'Közép','0% 50%':'Bal szél','100% 50%':'Jobb szél','50% 0%':'Felső szél','50% 100%':'Alsó szél','0% 0%':'Bal felső','100% 0%':'Jobb felső','0% 100%':'Bal alsó','100% 100%':'Jobb alsó'},defaultValue:'50% 50%',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'A forgatás és a vizuális nagyítás e pont körül történik. A normál elrendezés mérete nem változik. Például a bal felső sarokhoz rögzítheted a nagyított elemet; ellenőrizd az átfedést mindhárom nézetben.'},
  {id:'transform.translate',key:'translate',group:'transform',label:'Vizuális eltolás',type:'select',options:['none','0px -8px','0px -16px','0px 8px','0px 16px','-8px 0px','-16px 0px','8px 0px','16px 0px'],optionLabels:{none:'Nincs','0px -8px':'Fel · 8 px','0px -16px':'Fel · 16 px','0px 8px':'Le · 8 px','0px 16px':'Le · 16 px','-8px 0px':'Balra · 8 px','-16px 0px':'Balra · 16 px','8px 0px':'Jobbra · 8 px','16px 0px':'Jobbra · 16 px'},defaultValue:'none',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'Kis vizuális eltolás az elrendezés átrendezése nélkül, például kiemelt kártyához. A szomszédos elemek helye nem változik; ellenőrizd az átfedést mindhárom nézetben.'},
  {id:'filter.backdrop',key:'backdropFilter',group:'filter',label:'Üveghatás / mögöttes szűrő',type:'select',options:['none','blur(4px)','blur(8px)','blur(12px)','blur(20px)','blur(12px) saturate(1.4)','brightness(.8)'],optionLabels:{none:'Nincs','blur(4px)':'Enyhe homály · 4 px','blur(8px)':'Finom üveg · 8 px','blur(12px)':'Matt üveg · 12 px','blur(20px)':'Erős üveg · 20 px','blur(12px) saturate(1.4)':'Színes matt üveg','brightness(.8)':'Mögöttes sötétítés'},defaultValue:'none',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'Az elem mögötti képet és tartalmat szűri, nem az előtér szövegét. Adj áttetsző háttérszínt, hogy a hatás látható legyen; régebbi böngészőben használható marad a beállított háttérszín. Ellenőrizd a kontrasztot.'},
  {id:'filter.mixBlend',key:'mixBlendMode',group:'filter',label:'Elem színkeverése',type:'select',options:['normal','multiply','screen','overlay','soft-light','darken','lighten','luminosity'],optionLabels:{normal:'Normál',multiply:'Szorzás',screen:'Világosító keverés',overlay:'Átfedés','soft-light':'Lágy fény',darken:'Sötétebb',lighten:'Világosabb',luminosity:'Fényesség'},defaultValue:'normal',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'A teljes elem színeit keveri az alatta látható tartalommal. Dekoratív elemeknél hasznos; olvasható szövegnél ellenőrizd a kontrasztot.'},
  {id:'background.blend',key:'backgroundBlendMode',group:'background',label:'Háttérrétegek színkeverése',type:'select',options:['normal','multiply','screen','overlay','soft-light','darken','lighten','luminosity'],optionLabels:{normal:'Normál',multiply:'Szorzás',screen:'Világosító keverés',overlay:'Átfedés','soft-light':'Lágy fény',darken:'Sötétebb',lighten:'Világosabb',luminosity:'Fényesség'},defaultValue:'normal',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'A háttérképet és színátmenetet a háttérszínnel keveri; az előtér szövegét önmagában nem változtatja.'},
  {id:'filter.isolation',key:'isolation',group:'filter',label:'Színkeverési csoport elkülönítése',type:'select',options:['auto','isolate'],optionLabels:{auto:'Normál keverés',isolate:'Elkülönített csoport'},defaultValue:'auto',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'Elkülönített keverési csoportnál a gyermekelemek színkeverése nem terjed ki a csoport mögötti külső tartalomra. Az elem új rétegzési környezetet hoz létre.'},
  {id:'typography.decorationThickness',key:'textDecorationThickness',group:'typography',label:'Szövegdíszítés vastagsága',type:'select',options:['auto','from-font','1px','2px','3px','4px','6px'],optionLabels:{auto:'Automatikus','from-font':'Betűtípus szerint'},defaultValue:'auto',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'A meglévő aláhúzás vagy áthúzás vonalvastagsága. A vonalat a Szöveg aláhúzása mezővel kapcsolhatod be.'},
  {id:'typography.underlineOffset',key:'textUnderlineOffset',group:'typography',label:'Aláhúzás távolsága',type:'select',options:['auto','1px','2px','4px','6px','8px'],optionLabels:{auto:'Automatikus'},defaultValue:'auto',appliesTo:nonRootNodeTypes,responsive:true,command:'responsive.set',help:'Az aláhúzás és a szöveg közti távolság; például elegáns hivatkozás vagy kiemelt cím. Csak bekapcsolt aláhúzásnál látható.'},
  // Native, bounded controls; no arbitrary CSS and no layout change unless authored.
  designControl('layout.overflowX','overflowX','layout','Vízszintes túlcsordulás',['visible','hidden','clip','auto','scroll'],'Külön vízszintes görgetés vagy levágás. A CSS az egyik tengely görgetésekor a másik tengely látható értékét is automatikusan módosíthatja. Az oldalszintű görgetés változatlan.'),
  designControl('layout.overflowY','overflowY','layout','Függőleges túlcsordulás',['visible','hidden','clip','auto','scroll'],'Külön függőleges görgetés vagy levágás. Belső görgetéshez véges magasság szükséges; ellenőrizd a fókuszt és az olvashatóságot mobilon.'),
  designControl('layout.scrollSnapType','scrollSnapType','layout','Görgetési illesztés',['none','x proximity','y proximity','both proximity','x mandatory','y mandatory','both mandatory'],'A konténer görgetésének megállási pontjait szabályozza. Használj auto/scroll túlcsordulást és állítsd be a gyermekek illesztési pontját. A kötelező illesztés hosszú tartalomnál akadályozhatja az olvasást.',{appliesTo:LAYOUT_TYPES}),
  designControl('layout.scrollPadding','scrollPadding','layout','Görgetési belső eltartás',scrollOffsetChoices,'Belső görgetéskor ennyivel beljebb igazítja az illesztési pontot. Nem módosítja a tényleges belső térközt.',{appliesTo:LAYOUT_TYPES}),
  designControl('layout.scrollSnapAlign','scrollSnapAlign','layout','Illesztési pont a görgetéshez',['none','start','center','end'],'A gyermek igazítási helye, ha a valamelyik szülő görgetési illesztést használ. Önmagában nem indít görgetést.'),
  designControl('layout.scrollSnapStop','scrollSnapStop','layout','Illesztési pont átugrása',['normal','always'],'Normál esetben átugorható, a Mindig értéknél minden illesztési pontnál megáll a gyors görgetés. Kizárólag célzottan használd.'),
  designControl('layout.scrollMargin','scrollMargin','layout','Görgetési külső eltartás',scrollOffsetChoices,'Görgetéskor az elem körüli extra eltartás; nem azonos a normál margóval. Hasznos például, hogy egy ugróhivatkozás célja ne kerüljön a fix fejléc mögé.'),
  ...[['InlineStart','Sor kezdete'],['InlineEnd','Sor vége'],['BlockStart','Blokk kezdete'],['BlockEnd','Blokk vége']].flatMap(([side,label])=>[
    designControl('layout.scrollPadding'+side,'scrollPadding'+side,'layout',label+' – görgetési belső eltartás',scrollOffsetChoices,'Csak az adott logikai oldalon módosítja a görgetéshez használt illesztési területet; például ragadós fejlécnél a blokk elejét. A normál belső térköz nem változik.',{appliesTo:LAYOUT_TYPES}),
    designControl('layout.scrollMargin'+side,'scrollMargin'+side,'layout',label+' – görgetési külső eltartás',scrollOffsetChoices,'Csak az adott logikai oldalon ad helyet a görgetési vagy ugróhivatkozás-cél körül. Az elem tényleges mérete és normál margója változatlan marad.')
  ]),
  designControl('grid.autoFlow','gridAutoFlow','grid','Automatikus rácssorrend',['row','column','row dense','column dense'],'Sor vagy oszlop szerint tölti ki a rácsot. A sűrű (dense) elhelyezés vizuálisan átrendezheti az elemeket, de a billentyűzetes és felolvasási sorrend változatlan.',{appliesTo:LAYOUT_TYPES,layoutContext:{kind:'container',modes:['grid']}}),
  designControl('spacing.marginInline','marginInline','spacing','Külső térköz a sor irányában',['auto',...spacingChoices],'Mindkét oldali logikai külső térköz. Az aktív írásirányhoz igazodik és az általános külső térköz után érvényesül.'),
  designControl('spacing.marginBlock','marginBlock','spacing','Külső térköz a blokk irányában',['auto',...spacingChoices],'A blokk kezdő és záró oldalának logikai térköze. Az általános külső térköz után érvényesül. Magyar szövegirányban a felső és alsó margót adja meg.'),
  designControl('spacing.paddingInline','paddingInline','spacing','Belső térköz a sor irányában',spacingChoices,'Logikai belső térköz mindkét oldalon; az általános belső térköz után érvényesül. Magyar szövegirányban a bal és jobb belső eltartást állítja.'),
  designControl('spacing.paddingBlock','paddingBlock','spacing','Belső térköz a blokk irányában',spacingChoices,'Logikai belső térköz a blokk elején és végén; az általános belső térköz után érvényesül. Magyar szövegirányban a függőleges belső térközt adja meg.'),
  designControl('typography.wordBreak','wordBreak','typography','Szótörési szabály',['normal','break-all','keep-all'],'A hosszú szavak és kelet-ázsiai szövegek tördelését vezérli. A minden karakter közötti törés ronthatja az olvashatóságot.'),
  designControl('typography.hyphens','hyphens','typography','Elválasztás',['none','manual','auto'],'Automatikus elválasztásnál a böngésző nyelvi szótárát használja; a szótár és a tartalom helyes nyelvi jelölése szükséges hozzá.'),
  ...[['Top','Felső'],['Right','Jobb'],['Bottom','Alsó'],['Left','Bal']].map(([side,label])=>designControl('border.'+side.toLowerCase()+'Width','border'+side+'Width','border',label+' szegélyvastagság',borderWidthChoices,'Csak ezt az oldalt érinti; az általános szegélyvastagság után érvényesül. A szegély stílusát is állítsd be.')),
  // Native layout and decorative longhands; both renderers share these keys.
  designControl('flex.alignContent','alignContent','flex','Többsoros igazítás',['normal','stretch','start','center','end','space-between','space-around','space-evenly'],'Több flex-sor vagy rácssor elosztása a rendelkezésre álló blokkirányú helyen. Akkor látható a hatása, ha a sorok között marad szabad hely.',{appliesTo:LAYOUT_TYPES,layoutContext:{kind:'container',modes:['flex','grid']}}),
  designControl('grid.justifyItems','justifyItems','grid','Rácselemek vízszintes igazítása',['normal','stretch','start','center','end'],'Minden közvetlen rácselem helye a saját cellájának sorirányában. A Stretch kitölti a cella szabad szélességét, ha nincs rögzített elemméret.',{appliesTo:LAYOUT_TYPES,layoutContext:{kind:'container',modes:['grid']}}),
  designControl('grid.justifySelf','justifySelf','grid','Egyetlen rácselem vízszintes igazítása',['auto','normal','stretch','start','center','end','self-start','self-end','left','right'],'Felülírja a közvetlen rácsszülő cellaigazítását; a DOM-sorrend változatlan. Például egyetlen kártyát a saját cellája jobb széléhez igazíthatsz.',{layoutContext:{kind:'item',parentModes:['grid']}}),
  designControl('grid.autoRows','gridAutoRows','grid','Implicit sor magassága',['auto','min-content','max-content','minmax(0, 1fr)','minmax(80px, auto)','minmax(160px, auto)','80px','120px','160px','240px'],'A megadott sorokon túl létrejövő sorok mérete. A fix méret levághat hosszú tartalmat; ellenőrizd a tördelést.',{appliesTo:LAYOUT_TYPES,layoutContext:{kind:'container',modes:['grid']}}),
  designControl('grid.autoColumns','gridAutoColumns','grid','Implicit oszlop szélessége',['auto','min-content','max-content','minmax(0, 1fr)','minmax(160px, auto)','minmax(240px, auto)','160px','240px','320px'],'Automatikusan létrejövő oszlopok mérete. Görgetős kártyasor esetén együtt használható a vízszintes túlcsordulással.',{appliesTo:LAYOUT_TYPES,layoutContext:{kind:'container',modes:['grid']}}),
  designControl('typography.fontVariantNumeric','fontVariantNumeric','typography','Számjegyek típusa',['normal','lining-nums','oldstyle-nums','tabular-nums','proportional-nums','lining-nums tabular-nums','oldstyle-nums proportional-nums'],'Táblázat, számláló és menetrend esetén az azonos szélességű számjegyek segítik az igazítást. Csak az ezt támogató betűtípusokon látható.'),
  designControl('typography.fontKerning','fontKerning','typography','Betűpárok optikai igazítása',['auto','normal','none'],'A betűpárok természetes távolságának betűtípusfüggő korrekciója. Normál érték például az AV betűpár optikai távolságát javíthatja; nem minden betűtípus támogatja.'),
  designControl('typography.decorationStyle','textDecorationStyle','typography','Szövegdíszítés vonalstílusa',['solid','double','dotted','dashed','wavy'],'Az aláhúzás/áthúzás meglévő vonalát díszíti, nem kapcsolja be önmagában. Hivatkozásoknál őrizd meg a jól felismerhető vizuális jelölést.'),
  {...designControl('typography.decorationColor','textDecorationColor','typography','Szövegdíszítés színe',undefined,'A szövegdíszítés színe külön állítható. HEX vagy transparent; a visszaállítás örökli az eredeti színt.'),type:'color'},
  designControl('background.origin','backgroundOrigin','background','Háttér pozicionálási területe',['padding-box','border-box','content-box'],'Megadja, melyik dobozhoz igazodjon a háttérkép vagy színátmenet. Például tartalomdobozhoz igazítva a belső térköz kezdőpontja után helyezkedik el a kép.'),
  designControl('background.clip','backgroundClip','background','Háttér rajzolási területe',['border-box','padding-box','content-box'],'A háttér rajzolása lehatárolható a szegélyre, belső térközre vagy tartalomdobozra. Nem rejti el a tartalmat.'),
  ...[['Top','Felső'],['Right','Jobb'],['Bottom','Alsó'],['Left','Bal']].flatMap(([side,label])=>[
    designControl('border.'+side.toLowerCase()+'Style','border'+side+'Style','border',label+' szegélystílus',['none','solid','dashed','dotted','double'],'Csak az adott oldal stílusa; az általános szegélystílus után érvényesül. Látható szegélyhez állíts be megfelelő vastagságot és színt is.'),
    {...designControl('border.'+side.toLowerCase()+'Color','border'+side+'Color','border',label+' szegélyszín',undefined,'Csak az adott oldal HEX színe vagy transparent; az öröklés visszaállításával az általános szegélyszín érvényesül.'),type:'color'}
  ]),
  // Logical edge longhands override the logical-axis shorthand; direction remains native.
  ...[['InlineStart','Sor kezdő'],['InlineEnd','Sor záró'],['BlockStart','Blokk kezdő'],['BlockEnd','Blokk záró']].flatMap(([side,label])=>[
    designControl('spacing.margin'+side,'margin'+side,'spacing',label+' külső térköze',['auto',...spacingChoices],'Az adott logikai oldalt állítja, a teljes és tengelyenkénti margó után. Jobbról balra írásnál a sor kezdő oldala a jobb oldal.'),
    designControl('spacing.padding'+side,'padding'+side,'spacing',label+' belső térköze',spacingChoices,'Csak az adott logikai oldal belső eltartását állítja, a teljes és tengelyenkénti térköz után. Ellenőrizd az írásirányt és a mobilnézetet.')
  ]),
  designControl('typography.direction','direction','typography','Írásirány',['ltr','rtl'],'A szöveg és a logikai sorirány balról jobbra vagy jobbról balra halad. A modellben tárolt sorrendet nem változtatja meg; a Tab-sorrendet ellenőrizd.'),
  designControl('typography.fontOpticalSizing','fontOpticalSizing','typography','Optikai betűméretezés',['auto','none'],'Támogatott változó betűtípusnál a körvonalakat a tényleges betűmérethez igazítja. Más betűtípusoknál változatlan megjelenés várható.'),
  designControl('typography.fontVariantCaps','fontVariantCaps','typography','Kiskapitális betűk',['normal','small-caps','all-small-caps','petite-caps','all-petite-caps','unicase','titling-caps'],'A betűtípus nagybetűs és kiskapitális változatait használja a tartalom átírása nélkül. A választott betűkészlet támogatása szükséges.'),
  designControl('typography.fontVariantLigatures','fontVariantLigatures','typography','Betűkapcsolatok',['normal','none','common-ligatures','no-common-ligatures','discretionary-ligatures','no-discretionary-ligatures','historical-ligatures','contextual','no-contextual'],'A font által kínált betűkapcsolatok használatát szabályozza. Például az fi vagy fl betűpár összekapcsolódhat; az eredeti szöveg változatlan.'),
  designControl('typography.textAlignLast','textAlignLast','typography','Utolsó sor igazítása',['auto','start','end','left','right','center','justify'],'A bekezdés utolsó sorát külön igazítja, főleg sorkizárt szövegnél. A teljes bekezdés alapigazítása ettől függetlenül megmarad.'),
  designControl('typography.whiteSpace','whiteSpace','typography','Szóközök és sortörések',['normal','nowrap','pre-wrap','pre-line','break-spaces'],'Megadja, megmaradjanak-e a beírt sortörések és szóközök, illetve törhet-e a sor a rendelkezésre álló szélességnél. Szerkesztéskor a teljes szöveg látható.',{appliesTo:plainTextNodeTypes}),
  designControl('typography.textOverflow','textOverflow','typography','Hosszú sor levágása',['clip','ellipsis'],'Egyetlen hosszú sor levágása; a három pont a látható szöveg végét jelöli. A tárolt teljes tartalom és a kijelölt szöveg szerkesztése változatlan.',{appliesTo:plainTextNodeTypes}),
  designControl('typography.lineClamp','lineClamp','typography','Látható sorok száma',['none','1','2','3','4','5','6','8','10'],'Legfeljebb ennyi sor jelenjen meg a címsorban vagy szövegben. A hosszabb tartalom nem törlődik; a közvetlen szerkesztés és az öröklés visszaállítása megőrzi.',{appliesTo:plainTextNodeTypes}),
  designControl('typography.strokeWidth','webkitTextStrokeWidth','typography','Betűk körvonalának vastagsága',['0','1px','2px','3px','4px'],'Kiemelt címek betűinek körvonalát vastagítja. Válassz kontrasztos körvonalszínt, és mobilon is ellenőrizd az olvashatóságot; az eredeti szöveg változatlan.',{appliesTo:plainTextNodeTypes}),
  {...designControl('typography.strokeColor','webkitTextStrokeColor','typography','Betűk körvonalának színe',undefined,'A körvonal külön HEX színe. A szín önmagában nem kapcsolja be a körvonalat; állíts be körvonalvastagságot is. A szöveg alapszíne változatlan.',{appliesTo:plainTextNodeTypes}),type:'color'},
  designControl('typography.paintOrder','paintOrder','typography','Betűkitöltés és körvonal sorrendje',['normal','stroke fill'],'A „stroke fill” a körvonalra festi a betű kitöltését, így a vastag körvonal kevésbé takarja a betű belsejét. Kizárólag címsorra és egyszerű szövegre alkalmazható.',{appliesTo:plainTextNodeTypes}),
  designControl('typography.textOrientation','textOrientation','typography','Függőleges szöveg betűiránya',['mixed','upright','sideways'],'Függőleges írásmódban a betűk vegyes, álló vagy oldalra fordított helyzetben jelennek meg. A szöveg tartalma és olvasási sorrendje nem változik.',{appliesTo:plainTextNodeTypes}),
  { id: 'advanced.nodeName', key: 'name', group: 'advanced', label: 'Elem neve', type: 'text', command: 'element.update', responsive: false }
];

// Named, validated starting points are owned by the same registry as each
// property. The Inspector may show them inline, while a future token/preset
// module can consume this exact source without duplicating CSS semantics.
const presets = Object.freeze({
  'size.width': [['Auto','auto'],['Keskeny 320','320px'],['Tartalom 480','480px'],['Fél szélesség','50%'],['Kétharmad','66.6667%'],['Háromnegyed','75%'],['Teljes szélesség','100%'],['Tablet 768','768px'],['Laptop 1024','1024px'],['Asztali 1200','1200px']],
  'size.height': [['Auto','auto'],['Kompakt 120','120px'],['Közepes 240','240px'],['Szakasz 400','400px'],['Fél képernyő','50vh'],['Teljes képernyő','100vh']],
  'size.minWidth': [['320px','320px'],['480px','480px'],['640px','640px'],['768px','768px']],
  'size.maxWidth': [['640px','640px'],['768px','768px'],['1024px','1024px'],['1200px','1200px'],['1440px','1440px'],['Teljes','100%']],
  'size.minHeight': [['120px','120px'],['240px','240px'],['400px','400px'],['50vh','50vh']],
  'size.maxHeight': [['400px','400px'],['600px','600px'],['800px','800px'],['Teljes képernyő','100vh']],
  'position.position': [['Normál folyás','static'],['Mozgatható','relative'],['Réteg','absolute'],['Ragadós','sticky']],
  'position.x': [['0','0'],['Kis eltolás · 8','8px'],['Eltolás · 16','16px'],['Eltolás · 32','32px'],['Fél szélesség','50%']],
  'position.y': [['0','0'],['Kis eltolás · 8','8px'],['Eltolás · 16','16px'],['Eltolás · 32','32px'],['Fél magasság','50%']],
  'position.zIndex': [['Alap · 0','0'],['Réteg · 1','1'],['Fent · 10','10'],['Overlay · 100','100']],
  'spacing.margin': [['Nincs','0'],['XS · 4','4px'],['S · 8','8px'],['M · 16','16px'],['L · 24','24px'],['XL · 32','32px'],['Középre','0 auto']],
  'spacing.padding': [['Nincs','0'],['XS · 4','4px'],['S · 8','8px'],['M · 16','16px'],['L · 24','24px'],['XL · 32','32px'],['Szakasz · 48','48px'],['Kártya · 16/24','16px 24px']],
  'layout.display': [['Blokk','block'],['Egymás mellé','flex'],['Rács','grid']],
  'layout.overflow': [['Látható','visible'],['Levágás','hidden'],['Görgethető','auto']],
  'typography.fontSize': [['Apró · 12','12px'],['Kicsi · 14','14px'],['Törzs · 16','16px'],['Kiemelt · 20','20px'],['Alcím · 24','24px'],['Címsor · 32','32px'],['Nagy · 48','48px'],['Hero · 64','64px'],['Folyékony törzs','clamp(1rem, calc(0.9rem + 0.4vw), 1.25rem)'],['Folyékony Hero','clamp(2rem, calc(1rem + 3vw), 4rem)']],
  'typography.fontFamily': FONT_OPTIONS,
  'typography.fontWeight': [['Vékony · 300','300'],['Normál · 400','400'],['Közepes · 500','500'],['Félkövér · 600','600'],['Erős · 700','700'],['Extra · 800','800'],['Fekete · 900','900']],
  'typography.lineHeight': [['Szoros · 1.1','1.1'],['Cím · 1.25','1.25'],['Kompakt · 1.4','1.4'],['Kényelmes · 1.5','1.5'],['Laza · 1.75','1.75'],['Dupla · 2','2']],
  'typography.letterSpacing': [['Szoros · -0.5','-0.5px'],['Normál · 0','0'],['Nyitott · 0.5','0.5px'],['Tág · 1','1px']],
  'typography.textAlign': [['Balra','left'],['Középre','center'],['Jobbra','right'],['Sorkizárt','justify']],
  'background.color': [['Fehér','#ffffff'],['Világos','#f1f5f9'],['Palaszürke','#64748b'],['Sötét','#0f172a'],['Kék','#2563eb'],['Lila','#7c3aed'],['Áttetsző','transparent']],
  'border.width': [['Nincs','0'],['Vékony · 1','1px'],['Normál · 2','2px'],['Erős · 4','4px']],
  'border.style': [['Nincs','none'],['Folytonos','solid'],['Szaggatott','dashed'],['Pontozott','dotted']],
  'border.color': [['Sötét','#0f172a'],['Szürke','#94a3b8'],['Világos','#e2e8f0'],['Kék','#2563eb']],
  'radius.all': [['Éles · 0','0'],['Finom · 4','4px'],['Kártya · 8','8px'],['Lágy · 16','16px'],['Kerek · 24','24px'],['Pill · 999','999px']],
  'radius.topLeft': [['0','0'],['4px','4px'],['8px','8px'],['16px','16px'],['24px','24px']],
  'radius.topRight': [['0','0'],['4px','4px'],['8px','8px'],['16px','16px'],['24px','24px']],
  'radius.bottomRight': [['0','0'],['4px','4px'],['8px','8px'],['16px','16px'],['24px','24px']],
  'radius.bottomLeft': [['0','0'],['4px','4px'],['8px','8px'],['16px','16px'],['24px','24px']],
  'shadow.box': [['Nincs','none'],['Finom','0 2px 8px #0003'],['Kártya','0 8px 24px #0005'],['Emelt','0 16px 48px #0007']],
  'opacity.value': [['Teljes · 100%','1'],['Halvány · 75%','0.75'],['Fél · 50%','0.5'],['Visszafogott · 25%','0.25']],
  'flex.direction': [['Sor','row'],['Oszlop','column']],
  'flex.justify': [['Kezdő','flex-start'],['Közép','center'],['Vég','flex-end'],['Közte elosztva','space-between'],['Egyenletes','space-evenly']],
  'flex.align': [['Nyújtás','stretch'],['Közép','center'],['Fent','flex-start'],['Lent','flex-end']],
  'flex.wrap': [['Egy sor','nowrap'],['Tördelés','wrap']],
  'flex.grow': [['Ne nőjön','0'],['Töltse ki a helyet','1'],['Kétszeres','2']],
  'flex.shrink': [['Ne zsugorodjon','0'],['Rugalmas','1'],['Erősebben zsugorodjon','2']],
  'flex.gap': [['Nincs','0'],['Szoros · 8','8px'],['Normál · 16','16px'],['Laza · 24','24px'],['Tág · 32','32px']],
  'flex.basis': [['Automatikus','auto'],['25%','25%'],['50%','50%'],['75%','75%'],['Teljes','100%']],
  'flex.alignSelf': [['Szülőtől','auto'],['Nyújtás','stretch'],['Közép','center'],['Fent','flex-start'],['Lent','flex-end']],
  'flex.order': [['Előre','-1'],['Alap','0'],['Hátra','1']],
  'grid.columns': gridColumnChoices,
  'grid.rows': gridRowChoices,
  'grid.column': gridColumnPlacementChoices,
  'grid.row': gridRowPlacementChoices,
  'grid.rowGap': [['Nincs','0'],['Szoros · 8','8px'],['Normál · 16','16px'],['Laza · 24','24px'],['Tág · 32','32px']],
  'grid.columnGap': [['Nincs','0'],['Szoros · 8','8px'],['Normál · 16','16px'],['Laza · 24','24px'],['Tág · 32','32px']]
});

const frozenMetadataKeys = ['appliesTo','layoutContext','optionLabels','options','presets','units','fluidUnits','intrinsicKeywords'];
const propertyMap = new Map(properties.map((property) => [property.id, freezeProperty({ ...property,
  presets: presets[property.id] ? Object.freeze(presets[property.id].map(([label,value])=>Object.freeze({label,value}))) : undefined
})]));
const fluidPropertiesByKey=new Map([...propertyMap.values()].filter(property=>property.fluidUnits?.length).map(property=>[property.key,property]));
export const getFluidDimensionProperty=key=>fluidPropertiesByKey.get(key)??null;
const groupMap = new Map(groups.map((group) => [group.id, Object.freeze({ ...group })]));

const propertyControlTypes = new Set(['asset','box','color','dimension','font','number','select','shadow','text','url']);
const propertyCommands = new Set(['content.properties.set','element.content.set','element.update','responsive.set']);
const registeredNodeTypes = new Set(Object.values(NODE_TYPES));
function freezeMetadata(value, path, ancestors = new WeakSet()) {
  if (value === null || ['string','number','boolean'].includes(typeof value)) return value;
  if (typeof value !== 'object') throw new TypeError(`${path} csak adatot tartalmazhat.`);
  if (ancestors.has(value)) throw new TypeError(`${path} nem tartalmazhat körkörös hivatkozást.`);
  ancestors.add(value);
  let result;
  if (Array.isArray(value)) {
    result = Object.freeze(value.map((entry,index)=>freezeMetadata(entry,`${path}[${index}]`,ancestors)));
  } else {
    const prototype=Object.getPrototypeOf(value);
    if (prototype!==Object.prototype && prototype!==null) throw new TypeError(`${path} csak egyszerű objektumot tartalmazhat.`);
    result=Object.freeze(Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,freezeMetadata(entry,`${path}.${key}`,ancestors)])));
  }
  ancestors.delete(value);
  return result;
}

function freezeProperty(property, extra = {}) {
  const result={...property,...extra};
  for(const key of frozenMetadataKeys){
    if(Object.hasOwn(result,key)&&result[key]!==undefined)result[key]=freezeMetadata(result[key],`property.${key}`);
  }
  return Object.freeze(result);
}

export function listPropertyGroups() {
  return [...groupMap.values()].sort((a, b) => a.order - b.order);
}

export function getProperty(id) {
  return propertyMap.get(id) ?? null;
}

export const ADVANCED_VISUAL_PROPERTY_IDS=Object.freeze([
  'transform.origin','transform.translate','filter.backdrop','filter.mixBlend',
  'background.blend','filter.isolation','typography.decorationThickness','typography.underlineOffset'
]);
const advancedVisualPropertiesByKey=new Map(ADVANCED_VISUAL_PROPERTY_IDS.map(id=>[getProperty(id).key,getProperty(id)]));
export const ADVANCED_VISUAL_STYLE_KEYS=Object.freeze([...advancedVisualPropertiesByKey.keys()]);
// Legacy documents may not carry Inspector contract markers. Do not let an
// imported raw CSS filter or arbitrary translate escape the new typed choices.
export function isAllowlistedAdvancedVisualStyle(key,value,nodeType){
  const property=advancedVisualPropertiesByKey.get(key);
  return !property||((!nodeType||property.appliesTo?.includes(nodeType))&&typeof value==='string'&&property.options.includes(value.trim()));
}

const strictDesignControlIds=Object.freeze([
  'layout.overflowX','layout.overflowY','layout.scrollSnapType','layout.scrollPadding',
  'layout.scrollSnapAlign','layout.scrollSnapStop','layout.scrollMargin','grid.autoFlow',
  ...['InlineStart','InlineEnd','BlockStart','BlockEnd'].flatMap(side=>['layout.scrollPadding'+side,'layout.scrollMargin'+side]),
  'spacing.marginInline','spacing.marginBlock','spacing.paddingInline','spacing.paddingBlock',
  'typography.wordBreak','typography.hyphens','border.topWidth','border.rightWidth','border.bottomWidth','border.leftWidth',
  'flex.alignContent','grid.justifyItems','grid.justifySelf','grid.autoRows','grid.autoColumns',
  'typography.fontVariantNumeric','typography.fontKerning','typography.decorationStyle','typography.decorationColor',
  'background.origin','background.clip','border.topStyle','border.rightStyle','border.bottomStyle','border.leftStyle',
  'border.topColor','border.rightColor','border.bottomColor','border.leftColor',
  ...['InlineStart','InlineEnd','BlockStart','BlockEnd'].flatMap(side=>['spacing.margin'+side,'spacing.padding'+side]),
  'typography.direction','typography.fontOpticalSizing','typography.fontVariantCaps','typography.fontVariantLigatures',
  'typography.textAlignLast','typography.whiteSpace','typography.textOverflow','typography.lineClamp',
  'typography.strokeWidth','typography.strokeColor','typography.paintOrder','typography.textOrientation',
  'size.inlineSize','size.blockSize','size.minInlineSize','size.maxInlineSize','size.minBlockSize','size.maxBlockSize','typography.writingMode'
]);
const strictDesignControls=new Map(strictDesignControlIds.map(id=>[getProperty(id).key,getProperty(id)]));
export const STRICT_DESIGN_STYLE_KEYS=Object.freeze([...strictDesignControls.keys()]);
export function isAllowlistedDesignControlStyle(key,value,nodeType){
  const property=strictDesignControls.get(key);
  if(!property)return true;
  if((nodeType&&!property.appliesTo.includes(nodeType))||typeof value!=='string')return false;
  if(property.type==='dimension'){
    // An imported raw declaration must cross exactly the same typed parser as
    // an Inspector edit. Reject unitless nonzero lengths and noncanonical CSS.
    try{
      const normalized=normalizeInspectorValue(property,value);
      return normalized===value&&(value==='0'||property.intrinsicKeywords?.includes(value)||value==='auto'||/^(?:clamp|min|max)\(/.test(value)||/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|vw|vh|rem)$/.test(value));
    }catch{return false;}
  }
  if(property.type==='color'){
    // New edge colors accept only typed color literals, not arbitrary CSS/token references.
    return /^(?:#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})|transparent)$/i.test(value);
  }
  if(property.type==='font')return isFontFamily(value);
  return property.options.includes(value);
}

export function listProperties({ group = null, nodeType = null } = {}) {
  return properties.filter((property) => {
    if (group && property.group !== group) return false;
    if (nodeType && Array.isArray(property.appliesTo) && !property.appliesTo.includes(nodeType)) return false;
    return true;
  }).map(property=>{const registered=propertyMap.get(property.id);return nodeType&&registered.id==='motion.entry'?{...registered,options:registered.options.filter(value=>isMotionEntryAllowed(nodeType,value))}:registered;});
}

export function getPropertyGroup(id) {
  return groupMap.get(id) ?? null;
}

export function registerProperty(property) {
  if (!property || typeof property!=='object') throw new Error('A property szerződése objektum kell legyen.');
  const id=typeof property.id==='string'?property.id.trim():'';
  const group=typeof property.group==='string'?property.group.trim():'';
  const label=typeof property.label==='string'?property.label.trim():'';
  const key=typeof property.key==='string'?property.key.trim():property.key;
  if (!id || !group) throw new Error('A property id és group kötelező.');
  if (!label) throw new Error('A property id és label nem üres szöveg kell legyen.');
  property={...property,id,group,label,key};
  if (propertyMap.has(property.id)) throw new Error(`Property már létezik: ${property.id}`);
  if (!groupMap.has(property.group)) throw new Error(`Ismeretlen property group: ${property.group}`);
  if(!propertyControlTypes.has(property.type))throw new Error(`Ismeretlen Inspector control: ${property.type}`);
  if(!propertyCommands.has(property.command))throw new Error(`Ismeretlen Inspector command: ${property.command}`);
  if(!isSafeResponsivePropertyKey(property.key))throw new Error('Minden property key biztonságos Page Model mezőkulcsot igényel.');
  if(typeof property.responsive!=='boolean'||property.responsive!==(property.command==='responsive.set'))throw new Error('A responsive flagnek és commandnak egyeznie kell.');
  if(property.type==='select'){
    if(!Array.isArray(property.options)||property.options.length===0||property.options.some(option=>typeof option!=='string'||!option.trim())||new Set(property.options).size!==property.options.length)throw new Error('A select property egyedi, nem üres szöveges options listát igényel.');
    if(property.optionLabels!==undefined&&(!property.optionLabels||typeof property.optionLabels!=='object'||Array.isArray(property.optionLabels)||Object.entries(property.optionLabels).some(([value,label])=>!property.options.includes(value)||typeof label!=='string'||!label.trim())))throw new Error('A select optionLabels csak létező opciókhoz tartozó szöveges címkéket tartalmazhat.');
  }else if(property.options!==undefined||property.optionLabels!==undefined)throw new Error('Az options és optionLabels csak select propertyhez használható.');
  if(property.type==='dimension'){
    if(!Array.isArray(property.units)||property.units.length===0||property.units.some(unit=>typeof unit!=='string'||!unit.trim())||new Set(property.units).size!==property.units.length)throw new Error('A dimension property egyedi, nem üres szöveges units listát igényel.');
  }else if(property.units!==undefined)throw new Error('A units csak dimension propertyhez használható.');
  if(property.fluidUnits!==undefined){
    if(property.type!=='dimension'||!Array.isArray(property.fluidUnits)||!property.fluidUnits.length||new Set(property.fluidUnits).size!==property.fluidUnits.length||property.fluidUnits.some(unit=>!['px','rem','em','%','vw'].includes(unit)))throw Error('A fluidUnits csak támogatott, egyedi méretegységeket tartalmazhat.');
  }
  if(property.intrinsicKeywords!==undefined){
    const intrinsicSizeKeys=['width','minWidth','maxWidth','inlineSize','blockSize','minInlineSize','maxInlineSize','minBlockSize','maxBlockSize'];
    const keywords=['min-content','max-content','fit-content',...(['maxWidth','maxInlineSize','maxBlockSize'].includes(property.key)?['none']:[])];
    if(property.type!=='dimension'||!intrinsicSizeKeys.includes(property.key)||!Array.isArray(property.intrinsicKeywords)||!property.intrinsicKeywords.length||new Set(property.intrinsicKeywords).size!==property.intrinsicKeywords.length||property.intrinsicKeywords.some(value=>!keywords.includes(value)))throw Error('Érvénytelen belső méret kulcsszó.');
  }
  if(property.layoutContext!==undefined){
    const context=property.layoutContext;
    const modes=context?.kind==='container'?context.modes:context?.kind==='item'?context.parentModes:null;
    if(!['flex','grid'].includes(property.group)||!Array.isArray(modes)||modes.length===0||modes.some(mode=>!['flex','grid'].includes(mode))||new Set(modes).size!==modes.length)throw new Error('A layoutContext érvényes Flex/Grid container vagy item feltételt igényel.');
    if(property.group==='grid'&&modes.includes('flex'))throw new Error('A Grid property csak Grid layout-contextben jelenhet meg.');
    if(context.kind==='container'&&Object.hasOwn(context,'parentModes')||context.kind==='item'&&Object.hasOwn(context,'modes'))throw new Error('A layoutContext mezői a kind értékéhez igazodjanak.');
  }else if(['flex','grid'].includes(property.group))throw new Error('A Flex/Grid property layoutContext feltételt igényel.');
  if(property.appliesTo!==undefined&&(!Array.isArray(property.appliesTo)||property.appliesTo.length===0||property.appliesTo.some(type=>typeof type!=='string'||!type.trim()||!registeredNodeTypes.has(type))||new Set(property.appliesTo).size!==property.appliesTo.length))throw new Error('Az appliesTo ismert, egyedi node típusok nem üres listája kell legyen.');
  if(property.help!==undefined&&typeof property.help!=='string')throw new Error('A property help csak szöveg lehet.');
  if(property.presets!==undefined&&(!Array.isArray(property.presets)||property.presets.some(preset=>!preset||typeof preset.label!=='string'||!preset.label.trim()||typeof preset.value!=='string')))throw new Error('A presets címke és érték párok listája kell legyen.');
  let candidate=property;
  if(Object.hasOwn(property,'defaultValue')){
    const value=property.defaultValue;
    if(typeof value!=='string'&&!(property.type==='number'&&typeof value==='number'&&Number.isFinite(value)))throw new Error('A property alapértéke szöveg, vagy számmezőnél véges szám kell legyen.');
    candidate={...property,defaultValue:normalizeInspectorValue(property,value)};
  }
  if(property.presets!==undefined){
    const labels=new Set();
    const normalizedPresets=property.presets.map(preset=>{
      const label=preset?.label;
      if(typeof label!=='string'||!label.trim()||labels.has(label.trim()))throw new Error('A property preset címkéi egyediek és nem üres szövegek legyenek.');
      labels.add(label.trim());
      return {...preset,label:label.trim(),value:normalizeInspectorValue(property,preset.value)};
    });
    candidate={...candidate,presets:normalizedPresets};
  }
  const normalized = freezeProperty(candidate);
  properties.push(normalized);
  propertyMap.set(normalized.id, normalized);
  if(normalized.fluidUnits?.length&&!fluidPropertiesByKey.has(normalized.key))fluidPropertiesByKey.set(normalized.key,normalized);
  return normalized;
}

export const PROPERTY_REGISTRY = Object.freeze({
  groups: listPropertyGroups,
  get: getProperty,
  list: listProperties,
  getGroup: getPropertyGroup,
  register: registerProperty
});
