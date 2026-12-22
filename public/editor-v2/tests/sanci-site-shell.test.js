import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createNode} from '../core/schema.js?v=20261205-public-parity-v1';
import {assertValidEditorDocument} from '../core/validation.js?v=20261205-public-parity-v1';
import {validatePageForPublication} from '../core/authored-content.js?v=20261216-safe-svg-v1';
import {SANCI_SITE_SHELL_SLUG} from '../core/sanci-brand-routes.js?v=20261205-route-shell-v1';
import {SANCI_SITE_SHELL_TEMPLATE,instantiateSanciSiteShell,validatePublicSanciShell,activateSanciSiteShell,sanciShellCurrentRoute,applySanciShellCurrentRoute} from '../core/sanci-site-shell.js';

const make=(slug=SANCI_SITE_SHELL_SLUG)=>{
  const document=instantiateSanciSiteShell({id:'sanci-shell-test',title:'Közös fejléc és lábléc',slug});
  return {document,page:document.pages[document.activePageId]};
};
const shell=()=>{const {page}=make();return {page,regions:validatePublicSanciShell(page)}};

test('SANCI shell is a valid native editable two-region, opt-in draft, no custom code',()=>{
  const {document,page}=make();
  assert.equal(SANCI_SITE_SHELL_TEMPLATE.sectionCount,2);
  assert.equal(page.status,'draft');
  assert.equal(page.settings.templateId,SANCI_SITE_SHELL_TEMPLATE.id);
  assert.equal(page.metadata.sanciSiteShell,true);
  assert.deepEqual(page.settings.customCode,{head:'',bodyStart:'',bodyEnd:''});
  const regions=validatePublicSanciShell(page);
  assert.ok(regions);
  assert.deepEqual(page.nodes[page.rootId].children,[regions.headerId,regions.footerId]);
  assert.equal(page.nodes[regions.headerId].metadata.sanciShellRegion,'header');
  assert.equal(page.nodes[regions.footerId].metadata.sanciShellRegion,'footer');
  const menu=page.nodes[regions.menuId],label=page.nodes[regions.menuLabelId];
  assert.equal(menu.type,'menu');
  assert.equal(menu.children[0],label.id);
  assert.equal(label.type,'text');
  assert.equal(label.props.text,'Menü');
  assert.ok(menu.children.slice(1).every(id=>page.nodes[id].type==='link'));
  assert.doesNotThrow(()=>assertValidEditorDocument(document));
  assert.doesNotThrow(()=>validatePageForPublication(page));
  assert.ok(Object.values(page.nodes).every(node=>node.type==='root'||node.metadata.contentVersion===1));
  assert.ok(Object.values(page.nodes).every(node=>!['form','iframe','video','live','twitchchat','search','custom'].includes(node.type)));
  assert.ok(new TextEncoder().encode(JSON.stringify(document)).length<175000);
});
test('native logos, responsive navigation and honest public links match source routes',()=>{
  const {page,regions}=shell();
  const nodes=Object.values(page.nodes);
  const images=nodes.filter(n=>n.type==='image');
  assert.deepEqual(images.map(n=>n.props.src),['/assets/sanci-v3/sanci-logo.webp','/assets/sanci-v3/sanci-signature.svg']);
  assert.ok(images.every(n=>existsSync(new URL('../..'+n.props.src,import.meta.url))));
  const primary=nodes.find(n=>n.name==='Gyorselérés · asztali');
  assert.deepEqual(primary.visibility,{desktop:true,tablet:false,mobile:false});
  assert.deepEqual(primary.children.map(id=>page.nodes[id].props.href),['/adasrend/','/twitch/','/youtube/','/tiktok/','/shop/']);
  assert.deepEqual(page.nodes[regions.menuId].children.slice(1).map(id=>page.nodes[id].props.href),
    ['/adasrend/','/shop/','/twitch/','/youtube/','/tiktok/','/kozosseg/','/naplo/','/rolam/','/kapcsolat/']);
  for(const name of ['Mobil Adásrend','Mobil Shop'])assert.deepEqual(nodes.find(n=>n.name===name).visibility,{desktop:false,tablet:true,mobile:true});
  assert.ok(nodes.some(n=>n.type==='link'&&n.props.href==='/twitch/'&&n.props.text==='Élő adás · Twitch'));
  assert.ok(nodes.some(n=>n.type==='link'&&n.props.href==='/admin'));
  assert.ok(nodes.some(n=>n.type==='text'&&n.props.text==='© SANCI'));
});
test('detached template, ordinary pages and foreign site fail closed; every install has fresh IDs',()=>{
  const first=make(),second=make(),detached=make('szerkesztheto-sajat-shell');
  assert.equal(detached.page.metadata.sanciSiteShell,undefined);
  assert.equal(validatePublicSanciShell(detached.page),null);
  assert.equal(validatePublicSanciShell(first.page,{siteId:'other-site'}),null);
  assert.ok(Object.keys(first.page.nodes).every(id=>!Object.hasOwn(second.page.nodes,id)));
  assert.throws(()=>instantiateSanciSiteShell({slug:'bad/path'}));
  assert.throws(()=>instantiateSanciSiteShell({title:''}));
});
test('reserved slug/marker and public content required: draft flag alone is never authorization',()=>{
  for(const mutate of [
    p=>{p.slug='another-slug'},p=>{delete p.metadata.sanciSiteShell},p=>{p.metadata.sanciSiteShell='true'},
    p=>{p.metadata.sanciPublicRoute='/'},p=>{p.settings.access='private'},p=>{p.settings.customCode.head='<script>evil()</script>'},
    p=>{p.schemaVersion=99},p=>{delete p.id}
  ]){
    const {page}=shell();mutate(page);assert.equal(validatePublicSanciShell(page),null);
  }
  // Existing publication snapshots preserve legacy Page Model status:draft.
  // This helper checks structure, not the database published/archive guard.
  const {page}=shell();assert.equal(page.status,'draft');assert.ok(validatePublicSanciShell(page));
  page.status='published';assert.ok(validatePublicSanciShell(page));
});
test('invalid region count, nested duplicate marker, hidden regions, bad hierarchy and unknown types reject',()=>{
  const cases=[
    (p,r)=>{p.nodes[p.rootId].children.reverse()},
    (p,r)=>{p.nodes[p.rootId].children.pop()},
    (p,r)=>{p.nodes[r.footerId].metadata.sanciShellRegion='header'},
    (p,r)=>{p.nodes[r.headerId].type='footer'},
    (p,r)=>{p.nodes[r.headerId].visibility.mobile=false},
    (p,r)=>{p.nodes[r.footerId].responsive.tablet.display='none'},
    (p,r)=>{p.nodes[r.footerId].style.opacity='0'},
    (p,r)=>{p.nodes[r.menuId].metadata.sanciShellRegion='footer'},
    (p,r)=>{p.nodes[r.menuId].parentId=r.footerId},
    (p,r)=>{p.nodes[r.menuId].children.push(r.menuId)},
    (p,r)=>{const n=createNode('text',{parentId:r.headerId,props:{text:'Árva'}});p.nodes[n.id]=n},
    (p,r)=>{p.nodes[r.menuLabelId].type='iframe'},
    (p,r)=>{delete p.nodes[r.menuLabelId].metadata.contentVersion},
    (p,r)=>{const n=p.nodes[p.nodes[r.menuId].children[1]];n.props.href='javascript:alert(1)'},
    (p,r)=>{const n=p.nodes[p.nodes[r.menuId].children[1]];n.type='search'}
  ];
  for(const mutate of cases){const {page,regions}=shell();mutate(page,regions);assert.equal(validatePublicSanciShell(page),null,mutate.toString())}
});
test('menu markers must be unique, direct, visible, header-scoped; no-marker navigation allowed',()=>{
  for(const mutate of [
    (p,r)=>{p.nodes[r.menuId].metadata.sanciShellMenu='true'},
    (p,r)=>{p.nodes[r.menuLabelId].props.text=''},
    (p,r)=>{p.nodes[r.menuLabelId].visibility.mobile=false},
    (p,r)=>{p.nodes[r.menuId].children.reverse()},
    (p,r)=>{p.nodes[r.menuLabelId].metadata.sanciShellMenuLabel=false},
    (p,r)=>{p.nodes[r.footerId].metadata.sanciShellMenu=true},
    (p,r)=>{delete p.nodes[r.menuLabelId].metadata.sanciShellMenuLabel},
    (p,r)=>{p.nodes[r.menuId].visibility.tablet=false}
  ]){
    const {page,regions}=shell();mutate(page,regions);assert.equal(validatePublicSanciShell(page),null,mutate.toString())
  }
  const {page,regions}=shell();
  delete page.nodes[regions.menuId].metadata.sanciShellMenu;
  delete page.nodes[regions.menuLabelId].metadata.sanciShellMenuLabel;
  assert.deepEqual(validatePublicSanciShell(page),{headerId:regions.headerId,footerId:regions.footerId,menuId:null,menuLabelId:null});
  assert.equal(activateSanciSiteShell(null,page,regions),false);
  assert.equal(activateSanciSiteShell({querySelectorAll:()=>[]},page,regions),false,'footer-only region is a no-op');
});

test('native directory glyphs are authored and current-route semantics distinguish page and section',()=>{
  const {page,regions}=shell();
  const menu=page.nodes[regions.menuId];
  assert.deepEqual(menu.children.slice(1).map(id=>page.nodes[id].props.glyph),
    ['calendar','shop','twitch','youtube','tiktok','team','book','user','mail']);
  for(const [href,path,state] of [
    ['/twitch/','/twitch','page'],['/','/','page'],['/','/twitch/',null],
    ['/shop/','/shop/kapucnis/','section'],['/naplo/','/naplo/duo-jelzes/','section'],
    ['/rolam/','/musorok/','section'],['/kapcsolat/','/egyuttmukodes/','section'],
    ['/shop/','/merch/','section'],['/twitch/','/youtube/',null],
    ['https://example.test/twitch/','/twitch/',null],['//example.test/twitch/','/twitch/',null],
    ['/twitch/?x=1','/twitch/',null],['/twitch/#id','/twitch/',null],
    ['/shop/','/shop/unpublished/',null],['/twitch/','/p/twitch',null]
  ])assert.equal(sanciShellCurrentRoute(href,path),state,href+' '+path);
  const a=(href,attributes={})=>({dataset:{},getAttribute:key=>key==='href'?href:attributes[key],hasAttribute:key=>Object.hasOwn(attributes,key),setAttribute:(key,value)=>{attributes[key]=value}});
  const exact=a('/shop/kapucnis/'),parent=a('/shop/'),other=a('/twitch/'),explicit=a('/shop/kapucnis/',{'aria-current':'step'});
  applySanciShellCurrentRoute({querySelectorAll:()=>[exact,parent,other,explicit]},'/shop/kapucnis/');
  assert.equal(exact.getAttribute('aria-current'),'page');assert.equal(parent.dataset.sanciNavSection,'1');
  assert.equal(parent.getAttribute('aria-current'),undefined);assert.equal(other.getAttribute('aria-current'),undefined);
  assert.equal(explicit.getAttribute('aria-current'),'step');
});

test('site-wide Twitch preference opt-in is a unique always-visible published footer link, never another tenant',()=>{
 const {page,regions}=shell();
 const footer=page.nodes[regions.footerId],row=page.nodes[footer.children[0]],nav=page.nodes[row.children.find(id=>page.nodes[id].type==='navbar')];
 const link=page.nodes[nav.children[0]];
 link.props.twitchSiteConsentChannel='TwItChDeV';link.props.href='https://www.twitch.tv/p/en/legal/privacy-notice/';
 const validated=validatePublicSanciShell(page);
 assert.equal(validated.twitchConsentId,link.id);assert.equal(validated.twitchConsentChannel,'twitchdev');
 assert.equal(validatePublicSanciShell(page,{siteId:'other-site'}),null);
 for(const mutate of [
  p=>{p.nodes[link.id].props.twitchSiteConsentChannel='https://evil.example'},
  p=>{p.nodes[link.id].visibility.mobile=false},
  p=>{p.nodes[nav.children[1]].props.twitchSiteConsentChannel='twitchdev'},
  p=>{p.nodes[p.nodes[regions.menuId].children[1]].props.twitchSiteConsentChannel='twitchdev'}
 ]){const clone=structuredClone(page);mutate(clone);assert.equal(validatePublicSanciShell(clone),null)}
});
