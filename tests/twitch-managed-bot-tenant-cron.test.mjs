import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {managedCronSites} from "../src/core/twitch-managed-bot-tenant-cron.ts";
import {managedTenantRuntimeAllowed,managedTenantOAuthRedirectConfigured} from "../src/core/twitch-managed-bot-tenant-policy.ts";

const enabled={SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"};
test("site policy fails closed; only explicitly registered secure exact callback origins",()=>{
 assert.equal(managedTenantRuntimeAllowed({},"site-default"),true);
 for(const flag of Object.keys(enabled))assert.equal(managedTenantRuntimeAllowed({...enabled,[flag]:"disabled"},"site-b"),false);
 assert.equal(managedTenantRuntimeAllowed(enabled,"site-b"),true);
 assert.equal(managedTenantRuntimeAllowed(enabled,"../site-b"),false);
 const e={...enabled,TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS:'["https://a.example.test/api/integrations/twitch/callback"]'};
 assert.equal(managedTenantOAuthRedirectConfigured(e,new Request("https://a.example.test/admin/chatbot")),true);
 for(const u of ["http://a.example.test","https://b.example.test","https://a.example.test:8443","https://a.example.test.evil.test"])assert.equal(managedTenantOAuthRedirectConfigured(e,new Request(u)),false);
});
test("timer tick rotates active unpaused sites, retention includes inactive sites in bounded batches",async t=>{
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec("CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT); CREATE TABLE twitch_managed_chatbot_timer_activations(site_id TEXT PRIMARY KEY,paused INTEGER); INSERT INTO sites VALUES ('site-default','active'),('site-a','active'),('site-b','active'),('site-c','archived'),('site-d','active'); INSERT INTO twitch_managed_chatbot_timer_activations VALUES ('site-default',0),('site-a',0),('site-b',1),('site-c',0)");
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...x){params=x;return this;},async first(){return stmt.get(...params)},async all(){return {results:stmt.all(...params)}}}}};
 const env={...enabled,DB};
 assert.deepEqual(await managedCronSites(env,"timers",0),["site-a"]);
 assert.deepEqual(await managedCronSites(env,"timers",60000),["site-default"]);
 assert.deepEqual(await managedCronSites(env,"timers",120000),["site-a"]);
 assert.deepEqual(await managedCronSites({...env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"disabled"},"timers",0),["site-default"]);
 assert.deepEqual(await managedCronSites(env,"retention",0),["site-a","site-b","site-c","site-d"]);
 assert.deepEqual(await managedCronSites(env,"retention",1800000),["site-default"]);
 assert.deepEqual(await managedCronSites(env,"timers",NaN),[]);
});
