import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validRewardCoverAction,rewardCoverReady,readRewardCoverObject,rewardCoverAvailability,mutateRewardCover} from '../src/core/community-reward-web-cover.ts';
const uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
test('exact own asset and publication revision cover disclosure, no direct URL and independent readiness',async()=>{
 const bind={operation:'bind',rewardId:'coffee',expectedRevision:2,expectedGrantVersion:1,expectedCoverVersion:0,expectedActivationVersion:5,expectedActivationDraftRevision:8,assetId:uuid,requestId};
 assert.ok(validRewardCoverAction(bind));for(const bad of [{assetId:'https://example.test/a.jpg'},{expectedRevision:0},{expectedGrantVersion:0},{expectedCoverVersion:19},{expectedActivationVersion:0},{url:'http://example.test'},{objectKey:'private'}])assert.equal(validRewardCoverAction({...bind,...bad}),false,JSON.stringify(bad));
 assert.ok(validRewardCoverAction({operation:'revoke',rewardId:'coffee',expectedRevision:2,expectedGrantVersion:1,expectedCoverVersion:19,requestId}));
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.equal(rewardCoverReady(env,'site-default'),false);assert.equal(await readRewardCoverObject(env,'site-default','coffee'),null);assert.equal((await rewardCoverAvailability(env,'site-default',[{rewardId:'coffee'}])).size,0);
 assert.deepEqual(await mutateRewardCover(env,'site-default',{userId:'admin',sessionHash:'test'},bind),{code:'disabled'});
});
