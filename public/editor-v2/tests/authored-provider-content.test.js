import assert from 'node:assert/strict';
import test from 'node:test';
import {providerFields,providerDefaults,providerIssue,providerHtml,providerLinkUrl} from '../core/authored-provider-content.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1';
import {buildEmbedUrl,renderEmbedHtml} from '../core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1';

const field=(key,label,type,extra)=>({key,label,type,...extra});
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const withProps=(type,patch={})=>({...providerDefaults(type),...patch});
const html=(type,patch={},editor=false)=>providerHtml({type},withProps(type,patch),{esc,editor});

test('all seven creator providers expose typed fields and incomplete drafts with actionable source guidance',()=>{
  const fields=providerFields(field);
  assert.deepEqual(Object.keys(fields),['youtube','twitch','vod','shorts','iframe','tiktok','discord']);
  for(const [type,definitions] of Object.entries(fields)){
    const defaults=providerDefaults(type);
    assert.deepEqual(definitions.map(d=>d.key).sort(),Object.keys(defaults).sort());
    assert.equal(providerIssue(type,defaults)?.field,'source');
    assert.equal(definitions.find(d=>d.key==='source').max,2048);
    assert.match(html(type,{},true),/visual-embed-empty/);
    assert.doesNotMatch(html(type),/<iframe|<a[\s>]|data-embed-provider/);
  }
  assert.equal(providerDefaults('shorts').playerRatio,'portrait');
  assert.deepEqual(Object.keys(fields.iframe[0].options),['youtube','twitch-live','twitch-vod','vimeo','tiktok','tiktok-profile']);
  assert.deepEqual(providerDefaults('unknown'),{});
  assert.equal(providerIssue('unknown',{}),null);
  assert.equal(providerHtml({type:'unknown'},{},{esc}),null);
});

test('YouTube, Twitch, VOD, Shorts, Vimeo and TikTok use canonical players and force click-to-load',()=>{
  const cases=[
    ['youtube',{source:'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking-secret'},'youtube','dQw4w9WgXcQ','landscape'],
    ['twitch',{source:'https://www.twitch.tv/sanci9517'},'twitch-live','sanci9517','landscape'],
    ['vod',{source:'https://www.twitch.tv/videos/123456789?tracking=1'},'twitch-vod','123456789','landscape'],
    ['shorts',{source:'https://youtube.com/shorts/M7lc1UVf-VE'},'youtube','M7lc1UVf-VE','portrait'],
    ['iframe',{embedProvider:'vimeo',source:'https://player.vimeo.com/video/76979871?h=abc123&track=1'},'vimeo','https://player.vimeo.com/video/76979871?h=abc123','landscape'],
    ['iframe',{embedProvider:'tiktok',source:'https://www.tiktok.com/@sanci9517/video/123456789?tracking=remove',playerRatio:'portrait'},'tiktok','123456789','portrait']
  ];
  for(const [type,patch,provider,source,ratio] of cases){
    const props=withProps(type,{...patch,clickToLoad:false,provider:'not-supported',title:'Videó <script>alert(1)</script>'});
    assert.equal(providerIssue(type,props),null);
    const publicHtml=providerHtml({type},props,{esc});
    assert.match(publicHtml,new RegExp('visual-embed-'+ratio));
    assert.ok(publicHtml.includes('data-embed-provider="'+provider+'"'));
    assert.ok(publicHtml.includes('data-embed-source="'+esc(source)+'"'));
    assert.match(publicHtml,/data-embed-click="true"/);
    assert.match(publicHtml,/data-embed-sandbox="true"/);
    assert.match(publicHtml,/<button type="button" class="visual-embed-load"/);
    assert.match(publicHtml,/&lt;script&gt;/);
    assert.doesNotMatch(publicHtml,/<script>|<iframe|(?:tracking|track)=/);
    const canvas=providerHtml({type},props,{esc,editor:true});
    assert.match(canvas,/data-embed-editor="true"/);
    assert.doesNotMatch(canvas,/<button|<iframe|<a[\s>]/);
  }
  assert.equal(buildEmbedUrl({provider:'twitch-vod',source:'123456789'},'creator.example.com'),'https://player.twitch.tv/?video=v123456789&parent=creator.example.com&autoplay=false');
  assert.equal(buildEmbedUrl({provider:'tiktok',source:'123456789'}),'https://www.tiktok.com/player/v1/123456789?autoplay=0');
  // Existing generic Embed nodes retain their saved activation policy.
  const legacy=renderEmbedHtml({version:1,provider:'youtube',source:'dQw4w9WgXcQ',title:'Régi',ratio:'landscape',clickToLoad:false});
  assert.match(legacy,/data-embed-click="false"/);
  assert.doesNotMatch(legacy,/data-embed-sandbox|data-embed-editor/);
});

test('unsafe/missing provider values fail publication guidance and malformed public nodes stay inert',()=>{
  const malformed={
    youtube:['javascript:alert(1)','http://www.youtube.com/watch?v=dQw4w9WgXcQ','https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ','https://someone:password@www.youtube.com/watch?v=dQw4w9WgXcQ','https://www.youtube.com:4443/watch?v=dQw4w9WgXcQ','<iframe src="https://youtube.com">','https://www.twitch.tv/sanci9517','https://youtu.be/dQw4w9WgXcQ\\evil'],
    twitch:['https://www.twitch.tv/videos/123456789','https://player.twitch.tv/?channel=sanci9517','https://twitch.tv.evil.example/sanci9517'],
    vod:['https://www.twitch.tv/sanci9517','https://example.com/videos/1'],
    iframe:['https://example.com/iframe','data:text/html;base64,abc','https://www.tiktok.com/@sanci9517','https://www.tiktok.com/@sanci9517/video/not-a-number','https://www.tiktok.com/@sanci9517/video/123456789/extra','https://www.tiktok.com.evil.example/@sanci9517/video/123456789','https://user@www.tiktok.com/@sanci9517/video/123456789','https://www.tiktok.com:4443/@sanci9517/video/123456789']
  };
  for(const [type,sources] of Object.entries(malformed))for(const source of sources){
    assert.equal(providerIssue(type,withProps(type,{source}))?.field,'source',type+': '+source);
    assert.doesNotMatch(html(type,{source}),/<iframe|<a[\s>]|data-embed-provider/);
    assert.doesNotMatch(html(type,{source}),/password|evil.example|javascript:/);
  }
  assert.equal(providerIssue('iframe',withProps('iframe',{embedProvider:'__proto__',source:'dQw4w9WgXcQ'})).field,'embedProvider');
  assert.equal(providerIssue('youtube',withProps('youtube',{source:'dQw4w9WgXcQ',title:' '})).field,'title');
  assert.equal(providerIssue('youtube',withProps('youtube',{source:'dQw4w9WgXcQ',playerRatio:'evil'})).field,'playerRatio');
});

test('TikTok and Discord are real restricted external links, with no widget or implicit network access',()=>{
  const valid=[
    ['tiktok','https://tiktok.com/@sanci9517/video/123456789?tracking=yes','https://www.tiktok.com/@sanci9517/video/123456789'],
    ['tiktok','https://www.tiktok.com/@creator','https://www.tiktok.com/@creator'],
    ['tiktok','https://vm.tiktok.com/TestCode/','https://vm.tiktok.com/TestCode/'],
    ['discord','https://discord.com/invite/FooBar?tracking=yes','https://discord.gg/FooBar'],
    ['discord','https://discord.gg/Foo-Bar_2','https://discord.gg/Foo-Bar_2']
  ];
  for(const [type,source,canonical] of valid){
    assert.equal(providerLinkUrl(type,source),canonical);
    assert.equal(providerIssue(type,withProps(type,{source})),null);
    const result=html(type,{source,title:'Kattints <b>ide</b>'});
    assert.ok(result.includes('href="'+canonical+'"'));
    assert.match(result,/target="_blank" rel="noopener noreferrer"/);
    assert.match(result,/Kattints &lt;b&gt;ide&lt;\/b&gt;/);
    assert.doesNotMatch(result,/<iframe|<script|<img|tracking=yes/);
    assert.doesNotMatch(html(type,{source,newWindow:false}),/target="_blank"/);
    assert.doesNotMatch(html(type,{source},true),/<a[\s>]|href=|<iframe|<script/);
  }
  for(const [type,source] of [
    ['tiktok','https://tiktok.com.evil.example/@creator'],['tiktok','https://www.tiktok.com/redirect?url=https://evil.example/'],
    ['tiktok','https://www.tiktok.com/@creator/%2f..'],['discord','https://discord.gg.evil.example/abc'],
    ['discord','https://discord.com/channels/12345/6789'],['discord','https://discord.com/invite/%2fabc'],
    ['discord','https://discord.gg:4443/abc'],['discord','javascript:alert(1)'],
    ['discord','https://user@discord.gg/abc'],['tiktok','http://tiktok.com/@creator']
  ]){
    assert.equal(providerLinkUrl(type,source),'');
    assert.equal(providerIssue(type,withProps(type,{source})).field,'source');
    assert.doesNotMatch(html(type,{source}),/<a[\s>]|href=|<iframe/);
  }
});


test('adaptive Twitch is a native opt-in with inert author view and safe immediate external fallback',()=>{
 const valid={source:'https://www.twitch.tv/TwItChDeV',adaptiveTwitch:true};
 assert.equal(providerDefaults('twitch').adaptiveTwitch,false);
 assert.equal(providerDefaults('twitch').rememberTwitchConsent,false);
 assert.equal(providerDefaults('twitch').compactTwitchArena,false);
 assert.equal(providerDefaults('twitch').mobileTwitchArenaViewport,false);
 assert.match(html('twitch',{...valid,rememberTwitchConsent:true,compactTwitchArena:true,mobileTwitchArenaViewport:true}),/data-embed-mobile-arena="true"/);
 assert.doesNotMatch(html('twitch',{...valid,rememberTwitchConsent:true,mobileTwitchArenaViewport:true}),/data-embed-mobile-arena/);
 assert.equal(providerIssue('twitch',withProps('twitch',{...valid,mobileTwitchArenaViewport:'yes'})).field,'mobileTwitchArenaViewport');
 assert.equal(providerIssue('twitch',withProps('twitch',{...valid,compactTwitchArena:'yes'})).field,'compactTwitchArena');
 assert.match(html('twitch',{...valid,rememberTwitchConsent:true,compactTwitchArena:true}),/data-embed-compact-twitch="true"/);
 assert.doesNotMatch(html('twitch',{...valid,compactTwitchArena:true}),/data-embed-compact-twitch/);
 assert.equal(providerIssue('twitch',withProps('twitch',{...valid,rememberTwitchConsent:'yes'})).field,'rememberTwitchConsent');
 assert.match(html('twitch',{...valid,rememberTwitchConsent:true}),/data-embed-remember-twitch="true"/);
 assert.doesNotMatch(html('twitch',{source:'twitchdev',rememberTwitchConsent:true}),/data-embed-remember-twitch/);
 assert.doesNotMatch(html('twitch',valid),/data-embed-remember-twitch/);
 assert.equal(providerIssue('twitch',withProps('twitch',{...valid,adaptiveTwitch:'true'})).field,'adaptiveTwitch');
 assert.equal(providerIssue('twitch',withProps('twitch',valid)),null);
 const publicHtml=html('twitch',valid);
 assert.match(publicHtml,/data-embed-adaptive-twitch="true"/);
 assert.match(publicHtml,/<button hidden style="display:none"/);
 assert.match(publicHtml,/href="https:\/\/www.twitch.tv\/TwItChDeV" target="_blank" rel="noopener noreferrer"/);
 assert.doesNotMatch(publicHtml,/<iframe/);
 assert.doesNotMatch(html('twitch',valid,true),/<iframe|<a[\\s>]|<button/);
 assert.doesNotMatch(html('twitch',{source:'twitchdev'}),/data-embed-adaptive-twitch|visual-embed-adaptive-fallback/);
 assert.doesNotMatch(html('youtube',{source:'dQw4w9WgXcQ',adaptiveTwitch:true}),/data-embed-adaptive-twitch/);
});

test('individual TikTok poster is a first-party image asset, independent of the video source and unavailable on profile embeds',()=>{
 const assetId='11111111-2222-4333-8444-555555555555',props=withProps('iframe',{embedProvider:'tiktok',source:'7718889650709957910',playerRatio:'portrait',posterAssetId:assetId});
 const publicHtml=providerHtml({type:'iframe'},props,{esc});
 assert.match(publicHtml,/visual-embed-poster/);assert.match(publicHtml,new RegExp('src="/media/'+assetId+'"'));
 assert.match(publicHtml,/data-embed-click="true"/);assert.match(publicHtml,/data-embed-poster="true"/);assert.doesNotMatch(publicHtml,/<iframe|https:\/\/www.tiktok.com/);
 const swapped=providerHtml({type:'iframe'},{...props,source:'7717255573099646230'},{esc});
 assert.match(swapped,new RegExp('src="/media/'+assetId+'"'));assert.match(swapped,/data-embed-source="7717255573099646230"/);
 assert.match(providerHtml({type:'iframe'},props,{esc,editor:true}),new RegExp('/api/admin/media\\?id='+assetId));
 assert.match(providerHtml({type:'iframe'},props,{esc,preview:true}),new RegExp('/api/admin/media\\?id='+assetId));
 assert.equal(providerIssue('iframe',{...props,posterAssetId:'https://tracker.test/pixel'}).field,'posterAssetId');
 assert.equal(providerIssue('iframe',{...props,embedProvider:'tiktok-profile',source:'https://www.tiktok.com/@sanci9517'}).field,'posterAssetId');
 assert.doesNotMatch(providerHtml({type:'iframe'},{...props,embedProvider:'tiktok-profile',source:'https://www.tiktok.com/@sanci9517'},{esc}),/visual-embed-poster/);
 assert.doesNotMatch(renderEmbedHtml({version:1,provider:'tiktok',source:'7718889650709957910',title:'Clip',ratio:'portrait',clickToLoad:false},{posterAssetId:'https://tracker.test/pixel'}),/tracker.test|visual-embed-poster/);
});
