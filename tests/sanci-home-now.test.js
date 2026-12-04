import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only the homepage adds the handwritten title and one real editorial pick',()=>{
 const home=read('public/_sanci-v3-pages/home.page');
 assert.match(home,/Magyar gaming stream<\/p>\s*<h1 id="home-title"><span class="stream-sr">Sanci<\/span><svg class="home-signature" aria-hidden="true"/);
 assert.equal((home.match(/id="most-sancinal"/g)||[]).length,1);
 assert.ok(home.indexOf('id="kovetkezo-adas"')<home.indexOf('id="most-sancinal"'));
 assert.ok(home.indexOf('id="most-sancinal"')<home.indexOf('id="kiemelesek"'));
 assert.match(home,/href="\/naplo\/harom-masodperc\/">Elolvasom a Naplóban/);
 assert.match(read('public/_sanci-v3-pages/naplo/harom-masodperc.page'),/<title>Az első három másodperc/);
 for (const slug of ['twitch','youtube','tiktok','naplo','shop','kapcsolat'])
  assert.doesNotMatch(read('public/_sanci-v3-pages/'+slug+'.page'),/home-now\.css|id="most-sancinal"/);
});

test('motion is optional and final SVG strokes remain visible',()=>{
 const css=read('public/assets/sanci-v3/home-now.css');
 assert.match(css,/@media \(prefers-reduced-motion: no-preference\)/);
 assert.match(css,/from \{ stroke-dashoffset: 1; \} to \{ stroke-dashoffset: 0; \}/);
});

test('the hero remains separate and only the adjoining cards share a desktop row',()=>{
 const home=read('public/_sanci-v3-pages/home.page');
 const css=read('public/assets/sanci-v3/home-now.css');
 assert.match(home,/<\/section>\s*<div class="home-duo"><section[^>]*id="kovetkezo-adas".*?<\/section><section[^>]*id="most-sancinal".*?<\/section><\/div><section[^>]*id="kiemelesek"/s);
 assert.match(home,/home-now\.css\?v=2/);
 assert.equal((css.match(/grid-template-columns/g)||[]).length,1);
 assert.match(css,/@media \(min-width: 1001px\) \{\s*#main\.home-core > \.home-duo \{\s*grid-template-columns:/);
});
