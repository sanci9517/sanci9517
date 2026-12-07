import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('0054, 0055, 0056, 0057, 0058, 0059, 0060 and 0061 stay exact hash-pinned applied manual and absent from review/automatic chains',()=>{
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 const names=['0054_twitch_managed_bot_registration.sql','0055_twitch_managed_bot_operator_grant.sql','0056_twitch_managed_bot_operator_oauth.sql','0057_twitch_managed_bot_registration_correlation.sql','0058_twitch_managed_chatbot_commands.sql','0059_twitch_managed_chatbot_timers.sql','0060_twitch_managed_registration_recovery.sql','0061_twitch_managed_registration_paired_recovery.sql'];
 assert.deepEqual(review,[]);
 const entries=manual.filter(x=>names.includes(x.name));assert.deepEqual(entries.map(x=>x.name),names);
 for(const entry of entries){
  assert.equal(entry.path,'scripts/pending/'+entry.name);
  assert.equal(entry.sha256,createHash('sha256').update(read(entry.path)).digest('hex'));
  assert.ok(!review.some(e=>e.name===entry.name));
  assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(entry.name));
 }
});
