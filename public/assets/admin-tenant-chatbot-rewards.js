(() => {
  'use strict';
  const root=document.getElementById('tenant-reward-management');
  if(!root)return;
  const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  const field=(label,id,type='text',attrs={})=>{const box=make('div'),lab=make('label',label),input=make(type==='textarea'?'textarea':type==='select'?'select':'input');lab.htmlFor=id;input.id=id;if(!['textarea','select'].includes(type))input.type=type;Object.assign(input,attrs);box.append(lab,input);return {box,input};};
  const btn=(label,fn)=>{const b=make('button',label);b.type='button';b.addEventListener('click',fn);return b;};
  const opts=(el,values)=>{for(const [v,label] of values){const o=make('option',label);o.value=v;el.append(o);}};
  const labelStatus={reserved:'Foglalt',review_required:'Ellenőrzés szükséges',fulfilled:'Teljesítve',refunded:'Visszatérítve'};
  const dateText=ms=>Number.isSafeInteger(ms)?new Date(ms).toLocaleString('hu-HU'):'—';
  const localDate=ms=>Number.isSafeInteger(ms)?new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,23):'';
  const status=make('p','Saját jutalomkatalógus: jogosultság ellenőrzése…','note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const controls=make('div',undefined,'tenant-edit-form'),cards=make('div',undefined,'bot-cards'),claims=make('div',undefined,'bot-cards');
  const catalogTitle=make('h3','Jutalomkatalógus'),claimTitle=make('h3','Korábbi pontbeváltások – utolsó 50');
  const form=make('form',undefined,'tenant-edit-form'),resolveForm=make('form',undefined,'tenant-edit-form');
  const editTitle=make('h3','Új jutalom'),selection=make('p','');
  const refresh=btn('Jutalmak frissítése',()=>refreshData()),newReward=btn('Új jutalom',()=>edit(null));
  const specs=[
    ['Azonosító (betű, szám, kötőjel, aláhúzás)','reward-id','text',{maxLength:80,required:true,pattern:'[A-Za-z0-9][A-Za-z0-9_-]{0,79}'}],
    ['Jutalom neve','reward-title','text',{maxLength:100,required:true}],
    ['Leírás','reward-description','textarea',{maxLength:500,rows:3}],
    ['Pontköltség (nem pénz)','reward-cost','number',{min:1,max:1000000,step:1,required:true}],
    ['Készlet (üres = korlátlan)','reward-stock','number',{min:0,max:100000,step:1}],
    ['Várakozás nézőnként, másodpercben','reward-cooldown','number',{min:0,max:2592000,step:1,required:true}],
    ['Elérhető ettől (helyi idő, opcionális)','reward-start','datetime-local',{step:'0.001'}],
    ['Elérhető eddig (helyi idő, opcionális)','reward-end','datetime-local',{step:'0.001'}],
    ['Katalógusállapot','reward-enabled','select',{}]
  ];
  const fields={};form.append(editTitle);
  for(const [label,k,type,attrs] of specs){const f=field(label,'tenant-'+k,type,attrs);fields[k]=f.input;form.append(f.box);}
  opts(fields['reward-enabled'],[['false','Kikapcsolva'],['true','Engedélyezve a katalógusban']]);
  const save=make('button','Jutalom mentése');save.type='submit';form.append(save);
  const decision=field('Döntés','tenant-reward-decision','select'),reason=field('Indok (ne írj személyes adatot)','tenant-reward-reason','text',{required:true,maxLength:256});
  const resolve=make('button','Döntés rögzítése');resolve.type='submit';
  const history=make('div'),historyTitle=make('h4','Állapotnapló');
  resolveForm.append(make('h3','Beváltás egyeztetése'),selection,decision.box,reason.box,resolve,historyTitle,history);
  const notice=make('p','A katalógus mentése önmagában nem aktivál nézői pontbeváltást. Új közös bot-beváltás még nem elérhető. A korábbi kérések kezelhetők; csak bizonyítottan nem teljesített jutalmat téríts vissza.','note');
  controls.append(catalogTitle,notice,status,refresh,newReward,cards,form,claimTitle,claims,resolveForm);root.append(controls);
  let allowed=false,epoch=0,busy=false,fresh=false,catalog=[],redemptions=[],editing=null,selected=null,sampleAt=null,sampleTimer=null,historyVerified=false;
  const reviewer=window.ChatbotRewardReview;const filter=reviewer?.facets(cards,()=>{if(current()){selected=null;historyVerified=false;history.replaceChildren();selection.textContent="";render();enable();}});const current=()=>fresh&&reviewer?.fresh(sampleAt);const fieldList=Object.values(fields);
  function enable(){
    refresh.disabled=!allowed||busy;newReward.disabled=!allowed||busy||!fresh;
    for(const f of fieldList)f.disabled=!allowed||busy||!fresh;
    save.disabled=!allowed||busy||!fresh;
    for(const f of [resolve,decision.input,reason.input])f.disabled=!allowed||busy||!current()||!historyVerified||!selected||!['reserved','review_required'].includes(selected.status);
    for(const b of [...cards.querySelectorAll('button'),...claims.querySelectorAll('button')])b.disabled=!allowed||busy||!fresh;
    form.hidden=!allowed||!fresh;resolveForm.hidden=!allowed||!fresh||!selected;
  }
  function clear(){clearTimeout(sampleTimer);sampleAt=null;historyVerified=false;
    epoch++;allowed=false;busy=false;fresh=false;catalog=[];redemptions=[];editing=null;selected=null;cards.replaceChildren();claims.replaceChildren();history.replaceChildren();selection.textContent='';form.reset();resolveForm.reset();status.textContent='A saját munkaterület jutalmai nem elérhetők vagy nincs igazolt jogosultság.';enable();
  }
  function setAllowed(v){if(!v){clear();return;}if(!allowed){allowed=true;status.textContent='Frissítsd a jutalmakat a szerkesztés előtt.';}enable();}
  document.addEventListener('chatbot-status',e=>setAllowed(e.detail?.managedPointsReadAvailable===true));
  document.addEventListener('chatbot-workspace-invalidated',clear);
  window.addEventListener('pagehide',clear);window.addEventListener('hashchange',()=>expire());
  const expire=()=>{if(!allowed)return;fail(Error('A minta lejárt.'),epoch);busy=false;enable();};document.addEventListener('visibilitychange',()=>{if(document.hidden)expire();});document.addEventListener('click',e=>{const tab=e.target.closest?.('[role=tab]');if(tab&&!tab.id.includes('point')&&!tab.id.includes('loyalty'))expire();});
  async function api(action,body){
    const r=await fetch('/api/admin/chatbot/reward-'+action,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(r.status===401||r.status===403){const err=Error('A jogosultság megszűnt.');err.access=true;throw err;}
    const j=await r.json();if(!r.ok||j.ok!==true||!j.data)throw Error(r.status===409?'Az állapot megváltozott vagy a művelet nem hajtható végre.':'A művelet eredménye nem ellenőrizhető.');
    return j.data;
  }
  function fail(error,id){if(id!==epoch)return;if(error.access){clear();return;}epoch++;clearTimeout(sampleTimer);sampleAt=null;historyVerified=false;fresh=false;busy=false;catalog=[];redemptions=[];selected=null;editing=null;cards.replaceChildren();claims.replaceChildren();history.replaceChildren();selection.textContent='';form.reset();resolveForm.reset();status.textContent=error.message+' Frissíts a mentés vagy újabb döntés előtt.';enable();}
  function edit(r){
    if(!allowed||!current()||busy)return;
    editing=r;editTitle.textContent=r?'Jutalom szerkesztése · '+r.reward_id+' (v'+r.revision+')':'Új jutalom';
    const values=[r?.reward_id??'',r?.title??'',r?.description??'',r?.cost??100,r?.stock??'',r?.cooldown_seconds??0,localDate(r?.starts_at_ms),localDate(r?.ends_at_ms),String(r?.enabled===1)];
    fieldList.forEach((f,i)=>{f.value=String(values[i]);});fields['reward-id'].readOnly=!!r;enable();
  }
  async function choose(r){
    if(!current()||busy||!allowed||!redemptions.includes(r))return;historyVerified=false;
    selected=r;selection.textContent=r.reward_title+' · '+r.redemption_id+' · '+(labelStatus[r.status]??r.status)+' · '+r.cost+' pont · néző '+r.user_id;
    decision.input.replaceChildren();opts(decision.input,[...(r.status==='reserved'?[['review_required','Ellenőrzés szükséges']]:[]),['fulfilled','Teljesítve'],['confirmed_failed','Bizonyítottan meghiúsult – pontvisszatérítés']]);reason.input.value='';history.replaceChildren();
    busy=true;const id=epoch;enable();
    try{const d=await api('history',{redemptionId:r.redemption_id});if(id!==epoch)return;const verified=reviewer?.history(d,r);if(!current()||selected!==r||!verified)throw Error('Hiányos vagy megváltozott állapotnapló.');historyVerified=true;for(const h of verified)history.append(make('p',dateText(h.created_at_ms)+' · '+(labelStatus[h.status]??h.status)+(h.reason?' · '+h.reason:''),'note'));}
    catch(e){fail(e,id);}finally{if(id===epoch){busy=false;enable();}}
  }
  function render(){
    cards.replaceChildren();claims.replaceChildren();
    for(const r of catalog.filter(x=>filter?.catalog(x))){const c=make('article',undefined,'bot-card');c.append(make('h4',r.title),make('p',r.cost+' pont · '+(r.enabled?'Engedélyezve':'Kikapcsolva')+' · készlet '+(r.stock??'korlátlan')+' · foglalt/teljesített '+(r.claimed_stock??0),'bot-pill'),make('p',r.description),make('p',r.reward_id+' · v'+r.revision,'note'),btn('Szerkesztés',()=>edit(r)));cards.append(c);}
    if(!catalog.length)cards.append(make('p','Még nincs jutalom.','note'));else if(!cards.children.length)cards.append(make('p','Nincs találat a mintában.','note'));
    for(const r of redemptions.filter(x=>filter?.claims(x))){const c=make('article',undefined,'bot-card');c.append(make('h4',r.reward_title),make('p',(labelStatus[r.status]??r.status)+' · '+r.cost+' pont','bot-pill'),make('p',dateText(r.created_at_ms)+' · '+r.redemption_id,'note'),btn('Részletek',()=>choose(r)));claims.append(c);}
    if(!redemptions.length)claims.append(make('p','Nincs korábbi pontbeváltás.','note'));else if(!claims.children.length)claims.append(make('p','Nincs találat a mintában.','note'));
  }
  async function refreshData(){
    if(!allowed||busy)return;
    busy=true;fresh=false;clearTimeout(sampleTimer);sampleAt=null;historyVerified=false;const id=++epoch;selected=null;editing=null;cards.replaceChildren();claims.replaceChildren();history.replaceChildren();selection.textContent="";enable();
    try{const d=await api('list',{});if(epoch!==id)return;if(!reviewer?.list(d)||d.reservationAvailable!==false)throw Error('A pontnapló válasza érvénytelen.');
      catalog=d.catalog;redemptions=d.redemptions;sampleAt=d.sampledAtMs;fresh=true;sampleTimer=setTimeout(expire,Math.max(0,60000-(Date.now()-sampleAt)));render();status.textContent='Saját katalógus betöltve: '+catalog.length+' jutalom, '+redemptions.length+' korábbi kérés.';busy=false;edit(null);
    }catch(e){fail(e,id);}finally{if(epoch===id){busy=false;enable();}}
  }
  async function mutate(action,body,message){
    if(!allowed||!current()||busy||!window.confirm(message))return;const id=epoch;busy=true;enable();
    try{const d=await api(action,body);if(epoch!==id)return;if(!['applied','duplicate'].includes(d.status))throw Error('A művelet eredménye nem igazolt.');busy=false;await refreshData();if(current())status.textContent='Módosítás igazolva, saját katalógus frissítve.';}
    catch(e){fail(e,id);}finally{if(epoch===id){busy=false;enable();}}
  }
  const value=k=>fields[k].value,number=k=>Number(value(k)),time=k=>value(k)?Date.parse(value(k)):null;
  form.addEventListener('submit',e=>{e.preventDefault();if(!current()||busy||!allowed||!form.reportValidity())return;
    const body={rewardId:value('reward-id').trim(),expectedRevision:editing?.revision??0,title:value('reward-title'),description:value('reward-description'),cost:number('reward-cost'),enabled:value('reward-enabled')==='true',stock:value('reward-stock')===''?null:number('reward-stock'),cooldownSeconds:number('reward-cooldown'),startsAtMs:time('reward-start'),endsAtMs:time('reward-end'),confirm:true};
    if([body.startsAtMs,body.endsAtMs].some(v=>v!==null&&!Number.isSafeInteger(v))||body.startsAtMs!==null&&body.endsAtMs!==null&&body.startsAtMs>=body.endsAtMs){status.textContent='Érvénytelen időablak.';return;}
    void mutate('save',body,'Elmented a saját jutalomkatalógus módosítását? Ez nem von le pontot.');
  });
  resolveForm.addEventListener('submit',e=>{e.preventDefault();if(!current()||!historyVerified||busy||!allowed||!selected||!['reserved','review_required'].includes(selected.status)||!resolveForm.reportValidity())return;
    const d=decision.input.value;if(!['review_required','fulfilled','confirmed_failed'].includes(d))return;
    const msg=d==='confirmed_failed'?'Biztos, hogy a jutalom nem teljesült? '+selected.cost+' virtuális pont visszaadása a nézőnek.':'Rögzíted a beváltás új állapotát?';
    void mutate('resolve',{redemptionId:selected.redemption_id,expectedStatus:selected.status,decision:d,reason:reason.input.value,confirm:true},msg);
  });
  setAllowed(root.dataset.available==='true');
})();
