import assert from 'node:assert/strict';
import test from 'node:test';
import {CONTENT_FIELDS,contentProperties,normalizeElementContent,getPublicationContentGuidance,authoredNodeHtml,validateElementContent} from '../core/authored-content.js?v=20261216-safe-svg-v1';
import {creatorWidgetDefaults,creatorWidgetRenderedImageReference} from '../core/authored-creator-widgets.js?v=20261205-studio-tools-v1';

const asset='11111111-2222-4333-8444-555555555555';
const node=(type,props={})=>({id:'widget/'+type,type,metadata:{contentVersion:1},props});
const fixtures={support:{items:[{title:'Támogass',href:'https://example.test/tip'}]},community:{items:[{title:'Közösség',href:'#join'}]},gamecard:{title:'Játék'},gamelist:{items:[{title:'Tesztjáték'}]},sponsor:{items:[{title:'Szponzor',href:'/p/test'}]},business:{href:'mailto:hello@example.test'},about:{description:'Valódi bemutatkozás'},'sanci-button':{href:'/p/test'}};
const h=(type,props,options)=>authoredNodeHtml(node(type,props),options);

test('all eight creator widgets have typed contracts, editable defaults and actual publication guidance',()=>{
  for(const [type,valid] of Object.entries(fixtures)){
    const defaults=creatorWidgetDefaults(type);
    assert.deepEqual(CONTENT_FIELDS[type].map(d=>d.key).sort(),Object.keys(defaults).sort());
    assert.ok(getPublicationContentGuidance(node(type)),type+' requires an authored value');
    assert.doesNotThrow(()=>validateElementContent(node(type)),'incomplete drafts are allowed');
    assert.equal(getPublicationContentGuidance(node(type,valid)),null,type+' has valid authored content');
    assert.doesNotThrow(()=>validateElementContent(node(type,valid)));
    assert.match(h(type,valid),/creator-widget-/);
    assert.match(h(type,{}, {editor:true}),/creator-widget-/);
    assert.deepEqual(normalizeElementContent(node(type),valid),{...contentProperties(node(type)),...valid});
  }
});

test('creator cards and buttons publish escaped authored content and only safe links, with visible sponsor disclosure',()=>{
  const game=h('gamecard',{title:'Játék <script>1</script>',genre:'RPG & quest',platform:'PC',description:'Sor 1\nSor 2',ctaLabel:'Játssz',href:'https://example.test/play?a=1&b=2',target:'_blank',imageAssetId:asset,alt:'Kép <x>'});
  assert.match(game,/<article class="creator-widget creator-widget-gamecard"/);
  assert.match(game,/<h3 [^>]+>Játék &lt;script&gt;1&lt;\/script&gt;<\/h3>/);
  assert.match(game,/RPG &amp; quest/);
  assert.match(game,/Platform<\/dt><dd>PC/);
  assert.match(game,/href="https:\/\/example.test\/play\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"/);
  assert.match(game,new RegExp('src="/media/'+asset+'" alt="Kép &lt;x&gt;"'));
  assert.doesNotMatch(game,/<script>|\/api\/admin\/media|<iframe/);
  assert.match(h('gamecard',{title:'Játék',imageAssetId:asset,alt:'Kép'},{editor:true}),new RegExp('/api/admin/media\\?id='+asset));
  const sponsor=h('sponsor',{items:[{title:'Acme <b>partner</b>',href:'https://example.test',target:'_blank',imageAssetId:asset,alt:'Acme logó'}]});
  assert.match(sponsor,/Szponzorált tartalom/);
  assert.match(sponsor,/rel="noopener noreferrer sponsored"/);
  assert.match(sponsor,/Acme &lt;b&gt;partner&lt;\/b&gt;/);
  assert.match(sponsor,/creator-widget-logo/);
  assert.match(h('sponsor',{items:[{title:'Acme',href:'/p/test'}]}),/rel="sponsored"/);
  assert.match(h('business',{href:'mailto:hello@example.test'}),/href="mailto:hello@example.test"/);
  assert.match(h('about',{description:'Rólam',ctaLabel:'Tovább',href:'#bio'}),/href="#bio"/);
  assert.match(h('sanci-button',{text:'Nézd meg',href:'/p/test',variant:'outline'}),/creator-widget-action-outline/);
  for(const type of Object.keys(fixtures)){
    const props=['support','community','sponsor','gamelist'].includes(type)?{items:[{title:'Elem',href:'javascript:alert(1)'}]}:{...fixtures[type],ctaLabel:'Nyisd meg',href:'javascript:alert(1)'};
    assert.ok(getPublicationContentGuidance(node(type,props)),type+' rejects unsafe URLs');
    assert.throws(()=>normalizeElementContent(node(type),props));
    assert.doesNotMatch(h(type,props),/href="javascript:|<iframe|onerror=/);
  }
});

test('invalid optional images, malformed title/heading values, incomplete actions and bounded responsive lists fail safely',()=>{
  assert.equal(getPublicationContentGuidance(node('gamecard',{title:'Játék',imageAssetId:'bad'}))?.fieldKey,'imageAssetId');
  assert.equal(getPublicationContentGuidance(node('gamecard',{title:'Játék',imageAssetId:asset}))?.fieldKey,'alt');
  assert.equal(getPublicationContentGuidance(node('about',{description:'Rólam',href:'/p/test'}))?.fieldKey,'ctaLabel');
  assert.equal(getPublicationContentGuidance(node('about',{description:'Rólam',ctaLabel:'Kattints'}))?.fieldKey,'href');
  assert.equal(getPublicationContentGuidance(node('gamelist',{items:[{title:'Játék',imageAssetId:asset}]}))?.fieldKey,'items');
  assert.doesNotMatch(h('gamecard',{title:'Játék',imageAssetId:asset}),/<img/);
  assert.doesNotMatch(h('gamecard',{title:'Játék',imageAssetId:'x" onerror="1',alt:'Kép'}),/<img/);
  const items=Array.from({length:41},(_,i)=>({title:'Játék '+i}));
  assert.equal(getPublicationContentGuidance(node('gamelist',{items}))?.fieldKey,'items');
  for(const [device,columns] of [['desktop',4],['tablet',2],['mobile',1]]){
    const html=h('gamelist',{items,columns:'4',headingLevel:'6'},{device});
    assert.match(html,new RegExp('--creator-widget-columns:'+columns+'"'));
    assert.equal((html.match(/<li class="creator-widget-card">/g)||[]).length,40);
    assert.match(html,/<h6 class="creator-widget-entry-title">Játék 0<\/h6>/);
    assert.doesNotMatch(html,/Játék 40<|<h7/);
  }
  assert.doesNotThrow(()=>h('gamelist',{items:[null,'bad',{title:{toString:null}}],headingLevel:{toString:null},columns:{valueOf:null}}));
});

test('public media path helper mirrors only renderer-used bounded creator widget image paths',()=>{
  const row={title:'Teszt',imageAssetId:asset,alt:'Kép',href:'/p/test'};
  for(const type of ['gamecard','about']){
    assert.equal(creatorWidgetRenderedImageReference(type,row,'props.imageAssetId',asset),true);
    for(const path of ['props.assetId','props.unused.imageAssetId','props.items[0].imageAssetId','style.imageAssetId'])assert.equal(creatorWidgetRenderedImageReference(type,row,path,asset),false);
    assert.equal(creatorWidgetRenderedImageReference(type,{...row,alt:''},'props.imageAssetId',asset),false);
    assert.equal(creatorWidgetRenderedImageReference(type,{...row,title:''},'props.imageAssetId',asset),false);
  }
  for(const type of ['gamelist','sponsor']){
    const props={items:Array.from({length:41},()=>row)};
    for(const index of [0,39])assert.equal(creatorWidgetRenderedImageReference(type,props,`props.items[${index}].imageAssetId`,asset),true);
    for(const path of ['props.items[40].imageAssetId','props.items[01].imageAssetId','props.items[0].unused.imageAssetId','props.imageAssetId'])assert.equal(creatorWidgetRenderedImageReference(type,props,path,asset),false);
    assert.equal(creatorWidgetRenderedImageReference(type,{items:[{...row,title:' '}]},'props.items[0].imageAssetId',asset),false);
    assert.equal(creatorWidgetRenderedImageReference(type,{items:[{...row,alt:' '}]},'props.items[0].imageAssetId',asset),false);
  }
  for(const type of ['text','community','support','business','sanci-button'])assert.equal(creatorWidgetRenderedImageReference(type,row,'props.imageAssetId',asset),false);
});

test('sponsor layout options retain the legacy grid and add only typed, bounded single-list strip controls',()=>{
  const items=Array.from({length:5},(_,i)=>({title:'Valódi partner '+i,href:'/p/partner-'+i,target:'_blank',...(i===0?{imageAssetId:asset,alt:'Partnerlogó'}:{})}));
  const legacy=h('sponsor',{items});
  assert.match(legacy,/class="creator-widget-grid"/);
  assert.doesNotMatch(legacy,/creator-sponsor-strip/);
  for(const [layout,moving] of [['strip',false],['marquee',true],['loop',true]]){
    const props={items,sponsorLayout:layout,sponsorCardWidth:'wide',sponsorMotionSpeed:'fast',sponsorMotionDirection:'right',sponsorMotionGap:'wide',sponsorEdgeFade:'soft'};
    assert.equal(getPublicationContentGuidance(node('sponsor',props)),null);
    assert.doesNotThrow(()=>validateElementContent(node('sponsor',props)));
    const html=h('sponsor',props);
    assert.match(html,new RegExp(`data-sponsor-layout="${layout}" data-sponsor-speed="fast" data-sponsor-direction="right"`));
    assert.match(html,/--creator-sponsor-card-width:18rem;--creator-sponsor-gap:24px;--creator-sponsor-fade:24px/);
    assert.equal(html.includes('creator-sponsor-loop-rail'),layout==='loop');
    assert.doesNotMatch(html,/creator-sponsor-repeat/);
    assert.match(html,/role="region"[^>]+tabindex="0"/);
    const trackId=html.match(/<div id="([^"]+)" class="creator-sponsor-viewport"/)?.[1];
    assert.ok(trackId);assert.ok(html.includes('aria-controls="'+trackId+'"'));
    assert.equal(html.includes('data-sponsor-toggle'),moving);
    assert.equal((html.match(/<li class="creator-widget-card">/g)||[]).length,5);
    for(let i=0;i<5;i++)assert.equal(html.split(`href="/p/partner-${i}"`).length,2,'each real link is rendered exactly once');
    assert.equal((html.match(/rel="noopener noreferrer sponsored"/g)||[]).length,5);
    assert.equal((html.match(/<img /g)||[]).length,1);assert.match(html,new RegExp('/media/'+asset));
    assert.equal(creatorWidgetRenderedImageReference('sponsor',props,'props.items[0].imageAssetId',asset),true);
    const editor=h('sponsor',props,{editor:true});assert.match(editor,/data-sponsor-editor="1"/);
    assert.doesNotMatch(editor,/data-sponsor-toggle|data-sponsor-prev|data-sponsor-next/);
    assert.match(editor,new RegExp('/api/admin/media\\?id='+asset));
  }
  for(const key of ['sponsorLayout','sponsorCardWidth','sponsorMotionSpeed','sponsorMotionDirection','sponsorMotionGap','sponsorEdgeFade']){
    const invalid={items,sponsorLayout:'marquee',[key]:'x" onerror="1'};
    assert.throws(()=>normalizeElementContent(node('sponsor'),{[key]:invalid[key]}));
    assert.equal(getPublicationContentGuidance(node('sponsor',invalid))?.fieldKey,key);
    assert.doesNotMatch(h('sponsor',invalid),/onerror=|x" onerror/);
  }
  assert.doesNotMatch(h('sponsor',{sponsorLayout:'marquee'}),/creator-sponsor-strip|data-sponsor-toggle|<a /);
});

test('sponsor invitation is an editable text strip without invented sponsorship or media grants',()=>{
 const props={title:'Szponzoráció <script>',sponsorPurpose:'invitation',sponsorLayout:'loop',ctaLabel:'Együttműködés',href:'/egyuttmukodes/',items:[{title:'Régi adat',imageAssetId:asset,alt:'Kép'}]};
 assert.equal(getPublicationContentGuidance(node('sponsor',props)),null);
 const html=h('sponsor',props);
 assert.match(html,/creator-sponsor-invitation/);
 assert.match(html,/aria-hidden="true"/);
 assert.match(html,/<button type="button" class="creator-invitation-pause" data-invitation-toggle aria-pressed="false" disabled>/);
 assert.match(html,/Sáv szüneteltetése/);
 assert.ok(html.indexOf('data-invitation-toggle')<html.indexOf('creator-invitation-window'),'control is outside and before the moving rail');
 assert.match(html,/&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>|Szponzorált tartalom|rel="sponsored"|<img/);
 assert.equal(creatorWidgetRenderedImageReference('sponsor',props,'props.items[0].imageAssetId',asset),false);
 assert.equal(getPublicationContentGuidance(node('sponsor',{...props,href:'javascript:alert(1)'}))?.fieldKey,'href');
 assert.doesNotMatch(h('sponsor',props,{editor:true}),/data-invitation-toggle/);
 assert.doesNotMatch(h('sponsor',{...props,sponsorLayout:'grid'}),/data-invitation-toggle/);
 assert.match(h('sponsor',{items:[{title:'Tényleges partner',href:'/p/test'}]}),/Szponzorált tartalom/);
});

test('handwritten invitation is a safe, opt-in and editable compact strip',()=>{
 const props={title:'Szponzoráció <script>',sponsorPurpose:'invitation',sponsorLayout:'loop',sponsorInvitationStyle:'handwritten',ctaLabel:'Együttműködés',href:'/egyuttmukodes/'};
 const html=h('sponsor',props);
 assert.equal(getPublicationContentGuidance(node('sponsor',props)),null);
 assert.match(html,/creator-invitation-handwritten/);
 assert.match(html,/--invitation-duration:28s/);
 assert.match(html,/creator-invitation-meta/);
 assert.ok(html.indexOf('creator-invitation-window')<html.indexOf('data-invitation-toggle'));
 assert.ok(html.indexOf('href="/egyuttmukodes/"')<html.indexOf('data-invitation-toggle'));
 assert.match(html,/&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>|rel="sponsored"/);
 assert.doesNotMatch(h('sponsor',props,{editor:true}),/data-invitation-toggle/);
 assert.doesNotMatch(h('sponsor',{...props,sponsorInvitationStyle:'classic'}),/creator-invitation-handwritten/);
 assert.doesNotMatch(h('sponsor',{...props,sponsorLayout:'grid'}),/creator-invitation-handwritten/);
 assert.doesNotMatch(h('sponsor',{...props,sponsorPurpose:'sponsored',items:[{title:'Valódi partner',href:'/p/test'}]}),/creator-invitation-handwritten/);
 assert.equal(getPublicationContentGuidance(node('sponsor',{...props,sponsorInvitationStyle:'invalid'}))?.fieldKey,'sponsorInvitationStyle');
});
