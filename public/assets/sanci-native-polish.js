/* Presentation for the opted-in, editable SANCI blocks. No new source of
 * content: names and destinations stay in the published Page Model. */
import {enhanceSanciJournal} from "./sanci-journal.js?v=2";
import {enhanceSanciHomeNext,linkHomeStarter} from "./sanci-home-next.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1";

import {enhanceSanciClipPlayer} from "./sanci-clip-player.js?v=3";

import {enhanceSanciWatch,dressSanciWatchCards} from "./sanci-watch.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&live-state=v1";

import {mountRecentTwitchClips} from "./sanci-recent-clips.js?v=2";

import {enhanceSanciCommunity,enhanceSanciPartnerBrief} from "./sanci-community.js?v=2";

import {mountScheduleSpotlight} from "./sanci-schedule-spotlight.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1";

const scopes={
 home:'SANCI DARK DEPTH · Főoldal',
 twitch:'SANCI DARK DEPTH · Twitch',
 tiktok:'SANCI DARK DEPTH · TikTok',
 youtube:'SANCI DARK DEPTH · YouTube',
 about:'SANCI DARK DEPTH · Rólam',
 community:'SANCI DARK DEPTH · Közösség',
 schedule:'SANCI DARK DEPTH · Adásrend',
 partnerek:'SANCI DARK DEPTH · Partnerek',
 hirek:'SANCI DARK DEPTH · Napló',
 'naplo-harom-fortnite-kor':'SANCI DARK DEPTH · Jegyzet · Fortnite',
 'naplo-hearthstone-elso-korok':'SANCI DARK DEPTH · Jegyzet · Hearthstone',
 'naplo-egyetlen-jelenet':'SANCI DARK DEPTH · Jegyzet · Klipvágás',
 'naplo-fortnite-duo-kommunikacio':'SANCI DARK DEPTH · Fortnite duó',
 'naplo-stream-inditas-elott':'SANCI DARK DEPTH · Streamindítás',
 'naplo-fortnite-rotacio':'SANCI DARK DEPTH · Fortnite rotáció',
 'naplo-adasbol-klip':'SANCI DARK DEPTH · Adásjegyzet',
 contact:'SANCI V4 | Kapcsolat',
 merch:'SANCI V4 | Merch'
};
const supporting=new Set(['about','community','schedule','partnerek','hirek','contact','merch']);
const articleRoutes=new Set(['naplo-harom-fortnite-kor','naplo-hearthstone-elso-korok','naplo-egyetlen-jelenet','naplo-fortnite-duo-kommunikacio','naplo-stream-inditas-elott','naplo-fortnite-rotacio','naplo-adasbol-klip']);
const names={
 'Három önálló bejegyzés':'journal-grid','Új a Naplóban':'journal-fresh-grid',
 'Fortnite duó · friss írás':'journal-card','Streamindítás · friss írás':'journal-card',
 'Három kör, egyetlen cél · kártya':'journal-card',
 'Hearthstone: ne a paklit cseréld le először · kártya':'journal-card',
 'Mitől működik egy rövid klip? · kártya':'journal-card',
 'Fortnite rotáció · friss írás':'journal-card','Adásjegyzet · friss írás':'journal-card',
 'Vidd magaddal':'story-note',
 'Rólam · két rövid fejezet':'profile-grid','Rólam · következő lépések':'profile-actions',
 'Discord · közösségi nyitókép':'lobby-grid','Közösségi hangulatkép':'lobby-image','Közösség · gyakori kérdések':'lobby-faq',
 'Szerkeszthető heti adásnaptár':'schedule-board','Korábbi adások és csatornamenetrend':'schedule-replay',
 'Együttműködési formák':'partner-grid','Mit küldj az első üzenetben?':'partner-brief',
 'Kapcsolati útvonalak':'contact-grid','A márka a képernyőn túl':'merch-hero',

 'Dark Depth · filmes nyitókép':'hero','Nyitócím és gombok':'hero-copy','Kiemelt belépők':'hero-actions',
 'Hol találsz meg?':'channel-section','Külön platformok':'channels','Közösségi belépő':'community',
 'Twitch · élő adások':'platform-head','Twitch-klipválogatás':'clips',
 'Két külön Fortnite-klip':'clip-grid','Twitch-archívum':'archive','Twitch · saját klipfájlok':'clip-sources',
 'TikTok · szerkeszthető fejléc':'tiktok-grid','TikTok · profil':'platform-head','Álló formátum · látvány':'tiktok-art','Álló formátum címke':'tiktok-caption',
 'YouTube · fejléc':'platform-head','Válassz videótípust':'youtube-deck','Megnyitás a YouTube-on':'youtube-actions'
};
const clipArt=new Map([
 ['https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa','clip-victory.webp'],
 ['https://www.twitch.tv/sanci9517/clip/TenaciousCooperativeLatteOptimizePrime-PjGofm09MWKCo9t7','clip-slow.webp']
]);
const watchMedia=new Map([
 ['clip-victory.webp',{name:'Twitch klipfájl · Victory',url:'/media/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc'}],
 ['clip-slow.webp',{name:'Twitch klipfájl · Slow',url:'/media/7a22dfd9-53e4-4f52-ae67-d53049dffe7e'}],
]);
export function isSanciClipSource(node){
 return node?.type==='video'&&[...watchMedia.values()].some(entry=>
  entry.name===node.name&&entry.url==='/media/'+node.props?.assetId);
}
const primary=new Set(['Twitch-adások','Megnézem a Twitch-csatornát','Megnézem a TikTok-profilt','Csatlakozom a Discordhoz','Ilyen egy adás','Kapcsolat']);
const youtubeNames=['Videók','Shorts','Teljes adások'];
const youtubePaths=['/videos','/shorts','/streams'].map(path=>'https://www.youtube.com/@sanci9517vod'+path);
const active=new WeakMap();
const journalSelections=new WeakMap();

export function editionPageForSanciSlug(slug){
 if(articleRoutes.has(slug))return 'article';
 return Object.hasOwn(scopes,slug)?slug:'';
}
const homeStarterRoles=new Map([
 ['Kezdd itt · válogatás','starter'],
 ['Kezdd itt · cím','starter-intro'],
 ['Kezdd itt · két ajánló','starter-grid'],
 ['Kezdd itt · valódi Twitch-klip','starter-clip'],
 ['Kezdd itt · Napló-írás','starter-story']
]);
export function roleForSanciNode(node,slug=''){
 if(node?.type!=='section'||typeof node.name!=='string')return '';
 if(slug==='home'&&homeStarterRoles.has(node.name))return homeStarterRoles.get(node.name);
 if((supporting.has(slug)||articleRoutes.has(slug))&&
    (node.name.endsWith(' · fejléc')||(slug==='contact'&&node.name.startsWith('Oldalfej · '))))return 'edition-intro';
 if(articleRoutes.has(slug)&&node.name==='Kapcsolódó olvasnivaló')return 'story-related';
 if(articleRoutes.has(slug)&&/^Cikkszakasz [1-9]$/.test(node.name))return 'story-section';
 if(['Twitch · külön oldal','TikTok · külön oldal','YouTube · külön oldal'].includes(node.name))return 'channel';
 if(['Fortnite: Victory','Fortnite: Slow'].includes(node.name))return 'clip';
 return Object.hasOwn(names,node.name)?names[node.name]:'';
}
export function matchSanciYouTubeTabs(titles,urls){
 return titles.length===3&&urls.length===3&&titles.every((t,i)=>t===youtubeNames[i])
   &&youtubePaths.every(url=>urls.includes(url));
}
function syncYouTube(root){
 const bar=root.querySelector('[data-dd-role="youtube-deck"] [role="tablist"]');
 const row=root.querySelector('[data-dd-role="youtube-actions"]');
 if(!bar||!row||typeof MutationObserver!=='function')return null;
 const tabs=[...bar.querySelectorAll('[role="tab"]')],links=[...row.querySelectorAll('a[href]')];
 if(!matchSanciYouTubeTabs(tabs.map(t=>t.textContent.trim()),links.map(a=>a.getAttribute('href'))))return null;
 const byIndex=youtubePaths.map(url=>links.find(a=>a.getAttribute('href')===url));
 const apply=()=>{
  const selected=tabs.findIndex(t=>t.getAttribute('aria-selected')==='true');
  byIndex.forEach((a,i)=>a.toggleAttribute('data-dd-inactive',selected>=0&&i!==selected));
 };
 const observer=new MutationObserver(apply);
 observer.observe(bar,{subtree:true,attributes:true,attributeFilter:['aria-selected']});
 apply();
 return ()=>{observer.disconnect();byIndex.forEach(a=>a.removeAttribute('data-dd-inactive'))};
}
// A confirmed empty week has a known, site-curated Twitch clip as a next step.
export function appendSanciSchedulePick(host){
 if(!host?.closest('[data-dd-root="schedule"] [data-dd-role="schedule-board"]'))return false;
 const week=host.querySelector('.sanci-week-calendar[data-schedule-week-state="empty"]');
 if(!week||week.querySelector('.dd-schedule-pick'))return false;
 const doc=host.ownerDocument;
 const link=doc.createElement('a');
 link.className='dd-schedule-pick';
 link.href='https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa';
 const image=doc.createElement('img');
 image.alt='';image.src='/assets/sanci-depth/'+clipArt.get(link.getAttribute('href'));
 image.width=480;image.height=270;image.loading='lazy';image.decoding='async';
 const text=doc.createElement('span');text.className='dd-schedule-pick-copy';
 const eyebrow=doc.createElement('small');eyebrow.textContent='ADDIG IS · TWITCH-KLIP · 0:06';
 const title=doc.createElement('strong');title.textContent='A győztes pillanat';
 const action=doc.createElement('span');action.className='dd-schedule-pick-action';action.textContent='Klip megnyitása a Twitchen';
 text.append(eyebrow,title,action);link.append(image,text);week.append(link);
 return true;
}
export function decorateSanciNative(canvas,page,{slug,enabled=false}={}){
 active.get(canvas)?.();
 active.delete(canvas);
 const body=canvas?.ownerDocument?.body;
 if(body)delete body.dataset.sanciNativePage;
 if(!enabled||!body||body.dataset.sanciShell!=='1'||!Object.hasOwn(scopes,slug)||!page?.nodes)return false;
 const elements=new Map([...canvas.querySelectorAll('[data-node-id]')].map(e=>[e.dataset.nodeId,e]));
 const model=Object.values(page.nodes).find(n=>n.type==='section'&&n.name===scopes[slug]&&elements.has(n.id));
 const root=model&&elements.get(model.id);
 if(!root)return false;
 const kind=editionPageForSanciSlug(slug);
 root.dataset.ddRoot=kind;
 body.dataset.sanciNativePage=kind;
 const mark=n=>{
  if(!n)return;
  const el=elements.get(n.id);
  if(!el)return;
  const role=roleForSanciNode(n,slug);
  if(role)el.dataset.ddRole=role;
  if(n.type==='button'&&el.tagName==='A')el.dataset.ddButton=primary.has(n.name)?'primary':'secondary';
  for(const id of n.children||[])mark(page.nodes[id]);
 };
 mark(model);
 if(slug==='community')enhanceSanciCommunity(root);
 if(slug==='partnerek')enhanceSanciPartnerBrief(root);
 const clips=[];
 if(slug==='schedule'){
  for(const host of root.querySelectorAll('[data-schedule-week-node]'))appendSanciSchedulePick(host);
  const release=mountScheduleSpotlight(root);
  if(release)active.set(canvas,release);
 }
 if(slug==='home'){
  const actions=root.querySelector('[data-dd-role="hero-actions"]');
  const release=enhanceSanciHomeNext(actions);
  if(release)active.set(canvas,release);
  const starter=root.querySelector('[data-dd-role="starter"] [data-dd-role="starter-clip"]');
  const starterLinks=starter?.querySelectorAll('a[href]');
  const starterArt=starterLinks?.length===1&&clipArt.get(starterLinks[0].getAttribute('href'));
  if(starterArt){
   const image=canvas.ownerDocument.createElement('img');
   image.className='dd-starter-thumb';image.alt='';image.src='/assets/sanci-depth/'+starterArt;
   image.width=480;image.height=270;image.loading='lazy';image.decoding='async';
   starter.prepend(image);
   linkHomeStarter(actions,starter);
   clips.push({link:starterLinks[0],title:starter.querySelector("h3")?.textContent.trim(),media:watchMedia.get(starterArt)?.url});
  }
  const hero=root.querySelector('[data-dd-role="hero"]');
  const signature=canvas.ownerDocument.querySelector('.site-header .sanci-public-signature svg');
  if(hero&&signature){
   const mark=canvas.ownerDocument.createElement('span');
   mark.className='dd-hero-signature';mark.setAttribute('aria-hidden','true');
   mark.append(signature.cloneNode(true));hero.append(mark);
  }
  const title=root.querySelector('[data-dd-role="hero-copy"] h1');
  if(title?.textContent.trim()==='Egy kör még.'&&title.childElementCount===0){
   const last=canvas.ownerDocument.createElement('span');
   last.textContent='még.';
   last.className='dd-title-accent';
   title.replaceChildren('Egy kör ',last);
  }
 }
 if(slug==='hirek'){
  for(const card of root.querySelectorAll('[data-dd-role="journal-card"]')){
   const links=card.querySelectorAll('a[href]');
   const target=links.length===1?links[0].getAttribute('href'):'';
   if(target?.startsWith('/p/')&&articleRoutes.has(target.slice(3)))card.dataset.ddOpenCard='1';
  }
  const selection=journalSelections.get(canvas)||{topic:'all'};
  journalSelections.set(canvas,selection);
  const release=enhanceSanciJournal(root,selection);
  if(release)active.set(canvas,release);
 }
 if(slug==='twitch')for(const card of root.querySelectorAll('[data-dd-role="clip"]')){
  const link=card.querySelector('a[href]');
  const file=link&&clipArt.get(link.getAttribute('href'));
  if(!file)continue;
  if(card.querySelectorAll('a[href]').length===1){
   card.dataset.ddOpenCard='1';
   const expected=watchMedia.get(file);
   const source=expected&&Object.values(page.nodes).find(n=>n.name===expected.name&&n.type==='video'&&
    '/media/'+n.props?.assetId===expected.url&&elements.get(n.id)?.closest('[data-dd-role="clip-sources"]'));
   clips.push({link,title:card.querySelector("h2,h3")?.textContent.trim(),media:source&&expected.url});
  }
  const img=canvas.ownerDocument.createElement('img');
  img.className='dd-clip-thumb'; img.src='/assets/sanci-depth/'+file; img.alt='';
  img.width=480; img.height=270; img.loading='lazy'; img.decoding='async';
  card.prepend(img);
 }
 if(slug==='twitch'){
  const statusRelease=enhanceSanciWatch(root);
  const feedRelease=mountRecentTwitchClips(root);
  if(statusRelease||feedRelease)active.set(canvas,()=>{statusRelease?.();feedRelease?.()});
  dressSanciWatchCards(root);
  if(clips.length===watchMedia.size&&clips.every(c=>c.media)){
   const sources=root.querySelectorAll('[data-dd-role="clip-sources"]');
   if(sources.length===1){
    const source=sources[0];
    source.hidden=true;
    const wrapper=Object.values(page.nodes).find(n=>n.name==='SANCI · Saját Fortnite-klipfájlok – saját blokk'&&
     n.children?.length===1&&elements.get(n.children[0])===source);
    if(wrapper){const el=elements.get(wrapper.id);if(el){el.dataset.ddRole='clip-sources';el.hidden=true}}
   }
  }
 }
 const clipRelease=enhanceSanciClipPlayer(root,clips);
 if(clipRelease){
  const previous=active.get(canvas);
  active.set(canvas,()=>{clipRelease();previous?.()});
 }
 if(slug==='youtube'){
  const release=syncYouTube(root);
  if(release)active.set(canvas,release);
 }
 return true;
}
