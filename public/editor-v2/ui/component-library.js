import {isValidComponentFamilySlots,resolveComponentFamilySlotPairs} from '../core/component-family-slots.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&family-slots=v1&slot-overrides=v27';
import {createComponentFamilySlotLibrary} from './component-family-slot-library.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&family-slots=v1&slot-overrides=v27';
import {createComponentFamilyLibrary} from './component-family-library.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&family-slots=v1&slot-overrides=v27&component-families=v17';
import {filterComponentFamilyEntries,isValidComponentFamilyRegistry,normalizeComponentFamilyRegistry} from '../core/component-families.js?v=20261231-component-families-v7';
import {planComponentFamilySelection,componentFamilySelectionExpectation,matchesComponentFamilySelectionExpectation,componentFamilyCheckpointReceipt} from '../core/component-family-selection.js?v=20261230-family-picker-v6&slot-overrides=v27';
import {orderComponentShortcutEntries} from '../core/component-library-shortcuts.js?v=20261230-component-shortcuts-v1';
import {compareAuthoredBreakpointRegistries} from '../core/authored-breakpoint-registry.js';
import {createComponentUsagePanel} from './component-usage.js?v=20261222-res013-font-registry-v2';
import {validateStoredLibrarySnapshot,createPortableComponentTransfer,validatePortableComponentTransfer,PORTABLE_COMPONENT_TRANSFER_MAX_BYTES,validateComponentCheckpoint,COMPONENT_CHECKPOINT_MAX_BYTES,validateComponentHistoryList,COMPONENT_BATCH_REFRESH_LIMIT,COMPONENT_FIELD_CONFLICT_LIMIT} from '../core/component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v27';

/* Component-oriented, data-only Block Manager pattern (GrapesJS, BSD-3-Clause).
 * Unlike arbitrary HTML blocks, every library item is a validated site-scoped
 * Page Model snapshot. Library writes are distinct from page Save/Publish. */
const API='/api/admin/editor-components';
const MAX_ENTRIES=100,MAX_ARCHIVED_ENTRIES=200;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const nonempty=value=>typeof value==='string'&&value.length>0&&value.trim()===value;
const fold=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim();
const validName=value=>typeof value==='string'&&Boolean(value.trim())&&value.trim().length<=160;
const scopeOf=ctx=>nonempty(ctx?.ownerId)&&nonempty(ctx?.siteId)?{ownerId:ctx.ownerId,siteId:ctx.siteId,key:JSON.stringify([ctx.ownerId,ctx.siteId])}:null;
const targetOf=ctx=>JSON.stringify([ctx?.ownerId||'',ctx?.siteId||'',ctx?.pageId||'',ctx?.selection?.id||'',Array.isArray(ctx?.batchNodeIds)?ctx.batchNodeIds:[]]);
const batchIds=ctx=>Array.isArray(ctx?.batchNodeIds)?ctx.batchNodeIds:[];
const sameExpectation=(actual,expected)=>Boolean(actual&&expected&&JSON.stringify(actual)===JSON.stringify(expected));
const errors={
 COMPONENT_FAMILY_SLOTS_CONFLICT:'A szöveghely, család vagy valamelyik mesterverzió időközben változott. Hasonlítsd össze újra.',
 COMPONENT_FAMILY_SLOTS_UNAVAILABLE:'A szöveghely-katalógus nem érhető el. A példány változatlan.',
 COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE:'Nincs kompatibilis, pontos szöveghely a kiválasztott mesterverziók között.',
 COMPONENT_FAMILIES_CONFLICT:'A variánscsalád, annak kombinációja vagy valamelyik mester időközben változott. Töltsd be újra a variánsokat, majd hasonlítsd össze.',
 COMPONENT_FAMILIES_UNAVAILABLE:'A variánscsalád-katalógus nem érhető el. A példány változatlan.',
 COMPONENT_REVISION_CONFLICT:'A komponens időközben változott. Ellenőrizd a frissített listát és az új verziót, majd próbáld újra.',
 COMPONENT_OWNER_CHANGED:'A bejelentkezett fiók megváltozott. A könyvtár adatai nem használhatók; töltsd újra a szerkesztőt.',
 COMPONENT_SITE_CHANGED:'Az aktív webhely megváltozott. A könyvtár adatai nem használhatók; nyisd meg a megfelelő webhelyet.',
 COMPONENT_NOT_FOUND:'A komponens nem található vagy archiválták. Frissítsd a listát.',
 COMPONENT_LIBRARY_UNAVAILABLE:'A komponenskönyvtár most nem érhető el. A folyamatban lévő oldal változatlan.',
 COMPONENT_LIBRARY_LIMIT:'Elérted a könyvtár webhelyenkénti kapacitását (100 aktív vagy 200 összes, archiváltakkal együtt).',
 COMPONENT_LIMIT_EXCEEDED:'Elérted a könyvtár webhelyenkénti kapacitását (100 aktív vagy 200 összes, archiváltakkal együtt).',
 COMPONENT_INVALID_SNAPSHOT:'A komponens nem kompatibilis a támogatott, webhelyhez kötött blokkokkal.',
 INVALID_COMPONENT_SNAPSHOT:'A komponens nem kompatibilis a támogatott, webhelyhez kötött blokkokkal.',
 INVALID_PORTABLE_COMPONENT:'Csak általános, webhelyfüggetlen, külső hivatkozás nélküli komponens vihető át másik webhelyre.',
 COMPONENT_SNAPSHOT_TOO_LARGE:'A komponens meghaladja a 160 KB-os méretkorlátot.',
 REQUEST_TOO_LARGE:'A komponens meghaladja a megengedett kérésméretet.',
 COMPONENT_DEPENDENCY_UNAVAILABLE:'A komponens egyik hivatkozott erőforrása ezen a webhelyen nem érhető el.',
 COMPONENT_REVISION_REQUIRED:'A művelethez a komponens aktuális verziója szükséges; frissítsd a listát.',
 INVALID_COMPONENT_CHECKPOINT:'Csak a kiválasztott webhely és komponens érvényes régebbi mentési pontja állítható vissza.',
 COMPONENT_CHECKPOINT_PREVIEW_REQUIRED:'A mentési pont vagy a verzió megváltozott. Ellenőrizd újra az előnézetet.',
 COMPONENT_HISTORY_UNAVAILABLE:'Az automatikus verzióelőzmény még nem érhető el vagy ellenőrzése sikertelen.',
 COMPONENT_HISTORY_NOT_FOUND:'A kiválasztott korábbi verzió nem található a rögzített előzményekben.',
 COMPONENT_HISTORY_LIMIT:'Elérted a komponens verzióelőzményeinek tárolási korlátját. A régi verziók nem törlődtek; készíts külön JSON-mentést.',
 INVALID_COMPONENT_HISTORY_REVISION:'Válassz érvényes, régebbi rögzített verziót.'
};
class LibraryError extends Error{constructor(code,status){super(errors[code]||(status===401||status===403?'Nincs jogosultságod a komponenskönyvtárhoz.':'A komponenskönyvtár művelete nem sikerült. Próbáld újra.'));this.code=code;this.status=status;}}
function metadata(value){
 if(!object(value)||!UUID.test(String(value.id||''))||!validName(value.name)||!Number.isSafeInteger(value.revision)||value.revision<1||(value.archivedAt!==null&&(typeof value.archivedAt!=='string'||!Number.isFinite(Date.parse(value.archivedAt)))))throw new LibraryError('INVALID_RESPONSE',0);
 return {id:value.id,name:value.name.trim(),revision:value.revision,updatedAt:typeof value.updatedAt==='string'?value.updatedAt:'',archivedAt:value.archivedAt};
}
function detailOf(value,siteId,archived=false){
 const entry=metadata(value);if((entry.archivedAt!==null)!==archived)throw new LibraryError('COMPONENT_NOT_FOUND',404);
 const snapshot=validateStoredLibrarySnapshot(value.snapshot,siteId,true);
 if(snapshot.name!==entry.name)throw new LibraryError('INVALID_RESPONSE',0);
 return {...entry,snapshot,historyAvailable:value.historyAvailable===true};
}
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node};
const button=(caption,action)=>{const node=el('button',caption);node.type='button';if(action)node.dataset.libraryAction=action;return node};
const field=(caption,input)=>{const label=el('label',undefined,'component-library-field');label.append(el('span',caption),input);return label};
const input=(id,type,aria)=>{const node=document.createElement('input');node.id=id;node.type=type;if(aria)node.setAttribute('aria-label',aria);return node};
const row=(...children)=>{const node=el('div',undefined,'component-library-actions');node.append(...children);return node};
const note=(text)=>el('p',text,'component-library-note');

export function filterComponentLibraryEntries(items,query){
 const term=fold(query);return items.filter(item=>!term||fold(item.name).includes(term));
}

// Duplicate the selected *definition*, not a canvas instance. The existing
// create endpoint gives the alternative its own identity and revision history.
// Names are local suggestions only; this introduces no server-side uniqueness
// constraint or shared variant-family semantics.
const validAlternativeName=value=>validName(value)&&!/[\u0000-\u001f\u007f<>]/.test(value);
const namePrefix=(value,maxLength)=>value.slice(0,maxLength).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
export function suggestComponentAlternativeName(name,entries=[]){
 const source=String(name??'').trim(),known=new Set(entries.map(entry=>fold(entry.name)));
 for(let i=1;i<=MAX_ENTRIES+1;i++){
  const suffix=i===1?' – változat':` – változat ${i}`;
  const candidate=namePrefix(source,160-suffix.length)+suffix;
  if(!known.has(fold(candidate)))return candidate;
 }
 return '';
}
export function createComponentAlternativeSnapshot(snapshot,name,siteId){
 const source=validateStoredLibrarySnapshot(snapshot,siteId,true);
 if(!validAlternativeName(name)||fold(name)===fold(source.name))throw new Error('Adj meg eltérő, érvényes nevet az új változatnak.');
 // Both source and renamed copy use the shared admission contract. No source
 // ID, instance linkage, or extra metadata is added to the stored snapshot.
 return validateStoredLibrarySnapshot({...source,name:name.trim()},siteId,true);
}

// Mount exactly once. `getContext` is always read fresh before a command or
// request. owner/site comparisons also happen server-side for every request.
export function createComponentLibrary({getContext=()=>null,getShortcuts=()=>({ready:false}),onFavorite,onCapture,onInsert,onCompare,onUpdate,onCompareAlternative,onSwitch,onCompareFamilyOverride,onSwitchFamilyOverride,onDetach,onCompareBatch,onRefreshBatch,onNavigateUsage,fetcher=(...args)=>fetch(...args)}={}){
 const element=el('section',undefined,'component-library');element.id='componentLibrary';element.setAttribute('aria-label','Saját komponensek');
 const heading=el('h3','Komponenskönyvtár');
 const description=note('Webhelyhez kötött, tartós könyvtár (100 aktív, 200 összes komponens archiváltakkal együtt). A könyvtári módosítások nem publikálják az oldalt, és nem írják át automatikusan a már beszúrt példányokat. A könyvtár a jelenlegi mestert tárolja. Ha a szerveroldali verzióelőzmény aktív, korábbi rögzített verzió is visszaállítható. Külön JSON-mentési pontot továbbra is készíthetsz.');
 const status=el('p',undefined,'component-library-status');status.id='componentLibraryStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const error=el('p',undefined,'component-library-error');error.setAttribute('role','alert');error.hidden=true;
 const search=input('componentLibrarySearch','search','Komponensek keresése');search.placeholder='Komponens keresése…';search.maxLength=160;
 const refresh=button('Lista frissítése','refresh');
 const activeViewButton=button('Aktív','view-active'),archiveViewButton=button('Archivált','view-archived');
 const viewButtons=row(activeViewButton,archiveViewButton);viewButtons.setAttribute('role','group');viewButtons.setAttribute('aria-label','Komponensek állapota');
 const captureName=input('componentLibraryCaptureName','text','Új komponens neve');captureName.maxLength=160;captureName.autocomplete='off';captureName.placeholder='pl. Partner CTA';
 const capture=button('Kijelölés mentése komponensként','create');
 const captureHint=note('Válassz egy támogatott réteget a vásznon.');
 const captureBox=el('section',undefined,'component-library-box');captureBox.append(el('h4','Új komponens'),field('Név',captureName),capture,captureHint);
 const shortcutMode=el('select');shortcutMode.id='componentLibraryShortcutMode';shortcutMode.setAttribute('aria-label','Komponenskönyvtár rendezése és szűrése');
 for(const [key,label] of [['all','Összes komponens'],['favorites','Saját kedvencek'],['recent','Legutóbb használt'],['name','Név szerint']]){const opt=el('option',label);opt.value=key;shortcutMode.append(opt)}
 const shortcutField=field('Gyorsnézet',shortcutMode),shortcutStatus=note('');shortcutStatus.id='componentLibraryShortcutStatus';shortcutStatus.setAttribute('role','status');
 const listLabel=el('p','Betöltésre vár…','component-library-note');
 const list=el('ul',undefined,'component-library-list');list.setAttribute('aria-label','Mentett komponensek');
 const listBox=el('section',undefined,'component-library-box');listBox.append(viewButtons,field('Keresés',search),shortcutField,shortcutStatus,refresh,listLabel,list);
 const detailBox=el('section',undefined,'component-library-box component-library-detail');detailBox.id='componentLibraryDetail';detailBox.hidden=true;
 const detailHeading=el('h4');const detailMeta=note('');const detailHelp=note('A külön példány független; a kapcsolt példány a beszúrt verzióhoz rögzített, és csak kézi frissítéssel változik.');
 const copy=button('Külön példány beszúrása','insert-copy'),linked=button('Verzióhoz kötött példány beszúrása','insert-linked');
 const insertHint=note('');
 const renameInput=input('componentLibraryRename','text','Komponens átnevezése');renameInput.maxLength=160;renameInput.autocomplete='off';
 const rename=button('Átnevezés','rename'),replace=button('Kijelöléssel új verzió','replace'),archive=button('Archiválás','archive');archive.classList.add('component-library-danger');
 const variantName=input('componentLibraryVariantName','text','Új változat neve');variantName.maxLength=160;variantName.autocomplete='off';
 const variant=button('Külön változat létrehozása','create-variant');
 const variantHint=note('');variantHint.id='componentLibraryVariantHint';
 variantName.setAttribute('aria-describedby',variantHint.id);variant.setAttribute('aria-describedby',variantHint.id);
 const variantBox=el('section',undefined,'component-library-box');variantBox.append(el('h4','Független változat'),field('Változat neve',variantName),variantHint,variant);
 const portableExport=button('Hordozható másolat letöltése','portable-export');
 const portableHelp=note('Másik webhelyre csak általános, média-, űrlap-, külső link-, design token- és adatkapcsolat nélküli komponens vihető át. Az eredeti mester változatlan.');
 const exportButton=button('JSON exportálása','export'),restore=button('Visszaállítás aktív komponensként','restore');
 const checkpointExport=button('Verzió mentési pontjának letöltése','checkpoint-export');
 const checkpointFile=input('componentLibraryCheckpointFile','file','Komponens mentési pont JSON-fájl');checkpointFile.accept='.json,application/json';
 const checkpointHint=note('Töltsd be ennek a komponensnek egy korábban letöltött mentési pontját. Ez helyi, nem aláírt biztonsági másolat, nem automatikus szerveroldali verzióelőzmény.');
 const checkpointPreview=button('Mentési pont összehasonlítása','checkpoint-preview'),checkpointRestore=button('Mentési pont visszaállítása','checkpoint-restore');
 const checkpointSummary=note('');checkpointSummary.id='componentLibraryCheckpointSummary';checkpointSummary.setAttribute('role','status');checkpointSummary.hidden=true;
 checkpointRestore.setAttribute('aria-describedby',checkpointSummary.id);
 const checkpointBox=el('section',undefined,'component-library-box');checkpointBox.append(el('h4','Korábbi könyvtári verzió visszaállítása'),checkpointHint,field('Mentési pont fájl',checkpointFile),checkpointPreview,checkpointSummary,checkpointRestore);
 const historyBox=el('section',undefined,'component-library-box');historyBox.id='componentLibraryHistory';
 const historyHint=note('');historyHint.id='componentLibraryHistoryHint';
 const historyLoad=button('Verzióelőzmények betöltése','history-load');
 const historyList=el('ol',undefined,'component-library-structure-list');historyList.setAttribute('aria-label','Rögzített komponensverziók');historyList.hidden=true;
 const historyVersion=el('select');historyVersion.id='componentLibraryHistoryVersion';historyVersion.setAttribute('aria-label','Korábbi rögzített verzió');historyVersion.disabled=true;
 const historyCompare=button('Korábbi verzió összehasonlítása','history-preview'),historyRestore=button('Korábbi verzió visszaállítása','history-restore'),historyExport=button('Korábbi verzió JSON-mentése','history-export');
 const historySummary=note('');historySummary.id='componentLibraryHistorySummary';historySummary.setAttribute('role','status');historySummary.hidden=true;
 historyRestore.setAttribute('aria-describedby',historySummary.id);
 const historyActions=el('div');historyActions.append(field('Korábbi rögzített verzió',historyVersion),historyCompare,historySummary,historyRestore,historyExport);
 historyBox.append(el('h4','Verzióelőzmények'),historyHint,historyLoad,historyList,historyActions);
 const archiveHelp=note('Archivált pillanatkép. Nem szúrható be és nem frissíthet példányokat. A visszaállítás új verziót hoz létre ugyanazzal a komponensazonosítóval, és nem változtatja meg a már beszúrt példányokat.');archiveHelp.hidden=true;restore.hidden=true;
 const structure=el('details',undefined,'component-library-structure');
 const structureList=el('ol',undefined,'component-library-structure-list');structureList.setAttribute('aria-label','Mentett komponens rétegei');
 structure.append(el('summary','Mentett szerkezet (csak olvasás)'),structureList);
 const activeActions=el('div',undefined,'component-library-active-actions');
 activeActions.append(detailHelp,row(copy,linked),insertHint,variantBox,field('Új név',renameInput),rename,replace,checkpointBox,archive);
 const usagePanel=createComponentUsagePanel({getContext:()=>ctx(),getCurrentDetail:()=>currentDetail(),canRead:()=>canOperate(),fetcher,onNavigateUsage,onUnauthorized:(code,status)=>invalidateScopeOnError(new LibraryError(code,status))});
 detailBox.append(detailHeading,detailMeta,structure,historyBox,usagePanel.element,activeActions,archiveHelp,restore,exportButton,portableExport,portableHelp,checkpointExport);
 const instanceBox=el('section',undefined,'component-library-box');instanceBox.id='componentLibraryInstance';instanceBox.hidden=true;
 const instanceText=note(''),instanceReason=note(''),comparison=note('');comparison.hidden=true;
 const openInstance=button('Forráskomponens megnyitása','open-instance'),compare=button('Verziók összehasonlítása','compare'),update=button('Frissítés erre a verzióra','update'),detach=button('Kapcsolat leválasztása','detach');
 const compareAlternative=button('Másik komponens összehasonlítása','compare-alternative'),switchAlternative=button('Példány cseréje erre a komponensre','switch-alternative');
 const conflictBox=el('section',undefined,'component-library-box');conflictBox.id='componentLibraryConflictChoices';conflictBox.hidden=true;
 conflictBox.setAttribute('aria-label','Mezőütközések feloldása');
 const conflictHint=note('Minden ütköző mezőhöz válassz külön. Az értékek rövidített, csak olvasható előnézetek. A választás ellenőrzése még nem változtatja meg az oldalt.');
 const conflictRows=el('div',undefined,'component-library-conflict-rows'),conflictCheck=button('Választások ellenőrzése','resolve-conflicts');
 conflictBox.append(el('h4','Mezőütközések feloldása'),conflictHint,conflictRows,conflictCheck);
 comparison.setAttribute('aria-live','polite');comparison.id='componentLibraryComparison';
 for(const control of [compare,update,compareAlternative,switchAlternative])control.setAttribute('aria-describedby',comparison.id);
 const familyPickerBox=el('section',undefined,'component-library-box component-family-picker');familyPickerBox.id='componentFamilyPicker';
 const familyPickerStatus=note('Töltsd be a kijelölt példányhoz tartozó aktív variánsokat.');familyPickerStatus.id='componentFamilyPickerStatus';familyPickerStatus.setAttribute('role','status');familyPickerStatus.setAttribute('aria-live','polite');
 const familyPickerLoad=button('Variánsok betöltése / frissítése','family-picker-load');
 const familyPickerChoice=el('select');familyPickerChoice.id='componentFamilyPickerChoice';familyPickerChoice.setAttribute('aria-label','A kijelölt példány variánskombinációja');
 const familyPickerField=field('Aktív kombináció',familyPickerChoice);familyPickerField.hidden=true;
 const familyPickerCompare=button('Kiválasztott variáns összehasonlítása','family-picker-compare');familyPickerCompare.disabled=true;
 familyPickerBox.append(el('h4','Példány variánsának kiválasztása'),familyPickerStatus,familyPickerLoad,familyPickerField,familyPickerCompare);
 instanceBox.append(el('h4','Kapcsolt példány'),instanceText,instanceReason,familyPickerBox,openInstance,compare,compareAlternative,comparison,conflictBox,update,switchAlternative,detach);
 const batchBox=el('section',undefined,'component-library-box');batchBox.id='componentLibraryBatch';batchBox.hidden=true;
 const batchHint=note(''),batchPreview=button('Kijelölt példányok összehasonlítása','batch-preview'),batchApply=button('Kijelölt példányok együttes frissítése','batch-refresh');
 const batchReport=el('ul',undefined,'component-library-list');batchReport.id='componentLibraryBatchReport';batchReport.setAttribute('aria-label','A kijelölt példányok összehasonlítása');batchReport.setAttribute('aria-live','polite');batchReport.hidden=true;
 batchPreview.setAttribute('aria-describedby',batchReport.id);batchApply.setAttribute('aria-describedby',batchReport.id);
 batchBox.append(el('h4','Kapcsolt példányok csoportos frissítése'),batchHint,batchPreview,batchReport,batchApply);
 const confirmBox=el('section',undefined,'component-library-confirm');confirmBox.id='componentLibraryConfirm';confirmBox.setAttribute('aria-label','Művelet megerősítése');confirmBox.hidden=true;
 const confirmText=el('p'),confirmButton=button('Megerősítés','confirm'),cancelButton=button('Mégse','cancel');confirmBox.append(confirmText,row(confirmButton,cancelButton));
 const file=input('componentLibraryImportFile','file','Komponens JSON-fájl');file.accept='.json,application/json';
 const importHint=note('Azonos webhelyi JSON (160 KB) vagy hordozható komponensfájl (161 KB) tölthető be. Mindkettő új mestert készít; nem publikál automatikusan.');
 const importButton=button('Importálás könyvtárba','import');importButton.disabled=true;
 const transferBox=el('section',undefined,'component-library-box');transferBox.append(el('h4','Import / export'),field('JSON-fájl',file),importHint,importButton);
 element.append(heading,description,status,error,captureBox,listBox,detailBox,instanceBox,batchBox,confirmBox,transferBox);

 let active=false,disposed=false,scope=null,scopeGeneration=0,loaded=false,listAvailable=false,blockedScopeKey=null,listLoading=false,detailLoading=false,busy=false;
 let listSequence=0,detailSequence=0,listAbort=null,detailAbort=null,mutationAbort=null,fileSequence=0;
 let archiveView=false,items=[],detail=null,selectedId=null,contextTarget='',pendingConfirm=null,compared=null,imported=null;
 const familyLibrary=createComponentFamilyLibrary({getContext:()=>({scope,active,archiveView,items,listAvailable,busy:busy||listLoading}),fetcher,onSelectComponent:id=>void selectEntry(id),onFilterChange:()=>renderList(),onAuthError:err=>invalidateScopeOnError(err),onBlueprintImported:()=>familySlots.invalidate()});
 element.insertBefore(familyLibrary.element,detailBox);
 const familySlots=createComponentFamilySlotLibrary({getContext:()=>({scope,active,archiveView,items,listAvailable,busy:busy||listLoading}),fetcher,onAuthError:err=>invalidateScopeOnError(err)});
 element.insertBefore(familySlots.element,detailBox);
 let familyPicker=null,familyIntent=null,familyPickerMessage='',familyPickerSignature='',familyPickerGeneration=0;
 let checkpointDraft=null,checkpointCompared=null,checkpointSequence=0;
 let historyData=null,historyCompared=null,batchCompared=null;
 const announce=message=>{status.textContent=message||''};
 const clearError=()=>{error.textContent='';error.hidden=true};
 const showError=message=>{error.textContent=String(message||'');error.hidden=!message};
 const ctx=()=>{try{return getContext()||{}}catch{return {}}};
 const scopeValid=(stamp,key)=>!disposed&&scopeGeneration===stamp&&scope?.key===key&&scopeOf(ctx())?.key===key;
 const selectedInstance=(context=ctx())=>context.selection?.instance?.linked===true?context.selection.instance:null;
 const familyContextKey=context=>JSON.stringify([targetOf(context),context.pageRevision??0,context.documentRevision??0,context.selection?.instance?.canMerge===true,context.selection?.locked===true,context.selection?.instance?.libraryId||'',context.selection?.instance?.revision||0,context.selection?.instance?.baseline||'',context.selection?.instance?.canRefresh===true,context.selection?.instance?.locallyModified===true]);
 const clearFamilyPicker=()=>{familyPickerGeneration++;familyPicker=null;familyIntent=null;familyPickerMessage='';familyPickerSignature='';};
 const clearConfirmation=({restoreFocus=false}={})=>{const trigger=pendingConfirm?.trigger;pendingConfirm=null;confirmBox.hidden=true;confirmText.textContent='';if(restoreFocus&&trigger?.isConnected&&!trigger.disabled)trigger.focus()};
 let conflictControls=[];
 const clearConflictChoices=()=>{conflictControls=[];conflictRows.replaceChildren();conflictBox.hidden=true;conflictCheck.disabled=true};
 const clearSingleComparison=()=>{compared=null;comparison.hidden=true;comparison.textContent='';clearConflictChoices()};
 const clearBatchComparison=()=>{batchCompared=null;batchReport.replaceChildren();batchReport.hidden=true;};
 const clearComparison=()=>{clearSingleComparison();clearBatchComparison();};
 const clearImport=()=>{fileSequence++;imported=null;file.value='';importHint.textContent='Azonos webhelyi JSON (160 KB) vagy hordozható komponensfájl (161 KB) tölthető be. Mindkettő új mestert készít; nem publikál automatikusan.'};
 const clearHistory=()=>{historyData=null;historyCompared=null;historyList.replaceChildren();historyList.hidden=true;historyVersion.replaceChildren();historySummary.hidden=true;historySummary.textContent='';};
 const clearCheckpoint=()=>{checkpointSequence++;checkpointDraft=null;checkpointCompared=null;checkpointFile.value='';checkpointSummary.hidden=true;checkpointSummary.textContent='';};
 function currentDetail(){return detail&&detail.id===selectedId&&!detailLoading?detail:null;}
 const historyMatches=value=>Boolean(value&&historyData&&value.id===historyData.id&&value.revision===historyData.currentRevision&&scope?.siteId===historyData.siteId);
 const historySource=()=>historyData?.items.find(item=>item.revision===Number(historyVersion.value)&&item.revision<historyData.currentRevision)||null;
 const historyPreviewMatches=value=>Boolean(historyMatches(value)&&historyCompared&&historyCompared.data===historyData&&historyCompared.sourceRevision===historySource()?.revision&&historyCompared.currentRevision===value.revision);
 const checkpointMatches=value=>Boolean(value&&checkpointDraft&&value.id===checkpointDraft.id&&value.revision===checkpointDraft.revision&&scope?.key===checkpointDraft.scopeKey);
 const checkpointPreviewMatches=value=>Boolean(checkpointMatches(value)&&checkpointCompared&&checkpointCompared.draft===checkpointDraft&&checkpointCompared.id===value.id&&checkpointCompared.currentRevision===value.revision);
 function canOperate(context=ctx()){return !disposed&&active&&Boolean(scope)&&scopeOf(context)?.key===scope.key&&!busy&&!listLoading&&!detailLoading&&listAvailable;}
 function alternativeNameError(value,name){
  if(!value||value.archivedAt!==null||archiveView)return 'Csak aktív komponensből készíthető változat.';
  if(items.length>=MAX_ENTRIES)return 'Elérted a 100 aktív komponens korlátját.';
  if(!validAlternativeName(name))return 'Adj meg egy érvényes, legfeljebb 160 karakteres nevet.';
  if(fold(name)===fold(value.name)||items.some(item=>fold(item.name)===fold(name)))return 'Válassz az aktív könyvtár neveitől eltérő nevet.';
  return '';
 }
 function renderList(){
  const focused=document.activeElement?.dataset?.libraryEntryId,focusedFavorite=document.activeElement?.dataset?.libraryFavoriteId;
  const shortcuts=scope?(getShortcuts(scope)||{}):{},enabled=Boolean(scope&&shortcuts.ready&&!archiveView);
  shortcutField.hidden=shortcutStatus.hidden=!enabled;shortcutMode.disabled=!enabled;
  if(!enabled)shortcutMode.value='all';shortcutMode.querySelector('option[value="favorites"]').disabled=!enabled||shortcuts.favoriteDisabled===true;shortcutMode.querySelector('option[value="recent"]').disabled=!enabled||shortcuts.recentDisabled===true;
  if(shortcutMode.selectedOptions[0]?.disabled)shortcutMode.value='all';
  shortcutStatus.textContent=enabled?(shortcuts.status||'A kedvencek a fiókodhoz tartoznak; a legutóbbiak csak tényleges beszúrás vagy példányváltás/frissítés után jelennek meg.'):'';
  const favorites=enabled?shortcuts.favorites||[]:[],recents=enabled?shortcuts.recents||[]:[];
  list.replaceChildren();
  familyLibrary.refresh();familySlots.refresh();
  const filtered=orderComponentShortcutEntries(filterComponentFamilyEntries(filterComponentLibraryEntries(items,search.value),archiveView?null:familyLibrary.filteredFamily()),enabled?shortcutMode.value:'all',favorites,recents);
  listLabel.textContent=!scope?'Bejelentkezett fiók és webhely szükséges.':listLoading?'Komponensek betöltése…':!loaded?'A lista nincs betöltve.':items.length===0?(archiveView?'Nincs archivált komponens.':'Még nincs mentett komponens.'):filtered.length===0?'Nincs találat.':`${filtered.length} / ${items.length} komponens`;
  for(const item of filtered){
   const entry=button(item.name);entry.dataset.libraryEntryId=item.id;entry.className='component-library-entry';entry.setAttribute('aria-pressed',String(item.id===selectedId));entry.setAttribute('aria-label',`${item.name}, ${item.revision}. verzió${archiveView?', archivált':''}`);
   entry.append(el('small',`${item.revision}. verzió${archiveView?' · archivált':''}`));entry.disabled=!scope||busy||listLoading;
   const li=el('li');li.append(entry);if(enabled){
    const checked=favorites.includes(item.id.toLowerCase()),star=button(checked?'★':'☆');star.className='component-library-favorite';star.dataset.libraryFavoriteId=item.id;star.setAttribute('aria-label',(checked?'Kivétel a kedvencekből: ':'Kedvencekhez: ')+item.name);star.setAttribute('aria-pressed',String(checked));star.disabled=!scope||busy||listLoading||shortcuts.busy||shortcuts.favoriteDisabled||typeof onFavorite!=='function';li.classList.add('component-library-shortcut-row');li.append(star);
    star.addEventListener('click',()=>{if(star.disabled||!scope||archiveView||!items.some(x=>x.id===item.id))return;const key=scope.key;void Promise.resolve(onFavorite?.({ownerId:scope.ownerId,siteId:scope.siteId},item.id)).then(()=>{if(scope?.key!==key||!active||document.activeElement!==shortcutMode)return;const next=[...list.querySelectorAll('[data-library-favorite-id]')].find(x=>x.dataset.libraryFavoriteId===item.id);if(next&&!next.disabled)next.focus({preventScroll:true})})});
   }list.append(li);entry.addEventListener('click',()=>void selectEntry(item.id));
  }
  if(focused)Array.from(list.querySelectorAll('button')).find(node=>node.dataset.libraryEntryId===focused)?.focus({preventScroll:true});
  if(focusedFavorite){const target=Array.from(list.querySelectorAll('button')).find(node=>node.dataset.libraryFavoriteId===focusedFavorite);(target&&!target.disabled?target:shortcutMode)?.focus({preventScroll:true})}
 }
 function renderDetail(){
  const value=currentDetail();detailBox.hidden=!value;
  structureList.replaceChildren();structure.open=false;
  if(!value){detailHeading.textContent='';detailMeta.textContent='';renameInput.value='';variantName.value='';}
  if(value){
   const archived=value.archivedAt!==null;
   detailHeading.textContent=value.name;const clip=value.snapshot.clipboard,count=Object.keys(clip.nodes).length;
   detailMeta.textContent=`${value.revision}. verzió · ${count} elem${archived?' · archiválva: '+value.archivedAt.slice(0,10):value.updatedAt?' · frissítve: '+value.updatedAt.slice(0,10):''}`;renameInput.value=value.name;variantName.value=archived?'':suggestComponentAlternativeName(value.name,items);
   activeActions.hidden=archived;archiveHelp.hidden=restore.hidden=!archived;
   // The validated, bounded Page Model is inspected as plain text; no iframe,
   // content rendering, URLs, external resources or event execution here.
   const visit=(id,depth)=>{const node=clip.nodes[id];const li=el('li');li.style.setProperty('--component-depth',String(Math.min(depth,6)));
    li.append(el('span',String(node.name||node.type)),el('small',`${node.type} · ${depth+1}. szint`));structureList.append(li);
    for(const child of node.children)visit(child,depth+1);};
   clip.rootIds.forEach(id=>visit(id,0));
  }
  if(checkpointDraft&&!checkpointMatches(value))clearCheckpoint();
  if(historyData&&!historyMatches(value))clearHistory();
  if(detailLoading)announce('Komponens betöltése…');
 }
 function comparisonMatches(context,value,instance,record=compared){
  if(record?.kind==='switch'&&(familyIntent?!sameExpectation(record?.familySelection,familyIntent.expectation):Boolean(record?.familySelection)))return false;
  if(!(record&&value&&instance&&record.target===targetOf(context)&&record.id===value.id&&record.revision===value.revision&&
    record.instanceLibraryId===instance.libraryId&&record.instanceRevision===instance.revision&&record.baseline===instance.baseline&&
    record.locallyModified===instance.locallyModified&&record.instanceCanRefresh===instance.canRefresh&&record.instanceCanMerge===instance.canMerge))return false;
  // A positive comparison remains actionable only while its full local
  // source/target expectation matches, including page revision and placement.
  const allowed=record.kind==='switch'?record.canSwitch:record.canRefresh;
  if(!allowed&&!record.previewExpectation)return true;
  try{
   const fresh=record.slotSelection?onCompareFamilyOverride?.(value,record.baseEntry,record.slotSelection.pairs):(record.kind==='switch'?onCompareAlternative:onCompare)?.(value,record.baseEntry,record.expectation?.conflictResolutions);
   const freshAllowed=Boolean(record.kind==='switch'?fresh?.canSwitch:fresh?.canRefresh);
   return freshAllowed===Boolean(allowed)&&sameExpectation(fresh?.expectation,allowed?record.expectation:record.previewExpectation);
  }catch{return false;}
 }
 function matchesExpectation(expected,context,value,instance){
  return Boolean(object(expected)&&value&&instance&&expected.siteId===context.siteId&&expected.pageId===context.pageId&&expected.nodeId===context.selection?.id&&
    expected.libraryId===instance.libraryId&&expected.revision===instance.revision&&typeof expected.baseline==='string'&&expected.baseline===instance.baseline&&
    expected.targetLibraryId===value.id&&expected.targetRevision===value.revision);
 }
 function batchComparisonMatches(context,value,record=batchCompared){
  if(!record||!value||record.target!==targetOf(context)||record.id!==value.id||record.revision!==value.revision||typeof onCompareBatch!=='function')return false;
  try{const fresh=onCompareBatch(value,[...batchIds(context)]);return Boolean(fresh?.canRefresh===true&&sameExpectation(fresh.expectation,record.expectation));}catch{return false;}
 }
 const familyPickerReasons={'catalog-unavailable':'A katalógus most nem ellenőrizhető.', 'clean-instance-required':'Csak nem zárolt, ellenőrizhető kapcsolt példány választhat családi variánst.', 'slots-unavailable':'Nincs ellenőrizhető, hozzárendelt szöveghely a helyi módosításokhoz.', 'no-slot-alternative':'Nincs másik aktív variáns kompatibilis exact szöveghely-hozzárendeléssel.', 'source-unavailable':'A rögzített példány aktív forrásmestere nem érhető el.', 'family-unavailable':'A forráskomponens nincs aktív variánscsaládhoz rendelve.', 'no-active-alternative':'A családban nincs másik aktív, teljes kombináció.'};
 function renderFamilyPicker(context,instance,operable){
  const key=familyContextKey(context),clean=Boolean(instance&&context.selection?.locked!==true&&(instance.canRefresh&&!instance.locallyModified||instance.canMerge&&instance.locallyModified&&typeof onCompareFamilyOverride==='function'&&typeof onSwitchFamilyOverride==='function'));
  familyPickerBox.hidden=!instance||archiveView;
  if(familyPicker&&familyPicker.key!==key){clearFamilyPicker();}
  if(familyIntent&&familyIntent.key!==key){familyIntent=null;clearSingleComparison();clearConfirmation();}
  familyPickerLoad.disabled=!operable||!clean||archiveView;
  const plan=familyPicker?.plan,ready=Boolean(clean&&plan?.available&&familyPicker.key===key&&!archiveView);
  const signature=JSON.stringify([key,ready,plan?.catalogRevision,plan?.slotRevision,plan?.choices]);
  if(signature!==familyPickerSignature){
   familyPickerSignature=signature;familyPickerChoice.replaceChildren();
   const empty=el('option','Válassz teljes kombinációt…');empty.value='';familyPickerChoice.append(empty);
   if(ready)for(const choice of plan.choices){const option=el('option',choice.label+' · '+choice.name+' ('+choice.masterRevision+'. verzió)');option.value=choice.componentId;familyPickerChoice.append(option)}
   familyPickerChoice.value='';
  }
  familyPickerField.hidden=!ready;familyPickerChoice.disabled=!ready||!operable;
  familyPickerCompare.disabled=!ready||!operable||!plan.choices.some(c=>c.componentId===familyPickerChoice.value);
  const selectedLabel=ready?plan.axes.map((axis,i)=>axis.label+': '+axis.values.find(v=>v.id===plan.source.coordinates[i]?.valueId)?.label).join(' · '):'';
  familyPickerStatus.textContent=familyPickerMessage||(!clean?familyPickerReasons['clean-instance-required']:ready?'Család: '+plan.familyName+' · jelenlegi: '+selectedLabel+(plan.slotRevision?'. Csak igazolt, egyedi szöveg-, hivatkozás- és asztali színhelyek őrizhetők meg.':'.')+' Külön összehasonlítás, majd megerősítés szükséges.':plan?familyPickerReasons[plan.reason]:'Töltsd be a kijelölt példányhoz tartozó aktív variánsokat.');
 }
 function refreshControls(){
  const context=ctx(),authorized=Boolean(scope)&&scopeOf(context)?.key===scope.key,operable=canOperate(context),value=currentDetail(),instance=selectedInstance(context);
  element.setAttribute('aria-busy',String(listLoading||detailLoading||busy));
  search.disabled=!authorized;refresh.disabled=!authorized||busy||listLoading;
  activeViewButton.disabled=archiveViewButton.disabled=!authorized||busy;
  activeViewButton.setAttribute('aria-pressed',String(!archiveView));archiveViewButton.setAttribute('aria-pressed',String(archiveView));
  captureBox.hidden=transferBox.hidden=archiveView;
  captureName.disabled=!authorized||busy;capture.disabled=archiveView||!operable||typeof onCapture!=='function'||!context.canCapture||!validName(captureName.value)||items.length>=MAX_ENTRIES;
  captureHint.textContent=context.canCapture?(context.captureNodeIds?.length>1?`${context.captureNodeIds.length} kijelölt elem menthető egy komponensként, új közös tárolóban. Az eredeti oldal változatlan.`:context.selection?.name?`Kijelölve: ${context.selection.name}`:'Kijelölt réteg menthető.'):(context.captureReason||'Válassz egy támogatott, nem zárolt, független réteget a vásznon.');
  const shortcutState=scope?(getShortcuts(scope)||{}):{};
  for(const node of list.querySelectorAll('button'))node.disabled=!authorized||busy||listLoading||(node.dataset.libraryFavoriteId&&(!shortcutState.ready||shortcutState.favoriteDisabled||shortcutState.busy||typeof onFavorite!=='function'));
  const usable=operable&&Boolean(value)&&value.archivedAt===null,archivedUsable=operable&&Boolean(value)&&value.archivedAt!==null;
  const compatible=Boolean(value&&(context.authoredRegistry?value.snapshot.version===2&&compareAuthoredBreakpointRegistries(value.snapshot.clipboard.registry,context.authoredRegistry).compatibleForTransfer:value.snapshot.version===1));
  copy.disabled=linked.disabled=!usable||!compatible||!context.canInsert||typeof onInsert!=='function';
  insertHint.textContent=usable&&!compatible?'A komponens töréspontjai eltérnek a megnyitott oldalétól.':context.canInsert?'A beszúrás az aktuális kijelölés céljához történik.':context.insertReason||'Válassz alkalmas beszúrási célt.';
  renameInput.disabled=!usable;rename.disabled=!usable||!validName(renameInput.value)||renameInput.value.trim()===value?.name;
  const variantError=alternativeNameError(value,variantName.value);
  variantName.disabled=!usable||items.length>=MAX_ENTRIES;
  variant.disabled=!usable||Boolean(variantError);
  variantHint.textContent=variantError||`A megnyitott ${value?.revision || 1}. verzióból új, 1. verziós komponens készül. A forrás és a meglévő példányok változatlanok; vászonkijelölés nem szükséges.`;
  replace.disabled=!usable||!context.canCapture||typeof onCapture!=='function';archive.disabled=!usable;restore.disabled=!archivedUsable;exportButton.disabled=!usable&&!archivedUsable;portableExport.disabled=!usable||value?.snapshot?.version===2;portableExport.hidden=portableHelp.hidden=archiveView;
  historyLoad.disabled=!(usable||archivedUsable)||value?.historyAvailable!==true;
  historyActions.hidden=!historyMatches(value);
  historyVersion.disabled=!(usable||archivedUsable)||!historyMatches(value)||!historyData?.items.some(item=>item.revision<value.revision);
  historyCompare.hidden=historyRestore.hidden=archiveView;
  historyCompare.disabled=!usable||historyVersion.disabled||!historySource();historyRestore.disabled=!usable||!historyPreviewMatches(value)||historyData?.remainingVersions===0;
  historyExport.disabled=historyVersion.disabled||!historySource();
  historyHint.textContent=value?.historyAvailable!==true?'A szerveroldali verzióelőzmény nincs aktiválva; a JSON-mentési pont elérhető marad.':historyMatches(value)?historyData.items.length?`Rögzített verziók: ${historyData.historyStart}–${historyData.currentRevision}. További verzióhelyek: ${historyData.remainingVersions} (a webhely teljes kvótája is érvényes).`: 'Ez a komponens az aktiválás előtti verzióból származik. A jelenlegi mentés lesz az első rögzített alapverzió a következő módosításkor.':'Töltsd be a rögzített, változtathatatlan verziók listáját. A jelenlegi mesterből külön JSON-mentés is készíthető.';
  if(pendingConfirm?.kind==='history-restore'&&(!historyPreviewMatches(value)||pendingConfirm.historyCompared!==historyCompared))clearConfirmation();
  checkpointExport.disabled=!usable&&!archivedUsable;checkpointFile.disabled=!usable;checkpointPreview.disabled=!usable||!checkpointMatches(value);checkpointRestore.disabled=!usable||!checkpointPreviewMatches(value);
  if(pendingConfirm?.kind==='checkpoint-restore'&&(!checkpointPreviewMatches(value)||pendingConfirm.checkpointCompared!==checkpointCompared))clearConfirmation();
  instanceBox.hidden=!instance;
  renderFamilyPicker(context,instance,operable);
  const sameEntry=Boolean(instance&&value?.id===instance.libraryId),newer=sameEntry&&value.revision>instance.revision;
  instanceText.textContent=instance?`Rögzített ${instance.revision}. verzió${instance.locallyModified?' · helyben módosítva':''}. A könyvtár nem írja felül automatikusan.`:'';
  const alternativeEntry=Boolean(instance&&value&&!sameEntry);
  instanceReason.textContent=instance?(sameEntry?(value.archivedAt!==null?'A forráskomponens archivált. A rögzített példány változatlanul megmarad.':newer?`A könyvtárban ${value.revision}. verzió érhető el.`:value.revision===instance.revision?'Ez a legújabb könyvtári verzió.':'A könyvtár régebbi verziót ad vissza.'):alternativeEntry?(value.archivedAt!==null?'Archivált komponensre nem cserélhető a példány.':`Másik mentett komponens: ${value.name} (${value.revision}. verzió). Összehasonlítás után csak a kijelölt példány cserélhető; a forrás és a többi példány változatlan.`):'Nyisd meg a forráskomponenst a verziók ellenőrzéséhez, vagy válassz másik aktív komponenst a kijelölt példány cseréjéhez.')+(instance.reason?` ${instance.reason}`:''):'';
  openInstance.disabled=!operable||!instance||detailLoading||!UUID.test(String(instance.libraryId||''));
  compare.disabled=!usable||!sameEntry||typeof onCompare!=='function';
  const comparedMatches=comparisonMatches(context,value,instance);
  if(!comparedMatches)clearSingleComparison();
  conflictCheck.disabled=!usable||!newer||!comparedMatches||!compared?.previewExpectation||!conflictControls.length||
    conflictControls.some(({select})=>!['local','master'].includes(select.value));
  for(const {select} of conflictControls)select.disabled=!usable||!newer||!comparedMatches;
  update.disabled=!usable||!newer||!comparedMatches||compared?.kind!=='update'||compared?.canRefresh!==true||!matchesExpectation(compared.expectation,context,value,instance)||!(instance?.canRefresh||instance?.canMerge)||typeof onUpdate!=='function';
  compareAlternative.hidden=!alternativeEntry||Boolean(familyIntent);switchAlternative.hidden=!alternativeEntry;
  compareAlternative.disabled=!usable||!alternativeEntry||Boolean(familyIntent)||typeof onCompareAlternative!=='function';
  switchAlternative.disabled=!usable||!alternativeEntry||!comparedMatches||compared?.kind!=='switch'||compared?.canSwitch!==true||!matchesExpectation(compared.expectation,context,value,instance)||(compared?.slotSelection?(!instance?.canMerge||typeof onSwitchFamilyOverride!=='function'):(!instance?.canRefresh||typeof onSwitch!=='function'))||context.selection?.locked===true;
  if((pendingConfirm?.kind==='switch'||pendingConfirm?.kind==='update')&&((pendingConfirm.kind==='switch'?switchAlternative.disabled:update.disabled)||!sameExpectation(pendingConfirm.expectation,compared?.expectation)))clearConfirmation();
  const selectedBatch=batchIds(context),batchCount=selectedBatch.length,batchCandidate=batchCount>=2&&batchCount<=COMPONENT_BATCH_REFRESH_LIMIT&&new Set(selectedBatch).size===batchCount;
  batchBox.hidden=batchCount<2||typeof onCompareBatch!=='function'||typeof onRefreshBatch!=='function';
  batchHint.textContent=batchCount>COMPONENT_BATCH_REFRESH_LIMIT?`Legfeljebb ${COMPONENT_BATCH_REFRESH_LIMIT} példány jelölhető ki.`:`${batchCount} kijelölt réteg. Válaszd ugyanazon aktív forráskomponens újabb verzióját. Csak változatlan, ellenőrizhető példányok frissíthetők; egyetlen tiltott példány esetén egyik sem változik.`;
  batchPreview.disabled=!usable||!batchCandidate||batchBox.hidden;
  // Retain a blocked comparison report so the user can see each reason;
  // a successful preview is invalidated as soon as its exact inputs change.
  if(batchCompared?.expectation&&!batchComparisonMatches(context,value))clearBatchComparison();
  batchApply.disabled=batchPreview.disabled||!batchCompared?.expectation;
  if(pendingConfirm?.kind==='batch-refresh'&&(pendingConfirm.batchCompared!==batchCompared||batchApply.disabled))clearConfirmation();
  detach.disabled=!operable||!instance||typeof onDetach!=='function'||context.selection?.locked===true;
  file.disabled=!authorized||busy;importButton.disabled=archiveView||!operable||!imported||items.length>=MAX_ENTRIES;
  confirmButton.disabled=!operable||!pendingConfirm;cancelButton.disabled=busy;
  usagePanel.refresh();
 }
 function resetScope(next){
  scopeGeneration++;listSequence++;detailSequence++;listAbort?.abort();detailAbort?.abort();mutationAbort?.abort();listAbort=detailAbort=mutationAbort=null;
  clearFamilyPicker();scope=next;archiveView=false;shortcutMode.value='all';items=[];selectedId=null;detail=null;loaded=false;listAvailable=false;listLoading=detailLoading=busy=false;
  search.value='';captureName.value='';renameInput.value='';variantName.value='';clearImport();clearHistory();clearCheckpoint();clearConfirmation();clearComparison();clearError();announce(next?'':'Válassz bejelentkezett fiókot és webhelyet.');
  renderList();renderDetail();
 }
 function refreshContext({load=true}={}){
  if(disposed)return;
  const context=ctx(),candidate=scopeOf(context),target=targetOf(context);
  if(blockedScopeKey&&candidate?.key!==blockedScopeKey)blockedScopeKey=null;
  const next=blockedScopeKey&&candidate?.key===blockedScopeKey?null:candidate;
  if(scope?.key!==next?.key){resetScope(next);contextTarget='';}
  if(contextTarget!==target){clearFamilyPicker();contextTarget=target;captureName.value=(context.captureName||context.selection?.name||'').slice(0,160);clearConfirmation();clearComparison();}
  refreshControls();familyLibrary.refresh();familySlots.refresh();
  if(load&&active&&scope&&!loaded&&!listLoading&&!busy)void loadList();
 }
 async function request(scopeAtStart,{detailId,mutation,signal,archived=archiveView,checkpoint=false,history=false,portable=false,sourceRevision=null,expectedRevision=null,families=false,familySlots=false,familySelection=null}={}){
  const params=new URLSearchParams({expectedOwnerId:scopeAtStart.ownerId,expectedSiteId:scopeAtStart.siteId});
  if(detailId)params.set('id',detailId);if(archived)params.set('archived','1');if(checkpoint)params.set('checkpoint','1');if(history)params.set('history','1');if(portable)params.set('portable','1');if(sourceRevision!==null)params.set('sourceRevision',String(sourceRevision));if(expectedRevision!==null)params.set('expectedRevision',String(expectedRevision));
  if(families)params.set('families','1');if(familySlots)params.set('familySlots','1');
  if(familySelection){params.set('familyId',familySelection.familyId);params.set('familyRevision',String(familySelection.catalogRevision));params.set('familySourceId',familySelection.source.componentId);params.set('familySourceRevision',String(familySelection.source.masterRevision));params.set('familyTargetRevision',String(familySelection.target.masterRevision));if(familySelection.slotRevision){params.set('familySlotRevision',String(familySelection.slotRevision));params.set('familyPinnedRevision',String(familySelection.source.pinnedRevision));}}
  const response=await fetcher(mutation?API:`${API}?${params}`,{credentials:'same-origin',cache:'no-store',signal,...(mutation?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...mutation,expectedOwnerId:scopeAtStart.ownerId,expectedSiteId:scopeAtStart.siteId})}:{})});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||payload?.ok!==true)throw new LibraryError(payload?.error?.code,response.status);
  return payload.data;
 }
 function invalidateScopeOnError(err){
  if(err.code==='COMPONENT_OWNER_CHANGED'||err.code==='COMPONENT_SITE_CHANGED'||err.status===401||err.status===403){
   // Do not display previously loaded sensitive data after auth or scope failure.
   blockedScopeKey=scope?.key||null;resetScope(null);showError(err.message);return true;
  }
  return false;
 }
 async function loadList({keepError=false,loadSelected=true}={}){
  if(disposed||!active||!scope||busy)return;
  clearFamilyPicker();clearConfirmation();clearComparison();listAbort?.abort();const abort=new AbortController();listAbort=abort;const sequence=++listSequence,s=scope,stamp=scopeGeneration;
  listLoading=true;renderList();refreshControls();if(!keepError)clearError();
  try{
   const payload=await request(s,{signal:abort.signal});
   if(!scopeValid(stamp,s.key)||sequence!==listSequence)return;
   if(!Array.isArray(payload?.items)||payload.items.length>(archiveView?MAX_ARCHIVED_ENTRIES:MAX_ENTRIES))throw new LibraryError('INVALID_RESPONSE',0);
   const next=payload.items.map(metadata);if(next.some(item=>(item.archivedAt!==null)!==archiveView))throw new LibraryError('INVALID_RESPONSE',0);
   if(new Set(next.map(item=>item.id)).size!==next.length)throw new LibraryError('INVALID_RESPONSE',0);
   items=next;loaded=listAvailable=true;
   if(selectedId&&!items.some(item=>item.id===selectedId)){detail=null;selectedId=null;clearConfirmation();clearComparison();renderDetail();}
   else if(selectedId&&loadSelected&&(detail?.revision!==items.find(item=>item.id===selectedId)?.revision||!detail))void selectEntry(selectedId,{keepError,allowDuringList:true});
   announce(`${items.length} ${archiveView?'archivált':'aktív'} komponens.`);
  }catch(err){
   if(!scopeValid(stamp,s.key)||sequence!==listSequence||err.name==='AbortError')return;
   if(invalidateScopeOnError(err))return;
   loaded=true;listAvailable=false;items=[];detail=null;selectedId=null;clearConfirmation();clearComparison();renderDetail();showError(err instanceof LibraryError?err.message:errors.COMPONENT_LIBRARY_UNAVAILABLE);announce('A lista betöltése sikertelen.');
  }finally{
   if(scopeValid(stamp,s.key)&&sequence===listSequence){listLoading=false;renderList();refreshControls();}
  }
 }
 async function selectEntry(id,{keepError=false,allowDuringList=false}={}){
  if(disposed||!active||!scope||busy||(!allowDuringList&&listLoading)||!UUID.test(String(id||'')))return;
  detailAbort?.abort();const abort=new AbortController();detailAbort=abort;const sequence=++detailSequence,s=scope,stamp=scopeGeneration;
  clearFamilyPicker();selectedId=id;detail=null;detailLoading=true;clearHistory();clearCheckpoint();clearConfirmation();clearComparison();if(!keepError)clearError();renderList();renderDetail();refreshControls();
  try{
   const payload=await request(s,{detailId:id,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||sequence!==detailSequence||selectedId!==id)return;
   detail=detailOf(payload,s.siteId,archiveView);if(detail.id!==id)throw new LibraryError('INVALID_RESPONSE',0);
   const idx=items.findIndex(item=>item.id===id);if(idx>=0)items[idx]=metadata(detail);
   announce(`${detail.name} · ${detail.revision}. verzió betöltve.`);
  }catch(err){
   if(!scopeValid(stamp,s.key)||sequence!==detailSequence||err.name==='AbortError')return;
   detail=null;if(invalidateScopeOnError(err))return;
   showError(err instanceof LibraryError?err.message:err.message||'A komponens nem tölthető be.');announce('A komponens betöltése sikertelen.');
   if(err.code==='COMPONENT_NOT_FOUND'){items=items.filter(item=>item.id!==id);selectedId=null;}
  }finally{
   if(scopeValid(stamp,s.key)&&sequence===detailSequence){detailLoading=false;renderList();renderDetail();refreshControls();}
  }
 }
 async function readFamilyPickerData(s,signal,dirty=false){
  const [catalog,masters,slotData]=await Promise.all([request(s,{families:true,archived:false,signal}),request(s,{archived:false,signal}),dirty?request(s,{familySlots:true,archived:false,signal}):null]);
  if(catalog?.siteId!==s.siteId||!isValidComponentFamilyRegistry(catalog.registry)||!Array.isArray(masters?.items)||masters.items.length>MAX_ENTRIES)throw new LibraryError('INVALID_RESPONSE',0);
  const next=masters.items.map(metadata);
  if(next.some(item=>item.archivedAt!==null)||new Set(next.map(item=>item.id)).size!==next.length)throw new LibraryError('INVALID_RESPONSE',0);
  if(dirty&&(slotData?.siteId!==s.siteId||!isValidComponentFamilySlots(slotData.registry)||!sameExpectation(slotData.catalog,catalog.registry)))throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
  return {registry:normalizeComponentFamilyRegistry(catalog.registry),items:next,slots:dirty?structuredClone(slotData.registry):null};
 }
 function verifyFamilySlotResponse(receipt,expected,s,entry,fresh){
  if(!expected.slotRevision||!receipt||!fresh.slots||receipt.familyId!==expected.familyId||receipt.catalogRevision!==expected.catalogRevision||receipt.slotRevision!==expected.slotRevision)throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
  const point=validateComponentCheckpoint(receipt.sourceCheckpoint,s.siteId,true);
  if(point.componentId!==expected.source.componentId||point.sourceRevision!==expected.source.pinnedRevision)throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
  const base={id:point.componentId,revision:point.sourceRevision,name:point.snapshot.name,archivedAt:null,snapshot:point.snapshot};
  const pairs=resolveComponentFamilySlotPairs(fresh.slots,fresh.registry,expected.familyId,base,entry,s.siteId);
  if(!pairs.length||!sameExpectation(pairs,receipt.pairs))throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
  const exact={familyId:expected.familyId,catalogRevision:expected.catalogRevision,slotRevision:expected.slotRevision,pairs,sourceCheckpoint:point};
  if(!sameExpectation(exact,receipt))throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
  return {receipt:exact,base};
 }
 function pickerRequestCurrent(stamp,s,key,abort,generation){return generation===familyPickerGeneration&&scopeValid(stamp,s.key)&&active&&!archiveView&&!abort.signal.aborted&&key===familyContextKey(ctx());}
 async function loadFamilyPicker(){
  const context=ctx(),s=scope,stamp=scopeGeneration,key=familyContextKey(context);
  if(familyPickerLoad.disabled||!s||!canOperate(context))return;
  clearFamilyPicker();clearConfirmation();clearComparison();clearError();const generation=familyPickerGeneration,abort=new AbortController();mutationAbort=abort;busy=true;familyPickerMessage='A családkatalógus és az aktív mesterek betöltése…';refreshControls();
  try{
   const fresh=await readFamilyPickerData(s,abort.signal,context.selection?.instance?.locallyModified===true);
   if(!pickerRequestCurrent(stamp,s,key,abort,generation))return;
   familyPicker={key,...fresh,plan:planComponentFamilySelection(fresh.registry,fresh.items,ctx().selection,fresh.slots)};familyPickerMessage='';
  }catch(err){
   if(pickerRequestCurrent(stamp,s,key,abort,generation)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){familyPickerMessage=err.message;showError(err.message)}
  }finally{if(scopeValid(stamp,s.key)){busy=false;if(key!==familyContextKey(ctx())||!active)clearFamilyPicker();refreshControls()}}
 }
 async function compareFamilyPicker(){
  const context=ctx(),s=scope,stamp=scopeGeneration,key=familyContextKey(context),expected=componentFamilySelectionExpectation(familyPicker?.plan,familyPickerChoice.value);
  if(familyPickerCompare.disabled||!s||!canOperate(context)||!expected||familyPicker?.key!==key)return;
  clearConfirmation();clearComparison();clearError();const generation=familyPickerGeneration,abort=new AbortController();mutationAbort=abort;busy=true;familyIntent={key,expectation:expected};familyPickerMessage='A kombináció és a célmester ellenőrzése…';refreshControls();
  try{
   const fresh=await readFamilyPickerData(s,abort.signal,Boolean(expected.slotRevision));
   if(!pickerRequestCurrent(stamp,s,key,abort,generation)||familyIntent?.expectation!==expected)return;
   if(!matchesComponentFamilySelectionExpectation(expected,fresh.registry,fresh.items,ctx().selection,fresh.slots))throw new LibraryError('COMPONENT_FAMILIES_CONFLICT',409);
   const payload=await request(s,{detailId:expected.target.componentId,archived:false,signal:abort.signal});
   if(!pickerRequestCurrent(stamp,s,key,abort,generation)||familyIntent?.expectation!==expected)return;
   const entry=detailOf(payload,s.siteId,false);
   if(entry.id!==expected.target.componentId||entry.revision!==expected.target.masterRevision)throw new LibraryError('COMPONENT_FAMILIES_CONFLICT',409);
   const preview=await request(s,{detailId:entry.id,archived:false,checkpoint:true,familySelection:expected,signal:abort.signal});
   if(!pickerRequestCurrent(stamp,s,key,abort,generation)||familyIntent?.expectation!==expected)return;
   const point=validateComponentCheckpoint(preview?.checkpoint,s.siteId,true);
   if(preview.id!==entry.id||preview.revision!==entry.revision||point.componentId!==entry.id||point.sourceRevision!==entry.revision||
     !sameExpectation(preview.familySelection,componentFamilyCheckpointReceipt(expected))||!sameExpectation(point.snapshot,entry.snapshot))throw new LibraryError('COMPONENT_FAMILIES_CONFLICT',409);
   const slotData=expected.slotRevision?verifyFamilySlotResponse(preview.familySlotSelection,expected,s,entry,fresh):null;
   // The preview and later confirmation independently use the authoritative
   // family+slot checkpoint gate; no await after this check before local comparison.
   items=fresh.items;selectedId=entry.id;detail=entry;clearHistory();clearCheckpoint();renderList();renderDetail();
   familyPicker={key,...fresh,plan:planComponentFamilySelection(fresh.registry,fresh.items,ctx().selection,fresh.slots)};
   familyPickerMessage='Kombináció összehasonlítva. A példány még változatlan; megerősítés szükséges.';
   busy=false;renderComparison('switch',entry,ctx(),selectedInstance(),slotData?.base,undefined,expected,slotData?.receipt);
   if(!compared?.canSwitch)familyPickerMessage='A kombináció nem alkalmazható a jelenlegi példányra. A helyi változtatások megmaradtak.';refreshControls();
   if(!switchAlternative.disabled)switchAlternative.focus({preventScroll:true});
  }catch(err){
   if(pickerRequestCurrent(stamp,s,key,abort,generation)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){familyPicker=null;clearComparison();clearConfirmation();familyPickerMessage=err.message;showError(err.message);}
  }finally{if(scopeValid(stamp,s.key)){busy=false;if(key!==familyContextKey(ctx())||!active)clearFamilyPicker();refreshControls()}}
 }
 familyPickerLoad.addEventListener('click',()=>void loadFamilyPicker());
 familyPickerChoice.addEventListener('change',()=>{clearConfirmation();clearComparison();familyPickerMessage='';refreshControls()});
 familyPickerCompare.addEventListener('click',()=>void compareFamilyPicker());
 function captureSnapshot(name){
  const context=ctx();if(!canOperate(context)||!context.canCapture||typeof onCapture!=='function'||!validName(name))throw new Error(context.captureReason||'A kijelölés most nem menthető komponensként.');
  const target=targetOf(context),scopeKey=scope.key;
  const snapshot=onCapture(name.trim());
  if(scope?.key!==scopeKey||target!==targetOf(ctx()))throw new Error('A kijelölés megváltozott; indítsd újra a mentést.');
  if(!object(snapshot))throw new Error('A kijelölés most nem menthető komponensként.');
  return validateStoredLibrarySnapshot({...snapshot,name:name.trim()},scope.siteId,true);
 }
 async function mutate(mutation,successMessage,{focusCreatedEntry=false,expectedHistoryName=null}={}){
  if(!canOperate())return;
  const s=scope,stamp=scopeGeneration,abort=new AbortController();mutationAbort=abort;busy=true;clearFamilyPicker();clearConfirmation();clearComparison();clearHistory();checkpointCompared=null;checkpointSummary.hidden=true;clearError();announce('Könyvtári módosítás mentése…');refreshControls();
  let conflict=false,removed=false,createdId=null;
  try{
   const data=await request(s,{mutation,signal:abort.signal});
   if(!scopeValid(stamp,s.key))return;
   if(mutation.action==='archive'){
    const archived=metadata(data);if(archived.id!==mutation.id||archived.revision!==mutation.expectedRevision+1||archived.archivedAt===null)throw new LibraryError('INVALID_RESPONSE',0);
    items=items.filter(item=>item.id!==archived.id);if(selectedId===archived.id){selectedId=null;detail=null;removed=true;}
   }else if(mutation.action==='restore'){
    const restored=detailOf(data,s.siteId);if(restored.id!==mutation.id||restored.revision!==mutation.expectedRevision+1)throw new LibraryError('INVALID_RESPONSE',0);
    items=items.filter(item=>item.id!==restored.id);if(selectedId===restored.id){selectedId=null;detail=null;removed=true;}
   }else{
    const current=detailOf(data,s.siteId);const idx=items.findIndex(item=>item.id===current.id);
    if(['create','portable-import'].includes(mutation.action)&&(idx>=0||current.id===selectedId||current.revision!==1||current.name!==(mutation.snapshot??mutation.manifest.snapshot).name))throw new LibraryError('INVALID_RESPONSE',0);
    if(mutation.action==='checkpoint-restore'&&(current.id!==mutation.id||current.revision!==mutation.expectedRevision+1||current.name!==mutation.checkpoint.snapshot.name||data.restoredFromRevision!==mutation.checkpoint.sourceRevision||JSON.stringify(current.snapshot)!==JSON.stringify(mutation.checkpoint.snapshot)))throw new LibraryError('INVALID_RESPONSE',0);
    if(mutation.action==='checkpoint-restore')clearCheckpoint();
    if(mutation.action==='history-restore'&&(current.id!==mutation.id||current.revision!==mutation.expectedRevision+1||current.name!==expectedHistoryName||data.restoredFromRevision!==mutation.sourceRevision||current.historyAvailable!==true))throw new LibraryError('INVALID_RESPONSE',0);
    if(idx<0)items.unshift(metadata(current));else items[idx]=metadata(current);
    detail=current;selectedId=current.id;if(['create','portable-import'].includes(mutation.action)){captureName.value='';clearImport();search.value='';}
    if(['create','portable-import'].includes(mutation.action)&&focusCreatedEntry)createdId=current.id;
   }
   announce(successMessage);renderList();renderDetail();
  }catch(err){
   if(!scopeValid(stamp,s.key)||err.name==='AbortError')return;
   if(invalidateScopeOnError(err))return;
   conflict=err.code==='COMPONENT_REVISION_CONFLICT'||err.code==='COMPONENT_NOT_FOUND';
   showError(err instanceof LibraryError?err.message:err.message||'A könyvtári módosítás nem sikerült.');announce('A könyvtári módosítás nem sikerült.');
  }finally{
   if(scopeValid(stamp,s.key)){busy=false;refreshControls();if(removed&&(document.activeElement===document.body||element.contains(document.activeElement)))activeViewButton.focus({preventScroll:true});if(createdId&&active&&(document.activeElement===document.body||element.contains(document.activeElement)))Array.from(list.querySelectorAll('button')).find(node=>node.dataset.libraryEntryId===createdId)?.focus({preventScroll:true});if(conflict)void loadList({keepError:true});}
  }
 }
 function ask(kind,text){
  if(!canOperate())return;
  const context=ctx(),value=currentDetail();const instance=selectedInstance(context);pendingConfirm={kind,target:targetOf(context),detailId:value?.id,revision:value?.revision,instanceLibraryId:instance?.libraryId,instanceRevision:instance?.revision,baseline:instance?.baseline,expectation:['switch','update'].includes(kind)?compared?.expectation:null,checkpointCompared:kind==='checkpoint-restore'?checkpointCompared:null,historyCompared:kind==='history-restore'?historyCompared:null,batchCompared:kind==='batch-refresh'?batchCompared:null,trigger:document.activeElement};
  confirmText.textContent=text;confirmButton.textContent={replace:'Új verzió mentése',archive:'Archiválás megerősítése',restore:'Visszaállítás megerősítése','checkpoint-restore':'Új könyvtári verzióként visszaállítás','history-restore':'Korábbi rögzített verzió visszaállítása','portable-export':'Hordozható fájl letöltése','batch-refresh':'Összes kijelölt példány frissítése',update:'Példány frissítése',switch:'Példány cseréjének megerősítése',detach:'Leválasztás megerősítése'}[kind];confirmBox.hidden=false;refreshControls();confirmButton.focus();
 }
 function localCommand(callback,args,caption){
  if(!canOperate()||typeof callback!=='function')return;
  const before=ctx(),stamp=scopeGeneration,s=scope;
  clearConfirmation();clearError();
  try{
   // Page Model commands are synchronous, and the parent revalidates the live
   // selection/target and flushes pending Inspector edits before committing.
   const result=callback(...args);
   if(result&&typeof result.then==='function')throw new Error('A szerkesztőművelet nem végezhető el aszinkron kijelölésen.');
   if(result===false)throw new Error('A szerkesztőművelet nem sikerült. Ellenőrizd az aktuális kijelölést.');
   if(scopeValid(stamp,s.key))announce(typeof result==='string'?result:caption);
  }catch(err){if(scopeValid(stamp,s.key))showError(err.message||'A szerkesztőművelet nem sikerült.');}
  finally{if(scopeValid(stamp,s.key)){refreshContext({load:false});if(targetOf(before)!==targetOf(ctx()))clearComparison();}}
 }
 function switchView(archived){
  if(disposed||!active||!scope||busy||archiveView===archived)return;
  archiveView=archived;listSequence++;detailSequence++;listAbort?.abort();detailAbort?.abort();listAbort=detailAbort=null;
  items=[];detail=null;selectedId=null;loaded=listAvailable=listLoading=detailLoading=false;
  clearConfirmation();clearComparison();clearError();renderList();renderDetail();refreshControls();void loadList();
 }
 activeViewButton.addEventListener('click',()=>switchView(false));archiveViewButton.addEventListener('click',()=>switchView(true));
 search.addEventListener('input',renderList);shortcutMode.addEventListener('change',renderList);refresh.addEventListener('click',()=>void loadList());captureName.addEventListener('input',refreshControls);renameInput.addEventListener('input',refreshControls);variantName.addEventListener('input',refreshControls);
 capture.addEventListener('click',()=>{try{void mutate({action:'create',snapshot:captureSnapshot(captureName.value)},'Komponens mentve a könyvtárba. Az oldal változatlan.')}catch(err){showError(err.message)}});
 variant.addEventListener('click',()=>{
  const value=currentDetail(),context=ctx();
  if(!canOperate(context)||!value||variant.disabled||alternativeNameError(value,variantName.value))return;
  try{
   const snapshot=createComponentAlternativeSnapshot(value.snapshot,variantName.value,scope.siteId);
   void mutate({action:'create',snapshot},'Független változat mentve. A forrás, a meglévő példányok és az oldal változatlanok.',{focusCreatedEntry:true});
  }catch(err){showError(err.message)}
 });
 rename.addEventListener('click',()=>{const value=currentDetail();if(!value||rename.disabled)return;void mutate({action:'rename',id:value.id,expectedRevision:value.revision,name:renameInput.value.trim()},'A komponens új neve és verziója mentve. A meglévő példányok változatlanok.');});
 replace.addEventListener('click',()=>{if(!replace.disabled)ask('replace','A jelenlegi kijelölésből új könyvtári verzió készül. A már beszúrt példányok változatlanok maradnak.')});
 archive.addEventListener('click',()=>{if(!archive.disabled)ask('archive','Archiválod ezt a könyvtári komponenst? Nem lesz beszúrható a könyvtárból, de a már beszúrt példányok megmaradnak.')});
 restore.addEventListener('click',()=>{if(!restore.disabled)ask('restore','Visszaállítod ezt az archivált komponenst az aktív könyvtárba új verzióként? A mentett tartalom és a példányok változatlanok maradnak.')});
 copy.addEventListener('click',()=>{const value=currentDetail();if(value&&!copy.disabled)localCommand(onInsert,[value,{linked:false}],'Külön példány beszúrva. Az oldal mentése és publikálása külön szükséges.');});
 linked.addEventListener('click',()=>{const value=currentDetail();if(value&&!linked.disabled)localCommand(onInsert,[value,{linked:true}],'Verzióhoz kötött példány beszúrva. Automatikus frissítés nincs; az oldal külön mentendő.');});
 openInstance.addEventListener('click',()=>{const instance=selectedInstance();if(instance&&!openInstance.disabled)void selectEntry(instance.libraryId)});
 async function loadMergeBase(s,value,revision,signal){
  const response=await request(s,{detailId:value.id,archived:false,checkpoint:true,sourceRevision:revision,expectedRevision:value.revision,signal});
  const point=validateComponentCheckpoint(response?.checkpoint,s.siteId,true);
  if(response.id!==value.id||response.revision!==value.revision||point.componentId!==value.id||point.sourceRevision!==revision)throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
  return {id:point.componentId,revision:point.sourceRevision,name:point.snapshot.name,archivedAt:null,snapshot:point.snapshot};
 }
 function runComparison(kind){
  const value=currentDetail(),context=ctx(),instance=selectedInstance(context),isSwitch=kind==='switch';
  if(!canOperate(context)||!value||!instance||(isSwitch?compareAlternative.disabled:compare.disabled))return;
  clearConfirmation();clearError();
  if(!isSwitch&&instance.canMerge&&instance.locallyModified&&value.revision>instance.revision){
   const s=scope,stamp=scopeGeneration,target=targetOf(context),abort=new AbortController();
   mutationAbort=abort;busy=true;clearSingleComparison();announce('A korábbi rögzített verzió beolvasása…');refreshControls();
   void (async()=>{
    try{
     const base=await loadMergeBase(s,value,instance.revision,abort.signal);
     const current=selectedInstance(),entry=currentDetail();
     if(!scopeValid(stamp,s.key)||!active||abort.signal.aborted||targetOf(ctx())!==target||entry?.id!==value.id||entry?.revision!==value.revision||current?.revision!==instance.revision||current?.baseline!==instance.baseline||!current.canMerge)return;
     busy=false;renderComparison(kind,entry,ctx(),current,base);
    }catch(err){if(scopeValid(stamp,s.key)&&!abort.signal.aborted&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){clearSingleComparison();showError(err.message);announce('A korábbi alapverzió nem ellenőrizhető; a helyi változtatások megmaradtak.');}}
    finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
   })();
   return;
  }
  renderComparison(kind,value,context,instance);
 }
 function renderConflictChoices(options){
  clearConflictChoices();
  if(!Array.isArray(options)||!options.length||options.length>COMPONENT_FIELD_CONFLICT_LIMIT||
    new Set(options.map(option=>option?.id)).size!==options.length||
    options.some(option=>!object(option)||typeof option.id!=='string'||!option.id||!['label','base','local','master'].every(key=>typeof option[key]==='string')))
    throw new Error('Az ütköző mezők listája nem ellenőrizhető.');
  for(const [index,option] of options.entries()){
   const box=el('section',undefined,'component-library-box');
   const description=note(`Alapverzió: ${option.base} · Helyi: ${option.local} · Mester: ${option.master}`);
   description.id=`componentLibraryConflictValue${index}`;
   const select=el('select');select.setAttribute('aria-label',`Ütközés ${index+1} feloldása`);select.setAttribute('aria-describedby',description.id);
   for(const [key,label] of [['','Válassz…'],['local','Helyi érték megtartása'],['master','Mester értékének átvétele']]){
    const choice=el('option',label);choice.value=key;select.append(choice);
   }
   select.value='';select.addEventListener('change',()=>{clearConfirmation();refreshControls()});
   box.append(el('strong',option.label),description,field('Megtartandó érték',select));conflictRows.append(box);conflictControls.push({id:option.id,select});
  }
  conflictBox.hidden=false;
 }
 function renderComparison(kind,value,context,instance,baseEntry,resolutions,familySelection=null,slotSelection=null){
  const isSwitch=kind==='switch';
  clearConflictChoices();
  compared={kind,target:targetOf(context),id:value.id,revision:value.revision,instanceLibraryId:instance.libraryId,instanceRevision:instance.revision,baseline:instance.baseline,locallyModified:instance.locallyModified,instanceCanRefresh:instance.canRefresh,instanceCanMerge:instance.canMerge,canRefresh:instance.canRefresh,baseEntry,familySelection,slotSelection};
  let additional='';try{const result=slotSelection?onCompareFamilyOverride?.(value,baseEntry,slotSelection.pairs):(isSwitch?onCompareAlternative:onCompare)?.(value,baseEntry,resolutions);
   if(!object(result)||typeof result.then==='function')throw new Error('A példány összehasonlítása nem ellenőrizhető.');
   const allowed=isSwitch?result.canSwitch===true:result.canRefresh===true;
   if(allowed&&!matchesExpectation(result.expectation,context,value,instance))throw new Error('Az összehasonlítás kijelölése vagy verziója megváltozott.');
   if(resolutions!==undefined&&(!allowed||!Array.isArray(result.expectation?.conflictResolutions)))throw new Error(result.reason||'A mezőütközések választásai nem ellenőrizhetők.');
   compared.canSwitch=isSwitch&&allowed;compared.expectation=allowed?structuredClone(result.expectation):null;
   compared.previewExpectation=!allowed&&matchesExpectation(result.expectation,context,value,instance)?structuredClone(result.expectation):null;
   if(object(result)){
   if(typeof result.canRefresh==='boolean')compared.canRefresh=result.canRefresh;
   if(Number.isSafeInteger(result.currentNodeCount)&&Number.isSafeInteger(result.latestNodeCount))additional+=` Jelenlegi elemek: ${result.currentNodeCount}; új verzió: ${result.latestNodeCount}.`;
   if(object(result.currentTypes)&&object(result.latestTypes)){const types=new Set([...Object.keys(result.currentTypes),...Object.keys(result.latestTypes)]);const changes=[...types].filter(type=>result.currentTypes[type]!==result.latestTypes[type]).map(type=>`${type}: ${result.currentTypes[type]||0} → ${result.latestTypes[type]||0}`);if(changes.length)additional+=` Elemtípusok: ${changes.join(', ')}.`;}
   const categories=[['Szerkezet',result.structureChanged],['Tartalom',result.contentChanged],['Stílus',result.styleChanged]].filter(([,changed])=>typeof changed==='boolean');
   if(categories.length)additional+=' Változások: '+categories.map(([label,changed])=>label+': '+(changed?'módosult':'azonos')).join(' · ')+'.';
   if(typeof result.reason==='string'&&result.reason)additional+=` ${result.reason}`;
   if(slotSelection&&Array.isArray(result.preservedTextSlots))additional+=' Megőrzött saját '+(result.preservedTextSlots.some(o=>['href','desktop-color','tablet-color','mobile-color','desktop-font-size','tablet-font-size','mobile-font-size','desktop-background-color','tablet-background-color','mobile-background-color','desktop-border-radius','tablet-border-radius','mobile-border-radius','desktop-font-weight','tablet-font-weight','mobile-font-weight','desktop-border-color','tablet-border-color','mobile-border-color','desktop-border-width','tablet-border-width','mobile-border-width','desktop-border-style','tablet-border-style','mobile-border-style'].includes(o.field))?'mezőhelyek':'szöveghelyek')+': '+result.preservedTextSlots.map(o=>o.name+(o.field==='href'?' (hivatkozás)':o.field==='desktop-color'?' (asztali szövegszín; a külön telefon/tablet színek megmaradnak, az örökölt szín követheti)':o.field==='tablet-color'?' (tablet szövegszín; a külön asztali/telefon színek megmaradnak, az örökölt szín követheti)':o.field==='mobile-color'?' (telefonos szövegszín; a külön asztali/tablet színek megmaradnak)':o.field==='desktop-font-size'?' (asztali betűméret; külön tablet/telefon méretek megmaradnak)':o.field==='tablet-font-size'?' (tablet betűméret; külön asztali/telefon méretek megmaradnak)':o.field==='mobile-font-size'?' (telefonos betűméret; külön asztali/tablet méretek megmaradnak)':o.field==='desktop-background-color'?' (asztali háttérszín; külön tablet/telefon értékek megmaradnak)':o.field==='tablet-background-color'?' (tablet háttérszín; külön asztali/telefon értékek megmaradnak)':o.field==='mobile-background-color'?' (telefonos háttérszín; külön asztali/tablet értékek megmaradnak)':o.field==='desktop-border-width'?' (asztali szegélyvastagság; külön tablet/telefon értékek megmaradnak)':o.field==='desktop-border-style'?' (asztali szegélystílus; külön tablet/telefon értékek megmaradnak)':o.field==='desktop-border-color'?' (asztali szegélyszín; külön tablet/telefon értékek megmaradnak)':o.field==='desktop-border-radius'?' (asztali lekerekítés; külön tablet/telefon értékek megmaradnak)':o.field==='tablet-border-width'?' (tablet szegélyvastagság; külön asztali/telefon értékek megmaradnak)':o.field==='tablet-border-style'?' (tablet szegélystílus; külön asztali/telefon értékek megmaradnak)':o.field==='tablet-border-color'?' (tablet szegélyszín; külön asztali/telefon értékek megmaradnak)':o.field==='tablet-border-radius'?' (tablet lekerekítés; külön asztali/telefon értékek megmaradnak)':o.field==='mobile-border-width'?' (telefonos szegélyvastagság; külön asztali/tablet értékek megmaradnak)':o.field==='mobile-border-style'?' (telefonos szegélystílus; külön asztali/tablet értékek megmaradnak)':o.field==='mobile-border-color'?' (telefonos szegélyszín; külön asztali/tablet értékek megmaradnak)':o.field==='mobile-border-radius'?' (telefonos lekerekítés; külön asztali/tablet értékek megmaradnak)':o.field==='desktop-font-weight'?' (asztali betűvastagság; külön tablet/telefon értékek megmaradnak)':o.field==='tablet-font-weight'?' (tablet betűvastagság; külön asztali/telefon értékek megmaradnak)':o.field==='mobile-font-weight'?' (telefonos betűvastagság; külön asztali/tablet értékek megmaradnak)':'')+' = '+(o.value.length>160?o.value.slice(0,160)+'…':o.value)).join(' · ')+'.';
   if(result.mergeSummary)additional+=` Megőrzött helyi mezők: ${result.mergeSummary.preserved}; mester változtatásai: ${result.mergeSummary.masterApplied}; azonos változtatások: ${result.mergeSummary.agreed}.`;
   if(result.structuralSummary){const s=result.structuralSummary;additional+=` Mester szerkezeti változásai: ${s.added} új, ${s.removed} törölt, ${s.reparented} áthelyezett elem, ${s.reorderedParents} újrarendezett szülő.`;}
   if(Number.isSafeInteger(result.conflictCount)&&result.conflictCount>0)additional+=` Ütköző mezők (${result.conflictCount}): ${(result.conflicts||[]).join(', ')}.`;
   if(result.resolutionSummary)additional+=` Kifejezett választások: ${result.resolutionSummary.local} helyi és ${result.resolutionSummary.master} mesterérték.`;
   if(!isSwitch&&!allowed&&compared.previewExpectation&&baseEntry&&Array.isArray(result.conflictOptions)&&result.conflictOptions.length===result.conflictCount)
    renderConflictChoices(result.conflictOptions);
  }}catch(err){clearComparison();showError(err.message);refreshControls();return;}
  comparison.textContent=`${isSwitch?`Jelenlegi példány: ${context.selection.name||'Kapcsolt példány'} (${instance.revision}. verzió) → másik komponens: ${value.name} (${value.revision}. verzió).`:`Rögzített verzió: ${instance.revision} → könyvtári verzió: ${value.revision}.`} Könyvtári elemek: ${Object.keys(value.snapshot.clipboard.nodes).length}. ${instance.locallyModified?(slotSelection?'A felsorolt saját szövegek megmaradnak a kifejezett váltásban.':'A példány helyi módosításokat tartalmaz; automatikus felülírás nem engedélyezett.'):'A példány nincs helyben módosítva.'}${additional}`;comparison.hidden=false;refreshControls();
 }
 conflictCheck.addEventListener('click',()=>{
  const context=ctx(),instance=selectedInstance(context),value=currentDetail(),record=compared;
  // Re-evaluate the *unresolved* original exact context before accepting
  // explicit choices; a same-baseline local edit invalidates the old preview.
  if(conflictCheck.disabled||!record?.previewExpectation||!value||!instance||!canOperate(context))return;
  if(!comparisonMatches(context,value,instance,record)){clearSingleComparison();clearConfirmation();showError('A mezőütközések időközben változtak. Hasonlítsd össze újra.');refreshControls();return;}
  const choices=conflictControls.map(({id,select})=>({id,choice:select.value}));
  if(choices.some(item=>!['local','master'].includes(item.choice)))return;
  clearConfirmation();clearError();renderComparison('update',value,context,instance,record.baseEntry,choices);
  if(compared?.canRefresh&&!update.disabled)update.focus({preventScroll:true});
 });
 batchPreview.addEventListener('click',()=>{
  const context=ctx(),value=currentDetail(),ids=[...batchIds(context)];if(batchPreview.disabled||!value||!canOperate(context))return;
  clearConfirmation();clearComparison();clearError();
  try{
   const result=onCompareBatch(value,ids);
   if(!object(result)||typeof result.then==='function'||typeof result.canRefresh!=='boolean'||!Array.isArray(result.items)||result.items.length!==ids.length||result.items.some((item,index)=>!object(item)||item.nodeId!==ids[index]))throw new Error('A kijelölt példányok összehasonlítása nem ellenőrizhető.');
   if(result.canRefresh&&(!object(result.expectation)||result.expectation.siteId!==context.siteId||result.expectation.pageId!==context.pageId||result.expectation.targetLibraryId!==value.id||result.expectation.targetRevision!==value.revision||!Array.isArray(result.expectation.sources)||result.expectation.sources.some((source,index)=>source.nodeId!==ids[index])||result.expectation.sources.length!==ids.length))throw new Error('Az összehasonlítás kijelölése vagy verziója megváltozott.');
   batchCompared={target:targetOf(context),id:value.id,revision:value.revision,expectation:result.canRefresh?structuredClone(result.expectation):null};
   for(const item of result.items){const li=el('li',undefined,'component-library-note');li.append(el('strong',`${item.name||'Réteg'} · ${item.revision??'–'}. → ${value.revision}. verzió`));
    const categories=[['szerkezet',item.structureChanged],['tartalom',item.contentChanged],['stílus',item.styleChanged]].filter(([,changed])=>typeof changed==='boolean');
    const changes=categories.length?` ${categories.map(([label,changed])=>`${label}: ${changed?'módosult':'azonos'}`).join(' · ')}.`:'';
    li.append(el('p',item.canRefresh?`Frissíthető. Elemek: ${item.currentNodeCount} → ${item.latestNodeCount}.${changes}`:item.reason||'Nem frissíthető.'));batchReport.append(li);}
   if(result.reason)batchReport.append(el('li',result.reason,'component-library-note'));
   batchReport.hidden=false;announce(result.canRefresh?'Minden kijelölt példány összehasonlítva. Külön megerősítés és friss szerverellenőrzés szükséges.':'A csoport nem frissíthető. Egyik példány sem változott.');
  }catch(err){clearBatchComparison();showError(err.message)}finally{refreshControls()}
 });
 batchApply.addEventListener('click',()=>{refreshControls();const value=currentDetail(),record=batchCompared;if(!batchApply.disabled&&value&&record)ask('batch-refresh',`${record.expectation.sources.length} kijelölt, változatlan példányt frissítesz a(z) ${value.name} ${value.revision}. verziójára. A művelet egy lépésben visszavonható, más példányok változatlanok; az oldal külön mentendő és publikálandó.`);});
 async function confirmBatch(value,record){
  const context=ctx(),s=scope,stamp=scopeGeneration,ids=[...batchIds(context)];if(!canOperate(context)||!s||!batchComparisonMatches(context,value,record))return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearError();announce('A könyvtári verzió és a függőségek újbóli szerverellenőrzése…');refreshControls();
  try{
   // Existing checkpoint endpoint checks active actor/site/session, validates
   // canonical bytes, live dependencies and exact registry revision. No write.
   const response=await request(s,{detailId:value.id,archived:false,checkpoint:true,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||!active||batchCompared!==record||record.target!==targetOf(ctx())||!batchComparisonMatches(ctx(),currentDetail(),record))return;
   const point=validateComponentCheckpoint(response?.checkpoint,s.siteId,true);
   if(response.id!==value.id||response.revision!==value.revision||point.componentId!==value.id||point.sourceRevision!==value.revision||point.snapshot.name!==value.name)throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   const fresh={...value,snapshot:point.snapshot},checked=onCompareBatch(fresh,ids);
   if(!checked?.canRefresh||!sameExpectation(checked.expectation,record.expectation))throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   // No await between the final context check and the synchronous local
   // command; its own admission checks the exact source/target expectation.
   busy=false;clearBatchComparison();localCommand(onRefreshBatch,[fresh,ids,record.expectation],`${ids.length} példány együtt frissítve. Az oldal mentése és publikálása külön szükséges.`);
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){clearBatchComparison();showError(err.message);announce('A csoportos frissítés megszakadt; egyik példány sem változott.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 }
 async function confirmSingle(value,record){
  const context=ctx(),instance=selectedInstance(context),s=scope,stamp=scopeGeneration;
  if(!canOperate(context)||!s||!record?.expectation||!comparisonMatches(context,value,instance,record))return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearError();announce('A könyvtári verzió és a függőségek újbóli szerverellenőrzése…');refreshControls();
  try{
   // Re-read the exact historical checkpoint before the current dependency
   // checkpoint. The final current read fences any intervening master change.
   const base=record.baseEntry&&!record.slotSelection?await loadMergeBase(s,value,record.instanceRevision,abort.signal):undefined;
   if(!scopeValid(stamp,s.key)||abort.signal.aborted||!active||compared!==record||record.target!==targetOf(ctx())||!comparisonMatches(ctx(),currentDetail(),selectedInstance(),record))return;
   const response=await request(s,{detailId:value.id,archived:false,checkpoint:true,signal:abort.signal,familySelection:record.familySelection});
   if(!scopeValid(stamp,s.key)||!active||compared!==record||record.target!==targetOf(ctx())||!comparisonMatches(ctx(),currentDetail(),selectedInstance(),record))return;
   if(record.familySelection&&!sameExpectation(response?.familySelection,componentFamilyCheckpointReceipt(record.familySelection)))throw new LibraryError('COMPONENT_FAMILIES_CONFLICT',409);
   const point=validateComponentCheckpoint(response?.checkpoint,s.siteId,true);
   if(response.id!==value.id||response.revision!==value.revision||point.componentId!==value.id||point.sourceRevision!==value.revision||point.snapshot.name!==value.name)
    throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   const fresh={...value,snapshot:point.snapshot},isSwitch=record.kind==='switch';
   if(record.slotSelection&&!sameExpectation(response?.familySlotSelection,record.slotSelection))throw new LibraryError('COMPONENT_FAMILY_SLOTS_CONFLICT',409);
   const checked=record.slotSelection?onCompareFamilyOverride?.(fresh,record.baseEntry,record.slotSelection.pairs):(isSwitch?onCompareAlternative:onCompare)?.(fresh,base,record.expectation.conflictResolutions);
   if(!(isSwitch?checked?.canSwitch:checked?.canRefresh)||!sameExpectation(checked.expectation,record.expectation))
    throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   // No await after the final checkpoint/expectation validation; the local
   // command receives exact source and target bytes and checks them again.
   busy=false;if(record.familySelection)clearFamilyPicker();clearSingleComparison();
   localCommand(record.slotSelection?onSwitchFamilyOverride:isSwitch?onSwitch:onUpdate,record.slotSelection?[fresh,record.expectation,record.baseEntry,record.slotSelection.pairs]:isSwitch?[fresh,record.expectation]:[fresh,record.expectation,base],record.slotSelection?'A felsorolt helyi szövegek megmaradtak; külön Save / Publish szükséges.':isSwitch?
    'A kijelölt példány a másik komponens verziójához kötve. Az oldal mentése és publikálása külön szükséges.':
    record.expectation.conflictResolutions?'Példány frissítve a kifejezett mezőválasztások szerint. Az oldal mentése és publikálása külön szükséges.':base?'Példány frissítve; a helyi módosítások megmaradtak. Az oldal mentése és publikálása külön szükséges.':'Példány frissítve. Az oldal mentése és publikálása külön szükséges.');
  }catch(err){
   if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){clearSingleComparison();if(record.familySelection){familyPicker=null;familyPickerMessage=err.message;}showError(err.message);announce('A példányművelet megszakadt; az oldal változatlan.');}
  }finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 }
 compare.addEventListener('click',()=>runComparison('update'));
 compareAlternative.addEventListener('click',()=>runComparison('switch'));
 switchAlternative.addEventListener('click',()=>{
  refreshControls();const value=currentDetail();
  if(!switchAlternative.disabled&&value)ask('switch',`A kijelölt példányt lecseréled erre: ${value.name}, ${value.revision}. verzió? A helye megmarad, de belső rétegei és könyvtári kapcsolata kicserélődnek. Más példányok nem változnak. A művelet visszavonható; külön Save / Publish szükséges.${compared?.slotSelection?' A felsorolt egyedi szöveg-, hivatkozás- és asztali színhelyek kifejezetten megmaradnak.':''}`);
 });
 update.addEventListener('click',()=>{if(!update.disabled)ask('update',compared?.expectation?.conflictResolutions?'A kiválasztott helyi vagy mesterértékekkel oldod fel a mezőütközéseket? A többi ütközésmentes helyi módosítás megmarad. A művelet visszavonható; külön Save / Publish szükséges.':compared?.baseEntry?'Egyesíted a mester ütközésmentes mező- és szerkezeti változásait a helyi módosítások megtartásával? A művelet visszavonható; külön Save / Publish szükséges.':'Frissíted a kijelölt példányt a megnyitott könyvtári verzióra? A művelet a Page Modelben történik; külön Save / Publish szükséges.')});
 detach.addEventListener('click',()=>{if(!detach.disabled)ask('detach','Leválasztod a kijelölt példányt a könyvtárról? Ez megtartja az összes réteget és vizuális beállítást, de megszünteti a verziókapcsolatot.')});
 cancelButton.addEventListener('click',()=>{clearConfirmation({restoreFocus:true});refreshControls()});
 confirmButton.addEventListener('click',()=>{
  const confirmation=pendingConfirm,context=ctx(),value=currentDetail(),instance=selectedInstance(context);refreshControls();
  if(!confirmation||!canOperate(context)||confirmation.target!==targetOf(context)||confirmation.detailId!==value?.id||confirmation.revision!==value?.revision||confirmation.instanceLibraryId!==instance?.libraryId||confirmation.instanceRevision!==instance?.revision||confirmation.baseline!==instance?.baseline){clearConfirmation();refreshControls();showError('A kijelölés vagy verzió megváltozott. Indítsd újra a műveletet.');return;}
  clearConfirmation();
  try{
   if(confirmation.kind==='portable-export'&&value&&!portableExport.disabled)void downloadPortable(value);
   else if(confirmation.kind==='archive'&&value)void mutate({action:'archive',id:value.id,expectedRevision:value.revision},'A komponens archiválva. A beszúrt példányok megmaradtak.');
   else if(confirmation.kind==='restore'&&value&&value.archivedAt!==null&&!restore.disabled)void mutate({action:'restore',id:value.id,expectedRevision:value.revision},'A komponens új aktív verzióként visszaállítva. Nyisd meg az Aktív listát. A meglévő példányok változatlanok.');
   else if(confirmation.kind==='history-restore'&&value&&historyPreviewMatches(value)&&confirmation.historyCompared===historyCompared&&!historyRestore.disabled){
    const source=historySource();void mutate({action:'history-restore',id:value.id,expectedRevision:value.revision,sourceRevision:source.revision,previewToken:historyCompared.previewToken},'A korábbi rögzített verzió új könyvtári verzióként visszaállítva. Az oldalak és a példányok nem változtak.',{expectedHistoryName:source.name});
   }
   else if(confirmation.kind==='checkpoint-restore'&&value&&checkpointPreviewMatches(value)&&confirmation.checkpointCompared===checkpointCompared){
    const {point}=checkpointDraft;void mutate({action:'checkpoint-restore',id:value.id,expectedRevision:value.revision,checkpoint:point,previewToken:checkpointCompared.previewToken},'A mentési pont új könyvtári verzióként visszaállítva. Az oldalak és a rögzített példányok nem változtak.');
   }
   else if(confirmation.kind==='replace'&&value)void mutate({action:'update',id:value.id,expectedRevision:value.revision,snapshot:captureSnapshot(value.name)},'Új könyvtári verzió mentve. Az oldal példányai nem változtak.');
   else if(confirmation.kind==='batch-refresh'&&value&&confirmation.batchCompared===batchCompared&&!batchApply.disabled)void confirmBatch(value,confirmation.batchCompared);
   else if(confirmation.kind==='update'&&value&&(instance?.canRefresh||instance?.canMerge)&&!update.disabled&&sameExpectation(confirmation.expectation,compared?.expectation))void confirmSingle(value,compared);
   else if(confirmation.kind==='switch'&&value&&(instance?.canRefresh||compared?.slotSelection&&instance?.canMerge)&&!switchAlternative.disabled&&sameExpectation(confirmation.expectation,compared?.expectation))void confirmSingle(value,compared);
   else if(confirmation.kind==='detach'&&instance&&!detach.disabled)localCommand(onDetach,[],'A kapcsolat leválasztva; a rétegek megmaradtak. Az oldal külön mentendő.');
   else showError('A művelet már nem érhető el ezen a kijelölésen.');
  }catch(err){showError(err.message)}finally{refreshControls()}
 });
 function renderHistory(data){
  historyList.replaceChildren();historyVersion.replaceChildren();
  const labels={baseline:'rögzített alapverzió',create:'létrehozás',change:'módosítás',archive:'archiválás',restore:'archívumból visszaállítás'};
  for(const item of data.items){const li=el('li');li.append(el('span',`${item.revision}. verzió · ${item.name}`),el('small',`${labels[item.captureKind]} · ${new Date(item.updatedAt).toLocaleDateString('hu-HU')}${item.revision===data.currentRevision?' · jelenlegi':''}`));historyList.append(li);
   if(item.revision<data.currentRevision){const option=el('option',`${item.revision}. verzió · ${item.name}`);option.value=String(item.revision);historyVersion.append(option);}}
  historyList.hidden=data.items.length===0;
 }
 historyLoad.addEventListener('click',async()=>{
  const value=currentDetail(),s=scope,stamp=scopeGeneration;if(historyLoad.disabled||!value||!s)return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearHistory();clearConfirmation();clearError();announce('Verzióelőzmények betöltése…');refreshControls();
  try{
   const response=await request(s,{detailId:value.id,history:true,archived:value.archivedAt!==null,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||currentDetail()?.id!==value.id||currentDetail()?.revision!==value.revision)return;
   historyData=validateComponentHistoryList(response,{siteId:s.siteId,componentId:value.id,currentRevision:value.revision});renderHistory(historyData);announce('A rögzített verzióelőzmények betöltve.');
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A verzióelőzmények betöltése sikertelen.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 });
 historyVersion.addEventListener('change',()=>{historyCompared=null;historySummary.hidden=true;clearConfirmation();refreshControls()});
 historyCompare.addEventListener('click',async()=>{
  const value=currentDetail(),source=historySource(),data=historyData,s=scope,stamp=scopeGeneration;if(historyCompare.disabled||!value||!source||!s)return;
  const abort=new AbortController();mutationAbort=abort;busy=true;historyCompared=null;historySummary.hidden=true;clearConfirmation();clearError();announce('Korábbi verzió ellenőrzése…');refreshControls();
  try{
   const preview=await request(s,{mutation:{action:'history-preview',id:value.id,expectedRevision:value.revision,sourceRevision:source.revision},signal:abort.signal});
   if(!scopeValid(stamp,s.key)||historyData!==data||!historyMatches(currentDetail())||historySource()?.revision!==source.revision)return;
   const diff=preview?.comparison,counts=preview?.dependencyCounts;
   if(preview.id!==value.id||preview.siteId!==s.siteId||preview.currentRevision!==value.revision||preview.sourceRevision!==source.revision||preview.sourceName!==source.name||preview.automaticPageChanges!==0||typeof preview.previewToken!=='string'||!/^[0-9a-f]{64}$/.test(preview.previewToken)||!object(diff)||diff.currentRevision!==value.revision||diff.sourceRevision!==source.revision||!['nameChanged','structureChanged','contentChanged','styleChanged'].every(key=>typeof diff[key]==='boolean')||![diff.currentNodeCount,diff.latestNodeCount,counts?.media,counts?.forms].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2000))throw new LibraryError('INVALID_RESPONSE',0);
   historyCompared={data,sourceRevision:source.revision,currentRevision:value.revision,previewToken:preview.previewToken};
   historySummary.textContent=`${value.revision}. → ${source.revision}. rögzített verzió, új ${value.revision+1}. verzióként. Elemek: ${diff.currentNodeCount} → ${diff.latestNodeCount}. Név: ${diff.nameChanged?'változik':'azonos'}; szerkezet: ${diff.structureChanged?'változik':'azonos'}; tartalom: ${diff.contentChanged?'változik':'azonos'}; stílus: ${diff.styleChanged?'változik':'azonos'}. Ellenőrzött média: ${counts.media}, űrlap: ${counts.forms}. Automatikusan módosított oldal vagy rögzített példány: 0.`;historySummary.hidden=false;announce('A korábbi verzió előnézete elkészült.');
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A korábbi verzió ellenőrzése sikertelen.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 });
 historyRestore.addEventListener('click',()=>{const value=currentDetail(),source=historySource();if(!historyRestore.disabled&&historyPreviewMatches(value)&&source)ask('history-restore',`A(z) ${value.name} könyvtári mester ${source.revision}. rögzített verzióját állítod vissza új ${value.revision+1}. verzióként. Minden régebbi verzió, az aktuális oldal, a publikált oldal és a már beszúrt példányok megmaradnak.`);});
 checkpointFile.addEventListener('change',async()=>{
  const chosen=checkpointFile.files?.[0],value=currentDetail(),s=scope,stamp=scopeGeneration,sequence=++checkpointSequence;checkpointDraft=checkpointCompared=null;checkpointSummary.hidden=true;clearConfirmation();clearError();refreshControls();
  if(!chosen||!s||!value||value.archivedAt!==null)return;
  try{
   if(chosen.size<1||chosen.size>COMPONENT_CHECKPOINT_MAX_BYTES)throw new Error('A mentési pont üres vagy túl nagy.');
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(await chosen.arrayBuffer()),point=validateComponentCheckpoint(JSON.parse(raw),s.siteId,true);
   if(!scopeValid(stamp,s.key)||sequence!==checkpointSequence||currentDetail()?.id!==value.id||currentDetail()?.revision!==value.revision)return;
   if(point.componentId!==value.id||point.sourceRevision>=value.revision)throw new Error('A megnyitott komponens régebbi mentési pontját válaszd.');
   checkpointDraft={id:value.id,revision:value.revision,scopeKey:s.key,point};checkpointSummary.textContent=`Kiválasztva: ${point.snapshot.name}, ${point.sourceRevision}. verzió. Ellenőrizd az összehasonlítást.`;checkpointSummary.hidden=false;
  }catch(err){if(scopeValid(stamp,s.key)&&sequence===checkpointSequence)showError(err.message||'A mentési pont nem olvasható.');}
  finally{if(scopeValid(stamp,s.key)&&sequence===checkpointSequence)refreshControls();}
 });
 checkpointPreview.addEventListener('click',async()=>{
  const value=currentDetail(),draft=checkpointDraft,s=scope,stamp=scopeGeneration;if(checkpointPreview.disabled||!s||!checkpointMatches(value))return;
  const abort=new AbortController();mutationAbort=abort;busy=true;checkpointCompared=null;clearConfirmation();clearError();checkpointSummary.hidden=true;announce('Mentési pont ellenőrzése…');refreshControls();
  try{
   const preview=await request(s,{mutation:{action:'checkpoint-preview',id:value.id,expectedRevision:value.revision,checkpoint:draft.point},signal:abort.signal});
   if(!scopeValid(stamp,s.key)||checkpointDraft!==draft||!checkpointMatches(currentDetail()))return;
   const diff=preview?.comparison,counts=preview?.dependencyCounts;
   if(preview.id!==value.id||preview.siteId!==s.siteId||preview.currentRevision!==value.revision||preview.sourceRevision!==draft.point.sourceRevision||preview.automaticPageChanges!==0||typeof preview.previewToken!=='string'||!/^[0-9a-f]{64}$/.test(preview.previewToken)||!object(diff)||diff.currentRevision!==value.revision||diff.sourceRevision!==draft.point.sourceRevision||!['nameChanged','structureChanged','contentChanged','styleChanged'].every(key=>typeof diff[key]==='boolean')||![diff.currentNodeCount,diff.latestNodeCount,counts?.media,counts?.forms].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2000))throw new LibraryError('INVALID_RESPONSE',0);
   checkpointCompared={draft,id:value.id,currentRevision:value.revision,previewToken:preview.previewToken};
   checkpointSummary.textContent=`${value.revision}. → ${draft.point.sourceRevision}. mentési pont, új ${value.revision+1}. verzióként. Elemek: ${diff.currentNodeCount} → ${diff.latestNodeCount}. Név: ${diff.nameChanged?'változik':'azonos'}; szerkezet: ${diff.structureChanged?'változik':'azonos'}; tartalom: ${diff.contentChanged?'változik':'azonos'}; stílus: ${diff.styleChanged?'változik':'azonos'}. Ellenőrzött média: ${counts.media}, űrlap: ${counts.forms}. Automatikusan módosított oldal vagy rögzített példány: 0.`;checkpointSummary.hidden=false;announce('A mentési pont előnézete elkészült.');
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A mentési pont ellenőrzése sikertelen.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 });
 checkpointRestore.addEventListener('click',()=>{const value=currentDetail();if(!checkpointRestore.disabled&&checkpointPreviewMatches(value))ask('checkpoint-restore',`A(z) ${value.name} jelenlegi könyvtári változata helyett a fájl ${checkpointDraft.point.sourceRevision}. verziójának tartalma lesz az új ${value.revision+1}. verzió. A meglévő példányok és a publikált oldal változatlanok. A jelenlegi mesterből nincs automatikus verzióelőzmény; előtte külön mentési pontot tölthetsz le.`);});
 function downloadCheckpoint(point){
  const blob=new Blob([JSON.stringify(point)],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=el('a');
  anchor.href=url;anchor.download=`komponens-${point.componentId.slice(0,8)}-v${point.sourceRevision}-mentesi-pont.json`;
  document.body.append(anchor);try{anchor.click()}finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 }
 historyExport.addEventListener('click',async()=>{
  const value=currentDetail(),source=historySource(),data=historyData,s=scope,stamp=scopeGeneration;
  if(historyExport.disabled||!value||!source||!s||!canOperate()||!historyMatches(value))return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearConfirmation();clearError();announce('A korábbi rögzített verzió mentési pontjának előkészítése…');refreshControls();
  try{
   const payload=await request(s,{detailId:value.id,checkpoint:true,archived:value.archivedAt!==null,sourceRevision:source.revision,expectedRevision:value.revision,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||!active||!historyMatches(currentDetail())||historyData!==data||historySource()?.revision!==source.revision)return;
   const point=validateComponentCheckpoint(payload?.checkpoint,s.siteId,true);
   if(payload.id!==value.id||payload.revision!==value.revision||point.componentId!==value.id||point.sourceRevision!==source.revision||point.snapshot.name!==source.name)
    throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   downloadCheckpoint(point);announce('A rögzített korábbi verzió mentési pontjának letöltése elindult. A könyvtár változatlan.');
  }catch(err){
   if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A korábbi verzió letöltése sikertelen.');}
  }finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 });
 checkpointExport.addEventListener('click',async()=>{
  const value=currentDetail(),s=scope,stamp=scopeGeneration;if(!value||!s||checkpointExport.disabled||!canOperate())return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearConfirmation();clearError();announce('Mentési pont előkészítése…');refreshControls();
  try{
   const payload=await request(s,{detailId:value.id,checkpoint:true,archived:value.archivedAt!==null,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||currentDetail()?.id!==value.id||currentDetail()?.revision!==value.revision)return;
   const point=validateComponentCheckpoint(payload.checkpoint,s.siteId,true);if(payload.id!==value.id||payload.revision!==value.revision||point.componentId!==value.id||point.sourceRevision!==value.revision||point.snapshot.name!==value.name)throw new LibraryError('COMPONENT_REVISION_CONFLICT',409);
   downloadCheckpoint(point);
   announce('A komponens mentési pontjának letöltése elindult.');
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A mentési pont letöltése sikertelen.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 });
 portableExport.addEventListener('click',()=>{
  const value=currentDetail(),s=scope;if(!value||!s||portableExport.disabled||!canOperate())return;
  try{createPortableComponentTransfer(value.snapshot,s.siteId);}catch(err){showError(err.message);return;}
  ask('portable-export',`A(z) ${value.name} (${value.revision}. verzió) hordozható másolatát töltöd le. A fájl másik webhelyre is importálható. Ellenőrizd a szerkesztett szöveget és neveket: az általad megadott személyes vagy üzleti információk szövegként megmaradnak. A fájl nem lesz nyilvános, és a forrás, oldal vagy példányok nem változnak.`);
 });
 async function downloadPortable(value){
  const s=scope,stamp=scopeGeneration;if(!s||!canOperate()||currentDetail()!==value)return;
  const abort=new AbortController();mutationAbort=abort;busy=true;clearError();announce('Hordozható fájl ellenőrzése…');refreshControls();
  try{
   const response=await request(s,{detailId:value.id,portable:true,archived:false,expectedRevision:value.revision,signal:abort.signal});
   if(!scopeValid(stamp,s.key)||currentDetail()?.id!==value.id||currentDetail()?.revision!==value.revision)return;
   const manifest=validatePortableComponentTransfer(response?.manifest);
   if(response.id!==value.id||response.revision!==value.revision||manifest.snapshot.name!==value.name||Object.keys(manifest.snapshot.clipboard.nodes).length!==Object.keys(value.snapshot.clipboard.nodes).length)throw new LibraryError('INVALID_RESPONSE',0);
   const data=JSON.stringify(manifest),blob=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=el('a');
   anchor.href=url;anchor.download=`${value.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)||'komponens'}-hordozhato.json`;
   document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   announce('Hordozható komponensfájl elkészült. Másik webhelyre új, független mesterként importálható.');
  }catch(err){if(scopeValid(stamp,s.key)&&err.name!=='AbortError'&&!invalidateScopeOnError(err)){showError(err.message);announce('A hordozható fájl letöltése sikertelen.');}}
  finally{if(scopeValid(stamp,s.key)){busy=false;refreshControls();}}
 }
 file.addEventListener('change',async()=>{
  const chosen=file.files?.[0],s=scope,stamp=scopeGeneration,sequence=++fileSequence;imported=null;clearConfirmation();refreshControls();clearError();
  if(!chosen||!s)return;
  if(chosen.size<1||chosen.size>PORTABLE_COMPONENT_TRANSFER_MAX_BYTES){showError('A JSON-fájl üres vagy meghaladja a 161 KB-os korlátot.');return;}
  try{
   const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(await chosen.arrayBuffer()));if(!scopeValid(stamp,s.key)||sequence!==fileSequence)return;
   if(parsed?.format==='sanci-editor-portable-component'){
    const manifest=validatePortableComponentTransfer(parsed);imported={kind:'portable',manifest};
    importHint.textContent=`Hordozható másolat: ${manifest.snapshot.name} · ${Object.keys(manifest.snapshot.clipboard.nodes).length} réteg. Az aktuális webhelyre új, független, 1. verziós mester készül; nincs forráskapcsolat, oldalmentés vagy publikálás.`;
   }else{
    const snapshot=validateStoredLibrarySnapshot(parsed,s.siteId,true);imported={kind:'site',snapshot};importHint.textContent=`Importálásra kész: ${snapshot.name}. Új könyvtári komponensként menthető.`;
   }
  }catch(err){if(scopeValid(stamp,s.key)&&sequence===fileSequence){imported=null;importHint.textContent='Nincs importálható fájl.';showError(err.message||'Érvénytelen JSON-fájl.');}}
  finally{if(scopeValid(stamp,s.key)&&sequence===fileSequence)refreshControls();}
 });
 importButton.addEventListener('click',()=>{
  if(!imported||importButton.disabled)return;
  if(imported.kind==='portable')void mutate({action:'portable-import',manifest:imported.manifest},'A hordozható fájlból új, független könyvtári komponens készült. Az oldal változatlan.',{focusCreatedEntry:true});
  else void mutate({action:'create',snapshot:imported.snapshot},'A JSON-fájlból új könyvtári komponens készült. Az oldal változatlan.');
 });
 exportButton.addEventListener('click',()=>{
  const value=currentDetail();if(!value||exportButton.disabled||!canOperate())return;
  const data=JSON.stringify(value.snapshot,null,0),blob=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=el('a');
  anchor.href=url;anchor.download=`${value.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)||'komponens'}-v${value.revision}.json`;
  document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);announce('Komponens JSON-export elkészült; kizárólag azonos webhelyen importálható.');
 });
 renderList();refreshContext({load:false});
 return {element,refreshContext,refreshShortcuts(){if(!disposed)renderList()},show(){if(disposed)return;const wasActive=active;active=true;refreshContext({load:false});if(scope&&!busy&&!listLoading&&(!wasActive||!loaded))void loadList();},hide(){active=false;clearFamilyPicker();clearConfirmation();clearComparison();refreshControls();familyLibrary.refresh();familySlots.refresh();},destroy(){disposed=true;active=false;usagePanel.destroy();familyLibrary.destroy();familySlots.destroy();resetScope(null);element.remove();}};
}
