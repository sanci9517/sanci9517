import {communityGiveawayOverlayRoute} from "../src/routes/admin/community-giveaway-overlay.ts";
import {readGiveawayOverlay} from "../src/core/community-giveaway-public.ts";
import {communityGiveawayPublicRoute} from "../src/routes/admin/community-giveaway-public.ts";
import {readGiveawayPublic,readGiveawayPublicAdmin,validGiveawayPublicAction} from "../src/core/community-giveaway-public.ts";
import {communityGiveawayDrawRoute} from "../src/routes/admin/community-giveaway-draw.ts";
import {readManagedGiveawayDraw,mutateManagedGiveawayDraw,validManagedGiveawayDrawAction} from "../src/core/community-giveaway-draw.ts";
import {auditedDrawIndex} from "../src/core/community-participation.ts";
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
 for(const n of ['0054_twitch_managed_bot_registration','0041_community_participation','0042_twitch_eventsub_delivery_log','0047_community_chatbot','0106_community_round_authoring_audit','0107_community_giveaway_managed_draws','0108_community_giveaway_public_grants','0109_community_giveaway_overlay_grants'])db.exec(migration(n));
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_COMMUNITY_ROUND_AUTHORING_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY:'enabled',CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',COMMUNITY_GIVEAWAYS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_round_authoring_audit')||sql.startsWith('INSERT INTO community_giveaway_managed_draws')||sql.startsWith('INSERT INTO community_giveaway_public_grants')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return (options.overlay?communityGiveawayOverlayRoute:options.public?communityGiveawayPublicRoute:options.draw?communityGiveawayDrawRoute:communityRoundAuthoringRoute)(new Request(origin+(options.overlay?"/api/admin/community/giveaway-overlay":options.public?"/api/admin/community/giveaway-public":options.draw?"/api/admin/community/giveaway-draw":path)+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}

const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const round=(v,kind='giveaway')=>v.rounds.find(x=>x.kind===kind);
const plan=(title='Saját')=>({title,rules:'Ingyenes, mindenki számára nyitott',capacity:500,requiredRole:'all',deadlineAtMs:Date.now()+60000});
const create=(d,kind='giveaway',p=plan(),requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'create',kind,expectedVersion:round(d,kind).version,requestId,plan:p});
const transition=(d,action,kind='giveaway',requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action,kind,roundId:round(d,kind).roundId,expectedVersion:round(d,kind).version,requestId});

const drawOpt={draw:true};
const select=(d,requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'draw',roundId:d.target.roundId,expectedVersion:d.target.version,requestId});
async function closed(f,host,entries=3){const d=await data(await f.req(host));const c=await data(await f.req(host,host,create(d)));await data(await f.req(host,host,transition(await data(await f.req(host)),'open')));for(let i=0;i<entries;i++)f.db.prepare("INSERT INTO community_entries VALUES(?,?,?,'waiting',?,?)").run(c.roundId,String(100+i),'viewer'+i,Date.now()-1,Date.now()-1);await data(await f.req(host,host,transition(await data(await f.req(host)),'close')));return c.roundId;}

const pub={public:true},scope={hostSiteId:'site-default',hostname:'a.test',requiresVerifiedDomain:true};
const show=(d,requestId=crypto.randomUUID())=>({confirm:true,context:d.context,action:'show',roundId:d.target.roundId,drawNumber:d.target.drawNumber,expectedVersion:d.target.version,expectedGrantVersion:d.grant?.version??0,requestId});
const revoke=d=>({confirm:true,context:d.context,action:'revoke',expectedGrantVersion:d.grant.version,requestId:crypto.randomUUID()});
async function draw(f,host){const d=await data(await f.req(host,host,undefined,drawOpt));return data(await f.req(host,host,select(d),drawOpt));}
test('anonymous grant exact action excludes winner identity and inactive flag does not read',async()=>{
 const a={action:'show',roundId:crypto.randomUUID(),drawNumber:1,expectedVersion:'0'.repeat(64),expectedGrantVersion:0,requestId:crypto.randomUUID()};assert.ok(validGiveawayPublicAction(a));assert.equal(validGiveawayPublicAction({...a,login:'viewer'}),false);assert.equal(validGiveawayPublicAction({...a,action:'publishWinner'}),false);
 const env={DB:{prepare(){throw Error('disabled');}}};assert.equal(await readGiveawayPublic(env,'site-default',scope),null);assert.equal((await readGiveawayPublicAdmin(env,'site-default',{})).code,'disabled');
});
test('public anonymous giveaway result independently authorized, latest draw only, revoke and expiry, canonical name unexposed',async t=>{
 const f=await fixture(t),{env,db,req}=f;await closed(f,'a');await closed(f,'b');await draw(f,'a');await draw(f,'b');
 const a=await data(await req('a','a',undefined,pub)),b=await data(await req('b','b',undefined,pub));assert.notEqual(a.context,b.context);assert.equal(a.grant,null);assert.equal(await readGiveawayPublic(env,'site-default',scope),null);
 assert.equal((await req('a','a',show(b),pub)).status,403);const shared=crypto.randomUUID();await data(await req('a','a',show(a,shared),pub));const p=await readGiveawayPublic(env,'site-default',scope);assert.equal(p.drawNumber,1);assert.equal(p.eligibleCount,3);assert.equal(p.remainingCount,2);assert.doesNotMatch(JSON.stringify(p),/viewer|login|seed|drawId|roundId/);assert.equal(await readGiveawayPublic(env,'site-other',{...scope,hostSiteId:'site-other',hostname:'b.test'}),null);
 await data(await req('b','b',show(b,shared),pub));assert.equal((await readGiveawayPublic(env,'site-other',{...scope,hostSiteId:'site-other',hostname:'b.test'})).drawNumber,1);
 await draw(f,'a');assert.equal(await readGiveawayPublic(env,'site-default',scope),null);const a2=await data(await req('a','a',undefined,pub));assert.equal(a2.grant.visible,false);assert.equal(a2.target.drawNumber,2);await data(await req('a','a',show(a2),pub));assert.equal((await readGiveawayPublic(env,'site-default',scope)).drawNumber,2);
 const a3=await data(await req('a','a',undefined,pub));assert.equal(await readGiveawayPublic(env,'site-default',scope,a3.grant.expiresAtMs),null);db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'");assert.equal(await readGiveawayPublic(env,'site-default',scope),null);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");
 await data(await req('a','a',revoke(a3),pub));assert.equal(await readGiveawayPublic(env,'site-default',scope),null);assert.equal((await req('a','a',revoke(a3),pub)).status,409);
 assert.equal(db.prepare('SELECT count(*) n FROM community_draws WHERE published_at IS NOT NULL').get().n,0);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('anonymous OBS grant independent of public result; revoke, redraw and no winner name',async t=>{
 const f=await fixture(t),{env,db,req}=f,obs={overlay:true};await closed(f,'a');await draw(f,'a');const a=await data(await req('a','a',undefined,obs)),b=await data(await req('a','a',undefined,pub));assert.notEqual(a.context,b.context);assert.equal(await readGiveawayOverlay(env,'site-default'),null);
 assert.equal((await req('a','a',show(b),obs)).status,403);await data(await req('a','a',show(a),obs));const o=await readGiveawayOverlay(env,'site-default');assert.equal(o.drawNumber,1);assert.equal(await readGiveawayPublic(env,'site-default',scope),null);assert.equal(await readGiveawayOverlay(env,'site-other'),null);assert.doesNotMatch(JSON.stringify(o),/viewer|login|seed|drawId|roundId/);
 await data(await req('a','a',show(b),pub));const aa=await data(await req('a','a',undefined,obs));await data(await req('a','a',revoke(aa),obs));assert.equal(await readGiveawayOverlay(env,'site-default'),null);assert.equal((await readGiveawayPublic(env,'site-default',scope)).drawNumber,1);await draw(f,'a');assert.equal(await readGiveawayPublic(env,'site-default',scope),null);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
