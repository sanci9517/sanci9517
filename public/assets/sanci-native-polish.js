/* Presentation for the opted-in, editable SANCI blocks. No new source of
 * content: names and destinations stay in the published Page Model. */
const scopes={
 home:'SANCI DARK DEPTH · Főoldal',
 twitch:'SANCI DARK DEPTH · Twitch',
 tiktok:'SANCI DARK DEPTH · TikTok',
 youtube:'SANCI DARK DEPTH · YouTube'
};
const names={
 'Dark Depth · filmes nyitókép':'hero','Nyitócím és gombok':'hero-copy','Kiemelt belépők':'hero-actions',
 'Hol találsz meg?':'channel-section','Külön platformok':'channels','Közösségi belépő':'community',
 'Twitch · élő adások':'platform-head','Twitch-klipválogatás':'clips',
 'Két külön Fortnite-klip':'clip-grid','Twitch-archívum':'archive',
 'TikTok · szerkeszthető fejléc':'tiktok-grid','TikTok · profil':'platform-head','Álló formátum · látvány':'tiktok-art','Álló formátum címke':'tiktok-caption',
 'YouTube · fejléc':'platform-head','Válassz videótípust':'youtube-deck','Megnyitás a YouTube-on':'youtube-actions'
};
const clipArt=new Map([
 ['https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa','clip-victory.webp'],
 ['https://www.twitch.tv/sanci9517/clip/TenaciousCooperativeLatteOptimizePrime-PjGofm09MWKCo9t7','clip-slow.webp']
]);
const primary=new Set(['Twitch-adások','Megnézem a Twitch-csatornát','Megnézem a TikTok-profilt']);
const youtubeNames=['Videók','Shorts','Teljes adások'];
const youtubePaths=['/videos','/shorts','/streams'].map(path=>'https://www.youtube.com/@sanci9517vod'+path);
const active=new WeakMap();

export function roleForSanciNode(node){
 if(node?.type!=='section')return '';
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
 root.dataset.ddRoot=slug;
 body.dataset.sanciNativePage=slug;
 const mark=n=>{
  if(!n)return;
  const el=elements.get(n.id);
  if(!el)return;
  const role=roleForSanciNode(n);
  if(role)el.dataset.ddRole=role;
  if(n.type==='button'&&el.tagName==='A')el.dataset.ddButton=primary.has(n.name)?'primary':'secondary';
  for(const id of n.children||[])mark(page.nodes[id]);
 };
 mark(model);
 if(slug==='home'){
  const title=root.querySelector('[data-dd-role="hero-copy"] h1');
  if(title?.textContent.trim()==='Egy kör még.'&&title.childElementCount===0){
   const last=canvas.ownerDocument.createElement('span');
   last.textContent='még.';
   last.className='dd-title-accent';
   title.replaceChildren('Egy kör ',last);
  }
 }
 if(slug==='twitch')for(const card of root.querySelectorAll('[data-dd-role="clip"]')){
  const link=card.querySelector('a[href]');
  const file=link&&clipArt.get(link.getAttribute('href'));
  if(!file)continue;
  const img=canvas.ownerDocument.createElement('img');
  img.className='dd-clip-thumb'; img.src='/assets/sanci-depth/'+file; img.alt='';
  img.width=480; img.height=270; img.loading='lazy'; img.decoding='async';
  card.prepend(img);
 }
 if(slug==='youtube'){
  const release=syncYouTube(root);
  if(release)active.set(canvas,release);
 }
 return true;
}
