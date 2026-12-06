/* SANCI chatbot: visual draft-only editor. The server compiler remains authoritative. */
(() => {
  'use strict';
  const root = document.getElementById('chatbot-flow-editor');
  const draftBox = document.getElementById('draft');
  const saveButton = document.getElementById('save');
  const simulateButton = document.getElementById('simulate');
  const simulatorResult = document.getElementById('result');
  if (!root || !draftBox || !saveButton || !simulateButton) return;

  const triggers = {
    'chat.command': 'Chatparancs', 'chat.keyword': 'Kulcsszó a chatben', timer: 'Időzítő',
    'stream.online': 'Adás indul', 'stream.offline': 'Adás véget ér', 'channel.follow': 'Követés',
    'channel.subscribe': 'Feliratkozás', 'channel.subscription.message': 'Feliratkozási üzenet',
    'channel.raid': 'Raid fogadása', 'channel.cheer': 'Cheer',
    'channel.subscription.gift':'Ajándék feliratkozás', 'channel.hype_train.begin':'Hype Train indul', 'channel.hype_train.end':'Hype Train véget ér',
    'channel.channel_points_custom_reward_redemption.add': 'Twitch csatornapont-beváltás',
    'community.queue.join': 'Jelentkezés közös játékra', 'community.giveaway.close': 'Nyereményjáték lezárása',
    'admin.manual': 'Kézi próba',
  };
  const actions = {
    'chat.reply': 'Chatüzenet küldése', 'overlay.emit': 'Overlay jelzés',
    'chat.announcement': 'Chat kiemelt bejelentés', 'twitch.shoutout': 'Shoutout',
    'counter.increment': 'Számláló növelése', 'loyalty.credit': 'SANCI pont jóváírása',
    'admin.notify': 'Admin értesítés', 'community.join': 'Közös játék jelentkezés',
  };
  const kinds = {action:'Művelet',condition:'Feltétel',chance:'Valószínűség',delay:'Késleltetés',stop:'Leállítás'};
  const outcomes = {true:'Igaz',false:'Hamis',success:'Siker',failure:'Hiba',next:'Tovább'};
  const variables = {
    'user.id':'string','user.display_name':'string','channel.id':'string','channel.name':'string',
    'args.text':'string','stream.game':'string','stream.category_id':'string','stream.uptime_seconds':'number',
    'stream.live':'boolean','site.url':'string','points.balance':'number','command.count':'number',
    'schedule.next':'string','event.viewer_count':'number','event.source_channel_id':'string','event.source_user_id':'string',
    'event.reward_id':'string','event.amount':'number','event.level':'number','message.text':'string','clock.minute':'number',
    'role.owner':'boolean','role.moderator':'boolean','role.vip':'boolean','role.subscriber':'boolean',
    'role.regular':'boolean','cooldown.ready':'boolean',platform:'string',
  };
  const providerTriggers = new Set(['channel.raid','channel.follow','channel.subscribe','channel.subscription.message','stream.online','stream.offline','channel.cheer','channel.subscription.gift','channel.hype_train.begin','channel.hype_train.end','channel.channel_points_custom_reward_redemption.add']);
  const commonVariables = ['channel.id','platform'];
  const eventVariables = {
    'chat.keyword':['user.id','role.owner','role.moderator','role.vip','role.subscriber'],
    'chat.command':['user.id','role.owner','role.moderator','role.vip','role.subscriber'],
    'channel.raid':['event.source_channel_id','event.source_user_id','event.viewer_count','user.id','user.display_name'],
    'channel.follow':['user.id','user.display_name'], 'channel.subscribe':['user.id','user.display_name'],
    'channel.subscription.message':['user.id','user.display_name','event.amount'],
    'channel.cheer':['event.amount'], 'channel.subscription.gift':['event.amount'], 'channel.hype_train.begin':['event.amount','event.level'], 'channel.hype_train.end':['event.amount','event.level'], 'channel.channel_points_custom_reward_redemption.add':['event.reward_id','event.amount'], 'stream.online':['stream.live'], 'stream.offline':['stream.live'],
  };
  const liveVariables = trigger => new Set([...commonVariables,...(Object.hasOwn(eventVariables,trigger)?eventVariables[trigger]:[])]);
  const keywordOk=v=>typeof v==='string'&&[...v.trim().normalize('NFC')].length<=40&&/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(v.trim().normalize('NFC'))&&!/[_-]$/u.test(v.trim());
  const triggerLabel = kind => (Object.hasOwn(triggers,kind)?triggers[kind]:'Ismeretlen esemény')+((kind==='chat.command'||kind==='chat.keyword')?'':providerTriggers.has(kind)?' · külön EventSub szükséges':' · csak szimuláció');
  const twitchIds = new Set(['user.id','channel.id','event.source_channel_id','event.source_user_id','stream.category_id']);
  const operators = {eq:'Egyenlő',neq:'Nem egyenlő',lt:'Kisebb',lte:'Legfeljebb',gt:'Nagyobb',gte:'Legalább',contains:'Tartalmazza'};
  const overlayEvents = {custom:'Egyedi',raid:'Raid',follow:'Követés',sub:'Feliratkozás',resub:'Újrafeliratkozás',cheer:'Cheer',online:'Adás indul',offline:'Adás véget ér',reward:'Jutalom',milestone:'Mérföldkő'};
  const targets = {'event.source_channel_id':'Forráscsatorna','event.source_user_id':'Forrásfelhasználó','user.id':'Érintett felhasználó'};
  const requiredReferences = new Set(['chat.command','chat.keyword','timer']);
  const optionalReferences = new Set(['channel.channel_points_custom_reward_redemption.add','community.queue.join','community.giveaway.close']);
  const colors = {primary:'Alapértelmezett',blue:'Kék',green:'Zöld',orange:'Narancs',purple:'Lila'};
  const max = {flows:20,nodes:32,actions:10,edges:64,branches:8};
  const idOk = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) && !['__proto__','prototype','constructor'].includes(value);
  const twitchIdOk = value => typeof value === 'string' && /^[1-9][0-9]{0,31}$/.test(value);
  const integer = (value,min,maxValue) => Number.isSafeInteger(value) && value>=min && value<=maxValue;
  const own = (obj,key) => !!obj && Object.hasOwn(obj,key);
  const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const newId = prefix => prefix + '-' + crypto.randomUUID();
  const textSafe = value => typeof value==='string' && [...value].length<=500 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
  const tokens = value => typeof value==='string' ? [...value.matchAll(/\{\{([a-z0-9_.]+)\}\}/g)].map(m=>m[1]) : [];
  const templateOk = value => textSafe(value) && !!value.trim() && tokens(value).length<=16 && tokens(value).every(x=>own(variables,x)) && !/[{}]/.test(value.replace(/\{\{([a-z0-9_.]+)\}\}/g,''));
  const edgesAllowed = node => node?.kind==='condition'||node?.kind==='chance'?['true','false']:node?.kind==='action'?['success','failure']:node?.kind==='delay'?['next']:[];
  const operatorsFor = v => variables[v]==='number'?['eq','neq','lt','lte','gt','gte']:variables[v]==='boolean'?['eq','neq']:['eq','neq','contains'];
  const defaultValue = v => variables[v]==='number'?0:variables[v]==='boolean'?true:twitchIds.has(v)?'100':'példa';
  const optionPairs = obj => Object.entries(obj);
  const displayId = value => typeof value==='string'?value.slice(-12):'ismeretlen';
  const safeString = value => value===null||value===undefined?'':typeof value==='object'?'Érvénytelen érték':String(value);
  let selectedFlow = null, selectedNode = null, chosenTemplate = 'reply', ownWrite = false;
  let graphObserver, graphFrame, graphCards = new Map(), checkList, eligibility, traceArea, simulationSnapshot = null, simulationResult = null;

  function element(tag,className,content) {
    const e=document.createElement(tag); if(className)e.className=className;if(content!==undefined)e.textContent=safeString(content);return e;
  }
  function button(label,fn,{id,title,disabled=false,className}={}) {
    const b=element('button',className,label);b.type='button';b.disabled=disabled;if(id)b.id=id;if(title)b.title=title;
    b.addEventListener('click',fn);return b;
  }
  function selectField(id,label,options,value,change,{disabled=false}={}) {
    const box=element('label','cb-flow-field');box.htmlFor=id;box.append(element('span','cb-flow-label',label));
    const select=element('select');select.id=id;select.disabled=disabled;
    for(const [key,name] of options){select.append(new Option(name,key));}
    if(value!==undefined && !options.some(([k])=>String(k)===safeString(value))) select.append(new Option('Ismeretlen érték: '+safeString(value),safeString(value)));
    if(value!==undefined)select.value=safeString(value);
    if(change)select.addEventListener('change',()=>change(select.value));
    box.append(select);return box;
  }
  function inputField(id,label,value,change,options={}) {
    const box=element('label','cb-flow-field');box.htmlFor=id;box.append(element('span','cb-flow-label',label));
    const inp=element(options.multiline?'textarea':'input');inp.id=id;if(!options.multiline)inp.type=options.type||'text';else inp.rows=3;
    inp.value=safeString(value);
    if(options.min!==undefined)inp.min=String(options.min);if(options.max!==undefined)inp.max=String(options.max);if(options.type==='number')inp.step='1';
    if(options.maxLength!==undefined)inp.maxLength=options.maxLength;if(options.placeholder)inp.placeholder=options.placeholder;
    if(options.disabled)inp.disabled=true;
    inp.addEventListener('input',()=>change(options.type==='number'?(inp.value===''?null:Number(inp.value)):inp.value));box.append(inp);return box;
  }
  function readDraft() {
    try {if(draftBox.value.length>262144)return null;const d=JSON.parse(draftBox.value);if(!isObject(d)||!Array.isArray(d.flows)||d.flows.length>max.flows||!Array.isArray(d.commands)||!Array.isArray(d.timers))return null;return d;} catch{return null;}
  }
  function flowShape(f) {
    return isObject(f)&&idOk(f.id)&&isObject(f.trigger)&&typeof f.trigger.kind==='string'&&(f.trigger.reference===undefined||typeof f.trigger.reference==='string')&&Array.isArray(f.nodes)&&f.nodes.length<=max.nodes&&f.nodes.every(n=>isObject(n)&&idOk(n.id)&&typeof n.kind==='string'&&own(kinds,n.kind)&&(n.kind!=='condition'||typeof n.variable==='string'&&typeof n.operator==='string')&&(n.kind!=='action'||isObject(n.action)&&typeof n.action.kind==='string'&&(n.action.event===undefined||typeof n.action.event==='string')))&&new Set(f.nodes.map(n=>n.id)).size===f.nodes.length&&Array.isArray(f.edges)&&f.edges.length<=max.edges&&f.edges.every(e=>isObject(e)&&typeof e.from==='string'&&typeof e.to==='string'&&typeof e.when==='string');
  }
  function ensureSelection(d) {
    let index=d.flows.findIndex(f=>f?.id===selectedFlow);if(index<0){index=0;selectedFlow=d.flows[0]?.id??null;selectedNode=null;}
    const f=d.flows[index];if(flowShape(f)&&!f.nodes.some(n=>n.id===selectedNode))selectedNode=f.nodes.find(n=>n.id===f.entry)?.id??f.nodes[0]?.id??null;
    return {f,index,node:flowShape(f)?f.nodes.find(n=>n.id===selectedNode):null};
  }
  function notify(message) {const status=document.getElementById('cb-flow-local-status');if(status)status.textContent=message;}
  function writeDraft(mutator,{refresh=true}={}) {
    if(saveButton.disabled)return;
    const d=readDraft();if(!d){notify('A haladó JSON érvénytelen; javítsd a vizuális szerkesztés előtt.');return;}
    const {f,index,node}=ensureSelection(d);
    try {if(mutator(d,f,index,node)===false)return;} catch {notify('A művelet nem hajtható végre ezen a piszkozaton.');return;}
    const json=JSON.stringify(d,null,2);if(JSON.stringify(d).length>65536){notify('A teljes piszkozat meghaladná a 64 KiB-os korlátot.');return;}
    if(draftBox.value!==json){simulationSnapshot=null;simulationResult=null;draftBox.value=json;ownWrite=true;try{draftBox.dispatchEvent(new Event('chatbot-draft-changed'));}finally{ownWrite=false;}}
    if(refresh)render();else {const current=ensureSelection(d);updateOverview(d,current.f);renderTrace();}
  }
  function mutateNode(fn,refresh=true){writeDraft((_d,f,_i,n)=>{if(!flowShape(f)||!n)return false;fn(n,f);},{refresh});}
  function manipulateFlow(fn,refresh=true){writeDraft((_d,f)=>{if(!flowShape(f))return false;fn(f);},{refresh});}
  function newAction(kind) {
    switch(kind){
      case 'chat.reply':return {kind,text:'Szia! Köszönöm, hogy itt vagy.'};
      case 'chat.announcement':return {kind,text:'Üdv a streamen!',color:'primary'};
      case 'twitch.shoutout':return {kind,target:{variable:'event.source_channel_id'}};
      case 'counter.increment':return {kind,counterId:'counter',delta:1};
      case 'loyalty.credit':return {kind,delta:1};
      case 'overlay.emit':return {kind,overlayId:'main',event:'custom'};
      case 'admin.notify':return {kind,text:'Új esemény!'};
      case 'community.join':return {kind,queueId:'queue'};
      default:throw Error('invalid action');
    }
  }
  function newNode(kind) {
    const id=newId('node');
    switch(kind){
      case 'action':return {id,kind,action:newAction('chat.reply')};
      case 'condition':return {id,kind,variable:'role.moderator',operator:'eq',value:true};
      case 'chance':return {id,kind,percent:50};
      case 'delay':return {id,kind,seconds:5};
      case 'stop':return {id,kind};
      default:throw Error('invalid node');
    }
  }
  function template(name,d) {
    let trigger=d.commands.find(c=>idOk(c?.id));trigger=trigger?{kind:'chat.command',reference:trigger.id}:{kind:'admin.manual'};
    let nodes=[],edges=[];
    const add=(kind,patch={})=>{const n={...newNode(kind),...patch};nodes.push(n);return n;};
    const connect=(from,to,when)=>edges.push({from:from.id,to:to.id,when});
    if(name==='blank')add('stop');
    else if(name==='role'){
      const a=add('condition'),b=add('action',{action:{kind:'chat.reply',text:'Köszönöm a moderátori segítséget!'}}),c=add('stop');connect(a,b,'true');connect(a,c,'false');
    } else if(name==='overlay'){
      const a=add('delay'),b=add('action',{action:{kind:'overlay.emit',overlayId:'main',event:'custom'}});connect(a,b,'next');
    } else if(name==='raid'){
      trigger={kind:'channel.raid'};const a=add('action',{action:{kind:'chat.reply',text:'Üdv a raid résztvevőinek!'}}),b=add('action',{action:{kind:'overlay.emit',overlayId:'main',event:'raid'}});connect(a,b,'success');
    } else add('action');
    return {schemaVersion:1,id:newId('flow'),enabled:false,trigger,entry:nodes[0].id,nodes,edges};
  }
  // Curated quick start complements the unrestricted graph template selector.
  const quickPresets=[
    {id:'keyword-rules',label:'Kulcsszavas chatsegítség',trigger:'chat.keyword',keyword:'szabály',text:'Kérünk, légy tiszteletteljes a chatben. Köszönjük!',description:'A megadott teljes szó felismerése után statikus chatválasz. Ékezetérzékeny, kis- és nagybetűtől független; 60 mp várakozással.'},
    {id:'follow-thanks',label:'Követő köszöntése',trigger:'channel.follow',text:'Köszönjük a követést, {{user.display_name}}!',description:'Egy chatköszöntés az igazolt követési esemény alapján. Külön Twitch-eseménykapcsolat szükséges.'},
    {id:'sub-thanks',label:'Feliratkozó köszöntése',trigger:'channel.subscribe',text:'Nagyon köszönjük a feliratkozást, {{user.display_name}}!',description:'Egy chatköszöntés igazolt feliratkozásnál. Külön Twitch-eseménykapcsolat szükséges.'},
    {id:'raid-welcome',label:'Raid üdvözlés és overlay',trigger:'channel.raid',text:'Üdv a raid résztvevőinek! Köszönöm, hogy benéztetek!',overlay:'raid',description:'Chatválasz, majd siker esetén raid overlay-jelzés a main forrásra. Külön Twitch-eseménykapcsolat és overlay beállítás szükséges.'},
    {id:'stream-online',label:'Adásindítási köszöntő',trigger:'stream.online',text:'Üdv mindenkinek! Köszönöm, hogy itt vagytok a mai adásban.',description:'Egy chatüzenet az igazolt adásindítás után. Külön Twitch-eseménykapcsolat szükséges.'}
  ];
  let quickId=quickPresets[0].id,quickKeyword=quickPresets[0].keyword,quickText=quickPresets[0].text,quickInvalidate=null;
  const quickPreset=()=>quickPresets.find(p=>p.id===quickId);
  const normalizeKeyword=v=>{if(typeof v!=='string'||v.length>256)return null;const normalized=v.trim().normalize('NFC').toLowerCase().normalize('NFC');return keywordOk(normalized)?normalized:null;};
  function quickCandidate(){
    const p=quickPreset();if(!p)throw Error('Ismeretlen gyorssablon.');
    const trigger={kind:p.trigger};if(p.trigger==='chat.keyword'){const keyword=normalizeKeyword(quickKeyword);if(!keyword)throw Error('A kulcsszó 1–40 karakteres teljes szó legyen.');trigger.reference=keyword;}
    if(!templateOk(quickText)||quickText.trimStart().startsWith('/'))throw Error('A válasz 1–500 karakteres szöveg legyen, érvényes változókkal, perjeles parancs nélkül.');
    const reply={id:newId('node'),kind:'action',action:{kind:'chat.reply',text:quickText.trim()}};
    const nodes=[reply],edges=[];if(p.overlay){const overlay={id:newId('node'),kind:'action',action:{kind:'overlay.emit',overlayId:'main',event:p.overlay}};nodes.push(overlay);edges.push({from:reply.id,to:overlay.id,when:'success'});}
    return {schemaVersion:1,id:newId('flow'),enabled:false,trigger,entry:reply.id,nodes,edges};
  }
  const quickConflict=(d,candidate)=>d.flows.some(f=>f?.trigger?.kind===candidate.trigger.kind&&(candidate.trigger.kind!=='chat.keyword'||normalizeKeyword(f.trigger.reference)===candidate.trigger.reference));
  function quickStart(d){
    const box=element('section','cb-flow-quick');box.id='cb-flow-quick-start';box.append(element('h3','','Gyors beállítás · kész automatizációk'),element('p','cb-flow-hint','Válassz teljes használati esetet, személyre szabott választ, majd nézd meg az indítóeseményt és a lépéseket. Csak kikapcsolt folyamatot adunk a piszkozathoz; a kapcsolatok nem jönnek létre automatikusan.'));
    const controls=element('div','cb-flow-config'),description=element('p','cb-flow-hint',quickPreset().description),fields=element('div','cb-flow-quick-fields'),results=element('div','cb-flow-quick-results'),status=element('p','cb-flow-hint');status.id='cb-flow-quick-status';status.setAttribute('role','status');
    let pending=null;
    const invalidate=()=>{pending=null;apply.disabled=true;results.replaceChildren();status.textContent='A folytatáshoz készíts új előnézetet.';};quickInvalidate=invalidate;
    const refreshFields=()=>{fields.replaceChildren();const p=quickPreset();description.textContent=p.description;if(p.trigger==='chat.keyword')fields.append(inputField('cb-flow-quick-keyword','Kulcsszó',quickKeyword,v=>{quickKeyword=v;invalidate();},{maxLength:40}));fields.append(inputField('cb-flow-quick-text','Chatválasz',quickText,v=>{quickText=v;invalidate();},{multiline:true,maxLength:500}));};
    controls.append(selectField('cb-flow-quick-template','Automatizációs sablon',quickPresets.map(p=>[p.id,p.label]),quickId,v=>{quickId=v;const p=quickPreset();quickKeyword=p.keyword??'';quickText=p.text;refreshFields();invalidate();}));
    const apply=button('Folyamat hozzáadása',()=>{if(!pending||saveButton.disabled)return;const current=readDraft();if(!current||pending.snapshot!==draftBox.value||current.flows.length>=max.flows||quickConflict(current,pending.candidate)){invalidate();return;}const f=pending.candidate;pending=null;apply.disabled=true;writeDraft(dd=>{if(dd.flows.length>=max.flows||quickConflict(dd,f))return false;dd.flows.push(f);selectedFlow=f.id;selectedNode=f.entry;});if(readDraft()?.flows.some(x=>x?.id===f.id))notify('Kikapcsolt automatizáció hozzáadva. Az alábbi folyamatábrán ellenőrizd, próbáld ki, majd mentsd külön.');},{id:'cb-flow-quick-apply',disabled:true});
    const preview=button('Automatizáció előnézete',()=>{invalidate();try{const current=readDraft();if(!current||saveButton.disabled)return;const f=quickCandidate(),localErrors=validate(current,f),runtimeErrors=runtimeReasons(f);const card=element('div','cb-flow-notice');card.append(element('strong','',triggerLabel(f.trigger.kind)+(f.trigger.reference?' · '+f.trigger.reference:'')),element('p','cb-flow-hint','Kikapcsolt piszkozat · '+f.nodes.length+' lépés'));const steps=element('ol');for(const n of f.nodes)steps.append(element('li','',nodeTitle(n)+' · '+summary(n)));card.append(steps);results.append(card);
      if(localErrors.length||runtimeErrors.length){status.textContent=[...localErrors,...runtimeErrors].join(' ');return;}
      if(current.flows.length>=max.flows){status.textContent='Elérted a 20 folyamat korlátját.';return;}
      if(quickConflict(current,f)){status.textContent='Ütközés: már van ilyen indítóeseménnyel vagy kulcsszóval folyamat. A meglévő folyamatot nem írjuk felül.';return;}
      pending={snapshot:draftBox.value,candidate:f};apply.disabled=false;status.textContent='Ellenőrizd az előnézetet; '+(max.flows-current.flows.length)+' szabad folyamathely.';}catch(e){status.textContent=e.message;}},{id:'cb-flow-quick-preview'});
    const actions=element('div','cb-flow-toolbar');actions.append(preview,apply);
    const links=element('div','cb-flow-toolbar');links.append(button('Twitch-eseménykapcsolatok',()=>{document.getElementById('bot-events-tab')?.click();document.getElementById('eventsRefresh')?.focus();}),button('Overlay beállítások',()=>{document.getElementById('bot-overlays-tab')?.click();document.getElementById('bot-overlays-tab')?.focus();}));
    box.append(controls,description,fields,actions,status,results,links);refreshFields();return box;
  }
  function chooseTrigger(kind,d) {
    if(kind==='chat.command'){const cmd=d.commands.find(c=>idOk(c?.id));return {kind,reference:cmd?.id??'command'};}
    if(kind==='timer'){const timer=d.timers.find(t=>idOk(t?.id));return {kind,reference:timer?.id??'timer'};}
    return kind==='chat.keyword'?{kind,reference:'kulcsszo'}:{kind};
  }
  function nodeTitle(n){return n.kind==='action'?(actions[n.action?.kind]??'Ismeretlen művelet'):kinds[n.kind]??'Ismeretlen csomópont';}
  function summary(n) {
    switch(n.kind){
      case 'action':return n.action?.kind==='overlay.emit'?(overlayEvents[n.action.event]??'Ismeretlen jelzés')+' · '+safeString(n.action.overlayId??''):n.action?.text??(n.action?.delta!==undefined?safeString(n.action.delta):'Beállítható művelet');
      case 'condition':return `${safeString(n.variable??'')} · ${operators[n.operator]??'?'} · ${safeString(n.value??'')}`;
      case 'chance':return safeString(n.percent??'?')+'%';
      case 'delay':return safeString(n.seconds??'?')+' mp';
      default:return 'Az ág itt véget ér.';
    }
  }
  function topological(f) {
    const incoming=new Map(f.nodes.map(n=>[n.id,0])),out=new Map(f.nodes.map(n=>[n.id,[]])),depth=new Map(f.nodes.map(n=>[n.id,0]));
    for(const e of f.edges)if(incoming.has(e.from)&&incoming.has(e.to)){incoming.set(e.to,incoming.get(e.to)+1);out.get(e.from).push(e.to);}
    const roots=f.nodes.filter(n=>incoming.get(n.id)===0).map(n=>n.id),order=[];
    while(roots.length){const id=roots.shift();order.push(id);for(const to of out.get(id)){depth.set(to,Math.max(depth.get(to),depth.get(id)+1));incoming.set(to,incoming.get(to)-1);if(incoming.get(to)===0)roots.push(to);}}
    return {order,depth,cycle:order.length!==f.nodes.length};
  }
  function reachable(f,from,to) {
    const pending=[from],seen=new Set();while(pending.length){const curr=pending.pop();if(curr===to)return true;if(seen.has(curr))continue;seen.add(curr);for(const e of f.edges)if(e.from===curr)pending.push(e.to);}return false;
  }
  function branchCount(f){const counts=new Map(f.nodes.map(n=>[n.id,0]));for(const e of f.edges)counts.set(e.from,(counts.get(e.from)??0)+1);return 1+[...counts.values()].reduce((s,c)=>s+Math.max(0,c-1),0);}
  function validAction(a) {
    if(!isObject(a)||!own(actions,a.kind))return false;
    switch(a.kind){
      case 'chat.reply':case 'admin.notify':return templateOk(a.text);
      case 'chat.announcement':return templateOk(a.text)&&own(colors,a.color);
      case 'twitch.shoutout':return isObject(a.target)&&(twitchIdOk(a.target.literal)||own(targets,a.target.variable));
      case 'counter.increment':return idOk(a.counterId)&&integer(a.delta,1,100);
      case 'loyalty.credit':return integer(a.delta,1,1000);
      case 'overlay.emit':return idOk(a.overlayId)&&own(overlayEvents,a.event)&&(!own(a,'text')||templateOk(a.text));
      case 'community.join':return idOk(a.queueId);
      default:return false;
    }
  }
  function validCondition(n){
    if(!own(variables,n.variable)||!operatorsFor(n.variable).includes(n.operator))return false;
    switch(variables[n.variable]){
      case 'number':return integer(n.value,0,n.variable==='clock.minute'?1439:Number.MAX_SAFE_INTEGER);
      case 'boolean':return typeof n.value==='boolean';
      default:return (twitchIds.has(n.variable)?twitchIdOk(n.value):textSafe(n.value))&&(n.operator!=='contains'||n.value.length>0);
    }
  }
  function validate(d,f){
    const errors=[];
    if(!flowShape(f))return ['A folyamat szerkezete nem szerkeszthető biztonságosan. A haladó JSON-ban javítható.'];
    if(f.schemaVersion!==1||typeof f.enabled!=='boolean'||d.flows.filter(x=>x?.id===f.id).length>1)errors.push('Érvénytelen folyamat-azonosító, ütközés vagy sémaverzió.');
    if(!own(triggers,f.trigger.kind))errors.push('Ismeretlen indítóesemény.');
    if(requiredReferences.has(f.trigger.kind)&&!(f.trigger.kind==='chat.keyword'?keywordOk(f.trigger.reference):idOk(f.trigger.reference)))errors.push('Az eseményhez érvényes hivatkozás szükséges.');
    if(f.trigger.kind==='chat.command'&&!d.commands.some(c=>isObject(c)&&c.id===f.trigger.reference&&c.enabled!==false))errors.push('Válassz létező és engedélyezett chatparancsot.');
    if(f.trigger.kind==='timer'&&!d.timers.some(t=>t?.id===f.trigger.reference))errors.push('Válassz létező időzítőt.');
    if(own(f.trigger,'reference')&&!requiredReferences.has(f.trigger.kind)&&(!optionalReferences.has(f.trigger.kind)||!idOk(f.trigger.reference)))errors.push('Érvénytelen opcionális hivatkozás.');
    const map=new Map(f.nodes.map(n=>[n.id,n]));
    if(!map.has(f.entry))errors.push('Nincs érvényes belépési csomópont.');
    if(f.nodes.length<1)errors.push('Legalább egy csomópont szükséges.');
    if(f.nodes.filter(n=>n.kind==='action').length>max.actions)errors.push('Legfeljebb 10 művelet lehetséges.');
    for(const [i,n] of f.nodes.entries()){
      if(n.kind==='action'&&!validAction(n.action)||n.kind==='condition'&&!validCondition(n)||n.kind==='delay'&&!integer(n.seconds,1,86400)||n.kind==='chance'&&!integer(n.percent,0,100))errors.push(`${i+1}. csomópont: érvénytelen vagy hiányos beállítás.`);
    }
    const edgeKeys=new Set();for(const e of f.edges){const key=JSON.stringify([e.from,e.to,e.when]);if(!map.has(e.from)||!map.has(e.to)||!edgesAllowed(map.get(e.from)).includes(e.when)||edgeKeys.has(key))errors.push('Érvénytelen, hiányzó vagy ismételt kapcsolat.');edgeKeys.add(key);}
    if(branchCount(f)>max.branches||f.nodes.some(n=>f.edges.filter(e=>e.from===n.id).length>max.branches))errors.push('Legfeljebb 8 elágazási út engedélyezett.');
    if(topological(f).cycle)errors.push('A folyamat körkörös kapcsolatot tartalmaz.');
    if(map.has(f.entry)&&f.nodes.some(n=>!reachable(f,f.entry,n.id)))errors.push('Van olyan csomópont, amely nem érhető el a belépési pontból.');
    return [...new Set(errors)];
  }
  function runtimeReasons(f){
    if(!flowShape(f))return ['Érvénytelen folyamat'];
    const reasons=[];
    if(f.trigger.kind!=='chat.command'&&f.trigger.kind!=='chat.keyword'&&!providerTriggers.has(f.trigger.kind))reasons.push('Ez az indítóesemény egyelőre csak szimulációs típus.');
    const available=liveVariables(f.trigger.kind);
    for(const n of f.nodes){
      if(n.kind==='condition'&&!available.has(n.variable))reasons.push('A feltétel változója a kiválasztott éles eseményből nem érhető el.');
      if(n.kind!=='action')continue;
      const a=n.action||{};
      if(a.kind==='chat.reply'){
        if(typeof a.text==='string'&&a.text.trimStart().startsWith('/'))reasons.push('A bot nem küldhet perjeles chatparancsot.');
        if(tokens(a.text).some(x=>!available.has(x)))reasons.push('Az üzenet változója a kiválasztott éles eseményből nem érhető el.');
      } else if(a.kind==='overlay.emit'){
        if(a.overlayId!=='main'||(a.text?.length??0)>120||tokens(a.text).some(x=>!['event.viewer_count','event.amount'].includes(x)||!available.has(x)))reasons.push('Éles overlay: main forrás, legfeljebb 120 karakter és csak rendelkezésre álló számláló változó.');
      } else reasons.push('A(z) '+(actions[a.kind]??'ismeretlen művelet')+' végrehajtása egyelőre csak szimulációs típus.');
    }
    return [...new Set(reasons)];
  }
  function updateOverview(d,f){
    if(!flowShape(f))return;
    if(checkList){checkList.replaceChildren();const errors=validate(d,f);checkList.append(element('strong',errors.length?'cb-flow-fail':'cb-flow-ok',errors.length?'Javítandó piszkozat':'Helyi szerkezeti ellenőrzés: rendben'));
      if(errors.length){const list=element('ul');for(const error of errors)list.append(element('li','',error));checkList.append(list);}
      checkList.append(element('p','cb-flow-hint','A mentés és a szimulátor teljes szerveroldali ellenőrzést végez.'));
    }
    if(eligibility){eligibility.replaceChildren();const reasons=runtimeReasons(f);eligibility.append(element('strong',reasons.length?'cb-flow-warn':'cb-flow-ok',reasons.length?'Szimuláció / részben támogatott':'Éles futtatásra alkalmas típus'));
      if(reasons.length){const list=element('ul');for(const reason of reasons)list.append(element('li','',reason));eligibility.append(list);}
      else eligibility.append(element('p','cb-flow-hint','Csak külön botfiók, EventSub, érvényes jogosultság és aktivált kiadás mellett. '+(providerTriggers.has(f.trigger.kind)?'Ehhez az eseményhez külön EventSub-előfizetés és a Twitch szükséges engedélyei kellenek. ':'')+'A piszkozat mentése nem kapcsolja be az éles működést.'));
      const enabled=document.getElementById('cb-flow-enabled');if(enabled)enabled.disabled=saveButton.disabled||(!f.enabled&&(reasons.length>0||validate(d,f).length>0));
    }
    for(const n of f.nodes){const ref=graphCards.get(n.id);if(ref)ref.summary.textContent=safeString(summary(n)).slice(0,120);}
  }
  function addGraph(f,host){
    graphObserver?.disconnect();if(graphFrame)cancelAnimationFrame(graphFrame);graphCards=new Map();
    const graph=element('div','cb-flow-graph');graph.setAttribute('aria-label','A folyamat csomópontjai és kapcsolatai');
    const trigger=element('div','cb-flow-trigger');trigger.append(element('span','cb-flow-kicker','Indítóesemény'),element('strong','',own(triggers,f.trigger.kind)?triggers[f.trigger.kind]:'Ismeretlen esemény'));graph.append(trigger);
    const arrow=element('div','cb-flow-entry-arrow','↓ Belépés');arrow.setAttribute('aria-hidden','true');graph.append(arrow);
    const order=topological(f);const layered=new Map();for(const n of f.nodes){const depth=order.cycle?f.nodes.indexOf(n):order.depth.get(n.id)??0;if(!layered.has(depth))layered.set(depth,[]);layered.get(depth).push(n);}
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('cb-flow-wires');svg.setAttribute('aria-hidden','true');graph.append(svg);
    for(const layer of [...layered.keys()].sort((a,b)=>a-b)){
      const row=element('div','cb-flow-layer');
      for(const n of layered.get(layer)){
        const card=element('div','cb-flow-node cb-flow-node-'+n.kind+(n.id===selectedNode?' cb-flow-selected':''));card.dataset.nodeId=n.id;
        const i=f.nodes.indexOf(n)+1;
        const select=button(`${i}. ${nodeTitle(n)}`,()=>{selectedNode=n.id;render();document.getElementById('cb-flow-inspector-title')?.focus();},{className:'cb-flow-node-select',title:'Csomópont szerkesztése'});select.setAttribute('aria-pressed',String(n.id===selectedNode));
        card.append(select);if(n.id===f.entry)card.append(element('span','cb-flow-entry-tag','Belépési pont'));
        const description=element('p','cb-flow-node-summary',safeString(summary(n)).slice(0,120));card.append(description);
        const connections=element('ul','cb-flow-branches');for(const e of f.edges.filter(e=>e.from===n.id)){const idx=f.nodes.findIndex(next=>next.id===e.to);connections.append(element('li','',`${outcomes[e.when]??'?'} → ${idx>=0?(idx+1)+'. '+nodeTitle(f.nodes[idx]):'Hiányzó csomópont'}`));}if(connections.children.length)card.append(connections);else card.append(element('span','cb-flow-hint','Nincs további kapcsolat'));
        row.append(card);graphCards.set(n.id,{card,summary:description});
      }
      graph.append(row);
    }
    host.append(graph);
    const draw=()=>{
      if(graphFrame)cancelAnimationFrame(graphFrame);graphFrame=requestAnimationFrame(()=>{
        if(!graph.isConnected)return;svg.replaceChildren();const view=graph.getBoundingClientRect();if(view.width<400)return;
        svg.setAttribute('viewBox',`0 0 ${view.width} ${view.height}`);
        const mk=(tag,attr)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attr))el.setAttribute(k,String(v));return el;};
        for(const e of f.edges){const a=graphCards.get(e.from)?.card,b=graphCards.get(e.to)?.card;if(!a||!b)continue;const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
          const x1=x.left+x.width/2-view.left,y1=x.bottom-view.top,x2=y.left+y.width/2-view.left,y2=y.top-view.top;
          if(y2<=y1)continue;const mid=(y1+y2)/2;svg.append(mk('path',{d:`M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2-5}`,class:e.when==='failure'||e.when==='false'?'cb-flow-wire-negative':'cb-flow-wire-positive'}),mk('path',{d:`M ${x2-4} ${y2-9} L ${x2} ${y2-5} L ${x2+4} ${y2-9}`,class:e.when==='failure'||e.when==='false'?'cb-flow-wire-negative':'cb-flow-wire-positive'}));
        }
      });
    };
    if(typeof ResizeObserver==='function'){graphObserver=new ResizeObserver(draw);graphObserver.observe(graph);for(const {card} of graphCards.values())graphObserver.observe(card);}draw();
  }
  function addActionFields(inspector,n){
    const a=n.action||{};inspector.append(selectField('cb-flow-action','Művelet típusa',optionPairs(actions).map(([v,label])=>[v,label+(['chat.reply','overlay.emit'].includes(v)?'':' · csak szimuláció')]),a.kind,v=>mutateNode(nn=>{nn.action=newAction(v);})));
    const set=(key,refresh=false)=>value=>mutateNode(nn=>{if(!isObject(nn.action))return;nn.action[key]=value;},refresh);
    if(['chat.reply','chat.announcement','admin.notify'].includes(a.kind)){
      inspector.append(inputField('cb-flow-text','Üzenet vagy szövegsablon',a.text,set('text'),{multiline:true,maxLength:1000}));
      inspector.append(element('p','cb-flow-hint','Változó például {{user.id}}. Csak a típusos, rendelkezésre álló változók használhatók; perjeles chatparancs nem küldhető.'));
      if(a.kind==='chat.announcement')inspector.append(selectField('cb-flow-color','Bejelentés színe',optionPairs(colors),a.color,set('color')));
    } else if(a.kind==='overlay.emit'){
      inspector.append(inputField('cb-flow-overlay-id','Overlay azonosító',a.overlayId,set('overlayId'),{maxLength:128}));
      inspector.append(selectField('cb-flow-overlay-event','Jelzés típusa',optionPairs(overlayEvents),a.event,set('event')));
      inspector.append(inputField('cb-flow-overlay-text','Opcionális rövid szöveg',a.text,value=>mutateNode(nn=>{if(value)nn.action.text=value;else delete nn.action.text;},false),{maxLength:120}));
      inspector.append(element('p','cb-flow-hint','Éles: main overlay, legfeljebb 120 karakter. Csak saját szöveg és az esemény engedélyezett számértékei; chatüzenet vagy felhasználói azonosító nem adható át.'));
    } else if(a.kind==='twitch.shoutout'){
      const variable=own(a.target,'variable');inspector.append(selectField('cb-flow-target-type','Cél típus', [['variable','Eseményváltozó'],['literal','Twitch csatornaazonosító']],variable?'variable':'literal',v=>mutateNode(nn=>{nn.action.target=v==='variable'?{variable:'event.source_channel_id'}:{literal:'100'};})));
      if(variable)inspector.append(selectField('cb-flow-target-variable','Célváltozó',optionPairs(targets),a.target.variable,v=>mutateNode(nn=>{nn.action.target={variable:v};},false)));
      else inspector.append(inputField('cb-flow-target-literal','Célcsatorna számszerű azonosítója',a.target?.literal,v=>mutateNode(nn=>{nn.action.target={literal:v};},false),{maxLength:32}));
    } else if(a.kind==='counter.increment'){
      inspector.append(inputField('cb-flow-counter','Számláló azonosítója',a.counterId,set('counterId'),{maxLength:128}),inputField('cb-flow-delta','Növekmény',a.delta,set('delta'),{type:'number',min:1,max:100}));
    } else if(a.kind==='loyalty.credit')inspector.append(inputField('cb-flow-delta','Virtuális SANCI pont',a.delta,set('delta'),{type:'number',min:1,max:1000}));
    else if(a.kind==='community.join')inspector.append(inputField('cb-flow-queue','Várólista azonosítója',a.queueId,set('queueId'),{maxLength:128}));
  }
  function addNodeFields(inspector,n,f){
    inspector.append(selectField('cb-flow-kind','Csomópont típusa',optionPairs(kinds),n.kind,v=>{
      const outgoing=f.edges.filter(e=>e.from===n.id);const replacement={...newNode(v),id:n.id};
      if(outgoing.some(e=>!edgesAllowed(replacement).includes(e.when))){render();notify('A típusváltás előtt töröld a régi, nem kompatibilis kimeneteket.');return;}
      writeDraft((_d,ff)=>{const index=ff.nodes.findIndex(x=>x.id===n.id);if(index<0)return false;if(v==='action'&&n.kind!=='action'&&ff.nodes.filter(x=>x.kind==='action').length>=max.actions){notify('Legfeljebb 10 művelet engedélyezett.');return false;}ff.nodes[index]=replacement;});
    }));
    if(n.kind==='action')addActionFields(inspector,n);
    else if(n.kind==='condition'){
      inspector.append(selectField('cb-flow-variable','Feltételváltozó',optionPairs(variables).map(([v,kind])=>[v,v+' · '+({string:'szöveg',number:'szám',boolean:'logikai'}[kind])+(liveVariables(f.trigger.kind).has(v)?'':' · eseményfüggő')]),n.variable,v=>mutateNode(nn=>{nn.variable=v;nn.operator='eq';nn.value=defaultValue(v);})));
      inspector.append(selectField('cb-flow-operator','Összehasonlítás',operatorsFor(n.variable).map(v=>[v,operators[v]]),n.operator,v=>mutateNode(nn=>{nn.operator=v;},false)));
      if(variables[n.variable]==='boolean')inspector.append(selectField('cb-flow-condition-value','Érték',[['true','Igaz'],['false','Hamis']],n.value,v=>mutateNode(nn=>{nn.value=v==='true';},false)));
      else if(variables[n.variable]==='number')inspector.append(inputField('cb-flow-condition-value','Érték',n.value,v=>mutateNode(nn=>{nn.value=v;},false),{type:'number',min:0,max:n.variable==='clock.minute'?1439:Number.MAX_SAFE_INTEGER}));
      else inspector.append(inputField('cb-flow-condition-value','Érték',n.value,v=>mutateNode(nn=>{nn.value=v;},false),{maxLength:twitchIds.has(n.variable)?32:1000}));
    } else if(n.kind==='delay')inspector.append(inputField('cb-flow-seconds','Késleltetés másodpercben',n.seconds,v=>mutateNode(nn=>{nn.seconds=v;},false),{type:'number',min:1,max:86400}),element('p','cb-flow-hint','Tartós, lejáró feladat; a futás nem várakozó böngészőlaphoz kötött.'));
    else if(n.kind==='chance')inspector.append(inputField('cb-flow-percent','Valószínűség százalékban',n.percent,v=>mutateNode(nn=>{nn.percent=v;},false),{type:'number',min:0,max:100}),element('p','cb-flow-hint','Egy futáson belül stabil döntés; nem sorsolási mechanizmus.'));
    else inspector.append(element('p','cb-flow-hint','Ezen a ponton a kiválasztott ág befejeződik.'));
  }
  function addConnections(inspector,f,n){
    inspector.append(element('h4','','Kapcsolatok és elágazások'));const list=element('div','cb-flow-connection-list');
    // Include incoming or broken outgoing links so an imported graph is repairable.
    f.edges.forEach((e,i)=>{if(e.from!==n.id&&e.to!==n.id)return;const row=element('div','cb-flow-connection');const src=f.nodes.findIndex(x=>x.id===e.from),dst=f.nodes.findIndex(x=>x.id===e.to);
      row.append(element('span','',`${src<0?'Hiányzó':src+1+'. '+nodeTitle(f.nodes[src])} · ${outcomes[e.when]??e.when} → ${dst<0?'Hiányzó':dst+1+'. '+nodeTitle(f.nodes[dst])}`),button('Kapcsolat törlése',()=>manipulateFlow(ff=>{ff.edges.splice(i,1);}),{className:'cb-flow-small'}));list.append(row);});
    if(!list.children.length)list.append(element('p','cb-flow-hint','Nincs kapcsolat.'));inspector.append(list);
    const labels=edgesAllowed(n);
    if(labels.length){
      inspector.append(selectField('cb-flow-edge-when','Kimenet',labels.map(v=>[v,outcomes[v]]),labels[0]));
      const addRow=element('div','cb-flow-connect-controls');const choose=selectField('cb-flow-new-node-kind','Új csomópont',optionPairs(kinds),'action');addRow.append(choose,button('+ Kapcsolt csomópont',()=>writeDraft((_d,ff,_i,nn)=>{
        if(!nn||!flowShape(ff))return false;const kind=document.getElementById('cb-flow-new-node-kind').value,when=document.getElementById('cb-flow-edge-when').value;
        if(ff.nodes.length>=max.nodes||ff.edges.length>=max.edges||kind==='action'&&ff.nodes.filter(x=>x.kind==='action').length>=max.actions||!edgesAllowed(nn).includes(when)){notify('Elérted a csomópont-, művelet- vagy kapcsolati korlátot.');return false;}
        const next=newNode(kind);ff.nodes.push(next);ff.edges.push({from:nn.id,to:next.id,when});if(branchCount(ff)>max.branches){notify('Legfeljebb 8 elágazási út engedélyezett.');return false;}selectedNode=next.id;
      }),{id:'cb-flow-add-node',disabled:f.nodes.length>=max.nodes||f.edges.length>=max.edges}));inspector.append(addRow);
      const existing=f.nodes.filter(x=>x.id!==n.id&&!reachable(f,x.id,n.id));
      if(existing.length){const row=element('div','cb-flow-connect-controls');row.append(selectField('cb-flow-existing-target','Meglévő célcsomópont',existing.map(x=>[x.id,(f.nodes.indexOf(x)+1)+'. '+nodeTitle(x)]),existing[0].id),button('Összekapcsolás',()=>writeDraft((_d,ff,_i,nn)=>{
        const to=document.getElementById('cb-flow-existing-target')?.value,when=document.getElementById('cb-flow-edge-when')?.value;if(!nn||!ff.nodes.some(x=>x.id===to)||!edgesAllowed(nn).includes(when)||ff.edges.length>=max.edges||reachable(ff,to,nn.id)||ff.edges.some(e=>e.from===nn.id&&e.to===to&&e.when===when)){notify('Ismételt vagy körkörös kapcsolat nem hozható létre.');return false;}
        ff.edges.push({from:nn.id,to,when});if(branchCount(ff)>max.branches){notify('Legfeljebb 8 elágazási út engedélyezett.');return false;}
      }),{id:'cb-flow-connect-existing',disabled:f.edges.length>=max.edges}));inspector.append(row);}
    }
    const deleteRow=element('div','cb-flow-delete-row');
    deleteRow.append(button('Belépési ponttá teszem',()=>manipulateFlow(ff=>{ff.entry=n.id;}),{disabled:f.entry===n.id,id:'cb-flow-make-entry'}),button('Csomópont törlése',()=>{if(!confirm('Törlöd ezt a csomópontot és a hozzá tartozó kapcsolatokat a piszkozatból?'))return;writeDraft((_d,ff,_i,nn)=>{if(ff.nodes.length<=1)return false;ff.nodes=ff.nodes.filter(x=>x.id!==nn.id);ff.edges=ff.edges.filter(e=>e.from!==nn.id&&e.to!==nn.id);if(ff.entry===nn.id)ff.entry=ff.nodes[0].id;selectedNode=ff.entry;});},{disabled:f.nodes.length<=1,id:'cb-flow-delete-node',className:'danger'}));inspector.append(deleteRow);
  }
  function renderTrace(){
    if(!traceArea)return;traceArea.replaceChildren();
    if(simulationSnapshot!==draftBox.value){traceArea.append(element('p','cb-flow-hint','Ehhez a piszkozat-változathoz még nincs szimuláció.'));return;}
    try{
      const result=simulationResult;if(result?.simulationOnly!==true||!Array.isArray(result.flows))throw Error('no preview');
      const flow=result.flows.find(r=>r.id===selectedFlow);if(!flow)throw Error('no flow');
      const d=readDraft(),f=d?.flows.find(x=>x?.id===selectedFlow);if(!flowShape(f))throw Error('invalid flow');
      const stateLabels={ready:'Futtatható cél',simulated:'Szimulált',succeeded:'Sikeres',failed:'Sikertelen',waiting:'Várakozás',skipped:'Kihagyva',stopped:'Leállítva',blocked:'Blokkolva',complete:'Befejezve'};
      traceArea.append(element('strong','',`Száraz próba · ${stateLabels[flow.status]??flow.status??'Ismeretlen'}`));
      if(flow.reason)traceArea.append(element('p','cb-flow-hint',String(flow.reason)));
      const list=element('ol','cb-flow-trace-list');for(const event of Array.isArray(flow.trace)?flow.trace:[]){const nodeIndex=f.nodes.findIndex(x=>x.id===event.nodeId);list.append(element('li','',`${nodeIndex<0?'?':nodeIndex+1+'. '+nodeTitle(f.nodes[nodeIndex])} · ${stateLabels[event.state]??event.state??'?'}${event.reason?' · '+event.reason:''}`));}if(list.children.length)traceArea.append(list);
      traceArea.append(element('p','cb-flow-hint','Ez nem éles művelet és nem igazolja a Twitch/OBS-jogosultságokat.'));
    } catch {traceArea.append(element('p','cb-flow-hint','A szerver nem adott ellenőrizhető szimulációs eredményt ehhez a folyamathoz.'));}
  }
  function render(){
    if(graphObserver)graphObserver.disconnect();if(graphFrame)cancelAnimationFrame(graphFrame);checkList=null;eligibility=null;traceArea=null;graphCards=new Map();
    quickInvalidate=null;root.replaceChildren();const header=element('div','cb-flow-heading');const heading=element('h2','','Vizuális automatizációs szerkesztő');heading.id='chatbot-flow-title';header.append(heading,element('p','cb-flow-hint','Indítóesemény → feltételek és műveletek → kapcsolt ágak. Válassz sablont, szerkeszd a gráfot, futtass száraz próbát, majd mentsd a piszkozatot.'));root.append(header);
    const feedback=element('p','cb-flow-local-status','');feedback.id='cb-flow-local-status';feedback.setAttribute('role','status');root.append(feedback);
    if(saveButton.disabled){root.append(element('p','','A szerkesztő a piszkozat betöltése után érhető el.'));return;}
    const d=readDraft();if(!d){root.append(element('p','cb-flow-fail','A haladó JSON nem érvényes. Javítsd, majd nyisd meg ismét a vizuális szerkesztőt. A meglévő piszkozat nem változott.'));return;}
    const {f,index,node}=ensureSelection(d);
    if(new Set(d.flows.map(flow=>flow?.id)).size!==d.flows.length){root.append(element('p','cb-flow-fail','A folyamat-azonosítók ismétlődnek. Az egyértelmű szerkesztéshez előbb javítsd a haladó JSON-t.'));return;}
    const tools=element('div','cb-flow-toolbar');
    tools.append(selectField('cb-flow-template','Új folyamat sablonja',[['reply','Egyszerű parancsválasz'],['role','Moderátor feltétel'],['overlay','Késleltetett overlay'],['raid','Raid köszöntés · külön EventSub szükséges'],['blank','Üres folyamat']],chosenTemplate,v=>{chosenTemplate=v;}),button('+ Folyamat létrehozása',()=>writeDraft(dd=>{if(dd.flows.length>=max.flows){notify('Legfeljebb 20 folyamat menthető.');return false;}const next=template(chosenTemplate,dd);dd.flows.push(next);selectedFlow=next.id;selectedNode=next.entry;}),{id:'cb-flow-add',disabled:d.flows.length>=max.flows}));
    root.append(quickStart(d),tools,element('p','cb-flow-hint',`${d.flows.length} / ${max.flows} folyamat · Az új folyamatok mindig kikapcsolt állapotban készülnek.`));
    if(!d.flows.length){root.append(element('p','cb-flow-empty','Még nincs automatizáció. A fenti sablonokkal kezdheted el, majd a csomópontok kapcsolatait szerkesztheted.'));return;}
    const selection=element('div','cb-flow-selection');
    selection.append(selectField('cb-flow-picker','Folyamat kiválasztása',d.flows.map((flow,i)=>[String(i),`${i+1}. ${typeof flow?.trigger?.kind==='string'&&own(triggers,flow.trigger.kind)?triggers[flow.trigger.kind]:'Érvénytelen folyamat'} · ${displayId(flow?.id)}`]),String(index),v=>{selectedFlow=d.flows[Number(v)]?.id??null;selectedNode=null;render();}),button('Duplikálás',()=>writeDraft((dd,ff)=>{if(!flowShape(ff)||dd.flows.length>=max.flows)return false;const next=JSON.parse(JSON.stringify(ff));next.id=newId('flow');next.enabled=false;dd.flows.push(next);selectedFlow=next.id;selectedNode=next.entry;}),{disabled:!flowShape(f)||d.flows.length>=max.flows,id:'cb-flow-duplicate'}),button('Folyamat törlése',()=>{if(!confirm('Törlöd a kiválasztott folyamatot a piszkozatból? Az aktív kiadás nem változik.'))return;writeDraft((dd,_ff,i)=>{dd.flows.splice(i,1);selectedFlow=null;selectedNode=null;});},{className:'danger',id:'cb-flow-delete'}));root.append(selection);
    if(!flowShape(f)){root.append(element('p','cb-flow-fail','Ez a folyamat a korlátozott vizuális sémával nem szerkeszthető. Javítsd a haladó JSON-nézetben.'));return;}
    const config=element('div','cb-flow-config');
    const toggle=element('label','cb-flow-toggle');const enable=element('input');enable.type='checkbox';enable.id='cb-flow-enabled';enable.checked=f.enabled===true;enable.addEventListener('change',()=>manipulateFlow(ff=>{ff.enabled=enable.checked;}));toggle.append(enable,element('span','','Folyamat engedélyezése a piszkozatban'));config.append(toggle);
    config.append(selectField('cb-flow-trigger','Indítóesemény',optionPairs(triggers).map(([v])=>[v,triggerLabel(v)]),f.trigger.kind,v=>writeDraft((dd,ff)=>{ff.trigger=chooseTrigger(v,dd);})));
    if(f.trigger.kind==='chat.command'||f.trigger.kind==='timer'){
      const refs=f.trigger.kind==='chat.command'?d.commands:d.timers,options=refs.filter(r=>idOk(r?.id)).map(r=>[r.id,(f.trigger.kind==='chat.command'?safeString(d.prefix??'!')+safeString(r.trigger??r.id):safeString(r.name??r.id))+(r.enabled===false?' · kikapcsolva':'')]);
      config.append(selectField('cb-flow-reference',f.trigger.kind==='chat.command'?'Chatparancs':'Időzítő',options,f.trigger.reference,v=>manipulateFlow(ff=>{ff.trigger.reference=v;}),{disabled:!options.length}));
      if(!options.length)config.append(element('p','cb-flow-warn','Nincs megfelelő hivatkozás a piszkozatban. Előbb hozz létre parancsot vagy válassz szimulációs indítóeseményt.'));
    } else if(requiredReferences.has(f.trigger.kind)||optionalReferences.has(f.trigger.kind))config.append(inputField('cb-flow-reference',(f.trigger.kind==='chat.keyword'?'Kulcsszó (teljes szó, 60 mp szünet)':'Hivatkozás')+(optionalReferences.has(f.trigger.kind)?' (opcionális)':''),f.trigger.reference,v=>manipulateFlow(ff=>{if(v||requiredReferences.has(ff.trigger.kind))ff.trigger.reference=v;else delete ff.trigger.reference;},false),{maxLength:128}));
    root.append(config);
    eligibility=element('div','cb-flow-notice');checkList=element('div','cb-flow-notice');root.append(eligibility,checkList);
    const workspace=element('div','cb-flow-workspace');const stage=element('div','cb-flow-stage');stage.append(element('h3','','Folyamatábra'),element('p','cb-flow-hint','A csomópontok gombjai billentyűzettel is kiválaszthatók. Kimenetek: igaz/hamis, siker/hiba vagy tovább.'));addGraph(f,stage);workspace.append(stage);
    const inspector=element('div','cb-flow-inspector');const inspectorTitle=element('h3','','Csomópont beállításai');inspectorTitle.id='cb-flow-inspector-title';inspectorTitle.tabIndex=-1;inspector.append(inspectorTitle);
    if(node){inspector.append(element('p','cb-flow-inspector-kicker',`${f.nodes.indexOf(node)+1}. ${nodeTitle(node)}`));addNodeFields(inspector,node,f);addConnections(inspector,f,node);}else inspector.append(button('+ Első csomópont létrehozása',()=>manipulateFlow(ff=>{const nn=newNode('action');ff.nodes.push(nn);ff.entry=nn.id;selectedNode=nn.id;}),{disabled:f.nodes.length!==0}));
    workspace.append(inspector);root.append(workspace);
    const lower=element('div','cb-flow-toolbar');lower.append(button('Folyamatok szimulálása',()=>{simulateButton.click();},{id:'cb-flow-simulate',disabled:simulateButton.disabled}),button('Piszkozat mentése',()=>saveButton.click(),{id:'cb-flow-save',disabled:saveButton.disabled}));root.append(lower,element('p','cb-flow-hint','A mentés csak a piszkozatot módosítja. Az aktiválás külön, a vezérlőközpont biztonsági részében történik.'));
    traceArea=element('div','cb-flow-notice');traceArea.setAttribute('aria-live','polite');traceArea.id='cb-flow-trace';root.append(traceArea);updateOverview(d,f);renderTrace();
  }
  const refresh=()=>{if(!ownWrite)render();};
  draftBox.addEventListener('chatbot-draft-changed',refresh);draftBox.addEventListener('change',refresh);draftBox.addEventListener('input',()=>quickInvalidate?.());
  new MutationObserver(refresh).observe(saveButton,{attributes:true,attributeFilter:['disabled']});
  simulateButton.addEventListener('click',()=>{simulationSnapshot=null;simulationResult=null;renderTrace();},{capture:true});
  simulatorResult?.addEventListener('chatbot-simulation-complete',event=>{
    const detail=event.detail;if(detail?.snapshot!==draftBox.value||detail.result?.simulationOnly!==true)return;
    simulationSnapshot=detail.snapshot;simulationResult=detail.result;renderTrace();
  });
  render();
})();
