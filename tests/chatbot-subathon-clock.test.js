import test from 'node:test';
import assert from 'node:assert/strict';
import {validSubathonClock,validSubathonOperation,projectSubathonClock,nextSubathonClock} from '../src/core/community-subathon-clock.ts';
const start=(expectedVersion=0)=>({action:'start',expectedVersion,initialSeconds:120,capSeconds:180});
const op=(action,expectedVersion)=>({action,expectedVersion});
test('private subathon clock persists pause, resume, reload, expiry and restart',()=>{
 const t=1000000,one=nextSubathonClock(null,start(),t);assert.ok(validSubathonClock(one));assert.equal(one.deadlineMs,t+120000);
 const two=nextSubathonClock(one,op('pause',1),t+22500);assert.equal(two.remainingMs,97500);
 assert.deepEqual(projectSubathonClock(two,t+987654),{version:2,state:'paused',remainingMs:97500,capMs:180000,allocatedMs:120000,serverNowMs:t+987654});
 const three=nextSubathonClock(two,op('resume',2),t+987654);assert.equal(three.deadlineMs,t+987654+97500);
 const saved=JSON.parse(JSON.stringify(three));assert.deepEqual(projectSubathonClock(saved,three.deadlineMs),{version:3,state:'ended',remainingMs:0,capMs:180000,allocatedMs:120000,serverNowMs:three.deadlineMs});
 assert.equal(nextSubathonClock(three,op('pause',3),three.deadlineMs+1),null);assert.ok(nextSubathonClock(three,start(3),three.deadlineMs+1));
});
test('hard cumulative cap, manual correction, no stale version or budget recovery',()=>{
 const t=1000,one=nextSubathonClock(null,start(),t);assert.equal(nextSubathonClock(one,start(1),t+20),null);
 const two=nextSubathonClock(one,{action:'adjust',expectedVersion:1,deltaSeconds:3600},t+1000);
 assert.equal(two.remainingMs,179000);assert.equal(two.allocatedMs,180000);
 assert.equal(nextSubathonClock(two,{action:'adjust',expectedVersion:2,deltaSeconds:1},t+20000),null);
 assert.equal(nextSubathonClock(two,{action:'adjust',expectedVersion:1,deltaSeconds:-1},t+1001),null);
 const down=nextSubathonClock(two,{action:'adjust',expectedVersion:2,deltaSeconds:-1},t+1100);assert.equal(down.allocatedMs,180000);assert.equal(nextSubathonClock(down,{action:'adjust',expectedVersion:3,deltaSeconds:10},t+1100),null);
 const ended=nextSubathonClock(down,{action:'adjust',expectedVersion:3,deltaSeconds:-3600},t+1200);
 assert.equal(ended.state,'ended');assert.equal(ended.remainingMs,0);assert.equal(ended.deadlineMs,null);assert.equal(ended.allocatedMs,180000);
 assert.equal(nextSubathonClock(ended,op('resume',4),t+1201),null);
});
test('rejects forged fields, backward clocks, invalid states, overflow and client-supplied result',()=>{
 for(const a of [{...start(),providerEvent:'channel.subscribe'},{...start(),capSeconds:604801},{...start(),initialSeconds:1},{...start(),initialSeconds:Infinity},{action:'adjust',expectedVersion:2,deltaSeconds:0},{action:'adjust',expectedVersion:2,deltaSeconds:1.5},{action:'pause',expectedVersion:2,remainingMs:0},{action:'pause',expectedVersion:-1}])assert.equal(validSubathonOperation(a),false);
 const s=nextSubathonClock(null,start(),1000);
 for(const bad of [{...s,deadlineMs:s.deadlineMs+1},{...s,state:'paused'},{...s,remainingMs:5e9},{...s,allocatedMs:1000},{...s,version:0},{...s,recordedAtMs:-1}])assert.equal(validSubathonClock(bad),false);
 assert.equal(projectSubathonClock(s,999),null);assert.equal(nextSubathonClock(s,op('end',1),999),null);assert.equal(nextSubathonClock(null,start(),Number.MAX_SAFE_INTEGER),null);
});
