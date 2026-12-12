/* Explicit, read-only scenario simulation. No provider actions, saves,
 * activation, real viewer IDs, stored chat history or automatic requests. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id),el=(tag,text,klass)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(klass)n.className=klass;return n;};
 const actions={"no-action":"Ne legyen szankció",warn:"Figyelmeztetés",delete:"Törlés",timeout:"Időkorlát",ban:"Kitiltás"};
 const kinds={link:"Link",phrase:"Tiltott kifejezés",caps:"Nagybetű",repetition:"Ismétlődés",symbol:"Jelhalmozás",emote:"Emote",flood:"Üzenetáradat",duplicate:"Azonos üzenet",long:"Hossz"};
 const states={disabled:"Kikapcsolt szabály",exempt:"Szerepkör-kivétel",protected:"A védelmi kapu megállította",matched:"Találat", "no-match":"Nincs találat"};
 const reasons={no_match:"Nincs szabálytalálat",dry_run:"Csak próbajavaslat",enforcement_paused:"Az éles végrehajtás nem része a próbának",shared_chat:"Más csatorna megosztott chatje",self_or_bot:"Saját csatorna vagy bot",protected_role:"Védett csatornatulajdonos/moderátor",allowlisted_user:"A próbanéző engedélyezett"};
 const comparisons={"as-expected":"A várakozás szerint", "possible-false-positive":"Lehetséges téves szankció – módosítsd a szabályt vagy próbálj kivételt.", "missed-detection":"Elmaradt találat – ellenőrizd a küszöböt és a kivételeket.", "action-mismatch":"Eltérő javasolt művelet – ellenőrizd a szabályok sorrendjét és fokozatait."};
 let revision=null,job=0,pending=false,suspended=false,section,status,results,run,editor,save,inputs;
 const own=(o,k)=>Object.hasOwn(o,k),int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
 function sync(){if(run)run.disabled=suspended||revision===null||pending||save?.disabled!==false;}
 function clear(message="Állítsd be és futtasd újra a mintát."){job++;pending=false;if(results)results.replaceChildren();if(status)status.textContent=message;sync();}
 document.addEventListener("chatbot-status",e=>{if(suspended)return;revision=int(e.detail?.draftRevision,0,2147483646)?e.detail.draftRevision:null;clear(revision===null?"A munkaterület nem igazolható.":"Kész a helyi piszkozatpróbára.");});
 document.addEventListener("chatbot-workspace-invalidated",()=>{revision=null;clear("A munkaterület jogosultsága nem igazolható.");});
 window.addEventListener("pagehide",()=>{suspended=true;revision=null;clear("A munkaterületet újra ellenőrizni kell.");});
 window.addEventListener("pageshow",e=>{if(e.persisted){suspended=false;revision=null;clear("Töltsd újra a munkaterületet.");}});
 function validate(p,draft,s,rev){
  const rules=draft?.moderation?.rules;
  if(!p||p.ok!==true||p.simulationOnly!==true||p.policyRevision!==rev+1||p.configuredMode!==(draft.moderation.mode??"dry-run")||p.expected!==s.expected||!own(comparisons,p.comparison)||!own(reasons,p.reason)||!["skip","allow","match"].includes(p.status)||p.eligibleAction!==null||p.historyCount!==s.historyCount||p.emoteCount!==s.emoteCount||p.priorConfirmedViolations!==s.priorConfirmedViolations||!Array.isArray(rules)||!Array.isArray(p.ruleChecks)||p.ruleChecks.length!==rules.length||new Set(rules.map(r=>r.id)).size!==rules.length)return false;
  const a=p.proposedAction;
  if(a!==null&&(!a||!own(actions,a.kind)||a.kind==="no-action"||Object.keys(a).length!==(a.kind==="timeout"?2:1)||a.kind==="timeout"&&!int(a.durationSeconds,1,86400)))return false;
  const actual=a?.kind??"no-action",expected=actual===s.expected?"as-expected":s.expected==="no-action"?"possible-false-positive":actual==="no-action"?"missed-detection":"action-mismatch";
  if(p.comparison!==expected||p.status==="match"!==!!a||p.status==="allow"&&p.reason!=="no_match"||p.status==="match"&&!["dry_run","enforcement_paused"].includes(p.reason)||p.status==="skip"&&!["shared_chat","self_or_bot","protected_role","allowlisted_user"].includes(p.reason))return false;
  if(!p.ruleChecks.every((r,i)=>{
   const source=rules[i];if(!r||r.ruleId!==source.id||r.kind!==source.kind||!own(kinds,r.kind)||!own(states,r.state)||(!source.enabled)!==(r.state==="disabled"))return false;
   if(p.status==="skip"&&source.enabled&&r.state!=="protected"||p.status!=="skip"&&r.state==="protected")return false;
   if(r.state==="matched")return p.status==="match"&&int(r.count,1,1000000)&&int(r.threshold,1,1000000)&&r.count>=r.threshold;
   return r.count===null&&r.threshold===null;
  }))return false;
  return p.status==="match"?p.ruleChecks.some(r=>r.state==="matched"&&r.ruleId===p.selectedRuleId):p.selectedRuleId===null&&!p.ruleChecks.some(r=>r.state==="matched");
 }
 function render(p){
  results.replaceChildren();
  const head=el("strong",comparisons[p.comparison],p.comparison==="as-expected"?"good":"warn");
  const actual=p.proposedAction?actions[p.proposedAction.kind]+(p.proposedAction.kind==="timeout"?" · "+p.proposedAction.durationSeconds+" mp":""):actions["no-action"];
  results.append(head,el("p","Elvárt: "+actions[p.expected]+" · Számított javaslat: "+actual+" · "+reasons[p.reason],"note"));
  if(p.selectedRuleId)results.append(el("p","Kiválasztott szabály: "+p.selectedRuleId,"note"));
  const list=el("ul");for(const r of p.ruleChecks){const n=el("li",kinds[r.kind]+" / "+r.ruleId+": "+states[r.state]+(r.state==="matched"?" ("+r.count+" / küszöb: "+r.threshold+")":""),r.state==="matched"?"warn":"note");list.append(n);}results.append(list);
  status.textContent="A szintetikus próba elkészült. Sem mentés, sem Twitch-szankció nem történt.";
 }
 const num=n=>n.value.trim()===""?NaN:Number(n.value);
 async function preview(){
  if(run.disabled)return;let draft;
  const s={text:inputs.text.value,role:inputs.role.value,origin:inputs.origin.value,expected:inputs.expected.value,historyCount:num(inputs.historyCount),historyKind:inputs.historyKind.value,spacingSeconds:num(inputs.spacingSeconds),priorConfirmedViolations:num(inputs.priorConfirmedViolations),emoteCount:inputs.emoteCount.value.trim()===""?null:num(inputs.emoteCount)};
  try{draft=JSON.parse(editor.value);if(!draft||typeof draft.prefix!=="string"||!Array.isArray(draft.moderation?.rules)||draft.moderation.rules.length>32||!s.text.trim()||[...s.text].length>500||!int(s.historyCount,0,20)||!int(s.spacingSeconds,1,300)||!int(s.priorConfirmedViolations,0,1000)||s.emoteCount!==null&&!int(s.emoteCount,0,500))throw Error();}catch{clear("Érvénytelen piszkozat vagy minta. Ellenőrizd a mezőket.");return;}
  clear();pending=true;sync();status.textContent="A szintetikus minta ellenőrzése…";const currentJob=job,currentRevision=revision,snapshot=editor.value;
  const current=()=>!suspended&&job===currentJob&&revision===currentRevision&&editor.value===snapshot;
  try{
   const response=await fetch("/api/admin/chatbot/simulate",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision:currentRevision,draft,text:draft.prefix+"moderationpreview",badges:[],liveStatus:"unknown",moderationPreview:s})});
   if(!current())return;if(response.status===401||response.status===403){document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));return;}
   const data=await response.json().catch(()=>null);if(!current())return;
   if(!response.ok||data?.ok!==true||data.data?.simulationOnly!==true||!validate(data.data.moderationScenarioPreview,draft,s,currentRevision))throw Error();render(data.data.moderationScenarioPreview);
  }catch{if(current())clear("A próba nem igazolható. Ellenőrizd a piszkozatot, majd próbáld újra.");}
  finally{if(job===currentJob){if(!current())clear("A piszkozat megváltozott.");else{pending=false;sync();}}}
 }
 function mount(){
  if(section)return;const anchor=$("moderation-panel")||$("bot-moderation-panel");editor=$("draft");save=$("save");if(!anchor||!editor||!save)return;
  section=el("section",undefined,"bot-panel");section.id="chatbot-moderation-lab";section.setAttribute("aria-labelledby","chatbot-moderation-lab-title");
  const title=el("h3","Moderációs próbalabor");title.id="chatbot-moderation-lab-title";
  section.append(title,el("p","Ellenőrizd a várt kimenetelt, a téves találatokat, a szerepkör-kivételeket és az ismétlődést. Csak mesterséges néző és előzmény; ne illessz be személyes adatot. Nem vizsgál valódi nézőket, nem kér jogosultságot és nem szankcionál.","note"));
  inputs={};
  function field(key,label,type,opts){
   const wrap=el("label",label),n=el(type==="select"?"select":"input");n.id="chatbot-mod-lab-"+key;wrap.htmlFor=n.id;
   if(type==="select"){for(const [v,t] of opts){const o=el("option",t);o.value=v;n.append(o);}}
   else{n.type=type;if(type==="number"){n.min=String(opts[0]);n.max=String(opts[1]);n.step="1";n.value=String(opts[2]);}else{n.maxLength=1000;n.placeholder="Pl. Szia, jó játékot!";}}
   n.addEventListener("input",()=>clear());n.addEventListener("change",()=>clear());inputs[key]=n;wrap.append(n);section.append(wrap);return n;
  }
  field("text","Tesztüzenet (max. 500 karakter)","text");
  field("role","Mesterséges szerepkör","select",[["viewer","Néző"],["subscriber","Feliratkozó"],["vip","VIP"],["regular","Törzstag"],["moderator","Moderátor"],["broadcaster","Csatornatulajdonos"]]);
  field("origin","Üzenet eredete / kivétel","select",[["local","Saját csatorna nézője"],["foreign-shared-chat","Más csatorna megosztott chatje"],["self","Saját csatorna"],["bot","Saját bot"],["allowlisted","Mesterséges engedélyezett néző"]]);
  field("expected","Elvárt javaslat","select",Object.entries(actions));
  field("historyCount","Korábbi mesterséges üzenetek (0–20)","number",[0,20,0]);
  field("historyKind","Korábbi üzenetek szövege","select",[["same","Azonos"],["different","Eltérő"]]);
  field("spacingSeconds","Korábbi üzenetek közötti idő (mp)","number",[1,300,1]);
  field("priorConfirmedViolations","Mesterséges korábbi igazolt szabálysértés","number",[0,1000,0]);
  field("emoteCount","Mesterséges emote-szám (üres: ismeretlen)","number",[0,500,""]);
  run=el("button","Próbafuttatás");run.type="button";run.id="chatbot-mod-lab-run";run.addEventListener("click",preview);
  status=el("p","A munkaterület ellenőrzésére vár.","note");status.id="chatbot-mod-lab-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");results=el("div");results.id="chatbot-mod-lab-results";
  section.append(run,status,results);($("moderation-lab-tools")||anchor).append(section);
  for(const name of ["input","change","chatbot-draft-changed"])editor.addEventListener(name,()=>clear("A piszkozat megváltozott."));
  new MutationObserver(sync).observe(save,{attributes:true,attributeFilter:["disabled"]});sync();if(revision!==null)status.textContent="Kész a helyi piszkozatpróbára.";
 }
 if(document.readyState==="complete")mount();else document.addEventListener("DOMContentLoaded",mount,{once:true});
})();
