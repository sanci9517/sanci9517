import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validPointDropChatAction,pointDropChatControlReady,mutatePointDropChatControl} from '../src/core/community-point-drop-chat-controls.ts';
const uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',draftId='cccccccc-cccc-cccc-cccc-cccccccccccc';
test('exact explicit point-drop chat control target, action role and independent flag',async()=>{
 const arm={operation:'arm',controlId:uuid,requestId,draftId,expectedDraftRevision:1,expectedActivationVersion:2,expectedActivationDraftRevision:3,expectedPrefix:'!',startTrigger:'dropstart',stopTrigger:'dropstop',moderators:true};
 assert.ok(validPointDropChatAction(arm));
 for(const bad of [{draftId:'bad'},{expectedDraftRevision:0},{expectedActivationVersion:0},{expectedPrefix:'aa'},{startTrigger:'dropstop'},{stopTrigger:'x y'},{moderators:'true'},{amount:100},{actorId:'100'}])assert.equal(validPointDropChatAction({...arm,...bad}),false,JSON.stringify(bad));
 assert.ok(validPointDropChatAction({operation:'revoke',controlId:uuid,requestId}));assert.equal(validPointDropChatAction({operation:'revoke',controlId:uuid,requestId,amount:1}),false);
 const env={CREATOR_POINT_DROP_DRAFT_READY:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.equal(pointDropChatControlReady(env,'site-default'),false);assert.deepEqual(await mutatePointDropChatControl(env,'site-default',{userId:'admin',sessionHash:'test'},arm),{code:'disabled'});
});
