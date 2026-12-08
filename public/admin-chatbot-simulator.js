"use strict";
// Shared, synthetic-only draft rehearsal. Never uses the runtime send path.
(function(){
 const record=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const roles=new Set(["","subscriber","founder","regular","vip","moderator","broadcaster"]);
 const liveStates=new Set(["unknown","live","offline"]);
 const make=(doc,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const fallbackReasons={NO_COMMAND:"Ez nem a piszkozat kezdőjelével indított parancs.",COMMAND_UNKNOWN:"Nincs ilyen parancs vagy alias a piszkozatban.",COMMAND_DISABLED:"A parancs ki van kapcsolva.",ROLE_DENIED:"A kiválasztott mintaszerepkör nem jogosult.",AVAILABILITY_DENIED:"A parancs a választott adásállapotban nem használható.",ARGUMENT_POLICY_DENIED:"A megadott paraméterek nem felelnek meg a feltételeknek.",TEMPLATE_VARIABLE_UNAVAILABLE:"A mintakörnyezetből hiányzik egy válaszváltozó.",POINTS_INSUFFICIENT:"A tesztnéző mintaegyenlege 0 pont."};
 function mount(doc,{ids,context,readDraft,simulate,notify,explain}){
  const [message,role,live,run,raw,draft]=ids.map(id=>doc.getElementById(id));
  if(!message||!role||!live||!run||!raw||!draft)return null;
  const summary=make(doc,"div","A szimuláció még nem futott.");summary.id=raw.id==="result"?"bot-result-summary":"tenant-sim-summary";summary.className="beginner-status";summary.setAttribute("role","status");
  const description=make(doc,"p","Szintetikus próba a jelenlegi (akár mentetlen) piszkozatból. Nem küld Twitch-üzenetet, nem aktivál szabályt, nem von le pontot és nem használ élő fiókadatokat.");description.className="note";
  const label=make(doc,"label","Parancs kiválasztása a próbaüzenethez"),select=make(doc,"select");select.id=raw.id+"-command";label.htmlFor=select.id;
  const use=make(doc,"button","Próbaüzenet kitöltése");use.type="button";use.id=raw.id+"-use-command";
  message.after(label,select,use);raw.before(description,summary);
  let generation=0,request=null,rendered=false,authorized=false,suspended=false,previous=null,optionsKey="";
  const snapshot=()=>{const c=context();return !authorized||suspended||!c?null:{revision:c.revision,draft:c.snapshot,text:message.value,role:role.value,live:live.value};};
  const key=s=>s?JSON.stringify([s.revision,s.draft,s.text,s.role,s.live]):null;
  const clear=(reason,report=false)=>{
   const had=!!request||rendered;generation++;request=null;rendered=false;
   summary.textContent=reason;raw.textContent="Nincs igazolt szimuláció.";
   raw.dispatchEvent(new CustomEvent("chatbot-simulation-invalidated"));
   if(report&&had)notify(reason);
  };
  function updateOptions(s){
   let choices=[];
   if(s)try{
    const d=readDraft();
    if(typeof d.prefix==="string"&&/^[!?.#$%&*+:-]$/.test(d.prefix)&&Array.isArray(d.commands))choices=d.commands.slice(0,200).flatMap(c=>record(c)&&typeof c.trigger==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}(?: [A-Za-z0-9][A-Za-z0-9_-]{0,31})?$/.test(c.trigger)?[{text:d.prefix+c.trigger,label:d.prefix+c.trigger+(c.enabled===true?"":" · kikapcsolva")}]:[]);
   }catch{}
   const next=JSON.stringify(choices);
   if(next!==optionsKey){const old=select.value;optionsKey=next;const manual=make(doc,"option","Kézi próbaüzenet");manual.value="";select.replaceChildren(manual);for(const c of choices){const option=make(doc,"option",c.label);option.value=c.text;select.append(option);}select.value=choices.some(c=>c.text===old)?old:"";}
   select.disabled=!s||!choices.length;use.disabled=select.disabled||!select.value;
  }
  function sync(){
   const s=snapshot(),k=key(s);
   if(k!==previous){if(request||rendered)clear(s?"A piszkozat vagy a próbaadat megváltozott. Futtasd újra a szimulációt.":"A munkaterület vagy a mentett állapot megváltozott. Futtasd újra a szimulációt.",true);previous=k;}
   updateOptions(s);run.disabled=!s||!!request||!s.text.trim()||s.text.length>500||!roles.has(s.role)||!liveStates.has(s.live);
   for(const input of [message,role,live])input.disabled=!s;
  }
  function invalidate(reason,report=false){clear(reason,report);previous=key(snapshot());sync();}
  function onInput(){const had=!!request||rendered;invalidate("A próbaadat megváltozott. Futtasd újra a szimulációt.",had);}
  for(const input of [message,role,live]){input.addEventListener("input",onInput);input.addEventListener("change",onInput);}
  for(const event of ["input","change","chatbot-draft-changed"])draft.addEventListener(event,onInput);
  select.addEventListener("change",()=>{use.disabled=select.disabled||!select.value;});
  use.addEventListener("click",()=>{if(use.disabled||!snapshot())return;message.value=select.value;onInput();message.focus();});
  doc.addEventListener("chatbot-status",()=>{if(suspended)return;authorized=true;invalidate("A munkaterület állapota frissült. Futtass új szimulációt.");});
  doc.addEventListener("chatbot-workspace-invalidated",()=>{authorized=false;message.value="";role.value="";live.value="unknown";invalidate("A munkaterület jogosultságát újra ellenőrizni kell.",true);});
  window.addEventListener("pagehide",()=>{suspended=true;authorized=false;message.value="";role.value="";live.value="unknown";invalidate("A munkaterületet újra ellenőrizni kell.",true);});
  function render(r){
   if(!record(r)||r.simulationOnly!==true||!record(r.command)||!["ready","blocked","ignored"].includes(r.command.status)||r.command.status==="ready"&&!record(r.command.intent))throw Error("A szimuláció eredménye nem igazolható.");
   const c=r.command;
   summary.replaceChildren(make(doc,"strong",c.status==="ready"?"A parancs végrehajtható lenne":"A parancs nem küldene választ"));
   if(c.status==="ready")summary.append(make(doc,"p",typeof c.intent.message==="string"&&c.intent.message?c.intent.message:"A terv nem tartalmaz chatválaszt; a művelet nem történt meg."));
   else {const reason=typeof c.reason==="string"?c.reason:"";summary.append(make(doc,"p",explain?explain(reason,"Nincs értékelhető parancs."):fallbackReasons[reason]||"A mintában a parancs nem végrehajtható."));}
   if(record(r.moderation)&&["match","allow","skip"].includes(r.moderation.status)){
    const text={match:"Szabálytalálat – csak javasolt intézkedés, nincs valódi szankció.",allow:"A minta átmegy a moderációs szűrőn.",skip:"A moderációs próba kimaradt."}[r.moderation.status];
    summary.append(make(doc,"p","Moderáció: "+text));
   }
   if(Array.isArray(r.timers))summary.append(make(doc,"p","Időzítők: "+r.timers.filter(t=>t?.decision==="run").length+" / "+r.timers.length+" esedékes ebben a mintában."));
   if(Array.isArray(r.flows))summary.append(make(doc,"p",r.flows.length+" folyamat külön próbaindítással értékelve (nem az üzenet automatikus találatai)."));
   raw.textContent=JSON.stringify(r,null,2);rendered=true;
  }
  run.addEventListener("click",async()=>{
   sync();const s=snapshot();if(!s||run.disabled)return;
   let d;try{d=readDraft();}catch(e){summary.textContent=e.message||"Érvénytelen piszkozat.";return;}
   const token=++generation;request=token;rendered=false;summary.textContent="Szimuláció fut a jelenlegi próbaadatokkal…";raw.textContent="Folyamatban…";raw.dispatchEvent(new CustomEvent("chatbot-simulation-invalidated"));sync();
   const current=()=>generation===token&&request===token&&key(snapshot())===key(s);
   try{
    const r=await simulate({revision:s.revision,draft:d,text:s.text,badges:s.role?[s.role]:[],liveStatus:s.live});
    if(!current())return;render(r);
    raw.dispatchEvent(new CustomEvent("chatbot-simulation-complete",{detail:{snapshot:s.draft,result:r}}));
    notify("Szimuláció kész. Nem küldtünk Twitch-üzenetet.");
   }catch(e){if(current()){summary.textContent=e.message||"A szimuláció nem ellenőrizhető.";raw.textContent="Nincs igazolt szimuláció.";notify(summary.textContent,true);}}
   finally{if(request===token){if(!current())clear("A próbaadat megváltozott. Futtasd újra a szimulációt.",true);request=null;sync();}}
  });
  sync();return {sync};
 }
 window.mountChatbotSimulator=mount;
})();
