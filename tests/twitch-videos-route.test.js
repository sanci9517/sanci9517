import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SITE_ID} from '../src/core/site-context.ts';
import {publicTwitchVideos} from '../src/routes/public/twitch-videos.ts';

const endpoint='https://sanci.test/api/public/twitch-videos';
const document=(access='public')=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,pages:{p:{rootId:'root',nodes:{root:{id:'root'}},settings:{access}}}});
function fixture(){
 let rows=[{id:'p',broadcaster_id:'123',published_content_json:document()}],queries=0,args,provider=0;
 const env={DB:{prepare(sql){queries++;assert.match(sql,/c\.status='connected'/);assert.match(sql,/p\.published_slug='twitch'/);return{bind(...values){args=values;return{all:async()=>({results:rows})}}}}}};
 const reader={async readRecentVideos(credentials,id){provider++;assert.equal(id,'123');return{state:'ready',videos:[],observedAt:'2026-12-04T12:00:00.000Z'}}};
 return{env,reader,setRows(value){rows=value},queries:()=>queries,args:()=>args,provider:()=>provider};
}
const req=(headers={'X-Sanci-Video-Feed':'1'},url=endpoint,method='GET')=>new Request(url,{method,headers});

test('public VOD route accepts only the same active, published, connected Twitch channel for the default site',async()=>{
 const f=fixture();
 assert.equal((await publicTwitchVideos(req(),f.env,'other-site',f.reader)).status,404);
 assert.equal((await publicTwitchVideos(req({},endpoint+'?user_id=456'),f.env,DEFAULT_SITE_ID,f.reader)).status,403);
 assert.equal((await publicTwitchVideos(req({'X-Sanci-Video-Feed':'1','Sec-Fetch-Site':'cross-site'}),f.env,DEFAULT_SITE_ID,f.reader)).status,403);
 assert.equal((await publicTwitchVideos(req({'X-Sanci-Video-Feed':'1',Origin:'https://evil.test'}),f.env,DEFAULT_SITE_ID,f.reader)).status,403);
 assert.equal((await publicTwitchVideos(req({'X-Sanci-Video-Feed':'1'},endpoint,'POST'),f.env,DEFAULT_SITE_ID,f.reader)).status,405);
 assert.equal(f.queries(),0);
 const response=await publicTwitchVideos(req(),f.env,DEFAULT_SITE_ID,f.reader);
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 assert.deepEqual((await response.json()).data,{state:'ready',videos:[],observedAt:'2026-12-04T12:00:00.000Z'});
 assert.deepEqual(f.args(),[DEFAULT_SITE_ID,'sanci9517']);assert.equal(f.provider(),1);
 f.setRows([{id:'p',broadcaster_id:'123',published_content_json:document('private')}]);
 assert.equal((await (await publicTwitchVideos(req(),f.env,DEFAULT_SITE_ID,f.reader)).json()).data.state,'unavailable');
 f.setRows([{id:'p',broadcaster_id:'123',published_content_json:document()},{id:'duplicate',broadcaster_id:'456',published_content_json:document()}]);
 assert.equal((await (await publicTwitchVideos(req(),f.env,DEFAULT_SITE_ID,f.reader)).json()).data.state,'unavailable');assert.equal(f.provider(),1);
});
