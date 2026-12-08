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
