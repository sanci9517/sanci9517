import { execute } from '../../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import { captureEditorBlock } from '../../../public/editor-v2/core/editor-blocks.js?v=20261205-public-parity-v1';

/** Valid authored fixtures for previously planned node types.
 * Never use these sample URLs in production defaults. Provider embeds stay
 * click-to-load, so visual Inspector regressions make no third-party requests.
 */
export function capabilityFixtureProps(type) {
 const props={
   lottie:{assetId:'11111111-1111-4111-8111-111111111111',ariaLabel:'Teszt vektor',playMode:'manual'},
   rive:{assetId:'22222222-2222-4222-8222-222222222222',stateMachine:'MainStateMachine',ariaLabel:'Teszt állapotgép',frameRatio:'square'},
   live:{channelLogin:'fixture_channel'},
   streamcount:{channelLogin:'fixture_channel'},
   followers:{channelLogin:'fixture_channel'},
   subs:{channelLogin:'fixture_channel'},
   youtube:{source:'AAAAAAAAAAA'},
   twitch:{source:'fixture_channel'},
   vod:{source:'123456789'},
   twitchchat:{channel:'sanci9517',title:'Twitch chat'},
   communitystate:{programKind:'game',title:'Közösségi állapot',showCount:true,showDeadline:true,showRules:true,showWinner:true},
   twitchfeed:{feedKind:'videos',title:'Korábbi adások',limit:'3',showThumbnail:true,showDate:true,showDuration:true,showViews:false},
   youtubefeed:{feedKind:'all',title:'YouTube feltöltések',limit:'3',showThumbnail:false,showDate:true},
   shorts:{source:'https://youtube.com/shorts/BBBBBBBBBBB'},
   iframe:{embedProvider:'vimeo',source:'12345678'},
   tiktok:{source:'https://www.tiktok.com/@fixture_creator'},
   discord:{source:'https://discord.gg/exampleInvite'},
   support:{items:[{title:'Támogatási lehetőség',href:'/p/test'}]},
   community:{items:[{title:'Közösségi oldal',href:'/p/test'}]},
   sponsor:{items:[{title:'Tesztpartner',href:'/p/test'}]},
   gamecard:{title:'Tesztjáték'},
   gamelist:{items:[{title:'Tesztjáték'}]},
   business:{href:'/p/test'},
   about:{description:'Teszt bemutatkozás'},
   'sanci-button':{href:'/p/test'}
 };
 return Object.hasOwn(props,type)?structuredClone(props[type]):{};
}


/** All broad capability tests must exercise the real insertion contract.
 * Detached blocks have children and markers assigned by their dedicated
 * commands; pretending they are empty element.add placeholders is invalid.
 * Clear template-only wrapper styles so generic Inspector reset tests see the
 * same unset property baseline as ordinary element.add fixtures.
 */
export function addCapabilityFixture(model,type,parentId,{authored=false}={}) {
 if(type==='component'){
  execute(model,{type:'block.insert',payload:{templateId:'creator-faq',parentId}});
 }else if(type==='custom'){
  model.document.siteId ||= 'fixture-site';
  execute(model,{type:'element.add',payload:{type:'text',name:'Saját blokk tartalma',parentId,authored:true,props:{text:'Teszt tartalom'}}});
  const sourceId=model.selection.primaryId;
  const snapshot=captureEditorBlock(model.document,sourceId);
  execute(model,{type:'element.delete',payload:{nodeId:sourceId}});
  execute(model,{type:'block.insert-custom',payload:{snapshot,parentId}});
 }else{
  execute(model,{type:'element.add',payload:{type,parentId,authored,props:capabilityFixtureProps(type)}});
  return model.selection.primaryId;
 }
 const nodeId=model.selection.primaryId;
 execute(model,{type:'element.update',payload:{nodeId,patch:{style:{},responsive:{desktop:{},tablet:{},mobile:{}}}}});
 return nodeId;
}
