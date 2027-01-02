/* One bounded positional argument contract shared by the Worker compiler,
 * evaluator and both draft-only authoring surfaces. No provider or storage. */
const CONTROL=/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const number=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const token=(v,max)=>typeof v==='string'&&v.length<=max*2&&!CONTROL.test(v)&&!/\s/u.test(v)&&!v.startsWith('/')&&[...v.normalize('NFC')].length>=1&&[...v.normalize('NFC')].length<=max?v.normalize('NFC'):null;
const int=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,6})$/u.test(v)&&v!=='-0'?Number(v):null;
const labels={word:'Szó',integer:'Egész szám',choice:'Választás'};
const fieldDefault=(f,v)=>{
 const clean=typeof v==='string'?token(v,80):null;if(!clean||clean.includes('{{')||clean.includes('}}'))return null;
 if(f.kind==='word')return token(clean,f.maxLength);
 if(f.kind==='integer'){const n=int(clean);return n!==null&&n>=f.min&&n<=f.max?String(n):null;}
 return f.values.includes(clean)?clean:null;
};
export function normalizeCommandArgumentPolicy(raw){
 if(!exact(raw,['fields'])||!Array.isArray(raw.fields)||raw.fields.length>10)return null;
 const fields=[];let optional=false;
 for(const f of raw.fields){
  if(!record(f)||typeof f.required!=='boolean'||optional&&f.required)return null;
  if(!f.required)optional=true;
  const hasDefault=Object.hasOwn(f,'defaultValue');
  if(hasDefault&&f.required)return null;
  const fieldKeys=keys=>exact(f,hasDefault?[...keys,'defaultValue']:keys);
  let normalized=null;
  if(f.kind==='word'&&fieldKeys(['kind','required','maxLength'])&&number(f.maxLength,1,80))normalized={kind:f.kind,required:f.required,maxLength:f.maxLength};
  if(f.kind==='integer'&&fieldKeys(['kind','required','min','max'])&&number(f.min,-1000000,1000000)&&number(f.max,f.min,1000000))normalized={kind:f.kind,required:f.required,min:f.min,max:f.max};
  if(f.kind==='choice'&&fieldKeys(['kind','required','values'])&&Array.isArray(f.values)&&f.values.length>=2&&f.values.length<=10){
   const values=f.values.map(v=>typeof v==='string'&&!v.includes(',')?token(v,40):null);
   if(values.every(Boolean)&&new Set(values).size===values.length)normalized={kind:f.kind,required:f.required,values};
  }
  if(!normalized)return null;
  if(hasDefault){const value=fieldDefault(normalized,f.defaultValue);if(value===null)return null;normalized.defaultValue=value;}
  fields.push(normalized);
 }
 return {fields};
}
/** A template references required fields or explicit bounded literal defaults
 * on optional positional fields. Defaults never create a viewer mention,
 * alter typed arithmetic operands or rewrite the raw argument count/text. */
export function argumentPolicyTemplateCompatible(policy,names){
 if(!policy)return false;
 return [...names].every(n=>{
  if(n==='random.choice'||['text.repeat','text.url_encode','text.url_decode','time.until','time.since'].includes(n))return false;
  if(n==='math.round'){const [value,precision]=policy.fields;return policy.fields.length===2&&value?.kind==='word'&&value.required&&value.maxLength<=18&&precision?.kind==='integer'&&precision.required&&precision.min>=0&&precision.max<=6;}
  if(n==='random.number'||['math.add','math.sub','math.mul','math.div'].includes(n))return policy.fields.length===2&&policy.fields.every(f=>f.kind==='integer'&&f.required);
  if(n==='args.mention')return policy.fields[0]?.required===true;
  const i=/^args\[([0-9])\]$/u.exec(n);
  if(!i)return true;
  const f=policy.fields[Number(i[1])];return !!f&&(f.required===true||typeof f.defaultValue==='string');
 });
}
/** The bounded first subcommand argument slice is deliberately smaller than
 * ordinary command policies: exactly two route tokens, one to three required
 * typed positional values, and no other dynamic template variables. */
export function isChatbotSubcommandArgumentPolicy(trigger,template,raw){
 if(typeof trigger!=="string"||trigger.split(" ").length!==2)return false;
 const policy=normalizeCommandArgumentPolicy(raw),names=namesForTemplate(template);
 if(!policy||policy.fields.length<1||policy.fields.length>3||policy.fields.some(f=>!f.required||Object.hasOwn(f,"defaultValue"))||!names)return false;
 if(names.some(name=>{const m=/^args\[([0-2])\]$/u.exec(name);return !m||Number(m[1])>=policy.fields.length;}))return false;
 return argumentPolicyTemplateCompatible(policy,names);
}
/** True when a route token would also be a valid first positional value.
 * Command routing is case-insensitive, so choice values are compared the same
 * way when reserving an exact child route. */
export function subcommandArgumentAcceptsRouteToken(raw,routeToken){
 const policy=normalizeCommandArgumentPolicy(raw),field=policy?.fields[0];
 if(!field||typeof routeToken!=='string'||!routeToken)return false;
 if(field.kind==='choice')return field.values.some(value=>value.toLowerCase()===routeToken.toLowerCase());
 return checkCommandArgumentPolicy({fields:[field]},routeToken).ok;
}
/** Detect overlapping typed parents and exact three-token child routes in either
 * authoring direction. Route matching is case-insensitive, like command dispatch. */
export function subcommandArgumentRouteConflict(trigger,policy,commands,commandId){
 if(typeof trigger!=='string'||!Array.isArray(commands))return false;
 const route=trigger.trim().toLowerCase().split(/\s+/u);
 if(route.length===2&&policy!==undefined&&commands.some(command=>{
  if(!command||command.id===commandId||typeof command.trigger!=='string')return false;
  const child=command.trigger.trim().toLowerCase().split(/\s+/u);
  return child.length===3&&child[0]===route[0]&&child[1]===route[1]&&subcommandArgumentAcceptsRouteToken(policy,child[2]);
 }))return true;
 if(route.length===3)return commands.some(command=>{
  if(!command||command.id===commandId||typeof command.trigger!=='string'||command.argumentPolicy===undefined)return false;
  const parent=command.trigger.trim().toLowerCase().split(/\s+/u);
  return parent.length===2&&parent[0]===route[0]&&parent[1]===route[1]&&subcommandArgumentAcceptsRouteToken(command.argumentPolicy,route[2]);
 });
 return false;
}
export function commandPositionalDefault(policy,index){
 if(!Number.isInteger(index)||index<0||index>=10)return null;
 const p=normalizeCommandArgumentPolicy(policy),f=p?.fields[index];
 return f&&!f.required&&Object.hasOwn(f,'defaultValue')?f.defaultValue:null;
}
export function checkCommandArgumentPolicy(raw,argsText){
 const policy=normalizeCommandArgumentPolicy(raw);
 if(!policy||typeof argsText!=='string'||argsText.length>1000||CONTROL.test(argsText)||[...argsText].length>500)return {ok:false,reason:'invalid-policy'};
 const clean=argsText.normalize('NFC').trim(),args=clean?clean.split(/\s+/u):[];
 const fields=policy.fields,total=fields.filter(f=>f.required).length;
 if(args.length<total)return {ok:false,reason:'missing',index:args.length};
 if(args.length>fields.length)return {ok:false,reason:'extra',index:fields.length};
 for(let i=0;i<args.length;i++){
  const f=fields[i],v=args[i],n=int(v);
  if(f.kind==='word'?!token(v,f.maxLength):f.kind==='integer'?n===null||n<f.min||n>f.max:!f.values.includes(v))return {ok:false,reason:'type',index:i};
 }
 return {ok:true};
}
export function commandArgumentSample(raw){
 const policy=normalizeCommandArgumentPolicy(raw);
 if(!policy)return null;
 const sample=policy.fields.filter(f=>f.required).map(f=>f.kind==='word'?'a'.repeat(Math.min(f.maxLength,5)):f.kind==='integer'?String(f.min):f.values[0]).join(' ');
 // May exceed the provider message bound with very long fields; do not
 // present such a sample as an eligible provider command.
 return checkCommandArgumentPolicy(policy,sample).ok?sample:null;
}
export function commandArgumentSummary(raw){
 const p=normalizeCommandArgumentPolicy(raw);
 if(!p)return 'Nem ellenőrizhető paraméterfeltétel.';
 if(!p.fields.length)return 'Nem fogad paramétert.';
 return p.fields.map((f,i)=>'#'+(i+1)+' '+labels[f.kind]+' ('+(f.required?'kötelező':Object.hasOwn(f,'defaultValue')?'opcionális, alapérték: '+f.defaultValue:'opcionális')+')').join(' · ');
}
const knownTemplateNames=new Set(['clock.utc_date','clock.utc_time','clock.utc_iso','clock.unix_seconds','clock.budapest_date','clock.budapest_time','clock.utc_date_hu','clock.utc_time_hu','clock.utc_date_en','clock.utc_time_en','clock.budapest_date_hu','clock.budapest_time_hu','clock.budapest_date_en','clock.budapest_time_en','time.until','time.since','user.display_name','user.follow_age','user.roles','user.login','user.id','channel.id','command.invoked','commands.public','channel.name','channel.followers','channel.subscribers','args.text','args.count','args.mention','stream.game','stream.title','stream.category_id','stream.uptime','stream.uptime_human','stream.uptime_human_en','site.url','points.balance','command.count','schedule.next','random.choice','random.dice','random.number','math.add','math.sub','math.mul','math.div','text.repeat','math.round','text.url_encode','text.url_decode']);
const namesForTemplate=text=>{
 if(typeof text!=='string'||text.length>4000||CONTROL.test(text)||!text.trim())return null;
 text=text.normalize('NFC');if([...text].length>2000)return null;
 const names=[];let p=0,staticSize=0;
 while(p<text.length){const a=text.indexOf('{{',p),stray=text.indexOf('}}',p);if(stray>=0&&(a<0||stray<a))return null;if(a<0){staticSize+=[...text.slice(p)].length;break;}staticSize+=[...text.slice(p,a)].length;const b=text.indexOf('}}',a+2);if(b<0)return null;const name=text.slice(a+2,b).trim();if(!knownTemplateNames.has(name)&&!/^args\[[0-9]\]$/u.test(name))return null;names.push(name);if(names.length>24)return null;p=b+2;}
 return staticSize<=500?names:null;
};
const hint=(prefix,trigger,p)=>prefix+trigger+(p.fields.length?' '+p.fields.map((f,i)=>(f.required?'<':'[')+(i+1)+':'+labels[f.kind]+(f.required?'>':']')).join(' '):'');
/** Lazily constructed card editor. No server save/activation or synthetic
 * identity. Every preview/apply is tied to the exact host-local draft bytes. */
export function mountCommandArgumentEditor(doc,{context,apply,notify}){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const root=el('details');root.className='command-argument-editor';root.append(el('summary','Típusos paraméterek'));
 const box=el('div'),status=el('p');status.className='note';status.setAttribute('role','status');
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b;};
 const label=(title,node)=>{const l=el('label',title);l.append(node);return l;};
 const select=(options,value)=>{const s=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;s.append(o);}s.value=value;return s;};
 const input=(value,type='text')=>{const n=el('input');n.type=type;n.value=String(value);if(type==='number')n.step='1';return n;};
 const list=el('div');list.className='command-argument-fields';const enabled=select([['legacy','Régi: szabad paraméterek'],['typed','Típusos: csak a megadott paraméterek']],'legacy');
 const example=input('');example.maxLength=500;example.setAttribute('aria-label','Minta paraméterek');
 const subcommand=()=>typeof initial?.command?.trigger==='string'&&initial.command.trigger.split(' ').length===2;
 const maxFields=()=>subcommand()?3:10;
 const add=button('Paraméter hozzáadása',()=>{if(fields.length>=maxFields())return;fields.push({kind:'word',required:subcommand()||!fields.some(f=>!f.required),maxLength:'40'});draw();});
 const use=button('Minta kitöltése',()=>{try{const p=read();if(!p)throw Error('Szabad paraméterekhez adj saját mintát.');const sample=commandArgumentSample(p);if(sample===null)throw Error('A minta túl hosszú.');example.value=sample;invalidate();}catch(e){status.textContent=e.message;}});
 let initial=null,fields=[],pending=null;
 const signature=()=>JSON.stringify([enabled.value,fields,example.value]);
 function invalidate(){pending=null;commit.disabled=true;status.textContent='Kérj új előnézetet a helyi változtatás alkalmazásához.';}
 function read(){
  if(enabled.value==='legacy')return undefined;
  if(enabled.value!=='typed')throw Error('Érvénytelen paramétermód.');
  const fieldsRaw=fields.map(f=>f.kind==='word'?{kind:f.kind,required:f.required,maxLength:int(f.maxLength)}:f.kind==='integer'?{kind:f.kind,required:f.required,min:int(f.min),max:int(f.max)}:f.kind==='choice'?{kind:f.kind,required:f.required,values:f.values.split(',').map(v=>v.trim().normalize('NFC'))}:null);
  fieldsRaw.forEach((f,i)=>{if(f&&!f.required&&fields[i].defaultValue!==undefined&&fields[i].defaultValue!=='')f.defaultValue=fields[i].defaultValue;});
  const p=normalizeCommandArgumentPolicy({fields:fieldsRaw});
  if(!p)throw Error('Érvénytelen paraméterfeltétel. A kötelező mezők legyenek elöl; a számok és egyedi, szóköz nélküli választások a megadott korlátok közé essenek.');
  if(subcommand()&&!isChatbotSubcommandArgumentPolicy(initial.command.trigger,initial.command.template,p))throw Error('Az alparancs csak két útvonalszavas, 1–3 kötelező típusos paramétert és kizárólag a {{args[0]}}–{{args[2]}} mezőket használhatja.');
  if((initial?.command?.pointsCost??0)!==0&&p.fields.some(f=>Object.hasOwn(f,'defaultValue')))throw Error('Pontba kerülő parancsban nem használható elhagyható paraméter alapértékkel.');
  const names=namesForTemplate(initial?.command?.template);if(!names)throw Error('A meglévő válaszsablon nem ellenőrizhető. Előbb javítsd a válaszszöveget.');
  if(!argumentPolicyTemplateCompatible(p,names))throw Error('A válasz csak létező kötelező vagy érvényes alapértékkel rendelkező {{args[n]}} mezőre hivatkozhat; a véletlen választás külön parancstípus.');
  return p;
 }
 const preview=button('Paraméterfeltétel előnézete',()=>{
  try{
   if(!initial||context()?.snapshot!==initial.snapshot)throw Error('A piszkozat változott. Nyisd meg újra a paraméterszerkesztőt.');
   const p=read();const c=initial.command;
   if(p){
    const commandText=initial.prefix+c.trigger+(example.value.trim()?' '+example.value.trim():'');
    if([...commandText.normalize('NFC')].length>500)throw Error('A teljes mintaparancs túl hosszú (500 karakter).');
    const r=checkCommandArgumentPolicy(p,example.value), supplied=example.value.trim()?example.value.trim().split(/\s+/u).length:0;
    const defaults=r.ok?p.fields.slice(supplied).flatMap((f,i)=>Object.hasOwn(f,'defaultValue')?['#'+(supplied+i+1)+': '+f.defaultValue]:[]):[];
    status.textContent=hint(initial.prefix,c.trigger,p)+' · '+(r.ok?'Minta: megfelel a paraméterfeltételnek.':r.reason==='missing'?'Minta: kötelező paraméter hiányzik.':r.reason==='extra'?'Minta: túl sok paraméter.':r.reason==='type'?'Minta: a(z) '+(r.index+1)+'. paraméter típusa vagy tartománya hibás.':'A minta nem ellenőrizhető.')+(defaults.length?' · Kihagyott paraméterek alapértékei: '+defaults.join(', '):'')+' A teljes válaszhoz külön szimuláció szükséges.';
   }else status.textContent='Szabad paraméterek: nincs típus- vagy darabszám-korlátozás a meglévő parancsértelmezésen túl.';
   pending={policy:p,signature:signature()};commit.disabled=false;
  }catch(e){pending=null;commit.disabled=true;status.textContent=e.message;}
 });
 const commit=button('Alkalmazás a piszkozatban',()=>{
  if(!pending||signature()!==pending.signature||!initial||context()?.snapshot!==initial.snapshot){invalidate();status.textContent='A piszkozat vagy az előnézet változott. Nyisd meg újra a szerkesztőt.';return;}
  if(pending.policy!==undefined&&subcommandArgumentRouteConflict(initial.command.trigger,pending.policy,initial.commands,initial.command.id)){
   status.dataset.error='true';status.textContent='A paraméter első értéke ütközne egy létező pontos alparanccsal. Módosítsd a választási tartományt vagy az alparancs útvonalát.';return;
  }
  if(pending.policy!==undefined&&initial.command.publicListed===true&&isChatbotSubcommandArgumentPolicy(initial.command.trigger,initial.command.template,pending.policy)){
   status.dataset.error='true';status.textContent='A típusos alparancs nem jelölhető nyilvánosnak. Előbb vedd ki a nyilvános parancslistából, majd nyisd meg újra a paraméterszerkesztőt.';return;
  }
  if(apply(initial,pending.policy)!==true){invalidate();status.textContent='A művelet nem igazolható. Nyisd meg újra a szerkesztőt.';return;}
  notify('A paraméterfeltétel bekerült a helyi piszkozatba. Mentés és aktiválás külön szükséges.');pending=null;commit.disabled=true;
 });
 commit.disabled=true;
 function fromPolicy(p){return p.fields.map(f=>f.kind==='word'?{...f,maxLength:String(f.maxLength)}:f.kind==='integer'?{...f,min:String(f.min),max:String(f.max)}:{...f,values:f.values.join(', ')});}
 function draw(){
  list.replaceChildren();const active=enabled.value==='typed';add.disabled=!active||fields.length>=maxFields();use.disabled=!active;example.disabled=!active;
  if(active)fields.forEach((f,i)=>{
   const item=el('fieldset');item.append(el('legend',(i+1)+'. paraméter · {{args['+i+']}}'));
   const k=select([['word','Szó (szóköz nélkül)'],['integer','Egész szám'],['choice','Választás (pontos egyezés)']],f.kind);
   k.addEventListener('change',()=>{fields[i]=k.value==='integer'?{kind:'integer',required:f.required,min:'0',max:'100'}:k.value==='choice'?{kind:'choice',required:f.required,values:'piros, kék'}:{kind:'word',required:f.required,maxLength:'40'};draw();});
   const req=subcommand()?select([['true','Kötelező']],'true'):select([['true','Kötelező'],['false','Opcionális']],String(f.required));req.addEventListener('change',()=>{f.required=req.value==='true';if(f.required)delete f.defaultValue;draw();});
   item.append(label('Típus',k),label('Megadás',req));
   function numberField(title,key){const n=input(f[key],'number');n.addEventListener('input',()=>{f[key]=n.value;invalidate();});item.append(label(title,n));}
   if(f.kind==='word')numberField('Maximális hossz (1–80)', 'maxLength');
   if(f.kind==='integer'){numberField('Minimum (−1 000 000)', 'min');numberField('Maximum (1 000 000)', 'max');}
   if(f.kind==='choice'){const n=input(f.values);n.maxLength=820;n.addEventListener('input',()=>{f.values=n.value;invalidate();});item.append(label('2–10 különböző szó, vesszővel elválasztva',n));}
   if(!f.required){const d=input(f.defaultValue??'');d.maxLength=160;d.setAttribute('aria-label',(i+1)+'. paraméter alapértéke');d.addEventListener('input',()=>{f.defaultValue=d.value;invalidate();});item.append(label('Alapérték (üresen nincs)',d));}
   item.append(button('Paraméter törlése',()=>{fields.splice(i,1);draw();}));list.append(item);
  });
  invalidate();
 }
 enabled.addEventListener('change',draw);example.addEventListener('input',invalidate);
 root.addEventListener('toggle',()=>{
  if(!root.open){box.replaceChildren();pending=null;initial=null;return;}
  initial=context();
  const c=initial?.command;if(!c||c.actionRef!=null||!['chat','reply'].includes(c.replyMode??'chat')||typeof c.template!=='string'){box.textContent='Ez a parancs nem szerkeszthető itt.';return;}
  if(c.argumentPolicy!==undefined){const p=normalizeCommandArgumentPolicy(c.argumentPolicy);if(!p||subcommand()&&!isChatbotSubcommandArgumentPolicy(c.trigger,c.template,p)){box.textContent='Ismeretlen vagy nem támogatott paraméterfeltétel; nem írható felül egyszerűsített szerkesztővel.';return;}enabled.value='typed';fields=fromPolicy(p);example.value=commandArgumentSample(p)??'';}
  else{enabled.value='legacy';fields=[];example.value='';}
  if(subcommand()&&c.trigger.split(' ').length!==2){box.textContent='A típusos alparancs legfeljebb két útvonalszavas lehet.';return;}
  box.replaceChildren(el('p',subcommand()?'A két útvonalszavas alparancshoz 1–3 kötelező, típusos paraméter adható meg. Csak a megfelelő {{args[0]}}–{{args[2]}} mezők használhatók; az extra vagy hibás paramétert a bot elutasítja. Az alparancs időzítőből és folyamatból nem hivatkozható.':'Legfeljebb 10 különálló szó. A kötelező mezők elöl állnak; az opcionális mezők kihagyhatók. A válasz csak érvényes, rögzített alapérték esetén hivatkozhat kihagyott mezőre; a néző valódi adatait nem helyettesíti. A többlet paramétereket a bot elutasítja.'),label('Paraméterek módja',enabled),list,add,label('Mesterséges minta (kezdőparancs nélkül)',example),use,preview,commit,status);
  draw();
 });
 root.append(box);return root;
}

/** Strict ISO civil date plus explicit UTC offset. No locale parsing, DST
 * guesses, rollovers, leap seconds, ambiguous -00:00 or ambient clock. */
export function normalizeChatbotTimeTarget(raw){
 if(typeof raw!=="string"||raw.length>35)return null;
 const m=/^(19[7-9][0-9]|20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9]))?(Z|[+-](?:0[0-9]|1[0-4]):[0-5][0-9])$/u.exec(raw);
 if(!m)return null;
 const y=Number(m[1]),month=Number(m[2]),day=Number(m[3]),hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]??0),zone=m[7];
 const local=Date.UTC(y,month-1,day,hour,minute,second),check=new Date(local);
 if(check.getUTCFullYear()!==y||check.getUTCMonth()!==month-1||check.getUTCDate()!==day||check.getUTCHours()!==hour||check.getUTCMinutes()!==minute||check.getUTCSeconds()!==second)return null;
 let offset=0;
 if(zone!=="Z"){const h=Number(zone.slice(1,3)),min=Number(zone.slice(4,6));if(h===14&&min!==0||zone==="-00:00")return null;offset=(zone[0]==="-"?-1:1)*(h*60+min);}
 const epoch=local-offset*60000;
 if(!Number.isSafeInteger(epoch)||epoch<0||epoch>=Date.UTC(2101,0,1))return null;
 return new Date(epoch).toISOString().slice(0,19)+"Z";
}
export const CHATBOT_TEMPORAL_VARIABLES=Object.freeze(["time.until","time.since"]);
export function renderChatbotTemporal(name,eventMs,target){
 if(!CHATBOT_TEMPORAL_VARIABLES.includes(name)||!Number.isSafeInteger(eventMs)||eventMs<0||eventMs>=Date.UTC(2101,0,1))return null;
 const iso=normalizeChatbotTimeTarget(target);if(!iso)return null;
 const delta=Date.parse(iso)-eventMs;
 if(name==="time.until"&&delta<0)return "lejárt";
 if(name==="time.since"&&delta>0)return "még nem kezdődött";
 let seconds=name==="time.until"?Math.ceil(delta/1000):Math.floor(-delta/1000);
 const d=Math.floor(seconds/86400);seconds%=86400;const h=Math.floor(seconds/3600);seconds%=3600;const m=Math.floor(seconds/60);seconds%=60;
 return [d?d+" nap":"",h?h+" óra":"",m?m+" perc":"",seconds||!d&&!h&&!m?seconds+" mp":""].filter(Boolean).join(" ");
}
/** The optional fixed target belongs to a disabled/unpublished draft until
 * the ordinary Save/Activate workflow. UTC uses a native date-time picker. */
export function mountCommandTimeTargetEditor(doc,{context,apply,notify}){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const root=el("details");root.className="bot-panel command-time-target";
 const title=el("summary","Rögzített vissza- vagy előreszámlálási időpont");const note=el("p","A célidő UTC-ben értendő. Rögzített cél esetén a nézőnek nem kell dátumot megadnia; nélküle egy pontos ISO időpontot kell írnia a parancs után.");
 const input=el("input");input.type="datetime-local";input.step="1";input.min="1970-01-01T00:00:00";input.max="2100-12-31T23:59:59";input.setAttribute("aria-label","Rögzített célidő UTC");
 const set=el("button","Célidő alkalmazása a piszkozatban");set.type="button";const clear=el("button","Rögzített célidő eltávolítása");clear.type="button";const state=el("p");state.setAttribute("role","status");
 root.append(title,note,input,set,clear,state);let original=null;
 function reset(){original=null;set.disabled=true;clear.disabled=true;}
 function initialize(){
  original=context();input.value=original?.target?.replace(/Z$/u,"")??"";
  set.disabled=!original;clear.disabled=!original?.target;
  state.textContent=!original?"A piszkozat nem érhető el. Nyisd meg újra.":original.target?"Rögzített UTC cél: "+original.target:"A néző egy pontos időpontot adhat meg.";
 }
 reset();
 // The native details toggle event is asynchronous and may run AFTER the
 // viewer filled the datetime input. Capture the exact draft synchronously
 // before a trusted summary click opens the panel, and never overwrite
 // typed input on a delayed toggle. Programmatic opening remains disabled
 // until its toggle initializes the controls.
 title.addEventListener("click",()=>{if(!root.open)initialize();else reset();});
 root.addEventListener("toggle",()=>{if(!root.open)reset();else if(!original)initialize();});
 function change(target){
  if(!original||!root.open){state.textContent="A célidő szerkesztője még nem kész. Nyisd meg újra.";return;}
  try{const current=context();if(!current||current.snapshot!==original.snapshot)throw Error("A parancs megváltozott. Nyisd meg újra.");apply(original,target);notify("A célidő módosult a helyi piszkozatban. Még nincs mentve.");}catch(e){state.textContent=e.message||"A célidő nem módosítható.";}
 }
 set.onclick=()=>{const normalized=normalizeChatbotTimeTarget(input.value+"Z");if(!normalized){state.textContent="Érvényes UTC dátum és idő szükséges.";return;}change(normalized);};clear.onclick=()=>change(null);
 return root;
}

/** Explicit command-local disclosure; entirely local draft authoring. */
export function mountCommandFollowAgeEditor(doc,{context,apply,notify}){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const root=el("details");root.className="bot-panel command-follow-age";
 const title=el("summary","Saját követési idő (Twitch)");
 const note=el("p","Csak a parancsot saját maga beíró néző követési időtartama válaszolható meg a nyilvános chatben. Másik néző nem adható meg. A csatorna saját, ellenőrzött követőolvasási joga szükséges. Ha nincs igazolt adat, nem válaszol. A piszkozat mentése nem aktiválja.");
 const label=el("label");label.className="bot-check";
 const check=el("input");check.type="checkbox";label.append(check,el("span","Engedélyezem a kérdező saját követési időtartamának chatbeli megjelenítését."));
 const set=el("button","Saját követési idő parancs alkalmazása");set.type="button";
 const clear=el("button","Követési idő engedély eltávolítása");clear.type="button";
 const state=el("p");state.setAttribute("role","status");root.append(title,note,label,set,clear,state);
 let original=null;
 const refresh=()=>{set.disabled=!original||!check.checked;clear.disabled=!original||!original.disclosed;};
 function reset(){original=null;check.checked=false;refresh();}
 function initialize(){original=context();check.checked=original?.disclosed===true;refresh();state.textContent=original?"A változtatás csak a helyi, kikapcsolt piszkozatot érinti.":"A piszkozat nem érhető el.";}
 title.addEventListener("click",()=>{if(!root.open)initialize();else reset();});
 root.addEventListener("toggle",()=>{if(!root.open)reset();else if(!original)initialize();});check.addEventListener("change",refresh);reset();
 function change(enable){
  try{const current=context();if(!root.open||!original||!current||current.snapshot!==original.snapshot)throw Error("A parancs megváltozott. Nyisd meg újra.");
   if(enable&&!check.checked||!enable&&!original.disclosed)throw Error("A kifejezett engedély szükséges.");
   apply(original,enable);notify("A saját követési idő beállítása a kikapcsolt piszkozatban módosult. Még nincs mentve.");
  }catch(e){state.textContent=e.message||"A beállítás nem módosítható.";}
 }
 set.onclick=()=>change(true);clear.onclick=()=>change(false);return root;
}

/** One shared literal reply pool contract for no-code authoring and server
 * compilation. No executable expressions, URL fetches, or viewer input. */
export function normalizeChatbotReplyPool(value){
 if(!Array.isArray(value)||value.length<2||value.length>20)return null;
 const seen=new Set(),out=[];
 for(const text of value){
  if(typeof text!=='string'||text.length>240||[...text].length<1||[...text].length>120||text!==text.trim().normalize('NFC')||CONTROL.test(text)||text.startsWith('/')||text.includes('{{')||text.includes('}}'))return null;
  const key=text.toLowerCase();if(seen.has(key))return null;seen.add(key);out.push(text);
 }
 return out;
}
export function mountCommandReplyPoolEditor(doc,{context,apply,notify}){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const root=el('details');root.className='bot-panel command-reply-pool';
 const title=el('summary','Rögzített véletlen válaszok / idézetek');
 const note=el('p','Írj 2–20 különböző, saját válaszszöveget, soronként legfeljebb 120 karakterrel. A bot egyet választ, csak pontos, paraméter nélküli parancsra. Nincs külső lekérés vagy dinamikus kód. A szimulátor az első sort mutatja; éles választás véletlen. A V4 hordozható csomag megőrzi ezeket a saját szövegeket; régebbi verzióban a parancs kimarad.');
 const label=el('label','Rögzített válaszok (soronként egy)');const input=el('textarea');input.rows=5;input.maxLength=4820;label.append(input);
 const preview=el('div');preview.className='bot-cards';const state=el('p');state.setAttribute('role','status');
 const checkLabel=el('label');checkLabel.className='bot-check';const check=el('input');check.type='checkbox';checkLabel.append(check,el('span','Ezek a pontos szövegek kerülhetnek a chatbe az önálló parancs aktiválása után.'));
 const set=el('button','Válaszok alkalmazása a piszkozatban');set.type='button';const clear=el('button','Véletlen válaszlista eltávolítása');clear.type='button';
 root.append(title,note,label,preview,checkLabel,set,clear,state);let original=null,pool=null;
 function sync(){
  pool=normalizeChatbotReplyPool(input.value.split(/\r?\n/u));preview.replaceChildren();
  if(pool){preview.append(el('strong','Előnézet: '+pool.length+' válasz'));for(const text of pool)preview.append(el('p',text));}
  set.disabled=!original||!pool||!check.checked;clear.disabled=!original||!original.pool;
 }
 function reset(){original=null;check.checked=false;input.value='';sync();}
 function initialize(){
  original=context();input.value=original?.pool?.join('\n')??'';check.checked=false;sync();
  state.textContent=original?'Módosításkor a parancs kikapcsolt helyi piszkozatba kerül. Nem mentjük vagy aktiváljuk automatikusan.':'A parancs nem szerkeszthető ebben az állapotban.';
 }
 title.addEventListener('click',()=>{if(!root.open)initialize();else reset();});
 root.addEventListener('toggle',()=>{if(!root.open)reset();else if(!original)initialize();});
 input.addEventListener('input',()=>{check.checked=false;sync();});check.addEventListener('change',sync);reset();
 function change(next){
  try{const current=context();if(!root.open||!original||!current||current.snapshot!==original.snapshot)throw Error('A parancs megváltozott. Nyisd meg újra.');
   if(next&&(!pool||!check.checked))throw Error('Ellenőrizd a sorokat és erősítsd meg.');if(!next&&!original.pool)throw Error('Nincs eltávolítható válaszlista.');
   apply(original,next);notify('A rögzített válaszlista a kikapcsolt helyi piszkozatban módosult. Még nincs mentve.');
  }catch(e){state.textContent=e.message||'A beállítás nem módosítható.';}
 }
 set.onclick=()=>change(pool);clear.onclick=()=>{if(original?.pool&&root.open)change(null);};return root;
}
