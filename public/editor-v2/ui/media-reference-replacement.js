import {listMediaReferenceSources,scanMediaReferenceReplacement} from '../core/media-reference-replacement.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {mediaAssetPicker} from './element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1';
import {MEDIA_ASSET_ID} from '../core/background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {describeMediaReferenceNavigation,resolveMediaReferenceNavigation} from '../core/media-reference-navigation.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';

// A single page-scoped, explicitly confirmed change; the canonical command is
// supplied by the editor. Opening, listing, verifying and cancelling do not
// save, publish, or mutate media rows. The normal picker can load previews;
// the final verification itself is an authenticated metadata-only HEAD.
export function renderMediaReferenceReplacement({getDocument,getAccountScope,getSelection=()=>[],onApply,onNavigate}){
  const element=document.createElement('details');element.className='layer-authoring-tools page-media-reference-replacement';
  const summary=document.createElement('summary');summary.textContent='Média-hivatkozások cseréje';
  const guidance=document.createElement('p');guidance.className='content-field-help';guidance.textContent='Válaszd ki, hogy az összes oldalbeli vagy csak a kijelölt rétegek média-hivatkozásait cserélje. A módosítás egyetlen visszavonható piszkozatművelet; más oldal, a Médiatár és a publikált változat nem változik.';
  const filterLabel=document.createElement('label');filterLabel.className='field';
  const filter=document.createElement('input');filter.type='search';filter.maxLength=160;filter.autocomplete='off';
  filter.placeholder='Réteg, mező, azonosító – akár ékezet nélkül';
  filterLabel.append('Médiaforrás keresése',filter);
  const count=document.createElement('p');count.className='content-field-help';count.setAttribute('aria-live','polite');
  const scopeLabel=document.createElement('label');scopeLabel.className='field';scopeLabel.append(document.createTextNode('Csere hatóköre'));
  const scopeSelect=document.createElement('select');scopeSelect.setAttribute('aria-label','Média-hivatkozás csere hatóköre');
  for(const [value,text] of [['page','Az összes hivatkozás ezen az oldalon'],['selection','Csak a kijelölt rétegek']]){const item=document.createElement('option');item.value=value;item.textContent=text;scopeSelect.append(item)}
  scopeLabel.append(scopeSelect);
  const sourceLabel=document.createElement('label');sourceLabel.className='field';sourceLabel.append(document.createTextNode('Cserélendő médiaazonosító'));
  const source=document.createElement('select');source.setAttribute('aria-label','Cserélendő médiaazonosító');sourceLabel.append(source);
  const impact=document.createElement('ul');impact.className='content-field-help';impact.setAttribute('aria-label','Érintett média-hivatkozások');
  const pickerHost=document.createElement('div');pickerHost.className='page-media-replacement-picker';
  const replacementPreview=document.createElement('p');replacementPreview.className='content-field-help media-reference-preview';replacementPreview.setAttribute('aria-live','polite');replacementPreview.hidden=true;
  const confirmLabel=document.createElement('label');confirmLabel.className='field';
  const confirmed=document.createElement('input');confirmed.type='checkbox';confirmLabel.append(confirmed,document.createTextNode(' A felsorolt hivatkozásokat cserélem ki a jelenlegi piszkozatban.'));
  const apply=document.createElement('button');apply.type='button';apply.textContent='Hivatkozások cseréje a piszkozatban';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Ellenőrzés megszakítása';
  let verification=null;
  const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');status.dataset.mediaReplacementStatus='';
  element.append(summary,guidance,filterLabel,count,scopeLabel,sourceLabel,impact,pickerHost,replacementPreview,confirmLabel,apply,cancel,status);
  let report=null,plan=null,chosen=null,scope=null,lastDocument=null,lastRevision=null,lastPageRevision=null,disposed=false,busy=false,generation=0,pickerFamily=null,navigationButtons=[];
  const option=(value,text)=>Object.assign(document.createElement('option'),{value,textContent:text});
  const currentScope=()=>{
    const document=getDocument?.(),account=getAccountScope?.();
    const pageId=document?.activePageId,siteId=document?.siteId;
    if(typeof account!=='string'||!account||typeof siteId!=='string'||!siteId||typeof pageId!=='string'||!pageId)return null;
    return JSON.stringify([account,siteId,pageId,scopeSelect.value,scopeSelect.value==='selection'?selectedIds():null]);
  };
  const sameExpected=(a,b)=>a&&b&&Object.entries(a).every(([key,value])=>Array.isArray(value)?JSON.stringify(b[key])===JSON.stringify(value):b[key]===value);
  const selectedIds=()=>scopeSelect.value==='selection'?[...new Set((Array.isArray(getSelection?.())?getSelection():[]).filter(id=>typeof id==='string'))].sort():null;
  function sync(){
    filter.disabled=busy||!report?.complete||!report.sources.length;
    source.disabled=filter.disabled||source.options.length<2;
    cancel.hidden=!verification;
    pickerHost.inert=busy;
    confirmed.disabled=busy||!plan?.eligible||!chosen;
    apply.disabled=busy||!plan?.eligible||!chosen||!confirmed.checked;
    for(const button of navigationButtons)button.disabled=busy||!scope;
    replacementPreview.hidden=!plan?.eligible||!chosen;
    replacementPreview.textContent=replacementPreview.hidden?'':`Csere előnézete: ${plan.id} → ${chosen.name||chosen.id} (${chosen.id}); ${plan.references.length} hely ${new Set(plan.references.map(ref=>ref.nodeId)).size} elemen, csak ebben a piszkozatban.`;
    element.setAttribute('aria-busy',String(busy));
  }
  function showPlan({preserveChoice=false}={}){
    plan=report?.sources.find(item=>item.id===source.value)||null;
    confirmed.checked=false;impact.replaceChildren();navigationButtons=[];
    if(plan){
      for(const entry of [...plan.references,...plan.blockers]){
        const item=document.createElement('li');item.className='media-reference-location';
        const target=describeMediaReferenceNavigation(getDocument(),report,plan.id,entry);
        const breadcrumb=document.createElement('strong');breadcrumb.textContent=target?.layerLabel||entry.nodeName;
        const location=document.createElement('p');location.className='content-field-help';location.textContent=`${target?.location||'Nem címezhető mező'} · ${entry.label}`;
        item.append(breadcrumb,location);
        if(entry.reason){const note=document.createElement('p');note.className='content-field-help';note.textContent=entry.reason;item.append(note);}
        if(target?.route?.baseStyle){const note=document.createElement('p');note.className='content-field-help';note.textContent='Tárolt alapérték; az Inspector Háttérkép vezérlője az aktuális nézethez tartozik, ezért felülírás esetén eltérő kép látszhat.';item.append(note);}
        if(target&&typeof onNavigate==='function'){
          const button=document.createElement('button');button.type='button';button.className='media-reference-navigate';
          button.textContent=target.route?(target.route.exact?'Ugrás a mezőhöz':'Ugrás a kapcsolódó mezőhöz'):'Ugrás a réteghez';
          button.setAttribute('aria-label',`${button.textContent}: ${target.layerLabel} · ${target.location}`);
          const expectedScope=scope,request=structuredClone(target.request);
          button.onclick=()=>{
            if(disposed||busy||!scope||currentScope()!==expectedScope||scope!==expectedScope){refresh();return;}
            if(!resolveMediaReferenceNavigation(getDocument(),request)){refresh();status.textContent='A hivatkozás vagy az oldal időközben változott. Ellenőrizd újra a használati helyeket.';return;}
            try{if(onNavigate(request)===false){refresh();status.textContent='A hely nem nyitható meg. Fejezd be a jelenlegi szerkesztést, majd próbáld újra.';}}
            catch{refresh();status.textContent='A hely megnyitása nem sikerült. A piszkozat változatlan.';}
          };
          navigationButtons.push(button);item.append(button);
        }
        impact.append(item);
      }
      if(!plan.eligible)status.textContent=plan.reason;
      else status.textContent=`${plan.references.length} hivatkozás cserélhető ${new Set(plan.references.map(ref=>ref.nodeId)).size} elemen.`;
    }else if(filter.value.trim()&&source.options.length===1){
      status.textContent='Nincs találat. Módosítsd vagy töröld a keresést.';
    }else status.textContent=report?.reason||(!report?.sources.length?'Ezen az oldalon nincs felismert Médiatár-hivatkozás.':'Válassz médiaazonosítót az érintett helyek megtekintéséhez.');
    if(!plan?.eligible||!preserveChoice||pickerFamily!==plan.family||chosen?.id===plan.id){pickerHost.replaceChildren();chosen=null;pickerFamily=null;}
    if(plan?.eligible&&pickerFamily===null){
      pickerFamily=plan.family;
      const pickerScope=scope;
      const pickerLabel=document.createElement('p');pickerLabel.id='media-replacement-picker-label-'+crypto.randomUUID();pickerLabel.textContent='Új médiafájl ugyanebből a Médiatárból';
      const picker=mediaAssetPicker('',(id,asset)=>{
        if(busy||disposed||!plan?.eligible||scope!==pickerScope||currentScope()!==pickerScope||!pickerHost.contains(picker))return false;
        if(id===''){chosen=null;confirmed.checked=false;sync();return true;}
        if(typeof id!=='string'||!MEDIA_ASSET_ID.test(id)||id.toLowerCase()===plan.id||asset?.id!==id||asset?.archivedAt||!plan.mimes.includes(asset?.mimeType)){
          status.textContent='Válassz másik aktív, megfelelő típusú médiafájlt.';return false;
        }
        chosen={id:id.toLowerCase(),mimeType:asset.mimeType,name:typeof asset.name==='string'?asset.name.slice(0,160):''};confirmed.checked=false;
        status.textContent='A csere még nem történt meg. Ellenőrizd az érintett helyeket, majd erősítsd meg.';sync();return true;
      },{mimes:plan.mimes,selectedKind:plan.family,ariaLabelledBy:pickerLabel.id});
      pickerHost.append(pickerLabel,picker);
    }
    sync();
  }
  // Filter sources only. Never narrow the impact list of a confirmed replacement.
  function listSources(previousId){
    const normalize=text=>text.toLocaleLowerCase('hu').normalize('NFD').replace(/[\u0301\u0308\u030b]/gu,'');
    const query=filter.value.trim();
    const words=normalize(query).split(/\s+/u);
    const items=[];
    for(const item of report.sources){
      const locations=[...item.references,...item.blockers];
      const id=normalize(item.id);
      // All terms must describe one use of this asset, never a mix of layers.
      const first=query?locations.find(entry=>{
        const text=normalize([entry.nodeName,entry.label].join(' '));
        return words.every(word=>word.length>0&&(id.includes(word)||text.includes(word)));
      }):locations[0];
      if(!query||first)items.push({item,locations,first});
    }
    source.replaceChildren(option('','Válassz médiaazonosítót…'),...items.map(({item,locations,first})=>{
      return option(item.id,`${first?.nodeName||'Média'} · ${item.id} · ${locations.length} hely${item.eligible?'': ' · külön javítandó'}`);
    }));
    source.value=items.some(({item})=>item.id===previousId)?previousId:'';
    count.textContent=query?`${items.length} / ${report.sources.length} médiaforrás. A csere a kiválasztott forrás összes felsorolt ${scopeSelect.value==='selection'?'kijelölt ':' '}helyére érvényes.`:'';
  }
  function stopVerification(message){
    if(!verification)return;
    const pending=verification,restoreFocus=cancel===document.activeElement;
    verification=null;++generation;busy=false;
    clearTimeout(pending.timer);pending.controller.abort();
    confirmed.checked=false;
    if(!disposed){
      sync();
      if(message){status.textContent=message;if(restoreFocus)confirmed.focus();}
    }
  }
  cancel.onclick=()=>stopVerification('Ellenőrzés megszakítva. Nem történt csere.');
  filter.addEventListener('input',()=>{
    if(disposed||busy)return;
    if(currentScope()!==scope){refresh();return;}
    listSources(source.value);
    showPlan({preserveChoice:Boolean(source.value)});
  });
  function refresh(){
    if(disposed)return;
    const document=getDocument?.(),nextScope=currentScope(),pageRevision=document?.pages?.[document?.activePageId]?.revision;
    if(scope===nextScope&&lastDocument===document&&lastRevision===document?.revision&&lastPageRevision===pageRevision)return;
    stopVerification();
    const changedScope=scope!==nextScope,previousId=changedScope?'':source.value;
    ++generation;scope=nextScope;lastDocument=document;lastRevision=document?.revision;lastPageRevision=pageRevision;
    if(changedScope){filter.value='';chosen=null;pickerFamily=null;pickerHost.replaceChildren();confirmed.checked=false;}
    report=scope?listMediaReferenceSources(document,{selectionIds:selectedIds()}):{sources:[],complete:false,reason:'Az aktív fiók, oldal és webhely nem ellenőrizhető.'};
    listSources(previousId);
    showPlan({preserveChoice:!changedScope&&Boolean(source.value)&&source.value===previousId});
  }
  filter.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||busy||disposed)return;
    event.preventDefault();
    if(currentScope()!==scope){refresh();return;}
    if(source.options.length===2){
      source.selectedIndex=1;
      showPlan({preserveChoice:source.value===plan?.id});
    }
    if(!source.disabled)source.focus();
  });
  source.addEventListener('change',()=>{++generation;showPlan();});
  scopeSelect.addEventListener('change',()=>refresh());
  confirmed.addEventListener('change',sync);
  apply.addEventListener('click',async()=>{
    if(disposed||busy||!confirmed.checked||!plan?.eligible||!chosen||!scope)return;
    if(currentScope()!==scope){refresh();return;}
    const request=++generation,expected=structuredClone(plan.expected),oldId=plan.id,selection={...chosen},selected=selectedIds(),startedScope=scope;
    const pending={controller:new AbortController()};
    verification=pending;
    pending.timer=setTimeout(()=>{
      if(verification===pending)stopVerification('Az ellenőrzés túl sokáig tartott. Nem történt csere. Próbáld újra.');
    },15000);
    busy=true;sync();cancel.focus();status.textContent='Az új médiafájl és a webhely ellenőrzése…';
    try{
      // The media picker and final verification must use the same tenant-bound route.
      // A Creator cookie cannot authorize the legacy host-admin endpoint.
      const creatorScope=location.pathname.match(/^(\/creator\/[a-z0-9-]+)\/editor$/)?.[1];
      const url=new URL(creatorScope?creatorScope+'/media':'/api/admin/media',location.origin);url.searchParams.set('id',selection.id);
      const response=await fetch(url,{method:'HEAD',signal:pending.controller.signal,credentials:'same-origin',cache:'no-store'});
      if(disposed||request!==generation||currentScope()!==startedScope)throw new Error('Az oldal, a fiók vagy a webhely megváltozott. Ellenőrizd újra.');
      const now=scanMediaReferenceReplacement(getDocument(),oldId,{selectionIds:selected});
      if(!now.eligible||!sameExpected(expected,now.expected))throw new Error('Az oldal hivatkozásai időközben változtak. Ellenőrizd újra.');
      const mimeType=response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if(!response.ok||mimeType!==selection.mimeType||!now.mimes.includes(mimeType))throw new Error('A kiválasztott aktív médiafájl nem ellenőrizhető ezen a webhelyen. Válassz másikat vagy próbáld újra.');
      clearTimeout(pending.timer);verification=null;sync();
      const result=await onApply({oldId,replacement:{id:selection.id,siteId:expected.siteId,mimeType,active:true},selectionIds:selected,expected,confirm:true});
      if(result===false)throw new Error('A hivatkozáscsere nem sikerült. A piszkozat változatlan.');
      if(!disposed&&currentScope()===startedScope){refresh();status.textContent='A hivatkozások cserélve a piszkozatban. Egy lépésben visszavonható; külön mentés és publikálás szükséges.';}
    }catch(error){
      if(!disposed&&request===generation&&currentScope()===startedScope){refresh();status.textContent=error instanceof TypeError?'A média ellenőrzése hálózati hiba miatt nem sikerült. Nem történt csere.':error.message;confirmed.checked=false;}
    }finally{
      clearTimeout(pending.timer);
      if(verification===pending)verification=null;
      if(!disposed&&!verification){busy=false;refresh();sync();}
    }
  });
  refresh();
  return {element,refresh,dispose(){disposed=true;stopVerification();generation++;element.remove();}};
}
