import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditorState,activePage,markSaved} from '../core/state.js';
import {execute,executeBatch} from '../core/commands.js';
import {planPageTextReplace,TEXT_REPLACE_LIMITS} from '../core/page-text-replace.js';
import {assertValidEditorDocument} from '../core/validation.js';

const add=(state,type,props={},parentId=activePage(state).rootId,name=type,authored=false)=>{
  execute(state,{type:'element.add',payload:{type,parentId,props,name,authored}});
  return state.selection.primaryId;
};
const run=(text,extra={})=>({type:'text',text,marks:[],...extra});
const rich=(blocks)=>({schemaVersion:1,type:'richtext-document',blocks});
const paragraph=(...children)=>({type:'paragraph',children});
const plan=(state,options)=>planPageTextReplace(activePage(state),options);
const apply=(state,result)=>executeBatch(state,result.actions,{label:'Keresés és csere',atomic:true});

test('literal page search is ordered, bounded, and read-only; replace all is one history step',()=>{
  const state=createEditorState();
  const section=add(state,'section',{},undefined,'Kereső név');
  const first=add(state,'heading',{text:'Márka [x] [X]',level:'2'},section,'Márka rétegnév',true);
  const second=add(state,'text',{text:'Előtte [x] utána'},section);
  const button=add(state,'button',{text:'[x] gomb',href:'/p/x',target:'_self'},undefined,'[x] név',true);
  const link=add(state,'link',{text:'[x] link',href:'https://example.com/x'},undefined,'Link',true);
  const untouched=add(state,'code',{codeSnippet:{code:'[x]'}});
  markSaved(state);
  execute(state,{type:'selection.set',payload:{ids:[first,second],primaryId:second}});
  const before=structuredClone(state.document),selection=structuredClone(state.selection),history=state.history.past.length;
  const result=plan(state,{search:'[x]',replacement:'$& BRAND'});
  assert.equal(result.matchCount,5);
  assert.equal(result.changeCount,5);
  assert.equal(result.changedNodeCount,4);
  assert.equal(result.blockedCount,0);
  assert.deepEqual(result.results.map(item=>item.nodeId),[first,second,button,link]);
  assert.ok(result.results.every(item=>item.status==='ready'));
  assert.ok(result.results[0].before.includes('[x]'));assert.ok(result.results[0].after.includes('$& BRAND'));
  assert.deepEqual(state.document,before);
  assert.equal(state.history.past.length,history);
  assert.equal(state.persistence.dirty,false);
  apply(state,result);
  const changed=activePage(state).nodes;
  assert.equal(changed[first].props.text,'Márka $& BRAND $& BRAND');
  assert.equal(changed[first].name,'Márka rétegnév');assert.equal(changed[first].props.level,'2');
  assert.equal(changed[link].props.href,'https://example.com/x');
  assert.equal(changed[button].props.href,'/p/x');
  assert.equal(changed[button].name,'[x] név');
  assert.deepEqual(changed[untouched],before.pages[before.activePageId].nodes[untouched]);
  assert.equal(state.history.past.length,history+1);
  assert.deepEqual(state.selection,selection);
  assert.equal(state.persistence.dirty,true);
  assertValidEditorDocument(JSON.parse(JSON.stringify(state.document)));
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
  assert.equal(state.persistence.dirty,false);
  execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[first].props.text,'Márka $& BRAND $& BRAND');
});

test('case sensitivity, Unicode matching, literal replacement, and no-op counts',()=>{
  const state=createEditorState();add(state,'text',{text:'ÁRVÍZ árvíz Árvíz árvíz.'});
  const noOp=plan(state,{search:'árvíz',replacement:'árvíz',caseSensitive:true});
  assert.equal(noOp.matchCount,2);assert.equal(noOp.unchangedCount,2);assert.equal(noOp.changeCount,0);assert.equal(noOp.actions.length,0);
  assert.equal(noOp.results[0].status,'unchanged');
  const mixed=plan(state,{search:'árvíz',replacement:'árvíz'});
  assert.equal(mixed.matchCount,4);assert.equal(mixed.changeCount,2);assert.equal(mixed.unchangedCount,2);
  assert.equal(mixed.actions[0].payload.content,'árvíz árvíz árvíz árvíz.');
  assert.equal(plan(state,{search:'árvíz.',replacement:'$1\\'}).actions[0].payload.content,'ÁRVÍZ árvíz Árvíz $1\\');
  assert.equal(plan(state,{search:'\n',replacement:''}).actions.length,0);
});

test('scope includes selected descendants exactly once and keeps page boundaries',()=>{
  const state=createEditorState();
  const section=add(state,'section');
  const first=add(state,'text',{text:'Brand'},section);
  const second=add(state,'text',{text:'Brand'},section);
  const other=add(state,'text',{text:'Brand'});
  const selected=plan(state,{search:'Brand',replacement:'New',selectionIds:[first,section,section]});
  assert.deepEqual(selected.actions.map(action=>action.payload.nodeId),[first,second]);
  assert.ok(!selected.actions.some(action=>action.payload.nodeId===other));
  assert.equal(plan(state,{search:'Brand',replacement:'New',selectionIds:[]}).matchCount,0);
  assert.throws(()=>plan(state,{search:'Brand',replacement:'New',selectionIds:['missing']}),/nem elérhető/);
});

test('locked ancestor, locked node, dynamic binding, and oversized result are not silently changed',()=>{
  const state=createEditorState();
  const section=add(state,'section');
  const child=add(state,'text',{text:'A Brand'},section);
  const locked=add(state,'link',{text:'Brand'});
  const dynamic=add(state,'text',{text:'Brand'});
  execute(state,{type:'element.update',payload:{nodeId:dynamic,patch:{dataBindings:{text:{source:'widget'}}}}});
  const big=add(state,'text',{text:'a'.repeat(19999)+' Brand'},undefined,'Big');
  execute(state,{type:'element.lock.set',payload:{nodeId:section,locked:true}});
  execute(state,{type:'element.lock.set',payload:{nodeId:locked,locked:true}});
  const normal=add(state,'text',{text:'Brand'});
  const result=plan(state,{search:'Brand',replacement:'replacement'});
  assert.equal(result.matchCount,5);assert.equal(result.blockedCount,4);assert.equal(result.blockedNodeCount,4);
  assert.equal(result.changeCount,1);
  assert.deepEqual(result.results.map(({nodeId,status})=>[nodeId,status]),[[child,'locked'],[locked,'locked'],[dynamic,'invalid'],[big,'invalid'],[normal,'ready']]);
  apply(state,result);
  assert.equal(activePage(state).nodes[normal].props.text,'replacement');
  assert.equal(activePage(state).nodes[child].props.text,'A Brand');
  assert.equal(activePage(state).nodes[locked].props.text,'Brand');
  assert.equal(activePage(state).nodes[dynamic].props.text,'Brand');
  assert.ok(activePage(state).nodes[big].props.text.endsWith(' Brand'));
});

test('Rich Text replacement preserves inline marks, styles, link attributes, lists and table geometry',()=>{
  const state=createEditorState();
  const source=rich([
    paragraph(run('sanci ',{marks:['bold'],styles:{color:'#112233'}}),run('SANCI',{link:{href:'https://example.com/sanci',target:'_blank',rel:'noopener noreferrer'}}),run(' san'),run('ci')),
    {type:'numbered-list',items:[[run('sanci list')],[run('keep')]]},
    {type:'table',rows:[{cells:[{header:true,colSpan:2,children:[run('sanci cell')]}]},{cells:[{header:false,children:[run('keep')]},{header:false,children:[run('sanci last')]}]}]}
  ]);
  const id=add(state,'richtext',{richText:source});
  const result=plan(state,{search:'sanci',replacement:'brand'});
  assert.equal(result.matchCount,5);assert.equal(result.changeCount,5);assert.equal(result.actions.length,1);
  assert.equal(result.actions[0].type,'richtext.content.set');
  apply(state,result);
  const updated=activePage(state).nodes[id].props.richText;
  assert.equal(updated.blocks[0].children[0].text,'brand ');
  assert.deepEqual(updated.blocks[0].children[0].marks,['bold']);
  assert.deepEqual(updated.blocks[0].children[0].styles,{color:'#112233'});
  assert.equal(updated.blocks[0].children[1].text,'brand');
  assert.deepEqual(updated.blocks[0].children[1].link,source.blocks[0].children[1].link);
  assert.equal(updated.blocks[0].children[2].text,' san');assert.equal(updated.blocks[0].children[3].text,'ci');
  assert.equal(updated.blocks[1].items[0][0].text,'brand list');
  assert.equal(updated.blocks[2].rows[0].cells[0].colSpan,2);
  assert.equal(updated.blocks[2].rows[1].cells[1].children[0].text,'brand last');
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id].props.richText,source);
});

test('malformed/legacy richtext normalization cannot silently remove original metadata',()=>{
  const state=createEditorState();
  const id=add(state,'richtext',{richText:rich([paragraph(run('Brand',{unknownExtension:'preserve me'}))])});
  const result=plan(state,{search:'Brand',replacement:'New'});
  assert.equal(result.matchCount,1);assert.equal(result.blockedCount,1);
  assert.equal(result.results[0].status,'invalid');assert.equal(result.actions.length,0);
  assert.equal(activePage(state).nodes[id].props.richText.blocks[0].children[0].unknownExtension,'preserve me');
});

test('invalid input, over-cap matches, UTF-8 page size, malformed hierarchy, and empty replacement',()=>{
  const state=createEditorState();
  add(state,'text',{text:'x'.repeat(TEXT_REPLACE_LIMITS.matchCount+1)});
  assert.throws(()=>plan(state,{search:'x',replacement:'y'}),/Túl sok találat/);
  for(const options of [{search:''},{search:'x'.repeat(257)},{search:'a',replacement:'c'.repeat(2001)},{search:'a',replacement:4},{search:'a',caseSensitive:'false'}]){
    assert.throws(()=>plan(state,options));
  }
  const large=createEditorState();
  // 8 resulting plain nodes each below the per-node 20k-character limit,
  // but Hungarian UTF-8 bytes and the duplicated legacy text/content fields
  // together exceed the actual Page Model Save limit.
  for(let i=0;i<8;i++)add(large,'text',{text:'z'.repeat(10)});
  assert.throws(()=>plan(large,{search:'z',replacement:'ő'.repeat(1000)}),/180 KB/);
  const page=structuredClone(activePage(large));
  page.nodes[page.rootId].children.push('missing');
  assert.throws(()=>planPageTextReplace(page,{search:'z',replacement:''}),/szerkezete/);
  const mismatched=structuredClone(activePage(large));
  mismatched.nodes[mismatched.rootId].id='another-node';
  assert.throws(()=>planPageTextReplace(mismatched,{search:'not found',replacement:''}),/szerkezete/);
  const remove=createEditorState(),id=add(remove,'text',{text:'A hello world'});
  const result=plan(remove,{search:' hello',replacement:''});
  apply(remove,result);assert.equal(activePage(remove).nodes[id].props.text,'A world');
});

test('authored structured text replacement includes exact field paths without changing links, assets, metadata or geometry',()=>{
  const state=createEditorState();
  const list=add(state,'list',{items:[{text:'Márka',href:'/p/marka'},{text:'Márka lista',href:'https://example.com/Márka'}],ordered:true},undefined,'Lista',true);
  const table=add(state,'table',{caption:'Márka táblázat',rows:[['Márka','Fejléc'],['Márka adat','Érték']],sortable:true,header:true},undefined,'Táblázat',true);
  const tabs=add(state,'tabs',{ariaLabel:'Márka fülek',items:[{title:'Márka',text:'Márka tartalom',ctaLabel:'Márka tovább',href:'/p/marka',target:'_self'}]},undefined,'Fülek',true);
  const gallery=add(state,'gallery',{ariaLabel:'Márka képek',items:[{src:'https://example.com/Márka.png',alt:'Márka kép',caption:'Márka felirat',fit:'contain',focalX:20,focalY:60}]},undefined,'Galéria',true);
  const image=add(state,'image',{src:'https://example.com/Márka.png',alt:'Márka kép',caption:'Márka felirat'},undefined,'Kép',true);
  const code=add(state,'code',{code:'Márka'},undefined,'Kód',true);
  markSaved(state);
  const initial=structuredClone(state.document),history=state.history.past.length;
  const result=plan(state,{search:'Márka',replacement:'Új'});
  assert.equal(result.matchCount,14);assert.equal(result.changedNodeCount,5);
  assert.deepEqual(result.results.map(r=>r.nodeId),[list,table,tabs,gallery,image]);
  assert.ok(result.results.find(r=>r.nodeId===table).fields.some(f=>f.label==='2. sor / 1. oszlop'));
  assert.deepEqual(state.document,initial);
  apply(state,result);
  const changed=activePage(state).nodes;
  assert.equal(state.history.past.length,history+1);
  assert.equal(changed[list].props.items[0].text,'Új');
  assert.equal(changed[list].props.items[1].href,'https://example.com/Márka');
  assert.equal(changed[list].props.ordered,true);
  assert.deepEqual(changed[table].props.rows,[['Új','Fejléc'],['Új adat','Érték']]);
  assert.equal(changed[table].props.sortable,true);
  assert.equal(changed[tabs].props.items[0].ctaLabel,'Új tovább');
  assert.equal(changed[tabs].props.items[0].href,'/p/marka');
  assert.equal(changed[gallery].props.items[0].alt,'Új kép');
  assert.equal(changed[gallery].props.items[0].src,'https://example.com/Márka.png');
  assert.equal(changed[gallery].props.items[0].focalX,20);
  assert.equal(changed[image].props.caption,'Új felirat');
  assert.equal(changed[code].props.code,'Márka');
  assertValidEditorDocument(JSON.parse(JSON.stringify(state.document)));
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,initial);
  execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[table].props.caption,'Új táblázat');
});

test('legacy structured list, table, accordion and image descriptions retain canonical profile',()=>{
  const state=createEditorState();
  const list=add(state,'list',{contentModel:{version:1,items:['Márka','más'],ordered:true}});
  const table=add(state,'table',{contentModel:{version:1,rows:[['Márka','Márka'],['adat','még']],rowHeader:true,sortable:true,caption:'Márka'}});
  const accordion=add(state,'accordion',{contentModel:{version:1,items:[{label:'Márka',content:'Márka tartalom'}]}});
  const gallery=add(state,'gallery',{contentModel:{version:1,items:[{src:'https://example.com/Márka.png',alt:'Márka',caption:'Márka leírás'}]}});
  const result=plan(state,{search:'Márka',replacement:'Új'});
  assert.equal(result.matchCount,8);assert.equal(result.changeCount,8);assert.equal(result.actions.length,4);
  apply(state,result);
  const nodes=activePage(state).nodes;
  assert.deepEqual(nodes[list].props.contentModel,{version:1,items:['Új','más'],ordered:true});
  assert.equal(nodes[table].props.contentModel.caption,'Új');
  assert.equal(nodes[table].props.contentModel.rowHeader,true);
  assert.equal(nodes[accordion].props.contentModel.items[0].content,'Új tartalom');
  assert.equal(nodes[gallery].props.contentModel.items[0].src,'https://example.com/Márka.png');
  assert.equal(nodes[gallery].metadata.structuredContentVersion,1);
});

test('oversized structured fields, locked descendants, data bindings, legacy repairs and non-content identifiers are fail-closed',()=>{
  const state=createEditorState();
  const box=add(state,'section');
  const locked=add(state,'table',{rows:[['x']]},box,'Zárolt',true);
  execute(state,{type:'element.lock.set',payload:{nodeId:box,locked:true}});
  const oversized=add(state,'tabs',{items:[{title:'x',text:'x'.repeat(21)}]},undefined,'Hosszú',true);
  const dynamic=add(state,'list',{items:[{text:'x'}]},undefined,'Dinamikus',true);
  execute(state,{type:'element.update',payload:{nodeId:dynamic,patch:{dataBindings:{items:{source:'widget'}}}}});
  const legacy=add(state,'table',{contentModel:{version:1,rows:[['x','ok']],caption:'x',extra:'do not drop'}});
  const good=add(state,'gallery',{items:[{src:'https://example.com/x',alt:'x',caption:'x'}]},undefined,'Kép',true);
  const provider=add(state,'live',{channelLogin:'x',title:'x',showLink:true},undefined,'Twitch',true);
  const code=add(state,'code',{code:'x'},undefined,'Kód',true);
  const initial=structuredClone(state.document);
  const result=plan(state,{search:'x',replacement:'y'.repeat(1000)});
  assert.deepEqual(result.results.map(({nodeId,status})=>[nodeId,status]),[[locked,'locked'],[oversized,'invalid'],[dynamic,'invalid'],[legacy,'invalid'],[good,'ready']]);
  assert.equal(result.actions.length,1);apply(state,result);
  for(const id of [locked,oversized,dynamic,legacy,provider,code])assert.deepEqual(activePage(state).nodes[id],initial.pages[initial.activePageId].nodes[id]);
  assert.equal(activePage(state).nodes[good].props.items[0].src,'https://example.com/x');
});

test('whole words match Unicode boundaries without touching inflections, identifiers or literal punctuation',()=>{
  const state=createEditorState();
  const id=add(state,'text',{text:'Márka, márka! (Márka) Márkás előMárka Márka2 _Márka Márka\u0301 😀Márka'});
  const before=structuredClone(state.document);
  const result=plan(state,{search:'Márka',replacement:'Új',wholeWord:true});
  assert.equal(result.matchCount,4);
  apply(state,result);
  assert.equal(activePage(state).nodes[id].props.text,'Új, Új! (Új) Márkás előMárka Márka2 _Márka Márka\u0301 😀Új');
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);
  assert.equal(plan(state,{search:'Márka',replacement:'Új',wholeWord:true,caseSensitive:true}).matchCount,3);
  assert.equal(plan(state,{search:'(Márka)',replacement:'Új',wholeWord:true}).matchCount,1);
  assert.throws(()=>plan(state,{search:'a',wholeWord:'true'}));
  assert.throws(()=>plan(state,{search:'a',target:'metadata'}));
});

test('whole-word Rich Text matching observes adjacent styled runs without replacing across them',()=>{
  const state=createEditorState();
  const source=rich([paragraph(run('elő'),run('Márka',{marks:['bold']}),run('s '),run('Márka',{marks:['italic']}),run(' '),run('Márka'),run('2')),paragraph(run('Márka'))]);
  const id=add(state,'richtext',{richText:source});
  const result=plan(state,{search:'Márka',replacement:'Új',wholeWord:true});
  assert.equal(result.matchCount,2);
  apply(state,result);
  const blocks=activePage(state).nodes[id].props.richText.blocks;
  assert.equal(blocks[0].children[1].text,'Márka');
  assert.equal(blocks[0].children[3].text,'Új');assert.deepEqual(blocks[0].children[3].marks,['italic']);
  assert.equal(blocks[0].children[5].text,'Márka');assert.equal(blocks[1].children[0].text,'Új');
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id].props.richText,source);
});

test('name-only mode is scoped, protects locked and root layers, and has atomic undo',()=>{
  const state=createEditorState();
  const parent=add(state,'section',{},undefined,'Márka',true);
  const id=add(state,'text',{text:'Márka'},parent,'Márka cím');
  const locked=add(state,'text',{text:'Márka'},undefined,'Márka zárolt');
  const other=add(state,'text',{text:'Márka'},undefined,'Márka2');
  execute(state,{type:'element.lock.set',payload:{nodeId:locked,locked:true}});
  execute(state,{type:'element.update',payload:{nodeId:id,patch:{dataBindings:{text:{source:'widget'}}}}});
  execute(state,{type:'element.update',payload:{nodeId:activePage(state).rootId,patch:{name:'Márka gyökér'}}});
  markSaved(state);
  const before=structuredClone(state.document),history=state.history.past.length;
  const result=plan(state,{search:'Márka',replacement:'Új',wholeWord:true,target:'names'});
  assert.equal(result.matchCount,3);assert.equal(result.blockedCount,1);
  assert.deepEqual(result.actions.map(a=>a.payload.nodeId),[parent,id]);
  assert.deepEqual(state.document,before);
  apply(state,result);
  const page=activePage(state);
  assert.equal(page.nodes[parent].name,'Új');assert.equal(page.nodes[id].name,'Új cím');
  assert.equal(page.nodes[id].props.text,'Márka');assert.equal(page.nodes[id].dataBindings.text.source,'widget');
  assert.equal(page.nodes[locked].name,'Márka zárolt');assert.equal(page.nodes[other].name,'Márka2');
  assert.equal(page.nodes[page.rootId].name,'Márka gyökér');
  assert.equal(state.history.past.length,history+1);
  execute(state,{type:'history.undo'});assert.deepEqual(state.document,before);assert.equal(state.persistence.dirty,false);
  const selected=plan(state,{search:'Márka',replacement:'Új',target:'names',selectionIds:[id]});
  assert.deepEqual(selected.actions.map(a=>a.payload.nodeId),[id]);
  const invalid=plan(state,{search:'Márka',replacement:'',wholeWord:true,target:'names'});
  assert.equal(invalid.actions.length,0);assert.equal(invalid.blockedCount,3);
});

test('name-only mode skips legacy rendered names, fallback form labels and native brand selectors',()=>{
  const state=createEditorState();
  const fallback=add(state,'text',{},undefined,'Réteg örökölt');
  const safe=add(state,'text',{text:'Rögzített tartalom'},undefined,'Réteg szabad');
  const oldSection=add(state,'section',{},undefined,'Réteg régi');
  const authoredSection=add(state,'section',{},undefined,'Réteg modern',true);
  const form=add(state,'form',{},undefined,'Réteg űrlap',true);
  // A real native SANCI scope may use section, button and video names for
  // public renderer decoration; all such names are intentionally excluded.
  const scope=add(state,'section',{},undefined,'SANCI DARK DEPTH · Főoldal',true);
  const button=add(state,'button',{text:'Megnyitás'},scope,'Réteg gomb',true);
  const inside=add(state,'text',{text:'Változatlan'},scope,'Réteg szöveg',true);
  const result=plan(state,{search:'Réteg',replacement:'Új',target:'names',wholeWord:true});
  assert.deepEqual(result.actions.map(a=>a.payload.nodeId),[safe,inside]);
  for(const id of [fallback,oldSection,authoredSection,form,button]){
    assert.equal(result.results.find(r=>r.nodeId===id).status,'invalid',id);
    assert.match(result.results.find(r=>r.nodeId===id).reason,/tartalmi vagy megjelenítési/);
  }
  const ordinary=createEditorState();
  const container=add(ordinary,'section',{},undefined,'Réteg modern',true);
  assert.deepEqual(plan(ordinary,{search:'Réteg',replacement:'Új',target:'names'}).actions.map(a=>a.payload.nodeId),[container]);
});
