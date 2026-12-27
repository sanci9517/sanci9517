const root=document.querySelector('[data-giveaway-public]');
if(root){
 const $=s=>root.querySelector(s),content=$('[data-content]'),status=$('[data-status]'),title=$('[data-title]'),eligible=$('[data-eligible]'),draw=$('[data-draw]'),remaining=$('[data-remaining]');
 const expected=root.dataset.api,u=new URL(location.href),api=new URL(expected,u.origin),validPath=api.origin===u.origin&&!api.search&&!api.hash&&(api.pathname==='/api/public/giveaway-result/v1'||/^\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*\/published-giveaway-result$/u.test(api.pathname));
 const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;let epoch=0,timer=null,expiry=null,controller=null;
 function clear(){content.hidden=true;for(const x of [title,eligible,draw,remaining])x.textContent='';status.hidden=false;status.textContent='Jelenleg nincs nyilvános sorsolási eredmény.';}
 function stop(){epoch++;clearTimeout(timer);clearTimeout(expiry);controller?.abort();controller=null;}
 function schedule(){clearTimeout(timer);if(!document.hidden&&validPath)timer=setTimeout(refresh,5000);}
 function render(d){title.textContent=d.title;eligible.textContent=String(d.eligibleCount);draw.textContent=String(d.drawNumber);remaining.textContent=String(d.remainingCount);content.hidden=false;status.hidden=true;clearTimeout(expiry);expiry=setTimeout(clear,d.validForMs);}
 function valid(d){return d&&Object.keys(d).sort().join(',')==='drawNumber,eligibleCount,remainingCount,title,validForMs'&&typeof d.title==='string'&&d.title.length>=1&&d.title.length<=100&&int(d.eligibleCount,1,500)&&int(d.drawNumber,1,d.eligibleCount)&&d.remainingCount===d.eligibleCount-d.drawNumber&&int(d.validForMs,1,15000);}
 async function refresh(){if(document.hidden||!validPath)return;const g=++epoch;controller?.abort();controller=new AbortController();try{const r=await fetch(api.pathname,{credentials:'omit',cache:'no-store',signal:controller.signal,redirect:'error'});if(!r.ok)throw Error();const v=await r.json();if(g!==epoch)return;if(v.ok!==true||!valid(v.data))throw Error();render(v.data);}catch{if(g===epoch)clear();}finally{if(g===epoch)schedule();}}
 if(!validPath||document.hidden)clear();else{const ms=Number(root.dataset.valid);if(!int(ms,1,15000))clear();else expiry=setTimeout(clear,ms);schedule();}
 document.addEventListener('visibilitychange',()=>{stop();clear();if(!document.hidden&&validPath)void refresh();});window.addEventListener('pagehide',()=>{stop();clear();});
}
