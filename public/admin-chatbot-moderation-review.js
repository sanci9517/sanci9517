"use strict";
/* Shared read-only managed moderation review; no fetch, storage, provider or
 * sanction action. Normalize the narrow server projection before rendering. */
(()=>{
 const LIMIT=4001,MAX_RELEASES=20;
 const KINDS=Object.freeze({link:'Link',phrase:'Kifejezés',caps:'Nagybetűk',repetition:'Ismétlés',symbol:'Szimbólumok',emote:'Emote',flood:'Üzenetáradat',duplicate:'Duplikált üzenet',long:'Hosszú üzenet'});
 const STATES=['total','allow','dryRun','cancelled','pendingRecent','pendingStale'],PROPOSALS=['warn','delete','timeout','ban'];
 const DELETE=Object.freeze({reserved:'Lefoglalt',dispatching:'Küldés alatt',dispatch_cancelled:'Megszakítva',dispatch_grant_unverified:'Engedély nem igazolt',role_missing:'Szerepkör hiányzik',shared_chat_blocked:'Shared Chat blokkolva',executed:'Szolgáltatói siker rögzítve',provider_rejected:'Twitch elutasította',provider_auth_failed:'Twitch hitelesítési hiba',provider_rate_limited:'Twitch korlátozta',provider_uncertain:'Bizonytalan kimenetel'});
 const GATES=Object.freeze({ready:'Helyi üzemeltetői kapu elérhető',disabled:'Üzemeltetői kapu zárva',configuration_invalid:'Szerverkonfiguráció érvénytelen'});
 const SCOPES=new Set(['user:read:moderated_channels','moderator:manage:warnings','moderator:manage:chat_messages','moderator:manage:banned_users']);
 const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o),int=(n,max=LIMIT)=>Number.isSafeInteger(n)&&n>=0&&n<=max,version=n=>Number.isSafeInteger(n)&&n>0,ruleId=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(s);
 const fail=()=>{throw Error('A tárolt moderációs minta nem ellenőrizhető.');};
 const fields=(o,keys)=>{if(!record(o)||keys.some(k=>!Object.hasOwn(o,k)||!int(o[k])))fail();return Object.fromEntries(keys.map(k=>[k,o[k]]));};
 function counts(raw){const c=fields(raw,STATES),p=fields(raw.proposals,PROPOSALS);if(c.total!==c.allow+c.dryRun+c.cancelled+c.pendingRecent+c.pendingStale||c.dryRun!==p.warn+p.delete+p.timeout+p.ban)fail();return {...c,proposals:p};}
 function windows(raw){if(!record(raw))fail();const last24h=counts(raw.last24h),last48h=counts(raw.last48h);if(STATES.some(k=>last24h[k]>last48h[k])||PROPOSALS.some(k=>last24h.proposals[k]>last48h.proposals[k]))fail();return {last24h,last48h};}
 function enforcement(raw,disabled){
  if(!record(raw)||raw.available!==false||raw.automaticBanAvailable!==false||!['managed_dry_run_only','managed_delete_review_gate'].includes(raw.code))fail();
  if(!disabled&&(!Object.hasOwn(raw,'operatorGrantProfile')||typeof raw.operatorGrantReady!=='boolean'||!Object.hasOwn(raw,'missingOperatorScopes')))fail();
  const profile=raw.operatorGrantProfile??null,ready=raw.operatorGrantReady??null;
  if(![null,'chat','moderation'].includes(profile)||![null,true,false].includes(ready)||ready===true&&profile!=='moderation')fail();
  let missing=null;if(Array.isArray(raw.missingOperatorScopes)&&raw.missingOperatorScopes.length<=32&&raw.missingOperatorScopes.every(s=>typeof s==='string')){
   // Unknown strings are not rendered, nor treated as proof of no omissions.
   const known=[...new Set(raw.missingOperatorScopes.filter(s=>SCOPES.has(s)))];if(known.length===raw.missingOperatorScopes.length)missing=known;
  }else if(raw.missingOperatorScopes!==undefined&&raw.missingOperatorScopes!==null)fail();
  if(profile==='moderation'&&missing!==null&&missing.length!==0)fail();
  return {code:raw.code,profile,ready,missing};
 }
 function deletion(raw,gate){
  if(raw===undefined){if(gate==='managed_delete_review_gate')fail();return null;}
  if(!record(raw)||typeof raw.stage!=='boolean'||typeof raw.releaseCurrentActor!=='boolean'||raw.releaseCurrentActor&&!raw.stage||raw.stage&&gate!=='managed_delete_review_gate'||!record(raw.windows))fail();
  const keys=Object.keys(DELETE),last24h=fields(raw.windows.last24h,keys),last48h=fields(raw.windows.last48h,keys);
  if(keys.some(k=>last24h[k]>last48h[k]))fail();return {stage:raw.stage,releaseCurrentActor:raw.releaseCurrentActor,last24h,last48h};
 }
 const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0),sumObj=o=>Object.values(o).reduce((n,v)=>n+v,0);
 function activation(raw,gate,w){
  if(raw===null)return null;
  if(!record(raw)||!version(raw.activationVersion)||!version(raw.draftRevision)||typeof raw.paused!=='boolean'||!['dry-run','none','enforce-delete-review'].includes(raw.policyMode)||raw.policyMode==='enforce-delete-review'&&gate!=='managed_delete_review_gate'||!Array.isArray(raw.rules)||raw.rules.length>32||raw.policyMode==='none'&&raw.rules.length!==0)fail();
  const seen=new Set(),rules=raw.rules.map(r=>{if(!record(r)||!ruleId(r.id)||!Object.hasOwn(KINDS,r.kind)||seen.has(r.id)||!int(r.selectedLast24h)||!int(r.selectedLast48h)||r.selectedLast24h>r.selectedLast48h)fail();seen.add(r.id);return {id:r.id,kind:r.kind,selectedLast24h:r.selectedLast24h,selectedLast48h:r.selectedLast48h};});
  if(sum(rules,'selectedLast24h')>w.last24h.dryRun||sum(rules,'selectedLast48h')>w.last48h.dryRun)fail();
  return {activationVersion:raw.activationVersion,draftRevision:raw.draftRevision,paused:raw.paused,policyMode:raw.policyMode,rules};
 }
 function releaseList(raw,omitted,w,a){
  if(!Array.isArray(raw)||raw.length>MAX_RELEASES||!int(omitted)||omitted>0&&raw.length!==MAX_RELEASES||raw.length+omitted>LIMIT)fail();
  let prev=null;const seen=new Set(),rows=raw.map(r=>{if(!record(r)||!version(r.activationVersion)||!version(r.draftRevision))fail();const key=r.activationVersion+':'+r.draftRevision;if(seen.has(key)||prev&&(prev.activationVersion<r.activationVersion||prev.activationVersion===r.activationVersion&&prev.draftRevision<r.draftRevision))fail();seen.add(key);prev=r;const win=windows(r.windows);if(win.last48h.total===0)fail();return {activationVersion:r.activationVersion,draftRevision:r.draftRevision,windows:win};});
  for(const period of ['last24h','last48h'])for(const [keys,read] of [[STATES,c=>c],[PROPOSALS,c=>c.proposals]])for(const key of keys){const total=rows.reduce((n,r)=>n+read(r.windows[period])[key],0),expected=read(w[period])[key];if(total>expected||omitted===0&&total!==expected)fail();}
  if(a){const current=rows.find(r=>r.activationVersion===a.activationVersion&&r.draftRevision===a.draftRevision);for(const [period,key] of [['last24h','selectedLast24h'],['last48h','selectedLast48h']]){const n=sum(a.rules,key);if(current&&n!==current.windows[period].dryRun||!current&&omitted===0&&n!==0)fail();}}
  return {rows,omitted};
 }
 function quotas(raw,complete,sampledRows,w,del){
  if(!record(raw))fail();const quota=(v,limit)=>{if(!record(v)||!int(v.used)||v.limit!==limit||v.used>sampledRows||complete&&v.remaining!==Math.max(0,limit-v.used)||!complete&&v.remaining!==null)fail();return {used:v.used,limit,remaining:complete?v.remaining:null};};
  const lastMinute=quota(raw.lastMinute,100),last24h=quota(raw.last24h,600);if(lastMinute.used>last24h.used||last24h.used<w.last24h.total+(del?sumObj(del.last24h):0))fail();return {lastMinute,last24h};
 }
 function review(raw){
  if(!record(raw)||raw.source!=='stored_managed_moderation_sample'||!['ready','disabled'].includes(raw.code)||!Object.hasOwn(GATES,raw.runtimeGate))fail();
  const e=enforcement(raw.enforcement,raw.code==='disabled');if(raw.code==='disabled')return {code:'disabled',gate:raw.runtimeGate,enforcement:e};
  if(typeof raw.complete!=='boolean'||![raw.sampledRows,raw.futureRows,raw.unclassifiedRows].every(n=>int(n))||raw.complete&&(raw.futureRows!==0||raw.sampledRows>=LIMIT))fail();
  const w=windows(raw.windows),del=deletion(raw.deleteReview,e.code);if(raw.sampledRows!==w.last48h.total+raw.futureRows+raw.unclassifiedRows+(del?sumObj(del.last48h):0))fail();
  const a=activation(raw.storedActivation,e.code,w),releases=releaseList(raw.releases,raw.omittedReleases,w,a),quota=quotas(raw.sharedSamplingQuota,raw.complete,raw.sampledRows,w,del);
  return {code:'ready',gate:raw.runtimeGate,enforcement:e,complete:raw.complete,sampledRows:raw.sampledRows,futureRows:raw.futureRows,unclassifiedRows:raw.unclassifiedRows,windows:w,activation:a,releases,quota,deletion:del};
 }
 // Local draft comparison, never a provider or activation assertion. Only rule
 // identity/kind and saved revision can be compared; no rules/text is exported.
 function compareDraft(a,context){
  if(!a||!context||!version(context.revision)||typeof context.dirty!=='boolean'||!record(context.moderation)||!['dry-run','enforce'].includes(context.moderation.mode)||!Array.isArray(context.moderation.rules)||context.moderation.rules.length>32)return 'unknown';
  const rules=context.moderation.rules;if(rules.some(r=>!record(r)||!ruleId(r.id)||!Object.hasOwn(KINDS,r.kind)||typeof r.enabled!=='boolean')||new Set(rules.map(r=>r.id)).size!==rules.length)return 'unknown';
  const enabled=rules.filter(r=>r.enabled);return !context.dirty&&a.draftRevision===context.revision&&a.policyMode==='dry-run'&&context.moderation.mode==='dry-run'&&enabled.length===a.rules.length&&enabled.every(r=>a.rules.some(x=>x.id===r.id&&x.kind===r.kind))?'match':'mismatch';
 }
 const fmt=n=>n.toLocaleString('hu-HU'),yes=v=>v===true?'Igen':v===false?'Nem':'Ismeretlen',pair=(a,b)=>fmt(a)+' / '+fmt(b);
 const canonicalSearch=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 function render(doc,host,d,comparison='unknown',isCurrent=()=>true){
  const el=(tag,text,klass)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(klass)n.className=klass;return n;};
  const line=(label,value)=>el('p',label+': '+value,'mod-review-line');
  const card=(title,rows,notes=[])=>{const c=el('section',undefined,'mod-review-card');c.append(el('h3',title));for(const [k,v] of rows)c.append(line(k,v));for(const text of notes)c.append(el('p',text,'note'));return c;};
  const pane=el('section',undefined,'managed-moderation-review');pane.setAttribute('aria-label','Közös moderációs áttekintés');
  const heading=el('div',undefined,'mod-review-head');heading.append(el('h3','Moderációs áttekintés'),el('p','Csak ellenőrzött, tárolt saját minta. A próba és a külön törlési nyugta nem ugyanaz; nincs élő szankció vagy szolgáltatói újrapróbálás.','note'));pane.append(heading);
  const e=d.enforcement;const grant=card(d.code==='disabled'?'Közös moderáció elérhetősége':'Helyi engedély és üzemeltetői kapu',[
   ['Üzemeltetői állapot',GATES[d.gate]],['Éles moderáció',e.code==='managed_delete_review_gate'?'Külön ellenőrzésű törlési jelölt; nem élő igazolás':'Nem érhető el'],['Automatikus tiltás','Nem érhető el'],['Tárolt üzemeltetői engedélyprofil',e.profile==='chat'?'Csak chat':e.profile==='moderation'?'Chat és moderáció':'Nem igazolt'],['Tárolt teljes moderációs profil friss',yes(e.ready)],['Hiányzó üzemeltetői scope-ok (tárolt profil)',e.missing===null?'Nem állapítható meg':e.missing.length?e.missing.join(', '):e.profile==='moderation'?'Nincs hiányzó a tárolt profilban':'Nem állapítható meg']
  ],['Ez nem friss Twitch-token- vagy moderátori szerepkörellenőrzés, és nem engedélyezi a szankciókat.']);
  if(d.code==='disabled'){pane.append(grant);host.replaceChildren(pane);return;}
  const w=d.windows,a=d.activation;const metricGrid=el('div',undefined,'mod-review-metrics');for(const [label,value,detail] of [['Próbajavaslat',pair(w.last24h.dryRun,w.last48h.dryRun),'24 / 48 óra · nem szankció'],['Összes közös nyugta',pair(w.last24h.total,w.last48h.total),'24 / 48 óra · saját tárolt minta'],['Rögzített kiadás',a?'v'+fmt(a.activationVersion):'Nincs',a?'Piszkozat v'+fmt(a.draftRevision)+(a.paused?' · Szünetel':' · nincs szüneteltetve'):'Nincs tárolt közös bot kiadás'],['Minta határa',d.complete?'Helyileg teljes':'Korlátozott',fmt(d.sampledRows)+' lekért nyugta · nem teljes chatforgalom']]){const x=el('div',undefined,'mod-review-metric');x.append(el('span',label),el('strong',value),el('small',detail));metricGrid.append(x);}pane.append(metricGrid,grant);
  const labels=[['Összes közös nyugta','total'],['Engedélyezett minta','allow'],['Próbajavaslat','dryRun'],['Megszakított','cancelled'],['Függő (friss)','pendingRecent'],['Függő (régi)','pendingStale']];
  const windowRows=labels.map(([label,k])=>[label,pair(w.last24h[k],w.last48h[k])]);for(const [label,k] of [['Javasolt figyelmeztetés','warn'],['Javasolt üzenettörlés','delete'],['Javasolt időkorlát','timeout'],['Javasolt tiltás','ban']])windowRows.push([label,pair(w.last24h.proposals[k],w.last48h.proposals[k])]);
  pane.append(card('Tárolt közös minta · 24 / 48 óra',windowRows,['A próbaművelet számlálói nem tényleges Twitch-szankciók.']),card('Minta határai',[['Lekért nyugták',fmt(d.sampledRows)],['Eredetjelölés nélküli / saját bot nyugták',fmt(d.unclassifiedRows)],['Jövőbeli időbélyeggel elvetett nyugták',fmt(d.futureRows)],['Korlátozott helyi lekérdezés teljes',yes(d.complete)]],[d.complete?'A helyi lekérdezés a vizsgált, tárolt nyugtákon belül teljes. A teljes Twitch-chatforgalomról nem ad információt.':'Hiányos vagy bizonytalan minta. A teljes megfigyelt forgalom és a fennmaradó mintakeret nem igazolható.']));
  if(d.deletion){const x=d.deletion;const deletionCard=card('Egyedi üzenettörlés · külön nyugták · 24 / 48 óra', [['Helyi külön kapu',x.stage?'Nyitott (nem élő igazolás)':'Zárt'],['Kiadás szerepköre helyben igazolt',yes(x.releaseCurrentActor)],...Object.entries(DELETE).map(([k,label])=>[label,pair(x.last24h[k],x.last48h[k])])],['A törlési nyugták nem próba-javaslatok. Nincs automatikus újrapróbálkozás vagy aktiválás. A jelentés nem igazol élő jogosultságot.']);deletionCard.className+=' mod-review-delete';pane.append(deletionCard);}
  if(!a)pane.append(card('Rögzített parancskiadás',[['Mentett aktiválás','Nincs']],['Nincs rögzített közös bot parancskiadás.']));
  else{
   const compareText=comparison==='match'?'A mentett piszkozat verziója és az engedélyezett szabályazonosságok egyeznek.':comparison==='mismatch'?'Eltérő vagy mentetlen piszkozat · az alábbi nyugták kizárólag a tárolt kiadáshoz tartoznak.':'A piszkozat egyezése nem ellenőrizhető; a nyugták kizárólag a tárolt kiadáshoz tartoznak.';
   const ac=card('Rögzített parancskiadás',[['Aktiválási verzió',fmt(a.activationVersion)],['Piszkozatverzió',fmt(a.draftRevision)],['Szünetel',yes(a.paused)],['Rögzített moderáció',a.policyMode==='dry-run'?'Próbaüzem':a.policyMode==='enforce-delete-review'?'Egyedi törlés · ellenőrzött jelölt':'Nincs']],[a.paused?'A tárolt kiadás szünetel.':'A tárolt kiadás nincs szüneteltetve. Ez nem igazol élő Twitch-kapcsolatot.']);const badge=el('p',compareText,'mod-review-comparison');badge.dataset.match=comparison;ac.append(badge);pane.append(ac);
   const rc=card('Kiválasztott legerősebb szabály · 24 / 48 óra',[],['Csak a kiválasztott próbaművelet szabályának számlálója; nem az összes egyezés. Nulla találat nem igazolja, hogy a szabály hibás vagy felesleges.']);rc.setAttribute('aria-label','Tárolt szabályminta');
   if(!a.rules.length)rc.append(el('p','Nincs engedélyezett szabály a tárolt kiadásban.','note'));
   else{
    const filters=el('div',undefined,'mod-review-filters');const kind=el('select'),hit=el('select'),search=el('input');kind.value='all';hit.value='all';search.value='';search.type='search';search.maxLength=80;search.autocomplete='off';search.placeholder='Típus vagy szabályazonosító';
    const label=(title,node)=>{const l=el('label',title);l.append(node);return l;};const opt=(s,v,text)=>{const o=el('option',text);o.value=v;s.append(o);};opt(kind,'all','Minden típus');for(const [k,v] of Object.entries(KINDS))opt(kind,k,v);opt(hit,'all','Minden találati állapot');opt(hit,'hits','Van próba 48 órában');opt(hit,'zero','Nincs próba 48 órában');kind.value=hit.value='all';
    filters.append(label('Szabálytípus',kind),label('Találati állapot',hit),label('Keresés',search));const reset=el('button','Szűrők törlése');reset.type='button';filters.append(reset);
    const count=el('p',undefined,'note');count.setAttribute('role','status');const table=el('div',undefined,'mod-review-table');table.setAttribute('role','table');table.setAttribute('aria-label','Tárolt szabályok és kiválasztott próbák');const head=el('div',undefined,'mod-review-table-head');head.setAttribute('role','row');for(const text of ['Szabály','24 / 48 óra']){const c=el('span',text);c.setAttribute('role','columnheader');head.append(c);}const body=el('div');body.setAttribute('role','rowgroup');table.append(head,body);const empty=el('p','Nincs a szűrőknek megfelelő szabály.','note');empty.hidden=true;rc.append(filters,count,table,empty);
    const update=()=>{if(!isCurrent())return;const q=typeof search.value==='string'?canonicalSearch(search.value.slice(0,80).trim()):'';const rows=a.rules.filter(r=>(kind.value==='all'||r.kind===kind.value)&&(hit.value==='all'||(hit.value==='zero'?r.selectedLast48h===0:hit.value==='hits'&&r.selectedLast48h>0))&&(!q||canonicalSearch(KINDS[r.kind]+' '+r.id).includes(q)));body.replaceChildren();for(const r of rows){const row=el('div',undefined,'mod-review-table-row');row.setAttribute('role','row');const cell=el('span',KINDS[r.kind]+' · '+r.id+': ');cell.setAttribute('role','cell');const val=el('span',pair(r.selectedLast24h,r.selectedLast48h));val.setAttribute('role','cell');row.append(cell,val);body.append(row);}count.textContent=rows.length+' / '+a.rules.length+' szabály · helyi szűrés';empty.hidden=rows.length!==0;table.hidden=rows.length===0;};
    for(const node of [kind,hit,search]){node.addEventListener('change',update);node.addEventListener('input',update);}reset.addEventListener('click',()=>{if(!isCurrent())return;kind.value=hit.value='all';search.value='';update();});update();
   }pane.append(rc);
  }
  pane.append(card('Megosztott helyi mintavételi keret',[['Utolsó perc',fmt(d.quota.lastMinute.used)+' / '+fmt(d.quota.lastMinute.limit)+' · maradt: '+(d.complete?fmt(d.quota.lastMinute.remaining):'Ismeretlen')],['Utolsó 24 óra',fmt(d.quota.last24h.used)+' / '+fmt(d.quota.last24h.limit)+' · maradt: '+(d.complete?fmt(d.quota.last24h.remaining):'Ismeretlen')]],['A saját és közös bot helyi mintavételi nyugtáit együtt számolja; nem Twitch- vagy Cloudflare-kvóta.']),card('Kiadásonkénti közös nyugták · 24 / 48 óra',d.releases.rows.length?d.releases.rows.map(r=>['Aktiválás '+fmt(r.activationVersion)+' · piszkozat '+fmt(r.draftRevision),pair(r.windows.last24h.total,r.windows.last48h.total)]):[['Nyugta','Nincs']],['További, kihagyott kiadások: '+fmt(d.releases.omitted)]));
  host.replaceChildren(pane);
 }
 window.ChatbotManagedModerationReview=Object.freeze({review,compareDraft,render});
})();
