/* Own virtual ledger review. No provider lookup, mutation or background paging. */
(()=>{"use strict";
const AGE=60000,MAX=1000000,exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===ks.slice().sort().join(","),point=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX,id=(v,legacy=false)=>typeof v==="string"&&(legacy?/^\d{1,32}$/u:/^[1-9]\d{0,31}$/u).test(v),ahead=(a,b)=>a.balance>b.balance||a.balance===b.balance&&a.user_id<b.user_id;
function review(v,{legacy=false,cursor=null,now=Date.now()}={}){
 if(cursor&&(!id(cursor.userId)||!point(cursor.balance)||cursor.balance===0||legacy))return null;
 const keys=legacy?["entries","pointsKind","hasMore"]:["scope","pointsKind","sampledAt","entries","hasMore"];
 const stale=!legacy&&v?.cursorStale===true;
 if(!exact(v,stale?[...keys,"cursorStale"]:keys)||v.pointsKind!=="sanci_virtual"||!legacy&&(v.scope!=="site-community-virtual-ledger"||!Number.isSafeInteger(v.sampledAt)||v.sampledAt<Math.max(0,now-AGE)||v.sampledAt>now+5000)||!Array.isArray(v.entries)||v.entries.length>50||typeof v.hasMore!=="boolean"||v.hasMore&&v.entries.length!==50||stale&&(!cursor||v.entries.length!==0||v.hasMore))return null;
 if(!v.entries.every((r,i)=>exact(r,["user_id","balance","held","available"])&&id(r.user_id,legacy)&&point(r.balance)&&r.balance>0&&point(r.held)&&r.held<=r.balance&&r.available===r.balance-r.held&&(!i||ahead(v.entries[i-1],r))&&(!cursor||r.user_id!==cursor.userId&&ahead({user_id:cursor.userId,balance:cursor.balance},r)))||new Set(v.entries.map(r=>r.user_id)).size!==v.entries.length)return null;
 return {rows:v.entries.map(r=>({...r})),hasMore:v.hasMore,stale,legacy,sampledAt:legacy?null:v.sampledAt};
}
function create({result,controls,button,summary,allowed,legacy,read,onStart}){
 let generation=0,active=false,history=[],data=null,deadline=0,expiry=null,revoked=false;
 const visible=()=>!document.hidden&&(typeof button.getClientRects!=="function"||button.isConnected&&button.getClientRects().length>0),valid=()=>active&&!revoked&&allowed()&&visible(),fresh=()=>valid()&&Date.now()<deadline;
 function clear(message){generation++;clearTimeout(expiry);expiry=null;history=[];data=null;deadline=0;if(active){result.replaceChildren();if(message)summary.textContent=message;}active=false;controls.replaceChildren();controls.hidden=true;}
 const hide=()=>{if(active)clear("A privát ranglistaminta törölve. Új lekérés szükséges.");};
 function render(){
  if(!fresh()||!data){hide();return;}controls.replaceChildren();controls.hidden=false;
  const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  const intro=make("p",data.legacy?"Korábbi saját virtuális pontlista · első legfeljebb 50 sor; szerver-mintaidő és lapozás nem érhető el.":"Saját virtuális pontok ranglistája · "+(history.length+1)+". oldal · "+new Date(data.sampledAt).toLocaleString("hu-HU")+" · 60 mp-ig ellenőrzött minta. Élő egyenlegek; nem rögzített globális rang vagy nézési idő.");
  controls.append(intro);
  const fields=make("div");fields.className="bot-actions";
  const label=(title,type)=>{const l=make("label",title+" "),input=make("input");input.type=type;if(type==="search"){input.maxLength=32;input.autocomplete="off";}else{input.min="0";input.max=String(MAX);input.step="1";}l.append(input);fields.append(l);return input;};
  const query=label("Twitch ID keresése (ezen az oldalon)","search"),min=label("Minimum teljes pont","number"),max=label("Maximum teljes pont","number"),count=make("p");controls.append(fields,count);
  const draw=()=>{if(!fresh())return hide();const q=query.value.trim(),lo=min.value===""?0:Number(min.value),hi=max.value===""?MAX:Number(max.value),good=/^\d{0,32}$/u.test(q)&&point(lo)&&point(hi)&&lo<=hi;const rows=good?data.rows.filter(r=>r.user_id.includes(q)&&r.balance>=lo&&r.balance<=hi):[];
   count.textContent=good?rows.length+" / "+data.rows.length+" találat ezen az oldalon"+(rows.length?".":". Nincs megfelelő találat."):"Érvényes egész ponttartomány és Twitch ID szükséges.";
   const title=data.legacy?"Saját virtuális pontlista":"Rangsor teljes egyenleg szerint · "+(history.length+1)+". oldal",line=x=>"Twitch ID: "+x.user_id+" · teljes: "+x.balance+" pont · Foglalt: "+x.held+" pont · elkölthető: "+x.available+" pont.";if(summary===result)result.textContent=title+"\n"+rows.map(line).join("\n");else{const card=make("article");card.className="bot-card";card.append(make("strong",title),...rows.map(x=>make("p",line(x))));result.replaceChildren(card);}
  };
  for(const f of [query,min,max])f.addEventListener("input",draw);draw();
  const nav=make("div");nav.className="bot-actions";controls.append(nav);
  const link=(text,fn)=>{const b=make("button",text);b.type="button";b.addEventListener("click",()=>{if(fresh())fn();else hide();});nav.append(b);};
  if(!data.legacy&&history.length)link("Előző ranglistaoldal",()=>load(history.slice(0,-1)));
  if(!data.legacy&&data.hasMore&&history.length<100){const last=data.rows.at(-1);link("Következő ranglistaoldal",()=>load([...history,{balance:last.balance,userId:last.user_id}]));}
  if(!data.legacy&&data.hasMore&&history.length>=100)nav.append(make("p","A helyi lapozási előzmény korlátja elérve; indíts új ranglista-lekérést."));
 }
 async function load(next=[]){
  if(revoked||!allowed()||!visible())return;clear();result.replaceChildren();history=next;active=true;const g=++generation,start=Date.now(),mode=legacy(),cursor=history.at(-1)??null;onStart?.();summary.textContent="A saját ranglista lekérése…";
  try{const response=await read(cursor?{afterBalance:cursor.balance,afterUserId:cursor.userId}:{});if(g!==generation)return;if(!valid()||legacy()!==mode||Date.now()-start>=AGE)throw Error();data=review(response,{legacy:mode,cursor,now:Date.now()});if(!data)throw Error();if(data.stale){clear("A lapozási pont megváltozott. Indítsd újra a ranglistát.");return;}deadline=Math.min(start+AGE,(data.sampledAt??start)+AGE);if(!fresh())throw Error();if(summary!==result)summary.textContent=data.rows.length?"Saját virtuális pontok, teljes egyenleg szerint.":"Nincs pozitív egyenleg.";render();expiry=setTimeout(()=>clear("A ranglistaminta lejárt. Új lekérés szükséges."),Math.max(0,deadline-Date.now()));}
  catch{if(g===generation)clear("A ranglista nem érhető el vagy nem ellenőrizhető. Új lekérés szükséges.");}
 }
 document.addEventListener("visibilitychange",()=>{if(document.hidden)hide();});document.addEventListener("chatbot-workspace-invalidated",()=>{revoked=true;hide();});window.addEventListener("pagehide",()=>{revoked=true;hide();});window.addEventListener("hashchange",hide);window.addEventListener("popstate",hide);
 if(typeof MutationObserver!=="undefined")new MutationObserver(()=>{if(active&&!visible())hide();}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden","class","aria-hidden","open"]});
 return {load,clear,hide};
}
window.ChatbotPointsRankReview=Object.freeze({review,create});
})();
