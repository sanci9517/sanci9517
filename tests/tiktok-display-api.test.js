import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchTikTokVideoPage,normalizeTikTokVideoPage,normalizeTikTokCursor,safeTikTokShareUrl} from '../src/core/tiktok-display-api.ts';
const id='1234567890123456789';
const video={id,title:'Clip',create_time:1700000000,duration:10,share_url:`https://www.tiktok.com/@creator/video/${id}`};
const payload=(videos=[video],extra={})=>({data:{videos,has_more:false,cursor:0,...extra},error:{code:'ok'}});
test('safe provider links use exact id and TikTok HTTPS origin only',()=>{
 assert.equal(safeTikTokShareUrl(video.share_url+'?a=b#c',id),video.share_url);
 for(const val of [`https://evil.test/@creator/video/${id}`,`https://www.tiktok.com.evil.test/@creator/video/${id}`,`https://user@www.tiktok.com/@creator/video/${id}`,`https://www.tiktok.com:444/@creator/video/${id}`,`https://www.tiktok.com/@creator/video/99`,`javascript:alert(1)`])assert.equal(safeTikTokShareUrl(val,id),null);
});
test('normalizer rejects wrong structures, duplicates, oversized or bogus pagination',()=>{
 for(const data of [{error:{code:'bad'}},payload([video,video]),payload([{...video,id:123}]),payload([{...video,create_time:Number.MAX_SAFE_INTEGER}]),payload([video],{has_more:true,cursor:'12'}),payload(Array(21).fill(video))])assert.throws(()=>normalizeTikTokVideoPage(data),/TIKTOK_VIDEO_LIST_UNAVAILABLE/);
 assert.equal(normalizeTikTokVideoPage(payload([])).items.length,0);
 assert.equal(normalizeTikTokVideoPage(payload([{...video,share_url:'https://evil.test'}])).items[0].shareUrl,null);
 assert.equal(normalizeTikTokCursor(null),undefined);assert.equal(normalizeTikTokCursor('0'),0);assert.equal(normalizeTikTokCursor('1700000000000'),1700000000000);
 for(const v of ['-1','1.2','2e5','9007199254740992',''])assert.equal(normalizeTikTokCursor(v),null);
});
test('video reader does not retry throttling and rejects overlong payload',async()=>{
 let calls=0;await assert.rejects(()=>fetchTikTokVideoPage('test-token',undefined,async()=>{calls++;return new Response(null,{status:429})}),/TIKTOK_VIDEO_RATE_LIMITED/);assert.equal(calls,1);
 await assert.rejects(()=>fetchTikTokVideoPage('test-token',undefined,async()=>new Response('x'.repeat(131073))),/TIKTOK_VIDEO_LIST_UNAVAILABLE/);
});
