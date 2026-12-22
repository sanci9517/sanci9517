import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeFeedDefaults,youtubeFeedFields,youtubeFeedIssue,youtubeFeedHtml,normalizeYoutubeFeedResponse} from '../core/authored-youtube-feed.js';
const type='youtubefeed',node={type},defaults=youtubeFeedDefaults(type),now=Date.parse('2026-12-22T10:00:00Z');
test('native editor fields are configurable but no endpoint, token or account override is published',()=>{
 assert.deepEqual(youtubeFeedFields((key)=>key)[type],Object.keys(defaults));assert.equal(youtubeFeedIssue(type,defaults),null);assert.equal(youtubeFeedIssue(type,{...defaults,limit:'16'}).field,'limit');assert.equal(youtubeFeedIssue(type,{...defaults,feedKind:'__proto__'}).field,'feedKind');
 const markup=youtubeFeedHtml(node,{...defaults,title:'<script>hello</script>',url:'https://evil.test',token:'secret'},{editor:true});assert.match(markup,/&lt;script&gt;/);assert.match(markup,/data-youtube-inert="1"/);assert.doesNotMatch(markup,/evil\.test|secret|<script>|<iframe/);
 assert.match(youtubeFeedHtml(node,defaults,{preview:true}),/data-youtube-inert="1"/);
});
test('client accepts only bounded public projection and known ids/types; never trusts URLs',()=>{
 const channelId='UCabcdefghijklmnopqrstuv',item={id:'AAAAAAAAAAA',title:'<safe>',kind:'short',publishedAt:'2026-12-20T00:00:00.000Z',url:'https://evil.test'},data={state:'ready',channelId,observedAt:new Date(now).toISOString(),items:[item]};
 const parsed=normalizeYoutubeFeedResponse({ok:true,data},now);assert.equal(parsed.items[0].title,'<safe>');assert.equal('url' in parsed.items[0],false);assert.equal(normalizeYoutubeFeedResponse({ok:true,data:{...data,items:[item,item]}},now),null);assert.equal(normalizeYoutubeFeedResponse({ok:true,data:{...data,items:[{...item,id:'javascript:'}]}},now),null);assert.equal(normalizeYoutubeFeedResponse({ok:true,data},now+7*60_000),null);
});

test('compact cards are opt-in and historical models stay valid',()=>{const {cardStyle,...old}=defaults;assert.equal(youtubeFeedIssue(type,old),null);assert.doesNotMatch(youtubeFeedHtml(node,old),/data-youtube-card-style/);assert.match(youtubeFeedHtml(node,{...defaults,cardStyle:'compact'}),/data-youtube-card-style/);assert.equal(youtubeFeedIssue(type,{...defaults,cardStyle:'bad'}).field,'cardStyle')});
test('compact columns are opt-in, allowlisted and ignored by classic styling',()=>{
 const {desktopColumns,...legacy}=defaults;
 assert.equal(youtubeFeedIssue(type,legacy),null);
 assert.doesNotMatch(youtubeFeedHtml(node,{...defaults,desktopColumns:'6'}),/data-youtube-desktop-columns/);
 for(const count of ['3','4','5','6'])assert.match(youtubeFeedHtml(node,{...defaults,cardStyle:'compact',desktopColumns:count}),new RegExp('data-youtube-desktop-columns="'+count+'"'));
 assert.doesNotMatch(youtubeFeedHtml(node,{...defaults,cardStyle:'compact',desktopColumns:'auto'}),/data-youtube-desktop-columns/);
 for(const count of ['7','2',6,'6" onclick="x'])assert.equal(youtubeFeedIssue(type,{...defaults,desktopColumns:count}).field,'desktopColumns');
});

import {normalizeYoutubeCounterResponse} from '../core/authored-youtube-feed.js';
test('subscriber display is a native selectable mode, inert in editor, no arbitrary channel/count property',()=>{
 const p={...youtubeFeedDefaults('youtubefeed'),title:'YouTube',displayMode:'subscribers'};assert.equal(youtubeFeedIssue('youtubefeed',p),null);
 const live=youtubeFeedHtml({type:'youtubefeed'},p);assert.match(live,/data-creator-youtube-counter/);assert.doesNotMatch(live,/iframe|data-youtube-grid|data-youtube-refresh/);
 assert.match(youtubeFeedHtml({type:'youtubefeed'},p,{editor:true}),/data-youtube-inert/);assert.match(youtubeFeedHtml({type:'youtubefeed'},p,{preview:true}),/data-youtube-inert/);
 assert.equal(youtubeFeedIssue('youtubefeed',{...p,displayMode:'invalid'}).field,'displayMode');
 const now=Date.now(),dto={ok:true,data:{state:'fresh',observedAt:new Date(now).toISOString(),subscriberCount:0,rounded:false}};assert.equal(normalizeYoutubeCounterResponse(dto,now).subscriberCount,0);
 assert.equal(normalizeYoutubeCounterResponse({ok:true,data:{...dto.data,state:'unavailable'}},now),null);assert.equal(normalizeYoutubeCounterResponse(dto,now+3600000),null);
});
