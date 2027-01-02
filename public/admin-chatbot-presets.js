/* Factory content is read-only. Adding an exact preview creates a detached,
 * disabled local draft copy; never a provider request or activation. */
const PREFIX=/^[!?.#$%&*+:-]$/u,TOKEN=/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u,ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const RESERVED=new Set(['kor','kilep','sor','nyeremeny','visszavon','pont','pontok','egyenleg','ranglista','top']);
// Each row is a fixed, reviewed literal command, never an arbitrary imported
// expression. Both translations use the same canonical invocation and aliases.
const factory=Object.freeze([
  ['basic','uptime',[],'Adás hossza','Élő adás ideje: {{stream.uptime_human}}.','Adás','Stream uptime','We have been live for {{stream.uptime_human_en}}.','Stream','live',''],
  ['basic','schedule',['menetrend'],'Következő adás','Következő tervezett adás: {{schedule.next}}','Adás','Next scheduled stream','Next scheduled stream: {{schedule.next}}','Stream','always',''],
  ['basic','social',['kozosseg'],'Csatorna weboldala','A csatorna weboldala: {{site.url}}.','Csatorna','Channel website','Channel website: {{site.url}}.','Channel','always',''],
  ['basic','lurk',['lurkol'],'Csendes néző','Jó pihenést, {{user.display_name}}! Köszönöm, hogy itt vagy.','Közösség','Quiet viewer','Enjoy your break, {{user.display_name}}! Thanks for being here.','Community','always',''],
  ['basic','back',['vissza'],'Visszatérés','Üdv újra, {{user.display_name}}!','Közösség','Returning viewer','Welcome back, {{user.display_name}}!','Community','always',''],
  ['stream','game',['jatek'],'Aktuális játék','Most ezt játsszuk: {{stream.game}}.','Adás','Current game','We are playing {{stream.game}}.','Stream','live',''],
  ['stream','title',['adascim'],'Adás címe','Az adás címe: {{stream.title}}','Adás','Stream title','Stream title: {{stream.title}}','Stream','live',''],
  ['stream','categoryid',['kategoriaid'],'Aktuális Twitch-kategória azonosítója','Twitch kategória: {{stream.category_id}}','Adás','Current Twitch category ID','Twitch category: {{stream.category_id}}','Stream','live',''],
  ['stream','channel',['csatorna'],'Csatorna neve','Üdv a(z) {{channel.name}} csatornán!','Csatorna','Channel name','Welcome to {{channel.name}}!','Channel','always',''],
  ['community','rules',['szabaly'],'Chat szabályai','Legyünk egymással tiszteletteljesek, ne spameljünk, és segítsük az új nézőket!','Közösség','Chat rules','Be respectful, avoid spam, and help new viewers!','Community','always',''],
  ['community','hello',['szia'],'Üdvözlés','Szia, {{user.display_name}}! Jó, hogy itt vagy.','Közösség','Greeting','Hi, {{user.display_name}}! Glad you are here.','Community','always',''],
  ['community','thanks',['koszi'],'Köszönet','Köszönöm, {{user.display_name}}, hogy támogatod a közösséget!','Közösség','Thanks','Thank you, {{user.display_name}}, for supporting the community!','Community','always',''],
  ['community','whoami',['kivagyok'],'Saját Twitch-név','A Twitch-neved: {{user.login}}.','Közösség','Your Twitch login','Your Twitch login: {{user.login}}.','Community','always',''],
  ['games','dice',['kocka'],'Dobókocka','Dobás: {{random.dice}}.','Játékok','Roll a die','You rolled {{random.dice}}.','Games','always',''],
  ['games','choose',['valassz'],'Véletlen választás','A választásom: {{random.choice}}','Játékok','Random choice','My pick: {{random.choice}}','Games','always','pizza | burger'],
  ['games','rng',['veletlen'],'Véletlen számtartomány','Véletlen szám: {{random.number}}','Játékok','Random number','Random number: {{random.number}}','Games','always','1 100'],
  ['tools','add',['osszead'],'Összeadás','Eredmény: {{math.add}}','Számítás','Addition','Result: {{math.add}}','Calculation','always','12 5'],
  ['tools','subtract',['kivon'],'Kivonás','Eredmény: {{math.sub}}','Számítás','Subtraction','Result: {{math.sub}}','Calculation','always','12 5'],
  ['tools','multiply',['szoroz'],'Szorzás','Eredmény: {{math.mul}}','Számítás','Multiplication','Result: {{math.mul}}','Calculation','always','7 8'],
  ['tools','divide',['oszt'],'Osztás','Eredmény: {{math.div}}','Számítás','Division','Result: {{math.div}}','Calculation','always','12 5'],
  ['tools','round',['kerekit'],'Kerekítés','Eredmény: {{math.round}}','Számítás','Rounding','Result: {{math.round}}','Calculation','always','3.14159 2'],
  ['tools','repeat',['ismetel'],'Szövegismétlés','{{text.repeat}}','Számítás','Repeat text','{{text.repeat}}','Calculation','always','3 GG!'],
  ['tools','time',['ido'],'Budapesti pontos idő','Budapesti idő: {{clock.budapest_time}}','Idő','Budapest time','Budapest time: {{clock.budapest_time}}','Time','always',''],
  ['tools','date',['datum'],'Budapesti dátum','Budapesti dátum: {{clock.budapest_date}}','Idő','Budapest date','Budapest date: {{clock.budapest_date}}','Time','always',''],
  ['tools','countdown',['visszaszamlalas'],'Visszaszámlálás UTC időpontig','Hátralévő idő: {{time.until}}','Idő','Countdown to UTC time','Time remaining: {{time.until}}','Time','always','2027-01-01T00:00:00Z']
].map(([pack,trigger,aliases,huLabel,huTemplate,huCategory,enLabel,enTemplate,enCategory,availability,example])=>Object.freeze({pack,trigger,aliases:Object.freeze(aliases),hu:Object.freeze({label:huLabel,template:huTemplate,category:huCategory}),en:Object.freeze({label:enLabel,template:enTemplate,category:enCategory}),availability,example})));
export const SESSION_TRIGGERS=Object.freeze(['uptime','schedule','social','game','rules']);
const PACKS=new Set(['basic','stream','community','games','tools','all']);
const searchKey=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function catalogueOptions(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['pack','locale','query','selectedTriggers'].includes(k)))return null;
 const {pack='basic',locale='hu',query='',selectedTriggers=null}=raw;
 if(selectedTriggers!==null&&(!Array.isArray(selectedTriggers)||selectedTriggers.length!==SESSION_TRIGGERS.length||new Set(selectedTriggers).size!==SESSION_TRIGGERS.length||selectedTriggers.some(t=>!SESSION_TRIGGERS.includes(t))||pack!=='all'||query!==''))return null;
 if(!PACKS.has(pack)||!['hu','en'].includes(locale)||typeof query!=='string'||[...query].length>80||/[\p{Cc}\p{Cs}\p{Cf}]/u.test(query))return null;
 return {pack,locale,query:searchKey(query.trim()),selectedTriggers};
}
function token(raw,prefix){if(typeof raw!=='string'||raw.length>64||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;const t=raw.trim(),v=t.startsWith(prefix)?t.slice(prefix.length):t;return TOKEN.test(v)?v.toLowerCase():null;}
export function previewTwitchStarter(draft,options={}){
  const selected=catalogueOptions(options);if(!selected)return {ok:false,message:'Érvénytelen katalógusbeállítás.'};
  if(!draft||typeof draft!=='object'||typeof draft.prefix!=='string'||!PREFIX.test(draft.prefix)||!Array.isArray(draft.commands)||draft.commands.length>200||!Array.isArray(draft.timers)||!Array.isArray(draft.flows))return {ok:false,message:'A célpiszkozat nem ellenőrizhető.'};
  const occupied=new Set(draft.prefix==='!'?RESERVED:[]),seen=new Set(),ids=new Set(),families=new Set(),compoundNames=new Set();
  for(const c of draft.commands){
    const aliases=c?.aliases===undefined?[]:c.aliases;
    if(!c||typeof c.id!=='string'||!ID.test(c.id)||ids.has(c.id)||!Array.isArray(aliases)||aliases.length>10)return {ok:false,message:'A parancslista nem ellenőrizhető.'};
    ids.add(c.id);
    const clean=typeof c.trigger==='string'&&c.trigger.length<=100&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(c.trigger)?c.trigger.trim():'';const compound=(clean.startsWith(draft.prefix)?clean.slice(1):clean).split(/ +/u);
    if(compound.length>=2&&compound.length<=3&&compound.every(v=>TOKEN.test(v))){const name=compound.join(' ').toLowerCase(),root=compound[0].toLowerCase();if(aliases.length||seen.has(root)||compoundNames.has(name))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};compoundNames.add(name);families.add(root);occupied.add(root);continue;}
    for(const raw of [c.trigger,...aliases]){const n=token(raw,draft.prefix);if(!n||seen.has(n)||families.has(n))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};seen.add(n);occupied.add(n);}
  }
  // Reserve dangling references too: adding a factory preset must not
  // accidentally satisfy a previously unresolved (possibly disabled) action.
  for(const t of draft.timers)if(Array.isArray(t?.rotation?.items))for(const item of t.rotation.items)if(item?.kind==='command'&&typeof item.value==='string')ids.add(item.value);
  for(const f of draft.flows)if(f?.trigger?.kind==='chat.command'&&typeof f.trigger.reference==='string')ids.add(f.trigger.reference);
  let length;try{length=new TextEncoder().encode(JSON.stringify(draft)).length;if(selected.selectedTriggers){const walk=[draft];let count=0;while(walk.length){if(++count>65536)throw Error('bounded');const v=walk.pop();if(typeof v==='string'&&ID.test(v))ids.add(v);else if(v&&typeof v==='object')walk.push(...Object.values(v));}}}catch{return {ok:false,message:'A célpiszkozat nem ellenőrizhető.'};}
  const rows=[];let ready=0;
  for(const p of factory){
    const localized=p[selected.locale];
    if(selected.selectedTriggers&&!selected.selectedTriggers.includes(p.trigger))continue;
    if(selected.pack!=='all'&&p.pack!==selected.pack)continue;
    if(selected.query&&!searchKey([p.trigger,...p.aliases,localized.label,localized.category,localized.template].join(' ')).includes(selected.query))continue;
    const names=[p.trigger,...p.aliases],collision=names.filter(n=>occupied.has(n));
    let id='starter-twitch-'+p.trigger,seq=2;while(ids.has(id))id='starter-twitch-'+p.trigger+'-'+seq++;
    const command={id,trigger:p.trigger,aliases:[...p.aliases],category:localized.category,tags:[p.pack==='basic'?'twitch-alap':'twitch-'+p.pack],enabled:false,availability:p.availability,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false},replyMode:'chat',globalCooldownSeconds:15,userCooldownSeconds:30,pointsCost:0,template:localized.template,actionRef:null,locale:selected.locale};
    const bytes=new TextEncoder().encode(JSON.stringify(command)).length+256;
    const reason=collision.length?'Ütköző név vagy alias: '+collision.map(n=>draft.prefix+n).join(', ')+'.':draft.commands.length+ready>=200?'A 200 parancsos korlát elérve.':length+bytes>65536?'A piszkozat méretkorlátja elérve.':null;
    rows.push({label:localized.label,command,ready:reason===null,reason,example:p.example});
    if(!reason){ready++;length+=bytes;ids.add(id);names.forEach(n=>occupied.add(n));}
  }
  return {ok:true,rows,ready,skipped:rows.length-ready};
}

/* Shared UI for both authorized page types. It receives only the current
 * in-memory draft + exact revision, and invokes a page-local append callback. */
export function mountTwitchStarter(doc,{context,apply,notify}){
  const $=id=>doc.getElementById(id),pack=$('twitch-starter-pack'),locale=$('twitch-starter-locale'),query=$('twitch-starter-search'),preview=$('twitch-starter-preview'),add=$('twitch-starter-apply'),results=$('twitch-starter-results'),status=$('twitch-starter-status');
  let pending=null;
  const options=()=>({pack:pack?.value??'basic',locale:locale?.value??'hu',query:query?.value??''});
  const sameSelection=(a,b)=>a.pack===b.pack&&a.locale===b.locale&&a.query===b.query;
  const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
  const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const invalidate=(message='Készíts új előnézetet.')=>{pending=null;results.replaceChildren();status.textContent=message;add.disabled=true;};
  function sync(){const current=context();if(pending&&(!same(current,pending.context)||!sameSelection(options(),pending.options)))invalidate('A munkaterület vagy piszkozat megváltozott.');preview.disabled=!current;for(const el of [pack,locale,query])if(el)el.disabled=!current;add.disabled=!current||!pending?.rows.some(r=>r.checkbox.checked&&!r.checkbox.disabled);}
  for(const [el,event] of [[pack,'change'],[locale,'change'],[query,'input']])el?.addEventListener(event,()=>{invalidate();sync();});
  preview.addEventListener('click',()=>{
    const current=context();if(!current)return;invalidate();
    const selection=options();let result,draft;try{draft=JSON.parse(current.snapshot);result=previewTwitchStarter(draft,selection);}catch{result={ok:false,message:'A célpiszkozat nem ellenőrizhető.'};}
    if(!result.ok){status.textContent=result.message;sync();return;}
    const rows=[];
    const update=()=>{if(!pending)return;const count=rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).length;status.textContent=rows.length?count+' kijelölve · '+result.skipped+' kihagyva. Minden új parancs letiltva kerül a piszkozatba.':'Nincs a keresésnek megfelelő sablon.';sync();};
    for(const row of result.rows){
      const card=node('article');card.className='bot-card';const checkbox=node('input');checkbox.type='checkbox';checkbox.disabled=!row.ready;checkbox.checked=row.ready&&selection.pack==='basic';
      const label=node('label');label.className='bot-check';label.append(checkbox,node('strong',row.label+' · '+draft.prefix+row.command.trigger));
      card.append(label,node('p',row.command.aliases.length?'Alias: '+row.command.aliases.map(n=>draft.prefix+n).join(', '):'Nincs alias'),node('p',row.command.template),node('p',row.reason??(row.command.category+' · '+(row.command.availability==='live'?'Csak élő adásban':'Minden adásállapotban')+' · 15 mp / 30 mp várakozás · ingyenes')));
      if(row.example)card.append(node('p','Próba a szimulátorban: '+draft.prefix+row.command.trigger+' '+row.example.trim()));
      results.append(card);rows.push({checkbox,command:row.command});checkbox.addEventListener('change',update);
    }
    pending={context:current,options:selection,rows};update();
  });
  add.addEventListener('click',()=>{
    const current=context();if(!pending||!same(current,pending.context)||!sameSelection(options(),pending.options)){invalidate();sync();return;}
    const selected=pending.rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).map(r=>r.command);if(!selected.length)return;
    try{const draft=JSON.parse(current.snapshot);draft.commands.push(...selected);invalidate();apply(draft);status.textContent=selected.length+' letiltott parancs hozzáadva. A mentett és éles kiadás változatlan.';notify?.('Kezdőcsomag a helyi piszkozatban. Külön mentés és aktiválás szükséges.');}catch{invalidate('A hozzáadás nem ellenőrizhető.');}sync();
  });
  sync();return {sync,invalidate};
}
