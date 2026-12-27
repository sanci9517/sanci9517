import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {communityRoundAuthoringRoute} from '../src/routes/admin/community-round-authoring.ts';
import {readRoundAuthoring,mutateRoundAuthoring,validRoundAction,validRoundPlan} from '../src/core/community-round-authoring.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const path='/api/admin/community/round-authoring',migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-other','Other','active');
 INSERT INTO site_domains VALUES('a.test','site-default','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('c','c@test','C','viewer',1);
 INSERT INTO site_memberships VALUES('site-default','a','admin','active'),('site-other','b','admin','active'),('site-default','c','admin','active');
 INSERT INTO site_twitch_connections VALUES('conn-a','site-default','100','a','connected','2026-01-01','["channel:bot"]','SECRET-A','iv','2999-01-01',NULL,'refresh','refreshiv'),('conn-b','site-other','100','b','connected','2026-01-01','["channel:bot"]','SECRET-B','iv','2999-01-01',NULL,'refresh','refreshiv');`);
 for(const n of ['0054_twitch_managed_bot_registration','0041_community_participation','0042_twitch_eventsub_delivery_log','0047_community_chatbot','0106_community_round_authoring_audit'])db.exec(migration(n));
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_COMMUNITY_ROUND_AUTHORING_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_round_authoring_audit')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return communityRoundAuthoringRoute(new Request(origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}

const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const round=(v,kind='giveaway')=>v.rounds.find(x=>x.kind===kind);
const plan=(title='Saját')=>({title,rules:'Ingyenes, mindenki számára nyitott',capacity:500,requiredRole:'all',deadlineAtMs:Date.now()+60000});
const create=(d,kind='giveaway',p=plan(),requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'create',kind,expectedVersion:round(d,kind).version,requestId,plan:p});
const transition=(d,action,kind='giveaway',requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action,kind,roundId:round(d,kind).roundId,expectedVersion:round(d,kind).version,requestId});
test('round authoring constraints reject stakes, paid or gated giveaway and extra fields; disabled has no storage read',async()=>{
 assert.ok(validRoundPlan('giveaway',plan()));assert.equal(validRoundPlan('giveaway',{...plan(),requiredRole:'subscriber'}),false);assert.equal(validRoundPlan('giveaway',{...plan(),capacity:10}),false);assert.equal(validRoundPlan('game',{...plan(),wager:1}),false);
 const a={action:'create',kind:'giveaway',expectedVersion:'0'.repeat(64),requestId:crypto.randomUUID(),plan:plan()};assert.ok(validRoundAction(a));assert.equal(validRoundAction({...a,roundId:crypto.randomUUID()}),false);
 const env={DB:{prepare(){throw Error('must not read');}}};assert.equal((await readRoundAuthoring(env,'site-default',{})).code,'disabled');assert.equal((await mutateRoundAuthoring(env,'site-default',{host:{},userId:'a',sessionHash:'x'},a)).code,'disabled');
});
test('two Creator exact local round create/open/close; frozen giveaway, no draw and peer collisions isolated',async t=>{
 const f=await fixture(t),{env,db,req}=f;assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));assert.notEqual(a.context,b.context);assert.equal(round(a).roundId,null);assert.equal(f.writes,0);
 const shared=crypto.randomUUID(),ca=create(a,'giveaway',plan('Saját A'),shared),cb=create(b,'giveaway',plan('Saját B'),shared);
 assert.equal((await req('a','c',ca)).status,403);assert.equal((await req('a','a',cb)).status,403);
 const ar=await data(await req('a','a',ca)),br=await data(await req('b','b',cb));assert.notEqual(ar.roundId,br.roundId);
 assert.equal((await req('a','a',ca)).status,409);
 const aa=await data(await req('a')),bb=await data(await req('b'));assert.equal(round(aa).status,'draft');assert.equal(round(bb).title,'Saját B');
 const reqOpen=crypto.randomUUID();await data(await req('a','a',transition(aa,'open','giveaway',reqOpen)));await data(await req('b','b',transition(bb,'open','giveaway',reqOpen)));
 assert.equal((await req('a','a',transition(aa,'open'))).status,409);
 for(const id of [ar.roundId,br.roundId])db.prepare("INSERT INTO community_entries VALUES(?,'123','own','waiting',?,?)").run(id,Date.now()-1,Date.now()-1);
 const ac=await data(await req('a')),bc=await data(await req('b'));assert.equal(round(ac).waitingCount,1);const closeReq=crypto.randomUUID();await data(await req('a','a',transition(ac,'close','giveaway',closeReq)));await data(await req('b','b',transition(bc,'close','giveaway',closeReq)));
 assert.equal(db.prepare('SELECT count(*) n FROM community_giveaway_snapshots WHERE eligible_count=1').get().n,2);assert.equal(db.prepare('SELECT count(*) n FROM community_draws').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM community_round_authoring_audit').get().n,6);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.doesNotMatch(JSON.stringify(ac),/SECRET|conn-a|channel_generation|participant_id/);
});
test('draft cancel never freezes giveaway, late membership and generation changes prevent mutation',async t=>{
 const f=await fixture(t),{db,req}=f;const a=await data(await req('a'));const d=await data(await req('a','a',create(a)));const current=await data(await req('a'));const cancel=transition(current,'cancel');f.race(()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='a'"));
 assert.equal((await req('a','a',cancel)).status,403);assert.equal(db.prepare('SELECT status FROM community_rounds WHERE id=?').get(d.roundId).status,'draft');db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-default' AND user_id='a'");
 const fresh=await data(await req('a'));await data(await req('a','a',transition(fresh,'cancel')));assert.equal(db.prepare('SELECT count(*) n FROM community_giveaway_snapshots').get().n,0);
 const next=await data(await req('a'));await data(await req('a','a',create(next)));const before=await data(await req('a'));db.exec("UPDATE twitch_managed_channel_generations SET generation='123456789012345678901234567890AB' WHERE site_id='site-default'".replace('AB','ab'));const changed=await data(await req('a'));assert.equal(round(changed).bindingCurrent,false);assert.equal(round(changed).actions.open,false);assert.equal((await req('a','a',transition(before,'open'))).status,409);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
