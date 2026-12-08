import test from 'node:test';
import assert from 'node:assert/strict';
import {previewChatbotModerationScenario} from '../src/core/chatbot-moderation-preview.ts';
import {compileDraft,emptyDraft,syntheticIdentity} from '../src/core/chatbot-workspace.ts';

const now=Date.UTC(2026,11,8),rule=(id,kind,fields={})=>({id,kind,enabled:true,exemptRoles:[],action:{kind:'warn'},steps:[],...fields});
const policy=(site,rules,mode='dry-run',lists={})=>{
 const d={...emptyDraft,moderation:{mode,rules,allowUserIds:['102','345678901'],regularUserIds:['102','987654321'],...lists}};
 const c=compileDraft(d,syntheticIdentity(site),5);assert.ok(c.ok,JSON.stringify(c));return c.moderation;
};
const scenario=(x={})=>({text:'HELLO',role:'viewer',origin:'local',expected:'no-action',historyCount:0,historyKind:'same',spacingSeconds:1,priorConfirmedViolations:0,emoteCount:null,...x});
const preview=(p,s)=>previewChatbotModerationScenario(p,s,now);

test('compiled rules diagnose false positive, missed detection, action mismatch, exact precedence, without authorizing sanctions',()=>{
 const p=policy('site-a',[rule('caps','caps',{minLetters:3,minPercent:70}),rule('long','long',{maxCharacters:3,action:{kind:'delete'}}),rule('disabled','caps',{minLetters:3,minPercent:50,enabled:false})],'enforce');
 const before=structuredClone(p),a=preview(p,scenario());assert.equal(a.ok,true);assert.equal(a.comparison,'possible-false-positive');assert.equal(a.status,'match');assert.equal(a.reason,'enforcement_paused');assert.equal(a.eligibleAction,null);assert.deepEqual(a.proposedAction,{kind:'delete'});assert.equal(a.selectedRuleId,'long');
 assert.deepEqual(a.ruleChecks.map(r=>[r.ruleId,r.state,r.count,r.threshold]),[['caps','matched',100,70],['long','matched',5,3],['disabled','disabled',null,null]]);
 assert.equal(preview(p,scenario({expected:'warn'})).comparison,'action-mismatch');assert.equal(preview(p,scenario({expected:'delete'})).comparison,'as-expected');
 assert.equal(preview(p,scenario({text:'hi',expected:'warn'})).comparison,'missed-detection');assert.deepEqual(p,before);
 assert.doesNotMatch(JSON.stringify(a),/HELLO|345678901|987654321|site-a/);
});
test('synthetic identity, protected role and foreign shared chat gates; actual allowlist/regular IDs never affect samples',()=>{
 const p=policy('site-a',[rule('regular-exempt','caps',{minLetters:3,minPercent:70,exemptRoles:['regular']}),rule('subscriber-exempt','caps',{minLetters:3,minPercent:70,exemptRoles:['subscriber']})]);
 assert.equal(preview(p,scenario()).ruleChecks.filter(r=>r.state==='matched').length,2);
 for(const [args,reason] of [[{origin:'self'},'self_or_bot'],[{origin:'bot'},'self_or_bot'],[{role:'moderator'},'protected_role'],[{role:'broadcaster'},'protected_role'],[{origin:'foreign-shared-chat'},'shared_chat'],[{origin:'allowlisted'},'allowlisted_user']]){
  const r=preview(p,scenario(args));assert.equal(r.reason,reason);assert.equal(r.status,'skip');assert.equal(r.comparison,'as-expected');assert.equal(r.eligibleAction,null);assert.ok(r.ruleChecks.every(x=>x.state==='protected'));
 }
 const regular=preview(p,scenario({role:'regular'}));assert.deepEqual(regular.ruleChecks.map(r=>r.state),['exempt','matched']);
 const sub=preview(p,scenario({role:'subscriber'}));assert.deepEqual(sub.ruleChecks.map(r=>r.state),['matched','exempt']);
});
test('synthetic history and escalation use canonical evaluator, not arbitrary synthetic viewer IDs',()=>{
 const p=policy('site-a',[rule('flood','flood',{minMessages:4,windowSeconds:5,steps:[{minPriorViolations:2,action:{kind:'timeout',durationSeconds:30}}]}),rule('duplicate','duplicate',{minMessages:4,windowSeconds:5}),rule('emote','emote',{minEmotes:4})]);
 const r=preview(p,scenario({text:'one message',historyCount:3,spacingSeconds:1,priorConfirmedViolations:2,expected:'timeout',emoteCount:4}));
 assert.deepEqual(r.ruleChecks.map(x=>[x.ruleId,x.count]),[['flood',4],['duplicate',4],['emote',4]]);assert.deepEqual(r.proposedAction,{kind:'timeout',durationSeconds:30});assert.equal(r.eligibleAction,null);
 const d=preview(p,scenario({text:'one message',historyCount:3,historyKind:'different',spacingSeconds:1}));assert.deepEqual(d.ruleChecks.map(x=>x.state),['matched','no-match','no-match']);
 const spaced=preview(p,scenario({historyCount:4,spacingSeconds:5}));assert.deepEqual(spaced.ruleChecks.map(x=>x.state),['no-match','no-match','no-match']);
});
test('two tenant policy outputs stay independent with colliding IDs and private rule content; strict bounded scenario rejection',()=>{
 const a=policy('site-a',[rule('same','phrase',{terms:['secret alpha'],exceptions:[],ignoreDiacritics:false})]);
 const b=policy('site-b',[rule('same','phrase',{terms:['secret beta'],exceptions:[],ignoreDiacritics:false})]);
 assert.equal(preview(a,scenario({text:'secret alpha'})).status,'match');const y=preview(b,scenario({text:'secret alpha'}));assert.equal(y.status,'allow');assert.doesNotMatch(JSON.stringify(y),/secret|site-a|site-b/);
 for(const bad of [{historyCount:21},{spacingSeconds:0},{historyKind:'random'},{emoteCount:501},{priorConfirmedViolations:1001},{role:'admin'},{origin:'site-b'},{expected:'timeout',eligibleAction:'ban'},{text:'a'.repeat(501)},{text:'a\0b'},{userId:'555'},{text:''}]){
  assert.deepEqual(preview(a,scenario(bad)),{ok:false,reason:'invalid-scenario'});
 }
});

test('moderation lab DOM contract: explicit synthetic request, same-ID tenant isolation, stale/forged/revoked clearing',async()=>{
 const {runInNewContext}=await import('node:vm');const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../public/assets/admin-chatbot-moderation-preview.js',import.meta.url),'utf8');
 class Node {
  constructor(tag,id){this.tag=tag;this.id=id;this.value='';this.disabled=false;this.children=[];this.handlers=new Map();this.text='';}
  set textContent(x){this.text=String(x);this.children=[];}get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  append(...children){if(this.tag==='select'&&!this.children.length&&children.length)this.value=children[0].value;this.children.push(...children);}replaceChildren(...children){this.children=children;this.text='';}
  addEventListener(type,fn){this.handlers.set(type,fn);}async fire(type,detail){return this.handlers.get(type)?.({type,detail,target:this});}setAttribute(){}
 }
 const fixture=(site,tenant,term)=>{
  const root=new Node('main'),editor=new Node('textarea','draft'),save=new Node('button','save'),anchor=new Node('div',tenant?'bot-moderation-panel':'moderation-panel');root.append(editor,save,anchor);
  editor.value=JSON.stringify({...emptyDraft,moderation:{mode:'dry-run',allowUserIds:['10123456'],rules:[rule('same','phrase',{terms:[term],exceptions:[],ignoreDiacritics:false})]}});
  const search=(n,id)=>n.id===id?n:n.children.map(c=>search(c,id)).find(Boolean),events=new Map(),lifecycle=new Map(),calls=[];let hold=null,denied=false,forged=false;
  const document={readyState:'complete',getElementById:id=>search(root,id),createElement:tag=>new Node(tag),addEventListener:(type,fn)=>events.set(type,fn),dispatchEvent:e=>events.get(e.type)?.(e)};
  const fetch=async(path,opts)=>{
   assert.equal(path,'/api/admin/chatbot/simulate');assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.method,'POST');const body=JSON.parse(opts.body);calls.push(body);
   assert.deepEqual(Object.keys(body),['revision','draft','text','badges','liveStatus','moderationPreview']);assert.equal(body.revision,1);assert.equal(body.text,'!moderationpreview');assert.deepEqual(body.badges,[]);
   const c=compileDraft(body.draft,syntheticIdentity(site),2);assert.ok(c.ok);const p=previewChatbotModerationScenario(c.moderation,body.moderationPreview,now);assert.ok(p.ok);if(hold)await hold;if(denied)return {status:403,ok:false};
   if(forged)p.ruleChecks[0].ruleId='unowned';
   return {status:200,ok:true,json:async()=>({ok:true,data:{simulationOnly:true,moderationScenarioPreview:p}})};
  };
  runInNewContext(source,{document,window:{addEventListener:(t,fn)=>lifecycle.set(t,fn)},fetch,Date,JSON,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},MutationObserver:class{constructor(fn){this.fn=fn;}observe(){}}});
  const get=id=>document.getElementById('chatbot-mod-lab-'+id);events.get('chatbot-status')({detail:{draftRevision:1}});get('text').value='secret alpha';
  return {editor,calls,get,events,lifecycle,deny:()=>{denied=true;},forge:()=>{forged=true;},hold(){let release;hold=new Promise(r=>release=r);return ()=>{release();hold=null;};},root};
 };
 const a=fixture('tenant-a',false,'secret alpha'),b=fixture('tenant-b',true,'secret beta');assert.equal(a.calls.length,0);assert.equal(b.calls.length,0);
 await a.get('run').fire('click');await b.get('run').fire('click');assert.match(a.get('results').textContent,/Lehetséges téves szankció/);assert.match(b.get('results').textContent,/A várakozás szerint/);assert.doesNotMatch(a.get('results').textContent,/secret|10123456/);
 const role=a.get('role');role.value='moderator';await role.fire('change');assert.equal(a.get('results').textContent,'');await a.get('run').fire('click');assert.match(a.get('results').textContent,/Védett csatornatulajdonos/);
 const release=a.hold();const pending=a.get('run').fire('click');a.editor.value=JSON.stringify({...emptyDraft});await a.editor.fire('input');release();await pending;assert.equal(a.get('results').textContent,'');assert.match(a.get('status').textContent,/piszkozat megváltozott/);
 a.editor.value=JSON.stringify({...emptyDraft,moderation:{mode:'dry-run',rules:[rule('same','caps',{minLetters:3,minPercent:70})]}});role.value='viewer';a.forge();await a.get('run').fire('click');assert.equal(a.get('results').textContent,'');assert.match(a.get('status').textContent,/nem igazolható/);
 b.deny();await b.get('run').fire('click');assert.equal(b.get('results').textContent,'');assert.equal(b.get('run').disabled,true);a.lifecycle.get('pagehide')();assert.equal(a.get('run').disabled,true);
});
