const root=document.querySelector('[data-point-drop-public]');
if(root){
 const live=document.getElementById('point-drop-live'),status=document.getElementById('point-drop-status'),by=id=>document.getElementById(id);
 const api=root.dataset.api,exact=/^(?:\/api\/public\/point-drop\/v1|\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*\/published-point-drop)$/u;
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 let remaining=Number(root.dataset.remaining),started=performance.now(),stopped=false,pollTimer=0,timer=0,busy=false;
 const clear=()=>{live.hidden=true;status.hidden=false;status.textContent='Jelenleg nincs elérhető ponteső.';clearInterval(timer);clearTimeout(pollTimer);stopped=true;};
 const tick=()=>{const left=remaining-(performance.now()-started);if(!int(Math.ceil(left),1,600000)){clear();return;}by('remaining').textContent=Math.ceil(left/1000)+' mp van hátra';};
 const valid=p=>p&&typeof p==='object'&&Object.keys(p).length===6&&typeof p.command==='string'&&/^[!?.#$%&*+:-][a-z][a-z0-9_-]{1,23}$/u.test(p.command)&&int(p.amount,1,100)&&int(p.maxClaims,1,100)&&int(p.claimed,0,p.maxClaims)&&['viewer','subscriber'].includes(p.audience)&&int(p.remainingMs,1,600000);
 const render=p=>{
  by('claim-command').textContent=p.command;by('claim-amount').textContent=p.amount+' virtuális pont / jogosult néző';by('claim-audience').textContent=p.audience==='subscriber'?'Feliratkozóknak':'Minden jogosult nézőnek';
  const progress=by('claim-progress');progress.max=p.maxClaims;progress.value=p.claimed;by('claim-total').textContent=p.claimed+' / '+p.maxClaims+' · kiosztott: '+p.amount*p.claimed+' pont';remaining=p.remainingMs;started=performance.now();tick();
 };
 async function poll(){
  if(stopped||busy)return;if(document.hidden){pollTimer=setTimeout(poll,15000);return;}busy=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);
  try{const r=await fetch(api,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});if(stopped)return;if(!r.ok)throw Error();const v=await r.json();if(v?.ok!==true||!valid(v.data))throw Error();render(v.data);}catch{clear();}finally{clearTimeout(timeout);busy=false;}
  if(!stopped)pollTimer=setTimeout(poll,15000);
 }
 if(!exact.test(api??'')||!int(remaining,1,600000))clear();else{tick();timer=setInterval(tick,250);pollTimer=setTimeout(poll,15000);}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stopped&&!busy){clearTimeout(pollTimer);void poll();}});
 addEventListener('pagehide',clear,{once:true});
}
