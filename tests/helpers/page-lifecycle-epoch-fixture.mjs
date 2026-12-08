// Test-only adapter for pre-existing lifecycle tests: emulate a fresh UI
// read before each old request. New adversarial tests submit exact captured
// or omitted tokens directly, never using this automatic hydration.
export function fixtureEpoch(db,key){const raw=db.prepare('SELECT value_json FROM site_settings WHERE key=?').get(key)?.value_json;return raw===undefined?'initial':JSON.parse(raw);}
export function fixturePageEpoch(db,siteId,id){return fixtureEpoch(db,`editor-page-epoch:v1:${siteId}:${id}`);}
export function fixtureListEpoch(db,siteId){return fixtureEpoch(db,`editor-page-list-epoch:v1:${siteId}`);}
export function observedLifecycleRequest(db,url,options={},siteId='site-default'){
 const pathname=new URL(url).pathname,method=options.method??'GET';
 if(!['/api/admin/editor','/api/admin/pages'].includes(pathname)||!options.body||method==='GET')return new Request(url,options);
 try{
  const body=JSON.parse(options.body);if(!body||typeof body!=='object'||Array.isArray(body))return new Request(url,options);
  const id=body.sourcePageId??body.pageId??(method==='PATCH'||method==='DELETE'?body.id:null);
  if(id&&typeof id==='string'&&!Object.hasOwn(body,'expectedLifecycleToken'))body.expectedLifecycleToken=fixturePageEpoch(db,siteId,id);
  if(pathname==='/api/admin/pages'&&(body.sourcePageId||body.sortOrder!==undefined||body.action==='setParent')&&!Object.hasOwn(body,'expectedListLifecycleToken'))body.expectedListLifecycleToken=fixtureListEpoch(db,siteId);
  if(body.sourcePageId&&!Object.hasOwn(body,'expectedVersion'))body.expectedVersion=db.prepare('SELECT COALESCE(MAX(version),0) AS v FROM editor_revisions WHERE page_id=?').get(body.sourcePageId).v;
  return new Request(url,{...options,body:JSON.stringify(body)});
 }catch{return new Request(url,options);}
}
