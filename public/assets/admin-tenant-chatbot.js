/* No tenant ID, browser storage, Twitch credentials or cross-origin fetches.
 * Every operation is relative to the verified current tenant host. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const status=$('status'),editor=$('draft'),indicator=$('draft-indicator');
  const maxRevision=2147483647;
  let workspaceSuspended=false;
  let loaded=false,busy=false,revision=0,snapshot='',state=null,editing=null,comparison=null,faqEdit=null,faqEditable=false,loyaltyEditable=false,modEditable=false,modSwitchAllowed=false,modEdit=null,timerEdit=null,timerEditable=false;
  const notice=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
  const format=value=>JSON.stringify(value,null,2);
  const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=maxRevision;
  const dirty=()=>!loaded||editor.value!==snapshot;
  const channelRedirect=new URL('/api/integrations/twitch/callback',location.origin).href;
  const codes={disabled:'A közös bot még nincs engedélyezve.',operator_unconfigured:'A közös bot üzemeltetői engedélye hiányos.',tenant_disconnected:'A csatorna még nincs csatlakoztatva.',tenant_scope_missing:'A csatornaengedély (channel:bot) hiányzik.',tenant_token_expired:'Új Twitch-engedélyezés vagy ellenőrzés szükséges.',distinct_account_required:'A streamerfiók nem lehet azonos a központi botfiókkal.',private_bot_connected:'A munkaterületen a külön botfiók módja ütközik. Üzemeltetői ellenőrzés szükséges.',subscription_exists:'Ütköző, külön bothoz tartozó eseménykapcsolat. Üzemeltetői ellenőrzés szükséges.',verification_required:'A Twitch-engedélyek külön ellenőrizhetők.',operator_grant_invalid:'A központi bot üzemeltetői engedélye nem érvényes.',tenant_grant_invalid:'A csatornaengedély nem érvényes.',connection_changed:'A kapcsolat megváltozott. Töltsd újra az állapotot.',provider_unavailable:'A Twitch jelenleg nem elérhető.',storage_unavailable:'A tárolt állapot nem érhető el.',grants_verified:'A Twitch igazolta az engedélyeket. Ez nem aktiválás.'};
  const responseErrors=value=>{
    const issues=Array.isArray(value?.errors)?value.errors.slice(0,12).map(e=>typeof e==='string'?e:typeof e?.code==='string'?e.code+(typeof e.path==='string'?' ('+e.path+')':''):'Érvénytelen mező'):[];
    return issues.length?'Ellenőrizd a piszkozatot: '+issues.join(', '):['REVISION_CONFLICT','CHATBOT_MANAGED_REVISION_CONFLICT'].includes(value?.error?.code)?'A piszkozat vagy a jogosultság időközben változott. Újratöltés előtt másold ki a helyi változtatásokat.':['SITE_ACCESS_DENIED','CHATBOT_MANAGED_HISTORY_DENIED'].includes(value?.error?.code)?'A munkaterület jogosultsága megváltozott.':value?.error?.code==='CHATBOT_MANAGED_RESTORE_INCOMPATIBLE'?'A tárolt parancsok nem illeszkednek a jelenlegi piszkozat többi beállításához. Azok változatlanok.':value?.error?.code==='CHATBOT_MANAGED_SNAPSHOT_INVALID'?'A tárolt parancskiadás nem ellenőrizhető.':'A művelet nem érhető el.';
  };
  async function api(action,body){
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    const r=await fetch('/api/admin/chatbot/'+action,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    if(r.status===401){invalidateWorkspace();location.replace('/admin/login');throw Error('A munkamenet lejárt.');}
    const j=await r.json().catch(()=>null);
    if(workspaceSuspended)throw Error('A munkaterületet újra ellenőrizni kell.');
    if(!r.ok||j?.ok!==true){if(r.status===403&&['SITE_ACCESS_DENIED','FORBIDDEN','SITE_FEATURE_UNAVAILABLE','UNAUTHORIZED'].includes(j?.error?.code))invalidateWorkspace();throw Error(responseErrors(j));}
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
    for(const id of ['save','tenant-prefix','draft','tenant-add-command','tenant-simulate'])$(id).disabled=!loaded||busy;
    $('reload').disabled=busy;
    $('tenant-compare-commands').disabled=!loaded||busy;
    syncFaqForm();
    for(const kind of ['command','faq','timer'])for(const suffix of ['search','filter'])$('tenant-'+kind+'-'+suffix).disabled=!loaded||busy;
    for(const id of ['tenant-timer-message','tenant-timer-minutes','tenant-timer-live','tenant-add-timer','tenant-cancel-timer'])$(id).disabled=!loaded||busy||!timerEditable;
    for(const id of ['tenant-loyalty-enabled','tenant-loyalty-award','tenant-loyalty-cap','tenant-loyalty-interval','tenant-loyalty-apply'])$(id).disabled=!loaded||busy||!loyaltyEditable;
    syncModeration();
    const pointsAvailable=loaded&&state?.managedPointsReadAvailable===true;
    $('tenant-points-form').hidden=!pointsAvailable;
    for(const id of ['tenant-points-user','tenant-points-read','tenant-points-clear'])$(id).disabled=!pointsAvailable||busy;
    $('tenant-restore-commands').disabled=!loaded||busy||dirty()||comparison?.canRestore!==true||comparison.draftRevision!==revision;
    const verified=loaded&&state?.tenantOAuthRedirectConfigured===true&&state?.tenantOAuthRedirect===channelRedirect;
    const expansion=verified&&state?.tenantOAuthScopeExpansionSupported===true;
    $('tenant-connect').hidden=!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect').disabled=busy||!expansion||state?.moderatorScopeRecorded===true;
    $('tenant-connect-moderator').hidden=!expansion;
    $('tenant-connect-moderator').disabled=busy||!expansion;
    $('tenant-verify').disabled=busy||!loaded||state?.managedBot?.code!=='verification_required';
    for(const b of document.querySelectorAll('#tenant-command-list button,#tenant-timer-list button,#tenant-faq-list button,#tenant-mod-list button,#tenant-command-form input,#tenant-command-form textarea'))b.disabled=busy||!loaded;
  }
  const element=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
  const button=(label,fn)=>{const b=element('button',label);b.type='button';b.addEventListener('click',()=>{if(busy||!loaded)return;try{fn();}catch(e){notice(e.message,true);}});return b;};
  const pointsPrompt='Írd be a saját munkaterületeden vizsgálandó néző Twitch-azonosítóját.';
  function clearPoints(message=pointsPrompt,clearInput=false){
    $('tenant-points-results').replaceChildren();$('tenant-points-summary').textContent=message;
    if(clearInput)$('tenant-points-user').value='';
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
    clearPoints(data.known?'Tárolt egyenleg: '+data.balance+' virtuális pont.':'Nincs tárolt pontegyenleg ennél a nézőnél ebben a munkaterületben.');
    if(!data.known)return;
    const card=element('article');card.className='bot-card';card.append(element('strong','Utolsó '+rows.length+' pontmozgás'),...rows);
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
    if(data.restoreBlocker==='incompatible-draft')results.append(element('p','A visszaállítás ütközne a jelenlegi piszkozat többi beállításával. Szerkeszd az érintett hivatkozásokat előbb.'));
    if(data.restoreBlocker==='revision-limit')results.append(element('p','A piszkozat verziókorlátja elérve.'));
    if(data.draftRevision!==revision)results.append(element('p','A saját mentett piszkozat időközben változott. Újratöltés szükséges.'));
    else if(dirty())results.append(element('p','A helyi, nem mentett szerkesztések nem részei az összehasonlításnak. A visszaállításhoz előbb ments vagy töltsd újra a piszkozatot.'));
  }
  function updateDraft(d){editor.value=format(d);render();sync();}
  function mutate(kind,id,fn){const d=readDraft(),rows=d[kind],index=rows.findIndex(x=>x?.id===id);if(index<0||rows.filter(x=>x?.id===id).length!==1)throw Error('A tétel megváltozott. Ellenőrizd a piszkozatot.');fn(rows,index);updateDraft(d);}
  function clearEdit(){editing=null;$('tenant-command-form').reset();$('tenant-command-form-title').textContent='Új szöveges parancs';$('tenant-cancel-command').hidden=true;$('tenant-add-command').textContent='Hozzáadás a piszkozathoz';}
  function remove(kind,id){if(!window.confirm('Eltávolítod a tételt a piszkozatból? A mentett és éles kiadás ettől még nem változik.'))return;if(kind==='commands'&&editing===id)clearEdit();if(kind==='timers'&&timerEdit?.id===id)clearTimerEdit();mutate(kind,id,(rows,i)=>rows.splice(i,1));}
  function editCommand(id){const c=readDraft().commands.find(x=>x?.id===id);if(!c||typeof c.template!=='string'||c.actionRef||c.template.length>500)throw Error('Ezt a haladó parancsot a teljes JSON-konfigurációban szerkeszd.');editing=id;$('tenant-command-form-title').textContent='Szöveges parancs szerkesztése';$('tenant-command-trigger').value=c.trigger;$('tenant-command-template').value=c.template;$('tenant-add-command').textContent='Módosítás a piszkozatban';$('tenant-cancel-command').hidden=false;$('tenant-command-trigger').focus();}
  const exactKeys=(value,required,allowed=required)=>value&&typeof value==='object'&&!Array.isArray(value)&&required.every(k=>Object.hasOwn(value,k))&&Object.keys(value).every(k=>allowed.includes(k));
  const validFlowId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,123}$/.test(id);
  function keywordValue(raw){
    if(typeof raw!=='string'||raw.length>256||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;
    const value=raw.trim().normalize('NFC').toLowerCase().normalize('NFC');
    return [...value].length<=40&&/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(value)&&! /[_-]$/u.test(value)?value:null;
  }
  function literalFaqText(raw){
    if(typeof raw!=='string'||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;
    const text=raw.normalize('NFC').trim();return text&&[...text].length<=500&&!text.startsWith('/')?text:null;
  }
  const faqRoles={'role.owner':'Csatornatulajdonos','role.moderator':'Moderátor','role.vip':'VIP','role.subscriber':'Feliratkozó'};
  function faqLeaf(node){
    if(exactKeys(node,['id','kind'])&&validFlowId(node.id)&&node.kind==='stop')return {id:node.id,kind:'stop',message:''};
    if(exactKeys(node,['id','kind','action'])&&validFlowId(node.id)&&node.kind==='action'&&exactKeys(node.action,['kind','text'])&&node.action.kind==='chat.reply'&&literalFaqText(node.action.text))return {id:node.id,kind:'reply',message:node.action.text};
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
    if(exactKeys(root,['id','kind','variable','operator','value'])&&root.kind==='condition'&&typeof root.variable==='string'&&Object.hasOwn(faqRoles,root.variable)&&root.operator==='eq'&&typeof root.value==='boolean')condition={mode:'role',role:root.variable,roleValue:root.value};
    else if(exactKeys(root,['id','kind','percent'])&&root.kind==='chance'&&Number.isSafeInteger(root.percent)&&root.percent>=0&&root.percent<=100)condition={mode:'chance',chance:root.percent};
    else return null;
    if(!flow.edges.every(e=>exactKeys(e,['from','to','when'])&&e.from===root.id&&e.to!==root.id&&['true','false'].includes(e.when)))return null;
    const trueEdge=flow.edges.find(e=>e.when==='true'),falseEdge=flow.edges.find(e=>e.when==='false');if(!trueEdge||!falseEdge||trueEdge.to===falseEdge.to)return null;
    const yes=faqLeaf(flow.nodes.find(n=>n.id===trueEdge.to)),no=faqLeaf(flow.nodes.find(n=>n.id===falseEdge.to));
    return yes&&no&&(yes.kind==='reply'||no.kind==='reply')?{...condition,keyword,yes,no}:null;
  }
  function syncFaqForm(){
    const active=loaded&&!busy&&faqEditable,mode=$('tenant-faq-kind').value,graph=mode==='role'||mode==='chance';
    $('tenant-faq-kind').disabled=!active||faqEdit!==null;
    for(const id of ['tenant-faq-keyword','tenant-faq-enabled','tenant-faq-apply','tenant-faq-cancel'])$(id).disabled=!active;
    $('tenant-faq-literal').hidden=mode!=='literal';$('tenant-faq-message').disabled=!active||mode!=='literal';$('tenant-faq-message').required=mode==='literal';
    $('tenant-faq-role-wrap').hidden=mode!=='role';$('tenant-faq-role').disabled=!active||mode!=='role';$('tenant-faq-role-value').disabled=!active||mode!=='role';
    $('tenant-faq-chance-wrap').hidden=mode!=='chance';$('tenant-faq-chance').disabled=!active||mode!=='chance';$('tenant-faq-chance').required=mode==='chance';$('tenant-faq-branches').hidden=!graph;
    for(const branch of ['yes','no']){
      const kind=$('tenant-faq-'+branch+'-kind'),message=$('tenant-faq-'+branch+'-message'),reply=graph&&kind.value==='reply';
      kind.disabled=!active||!graph;message.disabled=!active||!reply;message.required=reply;$('tenant-faq-'+branch+'-wrap').hidden=!reply;
    }
  }
  function faqFormCondition(mode){
    if(mode==='role'){
      const role=$('tenant-faq-role').value,value=$('tenant-faq-role-value').value;
      if(!Object.hasOwn(faqRoles,role)||!['true','false'].includes(value))throw Error('Érvényes szerepkörfeltétel szükséges.');return {kind:'condition',variable:role,operator:'eq',value:value==='true'};
    }
    if(mode==='chance'){
      const raw=$('tenant-faq-chance').value,percent=Number(raw);if(!raw||!Number.isSafeInteger(percent)||percent<0||percent>100)throw Error('Az esély egész szám legyen 0 és 100 között.');return {kind:'chance',percent};
    }
    throw Error('Ismeretlen feltétel.');
  }
  function faqFormLeaf(branch,id){
    const kind=$('tenant-faq-'+branch+'-kind').value;if(kind==='stop')return {id,kind:'stop'};
    const text=literalFaqText($('tenant-faq-'+branch+'-message').value);if(kind!=='reply'||!text)throw Error('A válaszágban változó nélküli, 1–500 karakteres szöveg szükséges, tiltott vezérlőkarakter és slash-parancs nélkül.');
    return {id,kind:'action',action:{kind:'chat.reply',text}};
  }
  function buildFaqForm(mode,existing=null){
    if(existing&&existing.mode!==mode)throw Error('Szerkesztéskor a folyamat típusa nem módosítható.');
    if(mode==='literal'){
      const text=literalFaqText($('tenant-faq-message').value);if(!text)throw Error('Változó nélküli, 1–500 karakteres szöveges válasz szükséges, tiltott karakterek nélkül.');
      return {literal:{kind:'action',action:{kind:'chat.reply',text}}};
    }
    const condition=faqFormCondition(mode),yes=faqFormLeaf('yes',existing?.yes.id??crypto.randomUUID()),no=faqFormLeaf('no',existing?.no.id??crypto.randomUUID());
    if(yes.kind==='stop'&&no.kind==='stop')throw Error('Legalább az egyik ágnak szöveges választ kell adnia.');
    return {condition,yes,no};
  }
  function uniqueFlows(d){return Array.isArray(d.flows)&&d.flows.length<=20&&d.flows.every(f=>f&&typeof f==='object'&&typeof f.id==='string')&&new Set(d.flows.map(f=>f.id)).size===d.flows.length;}
  function clearFaqEdit(){faqEdit=null;$('tenant-faq-form').reset();$('tenant-faq-form-title').textContent='Új egyszerű GYIK-folyamat';$('tenant-faq-apply').textContent='Hozzáadás a piszkozathoz';$('tenant-faq-cancel').hidden=true;syncFaqForm();}
  function findFaq(d,id){if(!uniqueFlows(d))throw Error('A folyamatlista nem ellenőrizhető.');const index=d.flows.findIndex(f=>f.id===id);if(index<0||!simpleFaq(d.flows[index]))throw Error('A GYIK megváltozott, vagy haladó folyamat.');return index;}
  function keywordCollision(d,id,keyword){return d.flows.some(f=>f.id!==id&&f.enabled===true&&f.trigger?.kind==='chat.keyword'&&keywordValue(f.trigger.reference)===keyword);}
  function editFaq(id){
    const d=readDraft(),flow=d.flows[findFaq(d,id)],entry=simpleFaq(flow);faqEdit={id,snapshot:format(flow)};
    $('tenant-faq-form-title').textContent='Egyszerű GYIK-folyamat szerkesztése';$('tenant-faq-keyword').value=entry.keyword;$('tenant-faq-kind').value=entry.mode;$('tenant-faq-enabled').value=String(flow.enabled);
    if(entry.mode==='literal')$('tenant-faq-message').value=entry.message;
    else{
      if(entry.mode==='role'){$('tenant-faq-role').value=entry.role;$('tenant-faq-role-value').value=String(entry.roleValue);}else $('tenant-faq-chance').value=String(entry.chance);
      for(const branch of ['yes','no']){$('tenant-faq-'+branch+'-kind').value=entry[branch].kind;$('tenant-faq-'+branch+'-message').value=entry[branch].message;}
    }
    $('tenant-faq-apply').textContent='Módosítás a piszkozatban';$('tenant-faq-cancel').hidden=false;syncFaqForm();$('tenant-faq-keyword').focus();
  }
  function toggleFaq(id){
    const d=readDraft(),flow=d.flows[findFaq(d,id)],entry=simpleFaq(flow);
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
    for(const kind of ['command','faq','timer']){$('tenant-'+kind+'-search').value='';$('tenant-'+kind+'-filter').value='all';$('tenant-'+kind+'-count').textContent='';}
  }
  function renderFaq(d){
    const list=$('tenant-faq-list');list.replaceChildren();faqEditable=uniqueFlows(d);
    if(!faqEditable){$('tenant-faq-count').textContent='';list.textContent='A folyamatlista nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';clearFaqEdit();return;}
    if(faqEdit&&!d.flows.some(f=>f.id===faqEdit.id&&format(f)===faqEdit.snapshot))clearFaqEdit();
    let shown=0;
    for(const [index,f] of d.flows.entries()){
      const entry=simpleFaq(f);
      if(!matches('faq',f,[f.id,f.trigger?.reference,entry?.keyword,entry?.message,entry?.yes?.message,entry?.no?.message,faqRoles[entry?.role],entry?.mode]))continue;
      shown++;const card=element('article');card.className='bot-card';
      if(!entry){card.append(element('strong',(index+1)+'. Haladó folyamat · '+f.id),element('p','Csak a teljes JSON-konfigurációban szerkeszthető. A sorrend és beállítások változatlanok.'));}
      else{
        const actions=element('div');actions.className='bot-actions';actions.append(button('Szerkesztés',()=>editFaq(f.id)),button(f.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>toggleFaq(f.id)),button('Eltávolítás',()=>removeFaq(f.id)));
        card.append(element('strong',(index+1)+'. '+entry.keyword));
        if(entry.mode==='literal')card.append(element('p',entry.message));
        else{
          card.append(element('p',entry.mode==='role'?'Szerepkör: '+faqRoles[entry.role]+' · '+(entry.roleValue?'rendelkezik vele':'nem rendelkezik vele'):'Igaz ág esélye: '+entry.chance+'%'));
          for(const [branch,label] of [['yes','Igaz ág'],['no','Hamis ág']])card.append(element('p',label+': '+(entry[branch].kind==='reply'?entry[branch].message:'Leállítás, nincs válasz')));
        }
        card.append(element('p',f.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban'),actions);
      }
      list.append(card);
    }
    showCount('faq',shown,d.flows.length,'Még nincs GYIK vagy más folyamat.');
  }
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
    link:{label:'Nem engedélyezett linkek',fields:[['minLinks','Nem engedélyezett linkek száma legalább',1,20,1]]}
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
  function moderationPolicy(d){
    const m=d.moderation;
    if(!exactKeys(m,['mode','allowUserIds','rules'])||!['dry-run','enforce'].includes(m.mode)||!uniqueBounded(m.allowUserIds,200,moderationUserId)||!Array.isArray(m.rules)||m.rules.length>32||!m.rules.every(r=>r&&moderationRuleId(r.id)&&typeof r.kind==='string'&&typeof r.enabled==='boolean')||new Set(m.rules.map(r=>r.id)).size!==m.rules.length)return null;
    return m;
  }
  function simpleModerationRule(r){
    if(!r||!Object.hasOwn(modSpecs,r.kind))return null;
    const spec=modSpecs[r.kind],keys=['id','kind','enabled','exemptRoles','action','steps',...spec.fields.map(f=>f[0]),...(r.kind==='link'?['allowDomains','allowSubdomains']:[])];
    if(!exactKeys(r,keys)||!moderationRuleId(r.id)||typeof r.enabled!=='boolean'||!uniqueBounded(r.exemptRoles,5,x=>['broadcaster','moderator','vip','subscriber','regular'].includes(x))||!exactKeys(r.action,['kind'])||r.action.kind!=='warn'||!Array.isArray(r.steps)||r.steps.length!==0||!spec.fields.every(([key,,min,max])=>within(r[key],min,max)))return null;
    if(r.kind==='link'&&(!uniqueBounded(r.allowDomains,64,x=>moderationDomain(x)===x)||typeof r.allowSubdomains!=='boolean'))return null;
    return spec;
  }
  function modCurrent(){const d=readDraft(),m=moderationPolicy(d);if(!m||m.mode!=='dry-run')throw Error('Csak érvényes próbaüzemű piszkozat szerkeszthető.');return {d,m};}
  function modRule(m,id){const index=m.rules.findIndex(r=>r.id===id);if(index<0||!simpleModerationRule(m.rules[index]))throw Error('A szabály megváltozott, vagy haladó beállításokat tartalmaz.');return {rule:m.rules[index],index};}
  function configureModForm(rule=null){
    const kind=$('tenant-mod-kind').value,spec=Object.hasOwn(modSpecs,kind)?modSpecs[kind]:null;
    for(const [index,inputId,labelId] of [[0,'tenant-mod-threshold','tenant-mod-threshold-label'],[1,'tenant-mod-secondary','tenant-mod-secondary-label']]){
      const field=spec?.fields[index],input=$(inputId);$(labelId).textContent=field?field[1]:'Nem használt küszöb';input.min=field?String(field[2]):'';input.max=field?String(field[3]):'';input.value=field?String(rule?.[field[0]]??field[4]):'';
    }
    $('tenant-mod-secondary-wrap').hidden=!spec?.fields[1];$('tenant-mod-links').hidden=kind!=='link';$('tenant-mod-domains').value=rule?.kind==='link'?rule.allowDomains.join('\n'):'';$('tenant-mod-subdomains').value=String(rule?.kind==='link'&&rule.allowSubdomains===true);syncModeration();
  }
  function syncModeration(){
    const active=loaded&&!busy&&modEditable,kind=$('tenant-mod-kind').value,link=kind==='link',hasSecond=Object.hasOwn(modSpecs,kind)&&modSpecs[kind].fields.length>1;
    for(const id of ['tenant-mod-threshold','tenant-mod-enabled','tenant-mod-apply','tenant-mod-cancel','tenant-mod-allow-users','tenant-mod-allow-apply'])$(id).disabled=!active;
    $('tenant-mod-kind').disabled=!active||modEdit!==null;$('tenant-mod-secondary').disabled=!active||!hasSecond;$('tenant-mod-secondary').required=hasSecond;$('tenant-mod-domains').disabled=!active||!link;$('tenant-mod-subdomains').disabled=!active||!link;
    $('tenant-mod-dry-run').hidden=!modSwitchAllowed;$('tenant-mod-dry-run').disabled=!loaded||busy||!modSwitchAllowed;
  }
  function clearModEdit(){modEdit=null;$('tenant-mod-form').reset();$('tenant-mod-form-title').textContent='Új egyszerű megfigyelési szabály';$('tenant-mod-apply').textContent='Hozzáadás a piszkozathoz';$('tenant-mod-cancel').hidden=true;configureModForm();}
  function editModRule(id){
    const {m}=modCurrent(),{rule}=modRule(m,id);modEdit={id,snapshot:format(rule)};$('tenant-mod-kind').value=rule.kind;$('tenant-mod-enabled').value=String(rule.enabled);
    $('tenant-mod-form-title').textContent='Egyszerű szabály szerkesztése';$('tenant-mod-apply').textContent='Módosítás a piszkozatban';$('tenant-mod-cancel').hidden=false;configureModForm(rule);$('tenant-mod-threshold').focus();
  }
  function toggleModRule(id){const {d,m}=modCurrent(),{rule}=modRule(m,id);rule.enabled=!rule.enabled;if(modEdit?.id===id)clearModEdit();updateDraft(d);}
  function removeModRule(id){const {d,m}=modCurrent(),{index}=modRule(m,id);if(!window.confirm('Eltávolítod a megfigyelési szabályt a helyi piszkozatból? Az éles kiadás változatlan.'))return;m.rules.splice(index,1);if(modEdit?.id===id)clearModEdit();updateDraft(d);}
  function renderModeration(d){
    const list=$('tenant-mod-list'),summary=$('tenant-mod-summary'),m=moderationPolicy(d);list.replaceChildren();modEditable=m?.mode==='dry-run';modSwitchAllowed=m?.mode==='enforce';
    if(!m){summary.textContent='A moderációs konfiguráció nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';$('tenant-mod-allow-users').value='';clearModEdit();return;}
    if(modEdit&&(!modEditable||!m.rules.some(r=>r.id===modEdit.id&&format(r)===modEdit.snapshot)))clearModEdit();
    summary.textContent=modEditable?'Próbaüzem a helyi piszkozatban · '+m.rules.filter(r=>r.enabled).length+' engedélyezett megfigyelési szabály. Nem bizonyít éles működést.':'A piszkozat haladó, éles moderációs módot tartalmaz. A közös bot ezt nem támogatja; szerkesztés előtt válts kifejezetten próbaüzemre.';
    $('tenant-mod-allow-users').value=m.allowUserIds.join('\n');
    if(!m.rules.length)list.textContent='Még nincs megfigyelési szabály.';
    for(const [i,r] of m.rules.entries()){
      const spec=simpleModerationRule(r),card=element('article');card.className='bot-card';card.append(element('strong',(i+1)+'. '+(Object.hasOwn(modSpecs,r.kind)?modSpecs[r.kind].label:r.kind==='phrase'?'Kifejezés':'Haladó szabály')),element('p',r.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban'));
      if(!spec)card.append(element('p','Haladó szabály · a teljes JSON-konfigurációban szerkeszthető, itt változatlan marad.'));
      else{
        for(const [key,label] of spec.fields)card.append(element('p',label+': '+r[key]));
        if(r.kind==='link')card.append(element('p','Megengedett hostnevek: '+(r.allowDomains.join(', ')||'nincs')+' · Aldomainek: '+(r.allowSubdomains?'igen':'nem')));
        card.append(element('p','Csak helyi figyelmeztetési javaslat · további szerepkör-kivételek: '+(r.exemptRoles.join(', ')||'nincs')));
        if(modEditable){const actions=element('div');actions.className='bot-actions';actions.append(button('Szerkesztés',()=>editModRule(r.id)),button(r.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>toggleModRule(r.id)),button('Eltávolítás',()=>removeModRule(r.id)));card.append(actions);}
      }
      list.append(card);
    }
  }
  const timerLiveLabels={always:'Mindig','live-only':'Csak élő adásban','offline-only':'Csak offline'};
  const validTimerId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(id);
  function uniqueTimers(d){return d.timers.length<=30&&d.timers.every(t=>t&&validTimerId(t.id)&&typeof t.enabled==='boolean')&&new Set(d.timers.map(t=>t.id)).size===d.timers.length;}
  function timerMessage(raw,live){
    if(typeof raw!=='string'||raw.length>2000||/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(raw))return null;
    const value=raw.normalize('NFC').trim();if(!value||value.length>500||value.startsWith('/'))return null;
    // Match only the three stream variables admitted by the managed timer
    // renderer. No viewer placeholders, actions or arbitrary expressions.
    let count=0,pos=0;
    while(pos<value.length){
      const start=value.indexOf('{{',pos),stray=value.indexOf('}}',pos);
      if(stray!==-1&&(start===-1||stray<start))return null;
      if(start===-1)break;
      const end=value.indexOf('}}',start+2);
      if(end===-1||!['stream.game','stream.uptime','stream.uptime_human'].includes(value.slice(start+2,end).trim())||++count>24||live==='offline-only')return null;
      pos=end+2;
    }
    return value;
  }
  // The exact interval/text projection edits only 3 fields; the original
  // schedule anchor, rotation identity/weight/mode and advanced guards remain.
  // Never approximate a calendar timer, mixed rotation, command or unsupported template.
  function simpleTimer(t){
    const s=t?.schedule,r=t?.rotation,item=r?.items?.[0],live=t?.livePolicy??'always';
    if(!t||!exactKeys(s,['kind','anchorAt','intervalSeconds'])||s.kind!=='interval'||!Number.isSafeInteger(s.anchorAt)||s.anchorAt<Date.UTC(2000,0,1)||s.anchorAt>=Date.UTC(2101,0,1)||!Number.isInteger(s.intervalSeconds/60)||s.intervalSeconds<60||s.intervalSeconds>604800||!Object.hasOwn(timerLiveLabels,live))return null;
    if(!exactKeys(r,['mode','items'])||!['sequential','random','weighted'].includes(r.mode)||!Array.isArray(r.items)||r.items.length!==1||!exactKeys(item,['id','kind','value'],['id','kind','value','weight'])||!validTimerId(item.id)||item.kind!=='text'||!timerMessage(item.value,live)||!Number.isInteger(item.weight??1)||(item.weight??1)<1||(item.weight??1)>100||r.mode!=='weighted'&&(item.weight??1)!==1)return null;
    return {minutes:s.intervalSeconds/60,message:item.value,live};
  }
  function clearTimerEdit(){timerEdit=null;$('tenant-timer-form').reset();$('tenant-timer-form-title').textContent='Új ismétlődő szöveges időzítő';$('tenant-add-timer').textContent='Időzítő a piszkozathoz';$('tenant-cancel-timer').hidden=true;}
  function timerCurrent(id){
    const d=readDraft();if(!uniqueTimers(d))throw Error('Az időzítőlista nem ellenőrizhető.');
    const timer=d.timers.find(t=>t.id===id),projection=simpleTimer(timer);if(!projection)throw Error('A haladó időzítő a teljes JSON-konfigurációban szerkeszthető.');
    return {d,timer,projection};
  }
  function editTimer(id){
    const {timer,projection}=timerCurrent(id);timerEdit={id,snapshot:format(timer)};
    $('tenant-timer-form-title').textContent='Időzítő szerkesztése';$('tenant-timer-message').value=projection.message;$('tenant-timer-minutes').value=String(projection.minutes);$('tenant-timer-live').value=projection.live;
    $('tenant-add-timer').textContent='Módosítás a piszkozatban';$('tenant-cancel-timer').hidden=false;$('tenant-timer-message').focus();
  }
  function duplicateTimer(id){
    const {d,timer}=timerCurrent(id);if(d.timers.length>=30)throw Error('Az időzítők száma elérte a megengedett korlátot.');
    const newId=crypto.randomUUID(),itemId=crypto.randomUUID();
    if(d.timers.some(t=>t.id===newId||t.rotation?.items?.some(item=>item?.id===itemId)))throw Error('Az új azonosító ütközik. Próbáld újra.');
    d.timers.push({...timer,id:newId,enabled:false,rotation:{...timer.rotation,items:timer.rotation.items.map(item=>({...item,id:itemId}))}});
    updateDraft(d);notice('Letiltott időzítőmásolat a helyi piszkozatban. A mentett és éles kiadás változatlan.');
  }
  function renderCommands(d){
    const list=$('tenant-command-list');list.replaceChildren();let shown=0;
    for(const c of d.commands.slice(0,200)){
      if(!c||typeof c.id!=='string'||typeof c.trigger!=='string'||!matches('command',c,[c.id,c.trigger,d.prefix+c.trigger,c.template,...(Array.isArray(c.aliases)?c.aliases:[])]))continue;
      shown++;const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';
      actions.append(button('Szerkesztés',()=>editCommand(c.id)),button(c.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('commands',c.id,(rows,i)=>{rows[i].enabled=!rows[i].enabled;})),button('Eltávolítás',()=>remove('commands',c.id)));
      card.append(element('strong',d.prefix+c.trigger+(c.enabled?'':' · letiltva')),element('p',typeof c.template==='string'?c.template:'Haladó művelet'),actions);list.append(card);
    }
    showCount('command',shown,d.commands.length,'Még nincs parancs.');
  }
  function renderTimers(d){
    const list=$('tenant-timer-list');list.replaceChildren();timerEditable=uniqueTimers(d);
    if(!timerEditable){$('tenant-timer-count').textContent='';list.textContent='Az időzítőlista nem ellenőrizhető. Ellenőrizd a teljes JSON-konfigurációt.';clearTimerEdit();return;}
    if(timerEdit&&!d.timers.some(t=>t.id===timerEdit.id&&format(t)===timerEdit.snapshot))clearTimerEdit();
    let shown=0;
    for(const timer of d.timers){
      const liveLabel=Object.hasOwn(timerLiveLabels,timer.livePolicy)?timerLiveLabels[timer.livePolicy]:'Mindig',items=Array.isArray(timer.rotation?.items)?timer.rotation.items:[];
      if(!matches('timer',timer,[timer.id,liveLabel,...items.map(i=>i?.value)]))continue;
      shown++;const card=element('article');card.className='bot-card';const actions=element('div');actions.className='bot-actions';
      if(simpleTimer(timer))actions.append(button('Szerkesztés',()=>editTimer(timer.id)),button('Másolás letiltva',()=>duplicateTimer(timer.id)));
      else card.append(element('p','Haladó időzítő · a teljes JSON-konfigurációban szerkeszthető.'));
      actions.append(button(timer.enabled?'Letiltás a piszkozatban':'Engedélyezés a piszkozatban',()=>mutate('timers',timer.id,(rows,i)=>{rows[i].enabled=!rows[i].enabled;})),button('Eltávolítás',()=>remove('timers',timer.id)));
      const item=items[0];card.append(element('strong',timer.schedule?.kind==='interval'&&Number.isFinite(timer.schedule.intervalSeconds)?'Ismétlés: '+timer.schedule.intervalSeconds/60+' perc':'Haladó időzítő'),element('p',typeof item?.value==='string'?item.value:'Haladó üzenetsor'),element('p',liveLabel+' · '+(timer.enabled?'Engedélyezett a piszkozatban':'Letiltva a piszkozatban')),actions);list.append(card);
    }
    showCount('timer',shown,d.timers.length,'Még nincs időzítő.');
  }
  function render(){
    let d;try{d=readDraft();}catch(e){for(const kind of ['command','timer','faq']){$('tenant-'+kind+'-list').textContent=e.message;$('tenant-'+kind+'-count').textContent='';}$('tenant-loyalty-summary').textContent=e.message;$('tenant-mod-list').replaceChildren();$('tenant-mod-summary').textContent=e.message;$('tenant-mod-allow-users').value='';faqEditable=loyaltyEditable=modEditable=modSwitchAllowed=timerEditable=false;clearTimerEdit();clearModEdit();return;}
    renderFaq(d);renderLoyalty(d);renderModeration(d);renderCommands(d);renderTimers(d);$('tenant-prefix').value=d.prefix;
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
    loaded=false;state=null;revision=0;snapshot='';editor.value='';faqEditable=loyaltyEditable=modEditable=modSwitchAllowed=timerEditable=false;
    clearSearch();clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();$('tenant-mod-allow-form').reset();$('tenant-loyalty-form').reset();
    $('tenant-prefix').value='';$('tenant-sim-message').value='';$('tenant-sim-result').textContent='Nincs igazolt szimuláció.';
    for(const id of ['tenant-command-list','tenant-timer-list','tenant-faq-list','tenant-mod-list'])$(id).replaceChildren();
    $('tenant-loyalty-summary').textContent=$('tenant-mod-summary').textContent='A jogosultság nem igazolható.';
    clearHistory('A jogosultság nem igazolható.');clearPoints('A jogosultság nem igazolható.',true);renderConnection();sync();
  }
  async function load(){
    if(busy)return;if(loaded&&dirty()&&!window.confirm('A helyi, nem mentett változtatások elvesznek. Újratöltöd a mentett piszkozatot?'))return;
    clearHistory();clearPoints('A pontnapló elérhetőségének ellenőrzése…',true);busy=true;sync();notice('A saját munkaterület állapotának lekérése…');
    try{const d=await api('status');if(!d||!integer(d.draftRevision)||!d.draft||typeof d.tenantOAuthRedirectConfigured!=='boolean')throw Error('A munkaterület állapota nem igazolható.');revision=d.draftRevision;state=d;clearPoints(d.managedPointsReadAvailable===true?pointsPrompt:'A saját pontnapló lekérése még nem érhető el.');snapshot=format(d.draft);editor.value=snapshot;readDraft();loaded=true;clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();renderConnection();emit();notice('A saját munkaterület mentett állapota betöltve.');}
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
  editor.addEventListener('input',()=>{clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();sync();});
  $('tenant-prefix').addEventListener('change',()=>{if(busy||!loaded)return;try{const d=readDraft();d.prefix=$('tenant-prefix').value;updateDraft(d);}catch(e){notice(e.message,true);}});
  $('tenant-command-form').addEventListener('submit',e=>{e.preventDefault();if(busy||!loaded)return;try{const d=readDraft(),trigger=$('tenant-command-trigger').value.trim(),template=$('tenant-command-template').value;if(editing){const c=d.commands.find(x=>x?.id===editing);if(!c||typeof c.template!=='string'||c.actionRef)throw Error('A tétel megváltozott.');c.trigger=trigger;c.template=template;}else{if(d.commands.length>=200)throw Error('A parancsok száma elérte a megengedett korlátot.');d.commands.push({id:crypto.randomUUID(),trigger,template,enabled:true,globalCooldownSeconds:30,userCooldownSeconds:30});}clearEdit();updateDraft(d);notice('Parancs a helyi piszkozatban. A mentés és az aktiválás külön lépés.');}catch(e){notice(e.message,true);}});
  $('tenant-cancel-command').addEventListener('click',clearEdit);
  $('tenant-cancel-timer').addEventListener('click',clearTimerEdit);
  $('tenant-timer-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!timerEditable)return;
    try{
      const d=readDraft(),minutes=Number($('tenant-timer-minutes').value),live=$('tenant-timer-live').value,message=timerMessage($('tenant-timer-message').value,live);
      if(!uniqueTimers(d)||!Number.isInteger(minutes)||minutes<1||minutes>10080||!Object.hasOwn(timerLiveLabels,live)||!message)throw Error('Érvényes, egyetlen sorból álló üzenet és 1–10080 egész perc szükséges. Csak támogatott adásváltozók használhatók; slash-parancsok nem.');
      if(timerEdit){
        const current=d.timers.find(t=>t.id===timerEdit.id);
        if(!simpleTimer(current)||format(current)!==timerEdit.snapshot)throw Error('A szerkesztett időzítő időközben változott.');
        if(live==='offline-only'&&Array.isArray(current.gameIds)&&current.gameIds.length)throw Error('Játékkategóriához kötött időzítőnél az offline feltétel ütközik a meglévő haladó beállítással.');
        current.schedule.intervalSeconds=minutes*60;current.rotation.items[0].value=message;current.livePolicy=live;
      }else{
        if(d.timers.length>=30)throw Error('Az időzítők száma elérte a megengedett korlátot.');
        const id=crypto.randomUUID(),itemId=crypto.randomUUID();if(d.timers.some(t=>t.id===id||t.rotation?.items?.some(item=>item?.id===itemId)))throw Error('Az új azonosító ütközik. Próbáld újra.');
        d.timers.push({id,enabled:true,timezone:'UTC',schedule:{kind:'interval',anchorAt:Date.now(),intervalSeconds:minutes*60},livePolicy:live,rotation:{mode:'sequential',items:[{id:itemId,kind:'text',value:message,weight:1}]}});
      }
      clearTimerEdit();updateDraft(d);notice('Időzítő a helyi piszkozatban. Még nem küld üzenetet.');
    }catch(e){notice(e.message,true);}
  });
  for(const [kind,draw] of [['command',renderCommands],['faq',renderFaq],['timer',renderTimers]])for(const [suffix,event] of [['search','input'],['filter','change']])$('tenant-'+kind+'-'+suffix).addEventListener(event,()=>{if(!loaded||busy)return;try{draw(readDraft());sync();}catch(e){notice(e.message,true);}});
  $('reload').addEventListener('click',load);
  $('save').addEventListener('click',async()=>{if(busy||!loaded)return;if(!dirty()){notice('Nincs mentetlen módosítás.');return;}let draft;try{draft=readDraft();}catch(e){notice(e.message,true);return;}busy=true;sync();try{const r=await api('save',{revision,draft});if(!r?.draft||r.revision!==revision+1)throw Error('A mentés eredménye nem igazolható. Töltsd újra az állapotot.');revision=r.revision;snapshot=format(r.draft);editor.value=snapshot;state={...state,draftRevision:revision,draft:r.draft};clearHistory('A mentett piszkozat megváltozott. Kérj új összehasonlítást.');clearEdit();clearFaqEdit();clearTimerEdit();clearModEdit();render();emit();notice('Piszkozat mentve: '+revision+'. Az éles kiadás változatlan.');}catch(e){notice(e.message,true);}finally{busy=false;sync();}});
  for(const id of ['tenant-faq-kind','tenant-faq-yes-kind','tenant-faq-no-kind'])$(id).addEventListener('change',syncFaqForm);
  $('tenant-faq-cancel').addEventListener('click',clearFaqEdit);
  $('tenant-faq-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!faqEditable)return;
    try{
      const d=readDraft();if(!uniqueFlows(d))throw Error('A folyamatlista nem ellenőrizhető.');
      const keyword=keywordValue($('tenant-faq-keyword').value),mode=$('tenant-faq-kind').value,enabled=$('tenant-faq-enabled').value==='true';
      if(!keyword)throw Error('Egyetlen teljes, érvényes kulcsszó szükséges.');
      if(enabled&&keywordCollision(d,faqEdit?.id,keyword))throw Error('Már van engedélyezett folyamat ezzel a kulcsszóval. A meglévő sorrend változatlan.');
      if(faqEdit){
        const index=findFaq(d,faqEdit.id),flow=d.flows[index],existing=simpleFaq(flow);if(format(flow)!==faqEdit.snapshot)throw Error('A szerkesztett GYIK időközben megváltozott.');
        const projection=buildFaqForm(mode,existing);
        flow.trigger.reference=keyword;flow.enabled=enabled;
        if(mode==='literal')flow.nodes=[{id:flow.entry,...projection.literal}];
        else flow.nodes=flow.nodes.map(node=>node.id===flow.entry?{id:node.id,...projection.condition}:node.id===existing.yes.id?projection.yes:projection.no);
        if(!simpleFaq(flow))throw Error('A módosított folyamat nem ellenőrizhető.');
      }else{
        if(d.flows.length>=20)throw Error('A folyamatok száma elérte a megengedett korlátot.');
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
      d.loyalty=policy;updateDraft(d);notice('Pontszerzési beállítás a helyi piszkozatban. Egyetlen pontegyenleg és az éles kiadás sem változott.');
    }catch(error){notice(error.message,true);}
  });
  $('tenant-mod-kind').addEventListener('change',()=>{if(!modEdit)configureModForm();});
  $('tenant-mod-cancel').addEventListener('click',clearModEdit);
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
      const enabled=$('tenant-mod-enabled').value==='true';
      if(modEdit){const {rule,index}=modRule(m,modEdit.id);if(format(rule)!==modEdit.snapshot||rule.kind!==kind)throw Error('A szerkesztett szabály időközben változott.');const next={...rule,...fields,enabled};if(!simpleModerationRule(next))throw Error('A szabály nem ellenőrizhető.');m.rules[index]=next;}
      else{if(m.rules.length>=32)throw Error('A 32 szabályos korlát elérve.');const id=crypto.randomUUID(),rule={id,kind,enabled,exemptRoles:[],action:{kind:'warn'},steps:[],...fields};if(m.rules.some(r=>r.id===id)||!simpleModerationRule(rule))throw Error('A szabály nem ellenőrizhető.');m.rules.push(rule);}
      clearModEdit();updateDraft(d);notice('Megfigyelési szabály a helyi piszkozatban. Nem történt Twitch-moderáció.');
    }catch(error){notice(error.message,true);}
  });
  $('tenant-mod-allow-form').addEventListener('submit',e=>{
    e.preventDefault();if(busy||!loaded||!modEditable)return;
    try{const {d,m}=modCurrent(),ids=lineValues($('tenant-mod-allow-users').value);if(!uniqueBounded(ids,200,moderationUserId))throw Error('Legfeljebb 200 különböző, pontos Twitch-felhasználóazonosító adható meg.');m.allowUserIds=ids;updateDraft(d);notice('Megfigyelési kivételek a helyi piszkozatban. Nem történt Twitch-jogosultságmódosítás.');}catch(error){notice(error.message,true);}
  });
  $('tenant-points-user').addEventListener('input',()=>clearPoints());
  $('tenant-points-clear').addEventListener('click',()=>clearPoints(pointsPrompt,true));
  $('tenant-points-form').addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!loaded||state?.managedPointsReadAvailable!==true)return;
    const id=$('tenant-points-user').value;
    if(!/^[1-9]\d{0,31}$/.test(id)){clearPoints('Pontos, pozitív Twitch-felhasználóazonosító szükséges.');return;}
    busy=true;sync();clearPoints('A saját munkaterület pontnaplójának lekérése…');
    try{const data=await api('managed-points-read',{userId:id});if($('tenant-points-user').value===id)showPoints(data);}
    catch(e){clearPoints('A pontnapló nem érhető el. Ellenőrizd a jogosultságot és próbáld később újra.');}
    finally{busy=false;sync();}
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
      clearHistory('A parancsok az új mentett piszkozatban vannak: '+revision+'. Az éles kiadások változatlanok.'+(localChanged?' A közben módosított helyi szerkesztéseid megmaradtak.':''));
      render();emit();notice($('tenant-history-summary').textContent);
    }catch(e){clearHistory(e.message+' Kérj új összehasonlítást.');notice(e.message,true);}finally{busy=false;sync();}
  });
  $('tenant-simulate').addEventListener('click',async()=>{if(busy||!loaded)return;let draft;try{draft=readDraft();}catch(e){notice(e.message,true);return;}busy=true;sync();try{const role=$('tenant-sim-role').value,r=await api('simulate',{revision,draft,text:$('tenant-sim-message').value,badges:role?[role]:[],liveStatus:$('tenant-sim-live').value});if(r?.simulationOnly!==true)throw Error('A szimuláció eredménye nem igazolható.');$('tenant-sim-result').textContent=format(r);notice('Szimuláció elkészült. Nem történt Twitch-üzenetküldés.');}catch(e){$('tenant-sim-result').textContent='Nincs igazolt szimuláció.';notice(e.message,true);}finally{busy=false;sync();}});
  const callback=new URL(location.href).searchParams;
  if(callback.get('provider')==='twitch'&&callback.has('status')){
    const result=callback.get('status');const labels={connected:'A Twitch engedélyezési folyamat visszatért. A saját mentett kapcsolatot ellenőrizzük.',denied:'A Twitch engedélyezése elutasítva.',invalid:'Az engedélyezés nem igazolható.',error:'A Twitch csatlakoztatása nem sikerült.', 'permission-mismatch':'A megadott engedélyek nem egyeznek a kéréssel.','account-mismatch':'A Twitch-fiók nem egyezik az elvárt streamerfiókkal.','permission-reduction':'A meglévő jogosultságokat meg kell őrizni.'};
    if(Object.hasOwn(labels,result)){const p=element('p',labels[result]);p.setAttribute('role','status');$('tenant-channel-state').before(p);}history.replaceState(null,'','/admin/chatbot#tenant-channel');
  }
  configureModForm();sync();void load();
})();
