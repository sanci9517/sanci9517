import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode} from '../core/schema.js';
import {createEditorState,activePage} from '../core/state.js';
import {execute} from '../core/commands.js';
import {CONTENT_FIELDS,contentAttributes,normalizeElementContent} from '../core/authored-content.js';
import {instantiateEditorTemplate} from '../core/editor-templates.js';
import {SANCI_BRAND_ROUTES} from '../core/sanci-brand-routes.js';
import {stretchedLinkForSurface,stretchedLinkAttributes,MAX_STRETCHED_LINK_NODES} from '../core/stretched-link.js';
import {validatePublishDocument} from '../../../src/core/editor-validation.ts';

const routeFor=key=>SANCI_BRAND_ROUTES.find(r=>r.key===key);
const template=key=>instantiateEditorTemplate('sanci-native-'+key,{siteId:'site-default',title:key,slug:routeFor(key).slug,bindPublicRoute:true});
function fixture(){
  const doc=template('shop'),page=doc.pages[doc.activePageId],nodes=page.nodes;
  const card=Object.values(nodes).find(n=>n.name==='Kapucnis pulóver · kártya');
  const [image,copy,link]=card.children.map(id=>nodes[id]);
  assert.equal(link.type,'link');
  return {doc,page,nodes,card,image,copy,link};
}
function add(nodes,parent,type,props={},extra={}){
  const node=createNode(type,{parentId:parent.id,metadata:{contentVersion:1},props,...extra});
  nodes[node.id]=node;parent.children.push(node.id);return node;
}
const attrs=(node,nodes,device='desktop')=>stretchedLinkAttributes(node,nodes,{device});
const assertFallback=({nodes,card,link},device='desktop')=>{
  assert.equal(stretchedLinkForSurface(card,nodes,{device}),null);
  assert.deepEqual(attrs(card,nodes,device),{});
  assert.deepEqual(attrs(link,nodes,device),{});
};

test('all SANCI catalog and related product cards have one valid native whole-surface link per breakpoint',()=>{
  for(const route of SANCI_BRAND_ROUTES.filter(r=>r.key==='shop'||r.key.startsWith('shop-'))){
    const doc=template(route.key),page=doc.pages[doc.activePageId],nodes=page.nodes;
    assert.equal(validatePublishDocument(doc,doc.activePageId),null,route.path);
    const expected=route.key==='shop'?8:3;
    for(const device of ['desktop','tablet','mobile']){
      const surfaces=Object.values(nodes).filter(n=>attrs(n,nodes,device)['data-stretched-link-surface']);
      const links=Object.values(nodes).filter(n=>attrs(n,nodes,device)['data-stretched-link']);
      assert.equal(surfaces.length,expected,`${route.path} ${device}`);
      assert.equal(links.length,expected,`${route.path} ${device}`);
      for(const link of links){
        const parent=nodes[link.parentId];assert.ok(surfaces.includes(parent));
        assert.equal(stretchedLinkForSurface(parent,nodes,{device}),link);
        assert.equal(contentAttributes(link).href,link.props.href);assert.match(link.props.ariaLabel,/^Részletek: /);
        assert.equal(parent.children.filter(id=>nodes[id].type==='link').length,1);
        assert.ok(!Object.hasOwn(contentAttributes(link,{pageNodes:nodes}),'data-stretched-link'),'Canvas-native attribute contract remains free of overlays');
      }
    }
  }
});

test('typed opt-in is undoable, persists in the native link and rejects non-booleans/buttons',()=>{
  const f=fixture(),{doc,link,card}=f,state=createEditorState(doc);
  assert.ok(CONTENT_FIELDS.link.some(field=>field.key==='linkStretched'&&field.type==='boolean'));
  assert.ok(!CONTENT_FIELDS.button.some(field=>field.key==='linkStretched'));
  assert.throws(()=>normalizeElementContent(link,{linkStretched:'true'}));
  const change=value=>execute(state,{type:'content.properties.set',payload:{nodeId:link.id,patch:{linkStretched:value}}});
  const check=(on)=>{const page=activePage(state),nodes=page.nodes;assert.equal(Boolean(attrs(nodes[card.id],nodes)['data-stretched-link-surface']),on);assert.equal(Boolean(attrs(nodes[link.id],nodes)['data-stretched-link']),on);};
  change(false);check(false);execute(state,{type:'history.undo'});check(true);execute(state,{type:'history.redo'});check(false);
  change(true);check(true);assert.equal(validatePublishDocument(state.document,state.document.activePageId),null);
  const serialized=JSON.parse(JSON.stringify(state.document)),nodes=serialized.pages[serialized.activePageId].nodes;
  assert.equal(nodes[link.id].props.linkStretched,true);assert.equal(attrs(nodes[link.id],nodes)['data-stretched-link'],'1');
  const old=fixture();delete old.link.props.linkStretched;assertFallback(old);assert.equal(contentAttributes(old.link).href,old.link.props.href);
  const corrupt=fixture();corrupt.link.props.linkStretched='true';assertFallback(corrupt);assert.notEqual(validatePublishDocument(corrupt.doc,corrupt.doc.activePageId),null);
});

test('whole-surface hit area fails closed when another interaction, filter or unknown/duplicate child is present',()=>{
  for(const type of ['link','button','form','video','audio','accordion','carousel','gallery','tabs','modal','richtext','embed','unknown']){
    const f=fixture();add(f.nodes,f.copy,type,{text:'Másik vezérlő',href:'/other/'},{visibility:false});assertFallback(f);
  }
  for(const makeUnsafe of [
    f=>add(f.nodes,f.card,'link',{linkStretched:true,text:'Második CTA',href:'/other/'}),
    f=>{f.card.props.filterEnabled=true},
    f=>{f.copy.props.filterEnabled=true},
    f=>{f.link.accessibility.decorative=true},
    f=>{f.card.accessibility.decorative=true},
    f=>{f.card.children.push(f.image.id)},
    f=>{f.copy.children.push(f.card.id)},
    f=>{f.copy.children.push('missing')},
    f=>{f.image.parentId=f.copy.id},
    f=>{delete f.copy.metadata.contentVersion},
    f=>{f.image.interactions=[{action:'scroll-to'}]},
    f=>{f.copy.dataBindings={text:{source:'unknown'}}},
    f=>{f.card.type='root'},
    f=>{f.image.states={focus:{outlineColor:'#fff'}}},
    f=>{for(let i=0;i<MAX_STRETCHED_LINK_NODES;i++)add(f.nodes,f.copy,'text',{text:'x'})}
  ]){const f=fixture();makeUnsafe(f);assertFallback(f);}
});

test('unsafe links, containing-block/stacking changes, visibility and malformed values cannot create overlay attributes',()=>{
  for(const href of ['javascript:alert(1)','//unsafe.invalid','/api/admin/media?id=private','https://user:pass@example.org/','']){
    const f=fixture();f.link.props.href=href;assertFallback(f);
  }
  for(const style of [{position:'relative'},{position:'absolute'},{x:'1px'},{scale:'1.1'},{rotate:'2deg'},{translate:'8px 0px'},{filter:'blur(2px)'},{opacity:'.5'},{isolation:'isolate'},{zIndex:'0'},{display:'none'},{animationName:'sanci-entry-scale'},{position:{toString:null}}]){
    const f=fixture();Object.assign(f.link.style,style);assertFallback(f);
  }
  for(const makeUnsafe of [
    f=>{f.card.style.position='static'},
    f=>{f.card.style.isolation='auto'},
    f=>{f.card.style.display='contents'},
    f=>{f.image.style.position='fixed'},
    f=>{f.image.style.zIndex='5'},
    f=>{f.image.style.zIndex={toString:null}},
    f=>{f.link.states={hover:{desktop:{scale:'1.1'}}}},
    f=>{f.link.metadata.motionKeyframes={version:1}}
  ]){const f=fixture();makeUnsafe(f);assertFallback(f);}
  const f=fixture(),before=structuredClone(f.doc);
  assert.equal(attrs(f.link,f.nodes)['data-stretched-link'],'1');assert.deepEqual(f.doc,before,'render resolution never mutates document');
  f.link.visibility.mobile=false;assertFallback(f,'mobile');assert.equal(attrs(f.link,f.nodes,'desktop')['data-stretched-link'],'1');
  f.link.visibility.mobile=true;f.link.responsive.mobile.position='absolute';assertFallback(f,'mobile');assert.equal(attrs(f.link,f.nodes,'tablet')['data-stretched-link'],'1');
  const visualState=fixture();visualState.link.states={hover:{desktop:{color:'#ff8194'}}};assert.equal(attrs(visualState.link,visualState.nodes)['data-stretched-link'],'1','non-geometric visual states remain usable');
});
