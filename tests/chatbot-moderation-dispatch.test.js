import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyChatbotModeratorRole, dispatchVerifiedChatbotModeration, CHATBOT_AUTOMOD_MAX_TIMEOUT_SECONDS } from '../src/core/chatbot-moderation-dispatch.ts';

const context = {clientId:'client',accessToken:'bot-user-token',botId:'202',channelId:'101'};
const input = {...context,targetUserId:'303',messageId:'message-1'};
function provider(t, fn) {
  const old=globalThis.fetch, calls=[];
  globalThis.fetch=async (url,init)=>{
    const parsed=new URL(url); calls.push({url:parsed,init});
    assert.equal(parsed.origin,'https://api.twitch.tv');
    assert.equal(init.redirect,'manual');
    assert.ok(init.signal);
    assert.deepEqual(init.headers.Authorization,'Bearer bot-user-token');
    assert.equal(init.headers['Client-Id'],'client');
    return fn(parsed,init,calls.length);
  };
  t.after(()=>{globalThis.fetch=old});return calls;
}
const rolePage=(ids=[],pagination={})=>Response.json({data:ids.map(broadcaster_id=>({broadcaster_id})),pagination});

test('current role proof matches exact bot user and broadcaster on bounded second page',async t=>{
  const calls=provider(t,(url,init,n)=>{
    assert.equal(url.pathname,'/helix/moderation/channels');assert.equal(init.method,'GET');
    assert.equal(url.searchParams.get('user_id'),'202');assert.equal(url.searchParams.get('first'),'100');
    if(n===1){assert.equal(url.searchParams.has('after'),false);return rolePage(['999'],{cursor:'opaque-A'});}
    assert.equal(url.searchParams.get('after'),'opaque-A');return rolePage(['101']);
  });
  assert.equal(await verifyChatbotModeratorRole(context),'verified');assert.equal(calls.length,2);
});
test('role proof denies malformed, unauthorized, nonmatching and unbounded results without provider writes',async t=>{
  let response=()=>rolePage();let calls=provider(t,()=>response());
  assert.equal(await verifyChatbotModeratorRole(context),'role_missing');
  response=()=>new Response(null,{status:401});assert.equal(await verifyChatbotModeratorRole(context),'grant_unverified');
  response=()=>Response.json({data:[{broadcaster_id:'101'},{broadcaster_id:999}],pagination:{}});
  assert.equal(await verifyChatbotModeratorRole(context),'grant_unverified');
  response=()=>rolePage(['999'],{cursor:'repeat'});let n=calls.length;
  assert.equal(await verifyChatbotModeratorRole(context),'grant_unverified');assert.equal(calls.length,n+2);
  response=()=>rolePage(['999'],{cursor:' white space '});assert.equal(await verifyChatbotModeratorRole(context),'grant_unverified');
  response=()=>{throw Error('network');};assert.equal(await verifyChatbotModeratorRole(context),'grant_unverified');
  n=calls.length;assert.equal(await verifyChatbotModeratorRole({...context,botId:'101'}),'grant_unverified');assert.equal(calls.length,n);
});
test('provider adapter refuses indefinite bans, bulk chat deletion, wrong targets and long timeout locally',async t=>{
  const calls=provider(t,()=>assert.fail('provider called for invalid action'));
  for(const candidate of [
    {...input,action:{kind:'ban'}},
    {...input,action:{kind:'delete'},messageId:''},
    {...input,action:{kind:'delete'},messageId:'\n'},
    {...input,action:{kind:'warn'},targetUserId:'101'},
    {...input,action:{kind:'warn'},targetUserId:'202'},
    {...input,action:{kind:'timeout',durationSeconds:0}},
    {...input,action:{kind:'timeout',durationSeconds:CHATBOT_AUTOMOD_MAX_TIMEOUT_SECONDS+1}},
    {...input,action:{kind:'timeout',durationSeconds:null}},
  ]) assert.equal(await dispatchVerifiedChatbotModeration(candidate),'provider_rejected');
  assert.equal(calls.length,0);
});
test('write confirmation exact status and target binding; malformed/HTTP uncertain never retry',async t=>{
  let reply=()=>new Response(null,{status:204});
  const calls=provider(t,(url,init)=>{
    assert.equal(url.searchParams.get('moderator_id'),'202');assert.equal(url.searchParams.get('broadcaster_id'),'101');
    return reply(url,init);
  });
  let result=await dispatchVerifiedChatbotModeration({...input,action:{kind:'delete'}});
  assert.equal(result,'executed');assert.equal(calls[0].url.searchParams.get('message_id'),'message-1'); assert.equal(calls[0].init.method,'DELETE');
  reply=()=>new Response(null,{status:200});assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'delete'}}),'provider_uncertain');
  reply=()=>new Response(null,{status:403});assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_auth_failed');
  reply=()=>new Response(null,{status:409});assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_rejected');
  reply=()=>new Response(null,{status:429});assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_rate_limited');
  reply=()=>new Response(null,{status:503});assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_uncertain');
  reply=()=>{throw Error('network');};assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_uncertain');
  reply=(url,init)=>{const body=JSON.parse(init.body).data;assert.equal(body.user_id,'303');return Response.json({data:[{user_id:'other-user',broadcaster_id:'101',moderator_id:'202',reason:body.reason}]});};
  assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'warn'}}),'provider_uncertain');
  reply=()=>Response.json({data:[{user_id:'303',broadcaster_id:'101',moderator_id:'202',created_at:'2026-12-06T09:00:00Z',end_time:null}]});
  assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'timeout',durationSeconds:30}}),'provider_uncertain');
  reply=()=>Response.json({data:[{user_id:'303',broadcaster_id:'101',moderator_id:'202',created_at:'2026-12-06T09:00:00Z',end_time:'2026-12-06T09:10:00Z'}]});
  assert.equal(await dispatchVerifiedChatbotModeration({...input,action:{kind:'timeout',durationSeconds:30}}),'provider_uncertain');
  assert.equal(calls.length,10,'exactly one call per action attempt');
});
