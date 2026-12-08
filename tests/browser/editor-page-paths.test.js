import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

for(const width of [390,1366])test(`draft and live page paths remain readable at ${width}px`,async t=>{
 const document=createDocument(),id=document.activePageId,slug='new-'+ 'long-path-'.repeat(7)+'end',publishedSlug='old-'+ 'long-path-'.repeat(7)+'end';
 const root=resolve(import.meta.dirname,'../../public'),errors=[],requests=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/api/'))requests.push({path:url.pathname,method:req.method});
  const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}));};
  if(url.pathname==='/api/admin/pages')return json(url.searchParams.has('archived')?[{id:'archived',title:'Régi hírek',slug:'regi-hirek',revision:1,archivedAt:'2026-01-01'}]:[{id,slug,publishedSlug,title:'URL test',content:document,isPublished:true,hasUnpublishedChanges:true,revision:1,sortOrder:0},{id:'draft-only',title:'Új cikk',slug:'uj-cikk',revision:1,sortOrder:1,isPublished:false}]);
  if(url.pathname==='/api/admin/editor')return json({page:{id,document,publishedRevisionId:'r1'},revisions:[{id:'r1',version:1}]});
  if(url.pathname.startsWith('/api/'))return json({});
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;t.after(async()=>{if(browser)await browser.close();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width,height:900}});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
 await page.locator('.page-row.active .page-paths').waitFor({state:'attached'});
 // Exercise the real responsive Pages panel without altering saved application data.
 await page.evaluate(()=>{document.querySelector('.workspace').classList.add('left-open');document.querySelector('#leftDock').classList.remove('closed');document.querySelector('[data-tab="pages"]')?.click();});
 const paths=page.locator('.page-row.active .page-paths');assert.equal(await paths.textContent(),`Piszkozat: /p/${slug} · Élő: /p/${publishedSlug}`);
 assert.equal(await paths.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'long paths wrap inside their control');
 const writesBefore=requests.filter(r=>r.method!=='GET').length;
 const dropdown=page.locator('#pageSelect');assert.equal(await dropdown.inputValue(),id);
 await page.locator('#pageFilterQuery').fill('url test');
 assert.equal(await page.locator('#pageList .page-row').count(),1);
 assert.equal(await page.locator('#pageList .page-row .page-order').first().isDisabled(),true);
 assert.equal(await page.locator('#pageList .page-row .page-order').last().isDisabled(),true);
 await page.locator('#pageFilterQuery').fill('regi hirek');
 assert.equal(await page.locator('#pageList .page-row').count(),1);
 assert.match(await page.locator('#pageList').textContent(),/Régi hírek/);
 assert.match(await page.locator('#pageFilterResults').textContent(),/szerkesztett oldal nem látszik/);
 assert.equal(await dropdown.inputValue(),id,'filtering never selects another draft');
 await page.locator('#pageFilterClear').click();
 await page.locator('#pageFilterStatus').selectOption('pending');
 assert.equal(await page.locator('#pageList .page-row').count(),1);
 await page.locator('#pageFilterStatus').selectOption('draft');
 assert.match(await page.locator('#pageList').textContent(),/Új cikk/);
 await page.locator('#pageFilterStatus').selectOption('archived');
 assert.match(await page.locator('#pageList').textContent(),/Régi hírek/);
 await page.locator('#pageFilterClear').click();
 assert.equal(await page.locator('#pageList .page-row').count(),3);
 assert.equal(await dropdown.locator('option').count(),2,'top-level page selector keeps every active page');
 assert.equal(await dropdown.inputValue(),id);
 assert.equal(requests.filter(r=>r.method!=='GET').length,writesBefore,'filters perform no writes');
 assert.deepEqual(errors,[]);
});
