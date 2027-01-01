import { serveMediaWorkspace } from './media-workspace-fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

test('Admin media search, accessibility and rights metadata editing work on desktop and mobile without overflow',async t=>{
  const root=resolve(import.meta.dirname,'../../public'),patches=[],queries=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if (serveMediaWorkspace(url, res)) return;
    if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1'){
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
    }
    if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.has('usage')){
      res.setHeader('content-type','application/json');
      return res.end(JSON.stringify({ok:true,data:{assetId:url.searchParams.get('usage'),complete:true,references:[{pageId:'page-1',pageTitle:'Bemutatkozás',slug:'about',archived:false,source:'published',nodeId:'hero',nodeName:'Fő szakasz',path:'responsive.mobile.backgroundAssetId'},{pageId:'old',pageTitle:'Régi oldal',slug:'old',archived:true,source:'revision',version:2,nodeId:'photo',nodeName:'Kép',path:'props.assetId'},{source:'template',libraryId:'template-1',libraryName:'Sablon <b>próba</b>',version:3,archived:false,candidate:true},{source:'component-revision',libraryId:'component-1',libraryName:'Fejléc',version:1,archived:true,candidate:true},{source:'protected-library',candidate:true}]}}));
    }
    if(url.pathname==='/api/admin/media'&&req.method==='GET'){
      queries.push(url.searchParams.get('q')||'');
      res.setHeader('content-type','application/json');
      const font=url.searchParams.get('q')==='font';
      return res.end(JSON.stringify({ok:true,data:{assets:font?[{id:'841c2e65-e46e-4764-b234-123456789abc',name:'creator font.woff2',mimeType:'font/woff2',sizeBytes:512,fontWeight:'400',fontStyle:'normal'}]:[{id:'6b1c2e65-e46e-4764-b234-123456789abc',name:'creator portrait.png',mimeType:'image/png',sizeBytes:512,altText:'Régi leírás',caption:'',sourceUrl:'',license:'',rightsHolder:'',rightsExpiresOn:'',rightsConsentStatus:'unknown',previewUrl:'/image.png'}]}}));
    }
    if(url.pathname==='/api/admin/media'&&req.method==='PATCH'){
      let body='';for await(const chunk of req)body+=chunk;patches.push({id:url.searchParams.get('id'),body:JSON.parse(body)});
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:JSON.parse(body)}));
    }
    if(url.pathname==='/image.png'){res.setHeader('content-type','image/png');return res.end(Buffer.from([137,80,78,71,13,10,26,10]))}
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(5000);
  await page.goto(`http://127.0.0.1:${server.address().port}/admin/media`);
  await page.locator('.tile').waitFor();
  assert.match(await page.locator('#mediaLibraryPanel > p.muted').textContent(),/jogtulajdonos.*hozzájárulási állapot.*joglejárat/u);
  assert.match(await page.locator('.media-metadata-warnings').textContent(),/jogtulajdonos adatai közül van hiányzó mező/);
  await page.getByRole('searchbox',{name:'Keresés a médiafájlok között'}).fill('portrait');
  await page.waitForTimeout(300);
  await page.waitForFunction(()=>document.querySelector('#gallery .tile'));
  await page.getByRole('textbox',{name:'creator portrait.png leírása'}).fill('Alkotó félalakos portré');
  await page.getByRole('button',{name:'Leírás mentése'}).click();
  await page.getByText('Mentve',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'creator portrait.png képaláírása'}).fill('Játékos a közvetítői szobában');
  await page.getByRole('button',{name:'Képaláírás mentése'}).click();
  await page.getByText('Képaláírás mentve',{exact:true}).waitFor();
  await page.getByText('Forrás, licenc és felhasználási jogok',{exact:true}).click();
  await page.getByRole('textbox',{name:'creator portrait.png · Eredeti forrás HTTPS-címe'}).fill('https://creator.example/photo');
  await page.getByRole('button',{name:'Eredeti forrás HTTPS-címe mentése'}).click();
  await page.getByText('Eredeti forrás HTTPS-címe mentve.',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'creator portrait.png · Licenc vagy felhasználási feltétel'}).fill('CC BY 4.0');
  await page.getByRole('button',{name:'Licenc vagy felhasználási feltétel mentése'}).click();
  await page.getByText('Licenc vagy felhasználási feltétel mentve.',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'creator portrait.png · Jogtulajdonos vagy engedélyező'}).fill('SANCI9517');
  await page.getByRole('button',{name:'Jogtulajdonos vagy engedélyező mentése'}).click();
  await page.getByText('Jogtulajdonos vagy engedélyező mentve.',{exact:true}).waitFor();
  await page.getByLabel('creator portrait.png · Felhasználási jog lejárata').fill('2099-12-31');
  await page.getByRole('button',{name:'Felhasználási jog lejárata mentése'}).click();
  await page.getByText('Felhasználási jog lejárata mentve.',{exact:true}).waitFor();
  await page.getByLabel('creator portrait.png · Engedélyezési állapot').selectOption('granted');
  await page.getByRole('button',{name:'Engedélyezési állapot mentése'}).click();
  await page.getByText('Engedélyezési állapot mentve.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.media-metadata-warnings')?.dataset.state==='complete');
  assert.equal(await page.locator('.media-metadata-warnings').getAttribute('data-state'),'complete','metadata readiness updates after successful saves');
  await page.getByLabel('creator portrait.png · Engedélyezési állapot').selectOption('revoked');
  await page.getByRole('button',{name:'Engedélyezési állapot mentése'}).click();
  await page.getByText('Engedélyezési állapot mentve.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.media-metadata-warnings')?.textContent.includes('engedély visszavont'));
  assert.match(await page.locator('.media-metadata-warnings').textContent(),/engedély visszavont: új publikálás tiltva/);
  await page.getByLabel('creator portrait.png · Felhasználási jog lejárata').fill('2020-01-01');
  await page.getByRole('button',{name:'Felhasználási jog lejárata mentése'}).click();
  await page.getByText('Felhasználási jog lejárata mentve.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.media-metadata-warnings')?.textContent.includes('határidő lejárt'));
  assert.match(await page.locator('.media-metadata-warnings').textContent(),/határidő lejárt: új publikálás tiltva/);
  await page.getByRole('button',{name:'Használati helyek'}).click();
  await page.getByRole('link',{name:/Publikált: Bemutatkozás/}).waitFor();
  assert.match(await page.locator('.media-usage').textContent(),/Korábbi verzió v2 · archivált/);
  assert.equal(await page.locator('.media-usage a').getAttribute('href'),'/admin/editor?pageId=page-1');
  assert.match(await page.locator('.media-usage').textContent(),/Mentett sablon v3: Sablon <b>próba<\/b> · lehetséges médiafüggőség/);
  assert.match(await page.locator('.media-usage').textContent(),/Korábbi komponensverzió v1 · archivált: Fejléc/);
  assert.match(await page.locator('.media-usage').textContent(),/Nem részletezhető könyvtári függőség/);
  assert.equal(await page.locator('.media-usage a').count(),1,'library candidates must not impersonate navigable page IDs');
  assert.equal(await page.locator('.media-usage b').count(),0,'library names are rendered as text, never markup');
  const dialog=page.getByRole('dialog',{name:'Média használati helyei'});
  await dialog.waitFor();
  assert.ok(await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<=2;}));
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('button',{name:'Használati helyek'}).evaluate(e=>e===document.activeElement),true);
  await page.getByRole('searchbox',{name:'Keresés a médiafájlok között'}).fill('font');
  const fontTile=page.locator('#gallery .tile').filter({hasText:'creator font.woff2'});
  await fontTile.waitFor();
  await fontTile.getByText('Betűkészlet-változat',{exact:true}).click();
  await fontTile.getByRole('textbox',{name:'creator font.woff2 · betűvastagság-tartomány'}).fill('300 700');
  await fontTile.getByRole('button',{name:'Betűvastagság mentése'}).click();
  await fontTile.getByText('Betűvastagság mentve.',{exact:true}).waitFor();
  await fontTile.getByLabel('creator font.woff2 · betűstílus').selectOption('italic');
  await fontTile.getByRole('button',{name:'Betűstílus mentése'}).click();
  await fontTile.getByText('Betűstílus mentve.',{exact:true}).waitFor();
  assert.deepEqual(patches,[
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{altText:'Alkotó félalakos portré'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{caption:'Játékos a közvetítői szobában'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{sourceUrl:'https://creator.example/photo'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{license:'CC BY 4.0'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{rightsHolder:'SANCI9517'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{rightsExpiresOn:'2099-12-31'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{rightsConsentStatus:'granted'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{rightsConsentStatus:'revoked'}},
   {id:'6b1c2e65-e46e-4764-b234-123456789abc',body:{rightsExpiresOn:'2020-01-01'}},
   {id:'841c2e65-e46e-4764-b234-123456789abc',body:{fontWeight:'300 700'}},
   {id:'841c2e65-e46e-4764-b234-123456789abc',body:{fontStyle:'italic'}}
  ]);
  assert.ok(queries.includes('portrait'));
  assert.ok(queries.includes('font'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile library must not create horizontal scrolling');
  await page.setViewportSize({width:1366,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'desktop library must not create horizontal scrolling');
});

test('Admin media library keeps empty and populated creator states isolated in read-only sessions',async t=>{
  const root=resolve(import.meta.dirname,'../../public');
  const servers=[];
  const createTenantServer=({ownerUserId,assets})=>{
    const methods=[],blockedPreferenceWrites=[];
    let releaseDelayedQuery,signalDelayedQuery;
    const delayedQueryStarted=new Promise(resolveStarted=>{signalDelayedQuery=resolveStarted;});
    const delayedQueryGate=new Promise(resolveGate=>{releaseDelayedQuery=resolveGate;});
    const server=createServer(async(req,res)=>{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname.startsWith('/api/'))methods.push({method:req.method,path:url.pathname,query:url.search});
      if(url.pathname==='/api/auth/session'&&req.method==='GET'){
        res.writeHead(200,{'content-type':'application/json'});
        return res.end(JSON.stringify({ok:true,data:{authenticated:true,user:{id:ownerUserId,role:'admin'}}}));
      }
      if(url.pathname==='/api/admin/ui-preferences'&&req.method==='GET'){
        res.writeHead(200,{'content-type':'application/json'});
        return res.end(JSON.stringify({ok:true,data:{ownerUserId,theme:'light',experience:'advanced',focusModules:['media'],recentRoutes:[],revision:1}}));
      }
      if(url.pathname==='/api/admin/ui-preferences'&&req.method==='POST'){
        blockedPreferenceWrites.push({method:req.method,path:url.pathname});
        res.writeHead(403,{'content-type':'application/json'});
        return res.end(JSON.stringify({ok:false,error:{code:'READ_ONLY_FIXTURE'}}));
      }
      if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1'){
        res.writeHead(200,{'content-type':'application/json'});
        return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
      }
      if(url.pathname==='/api/admin/media'&&req.method==='GET'){
        const query=(url.searchParams.get('q')||'').trim().toLocaleLowerCase('hu');
        if(query==='d06-late-response'){
          signalDelayedQuery();
          await delayedQueryGate;
        }
        res.writeHead(200,{'content-type':'application/json'});
        const filteredAssets=query?assets.filter(item=>item.name.toLocaleLowerCase('hu').includes(query)):assets;
        return res.end(JSON.stringify({ok:true,data:{assets:filteredAssets,siteQuotaBytes:100_000_000,quota:{usedBytes:assets.reduce((sum,item)=>sum+item.sizeBytes,0),activeBytes:assets.reduce((sum,item)=>sum+item.sizeBytes,0),archivedBytes:0,remainingBytes:100_000_000-assets.reduce((sum,item)=>sum+item.sizeBytes,0)}}}));
      }
      if(url.pathname.startsWith('/api/')){
        res.writeHead(405,{'content-type':'application/json'});
        return res.end(JSON.stringify({ok:false,error:{code:'READ_ONLY_FIXTURE'}}));
      }
      let pathname=url.pathname;
      if(pathname==='/admin/media')pathname='/admin-media.html';
      const file=resolve(root,'.'+pathname);
      if(!file.startsWith(root+'/'))return res.writeHead(403).end();
      try{
        res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');
        res.end(await readFile(file));
      }catch{return res.writeHead(404).end();}
    });
    return new Promise((resolveServer,reject)=>{
      server.once('error',reject);
      server.listen(0,'127.0.0.1',()=>resolveServer({server,methods,blockedPreferenceWrites,origin:`http://127.0.0.1:${server.address().port}`,delayedQueryStarted,releaseDelayedQuery}));
    });
  };
  const emptyTenant=await createTenantServer({ownerUserId:'creator-empty-fixture',assets:[]});
  const populatedTenant=await createTenantServer({ownerUserId:'creator-populated-fixture',assets:[{
    id:'2f5ef72e-d75e-48f4-9cc5-cdc5d64ec4ae',name:'creator-b-only.wav',mimeType:'audio/wav',sizeBytes:12,
    altText:'',caption:'',sourceUrl:'',license:'',rightsHolder:'',rightsExpiresOn:'',rightsConsentStatus:'unknown'
  }]});
  servers.push(emptyTenant,populatedTenant);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const emptyContext=await browser.newContext({viewport:{width:390,height:844}});
  const populatedContext=await browser.newContext({viewport:{width:390,height:844}});
  t.after(async()=>{
    await emptyContext.close();
    await populatedContext.close();
    await browser.close();
    await Promise.all(servers.map(({server})=>new Promise(done=>server.close(done))));
  });
  const emptyPage=await emptyContext.newPage(),populatedPage=await populatedContext.newPage();
  emptyPage.setDefaultTimeout(5000);populatedPage.setDefaultTimeout(5000);
  await Promise.all([
    emptyPage.goto(`${emptyTenant.origin}/admin/media`),
    populatedPage.goto(`${populatedTenant.origin}/admin/media`)
  ]);
  const explanatory='Még nincs feltöltött médiafájl.';
  await emptyPage.locator('#gallery .empty').filter({hasText:explanatory}).waitFor();
  await populatedPage.locator('#gallery .tile .name').filter({hasText:'creator-b-only.wav'}).waitFor();
  assert.equal(await emptyPage.locator('#gallery .empty').textContent(),explanatory);
  assert.equal(await emptyPage.locator('#gallery .tile').count(),0);
  assert.match(await emptyPage.locator('#mediaListStatus').textContent(),/^Nincs találat\.$/u);
  assert.equal(await populatedPage.locator('#gallery .tile').count(),1);
  assert.equal(await populatedPage.locator('#gallery .tile .name').textContent(),'creator-b-only.wav');
  assert.doesNotMatch(await emptyPage.locator('#gallery').textContent(),/creator-b-only\.wav/u);
  assert.doesNotMatch(await populatedPage.locator('#gallery').textContent(),/Még nincs feltöltött médiafájl\./u);
  await Promise.all([emptyPage.reload(),populatedPage.reload()]);
  await emptyPage.locator('#gallery .empty').filter({hasText:explanatory}).waitFor();
  await populatedPage.locator('#gallery .tile .name').filter({hasText:'creator-b-only.wav'}).waitFor();
  assert.equal(await emptyPage.locator('#gallery .tile').count(),0,'the empty creator stays empty after reload');
  assert.equal(await populatedPage.locator('#gallery .tile').count(),1,'the populated creator keeps its own media after reload');
  await populatedPage.getByRole('searchbox',{name:'Keresés a médiafájlok között'}).fill('D06-20261214-A.png');
  const filteredEmptyMessage='Nincs találat a megadott keresésre vagy szűrőkkel.';
  await populatedPage.locator('#gallery .empty').filter({hasText:filteredEmptyMessage}).waitFor();
  assert.equal(await populatedPage.locator('#gallery .empty').textContent(),'Nincs találat a megadott keresésre vagy szűrőkkel. Töröld a keresést, vagy használd a “Szűrők alaphelyzetbe” műveletet.');
  assert.match(await populatedPage.locator('#mediaListStatus').textContent(),/^Nincs találat a megadott keresésre vagy szűrőkkel\.$/u);
  assert.doesNotMatch(await populatedPage.locator('#gallery').textContent(),/Még nincs feltöltött médiafájl\./u,
    'a populated library with a zero-match search must not claim that no media was uploaded');
  await populatedPage.getByRole('button',{name:'Keresés törlése'}).click();
  await populatedPage.locator('#gallery .tile .name').filter({hasText:'creator-b-only.wav'}).waitFor();
  assert.equal(await populatedPage.locator('#gallery .tile').count(),1,'clearing search restores the populated library');
  await populatedPage.getByRole('searchbox',{name:'Keresés a médiafájlok között'}).fill('D06-late-response');
  await populatedTenant.delayedQueryStarted;
  const clearedResponse=populatedPage.waitForResponse(response=>{
    const url=new URL(response.url());
    return response.request().method()==='GET'&&url.pathname==='/api/admin/media'&&!url.searchParams.has('q');
  });
  await populatedPage.getByRole('button',{name:'Keresés törlése'}).click();
  assert.equal((await clearedResponse).status(),200,'query-only clear completes before the deliberately delayed zero-match response');
  await populatedPage.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.startsWith('1 médiafájl betöltve'));
  const lateResponse=populatedPage.waitForResponse(response=>new URL(response.url()).searchParams.get('q')==='D06-late-response');
  populatedTenant.releaseDelayedQuery();
  assert.equal((await lateResponse).status(),200);
  await populatedPage.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.startsWith('1 médiafájl betöltve'));
  assert.equal(await populatedPage.locator('#gallery .tile .name').textContent(),'creator-b-only.wav',
    'a delayed obsolete zero-match response cannot replace the newer cleared-search result');
  assert.ok(emptyTenant.methods.filter(item=>item.path==='/api/admin/media').length>=2,
    'the empty tenant receives an initial and reload list/status read');
  assert.ok(populatedTenant.methods.filter(item=>item.path==='/api/admin/media').length>=2,
    'the populated tenant receives an initial and reload list/status read');
  assert.equal(emptyTenant.methods.some(item=>item.path==='/api/admin/media'&&item.method!=='GET'),false,
    'the empty tenant media API is read-only throughout the visit and reload');
  assert.equal(populatedTenant.methods.some(item=>item.path==='/api/admin/media'&&item.method!=='GET'),false,
    'the populated tenant media API is read-only throughout the visit and reload');
  assert.ok(emptyTenant.blockedPreferenceWrites.length>=1,'the empty fixture rejects automatic recent-route preference writes');
  assert.ok(populatedTenant.blockedPreferenceWrites.length>=1,'the populated fixture rejects automatic recent-route preference writes');
});


test('Admin image upload supports real progress, explicit retry and cancellation without automatic duplicates',async t=>{
 const root=resolve(import.meta.dirname,'../../public');let uploads=0,saved=false;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if (serveMediaWorkspace(url, res)) return;
    if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1'){
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
    }
  if(url.pathname==='/api/admin/media'&&req.method==='GET'){
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:true,data:{assets:saved?[{id:'6b1c2e65-e46e-4764-b234-123456789abc',name:'portrait.png',sizeBytes:120,altText:'',previewUrl:'/image.png'}]:[],siteQuotaBytes:100_000_000,quota:{usedBytes:saved?120:0,activeBytes:saved?120:0,archivedBytes:0,remainingBytes:100_000_000-(saved?120:0)}}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='POST'){
   const name=url.searchParams.get('name');assert.ok(['portrait.png','cancel.png','custom-font.woff2'].includes(name));
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   assert.ok(Buffer.concat(chunks).length>0);uploads++;
   res.setHeader('content-type','application/json');
   if(uploads===1){res.statusCode=503;return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_STORAGE_FAILED'}}))}
   if(uploads===2){saved=true;res.statusCode=201;return res.end(JSON.stringify({ok:true,data:{id:'6b1c2e65-e46e-4764-b234-123456789abc'}}))}
   if(uploads===3){res.statusCode=200;return res.end(JSON.stringify({ok:true,data:{id:'6b1c2e65-e46e-4764-b234-123456789abc',duplicate:true}}))}
   if(uploads===5){res.statusCode=409;return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_QUOTA_EXCEEDED'}}))}
   if(uploads>=6){assert.equal(req.headers['content-type'],'font/woff2');res.statusCode=201;return res.end(JSON.stringify({ok:true,data:{id:'841c2e65-e46e-4764-b234-123456789abc'}}))}
   return setTimeout(()=>{if(!res.destroyed){res.statusCode=201;res.end(JSON.stringify({ok:true,data:{id:'ignored-after-abort'}}))}},1800);
  }
  if(url.pathname==='/image.png'){res.setHeader('content-type','image/png');return res.end(Buffer.from([137,80,78,71,13,10,26,10]))}
  const file=resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(6000);
 await page.goto('http://127.0.0.1:'+server.address().port+'/admin/media#mediaUploadPanel');
 const file={name:'portrait.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64')};
 await page.locator('#imageInput').setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('not an image')});
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByText('Kép, hang, WebM, WOFF2 vagy támogatott Lottie JSON/.lottie v2 fájlt válassz, legfeljebb 4 MiB méretben.',{exact:true}).waitFor();
 assert.equal(uploads,0,'unsupported files must not reach the server');
 await page.locator('#imageInput').setInputFiles(file);
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByText(/A tárhely jelenleg nem elérhető/).waitFor();
 assert.equal(uploads,1,'failed upload sends one request only');
 assert.equal(await page.locator('#imageInput').evaluate(el=>el.files.length),1,'file stays selected for explicit retry');
 assert.equal(await page.locator('#uploadProgress').isVisible(),true);
 await page.getByRole('button',{name:'Feltöltés újrapróbálása'}).click();
 await page.getByText('A médiafájl sikeresen bekerült a privát médiatárba.').waitFor();
 await page.locator('.tile').waitFor({state:'attached'});
 assert.equal(uploads,2,'exactly one new request follows manual retry');
 assert.equal(await page.locator('#uploadProgress').evaluate(el=>el.value),100);
 assert.equal(await page.locator('#imageInput').evaluate(el=>el.files.length),0);
 assert.equal(await page.locator('#uploadRetry').isVisible(),false);
 await page.locator('#imageInput').setInputFiles(file);
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByText(/Ez a médiafájl már szerepel a Médiatárban/).waitFor();
 assert.equal(uploads,3,'duplicate response shows reuse, not a new success message');
 await page.locator('#imageInput').setInputFiles({...file,name:'cancel.png'});
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByRole('button',{name:'Feltöltés megszakítása'}).click();
 await page.getByText(/A feltöltést megszakítottad/).waitFor();
 assert.equal(await page.locator('#uploadRetry').isVisible(),false,'cancel is not an automatic retry');
 assert.equal(await page.locator('#uploadButton').isEnabled(),true);
 await page.locator('#imageInput').setInputFiles(file);
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByText('A webhely médiakerete (95,4 MiB) megtelt.',{exact:true}).waitFor();
 assert.equal(uploads,5,'quota failures report the currently loaded site limit');
 const fontBytes=await readFile(resolve(import.meta.dirname,'../../public/assets/sanci-v3/type/inter-latin.woff2'));
 // The browser's native picker on Windows may supply a legacy MIME alias
 // or no MIME at all. Construct the exact File metadata; Playwright's native
 // setInputFiles otherwise infers font/woff2 from the filename.
 const selectFont=async (mime,name='custom-font.woff2')=>{await page.locator('#imageInput').evaluate((input,{bytes,mime,name})=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(bytes)],name,{type:mime}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));},{bytes:[...fontBytes],mime,name});assert.equal(await page.locator('#imageInput').evaluate(el=>el.files[0].type),mime);};
 for(const [index,mime] of ['application/x-font-woff2','','application/octet-stream','application/font-woff2','application/woff2','application/x-woff2','font/woff2'].entries()){
  await selectFont(mime);
  await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
  await page.getByText('A médiafájl sikeresen bekerült a privát médiatárba.').waitFor();
  assert.equal(uploads,6+index,`WOFF2 ${mime||'empty MIME'} reaches the authenticated upload route with canonical font MIME`);
 }
 for(const [mime,name] of [['image/png','custom-font.woff2'],['text/plain','custom-font.woff2'],['application/x-font-woff2','custom-font.txt'],['application/octet-stream','custom-font.txt']]){
  await selectFont(mime,name);await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
  await page.getByText('Kép, hang, WebM, WOFF2 vagy támogatott Lottie JSON/.lottie v2 fájlt válassz, legfeljebb 4 MiB méretben.',{exact:true}).waitFor();
  assert.equal(uploads,12,`conflicting/disallowed ${mime} ${name} never reaches storage`);
 }
 assert.match(await page.locator('#imageInput').getAttribute('accept'),/(?:^|,)\.woff2(?:,|$)/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile upload controls do not overflow');
 await page.setViewportSize({width:1366,height:900});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'desktop upload controls do not overflow');
});


test('Media library archives only after confirmation and restores in mobile and desktop views',async t=>{
 const root=resolve(import.meta.dirname,'../../public');
 const id='6b1c2e65-e46e-4764-b234-123456789abc';
 let archived=false,used=true;
 const changes=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if (serveMediaWorkspace(url, res)) return;
    if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1'){
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
    }
  if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.has('usage')){
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:true,data:{assetId:id,complete:true,references:used?[{pageId:'page-1',pageTitle:'Bemutatkozás',source:'draft',nodeName:'Kép',path:'props.assetId'}]:[]}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='GET'){
   res.setHeader('content-type','application/json');
   const wanted=url.searchParams.get('state')||'active';
   return res.end(JSON.stringify({ok:true,data:{assets:(wanted==='archived')===archived?[{id,name:'portrait.png',sizeBytes:2048,altText:'Meglévő képleírás',archivedAt:archived?'2026-10-19':null,previewUrl:'/image.png'}]:[]}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='PATCH'){
   let text='';for await(const part of req)text+=part;
   const body=JSON.parse(text);changes.push(body);
   res.setHeader('content-type','application/json');
   if(body.archived&&used){res.statusCode=409;return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_ASSET_IN_USE'}}))}
   archived=body.archived;
   return res.end(JSON.stringify({ok:true,data:{id,archived,changed:true}}));
  }
  if(url.pathname==='/image.png'){res.setHeader('content-type','image/png');return res.end(Buffer.from([137,80,78,71,13,10,26,10]))}
  const file=resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(6000);
 await page.goto('http://127.0.0.1:'+server.address().port+'/admin/media#mediaLibraryPanel');
 await page.locator('.tile').waitFor();
 const archive=page.getByRole('button',{name:'Médiafájl archiválása'});
 await archive.click();
 assert.equal(changes.length,0,'first click must only arm, never archive');
 await page.getByRole('button',{name:'Archiválás megerősítése'}).click();
 await page.getByText(/A médiafájlra oldal vagy korábbi verzió hivatkozik/).waitFor();
 await page.getByRole('link',{name:/Piszkozat: Bemutatkozás/}).waitFor();
 assert.equal(archived,false,'a referenced image remains active');
 await page.getByRole('dialog',{name:'Média használati helyei'}).getByRole('button',{name:'Bezárás'}).click();
 used=false;
 await page.getByRole('button',{name:'Médiafájl archiválása'}).click();
 await page.getByRole('button',{name:'Archiválás megerősítése'}).click();
 await page.getByText('Még nincs feltöltött médiafájl.').waitFor();
 assert.equal(archived,true);
 await page.getByLabel('Médiatár nézet').selectOption('archived');
 await page.locator('.tile').waitFor();
 assert.match(await page.locator('.tile').textContent(),/portrait.png/);
 await page.getByRole('button',{name:'Médiafájl visszaállítása'}).click();
 await page.getByText('Nincs archivált médiafájl.').waitFor();
  assert.equal(await page.locator('#gallery .empty').textContent(),'Nincs archivált médiafájl.');
  assert.equal(await page.locator('#mediaListStatus').textContent(),'Nincs találat.','an unfiltered archived view keeps its own empty-state announcement');
 assert.equal(archived,false);
 await page.getByLabel('Médiatár nézet').selectOption('active');
 await page.locator('.tile').waitFor();
 assert.equal(await page.getByRole('textbox',{name:'portrait.png leírása'}).inputValue(),'Meglévő képleírás');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile lifecycle controls stay within viewport');
 await page.setViewportSize({width:1366,height:900});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'desktop lifecycle controls stay within viewport');
 assert.deepEqual(changes,[{archived:true},{archived:true},{archived:false}]);
});

test('Creator media upload reports its own quota through the tenant-scoped route',async t=>{
 const root=resolve(import.meta.dirname,'../../public');let uploadRequests=0,adminMediaRequests=0;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/creator/tina/library'){
   const html=(await readFile(resolve(root,'admin-media.html'),'utf8')).replace('<main>','<main data-creator-scope="/creator/tina" data-site-role="admin">');
   res.setHeader('content-type','text/html');return res.end(html);
  }
  if(url.pathname==='/api/auth/session'){
   res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{authenticated:true,user:{id:'tina-media-fixture',role:'admin'}}}));
  }
  if(url.pathname==='/creator/tina/ui-preferences'){
   res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{ownerUserId:'tina-media-fixture',theme:'light',experience:'advanced',focusModules:['media'],recentRoutes:[],revision:1}}));
  }
  if(url.pathname==='/api/admin/media')adminMediaRequests++;
  if(url.pathname==='/creator/tina/media'&&req.method==='GET'){
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:true,data:{assets:[],siteQuotaBytes:100_000_000,quota:{usedBytes:0,activeBytes:0,archivedBytes:0,remainingBytes:100_000_000}}}));
  }
  if(url.pathname==='/creator/tina/media'&&req.method==='POST'){
   uploadRequests++;for await(const _chunk of req){}
   res.statusCode=409;res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_QUOTA_EXCEEDED'}}));
  }
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(6000);
 await page.goto('http://127.0.0.1:'+server.address().port+'/creator/tina/library#mediaUploadPanel');
 await page.locator('#uploadButton').waitFor();
 await page.locator('#imageInput').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64')});
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.getByText('A webhely médiakerete (95,4 MiB) megtelt.',{exact:true}).waitFor();
 assert.equal(uploadRequests,1,'Creator upload must use its authenticated site-scoped route');
 assert.equal(adminMediaRequests,0,'Creator upload and list must not fall back to the first tenant Admin API');
});

test('an inconsistent quota refresh cannot leak its limit into the next upload error',async t=>{
 const root=resolve(import.meta.dirname,'../../public');let uploads=0;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(serveMediaWorkspace(url,res))return;
  if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1'){
   res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='GET'){
   const archived=url.searchParams.get('state')==='archived';
   const quota=archived
    ?{usedBytes:0,activeBytes:100,archivedBytes:0,remainingBytes:5_000_000_000}
    :{usedBytes:0,activeBytes:0,archivedBytes:0,remainingBytes:100_000_000};
   res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:true,data:{assets:[],siteQuotaBytes:archived?5_000_000_000:100_000_000,quota}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='POST'){
   uploads++;for await(const _chunk of req){}
   res.statusCode=409;res.setHeader('content-type','application/json');
   return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_QUOTA_EXCEEDED'}}));
  }
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(6000);
 await page.goto('http://127.0.0.1:'+server.address().port+'/admin/media#mediaLibraryPanel');
 await page.waitForFunction(()=>document.querySelector('#mediaQuotaSummary')?.textContent==='Felhasznált: 0 MiB / 95,4 MiB');
 await page.locator('#mediaState').selectOption('archived');
 await page.waitForFunction(()=>document.querySelector('#mediaQuotaSummary')?.textContent==='A tárhelyadatok nem egyeznek. Frissítsd az oldalt.');
 await page.locator('#media-upload-tab').click();
 await page.locator('#imageInput').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64')});
 await page.getByRole('button',{name:'Feltöltés a médiatárba'}).click();
 await page.waitForFunction(()=>document.querySelector('#uploadStatus')?.textContent.includes('megtelt'));
 assert.equal(await page.locator('#uploadStatus').textContent(),'A webhely médiakerete megtelt. Frissítsd a Médiatárat.');
 assert.equal(uploads,1);
});
