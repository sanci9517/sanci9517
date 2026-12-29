/* No tenant ID, browser storage, Twitch credentials or cross-origin fetches.
 * Every operation is relative to the verified current tenant host. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const status=$('status'),editor=$('draft'),indicator=$('draft-indicator');
  const maxRevision=2147483647;
  let publicCatalogueUi=null,faqBatchUi=null,timerPresetUi=null;
  let workspaceSuspended=false,pointsAdjustLocked=false,viewerReleaseEpoch=0,simulatorUi=null;
  let importEpoch=0,importReading=false,importPending=null,starterUi=null,communityQueueUi=null,commandCompatibility=null,commandArgumentUi=null;
  let loaded=false,busy=false,revision=0,snapshot='',state=null,editing=null,comparison=null,faqEdit=null,faqEditable=false,loyaltyEditable=false,modEditable=false,modSwitchAllowed=false,modEdit=null,timerEdit=null,timerEditable=false,commandEditable=false;
  const commandDialog=$('tenant-command-dialog'),commandOpen=$('tenant-command-open'),commandFeedback=$('tenant-command-dialog-feedback');
  const notice=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);if(commandDialog.open){commandFeedback.textContent=message;commandFeedback.dataset.error=String(error);}for(const kind of ['faq','timer','mod']){if($('tenant-'+kind+'-dialog').open){const feedback=$('tenant-'+kind+'-dialog-feedback');feedback.textContent=message;feedback.dataset.error=String(error);}}};
  const format=value=>JSON.stringify(value,null,2);
  const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=maxRevision;
  const dirty=()=>!loaded||editor.value!==snapshot;
  const channelRedirect=new URL('/api/integrations/twitch/callback',location.origin).href;
  const codes={disabled:'A közös bot még nincs engedélyezve.',operator_unconfigured:'A közös bot üzemeltetői engedélye hiányos.',tenant_disconnected:'A csatorna még nincs csatlakoztatva.',tenant_scope_missing:'A csatornaengedély (channel:bot) hiányzik.',tenant_token_expired:'Új Twitch-engedélyezés vagy ellenőrzés szükséges.',distinct_account_required:'A streamerfiók nem lehet azonos a központi botfiókkal.',private_bot_connected:'A munkaterületen a külön botfiók módja ütközik. Üzemeltetői ellenőrzés szükséges.',subscription_exists:'Ütköző, külön bothoz tartozó eseménykapcsolat. Üzemeltetői ellenőrzés szükséges.',verification_required:'A Twitch-engedélyek külön ellenőrizhetők.',operator_grant_invalid:'A központi bot üzemeltetői engedélye nem érvényes.',tenant_grant_invalid:'A csatornaengedély nem érvényes.',connection_changed:'A kapcsolat megváltozott. Töltsd újra az állapotot.',provider_unavailable:'A Twitch jelenleg nem elérhető.',storage_unavailable:'A tárolt állapot nem érhető el.',grants_verified:'A Twitch igazolta az engedélyeket. Ez nem aktiválás.'};
  const responseErrors=value=>{
    const issues=Array.isArray(value?.errors)?value.errors.slice(0,12).map(e=>typeof e==='string'?e:typeof e?.code==='string'?e.code+(typeof e.path==='string'?' ('+e.path+')':''):'Érvénytelen mező'):[];
    return issues.length?'Ellenőrizd a piszkozatot: '+issues.join(', '):['REVISION_CONFLICT','CHATBOT_MANAGED_REVISION_CONFLICT'].includes(value?.error?.code)?'A piszkozat vagy a jogosultság időközben változott. Újratöltés előtt másold ki a helyi változtatásokat.':['SITE_ACCESS_DENIED','CHATBOT_MANAGED_HISTORY_DENIED','CHATBOT_MANAGED_POINTS_DENIED'].includes(value?.error?.code)?'A munkaterület jogosultsága megváltozott.':value?.error?.code==='CHATBOT_MANAGED_RESTORE_INCOMPATIBLE'?'A tárolt parancsok nem illeszkednek a jelenlegi piszkozat többi beállításához. Azok változatlanok.':value?.error?.code==='CHATBOT_MANAGED_SNAPSHOT_INVALID'?'A tárolt parancskiadás nem ellenőrizhető.':'A művelet nem érhető el.';
  };
  async function api(action,body){
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    const r=await fetch('/api/admin/chatbot/'+action,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    if(r.status===401){invalidateWorkspace();location.replace('/admin/login');throw Error('A munkamenet lejárt.');}
    const j=await r.json().catch(()=>null);
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    if(!r.ok||j?.ok!==true){if(r.status===403&&['SITE_ACCESS_DENIED','FORBIDDEN','SITE_FEATURE_UNAVAILABLE','UNAUTHORIZED','CHATBOT_MANAGED_POINTS_DENIED'].includes(j?.error?.code))invalidateWorkspace();throw Error(responseErrors(j));}
    return j.data;
  }
  function readDraft(){
    let d;try{d=JSON.parse(editor.value);}catch{throw Error('A piszkozat JSON-formátuma érvénytelen.');}
    if(!d||typeof d!=='object'||Array.isArray(d)||!Array.isArray(d.commands)||!Array.isArray(d.timers)||typeof d.prefix!=='string')throw Error('A piszkozat parancs- vagy időzítőlistája érvénytelen.');
    return d;
  }
  function emit(){const available=state?.managedPointsReadAvailable===true,host=$('tenant-reward-management');host.dataset.available=String(available);host.dataset.revision=String(revision);document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{draftRevision:revision,managedPointsReadAvailable:available,managedCostHoldReviewReady:state?.managedCostHoldReviewReady===true}}));}
  function sync(){
    indicator.dataset.dirty=String(dirty());
    indicator.textContent=!loaded?'Nincs ellenőrzött mentett állapot.':dirty()?'Nincs mentve · az éles kiadás változatlan':revision?'Mentve · '+revision+'. piszkozatverzió · az aktiválás külön lépés':'Még nincs mentett kiadás';
    for(const id of ['save','tenant-prefix','draft'])$(id).disabled=!loaded||busy;
    $('reload').disabled=busy;
    if(window.ChatbotManagedCommandFlow){const pairFields=$('managed-command-flow-fields');if(pairFields)pairFields.disabled=!loaded||busy;}
    $('tenant-compare-commands').disabled=!loaded||busy;
    for(const id of ['tenant-command-trigger','tenant-command-template','tenant-command-category','tenant-command-tags','tenant-command-aliases','tenant-command-availability','tenant-command-reply-mode','tenant-command-global-cooldown','tenant-command-user-cooldown','tenant-command-owner-bypass','tenant-command-variable','tenant-command-insert-variable','tenant-add-command','tenant-cancel-command','tenant-command-open',...commandRoleInputs])$(id).disabled=!loaded||busy||!commandEditable;
    syncCostCommands();
    syncImport();
    starterUi?.sync();communityQueueUi?.sync();simulatorUi?.sync();publicCatalogueUi?.sync();faqBatchUi?.sync();timerPresetUi?.sync();
    const queueBlocked=loaded&&!dirty()&&commandCompatibility?.draftRevision===revision&&commandCompatibility.queueBlocked===true;
    $('tenant-community-queue-block').hidden=!queueBlocked;$('tenant-community-queue-block').textContent=queueBlocked?'Várólistás speciális művelet: a pontosan hozzárendelt, igazolt forduló és külön engedélyezett üzemeltetői kapu szükséges. A mentett kiadáshoz ez jelenleg nem igazolt; nem aktiválható.':'';
    for(const id of ['tenant-command-category-filter','tenant-command-tag-filter','tenant-command-sort'])$(id).disabled=!loaded||busy||!commandEditable;
    syncFaqForm();
    for(const kind of ['command','faq','timer','mod'])for(const suffix of ['search','filter'])$('tenant-'+kind+'-'+suffix).disabled=!loaded||busy;
    for(const id of ['tenant-timer-message','tenant-timer-minutes','tenant-timer-live','tenant-timer-title-equals','tenant-timer-variable','tenant-timer-insert-variable','tenant-add-timer','tenant-cancel-timer','tenant-timer-open'])$(id).disabled=!loaded||busy||!timerEditable;
    for(const id of ['tenant-loyalty-enabled','tenant-loyalty-award','tenant-loyalty-cap','tenant-loyalty-interval','tenant-loyalty-apply'])$(id).disabled=!loaded||busy||!loyaltyEditable;
    const advancedNew=$('tenant-timer-advanced-new');if(advancedNew)advancedNew.disabled=!loaded||busy||workspaceSuspended||!timerEditable||!window.ChatbotTimerAuthoring||(()=>{try{return readDraft().timers.length>=30;}catch{return true;}})();
    syncModeration();
    syncViewerRewards();
    const pointsAvailable=loaded&&state?.managedPointsReadAvailable===true;
    $('tenant-points-form').hidden=!pointsAvailable;
    for(const id of ['tenant-points-user','tenant-points-read','tenant-points-clear','tenant-points-rank','tenant-points-delta','tenant-points-reason'])$(id).disabled=!pointsAvailable||busy;
    $('tenant-points-adjust').disabled=!pointsAvailable||busy||pointsAdjustLocked;
    $('tenant-restore-commands').disabled=!loaded||busy||dirty()||comparison?.canRestore!==true||comparison.restoreBlocker!==null||comparison.draftRevision!==revision;
    const verified=loaded&&state?.tenantOAuthRedirectConfigured===true&&state?.tenantOAuthRedirect===channelRedirect;
    const expansion=verified&&state?.tenantOAuthScopeExpansionSupported===true;
    $('tenant-connect').hidden=!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect').disabled=busy||!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect-moderator').hidden=!expansion;
    $('tenant-connect-moderator').disabled=busy||!expansion;
    $('tenant-verify').disabled=busy||!loaded||state?.managedBot?.code!=='verification_required';
    for(const b of document.querySelectorAll('#tenant-command-list button,#tenant-command-list .tenant-public-command-opt-in,#tenant-timer-list button,#tenant-faq-list button,#tenant-mod-list button'))if(!b.closest('.command-counter-binding,.command-counter-mutation,.command-time-target,.quote-command-binding,.point-drop-status-command,.reward-status-command'))b.disabled=busy||!loaded||b.dataset.counterBound==='true';
  }
  const element=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
  const button=(label,fn)=>{const b=element('button',label);b.type='button';b.addEventListener('click',()=>{if(busy||!loaded)return;try{fn();}catch(e){notice(e.message,true);}});return b;};
  const importPrompt='Válassz JSON-fájlt az előnézethez.';
  function importNotice(message,error=false){const n=$('tenant-import-summary');n.textContent=message;n.dataset.error=String(error);}
  function clearImport(message=importPrompt,clearFile=false){
    importEpoch++;importReading=false;importPending=null;
    $('tenant-import-results').replaceChildren();importNotice(message);
    if(clearFile){$('tenant-import-file').value='';$('tenant-import-source').value='nightbot';}
  }
  function sameImportContext(selected){
    return loaded&&!workspaceSuspended&&selected.revision===revision&&selected.draft===editor.value&&selected.source===$('tenant-import-source').value&&selected.file===$('tenant-import-file').files?.[0];
  }
  function syncImport(){
    if(importPending&&!sameImportContext(importPending))clearImport('A piszkozat vagy a fájl megváltozott. Készíts új előnézetet.');
    const ready=loaded&&!busy&&!workspaceSuspended&&commandEditable,hasFile=!!$('tenant-import-file').files?.[0];
    for(const id of ['tenant-import-source','tenant-import-file'])$(id).disabled=!ready;
    $('tenant-import-preview').disabled=!ready||!hasFile||importReading;
    $('tenant-import-apply').disabled=!ready||importReading||!importPending||importPending.kind==='export'||!(importPending.count??importPending.commands?.length);
    $('tenant-portable-export').disabled=!ready||importReading;
    $('tenant-portable-download').disabled=!ready||importReading||importPending?.kind!=='export'||!importPending.count;
    $('tenant-import-clear').disabled=!loaded||busy||workspaceSuspended||!hasFile&&!importPending&&!importReading;
  }
  function showPortable(r,kind){
    const container=$('tenant-import-results'),names={commands:'Parancs',timers:'Időzítő',faqs:'GYIK',rules:'Szabály',flows:'Folyamat'};
    importNotice('V'+r.version+' · '+r.counts.ready+' átvihető · '+r.counts.skipped+' kihagyva · '+(kind==='export'?'export előnézet':'import előnézet; minden új elem letiltva'));
    const list=element('ul');
    for(const row of r.rows)list.append(element('li',(names[row.kind]??'Elem')+' #'+(row.index+1)+(row.label?' · '+row.label:'')+' · '+row.reason));
    const details=element('details');details.append(element('summary',kind==='export'?'Letölthető konfiguráció ellenőrzése':'Hozzáadandó konfiguráció ellenőrzése'),element('pre',format(kind==='export'?r.bundle:r.additions)));
    container.append(list,details);
  }
  $('tenant-portable-export').addEventListener('click',async()=>{
    if($('tenant-portable-export').disabled||!loaded||busy||workspaceSuspended)return;
    clearImport();
    const epoch=importEpoch,selected={kind:'export',source:$('tenant-import-source').value,file:$('tenant-import-file').files?.[0],draft:editor.value,revision};
    importReading=true;syncImport();importNotice('Helyi export előnézete…');
    try{
      const module=await import('/admin-chatbot-import.js?v=22-portable-v4');
      if(epoch!==importEpoch)return;
      if(busy||!sameImportContext(selected)){clearImport('A munkaterület vagy piszkozat megváltozott.');syncImport();return;}
      const local=readDraft();const r=module.createChatbotPortableBundle(local,{version:module.chatbotPortableExportVersion(local)});if(!r.ok){importNotice(r.message,true);return;}
      showPortable(r,'export');importPending={...selected,version:r.version,count:r.counts.ready,text:r.text};
    }catch{if(epoch===importEpoch)importNotice('A csomag előnézete nem ellenőrizhető.',true);}
    finally{if(epoch===importEpoch){importReading=false;syncImport();}}
  });
  $('tenant-portable-download').addEventListener('click',()=>{
    if($('tenant-portable-download').disabled||importPending?.kind!=='export'||!sameImportContext(importPending))return;
    try{const u=URL.createObjectURL(new Blob([importPending.text],{type:'application/json'})),a=element('a');a.href=u;a.download='sanci-chatbot-portable-v'+importPending.version+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);importNotice('Hordozható csomag letöltése indítva. Nem teljes mentés.');}
    catch{importNotice('A csomag letöltése nem sikerült.',true);}
  });
  function showImport(result){
    const container=$('tenant-import-results');
    importNotice(result.counts.ready+' átvehető (letiltva) · '+result.counts.skipped+' kihagyva');
    const list=element('ul');
    for(const row of result.rows)list.append(element('li',row.trigger+' · '+row.reason+(row.warnings.length?' · '+row.warnings.join(' · '):'')));
    container.append(list);
    for(const warning of result.warnings)container.append(element('p',warning));
    if(!result.commands.length)return;
    const details=element('details');details.append(element('summary','Átalakított válaszok és feltételek'));
    for(const c of result.commands){
      const card=element('article');card.className='bot-card';
      card.append(element('strong','!'+c.trigger+(c.aliases.length?' · alias: '+c.aliases.map(a=>'!'+a).join(', '):'')),element('p',c.template),element('p',commandAvailability[c.availability]+' · '+(c.replyMode==='reply'?'Válasz az eredeti üzenetre':'Chatüzenet')+' · '+c.globalCooldownSeconds+' mp / nézőnként '+c.userCooldownSeconds+' mp'));
      card.append(element('p','Szerep: '+(c.roles.anyOf.map(r=>commandRoleNames[r]).join(', ')||'minden néző')+(c.roles.ownerBypass?' · kifejezett tulajdonosi kivétel':'')),element('p','0 pont · letiltva'));
      details.append(card);
    }
    container.append(details);
  }
  for(const id of ['tenant-import-source','tenant-import-file'])$(id).addEventListener('change',()=>{clearImport();syncImport();});
  $('tenant-import-clear').addEventListener('click',()=>{if(!loaded||busy||workspaceSuspended)return;clearImport(importPrompt,true);syncImport();});
  $('tenant-import-preview').addEventListener('click',async()=>{
    if($('tenant-import-preview').disabled||!loaded||busy||workspaceSuspended)return;
    const file=$('tenant-import-file').files?.[0],source=$('tenant-import-source').value;
    if(!file)return;
    clearImport();
    const epoch=importEpoch,selected={source,file,draft:editor.value,revision};
    importReading=true;syncImport();importNotice('Helyi előnézet készítése…');
    try{
      if(file.size>65536)throw Error('Legfeljebb 64 KiB méretű JSON-fájl használható.');
      const [text,module]=await Promise.all([file.text(),import('/admin-chatbot-import.js?v=22-portable-v4')]);
      if(epoch!==importEpoch)return;
      if(busy||!sameImportContext(selected)){clearImport('A munkaterület vagy piszkozat megváltozott. Készíts új előnézetet.');syncImport();return;}
      const d=readDraft();
      if(source==='portable'){
        const r=module.previewChatbotPortableImport(text,d);if(!r.ok){importNotice(r.message,true);return;}
        showPortable(r,'import');importPending={...selected,kind:'portable',version:r.version,count:r.counts.ready,additions:r.additions,append:module.appendChatbotPortableDraft};return;
      }
      const result=module.previewChatbotCommandImport(source,text,d);
      if(!result.ok){importNotice(result.message,true);return;}
      showImport(result);
      // Keep only normalized, disabled records and exact local context. No raw
      // provider export string or credential is retained after preview.
      importPending={...selected,commands:result.commands};
    }catch(e){if(epoch===importEpoch)importNotice(e.message==='Legfeljebb 64 KiB méretű JSON-fájl használható.'?e.message:'A JSON nem olvasható vagy az importáló nem elérhető.',true);}
    finally{if(epoch===importEpoch){importReading=false;syncImport();}}
  });
  $('tenant-import-apply').addEventListener('click',()=>{
    if($('tenant-import-apply').disabled||!importPending||busy||workspaceSuspended)return;
    if(!sameImportContext(importPending)){clearImport('A piszkozat megváltozott. Készíts új előnézetet.');syncImport();return;}
    try{
      const d=readDraft();
      if(importPending.kind==='portable'){
        const selected=importPending,next=selected.append(d,selected.additions);if(!next)throw Error('A hozzáadás nem ellenőrizhető.');
        clearImport(importPrompt,true);updateDraft(next);
        importNotice(selected.count+' letiltott elem került a helyi piszkozatba. A mentett és éles kiadás változatlan.');
        notice('Import a helyi piszkozatba. Külön mentés és aktiválás szükséges.');return;
      }
      const commands=importPending.commands;
      if(!commands.length||commands.some(c=>c.enabled!==false||c.pointsCost!==0||c.actionRef!==null))throw Error('Az import nem ellenőrizhető.');
      const next={...d,commands:[...d.commands,...commands]};
      if(!uniqueCommands(next))throw Error('A parancslista megváltozott. Készíts új előnézetet.');
      // Exact full draft equality means the previewed capacity and collision
      // checks are still current. No API call or release/activation side effect.
      clearImport(importPrompt,true);updateDraft(next);
      importNotice(commands.length+' letiltott parancs került a helyi piszkozatba. Ellenőrizd, majd külön mentsd és aktiváld.');
      notice('Import a helyi piszkozatba. A mentett állapot és az éles kiadás változatlan.');
    }catch(e){clearImport(e.message);syncImport();}
  });
  const pointsPrompt='Írd be a saját munkaterületeden vizsgálandó néző Twitch-azonosítóját.';
  let rankReadEpoch=0;
  function clearPoints(message=pointsPrompt,clearInput=false){
    rankReadEpoch++;    $('tenant-points-results').replaceChildren();$('tenant-points-summary').textContent=message;
    if(clearInput)for(const id of ['tenant-points-user','tenant-points-delta','tenant-points-reason'])$(id).value='';
  }
  function pointAvailability(data){
    if(data.held===undefined&&data.available===undefined)return 'Foglalt és elkölthető egyenleg nem ellenőrizhető.';
    if(!Number.isSafeInteger(data.balance)||!Number.isSafeInteger(data.held)||data.held<0||data.held>data.balance||data.available!==data.balance-data.held)throw Error('A foglalási egyenleg nem ellenőrizhető.');
    return 'Foglalt: '+data.held+' pont · elkölthető: '+data.available+' pont.';
  }
  function pointActivityWeekText(v){
 if(v===undefined||v===null)return [];
 const validInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!v||v.basis!=="verified_activity_earn_only"||!validInt(v.utcStartDay,0,99999993)||v.utcEndDay!==v.utcStartDay+6||!Array.isArray(v.days)||v.days.length!==7||
    !v.days.every((d,i)=>d&&d.utcDay===v.utcStartDay+i&&validInt(d.earned,0,1000)&&validInt(d.events,0,d.earned)&&d.earned<=d.events*100)||
    v.totalEarned!==v.days.reduce((n,d)=>n+d.earned,0)||v.events!==v.days.reduce((n,d)=>n+d.events,0)||v.activeDays!==v.days.filter(d=>d.events>0).length)throw Error("A heti aktivitás nem ellenőrizhető.");
 return ["Utolsó 7 naptári nap (UTC, ma is) · "+v.totalEarned+" szerzett pont · "+v.events+" jóváírás · "+v.activeDays+" aktív nap. Nem nézési idő.",
   ...v.days.map(d=>new Date(d.utcDay*86400000).toISOString().slice(0,10)+" · "+d.earned+" pont · "+d.events+" jóváírás")];
}
function pointLevelText(v){
 if(v===undefined||v===null)return "";
 const levels=[[0,"Kezdő"],[100,"Aktív"],[500,"Törzstag"],[2000,"Veterán"],[10000,"Legenda"]];
 if(!v||v.pointsKind!=="sanci_virtual"||v.basis!=="verified_activity_earn_only"||!Number.isSafeInteger(v.earnedProgressCapped)||v.earnedProgressCapped<0||v.earnedProgressCapped>10000||!Number.isSafeInteger(v.level)||v.level<1||v.level>5)throw Error("Az aktivitási szint nem ellenőrizhető.");
 const current=levels[v.level-1],next=levels[v.level];if(v.badge!==current[1]||v.earnedProgressCapped<current[0]||next&&v.earnedProgressCapped>=next[0]||v.nextLevelAt!==(next?.[0]??null))throw Error("Az aktivitási szint nem ellenőrizhető.");
 return "Aktivitási szint "+v.level+" · "+v.badge+" · szerzett aktivitáspontok: "+v.earnedProgressCapped+(next?" / "+next[0]:" (legmagasabb szint)")+". Nem elkölthető egyenleg és nem nézett idő.";
}
  function showPoints(data){
    const point=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
    const kinds={earn:'Jóváírás',spend:'Költés',refund:'Visszatérítés',adjust:'Helyi korrekció'};
    if(data?.scope!=='site-community-virtual-ledger'||data.pointsKind!=='sanci_virtual'||typeof data.known!=='boolean'||typeof data.hasMore!=='boolean'||!Array.isArray(data.recent)||data.recent.length>20||data.hasMore&&data.recent.length!==20||data.known&&(!point(data.balance)||!data.recent.length)||!data.known&&(data.balance!==null||data.recent.length||data.hasMore))throw Error('A pontnapló válasza nem ellenőrizhető.');
    const rows=data.recent.map(entry=>{
      if(!entry||!Object.hasOwn(kinds,entry.kind)||!Number.isSafeInteger(entry.delta)||entry.delta===0||Math.abs(entry.delta)>1000000||!point(entry.balanceAfter)||!point(entry.balanceAfter-entry.delta)||!Number.isSafeInteger(entry.createdAtMs)||entry.createdAtMs<0||entry.createdAtMs>8640000000000000)throw Error('A pontnapló válasza nem ellenőrizhető.');
      const p=element('p',new Date(entry.createdAtMs).toLocaleString('hu-HU')+' · '+kinds[entry.kind]+' · '+(entry.delta>0?'+':'')+entry.delta+' pont · akkori egyenleg: '+entry.balanceAfter);
      return p;
    });
    const level=pointLevelText(data.level),week=pointActivityWeekText(data.activityWeek);if(!data.known&&(level||week.length))throw Error('A pontnapló válasza nem ellenőrizhető.');const availability=data.known?pointAvailability(data):'';
    clearPoints(data.known?'Tárolt egyenleg: '+data.balance+' virtuális pont.':'Nincs tárolt pontegyenleg ennél a nézőnél ebben a munkaterületben.');
    if(!data.known)return;
    const card=element('article');card.className='bot-card';card.append(element('p','Teljes naplózott egyenleg: '+data.balance+' pont · '+availability));if(level)card.append(element('p',level));if(week.length){const activity=element('section');activity.append(element('strong',week[0]),...week.slice(1).map(line=>element('p',line)));card.append(activity);}card.append(element('strong','Utolsó '+rows.length+' pontmozgás'),...rows);
    if(data.hasMore)card.append(element('p','További régebbi bejegyzések is vannak; ez a nézet az utolsó 20-at mutatja.'));
    $('tenant-points-results').append(card);
  }
  function clearHistory(message='Még nincs összehasonlítás.'){
    comparison=null;$('tenant-history-results').replaceChildren();$('tenant-history-summary').textContent=message;
  }
  function showComparison(data){
    if(!data||data.scope!=='managed-command-release'||data.fullRestoreAvailable!==false||!integer(data.draftRevision)||typeof data.available!=='boolean'||typeof data.canRestore!=='boolean'||!Array.isArray(data.sections)||!Array.isArray(data.settings))throw Error('A tárolt kiadás összehasonlítása nem ellenőrizhető.');
    if(data.available){
      if(!integer(data.activationVersion,1)||!integer(data.releaseDraftRevision,1)||typeof data.releasePaused!=='boolean'||typeof data.identical!=='boolean'||data.sections.length!==1||data.sections[0]?.key!=='commands'||!Array.isArray(data.sections[0].changes)||data.sections[0].changes.length>400)throw Error('A parancskiadás nem ellenőrizhető.');
    }else if(data.canRestore||data.activationVersion!==null||data.releaseDraftRevision!==null)throw Error('A tárolt kiadás nem ellenőrizhető.');
    clearHistory();comparison=data;
    const summary=$('tenant-history-summary'),results=$('tenant-history-results');
    summary.textContent='Mentett piszkozat: '+data.draftRevision+' · Közös bot tárolt kiadása: '+(data.releaseDraftRevision??'még nincs')+(data.available?' (aktiválási verzió: '+data.activationVersion+' · '+(data.releasePaused?'szünetel':'helyileg tárolt kiadás')+')':'');
    if(!data.available){results.append(element('p','Még nincs tárolt közös bot parancskiadás.'));return;}
    results.append(element('p',data.identical?'A parancsok és a parancselőtag tartalma azonos.':'A parancslista vagy a parancselőtag eltér a tárolt kiadástól.'));
    if(data.settings.some(s=>s?.key==='prefix'&&Array.isArray(s.fields)&&s.fields.includes('prefix')))results.append(element('p','A parancselőtag megváltozott.'));
    const section=data.sections[0],card=element('article');card.className='bot-card';
    card.append(element('strong','Parancsok · mentett '+section.draftCount+' / tárolt '+section.activeCount));
    if(section.orderChanged===true)card.append(element('p','A meglévő parancsok sorrendje megváltozott.'));
    const labels={added:'Új a mentett piszkozatban',removed:'Hiányzik a mentett piszkozatból',changed:'Módosított'};
    const list=element('ul');
    for(const c of section.changes){
      if(!c||!Object.hasOwn(labels,c.kind)||typeof c.label!=='string'||!Array.isArray(c.fields))continue;
      const item=element('li',labels[c.kind]+' · '+c.label);
      if(c.fields.length)item.append(element('p','Módosított mezők: '+c.fields.filter(x=>typeof x==='string').join(', ')));
      list.append(item);
    }
    if(list.children.length)card.append(list);results.append(card);
    if(data.restoreBlocker==='incompatible-draft'){
      results.append(element('p','A visszaállítás ütközne a jelenlegi piszkozat többi beállításával. Szerkeszd az érintett hivatkozásokat előbb.'));
      const kinds={timer:'Időzítő',flow:'Folyamat',command:'Parancs',workspace:'Munkaterület'},reasons={missing_command:'A hivatkozott parancs hiányozna.',unsupported_dependency:'Ez a parancstípus nem használható ebben a függőségben.',disabled_command:'A hivatkozott parancs letiltott lenne.',timer_reply_incompatible:'A visszaállított válasz nem futtatható ebben az időzítőben.',flow_binding_incompatible:'A parancshoz tartozó folyamat nem egyezik.',workspace_incompatible:'Egyéb konfigurációs ütközés; a visszaállítás nem végezhető el.'};
      const validId=x=>x===null||typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(x);
      if(Array.isArray(data.restoreIssues)&&data.restoreIssues.length<=50&&data.restoreIssues.every(i=>i&&Object.hasOwn(kinds,i.kind)&&Object.hasOwn(reasons,i.reason)&&validId(i.id)&&validId(i.commandId))){
        const issues=element('ul');for(const issue of data.restoreIssues)issues.append(element('li',kinds[issue.kind]+(issue.id?' · '+issue.id:'')+(issue.commandId&&issue.commandId!==issue.id?' · parancs: '+issue.commandId:'')+' · '+reasons[issue.reason]));
        if(issues.children.length)results.append(issues);if(data.restoreIssuesTruncated===true)results.append(element('p','További problémák is vannak; ez a lista az első 50-et mutatja.'));
      }
    }
    if(data.restoreBlocker==='revision-limit')results.append(element('p','A piszkozat verziókorlátja elérve.'));
    if(data.draftRevision!==revision)results.append(element('p','A saját mentett piszkozat időközben változott. Újratöltés szükséges.'));
    else if(dirty())results.append(element('p','A helyi, nem mentett szerkesztések nem részei az összehasonlításnak. A visszaállításhoz előbb ments vagy töltsd újra a piszkozatot.'));
  }
  function updateDraft(d){if(importPending||importReading)clearImport('A helyi piszkozat változott. Készíts új előnézetet.');clearModerationSample('A helyi piszkozat változott. Kérj új mintát.');editor.value=format(d);render();sync();}
  publicCatalogueUi=window.ChatbotPublicCatalogue?.mount($('tenant-public-command-catalogue-host'),{context:()=>loaded&&!busy&&!workspaceSuspended&&commandEditable?{revision,snapshot:editor.value}:null,readDraft,apply:updateDraft,notify:notice})??null;
  document.addEventListener('chatbot-workspace-invalidated',()=>publicCatalogueUi?.invalidate());
  function mutate(kind,id,fn){const d=readDraft(),rows=d[kind],index=rows.findIndex(x=>x?.id===id);if(index<0||rows.filter(x=>x?.id===id).length!==1)throw Error('A tétel megváltozott. Ellenőrizd a piszkozatot.');fn(rows,index);updateDraft(d);}
  const commandRoleNames={viewer:'Néző',owner:'Csatornatulajdonos',moderator:'Moderátor',subscriber:'Feliratkozó',vip:'VIP',founder:'Alapító'};
  const commandRoleKinds=['anyOf','allOf','noneOf'];
  const commandRoleInputs=commandRoleKinds.flatMap(kind=>Object.keys(commandRoleNames).map(role=>'tenant-command-role-'+kind+'-'+role));
  const commandAvailability={always:'Mindig',live:'Csak élő adásban',offline:'Csak offline'};
  const knownCommandVariables=new Set(['clock.utc_date','clock.utc_time','clock.utc_iso','clock.unix_seconds','clock.budapest_date','clock.budapest_time','time.until','time.since','user.follow_age','user.display_name','user.roles','user.login','user.id','channel.id','command.invoked','commands.public','args.text','args.count','args.mention','channel.name','channel.followers','channel.subscribers','site.url','schedule.next','command.count','stream.game','stream.title','stream.category_id','stream.uptime','stream.uptime_human','points.balance','random.choice','random.dice','random.number','math.add','math.sub','math.mul','math.div','text.repeat','math.round','text.url_encode','text.url_decode',...Array.from({length:10},(_,i)=>'args['+i+']')]);
  const timerVariables=new Set(['channel.name','site.url','schedule.next','stream.game','stream.uptime','stream.uptime_human']);
  const streamVariable=name=>name.startsWith('stream.');
  const templateControl=/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
  function templateNames(text,allowed){
    if(typeof text!=='string'||text.length>4000||[...text].length>2000||templateControl.test(text)||!text.trim()||text.trimStart().startsWith('/'))return null;
    const names=[];let pos=0,staticLength=0;
    while(pos<text.length){
      const start=text.indexOf('{{',pos),stray=text.indexOf('}}',pos);
      if(stray!==-1&&(start===-1||stray<start))return null;
      if(start===-1){staticLength+=[...text.slice(pos)].length;break;}
      staticLength+=[...text.slice(pos,start)].length;
      const end=text.indexOf('}}',start+2),name=text.slice(start+2,end).trim();
      if(end===-1||!allowed.has(name)||names.length>=24)return null;
      names.push(name);pos=end+2;
    }
    return staticLength<=500?names:null;
  }
  function commandToken(raw,prefix){
    if(typeof raw!=='string'||! /^[!?.#$%&*+:-]$/u.test(prefix)||raw.length>64||templateControl.test(raw))return null;
    const clean=raw.trim(),bare=clean.startsWith(prefix)?clean.slice(prefix.length):clean;
    return /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u.test(bare)?bare.toLowerCase():null;
  }
  function commandName(raw,prefix){
    const single=commandToken(raw,prefix);if(single)return single;
    if(typeof raw!=='string'||raw.length>66||templateControl.test(raw))return null;
    const clean=raw.trim(),bare=clean.startsWith(prefix)?clean.slice(1):clean,parts=bare.split(/ +/u);
    return parts.length===2&&parts.every(p=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u.test(p))?parts.join(' ').toLowerCase():null;
  }
  const commandRoot=name=>name.split(' ',1)[0],isSubcommand=name=>name.includes(' ');
  const commandConflict=(a,b)=>a===b||isSubcommand(a)&&commandRoot(a)===b||isSubcommand(b)&&commandRoot(b)===a;
  function commandRolePolicy(raw){
    const roles=raw===undefined?{}:raw;
    if(!exactKeys(roles,[],[...commandRoleKinds,'ownerBypass'])||roles.ownerBypass!==undefined&&typeof roles.ownerBypass!=='boolean')return null;
    const normalized={ownerBypass:roles.ownerBypass===true};
    for(const key of commandRoleKinds){
      const values=roles[key]===undefined?[]:roles[key];
      if(!Array.isArray(values)||values.length>6||values.some(v=>!Object.hasOwn(commandRoleNames,v))||new Set(values).size!==values.length)return null;
      normalized[key]=values.slice();
    }
    return normalized.allOf.some(r=>normalized.noneOf.includes(r))||normalized.anyOf.length&&normalized.anyOf.every(r=>normalized.noneOf.includes(r))?null:normalized;
  }
  function commandTokens(c,prefix){
    const aliases=c?.aliases===undefined?[]:c.aliases;
    if(!Array.isArray(aliases)||aliases.length>10)return null;
    const trigger=commandName(c?.trigger,prefix),tokens=[trigger,...aliases.map(t=>commandToken(t,prefix))];
    return trigger&&(!isSubcommand(trigger)||!aliases.length)&&tokens.every(Boolean)&&new Set(tokens).size===tokens.length?tokens:null;
  }
  function uniqueCommands(d){
    if(! /^[!?.#$%&*+:-]$/u.test(d.prefix)||d.commands.length>200)return false;
    const ids=new Set(),tokens=new Set();
    for(const c of d.commands){
      const names=commandTokens(c,d.prefix);
      if(!c||typeof c.id!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(c.id)||ids.has(c.id)||!names||names.some(n=>[...tokens].some(t=>commandConflict(n,t))))return false;
      ids.add(c.id);names.forEach(n=>tokens.add(n));
    }
    return true;
  }
  function costCommandBlock(d,c){
    if(!(c.pointsCost>0))return '';
    if(state?.managedCostCommands?.ready!==true)return 'A költséges közös bot-parancsok szerveroldali kapuja zárva.';
    if(loyaltyPolicy(d.loyalty)?.enabled!==true)return 'A pontköltséghez engedélyezett pontszerzési piszkozat szükséges.';
    if(c.actionRef!=null||!['chat','reply'].includes(c.replyMode??'chat')||!templateNames(c.template,knownCommandVariables)||templateNames(c.template,knownCommandVariables).includes('points.balance'))return 'Költséges parancshoz egyszerű szöveges válasz szükséges, saját pontváltozó nélkül.';
    return '';
  }
  function syncCostCommands(){
    const projection=loaded?state?.managedCostCommands:null,a=projection?.storedActivation;
    let local=0,saved=0;
    try{if(loaded){local=readDraft().commands.filter(c=>c.enabled&&c.pointsCost>0).length;saved=state.draft.commands.filter(c=>c.enabled&&c.pointsCost>0).length;}}catch{}
    const stored=projection?.releaseKnown===true?(a===null?'nincs tárolt kiadás':a&&integer(a.activationVersion,1)&&integer(a.draftRevision,1)&&typeof a.enabled==='boolean'&&typeof a.paused==='boolean'?a.activationVersion+'. kiadás / '+a.draftRevision+'. piszkozat, '+(a.enabled?'pontköltséget tartalmaz':'pontköltség nélkül')+(a.paused?' (szünetel)':''):'nem ellenőrizhető'):'nem ellenőrizhető';
    $('tenant-cost-command-summary').textContent=!loaded?'A munkaterület nincs igazolva.':(projection?.ready===true?'A pontköltség szerveroldali kapuja kész; külön aktiválás szükséges.':'A költséges közös bot-parancsok futtatási kapuja zárva.')+' Helyi: '+local+' · mentett '+revision+'. piszkozat: '+saved+' · tárolt kiadás: '+stored+'.';
    $('tenant-command-points-cost').disabled=!loaded||busy||!commandEditable||projection?.ready!==true&&!editing;
  }
  function commandMetadata(c){
    const metadataText=(v,min,max)=>typeof v==='string'&&v.length<=max*2&&!templateControl.test(v)&&[...v.normalize('NFC')].length>=min&&[...v.normalize('NFC')].length<=max?v.normalize('NFC').trim():null;
    const category=metadataText(c?.category===undefined?'':c.category,0,64),rawTags=c?.tags===undefined?[]:c.tags;
    if(category===null||!Array.isArray(rawTags)||rawTags.length>8)return null;
    const tags=rawTags.map(v=>metadataText(v,1,32));if(tags.some(v=>!v)||new Set(tags.map(v=>v.toLowerCase())).size!==tags.length)return null;
    return {category,tags};
  }
  const metadataKey=v=>'v:'+v.toLocaleLowerCase('hu');
  function commandFacets(d){
    for(const [id,title,collect] of [['tenant-command-category-filter','Minden csoport',m=>[m.category]],['tenant-command-tag-filter','Minden címke',m=>m.tags]]){
      const field=$(id),previous=field.value,options=new Map();
      for(const c of d.commands){const m=commandMetadata(c);if(m)for(const value of collect(m)){const key=metadataKey(value);if(!options.has(key))options.set(key,value||'Csoport nélkül');}}
      const all=element('option',title);all.value='all';field.replaceChildren(all);
      for(const [key,value] of [...options].sort((a,b)=>a[1].localeCompare(b[1],'hu'))){const o=element('option',value);o.value=key;field.append(o);}
      field.value=options.has(previous)?previous:'all';
    }
  }
  function simpleCommand(c,prefix){
    if(!c||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure)||c.actionRef!=null||c.pointsCost!==undefined&&(!Number.isSafeInteger(c.pointsCost)||c.pointsCost<0||c.pointsCost>1000000)||typeof c.template!=='string'||c.template.length>2000||!templateNames(c.template,knownCommandVariables))return null;
    const tokens=commandTokens(c,prefix),roles=commandRolePolicy(c.roles),availability=c.availability===undefined?'always':c.availability,replyMode=c.replyMode===undefined?'chat':c.replyMode,globalCooldownSeconds=c.globalCooldownSeconds===undefined?0:c.globalCooldownSeconds,userCooldownSeconds=c.userCooldownSeconds===undefined?0:c.userCooldownSeconds;
    const meta=commandMetadata(c);if(!tokens||!roles||!meta||!Object.hasOwn(commandAvailability,availability)||!['chat','reply'].includes(replyMode)||![globalCooldownSeconds,userCooldownSeconds].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=86400))return null;
    return {trigger:tokens[0],aliases:tokens.slice(1),roles,availability,replyMode,globalCooldownSeconds,userCooldownSeconds,pointsCost:c.pointsCost??0,...meta};
  }
  function validateCommandName(d,trigger,aliases,exclude){
    const names=[trigger,...aliases];if(!trigger||aliases.length>10||isSubcommand(trigger)&&aliases.length||names.some(n=>!n)||new Set(names).size!==names.length)throw Error('Érvényes ASCII parancsnév és különböző ASCII aliasok szükségesek; az alparancs nem kaphat aliast.');
    if(d.commands.some(c=>c.id!==exclude&&commandTokens(c,d.prefix)?.some(n=>names.some(x=>commandConflict(n,x))))||d.viewerRewards?.enabled===true&&d.prefix==='!'&&names.some(n=>viewerRewardTriggers.includes(commandRoot(n))))throw Error('A parancsnév vagy alias már foglalt.');
  }
  function clearEdit(){if(commandDialog.open){if(typeof commandDialog.close==='function')commandDialog.close();else commandDialog.removeAttribute('open');}editing=null;commandFeedback.textContent='';commandFeedback.dataset.error='false';$('tenant-command-form').reset();for(const id of commandRoleInputs)$(id).checked=false;$('tenant-command-form-title').textContent='Új szöveges parancs';$('tenant-cancel-command').hidden=true;$('tenant-add-command').textContent='Hozzáadás a piszkozathoz';$('tenant-command-policy').open=false;$('tenant-command-variable-note').textContent='';}
  function remove(kind,id){if(!window.confirm('Eltávolítod a tételt a piszkozatból? A mentett és éles kiadás ettől még nem változik.'))return;if(kind==='commands'&&editing?.id===id)clearEdit();if(kind==='timers'&&timerEdit?.id===id)clearTimerEdit();mutate(kind,id,(rows,i)=>rows.splice(i,1));}
  function commandCurrent(id){const d=readDraft();if(!uniqueCommands(d))throw Error('A parancslista nem ellenőrizhető.');const c=d.commands.find(x=>x.id===id),projection=simpleCommand(c,d.prefix);if(!projection)throw Error('Ezt a haladó parancsot a teljes JSON-konfigurációban szerkeszd.');return {d,c,projection};}
  function editCommand(id){
    const {d,c,projection:p}=commandCurrent(id);editing={id,snapshot:format(c),prefix:d.prefix};
    $('tenant-command-form-title').textContent='Szöveges parancs szerkesztése';$('tenant-command-trigger').value=p.trigger;$('tenant-command-template').value=c.template;$('tenant-command-aliases').value=p.aliases.join(', ');$('tenant-command-category').value=p.category;$('tenant-command-tags').value=p.tags.join('\n');
    $('tenant-command-availability').value=p.availability;$('tenant-command-reply-mode').value=p.replyMode;$('tenant-command-global-cooldown').value=String(p.globalCooldownSeconds);$('tenant-command-user-cooldown').value=String(p.userCooldownSeconds);$('tenant-command-points-cost').value=String(p.pointsCost);syncCostCommands();
    for(const kind of commandRoleKinds)for(const role of Object.keys(commandRoleNames))$('tenant-command-role-'+kind+'-'+role).checked=p.roles[kind].includes(role);
    $('tenant-command-owner-bypass').value=String(p.roles.ownerBypass);$('tenant-add-command').textContent='Módosítás a piszkozatban';$('tenant-cancel-command').hidden=false;
    drawVariableNote('command');
    showCommandDialog();
  }
  function duplicateCommand(id){
    const {d,c,projection}=commandCurrent(id);if(c.followAgeDisclosure||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure))throw Error('A külön adatközlési engedély nem másolható. Hozz létre új parancsot.');if(d.commands.length>=200)throw Error('A parancsok száma elérte a megengedett korlátot.');
    const occupied=new Set(d.commands.flatMap(item=>commandTokens(item,d.prefix)));
    let trigger=null;
    for(let i=1;i<=200;i++){const suffix=i===1?'-masolat':'-masolat-'+i,parts=projection.trigger.split(' '),candidate=(parts.length===2?parts[0]+' ':'')+parts.at(-1).slice(0,32-suffix.length)+suffix;if(![...occupied].some(n=>commandConflict(n,candidate))){trigger=candidate;break;}}
    if(!trigger)throw Error('Nem található szabad másolatnév.');
    const newId=crypto.randomUUID();if(d.commands.some(item=>item.id===newId)||d.flows?.some(f=>'flow:'+f?.id===newId))throw Error('Az új azonosító ütközik. Próbáld újra.');
    const copied={...c,id:newId,trigger,aliases:[],enabled:false};delete copied.publicListed;d.commands.push(copied);updateDraft(d);notice('Letiltott parancsmásolat a helyi piszkozatban, új névvel és aliasok nélkül. Az éles kiadás változatlan.');
  }
  function drawVariableNote(kind){
    const name=$('tenant-'+kind+'-variable').value;
    let prefix='!';try{prefix=readDraft().prefix;}catch{}
    const examples={"user.follow_age":"Példa: 3 nap. Kizárólag a kérdező saját követési időtartama külön adatközlési engedéllyel és igazolt jogosultsággal; a minta szintetikus.","time.until":"Rögzített UTC cél vagy egy pontos ISO időpont; lejárt cél külön jelölve. Szintetikus minta: 1 nap.","time.since":"Rögzített UTC cél vagy egy pontos ISO időpont; jövőbeli kezdés külön jelölve. Szintetikus minta: még nem kezdődött.","clock.utc_date":"Példa: 2026-03-29. A hitelesített chatüzenet UTC dátuma (ÉÉÉÉ-HH-NN). Nem a feldolgozás időpontja.","clock.utc_time":"Példa: 01:30:00. A hitelesített chatüzenet UTC ideje, másodpercpontosan. Nem a feldolgozás időpontja.","clock.utc_iso":"Példa: 2026-03-29T01:30:00.000Z. A hitelesített chatüzenet teljes UTC időbélyege. Nem a feldolgozás időpontja.","clock.unix_seconds":"Példa: 1774747800. A hitelesített chatüzenet Unix ideje másodpercben. Nem a feldolgozás időpontja.","clock.budapest_date":"Példa: 2026-03-29. Europe/Budapest időzóna, téli/nyári időszámítás szerint. Nem a feldolgozás időpontja.","clock.budapest_time":"Példa: 03:30:00. Europe/Budapest időzóna, téli/nyári időszámítás; hiányzó időbélyegnél nincs válasz. Nem a feldolgozás időpontja.",'user.display_name':'Példa: {{user.display_name}} → TesztNéző (mintanév).','user.login':'Példa: tesztnezo; hitelesített Twitch-felhasználónév, hiányakor nincs válasz.','user.id':'Példa: 102; a hitelesített küldő natív Twitch-azonosítója.','channel.id':'Példa: 100; a hitelesített saját csatorna Twitch-azonosítója.','commands.public':'Példa: !info, !menetrend; csak a külön aktivált, nyilvánosnak jelölt ingyenes, szerepkör nélküli szöveges parancsok nevei, legfeljebb 350 karakter.','command.invoked':'Példa: parancs; a ténylegesen meghívott név vagy alias prefix nélkül.','user.roles':'Példa: viewer, moderator. Hitelesített Twitch szerepek, nem webhely-jogok.','args.count':'Példa: '+prefix+'parancs pizza burger → 2; üresen 0.','args.mention':'Példa: '+prefix+'parancs @MintaNezo → mintanezo; csak első @login, nem fiókellenőrzés. Hibás vagy hiányzó alaknál nincs válasz.','args.text':'Példa: '+prefix+'parancs pizza burger → pizza burger.','stream.title':'Példa: Tesztadás címe. Frissen igazolt élő Twitch-adásból, változáskor nincs válasz.','stream.category_id':'Példa: 123. A frissen igazolt élő Twitch-adás natív kategóriaazonosítója.','stream.game':'Példa: Minta játék. Friss, igazolt élő adás nélkül nincs ilyen válasz.','stream.uptime':'Példa: 5400 másodperc. Friss, igazolt élő adás nélkül nincs ilyen válasz.','stream.uptime_human':'Példa: másfél órás adáshossz. Friss, igazolt élő adás nélkül nincs ilyen válasz.','channel.name':'A hitelesített saját Twitch-csatorna neve (példa: mintacsatorna).','channel.followers':'Példa: 1234. Csak külön engedélyezett, legfeljebb 5 perces tárolt közönségadat, nincs új Twitch-lekérés.','channel.subscribers':'Példa: 56. Külön engedélyezett, legfeljebb 5 perces tárolt minta, nincs új Twitch-lekérés.','site.url':'A hitelesített saját webhely URL-je; nem beírt külső közösségi hivatkozás.','points.balance':'Engedélyezett pontszerzés és elérhető saját elkölthető egyenleg szükséges. A válasz nyilvános chatben jelenhet meg.','schedule.next':'A tényleges Twitch-menetrendet a futtatás ellenőrzi; helyi minta, nem élő időpont.','command.count':'Csak az aktív kiadás 48 órán belüli igazolt küldései; nem teljes élettartam.','random.choice':'Példa: '+prefix+'valassz pizza | burger (2–10 különböző lehetőség); a tényleges választás véletlen.','random.dice':'Példa: 4; az éles dobás véletlen, 1–6.','random.number':'Példa: '+prefix+'sorsol 1 10; két egész szám, min/max, legfeljebb egymillió lehetőség.','math.add':'Példa: 3 5 → 8; két egész szám, eredmény ±1 milliárd.','math.sub':'Példa: 3 5 → -2; két egész szám, eredmény ±1 milliárd.','math.mul':'Példa: 3 5 → 15; két egész szám, eredmény ±1 milliárd.','math.div':'Példa: 5 2 → 2.5; nullával osztás tiltott, legfeljebb 6 tizedesjegy.','text.repeat':'Példa: 3 🎮 → 🎮🎮🎮; 1–5 ismétlés, szöveg maximum 80 karakter, szabad paraméterek.','math.round':'Példa: 1.005 2 → 1.01; egy tizedes szám és 0–6 tizedesjegy, ponttal.','text.url_encode':'Példa: Szia világ → Szia%20vil%C3%A1g; csak szöveg, nincs URL-megnyitás.','text.url_decode':'Példa: Szia%20vil%C3%A1g → Szia világ; hibás kódolásnál nincs válasz.'};
    $('tenant-'+kind+'-variable-note').textContent=Object.hasOwn(examples,name)?examples[name]:/^args\[[0-9]\]$/u.test(name)?'Az '+(Number(name[5])+1)+'. különálló paraméter, csak ha a néző megadta.':'Az adatot a külön aktivált futtatás ellenőrzi; ez csak helyi piszkozat.';
  }
  function insertVariable(kind){
    if(busy||!loaded||!(kind==='command'?commandEditable:timerEditable))return;
    const name=$('tenant-'+kind+'-variable').value,field=$('tenant-'+kind+(kind==='command'?'-template':'-message')),allowed=kind==='command'?knownCommandVariables:timerVariables;
    if(!allowed.has(name))return;
    if(name==='user.follow_age'){notice('A saját követési időt a külön adatközlési panelben állítsd be.',true);return;}
    if(streamVariable(name)&&(kind==='timer'?$('tenant-timer-live').value==='offline-only':$('tenant-command-availability').value==='offline')){notice('Adásváltozó nem használható offline-only feltétellel.',true);return;}
    const start=Number.isInteger(field.selectionStart)?field.selectionStart:field.value.length,end=Number.isInteger(field.selectionEnd)?field.selectionEnd:start;
    const token='{{'+name+'}}',next=field.value.slice(0,start)+token+field.value.slice(end);
    if(next.length>(kind==='command'?2000:500)){notice('A válaszszöveg elérte a szerkesztési korlátot.',true);return;}
    field.value=next;field.focus();field.setSelectionRange?.(start+token.length,start+token.length);drawVariableNote(kind);
  }
  const exactKeys=(value,required,allowed=required)=>value&&typeof value==='object'&&!Array.isArray(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>allowed.includes(k));
  const validFlowId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,123}$/.test(id);
  function keywordValue(raw){
    if(typeof raw!=='string'||raw.length>256||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;
    const value=raw.trim().normalize('NFC').toLowerCase().normalize('NFC').replace(/\p{Zs}+/gu,' '),words=value.split(' ');
    return [...value].length>=1&&[...value].length<=40&&words.length<=5&&words.every(w=>/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(w)&&! /[_-]$/u.test(w))?value:null;
  }
  const faqDisplayNameToken='{{user.display_name}}',faqNumericOperators={gte:'≥',gt:'>',lte:'≤',lt:'<',eq:'=',neq:'≠'};
  const faqNumericVariables={clock:'clock.minute',balance:'points.balance'};
  const faqMax=mode=>mode==='clock'?1439:1000000;
  function faqTime(minutes){return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
  function faqReplyText(raw){
    if(typeof raw!=='string'||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw.replaceAll(faqDisplayNameToken,'')))return null;
    const text=raw.normalize('NFC').trim();return text&&[...text].length<=500&&text.split(faqDisplayNameToken).length<=17&&!text.startsWith('/')?text:null;
  }
  const faqRoles={'role.owner':'Csatornatulajdonos','role.moderator':'Moderátor','role.vip':'VIP','role.subscriber':'Feliratkozó'};
  function faqLeaf(node){
    if(exactKeys(node,['id','kind'])&&validFlowId(node.id)&&node.kind==='stop')return {id:node.id,kind:'stop',message:''};
    if(exactKeys(node,['id','kind','action'])&&validFlowId(node.id)&&node.kind==='action'&&exactKeys(node.action,['kind','text'])&&node.action.kind==='chat.reply'&&faqReplyText(node.action.text))return {id:node.id,kind:'reply',message:node.action.text};
    return null;
  }
  // Lossless editor projection for either a literal V1 reply or an exact
  // three-node/two-edge beginner V2 graph. More complex existing graphs,
  // templates, and unsupported triggers are never rewritten as approximations.
  function simpleFaq(flow){
    const keys=['schemaVersion','id','enabled','trigger','entry','nodes','edges'];
    if(!exactKeys(flow,keys,[...keys,'revision'])||flow.schemaVersion!==1||!validFlowId(flow.id)||typeof flow.enabled!=='boolean'||!exactKeys(flow.trigger,['kind','reference'])||flow.trigger.kind!=='chat.keyword'||!Array.isArray(flow.nodes)||!Array.isArray(flow.edges)||!validFlowId(flow.entry))return null;
    const keyword=keywordValue(flow.trigger.reference);if(!keyword)return null;
    if(flow.nodes.length===1&&flow.edges.length===0){const leaf=faqLeaf(flow.nodes[0]);return leaf?.kind==='reply'&&leaf.id===flow.entry?{mode:'literal',keyword,message:leaf.message}:null;}
    if(flow.nodes.length!==3||flow.edges.length!==2||!flow.nodes.every(n=>n&&validFlowId(n.id))||new Set(flow.nodes.map(n=>n.id)).size!==3)return null;
    const root=flow.nodes.find(n=>n.id===flow.entry);if(!root)return null;
    let condition;
    if(exactKeys(root,['id','kind','variable','operator','value'])&&root.kind==='condition'&&typeof root.variable==='string'&&Object.hasOwn(faqRoles,root.variable)&&['eq','neq'].includes(root.operator)&&typeof root.value==='boolean')condition={mode:'role',role:root.variable,roleOperator:root.operator,roleValue:root.value};
    else if(exactKeys(root,['id','kind','variable','operator','value'])&&root.kind==='condition'&&Object.values(faqNumericVariables).includes(root.variable)&&Object.hasOwn(faqNumericOperators,root.operator)&&Number.isSafeInteger(root.value)&&root.value>=0&&root.value<=(root.variable==='clock.minute'?1439:1000000))condition={mode:root.variable==='clock.minute'?'clock':'balance',operator:root.operator,value:root.value};
    else if(exactKeys(root,['id','kind','percent'])&&root.kind==='chance'&&Number.isSafeInteger(root.percent)&&root.percent>=0&&root.percent<=100)condition={mode:'chance',chance:root.percent};
    else return null;
    if(!flow.edges.every(e=>exactKeys(e,['from','to','when'])&&e.from===root.id&&e.to!==root.id&&['true','false'].includes(e.when)))return null;
    const trueEdge=flow.edges.find(e=>e.when==='true'),falseEdge=flow.edges.find(e=>e.when==='false');if(!trueEdge||!falseEdge||trueEdge.to===falseEdge.to)return null;
    const yes=faqLeaf(flow.nodes.find(n=>n.id===trueEdge.to)),no=faqLeaf(flow.nodes.find(n=>n.id===falseEdge.to));
    return yes&&no&&(yes.kind==='reply'||no.kind==='reply')?{...condition,keyword,yes,no}:null;
  }
  function syncFaqForm(){
    const active=loaded&&!busy&&faqEditable,mode=$('tenant-faq-kind').value,graph=['role','chance','clock','balance'].includes(mode),numeric=mode==='clock'||mode==='balance';
    $('tenant-faq-kind').disabled=!active||faqEdit!==null;
    for(const id of ['tenant-faq-keyword','tenant-faq-enabled','tenant-faq-apply','tenant-faq-cancel','tenant-faq-open'])$(id).disabled=!active;
    $('tenant-faq-literal').hidden=mode!=='literal';$('tenant-faq-message').disabled=!active||mode!=='literal';$('tenant-faq-message').required=mode==='literal';$('tenant-faq-insert-literal').disabled=!active||mode!=='literal';
    $('tenant-faq-role-wrap').hidden=mode!=='role';$('tenant-faq-role').disabled=!active||mode!=='role';$('tenant-faq-role-value').disabled=!active||mode!=='role';$('tenant-faq-role-operator').disabled=!active||mode!=='role';
    $('tenant-faq-chance-wrap').hidden=mode!=='chance';$('tenant-faq-chance').disabled=!active||mode!=='chance';$('tenant-faq-chance').required=mode==='chance';$('tenant-faq-branches').hidden=!graph;
    $('tenant-faq-numeric-wrap').hidden=!numeric;$('tenant-faq-numeric-op').disabled=!active||!numeric;
    for(const kind of ['clock','balance']){$('tenant-faq-'+kind+'-wrap').hidden=mode!==kind;$('tenant-faq-'+kind).disabled=!active||mode!==kind;$('tenant-faq-'+kind).required=mode===kind;}
    let canBalance=false;try{canBalance=loyaltyPolicy(readDraft().loyalty)?.enabled===true;}catch{}
    $('tenant-faq-balance-note').textContent=!active?'':canBalance?'A piszkozat pontszerzése engedélyezett. Az éles szolgáltatás és az aktiválás külön ellenőrzés szükséges.':'A piszkozat pontszerzése nincs engedélyezve: a pontfeltétel csak letiltva állítható be, vagy előbb engedélyezd a Hűségpontok alatt.';

    for(const branch of ['yes','no']){
      const kind=$('tenant-faq-'+branch+'-kind'),message=$('tenant-faq-'+branch+'-message'),reply=graph&&kind.value==='reply';
      kind.disabled=!active||!graph;message.disabled=!active||!reply;message.required=reply;$('tenant-faq-'+branch+'-wrap').hidden=!reply;$('tenant-faq-insert-'+branch).disabled=!active||!reply;
    }
  }
  function faqFormCondition(mode){
    if(mode==='role'){
      const role=$('tenant-faq-role').value,value=$('tenant-faq-role-value').value,operator=$('tenant-faq-role-operator').value;
      if(!Object.hasOwn(faqRoles,role)||!['true','false'].includes(value)||!['eq','neq'].includes(operator))throw Error('Érvényes szerepkörfeltétel szükséges.');return {kind:'condition',variable:role,operator,value:value==='true'};
    }
    if(mode==='chance'){
      const raw=$('tenant-faq-chance').value,percent=Number(raw);if(!raw||!Number.isSafeInteger(percent)||percent<0||percent>100)throw Error('Az esély egész szám legyen 0 és 100 között.');return {kind:'chance',percent};
    }
    if(mode==='clock'||mode==='balance'){
      const operator=$('tenant-faq-numeric-op').value,raw=$('tenant-faq-'+mode).value;let value;
      if(mode==='clock'){if(!/^([01]\d|2[0-3]):[0-5]\d$/u.test(raw))throw Error('Érvényes UTC-idő szükséges, óra:perc alakban.');const [h,m]=raw.split(':').map(Number);value=h*60+m;}
      else {if(!/^\d+$/u.test(raw))throw Error('A pontküszöb 0–1 000 000 egész pont.');value=Number(raw);}
      if(!Object.hasOwn(faqNumericOperators,operator)||!Number.isSafeInteger(value)||value<0||value>faqMax(mode))throw Error('Érvényes összehasonlítás és küszöbérték szükséges.');
      return {kind:'condition',variable:faqNumericVariables[mode],operator,value};
    }
    throw Error('Ismeretlen feltétel.');
  }
  function faqFormLeaf(branch,id){
    const kind=$('tenant-faq-'+branch+'-kind').value;if(kind==='stop')return {id,kind:'stop'};
    const text=faqReplyText($('tenant-faq-'+branch+'-message').value);if(kind!=='reply'||!text)throw Error('A válaszágban 1–500 karakteres szöveg szükséges. Csak a nézőnév-változó engedett, tiltott vezérlőkarakter és slash-parancs nélkül.');
    return {id,kind:'action',action:{kind:'chat.reply',text}};
  }
  function buildFaqForm(mode,existing=null){
    if(existing&&existing.mode!==mode)throw Error('Szerkesztéskor a folyamat típusa nem módosítható.');
    if(mode==='literal'){
      const text=faqReplyText($('tenant-faq-message').value);if(!text)throw Error('1–500 karakteres szöveges válasz szükséges. Csak a nézőnév-változó engedett, tiltott karakterek nélkül.');
      return {literal:{kind:'action',action:{kind:'chat.reply',text}}};
    }
    const condition=faqFormCondition(mode),yes=faqFormLeaf('yes',existing?.yes.id??crypto.randomUUID()),no=faqFormLeaf('no',existing?.no.id??crypto.randomUUID());
    if(yes.kind==='stop'&&no.kind==='stop')throw Error('Legalább az egyik ágnak szöveges választ kell adnia.');
    return {condition,yes,no};
  }
  function uniqueFlows(d){return Array.isArray(d.flows)&&d.flows.length<=40&&d.flows.every(f=>f&&typeof f==='object'&&typeof f.id==='string')&&new Set(d.flows.map(f=>f.id)).size===d.flows.length;}
  function clearFaqEdit(){closeAuthoringDialog('faq');faqEdit=null;$('tenant-faq-form').reset();$('tenant-faq-form-title').textContent='Új egyszerű GYIK-folyamat';$('tenant-faq-apply').textContent='Hozzáadás a piszkozathoz';$('tenant-faq-cancel').hidden=true;$('tenant-faq-variable-note').textContent='';syncFaqForm();}
  function findFaq(d,id){if(!uniqueFlows(d))throw Error('A folyamatlista nem ellenőrizhető.');const index=d.flows.findIndex(f=>f.id===id);if(index<0||!simpleFaq(d.flows[index]))throw Error('A GYIK megváltozott, vagy haladó folyamat.');return index;}
  function keywordCollision(d,id,keyword){return d.flows.some(f=>f.id!==id&&f.enabled===true&&f.trigger?.kind==='chat.keyword'&&keywordValue(f.trigger.reference)===keyword);}
  function editFaq(id){
    const d=readDraft(),flow=d.flows[findFaq(d,id)],entry=simpleFaq(flow);faqEdit={id,snapshot:format(flow)};
    $('tenant-faq-form-title').textContent='Egyszerű GYIK-folyamat szerkesztése';$('tenant-faq-keyword').value=entry.keyword;$('tenant-faq-kind').value=entry.mode;$('tenant-faq-enabled').value=String(flow.enabled);
    if(entry.mode==='literal')$('tenant-faq-message').value=entry.message;
    else{
      if(entry.mode==='role'){$('tenant-faq-role').value=entry.role;$('tenant-faq-role-value').value=String(entry.roleValue);$('tenant-faq-role-operator').value=entry.roleOperator;}else if(entry.mode==='chance')$('tenant-faq-chance').value=String(entry.chance);else{$('tenant-faq-numeric-op').value=entry.operator;$('tenant-faq-'+entry.mode).value=entry.mode==='clock'?faqTime(entry.value):String(entry.value);}
      for(const branch of ['yes','no']){$('tenant-faq-'+branch+'-kind').value=entry[branch].kind;$('tenant-faq-'+branch+'-message').value=entry[branch].message;}
    }
    $('tenant-faq-apply').textContent='Módosítás a piszkozatban';$('tenant-faq-cancel').hidden=false;syncFaqForm();openAuthoringDialog('faq','tenant-faq-keyword');
  }
  function toggleFaq(id){
    const d=readDraft(),flow=d.flows[findFaq(d,id)],entry=simpleFaq(flow);
    if(!flow.enabled&&entry.mode==='balance'&&loyaltyPolicy(d.loyalty)?.enabled!==true)throw Error('A pontfeltételhez engedélyezett pontszerzési piszkozat szükséges.');
    if(!flow.enabled&&keywordCollision(d,id,entry.keyword))throw Error('Már van engedélyezett folyamat ezzel a kulcsszóval. A meglévő elsőbbség változatlan.');
    flow.enabled=!flow.enabled;if(faqEdit?.id===id)clearFaqEdit();updateDraft(d);
  }
  function removeFaq(id){
    const d=readDraft(),index=findFaq(d,id);if(!window.confirm('Eltávolítod ezt az egyszerű GYIK-választ a helyi piszkozatból? A mentett és éles kiadás változatlan.'))return;
    d.flows.splice(index,1);if(faqEdit?.id===id)clearFaqEdit();updateDraft(d);
  }
  // Filters are local projections only: never sort, mutate, or fetch a draft.
  const searchText=value=>typeof value==='string'?value.normalize('NFC').toLowerCase():'';
  function matches(kind,entry,fields){
    const query=searchText($('tenant-'+kind+'-search').value.trim()),filter=$('tenant-'+kind+'-filter').value;
    return (filter==='all'||filter==='enabled'&&entry.enabled===true||filter==='disabled'&&entry.enabled===false)&&(!query||fields.some(value=>searchText(value).includes(query)));
  }
  function showCount(kind,shown,total,empty){
    $('tenant-'+kind+'-count').textContent=shown+' / '+total+' tétel';
    if(!shown)$('tenant-'+kind+'-list').textContent=total?'Nincs találat a jelenlegi szűrésre.':empty;
  }
  function clearSearch(){
    for(const kind of ['command','faq','timer','mod']){$('tenant-'+kind+'-search').value='';$('tenant-'+kind+'-filter').value='all';$('tenant-'+kind+'-count').textContent='';}
  }
  function renderFaq(d){
    const list=$('tenant-faq-list');list.replaceChildren();faqEditable=uniqueFlows(d);
    if(!faqEditable){$('tenant-faq-count').textContent='';list.textContent='A folyamatlista nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';clearFaqEdit();return;}
    if(faqEdit&&!d.flows.some(f=>f.id===faqEdit.id&&format(f)===faqEdit.snapshot))clearFaqEdit();
    let shown=0;
    for(const [index,f] of d.flows.entries()){
      const entry=simpleFaq(f);
      if(!matches('faq',f,[f.id,f.trigger?.reference,entry?.keyword,entry?.message,entry?.yes?.message,entry?.no?.message,faqRoles[entry?.role],entry?.mode,entry?.mode==='clock'?'UTC-idő':entry?.mode==='balance'?'pontfeltétel':'']))continue;
      shown++;const card=element('article');card.className='bot-card';
      if(!entry){card.append(element('strong',(index+1)+'. Haladó folyamat · '+f.id),element('p','Csak a teljes JSON-konfigurációban szerkeszthető. A sorrend és beállítások változatlanok.'));}
      else{
        const actions=element('div');actions.className='bot-actions';actions.append(button('Szerkesztés',()=>editFaq(f.id)),button(f.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>toggleFaq(f.id)),button('Eltávolítás',()=>removeFaq(f.id)));
        card.append(element('strong',(index+1)+'. '+entry.keyword));
        if(entry.mode==='literal')card.append(element('p',entry.message));
        else{
          card.append(element('p',entry.mode==='role'?'Szerepkör: '+faqRoles[entry.role]+' · '+((entry.roleValue!== (entry.roleOperator==='neq'))?'rendelkezik vele':'nem rendelkezik vele'):entry.mode==='chance'?'Igaz ág esélye: '+entry.chance+'%':entry.mode==='clock'?'UTC-idő '+faqNumericOperators[entry.operator]+' '+faqTime(entry.value):'Saját SANCI-pont '+faqNumericOperators[entry.operator]+' '+entry.value));
          for(const [branch,label] of [['yes','Igaz ág'],['no','Hamis ág']])card.append(element('p',label+': '+(entry[branch].kind==='reply'?entry[branch].message:'Leállítás, nincs válasz')));
        }
        card.append(element('p',f.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban'),actions);
      }
      list.append(card);
    }
    showCount('faq',shown,d.flows.length,'Még nincs GYIK vagy más folyamat.');
  }
  const faqBatchHost=$('tenant-faq-batch-host');
  if(faqBatchHost&&window.ChatbotFaqBatch){const batchContext=()=>loaded&&!busy&&!workspaceSuspended&&faqEditable?{revision,snapshot:editor.value}:null;faqBatchUi=window.ChatbotFaqBatch.mount(document,{prefix:'tenant-faq',state:{rows:[{keyword:'',reply:''}],open:false},context:batchContext,readDraft,applyDraft:(next,expected,candidates)=>{const c=batchContext();if(!c||c.revision!==expected.revision||c.snapshot!==expected.snapshot)return false;updateDraft(next);return JSON.stringify(readDraft())===JSON.stringify(next);},notify:notice});faqBatchHost.append(faqBatchUi.element);faqBatchUi.sync();}
  for(const event of ['input','change','chatbot-draft-changed'])editor.addEventListener(event,()=>faqBatchUi?.invalidate('A helyi piszkozat megváltozott. Készíts új előnézetet.'));
  document.addEventListener('chatbot-workspace-invalidated',()=>faqBatchUi?.revoke());window.addEventListener?.('pagehide',()=>faqBatchUi?.revoke());document.addEventListener?.('visibilitychange',()=>{if(document.hidden)faqBatchUi?.invalidate('A nézet inaktív. Készíts új előnézetet.');});window.addEventListener?.('hashchange',()=>faqBatchUi?.invalidate('A nézet megváltozott. Készíts új előnézetet.'));
  function loyaltyPolicy(raw){
    if(raw===undefined)return {enabled:false,award:1,dailyCap:50,minIntervalSeconds:60};
    if(!exactKeys(raw,['enabled','award','dailyCap','minIntervalSeconds'])||typeof raw.enabled!=='boolean'||!integer(raw.award,1)||raw.award>100||!integer(raw.dailyCap,1)||raw.dailyCap>1000||raw.award>raw.dailyCap||!integer(raw.minIntervalSeconds,30)||raw.minIntervalSeconds>86400)return null;
    return raw;
  }
  function renderLoyalty(d){
    const p=loyaltyPolicy(d.loyalty);loyaltyEditable=p!==null;
    if(!p){$('tenant-loyalty-summary').textContent='A pontszerzési beállítás nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';return;}
    $('tenant-loyalty-enabled').value=String(p.enabled);$('tenant-loyalty-award').value=String(p.award);$('tenant-loyalty-cap').value=String(p.dailyCap);$('tenant-loyalty-interval').value=String(p.minIntervalSeconds);
    $('tenant-loyalty-summary').textContent='Pontszerzés a helyi piszkozatban: '+(p.enabled?'engedélyezve':'letiltva')+'. Ez nem igazolja az éles működést.';
  }
  const viewerRewardTriggers=['pont','jutalmak','bevalt','bevált'];
  const viewerRewardIds=['builtin-viewer-reward-pont','builtin-viewer-reward-catalog','builtin-viewer-reward-redeem'];
  function viewerRewardPolicy(raw){return raw===undefined?{enabled:false}:exactKeys(raw,['enabled'])&&typeof raw.enabled==='boolean'?raw:null;}
  function viewerRewardCollision(d){
    return d.commands.some(c=>viewerRewardIds.includes(c?.id)||d.prefix==='!'&&commandTokens(c,d.prefix)?.some(n=>viewerRewardTriggers.includes(commandRoot(n))));
  }
  function viewerRewardBlock(d){
    if(!d||!viewerRewardPolicy(d.viewerRewards)||!uniqueCommands(d))return 'A teljes piszkozat nem ellenőrizhető.';
    if(state?.managedViewerRewards?.ready!==true)return 'A közös bot nézői jutalmi funkciójának szerveroldali sémája vagy futtatási kapuja még nincs igazoltan kész.';
    if(loyaltyPolicy(d.loyalty)?.enabled!==true)return 'Először engedélyezd és alkalmazd a pontszerzést a piszkozatban.';
    if(viewerRewardCollision(d))return 'Rögzített jutalomparancs, alias vagy belső parancsazonosító ütközik. Módosítsd az ütköző parancsot.';
    return '';
  }
  function syncViewerRewards(){
    const projection=loaded?state?.managedViewerRewards:null;
    let d=null;try{if(loaded)d=readDraft();}catch{}
    const local=d?viewerRewardPolicy(d.viewerRewards):null,saved=loaded?viewerRewardPolicy(state?.draft?.viewerRewards):null;
    const label=p=>p?.enabled===true?'engedélyezve':p?.enabled===false?'letiltva':'nem ellenőrizhető';
    $('tenant-viewer-reward-ready').textContent=!loaded?'A munkaterület nincs igazolva.':projection?.ready===true?'A szerver jutalmi sémája és futtatási kapuja kész. Ez nem igazolja az élő botot.':'A szerver jutalmi funkciója még nem elérhető.';
    $('tenant-viewer-reward-draft').textContent='Helyi piszkozat: '+label(local)+'.';
    $('tenant-viewer-reward-saved').textContent=!loaded?'Mentett állapot: nem ellenőrizhető.':revision>0?'Mentett '+revision+'. piszkozat: '+label(saved)+'.':'Még nincs mentett piszkozat.';
    const a=projection?.storedActivation;
    const valid=a&&integer(a.activationVersion,1)&&integer(a.draftRevision,1)&&typeof a.paused==='boolean'&&typeof a.enabled==='boolean';
    $('tenant-viewer-reward-active').textContent=projection?.releaseKnown===true?(a===null?'Nincs tárolt közös bot-kiadás.':valid?'Tárolt közös bot-kiadás: '+a.activationVersion+'. kiadás, '+a.draftRevision+'. piszkozat · '+label(a)+(a.paused?' · szüneteltetve.':'.'):'A tárolt kiadás nem ellenőrizhető.'):'A tárolt kiadás nem ellenőrizhető. Frissítsd a munkaterület állapotát.';
    const block=loaded?viewerRewardBlock(d):'';
    $('tenant-viewer-reward-block').textContent=block;
    const toggle=$('tenant-viewer-reward-toggle');
    toggle.textContent=local?.enabled===true?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban';
    toggle.disabled=!loaded||busy||!local||(local.enabled!==true&&!!block);
  }
  $('tenant-viewer-reward-toggle').addEventListener('click',()=>{
    if(!loaded||busy)return;
    try{
      const d=readDraft(),policy=viewerRewardPolicy(d.viewerRewards);
      if(!policy)throw Error('A jutalmi piszkozat nem ellenőrizhető.');
      if(!policy.enabled){const reason=viewerRewardBlock(d);if(reason)throw Error(reason);}
      if(!window.confirm(policy.enabled?'Letiltod a nézői jutalomparancsokat a helyi piszkozatban? A tárolt kiadás változatlan.':'Engedélyezed a nézői jutalomparancsokat a helyi piszkozatban? Későbbi aktiválás után valódi virtuális pontbeváltási igények keletkezhetnek. Ez most nem mentés és nem aktiválás.'))return;
      d.viewerRewards={enabled:!policy.enabled};updateDraft(d);notice('A nézői jutalomkapcsoló módosítva a helyi piszkozatban. A tárolt kiadás változatlan.');
    }catch(e){notice(e.message,true);}
  });
  function clearViewerRelease(){
    viewerReleaseEpoch++;
    if(state?.managedViewerRewards)state={...state,managedViewerRewards:{...state.managedViewerRewards,releaseKnown:false,storedActivation:null}};
    if(state?.managedCostCommands)state={...state,managedCostCommands:{...state.managedCostCommands,releaseKnown:false,storedActivation:null}};
    syncViewerRewards();syncCostCommands();
  }
  // Conservative, bounded single-rule surface. The server moderation
  // normalizer still validates the entire draft, including advanced rules.
  const modSpecs={
    caps:{label:'Nagybetűk',fields:[['minLetters','Betűk száma legalább',3,500,15],['minPercent','Nagybetűk aránya (%) legalább',50,100,90]]},
    repetition:{label:'Ismétlődő karakterek',fields:[['minRun','Egymás utáni azonos karakterek legalább',3,500,10]]},
    symbol:{label:'Szimbólumok',fields:[['minCharacters','Karakterek száma legalább',3,500,20],['minPercent','Szimbólumok aránya (%) legalább',50,100,85]]},
    long:{label:'Hosszú üzenet',fields:[['maxCharacters','Megengedett maximális karakterszám',1,500,350]]},
    emote:{label:'Igazolt emote-ok',fields:[['minEmotes','Igazolt emote-ok száma legalább',2,500,15]]},
    flood:{label:'Üzenetáradat',fields:[['windowSeconds','Minta időablaka másodpercben',2,300,10],['minMessages','Üzenetek száma legalább',2,101,6]]},
    duplicate:{label:'Azonos üzenetek',fields:[['windowSeconds','Minta időablaka másodpercben',2,300,30],['minMessages','Azonos üzenetek száma legalább',2,101,4]]},
    link:{label:'Nem engedélyezett linkek',fields:[['minLinks','Nem engedélyezett linkek száma legalább',1,20,1]]},
    phrase:{label:'Kifejezés vagy teljes szó',fields:[]}
  };
  const moderationRuleId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
  const moderationUserId=value=>typeof value==='string'&&/^[1-9]\d{0,31}$/.test(value);
  const uniqueBounded=(value,max,predicate)=>Array.isArray(value)&&value.length<=max&&value.every(predicate)&&new Set(value).size===value.length;
  const lineValues=raw=>raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const within=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
  function moderationDomain(raw){
    if(typeof raw!=='string'||raw.length>253||! /^[\p{L}\p{M}\p{N}.-]+$/u.test(raw))return null;
    try{const u=new URL('https://'+raw),host=u.hostname.toLowerCase().replace(/\.$/u,''),parts=host.split('.');return !u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&host.length<=253&&parts.length>=2&&/^[a-z][a-z0-9-]{1,62}$/.test(parts.at(-1))&&parts.every(p=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))?host:null;}catch{return null;}
  }
  const modRoleLabels={broadcaster:'Csatornatulajdonos',moderator:'Moderátor',vip:'VIP',subscriber:'Feliratkozó',regular:'Törzstag (explicit lista)'};
  const optionalModRoles=['vip','subscriber','regular'];
  function moderationTerm(raw,ignoreDiacritics){
    if(typeof raw!=='string'||raw.length>200||[...raw].length>100||/[\u0000-\u001f\u007f-\u009f\p{Cs}]/u.test(raw))return null;
    let text=raw.normalize('NFKC').replace(/\p{Cf}/gu,'').replace(/\s+/gu,' ').trim().toLowerCase();
    if(ignoreDiacritics)text=text.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC');
    const words=text.match(/[\p{L}\p{M}\p{N}]+/gu)??[],term=words.join(' ');
    return words.length>0&&words.length<=12&&term.length<=200&&[...term].length<=100?term:null;
  }
  function phraseList(raw,ignoreDiacritics){return lineValues(raw).map(v=>moderationTerm(v,ignoreDiacritics));}
  function moderationPolicy(d){
    const m=d.moderation;
    if(!exactKeys(m,['mode','allowUserIds','rules'],['mode','allowUserIds','rules','regularUserIds'])||!['dry-run','enforce'].includes(m.mode)||!uniqueBounded(m.allowUserIds,200,moderationUserId)||m.regularUserIds!==undefined&&!uniqueBounded(m.regularUserIds,200,moderationUserId)||!Array.isArray(m.rules)||m.rules.length>32||!m.rules.every(r=>r&&moderationRuleId(r.id)&&typeof r.kind==='string'&&typeof r.enabled==='boolean')||new Set(m.rules.map(r=>r.id)).size!==m.rules.length)return null;
    return m;
  }
  function simpleModerationRule(r){
    if(!r||!Object.hasOwn(modSpecs,r.kind))return null;
    const spec=modSpecs[r.kind],keys=['id','kind','enabled','exemptRoles','action','steps',...spec.fields.map(f=>f[0]),...(r.kind==='link'?['allowDomains','allowSubdomains']:r.kind==='phrase'?['terms','exceptions','ignoreDiacritics']:[])];
    if(!exactKeys(r,keys)||!moderationRuleId(r.id)||typeof r.enabled!=='boolean'||!uniqueBounded(r.exemptRoles,5,x=>['broadcaster','moderator','vip','subscriber','regular'].includes(x))||!exactKeys(r.action,['kind'])||r.action.kind!=='warn'||!Array.isArray(r.steps)||r.steps.length!==0||!spec.fields.every(([key,,min,max])=>within(r[key],min,max)))return null;
    if(r.kind==='link'&&(!uniqueBounded(r.allowDomains,64,x=>moderationDomain(x)===x)||typeof r.allowSubdomains!=='boolean'))return null;
    if(r.kind==='phrase'&&(typeof r.ignoreDiacritics!=='boolean'||!uniqueBounded(r.terms,64,x=>moderationTerm(x,r.ignoreDiacritics)===x)||!r.terms.length||!uniqueBounded(r.exceptions,64,x=>moderationTerm(x,r.ignoreDiacritics)===x)))return null;
    return spec;
  }
  function modCurrent(){const d=readDraft(),m=moderationPolicy(d);if(!m||m.mode!=='dry-run')throw Error('Csak érvényes próbaüzemű piszkozat szerkeszthető.');return {d,m};}
  function modRule(m,id){const index=m.rules.findIndex(r=>r.id===id);if(index<0||!simpleModerationRule(m.rules[index]))throw Error('A szabály megváltozott, vagy haladó beállításokat tartalmaz.');return {rule:m.rules[index],index};}
  function configureModForm(rule=null){
    const kind=$('tenant-mod-kind').value,spec=Object.hasOwn(modSpecs,kind)?modSpecs[kind]:null;
    for(const [index,inputId,labelId] of [[0,'tenant-mod-threshold','tenant-mod-threshold-label'],[1,'tenant-mod-secondary','tenant-mod-secondary-label']]){
      const field=spec?.fields[index],input=$(inputId);$(labelId).textContent=field?field[1]:'Nem használt küszöb';input.min=field?String(field[2]):'';input.max=field?String(field[3]):'';input.value=field?String(rule?.[field[0]]??field[4]):'';
    }
    $('tenant-mod-threshold-wrap').hidden=!spec?.fields[0];$('tenant-mod-secondary-wrap').hidden=!spec?.fields[1];$('tenant-mod-links').hidden=kind!=='link';$('tenant-mod-domains').value=rule?.kind==='link'?rule.allowDomains.join('\n'):'';$('tenant-mod-subdomains').value=String(rule?.kind==='link'&&rule.allowSubdomains===true);
    $('tenant-mod-phrase').hidden=kind!=='phrase';$('tenant-mod-terms').value=rule?.kind==='phrase'?rule.terms.join('\n'):'';$('tenant-mod-exceptions').value=rule?.kind==='phrase'?rule.exceptions.join('\n'):'';$('tenant-mod-diacritics').value=String(rule?.kind==='phrase'&&rule.ignoreDiacritics===true);
    for(const role of optionalModRoles)$('tenant-mod-exempt-'+role).checked=!!rule?.exemptRoles.includes(role);
    syncModeration();
  }
  function syncModeration(){
    const active=loaded&&!busy&&modEditable,kind=$('tenant-mod-kind').value,link=kind==='link',phrase=kind==='phrase',hasFirst=Object.hasOwn(modSpecs,kind)&&modSpecs[kind].fields.length>0,hasSecond=Object.hasOwn(modSpecs,kind)&&modSpecs[kind].fields.length>1;
    for(const id of ['tenant-mod-enabled','tenant-mod-apply','tenant-mod-cancel','tenant-mod-open','tenant-mod-allow-users','tenant-mod-allow-apply','tenant-mod-regular-users','tenant-mod-regular-apply',...optionalModRoles.map(r=>'tenant-mod-exempt-'+r)])$(id).disabled=!active;
    $('tenant-mod-threshold').disabled=!active||!hasFirst;$('tenant-mod-threshold').required=hasFirst;
    for(const id of ['tenant-mod-terms','tenant-mod-exceptions','tenant-mod-diacritics'])$(id).disabled=!active||!phrase;
    $('tenant-mod-sample-refresh').disabled=!loaded||busy;
    $('tenant-mod-kind').disabled=!active||modEdit!==null;$('tenant-mod-secondary').disabled=!active||!hasSecond;$('tenant-mod-secondary').required=hasSecond;$('tenant-mod-domains').disabled=!active||!link;$('tenant-mod-subdomains').disabled=!active||!link;
    $('tenant-mod-dry-run').hidden=!modSwitchAllowed;$('tenant-mod-dry-run').disabled=!loaded||busy||!modSwitchAllowed;
  }
  function clearModEdit(){closeAuthoringDialog('mod');modEdit=null;$('tenant-mod-form').reset();$('tenant-mod-form-title').textContent='Új egyszerű megfigyelési szabály';$('tenant-mod-apply').textContent='Hozzáadás a piszkozathoz';$('tenant-mod-cancel').hidden=true;configureModForm();}
  function editModRule(id){
    const {m}=modCurrent(),{rule}=modRule(m,id);modEdit={id,snapshot:format(rule)};$('tenant-mod-kind').value=rule.kind;$('tenant-mod-enabled').value=String(rule.enabled);
    $('tenant-mod-form-title').textContent='Egyszerű szabály szerkesztése';$('tenant-mod-apply').textContent='Módosítás a piszkozatban';$('tenant-mod-cancel').hidden=false;configureModForm(rule);openAuthoringDialog('mod',rule.kind==='phrase'?'tenant-mod-terms':rule.kind==='link'?'tenant-mod-domains':'tenant-mod-threshold');
  }
  function toggleModRule(id){const {d,m}=modCurrent(),{rule}=modRule(m,id);rule.enabled=!rule.enabled;if(modEdit?.id===id)clearModEdit();updateDraft(d);}
  function removeModRule(id){const {d,m}=modCurrent(),{index}=modRule(m,id);if(!window.confirm('Eltávolítod a megfigyelési szabályt a helyi piszkozatból? Az éles kiadás változatlan.'))return;m.rules.splice(index,1);if(modEdit?.id===id)clearModEdit();updateDraft(d);}
  function duplicateModRule(id){const {d,m}=modCurrent(),{rule}=modRule(m,id);if(m.rules.length>=32)throw Error('A 32 szabályos korlát elérve.');const copyId=crypto.randomUUID();if(m.rules.some(r=>r.id===copyId))throw Error('Az új azonosító ütközik. Próbáld újra.');m.rules.push({...rule,id:copyId,enabled:false});updateDraft(d);notice('Letiltott szabálymásolat a helyi piszkozatban. Az éles kiadás változatlan.');}
  function renderModeration(d){
    const list=$('tenant-mod-list'),summary=$('tenant-mod-summary'),m=moderationPolicy(d);list.replaceChildren();modEditable=m?.mode==='dry-run';modSwitchAllowed=m?.mode==='enforce';
    if(!m){$('tenant-mod-count').textContent='';summary.textContent='A moderációs konfiguráció nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';$('tenant-mod-allow-users').value='';$('tenant-mod-regular-users').value='';clearModEdit();return;}
    if(modEdit&&(!modEditable||!m.rules.some(r=>r.id===modEdit.id&&format(r)===modEdit.snapshot)))clearModEdit();
    summary.textContent=modEditable?'Próbaüzem a helyi piszkozatban · '+m.rules.filter(r=>r.enabled).length+' engedélyezett megfigyelési szabály. Nem bizonyít éles működést.':'A piszkozat haladó, éles moderációs módot tartalmaz. A közös bot ezt nem támogatja; szerkesztés előtt válts kifejezetten próbaüzemre.';
    $('tenant-mod-allow-users').value=m.allowUserIds.join('\n');$('tenant-mod-regular-users').value=(m.regularUserIds??[]).join('\n');
    renderModerationCards(m);
  }
  function renderModerationCards(m){
    const list=$('tenant-mod-list');list.replaceChildren();let shown=0;
    for(const [i,r] of m.rules.entries()){
      const spec=simpleModerationRule(r);
      if(!matches('mod',r,[r.id,modSpecs[r.kind]?.label,...(spec&&r.kind==='phrase'?[...r.terms,...r.exceptions]:[]),...(spec&&r.kind==='link'?r.allowDomains:[])]))continue;
      shown++;const card=element('article');card.className='bot-card';card.append(element('strong',(i+1)+'. '+(Object.hasOwn(modSpecs,r.kind)?modSpecs[r.kind].label:r.kind==='phrase'?'Kifejezés':'Haladó szabály')),element('p',r.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban'));
      if(!spec)card.append(element('p','Haladó szabály · a teljes JSON-konfigurációban szerkeszthető, itt változatlan marad.'));
      else{
        for(const [key,label] of spec.fields)card.append(element('p',label+': '+r[key]));
        if(r.kind==='link')card.append(element('p','Megengedett hostnevek: '+(r.allowDomains.join(', ')||'nincs')+' · Aldomainek: '+(r.allowSubdomains?'igen':'nem')));
        if(r.kind==='phrase')card.append(element('p','Megfigyelt kifejezések: '+r.terms.join(', ')),element('p','Kivételek: '+(r.exceptions.join(', ')||'nincs')+' · '+(r.ignoreDiacritics?'ékezetfüggetlen':'ékezetérzékeny')));
        card.append(element('p','Csak helyi figyelmeztetési javaslat · további szerepkör-kivételek: '+(r.exemptRoles.map(x=>modRoleLabels[x]).join(', ')||'nincs')));
        if(modEditable){const actions=element('div');actions.className='bot-actions';actions.append(button('Szerkesztés',()=>editModRule(r.id)),button('Másolás letiltva',()=>duplicateModRule(r.id)),button(r.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>toggleModRule(r.id)),button('Eltávolítás',()=>removeModRule(r.id)));card.append(actions);}
      }
      list.append(card);
    }
    showCount('mod',shown,m.rules.length,'Még nincs megfigyelési szabály.');
  }
  // The endpoint returns only the bounded provenance-tagged stored sample.
  // Never attach selected-rule counts to a mismatching or unsaved draft.
  let modSampleEpoch=0,modSampleVersion=null,modSampleTimer=0;
  function clearModerationSample(message='Még nincs lekért minta.'){
    modSampleEpoch++;modSampleVersion=null;if(typeof clearTimeout==='function')clearTimeout(modSampleTimer);modSampleTimer=0;$('tenant-mod-sample-results').replaceChildren();$('tenant-mod-sample-status').textContent=message;
  }
  function showModerationSample(raw){
    const review=window.ChatbotManagedModerationReview;if(!review)throw Error('A tárolt próbaminta nem ellenőrizhető.');const data=review.review(raw),epoch=modSampleEpoch;
    modSampleVersion=data.activation?{activationVersion:data.activation.activationVersion,draftRevision:data.activation.draftRevision,paused:data.activation.paused}:null;
    let context=null;try{context={revision,dirty:dirty(),moderation:moderationPolicy(readDraft())};}catch{}
    review.render(document,$('tenant-mod-sample-results'),data,review.compareDraft(data.activation,context),()=>epoch===modSampleEpoch&&loaded&&!workspaceSuspended);
    $('tenant-mod-sample-status').textContent=data.code==='disabled'?'A tárolt központi próbaminta szolgáltatása nincs engedélyezve.':(data.gate==='ready'?'Helyi üzemeltetői kapu elérhető. ':'A helyi üzemeltetői kapu nem igazoltan nyitott. ')+(data.complete?'Tárolt próbaminta lekérve.':'Korlátozott próbaminta lekérve.')+(data.deletion?' Külön törlési nyugták; nem élő jogosultsági jelentés.':' Éles szankció nem támogatott.');
    if(typeof setTimeout==='function')modSampleTimer=setTimeout(()=>{if(epoch===modSampleEpoch&&loaded&&!workspaceSuspended)clearModerationSample('A tárolt próbaminta lejárt. Kérj új mintát.');},60000);
  }
  $('tenant-mod-sample-refresh').addEventListener('click',async()=>{
    if(!loaded||busy||workspaceSuspended)return;
    clearModerationSample('Tárolt próbaminta lekérése…');const epoch=modSampleEpoch;busy=true;sync();
    try{
      const response=await fetch('/api/admin/chatbot/managed-moderation-diagnostics',{credentials:'same-origin',cache:'no-store'});
      if(workspaceSuspended||!loaded)return;
      if(response.status===401||response.status===403){invalidateWorkspace();if(response.status===401)location.replace('/admin/login');return;}
      if(!response.ok)throw Error('unavailable');const data=await response.json();
      if(workspaceSuspended||!loaded||epoch!==modSampleEpoch)return;showModerationSample(data);
    }catch{if(epoch===modSampleEpoch&&loaded&&!workspaceSuspended)clearModerationSample('A tárolt próbaminta most nem ellenőrizhető. Kérj új mintát; nincs automatikus ismétlés.');}
    finally{busy=false;sync();}
  });
  document.addEventListener?.('managed-command-state-changed',()=>{clearModerationSample('A parancskiadás állapota változott. Kérj új mintát.');clearViewerRelease();});
  document.addEventListener?.('visibilitychange',()=>{if(document.hidden)clearModerationSample('A nézet inaktív. Kérj új mintát.');});
  document.addEventListener?.('managed-command-state',event=>{if(modSampleVersion&&(event.detail?.activationVersion!==modSampleVersion.activationVersion||event.detail?.paused!==modSampleVersion.paused||!modSampleVersion.paused&&event.detail?.activeRevision!==modSampleVersion.draftRevision))clearModerationSample('A tárolt parancskiadás állapota változott vagy nem igazolható. Kérj új mintát.');});
  document.addEventListener?.('managed-command-state',event=>{
    const a=state?.managedViewerRewards?.storedActivation??state?.managedCostCommands?.storedActivation;
    if(a&&(event.detail?.activationVersion!==a.activationVersion||event.detail?.activeRevision!==a.draftRevision||event.detail?.paused!==a.paused))clearViewerRelease();
  });
  const timerLiveLabels={always:'Mindig','live-only':'Csak élő adásban','offline-only':'Csak offline'};
  const validTimerId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(id);
  function uniqueTimers(d){return d.timers.length<=30&&d.timers.every(t=>t&&validTimerId(t.id)&&typeof t.enabled==='boolean')&&new Set(d.timers.map(t=>t.id)).size===d.timers.length;}
  function timerMessage(raw,live){
    if(typeof raw!=='string'||raw.length>2000||templateControl.test(raw))return null;
    const value=raw.normalize('NFC').trim(),names=templateNames(value,timerVariables);
    return value.length<=500&&names&&!(live==='offline-only'&&names.some(streamVariable))?value:null;
  }
  const validExactTimerTitle=value=>typeof value==='string'&&value.length<=280&&!!value.trim()&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value);
  // The exact interval/text projection edits only four fields; the original
  // schedule anchor, rotation identity/weight/mode and advanced guards remain.
  // Never approximate a calendar timer, mixed rotation, command or unsupported template.
  function simpleTimer(t){
    const s=t?.schedule,r=t?.rotation,item=r?.items?.[0],live=t?.livePolicy??'always';
    if(!t||!exactKeys(s,['kind','anchorAt','intervalSeconds'])||s.kind!=='interval'||!Number.isSafeInteger(s.anchorAt)||s.anchorAt<Date.UTC(2000,0,1)||s.anchorAt>=Date.UTC(2101,0,1)||!Number.isInteger(s.intervalSeconds/60)||s.intervalSeconds<60||s.intervalSeconds>604800||!Object.hasOwn(timerLiveLabels,live))return null;
    if(!exactKeys(r,['mode','items'])||!['sequential','random','weighted'].includes(r.mode)||!Array.isArray(r.items)||r.items.length!==1||!exactKeys(item,['id','kind','value'],['id','kind','value','weight'])||!validTimerId(item.id)||item.kind!=='text'||!timerMessage(item.value,live)||!Number.isInteger(item.weight??1)||(item.weight??1)<1||(item.weight??1)>100||r.mode!=='weighted'&&(item.weight??1)!==1)return null;
    if(t.titleEquals!==undefined&&!validExactTimerTitle(t.titleEquals))return null;
    return {minutes:s.intervalSeconds/60,message:item.value,live,titleEquals:t.titleEquals??''};
  }
  function clearTimerEdit(){closeAuthoringDialog('timer');timerEdit=null;$('tenant-timer-form').reset();$('tenant-timer-form-title').textContent='Új ismétlődő szöveges időzítő';$('tenant-add-timer').textContent='Időzítő a piszkozathoz';$('tenant-cancel-timer').hidden=true;$('tenant-timer-variable-note').textContent='';}
  function timerCurrent(id){
    const d=readDraft();if(!uniqueTimers(d))throw Error('Az időzítőlista nem ellenőrizhető.');
    const timer=d.timers.find(t=>t.id===id),projection=simpleTimer(timer);if(!projection)throw Error('A haladó időzítő a teljes JSON-konfigurációban szerkeszthető.');
    return {d,timer,projection};
  }
  function editTimer(id){
    const {timer,projection}=timerCurrent(id);timerEdit={id,snapshot:format(timer)};
    $('tenant-timer-form-title').textContent='Időzítő szerkesztése';$('tenant-timer-message').value=projection.message;$('tenant-timer-minutes').value=String(projection.minutes);$('tenant-timer-live').value=projection.live;$('tenant-timer-title-equals').value=projection.titleEquals;
    $('tenant-add-timer').textContent='Módosítás a piszkozatban';$('tenant-cancel-timer').hidden=false;openAuthoringDialog('timer','tenant-timer-message');
  }
  function duplicateTimer(id){
    const {d,timer}=timerCurrent(id);if(d.timers.length>=30)throw Error('Az időzítők száma elérte a megengedett korlátot.');
    const newId=crypto.randomUUID(),itemId=crypto.randomUUID();
    if(d.timers.some(t=>t.id===newId||t.rotation?.items?.some(item=>item?.id===itemId)))throw Error('Az új azonosító ütközik. Próbáld újra.');
    d.timers.push({...timer,id:newId,enabled:false,rotation:{...timer.rotation,items:timer.rotation.items.map(item=>({...item,id:itemId}))}});
    updateDraft(d);notice('Letiltott időzítőmásolat a helyi piszkozatban. A mentett és éles kiadás változatlan.');
  }
  function argumentContext(id){
    if(!loaded||busy||workspaceSuspended||!commandEditable)return null;
    try{const d=readDraft(),found=d.commands.filter(c=>c?.id===id);return found.length===1&&!isSubcommand(found[0].trigger)&&simpleCommand(found[0],d.prefix)?{snapshot:revision+'\n'+editor.value,command:found[0],prefix:d.prefix}:null;}catch{return null;}
  }
  function applyArgumentPolicy(id,initial,policy){
    if(argumentContext(id)?.snapshot!==initial.snapshot)return false;
    try{
      const d=readDraft(),c=d.commands.find(c=>c.id===id);
      if(policy!==undefined&&d.timers.some(t=>t.enabled&&t.rotation?.items?.some(item=>item.kind==='command'&&item.value===id))){notice('Ez a parancs egy engedélyezett időzítő hivatkozása. Előbb szüntesd meg a hivatkozást vagy tiltsd le az időzítőt; annak nincs nézői paramétere.',true);return false;}
      if(policy===undefined)delete c.argumentPolicy;else c.argumentPolicy=policy;
      updateDraft(d);return true;
    }catch{return false;}
  }
  function renderCommands(d){
    const list=$('tenant-command-list');list.replaceChildren();let shown=0;commandEditable=uniqueCommands(d);
    if(!commandEditable){commandFacets({commands:[]});$('tenant-command-count').textContent='';list.textContent='A parancslista vagy az aliasok nem ellenőrizhetők. Javítsd a teljes JSON-konfigurációt.';clearEdit();return;}
    if(editing&&(editing.prefix!==d.prefix||!d.commands.some(c=>c.id===editing.id&&format(c)===editing.snapshot)))clearEdit();
    commandFacets(d);
    const categoryFilter=$('tenant-command-category-filter').value,tagFilter=$('tenant-command-tag-filter').value,sort=$('tenant-command-sort').value,commands=d.commands.slice();
    if(sort==='trigger'||sort==='category')commands.sort((a,b)=>(sort==='category'?(commandMetadata(a)?.category??'').localeCompare(commandMetadata(b)?.category??'','hu'):0)||a.trigger.localeCompare(b.trigger,'hu'));
    for(const c of commands){
      const meta=commandMetadata(c);
      if(categoryFilter!=='all'&&(!meta||metadataKey(meta.category)!==categoryFilter)||tagFilter!=='all'&&(!meta||!meta.tags.some(t=>metadataKey(t)===tagFilter)))continue;
      if(!matches('command',c,[c.id,c.trigger,d.prefix+c.trigger,c.template,c.category,...(c.aliases??[]),...(Array.isArray(c.tags)?c.tags:[])]))continue;
      shown++;const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';const p=simpleCommand(c,d.prefix);
      if(p)actions.append(button('Szerkesztés',()=>editCommand(c.id)),button('Másolás letiltva',()=>duplicateCommand(c.id)));
      actions.append(button(c.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('commands',c.id,(rows,i)=>{const cmd=rows[i];if(!cmd.enabled&&cmd.pointsCost>0){const reason=costCommandBlock(readDraft(),cmd);if(reason)throw Error(reason);if(!window.confirm('Engedélyezed a '+cmd.pointsCost+' pontos parancsot a helyi piszkozatban?'))return;}cmd.enabled=!cmd.enabled;})),button('Eltávolítás',()=>remove('commands',c.id)));
      card.append(element('strong',d.prefix+c.trigger+(c.enabled?'':' · letiltva')),element('p',Array.isArray(c.quoteBinding?.quotes)?"Idézetgyűjteményből · "+c.quoteBinding.quotes.length+" verzió":Array.isArray(c.replyPool)?c.replyPool.length+' rögzített véletlen válasz':typeof c.template==='string'?c.template:'Haladó művelet'));
      if(meta&&(meta.category||meta.tags.length))card.append(element('p',(meta.category?'Csoport: '+meta.category:'Csoport nélkül')+(meta.tags.length?' · Címkék: '+meta.tags.join(', '):'')));
      if(p){
        if(p.pointsCost>0)card.append(element('p',p.pointsCost+' virtuális pontköltség · '+(costCommandBlock(d,c)||'külön aktiválást igényel')));
        if(p.aliases.length)card.append(element('p','Aliasok: '+p.aliases.map(a=>d.prefix+a).join(', ')));
        card.append(element('p',commandAvailability[p.availability]+' · '+(p.replyMode==='reply'?'Válasz az eredeti üzenetre':'Chatüzenet')+' · '+p.globalCooldownSeconds+' mp / nézőnként '+p.userCooldownSeconds+' mp'));
        for(const [key,label] of [['anyOf','Legalább egy'],['allOf','Mind'],['noneOf','Kizárva']])if(p.roles[key].length)card.append(element('p',label+': '+p.roles[key].map(r=>commandRoleNames[r]).join(', ')));
        if(p.roles.ownerBypass)card.append(element('p','Kifejezett csatornatulajdonosi szerepkör-kivétel'));
      }else card.append(element('p',c.counterMutation?'Tulajdonosi számlálóművelet · a külön műveletszerkesztőben módosítható.':c.counterBinding?'Saját számlálóhoz kötött parancs · a számlálókötés szerkesztőjében módosítható.':c.replyMode==='none'&&typeof c.actionRef==='string'&&c.actionRef.startsWith('flow:')&&d.flows?.some(f=>'flow:'+f.id===c.actionRef&&f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)?'Kapcsolt feltételes parancs · a GYIK / feltételes chatparancs részen szerkeszthető.':'Haladó parancs · csak a teljes JSON-konfigurációban szerkeszthető.'));
      if(commandArgumentUi?.mountCommandTimeTargetEditor&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&(c.timeTarget||/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(c.template??""))){
        card.append(commandArgumentUi.mountCommandTimeTargetEditor(document,{context:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;const cmd=readDraft().commands.find(x=>x.id===c.id);return cmd?{target:cmd.timeTarget??null,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,target)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error('A piszkozat nem szerkeszthető.');const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error('A parancs megváltozott.');if(target&&(!/\{\{\s*time\.(?:until|since)\s*\}\}/u.test(cmd.template??"")||[...String(cmd.template).matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)].some(m=>!["time.until","time.since"].includes(m[1]))||isSubcommand(cmd.trigger)||(cmd.pointsCost??0)!==0||cmd.actionRef!=null||cmd.argumentPolicy||(cmd.availability??'always')!=='always'||current.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))||current.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)))throw Error('Csak önálló, ingyenes időszámítási válaszhoz adható rögzített cél.');if(target)cmd.timeTarget=target;else delete cmd.timeTarget;cmd.enabled=false;updateDraft(current);},notify:notice}));
      }
      if(p&&commandArgumentUi&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!isSubcommand(p.trigger)){
        if(c.argumentPolicy!==undefined)card.append(element('p',commandArgumentUi.commandArgumentSummary(c.argumentPolicy)));
        card.append(commandArgumentUi.mountCommandArgumentEditor(document,{context:()=>argumentContext(c.id),apply:(initial,policy)=>applyArgumentPolicy(c.id,initial,policy),notify:notice}));
      }
      const replyPoolEligible=(cmd,draft)=>!!cmd&&!isSubcommand(cmd.trigger)&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&['chat','reply'].includes(cmd.replyMode??'chat')&&!cmd.argumentPolicy&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!draft.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===cmd.id))&&!draft.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===cmd.id);
      if(commandArgumentUi?.mountCommandReplyPoolEditor&&(c.replyPool||replyPoolEligible(c,d))){
       card.append(commandArgumentUi.mountCommandReplyPoolEditor(document,{context:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;const cmd=readDraft().commands.find(x=>x.id===c.id);return cmd?{pool:Array.isArray(cmd.replyPool)?cmd.replyPool:null,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,pool)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error('A piszkozat nem szerkeszthető.');const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error('A parancs megváltozott.');if(pool&&(!replyPoolEligible(cmd,current)||!commandArgumentUi.normalizeChatbotReplyPool(pool)))throw Error('Önálló, ingyenes szöveges parancs szükséges, hivatkozás vagy külön adatközlés nélkül.');cmd.enabled=false;if(pool){cmd.replyPool=[...pool];cmd.template='{{random.choice}}';}else{cmd.template=typeof cmd.replyPool?.[0]==='string'?cmd.replyPool[0]:'A válaszlista eltávolítva.';delete cmd.replyPool;}updateDraft(current);},notify:notice}));
      }
      const followAgeEligible=(cmd,draft)=>!!cmd&&!isSubcommand(cmd.trigger)&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&!cmd.argumentPolicy&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.quoteBinding&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!cmd.publicListed&&!draft.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===cmd.id))&&!draft.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===cmd.id);
      if(commandArgumentUi?.mountCommandFollowAgeEditor&&(c.followAgeDisclosure||followAgeEligible(c,d))){
       card.append(commandArgumentUi.mountCommandFollowAgeEditor(document,{context:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;const cmd=readDraft().commands.find(x=>x.id===c.id);return cmd?{disclosed:cmd.followAgeDisclosure===true,snapshot:JSON.stringify(cmd)}:null;}catch{return null;}},apply:(initial,enable)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error('A piszkozat nem szerkeszthető.');const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==initial.snapshot)throw Error('A parancs megváltozott.');if(enable&&!followAgeEligible(cmd,current))throw Error('Csak önálló, ingyenes, alias nélküli és külön nem listázott parancs használható.');cmd.enabled=false;if(enable){cmd.followAgeDisclosure=true;cmd.template='Követési időd: {{user.follow_age}}';cmd.replyMode='reply';cmd.globalCooldownSeconds=Math.max(10,cmd.globalCooldownSeconds??0);cmd.userCooldownSeconds=Math.max(60,cmd.userCooldownSeconds??0);}else{delete cmd.followAgeDisclosure;cmd.template='A követési idő lekérdezése kikapcsolva.';}updateDraft(current);},notify:notice}));
      }
      if(window.SanciNamedCounterBindingUI&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!c.counterMutation&&(c.counterBinding||(!isSubcommand(c.trigger)&&(c.pointsCost??0)===0&&c.actionRef==null&&(c.availability??'always')==='always'&&c.replyMode!=='none'&&!c.argumentPolicy&&!d.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))&&!d.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)))){
        card.append(window.SanciNamedCounterBindingUI.mount(c,{current:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;return JSON.stringify(readDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding,text)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error('A piszkozat nem szerkeszthető.');const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot)throw Error('A parancs megváltozott.');if(binding&&(current.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))||current.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)||isSubcommand(cmd.trigger)||(cmd.pointsCost??0)!==0||cmd.actionRef!=null||(cmd.availability??'always')!=='always'||cmd.replyMode==='none'||cmd.argumentPolicy))throw Error('Csak önálló, ingyenes szöveges parancs köthető számlálóhoz.');cmd.template=text;cmd.enabled=false;delete cmd.publicListed;if(binding)cmd.counterBinding=binding;else delete cmd.counterBinding;updateDraft(current);notice('Számlálókötés módosítva a kikapcsolt piszkozatban. Még nincs mentve.');}}));
      }
      if(window.SanciNamedCounterBindingUI&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&!c.followAgeDisclosure&&!c.counterBinding&&(c.counterMutation||(!isSubcommand(c.trigger)&&(c.pointsCost??0)===0&&c.actionRef==null&&(c.availability??'always')==='always'&&c.replyMode!=='none'&&!c.argumentPolicy&&!(c.aliases??[]).length&&!d.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))&&!d.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)))){
       card.append(window.SanciNamedCounterBindingUI.mountMutation(c,{current:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;return JSON.stringify(readDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,mutation)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error('A piszkozat nem szerkeszthető.');const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot)throw Error('A parancs megváltozott.');if(mutation&&(current.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))||current.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id)||isSubcommand(cmd.trigger)||(cmd.aliases??[]).length||(cmd.pointsCost??0)!==0||cmd.counterBinding||(cmd.actionRef!=null&&cmd.actionRef!=='named-counter:mutate')||(cmd.availability??'always')!=='always'||cmd.replyMode==='none'||cmd.argumentPolicy))throw Error('Csak önálló, alias nélküli, ingyenes parancs köthető tulajdonosi számlálóművelethez.');cmd.enabled=false;delete cmd.publicListed;if(mutation){cmd.counterMutation=mutation;cmd.actionRef='named-counter:mutate';cmd.template='Számláló módosítva.';cmd.replyMode='chat';cmd.availability='always';cmd.pointsCost=0;cmd.roles={anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false};}else{delete cmd.counterMutation;cmd.actionRef=null;cmd.template='A számláló nincs beállítva.';}updateDraft(current);notice('Tulajdonosi számlálóművelet a kikapcsolt piszkozatban. Még nincs mentve.');}}));
      }
      const quoteEligible=(cmd,draft)=>!!cmd&&!cmd.pointDropStatusDisclosure&&!cmd.rewardStatusDisclosure&&!isSubcommand(cmd.trigger)&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!draft.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===cmd.id))&&!draft.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===cmd.id);
      if(window.SanciQuoteCommandUI&&(c.quoteBinding||quoteEligible(c,d)))card.append(window.SanciQuoteCommandUI.mount(c,{current:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;return JSON.stringify(readDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error("Nem szerkeszthető.");const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!quoteEligible(cmd,current))throw Error("Megváltozott.");mutate("commands",c.id,(rows,i)=>{const item=rows[i];item.enabled=false;if(binding){item.quoteBinding=binding;item.template="{{random.choice}}";item.globalCooldownSeconds=Math.max(5,item.globalCooldownSeconds??0);item.userCooldownSeconds=Math.max(15,item.userCooldownSeconds??0);}else{delete item.quoteBinding;item.template="Idézetkötés eltávolítva.";}});}}));
      const dropStatusEligible=(cmd,draft)=>!!cmd&&!cmd.rewardStatusDisclosure&&!cmd.quoteBinding&&!isSubcommand(cmd.trigger)&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!draft.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===cmd.id))&&!draft.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===cmd.id);
      if(window.SanciPointDropStatusUI&&(c.pointDropStatusDisclosure||dropStatusEligible(c,d)))card.append(window.SanciPointDropStatusUI.mount(c,{current:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;return JSON.stringify(readDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error("Nem szerkeszthető.");const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!dropStatusEligible(cmd,current))throw Error("Megváltozott.");mutate("commands",c.id,(rows,i)=>{const item=rows[i];item.enabled=false;if(binding){item.pointDropStatusDisclosure=true;item.template="{{pointdrop.status}}";item.replyMode="reply";item.roles={anyOf:binding.moderators?["owner","moderator"]:["owner"],allOf:[],noneOf:[],ownerBypass:false};delete item.publicListed;item.globalCooldownSeconds=Math.max(5,item.globalCooldownSeconds??0);item.userCooldownSeconds=Math.max(15,item.userCooldownSeconds??0);}else{delete item.pointDropStatusDisclosure;item.template="Pontesőállapot-kötés eltávolítva.";}});}}));
      const rewardStatusEligible=(cmd,draft)=>!!cmd&&!cmd.pointDropStatusDisclosure&&!cmd.quoteBinding&&!isSubcommand(cmd.trigger)&&!(cmd.aliases??[]).length&&(cmd.pointsCost??0)===0&&cmd.actionRef==null&&(cmd.availability??"always")==="always"&&cmd.replyMode!=="none"&&!cmd.argumentPolicy&&!cmd.counterBinding&&!cmd.counterMutation&&!cmd.timeTarget&&!cmd.replyPool&&!cmd.followAgeDisclosure&&!cmd.publicListed&&!draft.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===cmd.id))&&!draft.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===cmd.id);
      if(window.SanciRewardStatusUI&&(c.rewardStatusDisclosure||rewardStatusEligible(c,d)))card.append(window.SanciRewardStatusUI.mount(c,{current:()=>{try{if(!loaded||busy||workspaceSuspended||!commandEditable)return null;return JSON.stringify(readDraft().commands.find(x=>x.id===c.id));}catch{return null;}},apply:(snapshot,binding)=>{if(!loaded||busy||workspaceSuspended||!commandEditable)throw Error("Nem szerkeszthető.");const current=readDraft(),cmd=current.commands.find(x=>x.id===c.id);if(!cmd||JSON.stringify(cmd)!==snapshot||binding&&!rewardStatusEligible(cmd,current))throw Error("Megváltozott.");mutate("commands",c.id,(rows,i)=>{const item=rows[i];item.enabled=false;if(binding){item.rewardStatusDisclosure=true;item.template="{{reward.status}}";item.replyMode="reply";item.roles={anyOf:[],allOf:[],noneOf:[],ownerBypass:false};delete item.publicListed;item.globalCooldownSeconds=Math.max(5,item.globalCooldownSeconds??0);item.userCooldownSeconds=Math.max(15,item.userCooldownSeconds??0);}else{delete item.rewardStatusDisclosure;item.template="Beváltásállapot-kötés eltávolítva.";}});}}));
      const publicLabel=element('label'),publicCheck=element('input');publicLabel.className='bot-check';publicCheck.type='checkbox';publicCheck.checked=c.publicListed===true;publicCheck.className='tenant-public-command-opt-in';publicCheck.dataset.counterBound=String(!!(c.counterBinding||c.counterMutation||c.followAgeDisclosure||c.replyPool||c.quoteBinding||c.pointDropStatusDisclosure||c.rewardStatusDisclosure));publicCheck.disabled=!!(c.counterBinding||c.counterMutation||c.followAgeDisclosure||c.replyPool||c.quoteBinding||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure))||!loaded||busy;publicLabel.append(publicCheck,element('span','Nyilvános parancslistában szerepelhet'));publicCheck.onchange=()=>{if(c.counterBinding||c.counterMutation||c.quoteBinding||(c.pointDropStatusDisclosure||c.rewardStatusDisclosure)||!loaded||busy||workspaceSuspended||!commandEditable){publicCheck.checked=c.publicListed===true;return;}mutate('commands',c.id,(rows,i)=>{if(publicCheck.checked)rows[i].publicListed=true;else delete rows[i].publicListed;});};card.append(publicLabel,element('p','Csak az éles, ingyenes, szerepkör nélküli szöveges parancsok láthatók. Mentés önmagában nem teszi közzé.'));
      card.append(actions);list.append(card);
    }
    showCount('command',shown,d.commands.length,'Még nincs parancs.');
  }
  const advancedTimerOpen=new Set();
  if(window.ChatbotTimerAuthoring?.mountPresetLibrary){
    const library=document.createElement('section');$('tenant-timer-list').before(library);
    const context=()=>loaded&&!busy&&!workspaceSuspended&&timerEditable?{revision,snapshot:editor.value,commandsAllowed:commandEditable}:null;
    timerPresetUi=window.ChatbotTimerAuthoring.mountPresetLibrary(library,{context,apply:(next,expected,ids)=>{const current=context();if(!current||current.revision!==expected.revision||current.snapshot!==expected.snapshot||!uniqueTimers(next)||(next.commands.length!==readDraft().commands.length&&(!commandEditable||!uniqueCommands(next))))return false;ids.forEach(id=>advancedTimerOpen.add(id));updateDraft(next);return format(readDraft())===format(next);},notify:notice});
  }
  const advancedMake=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const advancedTimerShape=t=>window.ChatbotTimerAuthoring?.canEdit(t)===true;
  function renderTimers(d){
    const list=$('tenant-timer-list');list.replaceChildren();timerEditable=uniqueTimers(d);
    if(!timerEditable){$('tenant-timer-count').textContent='';list.textContent='Az időzítőlista nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';clearTimerEdit();return;}
    if(timerEdit&&!d.timers.some(t=>t.id===timerEdit.id&&format(t)===timerEdit.snapshot))clearTimerEdit();
    let shown=0;
    for(const timer of d.timers){
      const liveLabel=Object.hasOwn(timerLiveLabels,timer.livePolicy)?timerLiveLabels[timer.livePolicy]:'Mindig',items=Array.isArray(timer.rotation?.items)?timer.rotation.items:[];
      if(!matches('timer',timer,[timer.id,liveLabel,timer.titleEquals??'',...items.map(i=>i?.value)]))continue;
      shown++;const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';
      if(simpleTimer(timer))actions.append(button('Szerkesztés',()=>editTimer(timer.id)),button('Másolás letiltva',()=>duplicateTimer(timer.id)));
      else if(!advancedTimerShape(timer))card.append(element('p','Nem ellenőrizhető haladó időzítő · a teljes konfiguráció ellenőrzése szükséges.'));
      actions.append(button(timer.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('timers',timer.id,(rows,i)=>{rows[i].enabled=!rows[i].enabled;})),button('Eltávolítás',()=>remove('timers',timer.id)));
      const item=items[0];card.append(element('strong',timer.schedule?.kind==='interval'&&Number.isFinite(timer.schedule.intervalSeconds)?'Ismétlés: '+timer.schedule.intervalSeconds/60+' perc':'Haladó időzítő'),element('p',typeof item?.value==='string'?item.value:'Haladó üzenetsor'),element('p',liveLabel+' · '+(timer.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban')));if(validExactTimerTitle(timer.titleEquals))card.append(element('p','Pontos élő adáscím: '+timer.titleEquals));card.append(actions);
      if(window.ChatbotTimerAuthoring&&advancedTimerShape(timer)){
        card.dataset.timerId=timer.id;const box=advancedMake('details',undefined,'timer-editor-row');box.open=advancedTimerOpen.has(timer.id);box.ontoggle=()=>{if(box.open)advancedTimerOpen.add(timer.id);else advancedTimerOpen.delete(timer.id);};box.append(advancedMake('summary','Haladó időzítő beállításai'));card.append(box);list.append(card);
        const source=format(timer),draftSource=editor.value,draftRevision=revision,current=()=>loaded&&!busy&&!workspaceSuspended&&timerEditable&&box.isConnected&&revision===draftRevision&&editor.value===draftSource;
        const update=(id,fn)=>{if(!current())return;try{const next=readDraft(),target=next.timers.find(t=>t.id===id);if(!uniqueTimers(next)||!target||format(target)!==source)return;fn(target,next);if(!advancedTimerShape(target))throw Error('Érvénytelen időzítő. Ellenőrizd a mezőket.');updateDraft(next);}catch(e){notice(e.message,true);}};
        const defaultSchedule=k=>k==='weekly'?{kind:k,weekdays:[1,2,3,4,5],minuteOfDay:720}:k==='once'?{kind:k,localDate:new Date().toISOString().slice(0,10),minuteOfDay:720}:{kind:'interval',anchorAt:Date.now(),intervalSeconds:600};
        const item=()=>({id:crypto.randomUUID(),kind:'text',value:'Szia!',weight:1});
        window.ChatbotTimerAuthoring.mount(box,{t:timer,d,rows:list,make:advancedMake,button,update,notice,defaultSchedule,item,state,current});
      }else list.append(card);
    }
    showCount('timer',shown,d.timers.length,'Még nincs időzítő.');
  }
  function render(){
    let d;try{d=readDraft();}catch(e){$('tenant-managed-command-flow')?.replaceChildren();commandFacets({commands:[]});for(const kind of ['command','timer','faq']){$('tenant-'+kind+'-list').textContent=e.message;$('tenant-'+kind+'-count').textContent='';}$('tenant-loyalty-summary').textContent=e.message;$('tenant-mod-list').replaceChildren();$('tenant-mod-count').textContent='';$('tenant-mod-summary').textContent=e.message;$('tenant-mod-allow-users').value='';$('tenant-mod-regular-users').value='';faqEditable=loyaltyEditable=modEditable=modSwitchAllowed=timerEditable=commandEditable=false;clearEdit();clearTimerEdit();clearModEdit();return;}
    renderFaq(d);renderLoyalty(d);renderModeration(d);renderCommands(d);renderTimers(d);$('tenant-prefix').value=d.prefix;
    const pairHost=$('tenant-managed-command-flow');if(pairHost&&window.ChatbotManagedCommandFlow)window.ChatbotManagedCommandFlow.mount(pairHost,{read:readDraft,ready:()=>loaded&&!busy&&!workspaceSuspended,context:()=>loaded&&!busy&&!workspaceSuspended?{revision,snapshot:editor.value}:null,apply:(next,message)=>{updateDraft(next);notice(message);}});
  }
  function renderConnection(){
    const c=state?.broadcaster;
    $('tenant-channel-state').textContent=c?.status==='connected'&&typeof c.login==='string'?'Kapcsolt csatorna: '+c.login:c?'A Twitch-csatorna új ellenőrzést vagy engedélyezést igényel.':'Nincs kapcsolt Twitch-csatorna.';
    const code=state?.managedBot?.code;
    const grant=Object.hasOwn(codes,code)?codes[code]:'A közös bot engedélyállapota nem állapítható meg.';
    const configured=state?.tenantOAuthRedirectConfigured===true&&state?.tenantOAuthRedirect===channelRedirect;
    $('tenant-oauth-state').textContent=grant+(configured?state.tenantOAuthScopeExpansionSupported===true?' A webhely OAuth-visszahívási címe engedélyezett.':' A meglévő engedélyek bővebbek a chatbothoz szükséges körnél. Üzemeltetői segítség szükséges, nehogy egy engedély elveszítsen.':' A webhely visszahívási címe nincs igazoltan beállítva. Kérd az üzemeltetői beállítást.');
  }
  // If the server can no longer verify the workspace, discard previous
  // private projections (including local form copies) rather than leaving a
  // revoked admin with a stale, apparently usable editor.
  function invalidateWorkspace(){
    $('tenant-managed-command-flow')?.replaceChildren();
    viewerReleaseEpoch++;loaded=false;state=null;revision=0;snapshot='';editor.value='';faqEditable=loyaltyEditable=modEditable=modSwitchAllowed=timerEditable=commandEditable=false;
    commandCompatibility=null;starterUi?.invalidate('A jogosultság nem igazolható.');communityQueueUi?.invalidate('A jogosultság nem igazolható.');commandFacets({commands:[]});$('tenant-command-sort').value='draft';clearImport('A jogosultság nem igazolható.',true);clearModerationSample('A jogosultság nem igazolható.');$('tenant-reward-management').dataset.available='false';$('tenant-reward-management').dataset.revision='';document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated'));clearSearch();clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();$('tenant-mod-allow-form').reset();$('tenant-mod-regular-form').reset();$('tenant-loyalty-form').reset();
    $('tenant-prefix').value='';$('tenant-sim-message').value='';$('tenant-sim-result').textContent='Nincs igazolt szimuláció.';
    for(const id of ['tenant-command-list','tenant-timer-list','tenant-faq-list','tenant-mod-list'])$(id).replaceChildren();
    $('tenant-loyalty-summary').textContent=$('tenant-mod-summary').textContent='A jogosultság nem igazolható.';
    clearHistory('A jogosultság nem igazolható.');clearPoints('A jogosultság nem igazolható.',true);renderConnection();sync();
  }
  async function load(){
    if(busy)return;if(loaded&&dirty()&&!window.confirm('A helyi, nem mentett változtatások elvesznek. Újratöltöd a mentett piszkozatot?'))return;
    communityQueueUi?.invalidate();clearImport(importPrompt,true);clearModerationSample();clearHistory();clearPoints('A pontnapló elérhetőségének ellenőrzése…',true);busy=true;sync();notice('A saját munkaterület állapotának lekérése…');
    try{const epoch=viewerReleaseEpoch,d=await api('status');if(!d||!integer(d.draftRevision)||!d.draft||typeof d.tenantOAuthRedirectConfigured!=='boolean')throw Error('A munkaterület állapota nem igazolható.');revision=d.draftRevision;state=d;if(epoch!==viewerReleaseEpoch){if(state.managedViewerRewards)state={...state,managedViewerRewards:{...state.managedViewerRewards,releaseKnown:false,storedActivation:null}};if(state.managedCostCommands)state={...state,managedCostCommands:{...state.managedCostCommands,releaseKnown:false,storedActivation:null}};}clearPoints(d.managedPointsReadAvailable===true?pointsPrompt:'A saját pontnapló lekérése még nem érhető el.');snapshot=format(d.draft);editor.value=snapshot;readDraft();loaded=true;clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();renderConnection();emit();notice('A saját munkaterület mentett állapota betöltve.');}
    catch(e){invalidateWorkspace();notice(e.message,true);}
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
  editor.addEventListener('input',()=>{if(importPending||importReading)clearImport('A helyi piszkozat változott. Készíts új előnézetet.');clearModerationSample('A helyi piszkozat változott. Kérj új mintát.');clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();sync();});
  $('tenant-prefix').addEventListener('change',()=>{if(busy||!loaded)return;try{const d=readDraft();d.prefix=$('tenant-prefix').value;updateDraft(d);}catch(e){notice(e.message,true);}});
  $('tenant-command-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!commandEditable)return;
    try{
      const d=readDraft();if(!uniqueCommands(d))throw Error('A parancslista nem ellenőrizhető.');
      const trigger=commandName($('tenant-command-trigger').value,d.prefix),aliases=$('tenant-command-aliases').value.split(',').map(s=>s.trim()).filter(Boolean).map(s=>commandToken(s,d.prefix)),template=$('tenant-command-template').value.normalize('NFC'),names=templateNames(template,knownCommandVariables);
      const availability=$('tenant-command-availability').value,replyMode=$('tenant-command-reply-mode').value,globalRaw=$('tenant-command-global-cooldown').value,userRaw=$('tenant-command-user-cooldown').value,globalCooldownSeconds=Number(globalRaw),userCooldownSeconds=Number(userRaw);
      validateCommandName(d,trigger,aliases,editing?.id);
      if(!names||template.length>2000||availability==='offline'&&names.some(streamVariable))throw Error('Érvénytelen sablon vagy nem megfelelő adásfeltétel. Csak az engedélyezett változók használhatók; az állandó szöveg legfeljebb 500 karakter.');
      if(!Object.hasOwn(commandAvailability,availability)||!['chat','reply'].includes(replyMode)||![globalRaw,userRaw].every(v=>/^\d+$/.test(v))||![globalCooldownSeconds,userCooldownSeconds].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=86400))throw Error('Érvényes válaszmód, adásfeltétel és 0–86400 egész mp szükséges.');
      const existing=editing?d.commands.find(c=>c.id===editing.id):null;
      if(editing&&(!simpleCommand(existing,d.prefix)||editing.prefix!==d.prefix||format(existing)!==editing.snapshot))throw Error('A szerkesztett parancs időközben változott.');
      const roleSelection={ownerBypass:$('tenant-command-owner-bypass').value==='true'},original=commandRolePolicy(existing?.roles);
      if(!['true','false'].includes($('tenant-command-owner-bypass').value))throw Error('Érvénytelen szerepkör-kivétel.');
      for(const kind of commandRoleKinds)roleSelection[kind]=[...new Set([...original[kind],...Object.keys(commandRoleNames)])].filter(role=>$('tenant-command-role-'+kind+'-'+role).checked===true);
      const roles=commandRolePolicy(roleSelection);if(!roles)throw Error('Ellentmondó szerepkörfeltételek. Ellenőrizd a kötelező és kizáró szerepeket.');
      const pointsRaw=$('tenant-command-points-cost').value,pointsCost=Number(pointsRaw);
      if(!/^\d+$/.test(pointsRaw)||!Number.isSafeInteger(pointsCost)||pointsCost<0||pointsCost>1000000)throw Error('A pontköltség egész szám (0–1 000 000) lehet.');
      if((existing?.pointDropStatusDisclosure||existing?.rewardStatusDisclosure))throw Error("A kötött állapotparancsot a saját paneljén módosítsd.");
      if(existing?.quoteBinding&&(template!=='{{random.choice}}'||pointsCost!==0||isSubcommand(trigger)||availability!=='always'||aliases.length||globalCooldownSeconds<5||userCooldownSeconds<15))throw Error('Előbb az idézetkötés paneljén távolítsd el a kötést.');
      if(existing?.replyPool&&(template!=='{{random.choice}}'||pointsCost!==0||isSubcommand(trigger)))throw Error('A rögzített válaszlistát előbb a saját paneljén távolítsd el.');
      if(names.includes('reward.status'))throw Error('A beváltásállapotot a külön adatközlési panelen állítsd be.');
      if(names.includes('user.follow_age')&&!existing?.followAgeDisclosure)throw Error('A saját követési időt a külön adatközlési engedély szerkesztőjében állítsd be.');
      if(existing?.followAgeDisclosure&&(!names.includes('user.follow_age')||names.some(n=>n!=='user.follow_age')||pointsCost!==0||replyMode!=='reply'||availability!=='always'||aliases.length||isSubcommand(trigger)||globalCooldownSeconds<10||userCooldownSeconds<60))throw Error('A saját követési idő csak ingyenes saját válasz; a külön engedélyt a panelben módosítsd.');
      const temporal=names.some(n=>n==='time.until'||n==='time.since');
      if(temporal&&(names.some(n=>n!=='time.until'&&n!=='time.since')||availability!=='always'||pointsCost!==0||isSubcommand(trigger)||existing?.argumentPolicy)||existing?.timeTarget&&!temporal)throw Error('Önálló, ingyenes időszámítási parancs szükséges; a rögzített célidőt külön távolítsd el.');
      if(pointsCost!==0&&names.some(n=>n==='channel.followers'||n==='channel.subscribers'))throw Error('Nyilvános követő- és feliratkozószám csak ingyenes szöveges válaszban használható.');
      if(isSubcommand(trigger)&&(pointsCost!==0||existing?.argumentPolicy!==undefined||names.some(n=>n.startsWith('args.')||n.startsWith('args[')||['random.choice','random.number','math.add','math.sub','math.mul','math.div','text.repeat','math.round','text.url_encode','text.url_decode'].includes(n))||existing&&(d.timers.some(t=>t.rotation?.items?.some(i=>i.kind==='command'&&i.value===existing.id))||d.flows?.some(f=>f.trigger?.kind==='chat.command'&&f.trigger.reference===existing.id))))throw Error('Az alparancs pontos, két szavas, ingyenes szöveges válasz lehet, paraméter, időzítő vagy folyamat nélkül.');
      const meta=commandMetadata({category:$('tenant-command-category').value,tags:$('tenant-command-tags').value.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean)});if(!meta)throw Error('Érvényes legfeljebb 64 karakteres csoport és legfeljebb 8 különböző, 1–32 karakteres címke szükséges.');
      const fields={trigger,aliases,template,availability,replyMode,globalCooldownSeconds,userCooldownSeconds,roles,pointsCost,...meta};
      if(pointsCost>0&&(!existing||existing.enabled||pointsCost!==existing.pointsCost)){const reason=costCommandBlock(d,fields);if(reason)throw Error(reason);}
      if(pointsCost>0&&pointsCost!==(existing?.pointsCost??0)&&!window.confirm('Beállítod a '+pointsCost+' virtuális pontköltséget a helyi piszkozatban? Ez önmagában nem mentés, levonás vagy aktiválás.'))return;
      if(existing)Object.assign(existing,fields);
      else{if(d.commands.length>=200)throw Error('A parancsok száma elérte a megengedett korlátot.');const id=crypto.randomUUID();if(d.commands.some(c=>c.id===id))throw Error('Az új azonosító ütközik. Próbáld újra.');d.commands.push({id,...fields,enabled:true});}
      clearEdit();updateDraft(d);notice('Parancs a helyi piszkozatban. A mentés és az aktiválás külön lépés.');
    }catch(e){notice(e.message,true);}
  });
  for(const kind of ['command','timer']){
    $('tenant-'+kind+'-variable').addEventListener('change',()=>drawVariableNote(kind));
    $('tenant-'+kind+'-insert-variable').addEventListener('click',()=>insertVariable(kind));
  }
  function closeAuthoringDialog(kind){
    const dialog=$('tenant-'+kind+'-dialog'),feedback=$('tenant-'+kind+'-dialog-feedback');
    if(dialog.open&&typeof dialog.close==='function')dialog.close();
    feedback.textContent='';feedback.dataset.error='false';
  }
  function openAuthoringDialog(kind,field){
    const dialog=$('tenant-'+kind+'-dialog');
    const cancel=$({faq:'tenant-faq-cancel',timer:'tenant-cancel-timer',mod:'tenant-mod-cancel'}[kind]);
    cancel.hidden=false;
    const feedback=$('tenant-'+kind+'-dialog-feedback');feedback.textContent='';feedback.dataset.error='false';
    if(!dialog.open&&typeof dialog.showModal==='function')dialog.showModal();
    $(field).focus();
  }
  function bindAuthoringDialog(kind,cancelId,reset,allowed,field){
    const dialog=$('tenant-'+kind+'-dialog'),trigger=$('tenant-'+kind+'-open');
    trigger.addEventListener('click',()=>{if(!allowed())return;reset();openAuthoringDialog(kind,field);});
    $(cancelId).addEventListener('click',reset);
    $('tenant-'+kind+'-close').addEventListener('click',reset);
    dialog.addEventListener('cancel',e=>{e.preventDefault();reset();});
    dialog.addEventListener('close',()=>{if(!dialog.open&&(document.activeElement===document.body||!document.activeElement?.isConnected)&&!trigger.disabled)trigger.focus();});
  }
  function showCommandDialog(){
    if(busy||!loaded||!commandEditable)return;
    commandFeedback.textContent='';commandFeedback.dataset.error='false';
    $('tenant-cancel-command').hidden=false;
    if(!commandDialog.open){
      if(typeof commandDialog.showModal==='function')commandDialog.showModal();
      else commandDialog.setAttribute('open','');
    }
    $('tenant-command-trigger').focus();
  }
  commandOpen.addEventListener('click',()=>{if(busy||!loaded||!commandEditable)return;clearEdit();showCommandDialog();});
  $('tenant-cancel-command').addEventListener('click',clearEdit);
  $('tenant-command-close').addEventListener('click',clearEdit);
  commandDialog.addEventListener('cancel',e=>{e.preventDefault();clearEdit();});
  commandDialog.addEventListener('close',()=>{if(!commandDialog.open&&(document.activeElement===document.body||!document.activeElement?.isConnected)&&!commandOpen.disabled)commandOpen.focus();});
  $('tenant-timer-advanced-new')?.addEventListener('click',()=>{if(!loaded||busy||workspaceSuspended||!timerEditable||!window.ChatbotTimerAuthoring)return;try{const d=readDraft(),id=crypto.randomUUID(),itemId=crypto.randomUUID();if(!uniqueTimers(d)||d.timers.length>=30||d.timers.some(t=>t.id===id||t.rotation?.items?.some(i=>i?.id===itemId)))throw Error('Nem adható hozzá több ellenőrizhető időzítő.');const timer=window.ChatbotTimerAuthoring.newDisabled(id,itemId,revision);if(!window.ChatbotTimerAuthoring.canEdit(timer))throw Error('Az új időzítő nem ellenőrizhető.');advancedTimerOpen.add(id);d.timers.push(timer);updateDraft(d);const card=[...$('tenant-timer-list').children].find(c=>c.dataset.timerId===id);card?.querySelector('summary')?.focus();notice('A haladó időzítő kikapcsolva, a helyi piszkozatban jött létre.');}catch(e){notice(e.message,true);}});
  bindAuthoringDialog('timer', 'tenant-cancel-timer', clearTimerEdit, ()=>!busy&&loaded&&timerEditable, 'tenant-timer-message');
  $('tenant-timer-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!timerEditable)return;
    try{
      const d=readDraft(),minutes=Number($('tenant-timer-minutes').value),live=$('tenant-timer-live').value,message=timerMessage($('tenant-timer-message').value,live),titleEquals=$('tenant-timer-title-equals').value;
      if(!uniqueTimers(d)||!Number.isInteger(minutes)||minutes<1||minutes>10080||!Object.hasOwn(timerLiveLabels,live)||!message)throw Error('Érvényes, egyetlen sorból álló üzenet és 1–10080 egész perc szükséges. Csak támogatott csatorna-, webhely-, menetrend- és adásváltozók használhatók; slash-parancsok nem.');
      if(titleEquals!==''&&(!validExactTimerTitle(titleEquals)||live==='offline-only'))throw Error('A pontos adáscím 1–280 érvényes karakter lehet; offline időzítőnél törölni kell.');
      if(timerEdit){
        const current=d.timers.find(t=>t.id===timerEdit.id);
        if(!simpleTimer(current)||format(current)!==timerEdit.snapshot)throw Error('A szerkesztett időzítő időközben változott.');
        if(live==='offline-only'&&Array.isArray(current.gameIds)&&current.gameIds.length)throw Error('Játékkategóriához kötött időzítőnél az offline feltétel ütközik a meglévő haladó beállítással.');
        current.schedule.intervalSeconds=minutes*60;current.rotation.items[0].value=message;current.livePolicy=live;if(titleEquals==='')delete current.titleEquals;else current.titleEquals=titleEquals;
      }else{
        if(d.timers.length>=30)throw Error('Az időzítők száma elérte a megengedett korlátot.');
        const id=crypto.randomUUID(),itemId=crypto.randomUUID();if(d.timers.some(t=>t.id===id||t.rotation?.items?.some(item=>item?.id===itemId)))throw Error('Az új azonosító ütközik. Próbáld újra.');
        d.timers.push({id,enabled:true,timezone:'UTC',schedule:{kind:'interval',anchorAt:Date.now(),intervalSeconds:minutes*60},livePolicy:live,...(titleEquals!==''?{titleEquals}:{}),rotation:{mode:'sequential',items:[{id:itemId,kind:'text',value:message,weight:1}]}});
      }
      clearTimerEdit();updateDraft(d);notice('Időzítő a helyi piszkozatban. Még nem küld üzenetet.');
    }catch(e){notice(e.message,true);}
  });
  for(const id of ['tenant-command-category-filter','tenant-command-tag-filter','tenant-command-sort'])$(id).addEventListener('change',()=>{if(!loaded||busy)return;try{renderCommands(readDraft());sync();}catch(e){notice(e.message,true);}});
  for(const [kind,draw] of [['command',renderCommands],['faq',renderFaq],['timer',renderTimers]])for(const [suffix,event] of [['search','input'],['filter','change']])$('tenant-'+kind+'-'+suffix).addEventListener(event,()=>{if(!loaded||busy)return;try{draw(readDraft());sync();}catch(e){notice(e.message,true);}});
  $('reload').addEventListener('click',load);
  $('save').addEventListener('click',async()=>{if(busy||!loaded)return;if(!dirty()){notice('Nincs mentetlen módosítás.');return;}let draft;try{draft=readDraft();}catch(e){notice(e.message,true);return;}busy=true;sync();try{const r=await api('save',{revision,draft});if(!r?.draft||r.revision!==revision+1)throw Error('A mentés eredménye nem igazolható. Töltsd újra az állapotot.');revision=r.revision;snapshot=format(r.draft);editor.value=snapshot;state={...state,draftRevision:revision,draft:r.draft};clearHistory('A mentett piszkozat megváltozott. Kérj új összehasonlítást.');clearModerationSample('A mentett piszkozat változott. Kérj új mintát.');clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();emit();notice('Piszkozat mentve: '+revision+'. Az éles kiadás változatlan.');}catch(e){notice(e.message,true);}finally{busy=false;sync();}});
  for(const id of ['tenant-faq-kind','tenant-faq-yes-kind','tenant-faq-no-kind'])$(id).addEventListener('change',syncFaqForm);
  for(const branch of ['literal','yes','no'])$('tenant-faq-insert-'+branch).addEventListener('click',()=>{
    const control=$('tenant-faq-insert-'+branch);if(!loaded||busy||control.disabled)return;
    const field=$(branch==='literal'?'tenant-faq-message':'tenant-faq-'+branch+'-message'),start=Number.isInteger(field.selectionStart)?field.selectionStart:field.value.length,end=Number.isInteger(field.selectionEnd)?field.selectionEnd:start,next=field.value.slice(0,start)+faqDisplayNameToken+field.value.slice(end);
    if(next.length>500||next.split(faqDisplayNameToken).length>17){notice('Legfeljebb 500 karakter és 16 nézőnév-változó illeszthető be.',true);return;}
    field.value=next;field.focus();field.setSelectionRange?.(start+faqDisplayNameToken.length,start+faqDisplayNameToken.length);$('tenant-faq-variable-note').textContent='Nézőnév-változó beillesztve a helyi mezőbe. Alkalmazd a piszkozathoz, majd mentsd; ez nem éles küldés.';
  });
  bindAuthoringDialog('faq', 'tenant-faq-cancel', clearFaqEdit, ()=>!busy&&loaded&&faqEditable, 'tenant-faq-keyword');
  $('tenant-faq-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!faqEditable)return;
    try{
      const d=readDraft();if(!uniqueFlows(d))throw Error('A folyamatlista nem ellenőrizhető.');
      const keyword=keywordValue($('tenant-faq-keyword').value),mode=$('tenant-faq-kind').value,enabled=$('tenant-faq-enabled').value==='true';
      if(!keyword)throw Error('1–5 teljes, érvényes szó szükséges, legfeljebb 40 karakterrel.');
      if(enabled&&mode==='balance'&&loyaltyPolicy(d.loyalty)?.enabled!==true)throw Error('A pontfeltételhez engedélyezett pontszerzési piszkozat szükséges.');
      if(enabled&&keywordCollision(d,faqEdit?.id,keyword))throw Error('Már van engedélyezett folyamat ezzel a kulcsszóval. A meglévő sorrend változatlan.');
      if(faqEdit){
        const index=findFaq(d,faqEdit.id),flow=d.flows[index],existing=simpleFaq(flow);if(format(flow)!==faqEdit.snapshot)throw Error('A szerkesztett GYIK időközben megváltozott.');
        const projection=buildFaqForm(mode,existing);
        flow.trigger.reference=keyword;flow.enabled=enabled;
        if(mode==='literal')flow.nodes=[{id:flow.entry,...projection.literal}];
        else flow.nodes=flow.nodes.map(node=>node.id===flow.entry?{id:node.id,...projection.condition}:node.id===existing.yes.id?projection.yes:projection.no);
        if(!simpleFaq(flow))throw Error('A módosított folyamat nem ellenőrizhető.');
      }else{
        if(d.flows.length>=40)throw Error('A folyamatok száma elérte a megengedett korlátot.');
        const id=crypto.randomUUID(),entry=crypto.randomUUID(),projection=buildFaqForm(mode);if(d.commands.some(c=>c.id==='flow:'+id)||d.flows.some(f=>f.id===id))throw Error('Az új azonosító ütközik. Próbáld újra.');
        const nodes=mode==='literal'?[{id:entry,...projection.literal}]:[{id:entry,...projection.condition},projection.yes,projection.no];
        const edges=mode==='literal'?[]:[{from:entry,to:projection.yes.id,when:'true'},{from:entry,to:projection.no.id,when:'false'}];
        const flow={schemaVersion:1,id,enabled,trigger:{kind:'chat.keyword',reference:keyword},entry,nodes,edges};if(!simpleFaq(flow))throw Error('Az új folyamat nem ellenőrizhető.');d.flows.push(flow);
      }
      clearFaqEdit();updateDraft(d);notice('A GYIK-folyamat a helyi piszkozatban van. Még nem küld Twitch-üzenetet.');
    }catch(error){notice(error.message,true);}
  });
  $('tenant-loyalty-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!loyaltyEditable)return;
    try{
      const d=readDraft();if(!loyaltyPolicy(d.loyalty))throw Error('A pontszerzési beállítás megváltozott. Ellenőrizd a JSON-konfigurációt.');
      const policy=loyaltyPolicy({enabled:$('tenant-loyalty-enabled').value==='true',award:Number($('tenant-loyalty-award').value),dailyCap:Number($('tenant-loyalty-cap').value),minIntervalSeconds:Number($('tenant-loyalty-interval').value)});
      if(!policy)throw Error('Ellenőrizd a pontszerzés korlátait. A jóváírás nem lehet nagyobb a napi maximumnál.');
      if(!policy.enabled&&d.viewerRewards?.enabled===true)throw Error('Engedélyezett nézői jutalmi funkció mellett a pontszerzés nem kapcsolható ki. A többi beállítás változatlan.');
      if(!policy.enabled&&d.flows?.some(f=>f?.enabled===true&&f.trigger?.kind==='chat.keyword'&&Array.isArray(f.nodes)&&f.nodes.some(node=>node?.kind==='condition'&&node.variable==='points.balance')))throw Error('Engedélyezett pontfeltételes GYIK mellett a pontszerzés nem kapcsolható ki. Előbb tiltsd le a folyamatot.');
      d.loyalty=policy;updateDraft(d);notice('Pontszerzési beállítás a helyi piszkozatban. Egyetlen pontegyenleg és az éles kiadás sem változott.');
    }catch(error){notice(error.message,true);}
  });
  for(const [suffix,event] of [['search','input'],['filter','change']])$('tenant-mod-'+suffix).addEventListener(event,()=>{if(!loaded||busy)return;try{const m=moderationPolicy(readDraft());if(m)renderModerationCards(m);sync();}catch(e){notice(e.message,true);}});
  $('tenant-mod-kind').addEventListener('change',()=>{if(!modEdit)configureModForm();});
  bindAuthoringDialog('mod', 'tenant-mod-cancel', clearModEdit, ()=>!busy&&loaded&&modEditable, 'tenant-mod-kind');
  $('tenant-mod-dry-run').addEventListener('click',()=>{
    if(busy||!loaded||!modSwitchAllowed)return;
    try{const d=readDraft(),m=moderationPolicy(d);if(!m||m.mode!=='enforce')throw Error('A moderációs mód megváltozott.');if(!window.confirm('A helyi piszkozat moderációját próbaüzemre váltod? A szabályok és kivételek változatlanok, az éles kiadás nem módosul.'))return;m.mode='dry-run';clearModEdit();updateDraft(d);notice('Próbaüzem a helyi piszkozatban. Az éles kiadások változatlanok.');}catch(e){notice(e.message,true);}
  });
  $('tenant-mod-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!modEditable)return;
    try{
      const {d,m}=modCurrent(),kind=$('tenant-mod-kind').value,spec=Object.hasOwn(modSpecs,kind)?modSpecs[kind]:null;if(!spec)throw Error('Ismeretlen szabálytípus.');
      const fields={};for(const [i,[key,,min,max]] of spec.fields.entries()){const value=Number($(i?'tenant-mod-secondary':'tenant-mod-threshold').value);if(!within(value,min,max))throw Error('A megfigyelési küszöb nem érvényes.');fields[key]=value;}
      if(kind==='link'){const list=lineValues($('tenant-mod-domains').value).map(moderationDomain);if(!uniqueBounded(list,64,x=>typeof x==='string'))throw Error('Legfeljebb 64 különböző érvényes hostnév adható meg, URL és helyettesítő karakter nélkül.');fields.allowDomains=list;fields.allowSubdomains=$('tenant-mod-subdomains').value==='true';}
      if(kind==='phrase'){
        const flag=$('tenant-mod-diacritics').value;if(!['true','false'].includes(flag))throw Error('Érvénytelen ékezetbeállítás.');
        fields.ignoreDiacritics=flag==='true';fields.terms=phraseList($('tenant-mod-terms').value,fields.ignoreDiacritics);fields.exceptions=phraseList($('tenant-mod-exceptions').value,fields.ignoreDiacritics);
        if(!fields.terms.length||![fields.terms,fields.exceptions].every(arr=>uniqueBounded(arr,64,x=>typeof x==='string')))throw Error('Legfeljebb 64 különböző érvényes kifejezés adható meg listánként, soronként legfeljebb 100 karakterrel és 12 szóval.');
      }
      const enabled=$('tenant-mod-enabled').value==='true',existing=modEdit?modRule(m,modEdit.id).rule:null;
      fields.exemptRoles=[...new Set([...(existing?.exemptRoles??[]),...optionalModRoles])].filter(r=>optionalModRoles.includes(r)?$('tenant-mod-exempt-'+r).checked===true:true);

      if(modEdit){const {rule,index}=modRule(m,modEdit.id);if(format(rule)!==modEdit.snapshot||rule.kind!==kind)throw Error('A szerkesztett szabály időközben változott.');const next={...rule,...fields,enabled};if(!simpleModerationRule(next))throw Error('A szabály nem ellenőrizhető.');m.rules[index]=next;}
      else{if(m.rules.length>=32)throw Error('A 32 szabályos korlát elérve.');const id=crypto.randomUUID(),rule={id,kind,enabled,action:{kind:'warn'},steps:[],...fields};if(m.rules.some(r=>r.id===id)||!simpleModerationRule(rule))throw Error('A szabály nem ellenőrizhető.');m.rules.push(rule);}
      clearModEdit();updateDraft(d);notice('Megfigyelési szabály a helyi piszkozatban. Nem történt Twitch-moderáció.');
    }catch(error){notice(error.message,true);}
  });
  $('tenant-mod-allow-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!modEditable)return;
    try{const {d,m}=modCurrent(),ids=lineValues($('tenant-mod-allow-users').value);if(!uniqueBounded(ids,200,moderationUserId))throw Error('Legfeljebb 200 különböző, pontos Twitch-felhasználóazonosító adható meg.');m.allowUserIds=ids;updateDraft(d);notice('Megfigyelési kivételek a helyi piszkozatban. Nem történt Twitch-jogosultságmódosítás.');}catch(error){notice(error.message,true);}
  });
  $('tenant-mod-regular-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!modEditable)return;
    try{const {d,m}=modCurrent(),ids=lineValues($('tenant-mod-regular-users').value);if(!uniqueBounded(ids,200,moderationUserId))throw Error('Legfeljebb 200 különböző, pontos Twitch-törzstagazonosító adható meg.');if(ids.length)m.regularUserIds=ids;else delete m.regularUserIds;updateDraft(d);notice('Törzstaglista a helyi piszkozatban. A teljes megfigyelési kivételek változatlanok.');}catch(error){notice(error.message,true);}
  });
  $('tenant-points-user').addEventListener('input',()=>clearPoints());
  $('tenant-points-clear').addEventListener('click',()=>clearPoints(pointsPrompt,true));
  $('tenant-points-form').addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!loaded||state?.managedPointsReadAvailable!==true)return;
    const id=$('tenant-points-user').value;
    if(!/^[1-9]\d{0,31}$/.test(id)){clearPoints('Pontos, pozitív Twitch-felhasználóazonosító szükséges.');return;}
    busy=true;sync();clearPoints('A saját munkaterület pontnaplójának lekérése…');const epoch=rankReadEpoch;
    try{const data=await api('managed-points-read',{userId:id});if(epoch===rankReadEpoch&&loaded&&state?.managedPointsReadAvailable===true&&$('tenant-points-user').value===id){showPoints(data);pointsAdjustLocked=false;}}
    catch(e){if(epoch===rankReadEpoch)clearPoints('A pontnapló nem érhető el. Ellenőrizd a jogosultságot és próbáld később újra.');}
    finally{busy=false;sync();}
  });
  async function loadOwnRankPage(history=[]){
    if(busy||!loaded||state?.managedPointsReadAvailable!==true)return;
    busy=true;sync();clearPoints('A saját ranglista lekérése…');const epoch=rankReadEpoch,after=history.at(-1);
    try{
      const data=await api('points-leaderboard',after?{afterBalance:after.balance,afterUserId:after.userId}:{});
      if(epoch!==rankReadEpoch||!loaded||state?.managedPointsReadAvailable!==true)return;
      if(data?.cursorStale===true){clearPoints('A lapozási pont megváltozott. Indítsd újra a ranglistát.');return;}
      if(data?.scope!=='site-community-virtual-ledger'||data.pointsKind!=='sanci_virtual'||typeof data.hasMore!=='boolean'||!Array.isArray(data.entries)||data.entries.length>50||data.hasMore&&data.entries.length!==50||
        !data.entries.every(r=>r&&/^[1-9]\d{0,31}$/.test(r.user_id)&&Number.isSafeInteger(r.balance)&&r.balance>0&&r.balance<=1000000))throw Error('A ranglista nem ellenőrizhető.');
      const card=element('article');card.className='bot-card';
      card.append(element('strong','Saját virtuális pontok ranglistája (teljes egyenleg szerint) · '+(history.length+1)+'. oldal'));
      data.entries.forEach((r,i)=>card.append(element('p',(history.length*50+i+1)+'. · Twitch ID: '+r.user_id+' · teljes: '+r.balance+' pont · '+pointAvailability(r))));
      const nav=element('div');nav.className='bot-actions';
      const link=(text,fn)=>{const btn=element('button',text);btn.type='button';btn.addEventListener('click',()=>{if(card.isConnected&&!busy&&loaded&&state?.managedPointsReadAvailable===true)fn();});nav.append(btn);};
      if(history.length)link('Előző ranglistaoldal',()=>loadOwnRankPage(history.slice(0,-1)));
      if(data.hasMore){const last=data.entries.at(-1);link('Következő ranglistaoldal',()=>loadOwnRankPage([...history,{balance:last.balance,userId:last.user_id}]));}
      if(nav.children.length)card.append(nav);
      clearPoints(data.entries.length?(history.length?'A következő egyenlegek rangsora (élő egyenlegek, lapozás közben változhat).':data.hasMore?'Az első 50 egyenleg.':'A pozitív egyenlegek rangsora.'):'Nincs pozitív egyenleg.');
      if(data.entries.length||history.length)$('tenant-points-results').append(card);
    }catch{if(epoch===rankReadEpoch)clearPoints('A ranglista nem érhető el.');}finally{busy=false;sync();}
  }
  $('tenant-points-rank').addEventListener('click',()=>loadOwnRankPage());
  $('tenant-points-adjust').addEventListener('click',async()=>{
    if(busy||!loaded||state?.managedPointsReadAvailable!==true||pointsAdjustLocked)return;
    const userId=$('tenant-points-user').value,delta=Number($('tenant-points-delta').value),reason=$('tenant-points-reason').value.trim();
    if(!/^[1-9]\d{0,31}$/.test(userId)||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||!reason||[...reason].length>256||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(reason)){clearPoints('Érvényes Twitch-azonosító, egész pontváltozás és rövid indok szükséges.');return;}
    if(!window.confirm('Saját virtuális pontok módosítása (nem Twitch csatornapont): '+userId+' · '+(delta>0?'+':'')+delta+' pont. Indok: '+reason))return;
    busy=true;sync();clearPoints('A pontkorrekció eredményének ellenőrzése…');
    try{
      const data=await api('points-adjust',{userId,delta,reason,sourceId:crypto.randomUUID(),confirm:true}),e=data?.entry;
      if(!['applied','duplicate'].includes(data?.status)||data?.pointsKind!=='sanci_virtual'||e?.kind!=='adjust'||e.delta!==delta||!Number.isSafeInteger(e.balance_after)||e.balance_after<0||e.balance_after>1000000||!Number.isSafeInteger(e.created_at_ms)||e.created_at_ms<0)throw Error('A korrekció eredménye nem ellenőrizhető.');
      if($('tenant-points-user').value!==userId)return;
      clearPoints('A naplózott korrekció egyenlege: '+e.balance_after+' virtuális pont. Friss egyenlegért kérd le a pontnaplót.');
      $('tenant-points-delta').value='';$('tenant-points-reason').value='';
    }catch{
      pointsAdjustLocked=true;
      clearPoints('A korrekció eredménye nem igazolt. Újabb módosítás előtt kérd le az egyenleget; nincs automatikus ismétlés.');
    }finally{busy=false;sync();}
  });
  // A cached document can outlive the session/account that rendered it. Hide
  // the entire private workspace (including auxiliary runtime/health panels)
  // and discard the draft before navigation. Never apply a late API response
  // to a suspended document or replay a write after returning.
  window.addEventListener('pagehide',()=>{
    workspaceSuspended=true;const main=$('main');main.hidden=true;main.inert=true;invalidateWorkspace();
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted){workspaceSuspended=true;$('main').hidden=true;$('main').inert=true;location.reload();}
  });
  $('tenant-compare-commands').addEventListener('click',async()=>{
    if(!loaded||busy)return;clearHistory('Összehasonlítás lekérése…');busy=true;sync();
    try{showComparison(await api('managed-config-diff'));}catch(e){clearHistory(e.message);notice(e.message,true);}finally{busy=false;sync();}
  });
  $('tenant-restore-commands').addEventListener('click',async()=>{
    if($('tenant-restore-commands').disabled||!comparison||dirty()||comparison.draftRevision!==revision)return;
    if(!window.confirm('A tárolt közös bot parancslistája és előtagja felülírja a mentett piszkozat e két részét. A többi piszkozatbeállítás és az éles kiadások változatlanok maradnak. Folytatod?'))return;
    const selected=comparison,before=editor.value;busy=true;sync();
    try{
      const data=await api('restore-managed-commands',{confirm:true,expectedDraftRevision:selected.draftRevision,expectedActivationVersion:selected.activationVersion,expectedReleaseDraftRevision:selected.releaseDraftRevision});
      if(!data||data.scope!=='managed-command-release'||data.revision!==selected.draftRevision+1||data.activationVersion!==selected.activationVersion||data.releaseDraftRevision!==selected.releaseDraftRevision||!data.draft||!Array.isArray(data.draft.commands)||!Array.isArray(data.draft.timers)||typeof data.draft.prefix!=='string')throw Error('A visszaállítás eredménye nem ellenőrizhető. Töltsd újra a mentett állapotot.');
      const localChanged=editor.value!==before;
      revision=data.revision;snapshot=format(data.draft);state={...state,draftRevision:revision,draft:data.draft};
      if(!localChanged){editor.value=snapshot;clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();}
      clearModerationSample('A mentett piszkozat változott. Kérj új mintát.');clearHistory('A parancsok az új mentett piszkozatban vannak: '+revision+'. Az éles kiadások változatlanok.'+(localChanged?' A közben módosított helyi szerkesztéseid megmaradtak.':''));
      render();emit();notice($('tenant-history-summary').textContent);
    }catch(e){clearHistory(e.message+' Kérj új összehasonlítást.');notice(e.message,true);}finally{busy=false;sync();}
  });
  simulatorUi=window.mountChatbotSimulator?.(document,{ids:['tenant-sim-message','tenant-sim-role','tenant-sim-live','tenant-simulate','tenant-sim-result','draft'],context:()=>loaded&&!busy&&!workspaceSuspended?{revision,snapshot:editor.value}:null,readDraft,simulate:body=>api('simulate',body),notify:notice})??null;
  const callback=new URL(location.href).searchParams;
  if(callback.get('provider')==='twitch'&&callback.has('status')){
    const result=callback.get('status');const labels={connected:'A Twitch engedélyezési folyamat visszatért. A saját mentett kapcsolatot ellenőrizzük.',denied:'A Twitch engedélyezése elutasítva.',invalid:'Az engedélyezés nem igazolható.',error:'A Twitch csatlakoztatása nem sikerült.', 'permission-mismatch':'A megadott engedélyek nem egyeznek a kéréssel.','account-mismatch':'A Twitch-fiók nem egyezik az elvárt streamerfiókkal.','permission-reduction':'A meglévő jogosultságokat meg kell őrizni.'};
    if(Object.hasOwn(labels,result)){const p=element('p',labels[result]);p.setAttribute('role','status');$('tenant-channel-state').before(p);}history.replaceState(null,'','/admin/chatbot#tenant-channel');
  }
  document.addEventListener('managed-command-state',e=>{const d=e.detail;commandCompatibility=loaded&&d?.available===true&&Number.isSafeInteger(d.draftRevision)?{draftRevision:d.draftRevision,queueBlocked:d.eligibilityCode==='unsupported_draft'&&Array.isArray(d.issues)&&d.issues.slice(0,350).some(i=>i?.kind==='command'&&Array.isArray(i.reasons)&&i.reasons.includes('community_queue_not_ready'))}:null;sync();});
  import('/admin-chatbot-arguments.js?v=15-portable-v4').then(m=>{if(typeof m.mountCommandArgumentEditor==='function'){commandArgumentUi=m;if(loaded){render();sync();}}}).catch(()=>{});
  import('/admin-chatbot-presets.js?v=4-session').then(m=>{starterUi=m.mountTwitchStarter(document,{context:()=>loaded&&!busy&&!workspaceSuspended&&commandEditable?{revision,snapshot:editor.value}:null,apply:updateDraft,notify:notice});starterUi.sync();}).catch(()=>{$('twitch-starter-status').textContent='Az alapcsomag nem érhető el.';});
  import('/admin-chatbot-community.js?v=9-community-review').then(m=>{const context=()=>loaded&&!busy&&!workspaceSuspended&&commandEditable?{revision,snapshot:editor.value}:null;const queue=m.mountCommunityQueueAuthoring(document,{context,readTargets:()=>api('community-queue-targets'),readLifecycle:()=>api('community-queue-lifecycle'),writeLifecycle:body=>api('community-queue-lifecycle',body),readMaintenance:()=>api('community-queue-maintenance'),writeMaintenance:body=>api('community-queue-maintenance',body),apply:updateDraft,notify:notice});const giveaway=m.mountCommunityQueueAuthoring(document,{kind:'giveaway',context,readTargets:()=>api('community-giveaway-targets'),apply:updateDraft,notify:notice});const quiz=m.mountQuizCommandAuthoring(document,{context,apply:updateDraft,notify:notice});const poll=m.mountPollCommandAuthoring(document,{context,apply:updateDraft,notify:notice});const mediaRequest=m.mountMediaRequestCommandAuthoring(document,{context,apply:updateDraft,notify:notice});communityQueueUi={sync(){queue.sync();giveaway.sync();quiz.sync();poll.sync();mediaRequest.sync();},invalidate(message){queue.invalidate(message);giveaway.invalidate(message);quiz.invalidate(message);poll.invalidate(message);mediaRequest.invalidate(message);}};communityQueueUi.sync();}).catch(()=>{});
  configureModForm();sync();void load();
})();
