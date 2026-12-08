import {listMediaReferenceSources,scanMediaReferenceReplacement} from '../core/media-reference-replacement.js?v=20261208-editor-d-completion-v1';
import {mediaAssetPicker} from './element-content-controls.js?v=20261208-editor-d-completion-v1';
import {MEDIA_ASSET_ID} from '../core/background-asset.js?v=20261208-editor-d-completion-v1';

// A single page-scoped, explicitly confirmed change; the canonical command is
// supplied by the editor. Opening, listing, verifying and cancelling do not
// save, publish, or mutate media rows. The normal picker can load previews;
// the final verification itself is an authenticated metadata-only HEAD.
export function renderMediaReferenceReplacement({getDocument,getAccountScope,onApply}){
  const element=document.createElement('details');element.className='layer-authoring-tools page-media-reference-replacement';
  const summary=document.createElement('summary');summary.textContent='Média-hivatkozások cseréje';
  const guidance=document.createElement('p');guidance.className='content-field-help';guidance.textContent='Ezen az oldalon a régi vagy hiányzó média összes egyértelmű helyét egyetlen visszavonható művelettel cserélheted. A többi oldal, a Médiatár és a publikált változat nem módosul.';
  const sourceLabel=document.createElement('label');sourceLabel.className='field';sourceLabel.append(document.createTextNode('Cserélendő médiaazonosító'));
  const source=document.createElement('select');source.setAttribute('aria-label','Cserélendő médiaazonosító');sourceLabel.append(source);
  const impact=document.createElement('ul');impact.className='content-field-help';impact.setAttribute('aria-label','Érintett média-hivatkozások');
  const pickerHost=document.createElement('div');pickerHost.className='page-media-replacement-picker';
  const confirmLabel=document.createElement('label');confirmLabel.className='field';
  const confirmed=document.createElement('input');confirmed.type='checkbox';confirmLabel.append(confirmed,document.createTextNode(' Csak a jelenlegi oldal piszkozatában cserélem ki a felsorolt hivatkozásokat.'));
  const apply=document.createElement('button');apply.type='button';apply.textContent='Hivatkozások cseréje a piszkozatban';
  const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');status.dataset.mediaReplacementStatus='';
  element.append(summary,guidance,sourceLabel,impact,pickerHost,confirmLabel,apply,status);
  let report=null,plan=null,chosen=null,scope=null,lastDocument=null,lastRevision=null,lastPageRevision=null,disposed=false,busy=false,generation=0,pickerFamily=null;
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
    element.setAttribute('aria-busy',String(busy));
  }
  function showPlan({preserveChoice=false}={}){
    plan=report?.sources.find(item=>item.id===source.value)||null;
    confirmed.checked=false;impact.replaceChildren();
    if(plan){
      for(const entry of [...plan.references,...plan.blockers]){
        const item=document.createElement('li');item.textContent=`${entry.nodeName} — ${entry.label}${entry.reason?` · ${entry.reason}`:''}`;impact.append(item);
      }
      if(!plan.eligible)status.textContent=plan.reason;
      else status.textContent=`${plan.references.length} hivatkozás cserélhető ${new Set(plan.references.map(ref=>ref.nodeId)).size} elemen.`;
    }else status.textContent=report?.reason||(!report?.sources.length?'Ezen az oldalon nincs felismert Médiatár-hivatkozás.':'Válassz médiaazonosítót az érintett helyek megtekintéséhez.');
    if(!plan?.eligible||!preserveChoice||pickerFamily!==plan.family||chosen?.id===plan.id){pickerHost.replaceChildren();chosen=null;pickerFamily=null;}
    if(plan?.eligible&&pickerFamily===null){
      pickerFamily=plan.family;
      const pickerLabel=document.createElement('p');pickerLabel.id='media-replacement-picker-label-'+crypto.randomUUID();pickerLabel.textContent='Új médiafájl ugyanebből a Médiatárból';
      const picker=mediaAssetPicker('',(id,asset)=>{
        if(busy||disposed||!plan?.eligible)return false;
        if(id===''){chosen=null;confirmed.checked=false;sync();return true;}
        if(typeof id!=='string'||!MEDIA_ASSET_ID.test(id)||id.toLowerCase()===plan.id||asset?.id!==id||asset?.archivedAt||!plan.mimes.includes(asset?.mimeType)){
          status.textContent='Válassz másik aktív, megfelelő típusú médiafájlt.';return false;
        }
        chosen={id:id.toLowerCase(),mimeType:asset.mimeType};confirmed.checked=false;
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
    source.replaceChildren(option('','Válassz médiaazonosítót…'),...report.sources.map(item=>option(item.id,`${item.references[0]?.nodeName||item.blockers[0]?.nodeName||'Média'} · ${item.id}${item.eligible?'': ' · külön javítandó'}`)));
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
