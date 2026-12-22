import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
import {encryptIntegrationToken,decryptIntegrationToken} from '../src/core/integration-crypto.ts';
import {adminYoutubePublicCounter} from '../src/routes/admin/youtube-public-counter.ts';
import {publicYoutubeCounter} from '../src/routes/public/youtube-counter.ts';
import {runYoutubeCounterCron,purgeExpiredYoutubeCounterSamples,CRON_KEY,youtubeCounterSettingsKey} from '../src/core/youtube-counter-storage.ts';
import worker from '../src/index.ts';
import {YOUTUBE_COUNTER_SCOPE} from '../src/core/youtube-public-counter.ts';
const A='site-default',B='site-other',OA='https://a.example.test',OB='https://b.example.test',CA='UCabcdefghijklmnopqrstuv',CB='UCzyxwvutsrqponmlkjihgfe',KEY='test-only-youtube-counter-key-32-chars';
const doc=(site,id,mode='subscribers')=>JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId:site,pages:{[id]:{id,rootId:'root',settings:{access:'public'},nodes:{root:{id:'root',type:'root',children:['metric']},metric:{id:'metric',type:'youtubefeed',parentId:'root',children:[],metadata:{contentVersion:1},props:{displayMode:mode}}}}}});
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('${A}','A','active'),('${B}','B','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);INSERT INTO site_domains VALUES('a.example.test','${A}','verified','2026-01-01'),('b.example.test','${B}','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);INSERT INTO users(id,email,display_name,role,is_active) VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('editor','editor@test','Editor','admin',1),('otheradmin','otheradmin@test','Other Admin','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(site_id,user_id));INSERT INTO site_memberships(user_id,site_id,role,status) VALUES('a','${A}','admin','active'),('b','${B}','admin','active'),('editor','${B}','editor','active'),('otheradmin','${B}','admin','active');
 CREATE TABLE social_provider_connections(id TEXT PRIMARY KEY,site_id TEXT,provider TEXT,account_id TEXT,connected_by_user_id TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,refresh_token_expires_at TEXT,status TEXT,last_validated_at TEXT,last_error_code TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
 CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,updated_at TEXT);CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,published_content_json TEXT,is_published INTEGER,archived_at TEXT);CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);`);
 const time=Date.now(),tokens={a:generateTenantSessionToken(),b:generateTenantSessionToken(),editor:generateTenantSessionToken(),otheradmin:generateTenantSessionToken()};
 for(const [actor,site,origin,ch] of [['a',A,OA,CA],['b',B,OB,CB],['editor',B,OB,null],['otheradmin',B,OB,null]]){db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashTenantSessionToken(tokens[actor],site,new Request(origin)),actor,new Date(time+7200000).toISOString());if(ch){const encrypted=await encryptIntegrationToken(KEY,'token-'+actor),refresh=await encryptIntegrationToken(KEY,'refresh-'+actor);db.prepare(`INSERT INTO social_provider_connections(id,site_id,provider,account_id,connected_by_user_id,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status) VALUES(?,?,'youtube',?,?,?,?,?,?,?,?,'connected')`).run('connection-'+actor,site,ch,actor,encrypted.ciphertext,encrypted.iv,refresh.ciphertext,refresh.iv,JSON.stringify([YOUTUBE_COUNTER_SCOPE]),new Date(time+(actor==='a'?-60000:7200000)).toISOString());db.prepare('INSERT INTO pages VALUES(?,?,?,1,NULL)').run('page-'+actor,site,doc(site,'page-'+actor));}}
 const queries=[];const DB={prepare(sql){const stmt=db.prepare(sql);const make=args=>({bind(...v){return make(v)},async first(){queries.push(sql);return stmt.get(...args)??null},async all(){queries.push(sql);return {success:true,results:stmt.all(...args)}},async run(){queries.push(sql);return {success:true,meta:stmt.run(...args)}},execute(){queries.push(sql);return /RETURNING\b/i.test(sql)?{success:true,results:stmt.all(...args)}:{success:true,results:[],meta:stmt.run(...args)}}});return make([])},async batch(stmts){db.exec('BEGIN');try{const result=stmts.map(stmt=>stmt.execute());db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',YOUTUBE_PUBLIC_COUNTER_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':A,'b.example.test':B}),YOUTUBE_CLIENT_ID:'client',YOUTUBE_CLIENT_SECRET:'secret',INTEGRATIONS_TOKEN_ENCRYPTION_KEY:KEY};
 const admin=(site,who=site===A?'a':'b',enabled=true,origin=site===A?OA:OB)=>adminYoutubePublicCounter(new Request(origin+'/api/admin/youtube-public-counter',{method:'PUT',headers:{Cookie:'sanci9517_session='+tokens[who],Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({enabled,confirm:true})}),env,site);
 const pub=(site,at=time)=>publicYoutubeCounter(new Request((site===A?OA:OB)+'/api/public/youtube-feed?page=page-'+(site===A?'a':'b')+'&metric=subscribers&node=metric&device=desktop',{headers:{'X-YouTube-Public-Feed':'1'}}),env,site,()=>at);
 const calls=[];let providerHook;const fetchImpl=async(url,init)=>{const u=new URL(url);calls.push({path:u.pathname,method:init.method});if(u.hostname==='oauth2.googleapis.com'){assert.equal(init.method,'POST');assert.equal(init.body.get('refresh_token'),'refresh-a');return Response.json({access_token:'token-new-a',token_type:'Bearer',expires_in:3600,scope:YOUTUBE_COUNTER_SCOPE})}assert.equal(u.hostname,'youtube.googleapis.com');assert.equal(u.searchParams.get('mine'),'true');if(providerHook){const h=providerHook;providerHook=null;await h()};const token=init.headers.Authorization;assert.ok(['Bearer token-new-a','Bearer token-b'].includes(token));return Response.json({items:[{id:token.endsWith('a')?CA:CB,statistics:{subscriberCount:token.endsWith('a')?'59':'31',hiddenSubscriberCount:false}}]})};
 const workerRequest=(request)=>worker.fetch(request,env,{waitUntil(){}});
 const request=(origin,path,opts={})=>new Request(origin+path,opts);
 const payload=async(r)=>{const body=await r.json();assert.equal(r.status,200,JSON.stringify(body));return body.data};return {db,env,admin,pub,fetchImpl,calls,payload,time,queries,tokens,workerRequest,request,hook(h){providerHook=h},run:at=>runYoutubeCounterCron(env,at,{fetchImpl,clock:()=>at})};
}
test('real SQLite: admin opt-in + expired-token refresh + global one-slot CAS + tenant isolated cached-read + revocation',async t=>{
 const f=await fixture(t);assert.equal((await f.payload(await f.pub(A))).state,'unavailable');assert.ok((await f.admin(B,'editor')).status>=400);assert.ok((await f.admin(B,'otheradmin')).status>=400);assert.ok((await f.admin(B,'a')).status>=400);assert.equal((await f.payload(await f.admin(A))).enabled,true);assert.equal((await f.payload(await f.admin(B))).enabled,true);assert.deepEqual(f.calls,[]);
 const first=await f.run(f.time);assert.deepEqual(first,{attempted:1,published:1});assert.equal((await f.payload(await f.pub(A))).subscriberCount,59);assert.equal((await f.payload(await f.pub(B))).state,'unavailable');assert.equal(f.calls.length,2);
 const access=f.db.prepare('SELECT access_token_ciphertext,access_token_iv FROM social_provider_connections WHERE id=?').get('connection-a');assert.equal(await decryptIntegrationToken(KEY,access.access_token_ciphertext,access.access_token_iv),'token-new-a');
 assert.deepEqual(await f.run(f.time+1),{attempted:0,published:0});assert.equal(f.calls.length,2);
 const next=f.time+60000;assert.deepEqual(await f.run(next),{attempted:1,published:1});assert.equal((await f.payload(await f.pub(B,next))).subscriberCount,31);assert.equal(f.calls.length,3);assert.equal((await f.payload(await f.admin(A,'a',false))).enabled,false);assert.equal((await f.payload(await f.pub(A,next))).state,'unavailable');
 assert.equal(f.db.prepare('SELECT value_json FROM site_settings WHERE key=?').get(youtubeCounterSettingsKey(A)),undefined);
});
test('real SQLite: concurrent opt-out during provider I/O drops sample; feature flag off performs no DB/provider work',async t=>{
 const f=await fixture(t);await f.payload(await f.admin(B));f.hook(async()=>{await f.payload(await f.admin(B,'b',false))});assert.deepEqual(await f.run(f.time),{attempted:1,published:0});assert.equal((await f.payload(await f.pub(B))).state,'unavailable');
 f.env.YOUTUBE_PUBLIC_COUNTER_READY='disabled';const queries=f.queries.length,calls=f.calls.length;assert.deepEqual(await f.run(f.time+60000),{attempted:0,published:0});assert.equal(f.queries.length,queries);assert.equal(f.calls.length,calls);
});


test('actual Worker ingress: admin-only, forged host denied, public data never crosses active tenant',async t=>{
 const f=await fixture(t),adminPath='/api/admin/youtube-public-counter';
 const put=(origin,actor,siteOrigin=origin)=>f.workerRequest(f.request(origin,adminPath,{method:'PUT',headers:{Cookie:'sanci9517_session='+f.tokens[actor],Origin:siteOrigin,'Content-Type':'application/json'},body:JSON.stringify({enabled:true,confirm:true})}));
 assert.ok((await put(OB,'editor')).status>=400);assert.ok((await put(OB,'otheradmin')).status>=400);assert.ok((await put(OB,'a')).status>=400);assert.ok((await put(OB,'b',OA)).status>=400);assert.equal((await f.payload(await put(OB,'b'))).enabled,true);assert.equal((await f.run(f.time)).published,1);
 const publicPath='/api/public/youtube-feed?page=page-b&metric=subscribers&node=metric&device=desktop',headers={'X-YouTube-Public-Feed':'1'};
 const before=f.calls.length;assert.equal((await f.payload(await f.workerRequest(f.request(OB,publicPath,{headers})))).subscriberCount,31);assert.equal((await f.payload(await f.workerRequest(f.request(OA,publicPath,{headers})))).state,'unavailable');
 const blocked=await f.workerRequest(f.request('https://unverified.example.test',publicPath,{headers}));assert.equal(blocked.status,421);assert.equal(f.calls.length,before);
});
test('quota CAS prevents simultaneous isolate starts and daily cap consumes failures under arbitrary traffic',async t=>{
 const f=await fixture(t);await f.payload(await f.admin(B));const results=await Promise.all([f.run(f.time),f.run(f.time)]);assert.equal(results.reduce((sum,r)=>sum+r.attempted,0),1);assert.equal(f.calls.length,1);
 const slot=Math.floor(f.time/60000),day=Math.floor(slot/1440);const next=(slot+1)*60000;if(Math.floor((slot+1)/1440)===day){f.db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').run(JSON.stringify({version:1,slot,key:youtubeCounterSettingsKey(B),attempts:240}),CRON_KEY);assert.deepEqual(await f.run(next),{attempted:0,published:0});assert.equal(f.calls.length,1)}
});
test('revoked admin actor or stale connection epoch cannot read credential or expose previous sample',async t=>{
 const f=await fixture(t);await f.payload(await f.admin(B));assert.equal((await f.run(f.time)).published,1);const before=f.calls.length;
 f.db.prepare('UPDATE site_memberships SET status=? WHERE user_id=? AND site_id=?').run('revoked','b',B);assert.equal((await f.payload(await f.pub(B))).state,'unavailable');assert.equal((await f.run(f.time+16*60000)).attempted,0);assert.equal(f.calls.length,before);
 f.db.prepare('UPDATE site_memberships SET status=? WHERE user_id=? AND site_id=?').run('active','b',B);f.db.prepare('UPDATE social_provider_connections SET id=? WHERE site_id=?').run('new-epoch',B);assert.equal((await f.payload(await f.pub(B))).state,'unavailable');assert.equal((await f.run(f.time+17*60000)).attempted,0);assert.equal(f.calls.length,before);
});


test('tenant provider budget cannot be reset by withdrawing and immediately re-enabling consent',async t=>{
 const f=await fixture(t);await f.payload(await f.admin(B));assert.equal((await f.run(f.time)).published,1);const before=f.calls.length;await f.payload(await f.admin(B,'b',false));await f.payload(await f.admin(B));assert.equal((await f.run(f.time+60000)).attempted,0);assert.equal(f.calls.length,before);
 assert.equal((await f.run(f.time+16*60000)).attempted,1);assert.equal(f.calls.length,before+1);
});


test('retention purges expired metric even when the automatic refresh flag is turned off',async t=>{
 const f=await fixture(t);await f.payload(await f.admin(B));assert.equal((await f.run(f.time)).published,1);f.env.YOUTUBE_PUBLIC_COUNTER_READY='disabled';
 assert.equal(await purgeExpiredYoutubeCounterSamples(f.env,f.time+1000),0);assert.equal(await purgeExpiredYoutubeCounterSamples(f.env,f.time+3600001),1);
 const row=JSON.parse(f.db.prepare('SELECT value_json FROM site_settings WHERE key=?').get(youtubeCounterSettingsKey(B)).value_json);assert.equal(row.state,'pending');assert.equal(Object.hasOwn(row,'subscriberCount'),false);assert.equal(Object.hasOwn(row,'observedAt'),false);assert.ok(row.consentEnabled);assert.equal(f.calls.length,1);
});


test('specific connector-actor fence: different site admin cannot opt in and connector replacement with same epoch cannot preserve publication',async t=>{
 const f=await fixture(t);assert.equal((await f.admin(B,'otheradmin')).status,403);assert.equal(f.calls.length,0);assert.equal((await f.payload(await f.admin(B,'b'))).enabled,true);assert.equal((await f.run(f.time)).published,1);assert.equal((await f.payload(await f.pub(B))).subscriberCount,31);
 const before=f.calls.length;f.db.prepare('UPDATE social_provider_connections SET connected_by_user_id=? WHERE site_id=?').run('otheradmin',B);assert.equal((await f.payload(await f.pub(B))).state,'unavailable');assert.equal((await f.run(f.time+16*60000)).attempted,0);assert.equal(f.calls.length,before);assert.equal((await f.admin(B,'b')).status,403);
 assert.equal((await f.payload(await f.admin(B,'otheradmin'))).enabled,true);assert.equal((await f.payload(await f.pub(B))).state,'unavailable','new owner must get its own current observation');
});
