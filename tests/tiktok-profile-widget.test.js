import test from 'node:test';
import assert from 'node:assert/strict';
import {tiktokProfileWidget} from '../src/core/tiktok-profile-widget.ts';
import {parseEmbedSource,buildEmbedUrl,renderEmbedHtml} from '../public/editor-v2/core/creator-embed.js';
const origin='https://creator.example.test';
const url=handle=>origin+'/widgets/tiktok-profile?handle='+encodeURIComponent(handle);
test('TikTok public profile route is fixed markup in an opaque sandbox with a safe canonical fallback',async()=>{
 const response=tiktokProfileWidget(new Request(url('creator.test')));
 assert.equal(response.status,200);
 const csp=response.headers.get('content-security-policy');
 assert.match(csp,/sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox;/);
 assert.doesNotMatch(csp,/allow-same-origin|script-src[^;]*'self'/);
 assert.match(csp,/frame-ancestors 'self'/);
 assert.match(csp,/script-src https:\/\/www.tiktok.com\/embed\.js/);
 assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 const markup=await response.text();
 assert.match(markup,/data-unique-id="creator.test"/);
 assert.match(markup,/data-embed-type="creator"/);
 assert.match(markup,/href="https:\/\/www.tiktok.com\/@creator.test"/);
 assert.match(markup,/src="https:\/\/www.tiktok.com\/embed.js"/);
 for(const bad of ['','foo.','<script>','x" onload="bad','foo/bar','foo?bar','a'.repeat(25)]){
  assert.equal(tiktokProfileWidget(new Request(url(bad))).status,400,bad);
 }
 assert.equal(tiktokProfileWidget(new Request(url('safe')+'&anything=x')).status,400);
 assert.equal(tiktokProfileWidget(new Request(url('safe')+'&handle=other')).status,400);
 assert.equal(tiktokProfileWidget(new Request(url('safe'),{method:'POST'})).status,405);
 assert.equal(await tiktokProfileWidget(new Request(url('safe'),{method:'HEAD'})).text(),'');
});
test('native embedding supports profile links only and forces click activation',()=>{
 assert.deepEqual(parseEmbedSource('tiktok-profile','https://www.tiktok.com/@creator.test?x=tracking'),{provider:'tiktok-profile',id:'creator.test',hash:''});
 assert.deepEqual(parseEmbedSource('tiktok-profile','@creator.test'),{provider:'tiktok-profile',id:'creator.test',hash:''});
 assert.equal(buildEmbedUrl({provider:'tiktok-profile',source:'@creator.test'}),'/widgets/tiktok-profile?handle=creator.test');
 for(const bad of ['https://evil.test/@creator','https://www.tiktok.com.evil.test/@creator','https://www.tiktok.com/@creator/video/123','https://user@www.tiktok.com/@creator','https://www.tiktok.com:444/@creator','foo.'])assert.throws(()=>parseEmbedSource('tiktok-profile',bad));
 const html=renderEmbedHtml({version:1,provider:'tiktok-profile',source:'https://www.tiktok.com/@creator.test?x=tracking',title:'Profile',ratio:'square',clickToLoad:false});
 assert.match(html,/data-embed-click="true"/);
 assert.match(html,/TikTok-profil betöltése/);
 assert.doesNotMatch(html,/iframe|tracking|embed\.js/);
});
