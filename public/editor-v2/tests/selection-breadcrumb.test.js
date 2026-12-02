import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionBreadcrumbModel} from '../ui/selection-breadcrumb.js?v=20261202-editor-feature-batch-v1';
import {MAX_PAGE_HIERARCHY_DEPTH,MAX_PAGE_NODE_COUNT} from '../core/hierarchy-limits.js';

const fixture=()=>({id:'page',rootId:'root',nodes:{
  root:{id:'root',name:'Oldal',parentId:null,children:['section']},
  section:{id:'section',name:' Fejléc ',parentId:'root',children:['title','text']},
  title:{id:'title',name:'Cím',parentId:'section',children:[]},
  text:{id:'text',name:'',type:'text',parentId:'section',children:[]}
}});

test('breadcrumbs reflect the canonical root-to-selection path without mutating page or selection',()=>{
  const page=fixture(),selection={ids:['title'],primaryId:'title'},before=structuredClone({page,selection});
  assert.deepEqual(selectionBreadcrumbModel(page,selection),{kind:'selection',count:1,items:[{id:'root',label:'Oldal'},{id:'section',label:'Fejléc'},{id:'title',label:'Cím'}]});
  assert.deepEqual({page,selection},before);
  assert.deepEqual(selectionBreadcrumbModel(page,{ids:['root'],primaryId:'root'}),{kind:'selection',count:1,items:[{id:'root',label:'Oldal'}]});
  assert.deepEqual(selectionBreadcrumbModel(page,{ids:[],primaryId:null}),{kind:'empty',count:0,items:[]});
});
test('multi-selection counts unique existing nodes and identifies the canonical primary path',()=>{
  const page=fixture();
  assert.deepEqual(selectionBreadcrumbModel(page,{ids:['title','missing','text','title'],primaryId:'text'}),{kind:'selection',count:2,items:[{id:'root',label:'Oldal'},{id:'section',label:'Fejléc'},{id:'text',label:'text'}]});
  assert.equal(selectionBreadcrumbModel(page,{ids:['title','text'],primaryId:'missing'}).items.at(-1).id,'text');
  assert.equal(selectionBreadcrumbModel(page,{ids:['toString','constructor','__proto__'],primaryId:'toString'}).kind,'empty');
});
test('broken, cyclic and adversarial paths fail closed and remain bounded',()=>{
  for(const damage of [
    page=>{page.nodes.title.parentId='missing'},
    page=>{page.nodes.title.parentId='section';page.nodes.section.children=[]},
    page=>{page.nodes.section.parentId='title';page.nodes.title.children=['section']},
    page=>{page.nodes.root.parentId='title'},
    page=>{page.nodes.section.id='different'},
    page=>{page.nodes.section.children=Array(MAX_PAGE_NODE_COUNT).fill('title')},
  ]){
    const page=fixture();damage(page);
    assert.deepEqual(selectionBreadcrumbModel(page,{ids:['title'],primaryId:'title'}),{kind:'unavailable',count:1,items:[]});
  }
  const deep={id:'deep',rootId:'node0',nodes:{}};
  for(let i=0;i<=MAX_PAGE_HIERARCHY_DEPTH+1;i++)deep.nodes['node'+i]={id:'node'+i,parentId:i?'node'+(i-1):null,name:'N'+i,children:i<=MAX_PAGE_HIERARCHY_DEPTH?['node'+(i+1)]:[]};
  const leaf='node'+MAX_PAGE_HIERARCHY_DEPTH;
  assert.equal(selectionBreadcrumbModel(deep,{ids:[leaf],primaryId:leaf}).items.length,MAX_PAGE_HIERARCHY_DEPTH+1);
  assert.equal(selectionBreadcrumbModel(deep,{ids:['node'+(MAX_PAGE_HIERARCHY_DEPTH+1)]}).kind,'unavailable');
  assert.equal(selectionBreadcrumbModel(deep,{ids:Array(MAX_PAGE_NODE_COUNT+1).fill(leaf)}).kind,'unavailable');
});
