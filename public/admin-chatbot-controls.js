/* Private admin components. Drafts remain separate from activation. */
(() => {
 "use strict";
 const el=id=>document.getElementById(id);
 const node=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);if(cls)x.className=cls;return x;};
 const button=(label,fn)=>{const b=node('button',label);b.type='button';b.addEventListener('click',fn);return b;};
 const field=(label,control)=>{const l=node('label',label);l.append(control);return l;};
 const value=key=>el(key).value;
 const list=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
 const input=(type,value,onChange)=>{const f=node('input');f.type=type;if(type==='checkbox')f.checked=Boolean(value);else f.value=value??'';f.addEventListener('change',()=>onChange(type==='checkbox'?f.checked:type==='number'?Number(f.value):f.value));return f;};
 const select=(options,current,onChange)=>{const f=node('select');for(const [v,label] of options){const o=node('option',label);o.value=v;f.append(o);}f.value=current;f.addEventListener('change',()=>onChange(f.value));return f;};
 const changeDraft=fn=>{try{const d=JSON.parse(el('draft').value);fn(d);el('draft').value=JSON.stringify(d,null,2);el('draft').dispatchEvent(new Event('change'));el('draft').dispatchEvent(new Event('chatbot-draft-changed'));}catch{notice('Érvénytelen JSON – a módosítás nem történt meg.');}};
 const modLabels={phrase:'Kifejezésszűrő',link:'Linkszűrő',caps:'Nagybetűk',repetition:'Ismétlés',symbol:'Szimbólumok',emote:'Emote',flood:'Üzenetáradat',duplicate:'Duplikált üzenet',long:'Hosszú üzenet'};
 const ruleDefaults={phrase:{terms:['tesztkifejezés'],exceptions:[],ignoreDiacritics:false},link:{allowDomains:[],allowSubdomains:false,minLinks:1},caps:{minLetters:12,minPercent:85},repetition:{minRun:8},symbol:{minCharacters:15,minPercent:80},emote:{minEmotes:12},flood:{windowSeconds:10,minMessages:5},duplicate:{windowSeconds:30,minMessages:3},long:{maxCharacters:400}};
 const numLabels={minLinks:'Minimum link',minLetters:'Minimum betű',minPercent:'Minimum arány (%)',minRun:'Minimum ismétlés',minCharacters:'Minimum karakter',minEmotes:'Minimum emote',windowSeconds:'Időablak (mp)',minMessages:'Minimum üzenet',maxCharacters:'Maximum karakter'};
 const textLabels={terms:'Tiltott kifejezések (vesszővel)',exceptions:'Kivételek (vesszővel)',allowDomains:'Engedélyezett domainek (vesszővel)',ignoreDiacritics:'Ékezetek figyelmen kívül hagyása',allowSubdomains:'Aldomainek engedélyezése'};
 let ready=false, eventAvailable=false, eventBusy=false, rewardBusy=false;
 // Preset library: one conservative rule per kind, no replacement of existing rules.
 const presetRules={
  caps:{kind:'caps',minLetters:15,minPercent:90,detail:'Legalább 15 betű és 90% nagybetű.'},
  repetition:{kind:'repetition',minRun:10,detail:'Legalább 10 egymást követő ismétlődő karakter.'},
  symbol:{kind:'symbol',minCharacters:20,minPercent:85,detail:'Legalább 20 karakter és 85% szimbólum.'},
  flood:{kind:'flood',windowSeconds:10,minMessages:6,detail:'Legalább 6 üzenet 10 másodpercen belül ugyanattól a chatelőtől.'},
  duplicate:{kind:'duplicate',windowSeconds:30,minMessages:4,detail:'Legalább 4 azonos üzenet 30 másodpercen belül.'},
  emote:{kind:'emote',minEmotes:15,detail:'Legalább 15 igazolt emote egy üzenetben.'},
  link:{kind:'link',allowDomains:[],allowSubdomains:false,minLinks:1,detail:'Már egy nem engedélyezett linknél jelez. Jelenleg üres a domainkivételek listája; engedélyezés előtt állítsd be.'}
 };
 const modPresets=[
  ['light','Kímélő közösségi alapcsomag','Nagybetűs és ismétlődő üzenetekhez, magas küszöbökkel.',['caps','repetition','symbol']],
  ['spam','Aktív chat spamvédelme','Áradat, ismételt üzenetek és emote-spam felismeréséhez.',['flood','duplicate','emote']],
  ['links','Linkvédelem','Egy linkszűrő, a megbízható domainek később személyre szabhatók.',['link']],
  ['complete','Teljes kezdőcsomag','Mind a hét jelzésalapú szűrő. Tiltott kifejezéseket nem találunk ki helyetted.',['caps','repetition','symbol','flood','duplicate','emote','link']]
 ];
 const library=node('details',undefined,'moderation-library v3-chatbot-disclosure');library.id='moderation-preset-library';
 library.append(node('summary','Gyors beállítás · moderációs csomagok'),node('p','Az új szabályok kikapcsolt figyelmeztetésként kerülnek a piszkozatba. Nincs automatikus törlés, timeout vagy kitiltás. A már meglévő szabályok és a szabálymotor módja változatlanok.','note'));
 const presetSelect=select(modPresets.map(([id,label])=>[id,label]),'light',()=>{refreshPresetDescription();invalidatePreset();});presetSelect.id='moderation-preset-select';library.append(field('Csomag',presetSelect));
 const presetDescription=node('p',modPresets[0][2],'note'),presetResults=node('div',undefined,'moderation-preset-results'),presetStatus=node('p',undefined,'note');presetStatus.id='moderation-preset-status';presetStatus.setAttribute('role','status');
 let presetPending=null;
 const currentPreset=()=>modPresets.find(p=>p[0]===presetSelect.value);
 function refreshPresetDescription(){presetDescription.textContent=currentPreset()?.[2]||'';}
 function presetDraft(){const d=JSON.parse(el('draft').value),m=d?.moderation;if(!m||!Array.isArray(m.rules)||m.rules.some(r=>!r||typeof r.kind!=='string')||!['dry-run','enforce'].includes(m.mode))throw Error('Érvénytelen moderációs piszkozat.');return d;}
 function invalidatePreset(){presetPending=null;presetApply.disabled=true;presetResults.replaceChildren();presetStatus.textContent='A folytatáshoz készíts új előnézetet.';}
 const presetApply=button('Kijelölt szabályok hozzáadása',()=>{try{if(!ready||!presetPending)return;if(presetPending.snapshot!==el('draft').value){invalidatePreset();return;}const d=presetDraft(),used=new Set(d.moderation.rules.map(r=>r.kind)),selected=presetPending.rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled);if(!selected.length||selected.length+d.moderation.rules.length>32||selected.some(r=>used.has(r.kind))){invalidatePreset();return;}const rules=selected.map(({kind})=>{const {detail,...rule}=presetRules[kind];return {id:crypto.randomUUID(),enabled:false,exemptRoles:[],action:{kind:'warn'},steps:[],...structuredClone(rule)};});presetPending=null;presetApply.disabled=true;changeDraft(current=>current.moderation.rules.push(...rules));presetResults.replaceChildren();presetStatus.textContent=rules.length+' kikapcsolt figyelmeztetési szabály hozzáadva. A fenti szabálylistában ellenőrizd a kivételeket, engedélyezés után pedig próbáld ki a szimulátorban.';notice('Moderációs csomag hozzáadva a piszkozathoz; nincs éles módosítás.');}catch(e){presetStatus.textContent=e.message;}});
 presetApply.id='moderation-preset-apply';presetApply.disabled=true;
 const presetPreview=button('Moderációs csomag előnézete',()=>{invalidatePreset();try{if(!ready)return;const d=presetDraft(),selected=currentPreset(),used=new Set(d.moderation.rules.map(r=>r.kind)),capacity=Math.max(0,32-d.moderation.rules.length),rows=[];let remaining=capacity;if(!selected)return;
 const update=()=>{const count=rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).length;presetApply.disabled=!count||count>capacity;presetStatus.textContent=count+' kijelölve · '+rows.filter(r=>r.checkbox.disabled).length+' kihagyva · '+capacity+' szabad szabályhely.'+(count>capacity?' Csökkentsd a kijelölést.':'');};
 if(d.moderation.mode==='enforce')presetResults.append(node('p','A piszkozat szabálymotorja jelenleg éles módban van. Az új szabályok kikapcsoltak, az üzemmód nem változik. Engedélyezésük előtt válaszd a próbaüzemet és ellenőrizd a találatokat.','warn'));
 for(const kind of selected[3]){const r=presetRules[kind],row=node('div',undefined,'moderation-preset-row'),checkbox=node('input');checkbox.type='checkbox';const conflict=used.has(kind);checkbox.disabled=conflict||capacity===0;checkbox.checked=!checkbox.disabled&&remaining>0;if(checkbox.checked)remaining--;const label=field(modLabels[kind],checkbox);label.className='bot-check';row.append(label,node('p',r.detail),node('p',conflict?'Kihagyva: már van ilyen típusú szabály.':checkbox.disabled?'Kihagyva: elérted a 32 szabályos korlátot.':'Kikapcsolt · Figyelmeztetés · Nincs új felhasználói vagy szerepkör-kivétel.','note'));rows.push({kind,checkbox});checkbox.onchange=update;presetResults.append(row);}
 presetPending={snapshot:el('draft').value,rows};update();}catch(e){presetStatus.textContent=e.message;}});
 presetPreview.id='moderation-preset-preview';presetPreview.disabled=true;
 const presetActions=node('div',undefined,'bot-actions');presetActions.append(presetPreview,presetApply);const simulateLink=button('Ugrás a szimulátorhoz',()=>{el('bot-automation-tab')?.click();el('message')?.focus();});presetActions.append(simulateLink);
 library.append(presetDescription,presetActions,presetStatus,presetResults);el('moderationRules').after(library);
 el('draft').addEventListener('chatbot-draft-changed',()=>{if(presetPending)invalidatePreset();});el('draft').addEventListener('input',()=>{if(presetPending)invalidatePreset();});

 function renderModeration(){let m;try{m=JSON.parse(el('draft').value).moderation;if(!m||!Array.isArray(m.rules))return;}catch{return;}
  el('moderationMode').value=m.mode??'dry-run';el('moderationAllow').value=(m.allowUserIds??[]).join(', ');el('moderationRegular').value=(m.regularUserIds??[]).join(', ');
  const cards=el('moderationRules'),previous=[...cards.querySelectorAll('.v3-rule-row')],active=document.activeElement,activeRow=active?.closest('.v3-rule-row');
  const focusKey=active?.closest('label')?.firstChild?.textContent??(active?.matches('summary')?'summary':null);
  const expanded=new Set(previous.filter(row=>row.open).map(row=>row.dataset.ruleId));
  cards.replaceChildren();
  const mode=m.mode==='enforce'?'Éles mód':'Próbaüzem';
  el('moderation-list-count').textContent=m.rules.length+' szabály · '+m.rules.filter(r=>r?.enabled===true).length+' engedélyezett a piszkozatban · '+mode;
  const actionLabels={warn:'Figyelmeztetés',delete:'Üzenettörlés',timeout:'Némítás',ban:'Kitiltás (csak próbaüzem)'};
  m.rules.filter(r=>r&&typeof r.kind==='string').forEach(r=>{
   const title=modLabels[r.kind]??'Ismeretlen szabály',row=node('details',undefined,'v3-rule-row');row.dataset.ruleId=r.id;row.open=expanded.has(row.dataset.ruleId);
   const trigger=node('summary',undefined,'v3-rule-summary');
   const signals=Object.keys(ruleDefaults[r.kind]??{}).flatMap(k=>typeof r[k]==='number'&&numLabels[k]?[numLabels[k]+': '+r[k]]:[]);
   if(r.kind==='phrase'&&Array.isArray(r.terms))signals.push(r.terms.length+' tiltott kifejezés');
   const action=r.action?.kind??'warn',effect=action==='timeout'?(r.action?.durationSeconds??'—')+' mp némítás':actionLabels[action]??'Ellenőrizendő';
   trigger.append(node('strong',title),node('span',signals.join(' · ')||'Üzenetszűrés','v3-chatbot-preview'),node('span',effect),node('span',r.enabled===true?'Engedélyezett':'Kikapcsolt',r.enabled===true?'bot-pill good':'bot-pill'),node('span','Részletek','v3-rule-hint'));row.append(trigger);
   const card=node('div',undefined,'bot-rule v3-rule-fields');
   const mutate=fn=>{if(ready)changeDraft(d=>{const target=d.moderation.rules.find(x=>x.id===r.id);if(target)fn(target);});};
   const enabled=input('checkbox',r.enabled,v=>mutate(x=>x.enabled=v));const enabledLabel=field('Engedélyezve',enabled);enabledLabel.className='bot-check';card.append(enabledLabel);
   for(const k of Object.keys(ruleDefaults[r.kind]??{})){const v=r[k];if(typeof v==='number')card.append(field(numLabels[k],input('number',v,n=>mutate(x=>x[k]=n))));else if(Array.isArray(v))card.append(field(textLabels[k],input('text',v.join(', '),s=>mutate(x=>x[k]=list(s)))));else if(typeof v==='boolean'){const l=field(textLabels[k],input('checkbox',v,b=>mutate(x=>x[k]=b)));l.className='bot-check';card.append(l);}}
   card.append(field('Intézkedés',select([['warn','Figyelmeztetés'],['delete','Üzenettörlés'],['timeout','Timeout'],['ban','Kitiltás (csak próbaüzem)']],r.action?.kind??'warn',v=>mutate(x=>{x.action=v==='timeout'?{kind:v,durationSeconds:60}:{kind:v};x.steps=[];}))));
   if(r.action?.kind==='timeout')card.append(field('Timeout (1–600 mp éles módban)',input('number',r.action.durationSeconds,v=>mutate(x=>x.action.durationSeconds=v))));
   const roleOptions=[['vip','VIP'],['subscriber','Feliratkozó'],['regular','Törzstag (explicit lista)']];const roleBox=node('fieldset');roleBox.append(node('legend','Szerepkör-kivételek'),node('p','A csatornatulajdonost és a moderátort a szabálymotor eleve védi. A kijelölt további szerepkörökre ez a szabály nem vonatkozik.','note'));for(const [role,label] of roleOptions){const l=field(label,input('checkbox',r.exemptRoles?.includes(role),checked=>mutate(x=>{const roles=new Set(x.exemptRoles||[]);if(checked)roles.add(role);else roles.delete(role);x.exemptRoles=[...roles];})));l.className='bot-check';roleBox.append(l);}card.append(roleBox);
   if(r.steps?.length)card.append(node('p',`${r.steps.length} haladó intézkedési lépcső – JSON-ban szerkeszthető. Akciótípus váltása törli a lépcsőket.`,'note'));
   const remove=button('Szabály törlése',()=>{if(!ready)return;changeDraft(d=>d.moderation.rules=d.moderation.rules.filter(x=>x.id!==r.id));el('moderationAdd').focus();});remove.className='danger';card.append(remove);row.append(card);cards.append(row);
   if(activeRow?.dataset.ruleId===row.dataset.ruleId&&focusKey){const target=focusKey==='summary'?trigger:[...card.querySelectorAll('label')].find(l=>l.firstChild?.textContent===focusKey)?.querySelector('input,select');target?.focus({preventScroll:true});}
  });
  if(!cards.children.length)cards.append(node('p','Még nincs szabály. Új szabály alapból kikapcsolt.','note'));
 }
 el('moderationMode').onchange=()=>changeDraft(d=>d.moderation.mode=value('moderationMode'));
 el('moderationAllow').onchange=()=>changeDraft(d=>d.moderation.allowUserIds=list(value('moderationAllow')));
 el('moderationRegular').onchange=()=>changeDraft(d=>{const ids=list(value('moderationRegular'));if(ids.length>200||ids.some(id=>!(/^[1-9]\d{0,31}$/.test(id)))||new Set(ids).size!==ids.length)throw Error('Érvénytelen törzstaglista');if(ids.length)d.moderation.regularUserIds=ids;else delete d.moderation.regularUserIds;});
 let regularSuspended=false;const clearRegular=()=>{el('moderationRegular').value='';el('moderationRegular').disabled=true;};document.addEventListener('chatbot-workspace-invalidated',clearRegular);window.addEventListener('pagehide',()=>{regularSuspended=true;clearRegular();});
 const modDialog=el('moderation-dialog'),modTrigger=el('moderationAdd'),modForm=el('moderation-create-form'),modTerms=modForm.elements.terms,modStatus=el('moderation-create-status');
 function syncModFields(){const phrase=value('moderationKind')==='phrase';el('moderation-create-phrase').hidden=!phrase;modTerms.disabled=!phrase;}
 el('moderationKind').onchange=syncModFields;
 modTrigger.onclick=()=>{if(!ready||modDialog.open)return;modForm.reset();modStatus.textContent='';syncModFields();modDialog.showModal();el('moderationKind').focus();};
 el('moderation-create-cancel').onclick=()=>modDialog.close();
 modDialog.addEventListener('close',()=>modTrigger.focus());
 modForm.onsubmit=e=>{
  e.preventDefault();if(!ready||!modDialog.open||!modForm.reportValidity())return;
  try{
   const d=presetDraft(),kind=value('moderationKind'),terms=list(modTerms.value);
   if(d.moderation.rules.length>=32)throw Error('Legfeljebb 32 szabály adható hozzá.');
   if(!Object.hasOwn(ruleDefaults,kind))throw Error('Válassz érvényes szűrőtípust.');
   if(kind==='phrase'&&(!terms.length||terms.length>50||terms.some(x=>x.length>80||!(x.match(/[\p{L}\p{M}\p{N}]+/gu)?.length)||x.match(/[\p{L}\p{M}\p{N}]+/gu).length>12)))throw Error('Adj meg 1–50, egyenként legfeljebb 80 karakteres kifejezést.');
   changeDraft(next=>next.moderation.rules.push({id:crypto.randomUUID(),kind,enabled:false,exemptRoles:[],action:{kind:'warn'},steps:[],...structuredClone(ruleDefaults[kind]),...(kind==='phrase'?{terms}:{})}));
   modDialog.close();notice('A szabály kikapcsolva bekerült a piszkozatba.');
  }catch(e){modStatus.textContent=e.message;}
 };
 el('draft').addEventListener('chatbot-draft-changed',renderModeration);el('draft').addEventListener('change',renderModeration);
 const statusNames={not_subscribed:'Nincs kapcsolat',registering:'Regisztrálás',webhook_callback_verification_pending:'Webhook ellenőrzésére vár',enabled:'Aktív',revoked:'Visszavonva',deleting:'Leválasztás / ellenőrzendő',uncertain:'Bizonytalan – ellenőrizd'};
 const eventNames={'channel.subscription.gift':'Ajándék feliratkozás','channel.hype_train.begin':'Hype Train indul','channel.hype_train.end':'Hype Train véget ér','channel.channel_points_custom_reward_redemption.add':'Twitch csatornapont-beváltás','channel.raid':'Raid','channel.follow':'Követés','channel.subscribe':'Feliratkozás','channel.subscription.message':'Újrafeliratkozás','stream.online':'Adás indul','stream.offline':'Adás véget ér','channel.cheer':'Cheer / Bits'};
 async function refreshEvents(){if(eventBusy||!eventAvailable)return;eventBusy=true;el('eventsRefresh').disabled=true;try{const data=await api('provider-events-list',{});renderEvents(data.events);el('eventsStatus').textContent='Állapotok lekérve.';}catch(e){el('eventsStatus').textContent=e.message;}finally{eventBusy=false;el('eventsRefresh').disabled=!eventAvailable;}}
 async function eventAction(action,type){if(eventBusy||!eventAvailable||!confirm(`${eventNames[type]??type}: ${action==='subscribe'?'csatlakoztatás':action==='unsubscribe'?'leválasztás és függő folyamatok leállítása':'állapot ellenőrzése'}?`))return;eventBusy=true;el('eventsStatus').textContent='Művelet folyamatban…';try{await api('provider-events-'+action,{type,confirm:true});}catch(e){el('eventsStatus').textContent=e.message;eventBusy=false;return;}eventBusy=false;await refreshEvents();}
 function renderEvents(events){const cards=el('eventCards');cards.replaceChildren();for(const e of events??[]){const c=node('article',undefined,'bot-card');c.append(node('h3',eventNames[e.type]??e.type),node('p',`v${e.version} · ${statusNames[e.status]??e.status}`,`bot-pill ${e.status==='enabled'?'good':'warn'}`),node('p',e.requiredScope?`${e.requiredScope} · ${e.scopeAvailable?'megadva':'hiányzik'}`:'Külön scope nem szükséges.','note'));const actions=node('div',undefined,'bot-actions');const s=button('Csatlakoztatás',()=>eventAction('subscribe',e.type));s.disabled=e.status!=='not_subscribed'||!e.scopeAvailable;const r=button('Ellenőrzés',()=>eventAction('reconcile',e.type));r.disabled=e.status==='not_subscribed';const u=button('Leválasztás',()=>eventAction('unsubscribe',e.type));u.disabled=e.status==='not_subscribed';actions.append(s,r,u);c.append(actions);cards.append(c);}}
 el('eventsRefresh').onclick=refreshEvents;
 let catalog=[],redemptions=[],rewardRevision=0,selectedRedemption=null,reservationAvailable=false;
 const localDate=ms=>{if(ms===null||ms===undefined)return '';const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
 const toTimestamp=id=>value(id)?Date.parse(value(id)):null;
 const rewardDialog=el('reward-dialog'),rewardNew=el('rewardNew'),rewardDialogStatus=el('reward-dialog-status');
 let rewardOpener=null;
 function openReward(r,trigger){if(rewardBusy||!ready||rewardDialog.open||el('rewardFields').disabled)return;editReward(r);rewardOpener=trigger;rewardDialogStatus.textContent='';el('reward-dialog-title').textContent=r?'Jutalom szerkesztése':'Új jutalom';rewardDialog.showModal();el(r?'rewardTitle':'rewardId').focus();}
 el('reward-cancel').onclick=()=>{if(!rewardBusy)rewardDialog.close();};
 rewardDialog.addEventListener('cancel',e=>{if(rewardBusy)e.preventDefault();});
 rewardDialog.addEventListener('close',()=>queueMicrotask(()=>(rewardOpener?.isConnected?rewardOpener:rewardNew).focus()));
 function editReward(r){rewardRevision=r?.revision??0;el('rewardId').value=r?.reward_id??'';el('rewardId').readOnly=!!r;el('rewardTitle').value=r?.title??'';el('rewardDescription').value=r?.description??'';el('rewardCost').value=r?.cost??100;el('rewardStock').value=r?.stock??'';el('rewardCooldown').value=r?.cooldown_seconds??0;el('rewardStart').value=localDate(r?.starts_at_ms);el('rewardEnd').value=localDate(r?.ends_at_ms);el('rewardEnabled').checked=r?.enabled===1;}
 function renderRewards(){let cards=el('rewardCards'),sel=el('rewardSelect'),prior=sel.value;cards.replaceChildren();sel.replaceChildren();for(const r of catalog){const c=node('article',undefined,'bot-card');c.append(node('h3',r.title),node('p',`${r.cost} pont · ${r.enabled?'Engedélyezve':'Kikapcsolva'} · készlet: ${r.stock??'korlátlan'} · foglalt/teljesítve: ${r.claimed_stock??0}`,'bot-pill'),node('p',r.description),button('Szerkesztés',e=>openReward(r,e.currentTarget)));cards.append(c);const o=node('option',`${r.title} (${r.cost} pont)`);o.value=r.reward_id;o.disabled=!r.enabled;sel.append(o);}if(!catalog.length)cards.append(node('p','Még nincs jutalom. Készíthetsz inaktív katalóguselemet.','note'));if([...sel.options].some(o=>o.value===prior&&!o.disabled))sel.value=prior;else if(sel.options.length)sel.selectedIndex=[...sel.options].findIndex(o=>!o.disabled);el('rewardReserve').disabled=!reservationAvailable||!sel.value;
  cards=el('redemptionCards');cards.replaceChildren();for(const r of redemptions){const c=node('article',undefined,'bot-card');c.append(node('h3',r.reward_title),node('p',`${r.status} · ${r.cost} pont · néző ${r.user_id}`,'bot-pill'),node('p',`${new Date(r.created_at_ms).toLocaleString('hu-HU')} · ${r.redemption_id}`,'note'),button('Részletek',()=>chooseRedemption(r)));cards.append(c);}if(!redemptions.length)cards.append(node('p','Nincs beváltás.','note'));}
 async function chooseRedemption(r){selectedRedemption=r;el('redemptionSelected').textContent=`${r.reward_title} · ${r.redemption_id} · ${r.status}`;el('rewardResolveFields').disabled=false;el('rewardReason').value='';el('rewardResolve').disabled=!['reserved','review_required'].includes(r.status);try{const d=await api('reward-history',{redemptionId:r.redemption_id});el('rewardHistory').textContent=JSON.stringify(d.history,null,2);}catch(e){el('rewardHistory').textContent=e.message;}}
 async function refreshRewards(){if(rewardBusy||!ready)return;rewardBusy=true;try{const d=await api('reward-list',{});catalog=d.catalog??[];redemptions=d.redemptions??[];reservationAvailable=d.reservationAvailable===true;renderRewards();el('rewardStatus').textContent='Jutalmak lekérve.';el('rewardFields').disabled=rewardNew.disabled=false;el('rewardReserveFields').disabled=!reservationAvailable;if(selectedRedemption){const current=redemptions.find(x=>x.redemption_id===selectedRedemption.redemption_id);if(current)await chooseRedemption(current);else{selectedRedemption=null;el('rewardResolveFields').disabled=true;}}}catch(e){el('rewardStatus').textContent=e.message;}finally{rewardBusy=false;}}
 async function rewardAction(action,body){if(rewardBusy||!ready)return;rewardBusy=true;try{const d=await api('reward-'+action,{...body,confirm:true});el('rewardStatus').textContent=`Sikeres művelet: ${d.status}`;if(action==='save')rewardDialog.close();if(action==='resolve'||action==='reserve')selectedRedemption=d.entry;rewardBusy=false;await refreshRewards();}catch(e){if(action==='save'&&rewardDialog.open)rewardDialogStatus.textContent=e.message;else el('rewardStatus').textContent=e.message+' – bizonytalan válasznál ne hozz létre új kérésazonosítót.';}finally{rewardBusy=false;}}
 el('rewardRefresh').onclick=refreshRewards;rewardNew.onclick=()=>openReward(null,rewardNew);el('rewardNewRequest').onclick=()=>{if(confirm('Új beváltási kérésazonosítót hozol létre? Elveszett válasznál tartsd meg a régit.'))el('rewardRequestId').value=crypto.randomUUID();};el('rewardRequestId').value=crypto.randomUUID();el('rewardSelect').onchange=()=>el('rewardReserve').disabled=!reservationAvailable||!value('rewardSelect');
 el('rewardSave').onclick=()=>{if(rewardBusy||!rewardDialog.open||!confirm('Elmented a jutalomkatalógus módosítását?'))return;rewardAction('save',{rewardId:value('rewardId').trim(),expectedRevision:rewardRevision,title:value('rewardTitle'),description:value('rewardDescription'),cost:Number(value('rewardCost')),enabled:el('rewardEnabled').checked,stock:value('rewardStock')===''?null:Number(value('rewardStock')),cooldownSeconds:Number(value('rewardCooldown')),startsAtMs:toTimestamp('rewardStart'),endsAtMs:toTimestamp('rewardEnd')});};
 el('rewardReserve').onclick=()=>{const r=catalog.find(x=>x.reward_id===value('rewardSelect'));if(reservationAvailable&&r&&confirm(`${r.cost} SANCI-pont lefoglalása a megadott nézőtől? Ez saját virtuális pontot von le.`))rewardAction('reserve',{userId:value('rewardUser').trim(),rewardId:r.reward_id,expectedRewardRevision:r.revision,redemptionId:value('rewardRequestId')});};
 el('rewardResolve').onclick=()=>{if(selectedRedemption&&confirm('A beváltás állapotának és pontvisszatérítésének rögzítése?'))rewardAction('resolve',{redemptionId:selectedRedemption.redemption_id,expectedStatus:selectedRedemption.status,decision:value('rewardDecision'),reason:value('rewardReason')});};
 document.addEventListener('chatbot-status',e=>{if(regularSuspended)return;ready=true;presetPreview.disabled=false;const s=e.detail;eventAvailable=s.providerEventsAvailable===true;el('eventsRefresh').disabled=!eventAvailable;el('rewardRefresh').disabled=false;for(const id of ['moderationMode','moderationAllow','moderationRegular','moderationKind','moderationAdd'])el(id).disabled=false;el('moderationGrant').textContent=(s.moderationScopes?.length??0)===4?'A külön scope-ok megadva; a moderátori szerep aktiváláskor ellenőrizve.':'Külön moderációs OAuth-jogosultság nincs vagy hiányos. A próbaüzem elérhető.';el('moderationMetrics').textContent=(s.moderationMetrics??[]).map(x=>`${x.status}: ${x.count}`).join(' · ')||'Nincs megfigyelt döntés.';renderModeration();});
})();
