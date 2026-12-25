// The previous and next public routes must belong to the same Creator.
// A short-lived same-tab handoff is needed when Referrer-Policy:no-referrer
// removes navigation.activation.from. No query strings or private identifiers.
(()=>{
 const scope=document.querySelector('meta[name="creator-page-transition-scope"]')?.content;
 if(!scope||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(scope))return;
 const key='creator-public-nav-handoff-v1',reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const publicPath=value=>{if(typeof value!=='string'||!value)return null;try{const u=new URL(value,location.origin);if(u.origin!==location.origin||u.search||u.hash)return null;const p=u.pathname.split('/');return p.length>=2&&p.length<=3&&p[0]===''&&p[1]===scope&&(p.length===2||/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(p[2]))?u.pathname:null}catch{return null}};
 const clear=()=>{try{sessionStorage.removeItem(key)}catch{}};
 const get=()=>{try{const value=JSON.parse(sessionStorage.getItem(key)||'null');clear();return value}catch{clear();return null}};
 function skip(event){try{event.viewTransition?.skipTransition()}catch{}}
 addEventListener('pageswap',event=>{
  clear();
  if(!event.viewTransition)return;
  const from=publicPath(location.href),to=publicPath(event.activation?.entry?.url);
  if(reduced()||!from||!to||from===to||!document.getElementById('creator-published-menu'))return skip(event);
  try{sessionStorage.setItem(key,JSON.stringify({scope,from,to,at:Date.now()}))}catch{}
 });
 addEventListener('pagereveal',event=>{
  const record=get();
  if(!event.viewTransition)return;
  const to=publicPath(location.href),from=publicPath(globalThis.navigation?.activation?.from?.url);
  const recent=record&&record.scope===scope&&record.to===to&&publicPath(record.from)===record.from&&record.from!==to&&Number.isFinite(record.at)&&Date.now()-record.at>=0&&Date.now()-record.at<=5000;
  if(reduced()||!to||!document.getElementById('creator-published-menu')||(!from&&!recent)||(from&&from===to))skip(event);
 });
})();
