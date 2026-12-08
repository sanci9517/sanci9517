/* Factory content is read-only. Adding an exact preview creates a detached,
 * disabled local draft copy; never a provider request or activation. */
const PREFIX=/^[!?.#$%&*+:-]$/u,TOKEN=/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u,ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const RESERVED=new Set(['kor','kilep','sor','nyeremeny','visszavon','pont','pontok','egyenleg','ranglista','top']);
const factory=Object.freeze([
  ['uptime',[],'Adás hossza','Élő adás ideje: {{stream.uptime_human}}.','Adás','live'],
  ['schedule',['menetrend'],'Következő adás','Következő tervezett adás: {{schedule.next}}','Adás','always'],
  ['social',['kozosseg'],'Csatorna weboldala','A csatorna weboldala: {{site.url}}.','Csatorna','always'],
  ['lurk',['lurkol'],'Csendes néző','Jó pihenést, {{user.display_name}}! Köszönöm, hogy itt vagy.','Közösség','always'],
  ['back',['vissza'],'Visszatérés','Üdv újra, {{user.display_name}}!','Közösség','always']
].map(([trigger,aliases,label,template,category,availability])=>Object.freeze({trigger,aliases:Object.freeze(aliases),label,template,category,availability})));
function token(raw,prefix){if(typeof raw!=='string'||raw.length>64||/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;const t=raw.trim(),v=t.startsWith(prefix)?t.slice(prefix.length):t;return TOKEN.test(v)?v.toLowerCase():null;}
export function previewTwitchStarter(draft){
  if(!draft||typeof draft!=='object'||typeof draft.prefix!=='string'||!PREFIX.test(draft.prefix)||!Array.isArray(draft.commands)||draft.commands.length>200||!Array.isArray(draft.timers)||!Array.isArray(draft.flows))return {ok:false,message:'A célpiszkozat nem ellenőrizhető.'};
  const occupied=new Set(draft.prefix==='!'?RESERVED:[]),seen=new Set(),ids=new Set(),families=new Set(),compoundNames=new Set();
  for(const c of draft.commands){
    const aliases=c?.aliases===undefined?[]:c.aliases;
    if(!c||typeof c.id!=='string'||!ID.test(c.id)||ids.has(c.id)||!Array.isArray(aliases)||aliases.length>10)return {ok:false,message:'A parancslista nem ellenőrizhető.'};
    ids.add(c.id);
    const clean=typeof c.trigger==='string'&&c.trigger.length<=66&&!/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(c.trigger)?c.trigger.trim():'';const compound=(clean.startsWith(draft.prefix)?clean.slice(1):clean).split(/ +/u);
    if(compound.length===2&&compound.every(v=>TOKEN.test(v))){const name=compound.join(' ').toLowerCase(),root=compound[0].toLowerCase();if(aliases.length||seen.has(root)||compoundNames.has(name))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};compoundNames.add(name);families.add(root);occupied.add(root);continue;}
    for(const raw of [c.trigger,...aliases]){const n=token(raw,draft.prefix);if(!n||seen.has(n)||families.has(n))return {ok:false,message:'A parancslista vagy az aliasok ütköznek.'};seen.add(n);occupied.add(n);}
  }
  // Reserve dangling references too: adding a factory preset must not
  // accidentally satisfy a previously unresolved (possibly disabled) action.
  for(const t of draft.timers)if(Array.isArray(t?.rotation?.items))for(const item of t.rotation.items)if(item?.kind==='command'&&typeof item.value==='string')ids.add(item.value);
  for(const f of draft.flows)if(f?.trigger?.kind==='chat.command'&&typeof f.trigger.reference==='string')ids.add(f.trigger.reference);
  let length;try{length=JSON.stringify(draft).length;}catch{return {ok:false,message:'A célpiszkozat nem ellenőrizhető.'};}
  const rows=[];let ready=0;
  for(const p of factory){
    const names=[p.trigger,...p.aliases],collision=names.filter(n=>occupied.has(n));
    let id='starter-twitch-'+p.trigger,seq=2;while(ids.has(id))id='starter-twitch-'+p.trigger+'-'+seq++;
    const command={id,trigger:p.trigger,aliases:[...p.aliases],category:p.category,tags:['twitch-alap'],enabled:false,availability:p.availability,roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:false},replyMode:'chat',globalCooldownSeconds:15,userCooldownSeconds:30,pointsCost:0,template:p.template,actionRef:null,locale:'hu'};
    const bytes=JSON.stringify(command).length+256;
    const reason=collision.length?'Ütköző név vagy alias: '+collision.map(n=>draft.prefix+n).join(', ')+'.':draft.commands.length+ready>=200?'A 200 parancsos korlát elérve.':length+bytes>65536?'A piszkozat méretkorlátja elérve.':null;
    rows.push({label:p.label,command,ready:reason===null,reason});
    if(!reason){ready++;length+=bytes;ids.add(id);names.forEach(n=>occupied.add(n));}
  }
  return {ok:true,rows,ready,skipped:rows.length-ready};
}

/* Shared UI for both authorized page types. It receives only the current
 * in-memory draft + exact revision, and invokes a page-local append callback. */
export function mountTwitchStarter(doc,{context,apply,notify}){
  const $=id=>doc.getElementById(id),preview=$('twitch-starter-preview'),add=$('twitch-starter-apply'),results=$('twitch-starter-results'),status=$('twitch-starter-status');
  let pending=null;
  const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
  const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const invalidate=(message='Készíts új előnézetet.')=>{pending=null;results.replaceChildren();status.textContent=message;add.disabled=true;};
  function sync(){const current=context();if(pending&&!same(current,pending.context))invalidate('A munkaterület vagy piszkozat megváltozott.');preview.disabled=!current;add.disabled=!current||!pending?.rows.some(r=>r.checkbox.checked&&!r.checkbox.disabled);}
  preview.addEventListener('click',()=>{
    const current=context();if(!current)return;invalidate();
    let result,draft;try{draft=JSON.parse(current.snapshot);result=previewTwitchStarter(draft);}catch{result={ok:false,message:'A célpiszkozat nem ellenőrizhető.'};}
    if(!result.ok){status.textContent=result.message;sync();return;}
    const rows=[];
    const update=()=>{if(!pending)return;const count=rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).length;status.textContent=count+' kijelölve · '+result.skipped+' kihagyva. Minden új parancs letiltva kerül a piszkozatba.';sync();};
    for(const row of result.rows){
      const card=node('article');card.className='bot-card';const checkbox=node('input');checkbox.type='checkbox';checkbox.disabled=!row.ready;checkbox.checked=row.ready;
      const label=node('label');label.className='bot-check';label.append(checkbox,node('strong',row.label+' · '+draft.prefix+row.command.trigger));
      card.append(label,node('p',row.command.aliases.length?'Alias: '+row.command.aliases.map(n=>draft.prefix+n).join(', '):'Nincs alias'),node('p',row.command.template),node('p',row.reason??(row.command.category+' · '+(row.command.availability==='live'?'Csak élő adásban':'Minden adásállapotban')+' · 15 mp / 30 mp várakozás · ingyenes')));
      results.append(card);rows.push({checkbox,command:row.command});checkbox.addEventListener('change',update);
    }
    pending={context:current,rows};update();
  });
  add.addEventListener('click',()=>{
    const current=context();if(!pending||!same(current,pending.context)){invalidate();sync();return;}
    const selected=pending.rows.filter(r=>r.checkbox.checked&&!r.checkbox.disabled).map(r=>r.command);if(!selected.length)return;
    try{const draft=JSON.parse(current.snapshot);draft.commands.push(...selected);invalidate();apply(draft);status.textContent=selected.length+' letiltott parancs hozzáadva. A mentett és éles kiadás változatlan.';notify?.('Kezdőcsomag a helyi piszkozatban. Külön mentés és aktiválás szükséges.');}catch{invalidate('A hozzáadás nem ellenőrizhető.');}sync();
  });
  sync();return {sync,invalidate};
}
