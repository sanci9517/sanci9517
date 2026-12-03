import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('desktop and drawer fallback keep direct channels and journal separate',()=>{
 const html=get('public/visual-page.html');
 const desktop=html.match(/<nav class="desktop-primary-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
 assert.deepEqual([...desktop.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['/p/twitch','/p/tiktok','/p/youtube','/p/schedule','/p/hirek','/p/community']);
 const drawer=html.match(/<div class="menu-grid" data-canonical-menu>(.*?)<\/div>/s)?.[1];
 assert.match(drawer,/href="\/p\/hirek">Napló/);
 assert.doesNotMatch(drawer,/\/p\/(merch|tartalmak)/);
});
test('published navigation replaces only canonical desktop projection, with safe focus handling',()=>{
 const script=get('public/assets/site.js'),css=get('public/assets/sanci-navigation.css');
 assert.match(script,/dataset.sanciShell==='1'/);
 assert.match(script,/desktop.replaceChildren\(mainFragment\)/);
 assert.match(script,/if\(!fragment.childNodes.length\)return/);
 assert.match(script,/visibleMenuLinks/);
 assert.match(script,/if\(hadPanelFocus\)/);
 assert.match(script,/current.startsWith\('\/p\/naplo-'\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
