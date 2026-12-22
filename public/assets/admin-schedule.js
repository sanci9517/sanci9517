import {weekScheduleDays,currentBudapestDate,currentBudapestMonday,shiftScheduleWeek} from '../editor-v2/core/schedule-week.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';

const scope=document.querySelector('main')?.dataset.creatorScope;
const own=/^\/creator\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(scope??'')&&location.pathname===scope+'/schedule';
const eventsAPI=own?scope+'/schedule-data':'/api/admin/schedule';
const artworkAPI=own?scope+'/schedule-artwork':'/api/admin/schedule/media';
const mediaAPI=own?scope+'/media':'/api/admin/media';
const $=id=>document.getElementById(id);
const dialog=$('event-dialog'),trigger=$('new-event'),feedback=$('event-feedback');
let opener=null;
const form=$('event-form'),status=$('status'),select=$('image-select'),preview=$('image-preview');
const LABELS={scheduled:'Tervezett',live:'Élő',completed:'Lezajlott',cancelled:'Elmarad'};
const PUBLICATION_LABELS={private:'Privát',published:'Közzétéve',modified:'Nem közzétett módosítás',invalid:'Közzététel javítandó'};
function publicationState(item){return Object.hasOwn(PUBLICATION_LABELS,item.publicationState)?item.publicationState:item.published?'published':'private';}
const ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let events=[],artwork=[],week=currentBudapestMonday(),editingId=null,mediaLoaded=false,busy=false,pendingImageId='';

function message(text,kind='info'){
  const target=dialog.open?feedback:status;
  target.textContent=text;
  target.dataset.kind=kind;
}
async function request(path,options={}){
  const response=await fetch(path,{cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})},...options});
  let body={};
  try{body=await response.json()}catch{}
  if(!response.ok||body.ok!==true){
    const reason=body?.error?.message||body?.error?.code||body?.error||('HTTP '+response.status);
    throw new Error(typeof reason==='string'?reason:JSON.stringify(reason));
  }
  return body.data;
}
const opt=(label,value)=>{const item=document.createElement('option');item.value=value;item.textContent=label;return item};
function assetLabel(a){return (a.name||a.altText||a.id||'Kép').slice(0,85)}
async function loadArtwork(){
  select.disabled=true;
  const assets=[],seen=new Set();
  let cursor=null;
  for(let i=0;i<10;i++){
    const params=new URLSearchParams({mime:'image',limit:'100'});
    if(cursor)params.set('before',cursor);
    const data=await request(mediaAPI+'?'+params);
    for(const a of data.assets||[]){if(ASSET_ID.test(a.id)&&!seen.has(a.id)){seen.add(a.id);assets.push(a)}}
    if(!data.nextCursor)break;
    cursor=data.nextCursor;
  }
  artwork=assets;
  const selected=select.value;
  select.replaceChildren(opt('Nincs borítókép',''));
  for(const a of artwork)select.append(opt(assetLabel(a),a.id));
  if(selected&&artwork.some(a=>a.id===selected))select.value=selected;
  mediaLoaded=true;
  select.disabled=false;
  if(pendingImageId)selectImage(pendingImageId);
  else updatePreview();
}
function updatePreview(){
  const id=select.value;
  if(!ASSET_ID.test(id)){preview.hidden=true;preview.removeAttribute('src');return}
  preview.hidden=false;preview.src=mediaAPI+'?id='+encodeURIComponent(id);
  preview.alt='Kiválasztott médiatári kép előnézete';
}
function selectImage(id){
  const normalized=ASSET_ID.test(id||'')?id:'';
  if(!mediaLoaded){pendingImageId=normalized;return;}
  pendingImageId='';
  if(normalized&&!artwork.some(a=>a.id===normalized))select.append(opt('Korábban kiválasztott kép',normalized));
  select.value=normalized;
  updatePreview();
}
function clear(){
  editingId=null;
  $('edit-title').textContent='Új adás felvétele';
  form.reset();
  selectImage('');
  $('save-event').textContent='Adás hozzáadása';
  feedback.textContent='';
  feedback.removeAttribute('data-kind');
}
function openForm(source,first='title'){
  if(!dialog.open){opener=source;dialog.showModal();}
  form.elements.namedItem(first)?.focus();
}
function create(source){
  if(busy||dialog.open)return;
  clear();
  openForm(source);
}
function edit(item,source){
  editingId=item.id;
  $('edit-title').textContent='Adás szerkesztése';
  for(const field of ['title','platform','startsAt','endsAt','status','url','notes']){
    const input=form.elements.namedItem(field);
    if(input)input.value=item[field]??'';
  }
  selectImage(item.imageAssetId||'');
  $('save-event').textContent='Módosítás mentése';
  openForm(source);
  message(own?PUBLICATION_LABELS[publicationState(item)]+'. A mentés csak a saját naptárat frissíti; a nyilvános módosítás külön közzétételt igényel.':'A módosítás után az adásadatok a publikus menetrendben frissülnek.');
}
async function remove(item){
  if(busy||!confirm('Biztosan törlöd ezt az adást?\n'+item.title+'\n'+item.startsAt))return;
  busy=true;message('Adás törlése...');
  try{
    await request(eventsAPI,{method:'DELETE',body:JSON.stringify({id:item.id})});
    await loadEvents();
    if(editingId===item.id)clear();
    message('Az adás törölve. A médiatárban tárolt kép megmaradt.','success');
  }catch(e){message(e.message,'error')}finally{busy=false}
}
async function setPublication(item,publish,button){
  if(busy)return;
  const question=publish
    ?'Közzéteszed a mentett címet, időpontot, állapotot és linket? A jegyzet és a borító privát marad.'
    :'Visszavonod az adást a nyilvános naptárból?';
  if(!confirm(question))return;
  busy=true;
  button.disabled=true;
  try{
    await request(scope+'/schedule-publication',{method:'PUT',body:JSON.stringify({id:item.id,publish})});
    await loadEvents();
    message(publish?'Az adás közzétéve.':'Közzététel visszavonva.','success');
    // Rendering replaces the original button. Restore keyboard focus without
    // stealing it if the user moved elsewhere while the request was pending.
    if(!button.isConnected&&document.activeElement===document.body){
      const row=[...$('items').children].find(node=>node.dataset.scheduleId===item.id);
      (row?.querySelector('[data-schedule-publish]')||$('new-event')).focus();
    }
  }catch(error){message(error.message,'error');}
  finally{busy=false;button.disabled=false;}
}
function itemButton(label,handler,cls=''){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;
  if(cls)button.className=cls;
  button.addEventListener('click',()=>handler(button));return button;
}
function imageFor(item){
  if(!ASSET_ID.test(item.imageAssetId||''))return null;
  const img=document.createElement('img');
  img.src=mediaAPI+'?id='+encodeURIComponent(item.imageAssetId);
  img.loading='lazy';img.alt='';img.setAttribute('aria-hidden','true');
  return img;
}
function render(){
  const days=weekScheduleDays(events,week),calendar=$('calendar');
  calendar.replaceChildren();
  $('week-label').textContent=days[0].date+' – '+days[6].date+' • Europe/Budapest';
  const now=currentBudapestDate();
  for(let i=0;i<days.length;i++){
    const day=days[i],section=document.createElement('section');
    section.className='day'+(day.date===now?' today':'');
    const heading=document.createElement('strong');
    heading.textContent=['Hétfő','Kedd','Szerda','Csütörtök','Péntek','Szombat','Vasárnap'][i]+' · '+day.date.slice(8)+'.';
    section.append(heading);
    if(!day.items.length){
      const empty=document.createElement('span');empty.className='empty';empty.textContent='Nincs meghirdetett adás';
      section.append(empty);
    }else{
      for(const item of day.items){
        const button=itemButton(item.displayTime+' · '+item.title,button=>edit(item,button));
        button.className='event';
        const img=imageFor(item);
        if(img)button.prepend(img);
        const meta=document.createElement('small');
        meta.textContent=item.platform+' · '+(LABELS[item.status]||item.status);
        if(own)meta.textContent+=' · '+PUBLICATION_LABELS[publicationState(item)];
        button.append(meta);
        section.append(button);
      }
    }
    section.append(itemButton('+ Adás felvétele',button=>{create(button);message(day.date+' kiválasztva. A pontos időpontot a Kezdés mezőben add meg.');},'action'));
    calendar.append(section);
  }
  const all=$('items');all.replaceChildren();
  if(!events.length){const empty=document.createElement('p');empty.textContent='Még nincs rögzített adás. Az Új adás gombbal adhatsz hozzá egyet.';all.append(empty);return}
  for(const item of [...events].sort((a,b)=>a.startsAt.localeCompare(b.startsAt))){
    const container=document.createElement('article');container.className='item';container.dataset.scheduleId=item.id;
    const summary=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');
    name.textContent=item.title;
    meta.textContent=item.startsAt.replace('T',' ')+' · '+item.platform+' · '+(LABELS[item.status]||item.status)+(item.imageAssetId?' · Van borító':'');
    if(own)meta.textContent+=' · '+PUBLICATION_LABELS[publicationState(item)];
    summary.append(name,meta);
    const actions=document.createElement('div');actions.className='item-actions';
    actions.append(itemButton('Szerkesztés',button=>edit(item,button)),itemButton('Törlés',()=>remove(item),'danger'));
    if(own){
      const state=publicationState(item);
      const publishButton=itemButton(state==='private'?'Közzététel':state==='invalid'?'Közzététel javítása':state==='modified'?'Módosítások közzététele':'Újbóli közzététel',button=>setPublication(item,true,button));
      publishButton.dataset.schedulePublish='true';
      actions.append(publishButton);
      if(state!=='private')actions.append(itemButton("Közzététel visszavonása",button=>setPublication(item,false,button)));
    }
    container.append(summary,actions);all.append(container);
  }
}
async function loadEvents(){
  const data=await request(eventsAPI);
  if(!Array.isArray(data))throw new Error('Nem érkeztek meg az adások.');
  events=data;render();
}
async function save(event){
  event.preventDefault();
  if(busy||!form.reportValidity())return;
  busy=true;$('save-event').disabled=$('cancel-event').disabled=true;message('Adatok mentése…');
  const value=name=>form.elements.namedItem(name)?.value?.trim()||'';
  const payload={title:value('title'),platform:value('platform'),startsAt:value('startsAt'),endsAt:value('endsAt')||null,status:value('status'),url:value('url')||null,notes:value('notes')};
  const id=editingId;
  let itemId;
  try{
    const saved=await request(eventsAPI,{method:id?'PUT':'POST',body:JSON.stringify(id?{...payload,id}:payload)});
    itemId=id||saved?.id;
    if(itemId)editingId=itemId;
    if(!itemId)throw new Error('Az adás azonosítója hiányzik; ellenőrizd az adáslistát.');
    let imageFailed=false;
    if(mediaLoaded){
      try{await request(artworkAPI,{method:'PUT',body:JSON.stringify({itemId,assetId:select.value||null})})}
      catch{imageFailed=true}
    }
    await loadEvents();
    if(imageFailed){$('edit-title').textContent='Adás szerkesztése';$('save-event').textContent='Módosítás mentése';
      message('Az adás mentve, de a kép nem. A következő mentés ezt az adást frissíti.','error');}
    else{dialog.close();message('Az adás mentve.','success');}
  }catch(e){message(itemId?'Az adás mentve, de a listát nem sikerült frissíteni. '+e.message:e.message,'error')}
  finally{busy=false;$('save-event').disabled=$('cancel-event').disabled=false}
}
$('prev-week').addEventListener('click',()=>{week=shiftScheduleWeek(week,-1);render()});
$('next-week').addEventListener('click',()=>{week=shiftScheduleWeek(week,1);render()});
$('current-week').addEventListener('click',()=>{week=currentBudapestMonday();render()});
for(const [id,list] of [['calendar-week',false],['calendar-list',true]]){
  $(id).addEventListener('click',()=>{
    $('calendar').classList.toggle('is-list',list);
    $('calendar-week').setAttribute('aria-pressed',String(!list));
    $('calendar-list').setAttribute('aria-pressed',String(list));
  });
}
trigger.addEventListener('click',()=>create(trigger));
$('cancel-event').addEventListener('click',()=>{if(!busy)dialog.close();});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
dialog.addEventListener('close',()=>{if(dialog.open)return;clear();(opener?.isConnected?opener:trigger).focus();});
function openFromLink(){if(location.hash==='#edit-title'&&!dialog.open)create(trigger);}
window.addEventListener('hashchange',openFromLink);
openFromLink();
select.addEventListener('change',updatePreview);
form.addEventListener('submit',save);
Promise.allSettled([loadEvents(),loadArtwork()]).then(results=>{
  if(results[0].status==='rejected')message('A menetrend nem tölthető be: '+results[0].reason.message,'error');
  else if(results[1].status==='rejected')message('A menetrend elérhető, a médiatár képei most nem tölthetők be.','error');
  else if(!dialog.open)message('Az adásrend betöltve.');
});
