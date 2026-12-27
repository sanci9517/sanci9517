import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validDropSessionAction,pointDropRuntimeReady,mutatePointDropSession,readPointDropOverlay,readPointDropPublic} from '../src/core/community-point-drop-runtime.ts';
const uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',draftId='cccccccc-cccc-cccc-cccc-cccccccccccc';
test('point drop launch binds exact draft and active activation/prefix, stop binds one version, no amount or viewer target',async()=>{
 const launch={operation:'launch',sessionId:uuid,requestId,draftId,expectedDraftRevision:1,expectedActivationVersion:2,expectedActivationDraftRevision:3,expectedPrefix:'!'};
 assert.equal(validDropSessionAction(launch),true);
 for(const bad of [{draftId:'bad'},{expectedDraftRevision:0},{expectedActivationVersion:-1},{expectedActivationDraftRevision:0},{expectedPrefix:'aa'},{amount:100},{userId:'123'},{operation:'award'}])assert.equal(validDropSessionAction({...launch,...bad}),false,JSON.stringify(bad));
 const stop={operation:'stop',sessionId:uuid,requestId,expectedSessionRevision:1};assert.equal(validDropSessionAction(stop),true);assert.equal(validDropSessionAction({...stop,expectedSessionRevision:2}),false);
 const env={CREATOR_POINT_DROP_DRAFT_READY:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.equal(pointDropRuntimeReady(env,'site-default'),false);assert.deepEqual(await mutatePointDropSession(env,'site-default',{userId:'admin',sessionHash:'test'},launch),{code:'disabled'});
});

test("OBS consent requires exact session action, no user supplied publication data, independent readiness",async()=>{
 const show={operation:'showOverlay',sessionId:uuid,requestId,expectedSessionRevision:1};
 assert.ok(validDropSessionAction(show));assert.equal(validDropSessionAction({...show,expectedSessionRevision:2}),false);
 assert.ok(validDropSessionAction({...show,operation:'hideOverlay',expectedSessionRevision:2}));
 for(const extra of [{userId:'123'},{public:true},{title:'secret'},{expectedSessionRevision:0}])assert.equal(validDropSessionAction({...show,...extra}),false);
 const env={CREATOR_POINT_DROP_DRAFT_READY:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.deepEqual(await mutatePointDropSession(env,'site-default',{userId:'admin',sessionHash:'test'},show),{code:'disabled'});
 assert.equal(await readPointDropOverlay(env,'site-default'),null);
});

test("public consent is separately explicit and defaults to no public projection",async()=>{
 const show={operation:'showPublic',sessionId:uuid,requestId,expectedSessionRevision:1};
 assert.ok(validDropSessionAction(show));assert.equal(validDropSessionAction({...show,expectedSessionRevision:2}),false);
 assert.ok(validDropSessionAction({...show,operation:'hidePublic',expectedSessionRevision:2}));
 for(const extra of [{userId:'123'},{public:true},{title:'secret'},{expectedSessionRevision:0}])assert.equal(validDropSessionAction({...show,...extra}),false);
 const env={CREATOR_POINT_DROP_DRAFT_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read');}}};
 assert.deepEqual(await mutatePointDropSession(env,'site-default',{userId:'admin',sessionHash:'test'},show),{code:'disabled'});
 assert.equal(await readPointDropPublic(env,'site-default'),null);
});
