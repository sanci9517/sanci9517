import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-quiz-sessions.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('real mobile local quiz round: explicit selected draft, separate start/close and no score or publishing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),quizId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',draft={quizId,revision:1,question:'Saját '+tenant+' <img src=bad>',options:['A','B'],durationSeconds:30,bindingCurrent:true};let sessions=[],fail=false;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><section data-quiz-drafts></section><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname==='/api/admin/community/quiz-results'){calls.push('RESULT_GET');const row=sessions.find(x=>x.sessionId===u.searchParams.get('sessionId'));assert.ok(row);assert.equal(u.searchParams.size,1);return route.fulfill({json:{code:'ok',result:{sessionId:row.sessionId,quizId:row.quizId,quizRevision:row.quizRevision,state:row.state,question:row.question,options:row.options,answerCount:1,correctIndex:row.state==='closed'?1:null,counts:row.state==='closed'?[1,0]:null}}});}
 if(u.pathname!=='/api/admin/community/quiz-sessions')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,drafts:[draft],sessions}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);if(fail)return route.abort('failed');
 let r;if(a.action==='start'){assert.equal(a.quizId,quizId);assert.equal(a.quizRevision,1);const now=Date.now();r={sessionId:a.sessionId,quizId,quizRevision:1,version:1,state:'open',question:draft.question,options:draft.options,openedAtMs:now,closesAtMs:now+30000,closedAtMs:null,bindingCurrent:true};}
 else{assert.equal(a.action,'close');assert.equal(a.expectedVersion,1);const existing=sessions.find(x=>x.sessionId===a.sessionId);assert.ok(existing);r={...existing,version:2,state:'closed',closedAtMs:Date.now()};}
 sessions=[r,...sessions.filter(s=>s.sessionId!==r.sessionId)];return route.fulfill({json:{code:'ok',context,session:r}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-quiz-sessions]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/Saját helyi/u).waitFor();
 return {page,p,calls,quizId,sessions:()=>sessions,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.ok(await d.p.locator('[data-preview]').isDisabled());
 await a.p.locator('[data-action]').selectOption('start:'+a.quizId+':1');await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/30 mp/);assert.equal(await a.p.locator('img').count(),0);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Helyi forduló elindult. Nem történt Twitch-küldés vagy publikálás.').waitFor();
 const id=a.sessions()[0].sessionId;assert.equal(a.sessions()[0].state,'open');assert.equal(b.sessions().length,0);
 await a.p.locator('[data-result-select]').selectOption(id);await a.p.locator('[data-result-read]').click();await a.p.locator('[data-result-status]').getByText(/1 rögzített válasz/u).waitFor();assert.equal(await a.p.locator('[data-result-counts] li').count(),0);

 await a.p.locator('[data-action]').selectOption('close:'+id);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Helyi forduló lezárva. Nem történt pontművelet.').waitFor();assert.equal(a.sessions()[0].state,'closed');assert.deepEqual(a.calls,['GET','POST','RESULT_GET','POST']);await a.p.locator('[data-result-select]').selectOption(id);await a.p.locator('[data-result-read]').click();await a.p.locator('[data-result-counts]').getByText(/B: B · 0 válasz · helyes/u).waitFor();assert.deepEqual(a.calls,['GET','POST','RESULT_GET','POST','RESULT_GET']);
 await b.p.locator('[data-action]').selectOption('start:'+b.quizId+':1');await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(await b.p.locator('[data-preview]').isDisabled());assert.deepEqual(b.calls,['GET']);await b.p.locator('[data-load]').click();await b.p.locator('[data-status]').getByText(/Saját helyi/u).waitFor();await b.p.locator('[data-action]').selectOption('start:'+b.quizId+':1');await b.p.locator('[data-preview]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/művelet nem igazolható/u).waitFor();assert.deepEqual(b.calls,['GET','GET','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
