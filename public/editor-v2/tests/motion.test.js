import {defaultMotionKeyframes,motionAnimationFrames} from '../core/motion-keyframes.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {getElementInspectorContract} from '../core/capability-matrix.js?v=20261205-studio-tools-v1';
import {getProperty} from '../core/property-registry.js?v=20261205-studio-tools-v1';
import {normalizeInspectorValue} from '../core/property-values.js?v=20261205-studio-tools-v1';
import {STYLE_MAP} from '../core/canvas-engine.js?v=20261205-studio-tools-v1';
import {isAllowlistedMotionStyle,MOTION_STYLE_OPTIONS,MOTION_STYLE_LABELS,MOTION_TRIGGER_OPTIONS,motionTriggerForStyle,isTextRevealName,isSvgVectorName} from '../core/motion-style.js';
import {readFileSync} from 'node:fs';
import {NODE_TYPES} from '../core/schema.js';
import {MOTION_CAPABILITY_TYPES,getMotionCapability,isMotionEntryAllowed,isMotionTriggerAllowed,isMotionTrackAllowed} from '../core/motion-capabilities.js';
import {MOTION_KEYFRAME_TRIGGERS,MOTION_KEYFRAME_TRACKS,isClickMotionNode,isHoverMotionNode,isHorizontalMotionNode,isStickyMotionNode,isDepthMotionNode,isOriginMotionNode,isDecorationMotionNode} from '../core/motion-keyframes.js';
import {validateDesignControlStyles} from '../core/inspector-style-contract.js';

test('EDT-040 motion capability manifest covers every Page Model node and fails closed for unknown types',()=>{
  assert.deepEqual([...MOTION_CAPABILITY_TYPES].sort(),[...Object.values(NODE_TYPES)].sort());
  for(const type of Object.values(NODE_TYPES)){
    const capability=getMotionCapability(type);
    assert.equal(capability.status,'PARTIAL',type);
    assert.equal(capability.reducedMotion.mode,'static',type);
    assert.equal(capability.reducedMotion.fallback,'retain-semantic-content',type);
    assert.equal(capability.unsupportedFallback,'retain-semantic-content',type);
    assert.ok(capability.entryNames.includes('none'),`${type}: no-motion baseline`);
    assert.ok(Object.isFrozen(capability)&&Object.isFrozen(capability.entryNames)&&Object.isFrozen(capability.timelineTriggers),type);
    for(const name of MOTION_STYLE_OPTIONS.animationName)assert.equal(isMotionEntryAllowed(type,name),capability.entryNames.includes(name),`${type}/${name}`);
    for(const trigger of MOTION_KEYFRAME_TRIGGERS)assert.equal(isMotionTriggerAllowed(type,trigger),capability.timelineTriggers.includes(trigger),`${type}/${trigger}`);
    const node={type};
    assert.equal(isMotionTriggerAllowed(type,'on-click'),isClickMotionNode(node),`${type}: click trigger capability`);
    assert.equal(isMotionTriggerAllowed(type,'on-hover'),isHoverMotionNode(node),`${type}: hover trigger capability`);
    assert.equal(isMotionTriggerAllowed(type,'horizontal-progress'),isHorizontalMotionNode(node),`${type}: horizontal trigger capability`);
    assert.equal(isMotionTriggerAllowed(type,'sticky-release'),isStickyMotionNode(node),`${type}: sticky trigger capability`);
    const capabilityNode=type==='spacer'?{...node,metadata:{spacerVersion:1},children:[]}:node;
    const decorationKinds=['blur','glow','color','gradient'].filter(kind=>isDecorationMotionNode(capabilityNode,kind));
    const expectedTracks=[...MOTION_KEYFRAME_TRACKS.map(track=>track.key),...(isDepthMotionNode(node)?['tilt']:[]),...(decorationKinds.length?['strength']:[])];
    assert.deepEqual(capability.timelineTracks,expectedTracks,`${type}: supported timeline properties`);
    assert.deepEqual(capability.extensions,{origin:isOriginMotionNode(node),depth:isDepthMotionNode(node),decorationKinds},`${type}: typed motion extensions`);
    assert.equal(isMotionTrackAllowed(type,'tilt'),isDepthMotionNode(node),`${type}: depth track`);
    assert.equal(isMotionTrackAllowed(type,'strength'),decorationKinds.length>0,`${type}: some decoration track`);
    for(const kind of ['blur','glow','color','gradient'])assert.equal(isMotionTrackAllowed(type,'strength',kind),isDecorationMotionNode(capabilityNode,kind),`${type}: ${kind} track`);
    assert.equal(isMotionTrackAllowed(type,'position'),false,`${type}: arbitrary CSS property is unavailable`);
    assert.ok(Object.isFrozen(capability.timelineTracks)&&Object.isFrozen(capability.extensions)&&Object.isFrozen(capability.extensions.decorationKinds),type);
  }
  assert.equal(getMotionCapability('unknown').status,'UNAVAILABLE');
  assert.equal(isMotionEntryAllowed('unknown','sanci-entry-fade'),false);
  assert.equal(isMotionTriggerAllowed('unknown','on-load'),false);
  assert.equal(isMotionTrackAllowed('unknown','opacity'),false);
  assert.equal(isMotionTrackAllowed({type:'spacer',metadata:{},children:[]},'strength','gradient'),false,'a plain spacer is not a versioned gradient surface');
  assert.equal(isMotionTrackAllowed({type:'spacer',metadata:{spacerVersion:1},children:[]},'strength','gradient'),true,'a versioned empty spacer admits its gradient property');
  assert.equal(isMotionTrackAllowed({type:'spacer',metadata:{spacerVersion:1},children:[{type:'text'}]},'strength','color'),false,'a nonempty spacer cannot animate its contents through the background track');
  assert.ok(getMotionCapability('text').entryNames.includes('sanci-entry-word-reveal'));
  assert.ok(!getMotionCapability('button').entryNames.includes('sanci-entry-word-reveal'));
  assert.ok(getMotionCapability('icon').entryNames.includes('sanci-entry-svg-draw'));
  assert.ok(!getMotionCapability('image').entryNames.includes('sanci-entry-svg-draw'));
});

test('EDT-040 shared motion capability keeps empty styles valid and rejects cross-type effects',()=>{
  assert.equal(validateDesignControlStyles({type:'button',style:{color:'#123456'}}),true);
  assert.equal(validateDesignControlStyles({type:'heading',style:{animationName:'sanci-entry-word-reveal'}}),true);
  assert.equal(validateDesignControlStyles({type:'button',style:{animationName:'sanci-entry-word-reveal'}}),false);
  assert.equal(validateDesignControlStyles({type:'image',style:{animationName:'sanci-entry-svg-draw'}}),false);
  assert.equal(validateDesignControlStyles({type:'icon',style:{animationName:'sanci-entry-svg-draw'}}),true);
  assert.equal(validateDesignControlStyles({type:'button',style:{animationName:'sanci-entry-evil'}}),true,'unknown legacy input stays repairable in a draft and is not interpreted as an effect');
});

test('EDT-040 motion Inspector is allowlisted, responsive, and mapped to real CSS properties',()=>{
  const expected={
    'motion.entry':['animationName',['none',...['fade','rise','scale','drop','left','right','shrink','tilt','focus','flip','mask','fold','pulse','bounce','wiggle','nudge','word-reveal','character-reveal','line-reveal','svg-draw','svg-morph','svg-arc','svg-orbit'].map(name=>'sanci-entry-'+name)]],
    'motion.duration':['animationDuration',['120ms','180ms','280ms','420ms','600ms','800ms']],
    'motion.delay':['animationDelay',['0ms','80ms','120ms','240ms','400ms','600ms','800ms','1000ms']],
    'motion.easing':['animationTimingFunction',['ease-out','cubic-bezier(0.22,1,0.36,1)','ease','ease-in-out','linear','cubic-bezier(0.4,0,0.2,1)']],
    'animation.transition':['transition',['none','all 180ms ease','all 300ms ease','color 180ms ease-out, background-color 180ms ease-out, border-color 180ms ease-out','opacity 240ms ease-out','rotate 240ms ease-out, scale 240ms ease-out, translate 240ms ease-out, opacity 240ms ease-out','box-shadow 180ms ease-out']]
  };
  for(const [id,[key,options]] of Object.entries(expected)){
    const property=getProperty(id);
    assert.ok(property,id);
    assert.equal(property.key,key);
    assert.equal(property.group,'animation');
    assert.equal(property.responsive,true);
    assert.equal(property.command,'responsive.set');
    if(id==='motion.entry')assert.equal(property.defaultValue,'none');
    if(id==='motion.duration')assert.equal(property.defaultValue,'280ms');
    if(id==='motion.delay')assert.equal(property.defaultValue,'0ms');
    if(id==='motion.easing')assert.equal(property.defaultValue,'ease-out');
    assert.deepEqual(property.options,options,id);
    assert.deepEqual(MOTION_STYLE_OPTIONS[key],options,`${id} shares the renderer allowlist`);
    assert.deepEqual(Object.keys(MOTION_STYLE_LABELS[key]),options,`${id} has a localized label for every value`);
    assert.ok(Object.isFrozen(MOTION_STYLE_OPTIONS[key])&&Object.isFrozen(MOTION_STYLE_LABELS[key]));
    for(const option of options){
      assert.equal(normalizeInspectorValue(property,option),option);
      assert.equal(isAllowlistedMotionStyle(key,option),true);
      assert.equal(property.optionLabels[option],MOTION_STYLE_LABELS[key][option]);
    }
    assert.ok(Object.hasOwn(STYLE_MAP,key),`${id} reaches Canvas/public CSS`);
    assert.ok(getElementInspectorContract('heading').fields.some(field=>field.id===id),`${id} is visible in the Inspector`);
    for(const unsafe of ['javascript:alert(1)','sanci-entry-custom','infinite','url(https://evil.example)']){
      assert.throws(()=>normalizeInspectorValue(property,unsafe),undefined,`${id} rejects ${unsafe}`);
      assert.equal(isAllowlistedMotionStyle(key,unsafe),false);
    }
  }
  const trigger=getProperty('motion.trigger');
  assert.ok(trigger);
  assert.equal(trigger.key,'motionTrigger');
  assert.equal(trigger.group,'animation');
  assert.equal(trigger.responsive,true);
  assert.equal(trigger.command,'responsive.set');
  assert.equal(trigger.defaultValue,'on-load');
  assert.deepEqual(trigger.options,MOTION_TRIGGER_OPTIONS);
  assert.deepEqual(trigger.optionLabels,{'on-load':'Betöltéskor','in-view':'Láthatóvá váláskor'});
  assert.ok(getElementInspectorContract('heading').fields.some(field=>field.id==='motion.trigger'));
  assert.equal(normalizeInspectorValue(trigger,'in-view'),'in-view');
  assert.throws(()=>normalizeInspectorValue(trigger,'in-view;display:none'));
  assert.equal(motionTriggerForStyle({motionTrigger:'on-load',animationName:'sanci-entry-rise'}),'');
  assert.equal(motionTriggerForStyle({motionTrigger:'in-view',animationName:'none'}),'');
  assert.equal(motionTriggerForStyle({motionTrigger:'in-view',animationName:'sanci-entry-rise'}),'in-view');
  assert.equal(motionTriggerForStyle({motionTrigger:'in-view',animationName:'sanci-entry-rise;display:none'}),'');
});

test('EDT-040 public and Editor motion CSS is finite and reduced-motion safe',()=>{
  const css=readFileSync(new URL('../editor-motion.css',import.meta.url),'utf8');
  const names=[...css.matchAll(/@keyframes (sanci-entry-[\w-]+)\s*\{/g)].map(match=>match[1]);
  assert.deepEqual(names,MOTION_STYLE_OPTIONS.animationName.slice(1).filter(name=>!isTextRevealName(name)&&!isSvgVectorName(name)),'all CSS motion presets have real keyframes; segmented text uses the native WAAPI controller');
  assert.match(css,/animation-iteration-count:\s*1/);
  assert.match(css,/animation-fill-mode:\s*both/);
  assert.match(css,/animation-duration:\s*280ms/);
  assert.match(css,/animation-timing-function:\s*ease-out/);
  assert.match(css,/@supports\s*\(animation-timeline:\s*view\(\)\)\s*and\s*\(animation-range:\s*entry 0% entry 100%\)/);
  assert.match(css,/data-motion-trigger="in-view"[^\{]*\{\s*animation-timeline:\s*view\(\);\s*animation-range:\s*entry 0% entry 100%;/);
  assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css,/animation:\s*none\s*!important/);
  assert.doesNotMatch(css,/opacity:\s*1\s*!important|transform:\s*none\s*!important|to\s*\{[^}]*opacity:/,'entrance and reduced motion preserve underlying authored styles');
  assert.match(css,/animation-delay:\s*0ms\s*!important/);
  assert.match(css,/\.node\[data-motion-authoring\]:not\(\[data-motion-preview="playing"\]\)\s*\{\s*animation-name:\s*none\s*!important/);
  assert.match(css,/data-motion-preview="playing"[^\{]*\{\s*animation-timeline:\s*auto\s*!important;\s*animation-range:\s*normal\s*!important;/);
  assert.match(css,/\.visual-editor-node\[style\*="sanci-entry-"\]:focus-within\s*\{\s*animation:\s*none\s*!important/);
  assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*transition:\s*none\s*!important/);
  assert.doesNotMatch(css,/animation-iteration-count:\s*infinite|animation-duration:\s*[^;]+s\s*!important/i);
  assert.equal(isAllowlistedMotionStyle('animationName','sanci-entry-rise'),true);
  assert.equal(isAllowlistedMotionStyle('animationName','sanci-entry-custom'),false);
  assert.equal(isAllowlistedMotionStyle('animationDuration','800ms'),true);
  assert.equal(isAllowlistedMotionStyle('animationDuration','900ms'),false);
  assert.equal(isAllowlistedMotionStyle('animationDelay','1000ms'),true);
  assert.equal(isAllowlistedMotionStyle('animationDelay','1001ms'),false);
  assert.equal(isAllowlistedMotionStyle('transition','all 42s linear'),false);
  assert.equal(isAllowlistedMotionStyle('transition','opacity 240ms ease-out'),true);
  assert.equal(isAllowlistedMotionStyle('animationDelay','240ms'),true);
  assert.equal(isAllowlistedMotionStyle('animationDelay','12s'),false);
  assert.equal(isAllowlistedMotionStyle('animationTimingFunction','steps(9,end)'),false);
});

test('EDT-040 text reveal is bounded plain native text, grapheme-safe, typed and dormant under custom keyframes',async()=>{
 const {textRevealPlan,TEXT_REVEAL_LIMITS}=await import('../core/text-reveal.js');
 const {listProperties}=await import('../core/property-registry.js');
 const {validateInspectorStyleContract}=await import('../core/inspector-style-contract.js');
 const node={type:'heading',props:{text:'Árvíz  a\u0301 👩‍👩‍👧‍👦'},children:[],metadata:{contentVersion:1}},style={animationName:'sanci-entry-word-reveal',animationDuration:'420ms',animationDelay:'120ms',animationTimingFunction:'linear'};
 const words=textRevealPlan(node,style,null);assert.deepEqual(words.pieces,['Árvíz','  ','a\u0301',' ','👩‍👩‍👧‍👦']);assert.equal(words.count,3);assert.equal(words.duration,420);assert.equal(words.delay,120);
 const chars=textRevealPlan(node,{...style,animationName:'sanci-entry-character-reveal',motionTrigger:'in-view'},null);
 assert.ok(chars.pieces.includes('a\u0301'));assert.ok(chars.pieces.includes('👩‍👩‍👧‍👦'));assert.equal(chars.delay,0);assert.equal(chars.pieces.join(''),node.props.text);
 const lines=textRevealPlan(node,{...style,animationName:'sanci-entry-line-reveal'},null);assert.equal(lines.mode,'line');assert.deepEqual(lines.pieces,words.pieces);
 for(const bad of [{...node,type:'richtext'},{...node,type:'button'},{...node,children:['x']},{...node,props:{text:'x'.repeat(TEXT_REVEAL_LIMITS.maxTextLength+1)}},{...node,accessibility:{decorative:true}}])assert.equal(textRevealPlan(bad,style,null),null);
 assert.equal(textRevealPlan(node,style,{frames:[]}),null);assert.equal(textRevealPlan(node,{...style,animationName:'evil()'},null),null);
 const entry=type=>listProperties({nodeType:type}).find(p=>p.id==='motion.entry');
 assert.ok(entry('heading').options.includes(style.animationName));assert.ok(!entry('button').options.includes(style.animationName));
 assert.equal(validateInspectorStyleContract({...node,style}),true);
 assert.equal(validateInspectorStyleContract({...node,type:'button',style}),false);
});


test('native SVG draw accepts only local outline icon paths and typed finite motion',async()=>{
 const {svgDrawPlan}=await import('../core/svg-line-draw.js'),{listProperties}=await import('../core/property-registry.js'),{validateInspectorStyleContract}=await import('../core/inspector-style-contract.js');
 const icon={type:'icon',props:{icon:'heart',iconVariant:'outline'}},style={animationName:'sanci-entry-svg-draw',animationDuration:'420ms',animationDelay:'120ms',animationTimingFunction:'linear'};
 const plan=svgDrawPlan(icon,style,null);assert.equal(plan.count,1);assert.equal(plan.duration,420);assert.equal(plan.delay,120);
 assert.equal(svgDrawPlan({...icon,props:{...icon.props,iconAssetId:'asset'}},style,null),null);assert.equal(svgDrawPlan({...icon,props:{...icon.props,iconVariant:'glyph'}},style,null),null);assert.equal(svgDrawPlan({...icon,type:'button'},style,null),null);assert.equal(svgDrawPlan(icon,style,{frames:[]}),null);
 const entry=type=>listProperties({nodeType:type}).find(p=>p.id==='motion.entry');assert.ok(entry('icon').options.includes(style.animationName));assert.ok(!entry('button').options.includes(style.animationName));assert.equal(validateInspectorStyleContract({...icon,style}),true);assert.equal(validateInspectorStyleContract({...icon,type:'button',style}),false);
});

test('SVG morph is a finite typed preset only for the four matching local path pairs',async()=>{
 const {svgDrawPlan}=await import('../core/svg-line-draw.js'),{outlineIconMorphPair}=await import('../core/outline-icon.js'),{validateInspectorStyleContract}=await import('../core/inspector-style-contract.js');
 const style={animationName:'sanci-entry-svg-morph',animationDuration:'420ms'},icon={type:'icon',props:{icon:'heart',iconVariant:'outline'}};
 for(const id of ['heart','star','check','play']){const pair=outlineIconMorphPair(id);assert.ok(pair && pair.from!==pair.to);assert.deepEqual(svgDrawPlan({...icon,props:{...icon.props,icon:id}},style,null).morph,pair);}
 for(const id of ['calendar','mail','__proto__','M 0 0 L 10 10'])assert.equal(svgDrawPlan({...icon,props:{...icon.props,icon:id}},style,null),null);
 assert.equal(svgDrawPlan({...icon,props:{...icon.props,iconAssetId:'asset'}},style,null),null);assert.equal(svgDrawPlan({...icon,props:{...icon.props,iconVariant:'glyph'}},style,null),null);
 assert.equal(validateInspectorStyleContract({...icon,style}),true);assert.equal(validateInspectorStyleContract({...icon,type:'heading',style}),false);
});

test('native SVG travel selects only bounded original curve IDs and local outline icon surface',async()=>{
 const {svgDrawPlan}=await import('../core/svg-line-draw.js'),{validateInspectorStyleContract}=await import('../core/inspector-style-contract.js');
 const icon={type:'icon',props:{icon:'star',iconVariant:'outline'}};
 for(const animationName of ['sanci-entry-svg-arc','sanci-entry-svg-orbit']){
  const style={animationName,animationDuration:'420ms'};const plan=svgDrawPlan(icon,style,null);assert.equal(plan.travel,animationName);assert.equal(plan.morph,null);assert.equal(validateInspectorStyleContract({...icon,style}),true);
  assert.equal(svgDrawPlan({...icon,props:{...icon.props,iconAssetId:'asset'}},style,null),null);assert.equal(svgDrawPlan({...icon,type:'heading'},style,null),null);assert.equal(svgDrawPlan(icon,style,{frames:[]}),null);
 }
 assert.equal(svgDrawPlan(icon,{animationName:'M 0 0 C 10 5 5 20 0 0'},null),null);
});

test('site gentle intensity halves typed native amplitude without mutating timing or underlying baseline',()=>{
 const timeline=defaultMotionKeyframes();timeline.frames[0].x=-16;timeline.frames[0].rotate=-4;timeline.frames[0].scale=.8;
 const before=structuredClone(timeline),frames=motionAnimationFrames(timeline,{opacity:.8,transform:'matrix(1, 0, 0, 1, 2, 3)',intensity:.5});
 assert.equal(frames[0].opacity,.8*.7);assert.equal(frames[0].transform,'matrix(1, 0, 0, 1, 2, 3) translate(-8px, 6px) rotate(-2deg) scale(0.9)');
 assert.equal(frames.at(-1).transform,'matrix(1, 0, 0, 1, 2, 3) translate(0px, 0px) rotate(0deg) scale(1)');assert.deepEqual(timeline,before);
});
