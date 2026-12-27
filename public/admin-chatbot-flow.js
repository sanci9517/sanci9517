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
    'chat.command': 'Chatparancs', 'chat.keyword': 'Kulcsszó a chatben', 'chat.keyword.any':'Több kulcsszó vagy kifejezés','chat.welcome':'Néző köszöntése (24 óránként)', timer: 'Időzítő',
    'stream.online': 'Adás indul', 'stream.offline': 'Adás véget ér', 'channel.follow': 'Követés',
    'channel.subscribe': 'Feliratkozás', 'channel.subscription.message': 'Feliratkozási üzenet',
    'channel.raid': 'Raid fogadása', 'channel.cheer': 'Cheer',
    'channel.subscription.gift':'Ajándék feliratkozás', 'channel.hype_train.begin':'Hype Train indul', 'channel.hype_train.end':'Hype Train véget ér',
    'channel.channel_points_custom_reward_redemption.add': 'Twitch csatornapont-beváltás',
    'channel.goal.begin':'Cél indult (megfigyelés)', 'channel.goal.progress':'Cél módosult (megfigyelés)', 'channel.goal.end':'Cél lezárult (megfigyelés)', 'channel.hype_train.progress':'Hype Train haladás (összesített)', 'channel.shoutout.create':'Shoutout elküldve (megfigyelés)', 'channel.shoutout.receive':'Shoutout érkezett (megfigyelés)', 'channel.ad_break.begin':'Reklámszünet indul (csak megfigyelés)', 'channel.bits.use':'Beépített Power-up (Bits)', 'channel.custom_power_up_redemption.add':'Egyéni Power-up (Bits, ingyenes beváltásnál 0)',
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
    'event.reward_id':'string','event.amount':'number','event.level':'number','event.is_free':'boolean','event.power_up_type':'string','event.ad_duration_seconds':'number','event.ad_is_automatic':'boolean','event.shoutout_channel_id':'string','event.hype_progress':'number','event.hype_goal':'number','event.hype_is_shared':'boolean','event.goal_type':'string','event.goal_current':'number','event.goal_target':'number','event.goal_achieved':'boolean','message.text':'string','clock.minute':'number',
    'role.owner':'boolean','role.moderator':'boolean','role.vip':'boolean','role.subscriber':'boolean',
    'role.regular':'boolean','cooldown.ready':'boolean',platform:'string',
  };
  const providerTriggers = new Set(['channel.raid','channel.follow','channel.subscribe','channel.subscription.message','stream.online','stream.offline','channel.cheer','channel.subscription.gift','channel.hype_train.begin','channel.hype_train.end','channel.channel_points_custom_reward_redemption.add','channel.bits.use','channel.custom_power_up_redemption.add','channel.ad_break.begin','channel.shoutout.create','channel.shoutout.receive','channel.hype_train.progress','channel.goal.begin','channel.goal.progress','channel.goal.end']);
  const commonVariables = ['channel.id','platform'];
  const eventVariables = {
    'chat.keyword':['user.id','role.owner','role.moderator','role.vip','role.subscriber'],
    'chat.command':['user.id','role.owner','role.moderator','role.vip','role.subscriber'],
    'channel.raid':['event.source_channel_id','event.source_user_id','event.viewer_count','user.id','user.display_name'],
    'channel.follow':['user.id','user.display_name'], 'channel.subscribe':['user.id','user.display_name'],
    'channel.subscription.message':['user.id','user.display_name','event.amount'],
    'channel.goal.begin':['event.goal_type','event.goal_current','event.goal_target'],'channel.goal.progress':['event.goal_type','event.goal_current','event.goal_target'],'channel.goal.end':['event.goal_type','event.goal_current','event.goal_target','event.goal_achieved'],'channel.hype_train.progress':['event.amount','event.level','event.hype_progress','event.hype_goal','event.hype_is_shared'],'channel.shoutout.create':['event.shoutout_channel_id','event.viewer_count'],'channel.shoutout.receive':['event.shoutout_channel_id','event.viewer_count'],'channel.ad_break.begin':['event.ad_duration_seconds','event.ad_is_automatic'],'channel.bits.use':['event.amount','event.is_free','event.power_up_type'],'channel.custom_power_up_redemption.add':['event.amount','event.is_free','event.reward_id'], 'channel.cheer':['event.amount'], 'channel.subscription.gift':['event.amount'], 'channel.hype_train.begin':['event.amount','event.level'], 'channel.hype_train.end':['event.amount','event.level'], 'channel.channel_points_custom_reward_redemption.add':['event.reward_id','event.amount'], 'stream.online':['stream.live'], 'stream.offline':['stream.live'],
  };
  const liveVariables = trigger => new Set([...commonVariables,...(Object.hasOwn(eventVariables,trigger)?eventVariables[trigger]:[])]);
  // Draft-only mirror of the authoritative bounded literal phrase contract.
  const keywordControl=/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
  const keywordText=v=>v.normalize('NFC').toLowerCase().normalize('NFC');
  const validKeywordWord=v=>/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(v)&&!/[_-]$/u.test(v)&&[...v].length<=40;
  const normalizeKeyword=v=>{
    if(typeof v!=='string'||v.length>256||keywordControl.test(v))return null;
    const normalized=keywordText(v.trim()).replace(/\p{Zs}+/gu,' '),words=normalized.split(' ');
    return normalized&&[...normalized].length<=40&&words.length<=5&&words.every(validKeywordWord)?normalized:null;
  };
  const keywordOk=v=>normalizeKeyword(v)!==null;
  const normalizeKeywordAliases=v=>{
    if(typeof v!=='string'||v.length>1024||keywordControl.test(v))return null;
    const tokens=v.split('|');if(tokens.length<2||tokens.length>8)return null;
    const parts=tokens.map(normalizeKeyword);return parts.some(x=>x===null)||new Set(parts).size!==parts.length?null:parts;
  };
  const flowKeywords=f=>f?.trigger?.kind==='chat.keyword.any'?(normalizeKeywordAliases(f.trigger.reference)??[]):f?.trigger?.kind==='chat.keyword'?[normalizeKeyword(f.trigger.reference)].filter(Boolean):[];

  const keywordWords=v=>{
    if(typeof v!=='string'||v.length>1000||[...v].length>500||keywordControl.test(v))return null;
    const text=keywordText(v),tokens=Array.from(text.matchAll(/[\p{L}\p{N}\p{M}_-]+/gu),m=>({word:m[0],start:m.index,end:m.index+m[0].length,valid:validKeywordWord(m[0])})),words=new Set();
    for(let i=0;i<tokens.length;i++){
      if(!tokens[i].valid)continue;let phrase=tokens[i].word;words.add(phrase);
      for(let j=i+1;j<tokens.length&&j-i<5;j++){
        if(!tokens[j].valid||!/^\p{Zs}+$/u.test(text.slice(tokens[j-1].end,tokens[j].start)))break;
        phrase+=' '+tokens[j].word;if([...phrase].length>40)break;words.add(phrase);
      }
    }return words;
  };
  const triggerLabel = kind => (Object.hasOwn(triggers,kind)?triggers[kind]:'Ismeretlen esemény')+((kind==='chat.command'||kind==='chat.keyword')?'':(kind==='chat.welcome'||kind==='chat.keyword.any')?' · közös bot':providerTriggers.has(kind)?' · külön EventSub szükséges':' · csak szimuláció');
  const twitchIds = new Set(['user.id','channel.id','event.source_channel_id','event.source_user_id','stream.category_id','event.shoutout_channel_id']);
  const operators = {eq:'Egyenlő',neq:'Nem egyenlő',lt:'Kisebb',lte:'Legfeljebb',gt:'Nagyobb',gte:'Legalább',contains:'Tartalmazza'};
  const overlayEvents = {custom:'Egyedi',raid:'Raid',follow:'Követés',sub:'Feliratkozás',resub:'Újrafeliratkozás',cheer:'Cheer',online:'Adás indul',offline:'Adás véget ér',reward:'Jutalom',milestone:'Mérföldkő'};
  const targets = {'event.source_channel_id':'Forráscsatorna','event.source_user_id':'Forrásfelhasználó','user.id':'Érintett felhasználó'};
  const requiredReferences = new Set(['chat.command','chat.keyword','chat.keyword.any','timer']);
  const optionalReferences = new Set(['channel.channel_points_custom_reward_redemption.add','channel.custom_power_up_redemption.add','community.queue.join','community.giveaway.close']);
  const colors = {primary:'Alapértelmezett',blue:'Kék',green:'Zöld',orange:'Narancs',purple:'Lila'};
  const max = {flows:40,nodes:32,actions:10,edges:64,branches:8};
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
    if(draftBox.value!==json){simulationSnapshot=null;simulationResult=null;faqTested=false;draftBox.value=json;ownWrite=true;try{draftBox.dispatchEvent(new Event('chatbot-draft-changed'));}finally{ownWrite=false;}}
    if(refresh)render();else {const current=ensureSelection(d);updateOverview(d,current.f);renderTrace();const faq=document.getElementById('cb-flow-faq');if(faq)faq.replaceWith(faqWorkspace(d));}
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
    let trigger=d.commands.find(c=>idOk(c?.id)&&!String(c.trigger).includes(" "));trigger=trigger?{kind:'chat.command',reference:trigger.id}:{kind:'admin.manual'};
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
    {id:'keyword-rules',label:'Kulcsszavas chatsegítség',trigger:'chat.keyword',keyword:'szabály',text:'Kérünk, légy tiszteletteljes a chatben. Köszönjük!',description:'A megadott teljes szó vagy kifejezés felismerése után statikus chatválasz. Ékezetérzékeny, kis- és nagybetűtől független; 60 mp várakozással.'},
    {id:'keyword-role',label:'Szerepkörhöz kötött kulcsszóválasz',trigger:'chat.keyword',keyword:'segítség',text:'Köszönjük a segítséget!',branch:'role',description:'Az üzenetben igazolt kiválasztott Twitch-jelvény (tulajdonosnál küldőazonosító) esetén válasz; máskülönben leáll. Nem moderátori művelet vagy jogosultságellenőrzés.'},
    {id:'keyword-chance',label:'Véletlenszerű kulcsszóválasz',trigger:'chat.keyword',keyword:'szerencse',text:'Gratulálok, szerencsés üzenet!',branch:'chance',description:'A megadott százalékkal egyetlen válasz; egyébként leáll. A központi bot döntése az adott hitelesített eseményhez kötött, a helyi próba nem a tényleges sorsolás.'},
    {id:'follow-thanks',label:'Követő köszöntése',trigger:'channel.follow',text:'Köszönjük a követést, {{user.display_name}}!',description:'Egy chatköszöntés az igazolt követési esemény alapján. Külön Twitch-eseménykapcsolat szükséges.'},
    {id:'sub-thanks',label:'Feliratkozó köszöntése',trigger:'channel.subscribe',text:'Nagyon köszönjük a feliratkozást, {{user.display_name}}!',description:'Egy chatköszöntés igazolt feliratkozásnál. Külön Twitch-eseménykapcsolat szükséges.'},
    {id:'raid-welcome',label:'Raid üdvözlés és overlay',trigger:'channel.raid',text:'Üdv a raid résztvevőinek! Köszönöm, hogy benéztetek!',overlay:'raid',description:'Chatválasz, majd siker esetén raid overlay-jelzés a main forrásra. Külön Twitch-eseménykapcsolat és overlay beállítás szükséges.'},
    {id:'greeting-aliases',label:'Köszönések több kulcsszóval',trigger:'chat.keyword.any',keyword:'szia | sziasztok | helló | hello | jó estét',text:'Szia! Üdv a chatben!',description:'Egyetlen helyi válasz 2–8 pontos egészszavas kifejezéshez. A függőleges vonal (|) választja el a kifejezéseket; nem reguláris kifejezés. A közös bot szabályainak sorrendje és közös 60 mp korlátja érvényes.'},
    {id:'viewer-welcome',label:'Néző köszöntése (24 óránként)',trigger:'chat.welcome',text:'Üdv a chatben! Örülök, hogy itt vagy.',description:'A közös bot első jogosult normál chatüzenetnél köszönthet, nézőnként legfeljebb 24 óránként egyszer. Nem a Twitch első életében küldött üzenetének felismerése; parancsok, kulcsszavak és kvóták elsőbbséget élveznek.'},
    {id:'stream-online',label:'Adásindítási köszöntő',trigger:'stream.online',text:'Üdv mindenkinek! Köszönöm, hogy itt vagytok a mai adásban.',description:'Egy chatüzenet az igazolt adásindítás után. Külön Twitch-eseménykapcsolat szükséges.'},
    {id:'stream-offline',label:'Adáslezárási elköszönés',trigger:'stream.offline',text:'Köszönöm, hogy itt voltatok! Találkozunk a következő adásban.',description:'Egy chatüzenet az igazolt adászárás után. A közös botnál külön korrelált EventSub- és sémakapu szükséges.'}
  ];
  let quickId=quickPresets[0].id,quickKeyword=quickPresets[0].keyword,quickText=quickPresets[0].text,quickRole='role.moderator',quickChance=50,quickInvalidate=null;
  const quickPreset=()=>quickPresets.find(p=>p.id===quickId);
  function quickCandidate(){
    const p=quickPreset();if(!p)throw Error('Ismeretlen gyorssablon.');
    const trigger={kind:p.trigger};if(p.trigger==='chat.keyword'){const keyword=normalizeKeyword(quickKeyword);if(!keyword)throw Error('A kulcsszó 1–40 karakteres, legfeljebb 5 teljes szóból álló kifejezés legyen.');trigger.reference=keyword;}else if(p.trigger==='chat.keyword.any'){const aliases=normalizeKeywordAliases(quickKeyword);if(!aliases)throw Error('2–8 különböző érvényes kifejezés szükséges, | jellel elválasztva.');trigger.reference=aliases.join(' | ');}
    if(!templateOk(quickText)||quickText.trimStart().startsWith('/'))throw Error('A válasz 1–500 karakteres szöveg legyen, érvényes változókkal, perjeles parancs nélkül.');
    const reply={id:newId('node'),kind:'action',action:{kind:'chat.reply',text:quickText.trim()}};
    const nodes=[reply],edges=[];let entry=reply.id;
    if(p.branch){
      let branch;
      if(p.branch==='role'){if(!managedRoleVariables.has(quickRole))throw Error('Érvénytelen szerepkör.');branch={id:newId('node'),kind:'condition',variable:quickRole,operator:'eq',value:true};}
      else{if(!integer(quickChance,0,100))throw Error('A valószínűség 0–100 közötti egész százalék legyen.');branch={id:newId('node'),kind:'chance',percent:quickChance};}
      const stop={id:newId('node'),kind:'stop'};nodes.unshift(branch);nodes.push(stop);entry=branch.id;edges.push({from:branch.id,to:reply.id,when:'true'},{from:branch.id,to:stop.id,when:'false'});
    }
    if(p.overlay){const overlay={id:newId('node'),kind:'action',action:{kind:'overlay.emit',overlayId:'main',event:p.overlay}};nodes.push(overlay);edges.push({from:reply.id,to:overlay.id,when:'success'});}
    return {schemaVersion:1,id:newId('flow'),enabled:false,trigger,entry,nodes,edges};
  }
  const quickConflict=(d,candidate)=>{
    const phrases=flowKeywords(candidate);return d.flows.some(f=>phrases.length?flowKeywords(f).some(k=>phrases.includes(k)):f?.trigger?.kind===candidate.trigger.kind);
  };
  function quickStart(d){
    const box=element('section','cb-flow-quick');box.id='cb-flow-quick-start';box.append(element('h3','','Gyors beállítás · kész automatizációk'),element('p','cb-flow-hint','Válassz teljes használati esetet, személyre szabott választ, majd nézd meg az indítóeseményt és a lépéseket. Csak kikapcsolt folyamatot adunk a piszkozathoz; a kapcsolatok nem jönnek létre automatikusan. A központi bot kulcsszóválaszai és kapcsolt parancsai egyszerű szerepkörfeltételt, valószínűséget, leállítást és legfeljebb egy választ kezelnek. Adásindítás és adászárás külön korrelált EventSub- és sémakaput igényel. Más indítóesemények, késleltetés vagy műveletsor csak a megfelelő saját botfiók futtatójával használható. A mentett kiadást mindig külön ellenőrizd.'));
    const controls=element('div','cb-flow-config'),description=element('p','cb-flow-hint',quickPreset().description),fields=element('div','cb-flow-quick-fields'),results=element('div','cb-flow-quick-results'),status=element('p','cb-flow-hint');status.id='cb-flow-quick-status';status.setAttribute('role','status');
    let pending=null;
    const invalidate=()=>{pending=null;apply.disabled=true;results.replaceChildren();status.textContent='A folytatáshoz készíts új előnézetet.';};quickInvalidate=invalidate;
    const refreshFields=()=>{fields.replaceChildren();const p=quickPreset();description.textContent=p.description;if(p.trigger==='chat.keyword'||p.trigger==='chat.keyword.any')fields.append(inputField('cb-flow-quick-keyword',p.trigger==='chat.keyword.any'?'2–8 kifejezés, | jellel elválasztva':'Kulcsszó',quickKeyword,v=>{quickKeyword=v;invalidate();},{maxLength:p.trigger==='chat.keyword.any'?720:40}));if(p.branch==='role')fields.append(selectField('cb-flow-quick-role','Igazolt szerepkör',[['role.owner','Csatornatulajdonos'],['role.moderator','Moderátor'],['role.vip','VIP'],['role.subscriber','Feliratkozó']],quickRole,v=>{quickRole=v;invalidate();}));if(p.branch==='chance')fields.append(inputField('cb-flow-quick-chance','Válasz esélye (%)',quickChance,v=>{quickChance=v;invalidate();},{type:'number',min:0,max:100}));fields.append(inputField('cb-flow-quick-text','Chatválasz',quickText,v=>{quickText=v;invalidate();},{multiline:true,maxLength:500}));};
    controls.append(selectField('cb-flow-quick-template','Automatizációs sablon',quickPresets.map(p=>[p.id,p.label]),quickId,v=>{quickId=v;const p=quickPreset();quickKeyword=p.keyword??'';quickText=p.text;quickRole='role.moderator';quickChance=50;refreshFields();invalidate();}));
    const apply=button('Folyamat hozzáadása',()=>{if(!pending||saveButton.disabled)return;const current=readDraft();if(!current||pending.snapshot!==draftBox.value||current.flows.length>=max.flows||quickConflict(current,pending.candidate)){invalidate();return;}const f=pending.candidate;pending=null;apply.disabled=true;writeDraft(dd=>{if(dd.flows.length>=max.flows||quickConflict(dd,f))return false;dd.flows.push(f);selectedFlow=f.id;selectedNode=f.entry;});if(readDraft()?.flows.some(x=>x?.id===f.id))notify('Kikapcsolt automatizáció hozzáadva. Az alábbi folyamatábrán ellenőrizd, próbáld ki, majd mentsd külön.');},{id:'cb-flow-quick-apply',disabled:true});
    const preview=button('Automatizáció előnézete',()=>{invalidate();try{const current=readDraft();if(!current||saveButton.disabled)return;const f=quickCandidate(),localErrors=validate(current,f),runtimeErrors=runtimeReasons(f);const card=element('div','cb-flow-notice');card.append(element('strong','',triggerLabel(f.trigger.kind)+(f.trigger.reference?' · '+f.trigger.reference:'')),element('p','cb-flow-hint','Kikapcsolt piszkozat · '+f.nodes.length+' lépés'));const steps=element('ol');for(const n of f.nodes)steps.append(element('li','',nodeTitle(n)+' · '+summary(n)));card.append(steps);card.append(element('p','cb-flow-hint',managedFlowReasons(f).length?'Közös bot: nem támogatott szerkezet. A saját bot feltételeit külön ellenőrizd.':'Közös bot: helyi szerkezetileg támogatott típus. A mentett kiadás szerveroldali ellenőrzése és külön aktiválása szükséges.'));results.append(card);
      if(localErrors.length||runtimeErrors.length){status.textContent=[...localErrors,...runtimeErrors].join(' ');return;}
      if(current.flows.length>=max.flows){status.textContent='Elérted a '+max.flows+' folyamat korlátját.';return;}
      if(quickConflict(current,f)){status.textContent='Ütközés: már van ilyen indítóeseménnyel vagy kulcsszóval folyamat. A meglévő folyamatot nem írjuk felül.';return;}
      pending={snapshot:draftBox.value,candidate:f};apply.disabled=false;status.textContent='Ellenőrizd az előnézetet; '+(max.flows-current.flows.length)+' szabad folyamathely.';}catch(e){status.textContent=e.message;}},{id:'cb-flow-quick-preview'});
    const actions=element('div','cb-flow-toolbar');actions.append(preview,apply);
    const links=element('div','cb-flow-toolbar');links.append(button('Twitch-eseménykapcsolatok',()=>{document.getElementById('bot-events-tab')?.click();document.getElementById('eventsRefresh')?.focus();}),button('Overlay beállítások',()=>{document.getElementById('bot-overlays-tab')?.click();document.getElementById('bot-overlays-tab')?.focus();}));
    box.append(controls,description,fields,actions,status,results,links);refreshFields();return box;
  }
  // A beginner can manage keyword/FAQ responses without learning the graph
  // first. The same flow array is the sole source of truth; no second model.
  let faqSearch='',faqFilter='all',faqSample='',faqTested=false,faqRows=[{keyword:'',reply:''}],faqBatchOpen=false,faqSampleOpen=false,faqInvalidate=null;
  const keywordEntries=d=>d.flows.flatMap((f,index)=>f?.trigger?.kind==='chat.keyword'?[{f,index,word:normalizeKeyword(f.trigger.reference)}]:[]);
  const simpleReply=f=>flowShape(f)&&f.nodes.length===1&&f.entry===f.nodes[0].id&&f.edges.length===0&&f.nodes[0].kind==='action'&&f.nodes[0].action?.kind==='chat.reply'&&typeof f.nodes[0].action.text==='string'?f.nodes[0].action.text:null;
  const managedFaqCompatible=f=>{
    const reply=simpleReply(f);
    return f?.trigger?.kind==="chat.keyword"&&idOk(f?.id)&&f.id.length<=123&&normalizeKeyword(f.trigger.reference)!==null&&reply!==null&&
      !!reply.trim()&&[...reply.trim().normalize('NFC')].length<=500&&!reply.trimStart().startsWith('/')&&
      !/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(reply);
  };
  const managedRoleVariables=new Set(['role.owner','role.moderator','role.vip','role.subscriber']);
  function managedFlowReasons(f){
    if(f?.trigger?.kind==='chat.keyword.any'){
      const message=simpleReply(f);
      return idOk(f.id)&&f.id.length<=123&&normalizeKeywordAliases(f.trigger.reference)!==null&&message!==null&&!!message.trim()&&[...message.trim()].length<=500&&!message.trimStart().startsWith('/')&&!/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(message)?[]:['Több kulcsszóhoz egyetlen változó nélküli chatválasz és 2–8 különböző kifejezés szükséges.'];
    }
    if(f?.trigger?.kind==='chat.welcome'){
      const message=simpleReply(f);
      return idOk(f.id)&&f.id.length<=123&&f.trigger.reference===undefined&&message!==null&&!!message.trim()&&[...message.trim()].length<=500&&!message.trimStart().startsWith('/')&&!/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(message)?[]:['A közös bot köszöntője egyetlen változó nélküli chatválasz lehet; nézőnként gördülő 24 órás korlát.'];
    }
    if(f?.trigger?.kind==='stream.online'||f?.trigger?.kind==='stream.offline'){
      const message=simpleReply(f);
      return idOk(f.id)&&f.id.length<=123&&f.trigger.reference===undefined&&message!==null&&!!message.trim()&&[...message.trim()].length<=500&&!message.trimStart().startsWith('/')&&!/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(message)?[]:['Közös botnál az adásesemény csak egyetlen változó nélküli chatválasz lehet; külön korrelált EventSub szükséges.'];
    }
    const d=readDraft(),command=f?.trigger?.kind==='chat.command'?d?.commands.find(c=>c.id===f.trigger.reference):null;
    const bound=command&&command.actionRef==='flow:'+f.id&&command.replyMode==='none'&&command.template===null&&command.pointsCost===0&&command.availability==='always'&&command.argumentPolicy===undefined;
    if(!flowShape(f)||!idOk(f.id)||f.id.length>123||!(f.trigger.kind==='chat.keyword'&&normalizeKeyword(f.trigger.reference)!==null||bound))return ['Közös botnál teljes szavas kulcsszó vagy egy kifejezetten összekapcsolt feltételes parancs szükséges.'];
    const reasons=[];
    if(f.nodes.length>16||f.edges.length>16||f.nodes.filter(n=>n.kind==='action').length>8||!f.nodes.some(n=>n.kind==='action'))reasons.push('Közös bot: legfeljebb 16 csomópont, 16 kapcsolat és 1–8 terminális válaszcsomópont; üzenetenként legfeljebb egy válasz.');
    if(!f.nodes.some(n=>n.id===f.entry)||topological(f).cycle||f.nodes.some(n=>!reachable(f,f.entry,n.id)))reasons.push('A folyamat nem egyértelmű, elérhető és körmentes.');
    const nodeMap=new Map(f.nodes.map(n=>[n.id,n]));
    for(const n of f.nodes){
      const outgoing=f.edges.filter(e=>e.from===n.id);
      if(n.kind==='condition'&&(!managedRoleVariables.has(n.variable)||!['eq','neq'].includes(n.operator)||typeof n.value!=='boolean'))reasons.push('A közös bot feltételváltozója csak a hitelesített üzenet owner/moderator/vip/subscriber szerepköre lehet, logikai egyenlőséggel.');
      if(n.kind==='chance'&&!integer(n.percent,0,100))reasons.push('A valószínűség 0–100 közötti egész szám.');
      if(n.kind==='action'){
        const t=n.action?.text;
        if(n.action?.kind!=='chat.reply'||!templateOk(t)||t.trimStart().startsWith('/')||/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(t)||tokens(t).some(x=>x!=='user.display_name'))reasons.push('Közös botnál csak statikus chatválasz és a {{user.display_name}} változója támogatott.');
        if(outgoing.length)reasons.push('A válasz terminális, nem követheti másik csomópont.');
      }else if(n.kind==='stop'){if(outgoing.length)reasons.push('Leállítás után nem lehet kapcsolat.');}
      else if(n.kind==='condition'||n.kind==='chance'){
        if(outgoing.length>2||outgoing.some(e=>!['true','false'].includes(e.when))||new Set(outgoing.map(e=>e.when)).size!==outgoing.length)reasons.push('Igaz és hamis ágon legfeljebb egy kapcsolat lehet.');
      }else reasons.push('Késleltetés és további művelet nem támogatott a közös botnál.');
    }
    if(f.edges.some(e=>!nodeMap.has(e.from)||!nodeMap.has(e.to)))reasons.push('Hiányzó csomópont.');
    return [...new Set(reasons)];
  }
  function draftFaqFlow(keyword,reply){
    const normalized=normalizeKeyword(keyword);
    if(!normalized)throw Error('A kulcsszó 1–40 karakteres, legfeljebb 5 teljes szóból álló kifejezés legyen.');
    if(!templateOk(reply)||reply.trimStart().startsWith('/'))throw Error('A válasz 1–500 karakteres szöveg legyen, érvényes változókkal, perjeles parancs nélkül.');
    const node={id:newId('node'),kind:'action',action:{kind:'chat.reply',text:reply.trim()}};
    return {schemaVersion:1,id:newId('flow'),enabled:false,trigger:{kind:'chat.keyword',reference:normalized},entry:node.id,nodes:[node],edges:[]};
  }
  function checkFaqCapacity(d,candidates){
    if(d.flows.length+candidates.length>max.flows)throw Error('Csak '+(max.flows-d.flows.length)+' szabad folyamathely van. Egyetlen sort sem adtunk hozzá.');
    const projected={...d,flows:[...d.flows,...candidates]};
    if(new TextEncoder().encode(JSON.stringify({revision:2147483647,draft:projected})).length>65536)throw Error('A teljes mentési kérés meghaladná a 64 KiB-os korlátot.');
  }
  function faqWorkspace(d){
    const box=element('section','cb-flow-faq');box.id='cb-flow-faq';box.setAttribute('aria-labelledby','cb-flow-faq-title');
    const heading=element('h3','','GYIK és kulcsszavas válaszok');heading.id='cb-flow-faq-title';
    const guide=element('details','v3-chatbot-disclosure');guide.append(element('summary','','Illesztés és botkorlátok'),element('p','cb-flow-hint','A teljes szavakhoz vagy legfeljebb öt egymás melletti szóhoz kötött chatválaszok a piszkozat valódi automatizációs folyamatai. A lista sorrendje a prioritás: több találat esetén az első engedélyezett folyamat kerül sorra. Ékezetérzékeny, kis- és nagybetűtől független illesztés; kötőjel és aláhúzás a szó része. Folyamatonként 60 mp várakozás.'),
      element('p','cb-flow-hint','A központi bot egylépéses, változó nélküli szöveges kulcsszóválaszokat támogat; egyszerű szerepkör- vagy valószínűségágakkal és a {{user.display_name}} változóval is kibővíthetők, legfeljebb egy chatválasszal. A konkrét mentett kiadást a központi bot kiadási ellenőrzése igazolja; a mentés önmagában nem aktivál semmit.'));
    const summary=element('p','cb-flow-hint');summary.id='cb-flow-faq-count';summary.setAttribute('role','status');
    const status=element('p','cb-flow-hint');status.id='cb-flow-faq-status';status.setAttribute('role','status');
    const list=element('div','cb-flow-faq-list');list.id='cb-flow-faq-list';
    const match=element('div','cb-flow-notice');match.id='cb-flow-faq-match';match.setAttribute('role','status');
    const entries=keywordEntries(d),snapshot=draftBox.value;
    const stayFresh=()=>{if(snapshot!==draftBox.value){faqTested=false;render();const live=document.getElementById('cb-flow-faq-status');if(live)live.textContent='A piszkozat időközben változott. A lista frissült; a művelet nem történt meg.';return false;}return true;};
    // Create a disabled literal reply in the local draft; save and activation remain separate.
    const addReply=button('+ Új válasz',()=>{if(saveButton.disabled||!stayFresh()||dialog.open)return;form.reset();error.textContent='';dialog.showModal();wordField.querySelector('input').focus();},{id:'cb-flow-faq-new',disabled:d.flows.length>=max.flows});
    addReply.setAttribute('aria-haspopup','dialog');addReply.setAttribute('aria-controls','cb-flow-faq-dialog');addReply.dataset.adminDialogTrigger='';
    const head=element('div','v3-filter-head');head.append(heading,addReply);
    const dialog=element('dialog','admin-action-dialog');dialog.id='cb-flow-faq-dialog';dialog.setAttribute('aria-labelledby','cb-flow-faq-dialog-title');
    const dialogTitle=element('h2','','Új kulcsszóválasz');dialogTitle.id='cb-flow-faq-dialog-title';
    const form=element('form'),wordField=inputField('cb-flow-faq-new-keyword','Kulcsszó vagy kifejezés','',()=>{}, {maxLength:40,placeholder:'pl. adásrend'}),replyField=inputField('cb-flow-faq-new-reply','Chatválasz','',()=>{},{multiline:true,maxLength:500,placeholder:'A következő adás időpontját a Menetrendben találod.'});
    const wordInput=wordField.querySelector('input'),replyInput=replyField.querySelector('textarea');wordInput.required=true;replyInput.required=true;
    const error=element('p','cb-flow-fail');error.id='cb-flow-faq-new-error';error.setAttribute('role','status');
    const dialogActions=element('div','admin-dialog-actions'),cancel=button('Mégse',()=>dialog.close()),submit=element('button','admin-dialog-primary','Hozzáadás a piszkozathoz');submit.type='submit';dialogActions.append(cancel,submit);
    form.append(wordField,replyField,error,dialogActions);
    dialog.append(dialogTitle,element('p','cb-flow-hint','A válasz kikapcsolva kerül a helyi piszkozatba. Nem küld üzenetet, és nem aktivál semmit.'),form);
    dialog.addEventListener('close',()=>{if(addReply.isConnected)addReply.focus();});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(!dialog.open||saveButton.disabled)return;
      if(snapshot!==draftBox.value){error.textContent='A piszkozat megváltozott. Zárd be és nyisd meg újra az űrlapot.';return;}
      try{
        const candidate=draftFaqFlow(wordInput.value,replyInput.value);
        if(quickConflict(d,candidate))throw Error('Ez a kulcsszó már szerepel a piszkozatban.');
        const issues=[...validate(d,candidate),...runtimeReasons(candidate)];if(issues.length)throw Error(issues.join(' '));
        checkFaqCapacity(d,[candidate]);
        writeDraft(current=>{if(snapshot!==draftBox.value||quickConflict(current,candidate))return false;checkFaqCapacity(current,[candidate]);current.flows.push(candidate);});
        if(!readDraft()?.flows.some(flow=>flow?.id===candidate.id))throw Error('A válasz hozzáadása nem történt meg.');
        const live=document.getElementById('cb-flow-faq-status');if(live){live.textContent='A kikapcsolt válasz bekerült a piszkozatba. Még nincs mentve.';live.tabIndex=-1;live.focus();}
      }catch(e){error.textContent=e.message;}
    });
    box.append(head,dialog,element('p','cb-flow-hint','Teljes szóra vagy kifejezésre válaszol. A sorrend a találatok prioritása.'),guide);
    if(addReply.disabled)box.append(element('p','cb-flow-hint','Nincs szabad folyamathely új válaszhoz.'));
    const drawMessage=()=>{
      match.replaceChildren();
      if(!faqTested){match.append(element('p','cb-flow-hint','Írj egy mintaüzenetet, majd indíts helyi illeszkedési próbát. Nem ellenőrzi a Twitch-kapcsolatot.'));return;}
      if(!stayFresh())return;
      if(typeof d.prefix!=='string'||! /^[!?.#$%&*+:-]$/.test(d.prefix)){match.append(element('p','cb-flow-fail','A piszkozat parancskezdőjele érvénytelen.'));return;}
      if(!faqSample.trim()){match.append(element('p','cb-flow-hint','Adj meg egy mintaüzenetet.'));return;}
      const words=keywordWords(faqSample);
      if(!words){match.append(element('p','cb-flow-fail','A minta legfeljebb 500 karakteres, vezérlőkarakter nélküli chatüzenet lehet.'));return;}
      if(faqSample.trimStart().startsWith(d.prefix)){match.append(element('strong','','Parancsüzenet: nincs kulcsszóindítás.'),element('p','cb-flow-hint','A beállított parancskezdőjellel induló üzenet nem kerül a kulcsszófolyamatokhoz.'));return;}
      const malformed=entries.filter(({f,word})=>f.enabled===true&&(!word||validate(d,f).length));
      if(malformed.length){match.append(element('p','cb-flow-fail','Engedélyezett, hibás kulcsszófolyamat van a piszkozatban. Előbb javítsd a konfigurációt; a találat nem igazolható.'));return;}
      const matches=entries.filter(({word})=>word&&words.has(word)),winner=matches.find(({f})=>f.enabled===true);
      if(!winner){match.append(element('strong','','Nincs engedélyezett találat.'));
        if(matches.length)match.append(element('p','cb-flow-hint','Kikapcsolt találatok: '+matches.map(x=>x.word).join(', ')+'.'));
      }else{
        const reply=simpleReply(winner.f),reasons=runtimeReasons(winner.f);
        match.append(element('strong',reasons.length?'cb-flow-warn':'cb-flow-ok','Első illeszkedő engedélyezett folyamat: '+winner.word));
        if(reply!==null)match.append(element('p','','Válaszsablon: '+reply));
        else match.append(element('p','cb-flow-hint','Összetett folyamat: a feltételek és műveletek eredményét külön száraz próbával ellenőrizd.'));
        if(reasons.length)match.append(element('p','cb-flow-warn','Éles használatra nem igazolt: '+reasons.join(' ')));
        const later=matches.filter(x=>x!==winner&&x.f.enabled===true);
        if(later.length)match.append(element('p','cb-flow-hint','Alacsonyabb prioritású találatok: '+later.map(x=>x.word).join(', ')+'. Ugyanarra az üzenetre nem indul újabb kulcsszófolyamat.'));
      }
      match.append(element('p','cb-flow-hint','Csak helyi, piszkozat-alapú szótalálat. A futás feltételei, a 60 mp-es várakozás, jogosultság, spamvédelem és a tényleges Twitch-küldés nincsenek ellenőrizve. Küldés nem történt.'));
    };
    const changeRow=(entry,action)=>{
      if(!stayFresh()||saveButton.disabled)return;
      const pos=entries.indexOf(entry),other=entries[pos+(action==='up'?-1:1)];
      if((action==='up'||action==='down')&&!other)return;
      if(!flowShape(entry.f)||!idOk(entry.f.id))return;
      if(action==='enable'&&(validate(d,entry.f).length||runtimeReasons(entry.f).length)){status.textContent='Ez a folyamat így nem engedélyezhető. Nyisd meg és javítsd a folyamatábrán.';return;}
      const message=action==='enable'?'Kulcsszófolyamat engedélyezve a piszkozatban.':action==='disable'?'Kulcsszófolyamat kikapcsolva a piszkozatban.':'Kulcsszó-prioritás módosítva a piszkozatban.';
      faqTested=false;
      writeDraft(current=>{
        if(snapshot!==draftBox.value||JSON.stringify(current.flows[entry.index])!==JSON.stringify(entry.f))return false;
        if(action==='up'||action==='down'){
          if(JSON.stringify(current.flows[other.index])!==JSON.stringify(other.f))return false;
          [current.flows[entry.index],current.flows[other.index]]=[current.flows[other.index],current.flows[entry.index]];
        }else current.flows[entry.index].enabled=action==='enable';
      });
      const live=document.getElementById('cb-flow-faq-status');if(live&&snapshot!==draftBox.value){live.textContent=message+' Az aktív kiadás változatlan.';live.tabIndex=-1;live.focus();}
    };
    const drawRows=()=>{
      list.replaceChildren();
      if(snapshot!==draftBox.value){summary.textContent='A lista elavult, mert a haladó JSON módosult.';list.append(button('Kulcsszólista frissítése',()=>{faqTested=false;render();},{id:'cb-flow-faq-refresh'}));return;}
      const q=faqSearch.trim().normalize('NFC').toLowerCase().normalize('NFC');
      const visible=entries.filter(({f,word})=>(faqFilter==='all'||(faqFilter==='enabled'?f.enabled===true:f.enabled===false))&&
        (!q||[(word??safeString(f.trigger.reference)),simpleReply(f)??''].some(x=>x.normalize('NFC').toLowerCase().includes(q))));
      summary.textContent=visible.length+' / '+entries.length+' kulcsszófolyamat · '+entries.filter(({f})=>f.enabled===true).length+' engedélyezve a piszkozatban.';
      if(!visible.length){list.append(element('p','cb-flow-empty',entries.length?'Egyetlen kulcsszó sem felel meg a szűrőknek.':'Még nincs kulcsszóválasz. Kezdd az Új válasz gombbal.'));return;}
      for(const entry of visible){const {f,word}=entry,i=entries.indexOf(entry),valid=flowShape(f)&&idOk(f.id),reply=simpleReply(f),row=element('article','cb-flow-faq-card v3-faq-row');row.dataset.flowId=safeString(f.id);
        const title=element('h4','',(i+1)+'. '+(word??'Érvénytelen kulcsszó'));
        const badge=element('span',f.enabled===true?'cb-flow-ok':'cb-flow-hint',f.enabled===true?'Engedélyezve a piszkozatban':f.enabled===false?'Kikapcsolva a piszkozatban':'Érvénytelen állapot');
        const rowDetails=element('details','v3-faq-details');rowDetails.append(element('summary','','Részletek'));
        row.append(title,element('p','v3-faq-reply',reply===null?'Összetett automatizáció · '+(Array.isArray(f.nodes)?f.nodes.length+' lépés':'javítandó szerkezet'):reply),badge,rowDetails);
        const managedReasons=managedFlowReasons(f);
        rowDetails.append(element('p',managedReasons.length?'cb-flow-warn':'cb-flow-ok',managedFaqCompatible(f)?'Központi bot: támogatott statikus válasz (kiadási ellenőrzés szükséges).':managedReasons.length?'Központi bot: '+managedReasons.join(' '):'Központi bot: támogatott kulcsszavas feltétel vagy sablon (kiadási ellenőrzés szükséges).'));
        if(word&&entries.some(x=>x!==entry&&x.word===word))rowDetails.append(element('p','cb-flow-warn','Azonos kulcsszó több folyamatban. Az első engedélyezett találat élvez elsőbbséget.'));
        const actions=element('div','cb-flow-toolbar');
        const open=button('Szerkesztés a folyamatábrán',()=>{if(!stayFresh()||!valid)return;selectedFlow=f.id;selectedNode=f.entry;document.getElementById('bot-automation-tab')?.click();render();document.getElementById('cb-flow-inspector-title')?.focus();},{disabled:!valid});
        const toggle=button(f.enabled===true?'Kikapcsolás a piszkozatban':'Engedélyezés a piszkozatban',()=>changeRow(entry,f.enabled===true?'disable':'enable'),{disabled:!valid||typeof f.enabled!=='boolean'||(f.enabled===false&&(validate(d,f).length>0||runtimeReasons(f).length>0))});
        const up=button('Előrébb',()=>changeRow(entry,'up'),{disabled:!valid||i===0});up.setAttribute('aria-label',(word??'kulcsszó')+' · előrébb');
        const down=button('Hátrébb',()=>changeRow(entry,'down'),{disabled:!valid||i===entries.length-1});down.setAttribute('aria-label',(word??'kulcsszó')+' · hátrébb');
        actions.append(open,toggle,up,down);rowDetails.append(actions);list.append(row);
      }
    };
    const filters=element('div','v3-faq-filters');filters.append(inputField('cb-flow-faq-search','Keresés a kulcsszavakban és egyszerű válaszokban',faqSearch,v=>{faqSearch=v;drawRows();},{maxLength:100,placeholder:'pl. discord'}),
      selectField('cb-flow-faq-filter','Piszkozat állapota',[['all','Összes'],['enabled','Engedélyezettek'],['disabled','Kikapcsoltak']],faqFilter,v=>{faqFilter=v;drawRows();}));
    const columns=element('div','v3-faq-table-head');columns.setAttribute('aria-hidden','true');for(const col of ['Kulcsszó','Válasz','Piszkozat','Művelet'])columns.append(element('span','',col));
    box.append(filters,summary,columns,list,status);
    const sampleBox=element('details','cb-flow-faq-sample v3-chatbot-disclosure');sampleBox.id='cb-flow-faq-sample-box';sampleBox.open=faqSampleOpen;sampleBox.addEventListener('toggle',()=>{faqSampleOpen=sampleBox.open;});sampleBox.append(element('summary','','Helyi illeszkedési próba'),
      inputField('cb-flow-faq-sample','Minta chatüzenet',faqSample,v=>{faqSample=v;faqTested=false;drawMessage();},{maxLength:1000,placeholder:'Hol találom a szabályt?'}),
      button('Mintaüzenet ellenőrzése',()=>{if(!stayFresh())return;faqTested=true;drawMessage();},{id:'cb-flow-faq-test'}),match);
    box.append(sampleBox);
    // Bulk create: a reviewed group of plain reply flows, all disabled. Never
    // replace an existing flow or send a provider request.
    const batch=element('details','cb-flow-faq-batch');batch.id='cb-flow-faq-batch';batch.open=faqBatchOpen;
    batch.addEventListener('toggle',()=>{faqBatchOpen=batch.open;});
    batch.append(element('summary','','Több GYIK-válasz hozzáadása egyszerre'),element('p','cb-flow-hint','Add meg a kulcsszó–válasz párokat, majd ellenőrizd az előnézetet. Az azonos kulcsszavak nem kerülnek kétszer a piszkozatba. Minden új folyamat kikapcsolt állapotban készül.'));
    const fields=element('div','cb-flow-faq-batch-fields'),previewArea=element('div','cb-flow-notice'),batchStatus=element('p','cb-flow-hint');batchStatus.id='cb-flow-faq-batch-status';batchStatus.setAttribute('role','status');previewArea.id='cb-flow-faq-batch-preview-result';
    let pending=null;
    const invalidateBatch=()=>{pending=null;apply.disabled=true;previewArea.replaceChildren();batchStatus.textContent='A hozzáadáshoz készíts új előnézetet.';};
    faqInvalidate=()=>{faqTested=false;match.replaceChildren(element('p','cb-flow-hint','A piszkozat változott; frissítsd a listát és próbáld ismét.'));invalidateBatch();drawRows();};
    const renderFields=()=>{
      fields.replaceChildren();
      for(const [i,row] of faqRows.entries()){
        const group=element('div','cb-flow-faq-card');
        group.append(inputField('cb-flow-faq-key-'+i,(i+1)+'. kulcsszó',row.keyword,v=>{row.keyword=v;invalidateBatch();},{maxLength:80,placeholder:'pl. discord'}),
          inputField('cb-flow-faq-reply-'+i,'Chatválasz',row.reply,v=>{row.reply=v;invalidateBatch();},{multiline:true,maxLength:1000,placeholder:'A közösségünk elérhetősége: …'}),
          button('Sor eltávolítása',()=>{faqRows.splice(i,1);renderFields();invalidateBatch();},{disabled:faqRows.length===1}));fields.append(group);
      }
      add.disabled=faqRows.length>=max.flows;
    };
    const add=button('+ Új GYIK-sor',()=>{if(faqRows.length>=max.flows)return;faqRows.push({keyword:'',reply:''});renderFields();invalidateBatch();document.getElementById('cb-flow-faq-key-'+(faqRows.length-1))?.focus();},{id:'cb-flow-faq-batch-add'});
    const preview=button('Párok előnézete',()=>{
      invalidateBatch();if(!stayFresh())return;
      try{
        const occupied=new Set(entries.map(x=>x.word).filter(Boolean)),candidates=[];
        for(const [i,row] of faqRows.entries()){
          if(!row.keyword.trim()&&!row.reply.trim())continue;
          try{
            const f=draftFaqFlow(row.keyword,row.reply),word=f.trigger.reference;
            if(occupied.has(word))throw Error('Ez a kulcsszó már szerepel a piszkozatban vagy a tömbben.');
            const errors=[...validate(d,f),...runtimeReasons(f)];if(errors.length)throw Error(errors.join(' '));
            occupied.add(word);candidates.push(f);
          }catch(e){throw Error((i+1)+'. sor: '+e.message);}
        }
        if(!candidates.length)throw Error('Legalább egy teljes kulcsszó–válasz pár szükséges.');
        checkFaqCapacity(d,candidates);
        const ol=element('ol');for(const f of candidates)ol.append(element('li','',f.trigger.reference+' → '+simpleReply(f)));
        previewArea.append(element('strong','',candidates.length+' kikapcsolt folyamat'),ol);
        pending={snapshot,rows:JSON.stringify(faqRows),candidates};apply.disabled=false;batchStatus.textContent='Ellenőrizd a válaszokat. Az aktív kiadás változatlan.';
      }catch(e){batchStatus.textContent=e.message;}
    },{id:'cb-flow-faq-batch-preview'});
    const apply=button('Párok hozzáadása a piszkozathoz',()=>{
      if(!pending||saveButton.disabled||!stayFresh()||pending.snapshot!==draftBox.value||pending.rows!==JSON.stringify(faqRows))return;
      const candidates=pending.candidates;invalidateBatch();
      const old=faqRows;faqRows=[{keyword:'',reply:''}];faqTested=false;faqBatchOpen=batch.open;
      writeDraft(current=>{if(current.flows.length+candidates.length>max.flows||candidates.some(f=>quickConflict(current,f)))return false;current.flows.push(...candidates);});
      const saved=readDraft()?.flows??[];
      if(candidates.every(f=>saved.some(item=>item?.id===f.id))){const live=document.getElementById('cb-flow-faq-status');if(live){live.textContent=candidates.length+' kikapcsolt GYIK-folyamat hozzáadva. Még nincs mentve.';live.tabIndex=-1;live.focus();}}
      else {faqRows=old;render();const live=document.getElementById('cb-flow-faq-status');if(live)live.textContent='A hozzáadás nem történt meg. Ellenőrizd a piszkozatot.';}
    },{id:'cb-flow-faq-batch-apply',disabled:true});
    const controls=element('div','cb-flow-toolbar');controls.append(add,preview,apply);batch.append(fields,controls,batchStatus,previewArea);renderFields();box.append(batch);
    drawRows();drawMessage();return box;
  }
  function chooseTrigger(kind,d) {
    if(kind==='chat.command'){const cmd=d.commands.find(c=>idOk(c?.id)&&!String(c.trigger).includes(" "));return {kind,reference:cmd?.id??'command'};}
    if(kind==='timer'){const timer=d.timers.find(t=>idOk(t?.id));return {kind,reference:timer?.id??'timer'};}
    return kind==='chat.keyword'?{kind,reference:'kulcsszo'}:kind==='chat.keyword.any'?{kind,reference:'szia | hello'}:{kind};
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
    if(requiredReferences.has(f.trigger.kind)&&!(f.trigger.kind==='chat.keyword'?keywordOk(f.trigger.reference):f.trigger.kind==='chat.keyword.any'?normalizeKeywordAliases(f.trigger.reference)!==null:idOk(f.trigger.reference)))errors.push('Az eseményhez érvényes hivatkozás szükséges.');
    if(f.trigger.kind==='chat.command'&&!d.commands.some(c=>isObject(c)&&c.id===f.trigger.reference&&!String(c.trigger).includes(" ")&&c.enabled!==false))errors.push('Válassz létező és engedélyezett chatparancsot.');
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
  function privateRuntimeReasons(f){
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
  function runtimeReasons(f){const own=privateRuntimeReasons(f);return own.length&&managedFlowReasons(f).length?own:[];}
  function updateOverview(d,f){
    if(!flowShape(f))return;
    if(checkList){checkList.replaceChildren();const errors=validate(d,f);checkList.append(element('strong',errors.length?'cb-flow-fail':'cb-flow-ok',errors.length?'Javítandó piszkozat':'Helyi szerkezeti ellenőrzés: rendben'));
      if(errors.length){const list=element('ul');for(const error of errors)list.append(element('li','',error));checkList.append(list);}
      checkList.append(element('p','cb-flow-hint','A mentés és a szimulátor teljes szerveroldali ellenőrzést végez.'));
    }
    if(eligibility){eligibility.replaceChildren();const reasons=runtimeReasons(f);eligibility.append(element('strong',reasons.length?'cb-flow-warn':'cb-flow-ok',reasons.length?'Szimuláció / részben támogatott':'Éles futtatásra alkalmas típus'));
      if(reasons.length){const list=element('ul');for(const reason of reasons)list.append(element('li','',reason));eligibility.append(list);}
      const privateReasons=privateRuntimeReasons(f),managedReasons=managedFlowReasons(f);
      eligibility.append(element('p','cb-flow-hint',privateReasons.length?'Saját bot: '+privateReasons.join(' '):'Saját bot: szerkezetileg támogatott típus, külön botfiók, EventSub, jogosultság és aktív kiadás szükséges.'+(providerTriggers.has(f.trigger.kind)?' Ehhez az eseményhez külön EventSub-előfizetés és Twitch-jogosultság is kell.':'')));
      eligibility.append(element('p',managedReasons.length?'cb-flow-warn':'cb-flow-ok',managedReasons.length?'Közös bot: '+managedReasons.join(' '):'Közös bot: szerkezetileg támogatott kulcsszófolyamat. Az első egyező folyamat akkor is elsőbbséget élvez, ha megáll; nincs további folyamat vagy második válasz.'));
      eligibility.append(element('p','cb-flow-hint','A mentett kiadás szerveroldali ellenőrzése és külön aktiválása szükséges. A szimulátor mintája nem igazolja a központi bot élő döntését.'));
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
    quickInvalidate=null;faqInvalidate=null;root.replaceChildren();const header=element('div','cb-flow-heading');const heading=element('h2','','Vizuális automatizációs szerkesztő');heading.id='chatbot-flow-title';header.append(heading,element('p','cb-flow-hint','Indítóesemény → feltételek és műveletek → kapcsolt ágak. Válassz sablont, szerkeszd a gráfot, futtass száraz próbát, majd mentsd a piszkozatot.'));root.append(header);
    const feedback=element('p','cb-flow-local-status','');feedback.id='cb-flow-local-status';feedback.setAttribute('role','status');root.append(feedback);
    if(saveButton.disabled){root.append(element('p','','A szerkesztő a piszkozat betöltése után érhető el.'));return;}
    const d=readDraft();if(!d){root.append(element('p','cb-flow-fail','A haladó JSON nem érvényes. Javítsd, majd nyisd meg ismét a vizuális szerkesztőt. A meglévő piszkozat nem változott.'));return;}
    const {f,index,node}=ensureSelection(d);
    if(new Set(d.flows.map(flow=>flow?.id)).size!==d.flows.length){root.append(element('p','cb-flow-fail','A folyamat-azonosítók ismétlődnek. Az egyértelmű szerkesztéshez előbb javítsd a haladó JSON-t.'));return;}
    const tools=element('div','cb-flow-toolbar');
    tools.append(selectField('cb-flow-template','Új folyamat sablonja',[['reply','Egyszerű parancsválasz'],['role','Moderátor feltétel'],['overlay','Késleltetett overlay'],['raid','Raid köszöntés · külön EventSub szükséges'],['blank','Üres folyamat']],chosenTemplate,v=>{chosenTemplate=v;}),button('+ Folyamat létrehozása',()=>writeDraft(dd=>{if(dd.flows.length>=max.flows){notify('Legfeljebb '+max.flows+' folyamat menthető.');return false;}const next=template(chosenTemplate,dd);dd.flows.push(next);selectedFlow=next.id;selectedNode=next.entry;}),{id:'cb-flow-add',disabled:d.flows.length>=max.flows}));
    const paired=element('div');if(window.ChatbotManagedCommandFlow)window.ChatbotManagedCommandFlow.mount(paired,{read:readDraft,ready:()=>!saveButton.disabled,apply:(next,message)=>{writeDraft(dd=>{dd.commands=next.commands;dd.flows=next.flows;});notify(message);}});
    root.append(faqWorkspace(d),paired,quickStart(d),tools,element('p','cb-flow-hint',`${d.flows.length} / ${max.flows} folyamat · Az új folyamatok mindig kikapcsolt állapotban készülnek.`));
    if(!d.flows.length){root.append(element('p','cb-flow-empty','Még nincs automatizáció. A fenti sablonokkal kezdheted el, majd a csomópontok kapcsolatait szerkesztheted.'));return;}
    const selection=element('div','cb-flow-selection');
    selection.append(selectField('cb-flow-picker','Folyamat kiválasztása',d.flows.map((flow,i)=>[String(i),`${i+1}. ${typeof flow?.trigger?.kind==='string'&&own(triggers,flow.trigger.kind)?triggers[flow.trigger.kind]:'Érvénytelen folyamat'} · ${displayId(flow?.id)}`]),String(index),v=>{selectedFlow=d.flows[Number(v)]?.id??null;selectedNode=null;render();}),button('Duplikálás',()=>writeDraft((dd,ff)=>{if(!flowShape(ff)||dd.flows.length>=max.flows)return false;const next=JSON.parse(JSON.stringify(ff));next.id=newId('flow');next.enabled=false;dd.flows.push(next);selectedFlow=next.id;selectedNode=next.entry;}),{disabled:!flowShape(f)||d.flows.length>=max.flows,id:'cb-flow-duplicate'}),button('Folyamat törlése',()=>{if(!confirm('Törlöd a kiválasztott folyamatot a piszkozatból? Az aktív kiadás nem változik.'))return;writeDraft((dd,_ff,i)=>{dd.flows.splice(i,1);selectedFlow=null;selectedNode=null;});},{className:'danger',id:'cb-flow-delete'}));root.append(selection);
    if(!flowShape(f)){root.append(element('p','cb-flow-fail','Ez a folyamat a korlátozott vizuális sémával nem szerkeszthető. Javítsd a haladó JSON-nézetben.'));return;}
    const config=element('div','cb-flow-config');
    const toggle=element('label','cb-flow-toggle');const enable=element('input');enable.type='checkbox';enable.id='cb-flow-enabled';enable.checked=f.enabled===true;enable.addEventListener('change',()=>manipulateFlow(ff=>{ff.enabled=enable.checked;}));toggle.append(enable,element('span','','Folyamat engedélyezése a piszkozatban'));config.append(toggle);
    config.append(selectField('cb-flow-trigger','Indítóesemény',optionPairs(triggers).map(([v])=>[v,triggerLabel(v)]),f.trigger.kind,v=>writeDraft((dd,ff)=>{ff.trigger=chooseTrigger(v,dd);})));
    if(f.trigger.kind==='chat.command'||f.trigger.kind==='timer'){
      const refs=f.trigger.kind==='chat.command'?d.commands:d.timers,options=refs.filter(r=>idOk(r?.id)&&(f.trigger.kind!=="chat.command"||!String(r.trigger).includes(" "))).map(r=>[r.id,(f.trigger.kind==='chat.command'?safeString(d.prefix??'!')+safeString(r.trigger??r.id):safeString(r.name??r.id))+(r.enabled===false?' · kikapcsolva':'')]);
      config.append(selectField('cb-flow-reference',f.trigger.kind==='chat.command'?'Chatparancs':'Időzítő',options,f.trigger.reference,v=>manipulateFlow(ff=>{ff.trigger.reference=v;}),{disabled:!options.length}));
      if(!options.length)config.append(element('p','cb-flow-warn','Nincs megfelelő hivatkozás a piszkozatban. Előbb hozz létre parancsot vagy válassz szimulációs indítóeseményt.'));
    } else if(requiredReferences.has(f.trigger.kind)||optionalReferences.has(f.trigger.kind))config.append(inputField('cb-flow-reference',(f.trigger.kind==='chat.keyword'?'Kulcsszó vagy kifejezés (max. 5 szó, 60 mp szünet)':f.trigger.kind==='chat.keyword.any'?'2–8 kifejezés, | jellel elválasztva':'Hivatkozás')+(optionalReferences.has(f.trigger.kind)?' (opcionális)':''),f.trigger.reference,v=>manipulateFlow(ff=>{if(v||requiredReferences.has(ff.trigger.kind))ff.trigger.reference=v;else delete ff.trigger.reference;},false),{maxLength:f.trigger.kind==='chat.keyword.any'?720:128}));
    root.append(config);
    eligibility=element('div','cb-flow-notice');checkList=element('div','cb-flow-notice');root.append(eligibility,checkList);
    const workspace=element('div','cb-flow-workspace');const stage=element('div','cb-flow-stage');stage.append(element('h3','','Folyamatábra'),element('p','cb-flow-hint','A csomópontok gombjai billentyűzettel is kiválaszthatók. Kimenetek: igaz/hamis, siker/hiba vagy tovább.'));addGraph(f,stage);workspace.append(stage);
    const inspector=element('div','cb-flow-inspector');const inspectorTitle=element('h3','','Csomópont beállításai');inspectorTitle.id='cb-flow-inspector-title';inspectorTitle.tabIndex=-1;inspector.append(inspectorTitle);
    if(node){inspector.append(element('p','cb-flow-inspector-kicker',`${f.nodes.indexOf(node)+1}. ${nodeTitle(node)}`));addNodeFields(inspector,node,f);addConnections(inspector,f,node);}else inspector.append(button('+ Első csomópont létrehozása',()=>manipulateFlow(ff=>{const nn=newNode('action');ff.nodes.push(nn);ff.entry=nn.id;selectedNode=nn.id;}),{disabled:f.nodes.length!==0}));
    workspace.append(inspector);root.append(workspace);
    const lower=element('div','cb-flow-toolbar');lower.append(button('Folyamatok szimulálása',()=>{simulateButton.click();},{id:'cb-flow-simulate',disabled:simulateButton.disabled}),button('Piszkozat mentése',()=>saveButton.click(),{id:'cb-flow-save',disabled:saveButton.disabled}));root.append(lower,element('p','cb-flow-hint','A mentés csak a piszkozatot módosítja. Az aktiválás külön, a vezérlőközpont biztonsági részében történik.'));
    traceArea=element('div','cb-flow-notice');traceArea.setAttribute('aria-live','polite');traceArea.id='cb-flow-trace';root.append(traceArea);updateOverview(d,f);renderTrace();
  }
  const refresh=()=>{if(!ownWrite){faqTested=false;render();}};
  draftBox.addEventListener('chatbot-draft-changed',refresh);draftBox.addEventListener('change',refresh);draftBox.addEventListener('input',()=>{quickInvalidate?.();faqInvalidate?.();});
  new MutationObserver(refresh).observe(saveButton,{attributes:true,attributeFilter:['disabled']});
  simulateButton.addEventListener('click',()=>{simulationSnapshot=null;simulationResult=null;renderTrace();},{capture:true});
  simulatorResult?.addEventListener('chatbot-simulation-invalidated',()=>{simulationSnapshot=null;simulationResult=null;renderTrace();});
  simulatorResult?.addEventListener('chatbot-simulation-complete',event=>{
    const detail=event.detail;if(detail?.snapshot!==draftBox.value||detail.result?.simulationOnly!==true)return;
    simulationSnapshot=detail.snapshot;simulationResult=detail.result;renderTrace();
  });
  render();
})();
