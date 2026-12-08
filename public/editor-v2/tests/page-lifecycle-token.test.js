import test from 'node:test';
import assert from 'node:assert/strict';
import {validPageLifecycleToken,readPageLifecycleToken,verifyPageLifecycleAck} from '../core/page-lifecycle-token.js';
test('lifecycle tokens never invent an initial token for a missing server response',()=>{
 assert.equal(readPageLifecycleToken(undefined),undefined);
 for(const bad of [null,'','INITIAL','not-an-epoch',42,{}])assert.throws(()=>readPageLifecycleToken(bad),e=>e.code==='INVALID_SNAPSHOT');
 assert.equal(validPageLifecycleToken('initial'),true);
});
test('acknowledgements must preserve a known epoch or attest actual rotation',()=>{
 const epoch='89d11904-80af-43d2-8b64-5229be301847';
 assert.equal(verifyPageLifecycleAck({lifecycleToken:'initial'},'initial'),'initial');
 assert.equal(verifyPageLifecycleAck({lifecycleToken:epoch},'initial',{changed:true}),epoch);
 for(const [data,changed] of [[{},false],[{lifecycleToken:'initial'},true],[{lifecycleToken:epoch},false]])assert.throws(()=>verifyPageLifecycleAck(data,'initial',{changed}),e=>e.code==='AMBIGUOUS_WRITE');
});
