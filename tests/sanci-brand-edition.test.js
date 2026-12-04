import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {sanciBrandEdition,SANCI_BRAND_PATHS} from '../src/routes/public/sanci-brand.ts';
const req=(p,method='GET')=>new Request('https://sanci.example.test'+p,{method});
test('brand edition is limited to resolved SANCI, named public routes and no drafts',async()=>{
 const seen=[];
 const env={ASSETS:{fetch:async r=>{seen.push([new URL(r.url).pathname,r.method]);return new Response('edition');}}};
 for(const [path,id,preview] of [['/','other',false],['/','site-default',true],['/p/twitch','site-default',false],['/api/public/twitch-clips','site-default',false],['/admin','site-default',false],['/integraciok/','site-default',false],['/tervezoi/','site-default',false]])assert.equal(await sanciBrandEdition(req(path),env,id,preview),null);
 assert.equal((await sanciBrandEdition(req('/_sanci-v3-pages/shop.page'),env,'other',false)).status,404);
 assert.equal((await sanciBrandEdition(req('/','POST'),env,'site-default',false)).status,405);
 const redirect=await sanciBrandEdition(req('/adasrend?het=2026-11-30'),env,'site-default',false);
 assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),'/adasrend/?het=2026-11-30');
 for(const old of ['/videok/','/videok?nezni=old']){
  const retired=await sanciBrandEdition(req(old),env,'site-default',false);
  assert.equal(retired.status,308);
  assert.equal(retired.headers.get('location'),'/twitch/');
  assert.equal(await sanciBrandEdition(req(old),env,'other',false),null);
  assert.equal(await sanciBrandEdition(req(old),env,'site-default',true),null);
  assert.equal((await sanciBrandEdition(req(old,'POST'),env,'site-default',false)).status,405);
 }
 const root=await sanciBrandEdition(req('/'),env,'site-default',false);
 assert.equal(root.headers.get('X-SANCI-Edition'),'dark-depth-v3');assert.equal(await root.text(),'edition');
 const head=await sanciBrandEdition(req('/shop/kapucnis/','HEAD'),env,'site-default',false);assert.equal(await head.text(),'');
 assert.deepEqual(seen,[['/_sanci-v3-pages/home.page','GET'],['/_sanci-v3-pages/shop/kapucnis.page','HEAD']]);
 const down={ASSETS:{fetch:async()=>new Response(null,{status:404})}};
 assert.equal(await sanciBrandEdition(req('/'),down,'site-default',false),null);
 assert.equal((await sanciBrandEdition(req('/twitch/'),down,'site-default',false)).status,503);
});
test('every release route has an approved asset; no demo state or broken internal routes',async()=>{
 const manifest=new Set(SANCI_BRAND_PATHS);assert.equal(manifest.size,29);
 for(const p of manifest){
  const filename=p==='/'?'home':p.slice(1,-1);
  const html=await readFile(new URL('../public/_sanci-v3-pages/'+filename+'.page',import.meta.url),'utf8');
  assert.match(html,/rel="canonical"/);assert.match(html,/content="index,follow"/);
  assert.doesNotMatch(html,/sanci-adasrend-minta|adas-szombati-fortnite-2026|wall-catalog|arena\.js|playlab\.js|probakosar|Próbaár|Privát előnézet|chatgpt\.site|\/integraciok\//i);
  for(const [,raw] of html.matchAll(/(?:href|src|poster)="(\/[^"]*)"/g)){
   const loc=raw.split(/[?#]/)[0];
   if(/^\/(assets|media|p)\//.test(loc)||loc==='/admin')continue;
   assert.ok(manifest.has(loc),p+' -> '+loc);
  }
  if(p==='/twitch/')assert.match(html,/data-dd-role="clips"/);
 }
 const assets=await readdir(new URL('../public/assets/sanci-v3/',import.meta.url),{recursive:true});
 assert.ok(!assets.some(a=>/\.mp4$|\.ics$|playlab\.js|video-wall\.js|arena\.js/.test(a)));
});
