import {test} from 'node:test';
import {validTtsClaimAction,ttsSpeechClaimRoute,ttsVoiceMatch} from '../src/core/community-tts-speech-claim.ts';
import {validTtsSpeechAction} from '../src/core/community-tts-speech-grant.ts';
import {validTtsReviewAction} from '../src/core/community-tts-review.ts';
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


test('TTS human review binds candidate version, exact digest, and distinct expiry purge',()=>{const v={action:'approve',candidateId:crypto.randomUUID(),expectedVersion:0,requestNonce:crypto.randomUUID(),textDigest:'a'.repeat(64)};assert.ok(validTtsReviewAction(v));assert.equal(validTtsReviewAction({...v,textDigest:'bad'}),false);assert.equal(validTtsReviewAction({...v,expectedVersion:1}),false);assert.equal(validTtsReviewAction({...v,play:true}),false);assert.ok(validTtsReviewAction({action:'purgeExpired',requestNonce:crypto.randomUUID()}));});


test('TTS speech preparation only exact reviewed candidate, digest and consent',()=>{const v={action:'prepare',expectedVersion:0,candidateId:crypto.randomUUID(),textDigest:'a'.repeat(64),requestNonce:crypto.randomUUID(),speechConfirmed:true};assert.ok(validTtsSpeechAction(v));assert.equal(validTtsSpeechAction({...v,speechConfirmed:false}),false);assert.equal(validTtsSpeechAction({...v,voiceUrl:'https://remote.test'}),false);assert.ok(validTtsSpeechAction({action:'revoke',expectedVersion:1,grantId:crypto.randomUUID(),requestNonce:crypto.randomUUID()}));});


test('TTS claim exact grant UUID/version and nonce, default deployment denies',async()=>{const v={grantVersion:1,grantId:crypto.randomUUID(),claimNonce:crypto.randomUUID()};assert.ok(validTtsClaimAction(v));assert.equal(validTtsClaimAction({...v,text:'injection'}),false);assert.equal(validTtsClaimAction({...v,grantVersion:0}),false);const r=await ttsSpeechClaimRoute(new Request('https://a.test/api/public/chatbot-overlay-tts-claim',{method:'POST',headers:{Origin:'https://a.test','Content-Type':'application/json'},body:JSON.stringify(v)}),{},'site-default');assert.equal(r.status,404);});
test('TTS desired transport accepts only exact pause and resume for bounded existing claim',async()=>{
 const {validTtsTransportAction,readTtsTransportAdmin}=await import('../src/core/community-tts-speech-transport.ts');const base={action:'pause',grantId:crypto.randomUUID(),grantVersion:1,expectedVersion:0,requestNonce:crypto.randomUUID()};
 assert.ok(validTtsTransportAction(base));assert.ok(validTtsTransportAction({...base,action:'resume',expectedVersion:1}));for(const bad of [{...base,action:'start'},{...base,action:'skip'},{...base,expectedVersion:20},{...base,grantVersion:0},{...base,text:'injection'},{...base,grantId:'bad'}])assert.equal(validTtsTransportAction(bad),false);
 assert.equal((await readTtsTransportAdmin({},'site-default',{})).code,'disabled');
});
test('TTS admission does not consent unsupported sources or unverified level',async()=>{
 const {ttsAdmissionBlock}=await import('../src/core/community-tts-admission.ts');
 assert.equal(ttsAdmissionBlock({sources:['command'],minLevel:0}),null);
 for(const sources of [[],['reward'],['chat'],['event'],['command','chat']])assert.equal(ttsAdmissionBlock({sources,minLevel:0}),'source_unavailable');
 assert.equal(ttsAdmissionBlock({sources:['command'],minLevel:1}),'level_unavailable');
});

test('TTS voice hint is per-grant and language/name specific; unnamed voice needs language only',async()=>{const grant=crypto.randomUUID(),hint=await ttsVoiceMatch(grant,'hu-HU','local hu');assert.match(hint,/^[a-f0-9]{64}$/);assert.equal(await ttsVoiceMatch(grant,'hu-HU','local hu'),hint);assert.notEqual(await ttsVoiceMatch(crypto.randomUUID(),'hu-HU','local hu'),hint);assert.notEqual(await ttsVoiceMatch(grant,'en-US','local hu'),hint);assert.notEqual(await ttsVoiceMatch(grant,'hu-HU','other'),hint);assert.equal(await ttsVoiceMatch(grant,'hu-HU',''),null);});
