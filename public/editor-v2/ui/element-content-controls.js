import {CONTENT_FIELDS,IMAGE_MIMES,AUTHORED_TABLE_LIMITS,normalizeContentField,normalizeElementContent,contentProperties,imageFocalPosition,getPublicationContentGuidance} from '../core/authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1&link-help-http=v1';
import {parseTableTsv,serializeTableTsv} from '../core/table-tsv.js?v=20261222-res013-font-registry-v2';
import {getProperty} from '../core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {MEDIA_ASSET_ID} from '../core/background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
export {IMAGE_MIMES};
const creatorMedia=globalThis.location?.pathname?.match(/^(\/creator\/[a-z0-9-]+)\/editor$/)?.[1];
const mediaApi=creatorMedia?creatorMedia+'/media':'/api/admin/media';

// Shared pure structure operations. The canonical authored field validator
// runs before and after each edit, including row/column and JSON-size limits.
const TABLE_DEFINITION=CONTENT_FIELDS.table.find(field=>field.key==='rows');
const tableActions=Object.freeze({
  'insert-row':{allowed:r=>r.length<AUTHORED_TABLE_LIMITS.rows,edit:(r,{row})=>{r.splice(row+1,0,Array(r[0].length).fill(''));return {row:row+1}}},
  'duplicate-row':{allowed:r=>r.length<AUTHORED_TABLE_LIMITS.rows,edit:(r,{row})=>{r.splice(row+1,0,[...r[row]]);return {row:row+1}}},
  'row-up':{allowed:(_,{row},header)=>row>(header?1:0),edit:(r,{row})=>{[r[row-1],r[row]]=[r[row],r[row-1]];return {row:row-1}}},
  'row-down':{allowed:(r,{row},header)=>row<r.length-1&&(!header||row>0),edit:(r,{row})=>{[r[row+1],r[row]]=[r[row],r[row+1]];return {row:row+1}}},
  'remove-row':{allowed:(r,{row},header)=>r.length>1&&(!header||row>0),edit:(r,{row})=>{r.splice(row,1)}},
  'insert-column':{allowed:r=>r[0].length<AUTHORED_TABLE_LIMITS.columns,edit:(r,{column})=>{r.forEach(row=>row.splice(column+1,0,''));return {column:column+1}}},
  'duplicate-column':{allowed:r=>r[0].length<AUTHORED_TABLE_LIMITS.columns,edit:(r,{column})=>{r.forEach(row=>row.splice(column+1,0,row[column]));return {column:column+1}}},
  'column-left':{allowed:(_,{column})=>column>0,edit:(r,{column})=>{r.forEach(row=>{[row[column-1],row[column]]=[row[column],row[column-1]]});return {column:column-1}}},
  'column-right':{allowed:(r,{column})=>column<r[0].length-1,edit:(r,{column})=>{r.forEach(row=>{[row[column+1],row[column]]=[row[column],row[column+1]]});return {column:column+1}}},
  'remove-column':{allowed:r=>r[0].length>1,edit:(r,{column})=>{r.forEach(row=>row.splice(column,1))}}
});
export function applyAuthoredTableOperation(rows,selection,action,header=false){
  const next=normalizeContentField(TABLE_DEFINITION,rows),row=selection?.row,column=selection?.column;
  if(!Object.hasOwn(tableActions,action)||!Number.isInteger(row)||row<0||row>=next.length||!Number.isInteger(column)||column<0||column>=next[0].length)return null;
  const operation=tableActions[action];if(!operation.allowed(next,selection,header===true))return null;
  const target=operation.edit(next,selection);
  return {rows:normalizeContentField(TABLE_DEFINITION,next),row:Math.min(target?.row??row,next.length-1),column:Math.min(target?.column??column,next[0].length-1)};
}

export function pageLinkPicker(pages,input){
  const select=document.createElement('select');select.className='content-page-picker';select.setAttribute('aria-label','Belső oldal kiválasztása');
  const empty=document.createElement('option');empty.value='';empty.textContent='Válassz belső oldalt…';select.append(empty);
  for(const page of pages||[]){if(!page.slug)continue;const option=document.createElement('option');option.value='/p/'+encodeURIComponent(page.isPublished?(page.publishedSlug||page.slug):page.slug);option.textContent=(page.title||page.slug)+(page.isPublished?'':' · még nincs publikálva');select.append(option)}
  select.value=[...select.options].some(option=>option.value===input.value)?input.value:'';
  input.addEventListener('input',()=>{select.value=[...select.options].some(option=>option.value===input.value)?input.value:''});
  select.onchange=()=>{if(select.value){input.value=select.value;input.dispatchEvent(new Event('input',{bubbles:true}))}};return select;
}
// Filters belong to the existing site-scoped resource API, not the Page Model.
const MEDIA_FILTERS=[
  {key:'folderId',group:'folders',label:'Mappa szűrő',empty:'Minden mappa'},
  {key:'tagId',group:'tags',label:'Címke szűrő',empty:'Minden címke'},
  {key:'collectionId',group:'collections',label:'Gyűjtemény szűrő',empty:'Minden gyűjtemény'}
];
async function loadMediaOrganization(){
  const response=await fetch(mediaApi+'?organization=1',{credentials:'same-origin',headers:{Accept:'application/json'}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||payload?.ok!==true||!MEDIA_FILTERS.every(({group})=>Array.isArray(payload.data?.[group])))throw new Error('A médiatár rendezési adatai nem tölthetők be.');
  return payload.data;
}
async function loadAssets(query='',before=null,mimes=[],filters={}){
  const url=new URL(mediaApi,location.origin);
  url.searchParams.set('limit','50');
  if(query)url.searchParams.set('q',query);
  if(before)url.searchParams.set('before',before);
  for(const {key} of MEDIA_FILTERS){if(filters[key])url.searchParams.set(key,filters[key]);}
  const families=[...new Set(mimes.map(mime=>mime.split('/')[0]))];
  if(families.length===1&&['image','audio','video'].includes(families[0]))url.searchParams.set('mime',families[0]);
  else if(mimes.length===1)url.searchParams.set('mime',mimes[0]);
  const response=await fetch(url,{credentials:'same-origin',headers:{Accept:'application/json'}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||payload?.ok!==true)throw new Error(payload?.error?.message||'A Médiatár nem érhető el.');
  return {assets:payload.data?.assets||[],nextCursor:payload.data?.nextCursor||null};
}
const selectionViews=new WeakMap();
// Persisted Page Models can predate the current field contracts or be repaired
// manually. Render only values that native controls can represent; never coerce
// arbitrary objects to strings while merely opening the Inspector.
const inspectorText=value=>typeof value==='string'?value:typeof value==='number'&&Number.isFinite(value)?String(value):'';
const inspectorRecord=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
// Synchronize a mounted picker view without invoking its PageModel callback.
export function setMediaAssetPickerSelection(picker,id){selectionViews.get(picker)?.(id);}
export function mediaAssetPicker(selectedId,onSelect,{disabled=false,mimes=[],selectedKind='image',ariaLabelledBy=null,ariaDescribedBy=null}={}){
  const root=document.createElement('div');root.className='editor-media-picker';
  if(ariaLabelledBy){root.setAttribute('role','group');root.setAttribute('aria-labelledby',ariaLabelledBy);}
  if(ariaDescribedBy)root.setAttribute('aria-describedby',ariaDescribedBy);
  const associateDescription=control=>{if(ariaDescribedBy)control.setAttribute('aria-describedby',ariaDescribedBy);return control;};
  const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');
  const current=document.createElement('div');current.className='editor-media-current';current.id='media-choices-'+crypto.randomUUID();current.setAttribute('role','region');current.setAttribute('aria-label','Médiatár találatok');
  const selection=document.createElement('div');selection.className='editor-media-selection';
  let selectionRevision=0;
  const unavailable=(preview,revision,message='A kiválasztott médiafájl nem érhető el. Válassz új fájlt, vagy távolítsd el a kapcsolatot.')=>{
    if(revision!==selectionRevision||selection.firstElementChild!==preview)return;
    selection.classList.add('is-unavailable');
    if(preview.tagName==='IMG')preview.alt='A kiválasztott kép nem érhető el.';
    else preview.setAttribute('aria-label','A kiválasztott médiafájl nem érhető el.');
    status.textContent=message;
  };
  const renderSelected=(id,asset=null)=>{
    const revision=++selectionRevision;
    retryUpload.hidden=true;retryFile=null;
    selection.replaceChildren();selection.classList.remove('is-unavailable');status.textContent='';if(!id)return;
    const mediaKind=asset?.mimeType==='application/octet-stream'&&selectedKind==='rive'?'rive':asset?.mimeType?.split('/')[0]||selectedKind;
    const isImage=mediaKind==='image';
    const kindLabel=asset?.mimeType==='application/json'||mediaKind==='animation'?'Lottie animáció':mediaKind==='rive'?'Rive állapotgép':asset?.mimeType==='font/woff2'||mediaKind==='font'?'betűtípus':asset?.mimeType==='text/vtt'||mediaKind==='text'?'felirat':mediaKind==='video'?'videó':mediaKind==='audio'?'hang':mediaKind==='image'?'kép':'médiafájl';
    const preview=document.createElement(isImage?'img':'span');preview.className='editor-media-selected';
    if(isImage){
      preview.src=mediaApi+'?id='+encodeURIComponent(id);preview.alt='Kiválasztott kép';
      // A draft can outlive an archived, deleted, or otherwise inaccessible
      // asset. Keep its recoverable ID visible, but explain why the preview is
      // empty and leave the explicit clear/reselect controls available.
      preview.addEventListener('error',()=>unavailable(preview,revision),{once:true});
    }
    else{
      preview.textContent=(mediaKind==='video'?'🎬 ':mediaKind==='audio'?'🔊 ':mediaKind==='font'?'🔤 ':'📎 ')+`Kiválasztott ${kindLabel}`;
      preview.setAttribute('aria-label',`Kiválasztott ${kindLabel}`);
      // Restored playable IDs do not create a media element in the Inspector.
      // Probe only authenticated object metadata so unavailable drafts get the
      // same repair affordance as image drafts without transferring the asset.
      const url=mediaApi+'?id='+encodeURIComponent(id);
      void fetch(url,{method:'HEAD',credentials:'same-origin'}).then(response=>{
        if(!response.ok)unavailable(preview,revision);
      }).catch(()=>unavailable(preview,revision,'A kiválasztott médiafájl állapota most nem ellenőrizhető. Válassz új fájlt, vagy próbáld újra később.'));
    }
    const clear=associateDescription(document.createElement('button'));clear.type='button';clear.textContent=kindLabel==='médiafájl'?'Médiafájl eltávolítása':kindLabel[0].toLocaleUpperCase('hu-HU')+kindLabel.slice(1)+' eltávolítása';clear.disabled=disabled;
    clear.onclick=()=>{if(onSelect('')===false)return;renderSelected('');status.textContent='A kiválasztott médiafájl eltávolítva.';if(root.isConnected)open.focus({preventScroll:true})};
    selection.append(preview,clear);
  };
  const upload=document.createElement('input');
  upload.type='file';
  const acceptsLottie=mimes.includes('application/json'),acceptsRive=mimes.includes('application/octet-stream'),archiveMime='application/zip+dotlottie';
  const storedMime=mime=>mime===archiveMime?'application/json':mime;
  upload.accept=[...(mimes.length?mimes:IMAGE_MIMES),...(acceptsLottie?['.json','.lottie',archiveMime]:[]),...(acceptsRive?['.riv']:[])].join(',');
  upload.setAttribute('aria-label','Feltöltés a saját médiatárba');
  upload.disabled=disabled;
  const uploadTools=document.createElement('div');uploadTools.className='editor-media-upload-tools';
  const uploadProgress=document.createElement('progress');uploadProgress.max=100;uploadProgress.value=0;uploadProgress.hidden=true;uploadProgress.setAttribute('aria-label','Médiafeltöltés előrehaladása');
  const cancelUpload=document.createElement('button');cancelUpload.type='button';cancelUpload.className='editor-media-upload-cancel';cancelUpload.textContent='Feltöltés megszakítása';cancelUpload.hidden=true;cancelUpload.disabled=disabled;
  const retryUpload=document.createElement('button');retryUpload.type='button';retryUpload.className='editor-media-upload-retry';retryUpload.textContent='Feltöltés újrapróbálása';retryUpload.title='Előbb ellenőrizd a Médiatárat; hálózati hiba esetén a fájl megérkezhetett.';retryUpload.hidden=true;retryUpload.disabled=disabled;
  uploadTools.append(uploadProgress,cancelUpload,retryUpload);
  let activeUpload=null,retryFile=null,retryRevision=0;
  const fileUploadMime=file=>{
    const accepted=mimes.length?mimes:IMAGE_MIMES;
    if(/\.lottie$/i.test(file.name))return acceptsLottie&&['',archiveMime,'application/zip','application/x-zip-compressed','application/octet-stream'].includes(file.type)?archiveMime:'';
    if(/\.riv$/i.test(file.name))return acceptsRive&&['','application/octet-stream'].includes(file.type)?'application/octet-stream':'';
    if(accepted.includes(file.type))return file.type;
    if(mimes.includes('application/json')&&/\.json$/i.test(file.name)&&['','application/octet-stream','text/plain'].includes(file.type))return 'application/json';
    return mimes.includes('text/vtt')&&/\.vtt$/i.test(file.name)&&['','application/octet-stream','text/plain'].includes(file.type)?'text/vtt':file.type;
  };
  const sendUpload=(file,revision,uploadMime)=>new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();let settled=false,lastAnnounced=0;
    const finish=(error,asset)=>{if(settled)return;settled=true;error?reject(error):resolve(asset)};
    xhr.open('POST',mediaApi+'?name='+encodeURIComponent(file.name));xhr.responseType='json';xhr.timeout=120000;
    if(uploadMime)xhr.setRequestHeader('Content-Type',uploadMime);
    xhr.upload.onprogress=event=>{
      if(activeUpload!==xhr||!event.lengthComputable||!event.total)return;
      const percent=Math.min(99,Math.floor(event.loaded/event.total*100));uploadProgress.value=percent;
      if(event.loaded>=event.total)status.textContent='A fájl elküldve; a Médiatár mentését ellenőrzöm…';
      else if(percent>=lastAnnounced+10){lastAnnounced=percent;status.textContent=`Feltöltés: ${percent}%`}
    };
    xhr.onload=()=>{
      const payload=xhr.response&&typeof xhr.response==='object'?xhr.response:null;
      if(xhr.status>=200&&xhr.status<300&&payload?.ok===true&&MEDIA_ASSET_ID.test(payload.data?.id)&&payload.data?.mimeType===storedMime(uploadMime)){uploadProgress.value=100;finish(null,payload.data);return}
      const error=new Error(payload?.error?.message||'A feltöltésre a szerver nem adott érvényes választ.');
      error.canRetry=xhr.status===0||![400,401,403,409,413,415].includes(xhr.status);finish(error);
    };
    xhr.onerror=()=>{const error=new Error('Hálózati hiba. Ellenőrizd a Médiatárat újrapróbálás előtt; lehet, hogy a fájl már megérkezett.');error.canRetry=true;finish(error)};
    xhr.ontimeout=()=>{const error=new Error('A feltöltés időtúllépés miatt megszakadt. Ellenőrizd a Médiatárat újrapróbálás előtt.');error.canRetry=true;finish(error)};
    xhr.onabort=()=>{const error=new Error('A feltöltést megszakítottad. Ellenőrizd a Médiatárat: a fájl a megszakítás előtt megérkezhetett.');error.cancelled=true;finish(error)};
    activeUpload=xhr;upload.disabled=true;cancelUpload.hidden=false;retryUpload.hidden=true;uploadProgress.hidden=false;uploadProgress.value=0;status.textContent='Feltöltés indítása…';
    try{xhr.send(file)}catch(error){finish(error)}
  });
  const startUpload=async(file,revision,uploadMime=fileUploadMime(file))=>{
    if(activeUpload||!file)return;
    retryFile=file;retryRevision=revision;upload.disabled=true;cancelUpload.hidden=false;retryUpload.hidden=true;uploadProgress.hidden=false;uploadProgress.value=0;
    let cancelled=false;
    try{
      const asset=await sendUpload(file,revision,uploadMime);
      retryFile=null;
      if(!root.isConnected||revision!==selectionRevision){status.textContent='A fájl feltöltődött a Médiatárba, de a mező közben megváltozott; válaszd ki a fájlt a Médiatárból.';return}
      if(onSelect(asset.id,asset)!==false){renderSelected(asset.id,asset);setOpen(false);status.textContent='Feltöltve: '+asset.name}
      else status.textContent='A fájl feltöltődött a Médiatárba, de ehhez a mezőhöz nem lett kiválasztva.';
    }catch(error){
      cancelled=Boolean(error?.cancelled);
      if(revision!==selectionRevision){retryFile=null;retryUpload.hidden=true;uploadProgress.hidden=true}
      else{
        status.textContent=error instanceof Error?error.message:'A feltöltés nem sikerült.';
        retryUpload.hidden=!error?.canRetry||Boolean(error?.cancelled);
        uploadProgress.hidden=true;
      }
    }finally{
      activeUpload=null;upload.disabled=disabled;cancelUpload.hidden=true;
      if(cancelled&&upload.isConnected)upload.focus({preventScroll:true});
    }
  };
  upload.onchange=()=>{
    const file=upload.files?.[0],revision=selectionRevision;upload.value='';
    if(!file||!creatorMedia||disabled)return;
    if(!file.size||file.size>4194304){retryFile=null;uploadProgress.hidden=true;retryUpload.hidden=true;status.textContent='Legfeljebb 4 MiB méretű fájlt válassz.';return}
    const uploadMime=fileUploadMime(file);
    if(!(mimes.length?mimes:IMAGE_MIMES).includes(storedMime(uploadMime))){retryFile=null;uploadProgress.hidden=true;retryUpload.hidden=true;status.textContent='Ehhez a mezőhöz más fájltípus szükséges.';return}
    if(uploadMime===archiveMime&&file.size>131072){retryFile=null;uploadProgress.hidden=true;retryUpload.hidden=true;status.textContent='A .lottie csomag legfeljebb 128 KiB lehet.';return}
    void startUpload(file,revision,uploadMime);
  };
  cancelUpload.onclick=()=>activeUpload?.abort();
  retryUpload.onclick=()=>{if(retryFile&&!activeUpload)void startUpload(retryFile,retryRevision)};
  const search=associateDescription(document.createElement('input'));search.type='search';search.placeholder='Keresés név vagy leírás alapján';search.setAttribute('aria-label','Keresés a Médiatárban');search.disabled=disabled;
  const open=associateDescription(document.createElement('button'));open.type='button';open.disabled=disabled;open.setAttribute('aria-controls',current.id);
  const more=associateDescription(document.createElement('button'));more.type='button';more.className='editor-media-more';more.textContent='További médiafájl betöltése';more.disabled=disabled;
  // Reuse the Admin Media Library's taxonomy GET/filter contract. Lazy loading
  // keeps ordinary asset opening just as cheap and avoids unnecessary reads for
  // every picker in large authored galleries and legacy documents.
  const filterDetails=document.createElement('details');filterDetails.className='editor-media-filters';
  const filterSummary=document.createElement('summary');filterSummary.textContent='Mappák, címkék és gyűjtemények szűrése';filterDetails.append(filterSummary);
  const filterControls=new Map();
  const filterStatus=document.createElement('p');filterStatus.className='content-field-help';filterStatus.setAttribute('aria-live','polite');
  const resetFilters=associateDescription(document.createElement('button'));resetFilters.type='button';resetFilters.textContent='Média szűrők törlése';resetFilters.disabled=true;
  const retryOrganization=associateDescription(document.createElement('button'));retryOrganization.type='button';retryOrganization.textContent='Rendezési adatok újrapróbálása';retryOrganization.hidden=true;retryOrganization.disabled=disabled;
  const option=(value,text)=>Object.assign(document.createElement('option'),{value,textContent:text});
  for(const {key,label,empty} of MEDIA_FILTERS){
    const field=document.createElement('label');field.className='field';field.append(document.createTextNode(label));
    const select=associateDescription(document.createElement('select'));select.setAttribute('aria-label',label);select.disabled=true;
    select.append(option('',empty));field.append(select);filterDetails.append(field);filterControls.set(key,select);
  }
  filterDetails.append(resetFilters,retryOrganization,filterStatus);
  const filterValues=()=>Object.fromEntries([...filterControls].map(([key,select])=>[key,select.value]));
  const updateFilterSummary=()=>{
    const active=Object.values(filterValues()).filter(Boolean).length;
    filterSummary.textContent='Mappák, címkék és gyűjtemények szűrése'+(active?` (${active} aktív)`: '');
    resetFilters.disabled=disabled||!active;
  };
  let organizationRequest=0,organizationLoaded=false;
  const refreshOrganization=async()=>{
    if(disabled||current.hidden||!filterDetails.open)return;
    const request=++organizationRequest;
    for(const select of filterControls.values())select.disabled=true;
    filterStatus.textContent='Mappák, címkék és gyűjtemények betöltése…';
    if(document.activeElement===retryOrganization)filterSummary.focus({preventScroll:true});
    retryOrganization.hidden=true;
    try{
      const taxonomy=await loadMediaOrganization();
      if(request!==organizationRequest||current.hidden||!root.isConnected)return;
      let missing=false;
      for(const {key,group,empty} of MEDIA_FILTERS){
        const select=filterControls.get(key),previous=select.value;
        const options=new Map();
        if(key==='folderId')options.set('root','Gyökér · mappa nélkül');
        for(const entry of taxonomy[group]){
          if(typeof entry?.id==='string'&&MEDIA_ASSET_ID.test(entry.id)&&typeof entry.name==='string'&&entry.name.trim())options.set(entry.id,entry.name);
        }
        select.replaceChildren(option('',empty),...[...options].map(([id,name])=>option(id,name)));
        // If a group disappeared since last opening, don't silently broaden a
        // filtered query. Keep the missing value until an explicit reset/reselect.
        if(previous&&!options.has(previous)){
          const unavailable=option(previous,'A korábbi szűrő már nem érhető el');unavailable.disabled=true;select.append(unavailable);missing=true;
        }
        select.value=previous;select.disabled=false;
      }
      organizationLoaded=true;updateFilterSummary();
      filterStatus.textContent=missing?'Egy korábbi szűrő már nem érhető el. Válassz másikat vagy töröld a szűrőket.':'A rendezési adatok betöltve.';
      if(missing)restartSearch();
    }catch(error){
      if(request!==organizationRequest||current.hidden||!root.isConnected)return;
      for(const select of filterControls.values())select.disabled=!organizationLoaded;
      filterStatus.textContent=error.message||'A médiatár rendezési adatai nem tölthetők be.';retryOrganization.hidden=false;
    }
  };
  let latestRequest=0,nextCursor=null,shown=0,timer;
  const setOpen=value=>{
    current.hidden=!value;search.hidden=!value;filterDetails.hidden=!value;more.hidden=!value||!nextCursor;
    open.setAttribute('aria-expanded',String(value));
    open.textContent=value?'Médiatár bezárása':'Médiatár megnyitása';
    if(!value){latestRequest++;organizationRequest++;clearTimeout(timer);current.setAttribute('aria-busy','false')}
    else if(filterDetails.open)void refreshOrganization();
  };
  const refresh=async(append=false)=>{
    const request=++latestRequest,query=search.value.trim(),before=append?nextCursor:null;
    if(append){if(!before)return;more.disabled=true}
    else{current.replaceChildren();shown=0;nextCursor=null;more.hidden=true}
    current.setAttribute('aria-busy','true');status.textContent=append?'További médiafájlok betöltése…':'Médiatár betöltése…';
    if([...filterControls.values()].some(select=>select.selectedOptions[0]?.disabled)){
      current.setAttribute('aria-busy','false');
      status.textContent='Egy kiválasztott szűrő már nem érhető el. Válassz másikat vagy töröld a szűrőket.';
      return;
    }
    try{
      const filters=filterValues(),filtered=Object.values(filters).some(Boolean);
      const {assets,nextCursor:cursor}=await loadAssets(query,before,mimes,filters);
      if(request!==latestRequest||current.hidden)return;
      let firstNewChoice=null,visibleCount=0;
      for(const asset of assets){
        if(mimes.length&&!mimes.includes(asset.mimeType))continue;
        const button=associateDescription(document.createElement('button'));button.type='button';button.className='editor-media-choice';button.disabled=disabled;
        button.setAttribute('aria-label',`${asset.name} kiválasztása`);
        const preview=!asset.mimeType||asset.mimeType.startsWith('image/')?document.createElement('img'):document.createElement('span');
        if(preview.tagName==='IMG'){preview.src=asset.previewUrl;preview.alt='';preview.loading='lazy'}else{preview.textContent=asset.mimeType==='application/json'?'◇':asset.mimeType?.startsWith('video/')?'🎬':'🔊';preview.setAttribute('aria-hidden','true')}
        const name=document.createElement('span');name.textContent=asset.name;button.append(preview,name);
        if(typeof asset.caption==='string'&&asset.caption.trim()){
          const caption=document.createElement('small');caption.className='editor-media-caption';caption.textContent=asset.caption.trim().slice(0,500);button.append(caption);
          button.setAttribute('aria-label',`${asset.name} kiválasztása · képaláírás: ${caption.textContent}`);
        }
        const consentLabels={granted:'rögzített hozzájárulás: megadva',pending:'rögzített hozzájárulás: függőben',revoked:'rögzített hozzájárulás: visszavonva',unknown:'hozzájárulás: nincs rögzítve'};
        const rightsParts=[];
        for(const [label,value] of [['Licenc',asset.license],['Jogtulajdonos',asset.rightsHolder],['Forrás',asset.sourceUrl]]){
          if(typeof value==='string'&&value.trim())rightsParts.push(`${label}: ${value.trim().slice(0,300)}`);
        }
        if(typeof asset.rightsConsentStatus==='string'&&consentLabels[asset.rightsConsentStatus])rightsParts.push(consentLabels[asset.rightsConsentStatus]);
        if(typeof asset.rightsExpiresOn==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(asset.rightsExpiresOn))rightsParts.push(`Jog lejárata: ${asset.rightsExpiresOn}`);
        if(rightsParts.length){
          const rights=document.createElement('small');rights.className='editor-media-rights';rights.id='media-rights-'+crypto.randomUUID();
          rights.textContent=rightsParts.join(' · ')+' · Nyilvántartott adat, nem ellenőrzés.';button.append(rights);
          const descriptions=[button.getAttribute('aria-describedby'),rights.id].filter(Boolean).join(' ');button.setAttribute('aria-describedby',descriptions);
        }
        button.onclick=()=>{if(onSelect(asset.id,asset)===false)return;renderSelected(asset.id,asset);setOpen(false);status.textContent=`Kiválasztva: ${asset.name}`;open.focus()};
        if(!firstNewChoice)firstNewChoice=button;
        current.append(button);visibleCount++;
      }
      shown+=visibleCount;nextCursor=cursor;more.hidden=!nextCursor;more.disabled=disabled;
      current.setAttribute('aria-busy','false');
      status.textContent=shown?`${shown} médiafájl betöltve${query?' a kereséshez':''}${filtered?' (szűrve)':''}`:
        filtered
          ?nextCursor?'Ezen az oldalon nincs a szűrőknek megfelelő médiafájl. Tölts be további fájlokat.':'Nincs a szűrőknek megfelelő médiafájl. Módosítsd vagy töröld a szűrőket.'
        :mimes.length
          ?nextCursor?'Ezen az oldalon nincs támogatott médiafájl. Tölts be további fájlokat.':'Nincs támogatott médiafájl. Tölts fel ilyen fájlt az Admin → Médiatár oldalon.'
          :nextCursor?'Ezen az oldalon nincs találat. Tölts be további fájlokat.':'Nincs találat. Tölts fel médiafájlt az Admin → Médiatár oldalon.';
      if(creatorMedia&&!shown&&!nextCursor&&!filtered&&!query)status.textContent="Válassz fájlt a feltöltéshez (legfeljebb 4 MiB).";
      // Newly appended tiles precede the "Load more" button in DOM order.
      // Move keyboard focus there even when this was the final page and
      // the previously focused pagination button becomes hidden.
      if(append)(firstNewChoice||more).focus({preventScroll:false});
    }catch(error){
      if(request!==latestRequest||current.hidden)return;
      current.setAttribute('aria-busy','false');
      more.hidden=!nextCursor;more.disabled=disabled;
      status.textContent=error.message||'A Médiatár betöltése nem sikerült.';
      if(append&&!more.hidden)more.focus({preventScroll:true});
    }
  };
  const restartSearch=(delay=0)=>{
    latestRequest++;clearTimeout(timer);nextCursor=null;more.hidden=true;
    if(current.hidden)return;
    current.replaceChildren();shown=0;current.setAttribute('aria-busy','true');status.textContent='Keresés…';
    // Old tiles and pagination are no longer selectable as soon as a query or
    // taxonomy filter changes, including during the text-search debounce.
    if(delay)timer=setTimeout(()=>refresh(),delay);else void refresh();
  };
  search.oninput=()=>restartSearch(220);
  for(const select of filterControls.values())select.onchange=()=>{updateFilterSummary();restartSearch();};
  filterDetails.addEventListener('toggle',()=>{if(filterDetails.open&&!filterDetails.hidden)void refreshOrganization();});
  resetFilters.onclick=()=>{for(const select of filterControls.values())select.value='';updateFilterSummary();filterSummary.focus({preventScroll:true});restartSearch();};
  retryOrganization.onclick=()=>refreshOrganization();
  open.onclick=()=>{const next=current.hidden;setOpen(next);if(next)refresh()};
  // Escape closes only this picker, preventing the global Editor shell from
  // closing the entire Inspector sheet or discarding a draft selection.
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||current.hidden)return;
    event.preventDefault();event.stopPropagation();setOpen(false);open.focus({preventScroll:true});
  });
  more.onclick=()=>refresh(true);
  renderSelected(selectedId);setOpen(false);root.append(selection,open,...(creatorMedia?[upload,uploadTools]:[]),search,filterDetails,current,more,status);
  selectionViews.set(root,id=>{renderSelected(id);setOpen(false);status.textContent=id?'Médiatár-kép kiválasztva.':'A Médiatár-kapcsolat eltávolítva.'});
  return root;
}
const selectedAlt=asset=>typeof asset?.altText==='string'?asset.altText.trim().slice(0,500):'';
const selectedCaption=asset=>typeof asset?.caption==='string'?asset.caption.trim().slice(0,500):'';
export function renderElementContentControls(node,{apply,pending,exclude=[],pages=[],pageNodes=null,resolveExternalField=null}){
  const root=document.createElement('section');root.className='element-content-controls';root.dataset.nodeId=node.id;
  const fail=document.createElement('p');fail.className='property-validation';fail.setAttribute('role','status');fail.id='content-validation-'+crypto.randomUUID();
  // A successful command mutates the Editor model, but validation failure may
  // replace it on rollback. Keep this mounted view's working values current
  // without writing into node.props or reconstructing focused text controls.
  const working=structuredClone(contentProperties(node));
  // Advice only: a draft may be saved while a visible authored node is incomplete.
  // Source of truth is the same pure requirement reader used by publication validation.
  const publicationNote=document.createElement('p');
  publicationNote.className='content-field-help editor-publication-warning';
  publicationNote.setAttribute('role','status');
  const currentPublicationGuidance=()=>getPublicationContentGuidance({...node,props:working},{pageNodes});
  const refreshPublicationNote=()=>{
    const guidance=currentPublicationGuidance();
    publicationNote.textContent=guidance?'Publikálás előtt: '+guidance.message:'';
    publicationNote.hidden=!guidance;
  };
  // The server and Inspector share both the message and the target property.
  // Do not reconstruct required-field conditions separately in this UI.
  const publicationTarget=()=>currentPublicationGuidance()?.fieldKey??null;
  const jump=document.createElement('button');
  jump.type='button';jump.className='editor-publication-jump';
  jump.textContent='Ugrás a mezőhöz';
  jump.hidden=true;
  const externalField=key=>typeof resolveExternalField==='function'?resolveExternalField(key):null;
  jump.onclick=()=>{
    const key=publicationTarget();
    const field=[...root.querySelectorAll('[data-content-key]')].find(el=>el.dataset.contentKey===key);
    const external=exclude.includes(key)?externalField(key):null;
    if(!field&&!external)return;
    if(field?.tagName==='DETAILS')field.open=true;
    const control=external||field?.querySelector('input:not([disabled]),textarea:not([disabled]),select:not([disabled]),button:not([disabled]),summary');
    (control||field)?.scrollIntoView({block:'nearest',behavior:'auto'});
    control?.focus({preventScroll:true});
  };
  const updateJump=()=>{
    const key=publicationTarget();
    const excluded=exclude.includes(key);
    const external=excluded?externalField(key):null;
    jump.hidden=publicationNote.hidden||!key||Boolean(node.locked)||(excluded&&(!external||!external.isConnected||external.disabled));
    for(const field of root.querySelectorAll('[data-content-key]')){
      field.classList.toggle('editor-publication-required',!publicationNote.hidden&&field.dataset.contentKey===key);
    }
    for(const excludedKey of exclude){
      externalField(excludedKey)?.closest('.field')?.classList.toggle(
        'editor-publication-required',!publicationNote.hidden&&key===excludedKey
      );
    }
  };
  // Initial update runs after the controls are mounted; refresh after edits.
  root.append(publicationNote,jump);
  let refreshTableTools=null;
  const write=(patch,options={})=>{
    // Validate the candidate through the same cross-field contract as the
    // command layer so rejected choices can explain the real prerequisite.
    normalizeElementContent({...node,props:{...working,...patch}},patch);
    const result=apply(patch,options);
    if(result===false)throw new Error('A módosítás nem alkalmazható.');
    Object.assign(working,structuredClone(patch));refreshPublicationNote();updateJump();
    if(Object.hasOwn(patch,'header'))refreshTableTools?.();
    return result;
  };
  const group=(fields,read,commit)=>{
    const views=new Map(),keys=new Set(fields.map(field=>field.key));
    const pairs=[['src','assetId'],['poster','posterAssetId']].filter(pair=>pair.every(key=>keys.has(key)));
    return {
      read,
      register:(key,update)=>views.set(key,update),
      save(key,value,typingGroup,asset,render=false){
        const patch={[key]:value},pair=pairs.find(pair=>pair.includes(key));
        if(pair)patch[pair.find(other=>other!==key)]='';
        const current=read(),alt=selectedAlt(asset),caption=selectedCaption(asset);
        const emptyAlt=current.alt==null||(typeof current.alt==='string'&&!current.alt.trim());
        if(key==='assetId'&&value&&alt&&keys.has('alt')&&!current.decorative&&emptyAlt)patch.alt=alt;
        const emptyCaption=current.caption==null||(typeof current.caption==='string'&&!current.caption.trim());
        if(key==='assetId'&&value&&caption&&keys.has('caption')&&emptyCaption)patch.caption=caption;
        const updates=Object.entries(patch).filter(([changed,next])=>changed!==key&&current[changed]!==next);
        const result=commit(patch,{typingGroup,render});
        if(result===false)throw new Error('A módosítás nem alkalmazható.');
        // Sync only companion fields after success. The active input keeps its
        // DOM node, caret, typing group and pending composition untouched.
        for(const [changed,next] of updates)views.get(changed)?.(next);
        return result;
      }
    };
  };
  const top=group(CONTENT_FIELDS[node.type]||[],()=>working,write);
  const route=(element,key)=>{
    element.dataset.inspectorCommand='content.properties.set';
    element.dataset.inspectorKey='props.'+key;
  };
  const control=(definition,value,save,register,path=definition.key,registerReady=()=>{},readValue=()=>value)=>{
    if(definition.type==='repeater'){
      const section=document.createElement('details');section.className='content-repeater content-nested-repeater content-schema-field';section.dataset.contentKey=definition.key;section.open=true;route(section,path);
      const summary=document.createElement('summary');summary.textContent=definition.label;section.append(summary);
      const current=()=>{const latest=readValue();return Array.isArray(latest)?latest:[]};
      const rows=current();
      const emptyItem=()=>Object.fromEntries((definition.itemFields||[]).filter(child=>child.defaultValue!==undefined).map(child=>[child.key,child.defaultValue]));
      const commitStructure=(next,focusRow)=>{
        if(node.locked)return;
        try{save(next,undefined,undefined,true);if(Number.isInteger(focusRow))requestAnimationFrame(()=>{
          const live=[...(root.querySelectorAll('.content-nested-repeater')||[])].find(el=>el.dataset.contentKey===definition.key);
          const row=live?.querySelectorAll(':scope > fieldset')[focusRow];
          row?.querySelector('button:not([disabled]),input:not([disabled]),select:not([disabled])')?.focus({preventScroll:true});
        });}catch(error){fail.textContent=error.message||'A képváltozat nem menthető.';}
      };
      rows.forEach((item,index)=>{
        const card=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=`${index+1}. változat`;card.append(legend);
        for(const child of definition.itemFields||[])card.append(control(child,item?.[child.key],(next,typingGroup,asset,render)=>{
          const updated=structuredClone(current());if(!updated[index])return false;
          updated[index]={...updated[index],[child.key]:next};return save(updated,typingGroup,asset,render);
        },()=>{},`${path}[].${child.key}`,()=>{},()=>current()[index]?.[child.key]));
        const actions=document.createElement('div');actions.className='content-repeater-actions';
        const remove=document.createElement('button');remove.type='button';remove.textContent='Eltávolítás';remove.setAttribute('aria-label',`${index+1}. változat eltávolítása`);remove.disabled=Boolean(node.locked);route(remove,path);remove.onclick=()=>{const next=structuredClone(current());if(!next[index])return;next.splice(index,1);commitStructure(next,Math.min(index,next.length-1));};actions.append(remove);card.append(actions);section.append(card);
      });
      const add=document.createElement('button');add.type='button';add.textContent=definition.label+' hozzáadása';add.disabled=Boolean(node.locked)||rows.length>=(definition.maxItems??40);route(add,path);add.onclick=()=>{const next=structuredClone(current());if(next.length>=(definition.maxItems??40))return;next.push(emptyItem());commitStructure(next,next.length-1);};section.append(add);return section;
    }
    const wrap=document.createElement('div');wrap.className='field content-schema-field';wrap.dataset.contentKey=definition.key;
    route(wrap,path);
    const property=definition.key==='href'&&['button','link'].includes(node.type)?getProperty('content.href'):null;
    if(property){wrap.dataset.propertyId=property.id;wrap.dataset.propertyCommand=property.command;wrap.dataset.propertyKey=property.key;}
    const label=document.createElement('span');label.textContent=definition.label;wrap.append(label);
    let input;
    if(definition.type==='select'){input=document.createElement('select');for(const [value,text] of Object.entries(definition.options)){const option=document.createElement('option');option.value=value;option.textContent=text;input.append(option)}input.value=inspectorText(value)||Object.keys(definition.options)[0]}
    else if(definition.type==='boolean'){input=document.createElement('input');input.type='checkbox';input.checked=value===true}
    else if(definition.type==='asset'){input=null}
    else {input=document.createElement(definition.type==='textarea'?'textarea':'input');if(input.tagName==='INPUT'){input.type=definition.type==='range'?'range':definition.type==='color'?'color':'text';if(definition.type==='range'){input.min=String(definition.min??0);input.max=String(definition.max??100);input.step=String(definition.step??1)}}input.value=inspectorText(value);if(definition.type!=='range')input.maxLength=definition.max||2048}
    if(definition.type==='asset'){
      label.id='content-media-label-'+crypto.randomUUID();
      const picker=mediaAssetPicker(typeof value==='string'?value:'',(id,asset)=>{try{save(id,undefined,asset);fail.textContent='';return true}catch(error){fail.textContent=error.message;return false}},{disabled:Boolean(node.locked),mimes:definition.mimes||IMAGE_MIMES,selectedKind:definition.selectedKind||'image',ariaLabelledBy:label.id,ariaDescribedBy:fail.id});
      register(next=>setMediaAssetPickerSelection(picker,next));wrap.append(picker);
      if(definition.help){const help=document.createElement('small');help.className='content-field-help';help.textContent=definition.help;wrap.append(help)}return wrap;
    }
    input.setAttribute('aria-label',definition.label);input.setAttribute('aria-describedby',fail.id);input.disabled=Boolean(node.locked);input.dataset.typingGroup=crypto.randomUUID();
    const rangeOutput=definition.type==='range'?document.createElement('output'):null,rangeUnit=definition.unit||'%';if(rangeOutput){rangeOutput.className='content-range-value';rangeOutput.value=String(input.value);rangeOutput.textContent=`${input.value}${rangeUnit}`;rangeOutput.setAttribute('aria-live','polite')}
    let committed=value,composing=false,dirty=false,compositionRevision=0;
    registerReady(()=>!composing&&!dirty);
    register(next=>{
      committed=next;dirty=false;compositionRevision++;composing=false;
      if(definition.type==='boolean')input.checked=next===true;else input.value=inspectorText(next);
      input.removeAttribute('aria-invalid');
    });
    const canCompose=input.tagName==='TEXTAREA'||(input.tagName==='INPUT'&&input.type==='text');
    const update=()=>{
      try{
        const next=normalizeContentField(definition,definition.type==='boolean'?input.checked:definition.type==='range'?input.valueAsNumber:input.value);
        // Clear an earlier validation error before command() runs: its
        // Inspector pending guard rejects edits while any field is invalid.
        input.removeAttribute('aria-invalid');fail.textContent='';
        dirty=false;
        save(next,input.dataset.typingGroup);
        committed=next;
        if(rangeOutput){rangeOutput.value=String(next);rangeOutput.textContent=`${next}${rangeUnit}`}
        return true;
      }catch(error){
        fail.textContent=error.message;
        if(['boolean','select','range'].includes(definition.type)){
          // A rejected discrete choice must not remain displayed as though it
          // were authored. Restore the last accepted value, but keep the
          // inline status message so the user knows why the choice was refused.
          dirty=false;
          if(definition.type==='boolean')input.checked=committed===true;
          else input.value=inspectorText(committed);
          input.removeAttribute('aria-invalid');
          if(rangeOutput){rangeOutput.value=String(committed);rangeOutput.textContent=`${committed}${rangeUnit}`}
        }else{
          dirty=true;input.setAttribute('aria-invalid','true');
        }
        return false;
      }
    };
    const flush=()=>!composing&&(!dirty||update());
    if(canCompose){
      input.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
      input.addEventListener('compositionend',()=>{
        dirty=true;const revision=compositionRevision;
        // Some Android IMEs deliver the confirmed replacement after
        // compositionend. Read the live value on the next animation frame;
        // never persist the unfinished phonetic/composition candidate.
        requestAnimationFrame(()=>{
          if(revision!==compositionRevision||!input.isConnected)return;
          composing=false;flush();
        });
      });
      input.addEventListener('input',event=>{
        dirty=true;
        if(event.isComposing||composing)return;
        flush();
      });
      input.addEventListener('blur',()=>{if(!composing)flush()});
    }else if(definition.type==='color'){input.addEventListener('input',update);input.addEventListener('change',()=>{if(input.value!==committed)update()});}
    else input.addEventListener(['select','boolean'].includes(definition.type)?'change':'input',update);
    input.addEventListener('focus',()=>pending(()=>!composing&&!root.querySelector('[aria-invalid="true"]')));
    input.addEventListener('keydown',event=>{
      if(event.key!=='Escape')return;
      event.stopPropagation();
      compositionRevision++;composing=false;dirty=false;
      input.value=inspectorText(committed);
      if(definition.type==='boolean')input.checked=committed===true;
      input.removeAttribute('aria-invalid');fail.textContent='';
    });
    wrap.append(input);if(rangeOutput)wrap.append(rangeOutput);if(definition.type==='url'){const picker=pageLinkPicker(pages,input);picker.disabled=Boolean(node.locked);wrap.append(picker)}if(definition.help){const help=document.createElement('small');help.className='content-field-help';help.textContent=definition.help;wrap.append(help)}return wrap;
  };
  for(const definition of CONTENT_FIELDS[node.type]||[]){
    if(exclude.includes(definition.key))continue;
    const save=(value,typingGroup,render=false)=>top.save(definition.key,value,typingGroup,undefined,render);
    if(definition.type==='repeater'){
      const section=document.createElement('details');section.className='content-repeater';section.dataset.contentKey=definition.key;section.open=true;
      route(section,definition.key);
      // Structural edits replace the Inspector DOM. Continue from the edited
      // row after the render, unless focus has moved to another live control.
      const currentRepeater=()=>{
        const inspector=document.getElementById('inspectorBody');
        const view=[...(inspector?.querySelectorAll('.element-content-controls')||[])]
          .find(el=>el.dataset.nodeId===node.id);
        return [...(view?.querySelectorAll('.content-repeater')||[])]
          .find(el=>el.dataset.contentKey===definition.key);
      };
      const restoreRowFocus=({rowIndex,preferredAction='',editField=false}={})=>{
        const current=currentRepeater();
        if(!current||current===section)return;
        requestAnimationFrame(()=>{
          if(document.activeElement!==document.body||!current.isConnected||currentRepeater()!==current||!current.open)return;
          const rows=[...current.querySelectorAll(':scope > fieldset')];
          const row=rows[Math.min(Math.max(0,rowIndex??0),rows.length-1)];
          const input=row?.querySelector('.content-schema-field input:not([disabled]),.content-schema-field textarea:not([disabled]),.content-schema-field select:not([disabled])');
          const buttons=[...(row?.querySelectorAll('.content-repeater-actions button:not([disabled])')||[])];
          const action=buttons.find(el=>el.textContent===preferredAction);
          const add=current.querySelector(':scope > button:last-child:not([disabled])');
          const target=editField?(input||action||buttons[0]||add):(action||buttons[0]||input||add);
          if(target&&target.getClientRects().length)target.focus({preventScroll:true});
        });
      };
      const structuralEdit=(button,change)=>{
        if(button.disabled||!section.isConnected)return;
        const keepFocus=document.activeElement===button;
        const next=structuredClone(Array.isArray(working[definition.key])?working[definition.key]:[]);
        try{
          const target=change(next);
          if(!target)return;
          save(next,null,true);
          if(keepFocus)restoreRowFocus(target);
        }catch(error){fail.textContent=error.message||'A módosítás nem alkalmazható.';}
      };
      const summary=document.createElement('summary');summary.textContent=definition.label;section.append(summary);
      const items=Array.isArray(working[definition.key])?working[definition.key]:[];
      const emptyItem=()=>Object.fromEntries((definition.itemFields||[]).filter(child=>child.defaultValue!==undefined).map(child=>[child.key,child.defaultValue]));
      items.forEach((item,index)=>{
        const rowValue=inspectorRecord(item);
        const crop=['gallery','carousel'].includes(node.type)?imageFocalPosition(rowValue):{};
        const card=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=`${index+1}. elem`;card.append(legend);
        const row=group(definition.itemFields,()=>inspectorRecord(working[definition.key]?.[index]),(patch,options)=>{
          const next=structuredClone(Array.isArray(working[definition.key])?working[definition.key]:items);next[index]={...inspectorRecord(next[index]),...patch};return save(next,options.typingGroup,options.render);
        });
        for(const child of definition.itemFields)card.append(control(child,Object.hasOwn(crop,child.key)?crop[child.key]:rowValue[child.key],(value,typingGroup,asset,render)=>row.save(child.key,value,typingGroup,asset,render),update=>row.register(child.key,update),`${definition.key}[].${child.key}`,()=>{},()=>row.read()[child.key]));
        const actions=document.createElement('div');actions.className='content-repeater-actions';
        const rowAction=(label,disabled,change)=>{
          const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-label',`${index+1}. elem: ${label}`);button.disabled=Boolean(node.locked)||disabled;
          route(button,definition.key);
          button.onclick=()=>structuralEdit(button,next=>index<next.length?change(next):null);
          actions.append(button);
        };
        for(const [label,offset] of [['Fel',-1],['Le',1],['Eltávolítás',0]]){
          rowAction(label,(offset<0&&index===0)||(offset>0&&index===items.length-1),next=>{
            if(offset&&(index+offset<0||index+offset>=next.length))return null;
            if(!offset)next.splice(index,1);else [next[index],next[index+offset]]=[next[index+offset],next[index]];
            return {rowIndex:offset?index+offset:Math.min(index,next.length-1),preferredAction:offset<0?'Le':offset>0?'Fel':'',editField:offset===0};
          });
        }
        // Insert beside the selected record instead of appending and moving it
        // repeatedly. Duplicate uses the existing record (including optional
        // asset IDs and unknown metadata), never writing or copying media bytes.
        for(const [label,duplicate] of [['Beszúrás alá',false],['Másolat alá',true]]){
          rowAction(label,items.length>=(definition.maxItems??40),next=>{
            if(next.length>=(definition.maxItems??40))return null;
            next.splice(index+1,0,duplicate?structuredClone(next[index]):emptyItem());
            return {rowIndex:index+1,editField:true};
          });
        }
        card.append(actions);section.append(card);
      });
      const itemLimit=definition.maxItems??40;
      const add=document.createElement('button');add.type='button';add.textContent=definition.label+' hozzáadása';add.disabled=Boolean(node.locked)||items.length>=itemLimit;
      route(add,definition.key);
      add.onclick=()=>structuralEdit(add,next=>{
        if(next.length>=itemLimit)return null;
        next.push(emptyItem());return {rowIndex:next.length-1,editField:true};
      });
      section.append(add);root.append(section);
    }else if(definition.type==='table'){
      const rows=Array.isArray(working[definition.key])?working[definition.key]:[];
      // A single selected-cell editor scales even to a 100 × 16 table without
      // mounting 1,600 textareas. All visual operations and the paste field use
      // exactly the same validated table property and undoable command path.
      const tools=document.createElement('details');tools.className='content-table-tools';tools.open=true;
      const summary=document.createElement('summary');summary.textContent='Táblázat vizuális szerkesztése';tools.append(summary);
      const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');tools.append(status);
      const selectors=document.createElement('div');selectors.className='content-repeater-actions';
      const makeSelector=label=>{
        const field=document.createElement('label');field.className='field';field.textContent=label;
        const select=document.createElement('select');select.setAttribute('aria-label',label);field.append(select);selectors.append(field);return select;
      };
      const rowSelect=makeSelector('Táblázat sora'),columnSelect=makeSelector('Táblázat oszlopa');
      tools.append(selectors);
      let selectedRow=0,selectedColumn=0;
      let syncTsv=()=>{},syncCell=()=>{},tsvReady=()=>true,cellReady=()=>true;
      const validRows=()=>{try{return normalizeContentField(definition,working[definition.key])}catch{return null}};
      const canChangeTable=()=>!node.locked&&tsvReady()&&cellReady()&&!root.querySelector('[aria-invalid="true"]');
      const ensureReady=()=>{
        if(canChangeTable())return;
        throw new Error('Előbb fejezd be vagy javítsd a megkezdett táblázatszerkesztést.');
      };
      const cell=control({key:'rows',label:'Kiválasztott cella',type:'textarea',max:AUTHORED_TABLE_LIMITS.cellCharacters},
        rows[0]?.[0],(value,typingGroup)=>{
          ensureReady();const current=validRows();if(!current?.[selectedRow])throw new Error('A táblázat szerkezete hibás.');
          current[selectedRow][selectedColumn]=value;
          const next=normalizeContentField(definition,current);save(next,typingGroup);
          syncTsv(serializeTableTsv(next));refreshTableTools({updateCell:false});
        },update=>{syncCell=update},'rows[][]',ready=>{cellReady=ready});
      // Inspector registry metadata remains on the canonical TSV field; this
      // additional display is an alternative view, not a second schema field.
      cell.classList.remove('content-schema-field');delete cell.dataset.contentKey;tools.append(cell);
      const cellInput=cell.querySelector('textarea');
      const actions=[];
      const operationGroup=title=>{
        const group=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=title;group.append(legend);
        const buttons=document.createElement('div');buttons.className='content-repeater-actions';group.append(buttons);tools.append(group);return buttons;
      };
      const rowActions=operationGroup('Sor műveletei'),columnActions=operationGroup('Oszlop műveletei');
      const hasHeader=()=>working.header===true;
      const selection=()=>({row:selectedRow,column:selectedColumn});
      const action=(parent,label,key)=>{
        const button=document.createElement('button');button.type='button';button.textContent=label;route(button,definition.key);
        actions.push({button,allowed:rows=>tableActions[key].allowed(rows,selection(),hasHeader())});parent.append(button);
        button.onclick=()=>{
          if(button.disabled||!tools.isConnected)return;
          try{
            ensureReady();const operation=applyAuthoredTableOperation(working[definition.key],selection(),key,hasHeader());
            if(!operation)return;
            save(operation.rows,null);selectedRow=operation.row;selectedColumn=operation.column;
            syncTsv(serializeTableTsv(operation.rows));refreshTableTools();fail.textContent='';
            // A successful operation can disable the focused button (for
            // example the 100th row). Keep the next reachable editing target.
            if(button.disabled&&document.activeElement===button)cellInput.focus({preventScroll:true});
          }catch(error){fail.textContent=error.message;}
        };
      };
      for(const [label,key] of [['Sor beszúrása alá','insert-row'],['Sor másolata alá','duplicate-row'],['Sor fel','row-up'],['Sor le','row-down'],['Sor törlése','remove-row']])action(rowActions,label,key);
      for(const [label,key] of [['Oszlop beszúrása utána','insert-column'],['Oszlop másolata utána','duplicate-column'],['Oszlop balra','column-left'],['Oszlop jobbra','column-right'],['Oszlop törlése','remove-column']])action(columnActions,label,key);
      const setOptions=(select,count,active,label)=>{
        select.replaceChildren(...Array.from({length:count},(_,index)=>Object.assign(document.createElement('option'),{value:String(index),textContent:label(index)})));
        if(count)select.value=String(active);
      };
      refreshTableTools=({updateCell=true}={})=>{
        const next=validRows(),available=Boolean(next)&&!node.locked;
        selectedRow=Math.max(0,Math.min(selectedRow,(next?.length??1)-1));selectedColumn=Math.max(0,Math.min(selectedColumn,(next?.[0]?.length??1)-1));
        setOptions(rowSelect,next?.length??0,selectedRow,i=>i===0&&hasHeader()?'1. sor (fejléc)':`${i+1}. sor`);
        setOptions(columnSelect,next?.[0]?.length??0,selectedColumn,i=>`${i+1}. oszlop`);
        rowSelect.disabled=columnSelect.disabled=cellInput.disabled=!available;
        if(updateCell){syncCell(next?.[selectedRow]?.[selectedColumn]??'');cellInput.dataset.typingGroup=crypto.randomUUID();}
        for(const {button,allowed} of actions)button.disabled=!available||!allowed(next);
        status.textContent=next?`${next.length} / ${AUTHORED_TABLE_LIMITS.rows} sor · ${next[0].length} / ${AUTHORED_TABLE_LIMITS.columns} oszlop. A kijelölt cella közvetlenül szerkeszthető.`:'A mentett táblázat szerkezete hibás. A szöveges táblázatmezőben javítható.';
      };
      const selectCell=()=>{
        try{ensureReady();selectedRow=Number(rowSelect.value);selectedColumn=Number(columnSelect.value);refreshTableTools();fail.textContent='';}
        catch(error){rowSelect.value=String(selectedRow);columnSelect.value=String(selectedColumn);fail.textContent=error.message;}
      };
      rowSelect.onchange=columnSelect.onchange=selectCell;
      // Retain the fully lossless bulk paste field for power users and valid
      // legacy content; updating it also refreshes the selected-cell controls.
      const note=document.createElement('p');note.className='content-field-help';note.textContent='Soronként egy sor, tabulátorral elválasztott cellák. Excelből másolt egyszerű táblázat is beilleszthető; az idézőjeles cellák tabulátort és sortörést is megőrizhetnek. A cellák szöveget tárolnak, képletek nem futnak.';
      const bulk=control({...definition,type:'textarea'},serializeTableTsv(rows),(value,typingGroup)=>{
        const next=normalizeContentField(definition,parseTableTsv(value));ensureReady();save(next,typingGroup);refreshTableTools();
      },update=>{syncTsv=update;top.register(definition.key,update)},'rows[][]',ready=>{tsvReady=ready});
      root.append(tools,note,bulk);refreshTableTools();
    }else root.append(control(definition,working[definition.key],(value,typingGroup,asset)=>top.save(definition.key,value,typingGroup,asset),update=>top.register(definition.key,update)));
  }
  root.addEventListener('editor:external-content-updated',event=>{
    const detail=event.detail;
    if(detail?.nodeId!==node.id||!exclude.includes(detail.key))return;
    // The PageModel command has already succeeded; the event is display-only.
    working[detail.key]=detail.value;
    refreshPublicationNote();updateJump();
  });
  root.append(fail);refreshPublicationNote();updateJump();return root;
}
