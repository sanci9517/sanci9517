import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createManagedBotOperatorGrantStore } from "../src/core/twitch-managed-bot-operator-store.ts";
import { prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant,renewManagedBotGrantAfter401 } from "../src/core/twitch-managed-bot-renewal.ts";
const migration=readFileSync(new URL("../scripts/pending/0055_twitch_managed_bot_operator_grant.sql",import.meta.url),"utf8");
const env={TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234"};
const now=Date.parse("2030-01-01T00:00:00Z");
const scopes=["user:read:chat","user:write:chat","user:bot"];
const validation={client_id:"testclient",user_id:"1234567",login:"sanci_bot",scopes,expires_in:7200};
function fakeDB(sqlite){
  return {prepare(sql){
    const statement=sqlite.prepare(sql);
    const query=(args)=>({first:async()=>statement.get(...args)??null,run:async()=>({success:true,meta:{changes:Number(statement.run(...args).changes)}})});
    return {...query([]),bind:(...args)=>query(args)};
  }};
}
function setup(){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(migration);sqlite.exec(migration);
  const store=createManagedBotOperatorGrantStore(fakeDB(sqlite));
  return {sqlite,store};
}
async function seed(){
  const {sqlite,store}=setup();const initial=await prepareInitialManagedBotGrant(env,"old_access","old_refresh",async()=>Response.json(validation),now);
  assert.equal(initial.code,"prepared");assert.equal(await store.read(),null);
  assert.equal(await store.compareAndSwap(null,initial.row),true);assert.equal(await store.compareAndSwap(null,initial.row),false);
  return {sqlite,store,initial:initial.row};
}
test("0055 candidate is empty, idempotent and strictly singleton; no tenant table or raw token",async()=>{
  const {sqlite,store,initial}=await seed();
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM twitch_managed_bot_operator_grant").get().n,1);
  assert.deepEqual({...await store.read()},{...initial});
  assert.throws(()=>sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET id=2"));
  assert.throws(()=>sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='active'"));
  assert.throws(()=>sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET revision=0"));
  assert.throws(()=>sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET next_validation_due_at=expires_at"));
  assert.doesNotMatch(JSON.stringify(sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_grant").get()),/old_(access|refresh)|test_secret/);
  assert.deepEqual(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name),["twitch_managed_bot_operator_grant"]);
});
test("singleton CAS rejects stale revisions, same generation key changes and refresh rollback",async()=>{
  const {store,initial}=await seed();
  assert.equal(await store.compareAndSwap(0,{...initial,revision:1,status:"refreshing"}),false);
  assert.equal(await store.compareAndSwap(1,{...initial,revision:2,status:"ready"}),false);
  assert.equal(await store.compareAndSwap(1,{...initial,revision:2,status:"refreshing",ciphertext:"wrong"}),false);
  assert.equal(await store.compareAndSwap(1,{...initial,revision:2,status:"refreshing",clientId:"other"}),false);
  const claimed={...initial,revision:2,status:"refreshing"};
  assert.equal(await store.compareAndSwap(1,claimed),true);
  assert.equal(await store.compareAndSwap(1,claimed),false);
  assert.equal(await store.compareAndSwap(2,{...claimed,revision:3,status:"ready"}),false);
  assert.equal(await store.compareAndSwap(2,{...claimed,revision:3,status:"uncertain"}),true);
  assert.equal(await store.compareAndSwap(3,{...claimed,revision:4,status:"refreshing"}),false);
  const current=await store.read();assert.equal(current.status,"uncertain");
  const next=await prepareReplacementManagedBotGrant(env,current,"new_access","new_refresh",async()=>Response.json(validation),now+1000);
  assert.equal(next.code,"prepared");
  assert.equal(await store.compareAndSwap(current.revision,next.row),true);
  assert.equal((await store.read()).generation,2);
});
test("real SQLite fenced renewal persists rotated pair and invalidates concurrent old generation",async()=>{
  const {store}=await seed();const calls=[];
  const fetcher=async(url,options)=>{
    calls.push(options.method);
    if(options.method==="POST"){
      assert.equal((await store.read()).status,"refreshing");
      return Response.json({access_token:"new_access",refresh_token:"new_refresh",expires_in:3600,scope:scopes,token_type:"bearer"});
    }
    return Response.json(validation);
  };
  const result=await renewManagedBotGrantAfter401(env,store,1,fetcher,now+1000);
  assert.equal(result.code,"renewed");assert.deepEqual(calls,["POST","GET"]);
  const row=await store.read();assert.equal(row.generation,2);assert.equal(row.revision,3);assert.equal(row.status,"ready");
  assert.equal((await renewManagedBotGrantAfter401(env,store,1,fetcher,now+2000)).code,"generation_changed");
  assert.deepEqual(calls,["POST","GET"]);
});
