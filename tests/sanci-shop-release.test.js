import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url));
const page=(slug)=>read('public/_sanci-v3-pages/'+slug+'.page').toString();
const products=['kapucnis','polo','sapka','egerpad','matrica','jelveny','bogre','aszi-pluss'];
test('catalog and all eight product pages use WebP photos without commercial controls',()=>{
  const listing=page('shop');
  assert.match(listing,/shop-photo-hero-640\.webp 640w/);
  assert.match(listing,/A képek látványtervek, a termékek még nem rendelhetők/);
  assert.deepEqual([...listing.matchAll(/<li class="catalog-card"[^>]+><a href="\/shop\/([^/]+)\//g)].map(m=>m[1]),products);
  for(const slug of ['shop',...products.map(p=>'shop/'+p)]){
    const main=page(slug).match(/<main\b.*?<\/main>/s)[0];
    assert.doesNotMatch(main,/<form\b|probakosar|kosárba|hoodie-(front|back)\.svg|merch-[\w-]+\.svg|sanci-logo\.webp/i);
    assert.ok([...main.matchAll(/src="(\/assets\/sanci-v3\/(?:shop-photo-[^"]+|aszi-pluss\.webp))"/g)].length>=1);
    for(const [,src] of main.matchAll(/src="(\/assets\/sanci-v3\/(?:shop-photo-[^"]+|aszi-pluss\.webp))"/g)){
      const data=read('public'+src);
      assert.equal(data.toString('ascii',8,12),'WEBP',src);
      assert.ok(data.length<120000,src+' encoded size');
    }
  }
  assert.match(page('shop/kapucnis'),/aria-controls="hood-back"/);
  assert.match(page('shop/kapucnis'),/shop-photo-hoodie-mark\.webp/);
});
test('Adásrend fallback and upcoming community features are truthful',()=>{
  assert.match(page('adasrend'),/<noscript>[^<]+<a [^>]+href="https:\/\/www\.twitch\.tv\/sanci9517\/schedule"/);
  assert.doesNotMatch(page('adasrend'),/A mintaként rögzített időpontok/);
  const community=page('jatekter');
  assert.match(community,/a chatparancs még nem aktív/i);
  assert.match(community,/!kor/);
  assert.match(community,/!kilep/);
});
test('live refresh tracks expiry, preserves a valid display while refreshing and rejects stale API payload',async()=>{
  const js=read('public/assets/sanci-v3/release.js').toString();
  const code=js.slice(js.indexOf('const headerLive='),js.indexOf('const shelf='));
  let now=Date.parse('2026-12-04T12:00:00Z'), counter=0, providerState='fresh', providerStatus='live';
  const map=new Map(), listeners={};
  const label={}, headerLive={dataset:{streamState:'unknown'},querySelector:()=>label}, badge={};
  const document={hidden:false,addEventListener:(name,fn)=>listeners[name]=fn};
  const ctx=vm.createContext({
    $:s=>s==='[data-header-live]'?headerLive:badge,document,
    setTimeout:(fn,delay)=>{map.set(++counter,{fn,delay});return counter;},
    clearTimeout:id=>map.delete(id), channel:'https://example.test/twitch',
    Date:{now:()=>now,parse:Date.parse},innerWidth:390,URLSearchParams,
    fetchData:async path=>path.includes('/pages?')?{content:{nodes:{live:{type:'live',id:'node_12345678'}}}}:
      {state:providerState,observedAt:new Date(now-4000).toISOString(),streamStatus:providerStatus},
  });
  vm.runInContext(code,ctx);
  await new Promise(setImmediate);
  assert.equal(badge.textContent,'Élő most');
  assert.equal(label.textContent,'Élő');
  assert.equal(headerLive.dataset.streamState,'live');
  assert.deepEqual([...map.values()].map(x=>x.delay).sort((a,b)=>a-b), [26250,28050]);
  const timer=[...map.values()].find(x=>x.delay===26250);
  now+=26250; providerState='stale';
  void timer.fn();
  await new Promise(setImmediate);
  assert.match(badge.textContent,/nem ellenőrizhető/);
  assert.equal(label.textContent,'Nincs adat');
  assert.equal(headerLive.dataset.streamState,'unknown');
  assert.deepEqual([...map.values()].map(x=>x.delay),[30000]);
  now+=30000; providerState='fresh'; providerStatus='not_listed';
  void [...map.values()][0].fn(); await new Promise(setImmediate);
  assert.equal(label.textContent,'Offline');
  assert.equal(headerLive.dataset.streamState,'not_listed');
  document.hidden=true; listeners.visibilitychange();
  assert.equal(map.size,0);
});
