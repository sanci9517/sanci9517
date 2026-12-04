import {enhanceSanciClipPlayer,sanciClipEmbed} from './sanci-clip-player.js?v=3';

const endpoint='/api/public/twitch-clips';
const day=new Intl.DateTimeFormat('hu-HU',{month:'short',day:'numeric',timeZone:'Europe/Budapest'});
const cdn=new Set(['clips-media-assets2.twitch.tv','static-cdn.jtvnw.net']);
const dataForPage=new WeakMap();

function safeThumbnail(value){
 if(typeof value!=='string'||value.length>500)return null;
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&cdn.has(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&
   /\.(?:png|jpe?g|webp)$/i.test(url.pathname)?url.href:null;
 }catch{return null}
}
function validClip(x){
 if(!x||typeof x.title!=='string'||!x.title.trim()||x.title.length>200||
  typeof x.createdAt!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(x.createdAt)||!Number.isFinite(Date.parse(x.createdAt))||
  !sanciClipEmbed(x.url,'example.com')||typeof x.duration!=='number'||!(x.duration>0&&x.duration<=180))return null;
 return {...x,thumbnail:safeThumbnail(x.thumbnail)};
}
const duration=d=>Math.floor(d/60)+':'+String(Math.floor(d%60)).padStart(2,'0');
export function mountRecentTwitchClips(root){
 const doc=root.ownerDocument,win=doc.defaultView;
 const anchor=root.querySelector('[data-dd-role="clips"]');
 if(!anchor||!win||typeof win.fetch!=='function')return;
 const create=(tag,cls,label)=>{
  const el=doc.createElement(tag);el.className=cls;
  if(label)el.textContent=label;
  return el;
 };
 const aside=create('section','dd-recent-clips');
 aside.setAttribute('aria-labelledby','sanci-recent-clips-title');
 const top=create('div','dd-recent-head');
 const copy=create('div','dd-recent-copy');
 const title=create('h2','dd-recent-title','Friss klipek');
 title.id='sanci-recent-clips-title';
 copy.append(create('p','dd-recent-kicker','A TWITCHRŐL'),title);
 const all=create('a','dd-recent-archive','Összes klip a Twitchen ↗');
 all.href='https://www.twitch.tv/sanci9517/clips';
 top.append(copy,all);
 const result=create('p','dd-recent-state','Klipek betöltése…');result.setAttribute('role','status');
 const grid=create('div','dd-recent-grid');grid.hidden=true;
 aside.append(top,result,grid);anchor.after(aside);
 let stop=false,clipRelease;
 let data=dataForPage.get(doc);
 if(!data||Date.now()-data.at>60_000){
  const promise=win.fetch(endpoint,{cache:'no-store',credentials:'omit',
   headers:{'X-Sanci-Clip-Feed':'1'},signal:AbortSignal.timeout(10_000)})
   .then(r=>r.ok?r.json():null).then(r=>r?.ok===true?r.data:null).catch(()=>null);
  data={at:Date.now(),promise};dataForPage.set(doc,data);
 }
 data.promise.then(payload=>{
  if(stop||!aside.isConnected)return;
  if(!payload||!['ready','stale'].includes(payload.state)||payload.windowDays!==180||!Array.isArray(payload.clips)){
   result.textContent='Most nem sikerült frissíteni a kliplistát. A válogatás fent továbbra is megnézhető.';
   return;
  }
  const clips=payload.clips.slice(0,3).map(validClip).filter(Boolean);
  if(!clips.length){
   result.textContent=payload.state==='stale'?'Az utolsó ellenőrzésnél nem volt új klip a listán.':'Az elmúlt 180 napban nincs másik klip a kiemelteken kívül.';
   return;
  }
  result.textContent=payload.state==='stale'?'A legutóbb elérhető válogatás.':'A Twitch legújabb klipjei az elmúlt 180 napból.';
  const entries=[];
  for(const clip of clips){
   const upper=create('div','dd-recent-card-image');
   if(clip.thumbnail){
    const poster=create('img','dd-recent-poster');poster.src=clip.thumbnail;poster.alt='';
    poster.loading='lazy';poster.decoding='async';poster.referrerPolicy='no-referrer';
    poster.addEventListener('error',()=>poster.remove(),{once:true});upper.append(poster);
   }
   const time=create('span','dd-recent-duration',duration(clip.duration));upper.append(time);
   const meta=create('div','dd-recent-card-copy');
   const date=create('time','dd-recent-date',day.format(new Date(clip.createdAt)));date.dateTime=clip.createdAt;
   const name=create('strong','dd-recent-card-title',clip.title);meta.append(date,name);
   // The existing dialog helper decorates the small action label, not the
   // card's image/title. The article itself contains only this one link.
   const action=create('a','dd-recent-action','Megnyitás a Twitchen ↗');action.href=clip.url;
   const card=create('article','dd-recent-card');
   card.append(upper,meta,action);grid.append(card);
   entries.push({link:action,title:clip.title});
  }
  grid.hidden=false;
  clipRelease=enhanceSanciClipPlayer(aside,entries,{dialogTitleId:'sanci-recent-clip-player-title'});
 });
 return ()=>{stop=true;clipRelease?.();aside.remove()};
}
