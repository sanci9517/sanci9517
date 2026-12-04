const endpoint='/api/public/twitch-videos';
const hosts=new Set(['static-cdn.jtvnw.net','clips-media-assets2.twitch.tv']);
const date=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'short',day:'numeric',timeZone:'Europe/Budapest'});
const duration=value=>{const h=Math.floor(value/3600),m=Math.floor(value%3600/60),s=value%60;return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`};
function safeThumbnail(value){
 if(typeof value!=='string'||value.length>600)return null;
 try{const u=new URL(value);return u.protocol==='https:'&&hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/[A-Za-z0-9_/.%-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname)?u.href:null}catch{return null}
}
function video(value){
 if(!value||typeof value!=='object'||!/^\d{1,32}$/.test(value.id||'')||typeof value.title!=='string'||!value.title.trim()||value.title.length>200||
  typeof value.createdAt!=='string'||!/Z$/.test(value.createdAt)||!Number.isFinite(Date.parse(value.createdAt))||
  !Number.isSafeInteger(value.durationSeconds)||value.durationSeconds<1||value.durationSeconds>172800||
  !Number.isSafeInteger(value.viewCount)||value.viewCount<0)return null;
 return {id:value.id,title:value.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim(),createdAt:value.createdAt,durationSeconds:value.durationSeconds,viewCount:value.viewCount,thumbnail:safeThumbnail(value.thumbnail)};
}
export function mountRecentTwitchVideos(root){
 const doc=root?.ownerDocument,win=doc?.defaultView,status=root?.querySelector('[data-vod-status]'),button=root?.querySelector('[data-vod-load]'),grid=root?.querySelector('[data-vod-grid]');
 if(!doc||!win||!status||!button||!grid||typeof win.fetch!=='function')return ()=>{};
 const create=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text)el.textContent=text;return el};
 let pending=false,disposed=false;
 const load=async()=>{
  if(pending||disposed)return;pending=true;button.disabled=true;status.textContent='A Twitch-archívum betöltése…';
  try{
   const response=await win.fetch(endpoint,{method:'GET',cache:'no-store',credentials:'omit',headers:{'X-Sanci-Video-Feed':'1'},signal:AbortSignal.timeout(10_000)});
   const payload=response.ok?await response.json():null;
   const data=payload?.ok===true?payload.data:null;
   if(disposed)return;
   if(!data||!['ready','stale'].includes(data.state)||!Array.isArray(data.videos)||data.videos.length>6){status.textContent='Most nem sikerült betölteni a korábbi adásokat. Próbáld meg később.';return}
   const videos=data.videos.map(video).filter(Boolean);
   grid.replaceChildren();
   for(const item of videos){
    const card=create('article','twitch-vod-card');
    if(item.thumbnail){const image=create('img','twitch-vod-thumbnail');image.src=item.thumbnail;image.alt='';image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>image.remove(),{once:true});card.append(image)}
    const meta=create('div','twitch-vod-meta');
    const stamp=create('time','twitch-vod-date',date.format(new Date(item.createdAt)));stamp.dateTime=item.createdAt;
    const title=create('h3','twitch-vod-title',item.title);
    const facts=create('p','twitch-vod-facts',`${duration(item.durationSeconds)} · ${new Intl.NumberFormat('hu-HU').format(item.viewCount)} megtekintés`);
    const link=create('a','twitch-vod-link','Adás megnyitása a Twitchen ↗');link.href='https://www.twitch.tv/videos/'+item.id;link.target='_blank';link.rel='noopener noreferrer';
    meta.append(stamp,title,facts,link);card.append(meta);grid.append(card);
   }
   grid.hidden=videos.length===0;
   status.textContent=videos.length?(data.state==='stale'?'A Twitch legutóbb elérhető archívuma.':'A csatorna legutóbbi archív adásai.'):(data.state==='stale'?'A legutóbbi elérhető listában nincs visszanézhető adás.':'Most nincs nyilvánosan visszanézhető adás. Addig nézz bele a kiemelt klipbe.');
   button.textContent='Lista frissítése';
  }catch{if(!disposed)status.textContent='Most nem sikerült betölteni a korábbi adásokat. Próbáld meg később.'}
  finally{pending=false;if(!disposed)button.disabled=false}
 };
 button.hidden=false;
 button.addEventListener('click',load);
 return ()=>{disposed=true;button.removeEventListener('click',load);grid.replaceChildren();grid.hidden=true};
}
