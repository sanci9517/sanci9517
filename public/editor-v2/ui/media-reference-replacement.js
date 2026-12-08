import {listMediaReferenceSources,scanMediaReferenceReplacement} from '../core/media-reference-replacement.js?v=20261208-editor-d-integrated-v1';
import {mediaAssetPicker} from './element-content-controls.js?v=20261208-editor-d-integrated-v1';
import {MEDIA_ASSET_ID} from '../core/background-asset.js?v=20261208-editor-d-integrated-v1';
import {describeMediaReferenceNavigation,resolveMediaReferenceNavigation} from '../core/media-reference-navigation.js?v=20261208-editor-d-integrated-v1';

// A single page-scoped, explicitly confirmed change; the canonical command is
// supplied by the editor. Opening, listing, verifying and cancelling do not
// save, publish, or mutate media rows. The normal picker can load previews;
// the final verification itself is an authenticated metadata-only HEAD.
export function renderMediaReferenceReplacement({getDocument,getAccountScope,onApply,onNavigate}){
  const element=document.createElement('details');element.className='layer-authoring-tools page-media-reference-replacement';
  const summary=document.createElement('summary');summary.textContent='Média-hivatkozások cseréje';
  const guidance=document.createElement('p');guidance.className='content-field-help';guidance.textContent='A jelenlegi piszkozat média-használati helyei a pontos rétegútvonallal és mezővel láthatók. A kiválasztott helyhez ugorhatsz, vagy a régi média összes egyértelmű helyét egyetlen visszavonható művelettel cserélheted. A többi oldal, a Médiatár és a publikált változat nem módosul.';
  const sourceLabel=document.createElement('label');sourceLabel.className='field';sourceLabel.append(document.createTextNode('Cserélendő médiaazonosító'));
  const source=document.createElement('select');source.setAttribute('aria-label','Cserélendő médiaazonosító');sourceLabel.append(source);
  const impact=document.createElement('ul');impact.className='content-field-help';impact.setAttribute('aria-label','Érintett média-hivatkozások');
  const pickerHost=document.createElement('div');pickerHost.className='page-media-replacement-picker';
  const replacementPreview=document.createElement('p');replacementPreview.className='content-field-help media-reference-preview';replacementPreview.setAttribute('aria-live','polite');replacementPreview.hidden=true;
  const confirmLabel=document.createElement('label');confirmLabel.className='field';
  const confirmed=document.createElement('input');confirmed.type='checkbox';confirmLabel.append(confirmed,document.createTextNode(' Csak a jelenlegi oldal piszkozatában cserélem ki a felsorolt hivatkozásokat.'));
  const apply=document.createElement('button');apply.type='button';apply.textContent='Hivatkozások cseréje a piszkozatban';
  const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');status.dataset.mediaReplacementStatus='';
  element.append(summary,guidance,sourceLabel,impact,pickerHost,replacementPreview,confirmLabel,apply,status);
  let report=null,plan=null,chosen=null,scope=null,lastDocument=null,lastRevision=null,lastPageRevision=null,disposed=false,busy=false,generation=0,pickerFamily=null,navigationButtons=[];
  const option=(value,text)=>Object.assign(document.createElement('option'),{value,textContent:text});
  const currentScope=()=>{
    const document=getDocument?.(),account=getAccountScope?.();
    const pageId=document?.activePageId,siteId=document?.siteId;
    if(typeof account!=='string'||!account||typeof siteId!=='string'||!siteId||typeof pageId!=='string'||!pageId)return null;
    return JSON.stringify([account,siteId,pageId]);
  };
  const sameExpected=(a,b)=>a&&b&&Object.entries(a).every(([key,value])=>b[key]===value);
  function sync(){
    source.disabled=busy||!report?.complete||!report?.sources.length;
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
  function refresh(){
    if(disposed)return;
    const document=getDocument?.(),nextScope=currentScope(),pageRevision=document?.pages?.[document?.activePageId]?.revision;
    if(scope===nextScope&&lastDocument===document&&lastRevision===document?.revision&&lastPageRevision===pageRevision)return;
    const changedScope=scope!==nextScope,previousId=changedScope?'':source.value;
    ++generation;scope=nextScope;lastDocument=document;lastRevision=document?.revision;lastPageRevision=pageRevision;
    if(changedScope){chosen=null;pickerFamily=null;pickerHost.replaceChildren();confirmed.checked=false;}
    report=scope?listMediaReferenceSources(document):{sources:[],complete:false,reason:'Az aktív fiók, oldal és webhely nem ellenőrizhető.'};
    source.replaceChildren(option('','Válassz médiaazonosítót…'),...report.sources.map(item=>option(item.id,`${item.references[0]?.nodeName||item.blockers[0]?.nodeName||'Média'} · ${item.id} · ${item.references.length+item.blockers.length} hely${item.eligible?'': ' · külön javítandó'}`)));
    source.value=report.sources.some(item=>item.id===previousId)?previousId:'';
    showPlan({preserveChoice:!changedScope&&Boolean(source.value)&&source.value===previousId});
  }
  source.addEventListener('change',()=>{++generation;showPlan();});
  confirmed.addEventListener('change',sync);
  apply.addEventListener('click',async()=>{
    if(disposed||busy||!confirmed.checked||!plan?.eligible||!chosen||!scope)return;
    if(currentScope()!==scope){refresh();return;}
    const request=++generation,expected=structuredClone(plan.expected),oldId=plan.id,selection={...chosen},startedScope=scope;
    busy=true;sync();status.textContent='Az új médiafájl és a webhely ellenőrzése…';
    try{
      const url=new URL('/api/admin/media',location.origin);url.searchParams.set('id',selection.id);
      const response=await fetch(url,{method:'HEAD',credentials:'same-origin',cache:'no-store'});
      if(disposed||request!==generation||currentScope()!==startedScope)throw new Error('Az oldal, a fiók vagy a webhely megváltozott. Ellenőrizd újra.');
      const now=scanMediaReferenceReplacement(getDocument(),oldId);
      if(!now.eligible||!sameExpected(expected,now.expected))throw new Error('Az oldal hivatkozásai időközben változtak. Ellenőrizd újra.');
      const mimeType=response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if(!response.ok||mimeType!==selection.mimeType||!now.mimes.includes(mimeType))throw new Error('A kiválasztott aktív médiafájl nem ellenőrizhető ezen a webhelyen. Válassz másikat vagy próbáld újra.');
      const result=await onApply({oldId,replacement:{id:selection.id,siteId:expected.siteId,mimeType,active:true},expected,confirm:true});
      if(result===false)throw new Error('A hivatkozáscsere nem sikerült. A piszkozat változatlan.');
      if(!disposed&&currentScope()===startedScope){refresh();status.textContent='A hivatkozások cserélve a piszkozatban. Egy lépésben visszavonható; külön mentés és publikálás szükséges.';}
    }catch(error){
      if(!disposed&&currentScope()===startedScope){refresh();status.textContent=error instanceof TypeError?'A média ellenőrzése hálózati hiba miatt nem sikerült. Nem történt csere.':error.message;confirmed.checked=false;}
    }finally{busy=false;if(!disposed){refresh();sync();}}
  });
  refresh();
  return {element,refresh,dispose(){disposed=true;generation++;element.remove();}};
}
