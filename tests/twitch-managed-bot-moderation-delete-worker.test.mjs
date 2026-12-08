import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {managedBotGrantProfileScopes} from '../src/core/twitch-managed-bot-credentials.ts';
import {prepareInitialManagedBotGrant} from '../src/core/twitch-managed-bot-renewal.ts';
import {readCurrentManagedRegistration} from '../src/core/twitch-managed-bot-registration-store.ts';
import {deriveManagedTwitchEventSubSecret} from '../src/core/twitch-managed-bot-eventsub-correlation.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {hashTenantSessionToken} from '../src/core/auth/session.ts';

// Tests use the actual wrangler dry-run Worker artifact and a fresh Workerd
// D1 binding. Outbound Twitch requests are entirely local fixture responses.
// This does not install any production migration, use live credentials, or
// claim that provider account eligibility/manual acceptance has been proven.
const bundle=process.env.MODERATION_DELETE_WORKER_BUNDLE;
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
const baseMigrations=['0026_site_memberships','0043_chatbot_foundation','0044_chatbot_automation','0045_chatbot_rewards','0054_twitch_managed_bot_registration','0055_twitch_managed_bot_operator_grant','0057_twitch_managed_bot_registration_correlation','0058_twitch_managed_chatbot_commands','0060_twitch_managed_registration_recovery','0061_twitch_managed_registration_paired_recovery','0067_twitch_managed_registration_reconnect_recovery','0065_twitch_managed_chatbot_loyalty','0059_twitch_managed_chatbot_timers','0068_twitch_managed_global_send_budget','0069_twitch_managed_operator_same_epoch_refresh','0070_twitch_managed_viewer_rewards'];
const candidates=[];
function statements(sql){return JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\nb='';out=[]\nfor line in sys.stdin.read().splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:sql+'\n',encoding:'utf8'}));}
const origin='https://community-a.test',peerOrigin='https://community-b.test',callback=origin+'/api/integrations/twitch/chatbot/webhook';
const root='isolated_community_worker_root_secret_1234567890';
const tenants=[{site:'site-default',origin,channel:'100',suffix:'a',token:'v2.'+'A'.repeat(43)},{site:'site-other',origin:peerOrigin,channel:'101',suffix:'b',token:'v2.'+'B'.repeat(43)}];
const operator={client_id:'client',user_id:'200',login:'managedbot',scopes:[...managedBotGrantProfileScopes('moderation')],expires_in:7200};
function subscription(t){return {id:'sub-'+t.suffix,status:'enabled',type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:t.channel,user_id:'200'},transport:{method:'webhook',callback}};}
const bindings={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'community-a.test':'site-default','community-b.test':'site-other'}),TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_MODERATION_DELETE_READY:'enabled',TWITCH_MANAGED_BOT_MODERATION_DELETE_SITE_IDS:JSON.stringify(tenants.map(t=>t.site)),TWITCH_MANAGED_BOT_USER_ID:'200',TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'fixture_client_secret',TWITCH_TOKEN_ENCRYPTION_KEY:'fixture_tenant_key',TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:'fixture_operator_key_separate_1234567890'};
async function execute(db,sql){for(const stmt of statements(sql))await db.prepare(stmt).run();}
async function rows(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results;}
async function seed(db,candidateNames=candidates,mutations=false){
 const now=Date.now()-4000,expiry=new Date(now+7200000).toISOString(),stamp=new Date(now).toISOString();
 await execute(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT PRIMARY KEY,expires_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE REFERENCES sites(id),broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,broadcaster_login TEXT);
 INSERT INTO sites VALUES('site-default','Test A','active'),('site-other','Test B','active');
 INSERT INTO users VALUES('admin-a','a@example.invalid','A','admin',1),('admin-b','b@example.invalid','B','admin',1);`);
 for(const name of [...baseMigrations,...candidateNames])await execute(db,migration(name));
 await db.prepare("DELETE FROM site_memberships WHERE site_id='site-default' AND user_id='admin-b'").run();
 await db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-other','admin-b','admin','active')").run();
 for(const tenant of tenants){
  const {site,suffix,channel,origin:tenantOrigin,token}=tenant;
  const hash=await hashTenantSessionToken(token,site,new Request(tenantOrigin));assert.ok(hash);
  await db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind('admin-'+suffix,hash,expiry).run();
  await db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').bind(new URL(tenantOrigin).hostname,site,'verified',stamp).run();
  const cipher=await encryptTwitchToken(bindings.TWITCH_TOKEN_ENCRYPTION_KEY,'tenant_access_'+suffix);
  await db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind('connection-'+suffix,site,channel,'connected','["channel:bot"]',cipher.ciphertext,cipher.iv,'refresh-placeholder','iv-placeholder',expiry,stamp,stamp,null,'creator'+suffix).run();
  const draft=compileDraft({...emptyDraft,moderation:{mode:'enforce',rules:[{id:'phrase',kind:'phrase',terms:['secret spam'],action:{kind:'delete'}}]}},{siteId:site,channelId:channel,botUserId:'200'},1);
  assert.equal(draft.ok,true,JSON.stringify(draft));
  await db.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)').bind(site,JSON.stringify(draft.draft),now).run();
 }
 const initial=await prepareInitialManagedBotGrant(bindings,'operator_access','operator_refresh',async()=>Response.json(operator),now,'moderation');
 assert.equal(initial.code,'prepared');const r=initial.row;
 await db.prepare('INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)').bind(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv).run();
 for(const tenant of tenants){
  const {site,suffix,channel}=tenant,attempt=suffix.repeat(32),subId='sub-'+suffix;
  const generation=await db.prepare('SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?').bind(site).first('generation');assert.ok(generation);
  await db.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").bind(attempt,site,'connection-'+suffix,channel,generation,'1','200','client',callback,now,now+120000,now).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").bind(now+1,attempt).run();
  await db.prepare('INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)').bind(attempt,site,subId,'challenge-'+suffix,2,now+2,now+2).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").bind(subId,now+3,attempt).run();
  await db.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").bind(now+4,attempt).run();
  const reg=await readCurrentManagedRegistration(db,site);assert.ok(reg.ok&&reg.record);tenant.registration=reg.record;
 }
}
async function signed(mf,t,{id='collision',delivery=id,text='secret spam',user='300',secret,source,kind='notification',badges=[],requestOrigin=origin,login='viewer',at=Date.now()}={}){
 const timestamp=new Date(at).toISOString(),raw=JSON.stringify(kind==='revocation'?{subscription:{...subscription(t),status:'authorization_revoked'}}:{subscription:subscription(t),event:{broadcaster_user_id:t.channel,chatter_user_id:user,chatter_user_name:'Viewer',chatter_user_login:login,message_id:id,message:{text},badges,...(source?{source_broadcaster_user_id:source}:{})}});
 const signing=secret??await deriveManagedTwitchEventSubSecret(root,t.registration);
 const sig=createHmac('sha256',signing).update(delivery+timestamp+raw).digest('hex');
 return mf.dispatchFetch(requestOrigin+new URL(callback).pathname,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':kind,'Twitch-Eventsub-Subscription-Type':'channel.chat.message','Twitch-Eventsub-Subscription-Version':'1','Content-Type':'application/json'},body:raw,redirect:'manual'});
}
async function admin(mf,t,action,body,options={}){
 return mf.dispatchFetch((options.origin??t.origin)+'/api/admin/chatbot/'+action,{method:'POST',headers:{Cookie:'sanci9517_session='+(options.token??t.token),Origin:options.headerOrigin??options.origin??t.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual'});
}
async function responseJson(response,status=200){const raw=await response.text();assert.equal(response.status,status,raw);return JSON.parse(raw);}
async function terminal(db,site,id,expect){
 const deadline=Date.now()+10000;let state;
 while(Date.now()<deadline){state=await db.prepare('SELECT status FROM chatbot_moderation_events WHERE site_id=? AND message_id=?').bind(site,id).first('status');if(state&&!['managed_delete_reserved','managed_delete_dispatching'].includes(state))break;await new Promise(r=>setTimeout(r,25));}
 assert.equal(state,expect,`${site}/${id}`);
}


function worker(outbound,overrides={}){
 return new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...overrides},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
}
function fixtureProvider(effects,unexpected){return async request=>{
 const u=new URL(request.url),auth=request.headers.get('Authorization');
 if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate')return Response.json(auth==='OAuth operator_access'?operator:{client_id:'client',user_id:auth==='OAuth tenant_access_a'?'100':'101',login:'creator',scopes:['channel:bot'],expires_in:7200});
 if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
 if(u.pathname==='/helix/eventsub/subscriptions'){const t=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));assert.ok(t);return Response.json({data:[subscription(t)]});}
 assert.equal(auth,'Bearer operator_access');
 if(u.pathname==='/helix/moderation/channels')return Response.json({data:[{broadcaster_id:'100'},{broadcaster_id:'101'}],pagination:{}});
 if(u.pathname==='/helix/shared_chat/session')return Response.json({data:[]});
 if(u.pathname==='/helix/moderation/chat'&&request.method==='DELETE'){effects.push(Object.fromEntries(u.searchParams));return new Response(null,{status:204});}
 unexpected.push([request.method,u.pathname]);return new Response(null,{status:400});
};}
test('INT-011 explicit managed phrase delete: bundled signed Worker + Workerd D1 with exact two-tenant dispatch and no replay',{skip:!bundle,timeout:60000},async t=>{
 const effects=[],unexpected=[],mf=worker(fixtureProvider(effects,unexpected));t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');await seed(db);const [a,b]=tenants;
 const activate={confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0};
 assert.equal((await admin(mf,a,'managed-command-runtime',activate)).status,409);
 for(const tenant of tenants){const result=await responseJson(await admin(mf,tenant,'managed-command-runtime',{...activate,confirmedModerationDelete:true}));assert.equal(result.active,true);assert.doesNotMatch(JSON.stringify(result),/sessionHash|admin-a|operator_access/);}
 assert.deepEqual(effects,[]);for(const tenant of tenants){assert.equal((await signed(mf,tenant,{badges:[{set_id:'moderator',id:'1',info:''}],id:'protected'})).status,204);assert.equal((await signed(mf,tenant,{source:tenant.channel,id:'shared'})).status,204);}
 for(const tenant of tenants){assert.equal((await signed(mf,tenant)).status,204);await terminal(db,tenant.site,'collision','managed_delete_executed');assert.equal((await signed(mf,tenant)).status,204);}
 assert.deepEqual(effects,[{broadcaster_id:'100',moderator_id:'200',message_id:'collision'},{broadcaster_id:'101',moderator_id:'200',message_id:'collision'}]);assert.deepEqual(unexpected,[]);
 const read=(tenant,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/managed-moderation-diagnostics',{headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 for(const tenant of tenants){const d=await responseJson(await read(tenant));assert.equal(d.deleteReview.releaseCurrentActor,true);assert.equal(d.deleteReview.windows.last24h.executed,1);assert.equal(d.sampledRows,1);assert.doesNotMatch(JSON.stringify(d),/collision|sessionHash|admin-a|admin-b|operator_access/);}
 assert.equal((await read(b,a.token)).status,401);
 await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other' AND user_id='admin-b'").run();
 assert.equal((await read(b)).status,403);assert.equal((await responseJson(await read(a))).deleteReview.releaseCurrentActor,true);
 assert.equal(effects.length,2);assert.deepEqual(unexpected,[]);
 const ledger=await rows(db,'SELECT site_id,status,user_key,body_digest FROM chatbot_moderation_events');assert.equal(ledger.length,2);assert.ok(ledger.every(r=>r.status==='managed_delete_executed'&&r.body_digest===null));
});
