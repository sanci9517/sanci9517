import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {normalizeChatbotKeyword,normalizeChatbotKeywordAliases} from '../src/core/chatbot-keywords.ts';
import {compileDraft,syntheticIdentity,emptyDraft} from '../src/core/chatbot-workspace.ts';
const window={};runInNewContext(readFileSync(new URL('../public/admin-chatbot-faq-batch.js',import.meta.url),'utf8'),{window,crypto:webcrypto,TextEncoder});const {plan,verifyAppend,normalizeKeyword,normalizeAliases,commonReply,newLiteral}=window.ChatbotFaqBatch;
const clone=v=>JSON.parse(JSON.stringify(v));const draft=flows=>({...structuredClone(emptyDraft),flows});const row=(keyword,reply='Szia!')=>({keyword,reply});const literal=(key,enabled=false)=>({...clone(newLiteral(key,'Szia!')),enabled});
test('shared exact keyword/alias normalizers match the authoritative compiler, including NFC, literal words and bounded invalid forms',()=>{
 for(const v of ['ÁRVÍZ','A\u0301rvíz',' Nézői\u00a0kérdés ','a_b-c','árvíz tűrő','fél szó harmadik negyedik ötödik','word-', '_word','a,b','foo .*','a b c d e f','a\n b','\u202e','',null,'a'.repeat(41)])assert.equal(normalizeKeyword(v),normalizeChatbotKeyword(v),String(v));
 for(const v of ['árvíz | játék','A\u0301rvíz | ÁRVÍZ','foo|bar|baz','foo|bad.*','foo','a|b|c|d|e|f|g|h|i'])assert.equal(JSON.stringify(normalizeAliases(v)),JSON.stringify(normalizeChatbotKeywordAliases(v)),v);
});
test('shared batch plans exact canonical disabled literal and display-name rows, keeps source and complex/unsupported graph untouched',()=>{
 const existing=literal('existing'),typed={schemaVersion:1,id:'typed-existing',enabled:false,trigger:{kind:'chat.keyword.any',reference:'ÁRVÍZ | nézői kérdés'},entry:'unsupported',nodes:[{id:'unsupported',kind:'stop'}],edges:[]};const d=draft([existing,typed]),snapshot=JSON.stringify(d);
 for(const rows of [[row('a\u0301rvíz')],[row('nézői\u00a0kérdés')],[row('existing')],[row('new'),row('NEW')],[row('new','/ban viewer')],[row('new','{{stream.game}}')],[row('new','{{user.display_name}}'.repeat(17))],[row('new','\u202e')],[row('new','')]]){assert.throws(()=>plan(d,rows));assert.equal(JSON.stringify(d),snapshot);}
 const p=plan(d,[row(' KÖZÖS\u00a0JÁTÉK ','Szia {{user.display_name}}!'),row(' ÚJ ', 'A\u0301rvíz!'),row('','')]);assert.equal(p.candidates.length,2);assert.deepEqual(clone(p.candidates.map(f=>f.trigger.reference)),['közös játék','új']);assert.ok(p.candidates.every(f=>f.enabled===false));assert.equal(p.candidates[1].nodes[0].action.text,'Árvíz!');assert.equal(JSON.stringify(d),snapshot);assert.deepEqual(clone(p.next.flows.slice(0,2)),[existing,typed]);assert.ok(compileDraft(clone(p.next),syntheticIdentity('site-default'),2).ok);assert.equal(commonReply('Szia {{user.display_name}}!'),'Szia {{user.display_name}}!');assert.equal(commonReply('{{unknown}}'),null);
 const malformed=draft([{...typed,trigger:{kind:'chat.keyword.any',reference:'bad.* | foo'}}]);assert.throws(()=>plan(malformed,[row('new')]),/Nem ellenőrizhető/);
});
test('batch capacity, full UTF8 request limit and exact candidate identity fail closed atomically',()=>{
 const d=draft(Array.from({length:39},(_,i)=>literal('word'+i))),before=JSON.stringify(d);assert.throws(()=>plan(d,[row('new one'),row('new two')]),/1 szabad folyamathely/);assert.equal(JSON.stringify(d),before);assert.equal(plan(d,[row('new one')]).next.flows.length,40);
 const huge=draft(Array.from({length:30},(_,i)=>literal('word'+i)));huge.flows.forEach(f=>f.nodes[0].action.text='🎮'.repeat(500));assert.throws(()=>plan(huge,[row('new')]),/64 KiB/);const forged=(_,reply)=>({...clone(newLiteral('new',reply)),id:d.flows[0].id});assert.throws(()=>plan(d,[row('new')],forged),/azonosítója/);const enabled=(_,reply)=>({...clone(newLiteral('new',reply)),enabled:true});assert.throws(()=>plan(d,[row('new')],enabled),/szerkezete/);assert.throws(()=>verifyAppend(d,[literal('word1')]));
});
