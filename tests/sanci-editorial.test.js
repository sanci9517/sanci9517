import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as file} from 'node:fs';
const read=k=>file(new URL('../public/_sanci-v3-pages/'+k+'.page',import.meta.url),'utf8');

test('home features one real playable item and keeps other content on its own pages',()=>{
 const home=read('home'), area=home.match(/<section class="wrap section home-spotlight".*?<\/section>/s)[0];
 assert.equal((area.match(/<video\b/g)||[]).length,1);
 assert.match(area,/<video controls playsinline preload="none"/);
 assert.match(area,/<source src="\/media\/7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc" type="video\/webm"/);
 assert.match(area,/id="kiemelt-klip"/);
 assert.doesNotMatch(home.match(/<main\b.*?<\/main>/s)[0],/role="tab"|class="brand-board"|szponzoracios-sav|\/videok\//);
 assert.equal((home.match(/<section\b/g)||[]).length,3);
 assert.ok(home.indexOf('id="friss"')<home.indexOf('class="wrap channel-strip"'));
 assert.match(home,/name="description" content="Nézd meg, mikor jön/);
 assert.match(read('rolam'),/class="about-motto"/);
});

test('each key desktop journey puts the next real action first, without changing integrations',()=>{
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
