import test from "node:test";
import assert from "node:assert/strict";
import { runScheduledManagedOperatorMaintenance } from "../src/core/twitch-managed-bot-maintenance-runner.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const base={TWITCH_MANAGED_BOT_MAINTENANCE_READY:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_CLIENT_ID:"testclient",TWITCH_CLIENT_SECRET:"test_secret",TWITCH_MANAGED_BOT_USER_ID:"1234567",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234"};
test("managed operator scheduling reuses five-minute slots and never reads D1 or provider unless all gates enabled",async()=>{
  let reads=0,provider=0;
  const DB={prepare(sql){assert.match(sql,/SELECT .*twitch_managed_bot_operator_grant/);reads++;return {first:async()=>null};}};
  const fetcher=async()=>{provider++;throw Error("unexpected provider");};
  for(const flags of [{TWITCH_MANAGED_BOT_MAINTENANCE_READY:undefined,TWITCH_MANAGED_BOT_ENABLED:"enabled"},{TWITCH_MANAGED_BOT_MAINTENANCE_READY:"true"},{TWITCH_MANAGED_BOT_SCHEMA_READY:"true"},{TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"env"}])assert.equal(await runScheduledManagedOperatorMaintenance({...base,...flags,DB},now,fetcher,now),"skipped");
  for(const time of [now+60000,now+240000,NaN,-1])assert.equal(await runScheduledManagedOperatorMaintenance({...base,DB},time,fetcher,now),"skipped");
  assert.equal(reads,0);assert.equal(provider,0);
  assert.equal(await runScheduledManagedOperatorMaintenance({...base,DB},now,fetcher,now+15000),"missing_grant");
  assert.equal(reads,1);assert.equal(provider,0);
});
