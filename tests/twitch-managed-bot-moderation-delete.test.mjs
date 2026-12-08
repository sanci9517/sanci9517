import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {prepareInitialManagedBotGrant} from '../src/core/twitch-managed-bot-renewal.ts';
import {managedBotGrantProfileScopes} from '../src/core/twitch-managed-bot-credentials.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {activateManagedCommands,readManagedCommandActivation} from '../src/core/twitch-managed-bot-command-activation.ts';
import {prepareManagedBotCommandNotification} from '../src/core/twitch-managed-bot-command-runtime.ts';
import {readCurrentManagedRegistration} from '../src/core/twitch-managed-bot-registration-store.ts';
import {deriveManagedTwitchEventSubSecret} from '../src/core/twitch-managed-bot-eventsub-correlation.ts';
import {managedModerationDeleteAllowed,managedModerationDeletePolicy} from '../src/core/twitch-managed-bot-moderation-delete-policy.ts';
import {readManagedModerationDiagnostics} from '../src/core/twitch-managed-bot-moderation-diagnostics.ts';
import {hashTenantSessionToken} from '../src/core/auth/session.ts';
const now=Date.parse('2030-01-01T00:00:00Z'),base=now-20_000,root='test_managed_webhook_root_secret_1234567890',callback='https://a.example.test/api/integrations/twitch/chatbot/webhook';
const A='site-default',B='site-other',sites=[A,B],hosts=['https://a.example.test','https://b.example.test'];
const actorIds=['admin-a','admin-b'],sessionTokens=['v2.'+'a'.repeat(43),'v2.'+'b'.repeat(43)];
const moderation={mode:'enforce',rules:[{id:'phrase',kind:'phrase',terms:['secret spam'],exceptions:['not secret spam'],action:{kind:'delete'},exemptRoles:['subscriber','regular']}],regularUserIds:['333'],allowUserIds:['444']};
const migration=n=>readFileSync(new URL('../scripts/pending/'+n+'.sql',import.meta.url),'utf8');
let caseId=0;
async function setup(t,{profile='moderation'}={}){
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());sqlite.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('${A}','A','active'),('${B}','B','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,is_active INTEGER,email TEXT,display_name TEXT,role TEXT);INSERT INTO users VALUES('admin-a',1,'a@example.test','A','admin'),('admin-b',1,'b@example.test','B','admin');
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT UNIQUE,expires_at TEXT);CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);INSERT INTO site_memberships VALUES('admin-a','${A}','admin','active'),('admin-b','${B}','admin','active');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
 CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
 CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
 const sql=migration('0044_chatbot_automation');sqlite.exec(sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS chatbot_moderation_events'),sql.indexOf('CREATE TABLE IF NOT EXISTS chatbot_flow_runs')));
 const writes=[];let beforeSQL=()=>{};
 const DB={prepare(sql){const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{beforeSQL(sql,args);return stmt.get(...args)??null;},all:async()=>({results:stmt.all(...args)}),run:async()=>{beforeSQL(sql,args);writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});return {...query([]),bind:(...args)=>{assert.ok(args.length<=100,'D1 parameter cap');return query(args);}};}};
 const env={DB,TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'secret_'+(++caseId),TWITCH_TOKEN_ENCRYPTION_KEY:'tenant_encryption_key',TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:'operator_separate_encryption_key_1234',TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_USER_ID:'200',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':A,'b.example.test':B}),TWITCH_MANAGED_BOT_MODERATION_DELETE_READY:'enabled',TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS:JSON.stringify(sites)};
 const actors=[];for(let i=0;i<2;i++){
  const [site,uid,host]=[sites[i],String(100+i),hosts[i]],sessionHash=await hashTenantSessionToken(sessionTokens[i],site,new Request(host));assert.ok(sessionHash);
  sqlite.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run('session-'+i,actorIds[i],sessionHash,'2031-01-01T00:00:00.000Z');sqlite.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').run(new URL(host).hostname,site,'verified',new Date(base).toISOString());
  actors.push({userId:actorIds[i],sessionHash,host:{origin:host,hostname:new URL(host).hostname,siteId:site,requiresVerifiedDomain:true}});
  const key=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'owner-'+uid);
  sqlite.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run('conn-'+uid,site,uid,'connected','["channel:bot"]',key.ciphertext,key.iv,'refresh-placeholder','iv-placeholder','2030-01-01T02:00:00.000Z',null,null,null);
 }
 for(const name of ['0054_twitch_managed_bot_registration','0055_twitch_managed_bot_operator_grant','0057_twitch_managed_bot_registration_correlation','0058_twitch_managed_chatbot_commands','0060_twitch_managed_registration_recovery','0061_twitch_managed_registration_paired_recovery','0067_twitch_managed_registration_reconnect_recovery','0069_twitch_managed_operator_same_epoch_refresh'])sqlite.exec(migration(name));
 const op={client_id:'client',user_id:'200',login:'managedbot',scopes:[...managedBotGrantProfileScopes(profile)],expires_in:7200};
 const initial=await prepareInitialManagedBotGrant(env,'operator_access','operator_refresh',async()=>Response.json(op),base,profile);assert.equal(initial.code,'prepared');const row=initial.row;
 sqlite.prepare('INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)').run(row.generation,row.revision,row.status,row.clientId,row.botUserId,row.verifiedAt,row.expiresAt,row.nextValidationDueAt,row.ciphertext,row.iv);
 for(let i=0;i<2;i++){
  const site=sites[i],uid=String(100+i),attempt=(i?'b':'a').repeat(32),sub='sub-'+uid,generation=sqlite.prepare('SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?').get(site).generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attempt,site,'conn-'+uid,uid,generation,'1','200','client',callback,base,base+120000,base);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(base+1,attempt);
  sqlite.prepare('INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)').run(attempt,site,sub,'challenge-'+uid,2,base+2,base+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").run(sub,base+3,attempt);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(base+4,attempt);
  const compile=compileDraft({...emptyDraft,moderation,commands:[{id:'echo',trigger:'hello',template:'Hello',replyMode:'reply'}]},{siteId:site,channelId:uid,botUserId:'200'},1);assert.equal(compile.ok,true);sqlite.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)').run(site,JSON.stringify(compile.draft),base);
 }
 let mode='ok',hook=()=>{},calls=[];const old=globalThis.fetch;t.after(()=>{globalThis.fetch=old;});
 globalThis.fetch=async(url,init)=>{
  const u=new URL(url),method=init.method,authorization=init.headers.Authorization;assert.equal(init.redirect,'manual');assert.ok(init.signal);calls.push({path:u.pathname,method,query:Object.fromEntries(u.searchParams),authorization});hook(u,method);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'){
   assert.equal(method,'GET');if(authorization==='OAuth operator_access')return Response.json(mode==='missingScope'?{...op,scopes:managedBotGrantProfileScopes('chat')}:op);
   const uid=authorization==='OAuth owner-100'?'100':authorization==='OAuth owner-101'?'101':null;assert.ok(uid);return Response.json({client_id:'client',user_id:uid,login:'owner'+uid,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'){assert.equal(method,'POST');return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});}
  assert.equal(u.origin,'https://api.twitch.tv');
  if(u.pathname==='/helix/eventsub/subscriptions'){assert.equal(authorization,'Bearer app_access');const sub=u.searchParams.get('subscription_id');assert.ok(['sub-100','sub-101'].includes(sub));return Response.json({data:[{id:sub,status:'enabled',type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:sub.slice(4),user_id:'200'},transport:{method:'webhook',callback}}]});}
  assert.equal(authorization,'Bearer operator_access');
  if(u.pathname==='/helix/moderation/channels'){assert.deepEqual(Object.fromEntries(u.searchParams),{user_id:'200',first:'100'});return Response.json({data:mode==='roleMissing'?[]:[{broadcaster_id:'100'},{broadcaster_id:'101'}],pagination:{}});}
  if(u.pathname==='/helix/shared_chat/session'){assert.equal(method,'GET');const uid=u.searchParams.get('broadcaster_id');return Response.json({data:mode==='shared'?[{session_id:'joined',host_broadcaster_id:uid,participants:[{broadcaster_id:uid}],created_at:new Date(base).toISOString(),updated_at:new Date(base).toISOString()}]:mode==='sharedBad'?[{bad:true}]:[]});}
  assert.equal(u.pathname,'/helix/moderation/chat');assert.equal(method,'DELETE');assert.equal(init.body,undefined);assert.equal(u.searchParams.get('moderator_id'),'200');assert.ok(u.searchParams.get('message_id'));assert.ok(['100','101'].includes(u.searchParams.get('broadcaster_id')));assert.equal(u.searchParams.size,3);
  if(mode==='uncertain')throw Error('network timeout');return new Response(null,{status:mode==='reject'?403:204});
 };
 async function activate(i,confirmation=true,at=now-5000,expected=0){return activateManagedCommands(env,sites[i],1,expected,at,actors[i],confirmation);}
 async function notify(i,options={}){
  const r=(await readCurrentManagedRegistration(DB,sites[i])).record,time=options.when??now,id=options.messageId??'same-message',delivery=options.deliveryId??'same-delivery',secret=options.secret??await deriveManagedTwitchEventSubSecret(root,r),timestamp=new Date(time).toISOString();
  const body=JSON.stringify({subscription:{id:r.subscriptionId,status:'enabled',type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:r.channelUserId,user_id:r.botUserId},transport:{method:'webhook',callback}},event:{broadcaster_user_id:r.channelUserId,chatter_user_id:options.userId??'987654321',chatter_user_name:'Viewer',chatter_user_login:'viewer',message_id:id,message:{text:options.text??'secret spam'},badges:(options.badges??[]).map(set_id=>({set_id,id:'1',info:''})),...(options.source===undefined?{}:{source_broadcaster_user_id:options.source})}});
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(delivery+timestamp+body))).toString('hex');
  return prepareManagedBotCommandNotification(env,sites[i],new Request(callback,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':'notification','Twitch-Eventsub-Subscription-Type':'channel.chat.message','Twitch-Eventsub-Subscription-Version':'1'},body}),options.processingAt??now);
 }
 return {env,sqlite,actors,activate,notify,calls,clear(){calls.length=0;},mode(v){mode=v;},hook(fn){hook=fn;},sql(fn){beforeSQL=fn;},rows(){return sqlite.prepare('SELECT * FROM chatbot_moderation_events ORDER BY site_id,received_at').all();},effects(){return calls.filter(x=>x.path==='/helix/moderation/chat');}};
}

test('enforcement gate/allowlist + explicit release approval + exact actor and sealed moderation profile',async t=>{
 const f=await setup(t);assert.equal(managedModerationDeleteAllowed(f.env,A),true);f.env.TWITCH_MANAGED_BOT_MODERATION_DELETE_READY='disabled';assert.equal((await f.activate(0)).code,'unsupported_draft');f.env.TWITCH_MANAGED_BOT_MODERATION_DELETE_READY='enabled';
 f.env.TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS=JSON.stringify([B]);assert.equal((await f.activate(0)).code,'unsupported_draft');f.env.TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS=JSON.stringify(sites);assert.equal((await f.activate(0,false)).code,'unsupported_draft');
 assert.equal(f.calls.length,0);assert.equal((await activateManagedCommands(f.env,A,1,0,now-5000,f.actors[1],true)).active,false);assert.equal((await f.activate(0)).active,true);assert.equal((await f.activate(1)).active,true);
 const active=await readManagedCommandActivation(f.env.DB,A,now);assert.equal(active.moderation.mode,'enforce');assert.equal(active.moderationDeleteActor.userId,'admin-a');assert.equal(f.effects().length,0);
 const row=f.sqlite.prepare('SELECT compiled_commands_json json FROM twitch_managed_chatbot_command_activations WHERE site_id=?').get(A);assert.doesNotMatch(row.json,/operator_access|operator_refresh|owner-100|v2\./);
 assert.equal((await f.activate(0,true,now-4000,1)).code,'already_active');
});
test('chat-only profile, unsupported timeout/history and disabled stage cannot release delete',async t=>{
 const f=await setup(t,{profile:'chat'});assert.equal((await f.activate(0)).code,'unsupported_draft');assert.equal(f.calls.length,0);
 const rule={id:'unsafe',kind:'phrase',terms:['spam'],action:{kind:'delete'}};
 for(const unsafe of [{...rule,action:{kind:'warn'}},{...rule,action:{kind:'ban'}},{...rule,action:{kind:'timeout',durationSeconds:30}},{...rule,steps:[{minPriorViolations:1,action:{kind:'delete'}}]},{id:'history',kind:'duplicate',windowSeconds:60,minMessages:3,action:{kind:'delete'}}]){
  const p=compileDraft({...emptyDraft,moderation:{mode:'enforce',rules:[unsafe]}},{siteId:A,channelId:'100',botUserId:'200'},1);
  assert.ok(!p.ok||!managedModerationDeletePolicy(p.moderation),JSON.stringify(unsafe));
 }
});
test('signed two-tenant exact message DELETE only after ACK deferral; protected roles, exceptions, zero-effect failures',async t=>{
 const f=await setup(t);assert.equal((await f.activate(0)).active,true);assert.equal((await f.activate(1)).active,true);f.clear();
 for(const [options,code] of [[{secret:'wrong'},'invalid'],[{source:'999'},'ignored'],[{source:'100'},'ignored'],[{userId:'100'},'ignored'],[{userId:'200'},'ignored'],[{badges:['moderator']},'ignored'],[{badges:['vip']},'ignored'],[{badges:['subscriber']},'ignored'],[{userId:'333'},'ignored'],[{userId:'444'},'ignored'],[{text:'not secret spam'},'ignored'],[{when:now-6001},'ignored']])assert.equal((await f.notify(0,options)).code,code,JSON.stringify(options));
 assert.equal(f.calls.length,0);assert.equal(f.rows().length,0);
 const [a,b]=await Promise.all([f.notify(0),f.notify(1)]);assert.equal(a.code,'reserved');assert.equal(b.code,'reserved');assert.equal(f.calls.length,0);assert.equal(f.rows().length,2);
 assert.equal((await f.notify(0,{deliveryId:'other-id'})).code,'duplicate_or_capped');assert.equal((await f.notify(0,{messageId:'other-id',deliveryId:'other-delivery'})).code,'duplicate_or_capped');
 await a.dispatch();await a.dispatch();await b.dispatch();assert.deepEqual(f.effects().map(x=>x.query),[{broadcaster_id:'100',moderator_id:'200',message_id:'same-message'},{broadcaster_id:'101',moderator_id:'200',message_id:'same-message'}]);
 const rows=f.rows();assert.deepEqual(rows.map(x=>x.status),['managed_delete_executed','managed_delete_executed']);assert.doesNotMatch(JSON.stringify(rows),/987654321|secret spam|operator_access/);
 const diag=await readManagedModerationDiagnostics(f.env,A,now+1000);assert.equal(diag.code,'ready');assert.equal(diag.deleteReview.windows.last24h.executed,1);assert.doesNotMatch(JSON.stringify(diag),/same-message|same-delivery|sessionHash|admin-a/);
});
test('diagnostics recheck exact release and release actor after aggregation without provider calls',async t=>{
 const f=await setup(t);assert.equal((await f.activate(0)).active,true);assert.equal((await f.activate(1)).active,true);f.clear();
 const db=f.env.DB;
 const afterAggregate=effect=>{f.env.DB={...db,prepare(sql){const stmt=db.prepare(sql);if(!sql.startsWith('WITH recent AS MATERIALIZED'))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,all:async()=>{const r=await bound.all();effect();return r;}};}};
 }}};
 assert.equal((await readManagedModerationDiagnostics(f.env,A,now)).deleteReview.releaseCurrentActor,true);
 afterAggregate(()=>f.sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default'"));
 const a=await readManagedModerationDiagnostics(f.env,A,now);assert.equal(a.code,'ready');assert.equal(a.deleteReview.releaseCurrentActor,false);
 f.env.DB=db;assert.equal((await readManagedModerationDiagnostics(f.env,B,now)).deleteReview.releaseCurrentActor,true);
 f.sqlite.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-default'");
 afterAggregate(()=>{f.sqlite.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=activation_version+1,updated_at_ms=? WHERE site_id=?").run(now,A);});
 const drift=await readManagedModerationDiagnostics(f.env,A,now);assert.equal(drift.code,'storage_unavailable');assert.equal(drift.storedActivation,null);assert.equal(drift.deleteReview,undefined);
 f.env.DB=db;assert.equal((await readManagedModerationDiagnostics(f.env,B,now)).deleteReview.releaseCurrentActor,true);assert.equal(f.calls.length,0);
});
test('role, grant, Shared Chat, stage, actor/logout and exact post-dispatch CAS loss fail closed with no retry',async t=>{
 const modes=['roleMissing','shared','sharedBad','missingScope','uncertain','reject'];
 for(const mode of modes){await t.test(mode,async st=>{const f=await setup(st);assert.equal((await f.activate(0)).active,true);f.clear();f.mode(mode);const a=await f.notify(0);assert.equal(a.code,'reserved');await a.dispatch();await a.dispatch();assert.equal(f.effects().length,['uncertain','reject'].includes(mode)?1:0);assert.notEqual(f.rows()[0].status,'managed_delete_executed');assert.equal((await f.notify(0)).code,'duplicate_or_capped');});}
 for(const [name,mutate,post] of [
 ['stage before dispatch',f=>{f.env.TWITCH_MANAGED_BOT_MODERATION_DELETE_READY='disabled';},false],
 ['role before final claim',f=>f.sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='admin-a'"),false],
 ['exact session logout',f=>f.sqlite.exec("DELETE FROM sessions WHERE user_id='admin-a'"),false],
 ['domain before final claim',f=>f.sqlite.exec("UPDATE site_domains SET status='pending' WHERE site_id='site-default'"),false],
 ['operator generation before final claim',f=>f.sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='refreshing'"),false],
 ['membership after dispatch',f=>f.sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='admin-a'"),true]
 ])await t.test(name,async st=>{const f=await setup(st);assert.equal((await f.activate(0)).active,true);f.clear();const a=await f.notify(0);assert.equal(a.code,'reserved');f.hook((u,m)=>{if(u.pathname===(post?'/helix/moderation/chat':'/helix/shared_chat/session'))mutate(f);});await a.dispatch();await a.dispatch();assert.equal(f.effects().length,post?1:0);assert.equal(f.rows()[0].status,post?'managed_delete_provider_uncertain':'managed_delete_dispatch_cancelled');});
});
