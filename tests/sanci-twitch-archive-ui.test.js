import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountRecentTwitchVideos} from '../public/assets/sanci-twitch-videos.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only Twitch has spaced archive shortcuts, a useful prefetch message and a real clips anchor',()=>{
 const html=read('public/_sanci-v3-pages/twitch.page');
 const nav=html.match(/<nav class="lab-links twitch-archive-links".*?<\/nav>/s)[0];
 assert.match(nav,/href="#korabbi-adasok">Korábbi adások/);
 assert.match(nav,/href="https:\/\/www\.twitch\.tv\/sanci9517\/clips">Összes Twitch-klip/);
 for(const id of ['korabbi-adasok','kiemelt-klip'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(html,/data-vod-load(?:="")? hidden/);
 assert.match(html,/href="#kiemelt-klip">Megnézem a kiemelt klipet/);
 assert.match(html,/<noscript>.*?www\.twitch\.tv\/sanci9517\/videos/s);
 assert.doesNotMatch(read('public/_sanci-v3-pages/home.page'),/twitch-archive\.css/);
});

test('empty, stale empty and unavailable archives give distinct copy with no automatic fetch',async()=>{
 for(const [state,prefix] of [
  ['ready','Most nincs nyilvánosan visszanézhető adás.'],
  ['stale','A legutóbbi elérhető listában nincs visszanézhető adás.'],
  ['unavailable','Most nem sikerült betölteni a korábbi adásokat.'],
 ]){
  let requests=0,click;
  const status={},button={hidden:true,addEventListener:(name,fn)=>{click=fn},removeEventListener(){}},grid={hidden:true,replaceChildren(){}};
  const root={ownerDocument:{defaultView:{fetch:async(url,options)=>{
   requests++;assert.equal(url,'/api/public/twitch-videos');assert.equal(options.credentials,'omit');
   return {ok:true,json:async()=>({ok:true,data:{state,videos:[]}})};
  }}},querySelector:selector=>({'[data-vod-status]':status,'[data-vod-load]':button,'[data-vod-grid]':grid})[selector]};
  const unmount=mountRecentTwitchVideos(root);
  assert.equal(requests,0);assert.equal(button.hidden,false);
  await click();
  assert.ok(status.textContent.startsWith(prefix),status.textContent);
  assert.equal(requests,1);assert.equal(grid.hidden,true);assert.equal(button.disabled,false);
  unmount();
 }
});
