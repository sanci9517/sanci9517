import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatbotRandomRange,renderChatbotCalculation,isChatbotCalculationVariable} from '../src/core/chatbot-calculations.ts';

test('safe declarative integer arithmetic, exact rounded division and strict rejected input',()=>{
 assert.equal(renderChatbotCalculation('math.add','-3 5'),'2');
 assert.equal(renderChatbotCalculation('math.sub','-3 5'),'-8');
 assert.equal(renderChatbotCalculation('math.mul','-3 -5'),'15');
 assert.equal(renderChatbotCalculation('math.div','5 2'),'2.5');
 assert.equal(renderChatbotCalculation('math.div','-1 6'),'-0.166667');
 assert.equal(renderChatbotCalculation('math.div','1 128'),'0.007813');
 assert.equal(renderChatbotCalculation('math.div','-1 1000000000'),'0');
 assert.equal(renderChatbotCalculation('math.div','1000000000 1'),'1000000000');
 for(const a of ['1','1 2 3','1 0x10','1 1e4','1 2.5','1 01','1 -0','1 +1','1 ٢','1 1000000001','1 2+3',''])assert.equal(renderChatbotCalculation('math.add',a),null,a);
 assert.equal(renderChatbotCalculation('math.div','1 0'),null);
 assert.equal(renderChatbotCalculation('math.add','1000000000 1'),null);
 assert.equal(renderChatbotCalculation('math.sub','-1000000000 1'),null);
 assert.equal(renderChatbotCalculation('math.mul','1000000000 1000000000'),null);
});
test('random range bounded inclusive and text repeat capped by codepoints',()=>{
 assert.deepEqual(chatbotRandomRange('-10 10'),{min:-10,max:10,size:21});
 assert.deepEqual(chatbotRandomRange('0 0'),{min:0,max:0,size:1});
 assert.equal(chatbotRandomRange('0 999999')?.size,1000000);
 for(const a of ['2 1','0 1000000','x 2','0 0 0','0 +1','0 1.5'])assert.equal(chatbotRandomRange(a),null,a);
 assert.equal(renderChatbotCalculation('text.repeat','3 🎮'),'🎮🎮🎮');
 assert.equal(renderChatbotCalculation('text.repeat','5 '+ '😀'.repeat(80))?.length,800);
 assert.equal(renderChatbotCalculation('text.repeat','2 Szia világ'),'Szia világSzia világ');
 for(const a of ['0 a','6 x','2','2 /ban x','2 '+ 'x'.repeat(81),'2 hi\u202e','2 a\n b'])assert.equal(renderChatbotCalculation('text.repeat',a),null,a);
 assert.equal(isChatbotCalculationVariable('math.add'),true);
 assert.equal(isChatbotCalculationVariable('math.eval'),false);
 assert.equal(renderChatbotCalculation('math.eval','2 3'),null);
});
