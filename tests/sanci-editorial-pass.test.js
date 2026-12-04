import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as file} from 'node:fs';
import vm from 'node:vm';
const read=p=>file(new URL('../'+p,import.meta.url),'utf8');
const page=p=>read('public/_sanci-v3-pages/'+p+'.page');
test('home separates three direct channels from future highlights, with a pausable sponsor strip',()=>{
 const home=page('home');
 const channels=home.match(/<nav class="pass-channels".*?<\/nav>/s)[0];
 assert.match(channels,/www\.twitch\.tv\/sanci9517/);assert.match(channels,/www\.youtube\.com\/@sanci9517vod/);
 assert.match(channels,/www\.tiktok\.com\/@sanci9517twitch/);
 assert.match(home,/Sáv megállítása/);
 assert.doesNotMatch(page('shop'),/editorial-pass/);
 assert.doesNotMatch(page('kapcsolat'),/editorial-pass/);
 assert.match(page('rolam'),/<details class="pass-hood">\s*<summary>/);
 assert.doesNotMatch(page('rolam'),/merch-tease/);
});
test('Twitch embed does not load without a click and falls back on narrow screens',()=>{
 const src=read('public/assets/sanci-v3/twitch-stage.js'), kids=[];
 const btn={hidden:true,addEventListener:(k,fn)=>btn.click=fn,setAttribute:(_,v)=>btn.expanded=v};
 const frames={hidden:true,append:(...args)=>kids.push(...args),replaceChildren:()=>{kids.length=0;}};
 const panel={clientWidth:320,querySelector:s=>s.includes('load')?btn:frames};
 let fit;
 vm.runInNewContext(src,{location:{protocol:'https:',hostname:'sanci.example.test'},URL,URLSearchParams,
   document:{querySelector:()=>panel,createElement:()=>({})},
   ResizeObserver:class {constructor(fn){fit=fn}observe(){}}
 });
 assert.equal(btn.hidden,true);assert.equal(kids.length,0);
 panel.clientWidth=720;fit();assert.equal(btn.hidden,false);assert.equal(kids.length,0);
 btn.click();assert.equal(btn.expanded,'true');assert.equal(kids.length,2);
 const a=new URL(kids[0].src),b=new URL(kids[1].src);
 assert.equal(a.origin,'https://player.twitch.tv');assert.equal(b.origin,'https://www.twitch.tv');
 assert.equal(a.searchParams.get('parent'),'sanci.example.test');assert.equal(b.searchParams.get('parent'),'sanci.example.test');
 assert.equal(a.searchParams.get('autoplay'),'false');
 btn.click();assert.equal(kids.length,0);assert.equal(btn.expanded,'false');
 btn.click();panel.clientWidth=320;fit();assert.equal(kids.length,0);assert.equal(btn.hidden,true);
});
