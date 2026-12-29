import test from 'node:test';
import assert from 'node:assert/strict';
import { listEditorTemplates, instantiateEditorTemplate as instantiateEditorTemplateForSite, instantiateSavedPageTemplate, filterEditorTemplates } from '../core/editor-templates.js?v=20261207-template-library-v1';
import { assertValidEditorDocument } from '../core/validation.js?v=20261205-studio-tools-v1';

const instantiateEditorTemplate=(templateId,options={})=>instantiateEditorTemplateForSite(templateId,{siteId:'site-default',...options});

test('EDT-041 shared template catalogs require an explicit site before creating a tenant-owned draft',()=>{
  for(const siteId of [undefined,null,'','   ',' site-a','site-a ']){
    assert.throws(()=>instantiateEditorTemplateForSite('creator-home',{siteId,title:'Saját oldal',slug:'sajat-oldal'}),/aktív webhely/i);
  }
  const document=instantiateEditorTemplateForSite('creator-home',{siteId:'site-a',title:'Saját oldal',slug:'sajat-oldal'});
  assert.equal(document.siteId,'site-a');
  assert.equal(document.pages[document.activePageId].status,'draft');
});

test('EDT-041 catalog returns versioned, non-executable preview metadata', () => {
  const first = listEditorTemplates();
  assert.deepEqual(first.map(item => item.id), ['blank-page', 'creator-home', 'creator-schedule','creator-portal','creator-live-hub','creator-video-hub','creator-community','creator-partners','creator-profile','creator-news','creator-contact','creator-event']);
  assert.ok(first.every(item => item.version === 1 && item.schemaVersion === 1));
  assert.ok(first.every(item => item.preview.every(line => typeof line === 'string')));
  first[1].preview[0] = '<img src=x onerror=alert(1)>';
  assert.match(listEditorTemplates()[1].preview[0], /^SAJÁT MÁRKA/);
  assert.match(listEditorTemplates({siteId:'site-default'})[1].preview[0], /^SAJÁT MÁRKA/);
  assert.match(listEditorTemplates()[2].preview[0], /^Következő adások$/);
  assert.ok(first.every(item => !('html' in item) && !('script' in item) && !('customCode' in item)));
});

test('EDT-041 template install creates a valid draft and remaps every node reference', () => {
  const first = instantiateEditorTemplate('creator-home', { title: 'Saját bemutatkozás', slug: 'sajat-bemutatkozas' });
  const second = instantiateEditorTemplate('creator-home', { title: 'Második oldal', slug: 'masodik-oldal' });
  assert.doesNotThrow(() => assertValidEditorDocument(first));
  assert.equal(first.pages[first.activePageId].status, 'draft');
  assert.equal(first.pages[first.activePageId].settings.templateId, 'creator-home');
  assert.deepEqual(first.pages[first.activePageId].settings.customCode, { head: '', bodyStart: '', bodyEnd: '' });
  const nodes = Object.values(first.pages[first.activePageId].nodes);
  const ids = nodes.map(node => node.id);
  assert.equal(new Set(ids).size, ids.length, 'each instance has unique node IDs');
  assert.ok(ids.every(id => !Object.hasOwn(second.pages[second.activePageId].nodes, id)), 'new installs remap every node ID');
  const page = first.pages[first.activePageId];
  for (const node of Object.values(page.nodes)) {
    for (const childId of node.children) assert.equal(page.nodes[childId].parentId, node.id);
  }
  assert.ok(nodes.some(node => node.props?.text === 'Játék. Kikapcsolódás. Közösség.'));
  assert.ok(nodes.every(node => !JSON.stringify(node).includes('/p/twitch')));
});

test('EDT-041 empty start contains only the canonical root and never publishes', () => {
  const document = instantiateEditorTemplate('blank-page', { title: 'Üres indítás', slug: 'ures-inditas' });
  const page = document.pages[document.activePageId];
  assert.doesNotThrow(() => assertValidEditorDocument(document));
  assert.equal(page.status, 'draft');
  assert.equal(Object.keys(page.nodes).length, 1);
  assert.deepEqual(page.nodes[page.rootId].children, []);
  assert.equal(page.settings.templateId, 'blank-page');
  assert.equal(page.isPublished, undefined);
});

test('EDT-041 schedule template is a safe editable draft without invented creator data', () => {
  const first = instantiateEditorTemplate('creator-schedule', { title: 'Menetrendem', slug: 'menetrendem' });
  const second = instantiateEditorTemplate('creator-schedule', { title: 'Másik menetrend', slug: 'masik-menetrend' });
  const page = first.pages[first.activePageId], clone = second.pages[second.activePageId];
  assert.doesNotThrow(() => assertValidEditorDocument(first));
  assert.equal(page.status, 'draft');
  assert.equal(page.isPublished, undefined);
  assert.equal(page.settings.templateId, 'creator-schedule');
  const nodes = Object.values(page.nodes), ids = nodes.map(node => node.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every(id => !Object.hasOwn(clone.nodes, id)), 'separate schedule pages receive disjoint node IDs');
  assert.equal(nodes.filter(node => node.type === 'section').length, 4, 'the schedule and its three editable slots are authored sections');
  assert.ok(nodes.some(node => node.props?.text === 'Írd ide a napot és az időpontot.'));
  assert.ok(nodes.some(node => node.props?.text === 'Írd ide a közösségi eseményed időpontját.'));
  for (const node of nodes) {
    for (const childId of node.children) assert.equal(page.nodes[childId].parentId, node.id);
    assert.equal(Object.hasOwn(node.props || {}, 'href'), false, 'the template invents no channel or community URL');
    assert.equal(Object.hasOwn(node.props || {}, 'assetId'), false, 'the template assumes no media-library assets');
    assert.equal(Object.hasOwn(node.metadata || {}, 'customCode'), false, 'templates cannot ship executable content');
  }
  assert.ok(!JSON.stringify(nodes).includes('http'), 'the starter remains independent of unverified external channels');
});

test('EDT-041 rejects unknown templates and invalid page metadata before creating a document', () => {
  for (const input of [
    ['other-site-template', { title: 'Átvenném', slug: 'atvennem' }],
    ['blank-page', { title: ' ', slug: 'ures' }],
    ['blank-page', { title: 'x'.repeat(161), slug: 'ures' }],
    ['creator-home', { title: 'Oldal', slug: '../live' }],
    ['creator-home', { title: 'Oldal', slug: 'too--many' }]
  ]) assert.throws(() => instantiateEditorTemplate(...input));
  const normalized = instantiateEditorTemplate('creator-home', { title: 'Oldal', slug: 'Uppercase' });
  assert.equal(normalized.pages[normalized.activePageId].slug, 'uppercase');
});

import { validatePageForPublication } from '../core/authored-content.js?v=20261216-safe-svg-v1';
test('composed page templates reuse responsive validated blocks and create independent drafts',()=>{
  for(const entry of listEditorTemplates().slice(3)){
    const a=instantiateEditorTemplate(entry.id,{title:'Teszt oldal',slug:'teszt-oldal'});
    const b=instantiateEditorTemplate(entry.id,{title:'Második oldal',slug:'masodik-oldal'});
    const page=a.pages[a.activePageId],other=b.pages[b.activePageId];
    assertValidEditorDocument(a);
    validatePageForPublication(page);
    assert.equal(page.status,'draft');
    assert.equal(page.settings.templateId,entry.id);
    assert.ok(page.nodes[page.rootId].children.length>=4);
    assert.equal(Object.values(page.nodes).filter(n=>n.type==='heading'&&n.props.level===1).length,1);
    assert.ok(Object.keys(page.nodes).every(id=>!Object.hasOwn(other.nodes,id)));
    for(const node of Object.values(page.nodes)){
      assert.equal(node.component,null);
      for(const child of node.children)assert.equal(page.nodes[child].parentId,node.id);
      for(const interaction of node.interactions||[])assert.ok(Object.hasOwn(page.nodes,interaction.targetId));
    }
    if(['creator-portal','creator-live-hub','creator-community','creator-event'].includes(entry.id)){
      assert.ok(Object.values(page.nodes).some(n=>n.type==='schedule'&&n.dataBindings?.schedule?.source==='schedule_items'));
    }
  }
});

test('template discovery is accent-insensitive, tokenized, category-scoped and does not change catalog',()=>{
  assert.equal(filterEditorTemplates('', 'starter').length,3);
  assert.equal(filterEditorTemplates('', 'full').length,9);
  assert.ok(filterEditorTemplates('elo menetrend','full').some(t=>t.id==='creator-portal'));
  assert.deepEqual(filterEditorTemplates('szponzor egyuttmukodes','full').map(t=>t.id),['creator-partners']);
  assert.deepEqual(filterEditorTemplates('kapcsolat gyakori','full').map(t=>t.id),['creator-contact']);
  assert.deepEqual(filterEditorTemplates('kozvetitesi esemenyoldal','full').map(t=>t.id),['creator-event']);
  assert.deepEqual(filterEditorTemplates('unknown-word'),[]);
  assert.deepEqual(filterEditorTemplates('','invalid'),[]);
  assert.equal(filterEditorTemplates().length,12);
});

test('SANCI templates are listed and instantiated only for the SANCI site scope',()=>{
 const scope={siteId:'site-default'};
 const entries=filterEditorTemplates('', 'sanci', scope);
 assert.equal(entries.length,30);
 assert.deepEqual(entries.slice(0,6).map(item=>item.id),['sanci-native-home','sanci-native-about','sanci-native-schedule','sanci-native-journal','sanci-native-partnership','sanci-native-contact']);
 assert.ok(filterEditorTemplates('adasrend','sanci',scope).some(item=>item.id==='sanci-native-schedule'));
 for(const other of [{}, {siteId:'not-sanci'},{siteId:'site-default '}]){
  assert.deepEqual(filterEditorTemplates('', 'sanci', other),[]);
  assert.throws(()=>instantiateEditorTemplateForSite('sanci-native-home',{...other,title:'Másik oldal',slug:'masik-oldal'}));
 }
 for(const entry of entries){
  const doc=instantiateEditorTemplate(entry.id,{...scope,title:'Próbaoldal',slug:'probaoldal'});
  const page=doc.pages[doc.activePageId];
  assert.equal(page.settings.templateId,entry.id);
  assert.equal(page.status,'draft');
  assert.equal(page.nodes[page.rootId].children.length,entry.sectionCount);
  validatePageForPublication(page);
  assert.equal(Object.values(page.nodes).filter(n=>n.type==='heading'&&Number(n.props.level)===1).length,entry.id==='sanci-native-site-shell'?0:1,entry.id);
  assert.ok(new TextEncoder().encode(JSON.stringify(doc)).length<=175000,entry.id);
  const duplicate=instantiateEditorTemplate(entry.id,{...scope,title:'Másik oldal',slug:'masik-oldal'});
  assert.ok(Object.keys(page.nodes).every(id=>!Object.hasOwn(duplicate.pages[duplicate.activePageId].nodes,id)),entry.id);
 }
});

test('SANCI editorial templates have separate content, real published destinations and honest starter copy',()=>{
 const scope={siteId:'site-default',title:'Oldal',slug:'proba-oldal'};
 const nodes=key=>{const doc=instantiateEditorTemplate('sanci-native-'+key,scope);return Object.values(doc.pages[doc.activePageId].nodes)};
 const links=list=>list.filter(n=>n.type==='link').map(n=>n.props.href);
 const journal=nodes('journal'),partnership=nodes('partnership'),contact=nodes('contact');
 assert.deepEqual(links(journal),['#naplo-irasok','/naplo/duo-jelzes/','/naplo/egy-valtoztatas/','/naplo/hearthstone-elso-pakli/','/naplo/harom-masodperc/','/naplo/indie-elso-este/']);
 assert.ok(partnership.some(n=>n.props.text?.includes('nem korábbi kampányok')));
 assert.deepEqual(links(partnership).filter(href=>!href.startsWith('mailto:')),['/kapcsolat/','/egyuttmukodes/','#pelda']);
 assert.ok(partnership.some(n=>n.accessibility?.id==='pelda'));
 assert.deepEqual(links(contact).map(href=>href.split('?')[0]),['/kapcsolat/','/egyuttmukodes/','/kozosseg/','mailto:sandor.bogadi95@gmail.com','mailto:sandor.bogadi95@gmail.com']);
 assert.ok([...journal,...partnership,...contact].every(n=>!['form','embed','sponsor','script'].includes(n.type)));
});

import {readdirSync} from 'node:fs';
test('every fixed SANCI public route has a unique native template, with no automatic route replacement',()=>{
 const source=new URL('../../_sanci-v3-pages/',import.meta.url);
 const routes=readdirSync(source,{recursive:true}).filter(x=>x.endsWith('.page')).map(x=>x==='home.page'?'/':'/'+x.slice(0,-5)+'/').sort();
 const entries=filterEditorTemplates('', 'sanci', {siteId:'site-default'}).filter(x=>x.publicPath);
 assert.deepEqual(entries.map(x=>x.publicPath).sort(),routes);
 assert.equal(new Set(entries.map(x=>x.id)).size,routes.length);
});

test('explicit SANCI route and site-shell binding is opt-in and site-scoped',()=>{
 const scope={siteId:'site-default',title:'Közös keret'};
 const detached=instantiateEditorTemplate('sanci-native-shop',{...scope,slug:'shop-copy'});
 assert.equal(detached.pages[detached.activePageId].metadata.sanciPublicRoute,undefined);
 assert.throws(()=>instantiateEditorTemplate('sanci-native-shop',{...scope,slug:'sanci-route-shop'}));
 assert.throws(()=>instantiateEditorTemplate('sanci-native-shop',{...scope,slug:'sanci-route-home',bindPublicRoute:true}));
 const bound=instantiateEditorTemplate('sanci-native-shop',{...scope,slug:'sanci-route-shop',bindPublicRoute:true});
 assert.equal(bound.pages[bound.activePageId].metadata.sanciPublicRoute,'/shop/');
 assert.equal(bound.pages[bound.activePageId].status,'draft');
 const shell=instantiateEditorTemplate('sanci-native-site-shell',{...scope,slug:'sanci-site-shell',bindPublicRoute:true});
 assert.equal(shell.pages[shell.activePageId].metadata.sanciSiteShell,true);
 assert.throws(()=>instantiateEditorTemplate('sanci-native-site-shell',{...scope,slug:'sanci-site-shell'}));
 assert.throws(()=>instantiateEditorTemplate('sanci-native-shop',{siteId:'other',title:'Shop',slug:'sanci-route-shop',bindPublicRoute:true}));
});

test('original SANCI editorial pages retain native editable pictures, disclosure, schedule, sponsor and campaign blocks',()=>{
 const scope={siteId:'site-default',title:'Oldal',slug:'proba-oldal'};
 const nodes=key=>{const doc=instantiateEditorTemplate('sanci-native-'+key,scope);return Object.values(doc.pages[doc.activePageId].nodes)};
 const home=nodes('home'),about=nodes('about'),schedule=nodes('schedule'),partnership=nodes('partnership');
 assert.ok(home.some(n=>n.type==='image'&&n.props.src==='/assets/sanci-v3/depth-world.webp'));
 const sponsor=home.find(n=>n.type==='sponsor');assert.equal(sponsor.props.sponsorPurpose,'invitation');assert.equal(sponsor.props.sponsorLayout,'loop');assert.deepEqual(sponsor.props.items,[]);
 assert.ok(home.some(n=>n.type==='schedule'&&n.props.schedule.mode==='next'));
 assert.ok(about.some(n=>n.type==='quote'&&n.props.text==='Tökéletes nincs. Mindig van jobb.'));
 const disclosure=about.find(n=>n.type==='dropdown');
 assert.equal(disclosure.props.openFirst,false);
 assert.equal(disclosure.props.items[0].src,'/assets/sanci-v3/sanci-kapucni.webp');
 assert.equal(disclosure.props.items[0].href,'/merch/');
 assert.ok(schedule.some(n=>n.accessibility?.id==='heti-menetrend'));
 assert.ok(schedule.some(n=>n.type==='schedule'&&n.props.schedule.mode==='week'));
 for(const text of ['Mi lesz a kihívás?','A közös kör','A pillanat, ami megmarad','Legyen egyértelmű, mi fizetett.'])assert.ok(partnership.some(n=>n.props.text===text));
});


test('creator starter preview and draft are scoped to the current tenant, without an implicit canonical identity',()=>{
 const scopeA={siteId:'site-default'},scopeB={siteId:'site-b'};
 for(const scope of [scopeA,scopeB]){
   const template=listEditorTemplates(scope).find(t=>t.id==='creator-home');
   const doc=instantiateEditorTemplate(template.id,{...scope,title:'Saját kezdőlap',slug:'sajat-kezdolap'});
   assert.equal(doc.siteId,scope.siteId);
   assert.equal(doc.pages[doc.activePageId].status,'draft');
   assert.ok(Object.values(doc.pages[doc.activePageId].nodes).some(n=>n.props?.text===template.preview[0]));
   assert.doesNotMatch(JSON.stringify(template),/SANCI9517|Youfreely/);
   assert.doesNotMatch(JSON.stringify(doc),/SANCI9517|Youfreely/);
   assert.match(template.preview[0],/^SAJÁT MÁRKA/);
 }
 assert.equal(filterEditorTemplates('SANCI9517','all',scopeB).length,0);
 assert.equal(listEditorTemplates(scopeB).some(t=>t.category==='sanci'),false);
 assert.equal(listEditorTemplates(scopeA).some(t=>t.category==='sanci'),true,'explicit personal SANCI templates remain available only to its existing site');
});


test('EDT-041 saved page templates stay site-scoped and instantiate as detached, unpublished copies',()=>{
 const source=instantiateEditorTemplate('creator-home',{siteId:'site-default',title:'Forrásoldal',slug:'forras-oldal'});
 const sourcePage=source.pages[source.activePageId];
 sourcePage.metadata.sanciPublicRoute='/';sourcePage.metadata.sanciSiteShell=true;
 const template={id:'a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3',siteId:'site-default',schemaVersion:source.schemaVersion,templateVersion:3,description:'Saját kezdő sablon',document:source};
 const first=instantiateSavedPageTemplate(template,{title:'Első másolat',slug:'elso-masolat',siteId:'site-default'});
 const second=instantiateSavedPageTemplate(template,{title:'Második másolat',slug:'masodik-masolat',siteId:'site-default'});
 const page=first.pages[first.activePageId],other=second.pages[second.activePageId];
 assert.equal(first.siteId,'site-default');assert.equal(page.status,'draft');assert.equal(page.metadata.title,'Első másolat');
 assert.equal(page.metadata.description,'Saját kezdő sablon');assert.equal(page.metadata.sanciPublicRoute,undefined);assert.equal(page.metadata.sanciSiteShell,undefined);
 assert.equal(page.settings.templateId,`saved:${template.id}@3`);
 assert.ok(Object.keys(page.nodes).every(nodeId=>!Object.hasOwn(sourcePage.nodes,nodeId)));
 assert.ok(Object.keys(page.nodes).every(nodeId=>!Object.hasOwn(other.nodes,nodeId)));
 assert.doesNotThrow(()=>assertValidEditorDocument(first));
 assert.throws(()=>instantiateSavedPageTemplate(template,{title:'Másik oldal',slug:'masik-oldal',siteId:'site-b'}),/nem ehhez a webhelyhez/);
 const listed=listEditorTemplates({siteId:'site-default',customTemplates:[{id:template.id,siteId:'site-default',name:'Saját',templateVersion:3,schemaVersion:source.schemaVersion,visibilityScope:'user'}]});
 assert.equal(listed.find(item=>item.id===`saved:${template.id}`).scope,'user');
 assert.ok(!listEditorTemplates({siteId:'site-b',customTemplates:[{id:template.id,siteId:'site-default',name:'Saját',templateVersion:3,schemaVersion:source.schemaVersion,visibilityScope:'user'}]}).some(item=>item.id===`saved:${template.id}`));
});

test('saved template category and description filters are site-scoped, accent-insensitive and do not change factory types',()=>{
 const customTemplates=[
  {id:'a',siteId:'site-a',name:'Közös',description:'Élő esemény',category:'campaign',templateVersion:1,schemaVersion:1,visibilityScope:'site'},
  {id:'b',siteId:'site-a',name:'Privát',description:'Bemutatkozás',category:'creator',templateVersion:1,schemaVersion:1,visibilityScope:'user'},
  {id:'a',siteId:'site-b',name:'Másik oldal',description:'Élő esemény',category:'campaign',templateVersion:1,schemaVersion:1,visibilityScope:'site'}
 ];
 const options={siteId:'site-a',customTemplates};
 assert.deepEqual(filterEditorTemplates('elo esemeny','custom:campaign',options).map(item=>item.id),['saved:a']);
 assert.deepEqual(filterEditorTemplates('','custom:creator',options).map(item=>item.label),['Privát']);
 assert.equal(filterEditorTemplates('','custom',options).length,2);
 assert.ok(filterEditorTemplates('','starter',options).every(item=>item.scope==='factory'));
 assert.deepEqual(filterEditorTemplates('masik oldal','custom',options),[]);
});

import {createSavedTemplateTransfer,validateSavedTemplateTransfer} from '../core/component-instances.js';
import {createDocument,createPage,createNode} from '../core/schema.js';
test('portable saved-template data remaps page, node and local interaction IDs without changing the source',()=>{
 const page=createPage({id:'source-page',name:'Forrás',slug:'forras'}),root=page.nodes[page.rootId];
 const title=createNode('heading',{name:'Cím',parentId:root.id,props:{text:'Hello',level:2},metadata:{contentVersion:1}});
 const button=createNode('button',{name:'Gomb',parentId:root.id,props:{text:'Ugrás'},metadata:{contentVersion:1},interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:title.id}]});
 root.children.push(title.id,button.id);page.nodes[title.id]=title;page.nodes[button.id]=button;page.status='published';page.settings.templateId='creator-home';
 const grid=createNode('grid',{parentId:root.id,metadata:{contentVersion:1,containerResponsive:{version:1,measure:true,threshold:480,mode:'grid2'}}});root.children.push(grid.id);page.nodes[grid.id]=grid;
 page.metadata.viewTransition='nav-fade';
 const document=createDocument(page,{modern:true});document.siteId='site-a';const before=JSON.stringify(document);
 const source={siteId:'site-a',schemaVersion:1,name:'Helyi sablon',description:'Teszt',category:'page',document};
 const file=createSavedTemplateTransfer(source,'site-a');
 assert.equal(JSON.stringify(document),before);
 const imported=validateSavedTemplateTransfer(JSON.parse(JSON.stringify(file)),'site-a');
 for(const doc of [file.document,imported.document]){
  const p=doc.pages[doc.activePageId],nodes=Object.values(p.nodes),b=nodes.find(node=>node.type==='button'),h=nodes.find(node=>node.type==='heading');
  assert.equal(p.metadata.viewTransition,'nav-fade');assert.deepEqual(nodes.find(n=>n.type==='grid').metadata.containerResponsive,{version:1,measure:true,threshold:480,mode:'grid2'});
  assert.equal(b.interactions[0].targetId,h.id);assert.equal(p.status,'draft');assert.equal(p.settings.templateId,null);assert.notEqual(p.id,page.id);assert.ok(nodes.every(n=>!Object.hasOwn(page.nodes,n.id)));assert.doesNotThrow(()=>assertValidEditorDocument(doc));
 }
 assert.notEqual(file.document.activePageId,imported.document.activePageId);
 assert.throws(()=>validateSavedTemplateTransfer(file,'site-b'),/webhely/);
 const forgedTransition=structuredClone(file);forgedTransition.document.pages[forgedTransition.document.activePageId].metadata.viewTransition='arbitrary-css';assert.throws(()=>validateSavedTemplateTransfer(forgedTransition,'site-a'));
 const bad=structuredClone(file);bad.document.pages[bad.document.activePageId].settings.customCode.head='console.log(1)';assert.throws(()=>validateSavedTemplateTransfer(bad,'site-a'),/kód/);
 const withSecret=structuredClone(file);withSecret.document.pages[withSecret.document.activePageId].settings.password='secret';assert.throws(()=>validateSavedTemplateTransfer(withSecret,'site-a'),/Privát/);
 const withUnsafeLink=structuredClone(file);const invalidButton=Object.values(withUnsafeLink.document.pages[withUnsafeLink.document.activePageId].nodes).find(n=>n.type==='button');invalidButton.interactions=[];invalidButton.props.href='https://example.test/a?access_token=secret';assert.throws(()=>validateSavedTemplateTransfer(withUnsafeLink,'site-a'),/Hitelesítési/);
});

test('cross-site template files remove the source site binding and reject tenant dependencies',()=>{
 const page=createPage({id:'source-page',name:'Forrás',slug:'forras'}),root=page.nodes[page.rootId];
 const title=createNode('heading',{name:'Cím',parentId:root.id,props:{text:'Megosztható kezdőlap',level:2},metadata:{contentVersion:1}});root.children.push(title.id);page.nodes[title.id]=title;
 const document=createDocument(page,{modern:true});document.siteId='site-a';const source={siteId:'site-a',schemaVersion:1,name:'Kezdő sablon',description:'Általános elrendezés',category:'creator',document};
 const before=JSON.stringify(document),file=createSavedTemplateTransfer(source,'site-a','portable');
 assert.equal(file.transferScope,'portable');assert.equal(file.siteId,'*');assert.equal(file.document.siteId,'*');assert.ok(!JSON.stringify(file).includes('site-a'));assert.equal(JSON.stringify(document),before);
 const imported=validateSavedTemplateTransfer(JSON.parse(JSON.stringify(file)),'site-b');
 assert.equal(imported.siteId,'*');assert.equal(imported.document.siteId,'*','the file remains unbound until the destination server accepts it');assert.notEqual(imported.document.activePageId,file.document.activePageId);
 assert.doesNotThrow(()=>assertValidEditorDocument(imported.document));
 const withMedia=structuredClone(document),image=createNode('button',{parentId:root.id,props:{text:'Megnyitás',href:'/media/12345678-1234-4234-8234-123456789012'}});withMedia.pages[page.id].nodes[image.id]=image;withMedia.pages[page.id].nodes[page.rootId].children.push(image.id);
 assert.throws(()=>createSavedTemplateTransfer({...source,document:withMedia},'site-a','portable'),/csak az eredeti webhelyen/);
 const withProvider=structuredClone(document),live=createNode('streamcount',{parentId:root.id,props:{channelLogin:'creator'}});withProvider.pages[page.id].nodes[live.id]=live;withProvider.pages[page.id].nodes[page.rootId].children.push(live.id);
 assert.throws(()=>createSavedTemplateTransfer({...source,document:withProvider},'site-a','portable'));
});

import {captureEditorBlock} from '../core/editor-blocks.js?v=20261222-res013-font-registry-v2';
import {createEditorState,activePage} from '../core/state.js?v=20261222-res013-font-registry-v2';
import {execute} from '../core/commands.js?v=20261222-res013-font-registry-v2';
test('portable page template exports detach a same-site pinned component but never accept foreign or live imported pins',()=>{
 const sourceDocument=createDocument(createPage({id:'source',name:'Forrás',slug:'forras'}),{modern:true});sourceDocument.siteId='site-a';
 const master=createEditorState(sourceDocument);
 execute(master,{type:'element.add',payload:{type:'text',parentId:activePage(master).rootId,authored:true,props:{text:'Tartalom'}}});
 const snapshot=captureEditorBlock(master.document,master.selection.primaryId),libraryId='12345678-1234-4234-8234-123456789012';
 const targetDocument=createDocument(createPage({id:'target',name:'Cél',slug:'cel'}),{modern:true});targetDocument.siteId='site-a';
 const state=createEditorState(targetDocument);
 execute(state,{type:'block.insert-library',payload:{entry:{id:libraryId,revision:2,snapshot},parentId:activePage(state).rootId,mode:'linked'}});
 const wrapperId=state.selection.primaryId,created=activePage(state).nodes[wrapperId];
 assert.equal(created.component.version,2);assert.equal(created.component.sourceMap[snapshot.clipboard.rootIds[0]],created.children[0]);
 for(const legacy of [false,true]){
  const document=structuredClone(state.document),wrapper=document.pages[document.activePageId].nodes[wrapperId];
  if(legacy){wrapper.component.version=1;delete wrapper.component.sourceMap;}
  const source={siteId:'site-a',schemaVersion:1,name:'Példány',description:'Teszt',category:'page',document};
  const before=JSON.stringify(document),exported=createSavedTemplateTransfer(source,'site-a');
  assert.ok(!JSON.stringify(exported).includes(libraryId));assert.equal(JSON.stringify(document),before);
  const target=Object.values(exported.document.pages[exported.document.activePageId].nodes).find(node=>node.type==='custom');assert.equal(target.component,null);target.component=structuredClone(wrapper.component);
  assert.throws(()=>validateSavedTemplateTransfer(exported,'site-a'),/kapcsolt elem/);
  wrapper.component.siteId='site-b';assert.throws(()=>createSavedTemplateTransfer(source,'site-a'),/kapcsolt elem/);
 }
});

test('causal page chains remap complete-page copies and portable templates to fresh local node IDs, never source references',async()=>{
 const {defaultMotionKeyframes,patchMotionKeyframes,patchPageMotionChain}=await import('../core/motion-keyframes.js');
 const {instantiateConflictDraftCopy}=await import('../core/editor-templates.js');
 const page=createPage({id:'chain-source',name:'Forrás',slug:'forras'}),root=page.nodes[page.rootId],ids=[];
 for(const text of ['Első','Második']){const n=createNode('heading',{name:text,parentId:root.id,props:{text,level:2},metadata:{contentVersion:1}});n.metadata=patchMotionKeyframes(n,'desktop',defaultMotionKeyframes());root.children.push(n.id);page.nodes[n.id]=n;ids.push(n.id);}
 page.metadata=patchPageMotionChain(page,'mobile',ids);const document=createDocument(page,{modern:true});document.siteId='site-a';
 const before=JSON.stringify(document),source={siteId:'site-a',schemaVersion:1,name:'Lánc',description:'Teszt',category:'page',document};
 const transfer=createSavedTemplateTransfer(source,'site-a','portable'),imported=validateSavedTemplateTransfer(transfer,'site-b');
 const copy=instantiateConflictDraftCopy(document,{siteId:'site-a',id:'copied',title:'Másolat',slug:'masolat'});
 for(const d of [transfer.document,imported.document,copy]){const p=d.pages[d.activePageId],chain=p.metadata.motionChains.mobile;assert.equal(chain.length,2);assert.deepEqual(chain.map(id=>p.nodes[id].name),['Első','Második']);assert.ok(chain.every(id=>!ids.includes(id)));assertValidEditorDocument(d);}
 assert.equal(JSON.stringify(document),before);
});
