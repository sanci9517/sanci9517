import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validQuoteText,validQuoteMutation,quoteLibraryCapability,readQuoteLibrary,mutateQuoteLibrary} from '../src/core/community-quote-library.ts';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',requestId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
test('literal quote limits and exact operations are bounded, NFC and never execute arbitrary chat commands',()=>{
 for(const bad of ['', ' ', ' leading','trailing ','a\nb','x\u202e','x\ud800','/ban viewer','{{user}}','e\u0301','a'.repeat(121),'😀'.repeat(121)])assert.equal(validQuoteText(bad),false,bad);
 for(const good of ['é','Árvíztűrő tükörfúrógép','😀'.repeat(120),'<img src=x onerror=alert(1)>'])assert.equal(validQuoteText(good),true);
 const create={operation:'create',quoteId:id,expectedRevision:0,requestId,text:'hello'};
 assert.equal(validQuoteMutation(create),true);
 for(const extra of [{siteId:'site-other'},{actorId:'admin'},{expectedRevision:1},{quoteId:'bad'},{requestId:'bad'},{operation:'unknown'},{text:'{{secret}}'}])assert.equal(validQuoteMutation({...create,...extra}),false);
 for(const operation of ['archive','restore','delete']){const a={operation,quoteId:id,expectedRevision:1,requestId};assert.equal(validQuoteMutation(a),true);assert.equal(validQuoteMutation({...a,text:'x'}),false);assert.equal(validQuoteMutation({...a,expectedRevision:0}),false);}
});
test('quote readiness disabled invokes neither database nor provider, even if caller supplies a syntactically valid action',async()=>{
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',DB:{prepare(){throw Error('must not read or write');}}};
 assert.equal(quoteLibraryCapability(env,'site-default'),false);
 const actor={userId:'admin',sessionHash:'test'};
 assert.deepEqual(await readQuoteLibrary(env,'site-default',actor),{code:'disabled'});
 assert.deepEqual(await mutateQuoteLibrary(env,'site-default',actor,{operation:'create',quoteId:id,expectedRevision:0,requestId,text:'hello'}),{code:'disabled'});
 assert.equal(quoteLibraryCapability({...env,CREATOR_QUOTE_LIBRARY_READY:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'disabled'},'site-default'),false);
});
