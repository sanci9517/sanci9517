import test from 'node:test';
import assert from 'node:assert/strict';
import {measureStructureOverflow,measureCanvasBoundaryOverflow,findStructureGapBands,compareRenderedNodeGeometry,hasExplicitParityStyle,hasAuthoredParityStyle,authoredHeadingUsesInheritedPresentation,PUBLIC_PARITY_STYLE_KEYS,PUBLIC_PARITY_AUTHORED_STYLE_KEYS} from '../core/structure-diagnostics.js';
import {listProperties} from '../core/property-registry.js';

test('measures horizontal and vertical overflow independently with a one pixel tolerance',()=>{
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:102,clientHeight:80,scrollHeight:80}),['x']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:100,clientHeight:80,scrollHeight:83}),['y']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:104,clientHeight:80,scrollHeight:84}),['x','y']);
  assert.deepEqual(measureStructureOverflow({clientWidth:100,scrollWidth:101,clientHeight:80,scrollHeight:81}),[]);
});

test('accepts a bounded tolerance and ignores invalid elements and dimensions without throwing',()=>{
  const box={clientWidth:100,scrollWidth:110,clientHeight:80,scrollHeight:80};
  assert.deepEqual(measureStructureOverflow(box,10),[]);
  assert.deepEqual(measureStructureOverflow(box,-1),['x']);
  assert.deepEqual(measureStructureOverflow(box,1000),[],'tolerance is capped to prevent disabling useful diagnostics');
  assert.deepEqual(measureStructureOverflow(box,Number.NaN),['x'],'invalid tolerance uses the safe default');
  assert.deepEqual(measureStructureOverflow(null),[]);
  assert.deepEqual(measureStructureOverflow({clientWidth:NaN,scrollWidth:10,clientHeight:0,scrollHeight:2}),[]);
  assert.deepEqual(measureStructureOverflow({get clientWidth(){throw new Error('unreadable')}}),[]);
});

test('reports rendered node crossings at the active canvas boundary independently from inner overflow',()=>{
  const box=(left,top,right,bottom)=>({getBoundingClientRect:()=>({left,top,right,bottom})});
  const canvas=box(100,50,500,450);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(120,70,480,430),canvas),[]);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(98,70,502,430),canvas),['x']);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(120,48,480,452),canvas),['y']);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(98,48,502,452),canvas),['x','y']);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(99.5,50,500.5,450),canvas),[],'one CSS pixel of fractional edge noise is ignored');
  assert.deepEqual(measureCanvasBoundaryOverflow(box(90,60,510,440),canvas,10),[]);
  assert.deepEqual(measureCanvasBoundaryOverflow(null,canvas),[]);
  assert.deepEqual(measureCanvasBoundaryOverflow(box(0,0,10,10),null),[]);
  assert.deepEqual(measureCanvasBoundaryOverflow({getBoundingClientRect(){throw Error('unreadable')}},canvas),[]);
});

test('describes stacking contexts without treating static z-index as a context', async()=>{
  const {describeStackingContext}=await import('../core/structure-diagnostics.js');
  assert.deepEqual(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',transform:'none'}),{creates:false,summary:'',reasons:[]});
  assert.deepEqual(describeStackingContext({position:'static',zIndex:'8',opacity:'1'}),{creates:false,summary:'',reasons:[]},'static non-flex items ignore z-index');
  assert.match(describeStackingContext({position:'relative',zIndex:'7',opacity:'1'}).summary,/z-index: 7/);
  assert.match(describeStackingContext({position:'static',zIndex:'3',opacity:'1'},{isFlexOrGridItem:true}).summary,/flex\/grid item z-index: 3/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'0.8',transform:'none'}).summary,/opacity: 0\.8/);
  const combined=describeStackingContext({position:'static',zIndex:'auto',opacity:'1',isolation:'isolate',contain:'paint',willChange:'transform, opacity',mixBlendMode:'multiply'});
  assert.equal(combined.creates,true);
  assert.match(combined.summary,/isolation/);
  assert.match(combined.summary,/contain: paint/);
  assert.match(combined.summary,/will-change: transform, opacity/);
  assert.match(combined.summary,/mix-blend-mode/);
  assert.match(describeStackingContext({position:'fixed',zIndex:'auto',opacity:'1'}).summary,/position: fixed/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',containerType:'inline-size'}).summary,/container-type: inline-size/);
  assert.match(describeStackingContext({position:'static',zIndex:'auto',opacity:'1',clipPath:'inset(0px)'}).summary,/clip-path/);
  assert.equal(describeStackingContext(null).creates,false);
  assert.equal(describeStackingContext({get opacity(){throw new Error('unreadable')}}).creates,false,'unreadable style must not break X-ray rendering');
});

const rect=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height});
test('measured gap bands use physical axes, viewport zoom and matching declared gap',()=>{
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16}),[{axis:'x',left:40,top:0,width:16,height:40}]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(0,52,40,40)],{rowGap:12}),[{axis:'y',left:0,top:40,width:40,height:12}]);
  assert.deepEqual(findStructureGapBands([rect(0,0,20,20),rect(28,0,20,20)],{columnGap:16,scale:.5}),[{axis:'x',left:20,top:0,width:8,height:20}]);
  assert.deepEqual(findStructureGapBands([rect(56,0,40,40),rect(0,0,40,40)],{columnGap:16}),[{axis:'x',left:40,top:0,width:16,height:40}]);
});
test('gap diagnostics ignore unrelated spacing, invalid geometry and bounded excessive input',()=>{
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(70,0,40,40)],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,40,40,40)],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16,limit:0}),[]);
  assert.deepEqual(findStructureGapBands(Array(81).fill(rect(0,0,10,10)),{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([null,rect(0,0,40,40),{left:NaN}],{columnGap:16}),[]);
  assert.deepEqual(findStructureGapBands([rect(0,0,40,40),rect(56,0,40,40)],{columnGap:16,scale:0}),[]);
});

const parityStyle=()=>Object.fromEntries(PUBLIC_PARITY_STYLE_KEYS.map(key=>[key,'']));
const parityNode=(id,left=0,top=0,width=20,height=20,display='block',position='relative',style=parityStyle())=>({id,rect:{left,top,width,height},display,position,style});
test('public parity gates authored appearance across surfaces, text and responsive inheritance',()=>{
 for(const key of ['fontFamily','color','backgroundImage','backgroundPosition','borderTopColor','borderRadius','fontStyle','textDecorationThickness','textWrap','whiteSpace','textOverflow','lineClamp','overflowWrap','filter','transform','writingMode'])assert.ok(PUBLIC_PARITY_STYLE_KEYS.includes(key),`${key} is compared`);
 assert.equal(hasExplicitParityStyle({style:{},responsive:{desktop:{},tablet:{},mobile:{}}},'fontFamily','desktop'),false);
 for(const key of ['fontFamily','color','backgroundColor','backgroundImage','borderTopColor','borderRadius','boxShadow','fontStyle','textDecorationThickness','textWrap','whiteSpace','textOverflow','lineClamp','overflowWrap','filter','transform','writingMode'])assert.ok(PUBLIC_PARITY_AUTHORED_STYLE_KEYS.includes(key),`${key} is gated on authored data`);
 const responsive={style:{},responsive:{desktop:{},tablet:{fontFamily:'Inter'},mobile:{borderRadius:'10px',backgroundPosition:'center'}}};
 assert.equal(hasExplicitParityStyle(responsive,'fontFamily','desktop'),false,'tablet style does not leak into desktop comparison');
 assert.equal(hasExplicitParityStyle(responsive,'fontFamily','mobile'),true,'mobile inherits the authored tablet value');
 assert.equal(hasExplicitParityStyle(responsive,'borderRadius','desktop'),false,'mobile style does not leak into desktop comparison');
 assert.equal(hasExplicitParityStyle(responsive,'borderRadius','mobile'),true,'mobile comparison includes its authored responsive radius');
 assert.equal(hasExplicitParityStyle(responsive,'backgroundPosition','tablet'),false,'mobile background style does not leak into tablet comparison');
 assert.equal(hasExplicitParityStyle(responsive,'backgroundPosition','mobile'),true,'mobile comparison includes its authored background position');
 assert.equal(hasExplicitParityStyle({style:{color:'#123456'},responsive:{}},'color','desktop'),true);
 const canvas=parityStyle(),publicStyle=parityStyle();canvas.fontFamily='Arial';canvas.color='#123456';canvas.backgroundColor='#fff';canvas.backgroundImage='linear-gradient(90deg,#fff,#000)';canvas.borderWidth='2px';canvas.borderTopColor='#111';canvas.fontStyle='italic';canvas.textDecoration='underline';canvas.transform='scale(1.1)';publicStyle.fontFamily='Inter';publicStyle.color='#654321';publicStyle.backgroundColor='#000';publicStyle.backgroundImage='none';publicStyle.borderWidth='1px';publicStyle.borderTopColor='#eee';publicStyle.fontStyle='normal';publicStyle.textDecoration='none';publicStyle.transform='none';
 assert.deepEqual(compareRenderedNodeGeometry([parityNode('a',0,0,20,20,'block','relative',canvas)],[parityNode('a',0,0,20,20,'block','relative',publicStyle)]).geometry[0].styleDiff,[
  {property:'fontFamily',canvas:'Arial',public:'Inter'},{property:'color',canvas:'#123456',public:'#654321'},{property:'backgroundColor',canvas:'#fff',public:'#000'},{property:'backgroundImage',canvas:'linear-gradient(90deg,#fff,#000)',public:'none'},{property:'borderWidth',canvas:'2px',public:'1px'},{property:'borderTopColor',canvas:'#111',public:'#eee'},{property:'fontStyle',canvas:'italic',public:'normal'},{property:'textDecoration',canvas:'underline',public:'none'},{property:'transform',canvas:'scale(1.1)',public:'none'}
 ]);
});
test('public parity catalogs every Inspector CSS control or declares its measurement mapping',()=>{
 const cssGroups=new Set(['size','spacing','layout','position','background','border','radius','shadow','opacity','flex','grid','transform','filter','animation','typography']);
 const measuredAsGeometry=new Set(['x','y']);
 const measuredSeparately=new Set(['display','position']);
 const nonCssModelFields=new Set(['backgroundAssetId','motionTrigger']);
 const alwaysCompared=new Set(['boxSizing','paddingTop','paddingRight','paddingBottom','paddingLeft','rowGap','columnGap','flexDirection','flexWrap','justifyContent','alignItems','alignContent','visibility','opacity','zIndex','fontSize','fontWeight','lineHeight','letterSpacing','textAlign']);
 const cssProperties=listProperties().filter(property=>cssGroups.has(property.group)&&!nonCssModelFields.has(property.key));
 for(const property of cssProperties){
  const key=property.key;
  assert.ok(PUBLIC_PARITY_STYLE_KEYS.includes(key)||measuredAsGeometry.has(key)||measuredSeparately.has(key),`${property.id} (${key}) has a public computed-style or geometry measurement`);
  if(!alwaysCompared.has(key))assert.ok(PUBLIC_PARITY_AUTHORED_STYLE_KEYS.includes(key)||measuredAsGeometry.has(key)||measuredSeparately.has(key),`${property.id} (${key}) is explicitly gated on authored data or represented by measured geometry`);
 }
});
test('public parity compares stable node geometry with CSS-pixel tolerance and reports missing layers read-only',()=>{
  const same=[parityNode('root',0,0,390,844),parityNode('card',12,20,180,60)];
  const within=[parityNode('root',0,0,390,844),parityNode('card',12.5,20,180,60)];
  assert.deepEqual(compareRenderedNodeGeometry(same,within),{ok:true,reason:'',canvasCount:2,publicCount:2,canvasOnly:[],publicOnly:[],geometry:[]},'subpixel layout jitter within tolerance is ignored');
  const actual=[parityNode('root',0,0,390,844),parityNode('card',34,20,160,60,'flex'),parityNode('public-only',4,4)];
  const compared=compareRenderedNodeGeometry(same,actual);
  assert.deepEqual(compared.canvasOnly,[]);assert.deepEqual(compared.publicOnly,['public-only']);
  assert.equal(compared.geometry.length,1);assert.equal(compared.geometry[0].id,'card');
  assert.deepEqual(compared.geometry[0].delta,{left:22,top:0,width:-20,height:0});
  assert.equal(compared.geometry[0].public.display,'flex','computed layout mode mismatches are reported even when dimensions match');
  assert.deepEqual(same,[parityNode('root',0,0,390,844),parityNode('card',12,20,180,60)],'comparison does not alter source measurements');
});
test('public parity reports box-model and stacking/layout mismatches even when geometry is identical',()=>{
  const canvas=parityNode('card'),publicStyle=parityStyle();
  publicStyle.paddingLeft='12px';publicStyle.columnGap='16px';publicStyle.zIndex='3';publicStyle.fontSize='24px';
  const result=compareRenderedNodeGeometry([canvas],[parityNode('card',0,0,20,20,'block','relative',publicStyle)]);
  assert.equal(result.ok,true);assert.equal(result.geometry.length,1);
  assert.deepEqual(result.geometry[0].styleDiff,[
    {property:'paddingLeft',canvas:'',public:'12px'},
    {property:'columnGap',canvas:'',public:'16px'},
    {property:'zIndex',canvas:'',public:'3'},
    {property:'fontSize',canvas:'',public:'24px'}
  ]);
  assert.deepEqual(result.geometry[0].delta,{left:0,top:0,width:0,height:0});
});
test('public parity fails closed for ambiguous, malformed, or oversized DOM snapshots',()=>{
  assert.equal(compareRenderedNodeGeometry([parityNode('same'),parityNode('same')],[]).ok,false);
  assert.equal(compareRenderedNodeGeometry([parityNode('bad',0,0,-1,20)],[]).ok,false);
  assert.equal(compareRenderedNodeGeometry(Array.from({length:501},(_,i)=>parityNode(String(i))),[]).reason,'invalid-input');
  const missingStyle=parityNode('a');delete missingStyle.style;
  assert.equal(compareRenderedNodeGeometry([missingStyle],[parityNode('a')]).ok,false,'style measurements are required before reporting parity');
  const oversizedStyle=parityStyle();oversizedStyle.fontSize='x'.repeat(97);
  assert.equal(compareRenderedNodeGeometry([parityNode('a')],[parityNode('a',0,0,20,20,'block','relative',oversizedStyle)]).reason,'invalid-node-measurement');
  assert.equal(compareRenderedNodeGeometry([parityNode('a')],[parityNode('a',0,0,20,20,'grid')],{tolerance:Infinity}).geometry.length,1,'non-finite tolerance falls back to one CSS pixel');
});


test('authored heading inheritance is compared only inside the exact versioned root',()=>{
 const root={id:'root',type:'root',metadata:{editorRootVersion:1},style:{color:'#182335'}};
 const parent={id:'parent',type:'section',parentId:'root',style:{color:'#224466'}};
 const heading={id:'heading',type:'heading',parentId:'parent',responsive:{mobile:{color:'#aa0033'}}};
 const page={rootId:'root',nodes:{root,parent,heading}};
 assert.equal(authoredHeadingUsesInheritedPresentation(page,heading,'desktop'),true);
 assert.equal(hasAuthoredParityStyle(page,heading,'color','desktop'),true);assert.equal(hasAuthoredParityStyle(page,heading,'textShadow','desktop'),true);
 assert.equal(hasAuthoredParityStyle(page,heading,'fontFamily','desktop'),false);
 assert.equal(hasAuthoredParityStyle(page,heading,'color','mobile'),true);
 assert.equal(authoredHeadingUsesInheritedPresentation({...page,nodes:{...page.nodes,root:{...root,metadata:{}}}},heading),false,'legacy branded template unchanged');
 assert.equal(authoredHeadingUsesInheritedPresentation({...page,nodes:{...page.nodes,parent:{...parent,parentId:'parent'}}},heading),false,'inherited policy requires the actual root, not cycle');
 const mobileRoot={...root,style:{},responsive:{mobile:{color:'#182335'}}};
 const mobilePage={...page,nodes:{...page.nodes,root:mobileRoot,parent:{...parent,style:{}}}};
 assert.equal(authoredHeadingUsesInheritedPresentation(mobilePage,heading,'desktop'),true,'modern authored root has a real shared default foreground without stored style');
 const legacyPage={...mobilePage,nodes:{...mobilePage.nodes,root:{...mobileRoot,metadata:{rootStyleVersion:1}}}};
 assert.equal(authoredHeadingUsesInheritedPresentation(legacyPage,heading,'desktop'),false,'legacy root with no explicit foreground retains old presentation');
 assert.equal(authoredHeadingUsesInheritedPresentation(legacyPage,heading,'mobile'),true,'legacy explicit mobile foreground remains honored');
 assert.equal(authoredHeadingUsesInheritedPresentation(mobilePage,{...heading,parentId:'missing'},'desktop'),false,'detached modern heading remains outside contract');
 assert.equal(authoredHeadingUsesInheritedPresentation(mobilePage,heading,'mobile'),true);
});
