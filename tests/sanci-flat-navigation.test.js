import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SANCI_BRAND_PATHS } from '../src/routes/public/sanci-brand.ts';

const dir = new URL('../public/',import.meta.url);
const read = p => readFile(new URL(p,dir),'utf8');
const mainLinks=['/adasrend/','/videok/','/kozosseg/','/rolam/'];
const extraLinks=['/naplo/','/shop/','/kapcsolat/'];
const smallLinks=['/videok/','/kozosseg/','/rolam/'];
const families=[
 ['/videok/','/twitch/','/youtube/','/tiktok/'],
 ['/kozosseg/','/jatekter/','/nyeremenyjatek/','/huseg/'],
 ['/rolam/','/musorok/'],
 ['/kapcsolat/','/egyuttmukodes/'],
];
const ats=(markup)=>[...markup.matchAll(/<a href="([^"]+)"([^>]*)><svg [^>]+><use href="\/assets\/sanci-v3\/nav-icons\.svg#([^"]+)"><\/use><\/svg><span>([^<]+)<\/span><\/a>/g)];
const all=(items)=>items.map(i=>i[1]);
const exact=(items,route)=>items.forEach(([,dest,attrs])=>assert.equal(attrs.includes('aria-current="page"'),dest===route,route));

test('public navigation is compact, flat and labelled on all 30 SANCI routes',async()=>{
 const sprite=await read('assets/sanci-v3/nav-icons.svg');
 const css=await read('assets/sanci-v3/desktop.css');
 assert.match(css,/@media\(min-width:1001px\)\{\s*\.mast-v3 \.nav-directory-list \.nav-mobile-only\{display:none\}/);
 for(const route of SANCI_BRAND_PATHS){
  const page=await read('_sanci-v3-pages/'+(route==='/'?'home':route.slice(1,-1))+'.page');
  const header=page.match(/<header\b.*?<\/header>/s)[0];
  const drawer=header.match(/<nav id="sanci-directory".*?<\/nav>/s)[0];
  const shortcuts=header.match(/<nav class="mainnav primary-v3".*?<\/nav>/s)[0];
  assert.equal((header.match(/<details\b/g)||[]).length,1,route);
  assert.match(header,/<summary aria-controls="sanci-directory">/);
  assert.deepEqual(all(ats(shortcuts)),mainLinks,route);
  assert.deepEqual(all(ats(drawer)),[...smallLinks,...extraLinks],route);
  assert.deepEqual([...drawer.matchAll(/<li class="nav-mobile-only"><a href="([^"]+)"/g)].map(m=>m[1]),smallLinks,route);
  exact(ats(shortcuts),route); exact(ats(drawer),route);
  const family=families.find(x=>x.includes(route));
  const sub=page.match(/<nav class="wrap subnav-v3".*?<\/nav>/s)?.[0];
  if(family){
   assert.ok(sub,route);
   assert.deepEqual(all(ats(sub)),family,route);
   exact(ats(sub),route);
   if(route!==family[0]){
    const parent=ats(header).filter(m=>m[1]===family[0]);
    assert.ok(parent.length>0&&parent.every(m=>m[2].includes('data-nav-section="current"')),route);
   }
  }else assert.equal(sub,undefined,route);
  for(const item of ats(header+(sub??'')))assert.ok(sprite.includes('id="'+item[3]+'"'),item[3]);
  assert.match(page,/rel="stylesheet" href="\/assets\/sanci-v3\/desktop.css"/);
 }
});

test('direct platform links and a labelled Twitch playback fallback work without JS',async()=>{
 const home=await read('_sanci-v3-pages/home.page');
 assert.match(home,/href="https:\/\/www\.twitch\.tv\/sanci9517\/clip\/PuzzledHappyBeanCeilingCat/);
 assert.doesNotMatch(home,/https:\/\/www\.tiktok\.com\/@sanci9517"/);
 const tiktok=await read('_sanci-v3-pages/tiktok.page');
 assert.match(home,/href="https:\/\/www\.tiktok\.com\/@sanci9517twitch"/);
 assert.match(tiktok,/href="https:\/\/www\.tiktok\.com\/@sanci9517twitch">Megnézem a TikTok-profilt/);
});
