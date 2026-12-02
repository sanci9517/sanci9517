import assert from 'node:assert/strict';
import test from 'node:test';
import {navigationFields,navigationDefaults,navigationIssue,navigationHtml,normalizePageCatalog,matchPublishedPages} from '../core/authored-navigation.js?v=20261202-editor-widgets-v1';
import {validatedLinkHref} from '../core/richtext-links.js?v=20261202-editor-advanced-v1';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const safeHref=value=>{try{return validatedLinkHref(value)}catch{return ''}};
const hasText=value=>typeof value==='string'?Boolean(value.trim()):typeof value==='number'&&Number.isFinite(value);
const options={esc,safeHref,id:'nav-example'},validationOptions={safeHref,hasText};
const pagination={type:'pagination'},search={type:'search'};
const pages=[{text:'Első',href:'/p/one',current:false},{text:'Középső',href:'/p/two',current:true},{text:'Utolsó',href:'/p/three',current:false}];

test('authored navigation exposes canonical typed fields and usable defaults',()=>{
 const fields=navigationFields((key,label,type,extra={})=>({key,label,type,...extra}));
 assert.deepEqual(fields.pagination.map(field=>field.key),['ariaLabel','showPreviousNext','items']);
 assert.deepEqual(fields.pagination[2].itemFields.map(field=>[field.key,field.type]),[['text','text'],['href','url'],['current','boolean']]);
 assert.deepEqual(fields.search.map(field=>field.key),['ariaLabel','placeholder','buttonText']);
 for(const type of ['pagination','search'])assert.equal(navigationIssue(type,navigationDefaults(type),validationOptions),null);
 assert.deepEqual(navigationDefaults('other'),{});
 assert.equal(navigationHtml({type:'other'},{},options),null);
});
test('manual pagination marks one current page and derives usable previous and next links',()=>{
 const p={...navigationDefaults('pagination'),items:pages,ariaLabel:'Cikkek & hírek'};
 assert.equal(navigationIssue('pagination',p,validationOptions),null);
 const html=navigationHtml(pagination,p,options);
 assert.match(html,/<nav class="creator-pagination" aria-label="Cikkek &amp; hírek">/);
 assert.match(html,/<a href="\/p\/one" rel="prev">Előző oldal<\/a>/);
 assert.match(html,/<a href="\/p\/three" rel="next">Következő oldal<\/a>/);
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
 assert.match(html,/<span class="creator-pagination-current" aria-current="page">Középső<\/span>/);
 assert.doesNotMatch(html,/href="\/p\/two"/);
 const first=navigationHtml(pagination,{...p,items:[{...pages[0],current:true},{...pages[1],current:false},pages[2]]},options);
 assert.doesNotMatch(first,/rel="prev"/);
 assert.match(first,/aria-disabled="true">Előző oldal<\/span>/);
 const last=navigationHtml(pagination,{...p,items:[pages[0],{...pages[1],current:false},{...pages[2],current:true}]},options);
 assert.doesNotMatch(last,/rel="next"/);
 assert.match(last,/aria-disabled="true">Következő oldal<\/span>/);
 assert.doesNotMatch(navigationHtml(pagination,{...p,showPreviousNext:false},options),/Előző oldal|Következő oldal/);
});
test('invalid authored pagination is rejected without making malformed links clickable',()=>{
 for(const items of [[],[{}],[{text:'Nincs aktuális',href:'/p/one'}],[{text:'2',current:true},{text:'3',current:true}],[{text:'1',current:true},{text:'2',href:'javascript:alert(1)'}],[{text:'1',current:true},{text:'2',href:'mailto:user@example.test'}],Array.from({length:41},()=>({text:'1',current:true}))]){
  assert.equal(navigationIssue('pagination',{items},validationOptions)?.field,'items');
 }
 const html=navigationHtml(pagination,{items:[{text:'<img onerror=alert(1)>',href:'javascript:alert(1)',current:true},{text:'Második',href:'javascript:alert(1)',current:true},{text:'Harmadik',href:'//evil.test'}]},options);
 assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
 assert.doesNotMatch(html,/<img|href=|javascript:/);
 assert.match(html,/&lt;img onerror=alert\(1\)&gt;/);
});
test('search requires visible labels and renders escaped, accessible native form with an inert editor variant',()=>{
 const props={...navigationDefaults('search'),ariaLabel:'Oldal <kereső>',buttonText:'Keresés & megnyitás',placeholder:'"Oldalcím"'};
 assert.equal(navigationIssue('search',props,validationOptions),null);
 assert.equal(navigationIssue('search',{...props,ariaLabel:' '},validationOptions)?.field,'ariaLabel');
 assert.equal(navigationIssue('search',{...props,buttonText:''},validationOptions)?.field,'buttonText');
 const html=navigationHtml(search,props,options);
 assert.match(html,/<form[^>]+role="search" aria-label="Oldal &lt;kereső&gt;">/);
 assert.match(html,/<label for="nav-example-page-search">Oldal &lt;kereső&gt;<\/label>/);
 assert.match(html,/<input id="nav-example-page-search" name="q" type="search" maxlength="120"/);
 assert.match(html,/placeholder="&quot;Oldalcím&quot;"/);
 assert.match(html,/Keresés &amp; megnyitás/);
 assert.match(html,/role="status" aria-live="polite" aria-atomic="true"/);
 const editor=navigationHtml(search,props,{...options,editor:true});
 assert.match(editor,/data-search-editor="1"/);
 assert.match(editor,/<input[^>]+ readonly>/);
 assert.match(editor,/<button type="submit" disabled>/);
});
test('public metadata catalog sanitizes invalid, duplicate, and oversized values and searches all query terms ignoring Hungarian accents and case',()=>{
 const catalog=normalizePageCatalog({pages:[
  {slug:'elso-oldal',title:'Élő Adás',description:'Őszi közvetítés',content:{secret:'not retained'}},
  {slug:'masodik-oldal',title:'Műsorrend',description:'Élő adás időpontja'},
  {slug:'harmadik-oldal',title:'Más téma',description:'közvetítés'},
  {slug:'elso-oldal',title:'Duplicate'},
  {slug:'//evil.test',title:'Unsafe'},{slug:'../../admin',title:'Bad'},
  null,{slug:'safe',title:5,description:{secret:'not retained'}},
  {slug:'long-title',title:'X'.repeat(200),description:'Y'.repeat(600)}
 ],truncated:false});
 assert.deepEqual(catalog.pages.map(page=>page.slug),['elso-oldal','masodik-oldal','harmadik-oldal','safe','long-title']);
 assert.deepEqual(catalog.pages[0],{slug:'elso-oldal',title:'Élő Adás',description:'Őszi közvetítés'});
 assert.deepEqual(catalog.pages[3],{slug:'safe',title:'safe',description:''});
 assert.equal(catalog.pages[4].title.length,160);assert.equal(catalog.pages[4].description.length,500);
 assert.deepEqual(matchPublishedPages(catalog.pages,'  ELO  kozvetites ').map(page=>page.slug),['elso-oldal']);
 assert.deepEqual(matchPublishedPages(catalog.pages,'elo adas').map(page=>page.slug),['elso-oldal','masodik-oldal']);
 assert.deepEqual(matchPublishedPages(catalog.pages,'   '),[]);
 assert.deepEqual(matchPublishedPages(catalog.pages,'secret'),[]);
 assert.throws(()=>normalizePageCatalog({pages:[],truncated:'false'}));
 const full=normalizePageCatalog({pages:Array.from({length:101},(_,index)=>({slug:`page-${index}`,title:'Page'})),truncated:false});
 assert.equal(full.pages.length,100);assert.equal(full.truncated,true);
});
