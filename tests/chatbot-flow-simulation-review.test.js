import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
const window={};runInNewContext(readFileSync(new URL('../public/admin-chatbot-simulator.js',import.meta.url),'utf8'),{window});const {reviewFlowResults,describeIntent}=window.ChatbotFlowSimulationReview;
const flow=(id,kind,action,enabled=false)=>({schemaVersion:1,id,enabled,trigger:{kind},entry:'act',nodes:[{id:'act',kind:'action',action}],edges:[]});
const draft={...structuredClone(emptyDraft),flows:[
 flow('follow','channel.follow',{kind:'chat.reply',text:'Szia {{user.display_name}} <img>'}),
 flow('live','stream.online',{kind:'chat.reply',text:'Adás indul!'}),
 flow('not-literal','stream.offline',{kind:'overlay.emit',overlayId:'main',event:'offline',text:'End'}),
 flow('raid','channel.raid',{kind:'chat.reply',text:'Raid {{event.viewer_count}}!'}),
 flow('notify','admin.manual',{kind:'admin.notify',text:'Minta'}),
 flow('announce','admin.manual',{kind:'chat.announcement',color:'blue',text:'Bejelentés'}),
 flow('shout','admin.manual',{kind:'twitch.shoutout',target:{literal:'999'}}),
 flow('counter','admin.manual',{kind:'counter.increment',counterId:'fixture',delta:7}),
 flow('credit','admin.manual',{kind:'loyalty.credit',delta:4}),
 flow('queue','community.queue.join',{kind:'community.join',queueId:'fixture'}),
 {schemaVersion:1,id:'delay',enabled:false,trigger:{kind:'admin.manual'},entry:'wait',nodes:[{id:'wait',kind:'delay',seconds:2}],edges:[]}
]};
const result=(site='site-default')=>simulateDraft(draft,site,2,'!hello',['moderator'],'live',1700000000000);
const clone=v=>JSON.parse(JSON.stringify(v));
test('P1.4 actual authoritative synthetic plans and source families are bound to each exact draft ID, typed node and non-executable intent',()=>{
 for(const [site,primary] of [['site-default',true],['site-other',false]]){
  const r=result(site);assert.ok(r.ok);const rows=reviewFlowResults(draft,r,1,primary);assert.ok(rows);assert.equal(rows.length,11);const by=id=>rows.find(x=>x.id===id);
  assert.equal(by('follow').source.privatePath,primary?'first_site_provider':'provider_first_site_only');assert.equal(by('follow').source.managedObsSource,true);
  assert.equal(by('live').source.managedNativeStream,'literal_shape');assert.equal(by('not-literal').source.managedNativeStream,'unsupported_shape');assert.equal(by('live').source.managedObsSource,false);
  assert.equal(by('raid').plan.status,'blocked');assert.equal(by('raid').plan.trace[0].reason,'ACTION_INPUT_UNAVAILABLE');
  assert.match(describeIntent(by('follow').plan.intents[0],by('follow').flow.nodes[0]),/TesztNéző <img>/);
  assert.match(describeIntent(by('delay').plan.intents[0],by('delay').flow.nodes[0]),/2 mp/);
  assert.ok(rows.every(row=>row.plan.intents.every(i=>i.executable===false)));
  for(const name of ['notify','announce','shout','counter','credit','queue','not-literal'])assert.notEqual(describeIntent(by(name).plan.intents[0],by(name).flow.nodes[0]),'Ismeretlen művelet.');
 }
});
test('P1.4 reviewer fails closed for duplicate/missing/foreign result, forged runtime mode/source or executable/unbound intents',()=>{
 const original=result();assert.ok(reviewFlowResults(draft,original,1,true));
 const changes=[
  r=>r.flows.splice(0,1),r=>r.flows[1].id=r.flows[0].id,r=>r.flows[0].id='foreign',r=>r.flows[0].source.triggerKind='channel.raid',
  r=>r.flows[0].source.managedObsSource=false,r=>r.flows[0].source.privatePath='private_chat',r=>r.flows[1].source.managedNativeStream='none',
  r=>r.flows[0].mode='plan',r=>r.flows[0].intents[0].executable=true,r=>r.flows[0].intents[0].nodeId='other',r=>r.flows[0].intents[0].effectKey='foreign',
  r=>r.flows[0].intents[0].action.text='Foreign text',r=>r.flows[1].intents[0].action.text='Different literal',r=>r.flows[0].intents[0].action.kind='admin.notify',r=>r.flows[0].intents[0].capability='admin.notify',r=>r.flows[0].trace[0].state='succeeded',
  r=>r.flows[0].trace[0].reason='PRIVATE_PROVIDER_ERROR',r=>r.flows[0].status='blocked'
 ];
 for(const change of changes){const r=clone(original);change(r);assert.equal(reviewFlowResults(draft,r,1,true),null);}
 assert.equal(reviewFlowResults(draft,original,2,true),null);assert.equal(reviewFlowResults(draft,original,1,false),null);
 const dup=clone(draft);dup.flows[1].id=dup.flows[0].id;assert.equal(reviewFlowResults(dup,original,1,true),null);
});
