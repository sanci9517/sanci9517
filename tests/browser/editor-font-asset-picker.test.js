import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

test('font Inspector picker accepts only site WOFF2 assets and saves a stable Page Model token',async t=>{
 const publicDir=resolve(import.meta.dirname,'../../public'),fontId='f1234567-89ab-4cde-8fab-0123456789ab';
 const requests=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');requests.push({method:req.method,path:url.pathname,mime:url.searchParams.get('mime')});
  if(url.pathname==='/fixture')return res.end('<!doctype html><html><body><main id="fixture"></main></body></html>');
  if(url.pathname==='/api/admin/media'&&req.method==='HEAD')return res.writeHead(url.searchParams.get('id')===fontId?200:404).end();
  if(url.pathname==='/api/admin/media'){
   res.setHeader('Content-Type','application/json');
   return res.end(JSON.stringify({ok:true,data:{assets:url.searchParams.get('mime')==='font/woff2'?[{id:fontId,name:'Creator Display.woff2',mimeType:'font/woff2'}]:[],nextCursor:null}}));
  }
  const file=resolve(publicDir,'.'+url.pathname);
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
  catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const page=await browser.newPage({viewport:{width:900,height:760}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
 await page.evaluate(async()=>{
  const [{renderPropertyInput},{getProperty}]=await Promise.all([
   import('/editor-v2/ui/property-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'),
   import('/editor-v2/core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1')
  ]);
  const field=renderPropertyInput(getProperty('typography.fontFamily'),'Betűtípus','Georgia',value=>{window.savedFont=value;return true});
  document.querySelector('#fixture').append(field);
 });
 const field=page.locator('[data-property-id="typography.fontFamily"]');
 assert.equal(await field.locator('[data-font-asset-picker="true"]').count(),1);
 await field.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await field.getByRole('button',{name:'Creator Display.woff2 kiválasztása'}).click();
 await page.waitForFunction(()=>window.savedFont==='media:f1234567-89ab-4cde-8fab-0123456789ab');
 assert.equal(await field.locator('select').first().inputValue(),'media:f1234567-89ab-4cde-8fab-0123456789ab');
 assert.ok(requests.some(request=>request.path==='/api/admin/media'&&request.mime==='font/woff2'),'the picker asks the site-scoped API for exact WOFF2 only');
 const faceRule=await page.evaluate(async()=>{const {mediaFontFaceRule,normalizeMediaFontFace}=await import('/editor-v2/core/font-registry.js?v=20261222-res013-font-registry-v4');return mediaFontFaceRule('f1234567-89ab-4cde-8fab-0123456789ab','/api/admin/media?id=f1234567-89ab-4cde-8fab-0123456789ab',normalizeMediaFontFace({fontWeight:'300 700',fontStyle:'italic'}))});
 assert.match(faceRule,/font-style:italic;font-weight:300 700/,'the shared browser registry emits the saved exact font descriptors');
 assert.deepEqual(errors,[]);
});
