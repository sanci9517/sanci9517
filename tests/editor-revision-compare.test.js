import assert from 'node:assert/strict';
import test from 'node:test';
import {comparePageRevisionDocuments} from '../public/editor-v2/core/revision-compare.js';

const doc=(nodes,revision=1)=>({type:'sanci-page-document',schemaVersion:1,siteId:'site-a',activePageId:'page-a',revision,pages:{'page-a':{id:'page-a',rootId:'root',nodes}}});

test('page revision comparison identifies added, removed and categorized layer changes without mutating either snapshot',()=>{
 const before=doc({root:{id:'root',type:'root',children:['old','shared']},old:{id:'old',type:'text',name:'Régi',props:{text:'Törlendő'}},shared:{id:'shared',type:'text',name:'Cím',parentId:'root',children:[],props:{text:'Régi szöveg',backgroundColor:'#000'}}});
 const after=doc({root:{id:'root',type:'root',children:['shared','new']},new:{id:'new',type:'image',name:'Új kép',parentId:'root',children:[],props:{}},shared:{id:'shared',type:'text',name:'Cím',parentId:'root',children:[],props:{text:'Új szöveg',backgroundColor:'#fff'}}},2);
 const beforeBytes=JSON.stringify(before),afterBytes=JSON.stringify(after),result=comparePageRevisionDocuments(after,before);
 assert.deepEqual(result.added,['image · Új kép (new)']);assert.deepEqual(result.removed,['text · Régi (old)']);
 assert.deepEqual(result.addedIds,['new']);assert.deepEqual(result.removedIds,['old']);assert.deepEqual(result.changedIds,['root','shared']);
 assert.deepEqual(result.changed.map(item=>item.label),['root (root)','text · Cím (shared)']);
 assert.deepEqual(result.changed.find(item=>item.label.includes('Cím')).categories,['tartalom','stílus']);
 assert.equal(result.currentCount,3);assert.equal(result.historicalCount,3);
 assert.equal(JSON.stringify(before),beforeBytes);assert.equal(JSON.stringify(after),afterBytes);
});

test('page revision comparison refuses snapshots from another page or site',()=>{
 const current=doc({root:{id:'root',type:'root',children:[]}});
 assert.throws(()=>comparePageRevisionDocuments(current,{...doc({root:{id:'root',type:'root',children:[]}}),activePageId:'other'}),/ugyanahhoz az oldalhoz/u);
 assert.throws(()=>comparePageRevisionDocuments(current,{...doc({root:{id:'root',type:'root',children:[]}}),siteId:'site-b'}),/ugyanahhoz az oldalhoz/u);
});

test('page revision comparison reports page and document settings without exposing their values',()=>{
 const before=doc({root:{id:'root',type:'root',children:[]}}),after=structuredClone(before);
 before.pages['page-a'].slug='draft-slug';before.pages['page-a'].metadata={title:'Draft title',description:'Private detail'};
 after.pages['page-a'].slug='published-slug';after.pages['page-a'].metadata={title:'Published title',description:'Other detail'};
 before.themeTokens={primary:'#111'};after.themeTokens={primary:'#222'};
 const result=comparePageRevisionDocuments(before,after);
 assert.deepEqual(result.pageChanges,[{label:'Oldal beállításai',categories:['tartalom']}]);
 assert.deepEqual(result.documentChanges,[{label:'Dokumentum beállításai',categories:['stílus']}]);
 assert.equal(JSON.stringify(result).includes('Private detail'),false);assert.equal(JSON.stringify(result).includes('#111'),false);
});

test('page revision comparison separates responsive, motion, interaction and asset-source categories without exposing values',()=>{
 const before=doc({root:{id:'root',type:'root',children:['item']},item:{id:'item',type:'image',name:'Illustration',parentId:'root',children:[],props:{responsiveLayout:{mobile:{columns:1}},motionSettings:{duration:200},interaction:{event:'click'},mediaSourceId:'old-private-ref'}}});
 const after=structuredClone(before),props=after.pages['page-a'].nodes.item.props;props.responsiveLayout.mobile.columns=2;props.motionSettings.duration=400;props.interaction.event='hover';props.mediaSourceId='new-private-ref';
 const result=comparePageRevisionDocuments(after,before),changed=result.changed.find(item=>item.id==='item');
 assert.deepEqual(changed.categories,['reszponzív','mozgás','viselkedés','forrás']);
 for(const privateValue of ['old-private-ref','new-private-ref'])assert.equal(JSON.stringify(result).includes(privateValue),false);
});
