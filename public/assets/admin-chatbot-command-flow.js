/* Explicit, paired managed command/graph authoring. Local draft only. */
(() => {
 'use strict';
 const FLOW_LIMIT=40,streamMounts=new WeakMap();
 const roles={'role.owner':'Csatornatulajdonos','role.moderator':'Moderátor','role.vip':'VIP','role.subscriber':'Feliratkozó'};
 const ident=/^[a-zA-Z0-9_-]{1,123}$/u,token=/^[a-z0-9_]{1,32}$/u;
 const clean=(raw,optional=false)=>{
  if(typeof raw!=='string')return null;
  const text=raw.trim().normalize('NFC');
  if(optional&&!text)return '';
  if(!text||[...text].length>500||text.startsWith('/')||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(text.replaceAll('{{user.display_name}}',''))||text.split('{{user.display_name}}').length>17)return null;
  return text;
 };
 const streamLiteral=v=>{if(typeof v!=='string'||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v))return null;const t=v.normalize('NFC').trim();return t&&[...t].length<=500&&!t.startsWith('/')?t:null;};
 const shape=d=>d&&Array.isArray(d.commands)&&d.commands.length<=200&&Array.isArray(d.flows)&&d.flows.length<=FLOW_LIMIT&&Array.isArray(d.timers)&&typeof d.prefix==='string'&&d.commands.every(c=>c&&typeof c.id==='string'&&typeof c.trigger==='string'&&Array.isArray(c.aliases??[]))&&d.flows.every(f=>f&&typeof f.id==='string')&&new Set(d.commands.map(c=>c.id)).size===d.commands.length&&new Set(d.flows.map(f=>f.id)).size===d.flows.length;
 const action=(id,text)=>text?{id,kind:'action',action:{kind:'chat.reply',text}}:{id,kind:'stop'};
 function inspect(d,id){
  const c=d.commands.find(c=>c.id===id);
  if(!c||typeof c.actionRef!=='string'||!c.actionRef.startsWith('flow:')||c.replyMode!=='none'||c.template!==null||c.pointsCost!==0||c.availability!=='always'||c.argumentPolicy!==undefined)return null;
  const f=d.flows.find(f=>'flow:'+f.id===c.actionRef);
  if(!f||!ident.test(f.id)||f.trigger?.kind!=='chat.command'||f.trigger.reference!==c.id||!Array.isArray(f.nodes)||f.nodes.length!==3||!Array.isArray(f.edges)||f.edges.length!==2)return null;
  const root=f.nodes.find(n=>n.id===f.entry),yes=f.nodes.find(n=>n.id===f.edges.find(e=>e.from===f.entry&&e.when==='true')?.to),no=f.nodes.find(n=>n.id===f.edges.find(e=>e.from===f.entry&&e.when==='false')?.to);
  if(!root||root.kind!=='condition'||root.operator!=='eq'||root.value!==true||!Object.hasOwn(roles,root.variable)||!yes||!no||yes===no||yes.kind!=='action'||yes.action?.kind!=='chat.reply'||!clean(yes.action.text)||!(no.kind==='stop'||no.kind==='action'&&no.action?.kind==='chat.reply'&&clean(no.action.text)))return null;
  return {c,f,root,yes,no};
 }
 function focused(d,id){return JSON.stringify([d.commands.find(c=>c.id===id),d.flows.find(f=>'flow:'+f.id===d.commands.find(c=>c.id===id)?.actionRef)]);}
 function make(id,flowId,trigger,role,yes,no){
  const command={id,trigger,aliases:[],category:'Közösség',tags:['feltételes'],enabled:false,availability:'always',roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false},globalCooldownSeconds:15,userCooldownSeconds:30,pointsCost:0,replyMode:'none',template:null,actionRef:'flow:'+flowId,locale:'hu'};
  const flow={schemaVersion:1,id:flowId,enabled:false,trigger:{kind:'chat.command',reference:id},entry:'role',nodes:[{id:'role',kind:'condition',variable:role,operator:'eq',value:true},action('yes',yes),action('no',no)],edges:[{from:'role',to:'yes',when:'true'},{from:'role',to:'no',when:'false'}]};
  return {command,flow};
 }
 function mount(host,{read,apply,ready,context}){
  streamMounts.get(host)?.();
  const doc=host.ownerDocument;
  const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b;};
  const section=node('section');section.className='bot-card';section.id='managed-command-flow-builder';
  section.append(node('h3','Feltételes chatparancs · közös bot'),node('p','Egy parancs, egy szerepkörfeltétel, legfeljebb egy válasz. A hagyományos parancsválasz helyett ez a kapcsolt folyamat fut. Mentés és külön közösbot-aktiválás szükséges.'));
  const status=node('p');status.id='managed-command-flow-status';status.setAttribute('role','status');
  const fieldset=node('fieldset');fieldset.id='managed-command-flow-fields';const form=node('form');
  let editing=null;
  const field=(id,label,tag='input')=>{const l=node('label',label),n=node(tag);n.id=id;l.htmlFor=id;form.append(l,n);return n;};
  const trigger=field('managed-command-flow-trigger','Parancs neve (előtag nélkül)');trigger.maxLength=32;trigger.placeholder='kozosseg';
  const role=field('managed-command-flow-role','Hiteles Twitch-szerepkör','select');for(const [v,label] of Object.entries(roles)){const o=node('option',label);o.value=v;role.append(o);}role.value='role.subscriber';
  const yes=field('managed-command-flow-yes','Válasz, ha teljesül','textarea'),no=field('managed-command-flow-no','Válasz egyébként (üres = nincs válasz)','textarea');yes.maxLength=no.maxLength=500;yes.rows=no.rows=2;
  const submit=node('button','Letiltott parancs és folyamat hozzáadása');submit.type='submit';submit.id='managed-command-flow-add';const cancel=button('Mégse',()=>{editing=null;form.reset();role.value='role.subscriber';submit.textContent='Letiltott parancs és folyamat hozzáadása';cancel.hidden=true;});cancel.hidden=true;form.append(submit,cancel);fieldset.append(form);
  function draft(){if(!ready())throw Error('A piszkozat nem érhető el.');const d=read();if(!shape(d))throw Error('A teljes piszkozat nem ellenőrizhető.');return d;}
  function commit(d,message){if(new TextEncoder().encode(JSON.stringify(d)).length>65536)throw Error('A piszkozat túl nagy.');apply(d,message);}
  const collision=(d,name,id)=>d.commands.some(c=>c.id!==id&&[c.trigger,...(c.aliases??[])].some(n=>typeof n==='string'&&n.toLowerCase().split(' ')[0]===name));
  form.onsubmit=e=>{e.preventDefault();try{
   const d=draft(),name=trigger.value.trim().toLowerCase(),a=clean(yes.value),b=clean(no.value,true);
   if(!token.test(name)||a===null||b===null||!Object.hasOwn(roles,role.value))throw Error('Érvényes parancsnév és válasz szükséges. A néző neve a {{user.display_name}} változóval adható meg.');
   if(collision(d,name,editing?.id)||d.viewerRewards?.enabled===true&&d.prefix==='!'&&['pont','jutalmak','bevált','bevalt'].includes(name))throw Error('Ezzel a parancsnévvel vagy aliasszal már van beállítás.');
   if(editing){
    const pair=inspect(d,editing.id);if(!pair||focused(d,editing.id)!==editing.snapshot)throw Error('A parancspár időközben változott.');
    pair.c.trigger=name;pair.root.variable=role.value;pair.f.nodes=pair.f.nodes.map(n=>n.id===pair.yes.id?action(n.id,a):n.id===pair.no.id?action(n.id,b):n);
   }else{
    if(d.commands.length>=200||d.flows.length>=FLOW_LIMIT)throw Error('Nincs szabad parancs- vagy folyamathely.');
    const id=crypto.randomUUID(),flowId=crypto.randomUUID();if(d.commands.some(c=>c.id===id||c.id==='flow:'+flowId)||d.flows.some(f=>f.id===flowId))throw Error('Azonosítóütközés.');
    const {command,flow}=make(id,flowId,name,role.value,a,b);d.commands.push(command);d.flows.push(flow);
   }
   commit(d,'A kapcsolt parancs és folyamat a helyi piszkozatban van. Az éles bot változatlan.');
  }catch(err){status.textContent=err.message;}};
  const list=node('div');list.id='managed-command-flow-pairs';
  try{const d=read();if(!shape(d))throw Error("A piszkozat nem ellenőrizhető.");fieldset.disabled=!ready();for(const c of d.commands){
   const pair=inspect(d,c.id);if(!pair)continue;
   const card=node('article');card.className='bot-card';
   const same=pair.c.enabled===pair.f.enabled,enabled=same&&pair.c.enabled===true,snapshot=focused(d,c.id);
   card.append(node('strong',d.prefix+c.trigger+' · '+(same?(enabled?'engedélyezve':'letiltva'):'eltérő állapot')),node('p',roles[pair.root.variable]+': '+pair.yes.action.text+' · Egyébként: '+(pair.no.action?.text??'nincs válasz')));
   const edit=button('Szerkesztés',()=>{try{const current=draft(),p=inspect(current,c.id);if(!p||focused(current,c.id)!==snapshot)throw Error('A parancspár időközben változott.');editing={id:c.id,snapshot};trigger.value=p.c.trigger;role.value=p.root.variable;yes.value=p.yes.action.text;no.value=p.no.action?.text??'';submit.textContent='Pár módosítása a piszkozatban';cancel.hidden=false;trigger.focus();}catch(err){status.textContent=err.message;}});
   const toggle=button(enabled?'Mindkettő letiltása':'Mindkettő engedélyezése',()=>{try{const current=draft(),p=inspect(current,c.id);if(!p||focused(current,c.id)!==snapshot)throw Error('A parancspár időközben változott.');p.c.enabled=p.f.enabled=!enabled;commit(current,'A parancspár állapota a piszkozatban változott. Külön aktiválás szükséges.');}catch(err){status.textContent=err.message;}});
   const remove=button('Pár eltávolítása',()=>{try{const current=draft(),p=inspect(current,c.id);if(!p||focused(current,c.id)!==snapshot)throw Error('A parancspár időközben változott.');if(current.timers.some(t=>t?.rotation?.items?.some(i=>i.kind==='command'&&i.value===c.id))||current.flows.some(f=>f.id!==p.f.id&&f.trigger?.kind==='chat.command'&&f.trigger.reference===c.id))throw Error('Más beállítás hivatkozik a parancsra.');if(!window.confirm('Eltávolítod a parancsot és folyamatát a piszkozatból?'))return;current.commands=current.commands.filter(x=>x.id!==c.id);current.flows=current.flows.filter(x=>x.id!==p.f.id);commit(current,'A pár eltávolítva a helyi piszkozatból.');}catch(err){status.textContent=err.message;}});
   card.append(edit,toggle,remove);list.append(card);
  }}catch(err){fieldset.disabled=true;status.textContent=err.message;}
  const streamSection=node('section');streamSection.className='bot-card';streamSection.id='managed-stream-flow-builder';
  streamSection.append(node('h4','Adásindítási és adászárási üzenetek'),node('p','Egyetlen chatválasz a hiteles Twitch-adásállapothoz. A közös bothoz korrelált natív EventSub-kapcsolat és külön szerveroldali sémakapu szükséges; a piszkozat mentése nem kapcsolja be.'));
  const streamForm=node('form'),streamList=node('div'),streamStatus=node('p');streamStatus.setAttribute('role','status');
  const streamType=node('select'),streamTypeLabel=node('label','Adásesemény');streamType.id='managed-stream-flow-type';streamTypeLabel.htmlFor=streamType.id;
  const streamTypes={'stream.online':'Adás indul','stream.offline':'Adás véget ér'};
  for(const [v,label] of Object.entries(streamTypes)){const option=node('option',label);option.value=v;streamType.append(option);}
  const streamText=node('textarea'),streamLabel=node('label','Automatikus chatválasz (egyetlen sor, változó nélkül)');streamText.id='managed-stream-flow-message';streamLabel.htmlFor=streamText.id;streamText.maxLength=500;streamText.rows=2;
  const streamSubmit=node('button','Letiltott adásfolyamat hozzáadása');streamSubmit.type='submit';streamSubmit.id='managed-stream-flow-add';
  const streamCancel=button('Mégse',()=>{streamEdit=null;streamForm.reset();streamType.disabled=false;streamSubmit.textContent='Letiltott adásfolyamat hozzáadása';streamCancel.hidden=true;});
  let streamEdit=null;streamCancel.hidden=true;streamForm.append(streamTypeLabel,streamType,streamLabel,streamText,streamSubmit,streamCancel);
  const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
  const streamPair=f=>exact(f,['schemaVersion','id','enabled','trigger','entry','nodes','edges'])&&f.schemaVersion===1&&typeof f.enabled==='boolean'&&exact(f.trigger,['kind'])&&Object.hasOwn(streamTypes,f.trigger.kind)&&ident.test(f.id)&&Array.isArray(f.nodes)&&f.nodes.length===1&&Array.isArray(f.edges)&&f.edges.length===0&&exact(f.nodes[0],['id','kind','action'])&&typeof f.entry==='string'&&f.entry===f.nodes[0].id&&ident.test(f.entry)&&f.nodes[0].kind==='action'&&exact(f.nodes[0].action,['kind','text'])&&f.nodes[0].action.kind==='chat.reply'&&streamLiteral(f.nodes[0].action.text)===f.nodes[0].action.text?f:null;
  const nativeStates={ready:'Helyi függőség igazolt',disabled:'Kapu kikapcsolt',registration_not_ready:'Saját botregisztráció nem igazolt',dependency_not_verified:'Natív eseménykapcsolat vagy séma nem igazolt',unavailable:'Nem ellenőrizhető'};
  const readPanel=node('section');readPanel.className='bot-card managed-native-flow-readiness';const readStatus=node('p','Még nincs ellenőrzés.');readStatus.setAttribute('role','status');readStatus.id='managed-stream-flow-readiness-state';const readRows=node('ul');readRows.id='managed-stream-flow-readiness-rows';readRows.hidden=true;const readButton=button('Natív adásfüggőségek ellenőrzése',loadReadiness);readButton.id='managed-stream-flow-readiness-check';
  readPanel.append(node('h5','Natív közösbot-függőség · nincs élő művelet'),node('p','A stream.online/offline korrelált natív chatválasz nem az öt külön OBS-értesítő forrás. Csak helyi előfeltételeket vizsgálunk; küldés, tényleges adás és aktiválás nincs igazolva.'),readButton,readStatus,readRows);
  let sample=null,readEpoch=0,readBusy=false,readTimer=0,disposed=false,attached=false,detached=false,editContext=null;const toggles=[];
  const currentContext=()=>{try{const c=context?.();return ready()&&c&&Number.isSafeInteger(c.revision)&&c.revision>0&&typeof c.snapshot==='string'?c:null;}catch{return null;}};
  const exposed=()=>!disposed&&host.isConnected&&!host.closest('[hidden]')&&!document.hidden;
  const sameContext=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
  const freshSample=()=>sample&&exposed()&&sameContext(sample.context,currentContext())&&performance.now()<sample.expires;
  const canEnable=type=>!!freshSample()&&sample.rows.some(r=>r.type===type&&r.state==='ready');
  function syncRead(){const disabled=!exposed()||!currentContext()||readBusy;if(readButton.disabled!==disabled)readButton.disabled=disabled;for(const x of toggles){const block=!x.enabled&&!canEnable(x.type);if(x.button.disabled!==block)x.button.disabled=block;}}
  function clearRead(message,clearEdit=false){readEpoch++;clearTimeout(readTimer);readBusy=false;sample=null;readRows.replaceChildren();readRows.hidden=true;readStatus.textContent=message||'Új ellenőrzés szükséges.';if(clearEdit){streamEdit=null;editContext=null;streamForm.reset();streamText.value='';streamType.disabled=false;streamSubmit.textContent='Letiltott adásfolyamat hozzáadása';streamCancel.hidden=true;}syncRead();}
  function validNative(d,c){const n=d?.nativeChatFlows;return exact(d,['code','sources','overlayToken','chat','timerRuntime','nativeChatFlows','receipts24h','displayProof','checkedAtMs'])&&d.code==='ok'&&d.displayProof==='not_measured'&&Number.isSafeInteger(d.checkedAtMs)&&d.checkedAtMs>=0&&exact(d.chat,['localRegistration','activation','activeRevision'])&&['verified','not_verified','absent','unavailable'].includes(d.chat.localRegistration)&&exact(n,['draftRevision','rows'])&&n.draftRevision===c.revision&&Array.isArray(n.rows)&&n.rows.length===2&&n.rows.every((r,i)=>exact(r,['type','state'])&&r.type===Object.keys(streamTypes)[i]&&Object.hasOwn(nativeStates,r.state)&&(r.state!=='ready'||d.chat.localRegistration==='verified'));}
  async function loadReadiness(){
   if(readButton.disabled||!exposed())return;const c=currentContext();if(!c)return;
   clearRead('Saját natív függőségek ellenőrzése…');const turn=++readEpoch;readBusy=true;syncRead();
   try{const r=await fetch('/api/admin/chatbot/managed-stream-readiness',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});if(!r.ok)throw Error('READ');const d=await r.json();if(turn!==readEpoch)return;if(!exposed()||!sameContext(c,currentContext())||!validNative(d,c))throw Error('STALE');
    sample={context:c,rows:d.nativeChatFlows.rows,expires:performance.now()+30000};for(const row of sample.rows)readRows.append(node('li',streamTypes[row.type]+': '+nativeStates[row.state]));readRows.hidden=false;readStatus.textContent='Helyi állapot a mentett '+c.revision+'. piszkozatverzióhoz; a helyi változtatások nem aktiválódnak. Nem küldési bizonyíték.';readBusy=false;syncRead();readTimer=setTimeout(()=>clearRead('A függőség-ellenőrzés lejárt. Kérj újat.'),30000);
   }catch{if(turn===readEpoch){clearRead('A saját függőség nem ellenőrizhető vagy a piszkozat megváltozott. Nincs automatikus ismétlés.',true);}}
  }
  const life=new AbortController(),on=(target,event,fn,options={})=>target.addEventListener(event,fn,{...options,signal:life.signal});
  on(document,'chatbot-workspace-invalidated',()=>{disposed=true;clearRead('A munkaterület jogosultsága megváltozott.',true);streamForm.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);});
  on(window,'pagehide',()=>clearRead('A nézet bezárult.',true));on(document,'visibilitychange',()=>{if(document.hidden)clearRead('A nézet inaktív.',true);else syncRead();});
  on(document,'chatbot-status',()=>{if(sample&&!freshSample()||editContext&&!sameContext(editContext,currentContext()))clearRead('A mentett piszkozat vagy kapcsolat megváltozott.',true);else syncRead();});
  for(const name of ['input','change','chatbot-draft-changed'])on(document,name,e=>{if(e.target?.id==='draft')clearRead('A helyi piszkozat megváltozott. Új ellenőrzés szükséges.',true);},{capture:true});
  const observer=new MutationObserver(()=>{if(host.isConnected)attached=true;else if(attached){dispose();return;}if(attached&&(!exposed()||!currentContext())&&(sample||readBusy||streamEdit||streamText.value))clearRead('A nézet vagy a munkaterület állapota megváltozott.',true);else syncRead();});
  function dispose(){if(detached)return;detached=true;disposed=true;clearTimeout(readTimer);readEpoch++;observer.disconnect();life.abort();if(streamMounts.get(host)===dispose)streamMounts.delete(host);}
  streamMounts.set(host,dispose);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','disabled']});queueMicrotask(()=>{if(!host.isConnected)dispose();else{attached=true;syncRead();}});

  streamForm.onsubmit=e=>{e.preventDefault();try{
   const d=draft(),type=streamType.value,text=streamLiteral(streamText.value);if(!Object.hasOwn(streamTypes,type)||!text)throw Error('Érvényes, változó nélküli válasz szükséges.');
   if(!exposed()||!currentContext())throw Error('A piszkozat nem érhető el.');
   if(streamEdit){if(!sameContext(editContext,currentContext()))throw Error('A teljes piszkozat időközben változott.');const f=streamPair(d.flows.find(f=>f.id===streamEdit.id));if(!f||JSON.stringify(f)!==streamEdit.snapshot||f.trigger.kind!==type)throw Error('A folyamat időközben változott.');f.nodes[0].action.text=text;}
   else{if(d.flows.length>=FLOW_LIMIT||d.flows.some(f=>f.trigger?.kind===type))throw Error('Nincs szabad folyamathely, vagy már létezik ilyen adásesemény.');const id=crypto.randomUUID();if(d.flows.some(f=>f.id===id)||d.commands.some(c=>c.id==='flow:'+id))throw Error('Azonosítóütközés.');d.flows.push({schemaVersion:1,id,enabled:false,trigger:{kind:type},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});}
   commit(d,'Az adásesemény-folyamat a helyi piszkozatban van; külön szerveroldali ellenőrzés és aktiválás szükséges.');
  }catch(err){streamStatus.textContent=err.message;}};
  try{const d=read();if(shape(d))for(const raw of d.flows){
   const f=streamPair(raw);if(!f)continue;const snapshot=JSON.stringify(f),card=node('article');card.className='bot-card';
   card.append(node('strong',streamTypes[f.trigger.kind]+' · '+(f.enabled?'engedélyezve':'letiltva')),node('p',f.nodes[0].action.text));
   const current=()=>{if(!exposed()||!currentContext())throw Error('A piszkozat nem érhető el.');const d=draft(),now=streamPair(d.flows.find(x=>x.id===f.id));if(!now||JSON.stringify(now)!==snapshot)throw Error('A folyamat időközben változott.');return {d,now};};
   card.append(button('Adásválasz szerkesztése',()=>{try{const {now}=current();streamEdit={id:now.id,snapshot};editContext=currentContext();streamType.value=now.trigger.kind;streamType.disabled=true;streamText.value=now.nodes[0].action.text;streamSubmit.textContent='Adásválasz módosítása';streamCancel.hidden=false;streamText.focus();}catch(err){streamStatus.textContent=err.message;}}),
    (()=>{const b=button(f.enabled?'Adásfolyamat letiltása':'Adásfolyamat engedélyezése a piszkozatban',()=>{try{const {d,now}=current();if(!now.enabled&&(!canEnable(now.trigger.kind)||d.flows.some(x=>x.id!==now.id&&x.enabled===true&&x.trigger?.kind===now.trigger.kind)))throw Error('Friss, saját natív függőség-ellenőrzés és ütközésmentes adásfolyamat szükséges.');now.enabled=!now.enabled;commit(d,'Az adásfolyamat állapota a piszkozatban változott.');}catch(err){streamStatus.textContent=err.message;}});toggles.push({button:b,enabled:f.enabled,type:f.trigger.kind});return b;})(),button('Adásfolyamat eltávolítása',()=>{try{const {d,now}=current();if(!window.confirm('Eltávolítod az adásfolyamatot a piszkozatból?'))return;d.flows=d.flows.filter(x=>x.id!==now.id);commit(d,'Az adásfolyamat eltávolítva a helyi piszkozatból.');}catch(err){streamStatus.textContent=err.message;}}));
   streamList.append(card);
  }}catch{}
  streamSection.append(readPanel,streamForm,streamList,streamStatus);syncRead();
  const welcomeSection=node('section');welcomeSection.className='bot-card';welcomeSection.id='managed-welcome-builder';
  welcomeSection.append(node('h4','Néző köszöntése (24 óránként)'),node('p','Az első jogosult normál chatüzenetnél, nézőnként legfeljebb 24 óránként egyszer. Nem életében először író néző felismerése. A parancsok és kulcsszavak elsőbbséget élveznek; a mentés nem aktiválja.'));
  const welcomeForm=node('form'),welcomeList=node('div'),welcomeStatus=node('p');welcomeStatus.setAttribute('role','status');
  const welcomeText=node('textarea'),welcomeLabel=node('label','Köszöntő chatüzenet (változó nélkül)');welcomeText.id='managed-welcome-message';welcomeLabel.htmlFor=welcomeText.id;welcomeText.maxLength=500;welcomeText.rows=2;
  const welcomeSubmit=node('button','Letiltott köszöntő hozzáadása');welcomeSubmit.type='submit';welcomeSubmit.id='managed-welcome-add';
  let welcomeEdit=null;
  const welcomeCancel=button('Mégse',()=>{welcomeEdit=null;welcomeForm.reset();welcomeSubmit.textContent='Letiltott köszöntő hozzáadása';welcomeCancel.hidden=true;});welcomeCancel.hidden=true;
  const welcomePair=f=>f&&f.trigger?.kind==='chat.welcome'&&f.trigger.reference===undefined&&ident.test(f.id)&&Array.isArray(f.nodes)&&f.nodes.length===1&&Array.isArray(f.edges)&&f.edges.length===0&&f.entry===f.nodes[0].id&&f.nodes[0].kind==='action'&&f.nodes[0].action?.kind==='chat.reply'&&streamLiteral(f.nodes[0].action.text)?f:null;
  welcomeForm.onsubmit=e=>{e.preventDefault();try{
   const d=draft(),text=streamLiteral(welcomeText.value);if(!text)throw Error('Érvényes, változó nélküli üzenet szükséges.');
   if(welcomeEdit){const f=welcomePair(d.flows.find(f=>f.id===welcomeEdit.id));if(!f||JSON.stringify(f)!==welcomeEdit.snapshot)throw Error('A köszöntő időközben változott.');f.nodes[0].action.text=text;}
   else{if(d.flows.length>=FLOW_LIMIT||d.flows.some(f=>f.trigger?.kind==='chat.welcome')||d.commands.some(c=>c.id==='builtin-welcome-24h'))throw Error('Nincs szabad folyamathely, vagy már létezik köszöntő / ütköző parancs.');const id=crypto.randomUUID();if(d.flows.some(f=>f.id===id)||d.commands.some(c=>c.id==='flow:'+id))throw Error('Azonosítóütközés.');d.flows.push({schemaVersion:1,id,enabled:false,trigger:{kind:'chat.welcome'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});}
   commit(d,'A köszöntő a helyi piszkozatban van; külön ellenőrzés és aktiválás szükséges.');
  }catch(err){welcomeStatus.textContent=err.message;}};
  welcomeForm.append(welcomeLabel,welcomeText,welcomeSubmit,welcomeCancel);
  try{const d=read();if(shape(d))for(const raw of d.flows){
   const f=welcomePair(raw);if(!f)continue;const snapshot=JSON.stringify(f),card=node('article');card.className='bot-card';
   card.append(node('strong','Nézőköszöntés · '+(f.enabled?'engedélyezve':'letiltva')),node('p',f.nodes[0].action.text));
   const current=()=>{const d=draft(),now=welcomePair(d.flows.find(x=>x.id===f.id));if(!now||JSON.stringify(now)!==snapshot)throw Error('A köszöntő időközben változott.');return {d,now};};
   card.append(button('Köszöntő szerkesztése',()=>{try{const {now}=current();welcomeEdit={id:now.id,snapshot};welcomeText.value=now.nodes[0].action.text;welcomeSubmit.textContent='Köszöntő módosítása';welcomeCancel.hidden=false;welcomeText.focus();}catch(err){welcomeStatus.textContent=err.message;}}),
    button(f.enabled?'Köszöntő letiltása':'Köszöntő engedélyezése a piszkozatban',()=>{try{const {d,now}=current();if(!now.enabled&&(d.flows.some(x=>x.id!==now.id&&x.enabled===true&&x.trigger?.kind==='chat.welcome')||d.commands.some(c=>c.id==='builtin-welcome-24h')))throw Error('Másik köszöntő vagy ütköző parancs létezik.');now.enabled=!now.enabled;commit(d,'A köszöntő állapota a piszkozatban változott.');}catch(err){welcomeStatus.textContent=err.message;}}),
    button('Köszöntő eltávolítása',()=>{try{const {d,now}=current();if(!window.confirm('Eltávolítod a köszöntőt a piszkozatból?'))return;d.flows=d.flows.filter(x=>x.id!==now.id);commit(d,'A köszöntő eltávolítva a helyi piszkozatból.');}catch(err){welcomeStatus.textContent=err.message;}}));
   welcomeList.append(card);
  }}catch{}
  welcomeSection.append(welcomeForm,welcomeList,welcomeStatus);
  const aliasSection=node('section');aliasSection.className='bot-card';aliasSection.id='managed-keyword-alias-builder';
  aliasSection.append(node('h4','Kulcsszógyűjtemény · egy közös válasz'),node('p','2–8 különböző egészszavas kifejezés, | jellel elválasztva. A sorrendben első illeszkedő szabály válaszol, szabályonként 60 mp korláttal. Nem reguláris kifejezés; a piszkozat mentése nem kapcsolja be.'));
  const control=/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
  const keywordValue=raw=>{
   if(typeof raw!=='string'||raw.length>256||control.test(raw))return null;
   const v=raw.trim().normalize('NFC').toLowerCase().normalize('NFC').replace(/\p{Zs}+/gu,' '),words=v.split(' ');
   return v&&[...v].length<=40&&words.length<=5&&words.every(w=>/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(w)&&!/[_-]$/u.test(w)&&[...w].length<=40)?v:null;
  };
  const aliasesValue=raw=>{
   if(typeof raw!=='string'||raw.length>1024||control.test(raw))return null;
   const pieces=raw.split('|');if(pieces.length<2||pieces.length>8)return null;
   const aliases=pieces.map(keywordValue);return aliases.some(a=>a===null)||new Set(aliases).size!==aliases.length?null:aliases;
  };
  const aliasesFor=f=>f?.trigger?.kind==='chat.keyword.any'?(aliasesValue(f.trigger.reference)??[]):f?.trigger?.kind==='chat.keyword'?[keywordValue(f.trigger.reference)].filter(Boolean):[];
  const aliasForm=node('form'),aliasList=node('div'),aliasStatus=node('p');aliasStatus.setAttribute('role','status');
  const aliasInput=node('input'),aliasLabel=node('label','Kulcsszavak (| jellel elválasztva)');aliasInput.id='managed-keyword-alias-input';aliasInput.maxLength=720;aliasLabel.htmlFor=aliasInput.id;aliasInput.placeholder='szia | sziasztok | helló | hello';
  const aliasText=node('textarea'),aliasTextLabel=node('label','Közös chatválasz (változó nélkül)');aliasText.id='managed-keyword-alias-message';aliasText.maxLength=500;aliasText.rows=2;aliasTextLabel.htmlFor=aliasText.id;
  const aliasSubmit=node('button','Letiltott kulcsszógyűjtemény hozzáadása');aliasSubmit.type='submit';aliasSubmit.id='managed-keyword-alias-add';
  let aliasEdit=null;
  const aliasCancel=button('Mégse',()=>{aliasEdit=null;aliasForm.reset();aliasSubmit.textContent='Letiltott kulcsszógyűjtemény hozzáadása';aliasCancel.hidden=true;});aliasCancel.hidden=true;
  const aliasPair=f=>f&&f.trigger?.kind==='chat.keyword.any'&&aliasesValue(f.trigger.reference)&&ident.test(f.id)&&Array.isArray(f.nodes)&&f.nodes.length===1&&Array.isArray(f.edges)&&f.edges.length===0&&f.entry===f.nodes[0].id&&f.nodes[0].kind==='action'&&f.nodes[0].action?.kind==='chat.reply'&&streamLiteral(f.nodes[0].action.text)?f:null;
  const overlap=(d,aliases,id)=>d.flows.some(f=>f.id!==id&&aliasesFor(f).some(x=>aliases.includes(x)));
  aliasForm.onsubmit=e=>{e.preventDefault();try{
   const d=draft(),aliases=aliasesValue(aliasInput.value),text=streamLiteral(aliasText.value);
   if(!aliases||!text)throw Error('2–8 különböző érvényes kifejezés és változó nélküli válasz szükséges.');
   if(overlap(d,aliases,aliasEdit?.id))throw Error('Ütközés: egy kifejezés már szerepel másik kulcsszófolyamatban.');
   if(aliasEdit){const f=aliasPair(d.flows.find(f=>f.id===aliasEdit.id));if(!f||JSON.stringify(f)!==aliasEdit.snapshot)throw Error('A kulcsszógyűjtemény időközben változott.');f.trigger.reference=aliases.join(' | ');f.nodes[0].action.text=text;}
   else{if(d.flows.length>=FLOW_LIMIT)throw Error('Nincs szabad folyamathely.');const id=crypto.randomUUID();if(d.flows.some(f=>f.id===id)||d.commands.some(c=>c.id==='flow:'+id))throw Error('Azonosítóütközés.');d.flows.push({schemaVersion:1,id,enabled:false,trigger:{kind:'chat.keyword.any',reference:aliases.join(' | ')},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});}
   commit(d,'A kulcsszógyűjtemény a helyi piszkozatban van; külön ellenőrzés és aktiválás szükséges.');
  }catch(err){aliasStatus.textContent=err.message;}};
  aliasForm.append(aliasLabel,aliasInput,aliasTextLabel,aliasText,aliasSubmit,aliasCancel);
  try{const d=read();if(shape(d))for(const raw of d.flows){
   const f=aliasPair(raw);if(!f)continue;const snapshot=JSON.stringify(f),card=node('article');card.className='bot-card';
   card.append(node('strong',f.trigger.reference+' · '+(f.enabled?'engedélyezve':'letiltva')),node('p',f.nodes[0].action.text));
   const current=()=>{const d=draft(),now=aliasPair(d.flows.find(x=>x.id===f.id));if(!now||JSON.stringify(now)!==snapshot)throw Error('A kulcsszógyűjtemény időközben változott.');return {d,now};};
   card.append(button('Kulcsszógyűjtemény szerkesztése',()=>{try{const {now}=current();aliasEdit={id:now.id,snapshot};aliasInput.value=now.trigger.reference;aliasText.value=now.nodes[0].action.text;aliasSubmit.textContent='Kulcsszógyűjtemény módosítása';aliasCancel.hidden=false;aliasInput.focus();}catch(err){aliasStatus.textContent=err.message;}}),
    button(f.enabled?'Kulcsszógyűjtemény letiltása':'Kulcsszógyűjtemény engedélyezése a piszkozatban',()=>{try{const {d,now}=current();if(!now.enabled&&overlap(d,aliasesValue(now.trigger.reference),now.id))throw Error('Ütközés: egy kifejezés már szerepel másik folyamatban.');now.enabled=!now.enabled;commit(d,'A kulcsszógyűjtemény állapota a piszkozatban változott.');}catch(err){aliasStatus.textContent=err.message;}}),
    button('Kulcsszógyűjtemény eltávolítása',()=>{try{const {d,now}=current();if(!window.confirm('Eltávolítod a kulcsszógyűjteményt a piszkozatból?'))return;d.flows=d.flows.filter(x=>x.id!==now.id);commit(d,'A kulcsszógyűjtemény eltávolítva a helyi piszkozatból.');}catch(err){aliasStatus.textContent=err.message;}}));
   aliasList.append(card);
  }}catch{}
  aliasSection.append(aliasForm,aliasList,aliasStatus);fieldset.append(list,streamSection,welcomeSection,aliasSection);section.append(fieldset,status);host.replaceChildren(section);
 }
 window.ChatbotManagedCommandFlow=Object.freeze({mount,normalizeStreamLiteral:streamLiteral});
})();
