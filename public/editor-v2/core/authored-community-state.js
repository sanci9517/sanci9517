/* Native read-only projection of SANCI's public participation domain. This
 * module never accepts or sends personal entry data, mutates a round, or
 * simulates a winner. It only renders the existing, site-scoped public DTO.
 */
const TYPE='communitystate';
const kinds=Object.freeze({
 game:Object.freeze({label:'Közös játék',query:'game',open:'Nyitva a jelentkezés',closed:'Lezárva a jelentkezés',empty:'Nincs aktív közös játék',command:'A Twitch-chatben írd be: !kor. Visszalépés: !kilep.',count:'Várakozók'}),
 giveaway:Object.freeze({label:'Nyereményjáték',query:'giveaway',open:'Nyitva a nevezés',closed:'Lezárva a nevezés',empty:'Nincs aktív nyereményjáték',command:'A Twitch-chatben írd be: !nyeremeny. Visszalépés: !visszavon.',count:'Érvényes nevezések'})
});
const kindFor=kind=>typeof kind==='string'&&Object.hasOwn(kinds,kind)?kinds[kind]:null;
const toggles=['showCount','showDeadline','showRules','showWinner'];
const plain=(value,max,{empty=false}={})=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)&&(empty||value.trim())?value.trim():null;
const safeTitle=value=>typeof value==='string'&&!/[\t\r\n]/.test(value)?plain(value,100):null;
const escDefault=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const issue=(field,message)=>({field,message});
export function communityStateFields(field){
 return {communitystate:[
  field('programKind','Közösségi program','select',{options:{game:'Közös játék',giveaway:'Nyereményjáték'},help:'A SANCI közösségi moduljának nyilvános, csak olvasható állapota. Nem állítja át a jelentkezést és nem sorsol nyertest.'}),
  field('title','Blokk címe','text',{max:100}),
  field('showCount','Várakozók vagy érvényes nevezések száma','boolean'),
  field('showDeadline','Határidő megjelenítése','boolean'),
  field('showRules','Program szabályainak megjelenítése','boolean'),
  field('showWinner','Közzétett nyertes megjelenítése','boolean',{help:'Csak valódi, már közzétett nyertes a nyereményjáték modulból.'}),
  field('visitorMode','Egyszerűsített látogatói nézet','boolean',{help:'Eltűnik az ellenőrzési időpont és a technikai frissítésgomb; a valós program állapota továbbra is automatikusan betöltődik.'})
 ]};
}
export function communityStateDefaults(type){
 return type===TYPE?{programKind:'game',title:'Jelenlegi állapot',showCount:true,showDeadline:true,showRules:true,showWinner:true,visitorMode:false}:{};
}
export function communityStateIssue(type,p){
 if(type!==TYPE)return null;
 if(!kindFor(p?.programKind))return issue('programKind','Válassz valódi közösségi programot.');
 if(!safeTitle(p.title))return issue('title','Adj meg érthető címet (legfeljebb 100 karakter).');
 for(const key of toggles)if(typeof p[key]!=='boolean')return issue(key,'Válassz megjelenítési beállítást.');
 if(Object.hasOwn(p,'visitorMode')&&typeof p.visitorMode!=='boolean')return issue('visitorMode','Válassz megjelenítési beállítást.');
 return null;
}
export function communityStateHtml(node,p,{esc=escDefault,editor=false}={}){
 if(node?.type!==TYPE)return null;
 const problem=communityStateIssue(TYPE,p);
 if(problem)return '<p class="creator-community-state-status" role="status">'+esc(editor?problem.message:'A program állapota jelenleg nem ellenőrizhető.')+'</p>';
 const config=kinds[p.programKind],visitor=p.visitorMode===true;
 return '<section class="creator-community-state" aria-label="'+esc(p.title)+'" data-creator-community-state="'+p.programKind+'"'+
  toggles.map(key=>' data-community-'+key.replace(/[A-Z]/g,ch=>'-'+ch.toLowerCase())+'="'+String(p[key])+'"').join('')+
  (editor?' data-community-editor="1"':'')+(visitor?' data-community-visitor="1"':'')+' data-community-state="idle">'+
  '<h2 class="creator-community-state-title">'+esc(p.title)+'</h2>'+
  '<p class="creator-community-state-kind">'+config.label+'</p>'+
  '<p class="creator-community-state-status" data-community-status role="status" aria-live="polite" aria-atomic="true">'+
   (editor?'A szerkesztő nem kér le közösségi adatot.':visitor?'Hamarosan mutatjuk az aktuális programot.':'Az állapot még nincs ellenőrizve. A chatparancsokat csak a meghirdetett programnál használd.')+'</p>'+
  '<div class="creator-community-state-details" data-community-details hidden></div>'+
  '<button class="creator-community-state-refresh" type="button" data-community-refresh'+(editor?' disabled':' hidden')+'>Állapot frissítése</button>'+
  '</section>';
}
const DAY=86400000;
export function normalizeCommunityStateResponse(kind,payload,now=Date.now()){
 const config=kindFor(kind);
 if(!config||payload?.ok!==true||!Number.isFinite(now))return null;
 const data=payload.data;
 if(data===null)return {state:'empty',round:null};
 if(!data||typeof data!=='object'||Array.isArray(data)||!['open','closed','paused'].includes(data.state))return null;
 const title=plain(data.title,100),rules=plain(data.rules,2000,{empty:true}),deadline=data.deadline;
 if(!title||rules===null||!Number.isSafeInteger(data.count)||data.count<0||data.count>500||
  deadline!==null&&(!Number.isSafeInteger(deadline)||deadline<0||deadline>now+31*DAY))return null;
 // Only a published winner from the existing public giveaway projection is
 // displayable. A game round cannot expose entrant names at all.
 const winner=data.winner;
 if(winner!==null&&(kind!=='giveaway'||data.state!=='closed'||typeof winner!=='string'||!/^[A-Za-z0-9_]{1,25}$/.test(winner)))return null;
 // A response reported open can arrive just after its deadline. Don't infer
 // the storage state; withhold actionable chat instructions and ask to refresh.
 if(data.state==='open'&&deadline!==null&&deadline<=now)return {state:'expired',round:{title,rules,deadline,count:data.count,winner}};
 return {state:data.state,round:{title,rules,deadline,count:data.count,winner}};
}
const stamp=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'});
const number=new Intl.NumberFormat('hu-HU');
const active=new WeakSet(),pendingByDocument=new WeakMap();
function request(doc,kind,fetchImpl){
 let pending=pendingByDocument.get(doc);if(!pending){pending=new Map();pendingByDocument.set(doc,pending);}
 if(pending.has(kind))return pending.get(kind);
 const promise=Promise.resolve().then(async()=>{
  const response=await fetchImpl('/api/public/community-participation?kind='+encodeURIComponent(kind),{
   method:'GET',credentials:'omit',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(6000)
  });
  return response.ok?normalizeCommunityStateResponse(kind,await response.json()):null;
 }).catch(()=>null);
 pending.set(kind,promise);void promise.then(()=>{if(pending.get(kind)===promise)pending.delete(kind)});return promise;
}
function renderDetails(doc,host,round,kind,state){
 const config=kinds[kind],details=host.querySelector('[data-community-details]');
 const show=key=>host.dataset['community'+key[0].toUpperCase()+key.slice(1)]==='true';
 const element=(tag,className,value)=>{const node=doc.createElement(tag);node.className=className;node.textContent=value;return node};
 details.replaceChildren();
 if(!round){details.hidden=true;return}
 // The source is always text, not markup or a link.
 details.append(element('h3','creator-community-state-round-title',round.title));
 const facts=element('dl','creator-community-state-facts','');
 const row=(label,value)=>{const wrap=element('div','creator-community-state-row','');wrap.append(element('dt','creator-community-state-term',label),element('dd','creator-community-state-value',value));facts.append(wrap)};
 if(show('showCount'))row(config.count,number.format(round.count));
 if(show('showDeadline')&&round.deadline!==null)row('Határidő',stamp.format(new Date(round.deadline))+' (magyar idő)');
 if(show('showRules')&&round.rules)row('Szabályok',round.rules);
 if(show('showWinner')&&kind==='giveaway'&&round.winner)row('Közzétett nyertes',round.winner);
 if(facts.children.length)details.append(facts);
 if(state==='open')details.append(element('p','creator-community-state-instructions',config.command));
 details.hidden=false;
}
export function activateCommunityStates(root,{preview=false,enabled=true,fetchImpl=globalThis.fetch}={}){
 for(const host of root.querySelectorAll('[data-creator-community-state]')){
  const status=host.querySelector('[data-community-status]'),details=host.querySelector('[data-community-details]'),button=host.querySelector('[data-community-refresh]');
  const kind=host.dataset.creatorCommunityState,config=kindFor(kind);
  if(!status||!details||!button||!config||active.has(host))continue;
  if(!enabled||preview||host.dataset.communityEditor==='1'){
   button.hidden=false;button.disabled=true;details.replaceChildren();details.hidden=true;
   host.dataset.communityState=enabled?'preview':'unavailable';
   status.textContent=enabled?'Az előnézet nem kér le közösségi adatot.':'Ez a közösségi adatforrás ezen a webhelyen nem érhető el.';
   continue;
  }
  const visitor=host.dataset.communityVisitor==='1';active.add(host);button.hidden=visitor;
  const doc=host.ownerDocument,view=doc.defaultView;
  let busy=false,expiryTimer=null;
  const show=(state,message)=>{host.dataset.communityState=state;status.textContent=message};
  // This is a one-shot local deadline warning, not a network poll. Last
  // observed open data is never kept actionable after its own cutoff.
  const expire=(round,checkedAt)=>{
   if(!view||round.deadline===null)return;
   const until=round.deadline-Date.now();
   if(until>2_147_483_647)return;
   const warning=()=>{
    expiryTimer=null;if(!host.isConnected)return;
    renderDetails(doc,host,round,kind,'expired');
    show('expired',visitor?'A jelentkezési idő lejárt. Találkozunk a következő alkalommal!':'A határidő lejárt. Ellenőrizd újra az aktuális állapotot. · Ellenőrizve: '+checkedAt+' (magyar idő)');
   };
   if(until<=0)warning();else expiryTimer=view.setTimeout(warning,until+1);
  };
  const load=async()=>{
   if(busy||!host.isConnected)return;
   busy=true;button.disabled=true;host.setAttribute('aria-busy','true');if(expiryTimer!==null){view?.clearTimeout(expiryTimer);expiryTimer=null;}
   details.replaceChildren();details.hidden=true;show('loading',visitor?'Hamarosan mutatjuk az aktuális programot.':'A program állapotának ellenőrzése…');
   try{
    const result=await request(doc,kind,fetchImpl);
    if(!host.isConnected)return;
    if(!result){show('unavailable',visitor?'Nézz vissza hamarosan a következő programért!':'Az állapot most nem ellenőrizhető. Nézz vissza később, vagy próbáld újra.');return}
    const checkedAt=stamp.format(new Date());
    const label={open:config.open,closed:config.closed,empty:config.empty,paused:'A chatjelentkezés szünetel',expired:'A határidő lejárt. Ellenőrizd újra az aktuális állapotot.'}[result.state];
    renderDetails(doc,host,result.round,kind,result.state);
    show(result.state,visitor?(result.state==='empty'?(kind==='game'?'Most pihen a játéktér. Találkozunk a következő közös játékon!':'Most nincs aktív nyereményjáték. Nézz vissza a következő alkalommal!'):result.state==='expired'?'A jelentkezési idő lejárt.':label):label+' · Ellenőrizve: '+checkedAt+' (magyar idő)');
    if(result.state==='open')expire(result.round,checkedAt);
   }finally{
    busy=false;if(host.isConnected){button.disabled=false;host.removeAttribute('aria-busy')}
   }
  };
  button.addEventListener('click',()=>{void load()});void load();
 }
}
