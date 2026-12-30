import {SITE_MOTION_POLICIES} from '../editor-v2/core/site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {TOKEN_SPECS,defaultTokens,normalizeTokens,tokenValue,applyTokenVariables,compatibleTokens} from '../editor-v2/core/design-tokens.js?v=20261222-res013-font-registry-v2&yts=L';
const $=selector=>document.querySelector(selector);
const creatorScope=$('main')?.dataset.creatorScope;
const sessionEndpoint=creatorScope?creatorScope+'/session':'/api/auth/session';
const presentationEndpoint=creatorScope?creatorScope+'/presentation':'/api/admin/presentation';
let documentState=null,tokens=defaultTokens(),dirty=false,undo=[],invalid=new Set(),busy=false,actorId=null,activeGroup='colors',pendingAction=null;
const groupNames={colors:'Színek',typography:'Tipográfia',spacing:'Térközök',radii:'Lekerekítés',shadows:'Árnyékok',motion:'Animációk'};
const status=message=>{$('#status').textContent=message;if($('#brand-action-dialog').open)$('#brand-action-status').textContent=message};
async function currentActor(){
 const response=await fetch(sessionEndpoint,{cache:'no-store',credentials:'same-origin'}),body=await response.json();
 if(!response.ok||body?.data?.authenticated!==true||typeof body.data.user?.id!=='string'||!body.data.user.id.trim())throw new Error('A munkamenetet nem sikerült igazolni. Jelentkezz be újra.');
 return body.data.user.id;
}
function storageKey(){if(!actorId||!documentState?.draft?.siteId)throw new Error('Hiányzó munkaterület.');return 'creator-design-draft:v2:'+encodeURIComponent(actorId)+':'+encodeURIComponent(documentState.draft.siteId)}
function selectGroup(group){activeGroup=group;for(const panel of $('#controls').querySelectorAll('[data-brand-group]'))panel.hidden=panel.dataset.brandGroup!==group;for(const button of $('#brand-groups').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.brandGroup===group));}
function openAction(kind){
 if(busy||!documentState||invalid.size)return;
 const revision=kind==='restore'?Number($('#history').value):null;
 if(kind==='restore'&&(!$('#history').value||!Number.isInteger(revision)))return;
 pendingAction={kind,revision,trigger:document.activeElement};
 $('#brand-action-title').textContent=kind==='publish'?'Közös stílusok közzététele':'Korábbi változat visszaállítása';
 $('#brand-action-scope').textContent=kind==='publish'?'Minden közös stílust használó élő oldal megjelenése frissül. Az oldalpiszkozatok nem kerülnek ki.':'A kiválasztott változat mentett piszkozat lesz. Az élő oldalak változatlanok maradnak.'+(dirty?' A jelenlegi nem mentett helyi módosításokat felülírja.':'');
 $('#brand-action-revision').textContent=kind==='publish'?'Forrás: '+(dirty?'aktuális, nem mentett stílusok':documentState.draft.revision+'. mentett változat'):'Forrás: '+revision+'. változat';
 $('#brand-action-confirm').textContent=kind==='publish'?'Stílusok közzététele':'Visszaállítás piszkozatként';
 $('#brand-action-status').textContent='';$('#brand-action-dialog').showModal();$('#brand-action-cancel').focus();
}
function dismissAction(){if(!busy&&$('#brand-action-dialog').open)$('#brand-action-dialog').close();}
$('#brand-action-dialog').addEventListener('cancel',e=>{e.preventDefault();dismissAction()});
$('#brand-action-dialog').addEventListener('close',()=>{const trigger=pendingAction?.trigger;pendingAction=null;if(trigger?.isConnected&&!trigger.disabled)trigger.focus()});
$('#brand-action-close').onclick=dismissAction;$('#brand-action-cancel').onclick=dismissAction;
$('#brand-action-confirm').onclick=()=>{if(!pendingAction||busy)return;return write(pendingAction.kind==='publish',pendingAction.kind==='restore'?pendingAction.revision:undefined)};
const usageDialog=$('#brand-usage-dialog'),usageList=$('#brand-usage-list'),usageStatus=$('#brand-usage-status');
let usageGeneration=0,usageSelection=null,usageTimer=null;
const usageGroups={'page-draft:current':'Mentett oldalpiszkozat','page-draft:archived':'Archivált oldalpiszkozat','page-public:published':'Élő oldal','page-public:retained':'Megőrzött, nem élő változat','component:current':'Komponens','component:archived':'Archivált komponens','template:current':'Elérhető sablon','template:archived':'Archivált elérhető sablon'};
function clearUsage(message=''){usageGeneration++;clearTimeout(usageTimer);usageTimer=null;usageList.replaceChildren();usageStatus.textContent=message;}
function closeUsage(){clearUsage();if(usageDialog.open)usageDialog.close();}
usageDialog.addEventListener('cancel',e=>{e.preventDefault();closeUsage()});
usageDialog.addEventListener('close',()=>{clearUsage();const trigger=usageSelection?.trigger;usageSelection=null;if(trigger?.isConnected&&!trigger.disabled)trigger.focus()});
$('#brand-usage-close').onclick=closeUsage;$('#brand-usage-done').onclick=closeUsage;
$('#brand-usage-refresh').onclick=()=>refreshUsage();
function validateUsage(data,selection){
  const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(value),validRevision=value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647;
  if(!data||typeof data!=='object'||data.complete!==true||data.scope!=='current-saved-visible-snapshots'||data.siteId!==selection.siteId||data.token!==selection.token||data.presentationRevision!==selection.revision||!validRevision(data.presentationRevision)||!Number.isInteger(data.snapshotCount)||data.snapshotCount<0||data.snapshotCount>120||!data.snapshotCounts||Array.isArray(data.snapshotCounts)||typeof data.snapshotCounts!=='object'||!Array.isArray(data.references)||data.references.length>500)return null;
  if(typeof data.sampledAt!=='string'||Object.keys(data).some(key=>!['siteId','token','presentationRevision','sampledAt','complete','scope','snapshotCount','snapshotCounts','references'].includes(key)))return null;
  const timestamp=Date.parse(data.sampledAt);if(!Number.isFinite(timestamp)||timestamp>Date.now()+5000||Date.now()-timestamp>60000)return null;
  let count=0;for(const [key,n] of Object.entries(data.snapshotCounts)){if(!Object.hasOwn(usageGroups,key)||!Number.isInteger(n)||n<1||n>120)return null;count+=n;}if(count!==data.snapshotCount)return null;
  const seen=new Set(),sources=new Map();for(const item of data.references){
    const group=item?.kind+':'+item?.state;
    if(!item||!Object.hasOwn(usageGroups,group)||!Object.hasOwn(data.snapshotCounts,group)||!validId(item.sourceId)||!validId(item.nodeId)||typeof item.label!=='string'||item.label.length<1||item.label.length>160||!validRevision(item.revision)||typeof item.linkedInstance!=='boolean'||typeof item.field!=='string'||!/^(?:style|responsive\.(?:desktop|tablet|mobile|bp_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})|states\.[a-z_-]+(?:\.(?:desktop|tablet|mobile|bp_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}))?)\.[A-Za-z][A-Za-z0-9]{0,80}$/.test(item.field))return null;
    const path=item.field.split('.');if(!compatibleTokens({key:path.at(-1)}).includes(selection.token)||Object.keys(item).some(key=>!['kind','state','sourceId','label','revision','nodeId','field','linkedInstance'].includes(key)))return null;
    const key=[item.kind,item.sourceId,item.nodeId,item.field].join('|'),source=item.kind+':'+item.sourceId,previous=sources.get(source);if(seen.has(key)||previous!==undefined&&previous!==group+':'+item.revision)return null;seen.add(key);sources.set(source,group+':'+item.revision);
  }
  const sourceCounts={};for(const groupRevision of sources.values()){const group=groupRevision.slice(0,groupRevision.lastIndexOf(':'));sourceCounts[group]=(sourceCounts[group]||0)+1;if(sourceCounts[group]>data.snapshotCounts[group])return null;}
  return timestamp;
}
function openUsage(token,trigger){if(busy||!documentState||!actorId||!Object.hasOwn(TOKEN_SPECS,token)||token==='motion.policy')return;
  usageSelection={token,trigger,owner:actorId,siteId:documentState.draft.siteId,revision:documentState.revision};
  $('#brand-usage-title').textContent=TOKEN_SPECS[token].label+' · Felhasználási helyek';
  usageDialog.showModal();$('#brand-usage-close').focus();refreshUsage();
}
async function refreshUsage(){
  if(!usageDialog.open||!usageSelection||busy)return;
  clearUsage('Mentett hivatkozások ellenőrzése…');const generation=usageGeneration,selection=usageSelection;
  const current=()=>usageDialog.open&&generation===usageGeneration&&usageSelection===selection&&actorId===selection.owner&&documentState?.draft?.siteId===selection.siteId&&documentState?.revision===selection.revision&&!document.hidden;
  try{
    if(await currentActor()!==selection.owner)throw Error('A munkamenet megváltozott.');if(!current())return;
    const params=new URLSearchParams({usage:selection.token,expectedRevision:String(selection.revision),expectedOwnerId:selection.owner,expectedSiteId:selection.siteId});
    const response=await fetch(presentationEndpoint+'?'+params,{cache:'no-store',credentials:'same-origin'}),body=await response.json();
    if(!response.ok||body?.ok!==true)throw Error(response.status===409?'A mentett stíluskészlet megváltozott. Zárd be, és töltsd újra.':'Nem ellenőrizhető teljes körűen a függőséglista. Nincs részleges találat.');
    if(await currentActor()!==selection.owner)throw Error('A munkamenet megváltozott.');if(!current())return;
    const timestamp=validateUsage(body.data,selection);if(timestamp===null)throw Error('A függőséglista nem igazolható.');
    const result=body.data;
    usageStatus.textContent=result.references.length+' mentett hivatkozás · '+result.snapshotCount+' ellenőrzött mentett változat. '+(dirty?'A helyi, nem mentett arculati módosítások nem szerepelnek. ':'')+(result.references.length?'A lista nem azonos a látható elemek számával.':'Ebben a mintában nincs mentett hivatkozás.');
    for(const item of result.references){const li=document.createElement('li'),strong=document.createElement('strong'),detail=document.createElement('small');strong.textContent=item.label+' · '+usageGroups[item.kind+':'+item.state]+' v'+item.revision;detail.textContent=item.nodeId+' · '+item.field+(item.linkedInstance?' · kapcsolt példány':'');li.append(strong,detail);usageList.append(li);}
    usageTimer=setTimeout(()=>{if(current())clearUsage('A minta lejárt. Kérj új ellenőrzést.');},Math.max(1,60000-(Date.now()-timestamp)));
  }catch(error){if(current())clearUsage(error.message||'A függőséglista nem elérhető.');}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&usageDialog.open)clearUsage('A minta lejárt. Kérj új ellenőrzést.');});
window.addEventListener('pagehide',()=>clearUsage());
function lockFields(value){
 for(const node of document.querySelectorAll('#controls input,#controls select,#brand-groups button,#history,#device,#brand-action-close,#brand-action-cancel,#brand-action-confirm,[data-token-usage]'))node.disabled=value;
}

function preview(){
  const revisions=$('#brand-revisions');
  if(revisions)revisions.textContent=documentState?('Mentett változat: '+documentState.draft.revision+' · '+(documentState.published?'Éles változat: '+documentState.published.revision:'Még nem tették közzé')):'';
  applyTokenVariables($('#preview'),tokens);$('#save').disabled=busy||!documentState||!dirty||invalid.size>0;$('#publish').disabled=busy||!documentState||invalid.size>0;$('#undo').disabled=busy||!undo.length;$('#restore').disabled=busy||!documentState||invalid.size>0||!$('#history').options.length;$('#reload').disabled=busy;lockFields(busy)}
function persistLocal(){try{localStorage.setItem(storageKey(),JSON.stringify({revision:documentState.revision,tokens}))}catch{}}
function change(id,value,input){
  if(busy||!documentState)return;
  try{const [group,key]=id.split('.'),next=structuredClone(tokens);next[group][key]=value;const normalized=normalizeTokens(next);if(tokenValue(tokens,id)!==tokenValue(normalized,id)){undo.push(structuredClone(tokens));if(undo.length>50)undo.shift();tokens=normalized;dirty=true;persistLocal()}invalid.delete(id);input.removeAttribute('aria-invalid');status('Nem mentett stílusváltoztatások.');preview()}
  catch(error){invalid.add(id);input.setAttribute('aria-invalid','true');status(error.message);preview()}
}
function controls(){
  const host=$('#controls'),groups=$('#brand-groups');host.replaceChildren();groups.replaceChildren();invalid.clear();
  for(const [group,label] of Object.entries(groupNames)){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.brandGroup=group;button.setAttribute('aria-controls','brand-group-'+group);button.onclick=()=>selectGroup(group);groups.append(button);
    const section=document.createElement('section');section.className='brand-token-group';section.id='brand-group-'+group;section.dataset.brandGroup=group;const heading=document.createElement('h3');heading.textContent=label;section.append(heading);
    for(const [id,spec] of Object.entries(TOKEN_SPECS).filter(([id])=>id.startsWith(group+'.'))){
      const row=document.createElement('div');row.className='token-field';const label=document.createElement('label');label.textContent=spec.label;label.htmlFor=id;const inputs=document.createElement('div');inputs.className='token-inputs';
      let input;
      if(['font','shadow','motion-policy'].includes(spec.kind)){input=document.createElement('select');const values=spec.kind==='motion-policy'?Object.keys(SITE_MOTION_POLICIES):spec.kind==='font'?['system-ui','Arial','Georgia','Verdana','monospace','sans-serif','serif']:['none','0 2px 8px #0003','0 8px 24px #0005','0 16px 48px #0007'];for(const value of values){const option=document.createElement('option');option.value=value;option.textContent=spec.kind==='motion-policy'?SITE_MOTION_POLICIES[value]:value;input.append(option)}}
      else {input=document.createElement('input');input.type='text';input.maxLength=80}
      input.id=id;input.value=tokenValue(tokens,id);input.addEventListener(['font','shadow','motion-policy'].includes(spec.kind)?'change':'input',()=>change(id,input.value,input));
      if(spec.kind==='color'){const picker=document.createElement('input');picker.type='color';picker.value=/^#[\da-f]{6}$/i.test(input.value)?input.value:'#7047eb';picker.setAttribute('aria-label',spec.label+' színválasztó');picker.oninput=()=>{input.value=picker.value;change(id,input.value,input)};inputs.append(picker)}
      inputs.append(input);const help=document.createElement('small');help.textContent=spec.kind==='motion-policy'?'Külön mentés és publikálás szükséges. A finom mód felezi az elmozdulásokat. Az automatikus kímélő mód helyben statikus megjelenítésre vált, ha a böngésző legfeljebb két elérhető processzort jelez vagy lassú kijelzőfrissítést támogat; nem küld eszközadatot. A csökkentett mozgás mindig elsőbbséget élvez.':spec.kind==='length'?'Példa: 16px vagy 1rem. Csak az ehhez a közös értékhez kapcsolt mezők változnak.':'Az Editorban a mező Közös stílus választójával kapcsolhatod hozzá az elemeket.';row.append(label,inputs,help);if(spec.kind!=='motion-policy'){const usage=document.createElement('button');usage.type='button';usage.dataset.tokenUsage=id;usage.textContent='Felhasználási helyek';usage.setAttribute('aria-label',spec.label+' felhasználási helyei');usage.onclick=()=>openUsage(id,usage);row.append(usage);}else{const note=document.createElement('small');note.textContent='Webhelyszintű szabály, nem mezőhivatkozás.';row.append(note);}section.append(row);
    }
    host.append(section);
  }
  selectGroup(activeGroup);
  const history=$('#history');history.replaceChildren();const entries=[documentState.published,...(documentState.history||[]).toReversed()].filter(Boolean),seen=new Set();
  for(const entry of entries){if(seen.has(entry.revision))continue;seen.add(entry.revision);const option=document.createElement('option');option.value=String(entry.revision);option.textContent=`${entry.revision}. változat · ${entry.status==='published'?'publikált':'piszkozat'} · ${new Date(entry.updatedAt).toLocaleString('hu-HU')}`;history.append(option)}$('#restore').disabled=!entries.length;
  preview();
}
async function load(){
  if(busy)return;closeUsage();busy=true;preview();
  try{
  const owner=await currentActor();
  const response=await fetch(presentationEndpoint,{cache:'no-store',credentials:'same-origin'}),body=await response.json();
  if(!response.ok||!body.ok)throw new Error(response.status===403?'A közös webhelystílusok kezeléséhez adminisztrátori jogosultság szükséges.':body.error?.message||'A stíluskészlet nem tölthető be.');
  if(await currentActor()!==owner)throw new Error('A munkamenet időközben megváltozott.');
  actorId=owner;documentState=body.data;tokens=normalizeTokens(documentState.draft.tokens);dirty=false;undo=[];
  try{const local=JSON.parse(localStorage.getItem(storageKey())||'null');if(local?.revision===documentState.revision){tokens=normalizeTokens(local.tokens);dirty=true;status('A helyi nem mentett stílusokat visszaállítottuk.')}else status('Betöltve · '+documentState.revision+'. változat')}catch{status('A szerverváltozat betöltve; a sérült helyi mentést nem alkalmaztuk.')}
  $('#reload').hidden=true;controls();
  }finally{busy=false;preview()}
}
async function write(publish=false,restoreRevision){
  if(!documentState||invalid.size||busy)return;closeUsage();const before=structuredClone(tokens);busy=true;preview();let succeeded=false;
  try{
    if(await currentActor()!==actorId)throw new Error('A munkamenet megváltozott. Frissítsd az oldalt; a műveletet nem küldtük el.');
    const response=await fetch(presentationEndpoint,{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedRevision:documentState.revision,...(restoreRevision!==undefined?{restoreRevision:Number(restoreRevision)}:{tokens,publish})})}),body=await response.json();
    if(!response.ok||!body.ok){if(response.status===409)$('#reload').hidden=false;throw new Error(body.error?.message||'A mentés nem sikerült.')}
    documentState=body.data;tokens=normalizeTokens(documentState.draft.tokens);dirty=false;undo.push(before);try{localStorage.removeItem(storageKey())}catch{}controls();succeeded=true;status(restoreRevision!==undefined?'Korábbi változat visszaállítva piszkozatként.':publish?'A közös webhelystílusok publikálva.':'Piszkozat mentve. Az élő oldalak változatlanok.');
  }catch(error){tokens=before;dirty=true;persistLocal();status(error.message)}finally{busy=false;preview();if(succeeded&&$('#brand-action-dialog').open)$('#brand-action-dialog').close()}
}
$('#save').onclick=()=>write(false);$('#publish').onclick=()=>openAction('publish');$('#restore').onclick=()=>openAction('restore');
$('#undo').onclick=()=>{if(busy||!undo.length)return;tokens=undo.pop();dirty=true;persistLocal();controls();status('Helyi módosítás visszavonva. A szerver csak a Mentés után változik.')};
$('#device').onchange=()=>$('#preview').classList.toggle('mobile',$('#device').value==='mobile');
$('#reload').onclick=()=>{if(busy)return;if(dirty&&!confirm('A helyi stílusváltozatot a szerver aktuális változatára cseréled?'))return;try{localStorage.removeItem(storageKey())}catch{}load().catch(error=>status(error.message))};
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});
load().catch(error=>status(error.message));
