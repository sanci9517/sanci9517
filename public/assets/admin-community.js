const $=id=>document.getElementById(id);
const ui=Object.fromEntries(['kind','mode','feedback','round-info','rules','actions','create','entry-info','entries',
 'result-info','draws','rehearsal','slot','join','leave'].map(k=>[k,$(k)]));
const errorText={
 COMMUNITY_DISABLED:'A Közösség kezelője nincs bekapcsolva.',
 COMMUNITY_LIVE_LOCKED:'Az éles jelentkezés még zárolva van.',
 COMMUNITY_RULES_OR_DEADLINE_INVALID:'A cím, a szabály vagy a határidő hiányzik vagy nem érvényes.',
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
function item(text){const li=document.createElement('li');li.textContent=text;return li}
function format(ms){return new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short'}).format(ms)}
function button(text,action,available=true){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=!available;
 b.onclick=()=>mutate({action,roundId:state?.round?.id,...(action==='draw'?{expectedDraws:state?.draws?.length??0}:
  action==='publish'?{expectedDrawId:state?.draws?.[0]?.id}: {})});return b;
}
function render(){
 const {round=null,entries=[],draws=[],providerReady=false,canActivate=false}=state??{};
 const key=JSON.stringify([endpoint(),round?.id,round?.status,round?.deadline_at!==null&&round?.deadline_at<=Date.now(),entries,draws,providerReady,canActivate]);
 if(key===uiState)return;uiState=key;
 const expired=!!round?.deadline_at&&round.deadline_at<=Date.now(), active=round?.status==='open'&&!expired;
 const waiting=entries.filter(e=>e.status==='waiting').length;
 ui['round-info'].textContent=round?round.title+' · '+(active?'Nyitva':round.status==='draft'?'Vázlat':'Lezárva')+
  (round.deadline_at?' · Határidő: '+format(round.deadline_at):''):'Még nincs program ebben a módban.';
 ui.rules.textContent=round?.rules??'';
 ui['entry-info'].textContent=game()?waiting+' várakozó.':waiting+' érvényes nevezés.';
 ui.entries.replaceChildren(...entries.map(e=>item(e.login+({waiting:' · aktív',called:' · behívva',left:' · visszalépett'}[e.status]??''))));
 ui.draws.replaceChildren(...draws.map(d=>item(d.login+' · '+format(d.drawn_at)+(d.published_at?' · kint az oldalon':' · csak az adminban'))));
 ui['result-info'].textContent=game()?'A következő behívható néző mindig a legrégebb óta váró.':
 'Minden húzás megmarad. Az újrasorsolás nem törli a nevezőket, és már kihúzott nézőt nem választ újra.';
 ui.actions.replaceChildren();
 if(round){
  if(round.status==='draft')ui.actions.append(button('Jelentkezés megnyitása','open',canActivate&&!expired));
  if(round.status==='open')ui.actions.append(button('Jelentkezés lezárása','close'));
  if(game()&&round.opened_at)ui.actions.append(button('Következő behívása','next',waiting>0));
  if(!game()&&(round.status==='closed'||(round.status==='open'&&expired))){
   ui.actions.append(button(draws.length?'Újrasorsolás':'Sorsolás','draw',waiting>draws.length));
   if(!rehearsal()&&draws.length&&!draws[0].published_at)ui.actions.append(button('Eredmény közzététele','publish',canActivate));
  }
 }
 ui.create.hidden=!state||active;
 if(!ui.create.hidden){
  ui.create.elements.rules.required=!game();ui.create.elements.deadline.required=!game();
 }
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
 }catch(e){if(token===generation)info(errorText[e.message]??'Nem sikerült menteni a műveletet.');return false;}
 finally{pending=false}
}
ui.create.addEventListener('submit',async e=>{
 e.preventDefault();const fd=new FormData(ui.create),d=String(fd.get('deadline')??'');
 let deadline=null;if(d){const ms=Date.parse(d);if(!Number.isFinite(ms)){info('Érvénytelen határidő.');return}deadline=new Date(ms).toISOString()}
 if(await mutate({action:'create',title:fd.get('title'),rules:fd.get('rules'),deadline}))ui.create.reset();
});
for(const join of [true,false]){
 (join?ui.join:ui.leave).onclick=()=>mutate({action:'rehearse',roundId:state?.round?.id,slot:Number(ui.slot.value),
  command:game()?(join?'!kor':'!kilep'):(join?'!nyeremeny':'!visszavon')});
}
function poll(){clearTimeout(pollTimer);pollTimer=setTimeout(async()=>{if(!document.hidden&&!pending)await load();poll()},15000)}
function select(){generation++;state=null;uiState='';info('Betöltés…');render();void load(true);poll()}
ui.kind.addEventListener('change',select);ui.mode.addEventListener('change',select);select();
