import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SANCI_BRAND_PATHS } from '../src/routes/public/sanci-brand.ts';

const dir = new URL('../public/',import.meta.url);
const read = p => readFile(new URL(p,dir),'utf8');
const links = ['/', '/adasrend/', '/videok/', '/twitch/', '/youtube/', '/tiktok/',
 '/kozosseg/', '/jatekter/', '/nyeremenyjatek/', '/huseg/', '/naplo/', '/musorok/',
 '/shop/', '/rolam/', '/egyuttmukodes/', '/kapcsolat/'];

test('all SANCI edition pages have one disclosure with direct labelled links and icon symbols',async()=>{
 const sprite=await read('assets/sanci-v3/nav-icons.svg');
 for(const route of SANCI_BRAND_PATHS){
  const page=await read('_sanci-v3-pages/'+(route==='/'?'home':route.slice(1,-1))+'.page');
  const header=page.match(/<header\b.*?<\/header>/s)[0];
  const drawer=header.match(/<nav id="sanci-directory".*?<\/nav>/s)[0];
  assert.equal((header.match(/<details\b/g)||[]).length,1,route);
  assert.match(header,/<summary aria-controls="sanci-directory">/);
  const items=[...drawer.matchAll(/<li><a href="([^"]+)"([^>]*)><svg [^>]+><use href="\/assets\/sanci-v3\/nav-icons\.svg#([^"]+)"><\/use><\/svg><span>([^<]+)<\/span><\/a><\/li>/g)];
  assert.deepEqual(items.map(i=>i[1]),links,route);
  for(const [,dest,attrs,icon] of items){
   assert.ok(sprite.includes('id="'+icon+'"'), icon);
   assert.equal(attrs.includes('aria-current="page"'),dest===route,route);
   if(route.startsWith(dest)&&dest!=='/'&&route!==dest)assert.match(attrs,/data-nav-section="current"/,route);
  }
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
