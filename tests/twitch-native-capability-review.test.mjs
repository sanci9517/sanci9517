import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeTwitchNativeCapabilityReview as review} from '../src/core/twitch-native-capability-review.ts';
const flags=Object.fromEntries(['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY'].map(x=>[x,'enabled']));
const A=['user:read:subscriptions','user:manage:blocked_users'],B=['channel:manage:videos','user:manage:chat_color'];
const bflags={...flags,TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:'disabled',TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY:'disabled'};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/twitch-native-capability-review.json',import.meta.url),'utf8'));
test('P1.3 exact narrow capability fixture shared by authenticated browser and authoritative stage projection',()=>{
 assert.deepEqual(fixture,{A:review(flags,'site-default',true,A,[A[0]]),B:review(bflags,'site-other',true,B,[B[0]]),Aungranted:review(flags,'site-default',false,A,[]),Bungranted:review(bflags,'site-other',false,B,[])});
 const by=(f,id)=>f.rows.find(r=>r.id===id);
 assert.equal(by(fixture.A,'account-block').scopeStatus,'unconfirmed');assert.equal(by(fixture.B,'vod-delete').state,'eligible');assert.equal(by(fixture.B,'extension-write').stageEnabled,false);assert.equal(by(fixture.B,'extension-analytics').stageEnabled,false);assert.equal(by(fixture.A,'extension-analytics').coverage,'F');assert.equal(by(fixture.B,'conduits').coverage,'K');
 for(const f of Object.values(fixture))for(const r of f.rows)assert.equal(r.providerAvailability,r.coverage==='K'?'excluded':'unknown');
 assert.equal(by(fixture.Aungranted,'extension-active').state,'blocked');
 const noStage=review({...flags,TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'disabled'},'site-other',true,['channel:manage:videos'],['channel:manage:videos']);assert.ok(noStage.rows.filter(r=>!['read','moderation'].includes(r.stage)).every(r=>r.state==='blocked'));
 const alternatives=review(flags,'site-other',true,['channel:manage:guest_star'],['channel:manage:guest_star']);assert.equal(by(alternatives,'guest-read').state,'eligible');assert.equal(by(alternatives,'guest-write').state,'eligible');
});
