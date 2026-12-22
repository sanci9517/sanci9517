import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/admin-integrations.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  function renderTikTokVideoLibrary('),source.indexOf('  function renderProvider('));
class Node {constructor(tag,cls,text=''){this.tag=tag;this.className=cls;this.textContent=text;this.childNodes=[];this.handlers={};this.attributes={};this.isConnected=true;}append(...nodes){this.childNodes.push(...nodes)} replaceChildren(...nodes){this.childNodes=nodes;} setAttribute(k,v){this.attributes[k]=v;} addEventListener(k,v){this.handlers[k]=v;} }
const all=(n)=>[n,...n.childNodes.flatMap(all)];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('TikTok native admin UI displays only clicked lists, safe link sources, handles pagination/errors, and never injects provider markup',async()=>{
 const calls=[];let copied='',mode='ok';const id='1234567890123456789',id2='2234567890123456789';
 const api=async url=>{calls.push(url);if(mode==='limit')throw Error('TIKTOK_VIDEO_RATE_LIMITED');return url.includes('cursor')?{items:[{id:id2,title:'second',publishedAt:'2026-12-01',shareUrl:'https://evil.test',durationSeconds:2}],nextCursor:null}:{items:[{id,title:'<img onerror=alert(1)>',publishedAt:'2026-12-02',shareUrl:`https://www.tiktok.com/@creator/video/${id}`,durationSeconds:5}],nextCursor:123}};
 const fn=vm.runInNewContext(code+';renderTikTokVideoLibrary',{element:(...a)=>new Node(...a),api,URL,Intl,navigator:{clipboard:{writeText:async v=>{copied=v}}}});
 const root=new Node('div');fn(root);assert.equal(calls.length,0);
 const get=(text)=>all(root).find(n=>n.textContent===text);
 const load=get('Videók betöltése');load.handlers.click();await flush();assert.equal(calls.length,1);
 assert.equal(get('<img onerror=alert(1)>').tag,'strong');assert.equal(all(root).some(n=>n.tag==='img'),false);
 await get('Másolás az Editorhoz').handlers.click();assert.equal(copied,`https://www.tiktok.com/@creator/video/${id}`);
 get('Következő videók').handlers.click();await flush();assert.deepEqual(calls,['/api/integrations/tiktok/videos','/api/integrations/tiktok/videos?cursor=123']);
 assert.equal(all(root).filter(n=>n.textContent==='Megnézem a TikTokon').length,1);assert.equal(get('Következő videók').hidden,true);
 mode='limit';load.handlers.click();await flush();assert.equal(all(root).filter(n=>n.tag==='li').length,0);assert.ok(all(root).some(n=>n.textContent.includes('korlátozza a lekérést')));
});
