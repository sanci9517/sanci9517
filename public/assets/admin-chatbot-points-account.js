/* Own per-viewer virtual ledger sample. Explicit read, no provider or mutation. */
(()=>{"use strict";
const AGE=60000,DAY=86400000,MAX=1000000,exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===ks.slice().sort().join(","),int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max,point=n=>int(n,0,MAX),viewer=s=>typeof s==="string"&&/^[1-9]\d{0,31}$/u.test(s);
const kinds={earn:"Jóváírás",spend:"Költés",refund:"Visszatérítés",adjust:"Helyi korrekció"},levels=[[0,"Kezdő"],[100,"Aktív"],[500,"Törzstag"],[2000,"Veterán"],[10000,"Legenda"]];
function review(v,now=Date.now()){
 const keys=["scope","pointsKind","sampledAt","known","balance","held","available","recent","hasMore"];
 if(!exact(v,v?.known===true?[...keys,"level","activityWeek"]:keys)||v.scope!=="site-community-virtual-ledger"||v.pointsKind!=="sanci_virtual"||!int(v.sampledAt,Math.max(0,now-AGE),now+5000)||typeof v.known!=="boolean"||typeof v.hasMore!=="boolean"||!Array.isArray(v.recent)||v.recent.length>20||v.hasMore&&v.recent.length!==20)return null;
 if(!v.known)return v.balance===null&&v.held===null&&v.available===null&&v.recent.length===0&&!v.hasMore?{...v,recent:[]}:null;
 if(!point(v.balance)||!point(v.held)||v.held>v.balance||v.available!==v.balance-v.held||!v.recent.length||!v.recent.every((r,i)=>exact(r,["kind","delta","balanceAfter","createdAtMs"])&&typeof r.kind==="string"&&Object.hasOwn(kinds,r.kind)&&int(r.delta,-MAX,MAX)&&r.delta!==0&&(r.kind==="earn"?r.delta>=1&&r.delta<=100:r.kind==="spend"?r.delta<0:r.kind==="refund"?r.delta>0:true)&&point(r.balanceAfter)&&point(r.balanceAfter-r.delta)&&int(r.createdAtMs,0,v.sampledAt)&&(!i||v.recent[i-1].createdAtMs>=r.createdAtMs)))return null;
 const l=v.level,w=v.activityWeek;
 if(!exact(l,["pointsKind","basis","earnedProgressCapped","level","badge","nextLevelAt"])||l.pointsKind!=="sanci_virtual"||l.basis!=="verified_activity_earn_only"||!int(l.earnedProgressCapped,0,10000)||!int(l.level,1,5))return null;
 const current=levels[l.level-1],next=levels[l.level];if(l.badge!==current[1]||l.earnedProgressCapped<current[0]||next&&l.earnedProgressCapped>=next[0]||l.nextLevelAt!==(next?.[0]??null))return null;
 if(!exact(w,["basis","utcStartDay","utcEndDay","days","totalEarned","events","activeDays"])||w.basis!=="verified_activity_earn_only"||!int(w.utcStartDay,0,99999993)||w.utcEndDay!==w.utcStartDay+6||w.utcEndDay!==Math.floor(v.sampledAt/DAY)||!Array.isArray(w.days)||w.days.length!==7||!w.days.every((d,i)=>exact(d,["utcDay","earned","events"])&&d.utcDay===w.utcStartDay+i&&int(d.earned,0,1000)&&int(d.events,0,d.earned)&&d.earned<=d.events*100)||w.totalEarned!==w.days.reduce((n,d)=>n+d.earned,0)||w.events!==w.days.reduce((n,d)=>n+d.events,0)||w.activeDays!==w.days.filter(d=>d.events>0).length||w.totalEarned>l.earnedProgressCapped)return null;
 for(const d of w.days){const sample=v.recent.filter(r=>r.kind==="earn"&&Math.floor(r.createdAtMs/DAY)===d.utcDay);if(sample.length>d.events||sample.reduce((n,r)=>n+r.delta,0)>d.earned)return null;}
 return {...v,recent:v.recent.map(r=>({...r})),level:{...l},activityWeek:{...w,days:w.days.map(d=>({...d}))}};
}
function create({result,controls,button,input,summary,allowed,read,onStart,onVerified}){
 let generation=0,active=false,data=null,deadline=0,expiry=null,revoked=false,target=null;
 const visible=()=>!document.hidden&&(typeof button.getClientRects!=="function"||button.isConnected&&button.getClientRects().length>0),valid=()=>active&&!revoked&&allowed()&&visible()&&input.value===target,fresh=()=>valid()&&Date.now()<deadline;
 function clear(message){generation++;clearTimeout(expiry);expiry=null;deadline=0;data=null;target=null;if(active){result.replaceChildren();if(message)summary.textContent=message;}active=false;controls.replaceChildren();controls.hidden=true;}
 const hide=()=>{if(active)clear("A privát pontnaplóminta törölve. Új lekérés szükséges.");};
 function render(){
  if(!fresh()||!data){hide();return;}controls.replaceChildren();controls.hidden=false;
  const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  controls.append(make("p","Saját nézői pontnapló · "+new Date(data.sampledAt).toLocaleString("hu-HU")+" · 60 mp-ig ellenőrzött saját minta."));
  if(!data.known){const message="Nincs tárolt pontegyenleg ennél a nézőnél ebben a munkaterületben.";summary.textContent=message;return;}
  if(summary!==result)summary.textContent="Tárolt egyenleg: "+data.balance+" virtuális pont.";
  const w=data.activityWeek,l=data.level,next=levels[l.level],base=["Teljes naplózott egyenleg: "+data.balance+" pont · Foglalt: "+data.held+" pont · elkölthető: "+data.available+" pont.","Aktivitási szint "+l.level+" · "+l.badge+" · szerzett aktivitáspontok: "+l.earnedProgressCapped+(next?" / "+next[0]:" (legmagasabb szint)")+". Nem elkölthető egyenleg és nem nézett idő.","Utolsó 7 naptári nap (UTC, ma is) · "+w.totalEarned+" szerzett pont · "+w.events+" jóváírás · "+w.activeDays+" aktív nap. Nem nézési idő.",...w.days.map(d=>new Date(d.utcDay*DAY).toISOString().slice(0,10)+" · "+d.earned+" pont · "+d.events+" jóváírás")];
  const fields=make("div");fields.className="bot-actions";
  const select=(title,opts)=>{const l=make("label",title+" "),s=make("select");for(const [v,t] of opts){const o=make("option",t);o.value=v;s.append(o);}s.value="all";l.append(s);fields.append(l);return s;};
  const kind=select("Pontmozgás",[["all","Mind"],...Object.entries(kinds)]),time=select("Időszak (UTC)",[["all","Utolsó tárolt mozgások"],["today","Mai nap"],["week","Utolsó 7 naptári nap"]]),count=make("p");controls.append(fields,count);
  const draw=()=>{if(!fresh())return hide();const rows=data.recent.filter(r=>(kind.value==="all"||r.kind===kind.value)&&(time.value==="all"||Math.floor(r.createdAtMs/DAY)>=(time.value==="today"?w.utcEndDay:w.utcStartDay)));count.textContent=rows.length+" / "+data.recent.length+" találat a betöltött pontmozgások között"+(rows.length?".":". Nincs megfelelő találat.");
   const lines=[...base,"Utolsó "+data.recent.length+" pontmozgás (mintában)",...rows.map(r=>new Date(r.createdAtMs).toLocaleString("hu-HU")+" · "+kinds[r.kind]+" · "+(r.delta>0?"+":"")+r.delta+" pont · akkori egyenleg: "+r.balanceAfter),...(data.hasMore?["További régebbi bejegyzések is vannak; ez a nézet az utolsó 20-at mutatja."]:[])];
   if(summary===result)result.textContent=lines.join("\n");else{const card=make("article");card.className="bot-card";card.append(...lines.map(line=>make("p",line)));result.replaceChildren(card);}
  };
  kind.addEventListener("change",draw);time.addEventListener("change",draw);draw();
 }
 async function load(){
  if(revoked||!allowed()||!visible())return;clear();result.replaceChildren();onStart?.();const picked=input.value;if(!viewer(picked)){summary.textContent="Pontos, pozitív Twitch-felhasználóazonosító szükséges.";return;}active=true;target=picked;const g=++generation,start=Date.now();summary.textContent="A saját munkaterület pontnaplójának lekérése…";
  try{const response=await read({userId:picked});if(g!==generation)return;if(!valid()||Date.now()-start>=AGE)throw Error();data=review(response,Date.now());if(!data)throw Error();deadline=Math.min(start+AGE,data.sampledAt+AGE);if(!fresh())throw Error();render();onVerified?.();expiry=setTimeout(()=>clear("A pontnaplóminta lejárt. Új lekérés szükséges."),Math.max(0,deadline-Date.now()));}
  catch{if(g===generation)clear("A pontnapló nem érhető el vagy nem ellenőrizhető. Új lekérés szükséges.");}
 }
 input.addEventListener("input",hide);document.addEventListener("visibilitychange",()=>{if(document.hidden)hide();});document.addEventListener("chatbot-workspace-invalidated",()=>{revoked=true;hide();});window.addEventListener("pagehide",()=>{revoked=true;hide();});window.addEventListener("hashchange",hide);window.addEventListener("popstate",hide);
 if(typeof MutationObserver!=="undefined")new MutationObserver(()=>{if(active&&!visible())hide();}).observe(document.body,{subtree:true,attributes:true,attributeFilter:["hidden","class","aria-hidden","open"]});
 return {load,clear,hide};
}
window.ChatbotPointsAccountReview=Object.freeze({review,create});
})();
