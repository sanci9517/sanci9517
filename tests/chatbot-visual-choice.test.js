import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {validVisualChoicePlan,validVisualChoiceAction,projectVisualChoice,readVisualChoices,mutateVisualChoice} from '../src/core/community-visual-choice.ts';
import {communityVisualChoiceRoute} from '../src/routes/admin/community-visual-choice.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const path='/api/admin/community/visual-choice',plan={title:'Következő játék',options:['Fortnite','Hearthstone','Indie']},make=(args={})=>({action:'select',requestId:crypto.randomUUID(),plan,...args});
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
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
 db.exec(migration('0054_twitch_managed_bot_registration'));db.exec(migration('0115_community_visual_choice_audit'));
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_VISUAL_CHOICE_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_visual_choice_audit')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return communityVisualChoiceRoute(new Request(origin+path+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}

const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const authorized=(context,a)=>({confirm:true,context,...a});
test('visual choice accepts only bounded labels, no stake, seed, winner, points or arbitrary fields',async()=>{
 assert.ok(validVisualChoicePlan(plan));assert.ok(validVisualChoiceAction(make()));
 for(const bad of [{title:'{{secret}}'},{options:['same','SAME']},{options:['only']},{options:Array(13).fill('x')},{options:['A','x'.repeat(41)]},{wager:1},{reward:1},{seed:'x'},{selectedIndex:1}])assert.equal(validVisualChoicePlan({...plan,...bad}),false);
 for(const bad of [{seed:'x'},{selectedIndex:0},{requestId:'bad'},{action:'draw'},{target:'other'}])assert.equal(validVisualChoiceAction(make(bad)),false);
 const disabled={DB:{prepare(){throw Error('disabled cannot read');}}};assert.equal((await readVisualChoices(disabled,'site-default',{})).code,'disabled');assert.equal((await mutateVisualChoice(disabled,'site-default',{},make())).code,'disabled');
});
test('visual choice private exact authorization, unbiased replayable choice, idempotency and tenant isolation',async t=>{
 const f=await fixture(t),{env,db,req}=f;assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));assert.notEqual(a.context,b.context);assert.deepEqual(a.choices,[]);const shared=crypto.randomUUID();
 assert.equal((await req('a','c',authorized(a.context,make({requestId:shared})))).status,403);
 assert.equal((await req('a','a',authorized(b.context,make({requestId:shared})))).status,403);
 const ar=await data(await req('a','a',authorized(a.context,make({requestId:shared})))),br=await data(await req('b','b',authorized(b.context,make({requestId:shared,plan:{title:'Peer',options:['X','Y']}}))));
 assert.equal(ar.choice.requestId,br.choice.requestId);assert.equal(ar.choice.title,plan.title);assert.ok(plan.options[ar.choice.selectedIndex]);assert.notEqual(ar.choice.seed,br.choice.seed);assert.doesNotMatch(JSON.stringify(ar),/SECRET|conn-a|actor_id|channel_generation/);
 assert.equal((await req('a','a',authorized(a.context,make({requestId:shared})))).status,409);
 assert.deepEqual((await data(await req('a'))).choices,[ar.choice]);assert.deepEqual((await data(await req('b'))).choices,[br.choice]);
 const raw=db.prepare("SELECT * FROM community_visual_choice_audit WHERE site_id='site-default'").get();assert.deepEqual(await projectVisualChoice(raw,Date.now()),ar.choice);assert.equal(await projectVisualChoice({...raw,selected_index:(raw.selected_index+1)%3},Date.now()),null);
 assert.throws(()=>db.exec("UPDATE community_visual_choice_audit SET title='tamper'"),/visual_choice_immutable/);assert.throws(()=>db.exec("DELETE FROM community_visual_choice_audit"),/visual_choice_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('visual choice role/host/schema and current channel fence, bounded quota, no public or arbitrary input',async t=>{
 const f=await fixture(t),{db,req,env}=f;const a=await data(await req('a'));assert.equal((await req('a','b')).status,401);assert.equal((await req('a','a',undefined,{query:'?site=other'})).status,404);
 assert.equal((await req('a','a',authorized(a.context,make()),{origin:'https://b.test'})).status,403);
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await req('a','a',authorized(a.context,make()))).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 f.race(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'"));assert.equal((await req('a','a',authorized(a.context,make()))).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");
 assert.equal(db.prepare('SELECT count(*) n FROM community_visual_choice_audit').get().n,0);
 for(let i=0;i<5;i++)await data(await req('a','a',authorized(a.context,make())));assert.equal((await req('a','a',authorized(a.context,make()))).status,409);
 db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id='site-default'");assert.deepEqual((await data(await req('a'))).choices,[]);
 db.exec("DROP TRIGGER community_visual_choice_guard");db.exec("CREATE TRIGGER community_visual_choice_guard BEFORE INSERT ON community_visual_choice_audit BEGIN SELECT 1; END");assert.equal((await req('a','a')).status,503);
 env.CREATOR_VISUAL_CHOICE_READY='disabled';assert.equal((await req('a','a')).status,503);
});
