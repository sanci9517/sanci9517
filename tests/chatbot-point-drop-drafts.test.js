import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validDropPlan,validDropAction,pointDropDraftCapability,readPointDropDrafts,mutatePointDropDraft} from '../src/core/community-point-drop-drafts.ts';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',now=Date.now();
const plan={title:'Ponteső',claimTrigger:'ponteso',amount:10,durationSeconds:120,maxClaims:20,audience:'viewer',scheduledAtMs:null};
test('virtual point-drop draft has bounded fixed plan and exact action, no launch/award/owner or provider input',()=>{
 assert.equal(validDropPlan(plan,now),true);
 assert.equal(validDropPlan({...plan,scheduledAtMs:Math.floor(now/60000)*60000+86400000},now),true);
 for(const bad of [{amount:0},{amount:101},{durationSeconds:59},{durationSeconds:601},{maxClaims:101},{audience:'everyone-paid'},{claimTrigger:'/ban'},{claimTrigger:'!ponteso'},{claimTrigger:'a'},{title:'{{secret}}'},{title:'a\n'},{scheduledAtMs:now-31000},{scheduledAtMs:now+604800001},{providerId:'secret'}])assert.equal(validDropPlan({...plan,...bad},now),false,JSON.stringify(bad));
 const a={operation:'create',dropId:id,expectedRevision:0,requestId,plan};assert.equal(validDropAction(a,now),true);
 for(const bad of [{operation:'open'},{operation:'award'},{expectedRevision:1},{dropId:'bad'},{owner:'other'}])assert.equal(validDropAction({...a,...bad},now),false);
 assert.equal(validDropAction({operation:'cancel',dropId:id,expectedRevision:1,requestId},now),true);
 assert.equal(validDropAction({operation:'cancel',dropId:id,expectedRevision:1,requestId,plan},now),false);
});
test('draft readiness absent does not read or write database',async()=>{
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not access');}}},actor={userId:'admin',sessionHash:'test'};
 assert.equal(pointDropDraftCapability(env,'site-default'),false);
 assert.deepEqual(await readPointDropDrafts(env,'site-default',actor),{code:'disabled'});
 assert.deepEqual(await mutatePointDropDraft(env,'site-default',actor,{operation:'create',dropId:id,expectedRevision:0,requestId,plan}),{code:'disabled'});
});
