import test from 'node:test';
import assert from 'node:assert/strict';
import {layerIsolationScope} from '../core/layer-isolation.js';

const page={rootId:'root',nodes:{
 root:{id:'root',parentId:null,children:['one','two']},
 one:{id:'one',parentId:'root',children:['one-child','one-empty']},
 'one-child':{id:'one-child',parentId:'one',children:['one-grandchild']},
 'one-grandchild':{id:'one-grandchild',parentId:'one-child',children:[]},
 'one-empty':{id:'one-empty',parentId:'one',children:[]},
 two:{id:'two',parentId:'root',children:['two-child']},
 'two-child':{id:'two-child',parentId:'two',children:[]}
}};

test('layer isolation keeps each selected subtree and ancestor path without exposing siblings',()=>{
 assert.deepEqual([...layerIsolationScope(page,['one-child'])].sort(),['one','one-child','one-grandchild','root'].sort());
 assert.deepEqual([...layerIsolationScope(page,['one-empty','two-child'])].sort(),['one','one-empty','root','two','two-child'].sort());
});

test('layer isolation ignores missing IDs and safely stops at malformed parent or child cycles',()=>{
 assert.deepEqual([...layerIsolationScope(page,['missing'])],[]);
 const cyclic={rootId:'a',nodes:{a:{id:'a',parentId:'b',children:['b']},b:{id:'b',parentId:'a',children:['a']}}};
 assert.deepEqual([...layerIsolationScope(cyclic,['b'])].sort(),['a','b']);
});

test('layer isolation does not mutate the Page Model',()=>{
 const before=structuredClone(page);layerIsolationScope(page,['one']);assert.deepEqual(page,before);
});
