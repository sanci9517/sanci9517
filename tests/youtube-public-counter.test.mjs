import test from 'node:test';
import assert from 'node:assert/strict';
import {parseYoutubePublicSubscriberCount,projectYoutubeCounter,createYoutubeCounterSampler,YOUTUBE_COUNTER_SCOPE,YOUTUBE_COUNTER_FRESH_MS,YOUTUBE_COUNTER_MAX_AGE_MS} from '../src/core/youtube-public-counter.ts';
const now=Date.parse('2026-12-22T18:39:00Z'),identity={siteId:'a',connectionId:'c',channelId:'UCabcdefghijklmnopqrstuv',consentRevision:'v1'};
const grant=patch=>({...identity,status:'connected',scopesJson:JSON.stringify([YOUTUBE_COUNTER_SCOPE]),expiresAt:new Date(now+7200000).toISOString(),consentEnabled:true,...patch});
const response=(n='123000',hidden=false,id=identity.channelId)=>({items:[{id,statistics:{subscriberCount:n,hiddenSubscriberCount:hidden}}]});
const sample=patch=>({...identity,observedAt:now,subscriberCount:123000,...patch});
const ctx=({current=async()=>grant(),reserve=async()=>true,token=async()=>'valid-token'}={})=>({current,reserve,token});
test('official rounded subscriber count only: zero stays zero, hidden/missing/wrong identity and list ambiguity fail closed',()=>{
 assert.equal(parseYoutubePublicSubscriberCount(response(),identity.channelId),123000);
 assert.equal(parseYoutubePublicSubscriberCount(response('0'),identity.channelId),0);
 for(const body of [response('123',true),response('123',undefined,'UCzzzzzzzzzzzzzzzzzzzzzz'),{items:[{id:identity.channelId,statistics:{subscriberCount:'1'}}]},response('1e6'),response('123456'),response('01'),response(-4),{...response(),nextPageToken:'x'}, {items:[...response().items,...response().items]}])assert.equal(parseYoutubePublicSubscriberCount(body,identity.channelId),null);
});
test('projection isolates tenant, epoch and consent; stale is explicit, expiry and scope loss hide count',()=>{
 assert.equal(projectYoutubeCounter(sample(),grant(),now).state,'fresh');
 assert.equal(projectYoutubeCounter(sample(),grant(),now+YOUTUBE_COUNTER_FRESH_MS).state,'stale');
 assert.equal(projectYoutubeCounter(sample(),grant(),now+YOUTUBE_COUNTER_MAX_AGE_MS).state,'unavailable');
 for(const g of [grant({siteId:'b'}),grant({connectionId:'d'}),grant({consentRevision:'v2'}),grant({consentEnabled:false}),grant({status:'revoked'}),grant({expiresAt:new Date(now).toISOString()}),grant({scopesJson:'[]'})])assert.equal(projectYoutubeCounter(sample(),g,now).state,'unavailable');
 assert.equal(projectYoutubeCounter(sample({subscriberCount:123456}),grant(),now).state,'unavailable');
});
test('scheduler seam reserves durable budget and uses only fixed mine statistics endpoint with secret headers',async()=>{
 const calls=[];const read=createYoutubeCounterSampler(async(url,opts)=>{calls.push('fetch');assert.equal(url.origin,'https://youtube.googleapis.com');assert.equal(url.pathname,'/youtube/v3/channels');assert.equal(url.searchParams.get('mine'),'true');assert.equal(url.searchParams.get('part'),'statistics');assert.equal(url.searchParams.has('id'),false);assert.equal(url.searchParams.has('access_token'),false);assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer valid-token');return Response.json(response('42'))},()=>now);
 const result=await read(identity,ctx({reserve:async(e,t)=>{assert.deepEqual(e,identity);assert.equal(t,now);calls.push('quota');return true},token:async()=>{calls.push('token');return 'valid-token'}}));
 assert.deepEqual(calls,['quota','token','fetch']);assert.deepEqual(result,sample({subscriberCount:42}));assert.equal(JSON.stringify(result).includes('token'),false);
});
test('missing consent or quota never reads credential, cross-epoch change after provider call drops result',async()=>{
 let tokens=0,fetches=0,state=grant();const reader=createYoutubeCounterSampler(async()=>{fetches++;state=grant({connectionId:'new'});return Response.json(response())},()=>now);
 const token=async()=>{tokens++;return 'valid-token'};
 assert.equal(await reader(identity,ctx({current:async()=>grant({consentEnabled:false}),token})),null);
 assert.equal(await reader(identity,ctx({reserve:async()=>false,token})),null);
 assert.deepEqual([tokens,fetches],[0,0]);
 assert.equal(await reader(identity,ctx({current:async()=>state,token})),null);assert.deepEqual([tokens,fetches],[1,1]);
});
test('bounded response, no retry and local cap contain malformed or quota-rejected provider',async()=>{
 let n=0;const read=createYoutubeCounterSampler(async()=>{n++;return n===1?new Response('x'.repeat(9000)):new Response('',{status:429})},()=>now);
 for(let i=0;i<12;i++)assert.equal(await read(identity,ctx()),null);assert.equal(n,8);
});

import {publicYoutubeCounter,youtubeCounterSettingsKey} from '../src/routes/public/youtube-counter.ts';
const document=(site,access='public',displayMode='subscribers')=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId:site,pages:{page:{id:'page',rootId:'root',settings:{access},nodes:{root:{id:'root',type:'root',children:['metric']},metric:{id:'metric',type:'youtubefeed',parentId:'root',props:{displayMode},children:[],metadata:{contentVersion:1}}}}}});
const record=patch=>JSON.stringify({version:1,state:'sample',...sample(),consentEnabled:true,consent:{userId:'owner',membershipCreatedAt:'2026-01-01',membershipUpdatedAt:'2026-01-01',userCreatedAt:'2026-01-01',userUpdatedAt:'2026-01-01'},...patch});
const counterRow=patch=>({id:'page',connection_id:identity.connectionId,channel_id:identity.channelId,published_content_json:document('a'),status:'connected',scopes_json:grant().scopesJson,expires_at:grant().expiresAt,value_json:record(),...patch});
const counterRequest=(suffix='',headers={})=>new Request('https://creator.example/api/public/youtube-feed?page=page&metric=subscribers&node=metric&device=desktop'+suffix,{headers:{'X-YouTube-Public-Feed':'1',...headers}});
test('public route reads only current authored tenant page + consent actor row, never OAuth credentials',async()=>{
 let row=counterRow(),calls=0;const env={YOUTUBE_PUBLIC_COUNTER_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'creator.example':'a'}),SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',YOUTUBE_CLIENT_ID:'test',YOUTUBE_CLIENT_SECRET:'test',INTEGRATIONS_TOKEN_ENCRYPTION_KEY:'x'.repeat(32),DB:{prepare(sql){assert.match(sql,/p\.site_id=\? AND p\.id=\?/);assert.match(sql,/p\.is_published=1 AND p\.archived_at IS NULL/);assert.match(sql,/m\.role='admin' AND m\.status='active'/);assert.match(sql,/m\.updated_at=json_extract/);assert.doesNotMatch(sql,/ciphertext|refresh_token|SELECT \*/i);return {bind(key,site,id){calls++;assert.equal(key,youtubeCounterSettingsKey(site));assert.equal(id,'page');return {all:async()=>({results:site==='a'&&row?[row]:[]})}}}}}};
 const get=async(site='a')=>(await (await publicYoutubeCounter(counterRequest(),env,site,()=>now)).json()).data;
 assert.deepEqual(await get(),{state:'fresh',observedAt:new Date(now).toISOString(),subscriberCount:123000,rounded:true});
 assert.equal((await get('b')).state,'unavailable');
 for(const r of [counterRow({published_content_json:document('a','private')}),counterRow({published_content_json:document('a','public','videos')}),counterRow({published_content_json:document('b')}),counterRow({value_json:record({siteId:'b'})}),counterRow({value_json:record({consentEnabled:false})}),counterRow({connection_id:'new'}),counterRow({value_json:record({observedAt:now-YOUTUBE_COUNTER_MAX_AGE_MS})}),null]){row=r;assert.equal((await get()).state,'unavailable');}
 const editDoc=edit=>{const raw=JSON.parse(document('a'));edit(raw.pages.page);return JSON.stringify(raw)};
 for(const draft of [editDoc(p=>p.nodes.metric.visibility={desktop:false}),editDoc(p=>{p.nodes.root.children=['group'];p.nodes.metric.parentId='group';p.nodes.group={id:'group',type:'section',parentId:'root',children:['metric'],visibility:{desktop:false}}}),editDoc(p=>{p.nodes.root.children=['group'];p.nodes.metric.parentId='group';p.nodes.group={id:'group',type:'text',parentId:'root',children:['metric']}})]){row=counterRow({published_content_json:draft});assert.equal((await get()).state,'unavailable')}
 row=counterRow({published_content_json:editDoc(p=>p.nodes.metric.visibility={desktop:true,mobile:false})});const mobileRequest=new Request(counterRequest().url.replace('device=desktop','device=mobile'),{headers:{'X-YouTube-Public-Feed':'1'}});assert.equal((await (await publicYoutubeCounter(mobileRequest,env,'a',()=>now)).json()).data.state,'unavailable');assert.equal((await get()).state,'fresh');
 const missingNode=new Request(counterRequest().url.replace('node=metric','node=missing'),{headers:{'X-YouTube-Public-Feed':'1'}});assert.equal((await (await publicYoutubeCounter(missingNode,env,'a',()=>now)).json()).data.state,'unavailable');
 row=counterRow();const before=calls;assert.equal((await publicYoutubeCounter(counterRequest('&channel=anything'),env,'a')).status,403);assert.equal((await publicYoutubeCounter(counterRequest('',{Origin:'https://other.example'}),env,'a')).status,403);assert.equal(calls,before);
});
