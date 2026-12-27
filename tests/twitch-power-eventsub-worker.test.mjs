import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {deriveChatbotProviderEventSecret} from '../src/core/chatbot-provider-events.ts';

const bundle=process.env.POWER_EVENTSUB_WORKER_BUNDLE;
const root='isolated_power_eventsub_root_123456789';
const canonical='https://power-a.test',peer='https://power-b.test';
const path='/api/integrations/twitch/chatbot/events/webhook',generation='00000000-0000-4000-8000-000000000001';
const callback=origin=>origin+path+'?generation='+generation;
const types=['channel.bits.use','channel.custom_power_up_redemption.add'];
const binding={TWITCH_CHATBOT_EVENTSUB_SECRET:root,SITE_HOST_BINDINGS:JSON.stringify({'power-a.test':'site-default','power-b.test':'site-other'})};
function statements(sql){return JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\nb='';out=[]\nfor line in sys.stdin.read().splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:sql+'\n',encoding:'utf8'}));}
async function exec(db,sql){for(const stmt of statements(sql))await db.prepare(stmt).run();}
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
const read=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results;
const write=async(db,sql,...params)=>db.prepare(sql).bind(...params).run();
const flow=(id,type,vars)=>({id,schemaVersion:1,revision:1,enabled:true,trigger:{kind:type},entry:'chat',nodes:[{id:'chat',kind:'action',action:{kind:'chat.reply',text:vars.map(v=>'{{'+v+'}}').join(' ')}}],edges:[]});
const rows=[{site:'site-default',origin:canonical,broadcaster:'100',bot:'101'},{site:'site-other',origin:peer,broadcaster:'200',bot:'201'}];
async function signed(mf,t,type,event,delivery,kind='notification',origin=t.origin){
 const timestamp=new Date().toISOString(),version=type==='channel.hype_train.progress'?'2':'1';
 const subscription={id:t.site+'-'+type.replaceAll('.','-'),type,version,status:kind==='revocation'?'authorization_revoked':'enabled',condition:{broadcaster_user_id:t.broadcaster,...(type.startsWith("channel.shoutout.")?{moderator_user_id:t.broadcaster}:{})},transport:{method:'webhook',callback:callback(t.origin)}};
 const raw=JSON.stringify(kind==='revocation'?{subscription}:{subscription,event});
 const secret=await deriveChatbotProviderEventSecret(binding,t.site,type,generation);
 const signature='sha256='+createHmac('sha256',secret).update(delivery+timestamp+raw).digest('hex');
 return mf.dispatchFetch(callback(origin),{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':signature,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':type,'Twitch-Eventsub-Subscription-Version':version},body:raw});
}
test('0080 actual Worker and isolated D1: absent-schema fence, legacy preservation, signed Power-ups, overlap and peer-host fence',{skip:!bundle,timeout:60000},async t=>{
 let outbound=0;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:binding,outboundService:()=>{outbound++;return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-10000;
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT NOT NULL,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates'])await exec(db,migration(name));
 for(const x of rows){
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified','now')",new URL(x.origin).hostname,x.site);
  await write(db,"INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected')",'owner-'+x.site,x.site,x.broadcaster,JSON.stringify(['bits:read']));
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot);
  await write(db,"INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)",x.site,x.broadcaster,x.bot,at);
  const draft=JSON.stringify({flows:[flow('built',types[0],['event.amount','event.power_up_type']),flow('custom',types[1],['event.amount','event.is_free','event.reward_id'])]});
  await write(db,"INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)",x.site,draft,draft,at);
  await write(db,"INSERT INTO chatbot_provider_event_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,'channel.raid',?,?,?,?,?,'enabled',?,?)",x.site,'legacy-'+x.site,'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 }
 const [a,b]=rows,power={broadcaster_user_id:a.broadcaster,user_id:'101010',bits:25,type:'power_up',power_up:{type:'celebration'},custom_power_up:null,message:{text:'PRIVATE_CHAT'}};
 assert.equal((await signed(mf,a,types[0],power,'missing')).status,503);
 for(let i=0;i<2;i++)await exec(db,migration('0080_chatbot_provider_power_events'));
 assert.equal((await read(db,'SELECT * FROM chatbot_provider_event_subscriptions')).length,2);
 for(const x of rows)for(const type of types)await write(db,"INSERT INTO chatbot_provider_power_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)",x.site,type,x.site+'-'+type.replaceAll('.','-'),'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 const custom={id:'private-redemption',broadcaster_user_id:a.broadcaster,user_id:a.broadcaster,status:'fulfilled',redeemed_at:new Date(Date.now()-100).toISOString(),custom_power_up:{id:'custom-1',bits:100,title:'PRIVATE_TITLE'},user_input:'PRIVATE_INPUT'};
 assert.equal((await signed(mf,a,types[0],{...power,type:'cheer',user_id:null},'cheer')).status,204);
 assert.equal((await signed(mf,a,types[0],power,'builtin')).status,204);
 assert.equal((await signed(mf,a,types[0],power,'builtin')).status,204);
 assert.equal((await signed(mf,a,types[1],custom,'free')).status,204);
 assert.equal((await signed(mf,a,types[1],custom,'free-redelivery')).status,204);
 assert.equal((await signed(mf,b,types[0],{...power,broadcaster_user_id:b.broadcaster},'builtin')).status,404);
 assert.equal((await signed(mf,b,types[0],{...power,broadcaster_user_id:b.broadcaster},'wrong-host','notification',a.origin)).status,403);
 const result=await read(db,'SELECT site_id,flow_id,variables_json,status FROM chatbot_flow_runs ORDER BY flow_id');assert.equal(result.length,2);
 assert.deepEqual(result.map(r=>[r.site_id,r.flow_id,JSON.parse(r.variables_json)]),[['site-default','built',{'event.amount':25,'event.power_up_type':'celebration'}],['site-default','custom',{'event.amount':0,'event.is_free':true,'event.reward_id':'custom-1'}]]);
 assert.doesNotMatch(JSON.stringify(await read(db,'SELECT * FROM chatbot_provider_power_receipts')),/PRIVATE|101010|private-redemption/);
 await assert.rejects(write(db,'UPDATE chatbot_provider_power_receipts SET amount=999 WHERE amount>0'),/POWER_EVENT_RECEIPT_IMMUTABLE/);
 await write(db,"UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id=?",a.site);
 assert.equal((await signed(mf,a,types[0],power,'scope-removed')).status,204);
 assert.equal((await read(db,'SELECT * FROM chatbot_flow_runs')).length,2);
 assert.equal((await signed(mf,a,types[1],custom,'revoked','revocation')).status,204);
 assert.deepEqual((await read(db,'SELECT status FROM chatbot_flow_runs ORDER BY flow_id')).map(r=>r.status),['active','cancelled']);
 assert.equal(outbound,0);assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});

test('0084 actual Worker and isolated D1: signed ad-break observation, no ad start, exact original timestamp and independent schema gate',{skip:!bundle,timeout:60000},async t=>{
 let outbound=0;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:binding,outboundService:()=>{outbound++;return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-10000,type='channel.ad_break.begin';
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates'])await exec(db,migration(name));
 for(const x of rows){
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified','now')",new URL(x.origin).hostname,x.site);
  await write(db,"INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected')",'owner-'+x.site,x.site,x.broadcaster,JSON.stringify(['channel:read:ads']));
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot);
  await write(db,"INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)",x.site,x.broadcaster,x.bot,at);
  const draft=JSON.stringify({flows:[flow('ad',type,['event.ad_duration_seconds','event.ad_is_automatic'])]});
  await write(db,"INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)",x.site,draft,draft,at);
 }
 const [a,b]=rows,ad={broadcaster_user_id:a.broadcaster,duration_seconds:60,is_automatic:true,started_at:new Date(Date.now()-100).toISOString(),requester_user_id:'987654321',requester_user_name:'PRIVATE_REQUESTER'};
 assert.equal((await signed(mf,a,type,ad,'missing-ad-schema')).status,503);
 for(let i=0;i<2;i++)await exec(db,migration('0084_chatbot_provider_ad_break'));
 assert.equal((await read(db,"SELECT name FROM sqlite_master WHERE name='chatbot_provider_power_subscriptions'")).length,0);
 for(const x of rows)await write(db,"INSERT INTO chatbot_provider_ad_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)",x.site,type,x.site+'-'+type.replaceAll('.','-'),'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 assert.equal((await signed(mf,a,type,ad,'actual-ad')).status,204);
 assert.equal((await signed(mf,a,type,{...ad,duration_seconds:90},'duplicate-ad')).status,204);
 assert.equal((await signed(mf,a,type,{...ad,started_at:new Date(at-1).toISOString()},'stale-ad')).status,204);
 assert.equal((await signed(mf,b,type,{...ad,broadcaster_user_id:b.broadcaster},'peer-ad')).status,404);
 assert.equal((await signed(mf,b,type,{...ad,broadcaster_user_id:b.broadcaster},'wrong-host-ad','notification',a.origin)).status,403);
 const result=await read(db,'SELECT site_id,flow_id,variables_json,status FROM chatbot_flow_runs');assert.equal(result.length,1);
 assert.deepEqual(result.map(r=>[r.site_id,r.flow_id,JSON.parse(r.variables_json)]),[['site-default','ad',{'event.ad_duration_seconds':60,'event.ad_is_automatic':true}]]);
 assert.doesNotMatch(JSON.stringify(await read(db,'SELECT * FROM chatbot_provider_ad_receipts')),/PRIVATE|987654321/);
 await assert.rejects(write(db,'UPDATE chatbot_provider_ad_receipts SET duration_seconds=999'),/AD_BREAK_RECEIPT_IMMUTABLE/);
 assert.equal((await signed(mf,a,type,ad,'revoked-ad','revocation')).status,204);
 assert.equal((await read(db,'SELECT status FROM chatbot_flow_runs'))[0].status,'cancelled');
 assert.equal(outbound,0);assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});

test('0085 actual Worker and isolated D1: signed shoutout observations, no shoutout send, duplicate and peer fence',{skip:!bundle,timeout:60000},async t=>{
 let outbound=0;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:binding,outboundService:()=>{outbound++;return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-10000,types=['channel.shoutout.create','channel.shoutout.receive'];
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates'])await exec(db,migration(name));
 for(const x of rows){
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified','now')",new URL(x.origin).hostname,x.site);
  await write(db,"INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected')",'owner-'+x.site,x.site,x.broadcaster,JSON.stringify(['moderator:manage:shoutouts']));
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot);
  await write(db,"INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)",x.site,x.broadcaster,x.bot,at);
  const draft=JSON.stringify({flows:types.map((type,i)=>flow('so'+i,type,['event.shoutout_channel_id','event.viewer_count']))});
  await write(db,"INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)",x.site,draft,draft,at);
 }

 const [a,b]=rows,body=(type,channel=a.broadcaster)=>({broadcaster_user_id:channel,...(type===types[0]?{to_broadcaster_user_id:'300'}:{from_broadcaster_user_id:'400'}),viewer_count:60,started_at:new Date(Date.now()-100).toISOString(),moderator_user_id:'987654321',moderator_user_name:'PRIVATE_MODERATOR'});
 assert.equal((await signed(mf,a,types[0],body(types[0]),'missing-so-schema')).status,503);
 for(let i=0;i<2;i++)await exec(db,migration('0085_chatbot_provider_shoutouts'));
 assert.equal((await read(db,"SELECT name FROM sqlite_master WHERE name='chatbot_provider_ad_subscriptions'")).length,0);
 for(const x of rows)for(const type of types)await write(db,"INSERT INTO chatbot_provider_shoutout_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)",x.site,type,x.site+'-'+type.replaceAll('.','-'),'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 for(const [i,type] of types.entries()){
  const so=body(type);
  assert.equal((await signed(mf,a,type,so,'actual-so-'+i)).status,204);
  assert.equal((await signed(mf,a,type,{...so,viewer_count:90},'duplicate-so-'+i)).status,204);
  assert.equal((await signed(mf,a,type,{...so,started_at:new Date(at-1).toISOString()},'stale-so-'+i)).status,204);
  assert.equal((await signed(mf,b,type,body(type,b.broadcaster),'peer-so-'+i)).status,404);
  assert.equal((await signed(mf,b,type,body(type,b.broadcaster),'wrong-host-so-'+i,'notification',a.origin)).status,403);
 }
 const result=await read(db,'SELECT site_id,flow_id,variables_json,status FROM chatbot_flow_runs ORDER BY flow_id');assert.equal(result.length,2);
 assert.deepEqual(result.map(r=>[r.site_id,r.flow_id,JSON.parse(r.variables_json)]),[['site-default','so0',{'event.shoutout_channel_id':'300','event.viewer_count':60}],['site-default','so1',{'event.shoutout_channel_id':'400','event.viewer_count':60}]]);
 assert.doesNotMatch(JSON.stringify(await read(db,'SELECT * FROM chatbot_provider_shoutout_receipts')),/PRIVATE|987654321/);
 await assert.rejects(write(db,'UPDATE chatbot_provider_shoutout_receipts SET viewer_count=999'),/SHOUTOUT_RECEIPT_IMMUTABLE/);
 assert.equal((await signed(mf,a,types[0],body(types[0]),'revoked-so','revocation')).status,204);
 assert.equal((await read(db,"SELECT status FROM chatbot_flow_runs WHERE flow_id='so0'"))[0].status,'cancelled');
 assert.equal(outbound,0);assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});

test('0086 actual Worker and isolated D1: signed Hype progress monotonic total, independent schema and no provider send',{skip:!bundle,timeout:60000},async t=>{
 let outbound=0;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:binding,outboundService:()=>{outbound++;return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-10000,type='channel.hype_train.progress';
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates'])await exec(db,migration(name));
 for(const x of rows){
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified','now')",new URL(x.origin).hostname,x.site);
  await write(db,"INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected')",'owner-'+x.site,x.site,x.broadcaster,JSON.stringify(['channel:read:hype_train']));
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot);
  await write(db,"INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)",x.site,x.broadcaster,x.bot,at);
  const draft=JSON.stringify({flows:[flow('hype-progress',type,['event.amount','event.level','event.hype_progress','event.hype_goal','event.hype_is_shared'])]});
  await write(db,"INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)",x.site,draft,draft,at);
 }

 const [a,b]=rows,hype={broadcaster_user_id:a.broadcaster,id:'private-train',total:100,level:1,progress:100,goal:500,is_shared_train:true,started_at:new Date(at-5000).toISOString(),expires_at:new Date(Date.now()+60000).toISOString(),top_contributions:[{user_id:'987654321',user_name:'PRIVATE_CONTRIBUTOR'}]};
 assert.equal((await signed(mf,a,type,hype,'missing-hype-schema')).status,503);
 for(let i=0;i<2;i++)await exec(db,migration('0086_chatbot_provider_hype_progress'));
 assert.equal((await read(db,"SELECT name FROM sqlite_master WHERE name='chatbot_provider_ad_subscriptions'")).length,0);
 for(const x of rows)await write(db,"INSERT INTO chatbot_provider_hype_progress_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)",x.site,type,x.site+'-'+type.replaceAll('.','-'),'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 assert.equal((await signed(mf,a,type,hype,'hype-first')).status,204);
 assert.equal((await signed(mf,a,type,{...hype,total:150,progress:150},'hype-higher')).status,204);
 assert.equal((await signed(mf,a,type,{...hype,total:120,progress:120},'hype-lower')).status,204);
 assert.equal((await signed(mf,a,type,{...hype,total:150,progress:150,goal:600},'hype-duplicate')).status,204);
 assert.equal((await signed(mf,b,type,{...hype,broadcaster_user_id:b.broadcaster},'peer-hype')).status,404);
 assert.equal((await signed(mf,b,type,{...hype,broadcaster_user_id:b.broadcaster},'wrong-host-hype','notification',a.origin)).status,403);
 const result=await read(db,'SELECT site_id,flow_id,variables_json,status FROM chatbot_flow_runs ORDER BY created_at');assert.equal(result.length,2);
 assert.deepEqual(result.map(r=>[r.site_id,r.flow_id,JSON.parse(r.variables_json)]),[['site-default','hype-progress',{'event.amount':100,'event.level':1,'event.hype_progress':100,'event.hype_goal':500,'event.hype_is_shared':true}],['site-default','hype-progress',{'event.amount':150,'event.level':1,'event.hype_progress':150,'event.hype_goal':500,'event.hype_is_shared':true}]]);
 assert.equal((await read(db,'SELECT * FROM chatbot_provider_event_receipts')).length,2);
 assert.doesNotMatch(JSON.stringify(await read(db,'SELECT * FROM chatbot_provider_hype_progress_receipts')),/PRIVATE|987654321|private-train/);
 await assert.rejects(write(db,'UPDATE chatbot_provider_hype_progress_receipts SET total=999'),/HYPE_PROGRESS_RECEIPT_IMMUTABLE/);
 assert.equal((await signed(mf,a,type,hype,'revoked-hype','revocation')).status,204);
 assert.ok((await read(db,'SELECT status FROM chatbot_flow_runs')).every(r=>r.status==='cancelled'));
 assert.equal(outbound,0);assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});

test('0087 actual Worker and isolated D1: signed Creator Goal lifecycle, progress decrease, independent schema and no provider send',{skip:!bundle,timeout:60000},async t=>{
 let outbound=0;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:binding,outboundService:()=>{outbound++;return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-10000,types=['channel.goal.begin','channel.goal.progress','channel.goal.end'];
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0046_chatbot_provider_events','0051_chatbot_provider_redemptions','0053_chatbot_provider_aggregates'])await exec(db,migration(name));
 for(const x of rows){
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified','now')",new URL(x.origin).hostname,x.site);
  await write(db,"INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected')",'owner-'+x.site,x.site,x.broadcaster,JSON.stringify(['channel:read:goals']));
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot);
  await write(db,"INSERT INTO chatbot_subscriptions(site_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES(?,?,?,'https://chat.test','enabled',?)",x.site,x.broadcaster,x.bot,at);
  const draft=JSON.stringify({flows:types.map((type,i)=>flow('goal'+i,type,['event.goal_type','event.goal_current','event.goal_target',...(i===2?['event.goal_achieved']:[])]))});
  await write(db,"INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)",x.site,draft,draft,at);
 }


 const [a,b]=rows,started=new Date(at+100).toISOString(),body=(type,channel=a.broadcaster)=>({broadcaster_user_id:channel,id:'private-goal',type:'follow',current_amount:80,target_amount:100,started_at:started,description:'PRIVATE_DESCRIPTION',...(type===types[2]?{ended_at:new Date(Date.now()-100).toISOString(),is_achieved:false}:{})});
 assert.equal((await signed(mf,a,types[0],body(types[0]),'missing-goal-schema')).status,503);
 for(let i=0;i<2;i++)await exec(db,migration('0087_chatbot_provider_goals'));
 assert.equal((await read(db,"SELECT name FROM sqlite_master WHERE name='chatbot_provider_hype_progress_subscriptions'")).length,0);
 for(const x of rows)for(const type of types)await write(db,"INSERT INTO chatbot_provider_goal_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at) VALUES(?,?,?,?,?,?,?,'enabled',?,?)",x.site,type,x.site+'-'+type.replaceAll('.','-'),'owner-'+x.site,x.broadcaster,callback(x.origin),generation,at,at);
 assert.equal((await signed(mf,a,types[1],body(types[1]),'goal-progress-first')).status,204);
 assert.equal((await signed(mf,a,types[0],body(types[0]),'goal-begin')).status,204);
 assert.equal((await signed(mf,a,types[0],body(types[0]),'goal-begin-duplicate')).status,204);
 assert.equal((await signed(mf,a,types[1],{...body(types[1]),current_amount:70},'goal-decrease')).status,204);
 assert.equal((await signed(mf,a,types[1],{...body(types[1]),current_amount:70},'goal-edit')).status,204);
 const end=body(types[2]);assert.equal((await signed(mf,a,types[2],end,'goal-end')).status,204);
 assert.equal((await signed(mf,a,types[2],end,'goal-end-duplicate')).status,204);
 assert.equal((await signed(mf,b,types[1],body(types[1],b.broadcaster),'peer-goal')).status,404);
 assert.equal((await signed(mf,b,types[1],body(types[1],b.broadcaster),'wrong-host-goal','notification',a.origin)).status,403);
 const result=await read(db,'SELECT site_id,flow_id,variables_json,status FROM chatbot_flow_runs ORDER BY created_at');
 assert.equal(result.length,5);assert.ok(result.every(r=>r.site_id==='site-default'));
 assert.deepEqual(result.filter(r=>r.flow_id==='goal1').map(r=>JSON.parse(r.variables_json)['event.goal_current']),[80,70,70]);
 assert.equal(JSON.parse(result.find(r=>r.flow_id==='goal2').variables_json)['event.goal_achieved'],false);
 assert.doesNotMatch(JSON.stringify(await read(db,'SELECT * FROM chatbot_provider_goal_receipts')),/PRIVATE_DESCRIPTION|private-goal/);
 await assert.rejects(write(db,'UPDATE chatbot_provider_goal_receipts SET current_amount=75'),/GOAL_RECEIPT_IMMUTABLE/);
 assert.equal((await signed(mf,a,types[1],body(types[1]),'revoked-goal','revocation')).status,204);
 assert.ok((await read(db,"SELECT status FROM chatbot_flow_runs WHERE flow_id='goal1'")).every(r=>r.status==='cancelled'));
 assert.equal(outbound,0);assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});

test('P2.1 actual private signed chat Worker: gated quote revision, peer-host denial, replay and archived cancellation',{skip:!bundle,timeout:60000},async t=>{
 const key='isolated-private-quote-crypto-key-1234567890',sends=[],outbound=[];
 const {encryptTwitchToken}=await import('../src/core/twitch-crypto.ts');
 const {compileDraft,emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const env={...binding,TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:key,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',CREATOR_QUOTE_LIBRARY_READY:'enabled',TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY:'enabled'};
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:env,outboundService:async request=>{
  const u=new URL(request.url);outbound.push(u.origin+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token')return Response.json({access_token:'app-token',expires_in:3600,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'private-sent',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));t.after(async()=>await mf.dispose());
 const db=await mf.getD1Database('DB'),at=Date.now()-4000,stamp=new Date(at).toISOString(),expiry=new Date(at+3600000).toISOString();
 await exec(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES sites(id),status TEXT NOT NULL,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,broadcaster_login TEXT NOT NULL,scopes_json TEXT,status TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 for(const name of ['0043_chatbot_foundation','0044_chatbot_automation','0050_chatbot_chat_inbox','0088_community_quote_library'])await exec(db,migration(name));
 const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',chatPath='/api/integrations/twitch/chatbot/webhook';
 for(const x of rows){
  const token=await encryptTwitchToken(key,'fixture-'+x.site);
  await write(db,"INSERT INTO sites VALUES(?,?,'active')",x.site,x.site);
  await write(db,"INSERT INTO site_domains VALUES(?,?,'verified',?)",new URL(x.origin).hostname,x.site,stamp);
  await write(db,`INSERT INTO site_twitch_connections VALUES(?,?,?,'channel',?,'connected',?,?,?,?,?,?,?,NULL,NULL)`,'channel-'+x.site,x.site,x.broadcaster,'["channel:bot"]',token.ciphertext,token.iv,token.ciphertext,token.iv,expiry,stamp,stamp);
  await write(db,`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at) VALUES(?,?,?,?,?,'bot',?,?,?,?,?,?,'connected',?,?)`,'bot-'+x.site,x.site,'owner',x.broadcaster,x.bot,token.ciphertext,token.iv,token.ciphertext,token.iv,'["user:read:chat","user:write:chat","user:bot"]',expiry,stamp,stamp);
  await write(db,"INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,'enabled',?)",x.site,'private-'+x.site,x.broadcaster,x.bot,x.origin+chatPath,at);
  const compiled=compileDraft({...emptyDraft,commands:['quote','race'].map(trigger=>({id:trigger,trigger,template:'{{random.choice}}',quoteBinding:{quotes:[{quoteId:id,revision:1}],discloseToChat:true},enabled:true,globalCooldownSeconds:5,userCooldownSeconds:15}))},{siteId:x.site,channelId:x.broadcaster,botUserId:x.bot},1);assert.equal(compiled.ok,true);
  const d=JSON.stringify(compiled.draft);await write(db,"INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)",x.site,d,d,at);
  await write(db,"INSERT INTO community_quote_library VALUES(?,?,1,?,'active',?,?,'create',?,?)",x.site,id,x===rows[0]?'Canonical quote':'Peer quote',crypto.randomUUID(),'owner',at,at);
 }
 async function chat(x,msg,text,origin=x.origin){const timestamp=new Date().toISOString(),delivery='delivery-'+msg,subscription={id:'private-'+x.site,type:'channel.chat.message',version:'1',status:'enabled',condition:{broadcaster_user_id:x.broadcaster,user_id:x.bot},transport:{method:'webhook',callback:x.origin+chatPath}},event={broadcaster_user_id:x.broadcaster,chatter_user_id:'300',chatter_user_login:'viewer',chatter_user_name:'Viewer',message_id:msg,message:{text},badges:[]};const raw=JSON.stringify({subscription,event});const sig='sha256='+createHmac('sha256',root).update(delivery+timestamp+raw).digest('hex');return mf.dispatchFetch(origin+chatPath,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':sig,'Twitch-Eventsub-Message-Type':'notification','Twitch-Eventsub-Subscription-Type':'channel.chat.message','Twitch-Eventsub-Subscription-Version':'1','Content-Type':'application/json'},body:raw,redirect:'manual'});}
 async function waitOutbox(id,expect){const deadline=Date.now()+10000;let status;while(Date.now()<deadline){status=(await read(db,'SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id=?',rows[0].site,id))[0]?.status;if(status&&status!=='reserved')break;await new Promise(r=>setTimeout(r,25));}assert.equal(status,expect);}
 assert.equal((await chat(rows[0],'first-quote','!quote')).status,204);await waitOutbox('first-quote','sent');assert.equal(sends.length,1);assert.equal(sends[0].message,'Canonical quote');
 assert.equal((await chat(rows[0],'first-quote','!quote')).status,204);
 assert.ok([403,404].includes((await chat(rows[1],'peer-quote','!quote')).status));
 assert.equal((await chat(rows[1],'wrong-origin','!quote',canonical)).status,503,'mismatched subscription binding closes at the private projection boundary');
 await write(db,"UPDATE community_quote_library SET revision=2,state='archived',last_request_id=?,operation='archive',updated_at_ms=? WHERE site_id=? AND quote_id=?",crypto.randomUUID(),Date.now(),rows[0].site,id);
 assert.equal((await chat(rows[0],'archived-quote','!race')).status,204);await waitOutbox('archived-quote','cancelled');assert.equal(sends.length,1);
 assert.equal((await read(db,"SELECT quote_text FROM community_quote_library WHERE site_id=?",rows[1].site))[0].quote_text,'Peer quote');
 assert.equal((await read(db,"SELECT count(*) AS n FROM chatbot_outbox WHERE site_id=?",rows[1].site))[0].n,0);
 assert.ok(outbound.every(u=>u.endsWith('/oauth2/token')||u.endsWith('/helix/chat/messages')));assert.deepEqual(await read(db,'PRAGMA foreign_key_check'),[]);
});
