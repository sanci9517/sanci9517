const $=id=>document.getElementById(id);
const ui=Object.fromEntries(['kind','mode','feedback','round-info','rules','actions','create','entry-info','entries',
 'result-info','draws','rehearsal','slot','probe-role','capacity-control','join','leave'].map(k=>[k,$(k)]));
const trigger=$('create-panel'),dialog=$('program-dialog'),dialogStatus=$('program-error'),save=$('program-save'),cancel=$('program-cancel');
const errorText={
 COMMUNITY_DISABLED:'A Közösség kezelője nincs bekapcsolva.',
 COMMUNITY_LIVE_LOCKED:'Az éles jelentkezés még zárolva van.',
 COMMUNITY_RULES_OR_DEADLINE_INVALID:'A cím, a szabály vagy a határidő hiányzik vagy nem érvényes.',
 COMMUNITY_OPTIONS_INVALID:'A férőhely vagy szerepkör nem érvényes.',
 COMMUNITY_NEXT_EXPECTATION_INVALID:'Frissítsd a sorrendet, majd próbáld újra.',
 COMMUNITY_ROUND_OPEN:'Előbb zárd le a már nyitott jelentkezést.',
 COMMUNITY_CANNOT_OPEN:'Ezt a programot már nem lehet megnyitni.',
 COMMUNITY_CANNOT_CLOSE:'Ez a jelentkezés már nincs nyitva.',
 COMMUNITY_NO_WAITING_PLAYER:'Senki nem vár a sorban.',
 COMMUNITY_NO_ELIGIBLE_DRAW:'Zárt nevezés és legalább egy még nem kisorsolt résztvevő kell.',
 COMMUNITY_NO_PENDING_WINNER:'Nincs közzétehető új eredmény.',
 UNAUTHORIZED:'A munkamenet lejárt. Jelentkezz be újra.'
};
let pending=false,state=null,generation=0,pollTimer,uiState='';
const info=(message='')=>{if(ui.feedback.textContent!==message)ui.feedback.textContent=message};
const endpoint=()=>'/api/admin/community-participation?'+new URLSearchParams({kind:ui.kind.value,mode:ui.mode.value});
const rehearsal=()=>ui.mode.value==='test';
const game=()=>ui.kind.value==='game';
const roleNames={all:'Minden néző',subscriber:'Feliratkozó',vip:'VIP',moderator:'Moderátor'};
function item(text){const li=document.createElement('li');li.textContent=text;return li}
function format(ms){return new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short'}).format(ms)}
function button(text,action,available=true){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=!available;
 // Capture the rendered expectation, not a later polling response.
 const next=state?.entries?.find(e=>e.status==='waiting');
 const payload={action,roundId:state?.round?.id,...(action==='draw'?{expectedDraws:state?.draws?.length??0}:
  action==='publish'?{expectedDrawId:state?.draws?.[0]?.id}:action==='next'?{expectedNextLogin:next?.login,expectedNextJoinedAt:next?.joined_at}:{})};
 b.onclick=()=>{
  if(action==='reopen'){
   if(!rehearsal()&&!confirm('Újranyitod ezt a kört 6 órára az eddigi sorrend megtartásával?'))return;
   return mutate({...payload,confirmed:true});
  }
  return mutate(payload);
 };return b;
}
function render(){
 const {round=null,entries=[],draws=[],providerReady=false,canActivate=false,queue=null,options=null,snapshot=null,streamState=null}=state??{};
 const key=JSON.stringify([endpoint(),Boolean(state),round?.id,round?.status,round?.deadline_at!==null&&round?.deadline_at<=Date.now(),entries,draws,providerReady,canActivate,queue,options,snapshot,streamState]);
 if(key===uiState)return;uiState=key;
 const expired=!!round?.deadline_at&&round.deadline_at<=Date.now(), active=round?.status==='open'&&!expired;
 const waiting=entries.filter(e=>e.status==='waiting').length;
 ui['round-info'].textContent=round?round.title+' · '+(active?'Nyitva':round.status==='draft'?'Vázlat':'Lezárva')+
  (round.deadline_at?' · Határidő: '+format(round.deadline_at):'')+(active&&game()&&!rehearsal()?streamState==='offline'?' · Offline adás: az új jelentkezés szünetel.':streamState==='unknown'?' · Az adás állapota nem igazolt; a megnyitott kör fogad jelentkezést.':'':''):'Még nincs program ebben a módban.';
 ui.rules.textContent=round?(round.rules?round.rules+' · ':'')+'Jogosult: '+(roleNames[options?.required_role]??roleNames.all):'';
 ui['entry-info'].textContent=game()?queue?queue.seatedCount+' / '+queue.capacity+' várakozási férőhely betöltve · '+queue.waitlistCount+' várólistás · '+queue.availableSlots+' szabad hely.':waiting+' várakozó.':(snapshot?.eligible_count??waiting)+' érvényes nevezés.';
 ui.entries.replaceChildren(...entries.map(e=>item(e.login+(e.status==='waiting'&&game()&&e.queuePosition?' · '+e.queuePosition+'. · '+(e.placement==='waitlist'?'várólista':'férőhely'):({waiting:' · aktív',called:' · behívva',left:' · visszalépett'}[e.status]??'')))));
 ui.draws.replaceChildren(...draws.map(d=>{
  const li=item(d.login+' · '+format(d.drawn_at)+(d.published_at?' · kint az oldalon':' · csak az adminban'));
  if(d.algorithm){const audit=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
   summary.textContent='Sorsolási audit';pre.textContent=JSON.stringify({algorithm:d.algorithm,drawNumber:d.draw_number,seed:d.seed,
    snapshotDigest:d.snapshot_digest,candidateDigest:d.candidate_digest,candidateCount:d.candidate_count,selectedIndex:d.selected_index},null,2);
   pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';audit.append(summary,pre);li.append(audit);}
  return li;
 }));
 ui['result-info'].textContent=game()?'A legrégebb óta váró nézőt hívjuk be; a megüresedett helyet a következő várólistás automatikusan átveszi.':
 'A lezárt nevezőlista rögzített. Minden húzás megmarad, ellenőrizhető auditot kap, és egy már kihúzott nézőt nem választ újra.';
 ui.actions.replaceChildren();
 if(round){
  if(round.status==='draft')ui.actions.append(button('Jelentkezés megnyitása','open',canActivate&&!expired));
  if(round.status==='open')ui.actions.append(button('Jelentkezés lezárása','close'));
  if(game()&&round.opened_at&&(round.status==='closed'||expired))ui.actions.append(button('Kör újranyitása (6 óra)','reopen',canActivate));
  if(game()&&round.opened_at)ui.actions.append(button('Következő behívása','next',waiting>0));
  if(!game()&&(round.status==='closed'||(round.status==='open'&&expired))){
   ui.actions.append(button(draws.length?'Újrasorsolás':'Sorsolás','draw',(snapshot?.eligible_count??waiting)>draws.length));
   if(!rehearsal()&&draws.length&&!draws[0].published_at)ui.actions.append(button('Eredmény közzététele','publish',canActivate));
  }
 }
 trigger.hidden=!state||active;
 if(trigger.hidden&&dialog.open&&!pending)dialog.close();
 ui['capacity-control'].hidden=!game();ui.create.elements.capacity.disabled=!game();
 ui.create.elements.rules.required=!game();ui.create.elements.deadline.required=!game();
 ui.rehearsal.hidden=!rehearsal()||!active;
}
async function load(initial=false){
 const token=generation;
 try{
  const response=await fetch(endpoint(),{credentials:'same-origin',cache:'no-store'});
  const data=await response.json();if(token!==generation)return;
  if(!response.ok||!data?.ok)throw new Error(data?.error?.code);
  state=data.data;render();
  if(initial)info(rehearsal()?'Próbamód. Itt semmi nem jelenik meg nyilvánosan.':
   !state.providerReady?'A Twitch-chat még nincs bekötve. Csak vázlatot menthetsz.':
   !state.canActivate?'Az éles nyereményjáték még nincs engedélyezve.':'Éles vezérlés. A megnyitás után a jelentkezés látszik a weboldalon.');
 }catch(e){if(token===generation){state=null;render();info(errorText[e.message]??'Nem sikerült betölteni a kezelőt.');}}
}
async function mutate(payload){
 if(pending||!state)return false;
 const token=generation;pending=true;
 try{
  const response=await fetch(endpoint(),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json();if(token!==generation)return false;if(!response.ok||!data?.ok)throw new Error(data?.error?.code);
  await load();
  if(token===generation)info(data.data.login?'Következő: '+data.data.login:data.data.applied===false?'Nem változott a jelentkezés.':'Mentve.');
  return true;
 }catch(e){if(token===generation){const msg=errorText[e.message]??'Nem sikerült menteni a műveletet.';if(payload.action==='create'&&dialog.open)dialogStatus.textContent=msg;else info(msg);}return false;}
 finally{pending=false}
}
trigger.addEventListener('click',()=>{
 if(trigger.hidden||pending||dialog.open)return;
 $('program-context').textContent=(game()?'Közös játék':'Nyereményjáték')+' · '+(rehearsal()?'Próbamód':'Éles munkaterület')+'. A mentés nem nyitja meg a jelentkezést.';
 dialogStatus.textContent='';
 dialog.showModal();ui.create.elements.title.focus();
});
cancel.addEventListener('click',()=>{if(!pending)dialog.close();});
dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
dialog.addEventListener('close',()=>{if(dialog.open)return;ui.create.reset();if(!trigger.hidden)trigger.focus();else ui.kind.focus();});
ui.create.addEventListener('submit',async e=>{
 e.preventDefault();if(!dialog.open||pending||trigger.hidden)return;const fd=new FormData(ui.create),d=String(fd.get('deadline')??'');
 let deadline=null;if(d){const ms=Date.parse(d);if(!Number.isFinite(ms)){dialogStatus.textContent='Érvénytelen határidő.';return}deadline=new Date(ms).toISOString()}
 save.disabled=cancel.disabled=true;dialogStatus.textContent='Vázlat mentése…';
 try{
  if(await mutate({action:'create',title:fd.get('title'),rules:fd.get('rules'),deadline,requiredRole:fd.get('requiredRole'),...(game()?{capacity:Number(fd.get('capacity'))}:{})}))dialog.close();
 }finally{save.disabled=cancel.disabled=false;}
});
for(const join of [true,false]){
 (join?ui.join:ui.leave).onclick=()=>mutate({action:'rehearse',roundId:state?.round?.id,slot:Number(ui.slot.value),
  role:ui['probe-role'].value,command:game()?(join?'!kor':'!kilep'):(join?'!nyeremeny':'!visszavon')});
}
function poll(){clearTimeout(pollTimer);pollTimer=setTimeout(async()=>{if(!document.hidden&&!pending)await load();poll()},15000)}
function select(){
 generation++;state=null;uiState='';
 const note=$('community-mode-note');
 note.dataset.mode=rehearsal()?'test':'live';
 note.textContent=rehearsal()?'Próbamód · Nem jelenik meg a nyilvános oldalon.':'Éles mód · A megnyitott program megjelenhet a nyilvános oldalon.';
 if(dialog.open)dialog.close();
 // Do not carry unsaved form values from a rehearsal to a live program.
 ui.create.reset();
 info('Betöltés…');render();void load(true);poll();
}
function syncProgramHash(){
 if(location.hash && location.hash!=='#nyeremenyjatek')return false;
 const next=location.hash==='#nyeremenyjatek'?'giveaway':'game';
 if(ui.kind.value!==next){ui.kind.value=next;select();return true;}
 return false;
}
ui.kind.addEventListener('change',()=>{
 const next=game()?'':'#nyeremenyjatek';
 if(location.hash!==next)history.replaceState(null,'',location.pathname+location.search+next);
 window.dispatchEvent(new Event('sanci-admin-subview'));select();
});
ui.mode.addEventListener('change',select);
window.addEventListener('hashchange',syncProgramHash);
if(!syncProgramHash())select();
