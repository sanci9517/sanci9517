import test from 'node:test';
import assert from 'node:assert/strict';
import {parseYoutubePublicAtom,createYoutubePublicFeedReader} from '../src/core/youtube-public-feed.ts';
import {publicYoutubeFeed} from '../src/routes/public/youtube-feed.ts';
const channel='UCabcdefghijklmnopqrstuv',other='UCzyxwvutsrqponmlkjihgfe',time=Date.parse('2026-12-22T10:00:00Z');
const item=(id,kind='video',owner=channel,title='&lt;safe&gt; &amp; text')=>`<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><yt:channelId>${owner}</yt:channelId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${kind==='short'?'shorts/':'watch?v='}${id}"/><published>2026-12-20T08:30:00+00:00</published><media:group><media:description>private-looking ignored value</media:description><media:community><media:statistics views="940"/></media:community></media:group></entry>`;
const feed=(rows,owner=channel)=>`<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><yt:channelId>${owner.slice(2)}</yt:channelId><title>Channel</title>${rows.join('')}</feed>`;
test('Atom: public title, exact channel, actual Shorts link, no description/URL fields, bounded and fail closed',()=>{
 const parsed=parseYoutubePublicAtom(feed([item('AAAAAAAAAAA'),item('BBBBBBBBBBB','short')]),channel,time);
 assert.deepEqual(parsed.items.map(x=>[x.kind,x.title]),[['video','<safe> & text'],['short','<safe> & text']]);assert.equal(parsed.items.length,2);assert.equal(parsed.items[0].views,940);assert.equal(JSON.stringify(parsed).includes('ignored'),false);
 assert.equal(parseYoutubePublicAtom(feed([item('AAAAAAAAAAA','video',other)]),channel,time),null);
 assert.equal(parseYoutubePublicAtom(feed([item('AAAAAAAAAAA'),item('AAAAAAAAAAA')]),channel,time),null);
 assert.equal(parseYoutubePublicAtom(feed([item('AAAAAAAAAAA').replace('www.youtube.com','evil.test')]),channel,time),null);
 assert.equal(parseYoutubePublicAtom(feed([item('AAAAAAAAAAA')],other),channel,time),null);
 assert.equal(parseYoutubePublicAtom('<!DOCTYPE foo>'+feed([]),channel,time),null);
 assert.equal(parseYoutubePublicAtom(feed(['<entry></entry>']),channel,time),null);
 assert.deepEqual(parseYoutubePublicAtom(feed([]),channel,time).items,[]);
});
test('public reader never sends credentials, memoizes only by tenant + connection epoch, caps retry rate and expires',async()=>{
 let now=time,calls=[];const read=createYoutubePublicFeedReader(async(url,opts)=>{calls.push([String(url),opts]);return new Response(feed([item('AAAAAAAAAAA')]))},()=>now);
 let result=await Promise.all([read('site-a','grant-a',channel),read('site-a','grant-a',channel)]);assert.equal(result[0].state,'ready');assert.equal(calls.length,1);
 await read('site-b','grant-a',channel);await read('site-a','grant-new',channel);assert.equal(calls.length,3);assert.ok(calls.every(([url,opts])=>url==='https://www.youtube.com/feeds/videos.xml?channel_id='+channel&&!('Authorization' in opts.headers)&&opts.redirect==='error'));
 now+=5*60_000+1;await read('site-a','grant-a',channel);assert.equal(calls.length,4);
 const fail=createYoutubePublicFeedReader(async()=>new Response('none',{status:503}),()=>now);assert.equal((await fail('a','c',channel)).state,'unavailable');
});
const doc=(site,access='public',kind='youtubefeed')=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId:site,pages:{same:{id:'same',rootId:'root',settings:{access},nodes:{root:{id:'root',type:'root',children:['feed']},feed:{id:'feed',type:kind,parentId:'root',children:[],metadata:{contentVersion:1}}}}}});
const db=(rows)=>({prepare(sql){assert.match(sql,/p\.site_id=\? AND p\.id=\?/);assert.match(sql,/p\.is_published=1 AND p\.archived_at IS NULL/);assert.match(sql,/c\.site_id=p\.site_id/);assert.match(sql,/c\.status='connected'/);return {bind(site,id){return {all:async()=>({results:rows[site]?.[id]?[rows[site][id]]:[]})}}}}});
const request=()=>new Request('https://creator.example/api/public/youtube-feed?page=same',{headers:{'X-YouTube-Public-Feed':'1'}});
test('published page and active connection gate; colliding page ids and two tenants never mix',async()=>{
 const rows={a:{same:{id:'same',connection_id:'grant-a',channel_id:channel,published_content_json:doc('a')}},b:{same:{id:'same',connection_id:'grant-b',channel_id:other,published_content_json:doc('b')}}};let calls=[];
 const reader=async(site,grant,ch)=>{calls.push([site,grant,ch]);return {state:'ready',channelId:ch,observedAt:new Date(time).toISOString(),items:[]}};
 const env={DB:db(rows)};const data=async(site)=> (await (await publicYoutubeFeed(request(),env,site,reader)).json()).data;
 assert.equal((await data('a')).channelId,channel);assert.equal((await data('b')).channelId,other);assert.deepEqual(calls,[['a','grant-a',channel],['b','grant-b',other]]);
 assert.equal((await data('foreign')).state,'unavailable');rows.b.same.published_content_json=doc('b','private');assert.equal((await data('b')).state,'unavailable');rows.b.same.published_content_json=doc('b','public','text');assert.equal((await data('b')).state,'unavailable');rows.b.same.published_content_json=doc('a');assert.equal((await data('b')).state,'unavailable');assert.equal(calls.length,2);
 const forbidden=await publicYoutubeFeed(new Request('https://creator.example/api/public/youtube-feed?page=same&channel='+other,{headers:{'X-YouTube-Public-Feed':'1'}}),env,'a',reader);assert.equal(forbidden.status,403);
 const pending=publicYoutubeFeed(request(),env,'a',async()=>{delete rows.a.same;return {state:'ready',channelId:channel,items:[],observedAt:new Date(time).toISOString()}});assert.equal((await (await pending).json()).data.state,'unavailable');
});
