import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTwitchChatMessage, sendTwitchChatMessage } from '../src/core/twitch-chat-message.ts';
const input = { clientId: 'client', accessToken: 'token', broadcasterId: '123', senderId: '123', message: 'Hello' };
const invalid = ['\nhello', 'hello\t', 'a\u0085b', 'a\u2028b', 'a\u2029b', 'a\u202eb', 'a\u2066b', '\ud800'];
test('shared Twitch API and bot normalizer rejects unsafe raw text before trimming', () => {
  for (const value of invalid) assert.equal(normalizeTwitchChatMessage(value), null);
  assert.equal(normalizeTwitchChatMessage(' e\u0301 '), 'é');
  assert.equal(normalizeTwitchChatMessage('👩‍💻'), '👩‍💻');
  assert.equal(normalizeTwitchChatMessage('😀'.repeat(500)), '😀'.repeat(500));
  assert.equal(normalizeTwitchChatMessage('😀'.repeat(501)), null);
});
test('bad manual input never reaches Twitch or the before-write callback', async t => {
  let writes = 0, calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; throw Error('unexpected'); });
  for (const message of invalid) await assert.rejects(sendTwitchChatMessage({...input, message, beforeWrite:async()=>{writes++;}}), /INVALID_REQUEST/);
  assert.equal(calls, 0); assert.equal(writes, 0);
});
test('all documented new chat drop reasons stay specific without leaking provider text', async t => {
  let code;
  t.mock.method(globalThis, 'fetch', async () => Response.json({data:[{is_sent:false,drop_reason:{code,message:'private'}}]}));
  for (code of ['msg_duplicate','user_banned','user_warned','user_timed_out','emote_only_mode','slow_mode','followers_only_mode','subs_only_mode']) {
    assert.deepEqual(await sendTwitchChatMessage(input), {sent:false,messageId:null,dropCode:code,pinned:false});
  }
  code = 'unrecognized'; assert.equal((await sendTwitchChatMessage(input)).dropCode,'msg_rejected');
});
test('manual writes fail closed on contradictory, oversized and invalid UTF-8 responses without retry', async t => {
  const fixtures = [
    () => Response.json({data:[{is_sent:true,message_id:'id',drop_reason:{code:'automod_held'}}]}),
    () => new Response('x'.repeat(16385)),
    () => new Response('x',{headers:{'content-length':'16385'}}),
    () => new Response(new Uint8Array([0xc3,0x28])),
    () => new Response(null,{status:204}),
    () => Response.json({data:[{is_sent:true,message_id:'id',broadcaster_id:'999'}]})
  ];
  let calls = 0, fixture;
  t.mock.method(globalThis, 'fetch', async () => {calls++;return fixture();});
  for (fixture of fixtures) await assert.rejects(sendTwitchChatMessage({...input,pin:true}),/RESULT_UNCONFIRMED/);
  assert.equal(calls,fixtures.length);
  fixture=()=>Response.json({data:[{is_sent:true,message_id:'id',drop_reason:null}]});
  assert.deepEqual(await sendTwitchChatMessage({...input,pin:true}),{sent:true,messageId:'id',dropCode:null,pinned:true});
});

import { sendTwitchChatbotMessage } from '../src/core/twitch-chatbot-sender.ts';
const bot = {clientId:'client', accessToken:'token', broadcasterId:'123', botId:'456', botScopes:['user:write:chat','user:bot'], broadcasterScopes:['channel:bot'], message:'Hello'};
test('bot rejects unsafe text and missing grant without provider calls', async () => {
  let calls = 0;
  const fetcher = async()=>{calls++;throw Error('unexpected');};
  for(const message of invalid) assert.deepEqual(await sendTwitchChatbotMessage({...bot,message},fetcher),{status:'rejected',code:'invalid_request'});
  assert.deepEqual(await sendTwitchChatbotMessage({...bot,broadcasterScopes:[]},fetcher),{status:'rejected',code:'missing_grant'});
  assert.equal(calls,0);
});
test('bot checks response identity for each tenant, never retries an uncertain send, and retains source-only delivery', async () => {
  let calls = 0;
  const fetcher = async (target,init)=>{
    calls++;
    const body=JSON.parse(init.body);
    assert.equal(body.for_source_only,true);
    return Response.json({data:[{is_sent:true,message_id:'id',broadcaster_id:'123',sender_id:'456',drop_reason:null}]});
  };
  assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'sent',messageId:'id'});
  assert.deepEqual(await sendTwitchChatbotMessage({...bot,broadcasterId:'999'},fetcher),{status:'uncertain'});
  assert.deepEqual(await sendTwitchChatbotMessage({...bot,botId:'999'},fetcher),{status:'uncertain'});
  assert.equal(calls,3);
});
test('bot shares response size and strict UTF-8 limits while preserving rate-limit handling', async () => {
  for (const fixture of [()=>new Response('x'.repeat(16385)),()=>new Response(new Uint8Array([0xc3,0x28])),()=>Response.json({data:[{is_sent:true,message_id:'id',drop_reason:{code:'automod_held'}}]})]) {
    let calls=0;
    assert.deepEqual(await sendTwitchChatbotMessage(bot,async()=>{calls++;return fixture();}),{status:'uncertain'});
    assert.equal(calls,1);
  }
  assert.deepEqual(await sendTwitchChatbotMessage(bot,async()=>new Response(null,{status:429,headers:{'Retry-After':'12'}})),{status:'rate_limited',retryAfterSeconds:12});
});

test('both transports reject malformed credentials before audit or provider requests', async t => {
  let calls = 0, writes = 0;
  const fetcher = async () => { calls++; throw Error('unexpected'); };
  t.mock.method(globalThis, 'fetch', fetcher);
  for (const bad of [{clientId:''}, {clientId:'client\n'}, {accessToken:'token\r\nX: injected'}, {accessToken:'token with space'}, {accessToken:'x'.repeat(2049)}]) {
    await assert.rejects(sendTwitchChatMessage({...input,...bad,beforeWrite:async()=>{writes++;}}), /INVALID_REQUEST/);
    assert.deepEqual(await sendTwitchChatbotMessage({...bot,...bad},fetcher),{status:'rejected',code:'invalid_request'});
  }
  await assert.rejects(sendTwitchChatMessage({...input,broadcasterId:123,senderId:123,beforeWrite:async()=>{writes++;}}), /INVALID_REQUEST/);
  assert.equal(calls,0); assert.equal(writes,0);
});
test('manual and bot preserve identical known rejection codes, never exposing unknown values', async t => {
  let code;
  const fetcher = async()=>Response.json({data:[{is_sent:false,drop_reason:{code,message:'private'}}]});
  t.mock.method(globalThis,'fetch',fetcher);
  for (code of ['msg_banned','msg_ratelimit','msg_verified_email','msg_verified_phone','msg_followersonly_zero','msg_emoteonly','msg_timedout','private_provider_detail']) {
    const expected=code==='private_provider_detail'?'msg_rejected':code;
    assert.equal((await sendTwitchChatMessage(input)).dropCode,expected);
    assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'dropped',dropCode:expected});
  }
});
test('both transports fail closed on invalid message identifiers and bot reply targets',async t=>{
  let id, calls=0;
  const fetcher=async()=>{calls++;return Response.json({data:[{is_sent:true,message_id:id}]});};
  t.mock.method(globalThis,'fetch',fetcher);
  for(id of [' ', 'id/next','id?x=1','x'.repeat(129)]){
    await assert.rejects(sendTwitchChatMessage(input),/RESULT_UNCONFIRMED/);
    assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'uncertain'});
    assert.deepEqual(await sendTwitchChatbotMessage({...bot,replyParentMessageId:id},fetcher),{status:'rejected',code:'invalid_request'});
  }
  assert.equal(calls,8);
  id='valid-ID_123';
  assert.equal((await sendTwitchChatMessage(input)).messageId,id);
  assert.deepEqual(await sendTwitchChatbotMessage({...bot,replyParentMessageId:id},fetcher),{status:'sent',messageId:id});
});

test('both transports require exact HTTP 200 and release error response bodies', async t => {
  let status, cancelled=0, calls=0;
  const fetcher=async()=>{
    calls++;
    return new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{"data":[{"is_sent":true,"message_id":"id"}]}'));},cancel(){cancelled++;}}),{status});
  };
  t.mock.method(globalThis,'fetch',fetcher);
  for (status of [201,202,206,302,503]) {
    await assert.rejects(sendTwitchChatMessage(input),/RESULT_UNCONFIRMED/);
    assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'uncertain'});
  }
  assert.equal(calls,10);
  assert.equal(cancelled,10);
});
test('shared reader accepts exactly 16 KiB, rejects excess streamed bytes, and never retries', async t=>{
  const body=JSON.stringify({data:[{is_sent:true,message_id:'boundary'}]});
  let extra=0, cancelled=0, calls=0;
  const fetcher=async()=>{
    calls++;
    let index=0;
    const chunks=[new TextEncoder().encode(body),new Uint8Array(16384-body.length+extra).fill(32)];
    return new Response(new ReadableStream({pull(controller){if(index<chunks.length)controller.enqueue(chunks[index++]);else controller.close();},cancel(){cancelled++;}}));
  };
  t.mock.method(globalThis,'fetch',fetcher);
  assert.equal((await sendTwitchChatMessage(input)).messageId,'boundary');
  assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'sent',messageId:'boundary'});
  extra=1;
  await assert.rejects(sendTwitchChatMessage(input),/RESULT_UNCONFIRMED/);
  assert.deepEqual(await sendTwitchChatbotMessage(bot,fetcher),{status:'uncertain'});
  assert.equal(calls,4);
});
test('manual audit failure blocks provider call and preserves original error', async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('unexpected');});
  await assert.rejects(sendTwitchChatMessage({...input,beforeWrite:async()=>{throw Error('AUDIT_UNAVAILABLE');}}),/AUDIT_UNAVAILABLE/);
  assert.equal(calls,0);
});
