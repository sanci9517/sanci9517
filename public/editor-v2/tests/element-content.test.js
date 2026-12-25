import {countdownISOToLocal,countdownLocalToISO} from '../core/countdown-local-time.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument} from '../core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {AUTHORED_TABLE_LIMITS,MAX_AUTHORED_TABLE_JSON_CHARS,MAX_AUTHORED_TABLE_TSV_CHARS,authoredNodeHtml,contentAttributes,contentTag,normalizeElementContent,normalizeContentField,CONTENT_FIELDS,validateElementContent,validatePageForPublication,contentProperties,imageFocalPosition,getPublicationContentGuidance} from '../core/authored-content.js?v=20261216-safe-svg-v1';
import {parseTableTsv,serializeTableTsv} from '../core/table-tsv.js';
import {normalizeAccessibility,opaqueContrast} from '../core/accessibility.js';
import {legacyImageSource,legacyResponsiveImageSources,responsiveImageCandidates,legacyPlayableSource,legacyPlaybackSettings,legacyImagePresentation,legacyImageCaption,legacyMediaInspectorValues,applyReducedMotionVideoPlayback} from '../core/legacy-media-source.js';
import {createCarouselRotationController} from '../core/carousel-rotation.js';
import {safePublishedMediaUrl as safeStructuredPublishedMediaUrl,handleTabNavigation,resetManualTabFocus} from '../core/element-content.js';
import {ICON_CHOICES} from '../core/icon-options.js';

test('typed content edits preserve unknown legacy data and undo restores the complete node',()=>{
  const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'heading',props:{text:'Eredeti cím',legacy:{kept:true}},style:{width:'240px'}}});
  const id=state.selection.primaryId,before=structuredClone(activePage(state).nodes[id]);
  execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{level:'1'}}});
  let node=activePage(state).nodes[id];assert.equal(contentTag(node),'h1');assert.equal(node.props.text,'Eredeti cím');assert.deepEqual(node.props.legacy,{kept:true});assert.deepEqual(node.style,before.style);
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
  execute(state,{type:'history.redo'});assert.equal(contentTag(activePage(state).nodes[id]),'h1');
  assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{level:'7'}}}),/választás/);
  assert.equal(contentTag(activePage(state).nodes[id]),'h1');
  execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});
  assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{level:'2'}}}),/locked/);
});

test('authored Video exposes a validated WebVTT picker track and keeps its source private until Publish',()=>{
 const videoId='00000000-0000-4000-8000-000000000121',captionId='00000000-0000-4000-8000-000000000122';
 const captionField=CONTENT_FIELDS.video.find(field=>field.key==='captionsAssetId');
 assert.equal(captionField.type,'asset');assert.deepEqual(captionField.mimes,['text/vtt']);assert.equal(captionField.selectedKind,'text');
 const video={id:'captioned-video',type:'video',metadata:{contentVersion:1},props:{assetId:videoId,captionsAssetId:captionId,captionsLanguage:'en-US',controls:true}};
 assert.equal(getPublicationContentGuidance(video),null);
 assert.match(authoredNodeHtml(video,{editor:true}),new RegExp(`<track kind="captions" src="/api/admin/media\\?id=${captionId}" srclang="en-US" label="Felirat \\(en-US\\)" default>`));
 assert.match(authoredNodeHtml(video),new RegExp(`<track kind="captions" src="/media/${captionId}" srclang="en-US"`));
 for(const [props,key] of [
  [{assetId:videoId,captionsAssetId:'invalid',captionsLanguage:'hu'},'captionsAssetId'],
  [{assetId:videoId,captionsAssetId:captionId,captionsLanguage:'../hu'},'captionsLanguage'],
  [{assetId:videoId,captionsLanguage:'hu'},'captionsAssetId'],
  [{assetId:videoId,captionsAssetId:captionId},'captionsLanguage']
 ])assert.equal(getPublicationContentGuidance({...video,props}).fieldKey,key);
});

test('links, media, repeaters and table contents reject unsafe or invalid values',()=>{
  const node=type=>({id:'safe',type,metadata:{contentVersion:1},props:{}});
  for(const href of ['javascript:alert(1)','data:text/html,hi','//evil.test','https://user:pass@evil.test','/p/o\nk'])assert.throws(()=>normalizeElementContent(node('link'),{href}),undefined,href);
  for(const src of ['http://example.com/a.png','data:image/svg+xml,hi','javascript:alert(1)','mailto:x@example.com'])assert.throws(()=>normalizeElementContent(node('image'),{src}));
  assert.equal(normalizeElementContent(node('image'),{src:'/assets/a.png'}).src,'/assets/a.png');
  assert.throws(()=>normalizeElementContent(node('video'),{autoplay:true,muted:false}),/némítva/);
  assert.throws(()=>normalizeElementContent(node('list'),{items:[{text:'Hello',href:'javascript:evil()'}]}));
  assert.throws(()=>normalizeElementContent(node('table'),{rows:[new Array(17).fill('x')]}));
  assert.throws(()=>normalizeElementContent(node('table'),{rows:[['Fejléc','Érték'],['Csak egy cella']]}),/oszlop/);
  assert.throws(()=>normalizeElementContent(node('table'),{rows:[[]]}),/oszlop/);
  assert.throws(()=>validateElementContent({...node('table'),props:{rows:[['Fejléc','Érték'],['Hiányos']]} }),/oszlop/);
  assert.throws(()=>normalizeElementContent(node('gallery'),{items:new Array(41).fill({src:'/a.png'})}));
  assert.equal(contentProperties(node('video')).controls,true);
  assert.equal(contentProperties(node('heading')).level,'2');
  assert.throws(()=>validateElementContent({...node('heading'),props:{level:'8'}}));
});

test('authored muted autoplay becomes manually controllable for reduced-motion visitors',()=>{
 const video={id:'motion-aware-video',type:'video',metadata:{contentVersion:1},props:{src:'/video.webm',controls:false,muted:true,autoplay:true,loop:true}};
 const standard=authoredNodeHtml(video);
 assert.match(standard,/<video[^>]* muted autoplay[^>]*>/,'standard motion preference retains the explicitly authored muted background mode');
 assert.match(standard,/data-reduced-motion-autoplay="true" data-reduced-motion-controls="false"/,'the renderer records only the safe playback preference needed for an in-place update');
 assert.doesNotMatch(standard,/<video[^>]* controls/);
 const reduced=authoredNodeHtml(video,{reducedMotion:true});
 assert.match(reduced,/<video[^>]* controls[^>]* muted/,'reduced-motion mode reveals a native play/pause control');
 assert.doesNotMatch(reduced,/<video[^>]* autoplay/,'reduced-motion mode disables automatic playback');
 assert.match(authoredNodeHtml(video,{editor:true}),/<video[^>]* controls[^>]* muted/,'the Editor suppresses autoplay without hiding the manual playback control');
});

test('authored carousel controls reference their own navigable region',()=>{
 const html=authoredNodeHtml({id:'featured-images',type:'carousel',metadata:{contentVersion:1},props:{items:[
  {src:'/first.jpg',alt:'Első kép'},{src:'/second.jpg',alt:'Második kép'}
 ]}});
 const regionId=html.match(/<div class="creator-carousel" id="([^"]+)"/)?.[1];
 assert.equal(regionId,'creator-safe-featured-images-carousel','the carousel region has a stable, node-scoped ID');
 const controlIds=[...html.matchAll(/data-carousel-step="-?1" aria-controls="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(controlIds,[regionId,regionId],'both external navigation buttons identify the carousel they move');
 const slides=[...html.matchAll(/<figure role="group" aria-roledescription="dia" aria-label="([^"]+)">/g)].map(match=>match[1]);
 assert.deepEqual(slides,['1. / 2. dia','2. / 2. dia'],'each slide exposes its position within the named carousel');
 assert.match(html,/<span class="creator-carousel-status" data-carousel-status role="status" aria-live="polite" aria-atomic="true">1 \/ 2<\/span>/,
  'the carousel starts with an atomic, polite live position for assistive technology');
});

test('reduced-motion changes update only eligible videos and preserve their DOM identity',()=>{
 const video={dataset:{reducedMotionAutoplay:'true',reducedMotionControls:'false'},muted:true,autoplay:true,controls:false,paused:false,pause(){this.paused=true}};
 const root={querySelectorAll:selector=>{assert.equal(selector,'video[data-reduced-motion-autoplay="true"]');return [video]}};
 assert.equal(applyReducedMotionVideoPlayback(root,{reducedMotion:true}),1);
 assert.equal(video.autoplay,false);assert.equal(video.controls,true);assert.equal(video.paused,true);
 assert.equal(applyReducedMotionVideoPlayback(root,{reducedMotion:false}),1);
 assert.equal(video.autoplay,true);assert.equal(video.controls,false);assert.equal(video.paused,true);
 assert.equal(applyReducedMotionVideoPlayback(root,{reducedMotion:false,editor:true}),1);
 assert.equal(video.autoplay,false);assert.equal(video.controls,true,'the Editor always keeps controls while suppressing authored autoplay');
 const unmuted={dataset:{reducedMotionAutoplay:'true',reducedMotionControls:'false'},muted:false,autoplay:false,controls:false,pause(){throw new Error('unmuted media is never paused or auto-started by preference handling')}};
 assert.equal(applyReducedMotionVideoPlayback({querySelectorAll:()=>[unmuted]},{reducedMotion:false}),1);
 assert.equal(unmuted.autoplay,false);assert.equal(unmuted.controls,false);
});

test('authored tables retain their own 100-row and 16-column contract through public rendering',()=>{
  const authored={id:'authored-table-boundaries',type:'table',metadata:{contentVersion:1},props:{header:true}};
  const rows=Array.from({length:100},(_,row)=>Array.from({length:16},(_,column)=>`r${row}-c${column}`));
  const normalized=normalizeElementContent(authored,{rows});
  assert.equal(normalized.rows.length,100);
  assert.equal(normalized.rows[0].length,16);
  assert.equal(normalized.rows[99][15],'r99-c15');
  validateElementContent({...authored,props:normalized});
  const html=authoredNodeHtml({...authored,props:normalized});
  assert.equal((html.match(/<tr>/g)||[]).length,100,'published renderer retains every supported row');
  assert.equal((html.match(/<td>/g)||[]).length,99*16,'published renderer retains every supported body cell');
  assert.equal((html.match(/<th scope="col">/g)||[]).length,16,'published renderer retains the full header width');
  assert.doesNotThrow(()=>validatePageForPublication({rootId:'root',nodes:{
    root:{id:'root',type:'root',children:[authored.id]},
    [authored.id]:{...authored,children:[],props:normalized}
  }}),'the page-level Publish gate accepts the same authored-v1 boundary');
  assert.throws(()=>normalizeElementContent(authored,{rows:[...rows,Array(16).fill('extra')]}),/100 sor/);
  assert.throws(()=>normalizeElementContent(authored,{rows:[Array(17).fill('extra')]}),/1–16 oszlop/);
});

test('authored table TSV contract covers the full model and preserves quoted cell delimiters',()=>{
  assert.equal(AUTHORED_TABLE_LIMITS.rows,100);
  assert.equal(AUTHORED_TABLE_LIMITS.columns,16);
  assert.equal(AUTHORED_TABLE_LIMITS.cellCharacters,2000);
  assert.equal(MAX_AUTHORED_TABLE_JSON_CHARS,120000,
    'serialized table content reserves room under the server 180,000-character Page Model cap');
  assert.equal(MAX_AUTHORED_TABLE_TSV_CHARS,180000,
    'the textarea does not truncate at the smaller serialized content budget');
  assert.equal(CONTENT_FIELDS.table.find(field=>field.key==='rows').max,MAX_AUTHORED_TABLE_TSV_CHARS);
  const tableNode={id:'table-budget',type:'table',metadata:{contentVersion:1},props:{}};
  const withinBudget=Array.from({length:3},()=>Array(16).fill('x'.repeat(2000)));
  const accepted=normalizeContentField(CONTENT_FIELDS.table.find(field=>field.key==='rows'),withinBudget);
  assert.ok(JSON.stringify(accepted).length<=MAX_AUTHORED_TABLE_JSON_CHARS,
    'a dense table near 100 KB JSON remains within the persistable table budget');
  const state=createEditorState(createDocument()),parentId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'table',parentId}});
  const nodeId=state.selection.primaryId;
  execute(state,{type:'content.properties.set',payload:{nodeId,patch:{rows:accepted}}});
  assert.ok(JSON.stringify(state.document).length<180000,
    'a dense table inside its budget fits a minimal saved Page Model under the route limit');
  const overBudget=[...withinBudget,Array(16).fill('x'.repeat(2000))];
  assert.throws(()=>normalizeElementContent(tableNode,{rows:overBudget}),/120 000 karakter/,
    'the Inspector rejects a valid cell/row shape that could not fit in the documented Save limit');
  const quoteHeavy=Array.from({length:3},()=>Array(16).fill('"'.repeat(1300)));
  assert.ok(serializeTableTsv(quoteHeavy).length<MAX_AUTHORED_TABLE_TSV_CHARS,
    'escaped quotes remain below the generous textarea ceiling');
  assert.throws(()=>normalizeElementContent(tableNode,{rows:quoteHeavy}),/120 000 karakter/,
    'the persisted JSON budget accounts for quote escaping rather than raw TSV length alone');
  const before=structuredClone(state.document);
  assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId,patch:{rows:overBudget}}}),/120 000 karakter/,
    'the command rejects the over-budget table before a draft mutation');
  assert.deepEqual(state.document,before,'an invalid large table cannot mutate the saved editor model');
  const rows=[['Fejléc','Második'],['Tabulátor\t a cellában','Két sor\nfolytatás'],['Idézet: "igen"','CRLF\r\nmegmarad']];
  const text=serializeTableTsv(rows);
  assert.deepEqual(parseTableTsv(text),rows,'quotes, embedded tabs, LF and CRLF survive an Inspector edit round trip');
  for(const value of ['x'.repeat(2000),'"'.repeat(2000),'\\'.repeat(2000),'\t'.repeat(2000),'\n'.repeat(2000),'\r'.repeat(2000),'\r\n'.repeat(1000),'\u0000'.repeat(2000)]){
    const encoded=serializeTableTsv([[value]]),decoded=parseTableTsv(encoded);
    assert.ok(encoded.length<=JSON.stringify(decoded).length,
      'the 180,000-character textarea cap cannot truncate a table whose serialized rows fit the 120,000-character persisted budget');
  }
  assert.deepEqual(parseTableTsv('A\tB\r\nC\tD'),[['A','B'],['C','D']],
    'ordinary Excel-style CRLF TSV remains supported');
  assert.deepEqual(parseTableTsv('A\tB\r\nC\tD\r\n'),[['A','B'],['C','D']],
    'a terminal Excel line ending does not create a phantom one-cell row');
  assert.deepEqual(parseTableTsv('A\tB\n'),[['A','B']],
    'a terminal LF has the same no-phantom-row behavior as Excel CRLF');
  assert.deepEqual(parseTableTsv('A\tB\rC\tD\r'),[['A','B'],['C','D']],
    'legacy CR-only records and one terminal CR do not create a phantom row');
  assert.deepEqual(parseTableTsv('A\tB\n\n'),[['A','B'],['']],
    'an additional blank record remains distinguishable from one terminal line ending');
  assert.deepEqual(parseTableTsv('A\tB\r\r'),[['A','B'],['']],
    'an explicit blank CR-only record remains distinguishable from one terminal CR');
  assert.throws(()=>parseTableTsv('"lezáratlan\tcell'),/nincs lezárva/);
  assert.throws(()=>parseTableTsv('"idézett"utótag\tB'),/záró idézőjel/);
});

test('authored public media never coerces malformed persisted sources into URLs',()=>{
 const src='/media/00000000-0000-4000-8000-000000000123';
 const node=(type,props)=>({id:'malformed-source',type,metadata:{contentVersion:1},props});
 for(const malformed of [[src],{toString:()=>src}]){
  for(const type of ['image','video','audio']){
   assert.doesNotMatch(authoredNodeHtml(node(type,{src:malformed,alt:'Kép'})),/\/media\/00000000/);
  }
  for(const type of ['gallery','carousel']){
   assert.doesNotMatch(authoredNodeHtml(node(type,{items:[{src:malformed,alt:'Kép',label:'Dia',content:'Tartalom'}]})),/\/media\/00000000/);
  }
 }
 assert.match(authoredNodeHtml(node('image',{src,alt:'Kép'})),/\/media\/00000000/);
});

test('authored markup escapes text, preserves link security and uses native accessible structures',()=>{
  const node={id:'node-1',type:'button',metadata:{contentVersion:1},props:{text:'<img src=x onerror=alert(1)>',href:'/p/home',target:'_blank',ariaLabel:'Kezdőlap'}};
  assert.equal(contentTag(node),'a');assert.deepEqual(contentAttributes(node),{href:'/p/home',target:'_blank',rel:'noopener noreferrer','aria-label':'Kezdőlap'});
  assert.match(authoredNodeHtml(node),/&lt;img/);assert.doesNotMatch(authoredNodeHtml(node),/<img/);
  assert.match(authoredNodeHtml({...node,type:'tabs',props:{items:[{title:'Első',text:'<script>test</script>'},{title:'Második',text:'Második tartalom'}]}}),/role="tabpanel"/);
  assert.match(authoredNodeHtml({...node,type:'accordion',props:{items:[{title:'Kérdés',text:'Válasz'}]}}),/<details><summary>Kérdés/);
  const authoredTable=authoredNodeHtml({...node,type:'table',props:{caption:'Eredmények',header:true,rows:[['Név','Érték'],['Teszt','42']]}});
  assert.match(authoredTable,/<div class="creator-table-scroll" role="region" aria-label="Eredmények" tabindex="0"><table aria-label="Eredmények"><caption>Eredmények<\/caption>/);
  assert.match(authoredTable,/<th scope="col">/);
  const unnamedTable=authoredNodeHtml({...node,type:'table',props:{header:false,rows:[['Név'],['Teszt']]}});
  assert.match(unnamedTable,/<table aria-label="Táblázat">/,'the native public table role has a name even when the optional caption is blank');
  const escapedTable=authoredNodeHtml({...node,type:'table',props:{caption:'Éves <eredmények>',rows:[['Név'],['Teszt']]}});
  assert.match(escapedTable,/<table aria-label="Éves &lt;eredmények&gt;"><caption>Éves &lt;eredmények&gt;<\/caption>/,'caption text is escaped in both visible and accessible names');
  assert.match(authoredNodeHtml({...node,type:'image',props:{src:'/image.svg',alt:'Illusztráció',ratio:'1 / 1',fit:'contain'}}),/alt="Illusztráció"/);
});

test('every registered icon has one escaped, accessible public glyph projection',()=>{
 for(const icon of ICON_CHOICES){
  const html=authoredNodeHtml({id:'icon-'+icon.id,type:'icon',metadata:{contentVersion:1},props:{icon:icon.id,ariaLabel:icon.label}});
  assert.ok(html.includes(`<span aria-hidden="true">${icon.glyph}</span>`),icon.id);
  assert.equal(contentAttributes({id:'icon-'+icon.id,type:'icon',metadata:{contentVersion:1},props:{icon:icon.id,ariaLabel:icon.label}})['aria-label'],icon.label,icon.id);
 }
 const escapedNode={id:'icon-escape',type:'icon',metadata:{contentVersion:1},props:{icon:'star',ariaLabel:'<img onerror=alert(1)>'}};
 const escaped=contentAttributes(escapedNode)['aria-label'];
 assert.equal(escaped,'<img onerror=alert(1)>','attribute text remains a text value for the shared safe renderer');
 assert.ok(authoredNodeHtml(escapedNode).includes('<span aria-hidden="true">★</span>'));
});

test('the authored icon field accepts the complete canonical registry and rejects unknown IDs',()=>{
 const field=CONTENT_FIELDS.icon.find(item=>item.key==='icon');
 assert.deepEqual(Object.keys(field.options),ICON_CHOICES.map(({id})=>id));
 for(const {id} of ICON_CHOICES){
  const iconNode={id:'registry-'+id,type:'icon',metadata:{contentVersion:1},props:{icon:id,ariaLabel:id}};
  assert.equal(normalizeElementContent(iconNode,{icon:id}).icon,id,id);
  assert.doesNotThrow(()=>validateElementContent(iconNode),id);
 }
 assert.throws(()=>normalizeElementContent({id:'invalid-icon',type:'icon',metadata:{contentVersion:1},props:{}},{icon:'not-registered'}),/választás/);
});

test('legacy accessibility attributes have one canonical Canvas/Public interpretation',()=>{
  const base={type:'icon',props:{ariaLabel:'Tulajdonság neve'},accessibility:{
    id:'current-anchor',anchorId:'legacy-anchor',label:'Inspector név',ariaLabel:'Régi elnevezés'
  }};
  assert.deepEqual(contentAttributes(base),{
    'aria-label':'Régi elnevezés',role:'img',id:'legacy-anchor'
  },'legacy label/anchor have the same precedence as the original published renderer');
  assert.deepEqual(contentAttributes({...base,accessibility:{id:'current-anchor',label:'Inspector név'}}),{
    'aria-label':'Tulajdonság neve',role:'img',id:'current-anchor'
  },'new editor properties remain functional');
  assert.equal(contentAttributes({...base,accessibility:{id:'current-anchor',anchorId:'not valid',label:'Inspector név'}}).id,'current-anchor');
  assert.equal(contentAttributes({...base,type:'image',props:{},accessibility:{ariaLabel:'Legacy media label'}})['aria-label'],undefined,
    'old public renderer deliberately excluded legacy media labels');
});

test('gallery crop views preserve legacy presets and partial axes without materializing saved defaults',()=>{
 const presets={center:[50,50],top:[50,0],bottom:[50,100],left:[0,50],right:[100,50]};
 for(const [focalPoint,[focalX,focalY]] of Object.entries(presets)){
  const item=Object.freeze({src:'/image.jpg',alt:'Régi kép',focalPoint});
  const before=structuredClone(item);
  assert.deepEqual(imageFocalPosition(item),{focalX,focalY});
  for(const type of ['gallery','carousel']){
   const node={id:'legacy-crop',type,metadata:{contentVersion:1},props:{items:Object.freeze([item])}};
   assert.match(authoredNodeHtml(node),new RegExp(`object-position:${focalX}% ${focalY}%`));
   const changed=normalizeElementContent(node,{items:[{...item,caption:'Új felirat'}]});
   assert.equal(Object.hasOwn(changed.items[0],'focalX'),false);
   assert.equal(Object.hasOwn(changed.items[0],'focalY'),false);
  }
  assert.deepEqual(item,before);
 }
 assert.deepEqual(imageFocalPosition({focalPoint:'top',focalX:24}),{focalX:24,focalY:0});
 assert.deepEqual(imageFocalPosition({focalPoint:'right',focalY:68}),{focalX:100,focalY:68});
 assert.deepEqual(imageFocalPosition({focalPoint:'top',focalX:-5,focalY:120}),{focalX:0,focalY:100});
 assert.deepEqual(imageFocalPosition({focalPoint:'right',focalX:'invalid'}),{focalX:100,focalY:50});
 for(const focalPoint of ['constructor','__proto__','unknown',null])assert.deepEqual(imageFocalPosition({focalPoint}),{focalX:50,focalY:50});
});

test('D single-image captions use native figure semantics in the Editor and published markup',()=>{
 const node={id:'captioned-image',type:'image',metadata:{contentVersion:1},props:{src:'/image.jpg',alt:'Alkotói portré',caption:'A készítő portréja',ratio:'4 / 3'}};
 for(const editor of [false,true]){
  const html=authoredNodeHtml(node,{editor});
  assert.match(html,/^<figure class="creator-authored-image"><div class="creator-image-frame" style="aspect-ratio:4 \/ 3"><img /);
  assert.match(html,/<\/div><figcaption>A készítő portréja<\/figcaption><\/figure>$/);
 }
 const noCaption=authoredNodeHtml({...node,props:{...node.props,caption:''}});
 assert.match(noCaption,/<figure class="creator-authored-image"><div class="creator-image-frame"[^>]*><img [\s\S]*<\/div><\/figure>$/);
 assert.doesNotMatch(noCaption,/<figcaption/);
});

test('image focal position supports precise two-axis crops while preserving legacy presets',()=>{
  const image={id:'crop',type:'image',metadata:{contentVersion:1},props:{src:'/image.jpg',alt:'Teszt'}};
  assert.match(authoredNodeHtml({...image,props:{...image.props,focalX:18,focalY:82}}),/object-position:18% 82%/);
  assert.match(authoredNodeHtml({...image,props:{...image.props,focalPoint:'top'}}),/object-position:50% 0%/);
  assert.deepEqual([contentProperties({...image,props:{...image.props,focalPoint:'left'}}).focalX,contentProperties({...image,props:{...image.props,focalPoint:'left'}}).focalY],[0,50]);
  assert.equal(normalizeElementContent(image,{focalX:0,focalY:100}).focalY,100);
  assert.throws(()=>normalizeElementContent(image,{focalX:-1}),/közé/);
  assert.throws(()=>normalizeElementContent(image,{focalY:101}),/közé/);
  assert.match(authoredNodeHtml({...image,type:'gallery',props:{items:[{src:'/image.jpg',alt:'Kép',focalX:20,focalY:70}]}}),/object-position:20% 70%/);
});

test('Médiatár asset ID renders as a private canvas preview and a public route only in published output',()=>{
  const assetId='6b1c2e65-e46e-4764-b234-123456789abc';
  const node={id:'media',type:'image',metadata:{contentVersion:1},props:{assetId,alt:'Márkajel'}};
  assert.equal(normalizeElementContent(node,{assetId}).assetId,assetId);
  assert.match(authoredNodeHtml(node,{editor:true}),new RegExp(`/api/admin/media\\?id=${assetId}`));
  assert.match(authoredNodeHtml(node),new RegExp(`/media/${assetId}`));
  for(const type of ['gallery','carousel']){
    const collection={...node,type,props:{items:[{assetId,src:'/old-image.jpg',alt:'Márkajel'}]}};
    assert.match(authoredNodeHtml(collection,{editor:true}),new RegExp(`data-lightbox-src="/api/admin/media\\?id=${assetId}"`));
    assert.match(authoredNodeHtml(collection),new RegExp(`data-lightbox-src="/media/${assetId}"`));
  }
  assert.throws(()=>normalizeElementContent(node,{assetId:'../private'}),/azonosító/);
});

test('authored audio and video expose only their playable Media Library formats',()=>{
  const assetId='6b1c2e65-e46e-4764-b234-123456789abc';
  for(const {type,kind,label,mimes} of [
    {type:'audio',kind:'audio',label:'Hang a Médiatárból',mimes:['audio/mpeg','audio/ogg','audio/wav']},
    {type:'video',kind:'video',label:'Videó a Médiatárból',mimes:['video/webm']}
  ]){
    const definition=CONTENT_FIELDS[type].find(field=>field.key==='assetId');
    assert.ok(definition,`${type} has a typed Media Library source field`);
    assert.equal(definition.label,label);
    assert.equal(definition.type,'asset');
    assert.equal(definition.selectedKind,kind);
    assert.deepEqual(definition.mimes,mimes);
    const props={src:'',assetId,controls:true,loop:false,muted:true,autoplay:false,poster:'',posterAssetId:''};
    const node={id:'authored-'+type,type,metadata:{contentVersion:1},props};
    assert.equal(normalizeElementContent(node,{assetId}).assetId,assetId);
    validateElementContent(node);
    assert.match(authoredNodeHtml(node,{editor:true}),new RegExp(`/api/admin/media\\?id=${assetId}`));
    assert.match(authoredNodeHtml(node),new RegExp(`/media/${assetId}`));
    assert.throws(()=>normalizeElementContent(node,{assetId:'../untrusted'}),/azonosító/);
  }
});

test('structured public media rejects multiply encoded private Editor preview routes',()=>{
  const privateUrls=[
    '/api/admin/media?id=asset',
    '/api/%61dmin/media?id=asset',
    '/%2fapi%2fadmin%2fmedia?id=asset',
    '/%252fapi%252fadmin%252fmedia?id=asset',
    '/%255capi%255cadmin%255cmedia?id=asset',
    '/%2561pi%252fadmin%252fmedia?id=asset',
    '/%25252561pi%2525252fadmin%2525252fmedia?id=asset',
    '/public/%252e%252e/%2561pi/%61dmin/media?id=asset'
  ];
  for(const src of privateUrls){
    assert.equal(safeStructuredPublishedMediaUrl(src),'',src);
    for(const type of ['gallery','carousel']){
      const content=type==='gallery'
        ? {version:1,items:[{src,alt:'Privát kép',caption:''}]}
        : {version:1,items:[{src,label:'Dia',content:'Leírás',alt:'Privát kép'}]};
      const html=renderStructuredContent(type,content,'private-'+type);
      assert.doesNotMatch(html,/<img[^>]*src=/,`${type} cannot render private media URL: ${src}`);
      assert.doesNotMatch(html,/data-lightbox-src=/,`${type} cannot create a private lightbox URL: ${src}`);
    }
  }
  assert.equal(safeStructuredPublishedMediaUrl('/media/00000000-0000-4000-8000-000000000123'),'/media/00000000-0000-4000-8000-000000000123');
  assert.equal(safeStructuredPublishedMediaUrl('https://cdn.example.test/image.webp'),'https://cdn.example.test/image.webp');
});

test('accessibility IDs are unique within a page and invalid mutations roll back',()=>{
  const state=createEditorState(createDocument());const ids=[];
  for(let i=0;i<2;i++){execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId}});ids.push(state.selection.primaryId)}
  execute(state,{type:'accessibility.set',payload:{nodeId:ids[0],patch:{id:'bemutato',label:'Bemutatkozás',lang:'hu'}}});
  assert.throws(()=>execute(state,{type:'accessibility.set',payload:{nodeId:ids[1],patch:{id:'bemutato'}}}),/foglalt/);
  assert.throws(()=>execute(state,{type:'accessibility.set',payload:{nodeId:ids[1],patch:{id:'x" onclick="bad'}}}));
  assert.throws(()=>execute(state,{type:'accessibility.set',payload:{nodeId:ids[1],patch:{role:'admin'}}}));
  assert.equal(activePage(state).nodes[ids[1]].accessibility.id,undefined);
});

test('adding an authored element is one Undo and subtree copies preserve their internal anchor relationships',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'heading',parentId:rootId,authored:true}});const heading=state.selection.primaryId;
  assert.equal(activePage(state).nodes[heading].metadata.contentVersion,1);assert.equal(state.history.past.length,1);
  execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[heading],undefined);
  execute(state,{type:'element.add',payload:{type:'container',parentId:rootId,authored:true}});const group=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'text',parentId:group,authored:true}});const text=state.selection.primaryId;
  execute(state,{type:'accessibility.set',payload:{nodeId:text,patch:{id:'belso-cel'}}});
  execute(state,{type:'element.add',payload:{type:'button',parentId:group,authored:true,props:{text:'Ugrás',href:'#belso-cel'}}});const button=state.selection.primaryId;
  execute(state,{type:'element.duplicate',payload:{nodeId:group}});const copy=activePage(state).nodes[state.selection.primaryId],children=copy.children.map(id=>activePage(state).nodes[id]);
  assert.notEqual(children[0].accessibility.id,'belso-cel');assert.equal(children[1].props.href,'#'+children[0].accessibility.id);
  assert.equal(activePage(state).nodes[button].props.href,'#belso-cel');assert.equal(activePage(state).nodes[text].accessibility.id,'belso-cel');
});

test('contrast feedback only claims a ratio for opaque known colors',()=>{
  assert.equal(opaqueContrast('rgb(0, 0, 0)','rgb(255, 255, 255)'),21);
  assert.equal(opaqueContrast('rgb(10, 20, 30)','rgb(10, 20, 30)'),1);
  assert.equal(opaqueContrast('rgba(10, 20, 30, 0.5)','rgb(255, 255, 255)'),null);
});

test('incomplete authored content may remain a draft but cannot publish visibly; hidden subtrees and legacy data are preserved',()=>{
  const state=createEditorState(createDocument()),rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'container',parentId:rootId,authored:true}});const container=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:'image',parentId:container,authored:true}});const image=state.selection.primaryId;
  validateElementContent(activePage(state).nodes[image]);assert.throws(()=>validatePageForPublication(activePage(state)),/médiaforrást/);
  execute(state,{type:'content.properties.set',payload:{nodeId:image,patch:{src:'/fixture.svg'}}});assert.throws(()=>validatePageForPublication(activePage(state)),/képleírást/);
  execute(state,{type:'content.properties.set',payload:{nodeId:image,patch:{decorative:true}}});validatePageForPublication(activePage(state));
  execute(state,{type:'content.properties.set',payload:{nodeId:image,patch:{src:''}}});
  for(const device of ['desktop','tablet','mobile'])execute(state,{type:'element.visibility.set',payload:{nodeId:container,device,visible:false}});
  validatePageForPublication(activePage(state));assert.equal(activePage(state).nodes[image].props.src,'');
});

test('gallery, carousel and disclosure images require alt text unless explicitly decorative',()=>{
 const assetId='00000000-0000-4000-8000-000000000123';
 for(const type of ['gallery','carousel','accordion','dropdown']){
  const item={assetId,alt:'',caption:'',...(type==='accordion'||type==='dropdown'?{title:'Kép'}:{})};
  const itemFields=CONTENT_FIELDS[type].find(field=>field.key==='items').itemFields;
  assert.ok(itemFields.some(field=>field.key==='decorative'&&field.type==='boolean'),`${type} exposes an explicit decorative-image toggle`);
  const makePage=decorative=>({id:`decorative-${type}`,rootId:'root',nodes:{
   root:{id:'root',type:'root',children:[type]},
   [type]:{id:type,type,metadata:{contentVersion:1},props:{items:[{...item,...(decorative===undefined?{}:{decorative})}]}}
  }});
  assert.throws(()=>validatePageForPublication(makePage(false)),/képleírást|leírás/,
   `${type} still rejects an unlabeled image unless its decorative state is explicitly true`);
  validatePageForPublication(makePage(true));
  assert.match(authoredNodeHtml(makePage(true).nodes[type]),/<img[^>]*alt=""/,
   `${type} emits an empty alt for an explicitly decorative image`);
  assert.throws(()=>validatePageForPublication(makePage('true')),/képleírást|leírás/,
   `${type} never coerces a malformed decorative flag to true`);
  const invalidAsset=makePage(true);invalidAsset.nodes[type].props.items[0].assetId='invalid';
  assert.throws(()=>validatePageForPublication(invalidAsset),/Médiatár-azonosítója érvénytelen|képéhez érvényes képforrás/,
   `${type} decorative state cannot bypass invalid tenant asset validation`);
  const missingSource=makePage(true);missingSource.nodes[type].props.items[0].assetId='';
  if(type==='gallery'||type==='carousel')assert.throws(()=>validatePageForPublication(missingSource),/Médiatár-fájl vagy forrás/,
   `${type} still requires an image source when decorative`);
  else validatePageForPublication(missingSource);
 }
 const malformed=authoredNodeHtml({id:'nondecorative',type:'gallery',metadata:{contentVersion:1},props:{items:[{assetId,alt:'Leírt kép',decorative:'true'}]}});
 assert.match(malformed,/<img[^>]*alt="Leírt kép"/,'malformed legacy booleans cannot hide a real image description');
});

test('legacy image media library source separates draft and published paths and rejects invalid asset IDs',()=>{
 const assetId='00000000-0000-4000-8000-000000000123';
 const image={assetId,src:'https://example.com/previous.png'};
 assert.equal(legacyImageSource(image,{editor:true}),'/api/admin/media?id='+assetId);
 assert.equal(legacyImageSource(image,{editor:false}),'/media/'+assetId);
 assert.equal(legacyImageSource({assetId:'../../../secret',src:'/fallback.png'}),'/fallback.png');
 assert.equal(legacyImageSource({tabletAssetId:'00000000-0000-4000-8000-000000000123'}),'','responsive art-direction requires a desktop fallback image');
 assert.equal(legacyImageSource({assetId:'not-an-asset',src:'//untrusted.invalid/image.png'}),'');
 assert.equal(legacyImageSource({assetId:'',src:'https://example.com/photo.png'}),'https://example.com/photo.png');
 assert.equal(legacyImageSource({assetId:'',src:'javascript:alert(1)'}),'');
});

test('legacy image focal points reject malformed persisted values without shifting the crop',()=>{
 const top={focalPoint:'top',focalX:' ',focalY:true};
 assert.deepEqual([legacyImagePresentation(top).focalX,legacyImagePresentation(top).focalY],[50,0]);
 const right={focalPoint:'right',focalX:[],focalY:{value:90}};
 assert.deepEqual([legacyImagePresentation(right).focalX,legacyImagePresentation(right).focalY],[100,50]);
 assert.equal(legacyImagePresentation({focalX:' 75 ',focalY:22.6}).objectPosition,'75% 23%');
 assert.equal(legacyImagePresentation({focalPoint:'right',focalX:'0x10',focalY:'0b11'}).objectPosition,'100% 50%');
 assert.equal(legacyImagePresentation({focalPoint:'top',focalX:'0o12',focalY:'12px'}).objectPosition,'50% 0%');
 assert.equal(legacyImagePresentation({focalX:-8,focalY:111}).objectPosition,'0% 100%');
});

test('legacy image presets ignore inherited object properties in old saved pages',()=>{
 for(const focalPoint of ['constructor','toString','valueOf','__proto__','hasOwnProperty']){
  const appearance=legacyImagePresentation({focalPoint,focalX:null,focalY:'invalid'});
  assert.equal(appearance.objectPosition,'50% 50%',focalPoint);
 }
 for(const focalPoint of [null,42,true,[],{toString:null},{valueOf:null,toString:null}]){
  assert.equal(legacyImagePresentation({focalPoint}).objectPosition,'50% 50%');
 }
 assert.equal(legacyImagePresentation({focalPoint:'right'}).objectPosition,'100% 50%');
 assert.equal(legacyImagePresentation({focalPoint:'top',focalX:'80'}).objectPosition,'80% 0%');
});

test('legacy image alt safely handles malformed persisted structured values',()=>{
 for(const alt of [{toString:null},{valueOf:null,toString:null},['not','an','alt'],true,{}]){
  assert.equal(legacyImagePresentation({alt}).alt,'');
 }
 assert.equal(legacyImagePresentation({alt:'Saját fotó'}).alt,'Saját fotó');
 assert.equal(legacyImagePresentation({alt:12}).alt,'12');
 assert.equal(legacyImagePresentation({alt:'Megőrzött leírás',decorative:true}).alt,'');
});

test('legacy image captions keep only supported visible text',()=>{
 assert.equal(legacyImageCaption({caption:'  Saját képaláírás  '}),'Saját képaláírás');
 assert.equal(legacyImageCaption({caption:{toString:null}}),'');
 assert.equal(legacyImageCaption({caption:12}),'');
 assert.equal(legacyImageCaption({caption:'x'.repeat(1200)}).length,1000);
});

test('legacy media source ignores malformed structured URLs without throwing',()=>{
 for(const src of [{toString:null},{valueOf:null,toString:null},['/unsafe.svg'],true,123]){
  assert.equal(legacyImageSource({src}), '');
  assert.equal(legacyPlaybackSettings({poster:src},{video:true}).poster,'');
 }
 assert.equal(legacyImageSource({src:'/valid.svg'}),'/valid.svg');
 assert.equal(legacyImageSource({src:'https://example.com/media.png'}),'https://example.com/media.png');
});

test('legacy public media sources never expose private editor previews',()=>{
 const preview='/api/admin/media?id=00000000-0000-4000-8000-000000000123';
 for(const source of [legacyImageSource,legacyPlayableSource]){
  for(const src of [preview,'/api/%61dmin/media?id=x','/foo/../api/admin/media?id=x'])assert.equal(source({src}), '');
  assert.equal(source({src:preview},{editor:true}),preview);
  assert.equal(source({src:'/media/00000000-0000-4000-8000-000000000123'}),'/media/00000000-0000-4000-8000-000000000123');
 }
 assert.equal(legacyPlaybackSettings({poster:preview},{video:true}).poster,'');
 assert.equal(legacyPlaybackSettings({poster:preview},{video:true,editor:true}).poster,preview);
});

test('legacy video and audio reject corrupt nonstring source without coercion',()=>{
 const assetId='00000000-0000-4000-8000-000000000123';
 for(const src of [null,42,true,['/fixture.webm'],{toString:null},{valueOf:null,toString:null}]){
  assert.equal(legacyPlayableSource({src}), '',String(typeof src));
 }
 assert.equal(legacyPlayableSource({src:'/fixture.webm'}),'/fixture.webm');
 assert.equal(legacyPlayableSource({src:'https://example.com/audio.mp3'}),'https://example.com/audio.mp3');
 assert.equal(legacyPlayableSource({src:'javascript:alert(1)'}),'');
 assert.equal(legacyPlayableSource({assetId,src:'https://example.com/old.webm'},{editor:true}),'/api/admin/media?id='+assetId);
 assert.equal(legacyPlayableSource({assetId,src:'https://example.com/old.webm'}),'/media/'+assetId);
 assert.equal(legacyPlayableSource({assetId:'not-an-asset',src:'/fixture.webm'}),'/fixture.webm');
 assert.equal(legacyPlayableSource({tabletAssetId:'00000000-0000-4000-8000-000000000123'}),'','image art-direction assets never become video/audio sources');
});

test('legacy playback settings preserve prior controls defaults and prohibit unmuted autoplay',()=>{
 const posterId='00000000-0000-4000-8000-000000000123';
 assert.deepEqual(legacyPlaybackSettings({}, {video:true,editor:false}),{controls:true,loop:false,muted:false,autoplay:false,poster:''});
 assert.deepEqual(legacyPlaybackSettings({controls:false,loop:true,muted:false,autoplay:true,poster:'/poster.svg'},{video:true}),{
  controls:false,loop:true,muted:false,autoplay:false,poster:'/poster.svg'
 });
 const movie={controls:false,loop:true,muted:true,autoplay:true,posterAssetId:posterId,poster:'//blocked.invalid/p.png'};
 assert.deepEqual(legacyPlaybackSettings(movie,{video:true,editor:true}),{
  controls:true,loop:true,muted:true,autoplay:false,poster:'/api/admin/media?id='+posterId
 });
 assert.deepEqual(legacyPlaybackSettings(movie,{video:true,editor:false}),{
  controls:false,loop:true,muted:true,autoplay:true,poster:'/media/'+posterId
 });
 assert.deepEqual(legacyPlaybackSettings(movie,{video:true,editor:false,reducedMotion:true}),{
  controls:true,loop:true,muted:true,autoplay:false,poster:'/media/'+posterId
 },'reduced-motion visitors receive manual controls instead of a controls-free autoplay video');
 assert.deepEqual(legacyPlaybackSettings({controls:false,loop:true,muted:true,autoplay:true,poster:'/poster.svg'}),{
  controls:false,loop:true,muted:false,autoplay:false,poster:''
 });
 assert.equal(legacyPlaybackSettings({poster:'https://valid.example/path.png',posterAssetId:'invalid'},{video:true}).poster,'https://valid.example/path.png');
 assert.equal(legacyPlaybackSettings({poster:'javascript:alert(1)'},{video:true}).poster,'');
});

test('responsive media sources are tenant Media Library IDs and render as art-directed picture sources',()=>{
 const desktop='00000000-0000-4000-8000-000000000101',tablet='00000000-0000-4000-8000-000000000102',mobile='00000000-0000-4000-8000-000000000103';
 const props={assetId:desktop,tabletAssetId:tablet,mobileAssetId:mobile,alt:'Kiemelt kép'};
 assert.deepEqual(legacyResponsiveImageSources(props,{editor:true}),[
  {device:'tablet',media:'(min-width: 641px) and (max-width: 1024px)',src:'/api/admin/media?id='+tablet},
  {device:'mobile',media:'(max-width: 640px)',src:'/api/admin/media?id='+mobile}
 ]);
 assert.deepEqual(legacyResponsiveImageSources({tabletAssetId:'bad',mobileAssetId:{toString(){throw Error('must not coerce')}}}),[]);
 const html=authoredNodeHtml({id:'responsive-art-direction',type:'image',metadata:{contentVersion:1},props});
 assert.match(html,/<picture><source media="\(min-width: 641px\) and \(max-width: 1024px\)" srcset="\/media\/00000000-0000-4000-8000-000000000102" data-responsive-device="tablet"><source media="\(max-width: 640px\)" srcset="\/media\/00000000-0000-4000-8000-000000000103" data-responsive-device="mobile"><img src="\/media\/00000000-0000-4000-8000-000000000101"/);
 const gallery=authoredNodeHtml({id:'legacy-gallery-items',type:'gallery',metadata:{contentVersion:1},props:{items:[{assetId:desktop,tabletAssetId:tablet,mobileAssetId:mobile,alt:'Kép'}]}});
 assert.match(gallery,/<figure[^>]*><button[^>]*><picture><source media="\(min-width: 641px\) and \(max-width: 1024px\)" srcset="\/media\/00000000-0000-4000-8000-000000000102" data-responsive-device="tablet"><source media="\(max-width: 640px\)" srcset="\/media\/00000000-0000-4000-8000-000000000103" data-responsive-device="mobile"><img src="\/media\/00000000-0000-4000-8000-000000000101"/,'gallery items expose same-tenant art direction without changing the lightbox fallback');
 assert.match(gallery,/data-lightbox-src="\/media\/00000000-0000-4000-8000-000000000101"/,'lightbox keeps the desktop fallback as its source');
 const carousel=authoredNodeHtml({id:'responsive-carousel-items',type:'carousel',metadata:{contentVersion:1},props:{items:[{assetId:desktop,tabletAssetId:tablet,mobileAssetId:mobile,alt:'Dia'}]}});
 assert.match(carousel,/<div class="creator-carousel"[^>]*><figure[^>]*><button[^>]*><picture><source[^>]*srcset="\/media\/00000000-0000-4000-8000-000000000102"[^>]*data-responsive-device="tablet"><source[^>]*srcset="\/media\/00000000-0000-4000-8000-000000000103"[^>]*data-responsive-device="mobile"/,'carousel slides use the same responsive source and accessible lightbox renderer');
 assert.doesNotMatch(authoredNodeHtml({id:'unsafe-gallery-art-direction',type:'gallery',metadata:{contentVersion:1},props:{items:[{assetId:desktop,tabletAssetId:'/api/admin/media?id='+tablet,mobileAssetId:{toString(){throw Error('must not coerce')}}}]}}),/srcset="\/api\/admin\/media/,'malformed gallery overrides never reach the renderer');
 assert.throws(()=>validateElementContent({id:'invalid-gallery-art-direction',type:'gallery',metadata:{contentVersion:1},props:{items:[{assetId:desktop,tabletAssetId:'not-an-asset-id',alt:'Kép'}]}}),/Érvénytelen Médiatár-azonosító/,'an invalid responsive picker value blocks the shared save/publish content gate');
 assert.doesNotMatch(authoredNodeHtml({id:'unsafe-art-direction',type:'image',metadata:{contentVersion:1},props:{assetId:desktop,mobileAssetId:'/api/admin/media?id='+mobile}}),/srcset="\/api\/admin\/media/);
});

test('image width candidates are bounded, sorted tenant assets and render as responsive srcset',()=>{
 const desktop='00000000-0000-4000-8000-000000000101',large='00000000-0000-4000-8000-000000000104',small='00000000-0000-4000-8000-000000000105';
 const props={assetId:desktop,alt:'Reszponzív kép',sizes:'(max-width: 640px) 100vw, 50vw',responsiveAssets:[{assetId:large,width:1920},{assetId:small,width:640},{assetId:'/api/admin/media?id='+large,width:320},{assetId:desktop,width:640},{assetId:large,width:640},{assetId:small,width:9000}]};
 assert.deepEqual(responsiveImageCandidates(props).map(({assetId,width,src})=>({assetId,width,src})),[
  {assetId:small,width:640,src:'/media/'+small},{assetId:large,width:1920,src:'/media/'+large}
 ]);
 const html=authoredNodeHtml({id:'responsive-srcset',type:'image',metadata:{contentVersion:1},props});
 assert.match(html,/srcset="\/media\/00000000-0000-4000-8000-000000000105 640w, \/media\/00000000-0000-4000-8000-000000000104 1920w" sizes="\(max-width: 640px\) 100vw, 50vw"/);
 const privateHtml=authoredNodeHtml({id:'responsive-srcset-editor',type:'image',metadata:{contentVersion:1},props},{editor:true});
 assert.match(privateHtml,/srcset="\/api\/admin\/media\?id=00000000-0000-4000-8000-000000000105 640w, \/api\/admin\/media\?id=00000000-0000-4000-8000-000000000104 1920w"/);
 const guidance=getPublicationContentGuidance({id:'invalid-srcset',type:'image',metadata:{contentVersion:1},props:{assetId:desktop,alt:'Kép',responsiveAssets:[{assetId:small,width:640},{assetId:large,width:640}]}});
 assert.equal(guidance?.fieldKey,'responsiveAssets','duplicate width descriptors must block publication');
 assert.throws(()=>validateElementContent({id:'invalid-srcset',type:'image',metadata:{contentVersion:1},props:{assetId:desktop,alt:'Kép',responsiveAssets:[{assetId:desktop,width:640}]} }),/Legfeljebb 8/,'server publication validation rejects a candidate that aliases the base asset');
});

test('gallery and carousel rows share tenant-scoped srcset, sizes and publication validation',()=>{
 const base='00000000-0000-4000-8000-000000000201',small='00000000-0000-4000-8000-000000000202',large='00000000-0000-4000-8000-000000000203';
 for(const type of ['gallery','carousel']){
  const props={items:[{assetId:base,alt:'Kép',responsiveAssets:[{assetId:large,width:1920},{assetId:small,width:640}],sizes:'(max-width: 640px) 100vw, 50vw'}]};
  const node={id:'responsive-'+type,type,metadata:{contentVersion:1},props};
  const html=authoredNodeHtml(node);
  assert.match(html,/srcset="\/media\/00000000-0000-4000-8000-000000000202 640w, \/media\/00000000-0000-4000-8000-000000000203 1920w" sizes="\(max-width: 640px\) 100vw, 50vw"/,type+' rows emit sorted public candidates and their layout profile');
  assert.match(authoredNodeHtml(node,{editor:true}),/srcset="\/api\/admin\/media\?id=00000000-0000-4000-8000-000000000202 640w, \/api\/admin\/media\?id=00000000-0000-4000-8000-000000000203 1920w"/,type+' rows stay on the authenticated Editor media route');
  const incomplete={...node,props:{items:[{assetId:base,alt:'Kép',responsiveAssets:[{width:960}]}]}};
  assert.equal(getPublicationContentGuidance(incomplete)?.fieldKey,'items.0.responsiveAssets',type+' blocks an incomplete candidate row at Publish');
  assert.throws(()=>validateElementContent({...node,props:{items:[{assetId:base,alt:'Kép',responsiveAssets:[{assetId:base,width:640}]}]}}),/Legfeljebb 8/,type+' cannot alias its fallback asset as a candidate');
 }
});

test('legacy image crop, ratio and load settings share allowlisted defaults and safe bounds',()=>{
 const defaults=legacyImagePresentation({});
 assert.deepEqual(defaults,{fit:'cover',ratio:'auto',focalX:50,focalY:50,objectPosition:'50% 50%',loading:'lazy',alt:'',decorative:false});
 assert.deepEqual(legacyImagePresentation({objectFit:'contain',ratio:'16 / 9',focalX:17,focalY:82,loading:'eager',alt:'Napló kép'}),{
  fit:'contain',ratio:'16 / 9',focalX:17,focalY:82,objectPosition:'17% 82%',loading:'eager',alt:'Napló kép',decorative:false
 });
 const decorative=legacyImagePresentation({objectFit:'scale-down',ratio:'3 / 4',focalX:'125',focalY:-20,decorative:true,alt:'Megőrzendő szöveg'});
 assert.equal(decorative.objectPosition,'100% 0%');
 assert.equal(decorative.alt,'');assert.equal(decorative.decorative,true);
 assert.equal(legacyImagePresentation({focalPoint:'top'}).objectPosition,'50% 0%');
 assert.deepEqual(legacyImagePresentation({fit:'url(javascript:bad)',objectFit:'unknown',ratio:'666 / 0',focalX:'NaN',focalY:'Infinity',loading:'script'}),defaults);
 assert.equal(legacyImagePresentation({fit:'fill',ratio:'1 / 1'}).fit,'fill');
 assert.equal(legacyImagePresentation({fit:'fill',objectFit:'contain'}).fit,'contain','the legacy Inspector must override an older fit alias');
});


test('legacy media Inspector rejects structured JSON without coercion or mutating persisted values',()=>{
 const bad={toString:'not callable',valueOf:'not callable'};
 for(const value of [bad,{},[],['/image.png'],true,false,19,Infinity]){
  const props=Object.freeze({src:value,poster:value,assetId:value,posterAssetId:value,alt:value});
  const before=structuredClone(props);
  const view=legacyMediaInspectorValues(props);
  assert.equal(view.src,'');assert.equal(view.poster,'');assert.equal(view.assetId,'');assert.equal(view.posterAssetId,'');
  assert.equal(view.alt,typeof value==='number'&&Number.isFinite(value)?String(value):'');
  assert.ok(view.invalidFields.includes('src'));assert.ok(view.invalidFields.includes('posterAssetId'));
  assert.deepEqual(props,before);
 }
 const id='00000000-0000-4000-8000-000000000123';
 assert.deepEqual(legacyMediaInspectorValues({src:'/image.png',poster:'/poster.png',alt:0,assetId:id,posterAssetId:id}),{
  src:'/image.png',poster:'/poster.png',alt:'0',assetId:id,posterAssetId:id,invalidFields:[]
 });
 assert.deepEqual(legacyMediaInspectorValues(null),{src:'',poster:'',alt:'',assetId:'',posterAssetId:'',invalidFields:[]});
 const decorative=legacyMediaInspectorValues({alt:'Megőrzött képleírás',decorative:true,assetId:'invalid'});
 assert.equal(decorative.alt,'Megőrzött képleírás');assert.deepEqual(decorative.invalidFields,['assetId']);
});

test('Countdown local time rejects nonexistent wall times in multiple time zones',()=>{
 const previousTimezone=process.env.TZ;
 try{
  for(const [zone,gap,valid,iso] of [
   ['Europe/Budapest','2030-03-31T02:30','2030-03-31T03:30','2030-03-31T01:30:00.000Z'],
   ['America/New_York','2030-03-10T02:30','2030-03-10T03:30','2030-03-10T07:30:00.000Z']]){
   process.env.TZ=zone;assert.throws(()=>countdownLocalToISO(gap),/nem létezik/);assert.equal(countdownLocalToISO(valid),iso);
  }
  process.env.TZ='UTC';
  for(const invalid of ['2030-02-30T12:00','2030-12-31T24:00','2030-13-01T12:00','2030-01-01T12:60','not a date','2030-01-01T12:00Z'])assert.throws(()=>countdownLocalToISO(invalid));
  for(const outside of ['1999-12-31T23:59','2101-01-01T00:00'])assert.throws(()=>countdownLocalToISO(outside),/2000 és 2100/);
  assert.equal(countdownLocalToISO(''),'');
 }finally{if(previousTimezone===undefined)delete process.env.TZ;else process.env.TZ=previousTimezone;}
});
test('Countdown local view preserves sub-minute precision and canonical instants',()=>{
 const previousTimezone=process.env.TZ;
 try{
  for(const zone of ['Europe/Budapest','America/New_York','UTC']){
   process.env.TZ=zone;
   for(const iso of ['2030-12-31T20:30:00.000Z','2030-12-31T20:30:42.000Z','2030-12-31T20:30:42.123Z','2030-12-31T20:30:00.007Z'])assert.equal(countdownLocalToISO(countdownISOToLocal(iso)),iso);
  }
  for(const invalid of ['',null,undefined,'invalid'])assert.equal(countdownISOToLocal(invalid),'');
 }finally{if(previousTimezone===undefined)delete process.env.TZ;else process.env.TZ=previousTimezone;}
});


test('explicit accessibility edits replace their own legacy alias and Undo restores the full snapshot',()=>{
 const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'section'}});const id=state.selection.primaryId;
 const legacy={label:'Old canonical',id:'old-canonical',ariaLabel:'Legacy label',anchorId:'legacy-anchor',lang:'hu'};
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{accessibility:legacy}}});const before=structuredClone(activePage(state).nodes[id]);
 execute(state,{type:'accessibility.set',payload:{nodeId:id,patch:{label:'New label'}}});let node=activePage(state).nodes[id];
 assert.equal(Object.hasOwn(node.accessibility,'ariaLabel'),false);assert.equal(node.accessibility.anchorId,'legacy-anchor');assert.equal(contentAttributes(node)['aria-label'],'New label');
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
 execute(state,{type:'accessibility.set',payload:{nodeId:id,patch:{id:'new-anchor'}}});node=activePage(state).nodes[id];
 assert.equal(Object.hasOwn(node.accessibility,'anchorId'),false);assert.equal(node.accessibility.ariaLabel,'Legacy label');assert.equal(contentAttributes(node).id,'new-anchor');
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
});
test('accessibility validation remains pure and preserves unrelated aliases and root identity rules',()=>{
 const node={id:'node',type:'section',accessibility:{ariaLabel:'Legacy label',anchorId:'legacy-anchor',lang:'hu'}},before=structuredClone(node);
 const changed=normalizeAccessibility(node,{lang:'de'},{node});assert.equal(changed.ariaLabel,'Legacy label');assert.equal(changed.anchorId,'legacy-anchor');assert.deepEqual(node,before);
 assert.throws(()=>normalizeAccessibility(node,{id:'taken'},{node,other:{id:'other',accessibility:{id:'taken'}}}),/foglalt/);
 assert.throws(()=>normalizeAccessibility(node,{lang:'h'}),/nyelv/);assert.throws(()=>normalizeAccessibility({...node,type:'root'},{id:'new-root'}),/védett/);assert.deepEqual(node,before);
});


import {safeMediaUrl as safeStructuredMediaUrl,renderElementContent as renderStructuredContent,validateElementContent as validateStructuredContent} from '../core/element-content.js';

test('legacy structured content ignores malformed JSON object values without losing safe neighboring items',()=>{
  const malformed={toString:null};
  const objectWithUrl={toString:()=>'/media/00000000-0000-4000-8000-000000000123'};
  assert.equal(safeStructuredMediaUrl(malformed),'','malformed object must not be String-coerced');
  assert.equal(safeStructuredMediaUrl(objectWithUrl),'','custom toString cannot fabricate a media URL');
  assert.equal(safeStructuredMediaUrl(['/media/00000000-0000-4000-8000-000000000123']),'','array cannot fabricate a URL');
  assert.equal(safeStructuredMediaUrl('/image.png'),'/image.png','valid relative URL preserved');
  const list=renderStructuredContent('list',{version:1,ordered:false,items:[malformed,'Ép listaelem']},'list-legacy');
  assert.match(list,/Ép listaelem/);
  assert.doesNotMatch(list,/\[object Object\]|visual-structured-error/);
  const table=renderStructuredContent('table',{version:1,rows:[['Cím'],[malformed],['Ép sor']]},'table-legacy');
  assert.match(table,/<td>Ép sor<\/td>/);
  assert.doesNotMatch(table,/\[object Object\]|visual-structured-error/);
  const gallery={version:1,items:[{src:objectWithUrl,alt:'Régi kép'},{src:'/image.jpg',alt:'Ép kép'}]};
  assert.equal(validateStructuredContent('gallery',gallery),'INVALID_GALLERY_IMAGE','invalid item remains unpublishable');
  const galleryHtml=renderStructuredContent('gallery',gallery,'gallery-legacy');
  assert.match(galleryHtml,/<img src="\/image.jpg"/);
  assert.doesNotMatch(galleryHtml,/\/media\/00000000-0000-4000-8000-000000000123|\[object Object\]/);
  const validEscaped=renderStructuredContent('list',{version:1,items:['<script>alert("x")<\/script>']},'list-escaped');
  assert.match(validEscaped,/&lt;script&gt;/);
  assert.doesNotMatch(validEscaped,/<script>/);
});

test('structured tables, tabs, gallery and carousel render escaped, bounded accessible names',()=>{
 const gallery={version:1,items:[{src:'/image.jpg',alt:'Egy kép',caption:''}]};
 const carousel={version:1,items:[{label:'Dia',content:'Szöveg',src:'',alt:''}]};
 const table={version:1,rows:[['Fejléc'],['Adat']]};
 const tabs={version:1,items:[{label:'Fül',content:'Tartalom'}]};
 const namedGallery=renderStructuredContent('gallery',gallery,'gallery',{ariaLabel:' Műhely & <képek> '});
 const namedCarousel=renderStructuredContent('carousel',carousel,'carousel',{ariaLabel:'Kiemelt <stream>'});
 const namedTable=renderStructuredContent('table',table,'table',{ariaLabel:'Táblázat & <adat>'});
 const namedTabs=renderStructuredContent('tabs',tabs,'tabs',{ariaLabel:'Fülek & <témák>'});
 assert.match(namedGallery,/<div class="visual-structured-gallery"[^>]*role="region"[^>]*aria-label="Műhely &amp; &lt;képek&gt;"/,
  'the gallery has a named region and the label is HTML-escaped');
 assert.match(namedCarousel,/<section class="visual-structured-carousel"[^>]*aria-label="Kiemelt &lt;stream&gt;"/,
  'the carousel region is named and the label is HTML-escaped');
 assert.match(namedTable,/<div class="visual-structured-table-scroll"[^>]*role="region"[^>]*aria-label="Táblázat &amp; &lt;adat&gt;"/,
  'the scrollable table region uses its authored escaped accessible name');
 assert.match(namedTabs,/<div role="tablist" aria-label="Fülek &amp; &lt;témák&gt;"/,
  'the tablist uses its authored escaped accessible name');
 assert.match(renderStructuredContent('gallery',gallery,'gallery'),/role="region"[^>]*aria-label="Képgaléria"/,
  'older structured documents retain an accessible Hungarian fallback name');
 assert.match(renderStructuredContent('carousel',carousel,'carousel',{ariaLabel:{toString(){throw Error('must not coerce objects')}}}),/aria-label="Képkörhinta"/,
  'invalid object-valued labels are not coerced into public markup');
 assert.match(renderStructuredContent('gallery',gallery,'gallery',{ariaLabel:'x'.repeat(200)}),new RegExp(`aria-label="${'x'.repeat(160)}"`),
  'public region names stay within the authored field limit');
 assert.match(renderStructuredContent('table',table,'table'),/role="region"[^>]*aria-label="Táblázat"/,
  'older tables retain their existing fallback name');
 assert.match(renderStructuredContent('tabs',tabs,'tabs',{ariaLabel:{toString(){throw Error('must not coerce objects')}}}),/role="tablist" aria-label="Tartalomfülek"/,
  'malformed persisted labels retain the safe tablist fallback without object coercion');
 assert.match(renderStructuredContent('tabs',tabs,'tabs',{ariaLabel:'x'.repeat(200)}),new RegExp(`aria-label="${'x'.repeat(160)}"`),
  'tablist labels stay within the authored field limit');
});

test('structured accordions expose their Inspector name as an escaped accessible group',()=>{
 const accordion={version:1,items:[{label:'GYIK',content:'Válasz'}]};
 const named=renderStructuredContent('accordion',accordion,'faq',{ariaLabel:'  Közösségi & <GYIK>  '});
 assert.match(named,/<div class="visual-structured-accordion" role="group" aria-label="Közösségi &amp; &lt;GYIK&gt;">/,
  'the Accordion name set in the Inspector is exposed safely in the public DOM');
 assert.match(renderStructuredContent('accordion',accordion,'faq'),/role="group" aria-label="Részletek"/,
  'older structured Accordions keep a useful accessible fallback name');
 assert.match(renderStructuredContent('accordion',accordion,'faq',{ariaLabel:{toString(){throw Error('must not coerce objects')}}}),/role="group" aria-label="Részletek"/,
  'malformed legacy names fall back without object coercion');
 assert.match(renderStructuredContent('accordion',accordion,'faq',{ariaLabel:'x'.repeat(200)}),new RegExp(`aria-label="${'x'.repeat(160)}"`),
  'public Accordion names stay within the existing 160-character field contract');
});

test('structured Accordion defaults remain compatible while explicit disclosure behavior is strict and node-scoped',()=>{
 const model={version:1,items:[{label:'Első',content:'Válasz'},{label:'Második',content:'Másik válasz'}]};
 const legacy=renderStructuredContent('accordion',model,'legacy');
 assert.match(legacy,/<details open><summary>Első<\/summary>/,'older nodes keep the first disclosure open');
 assert.doesNotMatch(legacy,/<details name=/,'single-open stays opt-in for existing pages');
 const closed=renderStructuredContent('accordion',model,'closed',{openFirst:false});
 assert.equal((closed.match(/<details(?: |>)/g)||[]).length,2);
 assert.doesNotMatch(closed,/<details[^>]* open(?: |>)/,'explicit false starts every item closed');
 assert.doesNotMatch(renderStructuredContent('accordion',model,'strict',{openFirst:'false'}),/<details[^>]* open(?: |>)/,
  'the renderer enables first-open only for its documented strict boolean or the absent default');
 const single=renderStructuredContent('accordion',model,'a/b',{singleOpen:true,openFirst:true});
 const details=[...single.matchAll(/<details([^>]*)>/g)].map(([,attrs])=>attrs);
 assert.equal(details.length,2);assert.ok(details.every(attrs=>/name="structured-accordion-encoded-/.test(attrs)),
  'single-open is represented by native details groups without custom event state');
 assert.equal(details[0].match(/name="([^"]+)"/)?.[1],details[1].match(/name="([^"]+)"/)?.[1]);
 assert.notEqual(
  renderStructuredContent('accordion',model,'a/b',{singleOpen:true}).match(/name="([^"]+)"/)?.[1],
  renderStructuredContent('accordion',model,'a?b',{singleOpen:true}).match(/name="([^"]+)"/)?.[1],
  'node IDs that collide after naive punctuation replacement remain in distinct disclosure groups');
 assert.doesNotMatch(renderStructuredContent('accordion',model,'strict',{singleOpen:1}),/<details name=/,
  'single-open accepts only the explicit boolean value');
});

test('a single-slide carousel does not render active no-op navigation controls',()=>{
 const html=renderStructuredContent('carousel',{version:1,items:[{label:'Egy dia',content:'Egyetlen tartalom',src:'',alt:''}]},'one-slide');
 assert.match(html,/<button type="button" class="visual-carousel-prev" aria-controls="carousel-safe-one-slide" aria-label="Előző dia" disabled>/,
  'previous navigation is natively disabled when there is no other slide');
 assert.match(html,/<span class="visual-carousel-count" aria-live="polite">1 \/ 1<\/span>/,
  'the live counter remains visible for a one-slide carousel');
 assert.match(html,/<button type="button" class="visual-carousel-next" aria-controls="carousel-safe-one-slide" aria-label="Következő dia" disabled>/,
  'next navigation is natively disabled when there is no other slide');
});

test('authored Breadcrumbs use the canonical content and publication commands',()=>{
 const state=createEditorState(createDocument()),page=activePage(state);
 execute(state,{type:'element.add',payload:{type:'breadcrumb',parentId:page.rootId,authored:true,props:{legacy:{keep:true}}}});
 const id=state.selection.primaryId,node=()=>activePage(state).nodes[id];
 assert.equal(node().metadata.contentVersion,1);assert.deepEqual(node().props.items,[{text:'Jelenlegi oldal'}]);
 assert.deepEqual(CONTENT_FIELDS.breadcrumb.map(field=>field.key),['ariaLabel','items']);
 const before=structuredClone(node());
 const patch={ariaLabel:'Oldalútvonal',items:[{text:'Kezdőlap',href:'/'},{text:'Tartalmak',href:'/p/tartalmak'},{text:'Videók',href:'/p/videok'}]};
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch}});
 assert.deepEqual(node().props.items,patch.items);assert.deepEqual(node().props.legacy,{keep:true});
 const edited=structuredClone(node());validateElementContent(edited);assert.doesNotThrow(()=>validatePageForPublication(activePage(state)));
 assert.equal(authoredNodeHtml(edited,{editor:true}),authoredNodeHtml(edited),'valid editor and published breadcrumb markup is identical');
 const markup=authoredNodeHtml(node());
 assert.match(markup,/<nav class="creator-breadcrumb" aria-label="Oldalútvonal"><ol role="list">/);
 assert.match(markup,/<li><a href="\/">Kezdőlap<\/a><\/li>/);
 assert.match(markup,/<a href="\/p\/tartalmak">Tartalmak<\/a>/);
 assert.match(markup,/<span aria-current="page">Videók<\/span>/);assert.doesNotMatch(markup,/href="\/p\/videok"/,'the final crumb is the single current-page label, never a link');
 assert.equal((markup.match(/aria-hidden="true">\//g)||[]).length,2,'separators are explicitly decorative');
 assert.equal((markup.match(/aria-current="page"/g)||[]).length,1);
 execute(state,{type:'history.undo'});assert.deepEqual(node(),before);
 execute(state,{type:'history.redo'});assert.deepEqual(node(),edited);
 for(const items of [[],[{text:' '}],[{text:'Kezdőlap'},{text:'Jelenlegi'}],[{text:'Kezdőlap',href:'/'},{text:''}]]){
  const broken=structuredClone(activePage(state));broken.nodes[id].props.items=items;
  assert.throws(()=>validatePageForPublication(broken),/oldalnev|hivatkoz/i,'an incomplete visible trail is draft-only');
 }
 for(const href of ['javascript:alert(1)','//example.com','/api/admin/media?id=private','/%2561pi/admin/media?id=private']){
  const items=[{text:'Korábbi oldal',href},{text:'Jelenlegi'}];
  assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{items}}}));
  assert.deepEqual(node(),edited,'unsafe edits are atomic and leave the prior breadcrumb untouched');
  const imported={...edited,props:{...edited.props,items}};assert.throws(()=>validateElementContent(imported));
  assert.doesNotMatch(authoredNodeHtml(imported),/<a href=/,'an old malformed snapshot cannot generate an executable or private link');
 }
 const unsafe={...edited,props:{...edited.props,ariaLabel:'Útvonal "<script>',items:[{text:'<img onerror=alert(1)>',href:'/p/tartalom?x=1&y=2'},{text:'<script>Jelenlegi</script>'}]}};
 const safe=authoredNodeHtml(unsafe);assert.match(safe,/aria-label="Útvonal &quot;&lt;script&gt;"/);assert.match(safe,/href="\/p\/tartalom\?x=1&amp;y=2"/);assert.doesNotMatch(safe,/<img|<script>/);
 assert.throws(()=>normalizeElementContent(edited,{items:Array.from({length:41},()=>({text:'Oldal',href:'/'}))}),/40/);
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});
 assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{items:[]}}}),/locked/);
});

test('EDT-019 table row-header and sortable options use typed commands and backward-compatible semantics',()=>{
 const state=createEditorState(createDocument());
 execute(state,{type:'element.add',payload:{type:'table',authored:true,props:{header:true,rows:[['Név','Pont'],['A','10'],['B','2']]}}});
 const id=state.selection.primaryId,before=structuredClone(activePage(state).nodes[id]);
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{rowHeader:true,sortable:true,caption:'<Teszt>'}}});
 const node=activePage(state).nodes[id];assert.equal(node.props.rowHeader,true);assert.equal(node.props.sortable,true);
 const html=authoredNodeHtml(node);
 assert.match(html,/<caption>&lt;Teszt&gt;<\/caption><thead><tr>/);
 assert.match(html,/<th scope="row">A<\/th>/);
 assert.match(html,/data-content-sort-column="1" aria-label="Rendezés: Pont"/);
 assert.match(html,/aria-hidden="true" data-content-sort-icon>↕/);
 assert.doesNotMatch(authoredNodeHtml({...node,props:{...node.props,header:false}}),/<thead>|data-content-sort-column/);
 const malformed={toString(){throw Error('must not coerce object cells')}};
 assert.doesNotThrow(()=>authoredNodeHtml({...node,props:{...node.props,rows:[[malformed,'Pont'],['A',malformed]]}}));
 assert.doesNotMatch(authoredNodeHtml({...node,props:{...node.props,rows:[[{},'Pont'],['A',{}]]}}),/\[object Object\]/);
 assert.throws(()=>normalizeElementContent(node,{sortable:'yes'}),/Logikai/);
 assert.throws(()=>normalizeElementContent(node,{rowHeader:1}),/Logikai/);
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[id].props.sortable,true);
 const legacy={version:1,rows:[['Név','Pont'],['A','10']],caption:'Régi <tábla>',rowHeader:true,sortable:true};
 const legacyHtml=renderStructuredContent('table',legacy,'legacy-table');
 assert.match(legacyHtml,/<caption>Régi &lt;tábla&gt;<\/caption><thead>/);
 assert.match(legacyHtml,/<th scope="row">A<\/th>/);
 assert.match(legacyHtml,/data-content-sort-column="1"/);
 assert.doesNotMatch(renderStructuredContent('table',{version:1,rows:legacy.rows},'old'),/data-content-sort-column|scope="row"/);
 assert.equal(validateStructuredContent('table',{...legacy,sortable:'true'}),'INVALID_STRUCTURED_CONTENT');
});

test('EDT-019 carousel and tab interaction options are allowlisted and preserve old defaults',()=>{
 const tabs={id:'manual-tabs',type:'tabs',metadata:{contentVersion:1},props:{items:[{title:'Első',text:'Szöveg'},{title:'Második',text:'Tartalom'}]}};
 assert.equal(contentProperties(tabs).tabActivation,'automatic');
 assert.doesNotMatch(authoredNodeHtml(tabs),/data-tab-activation/);
 const manual=normalizeElementContent(tabs,{tabActivation:'manual'});
 assert.match(authoredNodeHtml({...tabs,props:manual}),/data-tab-activation="manual"/);
 assert.throws(()=>normalizeElementContent(tabs,{tabActivation:'custom'}),/választás/);
 const legacy={version:1,items:[{label:'Fül',content:'Tartalom'}],tabActivation:'manual'};
 assert.match(renderStructuredContent('tabs',legacy,'legacy-tabs'),/data-tab-activation="manual"/);
 assert.equal(validateStructuredContent('tabs',{...legacy,tabActivation:'custom'}),'INVALID_STRUCTURED_CONTENT');
 const carousel={id:'jump-gallery',type:'carousel',metadata:{contentVersion:1},props:{items:[{src:'/first.jpg',alt:'Első'},{src:'/last.jpg',alt:'Utolsó'}]}};
 const options=normalizeElementContent(carousel,{slidePicker:true,wrapNavigation:true});
 const markup=authoredNodeHtml({...carousel,props:options});
 assert.match(markup,/data-carousel-wrap="1"/);assert.match(markup,/data-carousel-index aria-controls="creator-safe-jump-gallery-carousel"/);assert.match(markup,/<option value="1">2\. Utolsó<\/option>/);
 assert.doesNotMatch(authoredNodeHtml(carousel),/data-carousel-wrap|data-carousel-index/);
 assert.doesNotMatch(authoredNodeHtml({...carousel,props:{...options,items:options.items.slice(0,1)}}),/data-carousel-index/);
 assert.throws(()=>normalizeElementContent(carousel,{slidePicker:null}),/Logikai/);
 const legacyCarousel={version:1,items:[{label:'1',content:'A',src:'',alt:''},{label:'2',content:'B',src:'',alt:''}],slidePicker:true,wrapNavigation:false};
 assert.match(renderStructuredContent('carousel',legacyCarousel,'old-carousel'),/data-carousel-no-wrap/);assert.match(renderStructuredContent('carousel',legacyCarousel,'old-carousel'),/data-structured-carousel-index/);
 assert.equal(validateStructuredContent('carousel',{...legacyCarousel,wrapNavigation:0}),'INVALID_STRUCTURED_CONTENT');
});

test('native tabs support optional safe, independently editable panel links',()=>{
 const node={id:'content-tabs',type:'tabs',metadata:{contentVersion:1},props:{items:[{title:'Videók',text:'Videólista',ctaLabel:'Megnyitás <b>',href:'https://www.youtube.com/@sanci9517/videos',target:'_blank'},{title:'Második',text:'Nincs hivatkozás'}]}};
 const props=normalizeElementContent(node,{items:node.props.items});
 assert.equal(props.items[0].ctaLabel,'Megnyitás <b>');
 const markup=authoredNodeHtml({...node,props});
 assert.match(markup,/href="https:\/\/www\.youtube\.com\/@sanci9517\/videos"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
 assert.match(markup,/Megnyitás &lt;b&gt;/);
 assert.throws(()=>normalizeElementContent(node,{items:[{title:'Hiba',text:'x',ctaLabel:'Gomb',href:'javascript:alert(1)'}]}));
 const unsafe={...node,props:{items:[{title:'Hiba',text:'x',ctaLabel:'Gomb',href:'javascript:alert(1)'}]}};
 assert.doesNotMatch(authoredNodeHtml(unsafe),/javascript:/);
});

test('authored dropdown and accordion support optional image, caption and safe CTA as typed editable items',()=>{
 for(const type of ['dropdown','accordion']){
  const base={id:'details-'+type,type,metadata:{contentVersion:1},props:{openFirst:false,items:[{title:'Terv',text:'Szöveg',src:'/assets/sanci-v3/sanci-kapucni.webp',alt:'Pulcsi',caption:'Képaláírás',fit:'contain',focalX:25,focalY:75,ctaLabel:'A terv',href:'/merch/',target:'_blank'}]}};
  assert.doesNotThrow(()=>validateElementContent(base));
  const html=authoredNodeHtml(base);
  assert.match(html,/<details><summary>Terv<\/summary>/);
  assert.match(html,/class="creator-disclosure-media"/);
  assert.match(html,/src="\/assets\/sanci-v3\/sanci-kapucni.webp"/);
  assert.match(html,/alt="Pulcsi"/);assert.match(html,/<figcaption>Képaláírás<\/figcaption>/);
  assert.match(html,/href="\/merch\/" target="_blank" rel="noopener noreferrer"/);
  assert.equal(authoredNodeHtml(base,{editor:true}),html);
  assert.throws(()=>validateElementContent({...base,props:{items:[{title:'Terv',src:'javascript:alert(1)'}]}}));
  assert.throws(()=>validateElementContent({...base,props:{items:[{title:'Terv',src:'/api/admin/media/test/preview'}]}}));
  const state=createEditorState(createDocument()),page=activePage(state);
  execute(state,{type:'element.add',payload:{type,parentId:page.rootId,authored:true,props:base.props}});
  const node=activePage(state).nodes[state.selection.primaryId];
  validatePageForPublication(activePage(state));
  execute(state,{type:'content.properties.set',payload:{nodeId:node.id,patch:{items:[{title:'Terv',src:'/assets/sanci-v3/sanci-kapucni.webp'}]}}});
  assert.throws(()=>validatePageForPublication(activePage(state)));
  execute(state,{type:'history.undo'});validatePageForPublication(activePage(state));
 }
});
test('authored carousel has a safe optional authored aspect ratio and a legacy default',()=>{
 const base={id:'slides',type:'carousel',metadata:{contentVersion:1},props:{items:[{src:'/assets/sanci-v3/sanci-kapucni.webp',alt:'Pulcsi'}]}};
 assert.doesNotMatch(authoredNodeHtml(base),/--creator-carousel-ratio/);
 for(const ratio of ['16 / 9','16 / 10','4 / 3','1 / 1','3 / 4']){
  const node={...base,props:{...base.props,ratio}};
  validateElementContent(node);assert.ok(authoredNodeHtml(node).includes('--creator-carousel-ratio:'+ratio));
 }
 const invalid={...base,props:{...base.props,ratio:'1; background:url(javascript:alert(1))'}};
 assert.throws(()=>validateElementContent(invalid));assert.doesNotMatch(authoredNodeHtml(invalid),/--creator-carousel-ratio/);
});

test('carousel ratios support exact base and independent tablet/mobile canvas and public output',()=>{
 const base={id:'slides',type:'carousel',metadata:{contentVersion:1},props:{ratio:'4 / 3',items:[{src:'/fixture.svg',alt:'Kép'}]}};
 const props=normalizeElementContent(base,{ratioCustom:'720:580',ratioTabletCustom:'800 / 640',ratioMobileCustom:'3:4'});
 assert.equal(props.ratioCustom,'720 / 580');
 assert.equal(props.ratioTabletCustom,'800 / 640');
 assert.equal(props.ratioMobileCustom,'3 / 4');
 for(const [device,ratio] of Object.entries({desktop:'720 / 580',tablet:'800 / 640',mobile:'3 / 4'})){
  for(const scope of [{editor:true},{preview:true},{}]){
   assert.ok(authoredNodeHtml({...base,props},{device,...scope}).includes('--creator-carousel-ratio:'+ratio));
  }
 }
 const inherit={...base,props:{...props,ratioMobileCustom:''}};
 assert.ok(authoredNodeHtml(inherit,{device:'mobile'}).includes('--creator-carousel-ratio:720 / 580'));
 for(const ratioCustom of [false,null,0,'0:1','1:0','2:100','99999:99999','10.5:8','720:580; background:red','720:580" onmouseover="evil']){
  const invalid={...base,props:{...base.props,ratioCustom}};
  assert.throws(()=>validateElementContent(invalid),/Adj meg/);
  const html=authoredNodeHtml(invalid);
  assert.ok(html.includes('--creator-carousel-ratio:4 / 3'));
  assert.doesNotMatch(html,/background:red|onmouseover/);
 }
});

test('tabs optionally render a semantic panel title and SANCI appearance, while default markup is unchanged',()=>{
 const base={id:'title-tabs',type:'tabs',metadata:{contentVersion:1},props:{items:[{title:'Videók',text:'Videók leírása'}]}};
 assert.doesNotMatch(authoredNodeHtml(base),/creator-tab-panel-title|data-appearance=/);
 const enabled={...base,props:{...base.props,appearance:'sanci',showPanelTitle:true}};
 validateElementContent(enabled);assert.match(authoredNodeHtml(enabled),/data-appearance="sanci"/);
 assert.match(authoredNodeHtml(enabled),/<h2 class="creator-tab-panel-title">Videók<\/h2>/);
 assert.throws(()=>validateElementContent({...enabled,props:{...enabled.props,appearance:'evil'}}));
});

test('authored table TSV keeps an explicit blank one-cell row including at the end',()=>{
 for(const rows of [[['']], [['A'],['']], [[''],['A'],['']], [['A'],[''],['']], [['',''],['','']]]){
  const encoded=serializeTableTsv(rows);
  assert.deepEqual(parseTableTsv(encoded),rows,JSON.stringify(rows));
 }
 assert.deepEqual(parseTableTsv('A\r\n'),[['A']],'a pasted spreadsheet row terminator is still not an extra row');
 assert.deepEqual(parseTableTsv('A\r\n""'),[['A'],['']]);
});

test('authored table visual structure operations preserve data, canonical boundaries and command history',async()=>{
 const {applyAuthoredTableOperation}=await import('../ui/element-content-controls.js');
 const before=[['Name','Point'],['A','10'],['B','2']];
 const edit=(rows,row,column,action,header=true)=>applyAuthoredTableOperation(rows,{row,column},action,header);
 assert.equal(edit(before,0,0,'remove-row'),null);assert.equal(edit(before,1,0,'row-up'),null);assert.equal(edit(before,0,1,'row-down'),null);
 assert.equal(edit(before,-1,0,'insert-row'),null);assert.equal(edit(before,1,20,'duplicate-column'),null);assert.equal(edit(before,1,0,'toString'),null);
 let result=edit(before,1,0,'duplicate-row');assert.deepEqual(result,{rows:[before[0],before[1],before[1],before[2]],row:2,column:0});
 result=edit(result.rows,result.row,result.column,'row-down');assert.deepEqual(result.rows,[before[0],before[1],before[2],before[1]]);
 result=edit(result.rows,3,1,'duplicate-column');assert.deepEqual(result.rows,[['Name','Point','Point'],['A','10','10'],['B','2','2'],['A','10','10']]);
 result=edit(result.rows,3,2,'column-left');assert.equal(result.column,1);
 result=edit(result.rows,3,1,'remove-column');assert.deepEqual(result.rows,[before[0],before[1],before[2],before[1]]);
 result=edit(result.rows,3,1,'insert-row');assert.deepEqual(result.rows.at(-1),['','']);
 result=edit(result.rows,4,0,'remove-column');assert.deepEqual(result.rows.at(-1),['']);assert.deepEqual(parseTableTsv(serializeTableTsv(result.rows)),result.rows);
 result=edit(result.rows,4,0,'remove-row');assert.deepEqual(result.rows,[['Point'],['10'],['2'],['10']]);
 assert.deepEqual(before,[['Name','Point'],['A','10'],['B','2']],'operations never mutate the original table');
 const max=Array.from({length:100},()=>Array(16).fill('x'));
 assert.equal(edit(max,1,1,'insert-row'),null);assert.equal(edit(max,1,1,'duplicate-column'),null);
 assert.equal(edit([['x']],0,0,'remove-column',false),null);assert.equal(edit([['x']],0,0,'remove-row',false),null);
 assert.throws(()=>edit([['x','y'],['a']],1,0,'remove-column'),/azonos számú/);
 const dense=Array.from({length:3},()=>Array(16).fill('x'.repeat(2000)));
 assert.throws(()=>edit(dense,1,0,'duplicate-row'),/120\s?000/,'visual duplication must also obey the persisted page content budget');
 const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'table',props:{header:true,rows:before}}});
 const id=state.selection.primaryId;
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{rows:result.rows}}});
 assert.deepEqual(activePage(state).nodes[id].props.rows,result.rows);
 assert.match(authoredNodeHtml(activePage(state).nodes[id]),/<th scope="col">Point<\/th>/);
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id].props.rows,before);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[id].props.rows,result.rows);
});

test('authored carousel rotation is opt-in, bounded, safe before runtime, and undoable',()=>{
 const state=createEditorState(createDocument());
 execute(state,{type:'element.add',payload:{type:'carousel',authored:true,props:{items:[{src:'/first.jpg',alt:'Első'},{src:'/second.jpg',alt:'Második'}]}}});
 const id=state.selection.primaryId,read=()=>activePage(state).nodes[id],before=structuredClone(read());
 assert.equal(contentProperties(read()).autoRotate,false);assert.equal(contentProperties(read()).rotationSeconds,'8');
 assert.doesNotMatch(authoredNodeHtml(read()),/data-carousel-rotat/);
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{autoRotate:true,rotationSeconds:'5'}}});
 assert.equal(read().props.autoRotate,true);assert.equal(read().props.rotationSeconds,'5');
 validateElementContent(read());const markup=authoredNodeHtml(read());
 assert.match(markup,/data-carousel-rotate="5"/);assert.doesNotMatch(markup,/data-carousel-rotate-manual/);
 assert.match(markup,/^<button[^>]*data-carousel-rotation aria-controls="[^"]+-carousel" hidden>Automatikus lapozás indítása/);
 for(const options of [{editor:true},{preview:true},{reducedMotion:true}])assert.match(authoredNodeHtml(read(),options),/data-carousel-rotate-manual="1"/);
 assert.doesNotMatch(authoredNodeHtml({...read(),props:{...read().props,items:read().props.items.slice(0,1)}}),/data-carousel-rotat/);
 assert.doesNotMatch(authoredNodeHtml({...read(),props:{...read().props,rotationSeconds:'1" onclick="alert(1)'}}),/data-carousel-rotat/);
 assert.throws(()=>normalizeElementContent(read(),{autoRotate:'true'}),/Logikai/);
 assert.throws(()=>normalizeElementContent(read(),{rotationSeconds:'1'}),/választás/);
 assert.throws(()=>validateElementContent({...read(),props:{...read().props,rotationSeconds:'999999'}}),/választás/);
 assert.doesNotMatch(authoredNodeHtml({...read(),type:'gallery'}),/data-carousel-rotat/);
 execute(state,{type:'history.undo'});assert.deepEqual(read(),before);
 execute(state,{type:'history.redo'});assert.equal(read().props.autoRotate,true);
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});
 assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{autoRotate:false}}}),/locked/);
});

function rotationHarness({reduced=false,hidden=false,editor=false}={}){
 const timers=new Map();let now=0,timerId=0;
 const target=()=>{const listeners=new Map();return {addEventListener(type,fn){const group=listeners.get(type)||[];group.push(fn);listeners.set(type,group)},emit(type,event={}){for(const fn of listeners.get(type)||[])fn(event)}}};
 const media={...target(),matches:reduced};
 const view={...target(),matchMedia:()=>media,innerWidth:1000,innerHeight:1000,setTimeout(fn,delay){timers.set(++timerId,{fn,due:now+delay});return timerId},clearTimeout(id){timers.delete(id)}};
 const doc={...target(),defaultView:view,hidden};
 const root={...target(),ownerDocument:doc,tracks:[],contains:track=>root.tracks.includes(track),querySelectorAll:()=>root.tracks};
 function addTrack({seconds='5',wrap=true,manual=false,wrongButton=false,slides=3}={}){
  const match=(...keys)=>selector=>keys.includes(selector);
  const status={attrs:{},setAttribute(key,value){this.attrs[key]=value}};
  const track={id:'track-'+root.tracks.length,isConnected:true,dataset:{carouselRotate:seconds,...(wrap?{carouselWrap:'1'}:{}),...(manual?{carouselRotateManual:'1'}:{})},attrs:{},slides:Array(slides).fill({}),position:0,rect:{width:300,height:100,left:0,right:300,top:0,bottom:100},getBoundingClientRect(){return this.rect},matches:match('.creator-carousel[role="region"][data-carousel-rotate]'),toggleAttribute(key,on){this.attrs[key]=on}};
  const button={hidden:true,disabled:false,matches:match('button[data-carousel-rotation]'),getAttribute:()=>wrongButton?'another-track':track.id,textContent:'',closest:selector=>selector==='button[data-carousel-rotation]'?button:null};
  const controls={matches:match('.creator-carousel-controls'),querySelector:()=>status,previousElementSibling:track};
  const pills={matches:match('.creator-carousel-pills[data-carousel-pills]'),previousElementSibling:button,nextElementSibling:track};
  track.previousElementSibling=pills;track.nextElementSibling=controls;button.nextElementSibling=pills;
  track.closest=selector=>track.matches(selector)?track:null;
  root.tracks.push(track);return {track,button,status};
 }
 function advance(ms){const end=now+ms;while(true){const next=[...timers].filter(([,entry])=>entry.due<=end).sort((a,b)=>a[1].due-b[1].due)[0];if(!next)break;const [id,entry]=next;now=entry.due;timers.delete(id);entry.fn();}now=end}
 const actions=[];
 const begin=()=>createCarouselRotationController(root,{figures:track=>track.slides,position:track=>track.position,scrollTo(track,index,options){track.position=index;actions.push({track,index,options})},updateStatus(){},editor});
 return {root,doc,media,view,timers,addTrack,advance,begin,actions};
}

test('rotating carousels stop independently on interaction and preference, without stale timers',()=>{
 const h=rotationHarness(),a=h.addTrack(),b=h.addTrack({seconds:'8',wrap:false}),manual=h.addTrack({manual:true}),bad=h.addTrack({seconds:'0'}),wrong=h.addTrack({wrongButton:true}),single=h.addTrack({slides:1});
 const controller=h.begin();assert.equal(h.timers.size,2);
 assert.equal(a.button.hidden,false);assert.match(a.button.textContent,/leállítása/);assert.equal(a.status.attrs['aria-live'],'off');
 assert.match(manual.button.textContent,/indítása/);assert.equal(bad.button.hidden,true);assert.equal(wrong.button.hidden,true);assert.equal(single.button.hidden,true);
 h.advance(5000);assert.equal(a.track.position,1);assert.equal(b.track.position,0);
 h.root.emit('pointerover',{pointerType:'mouse',target:a.track});assert.match(a.button.textContent,/indítása/);assert.equal(a.status.attrs['aria-live'],'polite');
 h.advance(11000);assert.equal(a.track.position,1);assert.equal(b.track.position,2);
 h.advance(8000);assert.match(b.button.textContent,/indítása/);assert.equal(h.timers.size,0,'nonwrapping rotation stops at the last slide');
 h.root.emit('click',{target:b.button});assert.equal(b.track.position,0,'explicit Play at a bounded end restarts the deck');
 h.root.emit('click',{target:manual.button});assert.equal(h.timers.size,2);
 h.doc.hidden=true;h.doc.emit('visibilitychange');assert.equal(h.timers.size,0);
 h.doc.hidden=false;controller.refresh();assert.equal(h.timers.size,0,'visibility restoration does not restart user-interrupted motion');
 h.root.emit('click',{target:a.button});h.advance(5000);assert.equal(a.track.position,2);
 h.advance(5000);assert.equal(a.track.position,0);assert.equal(h.actions.at(-1).options.instant,true);
 h.media.matches=true;h.media.emit('change');assert.equal(h.timers.size,0);assert.equal(a.button.disabled,true);assert.equal(a.status.attrs['aria-live'],'polite');
 h.media.matches=false;h.media.emit('change');assert.equal(a.button.disabled,false);assert.match(a.button.textContent,/indítása/);assert.equal(h.timers.size,0);
 h.root.emit('click',{target:a.button});a.track.rect={width:300,height:100,left:0,right:300,top:1300,bottom:1400};h.advance(5000);assert.equal(a.track.position,0,'offscreen track never scrolls while offscreen');
 h.root.tracks=h.root.tracks.filter(track=>track!==a.track);controller.refresh();assert.equal(h.timers.size,0);
 h.root.tracks.push(a.track);controller.refresh();assert.match(a.button.textContent,/indítása/);assert.equal(h.timers.size,0,'responsive reattachment keeps stop state');
 const fresh=h.addTrack();controller.refresh();assert.match(fresh.button.textContent,/leállítása/,'a distinct DOM instance starts from its own authored state');
 h.view.emit('pagehide');assert.equal(h.timers.size,0);
});

test('editor preview rotation never starts implicitly and detached tracks cannot continue',()=>{
 const h=rotationHarness({editor:true}),a=h.addTrack(),controller=h.begin();
 h.advance(15000);assert.equal(h.timers.size,0);assert.equal(a.track.position,0);
 h.root.emit('click',{target:a.button});h.advance(5000);assert.equal(a.track.position,1);
 h.root.emit('focusin',{target:a.track});assert.equal(h.timers.size,0);
 h.root.emit('click',{target:a.button});a.track.isConnected=false;h.advance(5000);assert.equal(a.track.position,1);assert.equal(h.timers.size,0);
 const reduced=rotationHarness({reduced:true}),b=reduced.addTrack();reduced.begin();assert.equal(b.button.disabled,true);assert.equal(reduced.timers.size,0);
});

import {carouselDragIndex,createCarouselDragController} from '../core/carousel-drag.js';
import {normalizeElementContent as normalizeStructuredContent} from '../core/element-content.js';
test('legacy carousel rotation is opt-in, strictly validated, preview-paused and history-safe',()=>{
 const original={version:1,items:[{label:'Első',content:'Első',src:'',alt:''},{label:'Második',content:'Második',src:'',alt:''}]};
 assert.deepEqual(normalizeStructuredContent('carousel',original),original);
 assert.doesNotMatch(renderStructuredContent('carousel',original,'old'),/data-carousel-rotat/);
 const enabled={...original,autoRotate:true,rotationSeconds:'5'};
 assert.deepEqual(normalizeStructuredContent('carousel',enabled),enabled);
 assert.match(renderStructuredContent('carousel',enabled,'old'),/data-carousel-rotate="5"/);
 assert.doesNotMatch(renderStructuredContent('carousel',enabled,'old'),/data-carousel-rotate-manual/);
 assert.match(renderStructuredContent('carousel',{...original,autoRotate:true},'old'),/data-carousel-rotate="8"/);
 for(const options of [{preview:true},{reducedMotion:true}])assert.match(renderStructuredContent('carousel',enabled,'old',options),/data-carousel-rotate-manual="1"/);
 assert.doesNotMatch(renderStructuredContent('carousel',{...enabled,items:original.items.slice(0,1)},'old'),/data-carousel-rotat/);
 assert.doesNotMatch(renderStructuredContent('carousel',{...enabled,autoRotate:false},'old'),/data-carousel-rotat/);
 for(const bad of [{autoRotate:'true'},{autoRotate:1},{rotationSeconds:5},{rotationSeconds:'0'},{rotationSeconds:'5" onclick="alert(1)'}]){
  assert.equal(validateStructuredContent('carousel',{...enabled,...bad}),'INVALID_STRUCTURED_CONTENT');
 }
 const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'carousel',props:{contentModel:original}}});const id=state.selection.primaryId,read=()=>activePage(state).nodes[id];
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{...read().props,contentModel:normalizeStructuredContent('carousel',enabled)}}}});
 assert.deepEqual(read().props.contentModel,enabled);
 execute(state,{type:'history.undo'});assert.deepEqual(read().props.contentModel,original);
 execute(state,{type:'history.redo'});assert.deepEqual(read().props.contentModel,enabled);
});

function dragHarness({editor=false}={}){
 const emitter=()=>{const listeners=new Map();return {listeners,
  addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn)},
  removeEventListener(type,fn){listeners.get(type)?.delete(fn)},
  emit(type,options={}){const event={pointerId:1,pointerType:'mouse',isPrimary:true,button:0,buttons:1,clientX:150,clientY:50,detail:1,preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},stopImmediatePropagation(){this.stopped=true},...options};for(const fn of [...(listeners.get(type)||[])])fn(event);return event}
 }};
 const view=emitter(),doc={...emitter(),defaultView:view,hidden:false},root={...emitter(),ownerDocument:doc,tracks:[],contains(track){return this.tracks.includes(track)},querySelectorAll(){return this.tracks}};
 const add=(slides=3)=>{
  const track={slides,index:0,isConnected:true,attrs:new Set(),offsetWidth:300,offsetHeight:120,clientWidth:300,clientHeight:100,clientLeft:0,clientTop:0,
   getBoundingClientRect:()=>({left:0,top:0,width:300,height:120}),
   closest:()=>track,setAttribute(key){this.attrs.add(key)},removeAttribute(key){this.attrs.delete(key)},toggleAttribute(key,on){on?this.attrs.add(key):this.attrs.delete(key)},
   setPointerCapture(id){this.capture=id},hasPointerCapture(id){return this.capture===id},releasePointerCapture(){this.capture=null}};
  const media={closest:()=>track},caption={closest:()=>track};
  track.caption=caption;root.tracks.push(track);return {track,media,caption};
 };
 const settled=[],moved=[];
 const control=createCarouselDragController(root,{selector:'.track',editor,eligible:track=>track.slides>1,
  canStart:(track,target)=>target!==track.caption,origin:track=>({startIndex:track.index}),
  move:(track,state)=>moved.push({track,dx:state.dx}),
  prepare:(track,state)=>carouselDragIndex(state.startIndex,state.startIndex,state.dx,300,false),
  settle:(track,state,cancelled,desired)=>{settled.push({track,cancelled,desired});track.index=cancelled?state.startIndex:desired}
 });
 return {root,doc,view,add,control,settled,moved};
}
test('carousel drag direction uses nearest slide first, meaningful movement, and RTL reading order',()=>{
 assert.equal(carouselDragIndex(0,0,-12,300,false),0);
 assert.equal(carouselDragIndex(0,0,-60,300,false),1);
 assert.equal(carouselDragIndex(1,1,100,300,false),0);
 assert.equal(carouselDragIndex(0,0,60,300,true),1);
 assert.equal(carouselDragIndex(2,2,-200,300,true),1);
 assert.equal(carouselDragIndex(0,2,-600,300,false),2);
 assert.equal(carouselDragIndex(0,0,-30,100,false),1,'short responsive slides retain a usable threshold');
});
test('mouse carousel drag captures only deliberate horizontal movement and suppresses only that click',()=>{
 const h=dragHarness({editor:true}),a=h.add(),b=h.add(),single=h.add(1);h.control.refresh();
 assert.ok(a.track.attrs.has('data-carousel-drag-ready'));assert.ok(!single.track.attrs.has('data-carousel-drag-ready'));
 const down=opts=>h.root.emit('pointerdown',{target:a.media,...opts});
 const move=opts=>h.doc.emit('pointermove',opts);const up=opts=>h.doc.emit('pointerup',opts);
 assert.ok(down().stopped);move({clientX:147});up();
 assert.equal(h.settled.length,0);assert.equal(h.root.emit('click',{target:a.media}).prevented,undefined,'ordinary image clicks and jitter are left alone');
 down();move({clientX:149,clientY:64});up();assert.equal(h.settled.length,0,'vertical movement stays native');
 for(const opts of [{pointerType:'touch'},{pointerType:'pen'},{button:2},{ctrlKey:true},{target:a.caption},{target:single.media},{target:a.track,clientY:110}]){
  assert.equal(down(opts).stopped,undefined);move({clientX:70});up();
 }
 assert.equal(h.moved.length,0,'touch, pen, modified clicks, text, scrollbar and one slide remain native');
 down();assert.ok(move({clientX:70}).prevented);assert.equal(a.track.capture,1);assert.ok(a.track.attrs.has('data-carousel-dragging'));up();
 assert.equal(a.track.index,1);assert.equal(b.track.index,0);assert.equal(a.track.capture,null);assert.ok(!a.track.attrs.has('data-carousel-dragging'));
 assert.equal(h.root.emit('click',{target:b.media}).prevented,undefined);
 assert.equal(h.root.emit('click',{target:a.media,detail:0}).prevented,undefined,'keyboard activation is untouched');
 assert.ok(h.root.emit('click',{target:a.media}).prevented,'the generated post-drag click cannot open the lightbox');
 assert.equal(h.root.emit('click',{target:a.media}).prevented,undefined,'no future click is swallowed');
 down();move({clientX:70});up();down();up();assert.equal(h.root.emit('click',{target:a.media}).prevented,undefined,'a fresh pointer gesture also clears suppression');
 assert.equal(h.doc.listeners.get('pointermove').size,0);
});
test('carousel drag cancels and cleans up on Escape, capture loss, blur, hidden tab and redraw',()=>{
 const h=dragHarness(),a=h.add();h.control.refresh();
 for(const cancel of [
  ()=>h.doc.emit('pointercancel'),()=>h.doc.emit('lostpointercapture',{target:a.track}),
  ()=>h.doc.emit('keydown',{key:'Escape'}),()=>h.view.emit('blur'),()=>{h.doc.hidden=true;h.doc.emit('visibilitychange');h.doc.hidden=false},
  ()=>h.control.refresh(),()=>h.doc.emit('pointermove',{buttons:0})
 ]){
  h.root.emit('pointerdown',{target:a.media});h.doc.emit('pointermove',{clientX:45});
  cancel();assert.equal(h.settled.at(-1).cancelled,true);assert.equal(a.track.index,0);assert.equal(a.track.capture,null);
  assert.ok(!a.track.attrs.has('data-carousel-dragging'));assert.equal(h.doc.listeners.get('pointermove').size,0);
 }
 h.root.emit('pointerdown',{target:a.media});h.doc.emit('pointermove',{clientX:45});a.track.isConnected=false;
 const before=h.settled.length;h.control.refresh();assert.equal(h.settled.length,before,'detached presentations are not scrolled');assert.ok(!a.track.attrs.has('data-carousel-dragging'));
});

test('D-03 list authoring shares safe native markers, start and reverse across both content profiles',()=>{
 const items=['Első <elem>','Második'];
 const legacy={version:1,ordered:true,items,orderedMarker:'upper-roman',unorderedMarker:'square',listStart:'8',listReversed:true};
 const authored={id:'list',type:'list',metadata:{contentVersion:1},props:{...legacy,items:items.map(text=>({text,href:'/p/test'}))}};
 const check=(html,expected)=>{assert.match(html,expected);assert.match(html,/Első &lt;elem&gt;/);assert.match(html,/Második/)};
 check(renderStructuredContent('list',legacy,'legacy'),/<ol class="visual-structured-list" type="I" start="8" reversed>/);
 check(authoredNodeHtml(authored),/<ol type="I" start="8" reversed>/);
 check(authoredNodeHtml(authored,{editor:true}),/<ol type="I" start="8" reversed>/);
 assert.match(authoredNodeHtml(authored),/<a href="\/p\/test">Első &lt;elem&gt;<\/a>/);
 check(renderStructuredContent('list',{...legacy,ordered:false},'legacy'),/<ul class="visual-structured-list" style="list-style-type:square">/);
 check(authoredNodeHtml({...authored,props:{...authored.props,ordered:false}}),/<ul style="list-style-type:square">/);
 assert.doesNotMatch(authoredNodeHtml({...authored,props:{...authored.props,ordered:false}}),/start=| reversed|type="I"/);
 assert.match(authoredNodeHtml({...authored,props:{...authored.props,listStart:''}}),/<ol type="I" reversed>/,'native reversed numbering derives its start from the item count');
 assert.match(authoredNodeHtml({...authored,props:{ordered:true,items:authored.props.items}}),/<ol>/,'unchanged old authored list remains native default');
 assert.match(renderStructuredContent('list',{version:1,ordered:false,items},'old'),/<ul class="visual-structured-list">/,'unchanged old legacy list remains native default');
 for(const [key,value] of [['orderedMarker','evil" onmouseover="alert(1)'],['unorderedMarker','square;position:fixed'],['listStart','0'],['listStart','10000'],['listStart','1.2'],['listStart','1e2'],['listStart',null],['listStart',{toString(){throw Error('must not coerce untrusted object')}}],['listReversed','true']]){
  assert.throws(()=>normalizeElementContent(authored,{[key]:value}),undefined,`${key} invalid authored field`);
  assert.throws(()=>validateElementContent({...authored,props:{...authored.props,[key]:value}}),undefined,`${key} invalid persisted authored field is rejected by the same Publish validation`);
  assert.throws(()=>normalizeStructuredContent('list',{...legacy,[key]:value}),undefined,`${key} invalid legacy field`);
  assert.equal(validateStructuredContent('list',{...legacy,[key]:value}),'INVALID_STRUCTURED_CONTENT');
  assert.doesNotMatch(authoredNodeHtml({...authored,props:{...authored.props,[key]:value}}),/onmouseover|position:fixed|start="10000"|start="0"/,'a malformed persisted draft cannot inject markup');
 }
 assert.deepEqual(normalizeStructuredContent('list',legacy),legacy,'optional settings survive normalization');
 assert.doesNotThrow(()=>validateElementContent(authored));assert.equal(validateStructuredContent('list',legacy),null);
});

test('D-03 list settings are atomic, undoable and reloadable without changing row order or content mode',()=>{
 const state=createEditorState(createDocument()),parentId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'list',parentId,authored:true,props:{ordered:true,items:[{text:'A'},{text:'B'}]}}});
 const id=state.selection.primaryId,before=structuredClone(activePage(state).nodes[id]);
 const change=patch=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch}});
 change({orderedMarker:'lower-alpha',unorderedMarker:'circle',listStart:'42',listReversed:true});
 const accepted=structuredClone(activePage(state).nodes[id]);
 assert.match(authoredNodeHtml(accepted),/<ol type="a" start="42" reversed>/);
 change({ordered:false});assert.match(authoredNodeHtml(activePage(state).nodes[id]),/<ul style="list-style-type:circle">/);
 change({ordered:true});assert.deepEqual(activePage(state).nodes[id],accepted,'switching list mode preserves the dormant settings');
 assert.throws(()=>change({ordered:false,listStart:'0'}));assert.deepEqual(activePage(state).nodes[id],accepted,'one invalid field rejects the complete patch');
 execute(state,{type:'history.undo'});assert.equal(activePage(state).nodes[id].props.ordered,false);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[id],accepted);
 const restored=createEditorState(JSON.parse(JSON.stringify(state.document)));
 assert.deepEqual(activePage(restored).nodes[id],accepted);
 assert.doesNotThrow(()=>validatePageForPublication(activePage(restored)));
 execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});assert.throws(()=>change({listReversed:false}),/locked/);
 assert.deepEqual(activePage(state).nodes[id].props.items,before.props.items);
 // The older structured-v1 profile persists the same optional fields through
 // its existing element.update command; it does not convert to authored-v1.
 execute(state,{type:'element.add',payload:{type:'list',parentId,props:{contentModel:{version:1,ordered:true,items:['A','B']}}}});
 const legacyId=state.selection.primaryId,legacy=structuredClone(activePage(state).nodes[legacyId]);
 const contentModel=normalizeStructuredContent('list',{...legacy.props.contentModel,orderedMarker:'lower-alpha',listStart:'42',listReversed:true});
 execute(state,{type:'element.update',payload:{nodeId:legacyId,patch:{props:{...legacy.props,contentModel}}}});
 assert.match(renderStructuredContent('list',activePage(state).nodes[legacyId].props.contentModel,legacyId),/type="a" start="42" reversed/);
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[legacyId],legacy);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[legacyId].props.contentModel,contentModel);
 assert.deepEqual(activePage(createEditorState(JSON.parse(JSON.stringify(state.document)))).nodes[legacyId].props.contentModel,contentModel);
});

test('D-04 authored Accordion and Dropdown initial disclosure flags follow their rows and single-open reading order',()=>{
 const items=[{title:'Első',text:'Első szöveg'},{title:'Második <cím>',text:'Második szöveg',openInitially:true},{title:'Harmadik',text:'Harmadik szöveg',openInitially:true}];
 const openings=html=>[...html.matchAll(/<details([^>]*)><summary>(.*?)<\/summary>/g)].filter(m=>/\bopen\b/.test(m[1].replace(/name="[^"]*"/,''))).map(m=>m[2]);
 for(const type of ['accordion','dropdown']){
  const node={id:'details-'+type,type,metadata:{contentVersion:1},props:{openFirst:true,items}};
  assert.deepEqual(openings(authoredNodeHtml(node)),['Első'],'old fallback behavior is preserved');
  const custom={...node,props:normalizeElementContent(node,{initialDisclosureMode:'custom'})};
  assert.deepEqual(openings(authoredNodeHtml(custom)),['Második &lt;cím&gt;','Harmadik']);
  assert.deepEqual(openings(authoredNodeHtml(custom,{editor:true})),['Második &lt;cím&gt;','Harmadik'],'Editor and published markup share the initial state');
  const single={...custom,props:normalizeElementContent(custom,{singleOpen:true})};
  assert.deepEqual(openings(authoredNodeHtml(single)),['Második &lt;cím&gt;']);
  assert.equal(single.props.items[2].openInitially,true,'single-open retains the other flagged row for a later mode change');
  const reordered={...single,props:normalizeElementContent(single,{items:[items[2],items[0],items[1]]})};
  assert.deepEqual(openings(authoredNodeHtml(reordered)),['Harmadik'],'reordering moves the flag with its associated row');
  assert.deepEqual(openings(authoredNodeHtml({...custom,props:{...custom.props,items:items.map(x=>({...x,openInitially:false}))}})),[],'custom mode can explicitly begin fully closed even with openFirst=true');
  assert.deepEqual(openings(authoredNodeHtml({...custom,props:{...custom.props,initialDisclosureMode:'fallback'}})),['Első']);
  assert.throws(()=>normalizeElementContent(node,{initialDisclosureMode:'bogus'}));
  assert.throws(()=>validateElementContent({...node,props:{...node.props,initialDisclosureMode:{toString(){throw Error('must not coerce')}}}}));
  assert.throws(()=>normalizeElementContent(node,{items:[{...items[0],openInitially:'yes'}]}));
  assert.throws(()=>validateElementContent({...node,props:{...node.props,items:[{...items[0],openInitially:1}]}}));
  assert.deepEqual(openings(authoredNodeHtml({...custom,props:{...custom.props,items:[{...items[0],openInitially:'true'}]}})),[],'malformed stored flags cannot make a row open');
 }
 const legacy={version:1,items:items.map(({title,text,openInitially})=>({label:title,content:text,...(openInitially!==undefined?{openInitially}:{})})),initialDisclosureMode:'custom'};
 assert.deepEqual(normalizeStructuredContent('accordion',legacy),legacy);
 assert.deepEqual(openings(renderStructuredContent('accordion',legacy,'legacy')),['Második &lt;cím&gt;','Harmadik']);
 assert.deepEqual(openings(renderStructuredContent('accordion',legacy,'legacy',{singleOpen:true})),['Második &lt;cím&gt;']);
 assert.deepEqual(openings(renderStructuredContent('accordion',{...legacy,initialDisclosureMode:'fallback'},'legacy')),['Első']);
 assert.equal(validateStructuredContent('accordion',{...legacy,initialDisclosureMode:'bad'}),'INVALID_STRUCTURED_CONTENT');
 assert.equal(validateStructuredContent('accordion',{...legacy,items:[{...legacy.items[0],openInitially:1}]}),'INVALID_STRUCTURED_CONTENT');
});

test('D-04 initial disclosure authoring remains command-atomic, undoable and reloadable',()=>{
 const state=createEditorState(createDocument()),parentId=activePage(state).rootId;
 for(const type of ['accordion','dropdown']){
  execute(state,{type:'element.add',payload:{type,parentId,authored:true,props:{openFirst:true,items:[{title:'One',text:'A'},{title:'Two',text:'B'}]}}});
  const id=state.selection.primaryId,before=structuredClone(activePage(state).nodes[id]);
  const edit=patch=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch}});
  edit({initialDisclosureMode:'custom',items:before.props.items.map((row,index)=>({...row,openInitially:index===1}))});
  const after=structuredClone(activePage(state).nodes[id]);assert.match(authoredNodeHtml(after),/<details open><summary>Two<\/summary>/);
  assert.throws(()=>edit({singleOpen:true,items:[{title:'One',text:'A',openInitially:'yes'}]}));assert.deepEqual(activePage(state).nodes[id],after);
  execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
  execute(state,{type:'history.redo'});assert.deepEqual(activePage(state).nodes[id],after);
  assert.deepEqual(activePage(createEditorState(JSON.parse(JSON.stringify(state.document)))).nodes[id],after);
  execute(state,{type:'element.lock.set',payload:{nodeId:id,locked:true}});assert.throws(()=>edit({initialDisclosureMode:'fallback'}),/locked/);
 }
 execute(state,{type:'element.add',payload:{type:'accordion',parentId,props:{contentModel:{version:1,items:[{label:'One',content:'A'},{label:'Two',content:'B'}]}}}});
 const id=state.selection.primaryId,before=structuredClone(activePage(state).nodes[id]);
 const contentModel=normalizeStructuredContent('accordion',{...before.props.contentModel,initialDisclosureMode:'custom',items:before.props.contentModel.items.map((row,index)=>({...row,openInitially:index===1}))});
 execute(state,{type:'element.update',payload:{nodeId:id,patch:{props:{...before.props,contentModel}}}});
 assert.match(renderStructuredContent('accordion',contentModel,id),/<details open><summary>Two<\/summary>/);
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id],before);
 execute(state,{type:'history.redo'});assert.deepEqual(activePage(createEditorState(JSON.parse(JSON.stringify(state.document)))).nodes[id].props.contentModel,contentModel);
});

test('tab navigation honors rendered RTL and keeps vertical navigation independent',()=>{
 const makeList=(direction,orientation,activation='automatic')=>{
  const list={dataset:{tabActivation:activation},ownerDocument:{defaultView:{getComputedStyle:()=>({direction})}},
   getAttribute:key=>key==='aria-orientation'?orientation:null,querySelectorAll:()=>tabs};
  const tabs=Array.from({length:3},()=>({closest:()=>list,disabled:false,tabIndex:-1,focus(){this.focused=true;}}));
  return {list,tabs};
 };
 const keyEvent=key=>({key,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}});
 for(const [direction,orientation,key,index] of [['ltr','horizontal','ArrowRight',1],['rtl','horizontal','ArrowLeft',1],['rtl','horizontal','ArrowRight',2],['rtl','vertical','ArrowDown',1],['rtl','vertical','ArrowUp',2],['rtl','horizontal','End',2],['rtl','horizontal','Home',0]]){
  const {tabs}=makeList(direction,orientation);
  const event=keyEvent(key);let selected;
  assert.equal(handleTabNavigation(event,tabs[0],tab=>{selected=tab}),true);
  assert.equal(selected,tabs[index]);assert.equal(tabs[index].focused,true);
  assert.equal(event.prevented,true);assert.equal(event.stopped,true);
 }
 const {tabs}=makeList('rtl','horizontal','manual');
 assert.equal(handleTabNavigation(keyEvent('ArrowLeft'),tabs[0],()=>assert.fail('manual focus must not activate')),true);
 assert.deepEqual(tabs.map(tab=>tab.tabIndex),[-1,0,-1]);
 assert.equal(handleTabNavigation(keyEvent('ArrowDown'),tabs[0],()=>assert.fail('horizontal must not capture vertical arrows')),false);
});
test('manual tab focus reset is scoped to the nearest tablist and its own tabs',()=>{
 const outer={dataset:{tabActivation:'manual'},contains:()=>false,querySelectorAll:()=>[selected,unselected,innerTab]};
 const inner={dataset:{tabActivation:'automatic'},contains:()=>false,querySelectorAll:()=>[innerTab]};
 const selected={closest:()=>outer,getAttribute:()=> 'true',tabIndex:-1};
 const unselected={closest:()=>outer,getAttribute:()=> 'false',tabIndex:0};
 const innerTab={closest:selector=>selector.includes('data-tab-activation')?outer:inner,getAttribute:()=> 'false',tabIndex:0};
 resetManualTabFocus({target:innerTab,relatedTarget:null});
 assert.deepEqual([selected.tabIndex,unselected.tabIndex,innerTab.tabIndex],[-1,0,0]);
 resetManualTabFocus({target:unselected,relatedTarget:null});
 assert.deepEqual([selected.tabIndex,unselected.tabIndex,innerTab.tabIndex],[0,-1,0]);
 outer.contains=()=>true;selected.tabIndex=-1;unselected.tabIndex=0;
 resetManualTabFocus({target:unselected,relatedTarget:{nodeType:1}});
 assert.deepEqual([selected.tabIndex,unselected.tabIndex],[-1,0]);
});

test('authored focal fields reject coercion and retain safe legacy fallbacks',()=>{
 const image={id:'focal-strict',type:'image',metadata:{contentVersion:1},props:{focalPoint:'right'}};
 for(const value of [null,undefined,true,false,[],{},'', '  ','0x10','0b11','1e2','12px',Infinity,NaN]){
  assert.deepEqual(imageFocalPosition({focalPoint:'right',focalX:value,focalY:value}),{focalX:100,focalY:50});
  assert.throws(()=>normalizeElementContent(image,{focalX:value}),/közé/);
 }
 assert.deepEqual(imageFocalPosition({focalX:' 12.5 ',focalY:0}),{focalX:12.5,focalY:0});
 assert.equal(normalizeElementContent(image,{focalX:'12.5'}).focalX,12.5);
 assert.equal(normalizeElementContent(image,{focalY:'0'}).focalY,0);
});
test('authored tabs have a validated horizontal or vertical Inspector layout',()=>{
 const tabs={id:'oriented-tabs',type:'tabs',metadata:{contentVersion:1},props:{items:[{title:'Első',text:'Szöveg'},{title:'Második',text:'Tartalom'}]}};
 assert.equal(contentProperties(tabs).tabOrientation,'horizontal');
 assert.doesNotMatch(authoredNodeHtml(tabs),/aria-orientation="vertical"/);
 const props=normalizeElementContent(tabs,{tabOrientation:'vertical',tabActivation:'manual'});
 const markup=authoredNodeHtml({...tabs,props});
 assert.match(markup,/role="tablist"[^>]*aria-orientation="vertical"/);
 assert.match(markup,/style="display:flex;flex-direction:column;align-items:stretch"/);
 assert.match(markup,/data-tab-activation="manual"/);
 assert.throws(()=>normalizeElementContent(tabs,{tabOrientation:'invalid'}),/választás/);
 const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'tabs',authored:true,props:tabs.props}});
 const id=state.selection.primaryId;
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{tabOrientation:'vertical'}}});
 assert.equal(activePage(state).nodes[id].props.tabOrientation,'vertical');
 execute(state,{type:'history.undo'});assert.equal(contentProperties(activePage(state).nodes[id]).tabOrientation,'horizontal');
 execute(state,{type:'history.redo'});assert.equal(activePage(state).nodes[id].props.tabOrientation,'vertical');
});

test('legacy tabs retain orientation without changing existing defaults',()=>{
 const legacy={version:1,items:[{label:'Első',content:'Tartalom'},{label:'Második',content:'További tartalom'}],tabActivation:'manual'};
 assert.doesNotMatch(renderStructuredContent('tabs',legacy,'legacy-orientation'),/aria-orientation="vertical"/);
 const vertical={...legacy,tabOrientation:'vertical'};
 assert.match(renderStructuredContent('tabs',vertical,'legacy-orientation'),/aria-orientation="vertical" style="display:flex;flex-direction:column;align-items:stretch"/);
 assert.match(renderStructuredContent('tabs',vertical,'legacy-orientation'),/data-tab-activation="manual"/);
 assert.equal(validateStructuredContent('tabs',vertical),null);
 assert.equal(validateStructuredContent('tabs',{...legacy,tabOrientation:'diagonal'}),'INVALID_STRUCTURED_CONTENT');
 assert.equal(validateStructuredContent('tabs',{...legacy,tabOrientation:null}),'INVALID_STRUCTURED_CONTENT');
});

test('initial tab follows the marked item after reorder and falls back on removal',()=>{
 const tabs={id:'initial-tab',type:'tabs',metadata:{contentVersion:1},props:{items:[{title:'Első',text:'A'},{title:'Második',text:'B',openInitially:true},{title:'Harmadik',text:'C',openInitially:true}]}};
 const selected=html=>[...html.matchAll(/role="tab"[^>]*aria-selected="true"[^>]*>([^<]*)<\/button>/g)].map(match=>match[1]);
 assert.deepEqual(selected(authoredNodeHtml(tabs)),['Második']);
 assert.match(authoredNodeHtml(tabs),/aria-selected="true" tabindex="0" data-tab-initial="1"/);
 assert.deepEqual(selected(authoredNodeHtml({...tabs,props:{items:[tabs.props.items[2],tabs.props.items[0],tabs.props.items[1]]}})),['Harmadik']);
 assert.deepEqual(selected(authoredNodeHtml({...tabs,props:{items:[tabs.props.items[0]]}})),['Első']);
 assert.throws(()=>normalizeElementContent(tabs,{items:[{title:'A',text:'B',openInitially:'true'}]}));
 const legacy={version:1,items:tabs.props.items.map(({title,text,openInitially})=>({label:title,content:text,...(openInitially!==undefined?{openInitially}:{})}))};
 assert.deepEqual(selected(renderStructuredContent('tabs',legacy,'initial-legacy')),['Második']);
 assert.equal(validateStructuredContent('tabs',{...legacy,items:[{label:'A',content:'B',openInitially:'true'}]}),'INVALID_STRUCTURED_CONTENT');
});

 test('new authored blank table has a valid editable cell; empty draft is not silently publishable',()=>{
 const state=createEditorState(createDocument()),parentId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'table',parentId,authored:true}});
 const id=state.selection.primaryId,node=activePage(state).nodes[id];assert.deepEqual(node.props.rows,[['']]);assert.doesNotThrow(()=>validateElementContent(node));
 assert.deepEqual(parseTableTsv(serializeTableTsv(node.props.rows)),[['']]);
 assert.throws(()=>validatePageForPublication(activePage(state)),/táblázatnak legyen tartalma/i);
 execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{rows:[['First cell','Second cell']]}}});assert.deepEqual(activePage(state).nodes[id].props.rows,[['First cell','Second cell']]);
 execute(state,{type:'history.undo'});assert.deepEqual(activePage(state).nodes[id].props.rows,[['']]);
 });

test('standalone Image: authored and legacy renderers share safe responsive ratio precedence',()=>{
 const node={id:'standalone-image',type:'image',metadata:{contentVersion:1},props:{src:'/fixture.svg',alt:'Kép',ratio:'1 / 1'}};
 const patch={ratioCustom:'720:580',ratioTabletCustom:'4:3',ratioMobileCustom:'3 / 4'};
 const props=normalizeElementContent(node,patch);
 assert.deepEqual([props.ratioCustom,props.ratioTabletCustom,props.ratioMobileCustom],['720 / 580','4 / 3','3 / 4']);
 for(const [device,ratio] of [['desktop','720 / 580'],['tablet','4 / 3'],['mobile','3 / 4']]){
  assert.ok(authoredNodeHtml({...node,props},{device}).includes('aspect-ratio:'+ratio));
  assert.equal(legacyImagePresentation(props,{device}).ratio,ratio);
 }
 for(const invalid of ['720:580;background:red','0:1','1:21','10000:10000','3.5:4',null,{}]){
  const corrupt={...props,ratioMobileCustom:invalid};
  assert.ok(authoredNodeHtml({...node,props:corrupt},{device:'mobile'}).includes('aspect-ratio:720 / 580'));
  assert.equal(legacyImagePresentation(corrupt,{device:'mobile'}).ratio,'720 / 580');
  assert.throws(()=>normalizeElementContent(node,{ratioMobileCustom:invalid}),/Adj meg/);
 }
 const clean=normalizeElementContent(node,{ratioCustom:'',ratioMobileCustom:''});
 assert.ok(authoredNodeHtml({...node,props:clean}).includes('aspect-ratio:1 / 1'));
 assert.equal(legacyImagePresentation(clean).ratio,'1 / 1');
 assert.equal(legacyImagePresentation({}).ratio,'auto');
});

test('native outline variant is available for every canonical icon, preserves semantic wrapper and safe custom assets',()=>{
 for(const icon of ICON_CHOICES){const node={id:'outline-'+icon.id,type:'icon',metadata:{contentVersion:1},props:{icon:icon.id,ariaLabel:icon.label,iconVariant:'outline',iconStrokeWidth:'1.5'}};const html=authoredNodeHtml(node);assert.match(html,/<svg class="creator-outline-icon"[^>]+stroke="currentColor" stroke-width="1\.5"[^>]+aria-hidden="true"/);assert.match(html,/<path pathLength="1" d=/);assert.doesNotMatch(html,/<script|href=|onerror=|onclick=/);assert.equal(contentAttributes(node)['aria-label'],icon.label);assert.doesNotThrow(()=>validateElementContent(node));}
 const base={id:'outline',type:'icon',metadata:{contentVersion:1},props:{icon:'star',iconVariant:'outline',iconStrokeWidth:'3'}};
 assert.match(authoredNodeHtml({...base,props:{...base.props,iconAssetId:'11111111-1111-4111-8111-111111111111'}}),/<img class="visual-custom-icon"/);
 assert.throws(()=>validateElementContent({...base,props:{...base.props,iconStrokeWidth:'3" onclick="evil'}}));
 assert.match(authoredNodeHtml({...base,props:{...base.props,iconStrokeWidth:'3" onclick="evil'}}),/stroke-width="2"/);
 assert.doesNotMatch(authoredNodeHtml({...base,props:{...base.props,iconStrokeWidth:'3" onclick="evil'}}),/onclick/);
});
