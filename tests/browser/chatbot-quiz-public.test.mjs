import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-quiz-public.js',import.meta.url),'utf8'),publicScript=await readFile(new URL('../../public/assets/community-quiz-public.js',import.meta.url),'utf8');
test('quiz publication admin consent: separate question/results and revoke, exact context, no auto read',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const fixture=async tenant=>{
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';let grant=null,state='open',version=1;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-quiz-sessions></section></main>'});if(u.pathname!=='/api/admin/community/quiz-public')return route.fulfill({status:404});calls.push(req.method());
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,grant,sessions:[{sessionId:id,version,question:'Saját '+tenant,state,bindingCurrent:true}]}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.expectedGrantVersion,grant?.version??0);assert.equal(a.sessionId,id);
 grant={version:a.expectedGrantVersion+1,sessionId:id,sessionVersion:a.sessionVersion??grant.sessionVersion,state:{showQuestion:'question',showResults:'results',revoke:'revoked'}[a.action],expiresAtMs:Date.now()+60000,visible:a.action!=='revoke'};return route.fulfill({json:{code:'ok',context,grant}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-quiz-public]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(/Saját megjelenítési/u).waitFor();return{page,p,calls,id,close:()=>{state='closed';version=2;},grant:()=>grant};
 };
 const a=await fixture('a'),b=await fixture('b');await a.p.locator('[data-action]').selectOption('showQuestion:'+a.id);await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/Helyes válasz nem látható/);assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Külön nyilvános engedély rögzítve/u).waitFor();assert.equal(a.grant().state,'question');assert.equal(b.grant(),null);
 a.close();await a.p.locator('[data-load]').click();await a.p.locator('[data-status]').getByText(/Saját megjelenítési/u).waitFor();await a.p.locator('[data-action]').selectOption('showResults:'+a.id);await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/helyes válasza/);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Külön nyilvános engedély rögzítve/u).waitFor();assert.equal(a.grant().state,'results');
 await a.p.locator('[data-action]').selectOption('revoke:'+a.id);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Megjelenítés visszavonva/u).waitFor();assert.equal(a.grant().state,'revoked');assert.deepEqual(a.calls,['GET','POST','GET','POST','POST']);
 await b.p.locator('[data-action]').selectOption('showQuestion:'+b.id);await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(await b.p.locator('[data-preview]').isDisabled());assert.deepEqual(b.calls,['GET']);
});
test('public quiz projection expires and clears on revoke, correct result only if supplied and no foreign requests',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[];let d={mode:'question',question:'Own <img src=bad>',options:['A','B'],answerCount:1,correctIndex:null,counts:null,remainingMs:10000,validForMs:10000};
 await page.route('https://quiz.test/**',async route=>{const u=new URL(route.request().url());if(u.pathname==='/community/quiz')return route.fulfill({contentType:'text/html',body:'<main data-quiz-public data-api="/api/public/quiz/v1" data-valid="1000"><section data-quiz-content><h2 data-question>Initial</h2><ol data-options></ol><p data-total></p><p data-mode></p><p data-time></p></section><p role="status" data-quiz-status hidden></p></main>'});assert.equal(u.pathname,'/api/public/quiz/v1');calls.push(u.pathname);return route.fulfill(d?{json:{ok:true,data:d}}:{status:404,json:{ok:false}});});
 await page.goto('https://quiz.test/community/quiz');await page.addScriptTag({type:'module',content:publicScript});await page.locator('[data-quiz-content]').waitFor({state:'hidden',timeout:3000});await page.locator('[data-question]').getByText(/Own <img/u).waitFor({timeout:8000});assert.equal(await page.locator('img').count(),0);assert.equal(await page.locator('li[data-correct=true]').count(),0);
 d={...d,mode:'results',correctIndex:1,counts:[1,0],remainingMs:0,validForMs:10000};await page.locator('li[data-correct=true]').getByText(/B: B/u).waitFor({timeout:8000});d=null;await page.locator('[data-quiz-content]').waitFor({state:'hidden',timeout:8000});assert.equal(await page.locator('[data-question]').textContent(),'');assert.equal(calls.length,3);
});
test('OBS admin consent uses its own endpoint, context, state and confirmation; public panel stays independent',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';let grant=null;
 await page.route('https://obs.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-quiz-sessions></section></main>'});
 const kind=u.pathname.split('-').at(-1);assert.ok(['public','overlay'].includes(kind));calls.push(kind+':'+req.method());const context=(kind==='overlay'?'a':'b').repeat(64);
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,grant:kind==='overlay'?grant:null,sessions:[{sessionId:id,version:1,question:'Saját',state:'open',bindingCurrent:true}]}});
 assert.equal(kind,'overlay');const a=req.postDataJSON();assert.equal(a.context,context);assert.equal(a.confirm,true);assert.equal(a.expectedGrantVersion,grant?.version??0);grant={version:a.expectedGrantVersion+1,sessionId:id,sessionVersion:1,state:a.action==='revoke'?'revoked':'question',expiresAtMs:Date.now()+60000,visible:a.action!=='revoke'};return route.fulfill({json:{code:'ok',context,grant}});
 });
 await page.goto('https://obs.test/admin/chatbot');await page.addScriptTag({content:script});const o=page.locator('[data-quiz-overlay]'),p=page.locator('[data-quiz-public]');await o.locator('summary').click();assert.equal(calls.length,0);await o.locator('[data-load]').click();await o.getByText(/Saját megjelenítési/u).waitFor();await o.locator('[data-action]').selectOption('showQuestion:'+id);await o.locator('[data-preview]').click();assert.deepEqual(calls,['overlay:GET']);await o.locator('[data-confirm]').click();await o.getByText(/Külön OBS engedély rögzítve/u).waitFor();
 await p.locator('summary').click();await p.locator('[data-load]').click();await p.getByText(/Nincs nyilvános engedély/u).waitFor();assert.equal(grant.state,'question');
 await o.locator('[data-action]').selectOption('revoke:'+id);await o.locator('[data-preview]').click();await o.locator('[data-confirm]').click();await o.getByText(/Megjelenítés visszavonva/u).waitFor();assert.equal(grant.state,'revoked');assert.deepEqual(calls,['overlay:GET','overlay:POST','public:GET','overlay:POST']);
});
