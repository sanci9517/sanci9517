import test from 'node:test';
import assert from 'node:assert/strict';
import {mountCommandArgumentEditor,checkCommandArgumentPolicy,normalizeCommandArgumentPolicy,commandArgumentSample} from '../public/admin-chatbot-arguments.js';
import {compileDraft,syntheticIdentity,emptyDraft} from '../src/core/chatbot-workspace.ts';

class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.handlers=new Map();this.value='';this.textContent='';this.disabled=false;this.open=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.textContent='';this.children=nodes;}
 setAttribute(key,v){this[key]=v;}
 addEventListener(type,fn){const listeners=this.handlers.get(type)??[];listeners.push(fn);this.handlers.set(type,listeners);}
 fire(type){for(const fn of this.handlers.get(type)??[])fn({target:this});}
}
const walk=n=>[n,...n.children.flatMap(walk)],byButton=(root,name)=>{const b=walk(root).find(n=>n.tagName==='button'&&n.textContent===name);assert.ok(b,name);return b;},labelField=(root,title)=>{const l=walk(root).find(n=>n.tagName==='label'&&n.textContent===title);assert.ok(l,title);return l.children[0];};
function fixture(site,limit){
 const state={authorized:true,snapshot:'1',draft:{...structuredClone(emptyDraft),commands:[{id:'same-command',trigger:'same',template:'Value {{args[0]}}',category:site}]}};
 const context=()=>state.authorized?{snapshot:state.snapshot,command:state.draft.commands[0],prefix:'!'}:null;
 const root=mountCommandArgumentEditor({createElement:tag=>new Node(tag)},{context,apply:(initial,policy)=>{if(initial.snapshot!==state.snapshot||!state.authorized)return false;if(policy===undefined)delete state.draft.commands[0].argumentPolicy;else state.draft.commands[0].argumentPolicy=policy;state.snapshot+='x';return true;},notify:()=>{}});
 const set=(title,v,event='change')=>{const n=labelField(root,title);n.value=v;n.fire(event);};
 const click=name=>byButton(root,name).fire('click');
 function open(){root.open=true;root.fire('toggle');}
 open();set('Paraméterek módja','typed');click('Paraméter hozzáadása');set('Típus','integer');set('Minimum (−1 000 000)','0','input');set('Maximum (1 000 000)',String(limit),'input');click('Minta kitöltése');
 return {state,root,set,click,open,button:name=>byButton(root,name)};
}
test('typed argument editor local two tenants: exact preview, scope/draft fence, lossless field update',()=>{
 const a=fixture('tenant-a',10),b=fixture('tenant-b',20);
 const preview='Paraméterfeltétel előnézete',apply='Alkalmazás a piszkozatban',sample='Mesterséges minta (kezdőparancs nélkül)';
 a.set(sample,'11','input');a.click(preview);
 assert.match(walk(a.root).find(n=>n.role==='status').textContent,/típusa vagy tartománya hibás/);
 b.set(sample,'11','input');b.click(preview);assert.match(walk(b.root).find(n=>n.role==='status').textContent,/megfelel/);
 assert.equal(a.state.draft.commands[0].argumentPolicy,undefined);a.click(apply);
 assert.deepEqual(a.state.draft.commands[0].argumentPolicy,{fields:[{kind:'integer',required:true,min:0,max:10}]});
 assert.equal(a.state.draft.commands[0].category,'tenant-a');assert.equal(b.state.draft.commands[0].argumentPolicy,undefined);
 b.state.snapshot+='different';b.click(apply);assert.equal(b.state.draft.commands[0].argumentPolicy,undefined);
 b.open();b.set('Paraméterek módja','typed');b.click('Paraméter hozzáadása');b.click(preview);b.state.authorized=false;b.click(apply);assert.equal(b.state.draft.commands[0].argumentPolicy,undefined);
 const c=compileDraft(a.state.draft,syntheticIdentity('tenant-a'),2);assert.ok(c.ok);
 assert.deepEqual(c.draft.commands[0].argumentPolicy,a.state.draft.commands[0].argumentPolicy);
 a.open();assert.equal(labelField(a.root,'Paraméterek módja').value,'typed');assert.equal(labelField(a.root,'Maximum (1 000 000)').value,'10');
 a.set('Paraméterek módja','legacy');a.click(preview);a.click(apply);assert.equal(a.state.draft.commands[0].argumentPolicy,undefined);
});
test('typed helper bounds and NFC exact choices match compiler',()=>{
 const p={fields:[{kind:'choice',required:true,values:['é','szó']},{kind:'word',required:false,maxLength:2}]};
 assert.ok(normalizeCommandArgumentPolicy(p));assert.equal(commandArgumentSample(p),'é');assert.ok(checkCommandArgumentPolicy(p,'e\u0301').ok);
 assert.ok(checkCommandArgumentPolicy(p,'é 😻😻').ok); assert.equal(checkCommandArgumentPolicy(p,'é 😻😻😻').reason,'type');
 assert.equal(checkCommandArgumentPolicy(p,'é \u202e').reason,'invalid-policy');
});

test('optional typed positional default: no-code local preview, bounds, stale apply and exact persisted draft',()=>{
 const a=fixture('tenant-a',10),b=fixture('tenant-b',20);
 const preview='Paraméterfeltétel előnézete',apply='Alkalmazás a piszkozatban',sample='Mesterséges minta (kezdőparancs nélkül)';
 a.set('Megadás','false');a.set('Alapérték (üresen nincs)','11','input');a.set(sample,'','input');a.click(preview);
 assert.equal(a.button(apply).disabled,true);
 a.set('Alapérték (üresen nincs)','7','input');a.click(preview);assert.match(walk(a.root).find(n=>n.role==='status').textContent,/alapértékei: #1: 7/);
 assert.equal(a.state.draft.commands[0].argumentPolicy,undefined);a.click(apply);
 assert.deepEqual(a.state.draft.commands[0].argumentPolicy,{fields:[{kind:'integer',required:false,min:0,max:10,defaultValue:'7'}]});
 assert.ok(compileDraft(a.state.draft,syntheticIdentity('tenant-a'),2).ok);a.open();
 assert.equal(labelField(a.root,'Alapérték (üresen nincs)').value,'7');
 b.set('Megadás','false');b.set('Alapérték (üresen nincs)','9','input');b.set(sample,'','input');b.click(preview);b.state.snapshot+='changed';b.click(apply);
 assert.equal(b.state.draft.commands[0].argumentPolicy,undefined);
});

test('typed defaults must be exact optional field tokens, never invalid or synthetic identities',async()=>{
 const {compileChatbotConfig,evaluateChatbotCommand}=await import('../src/core/chatbot-commands.ts');
 const identity={siteId:'site-default',channelId:'100',botUserId:'200'},now=Date.now();
 const make=(fields,template='{{args[0]}} / {{args.count}} / {{args.text}}',extra={})=>compileChatbotConfig({...identity,platform:'twitch',revision:1,enabled:true,prefix:'!',commands:[{id:'one',trigger:'one',template,argumentPolicy:{fields},...extra}]});
 const event=text=>({verified:true,...identity,platform:'twitch',userId:'300',messageId:'m',text,badges:[],occurredAtMs:now});
 const ctx={nowMs:now,liveStatus:'unknown',remainingMessageBudget:1};
 const value={kind:'integer',required:false,min:0,max:9,defaultValue:'5'};
 const canonical=make([value]);assert.ok(canonical.ok);
 assert.equal(evaluateChatbotCommand(canonical.config,event('!one'),ctx).intent.message,'5 / 0 /');
 assert.equal(evaluateChatbotCommand(canonical.config,event('!one 3'),ctx).intent.message,'3 / 1 / 3');
 assert.equal(evaluateChatbotCommand(canonical.config,event('!one 99'),ctx).reason,'ARGUMENT_POLICY_DENIED');
 for(const bad of [{...value,required:true},{...value,defaultValue:'01'},{...value,defaultValue:5},{...value,defaultValue:'10'},{...value,defaultValue:'5 6'}, {...value,defaultValue:'{{args[0]}}'},{...value,defaultValue:''}])assert.equal(make([bad]).ok,false);
 assert.equal(make([value],'{{args[0]}}',{pointsCost:1}).ok,false);
 assert.equal(make([{kind:'word',required:false,maxLength:20,defaultValue:'@User'}],'{{args.mention}}').ok,false);
 assert.equal(make([value,value],'{{math.add}}').ok,false);
 const multiple=make([{kind:'word',required:true,maxLength:10},{kind:'choice',required:false,values:['piros','kék'],defaultValue:'kék'},value],'{{args[0]}} {{args[1]}} {{args[2]}} / {{args.count}}');assert.ok(multiple.ok);
 assert.equal(evaluateChatbotCommand(multiple.config,event('!one alma'),ctx).intent.message,'alma kék 5 / 1');
 assert.equal(evaluateChatbotCommand(multiple.config,event('!one alma piros 8'),ctx).intent.message,'alma piros 8 / 3');
 assert.equal(evaluateChatbotCommand(multiple.config,event('!one'),ctx).reason,'ARGUMENT_POLICY_DENIED');

 assert.equal(make([{kind:'choice',required:false,values:['piros','kék'],defaultValue:'zöld'}],'{{args[0]}}').ok,false);
 const text=make([{kind:'choice',required:false,values:['é','szó'],defaultValue:'e\u0301'}],'{{args[0]}}');assert.ok(text.ok);assert.equal(text.config.commands[0].argumentPolicy.fields[0].defaultValue,'é');
});
