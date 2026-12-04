import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as file} from 'node:fs';
const read=k=>file(new URL('../public/_sanci-v3-pages/'+k+'.page',import.meta.url),'utf8');

test('home stays centered around a real schedule, two honest channel highlights and partnerships',()=>{
 const home=read('home'), area=home.match(/<main\b.*?<\/main>/s)[0];
 assert.match(area,/id="kovetkezo-adas".*?data-next-card/s);
 assert.match(area,/id="kiemelesek".*?data-featured-platform="youtube".*?data-featured-platform="tiktok"/s);
 assert.match(area,/id="szponzoracios-sav".*?Szponzoráció.*?href="\/egyuttmukodes\/"/s);
 assert.doesNotMatch(area,/<(?:video|iframe)\b|kiemelt-klip|class="brand-board"|\/videok\//);
 assert.equal((area.match(/<section\b/g)||[]).length,4);
 assert.match(home,/data-header-live="" data-stream-state="unknown" role="status"/);
 assert.match(home,/name="description" content="A következő Twitch-adás/);
 assert.match(read('adasrend'), /href="\/twitch\/" class="btn" data-next-link/);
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
