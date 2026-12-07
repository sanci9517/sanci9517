/* No tenant ID, browser storage, Twitch credentials or cross-origin fetches.
 * Every operation is relative to the verified current tenant host. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const status=$('status'),editor=$('draft'),indicator=$('draft-indicator');
  const maxRevision=2147483647;
  let loaded=false,busy=false,revision=0,snapshot='',state=null,editing=null;
  const notice=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
  const format=value=>JSON.stringify(value,null,2);
  const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=maxRevision;
  const dirty=()=>!loaded||editor.value!==snapshot;
  const channelRedirect=new URL('/api/integrations/twitch/callback',location.origin).href;
  const codes={disabled:'A közös bot még nincs engedélyezve.',operator_unconfigured:'A közös bot üzemeltetői engedélye hiányos.',tenant_disconnected:'A csatorna még nincs csatlakoztatva.',tenant_scope_missing:'A csatornaengedély (channel:bot) hiányzik.',tenant_token_expired:'Új Twitch-engedélyezés vagy ellenőrzés szükséges.',distinct_account_required:'A streamerfiók nem lehet azonos a központi botfiókkal.',private_bot_connected:'A munkaterületen a külön botfiók módja ütközik. Üzemeltetői ellenőrzés szükséges.',subscription_exists:'Ütköző, külön bothoz tartozó eseménykapcsolat. Üzemeltetői ellenőrzés szükséges.',verification_required:'A Twitch-engedélyek külön ellenőrizhetők.',operator_grant_invalid:'A központi bot üzemeltetői engedélye nem érvényes.',tenant_grant_invalid:'A csatornaengedély nem érvényes.',connection_changed:'A kapcsolat megváltozott. Töltsd újra az állapotot.',provider_unavailable:'A Twitch jelenleg nem elérhető.',storage_unavailable:'A tárolt állapot nem érhető el.',grants_verified:'A Twitch igazolta az engedélyeket. Ez nem aktiválás.'};
  const responseErrors=value=>{
    const issues=Array.isArray(value?.errors)?value.errors.slice(0,12).map(e=>typeof e==='string'?e:typeof e?.code==='string'?e.code+(typeof e.path==='string'?' ('+e.path+')':''):'Érvénytelen mező'):[];
    return issues.length?'Ellenőrizd a piszkozatot: '+issues.join(', '):value?.error?.code==='REVISION_CONFLICT'?'A piszkozat vagy a jogosultság időközben változott. Újratöltés előtt másold ki a helyi változtatásokat.':value?.error?.code==='SITE_ACCESS_DENIED'?'A munkaterület jogosultsága megváltozott.':'A művelet nem érhető el.';
  };
  async function api(action,body){
    const r=await fetch('/api/admin/chatbot/'+action,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    if(r.status===401){location.replace('/admin/login');throw Error('A munkamenet lejárt.');}
    const j=await r.json().catch(()=>null);
    if(!r.ok||j?.ok!==true)throw Error(responseErrors(j));
    return j.data;
  }
  function readDraft(){
    let d;try{d=JSON.parse(editor.value);}catch{throw Error('A piszkozat JSON-formátuma érvénytelen.');}
    if(!d||typeof d!=='object'||Array.isArray(d)||!Array.isArray(d.commands)||!Array.isArray(d.timers)||typeof d.prefix!=='string')throw Error('A piszkozat parancs- vagy időzítőlistája érvénytelen.');
    return d;
  }
  function emit(){document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{draftRevision:revision}}));}
  function sync(){
    indicator.dataset.dirty=String(dirty());
    indicator.textContent=!loaded?'Nincs ellenőrzött mentett állapot.':dirty()?'Nincs mentve · az éles kiadás változatlan':revision?'Mentve · '+revision+'. piszkozatverzió · az aktiválás külön lépés':'Még nincs mentett kiadás';
    for(const id of ['save','tenant-prefix','draft','tenant-add-command','tenant-add-timer','tenant-simulate'])$(id).disabled=!loaded||busy;
    $('reload').disabled=busy;
    const verified=loaded&&state?.tenantOAuthRedirectConfigured===true&&state?.tenantOAuthRedirect===channelRedirect;
    const expansion=verified&&state?.tenantOAuthScopeExpansionSupported===true;
    $('tenant-connect').hidden=!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect').disabled=busy||!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect-moderator').hidden=!expansion;
    $('tenant-connect-moderator').disabled=busy||!expansion;
    $('tenant-verify').disabled=busy||!loaded||state?.managedBot?.code!=='verification_required';
    for(const b of document.querySelectorAll('#tenant-command-list button,#tenant-timer-list button,#tenant-command-form input,#tenant-command-form textarea,#tenant-timer-form input,#tenant-timer-form textarea,#tenant-timer-form select'))b.disabled=busy||!loaded;
  }
  const element=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
  const button=(label,fn)=>{const b=element('button',label);b.type='button';b.addEventListener('click',()=>{if(busy||!loaded)return;try{fn();}catch(e){notice(e.message,true);}});return b;};
  function updateDraft(d){editor.value=format(d);render();sync();}
  function mutate(kind,id,fn){const d=readDraft(),rows=d[kind],index=rows.findIndex(x=>x?.id===id);if(index<0)throw Error('A tétel megváltozott. Ellenőrizd a piszkozatot.');fn(rows,index);updateDraft(d);}
  function clearEdit(){editing=null;$('tenant-command-form').reset();$('tenant-command-form-title').textContent='Új szöveges parancs';$('tenant-cancel-command').hidden=true;$('tenant-add-command').textContent='Hozzáadás a piszkozathoz';}
  function remove(kind,id){if(!window.confirm('Eltávolítod a tételt a piszkozatból? A mentett és éles kiadás ettől még nem változik.'))return;if(editing===id)clearEdit();mutate(kind,id,(rows,i)=>rows.splice(i,1));}
  function editCommand(id){const c=readDraft().commands.find(x=>x?.id===id);if(!c||typeof c.template!=='string'||c.actionRef||c.template.length>500)throw Error('Ezt a haladó parancsot a teljes JSON-konfigurációban szerkeszd.');editing=id;$('tenant-command-form-title').textContent='Szöveges parancs szerkesztése';$('tenant-command-trigger').value=c.trigger;$('tenant-command-template').value=c.template;$('tenant-add-command').textContent='Módosítás a piszkozatban';$('tenant-cancel-command').hidden=false;$('tenant-command-trigger').focus();}
  function render(){
    const commands=$('tenant-command-list'),timers=$('tenant-timer-list');commands.replaceChildren();timers.replaceChildren();let d;
    try{d=readDraft();}catch(e){commands.textContent=timers.textContent=e.message;return;}
    $('tenant-prefix').value=d.prefix;
    if(!d.commands.length)commands.textContent='Még nincs parancs.';
    for(const c of d.commands.slice(0,200)){
      if(!c||typeof c.id!=='string'||typeof c.trigger!=='string')continue;
      const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';
      actions.append(button('Szerkesztés',()=>editCommand(c.id)),button(c.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('commands',c.id,(rows,i)=>{rows[i].enabled=!rows[i].enabled;})),button('Eltávolítás',()=>remove('commands',c.id)));
      card.append(element('strong',d.prefix+c.trigger+(c.enabled?'':' · letiltva')),element('p',typeof c.template==='string'?c.template:'Haladó művelet'),actions);commands.append(card);
    }
    if(!d.timers.length)timers.textContent='Még nincs időzítő.';
    for(const timer of d.timers.slice(0,30)){
      if(!timer||typeof timer.id!=='string')continue;
      const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';
      actions.append(button(timer.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('timers',timer.id,(rows,i)=>{rows[i].enabled=!rows[i].enabled;})),button('Eltávolítás',()=>remove('timers',timer.id)));
      const item=timer.rotation?.items?.[0];card.append(element('strong',timer.schedule?.kind==='interval'&&Number.isFinite(timer.schedule.intervalSeconds)?'Ismétlés: '+timer.schedule.intervalSeconds/60+' perc':'Haladó időzítő'),element('p',typeof item?.value==='string'?item.value:'Haladó üzenetsor'),element('p',timer.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban'),actions);timers.append(card);
    }
  }
  function renderConnection(){
    const c=state?.broadcaster;
    $('tenant-channel-state').textContent=c?.status==='connected'&&typeof c.login==='string'?'Kapcsolt csatorna: '+c.login:c?'A Twitch-csatorna új ellenőrzést vagy engedélyezést igényel.':'Nincs kapcsolt Twitch-csatorna.';
    const code=state?.managedBot?.code;
    const grant=Object.hasOwn(codes,code)?codes[code]:'A közös bot engedélyállapota nem állapítható meg.';
    const configured=state?.tenantOAuthRedirectConfigured===true&&state?.tenantOAuthRedirect===channelRedirect;
    $('tenant-oauth-state').textContent=grant+(configured?state.tenantOAuthScopeExpansionSupported===true?' A webhely OAuth-visszahívási címe engedélyezett.':' A meglévő engedélyek bővebbek a chatbothoz szükséges körnél. Üzemeltetői segítség szükséges, nehogy egy engedély elveszítsen.':' A webhely visszahívási címe nincs igazoltan beállítva. Kérd az üzemeltetői beállítást.');
  }
  async function load(){
    if(busy)return;if(loaded&&dirty()&&!window.confirm('A helyi, nem mentett változtatások elvesznek. Újratöltöd a mentett piszkozatot?'))return;
    busy=true;sync();notice('A saját munkaterület állapotának lekérése…');
    try{const d=await api('status');if(!d||!integer(d.draftRevision)||!d.draft||typeof d.tenantOAuthRedirectConfigured!=='boolean')throw Error('A munkaterület állapota nem igazolható.');revision=d.draftRevision;state=d;snapshot=format(d.draft);editor.value=snapshot;readDraft();loaded=true;clearEdit();render();renderConnection();emit();notice('A saját munkaterület mentett állapota betöltve.');}
    catch(e){loaded=false;state=null;renderConnection();notice(e.message,true);}
    finally{busy=false;sync();}
  }
  $('tenant-redirect').value=channelRedirect;
  $('tenant-copy-redirect').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(channelRedirect);notice('A visszahívási cím másolva.');}catch{$('tenant-redirect').select();notice('Jelöld ki és másold ki a címet.');}});
  function connect(moderator){
    if(busy||!loaded||state?.tenantOAuthRedirectConfigured!==true||state?.tenantOAuthRedirect!==channelRedirect||state?.tenantOAuthScopeExpansionSupported!==true||!moderator&&state?.moderatorScopeRecorded===true)return;
    if(!window.confirm('Megnyitod a Twitch engedélyezését a saját streamerfiókoddal? Ez önmagában nem aktiválja a chatbotot.'))return;
    if(dirty()&&!window.confirm('A helyi, nem mentett változtatások elveszhetnek. Folytatod?'))return;
    const params=new URLSearchParams({preset:'custom'});params.append('scope','channel:bot');if(moderator)params.append('scope','channel:manage:moderators');location.assign('/api/integrations/twitch/connect?'+params.toString());
  }
  $('tenant-connect').addEventListener('click',()=>connect(false));$('tenant-connect-moderator').addEventListener('click',()=>connect(true));
  $('tenant-verify').addEventListener('click',async()=>{if(busy||!loaded||state?.managedBot?.code!=='verification_required'||!window.confirm('Kéred a saját csatornád és a közös bot Twitch-engedélyeinek ellenőrzését?'))return;busy=true;sync();try{const r=await api('managed-bot-verify',{confirm:true});state={...state,managedBot:r};renderConnection();notice(Object.hasOwn(codes,r?.code)?codes[r.code]:'Az engedélyállapot nem igazolható.');}catch(e){notice(e.message,true);}finally{busy=false;sync();}});
  editor.addEventListener('input',()=>{clearEdit();render();sync();});
  $('tenant-prefix').addEventListener('change',()=>{if(busy||!loaded)return;try{const d=readDraft();d.prefix=$('tenant-prefix').value;updateDraft(d);}catch(e){notice(e.message,true);}});
  $('tenant-command-form').addEventListener('submit',e=>{e.preventDefault();if(busy||!loaded)return;try{const d=readDraft(),trigger=$('tenant-command-trigger').value.trim(),template=$('tenant-command-template').value;if(editing){const c=d.commands.find(x=>x?.id===editing);if(!c||typeof c.template!=='string'||c.actionRef)throw Error('A tétel megváltozott.');c.trigger=trigger;c.template=template;}else{if(d.commands.length>=200)throw Error('A parancsok száma elérte a megengedett korlátot.');d.commands.push({id:crypto.randomUUID(),trigger,template,enabled:true,globalCooldownSeconds:30,userCooldownSeconds:30});}clearEdit();updateDraft(d);notice('Parancs a helyi piszkozatban. A mentés és az aktiválás külön lépés.');}catch(e){notice(e.message,true);}});
  $('tenant-cancel-command').addEventListener('click',clearEdit);
  $('tenant-timer-form').addEventListener('submit',e=>{e.preventDefault();if(busy||!loaded)return;try{const d=readDraft(),minutes=Number($('tenant-timer-minutes').value);if(d.timers.length>=30||!Number.isInteger(minutes)||minutes<1||minutes>10080)throw Error('Az időzítő vagy az ismétlési idő meghaladja a korlátot.');d.timers.push({id:crypto.randomUUID(),enabled:true,timezone:'UTC',schedule:{kind:'interval',anchorAt:Date.now(),intervalSeconds:minutes*60},livePolicy:$('tenant-timer-live').value,rotation:{mode:'sequential',items:[{id:crypto.randomUUID(),kind:'text',value:$('tenant-timer-message').value,weight:1}]}});$('tenant-timer-form').reset();updateDraft(d);notice('Időzítő a helyi piszkozatban. Még nem küld üzenetet.');}catch(e){notice(e.message,true);}});
  $('reload').addEventListener('click',load);
  $('save').addEventListener('click',async()=>{if(busy||!loaded)return;if(!dirty()){notice('Nincs mentetlen módosítás.');return;}let draft;try{draft=readDraft();}catch(e){notice(e.message,true);return;}busy=true;sync();try{const r=await api('save',{revision,draft});if(!r?.draft||r.revision!==revision+1)throw Error('A mentés eredménye nem igazolható. Töltsd újra az állapotot.');revision=r.revision;snapshot=format(r.draft);editor.value=snapshot;state={...state,draftRevision:revision,draft:r.draft};clearEdit();render();emit();notice('Piszkozat mentve: '+revision+'. Az éles kiadás változatlan.');}catch(e){notice(e.message,true);}finally{busy=false;sync();}});
  $('tenant-simulate').addEventListener('click',async()=>{if(busy||!loaded)return;let draft;try{draft=readDraft();}catch(e){notice(e.message,true);return;}busy=true;sync();try{const role=$('tenant-sim-role').value,r=await api('simulate',{revision,draft,text:$('tenant-sim-message').value,badges:role?[role]:[],liveStatus:$('tenant-sim-live').value});if(r?.simulationOnly!==true)throw Error('A szimuláció eredménye nem igazolható.');$('tenant-sim-result').textContent=format(r);notice('Szimuláció elkészült. Nem történt Twitch-üzenetküldés.');}catch(e){$('tenant-sim-result').textContent='Nincs igazolt szimuláció.';notice(e.message,true);}finally{busy=false;sync();}});
  const callback=new URL(location.href).searchParams;
  if(callback.get('provider')==='twitch'&&callback.has('status')){
    const result=callback.get('status');const labels={connected:'A Twitch engedélyezési folyamat visszatért. A saját mentett kapcsolatot ellenőrizzük.',denied:'A Twitch engedélyezése elutasítva.',invalid:'Az engedélyezés nem igazolható.',error:'A Twitch csatlakoztatása nem sikerült.', 'permission-mismatch':'A megadott engedélyek nem egyeznek a kéréssel.','account-mismatch':'A Twitch-fiók nem egyezik az elvárt streamerfiókkal.','permission-reduction':'A meglévő jogosultságokat meg kell őrizni.'};
    if(Object.hasOwn(labels,result)){const p=element('p',labels[result]);p.setAttribute('role','status');$('tenant-channel-state').before(p);}history.replaceState(null,'','/admin/chatbot#tenant-channel');
  }
  sync();void load();
})();
