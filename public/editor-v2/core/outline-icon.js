// Original simple outline geometry for the existing generic icon catalog.
// This is not a third-party icon pack or a platform mark. All path data is
// code-owned and fixed; an authored icon ID never becomes SVG markup.
const paths=Object.freeze({
 star:['M12 2.8 14.8 8.8 21.4 9.6 16.5 14.1 17.8 20.8 12 17.4 6.2 20.8 7.5 14.1 2.6 9.6 9.2 8.8Z'],
 heart:['M12 20.5 4.7 13.4C-.1 8.6 6.5 2.9 12 8.4 17.5 2.9 24.1 8.6 19.3 13.4Z'],
 check:['M4.6 12.2 9.2 16.8 19.6 6.4'],
 bolt:['M13.5 2 5 13h6l-.6 9L19 10h-6Z'],
 sparkles:['M12 3 14.4 9.6 21 12 14.4 14.4 12 21 9.6 14.4 3 12 9.6 9.6Z','M4 3v4M2 5h4M20 17v4M18 19h4'],
 trophy:['M7 3.5h10v8a5 5 0 0 1-10 0Z','M7 6H3v2.5a4 4 0 0 0 4 4M17 6h4v2.5a4 4 0 0 1-4 4M12 16.5v4M8 21h8'],
 play:['M7 4.5 19 12 7 19.5Z'],
 video:['M3 5.5h13v13H3Z','M16 9 21 6.5v11L16 15'],
 music:['M8 17V6l12-3v11','M8 17a3 2 0 1 1-6 0 3 2 0 1 1 6 0M20 14a3 2 0 1 1-6 0 3 2 0 1 1 6 0'],
 camera:['M3 7h5l1.5-3h5L16 7h5v13H3Z','M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7'],
 calendar:['M3.5 6h17v15h-17Z','M7 3v6M17 3v6M3.5 10h17M8 14h2M14 14h2M8 17h2M14 17h2'],
 chat:['M3.5 4.5h17v12h-9L6 21v-4.5H3.5Z','M7 9h10M7 12.5h6'],
 mail:['M3 5.5h18v13H3Z','M3 6l9 7 9-7'],
 link:['M9.5 14.5l5-5','M8.2 16.7l-1.6 1.6a3.5 3.5 0 0 1-5-5l4.7-4.7a3.5 3.5 0 0 1 5 .1M15.8 7.3l1.6-1.6a3.5 3.5 0 0 1 5 5l-4.7 4.7a3.5 3.5 0 0 1-5-.1'],
 globe:['M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 1 0 0-18.4','M3 12h18M12 3c-5.5 4.5-5.5 13.5 0 18M12 3c5.5 4.5 5.5 13.5 0 18'],
 user:['M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8','M4.5 21v-2a7.5 5 0 0 1 15 0v2Z'],
 arrow:['M3.5 12h16M13 5.5l6.5 6.5-6.5 6.5'],
 menu:['M4 6h16M4 12h16M4 18h16'],
 settings:['M12 3v2.3M12 18.7V21M3 12h2.3M18.7 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7','M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4'],
 search:['M10.5 3.5a7 7 0 1 0 0 14 7 7 0 1 0 0-14M15.5 15.5 21 21'],
 download:['M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4 17v4h16v-4'],
 upload:['M12 14.5v-11M7.5 8l4.5-4.5 4.5 4.5M4 17v4h16v-4'],
 location:['M12 2.5a7 7 0 0 1 7 7c0 4-7 12-7 12s-7-8-7-12a7 7 0 0 1 7-7Z','M12 6.5a3 3 0 1 0 0 6 3 3 0 1 0 0-6'],
 clock:['M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 1 0 0-18.4','M12 6.5v6l4 2']
});
// The four compatible source endpoints have the same command topology as
// their static destination. No authored path string is accepted.
const morphSources=Object.freeze({
 star:'M12 3 17.3 4.7 20.6 9.2 20.6 14.8 17.3 19.3 12 21 6.7 19.3 3.4 14.8 3.4 9.2 6.7 4.7Z',
 heart:'M12 20.5 4.7 13.4C-.1 8.6 6.5 3.5 12 3.5 17.5 3.5 24.1 8.6 19.3 13.4Z',
 check:'M4.6 12 12 12 19.6 12',
 play:'M4.5 8 19 12 4.5 16Z'
});
export function outlineIconMorphPair(id){
 if(typeof id!=='string'||!Object.hasOwn(morphSources,id)||!Object.hasOwn(paths,id)||paths[id].length!==1)return null;
 const from=morphSources[id],to=paths[id][0];
 // Compatible commands and coordinate counts are checked before any browser animation.
 const signature=value=>value.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)/gi)?.map(token=>/^[a-z]$/i.test(token)?token:'#').join('');
 return signature(from)===signature(to)?{from,to}:null;
}
export const OUTLINE_ICON_WEIGHTS=Object.freeze({'1':'Vékony · 1','1.5':'Finom · 1,5','2':'Normál · 2','2.5':'Erős · 2,5','3':'Vastag · 3'});
export function outlineIconPathCount(id){return typeof id==='string'&&Object.hasOwn(paths,id)?paths[id].length:0;}
export function renderOutlineIcon(id,weight){
 if(typeof id!=='string'||!Object.hasOwn(paths,id))return '';
 const width=typeof weight==='string'&&Object.hasOwn(OUTLINE_ICON_WEIGHTS,weight)?weight:'2';
 return `<svg class="creator-outline-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[id].map(d=>`<path pathLength="1" d="${d}"></path>`).join('')}</svg>`;
}
