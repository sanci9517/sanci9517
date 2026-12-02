/** Valid authored fixtures for previously planned node types.
 * Never use these sample URLs in production defaults. Provider embeds stay
 * click-to-load, so visual Inspector regressions make no third-party requests.
 */
export function capabilityFixtureProps(type) {
 const props={
   youtube:{source:'AAAAAAAAAAA'},
   twitch:{source:'fixture_channel'},
   vod:{source:'123456789'},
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
