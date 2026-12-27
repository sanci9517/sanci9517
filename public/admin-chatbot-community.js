/* Exact managed community queue templates. Nothing here activates a command,
 * changes a community round, calls Twitch, or accepts arbitrary target IDs. */
const TOKEN=/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/,ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const controls=/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u;
const operations=Object.freeze([Object.freeze(['position','sor','Sorállapot']),Object.freeze(['join','kor','Jelentkezés a sorba']),Object.freeze(['leave','kilep','Kilépés a sorból'])]);
const giveawayOperations=Object.freeze([Object.freeze(['position','nyeremenyinfo','Saját nyereményjáték-jelentkezés']),Object.freeze(['join','nyeremeny','Ingyenes nyereményjáték-jelentkezés']),Object.freeze(['leave','visszavon','Nyereményjáték-jelentkezés visszavonása'])]);
const safeMs=v=>Number.isSafeInteger(v)&&v>=0;
const targetOkay=t=>!!t&&typeof t==='object'&&typeof t.channelId==='string'&&/^[1-9]\d{0,31}$/.test(t.channelId)&&typeof t.roundId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(t.roundId)&&('community.queue.position:'+t.channelId+':'+t.roundId).length<=128&&typeof t.title==='string'&&t.title.length>0&&t.title.length<=100&&!controls.test(t.title)&&safeMs(t.openedAtMs)&&(t.deadlineAtMs===null||safeMs(t.deadlineAtMs)&&t.deadlineAtMs>t.openedAtMs)&&Number.isSafeInteger(t.capacity)&&t.capacity>=1&&t.capacity<=500&&['all','subscriber','vip','moderator'].includes(t.requiredRole)&&typeof t.bindingVersion==='string'&&/^[a-f0-9]{64}$/.test(t.bindingVersion);
function token(raw){if(typeof raw!=='string'||raw.length>64||controls.test(raw))return null;const t=raw.trim(),v=t.startsWith('!')?t.slice(1):t;return TOKEN.test(v)?v.toLowerCase():null;}
export function previewCommunityQueue(draft,target,kind="game"){
 const giveaway=kind==="giveaway",ops=giveaway?giveawayOperations:operations;
 if(kind!=="game"&&!giveaway||giveaway&&(!target||target.requiredRole!=="all"||target.capacity!==500||target.deadlineAtMs===null||("community.giveaway.position:"+target.channelId+":"+target.roundId).length>128))return {ok:false,message:"Csak ingyenes, minden nézőnek nyitott célforduló választható."};
 if(!targetOkay(target)||!draft||typeof draft!=='object'||Array.isArray(draft)||draft.prefix!=='!'||!Array.isArray(draft.commands)||draft.commands.length>200||!Array.isArray(draft.timers)||!Array.isArray(draft.flows))return {ok:false,message:'A cél vagy a piszkozat nem ellenőrizhető. A sorparancsokhoz ! előtag szükséges.'};
 const ids=new Set(),occupied=new Set(),families=new Set(),compoundNames=new Set();
 for(const c of draft.commands){const aliases=c?.aliases===undefined?[]:c.aliases;if(!c||typeof c.id!=='string'||!ID.test(c.id)||ids.has(c.id)||!Array.isArray(aliases)||aliases.length>10)return {ok:false,message:'A parancslista nem ellenőrizhető.'};ids.add(c.id);const clean=typeof c.trigger==='string'&&c.trigger.length<=66&&!controls.test(c.trigger)?c.trigger.trim():'';const compound=(clean.startsWith('!')?clean.slice(1):clean).split(/ +/u);if(compound.length===2&&compound.every(v=>TOKEN.test(v))){const name=compound.join(' ').toLowerCase(),root=compound[0].toLowerCase();if(aliases.length||occupied.has(root)||compoundNames.has(name))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};compoundNames.add(name);families.add(root);continue;}for(const raw of [c.trigger,...aliases]){const n=token(raw);if(!n||occupied.has(n)||families.has(n))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};occupied.add(n);}}
 for(const root of families)occupied.add(root);
 // Dangling references do not silently acquire a new target via reused ID.
 for(const t of draft.timers)if(Array.isArray(t?.rotation?.items))for(const item of t.rotation.items)if(item?.kind==='command'&&typeof item.value==='string')ids.add(item.value);
 for(const f of draft.flows)if(f?.trigger?.kind==='chat.command'&&typeof f.trigger.reference==='string')ids.add(f.trigger.reference);
 let bytes;try{bytes=new TextEncoder().encode(JSON.stringify(draft)).length;}catch{return {ok:false,message:'A piszkozat nem ellenőrizhető.'};}
 const rows=[];let ready=0;
 for(const [operation,trigger,template] of ops){
  let stem=(giveaway?'community-giveaway-':'community-queue-')+trigger,id=stem,seq=2;while(ids.has(id))id=stem+'-'+seq++;
  const command={id,trigger,aliases:[],category:'Közösség',tags:[giveaway?'ingyenes-nyeremenyjatek':'varolista'],enabled:false,availability:'always',roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false},replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:5,pointsCost:0,template,actionRef:'community.'+(giveaway?'giveaway':'queue')+'.'+operation+':'+target.channelId+':'+target.roundId,locale:'hu'};
  const size=new TextEncoder().encode(JSON.stringify(command)).length+256;
  const reason=occupied.has(trigger)?'Ütköző parancsnév vagy alias: !'+trigger+'.':draft.commands.length+ready>=200?'A 200 parancsos korlát elérve.':bytes+size>65536?'A piszkozat méretkorlátja elérve.':null;
  rows.push({operation,command,ready:reason===null,reason});if(!reason){ready++;bytes+=size;ids.add(id);occupied.add(trigger);}
 }
 return {ok:true,rows,ready,skipped:rows.length-ready};
}
function projection(v,kind="game"){
 if(!v||v.source!=='stored_community_target'||v.providerVerified!==false||!['disabled','no_owned_open_target','unavailable','target_found'].includes(v.code)||!v.runtimeFlags||!operations.every(([op])=>typeof v.runtimeFlags[op]==='boolean')||v.runtimeFlags.join!==v.runtimeFlags.leave||v.runtimeFlags.join&&!v.runtimeFlags.position)return null;
 if(v.code==='target_found'&&(!targetOkay(v.target)||kind==='giveaway'&&(v.target.requiredRole!=='all'||v.target.capacity!==500||v.target.deadlineAtMs===null))||v.code!=='target_found'&&v.target!==null)return null;
 const target=v.target;return {code:v.code,runtimeFlags:{position:v.runtimeFlags.position,join:v.runtimeFlags.join,leave:v.runtimeFlags.leave},target:target?{channelId:target.channelId,roundId:target.roundId,title:target.title,openedAtMs:target.openedAtMs,deadlineAtMs:target.deadlineAtMs,capacity:target.capacity,requiredRole:target.requiredRole,bindingVersion:target.bindingVersion}:null};
}
const messages={disabled:'A közösségi célok tárolt ellenőrzése nincs engedélyezve.',no_owned_open_target:'Nincs igazolt saját, nyitott éles játékforduló a jelenlegi csatornaengedéllyel.',unavailable:'A tárolt cél nem ellenőrizhető.'};
export function mountCommunityQueueAuthoring(doc,{context,readTargets,apply,notify,readLifecycle,writeLifecycle,kind="game"}){
 const giveaway=kind==="giveaway",ops=giveaway?giveawayOperations:operations,prefix=giveaway?"community-giveaway":"community-queue";
 const anchor=doc.getElementById('twitch-starter-panel');if(!anchor)return {sync(){},invalidate(){}};
 const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(label)=>{const b=node('button',label);b.type='button';return b;};
 const panel=node('details');panel.id=prefix+'-panel';panel.className='beginner-details tenant-simulation';
 const instructions=node('p',giveaway?'Csak a saját tárolt, ingyenes, minden néző számára nyitott, határidős nyereményjáték választható. Nincs vásárlás, tét vagy pontköltség. A parancsok letiltott piszkozatként készülnek; nem húznak vagy publikálnak nyertest.':'Csak a saját tárolt, aktuálisan nyitott éles játékforduló választható. A közös bothoz készülő parancsok letiltott piszkozatként kerülnek hozzáadásra. A mentés és aktiválás külön lépés; a lekérdezés nem igazol élő Twitch-kapcsolatot.');instructions.className='note';
 const read=button(giveaway?'Saját nyereményjáték céljának lekérése':'Saját sor céljának lekérése'),preview=button(giveaway?'Nyereményjáték-parancsok előnézete':'Sorparancsok előnézete'),add=button('Kijelöltek hozzáadása letiltva'),clear=button('Cél törlése');
 const targetLabel=node('label',giveaway?'Ingyenes nyereményjáték':'Játékforduló'),select=node('select');select.id=prefix+'-target';targetLabel.append(select);
 const summary=node('p');summary.id=prefix+'-status';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
 const targetInfo=node('p');targetInfo.className='note';const rows=node('div');rows.id=prefix+'-results';rows.className='bot-card-list';const actions=node('div');actions.className='bot-actions';actions.append(read,preview,add,clear);panel.append(node('summary',giveaway?'Ingyenes nyereményjáték · !nyeremenyinfo / !nyeremeny / !visszavon':'Közösségi várólista · !sor / !kor / !kilep'),instructions,targetLabel,targetInfo,actions,summary,rows);
 anchor.parentNode.insertBefore(panel,anchor.nextSibling);
 let epoch=0,loading=false,pending=null,observation=null;
 const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
 function resetPreview(){pending=null;rows.replaceChildren();}
 function invalidate(message='Kérd le a saját célfordulót.'){epoch++;loading=false;observation=null;resetPreview();select.replaceChildren();targetInfo.textContent='';summary.textContent=message;select.disabled=true;preview.disabled=true;add.disabled=true;}
 function sync(){const current=context();if(observation&&!same(current,observation.context))invalidate('A munkaterület vagy piszkozat megváltozott.');read.disabled=!current||loading;for(const row of pending?.rows??[])row.checkbox.disabled=loading||!row.ready;select.disabled=!current||loading||!observation?.target;preview.disabled=!current||loading||!observation?.target||select.value!==observation.target.bindingVersion;add.disabled=!current||loading||!pending||!same(current,pending.context)||!pending.rows.some(r=>r.checkbox.checked&&!r.checkbox.disabled);clear.disabled=loading||(!observation&&!pending);}
 read.addEventListener('click',async()=>{
  const current=context();if(!current||loading)return;invalidate('A saját cél ellenőrzése…');const generation=epoch;loading=true;sync();
  try{const p=projection(await readTargets(),kind);if(generation!==epoch)return;if(!same(context(),current)){invalidate('A munkaterület megváltozott.');return;}if(!p)throw Error('projection');if(!p.target){summary.textContent=giveaway&&p.code==='no_owned_open_target'?'Nincs igazolt saját, nyitott ingyenes nyereményjáték.':messages[p.code];return;}
   observation={...p,context:current};const t=p.target,none=node('option','Válassz saját célfordulót');none.value='';const option=node('option',t.title+' · csatorna '+t.channelId);option.value=t.bindingVersion;select.replaceChildren(none,option);select.value='';targetInfo.textContent='Férőhely: '+t.capacity+' · jogosult szerep: '+({all:'mindenki',subscriber:'feliratkozó',vip:'VIP',moderator:'moderátor'}[t.requiredRole])+'. Runtime-kapuk: '+(giveaway?'!nyeremenyinfo ':'!sor ')+(p.runtimeFlags.position?'beállítva':'kikapcsolva')+', '+(giveaway?'!nyeremeny / !visszavon ':'!kor / !kilep ')+(p.runtimeFlags.join?'beállítva':'kikapcsolva')+'. Külön aktiválási ellenőrzés szükséges.';summary.textContent='Válassz célfordulót, majd kérj helyi előnézetet.';
  }catch{if(generation===epoch)invalidate('A saját cél nem igazolható.');}finally{if(generation===epoch)loading=false;sync();}
 });
 select.addEventListener('change',()=>{resetPreview();summary.textContent='Készíts új helyi előnézetet.';sync();});
 preview.addEventListener('click',()=>{
  const current=context();if(loading)return;if(!observation?.target||!same(current,observation.context)||select.value!==observation.target.bindingVersion){invalidate('A saját cél vagy piszkozat megváltozott.');sync();return;}resetPreview();let result;try{result=previewCommunityQueue(JSON.parse(current.snapshot),observation.target,kind);}catch{result={ok:false,message:'A piszkozat nem ellenőrizhető.'};}if(!result.ok){summary.textContent=result.message;sync();return;}
  const rendered=[];const update=()=>{if(!pending)return;summary.textContent=rendered.filter(x=>x.checkbox.checked&&!x.checkbox.disabled).length+' kijelölve · '+result.skipped+' kihagyva · mindig letiltva.';sync();};
  for(const item of result.rows){const box=node('article');box.className='bot-card';const check=node('input');check.type='checkbox';check.checked=item.ready;check.disabled=!item.ready;const label=node('label');label.className='bot-check';label.append(check,node('strong','!'+item.command.trigger+' · '+item.command.template));box.append(label,node('p',item.reason??'Pontos cél: '+observation.target.title+' · nincs alias, argumentum vagy pontköltség.'));rows.append(box);rendered.push({...item,checkbox:check});check.addEventListener('change',update);}
  pending={context:current,target:observation.target,rows:rendered,flags:observation.runtimeFlags};update();
 });
 add.addEventListener('click',async()=>{
  const current=context(),selected=pending;if(loading)return;if(!selected||!same(current,selected.context)||select.value!==selected.target.bindingVersion){invalidate('A saját cél vagy piszkozat megváltozott.');sync();return;}const chosen=selected.rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).map(r=>r.operation);if(!chosen.length)return;
  const generation=epoch;loading=true;sync();summary.textContent='A saját cél és jogosultság újbóli ellenőrzése…';
  try{const fresh=projection(await readTargets(),kind);if(generation!==epoch)return;if(!same(context(),current)||pending!==selected||!fresh?.target||fresh.target.bindingVersion!==selected.target.bindingVersion||JSON.stringify(fresh.target)!==JSON.stringify(selected.target)||ops.some(([op])=>fresh.runtimeFlags[op]!==selected.flags[op])){invalidate('A saját cél vagy piszkozat megváltozott. Kérd le újra.');return;}
   const draft=JSON.parse(current.snapshot),p=previewCommunityQueue(draft,fresh.target,kind);if(!p.ok)throw Error('draft');const additions=p.rows.filter(r=>r.ready&&chosen.includes(r.operation)).map(r=>r.command);if(additions.length!==chosen.length)throw Error('selection');draft.commands.push(...additions);invalidate();apply(draft);summary.textContent=additions.length+(giveaway?' letiltott nyereményjáték-parancs hozzáadva.':' letiltott sorparancs hozzáadva.')+' A mentett és éles kiadás változatlan.';notify?.(giveaway?'Nyereményjáték-parancsok a helyi piszkozatban. Külön mentés és aktiválás szükséges.':'Sorparancsok a helyi piszkozatban. Külön mentés és aktiválás szükséges.');
  }catch{if(generation===epoch)invalidate('A hozzáadás nem ellenőrizhető.');}finally{if(generation===epoch)loading=false;sync();}
 });
 clear.addEventListener('click',()=>{invalidate();sync();});invalidate();sync();
 const lifecycle=!giveaway&&typeof readLifecycle==='function'&&typeof writeLifecycle==='function'?mountCommunityQueueLifecycle(doc,panel,{context,readLifecycle,writeLifecycle,onMutation:()=>{invalidate('A játékforduló megváltozott. Kérd le újból a célját.');sync();}}):null;
 return {sync(){sync();lifecycle?.sync();},invalidate(message){invalidate(message);lifecycle?.invalidate(message);}};
}

const lifecycleActions={next:'Következő játékos behívása',pause:'Jelentkezések lezárása (a résztvevők megmaradnak)',resume:'Újranyitás 6 órára (a résztvevők megmaradnak)'};
function lifecycleProjection(value){
 if(!value||value.source!=='stored_community_lifecycle'||value.providerVerified!==false||!['disabled','unavailable','no_owned_round','round_found'].includes(value.code))return null;
 const t=value.target;if(value.code!=='round_found')return t===null?{code:value.code,target:null}:null;
 if(!targetOkay(t)||!['open','expired','closed'].includes(t.state)||!Number.isSafeInteger(t.waitingCount)||t.waitingCount<0||!Number.isSafeInteger(t.calledCount)||t.calledCount<0||!Number.isSafeInteger(t.totalCount)||t.totalCount<t.waitingCount+t.calledCount||t.totalCount>500||!t.actions||!Object.keys(lifecycleActions).every(a=>typeof t.actions[a]==='boolean')||t.actions.next&&(t.state!=='open'||t.waitingCount===0)||t.actions.pause!==(t.state!=='closed')||t.actions.resume&&t.state!=='closed'||(t.waitingCount===0?t.nextLogin!==null:typeof t.nextLogin!=='string'||!/^[A-Za-z0-9_]{1,25}$/.test(t.nextLogin)))return null;
 return {code:value.code,target:{...t,actions:{next:t.actions.next,pause:t.actions.pause,resume:t.actions.resume}}};
}
export function mountCommunityQueueLifecycle(doc,anchor,{context,readLifecycle,writeLifecycle,onMutation}){
 const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=label=>{const b=node('button',label);b.type='button';return b;};
 const panel=node('details');panel.id='community-lifecycle-panel';panel.className='beginner-details tenant-simulation';
 const text=node('p','Csak a saját tárolt éles játékfordulód kezelhető. A lezárás és újranyitás nem törli a résztvevőket vagy a behívott játékosokat. Az újranyitás új, hatórás jelentkezési időszakot indít. Nincs Twitch-művelet vagy botaktiválás.');text.className='note';
 const read=button('Saját forduló állapotának lekérése'),apply=button('Megerősített helyi művelet'),clear=button('Kijelölés elvetése');
 const summary=node('p');summary.id='community-lifecycle-status';summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
 const round=node('p');round.id='community-lifecycle-round';const info=node('p');info.id='community-lifecycle-counts';
 const action=node('select');action.id='community-lifecycle-action';const actionLabel=node('label','Művelet');actionLabel.append(action);
 const confirm=node('input');confirm.type='checkbox';confirm.id='community-lifecycle-confirm';const confirmLabel=node('label');confirmLabel.className='bot-check';const confirmText=node('span','Elolvastam a pontos műveletet, és jóváhagyom.');confirmLabel.append(confirm,confirmText);
 const buttons=node('div');buttons.className='bot-actions';buttons.append(read,apply,clear);panel.append(node('summary','Közösségi játékforduló · helyi kezelés'),text,round,info,actionLabel,confirmLabel,buttons,summary);anchor.parentNode.insertBefore(panel,anchor.nextSibling);
 let epoch=0,loading=false,observation=null;
 const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
 function invalidate(message='Kérd le a saját játékforduló állapotát.'){epoch++;loading=false;observation=null;round.textContent='';info.textContent='';summary.textContent=message;action.replaceChildren();action.value='';confirm.checked=false;confirmText.textContent='Elolvastam a pontos műveletet, és jóváhagyom.';sync();}
 function sync(){const current=context();if(observation&&!same(current,observation.context)){invalidate('A munkaterület megváltozott.');return;}const selected=observation?.target?.actions?.[action.value]===true;read.disabled=!current||loading;action.disabled=!current||loading||!observation;confirm.disabled=!current||loading||!selected;apply.disabled=!current||loading||!selected||!confirm.checked;clear.disabled=loading||!observation;}
 read.addEventListener('click',async()=>{const current=context();if(!current||loading)return;invalidate('Saját játékforduló ellenőrzése…');const generation=epoch;loading=true;sync();try{
  const p=lifecycleProjection(await readLifecycle());if(generation!==epoch)return;if(!same(context(),current)){invalidate('A munkaterület megváltozott.');return;}if(!p)throw Error('projection');if(!p.target){summary.textContent={disabled:'A fordulókezelés külön üzemeltetői engedélyezésre vár.',unavailable:'A forduló tárolt állapota nem igazolható.',no_owned_round:'Nincs kezelhető saját éles játékforduló a jelenlegi csatornaengedéllyel.'}[p.code];return;}
  observation={target:p.target,context:current};const t=p.target;round.textContent=t.title+' · csatorna '+t.channelId+' · '+({open:'jelentkezés nyitva',expired:'lejárt',closed:'lezárva'}[t.state]);info.textContent='Várakozó: '+t.waitingCount+' · behívott: '+t.calledCount+' · összes: '+t.totalCount+' · férőhely: '+t.capacity+' · következő: '+(t.nextLogin??'nincs')+'.';const none=node('option','Válassz pontos műveletet');none.value='';action.append(none);for(const [key,label] of Object.entries(lifecycleActions))if(t.actions[key]){const opt=node('option',label);opt.value=key;action.append(opt);}action.value='';summary.textContent='Külön válaszd ki és erősítsd meg a műveletet. A művelet előtt a szerver ismét ellenőrzi a pontos állapotot.';
 }catch{if(generation===epoch)invalidate('A forduló nem igazolható.');}finally{if(generation===epoch)loading=false;sync();}});
 action.addEventListener('change',()=>{confirm.checked=false;const key=action.value;confirmText.textContent=observation?.target.actions[key]?lifecycleActions[key]+(key==='next'?' · '+observation.target.nextLogin:'')+' — jóváhagyom.':'Elolvastam a pontos műveletet, és jóváhagyom.';sync();});confirm.addEventListener('change',sync);
 apply.addEventListener('click',async()=>{const selected=observation,key=action.value,current=context();if(loading)return;if(!selected||!same(current,selected.context)||selected.target.actions[key]!==true||!confirm.checked){invalidate('A kijelölés megváltozott.');return;}const generation=epoch;loading=true;sync();summary.textContent='A pontos, megerősített művelet ellenőrzése…';try{
  const result=await writeLifecycle({action:key,confirmed:true,channelId:selected.target.channelId,roundId:selected.target.roundId,bindingVersion:selected.target.bindingVersion});
  if(generation!==epoch)return;if(!same(context(),current)||observation!==selected){invalidate('A munkaterület megváltozott. Kérd le ismét az állapotot.');return;}if(result?.action!==key)throw Error('result');
  invalidate(({next:'A következő játékos behívva.',pause:'A jelentkezések lezárva, a résztvevők megmaradtak.',resume:'A forduló hat órára újranyitva, a résztvevők megmaradtak.'}[key])+' Kérd le az új állapotot.');onMutation?.();
 }catch{if(generation===epoch)invalidate('A művelet eredménye nem igazolható, vagy a forduló megváltozott. Nincs automatikus ismétlés; kérd le újra az állapotot.');}finally{if(generation===epoch)loading=false;sync();}});
 clear.addEventListener('click',()=>invalidate());invalidate();return {sync,invalidate};
}
