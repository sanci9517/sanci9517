import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roleForSanciNode,matchSanciYouTubeTabs,editionPageForSanciSlug} from '../public/assets/sanci-native-polish.js';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only recognised editorial sections receive roles',()=>{
 assert.equal(roleForSanciNode({name:'Dark Depth · filmes nyitókép',type:'section'}),'hero');
 assert.equal(roleForSanciNode({name:'Dark Depth · filmes nyitókép',type:'text'}),'');
 assert.equal(roleForSanciNode({name:'constructor',type:'section'}),'');
 assert.equal(roleForSanciNode({name:'Unrelated section',type:'section'}),'');
});
test('YouTube tabs enhance only the verified three links and exact authored tabs',()=>{
 const tabs=['Videók','Shorts','Teljes adások'];
 const urls=['/videos','/shorts','/streams'].map(p=>'https://www.youtube.com/@sanci9517vod'+p);
 assert.equal(matchSanciYouTubeTabs(tabs,urls),true);
 assert.equal(matchSanciYouTubeTabs(tabs,urls.slice().reverse()),true);
 assert.equal(matchSanciYouTubeTabs(tabs,[urls[0],urls[0],urls[2]]),false);
 assert.equal(matchSanciYouTubeTabs(tabs,[...urls,'https://example.test/']),false);
 assert.equal(matchSanciYouTubeTabs(['Shorts','Videók','Teljes adások'],urls),false);
});
test('polish is published-only, has static fallbacks, and respects motion preference',()=>{
 const renderer=get('public/assets/page-renderer.js'),css=get('public/assets/sanci-native-polish.css');
 assert.match(renderer,/decorateSanciNative\(canvas,page,\{slug,enabled:!preview&&document.body.dataset.sanciShell==='1'\}\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/a\[data-dd-inactive\]/);
 assert.match(get('public/visual-page.html'),/page-renderer\.js\?v=20261225-res013-authorized-font-fallback-v1&private-draft-media=v2&visitor-compare=v3&creator-layout=v1&twitch-adaptive=v7;brand=17/);
});

test('supporting pages opt in individually and article roles do not spill onto other routes',()=>{
 assert.equal(editionPageForSanciSlug('hirek'),'hirek');
 assert.equal(editionPageForSanciSlug('naplo-harom-fortnite-kor'),'article');
 assert.equal(editionPageForSanciSlug('naplo-made-up'),'');
 assert.equal(editionPageForSanciSlug('naplo-fortnite-duo-kommunikacio'),'article');
 assert.equal(editionPageForSanciSlug('naplo-stream-inditas-elott'),'article');
 assert.equal(roleForSanciNode({type:'section',name:'Fortnite duó · friss írás'},'hirek'),'journal-card');
 assert.equal(roleForSanciNode({type:'section',name:'Cikkszakasz 1'},'naplo-harom-fortnite-kor'),'story-section');
 assert.equal(roleForSanciNode({type:'section',name:'Cikkszakasz 1'},'tiktok'),'');
 assert.equal(roleForSanciNode({type:'section',name:'Adásrend. · fejléc'},'schedule'),'edition-intro');
});

test('Napló filter metadata is an exact allowlist of public article destinations',async()=>{
 const {journalTopicForPath}=await import('../public/assets/sanci-journal.js');
 assert.equal(journalTopicForPath('/p/naplo-fortnite-duo-kommunikacio'),'games');
 assert.equal(journalTopicForPath('/p/naplo-hearthstone-elso-korok/'),'games');
 assert.equal(journalTopicForPath('/p/naplo-stream-inditas-elott'),'studio');
 for(const path of [undefined,'https://other.example/p/naplo-stream-inditas-elott','/p/naplo-ismeretlen','/p/hirek','/p/naplo-egyetlen-jelenet?preview=1']){
  assert.equal(journalTopicForPath(path),'');
 }
 assert.match(get('public/assets/sanci-edition.css'),/\[data-dd-role\^="journal-"\]\[hidden\]\{display:none!important\}/);
});

test('new native journal articles reuse the dark reading layout and scoped related links',async()=>{
 const {journalTopicForPath}=await import('../public/assets/sanci-journal.js');
 assert.equal(editionPageForSanciSlug('naplo-fortnite-rotacio'),'article');
 assert.equal(editionPageForSanciSlug('naplo-adasbol-klip'),'article');
 assert.equal(journalTopicForPath('/p/naplo-fortnite-rotacio'),'games');
 assert.equal(journalTopicForPath('/p/naplo-adasbol-klip'),'studio');
 const panel={type:'section',name:'Kapcsolódó olvasnivaló'};
 assert.equal(roleForSanciNode(panel,'naplo-adasbol-klip'),'story-related');
 assert.equal(roleForSanciNode(panel,'youtube'),'');
});

test('the starting recommendations only style the opt-in home sections, with static reduced-motion content',()=>{
 const node={type:'section',name:'Kezdd itt · valódi Twitch-klip'};
 assert.equal(roleForSanciNode(node,'home'),'starter-clip');
 assert.equal(roleForSanciNode(node,'twitch'),'');
 assert.equal(roleForSanciNode({...node,type:'text'},'home'),'');
 const css=get('public/assets/sanci-edition.css');
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{[\s\S]*?animation-timeline:view\(\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\[data-dd-root="home"\][^\n]*animation:none!important/);
});

test('home stream caption uses Budapest local time and never shows stale or cancelled events',async()=>{
 const {sanciNextStreamCaption}=await import('../public/assets/sanci-home-next.js');
 const event={startsAt:'2026-12-05T13:00',title:'Szombati Fortnite-adás',status:'scheduled'};
 const now=Date.parse('2026-12-03T11:29:00Z');
 const caption=sanciNextStreamCaption(event,now);
 assert.equal(new Date(caption.start).toISOString(),'2026-12-05T12:00:00.000Z');
 assert.match(caption.date,/szombat.*13:00/);
 assert.equal(caption.title,event.title);
 assert.equal(sanciNextStreamCaption(event,caption.start),null);
 assert.equal(sanciNextStreamCaption({...event,status:'cancelled'},now),null);
 assert.equal(sanciNextStreamCaption({...event,status:'live'},now),null);
 assert.equal(sanciNextStreamCaption({...event,startsAt:'invalid'},now),null);
 assert.equal(sanciNextStreamCaption({...event,title:' '},now),null);
});

test('cinematic treatment is scoped to the authored public home and uses a local illustration',()=>{
 const css=get('public/assets/sanci-cinematic.css');
 assert.match(get('public/visual-page.html'),/\/assets\/sanci-cinematic\.css\?v=1/);
 assert.match(css,/body\[data-sanci-native-page="home"\]/);
 assert.match(css,/\[data-dd-root="home"\].*\[data-dd-role="starter-story"\]::before/);
 assert.match(css,/url\("\/assets\/sanci-depth\/duo-route\.svg\?v=1"\)/);
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{[\s\S]+animation:sanci-cinematic-line/);
 assert.doesNotMatch(get('public/assets/sanci-depth/duo-route.svg'),/<script|<image|href=|onload=/i);
});

test('Twitch studio styling is public-page scoped and does not invent a status source',()=>{
 const css=get('public/assets/sanci-twitch-studio.css');
 assert.match(get('public/visual-page.html'),/\/assets\/sanci-twitch-studio\.css\?v=5/);
 assert.match(css,/\[data-dd-root="twitch"\].*\[data-dd-role="clip"\].*:has\(\.dd-clip-thumb\)/);
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{[\s\S]+\.dd-clip-thumb\{transition:/);
 assert.doesNotMatch(css,/data-creator-live-state|<iframe|url\(/);
});

test('a passive Twitch badge uses only a fresh observation, without turning a failed lookup into offline',async()=>{
 const {watchStatus}=await import('../public/assets/sanci-watch.js');
 const now=Date.now(),observedAt=new Date(now-300).toISOString();
 assert.equal(watchStatus({state:'fresh',streamStatus:'live',observedAt},now).state,'live');
 assert.equal(watchStatus({state:'fresh',streamStatus:'not_listed',observedAt},now).state,'offline');
 assert.equal(watchStatus({state:'stale',streamStatus:'live',observedAt},now).state,'unknown');
 assert.equal(watchStatus({state:'fresh',streamStatus:'live',observedAt},now+31_000).state,'unknown');
 assert.equal(watchStatus(null,now).state,'unknown');
});


test('only the two exact published media references can become inert player sources',async()=>{
 const {isSanciClipSource}=await import('../public/assets/sanci-native-polish.js');
 const n={type:'video',name:'Twitch klipfájl · Victory',props:{assetId:'7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc'}};
 assert.equal(isSanciClipSource(n),true);
 assert.equal(isSanciClipSource({...n,name:'Another clip'}),false);
 assert.equal(isSanciClipSource({...n,props:{assetId:'7a22dfd9-53e4-4f52-ae67-d53049dffe7e'}}),false);
 assert.equal(isSanciClipSource({...n,type:'image'}),false);
 const renderer=get('public/assets/page-renderer.js');
 assert.match(renderer,/dataset\.sanciShell==='1'&&location\.pathname/);
 assert.match(renderer,/get\('preview'\)!=='1'&&isSanciClipSource\(n\)/);
});
