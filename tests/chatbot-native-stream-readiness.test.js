import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {compileManagedStreamRule} from '../src/core/twitch-managed-bot-stream-rules.ts';
import {normalizeTwitchChatMessage} from '../src/core/twitch-chat-message.ts';
import {compileDraft,syntheticIdentity,emptyDraft} from '../src/core/chatbot-workspace.ts';
const window={};runInNewContext(readFileSync(new URL('../public/assets/admin-chatbot-command-flow.js',import.meta.url),'utf8'),{window});const literal=window.ChatbotManagedCommandFlow.normalizeStreamLiteral;
const base=compileDraft(structuredClone(emptyDraft),syntheticIdentity('site-default'),2);assert.ok(base.ok);
const flow=(text,enabled=true)=>({schemaVersion:1,id:'stream-literal',enabled,trigger:{kind:'stream.online'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});
test('P1.4 shared literal matches exact authoritative native stream rule compiler and does not normalize raw controls away',()=>{
 for(const v of ['Szia!',' Jo\u0301 reggelt! ','🎮'.repeat(500),'A {B}','{{user.display_name}}','/ban viewer','\nSzia','Szia\r','Szia\u202e','Szia\u0085','\ud800','🎮'.repeat(501),'',null]){
  const expected=typeof v==='string'&&!/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v)?normalizeTwitchChatMessage(v):null;
  const safe=expected&&!expected.startsWith('/')?expected:null;assert.equal(literal(v),safe,String(v));
  if(safe){const compiled=compileManagedStreamRule(flow(safe),base.commands);assert.equal(compiled?.message,safe);assert.ok(compileDraft({...structuredClone(emptyDraft),flows:[flow(safe,false)]},syntheticIdentity('site-default'),2).ok);}else if(typeof v==='string')assert.equal(compileManagedStreamRule(flow(v),base.commands),null);
 }
});
