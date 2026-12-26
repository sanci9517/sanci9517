import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatbotRoundDecimal,renderChatbotScalarTransform,isChatbotScalarTransform} from '../src/core/chatbot-scalar-transforms.ts';
test('decimal rounding exact canonical fixed precision and bounds',()=>{
 for(const [args,want] of [['1.005 2','1.01'],['-1.005 2','-1.01'],['9.9999 2','10.00'],['0.000001 6','0.000001'],['-0.1 0','0'],['-0.5 0','-1'],['1.1 3','1.100'],['999999999.999999 0','1000000000'],['1000000000 6','1000000000.000000']])assert.equal(chatbotRoundDecimal(args),want,args);
 for(const args of ['1','1 7','1 01','1 -1','1.00 2 3','+1 2','-0 2','-0.000 3','1e2 2','1.0000001 3','1000000000.000001 6','01.1 1','1. 0','NaN 2',''])assert.equal(chatbotRoundDecimal(args),null,args);
});
test('URL transforms literal input without navigation, control output or malformed escapes',()=>{
 assert.equal(renderChatbotScalarTransform('text.url_encode','Szia világ? a+b'),'Szia%20vil%C3%A1g%3F%20a%2Bb');
 assert.equal(renderChatbotScalarTransform('text.url_decode','Szia%20vil%C3%A1g%3F%20a%2Bb'),'Szia világ? a+b');
 assert.equal(renderChatbotScalarTransform('text.url_decode','a+b'),'a+b');
 assert.equal(renderChatbotScalarTransform('text.url_decode','%7B%7Bmath.add%7D%7D'),'{{math.add}}');
 for(const args of ['%', '%0G', '%C0%AF','%E2%80%AE','%00','%0A','%20','%ED%A0%80','%FF'])assert.equal(renderChatbotScalarTransform('text.url_decode',args),null,args);
 assert.equal(renderChatbotScalarTransform('text.url_encode','🎮'.repeat(34)),null);
 assert.equal(renderChatbotScalarTransform('text.url_encode','a'.repeat(151)),null);
 assert.equal(renderChatbotScalarTransform('text.url_encode','\u202e'),null);
 assert.equal(isChatbotScalarTransform('url.fetch'),false);
 assert.equal(renderChatbotScalarTransform('url.fetch','https://example.test'),null);
});
