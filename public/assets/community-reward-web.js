const root=document.querySelector('[data-reward-web-public]');
if(root){
 const grid=root.querySelector('[data-catalogue-grid]'),status=root.querySelector('[data-catalogue-status]'),api=root.dataset.api,coverBase=root.dataset.coverBase;
 const id=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u,apiPattern=/^(?:\/api\/public\/reward-shop\/v1|\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*\/published-reward-shop)$/u,coverPattern=/^(?:\/api\/public\/reward-shop\/v1\/cover\/|\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*\/reward-cover\/)$/u;
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max,text=(v,min,max)=>typeof v==='string'&&[...v].length>=min&&[...v].length<=max;
 const valid=x=>x&&Object.keys(x).every(k=>["rewardId","title","description","cost","remaining","cooldownSeconds","available","hasCover","coverVersion","coverKey"].includes(k))&&id.test(x.rewardId)&&text(x.title,1,100)&&(x.description===null||text(x.description,0,500))&&int(x.cost,1,1000000)&&(x.remaining===null||int(x.remaining,0,1000))&&int(x.cooldownSeconds,0,2592000)&&typeof x.available==='boolean'&&x.available===(x.remaining===null||x.remaining>0)&&(x.hasCover===undefined&&x.coverVersion===undefined&&x.coverKey===undefined||x.hasCover===true&&int(x.coverVersion,1,20)&&typeof x.coverKey==="string"&&/^[a-f0-9]{64}$/u.test(x.coverKey));
 let stopped=false,busy=false,timer=0,signature='';
 function clear(){stopped=true;clearTimeout(timer);grid.replaceChildren();grid.hidden=true;status.hidden=false;status.textContent='A jutalombolt jelenleg nem elérhető.';}
 const make=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 function render(items){const next=JSON.stringify(items);if(next===signature)return;signature=next;const cards=items.map(x=>{const card=make('article');if(x.hasCover){const img=make('img');img.alt='';img.loading='lazy';img.src=coverBase+encodeURIComponent(x.rewardId);img.addEventListener('error',()=>{img.hidden=true;},{once:true});card.append(img);}card.append(make('h2',x.title));if(x.description!==null)card.append(make('p',x.description));card.append(make('strong',x.cost+' virtuális pont'),make('p',(x.remaining===null?'Korlátlan készlet':x.remaining+' elérhető')+' · egyéni várakozás: '+x.cooldownSeconds+' mp'));if(x.available){const p=make('p','A Twitch-chatben: ');p.append(make('code','!bevalt '+x.rewardId));card.append(p);}else card.append(make('p','Jelenleg elfogyott.'));return card;});grid.replaceChildren(...cards);}
 for(const img of grid.querySelectorAll('img')){img.addEventListener('error',()=>{img.hidden=true;},{once:true});if(img.complete&&!img.naturalWidth)img.hidden=true;}
 async function poll(){if(stopped||busy)return;if(document.hidden){timer=setTimeout(poll,30000);return;}busy=true;const c=new AbortController(),timeout=setTimeout(()=>c.abort(),5000);
 try{const r=await fetch(api,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:c.signal});if(!r.ok||stopped)throw Error();const v=await r.json();if(v?.ok!==true||v.data?.pointsKind!=='sanci_virtual'||!Array.isArray(v.data.items)||v.data.items.length<1||v.data.items.length>50||!v.data.items.every(valid)||new Set(v.data.items.map(x=>x.rewardId)).size!==v.data.items.length)throw Error();if(!stopped)render(v.data.items);}catch{clear();}finally{clearTimeout(timeout);busy=false;}if(!stopped)timer=setTimeout(poll,30000);}
 if(!apiPattern.test(api??'')||!coverPattern.test(coverBase??''))clear();else timer=setTimeout(poll,30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stopped&&!busy){clearTimeout(timer);void poll();}});addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);},{once:true});
}
const viewer=document.querySelector('[data-viewer-login]');
if(viewer){
 const path=viewer.dataset.session,check=viewer.querySelector('[data-viewer-check]'),start=viewer.querySelector('[data-viewer-start]'),logout=viewer.querySelector('[data-viewer-logout]'),message=viewer.querySelector('[data-viewer-message]');
 const allowed=/^(?:\/api\/public\/viewer\/twitch\/session|\/creator\/[a-z0-9]+(?:-[a-z0-9]+)*\/viewer-twitch-session)$/u.test(path??"");let busy=false,stopped=false;
 const clear=()=>{logout.hidden=true;start.hidden=false;};
 async function verify(){if(!allowed||busy||stopped||document.hidden)return;busy=true;check.disabled=true;const c=new AbortController(),timer=setTimeout(()=>c.abort(),7000);try{const r=await fetch(path,{credentials:"same-origin",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:c.signal});const v=await r.json();if(stopped||!r.ok||v?.ok!==true||typeof v.authenticated!=="boolean")throw Error();logout.hidden=!v.authenticated;start.hidden=v.authenticated;message.textContent=v.authenticated?"Twitch-azonosítás sikeres.":"Nincs megerősített nézői munkamenet.";}catch{clear();message.textContent="A Twitch-belépés nem ellenőrizhető.";}finally{clearTimeout(timer);busy=false;check.disabled=false;}}
 check.disabled=!allowed;check.onclick=verify;
 // One initial check, never periodic; server verifies only when a valid
 // HttpOnly session cookie exists, and a per-session quota guards repeats.
 if(allowed&&!document.hidden)void verify();
 addEventListener("pagehide",()=>{stopped=true;clear();},{once:true});
}
