import test from 'node:test';
import assert from 'node:assert/strict';
import {previewTwitchStarter,SESSION_TRIGGERS} from '../public/admin-chatbot-presets.js';
import {compileDraft,syntheticIdentity,emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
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

test('BR02/03 full translated starter catalogue: all 25 templates compile and simulate; exact advanced search and isolation',()=>{
 for(const locale of ['hu','en']){
  const initial=raw(),p=previewTwitchStarter(initial,{pack:'all',locale});assert.equal(p.rows.length,25);assert.equal(p.ready,25);assert.equal(initial.commands.length,0);
  const commands=p.rows.map(r=>r.command);assert.ok(commands.every(c=>!c.enabled&&!c.publicListed&&c.pointsCost===0&&c.actionRef===null&&c.locale===locale));
  const draft={...initial,commands:commands.map(c=>({...c,enabled:true}))};
  const result=compileDraft(draft,syntheticIdentity('catalogue-'+locale),1);assert.ok(result.ok,JSON.stringify(result));assert.ok(result.draft.commands.every(c=>managedCommandSupported(c)));
  for(const {command,example} of p.rows){const input='!'+command.trigger+(example?' '+example.trim():''),sim=simulateDraft(draft,'catalogue-'+locale,1,input,[], 'live',Date.UTC(2026,11,28));assert.equal(sim.command?.status,'ready',input+JSON.stringify(sim));assert.ok(sim.command.intent.message.length>0);}
  for(const [text,live] of [['!game','offline'],['!title','unknown'],['!divide 10 0','live'],['!rng 100 1','live'],['!choose only-one','live'],['!countdown invalid','live']])assert.notEqual(simulateDraft(draft,'catalogue-'+locale,1,text,[],live,Date.UTC(2026,11,28)).command?.status,'ready',text);
  assert.equal(previewTwitchStarter(result.draft,{pack:'all',locale}).ready,0);
 }
 assert.equal(previewTwitchStarter(raw(),{pack:'tools',locale:'hu',query:'kerekites'}).rows[0].command.trigger,'round');
 assert.equal(previewTwitchStarter(raw(),{pack:'games',locale:'en',query:'random choice'}).rows[0].command.trigger,'choose');
 assert.equal(previewTwitchStarter(raw(),{pack:'stream',query:'divide'}).rows.length,0);
 for(const options of [{pack:'unknown'},{locale:'de'},{query:'a'.repeat(81)},{query:'a\u0000'},{extra:true}])assert.equal(previewTwitchStarter(raw(),options).ok,false);
 const occupied={...raw(),commands:[{id:'a',trigger:'title other',aliases:[],template:'PRIVATE TENANT'},{id:'b',trigger:'other',aliases:['KOCKA'],template:'PRIVATE TENANT'}]};const p=previewTwitchStarter(occupied,{pack:'all'});assert.equal(p.ready,23);assert.equal(p.rows.find(r=>r.command.trigger==='title').ready,false);assert.equal(p.rows.find(r=>r.command.trigger==='dice').ready,false);assert.doesNotMatch(JSON.stringify(p),/PRIVATE TENANT/);
 const capped={...raw(),commands:Array.from({length:199},(_,i)=>({id:'c'+i,trigger:'c'+i,template:'old'}))};assert.equal(previewTwitchStarter(capped,{pack:'all'}).ready,1);
});

test('session subset filters before capacity, preserves catalogue and reserves all references',()=>{
 const draft=raw();draft.commands=Array.from({length:195},(_,i)=>({id:'c'+i,trigger:'c'+i,template:'old'}));draft.flows=[{trigger:{reference:'starter-twitch-game'}}];const r=previewTwitchStarter(draft,{pack:'all',locale:'en',selectedTriggers:SESSION_TRIGGERS});assert.equal(r.ready,5);assert.deepEqual(r.rows.map(x=>x.command.trigger),SESSION_TRIGGERS);assert.equal(r.rows.find(x=>x.command.trigger==='game').command.id,'starter-twitch-game-2');assert.equal(previewTwitchStarter(draft,{pack:'all'}).ready,5);assert.equal(previewTwitchStarter(draft,{pack:'all',selectedTriggers:['game']}).ok,false);
});
