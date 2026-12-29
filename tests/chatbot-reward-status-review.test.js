import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context={window:{addEventListener(){}},document:{addEventListener(){}}};
vm.runInNewContext(readFileSync(new URL('../public/assets/admin-chatbot-reward-status.js',import.meta.url),'utf8'),context);
const review=context.window.SanciRewardStatusUI.review,now=Date.now(),base={source:'stored_managed_reward_status',liveProviderCheck:false,sampledAtMs:now,stage:'schema_ready',releaseKnown:true,storedActivation:{activationVersion:1,draftRevision:1,paused:false,viewerRewards:true,loyalty:true,boundCommandIds:['own'],binding:'matched'}};
test('exact own reward-status gate accepts only bounded stored proof and distinguishes gate-off',()=>{assert.equal(review(base,now),base);const off={...base,stage:'gate_off',storedActivation:{...base.storedActivation,binding:'unverified'}};assert.equal(review(off,now),off);assert.equal(review({...off,releaseKnown:false,storedActivation:null},now).releaseKnown,false);});
test('rejects live claims, wrong binding, unknown release with rows, stale sample, duplicate IDs and extra detail',()=>{for(const bad of [{...base,liveProviderCheck:true},{...base,stage:'gate_off'},{...base,releaseKnown:false},{...base,sampledAtMs:now-60001},{...base,storedActivation:{...base.storedActivation,paused:true}},{...base,storedActivation:{...base.storedActivation,boundCommandIds:['own','own']}},{...base,storedActivation:{...base.storedActivation,actor:'secret'}}])assert.equal(review(bad,now),null);});
