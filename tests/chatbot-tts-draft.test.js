import {test} from 'node:test';
import {validTtsAdmissionAction,readPermittedTtsAdmission} from '../src/core/community-tts-admission.ts';
import assert from 'node:assert/strict';
import {defaultTtsDraft,validTtsDraft,validTtsDraftAction,previewTtsText} from '../src/core/community-tts-draft.ts';
test('TTS planning defaults inactive, local-only bounded profile and no activation property',()=>{
 const p=defaultTtsDraft();assert.deepEqual(p.sources,[]);assert.ok(validTtsDraft(p));for(const bad of [{...p,enabled:true},{...p,sources:['chat','chat']},{...p,roles:[]},{...p,locale:'xx-XX'},{...p,voiceName:'https://remote.test'},{...p,rate:151},{...p,pitch:49},{...p,volume:101},{...p,maxChars:161},{...p,globalCooldownSeconds:0},{...p,userCooldownSeconds:1},{...p,queueMax:21},{...p,minPoints:-1},{...p,blockedTerms:['Ár','ár']},{...p,blockedTerms:['bad\nterm']}])assert.equal(validTtsDraft(bad),false);
 assert.ok(validTtsDraftAction({expectedVersion:0,requestNonce:crypto.randomUUID(),profile:p}));assert.equal(validTtsDraftAction({expectedVersion:0,requestNonce:crypto.randomUUID(),profile:{...p,activated:true}}),false);
});
test('TTS text preview conservative literal filter, never voice or SSML',()=>{
 const p={...defaultTtsDraft(),blockedTerms:['tiltott szó']};assert.deepEqual(previewTtsText('Szia, jó játékot!',p),{ok:true,text:'Szia, jó játékot!'});assert.equal(previewTtsText('TILTOTT SZÓ itt',p).reason,'blocked');for(const text of ['https://evil.test','www.evil.test','evil.test','<speak>hack</speak>','a@b.hu','@néző','123456789','aaaaaaaa','a\u202eb','\n'])assert.equal(previewTtsText(text,p).ok,false);assert.equal(previewTtsText('A'.repeat(101),p).ok,false);
});


test('TTS admission requires exact draft and explicit review consent; no active default',async()=>{const a={action:'admit',expectedVersion:0,draftVersion:1,requestNonce:crypto.randomUUID(),reviewConfirmed:true};assert.ok(validTtsAdmissionAction(a));for(const bad of [{...a,reviewConfirmed:false},{...a,voice:'remote'},{...a,draftVersion:0},{...a,expectedVersion:-1}])assert.equal(validTtsAdmissionAction(bad),false);assert.equal(await readPermittedTtsAdmission({},'site-default','100'),null);});
