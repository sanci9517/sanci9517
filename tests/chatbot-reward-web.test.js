import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validRewardWebAction,rewardWebReady,readRewardWebPublic,mutateRewardWeb} from '../src/core/community-reward-web.ts';
const requestId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
test('exact explicit reward web disclosure and revision compare, no redemption or payment',async()=>{
 const show={operation:'publish',rewardId:'coffee',expectedRevision:2,expectedGrantVersion:0,expectedActivationVersion:5,expectedActivationDraftRevision:8,showDescription:false,requestId};
 assert.ok(validRewardWebAction(show));
 for(const bad of [{rewardId:'a/b'},{expectedRevision:0},{expectedGrantVersion:20},{expectedActivationVersion:0},{showDescription:'true'},{userId:'123'},{cost:10},{description:'secret'}])assert.equal(validRewardWebAction({...show,...bad}),false,JSON.stringify(bad));
 assert.ok(validRewardWebAction({operation:'revoke',rewardId:'coffee',expectedRevision:2,expectedGrantVersion:19,requestId}));assert.equal(validRewardWebAction({operation:'revoke',rewardId:'coffee',expectedRevision:2,expectedGrantVersion:0,requestId}),false);
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.equal(rewardWebReady(env,'site-default'),false);assert.equal(await readRewardWebPublic(env,'site-default'),null);assert.deepEqual(await mutateRewardWeb(env,'site-default',{userId:'admin',sessionHash:'test'},show),{code:'disabled'});
});
