"use strict";
// Shared, synthetic-only draft rehearsal. Never uses the runtime send path.
(function(){
 const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const roles=new Set(["","subscriber","founder","regular","vip","moderator","broadcaster"]);
 const liveStates=new Set(["unknown","live","offline"]);
 const make=(doc,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const fallbackReasons={NO_COMMAND:"Ez nem a piszkozat kezdőjelével indított parancs.",COMMAND_UNKNOWN:"Nincs ilyen parancs vagy alias a piszkozatban.",COMMAND_DISABLED:"A parancs ki van kapcsolva.",ROLE_DENIED:"A kiválasztott mintaszerepkör nem jogosult.",AVAILABILITY_DENIED:"A parancs a választott adásállapotban nem használható.",ARGUMENT_POLICY_DENIED:"A megadott paraméterek nem felelnek meg a feltételeknek.",TEMPLATE_VARIABLE_UNAVAILABLE:"A mintakörnyezetből hiányzik egy válaszváltozó.",POINTS_INSUFFICIENT:"A tesztnéző mintaegyenlege 0 pont."};
 const exact=(value,required,optional=[])=>record(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>required.includes(k)||optional.includes(k));
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(v)&&!['__proto__','prototype','constructor'].includes(v);
 const uid=v=>typeof v==='string'&&/^[1-9][0-9]{0,31}$/u.test(v);
 const safeText=v=>typeof v==='string'&&v.length<=1000&&[...v].length<=500&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
 const triggers={'chat.command':'Chatparancs','chat.keyword':'Kulcsszó','chat.keyword.any':'Kulcsszavak','chat.welcome':'Nézőköszöntés',timer:'Időzítő','stream.online':'Adás indul','stream.offline':'Adás véget ér','channel.follow':'Követés','channel.subscribe':'Feliratkozás','channel.subscription.message':'Feliratkozási üzenet','channel.raid':'Raid','channel.cheer':'Bits','channel.subscription.gift':'Ajándék feliratkozás','channel.hype_train.begin':'Hype Train indul','channel.hype_train.end':'Hype Train lezárul','channel.channel_points_custom_reward_redemption.add':'Csatornapontos beváltás','channel.bits.use':'Bits használat','channel.custom_power_up_redemption.add':'Egyéni Power-up','channel.ad_break.begin':'Reklámszünet','channel.shoutout.create':'Shoutout elküldve','channel.shoutout.receive':'Shoutout érkezett','channel.hype_train.progress':'Hype Train haladás','channel.goal.begin':'Cél indult','channel.goal.progress':'Cél változott','channel.goal.end':'Cél lezárult','community.queue.join':'Várólista csatlakozás','community.giveaway.close':'Sorsolás lezárása','admin.manual':'Kézi admin esemény'};
 const obsTypes=new Set(['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer','channel.raid']);
 const chatTypes=new Set(['chat.command','chat.keyword','chat.keyword.any','chat.welcome']);
 const caps={'chat.reply':'twitch.chat.send','chat.announcement':'twitch.chat.announce','twitch.shoutout':'twitch.shoutout','counter.increment':'counter.write','loyalty.credit':'loyalty.credit','overlay.emit':'overlay.emit','admin.notify':'admin.notify','community.join':'community.join'};
 const states={ready:'Tervezett lépés van',waiting:'Várakozás a mintában',complete:'Befejeződött tervezett művelet nélkül',blocked:'Blokkolt minta'};
 const traceStates={ready:'Tervezett',simulated:'Szimulált',succeeded:'Minta feltétel értékelve',failed:'Sikertelen',waiting:'Várakozó',skipped:'Kihagyott',stopped:'Megállt',blocked:'Blokkolt'};
 const reasons={INVALID_CONTEXT:'Érvénytelen mintakörnyezet',INVALID_FLOW:'Érvénytelen folyamat',SITE_CHANNEL_MISMATCH:'Eltérő saját munkaterület vagy csatorna',STALE_REVISION:'Elavult verzió',KILL_SWITCH:'Kikapcsolt állapot',UNVERIFIED_EVENT:'Nem igazolt esemény',EXPIRED:'Lejárt minta',TRIGGER_MISMATCH:'Eltérő indítóesemény',INVALID_CHECKPOINT:'Érvénytelen állapot',INVALID_CHECKPOINT_ORDER:'Érvénytelen sorrend',DEPENDENCY:'Függőségre vár',VARIABLE_UNAVAILABLE:'A mintából hiányzik a feltétel változója',TRUE:'Igaz ág',FALSE:'Hamis ág',DEADLINE:'A próba 60 mp-es határidején túl',RECONCILE:'Bizonytalan előzmény',CLAIMED:'Függő művelet',CAPABILITY_UNAVAILABLE:'A mintában nincs képesség',ACTION_INPUT_UNAVAILABLE:'A mintából hiányzik a művelet adata'};
 const reasonOk=v=>typeof v==='string'&&Object.hasOwn(reasons,v);
 function matchingText(value,template){
  if(!safeText(value)||!value.trim()||typeof template!=='string')return false;
  const parts=template.split(/\{\{[a-z0-9_.]+\}\}/gu);
  if(parts.length===1)return value===template;
  if(parts.length>17||!value.startsWith(parts[0])||!value.endsWith(parts.at(-1)))return false;
  let offset=parts[0].length,end=value.length-parts.at(-1).length;
  for(const part of parts.slice(1,-1)){const i=value.indexOf(part,offset);if(i<0||i+part.length>end)return false;offset=i+part.length;}
  return offset<=end;
 }
 function traceMatches(node,tr){
  if(tr.state==='skipped')return !Object.hasOwn(tr,'reason');
  if(tr.state==='waiting')return tr.reason==='DEPENDENCY';
  if(node.kind==='stop')return tr.state==='stopped'&&!Object.hasOwn(tr,'reason');
  if(node.kind==='condition'||node.kind==='chance')return tr.state==='succeeded'&&['TRUE','FALSE'].includes(tr.reason)||tr.state==='blocked'&&tr.reason==='VARIABLE_UNAVAILABLE';
  if(node.kind==='action'||node.kind==='delay')return tr.state==='simulated'&&!Object.hasOwn(tr,'reason')||tr.state==='blocked'&&['DEADLINE','CAPABILITY_UNAVAILABLE','ACTION_INPUT_UNAVAILABLE'].includes(tr.reason);
  return false;
 }
 function validAction(a,node){
  if(!record(a)||node?.kind!=='action'||!record(node.action)||a.kind!==node.action.kind||!Object.hasOwn(caps,a.kind))return false;
  const src=node.action;
  switch(a.kind){
   case 'chat.reply':case 'admin.notify':return exact(a,['kind','text'])&&matchingText(a.text,src.text);
   case 'chat.announcement':return exact(a,['kind','text','color'])&&matchingText(a.text,src.text)&&['primary','blue','green','orange','purple'].includes(a.color)&&a.color===src.color;
   case 'twitch.shoutout':return exact(a,['kind','targetChannelId'])&&uid(a.targetChannelId)&&(typeof src.target?.literal==='string'?a.targetChannelId===src.target.literal:src.target?.variable==='user.id'&&a.targetChannelId==='102');
   case 'counter.increment':return exact(a,['kind','counterId','delta'])&&id(a.counterId)&&a.counterId===src.counterId&&int(a.delta,1,100)&&a.delta===src.delta;
   case 'loyalty.credit':return exact(a,['kind','delta','userId'])&&a.userId==='102'&&int(a.delta,1,1000)&&a.delta===src.delta;
   case 'overlay.emit':return exact(a,['kind','overlayId','event'],['text'])&&id(a.overlayId)&&a.overlayId===src.overlayId&&['raid','follow','sub','resub','cheer','online','offline','reward','milestone','custom'].includes(a.event)&&a.event===src.event&&(Object.hasOwn(a,'text')?Object.hasOwn(src,'text')&&matchingText(a.text,src.text):!Object.hasOwn(src,'text'));
   case 'community.join':return exact(a,['kind','queueId','userId'])&&id(a.queueId)&&a.queueId===src.queueId&&a.userId==='102';
  }
  return false;
 }
 function reviewFlowResults(draft,response,revision,primary){
  if(!record(draft)||!Array.isArray(draft.flows)||draft.flows.length>40||response?.simulationOnly!==true||!Array.isArray(response.flows)||response.flows.length!==draft.flows.length||!int(revision,0,Number.MAX_SAFE_INTEGER-1)||typeof primary!=='boolean')return null;
  const own=new Map();for(const f of draft.flows){if(!record(f)||!id(f.id)||own.has(f.id)||!record(f.trigger)||!Object.hasOwn(triggers,f.trigger.kind)||typeof f.enabled!=='boolean'||!Array.isArray(f.nodes)||f.nodes.length<1||f.nodes.length>32||f.nodes.some(n=>!record(n)||!id(n.id))||new Set(f.nodes.map(n=>n.id)).size!==f.nodes.length)return null;own.set(f.id,f);}
  const rows=[],seen=new Set();
  for(const plan of response.flows){
   if(!exact(plan,['id','source','status','mode','intents','trace'],['reason'])||!own.has(plan.id)||seen.has(plan.id)||plan.mode!=='dry-run'||!Object.hasOwn(states,plan.status)||Object.hasOwn(plan,'reason')&&!reasonOk(plan.reason)||!Array.isArray(plan.trace)||plan.trace.length>32||!Array.isArray(plan.intents)||plan.intents.length>32||(plan.status==='ready')!==(plan.intents.length>0))return null;
   const f=own.get(plan.id),kind=f.trigger.kind,source=plan.source,native=kind==='stream.online'||kind==='stream.offline',provider=native||kind.startsWith('channel.');
   if(!exact(source,['triggerKind','draftEnabled','privatePath','managedNativeStream','managedObsSource','managedChatPath'])||source.triggerKind!==kind||source.draftEnabled!==f.enabled||source.privatePath!==(provider?(primary?'first_site_provider':'provider_first_site_only'):kind==='chat.command'||kind==='chat.keyword'?'private_chat':'none')||source.managedObsSource!==obsTypes.has(kind)||source.managedChatPath!==(chatTypes.has(kind)?'bounded_chat_trigger':'none')||!(native?['literal_shape','unsupported_shape'].includes(source.managedNativeStream):source.managedNativeStream==='none'))return null;
   if(source.managedNativeStream==='literal_shape'){const n=f.nodes[0],txt=n?.action?.text;if(f.id.length>123||f.trigger.reference!==undefined||f.nodes.length!==1||!Array.isArray(f.edges)||f.edges.length!==0||f.entry!==n.id||n.kind!=='action'||n.action?.kind!=='chat.reply'||typeof txt!=='string'||!txt.trim()||[...txt.normalize('NFC').trim()].length>500||txt.trimStart().startsWith('/')||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(txt))return null;}
   const nodes=new Map(f.nodes.map(n=>[n.id,n])),traces=new Map(),intents=new Map();
   for(const tr of plan.trace){if(!exact(tr,['nodeId','state'],['reason'])||!nodes.has(tr.nodeId)||traces.has(tr.nodeId)||!Object.hasOwn(traceStates,tr.state)||Object.hasOwn(tr,'reason')&&!reasonOk(tr.reason)||!traceMatches(nodes.get(tr.nodeId),tr))return null;traces.set(tr.nodeId,tr);}
   for(const item of plan.intents){if(!record(item)||!['action','delay'].includes(item.kind)||!exact(item,['nodeId','effectKey','executable','dueAtMs','expiresAtMs','kind'],item.kind==='action'?['capability','action']:[])||!nodes.has(item.nodeId)||intents.has(item.nodeId)||item.executable!==false||!int(item.dueAtMs,0,Number.MAX_SAFE_INTEGER)||!int(item.expiresAtMs,item.dueAtMs+1,Number.MAX_SAFE_INTEGER)||typeof item.effectKey!=='string'||item.effectKey.length>640||traces.get(item.nodeId)?.state!=='simulated')return null;
    const parts=item.effectKey.split(':');if(parts.length!==6||!id(parts[0])||(parts[0]==='site-default')!==primary||parts[1]!==f.id||parts[2]!==String(revision+1)||parts[3]!=='simulation'||parts[4]!==item.nodeId||parts[5]!=='simulation')return null;
    const node=nodes.get(item.nodeId);if(item.kind==='delay'?(node.kind!=='delay'||!int(node.seconds,1,86400)||Object.hasOwn(item,'capability')||Object.hasOwn(item,'action')):(item.capability!==caps[node.action?.kind]||!validAction(item.action,node)))return null;intents.set(item.nodeId,item);
   }
   if(plan.trace.some(t=>(t.state==='simulated')!==intents.has(t.nodeId)))return null;
   const expectedStatus=plan.intents.length?'ready':plan.reason||plan.trace.some(t=>t.state==='blocked')?'blocked':plan.trace.some(t=>t.state==='waiting')?'waiting':'complete';if(plan.status!==expectedStatus)return null;
   if(plan.trace.length!==f.nodes.length&&!(plan.status==='blocked'&&plan.trace.length===0&&plan.intents.length===0&&reasonOk(plan.reason)))return null;
   rows.push({id:f.id,flow:f,source,plan});seen.add(f.id);
  }
  return rows;
 }
 function describeIntent(intent,node){
  if(intent.kind==='delay')return 'Szintetikus késleltetés: '+node.seconds+' mp; nincs várólista vagy ütemezés.';
  const a=intent.action;switch(a.kind){
   case 'chat.reply':return 'Minta chatválasz: '+a.text;
   case 'chat.announcement':return 'Minta bejelentés ('+a.color+'): '+a.text;
   case 'twitch.shoutout':return 'Minta shoutout cél: '+a.targetChannelId+'; nincs küldés.';
   case 'counter.increment':return 'Minta számláló '+a.counterId+': +'+a.delta+'; nincs írás.';
   case 'loyalty.credit':return 'Minta pontjóváírás: +'+a.delta+'; nincs pontművelet.';
   case 'overlay.emit':return 'Minta overlay '+a.overlayId+' · '+a.event+(a.text===undefined?'':': '+a.text)+'; nincs OBS-kézbesítés.';
   case 'admin.notify':return 'Minta adminértesítés: '+a.text;
   case 'community.join':return 'Minta várólista: '+a.queueId+'; nincs csatlakozás.';
  }
  return 'Ismeretlen művelet.';
 }
 function mount(doc,{ids,context,readDraft,simulate,notify,explain}){
  const [message,role,live,run,raw,draft]=ids.map(id=>doc.getElementById(id));
  if(!message||!role||!live||!run||!raw||!draft)return null;
  const summary=make(doc,"div","A szimuláció még nem futott.");summary.id=raw.id==="result"?"bot-result-summary":"tenant-sim-summary";summary.className="beginner-status";summary.setAttribute("role","status");
  const description=make(doc,"p","Szintetikus próba a jelenlegi (akár mentetlen) piszkozatból. Nem küld Twitch-üzenetet, nem aktivál szabályt, nem von le pontot és nem használ élő fiókadatokat.");description.className="note";
  const label=make(doc,"label","Parancs kiválasztása a próbaüzenethez"),select=make(doc,"select");select.id=raw.id+"-command";label.htmlFor=select.id;
  const use=make(doc,"button","Próbaüzenet kitöltése");use.type="button";use.id=raw.id+"-use-command";
  message.after(label,select,use);raw.before(description,summary);
  const review=make(doc,'section');review.className='bot-card synthetic-flow-review';review.id=raw.id+'-flow-review';const reviewTitle=make(doc,'h3','Szintetikus folyamat-áttekintő'),reviewLabel=make(doc,'label','Saját piszkozatfolyamat kiválasztása'),flowSelect=make(doc,'select');flowSelect.id=raw.id+'-flow-select';reviewLabel.htmlFor=flowSelect.id;const reviewStatus=make(doc,'p','Futtass egy mintaszimulációt.');reviewStatus.id=raw.id+'-flow-status';reviewStatus.setAttribute('role','status');const flowDetail=make(doc,'div');flowDetail.id=raw.id+'-flow-detail';review.append(reviewTitle,make(doc,'p','Minden gráf külön szintetikus indítóeseményből értékelődik, nem a próba-chat automatikus találata. Csak mintaadatok és szerkezeti útvonalak; nincs éles Twitch/OBS-jogosultság vagy futtatás.'),reviewLabel,flowSelect,reviewStatus,flowDetail);raw.before(review);
  let generation=0,request=null,rendered=false,authorized=false,suspended=false,previous=null,optionsKey="";
  const snapshot=()=>{const c=context();return !authorized||suspended||!c?null:{revision:c.revision,draft:c.snapshot,text:message.value,role:role.value,live:live.value};};
  const key=s=>s?JSON.stringify([s.revision,s.draft,s.text,s.role,s.live]):null;
  let reviewed=null,reviewTimer=0,reviewEpoch=0,reviewInFlight=false;
  const reviewExposed=()=>review.isConnected&&!review.closest('[hidden]')&&!doc.hidden;
  function clearReview(message){reviewEpoch++;reviewInFlight=false;clearTimeout(reviewTimer);reviewTimer=0;reviewed=null;const none=make(doc,'option','Válassz folyamatot');none.value='';flowSelect.replaceChildren(none);flowSelect.disabled=true;flowDetail.replaceChildren();reviewStatus.textContent=message||'Futtass egy új mintaszimulációt.';}
  function showFlow(){
   flowDetail.replaceChildren();if(!reviewed||!reviewExposed()||reviewed.key!==key(snapshot())||performance.now()>=reviewed.expires){clearReview('A szimulációs áttekintő lejárt vagy megváltozott.');return;}
   const row=reviewed.rows.find(x=>x.id===flowSelect.value);if(!row){reviewStatus.textContent='Válassz egy saját folyamatot.';return;}
   const {flow,source,plan}=row;reviewStatus.textContent='Saját '+flow.id+' · '+triggers[source.triggerKind]+' · '+(source.draftEnabled?'engedélyezve a piszkozatban':'kikapcsolva a piszkozatban (a minta ettől még értékelhető)');
   flowDetail.append(make(doc,'h4',states[plan.status]+' · '+plan.intents.length+' szintetikus lépés'));
   if(plan.reason)flowDetail.append(make(doc,'p',reasons[plan.reason]));
   const paths=make(doc,'ul');
   const privateLabels={first_site_provider:'Saját bot provider útvonal: első munkaterület, külön aktuális Twitch/EventSub kapcsolat és élő kiadás szükséges.',provider_first_site_only:'Saját bot provider útvonal: csak az első munkaterületen, itt nem igazolt.',private_chat:'Saját bot chat útvonal: külön jogosultság és támogatott szerkezet szükséges.',none:'Saját bot útvonal: ehhez a triggerhez nincs igazolt útvonal.'};
   paths.append(make(doc,'li',privateLabels[source.privatePath]));
   if(source.managedNativeStream!=='none')paths.append(make(doc,'li',source.managedNativeStream==='literal_shape'?'Közös natív stream: egyetlen literális válasz szerkezete illeszkedik; külön aktuális natív függőség-ellenőrzés és aktiválás szükséges.':'Közös natív stream: ez a gráf nem az egyetlen literális chatválasz támogatott alakja.'));
   if(source.managedChatPath==='bounded_chat_trigger')paths.append(make(doc,'li','Közös chat útvonal: korlátozott trigger; a konkrét szerep, gráf és kiadás még külön ellenőrzendő.'));
   if(source.managedObsSource)paths.append(make(doc,'li','Külön közös OBS-eseményforrás típusa: az OBS-engedély nem chatfolyamat-engedély és nem általános műveletkapu.'));
   flowDetail.append(paths);
   const list=make(doc,'ol');for(const tr of plan.trace){const n=flow.nodes.find(x=>x.id===tr.nodeId),item=make(doc,'li');const intent=plan.intents.find(x=>x.nodeId===tr.nodeId);item.append(make(doc,'strong',n.id+' · '+traceStates[tr.state]));if(tr.reason)item.append(make(doc,'p',reasons[tr.reason]));if(intent)item.append(make(doc,'p',describeIntent(intent,n)));else if(n.kind==='condition')item.append(make(doc,'p','Feltétel: '+String(n.variable??'ismeretlen')));else if(n.kind==='chance')item.append(make(doc,'p','Minta véletlen ág, nem tényleges sorsolás.'));list.append(item);}
   if(list.children.length)flowDetail.append(list);else flowDetail.append(make(doc,'p','Nincs tervezett lépés ebben a mintában.'));
   flowDetail.append(make(doc,'p','A szolgáltatói eseményadatok (nézőszám, összeg, beváltás stb.) nem élő adatok; hiányzó változó blokkolhat. Késleltetés, pont, queue, OBS és chat itt csak terv, nem futtatás.'));
  }
  flowSelect.addEventListener('change',showFlow);
  function mountReview(r,d,s,turn){
   if(turn!==reviewEpoch)return;clearReview();const rows=reviewFlowResults(d,r,s.revision,raw.id==='result');if(rows===null){reviewStatus.textContent='A saját folyamatok szintetikus eredménye nem ellenőrizhető.';return;}
   if(!rows.length){reviewStatus.textContent='Nincs folyamat ebben a piszkozatban.';return;}
   if(!reviewExposed())return;
   reviewed={rows,key:key(s),expires:performance.now()+60000};for(const row of rows){const option=make(doc,'option',triggers[row.source.triggerKind]+' · '+row.id+(row.source.draftEnabled?'':' · kikapcsolva'));option.value=row.id;flowSelect.append(option);}flowSelect.disabled=false;reviewStatus.textContent=rows.length+' saját folyamat · válassz egyet. Nincs új lekérés.';reviewTimer=setTimeout(()=>clearReview('A folyamat-áttekintő lejárt. Futtass új mintaszimulációt.'),60000);
  }
  clearReview();const closeReview=()=>{if(reviewed||reviewInFlight)clearReview('A nézet bezárult. Futtass új mintaszimulációt.');};doc.addEventListener('visibilitychange',()=>{if(doc.hidden)closeReview();});doc.addEventListener('click',e=>{const tab=e.target?.closest?.('[role=tab]');if(tab&&tab.getAttribute('aria-selected')!=='true')closeReview();},true);for(const event of ['sanci-admin-subview','hashchange','popstate'])window.addEventListener(event,closeReview);const reviewObserver=new MutationObserver(()=>{if((reviewed||reviewInFlight)&&!reviewExposed())clearReview('A nézet bezárult. Futtass új mintaszimulációt.');});reviewObserver.observe(doc.body,{subtree:true,attributes:true,attributeFilter:['hidden','aria-selected']});
  const clear=(reason,report=false)=>{
   const had=!!request||rendered;generation++;request=null;rendered=false;
   clearReview(reason);summary.textContent=reason;raw.textContent="Nincs igazolt szimuláció.";
   raw.dispatchEvent(new CustomEvent("chatbot-simulation-invalidated"));
   if(report&&had)notify(reason);
  };
  function updateOptions(s){
   let choices=[];
   if(s)try{
    const d=readDraft();
    if(typeof d.prefix==="string"&&/^[!?.#$%&*+:-]$/.test(d.prefix)&&Array.isArray(d.commands))choices=d.commands.slice(0,200).flatMap(c=>record(c)&&typeof c.trigger==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}(?: [A-Za-z0-9][A-Za-z0-9_-]{0,31})?$/.test(c.trigger)?[{text:d.prefix+c.trigger,label:d.prefix+c.trigger+(c.enabled===true?"":" · kikapcsolva")}]:[]);
   }catch{}
   const next=JSON.stringify(choices);
   if(next!==optionsKey){const old=select.value;optionsKey=next;const manual=make(doc,"option","Kézi próbaüzenet");manual.value="";select.replaceChildren(manual);for(const c of choices){const option=make(doc,"option",c.label);option.value=c.text;select.append(option);}select.value=choices.some(c=>c.text===old)?old:"";}
   select.disabled=!s||!choices.length;use.disabled=select.disabled||!select.value;
  }
  function sync(){
   const s=snapshot(),k=key(s);
   if(k!==previous){if(request||rendered)clear(s?"A piszkozat vagy a próbaadat megváltozott. Futtasd újra a szimulációt.":"A munkaterület vagy a mentett állapot megváltozott. Futtasd újra a szimulációt.",true);previous=k;}
   updateOptions(s);run.disabled=!s||!!request||!s.text.trim()||s.text.length>500||!roles.has(s.role)||!liveStates.has(s.live);
   for(const input of [message,role,live])input.disabled=!s;
  }
  function invalidate(reason,report=false){clear(reason,report);previous=key(snapshot());sync();}
  function onInput(){const had=!!request||rendered;invalidate("A próbaadat megváltozott. Futtasd újra a szimulációt.",had);}
  for(const input of [message,role,live]){input.addEventListener("input",onInput);input.addEventListener("change",onInput);}
  for(const event of ["input","change","chatbot-draft-changed"])draft.addEventListener(event,onInput);
  select.addEventListener("change",()=>{use.disabled=select.disabled||!select.value;});
  use.addEventListener("click",()=>{if(use.disabled||!snapshot())return;message.value=select.value;onInput();message.focus();});
  doc.addEventListener("chatbot-status",()=>{if(suspended)return;authorized=true;invalidate("A munkaterület állapota frissült. Futtass új szimulációt.");});
  doc.addEventListener("chatbot-workspace-invalidated",()=>{authorized=false;message.value="";role.value="";live.value="unknown";invalidate("A munkaterület jogosultságát újra ellenőrizni kell.",true);});
  window.addEventListener("pagehide",()=>{suspended=true;authorized=false;message.value="";role.value="";live.value="unknown";invalidate("A munkaterületet újra ellenőrizni kell.",true);});
  function render(r){
   if(!record(r)||r.simulationOnly!==true||!record(r.command)||!["ready","blocked","ignored"].includes(r.command.status)||r.command.status==="ready"&&!record(r.command.intent))throw Error("A szimuláció eredménye nem igazolható.");
   const c=r.command;
   summary.replaceChildren(make(doc,"strong",c.status==="ready"?"A parancs végrehajtható lenne":"A parancs nem küldene választ"));
   if(c.status==="ready")summary.append(make(doc,"p",typeof c.intent.message==="string"&&c.intent.message?c.intent.message:"A terv nem tartalmaz chatválaszt; a művelet nem történt meg."));
   else {const reason=typeof c.reason==="string"?c.reason:"";summary.append(make(doc,"p",explain?explain(reason,"Nincs értékelhető parancs."):fallbackReasons[reason]||"A mintában a parancs nem végrehajtható."));}
   if(record(r.moderation)&&["match","allow","skip"].includes(r.moderation.status)){
    const text={match:"Szabálytalálat – csak javasolt intézkedés, nincs valódi szankció.",allow:"A minta átmegy a moderációs szűrőn.",skip:"A moderációs próba kimaradt."}[r.moderation.status];
    summary.append(make(doc,"p","Moderáció: "+text));
   }
   if(Array.isArray(r.timers))summary.append(make(doc,"p","Időzítők: "+r.timers.filter(t=>t?.decision==="run").length+" / "+r.timers.length+" esedékes ebben a mintában."));
   if(Array.isArray(r.flows))summary.append(make(doc,"p",r.flows.length+" folyamat külön próbaindítással értékelve (nem az üzenet automatikus találatai)."));
   raw.textContent=JSON.stringify(r,null,2);rendered=true;
  }
  run.addEventListener("click",async()=>{
   sync();const s=snapshot();if(!s||run.disabled)return;
   let d;try{d=readDraft();}catch(e){summary.textContent=e.message||"Érvénytelen piszkozat.";return;}
   const token=++generation;request=token;rendered=false;clearReview('Szimuláció fut…');const reviewTurn=reviewEpoch;reviewInFlight=reviewExposed();summary.textContent="Szimuláció fut a jelenlegi próbaadatokkal…";raw.textContent="Folyamatban…";raw.dispatchEvent(new CustomEvent("chatbot-simulation-invalidated"));sync();
   const current=()=>generation===token&&request===token&&key(snapshot())===key(s);
   try{
    const r=await simulate({revision:s.revision,draft:d,text:s.text,badges:s.role?[s.role]:[],liveStatus:s.live});
    if(!current())return;render(r);mountReview(r,d,s,reviewTurn);
    raw.dispatchEvent(new CustomEvent("chatbot-simulation-complete",{detail:{snapshot:s.draft,result:r}}));
    notify("Szimuláció kész. Nem küldtünk Twitch-üzenetet.");
   }catch(e){if(current()){clearReview("A szimuláció nem ellenőrizhető.");summary.textContent=e.message||"A szimuláció nem ellenőrizhető.";raw.textContent="Nincs igazolt szimuláció.";notify(summary.textContent,true);}}
   finally{if(request===token){if(!current())clear("A próbaadat megváltozott. Futtasd újra a szimulációt.",true);request=null;sync();}}
  });
  sync();return {sync};
 }
 window.mountChatbotSimulator=mount;
 window.ChatbotFlowSimulationReview=Object.freeze({reviewFlowResults,describeIntent});
})();
