import test from 'node:test';
import assert from 'node:assert/strict';
import {filterPageCatalog} from '../core/page-catalog-filter.js';
const active=Object.freeze([
 Object.freeze({id:'home',title:'Kezdőlap',slug:'kezdo',publishedSlug:'home',isPublished:true,sortOrder:0}),
 Object.freeze({id:'child',title:'Adásrend',slug:'stream',publishedSlug:'schedule',draftPublicRoute:'/p/adasrend',isPublished:true,hasUnpublishedChanges:true,parentPageId:'home',sortOrder:1}),
 Object.freeze({id:'draft',title:'Új cikk',slug:'uj-cikk',isPublished:false,sortOrder:2})
]);
const archived=Object.freeze([Object.freeze({id:'archive',title:'Régi hírek',slug:'regi-hirek',isPublished:false})]);
const ids=items=>items.map(x=>x.id);
test('no filter keeps full canonical order and both archive and active lists',()=>{
 const r=filterPageCatalog(active,archived);assert.deepEqual(ids(r.active),['home','child','draft']);assert.deepEqual(ids(r.archived),['archive']);assert.equal(r.total,4);assert.equal(r.visible,4);assert.equal(r.reorderAllowed,true);
 assert.equal(r.active[1],active[1]);assert.notEqual(r.active,active);
});
test('Hungarian accent-insensitive token search includes draft/live URL and immediate parent',()=>{
 assert.deepEqual(ids(filterPageCatalog(active,archived,{query:'ADASREND kezdolap'}).active),['child']);
 assert.deepEqual(ids(filterPageCatalog(active,archived,{query:'/p/schedule'}).active),['child']);
 assert.deepEqual(ids(filterPageCatalog(active,archived,{query:'REGI HÍREK'}).archived),['archive']);
 assert.equal(filterPageCatalog(active,archived,{query:'<img onerror=x>'}).visible,0);
});
test('status filter separates live/pending/draft/archive and detects a hidden active editor independently',()=>{
 for(const [status,a,b] of [['published',['home','child'],[]],['pending',['child'],[]],['draft',['draft'],[]],['archived',[],['archive']],['active',['home','child','draft'],[]]]){
  const r=filterPageCatalog(active,archived,{status,currentId:'home'});assert.deepEqual(ids(r.active),a);assert.deepEqual(ids(r.archived),b);assert.equal(r.currentHidden,!a.includes('home'));assert.equal(r.reorderAllowed,false);
 }
});
test('unknown statuses and whitespace do not affect results; zero-result search never loads a different page',()=>{
 const defaults=filterPageCatalog(active,archived,{status:'__proto__',query:'   '});assert.equal(defaults.visible,4);assert.equal(defaults.reorderAllowed,true);
 const zero=filterPageCatalog(active,archived,{query:'absent',currentId:'child'});assert.equal(zero.visible,0);assert.equal(zero.currentHidden,true);assert.equal(zero.reorderAllowed,false);
 assert.deepEqual(ids(active),['home','child','draft']);assert.deepEqual(ids(archived),['archive']);
});
