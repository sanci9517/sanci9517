import {SITE_MOTION_POLICIES} from '../editor-v2/core/site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=E';
import {TOKEN_SPECS,defaultTokens,normalizeTokens,tokenValue,applyTokenVariables} from '../editor-v2/core/design-tokens.js?v=20261222-res013-font-registry-v2&yts=E';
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
function lockFields(value){
 for(const node of document.querySelectorAll('#controls input,#controls select,#brand-groups button,#history,#device,#brand-action-close,#brand-action-cancel,#brand-action-confirm'))node.disabled=value;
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
      inputs.append(input);const help=document.createElement('small');help.textContent=spec.kind==='motion-policy'?'Külön mentés és publikálás szükséges. A finom mód felezi az elmozdulásokat. Az automatikus kímélő mód helyben statikus megjelenítésre vált, ha a böngésző legfeljebb két elérhető processzort jelez vagy lassú kijelzőfrissítést támogat; nem küld eszközadatot. A csökkentett mozgás mindig elsőbbséget élvez.':spec.kind==='length'?'Példa: 16px vagy 1rem. Csak az ehhez a közös értékhez kapcsolt mezők változnak.':'Az Editorban a mező Közös stílus választójával kapcsolhatod hozzá az elemeket.';row.append(label,inputs,help);section.append(row);
    }
    host.append(section);
  }
  selectGroup(activeGroup);
  const history=$('#history');history.replaceChildren();const entries=[documentState.published,...(documentState.history||[]).toReversed()].filter(Boolean),seen=new Set();
  for(const entry of entries){if(seen.has(entry.revision))continue;seen.add(entry.revision);const option=document.createElement('option');option.value=String(entry.revision);option.textContent=`${entry.revision}. változat · ${entry.status==='published'?'publikált':'piszkozat'} · ${new Date(entry.updatedAt).toLocaleString('hu-HU')}`;history.append(option)}$('#restore').disabled=!entries.length;
  preview();
}
async function load(){
  if(busy)return;busy=true;preview();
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
  if(!documentState||invalid.size||busy)return;const before=structuredClone(tokens);busy=true;preview();let succeeded=false;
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
