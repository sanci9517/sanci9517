import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname} from 'node:path';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {buildDraft,templateKeys} from './build.mjs';
import {validateDraftStructure,validatePublishDocument} from '../../../src/core/editor-validation.ts';
import {createEditorState} from '../../../public/editor-v2/core/state.js';
import {execute} from '../../../public/editor-v2/core/commands.js';
import {authoredNodeHtml} from '../../../public/editor-v2/core/authored-content.js';

const nodes = payload=>Object.values(payload.document.pages[payload.id].nodes);
const saved = (data,nodeId)=>data.content.nodes[nodeId];
test('SANCI models are editable, bounded and do not contain runtime code, fabricated Twitch, or protected URLs',()=>{
 for (const key of templateKeys){
  const payload=buildDraft(key);
  assert.equal(payload.isPublished,false);
  assert.equal(payload.document.siteId,null);
  assert.equal(validateDraftStructure(payload.document,payload.id),null);
  assert.equal(validatePublishDocument(payload.document,payload.id),null);
  assert.deepEqual(payload,JSON.parse(JSON.stringify(payload)));
  assert.equal(nodes(payload).filter(n=>n.type==='heading'&&Number(n.props.level)===1).length,1);
  assert.ok(nodes(payload).every(n=>!n.locked && !n.component && !['html','embed','script','code'].includes(n.type)));
  assert.deepEqual(payload.document.pages[payload.id].settings.customCode,{head:'',bodyStart:'',bodyEnd:''});
  const copy=buildDraft(key);const ids=new Set(nodes(copy).map(n=>n.id));
  assert.ok(nodes(payload).every(n=>!ids.has(n.id)));
  for(const n of nodes(payload).filter(n=>n.type==='schedule'))
    assert.equal(n.dataBindings.schedule.source,'schedule_items');
 }
 assert.throws(()=>buildDraft('__proto__'));
 assert.throws(()=>buildDraft('home',{slug:'home'}));
 const home=nodes(buildDraft('home'));
 const pair=home.find(n=>n.name==='Főoldali páros: adás és napló');
 assert.equal(pair.style.gridTemplateColumns,'minmax(0, 6fr) minmax(0, 5fr)');
 assert.equal(pair.responsive.mobile.gridTemplateColumns,'minmax(0, 1fr)');
 assert.deepEqual(pair.children.map(id=>home.find(n=>n.id===id).name),['Következő adás','Most Sancinál']);
 assert.equal(home.filter(n=>n.type==='schedule').length,1);
 assert.deepEqual(home.filter(n=>/^https:\/\//.test(n.props.href??'')).map(n=>n.props.href),[
  'https://www.twitch.tv/sanci9517','https://www.youtube.com/@sanci9517vod','https://www.tiktok.com/@sanci9517twitch']);
 const asset=home.find(n=>n.name==='SANCI-logó');
 assert.ok(authoredNodeHtml(asset,{editor:false}).includes('/assets/sanci-v3/sanci-logo.webp'));
});

const bundle=process.env.SANCI_FIXTURE_WORKER;
test('real local Worker + D1: draft import, admin persistence, private preview, explicit publish, then unpublish',{skip:!bundle},async t=>{
 const origin='https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev';
 const token='sanci-draft-kit-test-only';
 const hash=createHash('sha256').update(token).digest('base64url');
 const mf=new Miniflare(convertV4MiniflareOptions({
  modules:true,compatibilityDate:'2026-09-08',compatibilityFlags:['nodejs_compat'],script:(await readFile(bundle,'utf8')).split('\n//# sourceMappingURL=')[0],
  d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{SITE_MEMBERSHIP_ENFORCEMENT:'enabled'},
  serviceBindings:{ASSETS:async request=>{
   const p=new URL(request.url).pathname;
   if(!/^[a-zA-Z0-9._/-]+$/.test(p)||p.includes('..'))return new Response('Not found',{status:404});
   const types={'.page':'text/html','.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
   try{
    return new Response(await readFile(new URL('../../../public'+p,import.meta.url)),
      {headers:{'Content-Type':types[extname(p)]||'application/octet-stream'}});
   }catch{return new Response('Not found',{status:404});}
  }}
 }));
 t.after(async()=>await mf.dispose());
 const db=await mf.getD1Database('DB');
 const seed=`
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,content_json TEXT,
   published_content_json TEXT,published_revision_id TEXT,is_published INTEGER,sort_order INTEGER,
   published_slug TEXT,published_title TEXT,published_description TEXT,published_at TEXT,updated_at TEXT,created_at TEXT,
   archived_at TEXT,parent_page_id TEXT,published_parent_page_id TEXT, UNIQUE(site_id,slug));
 CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT,note TEXT,created_by TEXT,created_at TEXT, UNIQUE(page_id,version));
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT);
 INSERT INTO sites VALUES('site-default','SANCI próba','active');
 INSERT INTO users VALUES('qa','browser-test@example.invalid','QA','admin',1);
 INSERT INTO site_memberships VALUES('qa','site-default','admin','active');
 INSERT INTO sessions VALUES('qa','${hash}','${new Date(Date.now()+3600000).toISOString()}');
 `;
 for(const statement of seed.split(';').map(s=>s.trim()).filter(Boolean))await db.prepare(statement).run();
 const hit=async (path,body,{admin=true}={}) => {
  const headers=new Headers(admin?{cookie:'sanci9517_session='+token}:{});
  if(body) {headers.set('origin',origin);headers.set('content-type','application/json');}
  return mf.dispatchFetch(origin+path,{headers,redirect:'manual',...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 };
 const json=async(path,body,options,status=200)=>{
  const response=await hit(path,body,options),data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data));return data.data;
 };
 const before=await hit('/',undefined,{admin:false});
 assert.equal(before.headers.get('x-sanci-edition'),'dark-depth-v3');
 const oldBrand=await before.text();

 for (const key of templateKeys){
  const draft=buildDraft(key);
  const admin='/api/admin/editor?pageId='+draft.id;
  const pub='/api/public/pages?slug='+draft.slug;
  const preview=pub+'&preview=1&pageId='+draft.id;
  assert.equal((await hit('/api/admin/pages',draft,{admin:false})).status,401);
  const wrongSite=structuredClone(draft);wrongSite.document.siteId='not-this-site';
  assert.equal((await hit('/api/admin/pages',wrongSite)).status,403);
  const created=await json('/api/admin/pages',draft);
  assert.equal(created.isPublished,false);
  assert.equal((await hit(pub,undefined,{admin:false})).status,404);
  assert.equal((await hit(preview,undefined,{admin:false})).status,401);
  const initial=await json(preview);
  assert.equal(initial.preview.revision,1);
  assert.equal((await hit(preview)).headers.get('x-robots-tag'),'noindex, nofollow');
  const current=(await json(admin)).page;
  const heading=nodes(draft).find(n=>n.type==='heading'&&Number(n.props.level)===1);
  const state=createEditorState(current.document);
  const newLabel='Próba: '+heading.props.text;
  execute(state,{type:'element.content.set',payload:{nodeId:heading.id,content:newLabel}});
  assert.equal(state.document.pages[draft.id].nodes[heading.id].props.text,newLabel);
  const save={pageId:draft.id,document:state.document,expectedVersion:current.version,publish:false};
  const result=await json(admin,save);
  assert.equal(result.published,false);
  assert.equal((await hit(admin,save)).status,409);
  assert.equal((await hit(pub,undefined,{admin:false})).status,404);
  const reloaded=(await json(admin)).page;
  assert.equal(reloaded.document.pages[draft.id].nodes[heading.id].props.text,newLabel);
  assert.equal(saved(await json(preview),heading.id).props.text,newLabel);
  assert.equal((await hit(preview+'&binding='+initial.preview.binding)).status,409);
  const published=await json(admin,{pageId:draft.id,document:reloaded.document,expectedVersion:reloaded.version,expectedParentPageId:null,publish:true});
  assert.equal(published.published,true);
  assert.equal(saved(await json(pub,undefined,{admin:false}),heading.id).props.text,newLabel);
  const rollback=await json(admin,{pageId:draft.id,action:'unpublish',expectedVersion:published.version});
  assert.equal(rollback.published,false);
  assert.equal((await hit(pub,undefined,{admin:false})).status,404);
 }
 assert.equal(await (await hit('/',undefined,{admin:false})).text(),oldBrand);
 await t.test('Chromium: Admin Inspector edit, separate Save and Publish, desktop and mobile public render',{skip:!process.env.CHROMIUM_PATH},async bt=>{
  const {chromium}=await import('playwright');
  const initialPage=buildDraft('about',{slug:'sanci-sablon-kiindulas'});
  await json('/api/admin/pages',initialPage);
  const local=createServer(async(req,res)=>{
   try{
    // Local fixtures only. Do not copy clients' cookies, headers or URLs to a
    // real network. Every request is dispatched inside this Miniflare instance.
    const path=new URL(req.url,'http://127.0.0.1');
    const parts=[];for await(const chunk of req)parts.push(chunk);
    const headers=new Headers({cookie:'sanci9517_session='+token});
    if(parts.length){headers.set('content-type','application/json');headers.set('origin',origin);}
    const response=await mf.dispatchFetch(origin+path.pathname+path.search,
      {method:req.method,headers,redirect:'manual',...(parts.length?{body:Buffer.concat(parts)}:{})});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
   }catch(e){res.writeHead(500).end(String(e));}
  });
  await new Promise(done=>local.listen(0,'127.0.0.1',done));
  bt.after(async()=>await new Promise(done=>local.close(done)));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  bt.after(async()=>await browser.close());
  const base='http://127.0.0.1:'+local.address().port;
  const editor=await browser.newPage({viewport:{width:1440,height:950}});
  const desktop=await browser.newPage({viewport:{width:1440,height:900}});
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  for(const tab of [editor,desktop,mobile])tab.setDefaultTimeout(15000);
  const errors=[]; for(const tab of [editor,desktop,mobile])tab.on('pageerror',e=>errors.push(e.message));
  await editor.goto(base+'/admin/editor?pageId='+initialPage.id);
  const canvas=editor.locator('#canvas');
  await canvas.locator('.node-content').getByText('Szia, Sanci vagyok!',{exact:true}).waitFor();
  const names=[['journal','A meccs után.'],['partnership','Csináljunk együtt valamit.'],['contact','Írj, ha van egy ötleted.'],['about','Szia, Sanci vagyok!'],['schedule','Mikor találkozunk?'],['home','Egy kör még.']];
  let draft;
  for(const [key,headline] of names){
   await editor.locator('#newPage').click();
   await editor.locator('#newPageTemplateCategory').selectOption('sanci');
   assert.equal(await editor.locator('#newPageTemplates [role=radio]:visible').count(),6);
   await editor.locator(`[data-template-id="sanci-native-${key}"]`).click();
   await editor.locator('#newPageName').fill('SANCI Próba '+key);
   const request=editor.waitForRequest(r=>r.method()==='POST'&&new URL(r.url()).pathname==='/api/admin/pages');
   await editor.locator('#createNewPage').click();
   draft=(await request).postDataJSON();
   assert.equal(draft.isPublished,false);
   await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Új piszkozat'));
   await canvas.locator('.node-content').getByText(headline,{exact:true}).waitFor();
   const created=(await json('/api/admin/editor?pageId='+draft.id)).page;
   assert.equal(created.document.pages[draft.id].settings.templateId,'sanci-native-'+key);
   assert.equal(created.isPublished,false);
   assert.equal((await hit('/api/public/pages?slug='+draft.slug,undefined,{admin:false})).status,404);
  }
  const hero=nodes(draft).find(n=>n.name==='Sanci · főcím');
  const pair=nodes(draft).find(n=>n.name==='Főoldali páros: adás és napló');
  const page='/p/'+draft.slug;
  await editor.locator('.rail-btn[data-tab="layers"]').click();
  await editor.locator(`#layersTree .layer-row[data-node-id="${hero.id}"]`).click();
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();
  await editor.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('Sanci · helyi próba');
  await canvas.getByText('Sanci · helyi próba',{exact:true}).waitFor();
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  assert.equal((await hit('/api/public/pages?slug='+draft.slug,undefined,{admin:false})).status,404);
  await editor.reload();await canvas.getByText('Sanci · helyi próba',{exact:true}).waitFor();
  const [previewTab]=await Promise.all([editor.context().waitForEvent('page'),editor.locator('#preview').click()]);
  await previewTab.frameLocator('iframe.preview-viewport').locator('#content-canvas h1').filter({hasText:'Sanci · helyi próba'}).waitFor();
  assert.match(previewTab.url(),/preview=1/);
  assert.equal((await hit('/api/public/pages?slug='+draft.slug,undefined,{admin:false})).status,404);
  await previewTab.close();
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálva'));
  for(const tab of [desktop,mobile]){
   await tab.goto(base+page,{waitUntil:'domcontentloaded'});
   await tab.locator('#content-canvas h1').filter({hasText:'Sanci · helyi próba'}).waitFor();
   const geometry=await tab.locator(`#content-canvas [data-node-id="${pair.id}"]`).evaluate(el=>{
    const [left,right]=el.children;
    const a=left.getBoundingClientRect(),b=right.getBoundingClientRect();
    return {ax:a.x,aw:a.width,ay:a.y,ab:a.bottom,bx:b.x,by:b.y,
      width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth};
   });
   assert.ok(geometry.scroll<=geometry.width+1,JSON.stringify(geometry));
   if(tab===desktop){assert.ok(geometry.bx>=geometry.ax+geometry.aw+10,JSON.stringify(geometry));assert.equal(geometry.ay,geometry.by);}
   else{assert.equal(geometry.ax,geometry.bx);assert.ok(geometry.by>=geometry.ab+10,JSON.stringify(geometry));}
   await tab.waitForFunction(()=>Array.from(document.querySelectorAll('#content-canvas img')).some(i=>i.complete&&i.naturalWidth>0));
  }
  assert.deepEqual(errors,[]);
 });
});
