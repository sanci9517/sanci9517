import {PRIVATE_ADMIN_READY_PACK_V5_VALUE} from '../src/core/private-admin-ready-pack.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHmac,randomUUID} from 'node:crypto';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {prepareInitialManagedBotGrant} from '../src/core/twitch-managed-bot-renewal.ts';
import {readCurrentManagedRegistration} from '../src/core/twitch-managed-bot-registration-store.ts';
import {deriveManagedTwitchEventSubSecret} from '../src/core/twitch-managed-bot-eventsub-correlation.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {deriveNativeEventSubSecret} from '../src/core/twitch-native-eventsub-correlation.ts';
import {hashTenantSessionToken} from '../src/core/auth/session.ts';
import {createChatbotOverlayToken} from '../src/core/chatbot-overlay.ts';

// Tests use the actual wrangler dry-run Worker artifact and a fresh Workerd
// D1 binding. Outbound Twitch requests are entirely local fixture responses.
// This does not install any production migration, use live credentials, or
// claim that provider account eligibility/manual acceptance has been proven.
const bundle=process.env.COST_WORKER_BUNDLE;
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
const baseMigrations=['0026_site_memberships','0043_chatbot_foundation','0044_chatbot_automation','0045_chatbot_rewards','0054_twitch_managed_bot_registration','0055_twitch_managed_bot_operator_grant','0057_twitch_managed_bot_registration_correlation','0058_twitch_managed_chatbot_commands','0060_twitch_managed_registration_recovery','0061_twitch_managed_registration_paired_recovery','0067_twitch_managed_registration_reconnect_recovery','0065_twitch_managed_chatbot_loyalty','0059_twitch_managed_chatbot_timers','0068_twitch_managed_global_send_budget','0069_twitch_managed_operator_same_epoch_refresh','0070_twitch_managed_viewer_rewards'];
const candidates=['0071_twitch_managed_cost_command_escrow','0072_twitch_managed_cost_hold_review'];
function statements(sql){return JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\nb='';out=[]\nfor line in sys.stdin.read().splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:sql+'\n',encoding:'utf8'}));}
const origin='https://cost-a.test',peerOrigin='https://cost-b.test',callback=origin+'/api/integrations/twitch/chatbot/webhook';
const root='isolated_cost_worker_root_secret_1234567890';
const tenants=[{site:'site-default',origin,channel:'100',suffix:'a',token:'v2.'+'A'.repeat(43)},{site:'site-other',origin:peerOrigin,channel:'101',suffix:'b',token:'v2.'+'B'.repeat(43)}];
const operator={client_id:'client',user_id:'200',login:'managedbot',scopes:['user:read:chat','user:write:chat','user:bot'],expires_in:7200};
function subscription(t){return {id:'sub-'+t.suffix,status:'enabled',type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:t.channel,user_id:'200'},transport:{method:'webhook',callback}};}
const bindings={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'site-other'}),TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_USER_ID:'200',TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'fixture_client_secret',TWITCH_TOKEN_ENCRYPTION_KEY:'fixture_tenant_key',TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:'fixture_operator_key_separate_1234567890'};
async function execute(db,sql){for(const stmt of statements(sql))await db.prepare(stmt).run();}
async function rows(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results;}
async function balance(db,site){return await db.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id='300'").bind(site).first('balance');}
async function holdRows(db){return rows(db,'SELECT site_id,receipt_nonce,cost,state,updated_at_ms FROM twitch_managed_chatbot_cost_holds ORDER BY site_id,created_at_ms,receipt_nonce');}
async function seed(db,candidateNames=candidates,tenantList=tenants){
 const now=Date.now()-4000,expiry=new Date(now+7200000).toISOString(),stamp=new Date(now).toISOString();
 await execute(db,`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT PRIMARY KEY,expires_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE REFERENCES sites(id),broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,broadcaster_login TEXT);
 INSERT INTO users VALUES('admin-a','a@example.invalid','A','admin',1),('admin-b','b@example.invalid','B','admin',1);`);
 for(const tenant of tenantList)await db.prepare("INSERT INTO sites VALUES(?,?,'active')").bind(tenant.site,'Test '+tenant.suffix).run();
 for(const name of baseMigrations)await execute(db,migration(name));
 await db.prepare("DELETE FROM site_memberships WHERE site_id='site-default' AND user_id='admin-b'").run();
 await db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,'admin-b','admin','active')").bind(tenantList[1].site).run();
 for(const tenant of tenantList){
  const {site,suffix,channel,origin:tenantOrigin,token}=tenant;
  const hash=await hashTenantSessionToken(token,site,new Request(tenantOrigin));assert.ok(hash);
  await db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind('admin-'+suffix,hash,expiry).run();
  await db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').bind(new URL(tenantOrigin).hostname,site,'verified',stamp).run();
  const cipher=await encryptTwitchToken(bindings.TWITCH_TOKEN_ENCRYPTION_KEY,'tenant_access_'+suffix);
  await db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind('connection-'+suffix,site,channel,'connected',JSON.stringify(tenant.scopes??['channel:bot']),cipher.ciphertext,cipher.iv,'refresh-placeholder','iv-placeholder',expiry,stamp,stamp,null,'creator'+suffix).run();
  const draft=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands:[{id:'paid',trigger:'paid',template:'Paid {{args[0]}}',enabled:true,pointsCost:30,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0},{id:'balance',trigger:'balance',template:'Available {{points.balance}}',enabled:true,pointsCost:0,replyMode:'reply',globalCooldownSeconds:0,userCooldownSeconds:0}]},{siteId:site,channelId:channel,botUserId:'200'},1);
  assert.equal(draft.ok,true);
  await db.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)').bind(site,JSON.stringify(draft.draft),now).run();
  const amount=suffix==='a'?100:50;
  await db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch','300','adjust:initial','adjust',?,?,?,'fixture','initial')").bind(site,amount,amount,now).run();
 }
 const original=await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id');
 for(const name of candidateNames)await execute(db,migration(name));
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id'),original);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
 const initial=await prepareInitialManagedBotGrant(bindings,'operator_access','operator_refresh',async()=>Response.json(operator),now);
 assert.equal(initial.code,'prepared');const r=initial.row;
 await db.prepare('INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)').bind(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv).run();
 for(const tenant of tenantList){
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
async function signed(mf,t,{id='collision',delivery=id,text='!paid sent',user='300',login='viewer',secret,source,badges=[],requestOrigin=origin,timestamp=new Date().toISOString()}={}){
 const raw=JSON.stringify({subscription:subscription(t),event:{broadcaster_user_id:t.channel,chatter_user_id:user,chatter_user_name:'Viewer',chatter_user_login:login,message_id:id,message:{text},badges:badges.map(set_id=>({set_id,id:'1',info:''})),...(source?{source_broadcaster_user_id:source}:{})}});
 const signing=secret??await deriveManagedTwitchEventSubSecret(root,t.registration);
 const sig=createHmac('sha256',signing).update(delivery+timestamp+raw).digest('hex');
 return mf.dispatchFetch(requestOrigin+new URL(callback).pathname,{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':timestamp,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':'notification','Twitch-Eventsub-Subscription-Type':'channel.chat.message','Twitch-Eventsub-Subscription-Version':'1','Content-Type':'application/json'},body:raw,redirect:'manual'});
}
async function admin(mf,t,action,body,options={}){
 return mf.dispatchFetch((options.origin??t.origin)+'/api/admin/chatbot/'+action,{method:'POST',headers:{Cookie:'sanci9517_session='+(options.token??t.token),Origin:options.headerOrigin??options.origin??t.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual'});
}
async function responseJson(response,status=200){const raw=await response.text();assert.equal(response.status,status,raw);return JSON.parse(raw);}
async function terminal(db,site,id,expect){
 const deadline=Date.now()+10000;let state;
 while(Date.now()<deadline){state=await db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?').bind(site,id).first('state');if(state&&!['reserved','sending'].includes(state))break;await new Promise(r=>setTimeout(r,25));}
 assert.equal(state,expect,`${site}/${id}`);
}

test('INT-011 cost stage actual signed Worker + D1 lifecycle: tenant collision, settlement, uncertainty review and recovered-epoch rejection',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[],holdAtPost=[];let db,outboundCount=0;
 const outbound=async request=>{
  outboundCount++;const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push(body);
   if(body.message.startsWith('Paid ')){const tenant=tenants.find(t=>t.channel===body.broadcaster_id);holdAtPost.push({site:tenant?.site,held:(await holdRows(db)).filter(h=>h.site_id===tenant?.site&&h.state==='held').length,balance:await balance(db,tenant?.site)});}
   if(body.message==='Paid unknown')return new Response('fixture provider uncertainty',{status:503});
   if(body.broadcaster_id==='101'&&body.message.startsWith('Paid '))return Response.json({data:[{is_sent:false,drop_reason:{code:'msg_rejected'}}]});
   return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected fixture request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 const [a,b]=tenants;
 for(const tenant of tenants){const result=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}));assert.equal(result.active,true,JSON.stringify(result));}
 assert.equal((await signed(mf,a,{id:'forged',secret:'wrong-key'})).status,403);
 assert.equal((await signed(mf,b,{id:'wrong-host',requestOrigin:b.origin})).status,403);
 assert.equal((await signed(mf,a,{id:'shared',source:'999'})).status,204);
 assert.equal(sends.length,0);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant)).status,204);await terminal(db,tenant.site,'collision',tenant===a?'sent':'dropped');}
 assert.deepEqual((await holdRows(db)).map(h=>[h.site_id,h.state]),[['site-default','settled'],['site-other','released']]);
 assert.equal(await balance(db,a.site),75);assert.equal(await balance(db,b.site),55);
 assert.deepEqual(holdAtPost,[{site:a.site,held:1,balance:105},{site:b.site,held:1,balance:55}]);
 // Signed duplicate ids and deliveries cannot repeat provider POST/debit.
 for(const tenant of tenants)assert.equal((await signed(mf,tenant)).status,204);
 assert.equal(sends.length,2);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{id:'unknown',text:'!paid unknown'})).status,204);await terminal(db,tenant.site,'unknown','uncertain');}
 const unknown=(await holdRows(db)).filter(h=>h.state==='review_required');assert.equal(unknown.length,2);const hold=unknown.find(h=>h.site_id===a.site),peerHold=unknown.find(h=>h.site_id===b.site);assert.equal(hold.cost,30);assert.equal(peerHold.cost,30);
 assert.equal(await balance(db,a.site),75);assert.equal(await balance(db,b.site),55);
 for(const tenant of tenants)assert.equal((await signed(mf,tenant,{id:'unknown',text:'!paid unknown'})).status,204);
 assert.equal(sends.length,4);
 const beforeRead={calls:outboundCount,holds:await holdRows(db),balances:[await balance(db,a.site),await balance(db,b.site)]};
 const availability=await responseJson(await admin(mf,a,'managed-cost-availability',{userId:'300'}));const {sampledAtMs,...sample}=availability.data;assert.ok(Number.isSafeInteger(sampledAtMs)&&sampledAtMs>=hold.updated_at_ms);assert.deepEqual(sample,{scope:'site-managed-virtual-cost-holds',userId:'300',balance:75,held:30,available:45});
 const list=await responseJson(await admin(mf,b,'managed-cost-holds',{}));assert.equal(list.data.holds.length,2);assert.ok(Number.isSafeInteger(list.data.sampledAtMs));assert.ok(list.data.holds.every(h=>h.receiptNonce!==hold.receipt_nonce&&h.updatedAtMs<=list.data.sampledAtMs));assert.equal(list.data.holds[0].state,'review_required');
 const own=await responseJson(await admin(mf,a,'managed-cost-holds',{}));assert.equal(own.data.holds[0].receiptNonce,hold.receipt_nonce);assert.equal(own.data.holds[0].state,'review_required');assert.equal((await admin(mf,a,'managed-cost-holds',{},{token:b.token})).status,401);
 assert.deepEqual({calls:outboundCount,holds:await holdRows(db),balances:[await balance(db,a.site),await balance(db,b.site)]},beforeRead);
 // The independently signed balance command reports held-adjusted values
 // without exposing another tenant's balance and without debiting points.
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{id:'balance',text:'!balance'})).status,204);await terminal(db,tenant.site,'balance','sent');}
 assert.deepEqual(sends.slice(-2).map(s=>[s.broadcaster_id,s.message]),[['100','Available 45'],['101','Available 25']]);
 const review={receiptNonce:hold.receipt_nonce,expectedUpdatedAtMs:hold.updated_at_ms,decision:'confirmed_sent',reason:'Fixture confirmed provider receipt',confirm:true};
 assert.equal((await admin(mf,b,'managed-cost-review',review)).status,409);
 assert.equal((await admin(mf,a,'managed-cost-review',review,{token:b.token})).status,401);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-a'").bind(a.site).run();
 assert.equal((await admin(mf,a,'managed-cost-review',review)).status,403);
 await db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-a'").bind(a.site).run();
 const reviewed=await responseJson(await admin(mf,a,'managed-cost-review',review));assert.equal(reviewed.data.code,'resolved');assert.equal(reviewed.data.hold.state,'settled');
 assert.equal((await responseJson(await admin(mf,a,'managed-cost-review',review))).data.code,'duplicate');
 assert.equal((await admin(mf,a,'managed-cost-review',{...review,decision:'confirmed_not_sent'})).status,409);
 const released=await responseJson(await admin(mf,b,'managed-cost-review',{...review,receiptNonce:peerHold.receipt_nonce,expectedUpdatedAtMs:peerHold.updated_at_ms,decision:'confirmed_not_sent'}));assert.equal(released.data.code,'resolved');assert.equal(released.data.hold.state,'released');
 assert.equal(await balance(db,a.site),45);assert.equal(await balance(db,b.site),55);assert.equal(sends.length,6);
 const reviewedBefore={calls:outboundCount,holds:await holdRows(db),balances:[await balance(db,a.site),await balance(db,b.site)]};
 for(const [tenant,receipt,decision] of [[a,hold,'confirmed_sent'],[b,peerHold,'confirmed_not_sent']]){const sample=(await responseJson(await admin(mf,tenant,'managed-cost-holds',{}))).data;const row=sample.holds.find(h=>h.receiptNonce===receipt.receipt_nonce);assert.equal(row.decision,decision);assert.equal(row.state,decision==='confirmed_sent'?'settled':'released');assert.equal(Object.hasOwn(row,'reviewedBy'),false);assert.equal(Object.hasOwn(row,'reason'),false);}
 assert.deepEqual({calls:outboundCount,holds:await holdRows(db),balances:[await balance(db,a.site),await balance(db,b.site)]},reviewedBefore);
 // Changing the grant generation forces a new explicit recovery and forbids
 // paid activation under the recovered epoch even with the original HMAC.
 await db.prepare("UPDATE site_twitch_connections SET access_token_expires_at=? WHERE site_id=?").bind(new Date(Date.now()+10800000).toISOString(),a.site).run();
 const recovery=await responseJson(await admin(mf,a,'managed-registration',{confirm:true,action:'recover'}));assert.equal(recovery.code,'recovered');
 const recovered=await responseJson(await admin(mf,a,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:2}),409);assert.equal(recovered.code,'unsupported_draft');
 assert.equal((await signed(mf,a,{id:'recovered-paid'})).status,204);assert.equal(sends.length,6);
 assert.equal(await balance(db,a.site),45);
 const ledger=await rows(db,"SELECT site_id,kind,delta FROM chatbot_loyalty_ledger ORDER BY site_id,created_at_ms,source_key");
 assert.equal(ledger.filter(x=>x.kind==='spend').length,2);assert.equal(ledger.filter(x=>x.kind==='refund').length,0);
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_chatbot_cost_reviews')).length,2);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(await db.prepare('PRAGMA quick_check').raw(),[['ok']]);assert.deepEqual(unexpected,[]);
 assert.doesNotMatch(JSON.stringify(await holdRows(db)),/Paid unknown|tenant_access|operator_access/);
});

for(const [label,candidateNames,override] of [
 ['partial 0071 without 0072',[candidates[0]],{}],
 ['paid admission OFF despite installed candidates',candidates,{TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY:'disabled'}]
])test('INT-011 actual Worker rejects paid activation with '+label,{skip:!bundle,timeout:60000},async t=>{
 const outboundCalls=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...override},outboundService:request=>{outboundCalls.push(request.url);return new Response('Must not contact provider',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidateNames);
 for(const tenant of tenants){
  const result=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}),409);
  assert.equal(result.code,'unsupported_draft');assert.equal((await signed(mf,tenant,{id:'paid-blocked'})).status,204);
 }
 assert.deepEqual(outboundCalls,[]);assert.deepEqual(await rows(db,'SELECT * FROM twitch_managed_chatbot_command_activations'),[]);assert.deepEqual(await holdRows(db),[]);
 assert.equal(await balance(db,tenants[0].site),100);assert.equal(await balance(db,tenants[1].site),50);
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);assert.deepEqual(await db.prepare('PRAGMA quick_check').raw(),[['ok']]);
});

test('INT-011 actual signed Worker and disposable D1: live title/category commands bind creator, including virtual-point send claim',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];let db,conflict=false;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/streams'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>t.channel===u.searchParams.get('user_id'));if(tenant)return Response.json({data:[{user_id:tenant.channel,type:'live',title:'Live '+tenant.suffix,game_id:tenant.channel==='100'?'9':'8',game_name:'Fixture game',viewer_count:4,started_at:new Date(Date.now()-60000).toISOString()}]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(conflict&&tenant.suffix==='a'){
    const stamp=new Date().toISOString();await db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').bind(tenant.site,tenant.channel,'channel.update',JSON.stringify({title:'Different title',category_id:'9'}),stamp,stamp).run();
   }return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-live',drop_reason:null}]});}
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected fixture request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 for(const tenant of tenants){const compiled=compileDraft({...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands:[{id:'live',trigger:'liveinfo',aliases:['li'],enabled:true,template:'{{stream.title}} | {{stream.category_id}} | {{site.url}} | {{user.login}} | {{user.id}} | {{channel.id}} | {{command.invoked}} | {{clock.utc_iso}} | {{clock.unix_seconds}}',pointsCost:1,globalCooldownSeconds:0,userCooldownSeconds:0}]},{siteId:tenant.site,channelId:tenant.channel,botUserId:'200'},1);assert.ok(compiled.ok);await db.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').bind(JSON.stringify(compiled.draft),tenant.site).run();const r=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}));assert.equal(r.active,true,JSON.stringify(r));}
 const [a,b]=tenants;
 const clockAt=new Date().toISOString(),clockSuffix=' | '+clockAt+' | '+Math.floor(Date.parse(clockAt)/1000);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:tenant.suffix==='a'?'!liveinfo':'!LI',login:'viewer_'+tenant.suffix,timestamp:clockAt})).status,204);await terminal(db,tenant.site,'collision','sent');}
 assert.deepEqual(sends,[['100','Live a | 9 | https://cost-a.test/ | viewer_a | 300 | 100 | liveinfo'+clockSuffix],['101','Live b | 8 | https://cost-b.test/ | viewer_b | 300 | 101 | li'+clockSuffix]]);
 assert.deepEqual((await holdRows(db)).map(x=>[x.site_id,x.cost,x.state]),[[a.site,1,'settled'],[b.site,1,'settled']]);
 assert.equal((await signed(mf,b,{id:'missing-login',text:'!li',login:null})).status,204);assert.equal((await holdRows(db)).length,2);
 conflict=true;assert.equal((await signed(mf,a,{id:'contradiction',text:'!liveinfo',login:'viewer_a'})).status,204);await terminal(db,a.site,'contradiction','cancelled');
 assert.equal(sends.length,2);assert.equal((await holdRows(db)).length,2);assert.deepEqual(unexpected,[]);
});

test('AUT-004 actual signed Worker role-command pairs isolate colliding logical IDs and tenant permissions',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected fixture request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const [a,b]=tenants;
 for(const tenant of tenants){
  const draft={...emptyDraft,commands:[{id:'same',trigger:'roleinfo',aliases:['ri'],enabled:true,replyMode:'none',template:null,actionRef:'flow:conditional',globalCooldownSeconds:0,userCooldownSeconds:0,pointsCost:0}],flows:[{schemaVersion:1,id:'conditional',enabled:true,trigger:{kind:'chat.command',reference:'same'},entry:'role',nodes:[{id:'role',kind:'condition',variable:'role.vip',operator:'eq',value:true},{id:'yes',kind:'action',action:{kind:'chat.reply',text:'VIP '+tenant.suffix+' {{user.display_name}}'}},{id:'no',kind:'action',action:{kind:'chat.reply',text:'Viewer '+tenant.suffix}}],edges:[{from:'role',to:'yes',when:'true'},{from:'role',to:'no',when:'false'}]}]};
  // A full 40-entry active inventory, including 39 previous FAQ rules, still
  // routes the 40th conditional command and late keyword without quota changes.
  draft.flows.unshift(...Array.from({length:39},(_,i)=>({schemaVersion:1,id:'keyword'+i,enabled:true,trigger:{kind:'chat.keyword',reference:'word'+i},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Keyword '+tenant.suffix+' '+i}}],edges:[]})));
  const result=await responseJson(await admin(mf,tenant,'save',{revision:1,draft}));assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.data.revision,2);assert.equal(result.data.draft.flows.length,40);
  assert.equal((await admin(mf,tenant,'save',{revision:2,draft},{token:tenant===a?b.token:a.token})).status,401);
  const activated=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}));assert.equal(activated.active,true,JSON.stringify(activated));
 }
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:tenant===a?'!ROLEINFO':'!ri',badges:tenant===a?['vip']:[]})).status,204);await terminal(db,tenant.site,'collision','sent');}
 assert.deepEqual(sends,[['100','VIP a Viewer'],['101','Viewer b']]);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{id:'late-keyword',text:'word38'})).status,204);await terminal(db,tenant.site,'late-keyword','sent');}
 assert.deepEqual(sends,[['100','VIP a Viewer'],['101','Viewer b'],['100','Keyword a 38'],['101','Keyword b 38']]);
 assert.equal((await signed(mf,b,{text:'!ri',badges:['vip']})).status,204);
 assert.equal((await signed(mf,a,{id:'shared-chat',text:'!ri',source:'101',badges:['vip']})).status,204);
 await db.prepare("UPDATE sites SET status='archived' WHERE id=?").bind(b.site).run();
 // Shared ingress deliberately returns 503 registration_changed for archived sites.
 assert.equal((await signed(mf,b,{id:'archived',text:'!ri',badges:['vip']})).status,503);
 assert.deepEqual((await rows(db,'SELECT site_id,command_id,message_id,state FROM twitch_managed_chatbot_command_receipts ORDER BY site_id,message_id')).map(r=>[r.site_id,r.command_id,r.message_id,r.state]),[[a.site,'same','collision','sent'],[a.site,'flow:keyword38','late-keyword','sent'],[b.site,'same','collision','sent'],[b.site,'flow:keyword38','late-keyword','sent']]);
 assert.equal(sends.length,4);assert.equal((await holdRows(db)).length,0);assert.deepEqual(unexpected,[]);
});

test('AUT-004 actual correlated native stream-to-managed bot, three-ledger quota and tenant isolation',{skip:!bundle,timeout:60000},async t=>{
 const sends=[],unexpected=[],nativeRoot='native_stream_review_test_root_1234567890';let db,revokeNext=false,nativeReads=0;
 const nativeCallback=t=>t.origin+'/api/integrations/twitch/eventsub/webhook';
 const types=['stream.online','stream.offline'];
 const subNative=(t,type)=>({id:'native-'+t.suffix+'-'+type.replace('.','-'),type,version:'1',status:'enabled',condition:{broadcaster_user_id:t.channel},transport:{method:'webhook',callback:nativeCallback(t)},created_at:new Date(Date.now()-10000).toISOString(),cost:1});
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const id=u.searchParams.get('subscription_id'),tenant=tenants.find(t=>'sub-'+t.suffix===id);if(tenant)return Response.json({data:[subscription(tenant)]});
   for(const t of tenants)for(const type of types){const native=subNative(t,type);if(native.id===id){nativeReads++;if(revokeNext){revokeNext=false;await db.prepare("UPDATE twitch_native_eventsub_attempts SET state='revoked' WHERE site_id=? AND event_type=?").bind(t.site,type).run();}return Response.json({data:[native],pagination:{}});}}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected fixture request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_EVENTSUB_DELIVERY_READY:'enabled',TWITCH_EVENTSUB_CORRELATION_READY:'enabled',TWITCH_EVENTSUB_SECRET:nativeRoot,TWITCH_MANAGED_BOT_STREAM_FLOW_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 // Replace the empty minimal stream-context fixture with the actual retained
 // native-event schema in this disposable database only.
 assert.equal((await rows(db,'SELECT * FROM twitch_eventsub_events')).length,0);
 await db.prepare('DROP TABLE twitch_eventsub_events').run();for(const n of ['0042_twitch_eventsub_delivery_log','0074_twitch_native_eventsub_correlation','0081_twitch_managed_stream_receipts'])await execute(db,migration(n));
 const nativeAttempts=new Map();
 for(const t of tenants){
  for(const type of types){
   const sub=subNative(t,type),a={siteId:t.site,eventType:type,attemptId:randomUUID(),connectionId:'connection-'+t.suffix,broadcasterId:t.channel,callbackUrl:nativeCallback(t),clientId:'client',submittedAtMs:Date.now()-4000,state:'submitted',createSubscriptionId:sub.id,challengeSubscriptionId:sub.id,challengeDeliveryId:'challenge-'+t.suffix};
   await db.prepare("INSERT INTO twitch_native_eventsub_attempts VALUES(?,?,?,?,?,?,?,?,'submitted',?,?,?)").bind(a.siteId,a.eventType,a.attemptId,a.connectionId,a.broadcasterId,a.callbackUrl,a.clientId,a.submittedAtMs,a.createSubscriptionId,a.challengeSubscriptionId,a.challengeDeliveryId).run();
   nativeAttempts.set(t.site+type,a);
  }
  const draft={...emptyDraft,commands:[{id:'regular',trigger:'regular',template:'Normal '+t.suffix,enabled:true}],flows:types.map((type,i)=>({schemaVersion:1,id:'stream'+i,enabled:true,trigger:{kind:type},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:type+' '+t.suffix}}],edges:[]}))};
  // Model production readiness: an existing active release without stream
  // rules and a newer draft containing opt-in flows must have no live effect.
  const baseline={...draft,flows:[]};
  const saved=await responseJson(await admin(mf,t,'save',{revision:1,draft:baseline}));assert.equal(saved.data.revision,2);
  const activated=await responseJson(await admin(mf,t,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}));assert.equal(activated.active,true,JSON.stringify(activated));
  const pending=await responseJson(await admin(mf,t,'save',{revision:2,draft}));assert.equal(pending.data.revision,3);
 }
 async function native(t,type,id,override){
  const at=new Date().toISOString(),sub=subNative(t,type),event={broadcaster_user_id:t.channel,broadcaster_user_login:'creator',broadcaster_user_name:'Private metadata',...(type==='stream.online'?{id:'actual-stream-'+t.suffix,type:'live',started_at:at}:{})};
  const raw=JSON.stringify({subscription:sub,event}),secret=override??await deriveNativeEventSubSecret(nativeRoot,nativeAttempts.get(t.site+type)),sig=createHmac('sha256',secret).update(id+at+raw).digest('hex');
  return mf.dispatchFetch(nativeCallback(t),{method:'POST',headers:{'Twitch-Eventsub-Message-Id':id,'Twitch-Eventsub-Message-Timestamp':at,'Twitch-Eventsub-Message-Signature':'sha256='+sig,'Twitch-Eventsub-Message-Type':'notification','Twitch-Eventsub-Subscription-Type':type,'Twitch-Eventsub-Subscription-Version':'1'},body:raw,redirect:'manual'});
 }
 async function streamTerminal(t,id,state){
  const deadline=Date.now()+10000;let current;
  while(Date.now()<deadline){current=await db.prepare('SELECT state FROM twitch_managed_stream_receipts WHERE site_id=? AND native_message_id=?').bind(t.site,id).first('state');if(current&&!['reserved','sending'].includes(current))break;await new Promise(r=>setTimeout(r,25));}
  assert.equal(current,state,t.site+'/'+id);
 }
 const [a,b]=tenants;
 const readiness=async(t,token=t.token,query='')=>mf.dispatchFetch(t.origin+'/api/admin/chatbot/managed-stream-readiness'+query,{method:'GET',headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 const beforeReadiness={nativeReads,sends:sends.length,unexpected:unexpected.length};
 const beforeNativeRows=await rows(db,'SELECT * FROM twitch_native_eventsub_attempts ORDER BY site_id,event_type');
 for(const t of tenants){const d=await responseJson(await readiness(t));assert.deepEqual(d.nativeChatFlows,{draftRevision:3,rows:types.map(type=>({type,state:'ready'}))});assert.equal(d.displayProof,'not_measured');assert.doesNotMatch(JSON.stringify(d.nativeChatFlows),/connection-|challenge-|provider/);}
 assert.equal((await readiness(a,b.token)).status,401);assert.ok([403,404].includes((await readiness(a,a.token,'?site=other')).status));
 await db.prepare("UPDATE twitch_native_eventsub_attempts SET state='revoked' WHERE site_id=? AND event_type='stream.offline'").bind(b.site).run();
 assert.deepEqual((await responseJson(await readiness(b))).nativeChatFlows.rows,[{type:'stream.online',state:'ready'},{type:'stream.offline',state:'dependency_not_verified'}]);
 assert.deepEqual((await responseJson(await readiness(a))).nativeChatFlows.rows,types.map(type=>({type,state:'ready'})));
 await db.prepare("UPDATE twitch_native_eventsub_attempts SET state='submitted' WHERE site_id=? AND event_type='stream.offline'").bind(b.site).run();
 assert.deepEqual(await rows(db,'SELECT * FROM twitch_native_eventsub_attempts ORDER BY site_id,event_type'),beforeNativeRows);
 assert.deepEqual({nativeReads,sends:sends.length,unexpected:unexpected.length},beforeReadiness);
 const beforeNativeReads=nativeReads;
 assert.equal((await native(a,'stream.offline','draft-only-a')).status,204);
 assert.equal((await native(b,'stream.online','draft-only-b')).status,204);
 assert.equal((await rows(db,"SELECT * FROM twitch_eventsub_events WHERE message_id IN ('draft-only-a','draft-only-b')")).length,2,"signed events are retained without adopting a newer draft");
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_stream_receipts')).length,0,"no active stream rules reserve no effects");
 assert.equal(sends.length,0);assert.equal(nativeReads,beforeNativeReads,"draft-only stream rules do not initiate provider verification or sends");
 for(const tenant of tenants){
   const activated=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:3,expectedActivationVersion:1}));
   assert.equal(activated.active,true,JSON.stringify(activated));
 }
 assert.equal((await native(a,'stream.online','forged',nativeRoot)).status,403);
 assert.equal((await native(a,'stream.online','collision')).status,204);await streamTerminal(a,'collision','sent');
 assert.equal((await native(b,'stream.offline','collision')).status,204);await streamTerminal(b,'collision','sent');
 assert.deepEqual(sends,[['100','stream.online a'],['101','stream.offline b']]);
 const health=async(t,token=t.token)=>mf.dispatchFetch(t.origin+'/api/admin/chatbot/health',{method:'GET',headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 const afterSends={nativeReads,sends:sends.length,unexpected:unexpected.length};
 for(const [t,kind] of [[a,'stream_online'],[b,'stream_offline']]){
  const snapshot=(await responseJson(await health(t))).data.managedTimeline;
  assert.equal(snapshot.code,'ready');assert.equal(snapshot.streamsIncluded,true);
  assert.equal(snapshot.events.length,1);assert.equal(snapshot.events[0].kind,kind);assert.equal(snapshot.events[0].code,'sent');
  assert.equal(snapshot.events[0].draftRevision,3);assert.equal(snapshot.events[0].activationVersion,2);
  assert.doesNotMatch(JSON.stringify(snapshot),/collision|native-|nonce|attempt|ruleId|Private metadata|actual-stream/);
 }
 assert.equal((await health(a,b.token)).status,401);
 assert.deepEqual({nativeReads,sends:sends.length,unexpected:unexpected.length},afterSends);

 // Logical online stream ID replay with a new signed delivery is consumed.
 assert.equal((await native(a,'stream.online','duplicate-logical')).status,204);
 revokeNext=true;assert.equal((await native(a,'stream.offline','revoked-before-send')).status,204);await streamTerminal(a,'revoked-before-send','cancelled');assert.equal(sends.length,2);
 for(let i=0;i<7;i++){const t=tenants[i%2],id='command-'+i;assert.equal((await signed(mf,t,{text:'!regular',id})).status,204);await terminal(db,t.site,id,'sent');}
 assert.equal(sends.length,9); // cancelled native reservation counts against global budget
 assert.equal((await signed(mf,b,{text:'!regular',id:'command-budget'})).status,204);await terminal(db,b.site,'command-budget','ignored');
 assert.equal((await native(b,'stream.online','budget')).status,204);await streamTerminal(b,'budget','ignored');
 assert.equal(sends.length,9);assert.equal((await rows(db,"SELECT * FROM twitch_managed_stream_receipts WHERE state='sent'")).length,2);
 assert.equal((await holdRows(db)).length,0);assert.deepEqual(unexpected,[]);
});

test('BR-02/16 actual bundled Worker exposes only opted-in free viewer command metadata of current tenant activation',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[],publicTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],publicBindings={...bindings,CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({"cost-a.test":"site-default","cost-b.test":"creator_public_b"})};
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
    const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:publicBindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidates,publicTenants);await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");
 const [a,b]=publicTenants,path='/api/public/chatbot-commands/v1',read=(tenant,options={})=>mf.dispatchFetch(tenant.origin+path,options);
 for(const tenant of publicTenants){
  const cmd=(id,trigger,fields={})=>({id,trigger,template:'PRIVATE_TEMPLATE_'+tenant.suffix,enabled:true,...fields});
  const draft={...emptyDraft,commands:[cmd('same','public'+tenant.suffix,{publicListed:true,aliases:['alias'+tenant.suffix]}),cmd('not-opted','secret'+tenant.suffix),cmd('public-list','list',{template:'{{commands.public}}'}),cmd('disabled','disabled',{enabled:false,publicListed:true}),cmd('moderator','mod',{publicListed:true,roles:{anyOf:['moderator']}})]};
  assert.equal((await read(tenant)).status,404);
  const saved=await responseJson(await admin(mf,tenant,'save',{revision:1,draft}));assert.equal(saved.data.revision,2);
  assert.equal((await read(tenant)).status,404);
  const activated=await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}));assert.equal(activated.active,true,JSON.stringify(activated));
 }
 const before=calls.length;
 for(const tenant of publicTenants){
  const response=await read(tenant),json=await responseJson(response);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(json,{ok:true,data:{version:1,commands:[{name:'!public'+tenant.suffix,aliases:['!alias'+tenant.suffix],availability:'always',globalCooldownSeconds:0,userCooldownSeconds:0}]}});
  const html=await mf.dispatchFetch(tenant.origin+'/chatbot/commands');assert.equal(html.status,200);assert.match(html.headers.get('Content-Security-Policy'),/default-src 'none'/);const body=await html.text();assert.match(body,new RegExp('!public'+tenant.suffix));assert.doesNotMatch(body,/PRIVATE_TEMPLATE|secret[ab]|disabled|!mod/);assert.doesNotMatch(body,new RegExp('!public'+(tenant===a?'b':'a')));
 }
 const slugRead=await responseJson(await mf.dispatchFetch(a.origin+'/creator/public-b/published-chatbot-commands'));assert.deepEqual(slugRead.data.commands.map(c=>c.name),['!publicb']);
 assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/chatbot-commands')).status,200);assert.equal((await mf.dispatchFetch(b.origin+'/creator/public-b/published-chatbot-commands')).status,404);
 assert.equal(calls.length,before,'anonymous read never calls Twitch');
 for(const tenant of publicTenants){
  assert.equal((await signed(mf,tenant,{text:'!list',id:'public-list-collision'})).status,204);
  await terminal(db,tenant.site,'public-list-collision','sent');
 }
 assert.deepEqual(sends,[['100','!publica'],['101','!publicb']]);
 assert.equal(calls.some(c=>/streams|schedule/u.test(c)),false,'dynamic command catalogue requires no additional Twitch context endpoint');
 assert.equal((await mf.dispatchFetch(a.origin+path+'?siteId='+b.site)).status,404);
 assert.equal((await read(a,{method:'POST'})).status,405);
 assert.equal((await mf.dispatchFetch('https://forged.test'+path)).status,421);
 const savedA=await db.prepare("SELECT draft_json FROM chatbot_configs WHERE site_id=?").bind(a.site).first('draft_json'),newDraft=JSON.parse(savedA);delete newDraft.commands[0].publicListed;
 assert.equal((await responseJson(await admin(mf,a,'save',{revision:2,draft:newDraft}))).data.revision,3);
 assert.equal((await read(a)).status,200,'draft change does not publish');
 assert.equal((await signed(mf,a,{text:'!list',id:'draft-hidden-list'})).status,204);await terminal(db,a.site,'draft-hidden-list','sent');assert.deepEqual(sends.at(-1),['100','!publica']);
 const activatedA=await responseJson(await admin(mf,a,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:3,expectedActivationVersion:1}));assert.equal(activatedA.active,true,JSON.stringify(activatedA));assert.equal((await read(a)).status,404);
 assert.equal((await read(b)).status,200);
 assert.equal((await signed(mf,a,{text:'!list',id:'active-hidden-list'})).status,204);await terminal(db,a.site,'active-hidden-list','sent');assert.deepEqual(sends.at(-1),['100','Nincs nyilvános parancs.']);
 await db.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").bind(b.site).run();assert.equal((await read(b)).status,404);assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/published-chatbot-commands')).status,404);
 await db.prepare("UPDATE site_domains SET status='pending' WHERE hostname=?").bind(new URL(b.origin).hostname).run();assert.equal((await read(b)).status,421);
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts')).length,4);
 assert.equal((await holdRows(db)).length,0);
});

test('BR-04 actual Worker/D1 named integer counter admin CAS and tenant boundary, no provider effects',{skip:!bundle,timeout:60000},async t=>{
 const calls=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE},outboundService:async req=>{calls.push(req.url);return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|assets\/admin-chatbot-named-counters\.(?:js|css))$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});}}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const [a,b]=tenants,path='/api/admin/chatbot/named-counters',get=(tenant,query='')=>mf.dispatchFetch(tenant.origin+path+query,{headers:{Cookie:'sanci9517_session='+tenant.token}});
 const body=(op,id,revision,value,requestId=randomUUID())=>({confirm:true,operation:op,counterId:id,expectedRevision:revision,requestId,...(value===undefined?{}:{value})});
 assert.equal((await get(a)).status,503,'feature gate does not imply schema readiness');
 await execute(db,migration('0082_chatbot_named_integer_counters'));for(const tenant of [a,b]){const html=await mf.dispatchFetch(tenant.origin+'/admin/chatbot',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});assert.equal(html.status,200);const text=await html.text();assert.match(text,/admin-chatbot-named-counters\.js\?v=4-history-review/);assert.match(text,/admin-chatbot-named-counters\.css\?v=2-history-review/);const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-named-counters.js?v=4-history-review',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/validHistory/);}
 assert.equal((await responseJson(await admin(mf,a,'named-counters',body('create','wins',0,1)))).counter.value,1);
 assert.equal((await responseJson(await admin(mf,b,'named-counters',body('create','wins',0,9)))).counter.value,9);
 assert.equal((await admin(mf,a,'named-counters',body('add','wins',1,5),{token:b.token})).status,401);
 const x=body('add','wins',1,5),responses=await Promise.all([admin(mf,a,'named-counters',x),admin(mf,a,'named-counters',x)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const beforeGet=await rows(db,'SELECT * FROM chatbot_named_counter_history ORDER BY site_id,counter_id,revision');const readA=await responseJson(await get(a,'?counter=wins'));assert.deepEqual(Object.keys(readA).sort(),['code','counters','history','sampledAt']);assert.equal(readA.counters[0].value,6);assert.deepEqual(readA.history.map(r=>[r.revision,r.operation,r.previousValue,r.value]),[[2,'add',1,6],[1,'create',null,1]]);assert.ok(readA.sampledAt>=readA.history[0].updatedAtMs&&readA.sampledAt<=Date.now());assert.deepEqual(await rows(db,'SELECT * FROM chatbot_named_counter_history ORDER BY site_id,counter_id,revision'),beforeGet);
 assert.equal((await responseJson(await get(b,'?counter=wins'))).counters[0].value,9);
 assert.equal((await get(a,'?siteId='+b.site)).status,400);
 assert.equal((await responseJson(await admin(mf,a,'named-counters',body('archive','wins',2)))).counter.archived,true);
 assert.equal((await admin(mf,a,'named-counters',body('add','wins',3,1))).status,409);
 assert.equal((await responseJson(await admin(mf,a,'named-counters',body('restore','wins',3)))).counter.archived,false);
 await db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=?").bind(b.site).run();
 assert.equal((await admin(mf,b,'named-counters',body('set','wins',1,33))).status,403);
 assert.equal((await get(b)).status,403);
 assert.equal((await rows(db,"SELECT * FROM chatbot_named_counter_history WHERE site_id=?",b.site)).length,1);
 assert.equal((await rows(db,"SELECT * FROM twitch_managed_chatbot_command_receipts")).length,0);
 const quota=await rows(db,"SELECT scope_id,bucket_kind,used FROM chatbot_named_counter_quota ORDER BY scope_id,bucket_kind");
 assert.deepEqual(quota.filter(x=>x.bucket_kind==='day').map(x=>[x.scope_id,x.used]),[['global',5],['site:'+a.site,4],['site:'+b.site,1]]);
 // Durable current quota, not retained history count, guards a future write.
 await db.prepare("UPDATE chatbot_named_counter_quota SET used=200 WHERE scope_id=? AND bucket_kind='day'").bind('site:'+a.site).run();
 assert.equal((await admin(mf,a,'named-counters',body('add','wins',4,1))).status,429);
 assert.deepEqual(calls,[]);
});

test('BR-03 actual signed Worker local calculation variables, isolated creators and invalid input fail closed',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
    const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 for(const tenant of tenants){
  const draft={...emptyDraft,commands:[{id:'calc',trigger:'calc',template:tenant.suffix+': {{math.add}} {{math.sub}} {{math.mul}} {{math.div}}',enabled:true},{id:'rng',trigger:'rng',template:'{{random.number}} {{random.number}}',enabled:true},{id:'repeat',trigger:'repeat',template:'{{text.repeat}}',enabled:true}]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const [i,tenant] of tenants.entries()){
  assert.equal((await signed(mf,tenant,{text:i?'!calc -4 2':'!calc 5 2',id:'calculation-collision'})).status,204);
  await terminal(db,tenant.site,'calculation-collision','sent');
  assert.equal((await signed(mf,tenant,{text:'!rng -3 -3',id:'random-collision'})).status,204);await terminal(db,tenant.site,'random-collision','sent');
  assert.equal((await signed(mf,tenant,{text:'!repeat 2 '+tenant.suffix,id:'repeat-collision'})).status,204);await terminal(db,tenant.site,'repeat-collision','sent');
  for(const [j,text] of ['!calc 4 0','!calc 1 1e9','!rng 3 2','!repeat 6 a'].entries())assert.equal((await signed(mf,tenant,{text,id:'bad-calc-'+j})).status,204);
 }
 assert.deepEqual(sends,[['100','a: 7 3 10 2.5'],['100','-3 -3'],['100','aa'],['101','b: -2 -6 -8 -2'],['101','-3 -3'],['101','bb']]);
 assert.equal(calls.some(c=>/streams|schedule/u.test(c)),false);
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts')).length,6);
 assert.equal((await holdRows(db)).length,0);
});

test('BR-03 actual signed Worker scalar transforms, isolated creators and invalid input fail closed',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
    const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 for(const tenant of tenants){
  const draft={...emptyDraft,commands:[{id:'round',trigger:'round',template:'{{math.round}}',enabled:true},{id:'encode',trigger:'encode',template:'{{text.url_encode}}',enabled:true},{id:'decode',trigger:'decode',template:'{{text.url_decode}}',enabled:true}]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of tenants){
  assert.equal((await signed(mf,tenant,{text:'!round -1.005 2',id:'round-collision'})).status,204);await terminal(db,tenant.site,'round-collision','sent');
  assert.equal((await signed(mf,tenant,{text:'!encode Szia '+tenant.suffix,id:'encode-collision'})).status,204);await terminal(db,tenant.site,'encode-collision','sent');
  assert.equal((await signed(mf,tenant,{text:'!decode Szia%20'+tenant.suffix,id:'decode-collision'})).status,204);await terminal(db,tenant.site,'decode-collision','sent');
  for(const [j,text] of ['!round 1 7','!decode %2Fban%20x','!decode %E2%80%AE'].entries())assert.equal((await signed(mf,tenant,{text,id:'bad-calc-'+j})).status,204);
 }
 assert.deepEqual(sends,[['100','-1.01'],['100','Szia%20a'],['100','Szia a'],['101','-1.01'],['101','Szia%20b'],['101','Szia b']]);
 assert.equal(calls.some(c=>/streams|schedule/u.test(c)),false);
 assert.equal((await rows(db,'SELECT * FROM twitch_managed_chatbot_command_receipts')).length,6);
 assert.equal((await holdRows(db)).length,0);
});

test('BR-03 actual signed Worker public aggregate variables use exact opt-in snapshots and final withdrawal fence',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[],scope=['channel:bot','moderator:read:followers','channel:read:subscriptions'],aggregateTenants=tenants.map(x=>({...x,scopes:scope}));let db,withdraw=false;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=aggregateTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:scope,expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=aggregateTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(withdraw&&tenant.suffix==='a'){withdraw=false;await db.prepare('DELETE FROM site_settings WHERE key=?').bind('twitch-public-counters:v1:'+tenant.site).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,aggregateTenants);await execute(db,'CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT); ALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;');
 const snapshots={};
 for(const [i,tenant] of aggregateTenants.entries()){
  const generation=await db.prepare('SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?').bind(tenant.site).first('generation'),now=Date.now();
  const record={version:1,siteId:tenant.site,revision:'initial',state:'sample',selection:{followers:true,subscriptions:true},grant:{connectionId:'connection-'+tenant.suffix,broadcasterId:tenant.channel,login:'creator'+tenant.suffix,generation},attemptedAt:now-1100,observedAt:now-1000,validUntil:now+200000,totals:{followers:100+i,subscriptions:10+i}};
  snapshots[tenant.site]=record;await db.prepare('INSERT INTO site_settings VALUES(?,?)').bind('twitch-public-counters:v1:'+tenant.site,JSON.stringify(record)).run();
  const draft={...emptyDraft,commands:[{id:'audience',trigger:'audience',template:'Követő: {{channel.followers}} · Feliratkozó: {{channel.subscribers}}',enabled:true}]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of aggregateTenants){assert.equal((await signed(mf,tenant,{text:'!audience',id:'aggregate-collision'})).status,204);await terminal(db,tenant.site,'aggregate-collision','sent');}
 assert.deepEqual(sends,[['100','Követő: 100 · Feliratkozó: 10'],['101','Követő: 101 · Feliratkozó: 11']]);
 const [a,b]=aggregateTenants;withdraw=true;assert.equal((await signed(mf,a,{text:'!audience',id:'aggregate-withdraw'})).status,204);await terminal(db,a.site,'aggregate-withdraw','cancelled');assert.equal(withdraw,false);assert.equal(sends.length,2);
 const br=snapshots[b.site];await db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').bind(JSON.stringify({...br,selection:{followers:true,subscriptions:false},totals:{followers:101}}),'twitch-public-counters:v1:'+b.site).run();
 assert.equal((await signed(mf,b,{text:'!audience',id:'aggregate-no-sub-consent'})).status,204);await terminal(db,b.site,'aggregate-no-sub-consent','cancelled');assert.equal(sends.length,2);
 assert.equal(calls.some(c=>/helix\/channels\/followers|helix\/subscriptions|helix\/streams|helix\/schedule/u.test(c)),false);
 assert.equal((await holdRows(db)).length,0);
});

test('BR-04 actual signed Worker named counter read after admission, exact tenant and revision fence',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[];let db,change=false;const [a,b]=tenants;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(change&&tenant.site===a.site){change=false;await db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,'wins',2,?,'admin-a','set',0,0,0,0,?)").bind(a.site,randomUUID(),Date.now()).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:'enabled',TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0082_chatbot_named_integer_counters'));
 const makeDraft=(counterId='wins')=>({...emptyDraft,commands:[{id:'wins',trigger:'wins',template:'Számláló: {{counter.value}}',enabled:true,counterBinding:{counterId,discloseToChat:true}}]});
 for(const [i,tenant] of tenants.entries()){
  assert.equal((await responseJson(await admin(mf,tenant,'named-counters',{confirm:true,operation:'create',counterId:'wins',expectedRevision:0,requestId:randomUUID(),value:i?-3:0}))).counter.value,i?-3:0);
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:makeDraft()}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!wins',id:'counter-collision'})).status,204);await terminal(db,tenant.site,'counter-collision','sent');}
 assert.deepEqual(sends,[['100','Számláló: 0'],['101','Számláló: -3']]);
 change=true;assert.equal((await signed(mf,a,{text:'!wins',id:'counter-revision-change'})).status,204);await terminal(db,a.site,'counter-revision-change','cancelled');assert.equal(change,false);assert.equal(sends.length,2);
 assert.equal((await responseJson(await admin(mf,b,'named-counters',{confirm:true,operation:'archive',counterId:'wins',expectedRevision:1,requestId:randomUUID()}))).counter.archived,true);
 assert.equal((await signed(mf,b,{text:'!wins',id:'counter-archived'})).status,204);await terminal(db,b.site,'counter-archived','cancelled');assert.equal(sends.length,2);
 assert.equal((await rows(db,'SELECT * FROM chatbot_named_counter_history')).length,4);
 assert.equal((await holdRows(db)).length,0);
 assert.equal(calls.some(c=>/helix\/channels\/followers|helix\/subscriptions|helix\/streams|helix\/schedule/u.test(c)),false);
});

test('BR-04 actual signed Worker owner-only counter mutation, atomic effect and separate uncertain reply',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[];let db,change=false,uncertain=false;const [a,b]=tenants;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(change&&tenant.site===a.site){change=false;await db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,'wins',3,?,'admin-a','set',2,2,2,0,?)").bind(a.site,randomUUID(),Date.now()).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);
   const effect=await db.prepare('SELECT result_value FROM chatbot_named_counter_command_effects WHERE channel_user_id=? ORDER BY applied_at_ms DESC LIMIT 1').bind(body.broadcaster_id).first('result_value');assert.equal(body.message,'Számláló módosítva: '+effect);
   if(uncertain&&body.broadcaster_id===b.channel){uncertain=false;return new Response('uncertain',{status:500});}
   return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:'enabled',TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0082_chatbot_named_integer_counters'));
 const makeDraft=()=>({...emptyDraft,commands:[{id:'wins',trigger:'wins',template:'Számláló módosítva.',enabled:true,actionRef:'named-counter:mutate',roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false},counterMutation:{counterId:'wins',operation:'add',argument:2,confirmed:true}}]});
 for(const [i,tenant] of tenants.entries()){
  assert.equal((await responseJson(await admin(mf,tenant,'named-counters',{confirm:true,operation:'create',counterId:'wins',expectedRevision:0,requestId:randomUUID(),value:i?20:0}))).counter.value,i?20:0);
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:makeDraft()}))).data.revision,2);
 }
 const denied=await admin(mf,a,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0});
 assert.equal(denied.status,409,'missing review-only effect schema cannot activate');
 await execute(db,migration('0083_chatbot_named_counter_command_effects'));
 for(const tenant of tenants)assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 // A false owner badge and user-supplied amount cannot authorize effects.
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!wins',id:'viewer-badge',user:'300',badges:['broadcaster']})).status,204);assert.equal((await signed(mf,tenant,{text:'!wins 500',id:'owner-args',user:tenant.channel,badges:['broadcaster']})).status,204);}
 assert.equal((await rows(db,'SELECT * FROM chatbot_named_counter_command_effects')).length,0);
 assert.equal((await signed(mf,a,{text:'!wins',id:'owner-collision',user:a.channel,badges:['broadcaster']})).status,204);await terminal(db,a.site,'owner-collision','sent');
 uncertain=true;assert.equal((await signed(mf,b,{text:'!wins',id:'owner-collision',user:b.channel,badges:['broadcaster']})).status,204);await terminal(db,b.site,'owner-collision','uncertain');
 assert.deepEqual(sends,[['100','Számláló módosítva: 2'],['101','Számláló módosítva: 22']]);
 assert.equal((await signed(mf,b,{text:'!wins',id:'owner-collision',user:b.channel,badges:['broadcaster']})).status,204);
 change=true;assert.equal((await signed(mf,a,{text:'!wins',id:'owner-stale',user:a.channel,badges:['broadcaster']})).status,204);await terminal(db,a.site,'owner-stale','cancelled');assert.equal(change,false);assert.equal(sends.length,2);
 assert.equal((await rows(db,'SELECT * FROM chatbot_named_counter_command_effects')).length,2);
 assert.deepEqual((await rows(db,"SELECT site_id,value FROM chatbot_named_counter_history WHERE operation='add' ORDER BY site_id")).map(r=>[r.site_id,r.value]),[[a.site,2],[b.site,22]]);
 assert.equal((await holdRows(db)).length,0);
});

test('BR-03 actual signed Worker temporal calculations use exact event clock, fixed target and explicit argument',{skip:!bundle,timeout:60000},async t=>{
 const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const now=Math.floor(Date.now()/1000)*1000,iso=ms=>new Date(ms).toISOString().slice(0,19)+'Z',stamp=new Date(now).toISOString();
 for(const [i,tenant] of tenants.entries()){
  const draft={...emptyDraft,commands:[{id:'date',trigger:'date',template:'Hátra: {{time.until}}',enabled:true,timeTarget:iso(now+(i+1)*86400000)},{id:'elapsed',trigger:'elapsed',template:'Eltelt: {{time.since}}',enabled:true}]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 // The signed provider timestamp must be after activation. Anchor target and
 // event to a fresh exact second after both releases, then derive expected
 // duration with the actual signed timestamp instead of wall processing.
 const at=Date.now(),ts=new Date(at).toISOString();
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!date',id:'time-collision',timestamp:ts})).status,204);await terminal(db,tenant.site,'time-collision','sent');assert.equal((await signed(mf,tenant,{text:'!elapsed '+iso(at-86400000),id:'elapsed-collision',timestamp:ts})).status,204);await terminal(db,tenant.site,'elapsed-collision','sent');}
 const expected=seconds=>{const d=Math.floor(seconds/86400);seconds%=86400;const h=Math.floor(seconds/3600);seconds%=3600;const m=Math.floor(seconds/60);seconds%=60;return [d?d+' nap':'',h?h+' óra':'',m?m+' perc':'',seconds||!d&&!h&&!m?seconds+' mp':''].filter(Boolean).join(' ');};
 assert.deepEqual(sends,[['100','Hátra: '+expected(Math.ceil((now+86400000-at)/1000))],['100','Eltelt: 1 nap'],['101','Hátra: '+expected(Math.ceil((now+172800000-at)/1000))],['101','Eltelt: 1 nap']]);
 for(const tenant of tenants){for(const [i,text] of ['!date 2027-01-01T00:00Z','!elapsed 2026-02-29T00:00Z','!elapsed 2026-03-29T02:30'].entries())assert.equal((await signed(mf,tenant,{text,id:'bad-time-'+i})).status,204);}
 assert.equal(sends.length,4);assert.equal(calls.some(c=>/streams|schedule/u.test(c)),false);assert.equal((await holdRows(db)).length,0);
});

test('BR-03 actual signed Worker positional default is tenant-local, only on omitted input, never a provider read',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants;const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 for(const [i,tenant] of tenants.entries()){
  const draft={...emptyDraft,commands:[{id:'one',trigger:'one',template:'Value {{args[0]}} / {{args.count}}',enabled:true,argumentPolicy:{fields:[{kind:'integer',required:false,min:0,max:20,defaultValue:i?'17':'7'}]}}]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!one',id:'same-default'})).status,204);await terminal(db,tenant.site,'same-default','sent');}
 assert.deepEqual(sends,[['100','Value 7 / 0'],['101','Value 17 / 0']]);
 assert.equal((await signed(mf,a,{text:'!one 3',id:'explicit'})).status,204);await terminal(db,a.site,'explicit','sent');
 assert.deepEqual(sends.at(-1),['100','Value 3 / 1']);
 assert.equal((await signed(mf,b,{text:'!one 999',id:'bad'})).status,204);
 assert.equal((await signed(mf,b,{text:'!one',id:'same-default'})).status,204);
 assert.equal(sends.length,3);assert.equal((await holdRows(db)).length,0);
 assert.ok(calls.every(path=>['GET /oauth2/validate','POST /oauth2/token','GET /helix/eventsub/subscriptions','POST /helix/chat/messages'].includes(path)),calls.join(','));
});

test('BR05 actual signed Worker rolling welcome uses stable durable receipt, lower priority, two tenants and no replay after uncertainty',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants;const calls=[],sends=[];let uncertain=true;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);
   if(uncertain&&body.broadcaster_id===b.channel){uncertain=false;return new Response('uncertain',{status:500});}
   return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const welcome=(id,text)=>({schemaVersion:1,id,enabled:true,trigger:{kind:'chat.welcome'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});
 const draft=(tenant,id='welcome')=>({...emptyDraft,commands:[{id:'regular',trigger:'info',template:'Info',enabled:true}],flows:[welcome(id,'Üdv '+tenant.suffix),{schemaVersion:1,id:'keyword',enabled:true,trigger:{kind:'chat.keyword',reference:'szabály'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Szabály'}}],edges:[]}]});
 for(const tenant of tenants){
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:draft(tenant)}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 // The real keyword and ordinary command win; unrelated prefixes, source
 // channel, owner and bot cannot trigger the lower-priority welcome.
 assert.equal((await signed(mf,a,{id:'keyword-first',text:'Szabály'})).status,204);await terminal(db,a.site,'keyword-first','sent');
 assert.equal((await signed(mf,a,{id:'command-first',text:'!info'})).status,204);await terminal(db,a.site,'command-first','sent');
 for(const args of [{id:'unknown',text:'!unknown'},{id:'slash',text:'/me test'},{id:'owner',user:a.channel,text:'Hello'},{id:'bot',user:'200',text:'Hello'},{id:'foreign',source:b.channel,text:'Hello'}])assert.equal((await signed(mf,a,args)).status,204);
 assert.deepEqual(sends,[[a.channel,'Szabály'],[a.channel,'Info']]);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'Hello',id:'same-welcome'})).status,204);await terminal(db,tenant.site,'same-welcome',tenant===a?'sent':'uncertain');}
 assert.deepEqual(sends.slice(-2),[[a.channel,'Üdv a'],[b.channel,'Üdv b']]);
 // Repeated same delivery, new message from same viewer, and concurrent
 // other viewer in global throttle window cannot cause a second welcome.
 for(const tenant of tenants){
  assert.equal((await signed(mf,tenant,{text:'Hello again',id:'same-welcome'})).status,204);
  assert.equal((await signed(mf,tenant,{text:'Hello again',id:'second-welcome'})).status,204);assert.equal(await db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?').bind(tenant.site,'second-welcome').first('state'),null);
  assert.equal((await signed(mf,tenant,{text:'Hello',id:'global-throttle',user:'301'})).status,204);assert.equal(await db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?').bind(tenant.site,'global-throttle').first('state'),null);
 }
 // A new flow ID and activation cannot reset the user's reserved welcome
 // receipt. Old uncertain provider status is not replayed.
 assert.equal((await responseJson(await admin(mf,b,'save',{revision:2,draft:draft(b,'new-welcome')}))).data.revision,3);
 assert.equal((await responseJson(await admin(mf,b,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:3,expectedActivationVersion:1}))).active,true);
 assert.equal((await signed(mf,b,{text:'Hello again',id:'after-revision'})).status,204);assert.equal(await db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id=?').bind(b.site,'after-revision').first('state'),null);
 assert.equal(sends.length,4);assert.equal((await holdRows(db)).length,0);
 // Bursty routine chat in both channels must not consume denied command
 // receipts or send additional welcomes; explicit regular commands retain
 // their own quota and normal receipt behavior.
 const before=await rows(db,'SELECT count(*) n FROM twitch_managed_chatbot_command_receipts');
 for(const tenant of tenants)for(let i=0;i<12;i++){
  assert.equal((await signed(mf,tenant,{text:'ordinary chat',id:'welcome-burst-'+i,user:i%2?'300':'301'})).status,204);
 }
 assert.equal((await rows(db,'SELECT count(*) n FROM twitch_managed_chatbot_command_receipts'))[0].n,before[0].n);
 assert.equal(sends.length,4);
 assert.equal((await signed(mf,a,{text:'!info',id:'ordinary-after-burst',user:'302'})).status,204);await terminal(db,a.site,'ordinary-after-burst','sent');
 assert.deepEqual(sends.at(-1),[a.channel,'Info']);
 const welcomeReceipts=await rows(db,"SELECT site_id,command_id,state FROM twitch_managed_chatbot_command_receipts WHERE command_id='builtin-welcome-24h' ORDER BY site_id");
 assert.deepEqual(welcomeReceipts.map(r=>[r.site_id,r.command_id,r.state]),[[a.site,'builtin-welcome-24h','sent'],[b.site,'builtin-welcome-24h','uncertain']]);
 assert.ok(calls.every(path=>['GET /oauth2/validate','POST /oauth2/token','GET /helix/eventsub/subscriptions','POST /helix/chat/messages'].includes(path)),calls.join(','));
});

test('BR05 actual signed Worker grouped literal aliases preserve rule order, one reply and tenant-local cooldown',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants;const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const flow=(id,kind,reference,text)=>({schemaVersion:1,id,enabled:true,trigger:{kind,reference},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});
 for(const tenant of tenants){
  const single=flow('single','chat.keyword','szia','Single '+tenant.suffix),group=flow('group','chat.keyword.any','SZIA | hello | jó estét','Group '+tenant.suffix);
  const draft={...emptyDraft,flows:tenant===a?[single,group]:[group,single]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'SZIA hello',id:'same-group'})).status,204);await terminal(db,tenant.site,'same-group','sent');}
 assert.deepEqual(sends,[[a.channel,'Single a'],[b.channel,'Group b']]);
 assert.equal((await signed(mf,a,{text:'Jó estét!',id:'group-second'})).status,204);await terminal(db,a.site,'group-second','sent');
 assert.deepEqual(sends.at(-1),[a.channel,'Group a']);
 assert.equal((await signed(mf,b,{text:'hello',id:'group-second'})).status,204);await terminal(db,b.site,'group-second','ignored');
 for(const tenant of tenants){
  for(const [text,id] of [['sziaa','substring'],['Jó, estét','punctuation'],['!hello','prefix']])assert.equal((await signed(mf,tenant,{text,id})).status,204);
  assert.equal((await signed(mf,tenant,{text:'SZIA hello',id:'same-group'})).status,204);
 }
 assert.equal(sends.length,3);assert.equal((await holdRows(db)).length,0);
 assert.ok(calls.every(path=>['GET /oauth2/validate','POST /oauth2/token','GET /helix/eventsub/subscriptions','POST /helix/chat/messages'].includes(path)),calls.join(','));
});

test('INT-011 actual signed Worker self-followage: scoped positive evidence only, no supplied target or revoked grant',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot','moderator:read:followers']})),[a,b]=scoped;
 const lookups=[],sends=[],unexpected=[];let db;
 let timestamp,followedAt;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=scoped.find(t=>'OAuth tenant_access_'+t.suffix===auth);
   if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=scoped.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/channels/followers'&&request.method==='GET'){
   const tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth);assert.ok(tenant);
   const user=u.searchParams.get('user_id');assert.deepEqual([...u.searchParams.keys()],['broadcaster_id','user_id','first']);assert.equal(u.searchParams.get('broadcaster_id'),tenant.channel);assert.equal(u.searchParams.get('first'),'1');
   assert.equal(request.headers.get('Client-Id'),'client');
   const receipt=await db.prepare("SELECT count(*) AS n FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND user_id=? AND state='reserved'").bind(tenant.site,user).first('n');
   assert.equal(receipt,1);
   lookups.push([tenant.channel,user]);
   if(user==='301')return Response.json({data:[],pagination:{},total:0});
   if(user==='302')return Response.json({data:[{user_id:'999',followed_at:followedAt}],pagination:{}});
   if(user==='303')await db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").bind(JSON.stringify(['channel:bot']),tenant.site).run();
   return Response.json({data:[{user_id:user,followed_at:followedAt}],pagination:{},total:1});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message,body.reply_parent_message_id]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 const command=id=>({id,trigger:id,template:'Követési időd: {{user.follow_age}}',followAgeDisclosure:true,replyMode:'reply',globalCooldownSeconds:10,userCooldownSeconds:60,enabled:true});
 for(const tenant of scoped){
  const draft={...emptyDraft,commands:['followage','empty','wrong','revoke','missing'].map(command)};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 timestamp=new Date().toISOString();followedAt=new Date(Date.parse(timestamp)-3*86400000-600000).toISOString();
 for(const tenant of scoped){
  assert.equal((await signed(mf,tenant,{id:'argument',text:'!followage @other'})).status,204);
  assert.equal((await signed(mf,tenant,{id:'external',text:'!followage',source:'999'})).status,204);
  assert.equal((await signed(mf,tenant,{id:'same-followage',text:'!followage',timestamp})).status,204);
  await terminal(db,tenant.site,'same-followage','sent');
  assert.equal((await signed(mf,tenant,{id:'same-followage',text:'!followage',timestamp})).status,204);
 }
 assert.deepEqual(lookups,[[a.channel,'300'],[b.channel,'300']]);
 assert.deepEqual(sends,[[a.channel,'Követési időd: 3 nap 10 perc','same-followage'],[b.channel,'Követési időd: 3 nap 10 perc','same-followage']]);
 for(const [cmd,user] of [['empty','301'],['wrong','302'],['revoke','303']]){
  assert.equal((await signed(mf,a,{id:cmd,text:'!'+cmd,user,timestamp})).status,204);await terminal(db,a.site,cmd,'cancelled');
 }
 const prior=lookups.length;
 assert.equal((await signed(mf,a,{id:'missing',text:'!missing',user:'304',timestamp})).status,204);
 assert.equal(lookups.length,prior);
 b.scopes=['channel:bot'];
 assert.equal((await signed(mf,b,{id:'provider-denied',text:'!missing',user:'304',timestamp})).status,204);await terminal(db,b.site,'provider-denied','cancelled');
 assert.equal(lookups.length,prior);
 assert.equal(sends.length,2);assert.equal((await holdRows(db)).length,0);assert.deepEqual(unexpected,[]);
 const receipts=await rows(db,"SELECT * FROM twitch_managed_chatbot_command_receipts");
 assert.doesNotMatch(JSON.stringify(receipts),/followed_at|Követési időd/);
 assert.ok(!receipts.some(r=>['argument','external','missing'].includes(r.message_id)));
});

test('INT-011 actual bundled Worker personal blocks: two current actors, exact filtered state and confirmed one-shot readback',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot','user:manage:blocked_users']})),[a,b]=scoped;
 const blocks={[a.channel]:false,[b.channel]:true},effects=[],calls=[],unexpected=[];let db,mode='ok';
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth||'OAuth tenant_access_'+t.suffix===auth);
  calls.push([request.method,u.pathname,tenant?.channel]);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/users'&&request.method==='GET'){
   assert.deepEqual(Object.fromEntries(u.searchParams),{login:'friend'});return Response.json({data:[{id:'9001',login:'friend',display_name:'Friend '+tenant.suffix,broadcaster_type:'',created_at:'2025-01-01T00:00:00Z',profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/test.png',email:'PRIVATE_EMAIL'}]});
  }
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/users/blocks'){
   if(request.method==='GET'){
    assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:tenant.channel,user_id:'9001'});
    if(mode==='revoke'){mode='ok';await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?").bind(tenant.site,'admin-'+tenant.suffix).run();}
    return Response.json({data:blocks[tenant.channel]?[{user_id:'9001',user_login:'friend',display_name:'Friend',secret:'PRIVATE_BLOCK'}]:[],pagination:{}});
   }
   assert.deepEqual(Object.fromEntries(u.searchParams),{target_user_id:'9001'});
   assert.ok(['PUT','DELETE'].includes(request.method));
   assert.ok(await db.prepare("SELECT count(*) n FROM audit_log WHERE entity_id=?").bind(tenant.site+':'+tenant.channel).first('n'));
   effects.push([tenant.channel,request.method]);blocks[tenant.channel]=request.method==='PUT';return new Response(null,{status:204});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_WRITE_READY:'enabled',TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;\nCREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,body,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/account-blocks'+(body?'':'?kind=target&query=friend'),{method:body?'POST':'GET',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
 const change=(tenant,expectedBlocked)=>({action:expectedBlocked?'unblock-user':'block-user',confirmed:true,targetLogin:'friend',userId:'9001',expectedBlocked,expectedBroadcasterId:tenant.channel,expectedConnectionId:'connection-'+tenant.suffix});
 for(const tenant of scoped){const read=await responseJson(await request(tenant),200);assert.equal(read.data.blocked,tenant===b);assert.equal(read.data.target.id,'9001');assert.doesNotMatch(JSON.stringify(read),/PRIVATE_/);}
 assert.equal((await request(b,change(b,true),a.token)).status,401);
 const wrong=change(b,true);wrong.expectedConnectionId='connection-a';assert.equal((await request(b,wrong)).status,409);assert.equal(effects.length,0);
 assert.deepEqual((await responseJson(await request(a,change(a,false)),200)).data,{ok:true,blocked:true});
 assert.deepEqual((await responseJson(await request(b,change(b,true)),200)).data,{ok:true,blocked:false});
 assert.equal((await request(b,change(b,true))).status,409);assert.deepEqual(effects,[[a.channel,'PUT'],[b.channel,'DELETE']]);
 mode='revoke';assert.equal((await request(b,change(b,false))).status,403);assert.equal(effects.length,2);
 assert.equal(blocks[a.channel],true);assert.equal(blocks[b.channel],false);assert.deepEqual(unexpected,[]);
 const audit=await rows(db,'SELECT entity_id,metadata_json FROM audit_log ORDER BY entity_id');assert.equal(audit.length,2);assert.doesNotMatch(JSON.stringify(audit),/9001|PRIVATE_/);
});

test('INT-011 actual bundled Worker one owned VOD delete: typed confirmation, isolated creators and exact absence',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot','channel:manage:videos']})),[a,b]=scoped;
 const videos=Object.fromEntries(scoped.map(x=>[x.channel,{id:'7001',user_id:x.channel,title:'Own '+x.suffix,created_at:'2025-01-02T03:04:05Z',view_count:0,thumbnail_url:'https://static-cdn.jtvnw.net/test.jpg',type:'archive',duration:'1h2m3s'}])),effects=[],unexpected=[];let db;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth||'OAuth tenant_access_'+t.suffix===auth);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/videos'){
   assert.deepEqual(Object.fromEntries(u.searchParams),{id:'7001'});
   if(request.method==='GET')return Response.json({data:videos[tenant.channel]?[videos[tenant.channel]]:[],pagination:{}});
   assert.equal(request.method,'DELETE');assert.ok(videos[tenant.channel]);
   const audit=await db.prepare("SELECT metadata_json FROM audit_log WHERE entity_id=? AND action='integration.twitch.account.delete-video_requested'").bind(tenant.site+':'+tenant.channel).first('metadata_json');
   assert.deepEqual(JSON.parse(audit),{videoId:'7001'});
   effects.push(tenant.channel);videos[tenant.channel]=null;return Response.json({data:['7001']});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_WRITE_READY:'enabled',TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;\nCREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,body,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/vod-delete'+(body?'':'?kind=target&query=7001'),{method:body?'POST':'GET',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
 const change=(tenant,expectedVideo)=>({action:'delete-video',confirmed:true,confirmation:'TÖRLÉS 7001',expectedVideo,expectedBroadcasterId:tenant.channel,expectedConnectionId:'connection-'+tenant.suffix});
 const ea=(await responseJson(await request(a),200)).data.target,eb=(await responseJson(await request(b),200)).data.target;
 assert.equal(ea.title,'Own a');assert.equal(eb.title,'Own b');
 assert.equal((await request(b,change(b,eb),a.token)).status,401);
 const wrong=change(b,eb);wrong.confirmation='TÖRLÉS 7002';assert.equal((await request(b,wrong)).status,400);
 assert.equal((await request(b,change(b,ea))).status,409);assert.equal(effects.length,0);
 assert.deepEqual((await responseJson(await request(a,change(a,ea)),200)).data,{ok:true,videoId:'7001'});assert.equal(videos[a.channel],null);assert.ok(videos[b.channel]);
 assert.equal((await request(a,change(a,ea))).status,409);
 assert.deepEqual((await responseJson(await request(b,change(b,eb)),200)).data,{ok:true,videoId:'7001'});assert.equal(videos[b.channel],null);assert.deepEqual(effects,[a.channel,b.channel]);assert.deepEqual(unexpected,[]);
});

test('INT-011 actual bundled Worker app authorization diagnostic: exact local intersection and revoked actor fence',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map((x,i)=>({...x,scopes:i?['channel:bot','channel:manage:videos']:['channel:bot','user:read:subscriptions','user:manage:blocked_users']})),[a,b]=scoped;
 const reads=[],unexpected=[];let db,revoke=false;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'OAuth tenant_access_'+t.suffix===auth);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST'){
   assert.deepEqual(Object.fromEntries(new URLSearchParams(await request.text())),{client_id:'client',client_secret:'fixture_client_secret',grant_type:'client_credentials'});
   if(revoke){revoke=false;await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();}
   return Response.json({access_token:'app_diagnostic',token_type:'bearer',expires_in:7200});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/authorization/users'&&request.method==='GET'&&auth==='Bearer app_diagnostic'){
   const channel=u.searchParams.get('user_id');assert.ok(scoped.some(t=>t.channel===channel));assert.deepEqual([...u.searchParams.keys()],['user_id']);reads.push(channel);
   return Response.json({data:[{user_id:channel,has_authorized:true,scopes:['channel:bot','user:read:subscriptions','channel:manage:videos','user:read:email'],user_name:'PRIVATE_GLOBAL_USER'}]});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,token=tenant.token,suffix='')=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/authorization-read?kind=own'+suffix,{method:'GET',headers:{Cookie:'sanci9517_session='+token},redirect:'manual'});
 const before=await rows(db,'SELECT site_id,scopes_json,status FROM site_twitch_connections ORDER BY site_id');
 for(const [tenant,confirmed,unconfirmed] of [[a,['channel:bot','user:read:subscriptions'],['user:manage:blocked_users']],[b,['channel:bot','channel:manage:videos'],[]]]){
  const value=(await responseJson(await request(tenant),200)).data;
  const {capabilityReview,...grant}=value;assert.deepEqual(grant,{scope:'site-local-app-grant',hasAuthorized:true,confirmedScopes:confirmed,unconfirmedScopes:unconfirmed,broadcasterId:tenant.channel,connectionId:'connection-'+tenant.suffix});
  assert.equal(capabilityReview.rows.length,23);const by=id=>capabilityReview.rows.find(x=>x.id===id);assert.equal(by('vod-delete').scopeStatus,tenant===b?'confirmed':'missing');assert.equal(by('vod-delete').stageEnabled,false);assert.equal(by('vod-delete').state,'blocked');assert.equal(by('conduits').providerAvailability,'excluded');assert.equal(by('guest-read').providerAvailability,'unknown');
  assert.doesNotMatch(JSON.stringify(value),/user:read:email|PRIVATE_GLOBAL|app_diagnostic/);
 }
 assert.equal((await request(b,a.token)).status,401);assert.equal((await request(b,b.token,'&user_id=100')).status,403);assert.deepEqual(reads,[a.channel,b.channel]);
 revoke=true;assert.equal((await request(b)).status,403);assert.deepEqual(reads,[a.channel,b.channel]);assert.deepEqual(unexpected,[]);
 assert.deepEqual(await rows(db,'SELECT site_id,scopes_json,status FROM site_twitch_connections ORDER BY site_id'),before);
});

test('INT-011 actual bundled Worker third component slot: exact visible owner and seven-slot replacement fence',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot','channel:manage:extensions']})),[a,b]=scoped;
 const slots=Object.fromEntries(scoped.map(x=>[x.channel,Object.fromEntries(Object.entries({panel:3,overlay:1,component:3}).map(([kind,n])=>[kind,Object.fromEntries(Array.from({length:n},(_,i)=>[String(i+1),{active:true,id:kind+'-'+(i+1),version:'1',name:x.suffix+' '+kind+' '+(i+1),...(kind==='component'?{x:i,y:i+1}:{})}]))]))]));
 const effects=[],unexpected=[];let db;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth||'OAuth tenant_access_'+t.suffix===auth);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname.startsWith('/helix/users/extensions')){
   assert.equal(u.search,'');const state=slots[tenant.channel];
   if(u.pathname.endsWith('/list'))return Response.json({data:[{id:'new-component',version:'2',name:'New',can_activate:true,type:['component']}]});
   if(request.method==='GET')return Response.json({data:state});
   assert.equal(request.method,'PUT');const payload=await request.json();assert.deepEqual(payload,{data:{component:{'3':{active:true,id:'new-component',version:'2',x:2,y:3}}}});
   effects.push(tenant.channel);state.component['3']={...payload.data.component['3'],name:tenant.suffix+' new'};return Response.json({data:state});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_WRITE_READY:'enabled',TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;\nCREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,body,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/'+(body?'extension-update':'extension-read?kind=active'),{method:body?'POST':'GET',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
 const change=tenant=>({action:'update-extension',confirmed:true,expectedBroadcasterId:tenant.channel,update:{kind:'component',slot:3,expected:{id:'component-3',version:'1',x:2,y:3},operation:{type:'replace',id:'new-component',version:'2'}}});
 for(const tenant of scoped){const read=(await responseJson(await request(tenant),200)).data;assert.equal(read.slots.length,7);assert.equal(read.slots.at(-1).name,tenant.suffix+' component 3');}
 assert.equal((await request(b,change(b),a.token)).status,401);
 const other=slots[b.channel].component['2'];delete slots[b.channel].component['2'];assert.equal((await request(b,change(b))).status,409);assert.equal(effects.length,0);slots[b.channel].component['2']=other;
 assert.deepEqual((await responseJson(await request(a,change(a)),200)).data,{ok:true});assert.equal(slots[b.channel].component['3'].id,'component-3');
 assert.equal((await request(a,change(a))).status,409);assert.deepEqual((await responseJson(await request(b,change(b)),200)).data,{ok:true});assert.deepEqual(effects,[a.channel,b.channel]);assert.deepEqual(unexpected,[]);
});

test('INT-011 actual bundled Worker public Extension catalog: isolated explicit reads and revoked owner fence',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot']})),[a,b]=scoped;
 const reads=[],unexpected=[];let db,revoke=false;
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth||'OAuth tenant_access_'+t.suffix===auth);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname.startsWith('/helix/extensions/')&&request.method==='GET'){
   reads.push([tenant.channel,u.pathname,Object.fromEntries(u.searchParams)]);
   if(revoke){revoke=false;await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?").bind(tenant.site,'admin-'+tenant.suffix).run();}
   if(u.pathname.endsWith('/released')){
    assert.deepEqual(Object.fromEntries(u.searchParams),{extension_id:'ext-public'});
    return Response.json({data:[{id:'ext-public',name:'Extension '+tenant.suffix,author_name:'Public',version:'1.2.3',state:'Released',summary:'Public summary',description:'Public <img src=x>',bits_enabled:false,can_install:true,configuration_location:'hosted',has_chat_support:true,request_identity_link:false,subscriptions_support_level:'optional',viewer_url:'https://evil.test/executable',private:'PRIVATE_EXTENSION'}]});
   }
   assert.equal(u.pathname,'/helix/extensions/live');assert.deepEqual(Object.fromEntries(u.searchParams),{extension_id:'ext-public',first:'20',...(u.searchParams.has('after')?{after:'opaque/'+tenant.suffix+'=='}:{})});
   return Response.json({data:[{broadcaster_id:'9001',broadcaster_name:'Channel '+tenant.suffix,game_id:'',game_name:'',title:'Current',private:'PRIVATE_EXTENSION'}],pagination:u.searchParams.has('after')?'':'opaque/'+tenant.suffix+'=='});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;\nCREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,kind,suffix='',token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/catalog-read?kind='+kind+'&query=ext-public'+suffix,{method:'GET',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin'},redirect:'manual'});
 for(const tenant of scoped){
  const metadata=(await responseJson(await request(tenant,'released-extension'),200)).data;assert.equal(metadata.items[0].name,'Extension '+tenant.suffix);assert.doesNotMatch(JSON.stringify(metadata),/PRIVATE_|evil\.test|viewer_url/);
  const page=(await responseJson(await request(tenant,'extension-live-channels'),200)).data;assert.equal(page.items[0].name,'Channel '+tenant.suffix);assert.equal(page.nextCursor,'opaque/'+tenant.suffix+'==');
  assert.equal((await responseJson(await request(tenant,'extension-live-channels','&after='+encodeURIComponent(page.nextCursor)),200)).data.nextCursor,null);
 }
 assert.equal(reads.length,6);
 assert.equal((await request(b,'released-extension','',a.token)).status,401);
 for(const suffix of ['&after=cursor','&query=other','&broadcaster_id=100'])assert.equal((await request(b,'released-extension',suffix)).status,403);
 assert.equal(reads.length,6);revoke=true;assert.equal((await request(b,'extension-live-channels')).status,403);assert.equal(reads.length,7);
 assert.deepEqual(unexpected,[]);assert.equal(await db.prepare("SELECT count(*) n FROM audit_log").first('n'),0);
});

test('INT-011 actual bundled Worker manual own whisper: two exact recipients, no private audit or delivery claim',{skip:!bundle,timeout:60000},async t=>{
 const scoped=tenants.map(x=>({...x,scopes:['channel:bot','user:manage:whispers']})),[a,b]=scoped;
 const effects=[],unexpected=[];let db,mode='ok';
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization'),tenant=scoped.find(t=>'Bearer tenant_access_'+t.suffix===auth||'OAuth tenant_access_'+t.suffix===auth);
  if(tenant&&u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET')return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:tenant.scopes,expires_in:7200});
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/users'&&request.method==='GET'){
   assert.deepEqual(Object.fromEntries(u.searchParams),{login:'friend'});
   if(mode==='revoke'){mode='ok';await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?").bind(tenant.site,'admin-'+tenant.suffix).run();}
   return Response.json({data:[{id:mode==='changed'?'9002':'9001',login:'friend',display_name:'Friend '+tenant.suffix,broadcaster_type:'',created_at:'2025-01-01T00:00:00Z',profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/test.png',email:'PRIVATE_EMAIL'}]});
  }
  if(tenant&&u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/whispers'&&request.method==='POST'){
   assert.deepEqual(Object.fromEntries(u.searchParams),{from_user_id:tenant.channel,to_user_id:'9001'});
   assert.deepEqual(await request.json(),{message:'Private '+tenant.suffix});assert.equal(await db.prepare("SELECT count(*) n FROM audit_log WHERE entity_id=? AND action='integration.twitch.user.whisper_requested'").bind(tenant.site+':'+tenant.channel).first('n'),1);
   effects.push(tenant.channel);return new Response(null,{status:204});
  }
  unexpected.push([request.method,u.origin+u.pathname]);return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'enabled',TWITCH_TENANT_MANAGEMENT_WRITE_READY:'enabled',TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,scoped);
 await execute(db,"ALTER TABLE site_twitch_connections ADD COLUMN connected_by_user_id TEXT;\nALTER TABLE site_twitch_connections ADD COLUMN refresh_lock_until TEXT;\nCREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);");
 for(const tenant of scoped)await db.prepare("UPDATE site_twitch_connections SET connected_by_user_id=? WHERE site_id=?").bind('admin-'+tenant.suffix,tenant.site).run();
 const request=(tenant,body,token=tenant.token)=>mf.dispatchFetch(tenant.origin+'/api/integrations/twitch/whisper-send'+(body?'':'?kind=target&query=friend'),{method:body?'POST':'GET',headers:{Cookie:'sanci9517_session='+token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
 const change=tenant=>({action:'whisper',confirmed:true,targetLogin:'friend',targetUserId:'9001',message:'Private '+tenant.suffix,expectedBroadcasterId:tenant.channel,expectedConnectionId:'connection-'+tenant.suffix});
 for(const tenant of scoped){const read=(await responseJson(await request(tenant),200)).data;assert.equal(read.target.name,'Friend '+tenant.suffix);assert.doesNotMatch(JSON.stringify(read),/PRIVATE_EMAIL|profile_image/);}
 assert.equal((await request(b,change(b),a.token)).status,401);assert.equal((await request(b,{...change(b),expectedConnectionId:'connection-a'})).status,409);
 mode='changed';assert.equal((await request(b,change(b))).status,409);mode='ok';assert.equal(effects.length,0);
 for(const tenant of scoped){assert.deepEqual((await responseJson(await request(tenant,change(tenant)),200)).data,{accepted:true,deliveryConfirmed:false});}
 mode='revoke';assert.equal((await request(b,change(b))).status,403);assert.deepEqual(effects,[a.channel,b.channel]);assert.deepEqual(unexpected,[]);
 const audit=await rows(db,'SELECT entity_id,metadata_json FROM audit_log ORDER BY entity_id');assert.equal(audit.length,2);assert.doesNotMatch(JSON.stringify(audit),/Private|friend|9001/);
});

test('BR-02/03 actual signed Worker fixed reply pool uses immutable tenant-local values, not draft or viewer input',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants;const calls=[],sends=[];
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const pool=tenant=>['Quote '+tenant.suffix+' first','Quote '+tenant.suffix+' second'];
 const draftFor=(tenant,values)=>({...emptyDraft,commands:[{id:'quote',trigger:'quote',template:'{{random.choice}}',replyPool:values??pool(tenant),enabled:true,globalCooldownSeconds:0,userCooldownSeconds:0}]});
 for(const tenant of tenants){
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:draftFor(tenant)}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 assert.equal((await responseJson(await admin(mf,a,'save',{revision:2,draft:draftFor(a,['Draft secret one','Draft secret two'])}))).data.revision,3);
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!quote',id:'same-quote'})).status,204);await terminal(db,tenant.site,'same-quote','sent');}
 assert.equal(sends.length,2);for(const [channel,text] of sends){const tenant=tenants.find(t=>t.channel===channel);assert.ok(tenant&&pool(tenant).includes(text));}
 assert.equal((await signed(mf,a,{text:'!quote viewer | injection',id:'injection'})).status,204);assert.equal((await signed(mf,b,{text:'!quote',id:'same-quote'})).status,204);
 assert.equal(sends.length,2);assert.equal((await holdRows(db)).length,0);
 assert.ok(calls.every(path=>['GET /oauth2/validate','POST /oauth2/token','GET /helix/eventsub/subscriptions','POST /helix/chat/messages'].includes(path)),calls.join(','));
});

test('BR-02 actual bundled Worker portable V4 fixed pool save remains disabled and isolated, no provider actions',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants;const outboundCalls=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings,outboundService:r=>{outboundCalls.push(r.method+' '+new URL(r.url).pathname);return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const {createChatbotPortableBundle,chatbotPortableExportVersion,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const readDraft=async tenant=>JSON.parse(await db.prepare("SELECT draft_json FROM chatbot_configs WHERE site_id=?").bind(tenant.site).first('draft_json'));
 const originalA=await readDraft(a),originalB=await readDraft(b),source={...emptyDraft,commands:[{id:'quote',trigger:'quote',template:'{{random.choice}}',replyPool:['Quote alpha','Quote beta'],enabled:true}]};
 const exported=createChatbotPortableBundle(source,{version:chatbotPortableExportVersion(source)});assert.ok(exported.ok);assert.equal(exported.version,4);
 const preview=previewChatbotPortableImport(exported.text,originalB);assert.ok(preview.ok);const merged=appendChatbotPortableDraft(originalB,preview.additions);assert.ok(merged);
 assert.equal((await responseJson(await admin(mf,b,'save',{revision:1,draft:merged}))).data.revision,2);
 const saved=await readDraft(b);assert.deepEqual(saved.commands.at(-1).replyPool,['Quote alpha','Quote beta']);assert.equal(saved.commands.at(-1).enabled,false);
 assert.deepEqual(await readDraft(a),originalA);assert.deepEqual(saved.commands.slice(0,-1),originalB.commands);
 assert.equal(await db.prepare("SELECT active_revision FROM chatbot_configs WHERE site_id=?").bind(b.site).first('active_revision'),null);
 assert.deepEqual(outboundCalls,[]);
});

test('community quote library actual Worker: exact two-tenant CAS, no provider effects, erase and revoke',{skip:!bundle,timeout:60000},async t=>{
 const calls=[];const [a,b]=tenants;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE,COMMUNITY_PARTICIPATION_ENABLED:'enabled'},outboundService:request=>{calls.push(request.url);return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-quote-(?:library|sample)\.(?:js|css)|assets\/admin-chatbot-quote-command\.js)$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});}}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const send=(tenant,action,options={})=>mf.dispatchFetch(tenant.origin+'/api/admin/community/quotes'+(options.query??''),{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),Origin:options.origin??tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:typeof action==='string'?action:JSON.stringify(action)}),redirect:'manual'});
 assert.equal((await send(a)).status,503);await execute(db,migration('0088_community_quote_library'));
 for(const tenant of [a,b]){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403);continue;}assert.equal(shell.status,200,endpoint+" "+tenant.suffix);const text=await shell.text();assert.match(text,/admin-community-quote-library\.js\?v=3-shared-sample/);assert.match(text,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-quote-library.js?v=3-shared-sample',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/validSample/);const shared=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-quote-sample.js?v=1',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(shared.status,200);assert.match(await shared.text(),/runtimeReadiness/);const binding=await mf.dispatchFetch(tenant.origin+'/assets/admin-chatbot-quote-command.js?v=2-review',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(binding.status,200);assert.match(await binding.text(),/renderBound/);}
 const originalConfig=await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id');
 const views=await Promise.all([a,b].map(async tenant=>(await responseJson(await send(tenant))).context));assert.match(views[0],/^[a-f0-9]{64}$/u);assert.notEqual(views[0],views[1]);
 const id=randomUUID(),act=(operation,expectedRevision,text,context=views[0])=>({confirm:true,context,operation,quoteId:id,expectedRevision,requestId:randomUUID(),...(text===undefined?{}:{text})});
 assert.equal((await send(a,undefined,{query:'?site=other'})).status,400);
 assert.equal((await send(a,act('create',0,'Alpha'),{origin:b.origin})).status,403);
 assert.equal((await send(a,'{"confirm":true,"confirm":true,"operation":"create","quoteId":"'+id+'","expectedRevision":0,"requestId":"'+randomUUID()+'","text":"Alpha"}')).status,400);
 assert.equal((await send(a,act('create',0,'{{secret}}'))).status,400);
 assert.equal((await responseJson(await send(a,act('create',0,'Árvíztűrő tükörfúrógép')))).quote.revision,1);
 assert.equal((await send(b,act('create',0,'Beta'))).status,403);
 assert.equal((await responseJson(await send(b,act('create',0,'Beta',views[1])))).quote.text,'Beta');
 const beforeGet=await rows(db,'SELECT * FROM community_quote_library ORDER BY site_id,quote_id'),sample=await responseJson(await send(a));assert.deepEqual(Object.keys(sample).sort(),['code','context','quotes','runtimeReadiness','sampledAt']);assert.deepEqual(sample.runtimeReadiness,{managed:false,private:false});assert.equal(sample.quotes[0].text,'Árvíztűrő tükörfúrógép');assert.equal(sample.quotes[0].createdAtMs,sample.quotes[0].updatedAtMs);assert.ok(sample.sampledAt>=sample.quotes[0].updatedAtMs&&sample.sampledAt<=Date.now());assert.deepEqual(await rows(db,'SELECT * FROM community_quote_library ORDER BY site_id,quote_id'),beforeGet);
 const futureId=randomUUID(),future=Date.now()+120000;await db.prepare("INSERT INTO community_quote_library(site_id,quote_id,revision,quote_text,state,last_request_id,actor_id,operation,created_at_ms,updated_at_ms) VALUES(?,?,1,'Future fixture','active',?,'admin-a','create',?,?)").bind(a.site,futureId,randomUUID(),future,future).run();assert.equal((await send(a)).status,503);assert.equal((await responseJson(await send(b))).quotes[0].text,'Beta');await db.prepare('DELETE FROM community_quote_library WHERE site_id=? AND quote_id=?').bind(a.site,futureId).run();assert.equal((await send(a)).status,200);
 assert.equal((await responseJson(await send(b))).quotes[0].text,'Beta');
 assert.ok([401,403].includes((await send(a,undefined,{token:b.token})).status));
 const competing=await Promise.all([send(a,act('update',1,'one')),send(a,act('update',1,'two'))]);
 assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);
 assert.equal((await responseJson(await send(a,act('archive',2)))).quote.state,'archived');
 assert.equal((await send(a,act('update',3,'blocked'))).status,409);
 assert.equal((await responseJson(await send(a,act('restore',3)))).quote.state,'active');
 assert.equal((await responseJson(await send(a,act('delete',4)))).quote.text,null);
 assert.equal((await responseJson(await send(a))).quotes.length,0);
 assert.equal((await send(a,act('create',0,'Resurrect'))).status,409);
 assert.deepEqual(await rows(db,'SELECT quote_text,state FROM community_quote_library WHERE site_id=?',a.site),[{quote_text:null,state:'deleted'}]);
 assert.equal((await responseJson(await send(b))).quotes[0].text,'Beta');
 await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 assert.ok([401,403].includes((await send(b)).status));assert.ok([401,403].includes((await send(b,act('delete',1,undefined,views[1]))).status));
 assert.equal((await rows(db,'SELECT quote_text FROM community_quote_library WHERE site_id=?',b.site))[0].quote_text,'Beta');
 const minute=Math.floor(Date.now()/60000);
 for(const m of [minute,minute+1])await db.prepare("INSERT INTO community_quote_quota VALUES(?,'minute',?,20) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=20").bind('site:'+a.site,m).run();
 const bounded={...act('create',0,'Quota denied'),quoteId:randomUUID()};
 assert.equal((await send(a,bounded)).status,429);
 assert.equal((await rows(db,'SELECT count(*) AS n FROM community_quote_library WHERE site_id=?',a.site))[0].n,1);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id'),originalConfig);assert.deepEqual(calls,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('P2.1 actual signed managed quote command: selected revisions, isolation, revocation during grant read, no stale send',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants,sends=[],calls=[];let db,change=false;const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(change&&tenant.site===a.site){change=false;await db.prepare("UPDATE community_quote_library SET revision=2,quote_text='Edited privately',last_request_id=?,operation='update',updated_at_ms=? WHERE site_id=? AND quote_id=?").bind(randomUUID(),Date.now(),a.site,id).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_QUOTE_LIBRARY_READY:'enabled',TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0088_community_quote_library'));
 const makeDraft=()=>({...emptyDraft,commands:[{id:'quote',trigger:'quote',template:'{{random.choice}}',enabled:true,globalCooldownSeconds:5,userCooldownSeconds:15,quoteBinding:{quotes:[{quoteId:id,revision:1}],discloseToChat:true}}]});
 for(const tenant of tenants){
  const created=Date.now()-4000;await db.prepare("INSERT INTO community_quote_library VALUES(?,?,1,?,'active',?,?,'create',?,?)").bind(tenant.site,id,tenant===a?'Alpha':'Beta',randomUUID(),'admin-'+tenant.suffix,created,created).run();
  const noProviderReads=calls.length,view=await responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/community/quotes',{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'}));assert.deepEqual(view.runtimeReadiness,{managed:true,private:false});assert.equal(view.quotes[0].revision,1);assert.equal(calls.length,noProviderReads);
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:makeDraft()}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
 }
 for(const tenant of tenants){assert.equal((await signed(mf,tenant,{text:'!quote',id:'quote-collision'})).status,204);await terminal(db,tenant.site,'quote-collision','sent');}
 assert.deepEqual(sends,[['100','Alpha'],['101','Beta']]);
 // Wait for the real five-second global cooldown; use a different viewer.
 await new Promise(resolve=>setTimeout(resolve,5100));
 change=true;assert.equal((await signed(mf,a,{text:'!quote',id:'quote-race',user:'301'})).status,204);await terminal(db,a.site,'quote-race','cancelled');assert.equal(change,false);assert.equal(sends.length,2);
 assert.equal((await signed(mf,b,{text:'!quote Alpha | Beta',id:'quote-invalid-args',user:'302'})).status,204);assert.equal(sends.length,2);
 assert.equal((await rows(db,"SELECT quote_text FROM community_quote_library WHERE site_id=?",b.site))[0].quote_text,'Beta');
 assert.equal(calls.some(c=>/helix\/channels\/followers|helix\/streams/u.test(c)),false);
});

test('BR08 point-drop draft actual Worker: two creators, original connection, exact CAS and no grant or points',{skip:!bundle,timeout:60000},async t=>{
 const calls=[];const [a,b]=tenants;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_PRIVATE_ADMIN_READY_PACK:PRIVATE_ADMIN_READY_PACK_V5_VALUE,COMMUNITY_PARTICIPATION_ENABLED:'enabled'},outboundService:request=>{calls.push(request.url);return new Response('Unexpected provider request',{status:500});},serviceBindings:{ASSETS:req=>{const p=new URL(req.url).pathname;if(!/^\/(?:admin-(?:tenant-)?chatbot\.html|admin-community\.html|assets\/admin-community-(?:point-drop-drafts\.js|quote-library\.css))$/u.test(p))return new Response('Not found',{status:404});return new Response(readFileSync(new URL('../public'+p,import.meta.url),'utf8'),{headers:{'Content-Type':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript'}});}}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 const send=(tenant,action,options={})=>mf.dispatchFetch(tenant.origin+'/api/admin/community/point-drop-drafts'+(options.query??''),{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+(options.token??tenant.token),Origin:options.origin??tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:typeof action==='string'?action:JSON.stringify(action)}),redirect:'manual'});
 assert.equal((await send(a)).status,503);await execute(db,migration('0089_community_point_drop_drafts'));
 for(const tenant of [a,b]){for(const endpoint of ['/admin/chatbot','/admin/community']){const shell=await mf.dispatchFetch(tenant.origin+endpoint,{headers:{Cookie:'sanci9517_session='+tenant.token},redirect:'manual'});if(endpoint==='/admin/community'&&tenant===b){assert.equal(shell.status,403);continue;}assert.equal(shell.status,200);const text=await shell.text();assert.match(text,/admin-community-point-drop-drafts\.js\?v=2-review/);assert.match(text,/admin-community-quote-library\.css\?v=7-point-drop-review/);}const js=await mf.dispatchFetch(tenant.origin+'/assets/admin-community-point-drop-drafts.js?v=2-review',{headers:{Cookie:'sanci9517_session='+tenant.token}});assert.equal(js.status,200);assert.match(await js.text(),/validSample/);}

 const ledger=await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key'),config=await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id');
 const contexts=await Promise.all([a,b].map(async tenant=>(await responseJson(await send(tenant))).context));assert.match(contexts[0],/^[a-f0-9]{64}$/u);assert.notEqual(contexts[0],contexts[1]);
 const id=randomUUID(),plan={title:'Creator ponteső',claimTrigger:'ponteso',amount:10,durationSeconds:120,maxClaims:20,audience:'viewer',scheduledAtMs:null};
 const act=(operation,expectedRevision,p,context=contexts[0])=>({confirm:true,context,operation,dropId:id,expectedRevision,requestId:randomUUID(),...(p===undefined?{}:{plan:p})});
 assert.equal((await send(a,undefined,{query:'?site=other'})).status,400);
 assert.equal((await send(a,act('create',0,plan),{origin:b.origin})).status,403);
 assert.equal((await send(a,act('create',0,{...plan,amount:101}))).status,400);
 assert.equal((await send(a,act('open',0,plan))).status,400);
 assert.equal((await send(b,act('create',0,plan))).status,403);
 const ar=(await responseJson(await send(a,act('create',0,plan)))).draft;assert.equal(ar.amount,10);assert.equal(ar.state,'draft');assert.equal(ar.bindingCurrent,true);
 const br=(await responseJson(await send(b,act('create',0,{...plan,title:'Beta pontos',amount:20},contexts[1])))).draft;assert.equal(br.amount,20);
 const racing=await Promise.all([send(a,act('update',1,{...plan,amount:30})),send(a,act('update',1,{...plan,amount:40}))]);assert.deepEqual(racing.map(r=>r.status).sort(),[200,409]);
 const beforeGet=await rows(db,'SELECT * FROM community_point_drop_drafts ORDER BY site_id,drop_id'),sample=await responseJson(await send(b));assert.deepEqual(Object.keys(sample).sort(),['code','context','drafts','sampledAt']);assert.equal(sample.drafts[0].amount,20);assert.ok(sample.sampledAt>=sample.drafts[0].updatedAtMs&&sample.sampledAt<=Date.now());assert.deepEqual(await rows(db,'SELECT * FROM community_point_drop_drafts ORDER BY site_id,drop_id'),beforeGet);
 const futureId=randomUUID(),future=Date.now()+180000;await db.prepare("INSERT INTO community_point_drop_drafts(site_id,drop_id,revision,channel_connection_id,broadcaster_id,title,claim_trigger,amount,duration_seconds,max_claims,audience,scheduled_at_ms,state,last_request_id,actor_id,operation,created_at_ms,updated_at_ms) SELECT site_id,?,1,channel_connection_id,broadcaster_id,title,claim_trigger,amount,duration_seconds,max_claims,audience,NULL,'draft',?,'admin-a','create',?,? FROM community_point_drop_drafts WHERE site_id=? AND drop_id=?").bind(futureId,randomUUID(),future,future,a.site,id).run();assert.equal((await send(a)).status,503);assert.equal((await responseJson(await send(b))).drafts[0].amount,20);await db.prepare('DELETE FROM community_point_drop_drafts WHERE site_id=? AND drop_id=?').bind(a.site,futureId).run();assert.equal((await send(a)).status,200);
 await db.prepare("UPDATE site_twitch_connections SET status='disconnected' WHERE site_id=?").bind(a.site).run();
 assert.equal((await responseJson(await send(a))).drafts[0].bindingCurrent,false);
 assert.equal((await send(a,act('update',2,{...plan,amount:10}))).status,409);
 const cancelled=(await responseJson(await send(a,act('cancel',2)))).draft;assert.equal(cancelled.state,'cancelled');assert.equal(cancelled.bindingCurrent,false);
 const minute=Math.floor(Date.now()/60000);for(const m of [minute,minute+1])await db.prepare("INSERT INTO community_point_drop_draft_quota VALUES(?,'minute',?,10) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=10").bind('site:'+b.site,m).run();
 assert.equal((await send(b,act('update',1,{...plan,amount:35},contexts[1]))).status,429);
 await db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id='admin-b'").bind(b.site).run();
 assert.ok([401,403].includes((await send(b)).status));assert.ok([401,403].includes((await send(b,act('cancel',1,undefined,contexts[1]))).status));
 await db.exec("DROP TRIGGER community_point_drop_draft_update_guard; CREATE TRIGGER community_point_drop_draft_update_guard BEFORE UPDATE ON community_point_drop_drafts BEGIN SELECT 1; END");assert.equal((await send(a)).status,503);assert.equal((await send(a,act('cancel',3))).status,503);
 assert.deepEqual(await rows(db,'SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key'),ledger);assert.deepEqual(await rows(db,'SELECT * FROM chatbot_configs ORDER BY site_id'),config);assert.deepEqual(calls,[]);assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR08 actual signed managed point drop: two Creator sessions, one eligible account once, quota and expiry, explicit stop, no chat send',{skip:!bundle,timeout:60000},async t=>{
 const dropTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],[a,b]=dropTenants,calls=[],sends=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_POINT_DROP_DRAFT_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_PUBLIC_READY:'enabled',CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'creator_public_b'})},outboundService:async request=>{const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=dropTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=dropTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'unexpected',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidates,dropTenants);await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");await execute(db,migration('0089_community_point_drop_drafts'));await execute(db,migration('0090_community_point_drop_sessions'));await execute(db,migration('0091_community_point_drop_overlay_grants'));await execute(db,migration('0092_community_point_drop_public_grants'));await execute(db,migration('0049_chatbot_overlay_alerts'));await execute(db,"CREATE TABLE IF NOT EXISTS site_scoped_settings(site_id TEXT,key TEXT,value_json TEXT,PRIMARY KEY(site_id,key));");
 const tokens=new Map();for(const tenant of dropTenants){const token=await createChatbotOverlayToken();tokens.set(tenant.site,token.token);await db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(tenant.site,token.tokenHash,token.expiresAtMs).run();}
 const obs=async(tenant,token=tokens.get(tenant.site),status=200)=>{await db.prepare("UPDATE chatbot_overlay_tokens SET rate_window_start_ms=0,rate_count=0 WHERE site_id=?").bind(tenant.site).run();return responseJson(await mf.dispatchFetch(tenant.origin+"/api/public/chatbot-overlay",{headers:{Authorization:"Bearer "+token}}),status);};
 const route=(tenant,kind,action)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/point-drop-'+kind,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const draftId=randomUUID(),sessionId=randomUUID();
 const plan={title:'Virtual drop',claimTrigger:'ponteso',amount:3,durationSeconds:120,maxClaims:2,audience:'subscriber',scheduledAtMs:null};
 const views=new Map();
 for(const tenant of dropTenants){
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}))).active,true);
  const d=await responseJson(await route(tenant,'drafts'));assert.match(d.context,/^[a-f0-9]{64}$/u);
  const created=(await responseJson(await route(tenant,'drafts',{confirm:true,context:d.context,operation:'create',dropId:draftId,expectedRevision:0,requestId:randomUUID(),plan:{...plan,maxClaims:tenant===a?2:3}}))).draft;assert.equal(created.revision,1);
  const s=await responseJson(await route(tenant,'sessions'));assert.ok(s.launch);views.set(tenant.site,{d,s});
  const result=await responseJson(await route(tenant,'sessions',{confirm:true,context:s.context,operation:'launch',sessionId,requestId:randomUUID(),draftId,expectedDraftRevision:1,expectedActivationVersion:s.launch.activationVersion,expectedActivationDraftRevision:s.launch.activationDraftRevision,expectedPrefix:s.launch.prefix}));
  assert.equal(result.session.state,'open');assert.equal(result.session.amount,3);assert.equal(result.session.command,'!ponteso');
 }
 // No OBS projection before separate consent; both tokens are site-bound.
 assert.equal((await obs(a)).pointDrop,null);assert.equal((await obs(b)).pointDrop,null);
 assert.equal((await obs(b,tokens.get(a.site),404)).code,"OVERLAY_NOT_AVAILABLE");
 const api='/api/public/point-drop/v1',pub=(tenant,options={})=>mf.dispatchFetch(tenant.origin+api,options);
 assert.equal((await pub(a)).status,404);assert.equal((await pub(b)).status,404);
 const overlayAction=(tenant,operation,revision=1)=>({confirm:true,context:views.get(tenant.site).s.context,operation,sessionId,requestId:randomUUID(),expectedSessionRevision:revision});
 assert.equal((await route(a,'sessions',overlayAction(b,'showOverlay'))).status,403);
 assert.equal((await responseJson(await route(a,'sessions',overlayAction(a,'showOverlay')))).session.overlayState,'visible');
 assert.equal((await route(a,'sessions',overlayAction(a,'showOverlay'))).status,409);
 const first=(await obs(a)).pointDrop;assert.deepEqual(Object.keys(first).sort(),['amount','audience','claimed','command','maxClaims','remainingMs']);assert.equal(first.command,'!ponteso');assert.equal(first.claimed,0);assert.equal(first.amount,3);assert.ok(first.remainingMs>0&&first.remainingMs<=120000);
 assert.equal((await obs(b)).pointDrop,null);assert.equal((await pub(a)).status,404);
 // OBS consent alone is not public publication. Separate explicit action,
 // same tenant scope; neither title nor identifiers nor private data escape.
 assert.equal((await route(a,'sessions',overlayAction(b,'showPublic'))).status,403);
 assert.equal((await responseJson(await route(a,'sessions',overlayAction(a,'showPublic')))).session.publicState,'visible');assert.equal((await route(a,'sessions',overlayAction(a,'showPublic'))).status,409);
 const beforePublicCalls=calls.length,pa=await responseJson(await pub(a));assert.deepEqual(Object.keys(pa.data).sort(),['amount','audience','claimed','command','maxClaims','remainingMs']);assert.equal(pa.data.maxClaims,2);assert.equal(pa.data.command,'!ponteso');assert.equal((await pub(b)).status,404);
 const publicHtml=await mf.dispatchFetch(a.origin+'/community/point-drop');assert.equal(publicHtml.status,200);assert.match(publicHtml.headers.get('Content-Security-Policy'),/default-src 'none'/);assert.match(publicHtml.headers.get('Cache-Control'),/no-store/);const body=await publicHtml.text();assert.match(body,/!ponteso/);assert.doesNotMatch(body,/Virtual drop|admin-a|site-default/);assert.equal(calls.length,beforePublicCalls);
 assert.equal((await mf.dispatchFetch(a.origin+api+'?siteId='+b.site)).status,404);assert.equal((await pub(a,{method:'POST'})).status,405);assert.equal((await mf.dispatchFetch('https://forged.test'+api)).status,421);
 assert.equal((await responseJson(await route(b,'sessions',overlayAction(b,'showPublic')))).session.publicState,'visible');assert.equal((await responseJson(await pub(b))).data.maxClaims,3);
 assert.equal((await responseJson(await mf.dispatchFetch(a.origin+'/creator/public-b/published-point-drop'))).data.maxClaims,3);
 assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/point-drop')).status,200);assert.equal((await mf.dispatchFetch(b.origin+'/creator/public-b/published-point-drop')).status,404);
 await db.prepare("UPDATE site_domains SET status='pending' WHERE hostname=?").bind(new URL(b.origin).hostname).run();assert.equal((await pub(b)).status,421);assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/published-point-drop')).status,200);
 await db.prepare("UPDATE site_domains SET status='verified' WHERE hostname=?").bind(new URL(b.origin).hostname).run();await db.prepare("UPDATE audit_log SET action='creator.disabled' WHERE entity_id=?").bind(b.site).run();assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/published-point-drop')).status,404);await db.prepare("UPDATE audit_log SET action='creator.register' WHERE entity_id=?").bind(b.site).run();
 assert.equal((await responseJson(await route(b,'sessions',overlayAction(b,'showOverlay')))).session.overlayState,'visible');assert.equal((await obs(b)).pointDrop.maxClaims,3);
 assert.equal((await responseJson(await route(b,'sessions',overlayAction(b,'hideOverlay')))).session.overlayState,'revoked');assert.equal((await obs(b)).pointDrop,null);assert.equal((await route(b,'sessions',overlayAction(b,'showOverlay'))).status,409);assert.equal((await pub(b)).status,200);assert.equal((await responseJson(await route(b,'sessions',overlayAction(b,'hidePublic')))).session.publicState,'revoked');assert.equal((await pub(b)).status,404);assert.equal((await route(b,'sessions',overlayAction(b,'showPublic'))).status,409);
 // Independent draft edits never rewrite the launched immutable session.
 const av1=views.get(a.site);const revised=(await responseJson(await route(a,'drafts',{confirm:true,context:av1.d.context,operation:'update',dropId:draftId,expectedRevision:1,requestId:randomUUID(),plan:{...plan,amount:1}}))).draft;assert.equal(revised.revision,2);
 assert.equal((await responseJson(await route(a,'sessions'))).sessions[0].amount,3);
 // Shared-chat source and a viewer already near the canonical daily cap cannot claim.
 assert.equal((await signed(mf,a,{id:'shared-drop',user:'304',text:'!ponteso',source:'101',badges:['subscriber']})).status,204);
 const at=Date.now();await db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day) VALUES(?,'twitch','305','activity:cap-fixture','earn',4,4,?,?)").bind(a.site,at,Math.floor(at/86400000)).run();
 assert.equal((await signed(mf,a,{id:'daily-cap',user:'305',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=?",a.site))[0].n,0);
 // Non-subscriber and injected viewer argument do not earn (including no passive earn fallback).
 assert.equal((await signed(mf,a,{id:'not-subscriber',user:'301',text:'!ponteso'})).status,204);
 assert.equal((await signed(mf,a,{id:'injected',user:'301',text:'!ponteso 999',badges:['subscriber']})).status,204);
 assert.equal((await rows(db,"SELECT * FROM chatbot_loyalty_ledger WHERE site_id=? AND user_id='301'",a.site)).length,0);
 for(const tenant of dropTenants){assert.equal((await signed(mf,tenant,{id:'claim-same',user:'300',text:'!ponteso',badges:['subscriber']})).status,204);}
 assert.equal(await balance(db,a.site),103);assert.equal(await balance(db,b.site),53);
 assert.equal((await signed(mf,a,{id:'claim-same',user:'300',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal((await signed(mf,a,{id:'retry-different-id',user:'300',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal(await balance(db,a.site),103);
 const concurrent=await Promise.all([signed(mf,a,{id:'race1',user:'301',text:'!ponteso',badges:['subscriber']}),signed(mf,a,{id:'race2',user:'301',text:'!ponteso',badges:['subscriber']})]);assert.ok(concurrent.every(x=>x.status===204));
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=?",a.site))[0].n,2);
 assert.equal((await signed(mf,a,{id:'cap',user:'302',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=?",a.site))[0].n,2);
 const current=(await responseJson(await route(a,'sessions'))).sessions[0];assert.equal(current.claimed,2);assert.equal((await obs(a)).pointDrop.claimed,2);assert.equal((await responseJson(await pub(a))).data.claimed,2);
 const stopped=(await responseJson(await route(a,'sessions',{confirm:true,context:views.get(a.site).s.context,operation:'stop',sessionId,requestId:randomUUID(),expectedSessionRevision:1}))).session;assert.equal(stopped.state,'stopped');assert.equal((await obs(a)).pointDrop,null);assert.equal((await pub(a)).status,404);
 assert.equal((await responseJson(await route(b,'sessions'))).sessions[0].state,'open');
 assert.equal((await signed(mf,b,{id:'b-after-stop',user:'301',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=?",b.site))[0].n,2);
 // Existing command name cannot be commandeered by a point drop.
 const collisionId=randomUUID(),av=views.get(a.site);await responseJson(await route(a,'drafts',{confirm:true,context:av.d.context,operation:'create',dropId:collisionId,expectedRevision:0,requestId:randomUUID(),plan:{...plan,claimTrigger:'balance'}}));
 assert.equal((await route(a,'sessions',{confirm:true,context:av.s.context,operation:'launch',sessionId:randomUUID(),requestId:randomUUID(),draftId:collisionId,expectedDraftRevision:1,expectedActivationVersion:av.s.launch.activationVersion,expectedActivationDraftRevision:av.s.launch.activationDraftRevision,expectedPrefix:av.s.launch.prefix})).status,409);
 const futureId=randomUUID(),futureSession=randomUUID(),scheduledAtMs=(Math.floor(Date.now()/60000)+3)*60000;
 await responseJson(await route(a,'drafts',{confirm:true,context:av.d.context,operation:'create',dropId:futureId,expectedRevision:0,requestId:randomUUID(),plan:{...plan,scheduledAtMs}}));
 const future=(await responseJson(await route(a,'sessions',{confirm:true,context:av.s.context,operation:'launch',sessionId:futureSession,requestId:randomUUID(),draftId:futureId,expectedDraftRevision:1,expectedActivationVersion:av.s.launch.activationVersion,expectedActivationDraftRevision:av.s.launch.activationDraftRevision,expectedPrefix:av.s.launch.prefix}))).session;assert.equal(future.state,'scheduled');assert.equal((await responseJson(await route(a,'sessions',{...overlayAction(a,'showPublic'),sessionId:futureSession}))).session.publicState,'visible');assert.equal((await pub(a)).status,404);assert.equal((await responseJson(await route(a,'sessions',{...overlayAction(a,'showOverlay'),sessionId:futureSession}))).session.overlayState,'visible');assert.equal((await obs(a)).pointDrop,null);
 assert.equal((await signed(mf,a,{id:'before-window',user:'303',text:'!ponteso',badges:['subscriber']})).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=? AND session_id=?",a.site,futureSession))[0].n,0);
 assert.equal((await rows(db,"SELECT count(*) n FROM chatbot_loyalty_ledger WHERE source_key LIKE 'point-drop:%'"))[0].n,4);
 // The stored B session is blocked when the exact broadcaster connection is revoked;
 // the owner can still explicitly stop without renewing provider access.
 await db.prepare("UPDATE site_twitch_connections SET status='disconnected' WHERE site_id=?").bind(b.site).run();
 assert.ok([204,503].includes((await signed(mf,b,{id:'revoked-b',user:'306',text:'!ponteso',badges:['subscriber']})).status));
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_claims WHERE site_id=?",b.site))[0].n,2);
 const bStop=(await responseJson(await route(b,'sessions',{confirm:true,context:views.get(b.site).s.context,operation:'stop',sessionId,requestId:randomUUID(),expectedSessionRevision:1}))).session;assert.equal(bStop.state,'stopped');
 assert.deepEqual(sends,[]);assert.ok(!calls.some(x=>x.includes('/helix/chat/messages')));assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR08 signed chat point drop control exact draft, owner/mod roles, atomic tenant receipts, no provider send',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants,calls=[],sends=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_POINT_DROP_DRAFT_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY:'enabled'},outboundService:async request=>{const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'unexpected',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db);
 for(const m of ['0089_community_point_drop_drafts','0090_community_point_drop_sessions','0093_community_point_drop_chat_controls'])await execute(db,migration(m));
 const route=(tenant,kind,action)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/point-drop-'+kind,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const draftId=randomUUID(),controlId=randomUUID(),views=new Map(),plan={title:'Virtual drop',claimTrigger:'ponteso',amount:3,durationSeconds:120,maxClaims:2,audience:'viewer',scheduledAtMs:null};
 for(const tenant of tenants){
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:1,expectedActivationVersion:0}))).active,true);
  const d=await responseJson(await route(tenant,'drafts'));await responseJson(await route(tenant,'drafts',{confirm:true,context:d.context,operation:'create',dropId:draftId,expectedRevision:0,requestId:randomUUID(),plan:{...plan,maxClaims:tenant===a?2:3}}));
  const c=await responseJson(await route(tenant,'chat-controls'));assert.ok(c.arm);views.set(tenant.site,c);
  const action={confirm:true,context:c.context,operation:'arm',controlId,requestId:randomUUID(),draftId,expectedDraftRevision:1,expectedActivationVersion:c.arm.activationVersion,expectedActivationDraftRevision:c.arm.activationDraftRevision,expectedPrefix:c.arm.prefix,startTrigger:'dropstart',stopTrigger:'dropstop',moderators:tenant===a};
  assert.equal((await route(tenant,'chat-controls',{...action,startTrigger:'balance'})).status,409);
  const armed=await responseJson(await route(tenant,'chat-controls',action));assert.equal(armed.controls[0].state,'armed');assert.equal(armed.controls[0].moderators,tenant===a);
 }
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_sessions"))[0].n,0,'arming never starts');
 const send=(tenant,id,user,text,badges=[],source)=>signed(mf,tenant,{id,user,text,badges,...(source?{source}:{})});
 assert.equal((await send(a,'viewer-start','310','!dropstart')).status,204);
 assert.equal((await send(a,'shared-mod','311','!dropstart',['moderator'],'101')).status,204);
 assert.equal((await send(a,'arg-mod','311','!dropstart 999',['moderator'])).status,204);
 assert.equal((await rows(db,'SELECT count(*) n FROM community_point_drop_chat_receipts'))[0].n,0);
 for(const tenant of tenants)assert.equal((await send(tenant,'start-same',tenant.channel,'!dropstart',['broadcaster'])).status,204);
 const sourceRows=await rows(db,"SELECT site_id,amount,max_claims,state FROM community_point_drop_sessions ORDER BY site_id");
 assert.deepEqual(sourceRows.map(r=>[r.site_id,r.amount,r.max_claims,r.state]),[[a.site,3,2,'open'],[b.site,3,3,'open']]);
 assert.equal((await send(a,'start-same',a.channel,'!dropstart',['broadcaster'])).status,204);
 assert.equal((await rows(db,'SELECT count(*) n FROM community_point_drop_sessions'))[0].n,2);
 assert.equal((await send(a,'repeat-fresh',a.channel,'!dropstart',['broadcaster'])).status,204);assert.equal((await rows(db,"SELECT outcome FROM community_point_drop_chat_receipts WHERE site_id=? AND message_id='repeat-fresh'",a.site))[0].outcome,'ignored');
 assert.equal((await send(b,'mod-denied','311','!dropstop',['moderator'])).status,204);
 assert.equal((await rows(db,"SELECT state FROM community_point_drop_sessions WHERE site_id=?",b.site))[0].state,'open');
 assert.equal((await send(a,'mod-stop','311','!dropstop',['moderator'])).status,204);
 assert.equal((await send(b,'owner-stop',b.channel,'!dropstop',['broadcaster'])).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_sessions WHERE state='stopped'"))[0].n,2);
 assert.equal((await send(a,'start-same',a.channel,'!dropstart',['broadcaster'])).status,204);
 assert.equal((await rows(db,'SELECT count(*) n FROM community_point_drop_sessions'))[0].n,2,'replay after stop cannot relaunch');assert.equal((await send(a,'repeat-fresh',a.channel,'!dropstart',['broadcaster'])).status,204);assert.equal((await rows(db,'SELECT count(*) n FROM community_point_drop_sessions'))[0].n,2,'ignored receipt cannot relaunch');
 const av=await responseJson(await route(a,'sessions')),ad=await responseJson(await route(a,'drafts')),collisionDraft=randomUUID();await responseJson(await route(a,'drafts',{confirm:true,context:ad.context,operation:'create',dropId:collisionDraft,expectedRevision:0,requestId:randomUUID(),plan:{...plan,claimTrigger:'dropstart'}}));
 const launch={confirm:true,context:av.context,operation:'launch',sessionId:randomUUID(),requestId:randomUUID(),draftId:collisionDraft,expectedDraftRevision:1,expectedActivationVersion:av.launch.activationVersion,expectedActivationDraftRevision:av.launch.activationDraftRevision,expectedPrefix:av.launch.prefix};
 assert.equal((await route(a,'sessions',launch)).status,409);const manual=await responseJson(await route(a,'sessions',{...launch,draftId,sessionId:randomUUID(),requestId:randomUUID()}));assert.equal(manual.session.state,'open');assert.equal((await responseJson(await route(a,'sessions',{confirm:true,context:av.context,operation:'stop',sessionId:manual.session.sessionId,requestId:randomUUID(),expectedSessionRevision:1}))).session.state,'stopped');
const bd=await responseJson(await route(b,'drafts'));await responseJson(await route(b,'drafts',{confirm:true,context:bd.context,operation:'update',dropId:draftId,expectedRevision:1,requestId:randomUUID(),plan:{...plan,maxClaims:3,amount:2}}));assert.equal((await send(b,'stale-draft',b.channel,'!dropstart',['broadcaster'])).status,204);assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_sessions WHERE site_id=? AND state='open'",b.site))[0].n,0);assert.equal((await rows(db,"SELECT outcome FROM community_point_drop_chat_receipts WHERE site_id=? AND message_id='stale-draft'",b.site))[0].outcome,'ignored');
 assert.equal((await send(a,'new-start','311','!dropstart',['moderator'])).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_sessions WHERE site_id=? AND state='open'",a.site))[0].n,1);
 assert.equal((await route(a,'chat-controls',{confirm:true,context:views.get(b.site).context,operation:'revoke',controlId,requestId:randomUUID()})).status,403);
 assert.equal((await responseJson(await route(a,'chat-controls',{confirm:true,context:views.get(a.site).context,operation:'revoke',controlId,requestId:randomUUID()}))).controls[0].state,'revoked');
 assert.equal((await send(a,'revoked-stop',a.channel,'!dropstop',['broadcaster'])).status,204);
 assert.equal((await rows(db,"SELECT count(*) n FROM community_point_drop_sessions WHERE site_id=? AND state='open'",a.site))[0].n,1);
 const receipts=await rows(db,'SELECT site_id,operation,outcome FROM community_point_drop_chat_receipts');assert.equal(receipts.length,7);assert.equal(receipts.filter(x=>x.outcome==='applied').length,5);assert.equal(receipts.filter(x=>x.outcome==='ignored').length,2);
 assert.deepEqual(sends,[]);assert.ok(!calls.some(x=>x.includes('/helix/chat/messages')));assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR08 signed managed point-drop status disclosure: owner/mod, exact tenant aggregate and final stale-session fence',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants,sends=[],calls=[];let db,change=false;const draftId=randomUUID(),sessionId=randomUUID();
 const outbound=async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'&&request.method==='GET'&&auth==='Bearer app_access'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(change&&tenant.site===a.site){change=false;await db.prepare("UPDATE community_point_drop_sessions SET revision=2,state='stopped',stopped_at_ms=?,stop_actor_id='fixture',stop_request_id=? WHERE site_id=? AND session_id=? AND state='open'").bind(Date.now(),randomUUID(),a.site,sessionId).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'&&request.method==='POST'&&auth==='Bearer app_access'){
   const body=await request.json();sends.push([body.broadcaster_id,body.message,body.reply_parent_message_id]);return Response.json({data:[{is_sent:true,message_id:'sent-msg',drop_reason:null}]});
  }
  return new Response('Unexpected provider request',{status:500});
 };
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,CREATOR_POINT_DROP_DRAFT_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY:'enabled'},outboundService:outbound,serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);await execute(db,migration('0089_community_point_drop_drafts'));await execute(db,migration('0090_community_point_drop_sessions'));
 const route=(tenant,kind,action)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/point-drop-'+kind,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 for(const tenant of tenants){
  const cmd=(id,trigger)=>({id,trigger,template:'{{pointdrop.status}}',enabled:true,replyMode:'reply',globalCooldownSeconds:5,userCooldownSeconds:15,roles:{anyOf:['owner','moderator'],allOf:[],noneOf:[],ownerBypass:false},pointDropStatusDisclosure:true});
  const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},commands:[cmd('status','dropstatus'),cmd('status-race','droprace'),cmd('status-idle','dropidle')]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
  const d=await responseJson(await route(tenant,'drafts'));await responseJson(await route(tenant,'drafts',{confirm:true,context:d.context,operation:'create',dropId:draftId,expectedRevision:0,requestId:randomUUID(),plan:{title:'PRIVATE '+tenant.suffix,claimTrigger:'ponteso',amount:3,durationSeconds:120,maxClaims:tenant===a?2:3,audience:'viewer',scheduledAtMs:null}}));
  const s=await responseJson(await route(tenant,'sessions'));await responseJson(await route(tenant,'sessions',{confirm:true,context:s.context,operation:'launch',sessionId,requestId:randomUUID(),draftId,expectedDraftRevision:1,expectedActivationVersion:s.launch.activationVersion,expectedActivationDraftRevision:s.launch.activationDraftRevision,expectedPrefix:s.launch.prefix}));
  assert.equal((await signed(mf,tenant,{text:'!ponteso',id:'drop-claim',user:'310'})).status,204);
 }
 const ledgerBefore=(await rows(db,"SELECT count(*) n FROM chatbot_loyalty_ledger"))[0].n;
 assert.equal((await signed(mf,a,{text:'!dropstatus',id:'viewer-deny',user:'311'})).status,204);
 assert.equal((await signed(mf,a,{text:'!dropstatus 999',id:'args-deny',user:a.channel,badges:['broadcaster']})).status,204);
 assert.equal((await signed(mf,a,{text:'!dropstatus',id:'shared-deny',user:'311',badges:['moderator'],source:'101'})).status,204);
 assert.equal(sends.length,0);
 assert.equal((await signed(mf,a,{text:'!dropstatus',id:'status-same',user:a.channel,badges:['broadcaster']})).status,204);
 await terminal(db,a.site,'status-same','sent');
 assert.equal((await signed(mf,b,{text:'!dropstatus',id:'status-same',user:'311',badges:['moderator']})).status,204);
 await terminal(db,b.site,'status-same','sent');
 assert.equal(sends.length,2);assert.match(sends[0][1],/!ponteso.*1\/2.*3 pont/u);assert.match(sends[1][1],/!ponteso.*1\/3.*3 pont/u);
 assert.deepEqual(sends.map(x=>[x[0],x[2]]),[['100','status-same'],['101','status-same']]);assert.doesNotMatch(JSON.stringify(sends),/PRIVATE|site-default|310/);
 assert.equal((await signed(mf,a,{text:'!dropstatus',id:'status-same',user:a.channel,badges:['broadcaster']})).status,204);
 change=true;assert.equal((await signed(mf,a,{text:'!droprace',id:'stale-status',user:'311',badges:['moderator']})).status,204);await terminal(db,a.site,'stale-status','cancelled');assert.equal(change,false);assert.equal(sends.length,2);
 assert.equal((await signed(mf,a,{text:'!dropidle',id:'idle-status',user:a.channel,badges:['broadcaster']})).status,204);await terminal(db,a.site,'idle-status','sent');assert.deepEqual(sends.at(-1),['100','Nincs aktív ponteső.','idle-status']);
 assert.equal((await rows(db,"SELECT count(*) n FROM chatbot_loyalty_ledger"))[0].n,ledgerBefore,'status commands do not earn, spend or mutate loyalty');
 assert.equal(calls.some(c=>/helix\/channels\/followers|helix\/streams/u.test(c)),false);
});

test('BR09 reward web catalogue exact revision independent consent, safe aggregate stock and two Creator domain/slug scope',{skip:!bundle,timeout:60000},async t=>{
 const webTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],[a,b]=webTenants,calls=[],sends=[];
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_WEB_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_WEB_COVER_READY:'enabled',CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'creator_public_b'})},outboundService:async request=>{const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(request.method+' '+u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'&&request.method==='GET'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=webTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'&&request.method==='POST')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=webTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'mock-reward',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidates,webTenants);await execute(db,migration('0094_community_reward_web_grants'));await execute(db,"CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,site_id TEXT,object_key TEXT,original_name TEXT,mime_type TEXT,size_bytes INTEGER,rights_consent_status TEXT,rights_expires_on TEXT,source_url TEXT,license TEXT,rights_holder TEXT,created_at TEXT,archived_at TEXT);");await execute(db,migration('0095_community_reward_web_covers'));
 const bucket=await mf.getR2Bucket('MEDIA'),assets=new Map();const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=','base64');
 for(const tenant of webTenants){const assetId=randomUUID(),key='sites/'+encodeURIComponent(tenant.site)+'/media/'+randomUUID(),bytes=tenant===a?png:Buffer.concat([png,Buffer.from([0])]);await bucket.put(key,bytes,{httpMetadata:{contentType:'image/png'}});await db.prepare("INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,rights_consent_status,rights_expires_on,source_url,license,rights_holder,created_at,archived_at) VALUES(?,?,?,?,?,?,'not_required','','','','',?,NULL)").bind(assetId,tenant.site,key,'private-file-'+tenant.suffix,'image/png',bytes.length,new Date().toISOString()).run();assets.set(tenant.site,{assetId,key,bytes});}
 const pendingId=randomUUID(),pendingKey='sites/'+encodeURIComponent(a.site)+'/media/'+randomUUID();await db.prepare("INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,rights_consent_status,rights_expires_on,source_url,license,rights_holder,created_at,archived_at) VALUES(?,?,?,?,?,?,'pending','','','','',?,NULL)").bind(pendingId,a.site,pendingKey,'unapproved','image/png',png.length,new Date().toISOString()).run();
await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");
 const route=(tenant,action)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/reward-web',{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const api='/api/public/reward-shop/v1',pub=(tenant,options={})=>mf.dispatchFetch(tenant.origin+api,options),views=new Map();
 const reward=(tenant,expectedRevision=0)=>({rewardId:'coffee',expectedRevision,title:tenant===a?'Alpha':'Beta',description:'Private detail '+tenant.suffix,cost:tenant===a?3:4,enabled:true,stock:tenant===a?2:null,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true});
 for(const tenant of webTenants){
  const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},viewerRewards:{enabled:true},commands:[]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
  const created=await responseJson(await admin(mf,tenant,'reward-save',reward(tenant)));assert.equal(created.data.entry.revision,1);
  const v=await responseJson(await route(tenant));assert.ok(v.publish);assert.equal(v.catalog[0].state,'hidden');views.set(tenant.site,v);
  assert.equal((await pub(tenant)).status,404);
 }
 const action=(tenant,grant=0,revision=1,desc=tenant===b)=>({confirm:true,context:views.get(tenant.site).context,operation:'publish',rewardId:'coffee',expectedRevision:revision,expectedGrantVersion:grant,expectedActivationVersion:views.get(tenant.site).publish.activationVersion,expectedActivationDraftRevision:views.get(tenant.site).publish.activationDraftRevision,showDescription:desc,requestId:randomUUID()});
 assert.equal((await route(a,action(b))).status,403);
 for(const tenant of webTenants){const v=await responseJson(await route(tenant,action(tenant)));assert.equal(v.catalog[0].state,'visible');assert.equal(v.catalog[0].showDescription,tenant===b);}
 const before=calls.length;
 const pa=(await responseJson(await pub(a))).data.items[0],pb=(await responseJson(await pub(b))).data.items[0];
 assert.deepEqual(pa,{rewardId:'coffee',title:'Alpha',description:null,cost:3,remaining:2,cooldownSeconds:60,available:true});assert.deepEqual(pb,{rewardId:'coffee',title:'Beta',description:'Private detail b',cost:4,remaining:null,cooldownSeconds:60,available:true});
 const html=await mf.dispatchFetch(a.origin+'/community/rewards');assert.equal(html.status,200);assert.match(html.headers.get('Cache-Control'),/no-store/);const body=await html.text();assert.match(body,/!bevalt coffee/);assert.doesNotMatch(body,/Private detail|admin-a|Beta/);
 assert.equal((await responseJson(await mf.dispatchFetch(a.origin+'/creator/public-b/published-reward-shop'))).data.items[0].title,'Beta');assert.equal((await mf.dispatchFetch(b.origin+'/creator/public-b/published-reward-shop')).status,404);
 await db.prepare("UPDATE site_domains SET status='pending' WHERE hostname=?").bind(new URL(b.origin).hostname).run();assert.equal((await pub(b)).status,421);assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/published-reward-shop')).status,200);
 await db.prepare("UPDATE site_domains SET status='verified' WHERE hostname=?").bind(new URL(b.origin).hostname).run();await db.prepare("UPDATE audit_log SET action='creator.disabled' WHERE entity_id=?").bind(b.site).run();assert.equal((await mf.dispatchFetch(a.origin+'/creator/public-b/published-reward-shop')).status,404);await db.prepare("UPDATE audit_log SET action='creator.register' WHERE entity_id=?").bind(b.site).run();

 assert.equal((await mf.dispatchFetch(a.origin+api+'?siteId='+b.site)).status,404);assert.equal((await pub(a,{method:'POST'})).status,405);assert.equal(calls.length,before);
 const coverRoute=(tenant,action)=>mf.dispatchFetch(tenant.origin+'/api/admin/community/reward-web-cover',{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const expiredId=randomUUID(),expiredKey='sites/'+encodeURIComponent(a.site)+'/media/'+randomUUID(),unsafeId=randomUUID(),unsafeKey='sites/'+encodeURIComponent(a.site)+'/media/'+randomUUID();
 await db.prepare("INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,rights_consent_status,rights_expires_on,source_url,license,rights_holder,created_at,archived_at) VALUES(?,?,?,?,?,?,'granted','2020-01-01','','','',?,NULL)").bind(expiredId,a.site,expiredKey,'expired','image/png',png.length,new Date().toISOString()).run();
 await db.prepare("INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,rights_consent_status,rights_expires_on,source_url,license,rights_holder,created_at,archived_at) VALUES(?,?,?,?,?,?,'granted','','https://example.invalid/image','','',?,NULL)").bind(unsafeId,a.site,unsafeKey,'unlicensed source','image/png',png.length,new Date().toISOString()).run();
 const cv=new Map();for(const tenant of webTenants){const v=await responseJson(await coverRoute(tenant));assert.ok(v.bind);assert.deepEqual(v.media.map(m=>m.assetId),[assets.get(tenant.site).assetId]);assert.equal(v.catalog[0].coverState,'none');cv.set(tenant.site,v);}
 const coverAction=(tenant,ver=0,assetId=assets.get(tenant.site).assetId)=>({confirm:true,context:cv.get(tenant.site).context,operation:'bind',rewardId:'coffee',expectedRevision:1,expectedGrantVersion:1,expectedCoverVersion:ver,expectedActivationVersion:cv.get(tenant.site).bind.activationVersion,expectedActivationDraftRevision:cv.get(tenant.site).bind.activationDraftRevision,assetId,requestId:randomUUID()});
 assert.equal((await coverRoute(a,coverAction(a,0,assets.get(b.site).assetId))).status,409);assert.equal((await coverRoute(a,coverAction(a,0,pendingId))).status,409);assert.equal((await coverRoute(a,coverAction(a,0,expiredId))).status,409);assert.equal((await coverRoute(a,coverAction(a,0,unsafeId))).status,409);
 const coverUrl='/api/public/reward-shop/v1/cover/coffee';assert.equal((await mf.dispatchFetch(a.origin+coverUrl)).status,404);
 for(const tenant of webTenants){const bound=await responseJson(await coverRoute(tenant,coverAction(tenant)));assert.equal(bound.catalog[0].coverState,'bound');const item=(await responseJson(await pub(tenant))).data.items[0];assert.equal(item.hasCover,true);assert.equal(item.coverVersion,1);assert.match(item.coverKey,/^[a-f0-9]{64}$/u);const image=await mf.dispatchFetch(tenant.origin+coverUrl);assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/png');assert.match(image.headers.get('Cache-Control'),/no-store/);assert.deepEqual(Buffer.from(await image.arrayBuffer()),assets.get(tenant.site).bytes);}
 const hostedImage=await mf.dispatchFetch(a.origin+'/creator/public-b/reward-cover/coffee');assert.equal(hostedImage.status,200);assert.deepEqual(Buffer.from(await hostedImage.arrayBuffer()),assets.get(b.site).bytes);
 assert.equal((await mf.dispatchFetch(b.origin+'/creator/public-b/reward-cover/coffee')).status,404);assert.equal((await mf.dispatchFetch(a.origin+coverUrl+'?id='+assets.get(b.site).assetId)).status,404);
 await db.prepare("UPDATE media SET rights_consent_status='revoked' WHERE id=?").bind(assets.get(a.site).assetId).run();assert.equal((await responseJson(await pub(a))).data.items[0].hasCover,undefined);assert.equal((await mf.dispatchFetch(a.origin+coverUrl)).status,404);
 await db.prepare("UPDATE media SET rights_consent_status='not_required' WHERE id=?").bind(assets.get(a.site).assetId).run();
 await db.prepare("UPDATE media SET rights_holder='changed' WHERE id=?").bind(assets.get(a.site).assetId).run();assert.equal((await responseJson(await pub(a))).data.items[0].hasCover,undefined);assert.equal((await mf.dispatchFetch(a.origin+coverUrl)).status,404);await db.prepare("UPDATE media SET rights_holder='' WHERE id=?").bind(assets.get(a.site).assetId).run();

 const changedBytes=Buffer.from(png);changedBytes[changedBytes.length-1]^=1;await bucket.put(assets.get(a.site).key,changedBytes,{httpMetadata:{contentType:'image/png'}});assert.equal((await mf.dispatchFetch(a.origin+coverUrl)).status,404,'same object key/size with different ETag denied');
 assert.equal((await responseJson(await coverRoute(a,coverAction(a,1)))).catalog[0].coverVersion,2);const changedImage=await mf.dispatchFetch(a.origin+coverUrl);assert.equal(changedImage.status,200);assert.deepEqual(Buffer.from(await changedImage.arrayBuffer()),changedBytes);
 const rv={confirm:true,context:cv.get(a.site).context,operation:'revoke',rewardId:'coffee',expectedRevision:1,expectedGrantVersion:1,expectedCoverVersion:2,requestId:randomUUID()};assert.equal((await responseJson(await coverRoute(a,rv))).catalog[0].coverState,'revoked');assert.equal((await mf.dispatchFetch(a.origin+coverUrl)).status,404);assert.equal((await pub(a)).status,200);
 assert.equal((await signed(mf,a,{id:'reward-stock',user:'300',text:'!bevalt coffee'})).status,204);await terminal(db,a.site,'reward-stock','sent');assert.equal((await responseJson(await pub(a))).data.items[0].remaining,1);
 const revoke={confirm:true,context:views.get(a.site).context,operation:'revoke',rewardId:'coffee',expectedRevision:1,expectedGrantVersion:1,requestId:randomUUID()};
 assert.equal((await responseJson(await route(a,revoke))).catalog[0].state,'revoked');assert.equal((await pub(a)).status,404);assert.equal((await pub(b)).status,200);
 assert.equal((await route(a,action(a,1))).status,409);assert.equal((await responseJson(await route(a,action(a,2,1,true)))).catalog[0].grantVersion,3);
 assert.equal((await responseJson(await pub(a))).data.items[0].description,'Private detail a');
 await responseJson(await admin(mf,a,'reward-save',{...reward(a,1),title:'Alpha revised'}));assert.equal((await pub(a)).status,404);assert.equal((await route(a,action(a,3,1))).status,409);assert.equal((await responseJson(await route(a,action(a,0,2,false)))).catalog[0].visible,true);
 assert.equal((await responseJson(await pub(a))).data.items[0].title,'Alpha revised');assert.equal(sends.length,1,'only isolated viewer redeem uses provider mock; catalogue no effect');
 assert.deepEqual(await rows(db,'PRAGMA foreign_key_check'),[]);
});

test('BR09 signed self reward status: separate opt-in, exact own bounded snapshot, no points or stale reply',{skip:!bundle,timeout:60000},async t=>{
 const [a,b]=tenants,sends=[],calls=[];let db,race=false;
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_STATUS_READY:'enabled'},outboundService:async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=tenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token')return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){
   const tenant=tenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant){if(race&&tenant===a){race=false;await db.prepare("UPDATE chatbot_reward_redemptions SET status='fulfilled',status_revision=status_revision+1,reason='fixture private reason',actor_id='admin-a',updated_at_ms=? WHERE site_id=? AND user_id='300' AND status='reserved'").bind(Date.now(),a.site).run();}return Response.json({data:[subscription(tenant)]});}
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'mock-reward-status',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db);
 const cmd=(id,trigger)=>({id,trigger,enabled:true,template:'{{reward.status}}',replyMode:'reply',globalCooldownSeconds:5,userCooldownSeconds:15,rewardStatusDisclosure:true});
 const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},viewerRewards:{enabled:true},commands:[cmd('own','ownstatus'),cmd('race','ownrace'),cmd('after','ownafter')]};
 for(const tenant of tenants)assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
 const activate=tenant=>admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0});
 assert.notEqual((await activate(a)).status,200,'missing index blocks activation');
 const blockedProjection=(await responseJson(await mf.dispatchFetch(a.origin+'/api/admin/chatbot/status',{headers:{Cookie:'sanci9517_session='+a.token}}))).data.managedRewardStatus;assert.equal(blockedProjection.stage,'dependencies_unready');assert.equal(blockedProjection.liveProviderCheck,false);
 await execute(db,migration('0096_chatbot_reward_self_status_index'));
 const idx=await db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='chatbot_reward_self_status_recent'").first();assert.ok(idx,JSON.stringify(idx));
 const normalized=await db.prepare("SELECT replace(replace(lower(sql),' ',''),char(10),'') AS normalized FROM sqlite_master WHERE name='chatbot_reward_self_status_recent'").first();assert.match(normalized.normalized, /\(site_id,platform,user_id,created_at_msdesc,redemption_iddesc\)$/u);
 const flags={...bindings,DB:db,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_STATUS_READY:'enabled'};
 const cap=await import('../src/core/chatbot-reward-status-context.ts');assert.ok(cap.rewardStatusReady(flags,a.site));assert.ok(await (await import('../src/core/twitch-managed-bot-viewer-rewards-capability.ts')).managedViewerRewardsReady(flags),'base reward schema ready');assert.ok(await db.prepare("SELECT 1 AS ready WHERE EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='chatbot_reward_self_status_recent' AND tbl_name='chatbot_reward_redemptions' AND replace(replace(lower(sql),' ',''),char(10),'')='createindexchatbot_reward_self_status_recentonchatbot_reward_redemptions(site_id,platform,user_id,created_at_msdesc,redemption_iddesc)')").first(),'direct index proof');assert.ok(await cap.rewardStatusStorageReady(flags,a.site),'direct exact schema readiness');

 for(const tenant of tenants){
  const activated=await responseJson(await activate(tenant));assert.equal(activated.active,true,JSON.stringify(activated));
  const projection=(await responseJson(await mf.dispatchFetch(tenant.origin+'/api/admin/chatbot/status',{headers:{Cookie:'sanci9517_session='+tenant.token}}))).data.managedRewardStatus;assert.equal(projection.stage,'schema_ready');assert.equal(projection.storedActivation.loyalty,true);assert.equal(projection.storedActivation.viewerRewards,true);assert.deepEqual(projection.storedActivation.boundCommandIds,['own','race','after']);assert.equal(projection.liveProviderCheck,false);
  const created=await responseJson(await admin(mf,tenant,'reward-save',{rewardId:'coffee',expectedRevision:0,title:'Private title '+tenant.suffix,description:'Private detail',cost:3,enabled:true,stock:null,cooldownSeconds:0,startsAtMs:null,endsAtMs:null,confirm:true}));assert.equal(created.data.entry.revision,1);
 }
 assert.equal((await signed(mf,a,{id:'redeem-own',user:'300',text:'!bevalt coffee'})).status,204);await terminal(db,a.site,'redeem-own','sent');
 assert.equal((await rows(db,"SELECT site_id,user_id,status FROM chatbot_reward_redemptions")).length,1);
 const ledgerBefore=await rows(db,"SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key");
 const countBefore=sends.length;
 for(const [tenant,msg,userId,text] of [[a,'status-own','300','!ownstatus'],[b,'status-own','300','!ownstatus'],[a,'status-other','302','!ownafter']]){assert.equal((await signed(mf,tenant,{id:msg,user:userId,text})).status,204);await terminal(db,tenant.site,msg,'sent');}
 assert.deepEqual(sends.slice(countBefore).map(x=>[x.broadcaster_id,x.message,x.reply_parent_message_id]),[['100','Saját utolsó 1 beváltásod: 1 függőben · 0 ellenőrzés alatt · 0 teljesítve · 0 visszatérítve.','status-own'],['101','Nincs saját beváltásod.','status-own'],['100','Nincs saját beváltásod.','status-other']]);
 const before=sends.length;
 for(const [id,text,source] of [['supplied-target','!ownstatus 302',undefined],['shared-status','!ownrace','101']])assert.equal((await signed(mf,a,{id,text,source})).status,204);
 assert.equal(sends.length,before);
 race=true;assert.equal((await signed(mf,a,{id:'race-status',text:'!ownrace'})).status,204);await terminal(db,a.site,'race-status','cancelled');assert.equal(race,false);assert.equal(sends.length,before);
 assert.equal((await signed(mf,b,{id:'other-status',text:'!ownafter'})).status,204);await terminal(db,b.site,'other-status','sent');assert.equal(sends.at(-1).message,'Nincs saját beváltásod.');
 assert.deepEqual(await rows(db,"SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key"),ledgerBefore);
 assert.doesNotMatch(JSON.stringify(sends.slice(countBefore)),/Private title|Private detail|fixture private reason/);
 assert.equal(calls.some(p=>/helix\/streams|helix\/channels\/followers/.test(p)),false);
});

test('BR09 viewer OAuth exact separate creator grant and browser-bound identity on custom and hosted routes',{skip:!bundle,timeout:60000},async t=>{
 const webTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],[a,b]=webTenants,calls=[],viewerCalls=[];
 const viewerBindings={TWITCH_VIEWER_AUTH_READY:'enabled',TWITCH_VIEWER_CLIENT_ID:'viewer_client',TWITCH_VIEWER_CLIENT_SECRET:'fixture_viewer_secret_not_real',TWITCH_VIEWER_SESSION_KEY:'fixture_key_distinct_from_admin_12345',TWITCH_VIEWER_REDIRECTS:JSON.stringify([origin,peerOrigin].map(x=>x+'/api/public/viewer/twitch/callback'))};
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...viewerBindings,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_WEB_READY:'enabled',CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'creator_public_b'})},outboundService:async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');calls.push(u.pathname);
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=webTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
   if(auth?.startsWith('OAuth viewer_access_')){viewerCalls.push(['validate',auth]);return Response.json({client_id:'viewer_client',user_id:auth.endsWith('_a')?'300':'301',login:'private-login',scopes:['openid'],expires_in:600});}
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'){
   const body=new URLSearchParams(await request.text());if(body.get('client_id')==='viewer_client'){viewerCalls.push(['exchange',body.get('code'),body.get('redirect_uri')]);assert.equal(body.get('client_secret'),viewerBindings.TWITCH_VIEWER_CLIENT_SECRET);assert.match(body.get('code_verifier'),/^[a-zA-Z0-9_-]{43}$/u);return Response.json({access_token:'viewer_access_'+body.get('code').split('-').at(-1),token_type:'bearer',expires_in:3600,refresh_token:'never_store',id_token:'never_use'});}
   return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=webTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());const db=await mf.getD1Database('DB');await seed(db,candidates,webTenants);await execute(db,migration('0094_community_reward_web_grants'));await execute(db,migration('0097_twitch_viewer_identity_sessions'));
 await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");
 const adminRoute=(tenant,path,action)=>mf.dispatchFetch(tenant.origin+path,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const shop='/api/admin/community/reward-web',grant='/api/admin/community/viewer-auth',grantViews=new Map();
 for(const tenant of webTenants){
  const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},viewerRewards:{enabled:true},commands:[]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
  assert.equal((await responseJson(await admin(mf,tenant,'reward-save',{rewardId:'coffee',expectedRevision:0,title:'Private title '+tenant.suffix,description:'Private detail',cost:3,enabled:true,stock:2,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true}))).data.entry.revision,1);
  const old=await responseJson(await adminRoute(tenant,shop));assert.equal((await responseJson(await adminRoute(tenant,shop,{confirm:true,context:old.context,operation:'publish',rewardId:'coffee',expectedRevision:1,expectedGrantVersion:0,expectedActivationVersion:old.publish.activationVersion,expectedActivationDraftRevision:old.publish.activationDraftRevision,showDescription:false,requestId:randomUUID()}))).catalog[0].visible,true);
  const v=await responseJson(await adminRoute(tenant,grant));assert.equal(v.grantVersion,0);assert.equal(v.current,false);assert.ok(v.enable);grantViews.set(tenant.site,v);
 }
 const custom='/api/public/viewer/twitch/',hosted='/creator/public-b/viewer-twitch-',callback='/api/public/viewer/twitch/callback';
 const start=(base,prefix,originHeader=base)=>mf.dispatchFetch(base+prefix+'start',{method:'POST',headers:{Origin:originHeader,'Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:'confirm=true',redirect:'manual'});
 assert.equal((await start(a.origin,custom)).status,404);assert.equal(viewerCalls.length,0);
 const enableAction=tenant=>{const v=grantViews.get(tenant.site);return {confirm:true,context:v.context,operation:'enable',expectedGrantVersion:0,expectedActivationVersion:v.enable.activationVersion,expectedActivationDraftRevision:v.enable.activationDraftRevision,requestId:randomUUID()};};
 assert.equal((await adminRoute(a,grant,enableAction(b))).status,403);
 for(const tenant of webTenants){const v=await responseJson(await adminRoute(tenant,grant,enableAction(tenant)));assert.equal(v.current,true);assert.equal(v.grantVersion,1);grantViews.set(tenant.site,v);}
 const publicHtml=await mf.dispatchFetch(a.origin+'/community/rewards');assert.match(await publicHtml.text(),/data-viewer-login/);assert.match(publicHtml.headers.get('Content-Security-Policy'),/form-action 'self'/);
 assert.equal((await start(a.origin,custom,'https://foreign.test')).status,403);
 const cookieValue=(response,name)=>{const all=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():[response.headers.get('Set-Cookie')??''];const match=all.join(',').match(new RegExp(name+'=([a-zA-Z0-9_-]{43})'));assert.ok(match,JSON.stringify(all));return name+'='+match[1];};
 const attempt=await start(a.origin,custom);assert.equal(attempt.status,303);const authUrl=new URL(attempt.headers.get('Location'));assert.equal(authUrl.origin,'https://id.twitch.tv');assert.equal(authUrl.searchParams.get('client_id'),'viewer_client');assert.equal(authUrl.searchParams.get('scope'),'openid');assert.equal(authUrl.searchParams.get('redirect_uri'),a.origin+callback);
 const state=authUrl.searchParams.get('state'),attemptCookie=cookieValue(attempt,'__Host-yf-viewer-attempt');
 const finish=(base,state,cookie,code)=>mf.dispatchFetch(base+callback+'?'+new URLSearchParams({state,code}),{headers:{Cookie:cookie},redirect:'manual'});
 assert.equal((await finish(b.origin,state,attemptCookie,'code-a')).status,400);assert.equal((await finish(a.origin,state,'__Host-yf-viewer-attempt='+'x'.repeat(43),'code-a')).status,400);assert.equal(viewerCalls.length,0);
 const completed=await finish(a.origin,state,attemptCookie,'code-a');assert.equal(completed.status,303);assert.equal(completed.headers.get('Location'),'/community/rewards');const sessionA=cookieValue(completed,'__Host-yf-viewer-session');assert.equal(viewerCalls.length,2);
 assert.equal((await finish(a.origin,state,attemptCookie,'code-a')).status,400);assert.equal(viewerCalls.length,2);
 const status=(base,prefix,cookie)=>mf.dispatchFetch(base+prefix+'session',{headers:{Cookie:cookie,'Sec-Fetch-Site':'same-origin'},redirect:'manual'});
 assert.equal((await responseJson(await status(b.origin,custom,sessionA))).authenticated,false);assert.equal(viewerCalls.length,2);
 assert.equal((await responseJson(await status(a.origin,custom,sessionA))).authenticated,true);assert.equal(viewerCalls.length,3);
 assert.equal((await mf.dispatchFetch(a.origin+'/api/admin/chatbot/status',{headers:{Cookie:sessionA}})).status,401);
 const second=await start(a.origin,hosted);assert.equal(second.status,303);const secondUrl=new URL(second.headers.get('Location'));const secondCookie=cookieValue(second,'__Host-yf-viewer-attempt');
 const done=await finish(a.origin,secondUrl.searchParams.get('state'),secondCookie,'code-b');assert.equal(done.status,303);assert.equal(done.headers.get('Location'),'/creator/public-b/reward-shop');const sessionB=cookieValue(done,'__Host-yf-viewer-session');
 assert.equal((await responseJson(await status(a.origin,custom,sessionB))).authenticated,false);assert.equal((await responseJson(await status(a.origin,hosted,sessionB))).authenticated,true);assert.equal(viewerCalls.length,6);
 const current=grantViews.get(b.site);assert.equal((await responseJson(await adminRoute(b,grant,{confirm:true,context:current.context,operation:'revoke',expectedGrantVersion:1,requestId:randomUUID()}))).state,'revoked');
 assert.equal((await status(a.origin,hosted,sessionB)).status,404);assert.equal(viewerCalls.length,6);
 const logout=await mf.dispatchFetch(a.origin+hosted+'logout',{method:'POST',headers:{Cookie:sessionB,Origin:a.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:'confirm=true',redirect:'manual'});assert.equal(logout.status,303);
 const rowsStored=await rows(db,"SELECT site_id,viewer_id,access_ciphertext,access_iv FROM twitch_viewer_web_sessions");assert.equal(rowsStored.length,1);assert.equal(rowsStored[0].site_id,a.site);assert.doesNotMatch(JSON.stringify(rowsStored),/viewer_access|never_store|private-login/);
 assert.equal((await rows(db,'SELECT count(*) n FROM chatbot_reward_redemptions'))[0].n,0);assert.equal((await rows(db,'SELECT count(*) n FROM chatbot_loyalty_ledger'))[0].n,2);
 assert.equal(calls.some(p=>/helix\/chat\/messages/.test(p)),false);
});

test('BR09 private viewer balance and history: exact own signed identity, separate revocable grant and no private metadata',{skip:!bundle,timeout:60000},async t=>{
 const webTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],[a,b]=webTenants,sends=[],viewerCalls=[];let db,race=false;
 const viewerBindings={TWITCH_VIEWER_AUTH_READY:'enabled',TWITCH_VIEWER_REWARD_HISTORY_READY:'enabled',TWITCH_VIEWER_CLIENT_ID:'viewer_client',TWITCH_VIEWER_CLIENT_SECRET:'fixture_viewer_secret_not_real',TWITCH_VIEWER_SESSION_KEY:'fixture_key_distinct_from_admin_12345',TWITCH_VIEWER_REDIRECTS:JSON.stringify([origin,peerOrigin].map(x=>x+'/api/public/viewer/twitch/callback'))};
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...viewerBindings,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_WEB_READY:'enabled',CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'creator_public_b'})},outboundService:async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=webTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
   if(auth?.startsWith('OAuth viewer_access_')){viewerCalls.push(['validate',auth]);if(race){race=false;await db.prepare("INSERT INTO twitch_viewer_history_grants VALUES(?,1,2,'revoked','admin-a','fixture-revoke',?)").bind(a.site,Date.now()).run();}return Response.json({client_id:'viewer_client',user_id:auth.split('_').at(-1),login:'private-login',scopes:['openid'],expires_in:600});}
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'){
   const body=new URLSearchParams(await request.text());if(body.get('client_id')==='viewer_client'){viewerCalls.push(['exchange',body.get('code')]);return Response.json({access_token:'viewer_access_'+body.get('code').split('-').at(-1),token_type:'bearer',expires_in:3600,refresh_token:'never_store'});}
   return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=webTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'mock-private',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,webTenants);for(const n of ['0094_community_reward_web_grants','0096_chatbot_reward_self_status_index','0097_twitch_viewer_identity_sessions','0098_twitch_viewer_private_history_grants'])await execute(db,migration(n));
 await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");
 const adminRoute=(tenant,path,action)=>mf.dispatchFetch(tenant.origin+path,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const shop='/api/admin/community/reward-web',grant='/api/admin/community/viewer-auth',history='/api/admin/community/viewer-history',views=new Map();
 for(const tenant of webTenants){
  const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},viewerRewards:{enabled:true},commands:[]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
  assert.equal((await responseJson(await admin(mf,tenant,'reward-save',{rewardId:'coffee',expectedRevision:0,title:'Own reward '+tenant.suffix,description:'Internal detail '+tenant.suffix,cost:3,enabled:true,stock:2,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true}))).data.entry.revision,1);
  const old=await responseJson(await adminRoute(tenant,shop));assert.equal((await responseJson(await adminRoute(tenant,shop,{confirm:true,context:old.context,operation:'publish',rewardId:'coffee',expectedRevision:1,expectedGrantVersion:0,expectedActivationVersion:old.publish.activationVersion,expectedActivationDraftRevision:old.publish.activationDraftRevision,showDescription:false,requestId:randomUUID()}))).catalog[0].visible,true);
  const g=await responseJson(await adminRoute(tenant,grant));assert.equal((await responseJson(await adminRoute(tenant,grant,{confirm:true,context:g.context,operation:'enable',expectedGrantVersion:0,expectedActivationVersion:g.enable.activationVersion,expectedActivationDraftRevision:g.enable.activationDraftRevision,requestId:randomUUID()}))).current,true);
  const view=await responseJson(await adminRoute(tenant,history));assert.equal(view.current,false);assert.equal(view.canEnable,true);views.set(tenant.site,view);
  assert.equal((await signed(mf,tenant,{id:'redeem-own-history',user:'300',text:'!bevalt coffee'})).status,204);await terminal(db,tenant.site,'redeem-own-history','sent');
 }
 const red=await db.prepare("SELECT redemption_id FROM chatbot_reward_redemptions WHERE site_id=? AND user_id='300'").bind(b.site).first('redemption_id');assert.ok(red);
 const resolved=await responseJson(await admin(mf,b,'reward-resolve',{redemptionId:red,expectedStatus:'reserved',decision:'fulfilled',reason:'PRIVATE admin reason',confirm:true}));assert.equal(resolved.data.entry.status,'fulfilled');
 const before=await rows(db,"SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key"),sendCount=sends.length;
 const enable=tenant=>{const v=views.get(tenant.site);return {confirm:true,context:v.context,operation:'enable',expectedViewerGrantVersion:v.viewerGrantVersion,expectedHistoryVersion:0,requestId:randomUUID()};};
 assert.equal((await adminRoute(a,history,enable(b))).status,403);assert.equal((await responseJson(await adminRoute(a,history,enable(a)))).current,true);
 const prefix='/api/public/viewer/twitch/',hosted='/creator/public-b/viewer-twitch-',callback='/api/public/viewer/twitch/callback';
 const login=async(base,p,uid)=>{const attempt=await mf.dispatchFetch(base+p+'start',{method:'POST',headers:{Origin:base,'Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:'confirm=true',redirect:'manual'});assert.equal(attempt.status,303);const authUrl=new URL(attempt.headers.get('Location'));const cookie=attempt.headers.get('Set-Cookie').match(/__Host-yf-viewer-attempt=[A-Za-z0-9_-]{43}/u)?.[0];assert.ok(cookie);const done=await mf.dispatchFetch(base+callback+'?'+new URLSearchParams({state:authUrl.searchParams.get('state'),code:'code-'+uid}),{headers:{Cookie:cookie},redirect:'manual'});assert.equal(done.status,303);const session=done.headers.get('Set-Cookie').match(/__Host-yf-viewer-session=[A-Za-z0-9_-]{43}/u)?.[0];assert.ok(session);return session;};
 const privateRead=(base,p,cookie,suffix='',extra={})=>mf.dispatchFetch(base+p+'rewards'+suffix,{headers:{Cookie:cookie,'Sec-Fetch-Site':'same-origin',...extra},redirect:'manual'});
 const sa=await login(a.origin,prefix,'300'),sb=await login(a.origin,hosted,'300');
 const callsBefore=viewerCalls.length;
 assert.equal((await privateRead(a.origin,hosted,sb)).status,404);assert.equal((await privateRead(a.origin,prefix,sa,'?user=301')).status,404);assert.equal((await privateRead(a.origin,prefix,sa,'',{'Sec-Fetch-Site':'cross-site'})).status,404);assert.equal(viewerCalls.length,callsBefore);
 const own=await responseJson(await privateRead(a.origin,prefix,sa));assert.equal(own.authenticated,true);assert.equal(own.balance,await balance(db,a.site));assert.deepEqual(own.items.map(x=>[x.title,x.cost,x.status]),[['Own reward a',3,'reserved']]);assert.doesNotMatch(JSON.stringify(own),/Internal detail|PRIVATE|redemption_id|viewer_access|Own reward b/);
 assert.equal((await responseJson(await adminRoute(b,history,enable(b)))).current,true);
 const other=await responseJson(await privateRead(a.origin,hosted,sb));assert.equal(other.authenticated,true);assert.equal(other.balance,await balance(db,b.site));assert.deepEqual(other.items.map(x=>[x.title,x.cost,x.status]),[['Own reward b',3,'fulfilled']]);assert.doesNotMatch(JSON.stringify(other),/PRIVATE admin reason|Own reward a/);
 const foreign=await responseJson(await privateRead(a.origin,prefix,sb));assert.equal(foreign.authenticated,false);
 const third=await login(a.origin,prefix,'301'),empty=await responseJson(await privateRead(a.origin,prefix,third));assert.deepEqual(empty,{ok:true,authenticated:true,balance:0,items:[]});
 const fourth=await login(a.origin,prefix,'300');race=true;const denied=await responseJson(await privateRead(a.origin,prefix,fourth));assert.equal(denied.authenticated,false);assert.equal(race,false);
 assert.equal((await privateRead(a.origin,prefix,fourth)).status,404);
 assert.deepEqual(await rows(db,"SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,source_key"),before);assert.equal(sends.length,sendCount);
});

test('BR09 web reward redemption exact confirmed own offer, canonical debit, idempotency and preserved signed chat guard',{skip:!bundle,timeout:60000},async t=>{
 const webTenants=[{...tenants[0]},{...tenants[1],site:"creator_public_b"}],[a,b]=webTenants,sends=[],viewerCalls=[];let db,race=false;
 const viewerBindings={TWITCH_VIEWER_AUTH_READY:'enabled',TWITCH_VIEWER_REWARD_HISTORY_READY:'enabled',TWITCH_VIEWER_WEB_REDEEM_READY:'enabled',TWITCH_VIEWER_CLIENT_ID:'viewer_client',TWITCH_VIEWER_CLIENT_SECRET:'fixture_viewer_secret_not_real',TWITCH_VIEWER_SESSION_KEY:'fixture_key_distinct_from_admin_12345',TWITCH_VIEWER_REDIRECTS:JSON.stringify([origin,peerOrigin].map(x=>x+'/api/public/viewer/twitch/callback'))};
 const mf=new Miniflare(convertV4MiniflareOptions({compatibilityDate:'2026-09-08',modules:true,script:readFileSync(bundle,'utf8').split('\n//# sourceMappingURL=')[0],d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{...bindings,...viewerBindings,TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REWARD_WEB_READY:'enabled',CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'cost-a.test':'site-default','cost-b.test':'creator_public_b'})},outboundService:async request=>{
  const u=new URL(request.url),auth=request.headers.get('Authorization');
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/validate'){
   if(auth==='OAuth operator_access')return Response.json(operator);
   const tenant=webTenants.find(t=>'OAuth tenant_access_'+t.suffix===auth);if(tenant)return Response.json({client_id:'client',user_id:tenant.channel,login:'creator'+tenant.suffix,scopes:['channel:bot'],expires_in:7200});
   if(auth?.startsWith('OAuth viewer_access_')){viewerCalls.push(['validate',auth]);if(race){race=false;await db.prepare("INSERT INTO twitch_viewer_web_redeem_grants VALUES(?,1,1,2,'revoked','admin-a','fixture-revoke',?)").bind(a.site,Date.now()).run();}return Response.json({client_id:'viewer_client',user_id:auth.split('_').at(-1),scopes:['openid'],expires_in:600});}
  }
  if(u.origin==='https://id.twitch.tv'&&u.pathname==='/oauth2/token'){
   const body=new URLSearchParams(await request.text());if(body.get('client_id')==='viewer_client'){viewerCalls.push(['exchange',body.get('code')]);return Response.json({access_token:'viewer_access_'+body.get('code').split('-').at(-1),token_type:'bearer',expires_in:3600,refresh_token:'never_store'});}
   return Response.json({access_token:'app_access',expires_in:7200,token_type:'bearer'});
  }
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/eventsub/subscriptions'){const tenant=webTenants.find(t=>'sub-'+t.suffix===u.searchParams.get('subscription_id'));if(tenant)return Response.json({data:[subscription(tenant)]});}
  if(u.origin==='https://api.twitch.tv'&&u.pathname==='/helix/chat/messages'){sends.push(await request.json());return Response.json({data:[{is_sent:true,message_id:'mock-compatible',drop_reason:null}]});}
  return new Response('Unexpected provider request',{status:500});
 },serviceBindings:{ASSETS:()=>new Response('Not found',{status:404})}}));
 t.after(async()=>await mf.dispose());db=await mf.getD1Database('DB');await seed(db,candidates,webTenants);for(const n of ['0094_community_reward_web_grants','0096_chatbot_reward_self_status_index','0097_twitch_viewer_identity_sessions','0098_twitch_viewer_private_history_grants'])await execute(db,migration(n));
 await execute(db,"ALTER TABLE sites ADD COLUMN slug TEXT; CREATE TABLE audit_log(entity_id TEXT,action TEXT); UPDATE sites SET slug='public-b' WHERE id='creator_public_b'; INSERT INTO audit_log VALUES('creator_public_b','creator.register');");
 const adminRoute=(tenant,path,action)=>mf.dispatchFetch(tenant.origin+path,{method:action===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+tenant.token,Origin:tenant.origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},...(action===undefined?{}:{body:JSON.stringify(action)}),redirect:'manual'});
 const shop='/api/admin/community/reward-web',grant='/api/admin/community/viewer-auth',history='/api/admin/community/viewer-history',web='/api/admin/community/viewer-redeem';
 for(const tenant of webTenants){
  const plan={...emptyDraft,loyalty:{enabled:true,award:5,dailyCap:5,minIntervalSeconds:3600},viewerRewards:{enabled:true},commands:[]};
  assert.equal((await responseJson(await admin(mf,tenant,'save',{revision:1,draft:plan}))).data.revision,2);
  assert.equal((await responseJson(await admin(mf,tenant,'managed-command-runtime',{confirm:true,action:'activate',expectedDraftRevision:2,expectedActivationVersion:0}))).active,true);
  for(const rewardId of ['coffee','tea']){assert.equal((await responseJson(await admin(mf,tenant,'reward-save',{rewardId,expectedRevision:0,title:'Own '+rewardId+' '+tenant.suffix,description:'Private detail',cost:3,enabled:true,stock:rewardId==='coffee'?2:1,cooldownSeconds:0,startsAtMs:null,endsAtMs:null,confirm:true}))).data.entry.revision,1);
   const old=await responseJson(await adminRoute(tenant,shop));assert.ok((await responseJson(await adminRoute(tenant,shop,{confirm:true,context:old.context,operation:'publish',rewardId,expectedRevision:1,expectedGrantVersion:0,expectedActivationVersion:old.publish.activationVersion,expectedActivationDraftRevision:old.publish.activationDraftRevision,showDescription:false,requestId:randomUUID()}))).catalog.find(x=>x.rewardId===rewardId).visible);}
  const g=await responseJson(await adminRoute(tenant,grant));assert.equal((await responseJson(await adminRoute(tenant,grant,{confirm:true,context:g.context,operation:'enable',expectedGrantVersion:0,expectedActivationVersion:g.enable.activationVersion,expectedActivationDraftRevision:g.enable.activationDraftRevision,requestId:randomUUID()}))).current,true);
  const hv=await responseJson(await adminRoute(tenant,history));assert.equal((await responseJson(await adminRoute(tenant,history,{confirm:true,context:hv.context,operation:'enable',expectedViewerGrantVersion:1,expectedHistoryVersion:0,requestId:randomUUID()}))).current,true);
 }
 // Existing signed path works with original v2 and after exact v3 replacement.
 assert.equal((await signed(mf,a,{id:'old-signed',user:'300',text:'!bevalt coffee'})).status,204);await terminal(db,a.site,'old-signed','sent');
 assert.equal((await adminRoute(a,web)).status,503);
 await execute(db,migration('0099_twitch_viewer_web_reward_redemption'));
 assert.equal((await signed(mf,b,{id:'new-signed',user:'300',text:'!bevalt coffee'})).status,204);await terminal(db,b.site,'new-signed','sent');
 for(const tenant of webTenants){const v=await responseJson(await adminRoute(tenant,web));assert.equal(v.canEnable,true);assert.equal((await responseJson(await adminRoute(tenant,web,{confirm:true,context:v.context,operation:'enable',expectedViewerGrantVersion:1,expectedHistoryVersion:1,expectedRedeemVersion:0,requestId:randomUUID()}))).current,true);}
 const prefix='/api/public/viewer/twitch/',hosted='/creator/public-b/viewer-twitch-',callback='/api/public/viewer/twitch/callback';
 const login=async(base,p,uid='300')=>{const attempt=await mf.dispatchFetch(base+p+'start',{method:'POST',headers:{Origin:base,'Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:'confirm=true',redirect:'manual'});assert.equal(attempt.status,303);const authUrl=new URL(attempt.headers.get('Location'));const cookie=attempt.headers.get('Set-Cookie').match(/__Host-yf-viewer-attempt=[A-Za-z0-9_-]{43}/u)?.[0];assert.ok(cookie);const done=await mf.dispatchFetch(base+callback+'?'+new URLSearchParams({state:authUrl.searchParams.get('state'),code:'code-'+uid}),{headers:{Cookie:cookie},redirect:'manual'});assert.equal(done.status,303);const session=done.headers.get('Set-Cookie').match(/__Host-yf-viewer-session=[A-Za-z0-9_-]{43}/u)?.[0];assert.ok(session);return session;};
 const pub=async(base,path='/api/public/reward-shop/v1')=>(await responseJson(await mf.dispatchFetch(base+path))).data.items;
 const offersA=await pub(a.origin),offersB=await pub(a.origin,'/creator/public-b/published-reward-shop'),coffee=offersA.find(x=>x.rewardId==='coffee'),tea=offersA.find(x=>x.rewardId==='tea'),peer=offersB.find(x=>x.rewardId==='coffee');assert.match(coffee.webOfferKey,/^[a-f0-9]{64}$/);assert.notEqual(coffee.webOfferKey,peer.webOfferKey);
 const redeem=(base,p,cookie,body,originHeader=base)=>mf.dispatchFetch(base+p+'redeem',{method:'POST',headers:{Cookie:cookie,Origin:originHeader,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual'});
 const before=await balance(db,a.site),peerBefore=await balance(db,b.site),sendCount=sends.length,requestId=randomUUID(),body={confirm:true,rewardId:'coffee',offerKey:coffee.webOfferKey,requestId};
 const sa=await login(a.origin,prefix);
 assert.equal((await redeem(a.origin,prefix,sa,{...body,confirm:false})).status,400);assert.equal((await redeem(a.origin,prefix,sa,body,'https://foreign.test')).status,403);
 assert.equal((await responseJson(await redeem(a.origin,prefix,sa,body))).status,'reserved');assert.equal(await balance(db,a.site),before-3);assert.equal(await balance(db,b.site),peerBefore);
 const retry=await login(a.origin,prefix);assert.equal((await responseJson(await redeem(a.origin,prefix,retry,body))).status,'already_reserved');assert.equal(await balance(db,a.site),before-3);
 const full=await login(a.origin,prefix);assert.equal((await redeem(a.origin,prefix,full,{...body,requestId:randomUUID()})).status,409);assert.equal(await balance(db,a.site),before-3);
 const wrong=await login(a.origin,prefix);assert.equal((await redeem(a.origin,prefix,wrong,{...body,offerKey:peer.webOfferKey,requestId:randomUUID()})).status,409);
 const foreign=await login(a.origin,hosted);assert.equal((await redeem(a.origin,prefix,foreign,{confirm:true,rewardId:'tea',offerKey:tea.webOfferKey,requestId:randomUUID()})).status,403);
 const raceSession=await login(a.origin,prefix);race=true;assert.equal((await redeem(a.origin,prefix,raceSession,{confirm:true,rewardId:'tea',offerKey:tea.webOfferKey,requestId:randomUUID()})).status,403);assert.equal(race,false);assert.equal(await balance(db,a.site),before-3);
 assert.equal((await rows(db,'SELECT count(*) n FROM twitch_viewer_web_reward_claims'))[0].n,1);
 assert.equal((await rows(db,"SELECT count(*) n FROM chatbot_reward_redemptions WHERE site_id=?",a.site))[0].n,2);
 assert.equal(sends.length,sendCount);
});
