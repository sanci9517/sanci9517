import test from 'node:test';
import assert from 'node:assert/strict';
import {previewTwitchStarter} from '../public/admin-chatbot-presets.js';
import {compileDraft,syntheticIdentity,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {managedCommandSupported} from '../src/core/twitch-managed-bot-command-activation.ts';
const raw=()=>structuredClone(emptyDraft);
test('INT-011 Twitch starter factory: compiler-safe disabled copies, cross-tenant collision and exact verified variables',()=>{
 const a={...raw(),commands:[{id:'same-id',trigger:'custom',aliases:['MENETREND'],template:'A private',category:'A private',enabled:true}],timers:[{id:'dangling',rotation:{items:[{kind:'command',value:'starter-twitch-uptime'}]}}]},b={...raw(),commands:[{id:'same-id',trigger:'other',template:'B private',enabled:true}],prefix:'?'};
 const beforeA=structuredClone(a),beforeB=structuredClone(b),pa=previewTwitchStarter(a),pb=previewTwitchStarter(b);
 assert.equal(pa.ready,4);assert.equal(pb.ready,5);assert.match(pa.rows[1].reason,/!menetrend/);assert.equal(pa.rows[0].command.id,'starter-twitch-uptime-2');assert.deepEqual(a,beforeA);assert.deepEqual(b,beforeB);
 assert.doesNotMatch(JSON.stringify(pa),/A private|B private|same-id/);assert.doesNotMatch(JSON.stringify(pb),/A private|B private|same-id/);
 for(const [draft,p,site] of [[a,pa,'site-a'],[b,pb,'site-b']]){
  const added=p.rows.filter(r=>r.ready).map(r=>r.command);assert.ok(added.every(c=>c.enabled===false&&c.pointsCost===0&&c.actionRef===null));
  const result=compileDraft({...draft,timers:[],commands:[...draft.commands,...added]},syntheticIdentity(site),1);assert.ok(result.ok,JSON.stringify(result));
  assert.ok(result.draft.commands.slice(1).every(c=>managedCommandSupported({...c,enabled:true})));
  assert.equal(added.find(c=>c.trigger==='uptime').availability,'live');assert.match(added.find(c=>c.trigger==='social').template,/\{\{site.url\}\}/);assert.ok(added.every(c=>!c.template.includes('http')));
  const again=previewTwitchStarter(result.draft);assert.ok(again.ok);assert.equal(again.ready,0);
 }
 pa.rows[0].command.template='changed local';pa.rows[2].command.aliases.push('new');assert.notEqual(previewTwitchStarter(raw()).rows[0].command.template,'changed local');assert.deepEqual(previewTwitchStarter(raw()).rows[2].command.aliases,['kozosseg']);
});
test('INT-011 starter factory validates both alias and command collisions and bounded capacity',()=>{
 const full={...raw(),commands:Array.from({length:199},(_,i)=>({id:'c'+i,trigger:'c'+i,template:'old'}))},p=previewTwitchStarter(full);assert.equal(p.ready,1);assert.equal(p.skipped,4);
 const duplicate={...raw(),commands:[{id:'same',trigger:'alpha',aliases:['ALPHA'],template:'old'}]};assert.equal(previewTwitchStarter(duplicate).ok,false);
 assert.equal(previewTwitchStarter({...raw(),prefix:['!']}).ok,false);assert.equal(previewTwitchStarter({...raw(),oversized:'x'.repeat(65520)}).ready,0);
 for(const name of ['social','kozosseg']){const p=previewTwitchStarter({...raw(),commands:[{id:'other',trigger:name,template:'own'}]});assert.equal(p.ready,4);assert.match(p.rows[2].reason,/Ütköző/);}
});
