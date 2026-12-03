import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roleForSanciNode,matchSanciYouTubeTabs} from '../public/assets/sanci-native-polish.js';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('only recognised editorial sections receive roles',()=>{
 assert.equal(roleForSanciNode({name:'Dark Depth · filmes nyitókép',type:'section'}),'hero');
 assert.equal(roleForSanciNode({name:'Dark Depth · filmes nyitókép',type:'text'}),'');
 assert.equal(roleForSanciNode({name:'constructor',type:'section'}),'');
 assert.equal(roleForSanciNode({name:'Unrelated section',type:'section'}),'');
});
test('YouTube tabs enhance only the verified three links and exact authored tabs',()=>{
 const tabs=['Videók','Shorts','Teljes adások'];
 const urls=['/videos','/shorts','/streams'].map(p=>'https://www.youtube.com/@sanci9517vod'+p);
 assert.equal(matchSanciYouTubeTabs(tabs,urls),true);
 assert.equal(matchSanciYouTubeTabs(tabs,urls.slice().reverse()),true);
 assert.equal(matchSanciYouTubeTabs(tabs,[urls[0],urls[0],urls[2]]),false);
 assert.equal(matchSanciYouTubeTabs(tabs,[...urls,'https://example.test/']),false);
 assert.equal(matchSanciYouTubeTabs(['Shorts','Videók','Teljes adások'],urls),false);
});
test('polish is published-only, has static fallbacks, and respects motion preference',()=>{
 const renderer=get('public/assets/page-renderer.js'),css=get('public/assets/sanci-native-polish.css');
 assert.match(renderer,/decorateSanciNative\(canvas,page,\{slug,enabled:isSanciShowcase&&!preview\}\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/a\[data-dd-inactive\]/);
 assert.match(get('public/visual-page.html'),/page-renderer\.js\?v=20261203-editor-pro-authoring-v1&amp;brand=1/);
});
