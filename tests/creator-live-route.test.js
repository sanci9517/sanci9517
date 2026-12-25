import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {creatorLiveRoute} from '../src/routes/public/creator-live.ts';
import {createCreatorLiveReader,LIVE_FRESH_MS,LIVE_STALE_MS,LIVE_REQUEST_BUDGET} from '../src/core/creator-live.ts';
import {liveDefaults} from '../public/editor-v2/core/authored-live-content.js';

const credentials={TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret'};
const origin='https://example.test';
const endpoint=origin+'/api/public/creator-live';
const request=(node='widget',slug='published',device='desktop',opts={})=>new Request(endpoint+'?'+new URLSearchParams({slug,node,device}),{headers:{'X-Creator-Live-Refresh':'1'},...opts});
function doc(id='page',type='live',change=()=>{}){
 const widget={id:'widget',type,parentId:'group',children:[],metadata:{contentVersion:1},props:{...liveDefaults(type),channelLogin:'FixtureChannel'}};
 const group={id:'group',type:'section',parentId:'root',children:['widget']};
 const root={id:'root',type:'root',parentId:null,children:['group']};
 const page={id,rootId:'root',nodes:{root,group,widget},settings:{access:'public'}};
 change(page);return JSON.stringify({type:'sanci-page-document',schemaVersion:1,activePageId:id,pages:{[id]:page}});
}
function dbFixture(t){
 const db=new DatabaseSync(':memory:'),queries=[];t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,published_slug TEXT,slug TEXT,content_json TEXT,published_content_json TEXT,is_published INTEGER,archived_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,role TEXT,is_active INTEGER);
 CREATE TABLE twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,access_token_ciphertext TEXT,refresh_token_ciphertext TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,status TEXT,role TEXT);
 INSERT INTO sites VALUES ('site-default','active'),('other','active'),('archive','archived');
 INSERT INTO users VALUES ('owner','admin',1),('inactive','admin',0),('viewer','viewer',1);
 INSERT INTO twitch_connections VALUES ('legacy','site-default','owner','99999','fixturechannel','connected');
 INSERT INTO site_twitch_connections VALUES ('canonical','site-default','owner','12345','fixturechannel','connected','encrypted-private-user-token','private-refresh-token');
 INSERT INTO site_memberships VALUES ('site-default','owner','active','editor');`);
 const DB={prepare(sql){assert.match(sql.trim(),/^SELECT/);assert.doesNotMatch(sql,/ciphertext|refresh_token|content_json\s*,\s*content_json/);const stmt=db.prepare(sql);return {bind(...values){return {async first(){queries.push({sql,values});return stmt.get(...values)||null;},async all(){queries.push({sql,values});return {results:stmt.all(...values)};}}}}}};
 const page=(id='page',{site='site-default',slug='published',published=doc(id),draft=doc(id,'streamcount',p=>p.nodes.widget.props.channelLogin='DraftSecret'),isPublished=1,archived=null}={})=>db.prepare('INSERT INTO pages VALUES (?,?,?,?,?,?,?,?)').run(id,site,slug,'draft-slug',draft,published,isPublished,archived);
 const reads=[];
 const reader={async read(env,site,broadcaster){reads.push({site,broadcaster});return {state:'fresh',streamStatus:'live',observedAt:'2026-12-02T18:00:00Z',viewerCount:12};}};
 return {db,page,queries,reads,reader,env:{DB,...credentials}};
}

test('route projects only the exact active published site-scoped authored node and current connected broadcaster',async t=>{
 const {page,db,queries,reads,reader,env}=dbFixture(t);page();
 const route=req=>creatorLiveRoute(req,env,'site-default',reader);
 let res=await route(request());assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/);
 assert.deepEqual((await res.json()).data,{state:'fresh',streamStatus:'live',observedAt:'2026-12-02T18:00:00Z',viewerCount:null});
 assert.deepEqual(reads,[{site:'site-default',broadcaster:'12345'}]);
 assert.deepEqual(queries[0].values,['site-default','published']);assert.deepEqual(queries[1].values,['site-default','fixturechannel']);
 db.prepare('UPDATE pages SET published_content_json=? WHERE id=?').run(doc('page','streamcount'),'page');
 res=await route(request());assert.equal((await res.json()).data.viewerCount,12);
 const before=reads.length;
 assert.equal((await route(request('widget','draft-slug'))).status,404);
 assert.equal((await route(request('unknown'))).status,404);
 assert.equal((await creatorLiveRoute(request(),env,'other',reader)).status,404);
 assert.equal(reads.length,before);
 db.exec(`UPDATE site_twitch_connections SET status='revoked'`);
 res=await route(request());assert.equal((await res.json()).data.state,'unavailable');assert.equal(reads.length,before,'revocation checked before even cached provider read');
 db.exec(`UPDATE site_twitch_connections SET status='connected',site_id='other'`);
 assert.equal((await (await route(request())).json()).data.state,'unavailable');assert.equal(reads.length,before);
});

test('optional stream metadata projection follows only the exact published switches, not draft settings or cached extras',async t=>{
 const {page,db,env}=dbFixture(t);page('page',{draft:doc('page','live',p=>Object.assign(p.nodes.widget.props,{showStreamTitle:true,showCategory:true,showStartTime:true}))});
 let reading={state:'fresh',streamStatus:'live',observedAt:'2026-12-02T18:00:00Z',viewerCount:10,streamTitle:'<b>Stream title</b>',streamCategory:'Adventure',streamStartedAt:'2026-12-02T17:00:00.000Z',streamGameId:'494131',streamTitleExact:' PRIVATE RAW ',user_id:'private-id',thumbnail:'https://upstream.test/preview',arbitrary:'secret'};
 const reader={async read(){return reading;}};
 const route=async()=>(await (await creatorLiveRoute(request(),env,'site-default',reader)).json()).data;
 const base={state:'fresh',streamStatus:'live',observedAt:'2026-12-02T18:00:00Z',viewerCount:null};
 assert.deepEqual(await route(),base,'draft toggles do not opt public API into metadata');
 const published=(type,props)=>db.prepare('UPDATE pages SET published_content_json=?').run(doc('page',type,p=>Object.assign(p.nodes.widget.props,props)));
 published('live',{showStreamTitle:true});assert.deepEqual(await route(),{...base,streamTitle:'<b>Stream title</b>'});
 published('live',{showCategory:true,showStartTime:true});assert.deepEqual(await route(),{...base,streamCategory:'Adventure',streamStartedAt:'2026-12-02T17:00:00.000Z'});
 published('streamcount',{showStreamTitle:true,showCategory:true,showStartTime:true});assert.deepEqual(await route(),{...base,viewerCount:10},'streamcount cannot disclose metadata through injected live props');
 published('live',{showStreamTitle:true,showCategory:true,showStartTime:true});
 reading={...reading,state:'stale'};assert.deepEqual(await route(),{...base,state:'stale',streamTitle:'<b>Stream title</b>',streamCategory:'Adventure',streamStartedAt:'2026-12-02T17:00:00.000Z'});
 reading={...reading,streamTitle:'x'.repeat(281),streamCategory:'\u0000unsafe',streamStartedAt:'2026-12-02T19:00:00Z'};assert.deepEqual(await route(),{...base,state:'stale'});
 reading={...reading,state:'fresh',streamStatus:'not_listed',streamTitle:'Old data',streamCategory:'Old category',streamStartedAt:'2026-12-02T17:00:00Z'};assert.deepEqual(await route(),{...base,streamStatus:'not_listed'});
 reading={...reading,state:'unavailable',streamStatus:null,observedAt:null,viewerCount:null};assert.deepEqual(await route(),{state:'unavailable',streamStatus:null,observedAt:null,viewerCount:null});
});

test('route rejects unbound, hidden, detached, improperly nested, draft-only, archived and forged requests before provider credentials/network',async t=>{
 const {page,db,reader,env,reads,queries}=dbFixture(t);page();
 const route=req=>creatorLiveRoute(req,env,'site-default',reader);
 for(const req of [request('widget','published','desktop',{method:'POST'}),new Request(endpoint+'?slug=published&node=widget&device=desktop'),request('widget','published','desktop',{headers:{'X-Creator-Live-Refresh':'1',Origin:'https://evil.test'}}),request('widget','published','desktop',{headers:{'X-Creator-Live-Refresh':'1','Sec-Fetch-Site':'cross-site'}}),new Request(endpoint+'?slug=published&node=widget&device=desktop&channel=foreign',{headers:{'X-Creator-Live-Refresh':'1'}}),new Request(endpoint+'?slug=published&node=widget&node=other&device=desktop',{headers:{'X-Creator-Live-Refresh':'1'}}),new Request(endpoint+'?slug=published&node=widget&device=desktop&preview=1',{headers:{'X-Creator-Live-Refresh':'1'}}),request('widget','published','watch')])assert.ok((await route(req)).status>=400);
 assert.equal(queries.length,0);
 const transforms=[p=>p.nodes.group.children=[],p=>p.nodes.widget.parentId='root',p=>p.nodes.widget.visibility={desktop:false},p=>p.nodes.group.visibility={desktop:false},p=>p.nodes.root.visibility=false,p=>p.nodes.group.type='text',p=>{p.nodes.group.type='accordion';p.nodes.group.metadata={contentVersion:1};},p=>p.nodes.group.type='schedule',p=>{p.nodes.group.type='card';p.nodes.group.metadata={cardContentVersion:1};},p=>p.nodes.widget.metadata={},p=>p.nodes.widget.props.channelLogin='https://evil.test/channel',p=>p.nodes.widget.children=['group'],p=>p.settings.access='private',p=>p.nodes.widget.props.title=''];
 for(const transform of transforms){db.prepare('UPDATE pages SET published_content_json=?').run(doc('page','live',transform));assert.equal((await route(request())).status,404,String(transform));}
 const foreignDoc=JSON.parse(doc());foreignDoc.siteId='other';db.prepare('UPDATE pages SET published_content_json=?').run(JSON.stringify(foreignDoc));assert.equal((await route(request())).status,404,'foreign Page Model site ID fails closed');
 db.prepare('UPDATE pages SET published_content_json=?,is_published=0').run(doc());assert.equal((await route(request())).status,404);
 db.exec(`UPDATE pages SET is_published=1,archived_at='now'`);assert.equal((await route(request())).status,404);
 db.exec(`UPDATE pages SET archived_at=NULL; UPDATE sites SET status='archived' WHERE id='site-default'`);assert.equal((await route(request())).status,404);
 assert.equal(reads.length,0);
});

test('route uses the site-owned Twitch connection, never a legacy per-user row or a foreign site connection',async t=>{
 const {page,db,reader,env,reads}=dbFixture(t);page();
 const check=async (site='site-default',settings=env)=>(await (await creatorLiveRoute(request(),settings,site,reader)).json()).data?.state;
 assert.equal(await check(),'fresh');
 // The connection belongs to the site, even when its original admin is gone.
 db.exec(`UPDATE site_twitch_connections SET connected_by_user_id=NULL`);
 assert.equal(await check('site-default',{...env,SITE_MEMBERSHIP_ENFORCEMENT:'enabled'}),'fresh');
 db.exec(`UPDATE site_twitch_connections SET status='reauthorization_required'`);
 assert.equal(await check(),'unavailable','an active legacy row is not a fallback');
 page('foreign',{site:'other',published:doc('foreign')});
 db.exec(`UPDATE site_twitch_connections SET site_id='other',status='connected'`);
 assert.equal(await check(),'unavailable');
 assert.equal(await check('other'),'unavailable','non-default site gated when the existing flag is off');
 assert.equal(await check('other',{...env,SITE_MEMBERSHIP_ENFORCEMENT:'enabled'}),'fresh');
 assert.deepEqual(reads,[{site:'site-default',broadcaster:'12345'},{site:'site-default',broadcaster:'12345'},{site:'other',broadcaster:'12345'}]);
});

test('app token and Helix requests reject redirect responses without following them on older Workers',async()=>{
 for(const phase of ['token','streams']){
  const calls=[];
  const reader=createCreatorLiveReader({fetchImpl:async(url,init)=>{
   const u=new URL(url); calls.push(u.hostname);
   assert.equal(init.redirect,'manual');
   if(u.hostname==='id.twitch.tv'&&phase==='streams'){
    return Response.json({access_token:'app-token',token_type:'bearer',expires_in:3600});
   }
   return new Response(null,{status:302,headers:{Location:'https://redirect-target.invalid/'}});
  }});
  assert.equal((await reader.read(credentials,'site-default','12345')).state,'unavailable');
  assert.deepEqual(calls,phase==='token'?['id.twitch.tv']:['id.twitch.tv','api.twitch.tv']);
 }
});

function providerFixture(){
 let time=Date.parse('2026-12-02T18:00:00Z'),mode='live';const calls=[];
 const reader=createCreatorLiveReader({now:()=>time,fetchImpl:async(url,init)=>{
  const u=new URL(url);calls.push({url:u,init});assert.equal(init.redirect,'manual');assert.ok(init.signal);
  if(u.hostname==='id.twitch.tv'){
   assert.equal(u.pathname,'/oauth2/token');assert.equal(init.method,'POST');assert.equal(String(init.body),new URLSearchParams({client_id:credentials.TWITCH_CLIENT_ID,client_secret:credentials.TWITCH_CLIENT_SECRET,grant_type:'client_credentials'}).toString());
   assert.equal(u.search,'');return Response.json({access_token:'app-token',token_type:'bearer',expires_in:3600});
  }
  assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/streams');assert.equal(u.searchParams.get('first'),'1');assert.equal(init.headers.Authorization,'Bearer app-token');assert.equal(init.headers['Client-Id'],'fixture-client');assert.deepEqual([...u.searchParams.keys()],['user_id','first']);
  if(mode==='error')return Response.json({message:'private upstream response'}, {status:503});
  if(mode==='rejected')return Response.json({message:'private upstream response'}, {status:401});
  if(mode==='unlisted')return Response.json({data:[]});
  if(mode==='mismatch')return Response.json({data:[{user_id:'98765',type:'live',viewer_count:44,game_id:'494131'}]});
  if(mode==='bad-count')return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:-1}]});
  if(mode==='details')return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:7,title:' Kaland 🎮 ',game_id:'494131',game_name:'Adventure',started_at:'2026-12-02T17:00:00Z',user_name:'private display name',thumbnail_url:'https://upstream.test/image',tags:['private tag']}]});
  if(mode==='malformed-details')return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:3,title:'💥'.repeat(500),game_id:'01',game_name:'\u0000bad category',started_at:'2028-12-02T17:00:00Z'}]});
  if(mode==='uncategorized')return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:0,game_id:'',game_name:''}]});
  if(mode==='numeric-game-id')return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:0,game_id:494131,game_name:'Adventure'}]});
  return Response.json({data:[{user_id:u.searchParams.get('user_id'),type:'live',viewer_count:0,user_name:'private unrelated response fields'}]});
 }});
 return {reader,calls,advance:ms=>{time+=ms},mode:value=>{mode=value},time:()=>time};
}

test('Helix metadata comes from the same bounded call and cache, with malformed/empty fields omitted',async()=>{
 const {reader,calls,mode,advance,time}=providerFixture();const read=()=>reader.read(credentials,'site-default','12345');
 mode('details');const sample=await read();assert.deepEqual(sample,{state:'fresh',streamStatus:'live',observedAt:new Date(time()).toISOString(),viewerCount:7,streamTitle:'Kaland 🎮',streamTitleExact:' Kaland 🎮 ',streamCategory:'Adventure',streamStartedAt:'2026-12-02T17:00:00.000Z',streamGameId:'494131'});assert.equal(calls.length,2);
 assert.deepEqual(await read(),sample);assert.equal(calls.length,2);
 advance(LIVE_FRESH_MS);mode('error');assert.deepEqual(await read(),{...sample,state:'stale'});assert.equal(calls.length,3);
 advance(LIVE_FRESH_MS);mode('malformed-details');const cleaned=await read();assert.deepEqual(cleaned,{state:'fresh',streamStatus:'live',observedAt:new Date(time()).toISOString(),viewerCount:3},'invalid optional values must not break genuine status/count');
 advance(LIVE_FRESH_MS);mode('unlisted');const empty=await read();assert.deepEqual(empty,{state:'fresh',streamStatus:'not_listed',observedAt:new Date(time()).toISOString(),viewerCount:null});
 advance(LIVE_FRESH_MS);mode('uncategorized');assert.equal((await read()).streamGameId,undefined);
 advance(LIVE_FRESH_MS);mode('numeric-game-id');assert.equal((await read()).streamGameId,undefined);
});

test('category evidence is cache-keyed to exact site and broadcaster, not reused across unrelated bindings',async()=>{
 const {reader,calls,mode}=providerFixture();
 mode('details');assert.equal((await reader.read(credentials,'site-default','12345')).streamGameId,'494131');assert.equal(calls.length,2);
 mode('mismatch');assert.equal((await reader.read(credentials,'other','12345')).state,'unavailable');
 assert.equal((await reader.read(credentials,'site-default','67890')).state,'unavailable');assert.equal(calls.length,4);
 assert.equal((await reader.read(credentials,'site-default','12345')).streamGameId,'494131');assert.equal(calls.length,4);
});

test('official app-token fixture: truthful zero/unlisted/unknown, fresh/stale cache, cooldown and 401 without auto retry',async()=>{
 const {reader,calls,advance,mode,time}=providerFixture();const read=()=>reader.read(credentials,'site-default','12345');
 assert.equal((await reader.read({},'site-default','12345')).state,'unavailable');assert.equal((await reader.read(credentials,'site-default','not-an-id')).state,'unavailable');assert.equal(calls.length,0);
 const fresh=await read();assert.deepEqual(fresh,{state:'fresh',streamStatus:'live',observedAt:new Date(time()).toISOString(),viewerCount:0});assert.equal(calls.length,2);
 assert.deepEqual(await read(),fresh);assert.equal(calls.length,2);
 advance(LIVE_FRESH_MS);mode('error');const stale=await read();assert.deepEqual(stale,{...fresh,state:'stale'});assert.equal(calls.length,3);assert.deepEqual(await read(),stale);assert.equal(calls.length,3);
 advance(LIVE_STALE_MS+1);assert.equal((await read()).state,'unavailable');assert.equal(calls.length,4);
 advance(LIVE_FRESH_MS);mode('unlisted');const empty=await read();assert.equal(empty.streamStatus,'not_listed');assert.equal(empty.viewerCount,null);assert.equal(empty.state,'fresh');
 advance(LIVE_FRESH_MS);mode('rejected');let before=calls.length;assert.equal((await read()).state,'stale');assert.equal(calls.length,before+1,'never retry 401 anonymously in same request');
 assert.equal((await read()).state,'stale');assert.equal(calls.length,before+1);
 advance(LIVE_FRESH_MS);mode('live');before=calls.length;assert.equal((await read()).state,'fresh');assert.equal(calls.length,before+2,'explicit later refresh gets new app token');
});

test('bounded per-isolate provider budget, site-scoped cache and in-flight request guard',async()=>{
 const {reader,calls,mode,advance}=providerFixture();
 mode('mismatch');assert.equal((await reader.read(credentials,'site-default','12345')).state,'unavailable');
 mode('bad-count');assert.equal((await reader.read(credentials,'other','12345')).state,'unavailable');assert.equal(calls.length,3);
 advance(LIVE_FRESH_MS);mode('live');for(let i=0;i<80;i++)await reader.read(credentials,'site-default',String(i+1));
 assert.equal(calls.length,LIVE_REQUEST_BUDGET,'provider budget includes app token request, bounded even across many canonical ids');
 let release;let inFlightCalls=0;const slowReader=createCreatorLiveReader({fetchImpl:async url=>{
  inFlightCalls++;if(new URL(url).hostname==='id.twitch.tv'){await new Promise(r=>release=r);return Response.json({access_token:'app-token',expires_in:3600,token_type:'bearer'});}
  return Response.json({data:[]});
 }});
 const pending=slowReader.read(credentials,'site-default','12345');await Promise.resolve();
 assert.equal((await slowReader.read(credentials,'site-default','12345')).state,'unavailable');assert.equal(inFlightCalls,1);
 release();assert.equal((await pending).streamStatus,'not_listed');assert.equal(inFlightCalls,2);
});
