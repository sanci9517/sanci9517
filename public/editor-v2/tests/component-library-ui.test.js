import assert from 'node:assert/strict';
import test from 'node:test';
import {filterComponentLibraryEntries,suggestComponentAlternativeName,createComponentAlternativeSnapshot} from '../ui/component-library.js';
import {createDocument,createPage} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {captureEditorBlock} from '../core/editor-blocks.js';
import {validateLibrarySnapshot} from '../core/component-instances.js';
test('component library list search is accent-insensitive, does not mutate order and returns every match',()=>{
 const entries=Object.freeze([{name:'Közösségi CTA'},{name:'Támogató blokk'},{name:'KÖZÖSSÉGI cím'}]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'  KOZOSSEGI  '),[entries[0],entries[2]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'támogató'),[entries[1]]);
 assert.deepEqual(filterComponentLibraryEntries(entries,'nem létezik'),[]);
 assert.deepEqual(filterComponentLibraryEntries(entries,''),entries);
});

test('alternative names are accent-insensitive and bounded without splitting a Unicode code point',()=>{
 assert.equal(suggestComponentAlternativeName(' Közösségi CTA '),'Közösségi CTA – változat');
 const entries=Object.freeze([{name:'KOZOSSEGI CTA – VALTOZAT'},{name:'Közösségi CTA – változat 2'}]);
 assert.equal(suggestComponentAlternativeName('Közösségi CTA',entries),'Közösségi CTA – változat 3');
 const source='🚀'.repeat(80),suggestion=suggestComponentAlternativeName(source);
 assert.ok(suggestion.length<=160);
 assert.ok(suggestion.endsWith(' – változat'));
 assert.ok(!/[\uD800-\uDBFF]$/.test(suggestion.replace(' – változat','')));
 assert.equal(entries.length,2,'name suggestions never modify the library list');
});

function sourceSnapshot(){
 const document=createDocument(createPage(),{modern:true});document.siteId='component-alternatives-site';
 const state=createEditorState(document);
 execute(state,{type:'block.insert',payload:{templateId:'article-outline',parentId:activePage(state).rootId}});
 const captured=captureEditorBlock(state.document,state.selection.primaryId);
 return validateLibrarySnapshot({...captured,name:'Közösségi CTA'},document.siteId);
}

test('a component alternative copies the canonical tree, styles and internal links without modifying its source',()=>{
 const snapshot=sourceSnapshot(),before=structuredClone(snapshot);
 assert.ok(Object.values(snapshot.clipboard.nodes).some(node=>node.interactions.length>0),'fixture contains real internal action targets');
 const variant=createComponentAlternativeSnapshot(snapshot,'  Kampány CTA  ',snapshot.clipboard.siteId);
 assert.deepEqual(variant,{...before,name:'Kampány CTA'});
 assert.notEqual(variant.clipboard,snapshot.clipboard);
 const rootId=variant.clipboard.rootIds[0];
 assert.notEqual(variant.clipboard.nodes[rootId],snapshot.clipboard.nodes[rootId]);
 variant.clipboard.nodes[rootId].name='Másik változat';
 assert.deepEqual(snapshot,before);
});

test('alternative creation retains same-site admission and refuses invalid or equivalent names',()=>{
 const snapshot=sourceSnapshot(),site=snapshot.clipboard.siteId;
 for(const name of ['','   ','<script>','x\n', 'x'.repeat(161),' KOZOSSEGI CTA ']){
  assert.throws(()=>createComponentAlternativeSnapshot(snapshot,name,site),/eltérő, érvényes nevet/);
 }
 assert.throws(()=>createComponentAlternativeSnapshot(snapshot,'Másik változat','foreign-site'),/létrehozó webhelyen/);
 const malformed=structuredClone(snapshot);malformed.clipboard.nodes[malformed.clipboard.rootIds[0]].locked=true;
 assert.throws(()=>createComponentAlternativeSnapshot(malformed,'Másik változat',site),/zárolt/);
 const oversized=structuredClone(snapshot);oversized.clipboard.nodes[oversized.clipboard.rootIds[0]].name='x'.repeat(160001);
 assert.throws(()=>createComponentAlternativeSnapshot(oversized,'Másik változat',site),/nagy/);
});
