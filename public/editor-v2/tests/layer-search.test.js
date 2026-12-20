import test from 'node:test';
import assert from 'node:assert/strict';
import {layerSearchText,matchesLayerSearch,normalizeLayerSearch} from '../core/layer-search.js';

test('layer search matches accent-insensitive authored node text and rich text content',()=>{
 const node={name:'Tartalom blokk',type:'richtext',props:{text:'Rövid bevezető',caption:'A közösségünk története',richText:{blocks:[{type:'paragraph',children:[{type:'text',text:'Különleges eseménynaptár'}]}]}}};
 assert.equal(matchesLayerSearch(node,'kozossegunk tortenete'),true);
 assert.equal(matchesLayerSearch(node,'eseménynaptár különleges'),true);
 assert.equal(matchesLayerSearch(node,'nincs ilyen tartalom'),false);
 assert.equal(normalizeLayerSearch('Árvíztűrő tükörfúrógép'),'arvizturo tukorfurogep');
});

test('layer content search includes structured authored copy but omits IDs, URLs and styles',()=>{
 const node={name:'Galéria',type:'gallery',id:'private-node-id',props:{items:[{title:'Nyári fotók',caption:'Első album',href:'https://private.example/secret'}],assetId:'private-asset-id'},style:{color:'#123456'}};
 assert.equal(matchesLayerSearch(node,'nyari elso album'),true);
 assert.equal(matchesLayerSearch(node,'private-node-id'),false);
 assert.equal(matchesLayerSearch(node,'private-asset-id'),false);
 assert.equal(matchesLayerSearch(node,'private.example'),false);
 assert.equal(matchesLayerSearch(node,'#123456'),false);
});

test('layer content search bounds text indexing for unusually large node properties',()=>{
 const node={name:'Large',type:'text',props:{text:'needle'+('x'.repeat(20000))}};
 const indexed=layerSearchText(node);
 assert.ok(indexed.length<=8192);
 assert.equal(matchesLayerSearch(node,'needle'),true);
 assert.equal(matchesLayerSearch(node,'x'.repeat(9000)),false);
});
