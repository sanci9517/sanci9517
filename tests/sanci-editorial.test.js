import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as file} from 'node:fs';
const read=k=>file(new URL('../public/_sanci-v3-pages/'+k+'.page',import.meta.url),'utf8');

test('home features one real playable item and allows two named alternate destinations',()=>{
 const home=read('home'), area=home.match(/<section class="wrap section front-screen".*?<\/section>/s)[0];
 const controls=[...area.matchAll(/role="tab"[^>]+aria-controls="([^"]+)"[^>]+aria-selected="(true|false)"[^>]+tabindex="([^"]+)"/g)];
 assert.deepEqual(controls.map(m=>m.slice(1)),[['front-clip','true','0'],['front-vod','false','-1'],['front-log','false','-1']]);
 assert.equal((area.match(/<video\b/g)||[]).length,1);
 assert.match(area,/<video controls playsinline preload="none"/);
 assert.match(area,/<source src="\/media\/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc" type="video\/webm"/);
 assert.match(area,/<article id="front-vod"[^>]+hidden/);
 assert.match(area,/<article id="front-log"[^>]+hidden/);
 assert.match(area,/<noscript>.*\/naplo\//s);
 assert.ok(home.indexOf('id="friss"')<home.indexOf('class="wrap channel-strip"'));
 assert.ok(home.indexOf('class="wrap channel-strip"')<home.indexOf('class="brand-board"'));
 assert.doesNotMatch(home, /class="wrap play-path"/);
 assert.match(home, /name="description" content="Magyar gaming stream Sancival/);
});

test('each key desktop journey puts the next real action first, without changing integrations',()=>{
 const videos=read('videok');
 assert.ok(videos.indexOf('id="video-kiemeles"')<videos.indexOf('id="video-directory-title"'));
 assert.match(read('adasrend'), /href="#heti-menetrend"/);
 assert.match(read('adasrend'), /id="heti-menetrend"/);
 const partner=read('egyuttmukodes');
 assert.ok(partner.indexOf('subject=SANCI%20')<partner.indexOf('class="wrap section partner"'));
 assert.match(partner,/href="#pelda"/);
 assert.match(partner,/id="pelda"/);
 assert.match(read('tiktok'), /@sanci9517twitch/);
 assert.doesNotMatch(read('tiktok').match(/<main\b.*?<\/main>/s)[0],/<(video|iframe)\b/);
 assert.equal((read('youtube').match(/role="tab"/g)||[]).length,3);
});
