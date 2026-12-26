/* Explicit, paired managed command/graph authoring. Local draft only. */
(() => {
 'use strict';
 const FLOW_LIMIT=40;
 const roles={'role.owner':'Csatornatulajdonos','role.moderator':'Moderátor','role.vip':'VIP','role.subscriber':'Feliratkozó'};
 const ident=/^[a-zA-Z0-9_-]{1,123}$/u,token=/^[a-z0-9_]{1,32}$/u;
 const clean=(raw,optional=false)=>{
  if(typeof raw!=='string')return null;
  const text=raw.trim().normalize('NFC');
  if(optional&&!text)return '';
  if(!text||[...text].length>500||text.startsWith('/')||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(text.replaceAll('{{user.display_name}}',''))||text.split('{{user.display_name}}').length>17)return null;
  return text;
 };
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
 function mount(host,{read,apply,ready}){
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
  function commit(d,message){if(JSON.stringify(d).length>65536)throw Error('A piszkozat túl nagy.');apply(d,message);}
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
  fieldset.append(list);section.append(fieldset,status);host.replaceChildren(section);
 }
 window.ChatbotManagedCommandFlow=Object.freeze({mount});
})();
