import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

test('Media organization UI creates scoped groups, assigns assets and filters without mobile overflow',async t=>{
 const root=resolve(import.meta.dirname,'../../public');
 const folders=[],tags=[{id:'tag-0001',name:'Stream'},{id:'tag-long',name:'SANCI_Közösségi_szimbólum_és_adásborító_hosszú_címke'}],collections=[{id:'collection-1',name:'Klipek'}];
 const patches=[],queries=[],organizationWrites=[];let nextId=1;
 let mediaViews=[],revision=0;
 const mediaViewWrites=[];
 const asset={id:'asset-0001',name:'cover.png',mimeType:'image/png',sizeBytes:321,altText:'',folderId:null,tagIds:[],collectionIds:[],archivedAt:null};
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  res.setHeader('content-type','application/json');
  if(url.pathname==='/api/auth/session')
   return res.end(JSON.stringify({ok:true,data:{authenticated:true,user:{id:"media-owner",role:"admin"}}}));
  if(url.pathname==='/api/admin/ui-preferences'){
   if(req.method==='PUT'){
    let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
    assert.equal(body.ownerUserId,'media-owner');
    assert.equal(body.baseRevision,revision);
    mediaViews=body.mediaViews;mediaViewWrites.push(body);
    revision++;
   }
   return res.end(JSON.stringify({ok:true,data:{ownerUserId:"media-owner",revision,mediaViews}}));
  }

  if(url.pathname==='/api/admin/media'&&req.method==='GET'&&url.searchParams.get('retentionStatus')==='1')
   return res.end(JSON.stringify({ok:true,data:{migrationActive:true,requests:[],complete:true,permanentDeletionAuthorized:false}}));
  if(url.pathname==='/api/admin/media'&&url.searchParams.get('organization')==='1'){
   if(req.method==='GET')return res.end(JSON.stringify({ok:true,data:{folders,tags,collections}}));
   if(req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
    organizationWrites.push({method:'POST',...body});
    const group={id:`${body.kind}-${nextId++}`,name:body.name};
    ({folder:folders,tag:tags,collection:collections})[body.kind].push(group);
    res.statusCode=201;return res.end(JSON.stringify({ok:true,data:{...group,kind:body.kind,assetCount:0}}));
   }
   if(req.method==='PATCH'){
    let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);
    const group=({folder:folders,tag:tags,collection:collections})[body.kind].find(item=>item.id===body.id);
    if(!group){res.statusCode=404;return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_ORGANIZATION_NOT_FOUND'}}));}
    organizationWrites.push({method:'PATCH',...body});group.name=body.name;return res.end(JSON.stringify({ok:true,data:{id:group.id,kind:body.kind,name:group.name}}));
   }
   if(req.method==='DELETE'){
    const kind=url.searchParams.get('kind'),id=url.searchParams.get('id');
    const list=({folder:folders,tag:tags,collection:collections})[kind],index=list.findIndex(item=>item.id===id);
    if(index<0){res.statusCode=404;return res.end(JSON.stringify({ok:false,error:{code:'MEDIA_ORGANIZATION_NOT_FOUND'}}));}
    organizationWrites.push({method:'DELETE',kind,id});list.splice(index,1);if(kind==='folder')asset.folderId=null;if(kind==='tag')asset.tagIds=[];if(kind==='collection')asset.collectionIds=[];
    return res.end(JSON.stringify({ok:true,data:{id,kind,deleted:true}}));
   }
  }
  if(url.pathname==='/api/admin/media'&&req.method==='GET'){
   queries.push(Object.fromEntries(url.searchParams));
   const query=(url.searchParams.get('q')||'').trim().toLocaleLowerCase('hu');
   const included=(!query||asset.name.toLocaleLowerCase('hu').includes(query))&&(!url.searchParams.get('folderId')||url.searchParams.get('folderId')===asset.folderId||url.searchParams.get('folderId')==='root'&&!asset.folderId)&&(!url.searchParams.get('tagId')||asset.tagIds.includes(url.searchParams.get('tagId')))&&(!url.searchParams.get('collectionId')||asset.collectionIds.includes(url.searchParams.get('collectionId')));
   return res.end(JSON.stringify({ok:true,data:{assets:included?[asset]:[],nextCursor:null,quota:{usedBytes:asset.sizeBytes,activeBytes:asset.sizeBytes,archivedBytes:0,remainingBytes:5*1024**3-asset.sizeBytes},siteQuotaBytes:5*1024**3}}));
  }
  if(url.pathname==='/api/admin/media'&&req.method==='PATCH'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);patches.push(body);Object.assign(asset,body);
   return res.end(JSON.stringify({ok:true,data:body}));
  }
  if(url.pathname==='/image.png'){res.setHeader('content-type','image/png');return res.end(Buffer.from([137,80,78,71,13,10,26,10]));}
  const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}
  catch{return res.writeHead(404).end();}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(5000);
 const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
 await page.goto(`http://127.0.0.1:${server.address().port}/admin-media.html`);
 await page.locator('.tile').waitFor();
 for(const width of [320,390,1366]){
   await page.setViewportSize({width,height:844});
   assert.ok(await page.locator('.tile').evaluate(tile=>{
     const r=tile.getBoundingClientRect();
     return Array.from(tile.querySelectorAll('button,input,select')).filter(e=>e.getBoundingClientRect().width>0).every(e=>{const b=e.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;});
   }),'all tile controls fit even with long native select options at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('link',{name:'Fájl feltöltése',exact:true}).click();
 await page.locator('#mediaUploadPanel').waitFor();
 assert.equal(await page.locator('#mediaLibraryPanel').isVisible(),false);
 await page.getByRole('tab',{name:/Médiatár/}).click();
 await page.locator('#mediaLibraryPanel').waitFor();
 assert.equal(await page.locator('#mediaOrganization').evaluate(node=>node.open),false);
 await page.locator('#mediaOrganization summary').click();
 assert.equal(await page.locator('#mediaOrganizationForm').isVisible(),false);
 await page.locator('#mediaOrganizationNew').click();
 const box=await page.locator('#mediaOrganizationDialog').boundingBox();
 assert.ok(Math.abs(box.x+box.width/2-195)<2);
 await page.locator('#mediaOrganizationDialog').getByLabel('Új név').fill('Nincs mentés');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.activeElement?.id==='mediaOrganizationNew');
 assert.deepEqual(folders,[]);
 await page.locator('#mediaOrganizationNew').click();
 assert.equal(await page.locator('#mediaOrganizationDialog').getByLabel('Új név').inputValue(),'');
 await page.getByLabel('Elem típusa').selectOption('folder');
 await page.locator('#mediaOrganizationDialog').getByLabel('Új név').fill('Adás borítók');
 await page.getByRole('button',{name:'Létrehozás'}).click();
 await page.getByText('Mappa létrehozva.').waitFor();
 const folder=folders[0];assert.equal(folder.name,'Adás borítók');
 // Save, reset, reload and reapply through the actual protected entry markup.
 await page.getByLabel('Mappa szűrő').selectOption(folder.id);
 await page.getByLabel('Keresés a médiafájlok között').fill('borító');
 await page.getByLabel('Nézet neve').fill('Adásborítók');
 await page.getByRole('button',{name:'Szűrés mentése'}).click();
 await page.getByText('A nézet mentve. Ez nem módosít médiafájlt.').waitFor();
 assert.equal(mediaViewWrites[0].mediaViews[0].folderId,folder.id);
 await page.getByRole('button',{name:'Szűrők alaphelyzetbe'}).click();
 assert.equal(await page.getByLabel('Mappa szűrő').inputValue(),'');
 await page.reload();
 await page.getByLabel('Mentett médiatári nézet').selectOption({label:'Adásborítók'});
 await page.getByRole('button',{name:'Betöltés',exact:true}).click();
 await page.getByText('Betöltve: Adásborítók').waitFor();
 assert.equal(await page.getByLabel('Mappa szűrő').inputValue(),folder.id);
 assert.equal(await page.getByLabel('Keresés a médiafájlok között').inputValue(),'borító');
 await page.getByRole('button',{name:'Mentett nézet törlése'}).click();
 await page.getByText('A mentett nézet törölve. A médiafájlok megmaradtak.').waitFor();
 assert.deepEqual(mediaViews,[]);
 assert.equal(patches.length,0);
 await page.getByRole('button',{name:'Szűrők alaphelyzetbe'}).click();

 await page.getByLabel('Mappa szűrő').selectOption(folder.id);
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.startsWith('Nincs találat a megadott keresésre vagy szűrőkkel.'));
 assert.equal(await page.locator('#gallery .empty').textContent(),'Nincs találat a megadott keresésre vagy szűrőkkel. Töröld a keresést, vagy használd a “Szűrők alaphelyzetbe” műveletet.','a filtered empty gallery must not claim that no media was uploaded');
 await page.getByLabel('Mappa szűrő').selectOption({label:'Minden mappa'});
 assert.equal(await page.getByLabel('Mappa szűrő').inputValue(),'');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 assert.ok(queries.at(-1)?.folderId===undefined,`clear folder filter should request all assets: ${JSON.stringify(queries.at(-1))}, ${await page.locator('#mediaListStatus').textContent()}`);
 await page.locator('.tile').waitFor();
 await page.getByLabel('cover.png mappája').selectOption(folder.id);
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 await page.getByLabel('Mappa szűrő').selectOption(folder.id);
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 await page.getByLabel('Keresés a médiafájlok között').fill('D06 nincs ilyen keresési kifejezés');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.startsWith('Nincs találat a megadott keresésre vagy szűrőkkel.'));
 assert.equal(await page.locator('#gallery .empty').textContent(),'Nincs találat a megadott keresésre vagy szűrőkkel. Töröld a keresést, vagy használd a “Szűrők alaphelyzetbe” műveletet.');
 const clearResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return response.request().method()==='GET'&&url.pathname==='/api/admin/media'&&url.searchParams.get('folderId')===folder.id&&!url.searchParams.has('q');
 });
 await page.getByRole('button',{name:'Keresés törlése'}).click();
 const clearResult=await clearResponse;
 assert.equal(clearResult.status(),200,'query-only clear receives the retained folder result');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.startsWith('1 médiafájl betöltve'));
 assert.equal(await page.locator('#gallery .tile').count(),1,'settled q-only clear renders only the selected folder asset');
 assert.equal(await page.getByLabel('Keresés a médiafájlok között').inputValue(),'');
 assert.equal(await page.getByLabel('Mappa szűrő').inputValue(),folder.id,'search clear preserves the selected organization filter');
 assert.ok(queries.some(query=>query.folderId===folder.id&&!query.q),'search clear sends only the retained organization filter');
 await page.getByRole('button',{name:'Szűrők alaphelyzetbe'}).click();
 assert.equal(await page.getByLabel('Mappa szűrő').inputValue(),'','full reset separately clears the retained organization filter');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 assert.equal(queries.at(-1)?.folderId,undefined,'full reset requests the unfiltered library');
 const tagResponse=page.waitForResponse(response=>response.request().method()==='PATCH'&&new URL(response.url()).searchParams.get('id')==='asset-0001');
 await page.getByLabel('cover.png címkéi').selectOption('tag-0001');
 await page.getByRole('button',{name:'Címkék mentése'}).click();
 assert.equal((await tagResponse).status(),200);
 await page.waitForFunction(()=>document.querySelector('.media-organization-controls [role=status]')?.textContent==='Mentve.');
 assert.equal(await page.locator('.media-organization-controls [role=status]').textContent(),'Mentve.');
 await page.getByLabel('cover.png gyűjteményei').selectOption('collection-1');
 await page.getByRole('button',{name:'Gyűjtemények mentése'}).click();
 await page.getByText('Mentve.',{exact:true}).waitFor();
 assert.deepEqual(patches,[{folderId:folder.id},{tagIds:['tag-0001']},{collectionIds:['collection-1']}]);
 await page.getByLabel('Gyűjtemény szűrő').selectOption('collection-1');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 await page.getByLabel('Gyűjtemény szűrő').selectOption('');
 await page.waitForFunction(()=>document.querySelector('#mediaListStatus')?.textContent.includes('1 médiafájl'));
 if(!(await page.locator('#mediaOrganization').evaluate(node=>node.open))) await page.locator('#mediaOrganization summary').click();
 const groups=page.locator('#mediaOrganizationKinds');
 await groups.getByRole('button',{name:'Gyűjtemények',exact:true}).click();
 assert.equal(await page.locator('#mediaOrganizationItems .media-organization-item').count(),1);
 assert.equal(await page.getByRole('button',{name:'Gyűjtemény átnevezése: Klipek'}).isVisible(),true);
 await groups.getByRole('button',{name:'Összes',exact:true}).click();
 const actionDialog=page.locator('#mediaOrganizationAction');
 const renameFolder=page.getByRole('button',{name:'Mappa átnevezése: Adás borítók'});
 const beforeCancel=organizationWrites.length;
 await renameFolder.click();await actionDialog.getByLabel('Mappa új neve: Adás borítók').fill('Eldobott név');
 await page.keyboard.press('Escape');await actionDialog.waitFor({state:'hidden'});
 assert.equal(organizationWrites.length,beforeCancel);
 await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Mappa átnevezése: Adás borítók');
 await renameFolder.click();assert.equal(await actionDialog.getByLabel('Mappa új neve: Adás borítók').inputValue(),'Adás borítók');
 const dialogBox=await actionDialog.boundingBox();assert.ok(dialogBox.x>=0&&dialogBox.x+dialogBox.width<=391);

 await page.getByLabel('Mappa új neve: Adás borítók').fill('Stream borítók');
 await page.getByRole('button',{name:'Név mentése'}).click();
 await page.getByText('Mappa átnevezve.').waitFor();
 await page.getByRole('button',{name:'Mappa törlése: Stream borítók'}).click();
 await actionDialog.getByText(/R2-ben lévő fájlok megmaradnak/).waitFor();
 await actionDialog.getByRole('button',{name:'Mégse'}).click();await actionDialog.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Mappa törlése: Stream borítók'}).click();
 await actionDialog.getByRole('button',{name:'Törlés megerősítése'}).click();
 await page.getByText('Mappa törölve; a fájlok megmaradtak.').waitFor();
 assert.equal(asset.folderId,null,'deleting a folder returns its media to root, without deleting the object');
 await page.getByRole('button',{name:'Címke átnevezése: Stream'}).click();
 await page.getByLabel('Címke új neve: Stream').fill('Élő adás');
 await page.getByRole('button',{name:'Név mentése'}).click();
 await page.getByText('Címke átnevezve.').waitFor();
 await page.getByRole('button',{name:'Címke törlése: Élő adás'}).click();
 await actionDialog.getByText(/R2-ben lévő fájlok megmaradnak/).waitFor();
 await actionDialog.getByRole('button',{name:'Mégse'}).click();await actionDialog.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Címke törlése: Élő adás'}).click();
 await actionDialog.getByRole('button',{name:'Törlés megerősítése'}).click();
 await page.getByText('Címke törölve; a fájlok megmaradtak.').waitFor();
 await page.getByRole('button',{name:'Gyűjtemény átnevezése: Klipek'}).click();
 await page.getByLabel('Gyűjtemény új neve: Klipek').fill('Klipválogatás');
 await page.getByRole('button',{name:'Név mentése'}).click();
 await page.getByText('Gyűjtemény átnevezve.').waitFor();
 await page.getByRole('button',{name:'Gyűjtemény törlése: Klipválogatás'}).click();
 await actionDialog.getByText(/R2-ben lévő fájlok megmaradnak/).waitFor();
 await actionDialog.getByRole('button',{name:'Mégse'}).click();await actionDialog.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Gyűjtemény törlése: Klipválogatás'}).click();
 await actionDialog.getByRole('button',{name:'Törlés megerősítése'}).click();
 await page.getByText('Gyűjtemény törölve; a fájlok megmaradtak.').waitFor();
 assert.equal(asset.collectionIds.length,0);
 assert.ok(queries.some(query=>query.folderId===folder.id));
 assert.ok(queries.some(query=>query.collectionId==='collection-1'));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'organization controls fit mobile view');
 await page.setViewportSize({width:1366,height:900});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'organization controls fit desktop view');
 assert.deepEqual(pageErrors,[],'organization controls run without uncaught browser errors');
});
