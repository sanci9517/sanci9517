type StyledNode={style?:{backgroundColor?:unknown;color?:unknown};children?:string[]};
type MenuDocument={rootId?:string;nodes?:Record<string,StyledNode>};

function channel(hex:string,offset:number){
 const v=parseInt(hex.slice(offset,offset+2),16)/255;
 return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
}

function luminance(hex:string){
 return .2126*channel(hex,1)+.7152*channel(hex,3)+.0722*channel(hex,5);
}

const hex=(value:unknown):value is string=>typeof value==='string'&&/^#[a-f0-9]{6}$/iu.test(value);

// Use only high-contrast, authored, published color tokens. Walk the first
// single-child wrappers so a detached authored landing block also works.
function navigationPalette(document:MenuDocument){
 let id=document.rootId;
 for(let depth=0;id&&depth<6;depth++){
  const node=document.nodes&&Object.hasOwn(document.nodes,id)?document.nodes[id]:undefined;
  const background=node?.style?.backgroundColor,ink=node?.style?.color;
  if(hex(background)&&hex(ink)){
   const a=luminance(background),b=luminance(ink);
   if((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=5)return {background,ink};
  }
  id=node?.children?.length===1?node.children[0]:undefined;
 }
 return {background:'#141118',ink:'#F9EAF3'};
}

export function creatorMenuPresentation(document:MenuDocument){
 const {background,ink}=navigationPalette(document);
 // An already-authored, readable saturated token supplies the creator accent.
 // Only six-digit colors can be interpolated into the stylesheet.
 const accent=Object.values(document.nodes||{}).slice(0,100).map(node=>node?.style?.color)
   .find((color):color is string=>{
    if(!hex(color))return false;
    const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    return Math.max(...rgb)-Math.min(...rgb)>=105&&luminance(color)>=.25;
   })||ink;
 return `<style id="creator-published-menu-style">
body[data-creator-snapshot]{--creator-theme-accent:${accent};--creator-theme-bg:${background};--creator-theme-ink:${ink}}
#creator-published-menu{--creator-nav-bg:${background};--creator-nav-ink:${ink};position:relative;z-index:4;box-sizing:border-box;width:100%;padding:10px clamp(12px,4vw,36px);color:var(--creator-nav-ink);background:var(--creator-nav-bg);border-bottom:1px solid color-mix(in srgb,var(--creator-nav-ink) 24%,transparent);font:700 14px/1.35 system-ui,sans-serif}
#creator-published-menu ul{list-style:none;padding:0;margin:0}
#creator-published-menu>ul{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;max-width:1180px;margin:0 auto}
#creator-published-menu li{display:flex;align-items:center;position:relative;min-width:0;max-width:100%}
#creator-published-menu a,#creator-published-menu summary{color:inherit;min-height:44px;display:inline-flex;align-items:center;box-sizing:border-box;overflow-wrap:anywhere;border-radius:12px;text-decoration:none}
#creator-published-menu a{padding:7px 14px}
#creator-published-menu summary{justify-content:center;list-style:none;min-width:44px;cursor:pointer;margin-inline-start:2px;background:color-mix(in srgb,var(--creator-nav-ink) 9%,transparent)}
#creator-published-menu summary::-webkit-details-marker{display:none}
#creator-published-menu summary span{font-size:20px;line-height:1}
#creator-published-menu details[open]>summary span{transform:rotate(180deg)}
#creator-published-menu a:hover,#creator-published-menu [aria-current="page"],#creator-published-menu summary:hover{background:color-mix(in srgb,var(--creator-nav-ink) 16%,transparent)}
#creator-published-menu a:focus-visible,#creator-published-menu summary:focus-visible{outline:2px solid currentColor;outline-offset:2px}
#creator-published-menu details>ul{padding:6px;border:1px solid color-mix(in srgb,var(--creator-nav-ink) 32%,transparent);border-radius:14px;background:var(--creator-nav-bg)}
#creator-published-menu>ul>li>details>ul{position:absolute;inset-block-start:calc(100% + 5px);inset-inline-end:0;z-index:2;width:max-content;min-width:164px;max-width:min(320px,calc(100vw - 28px));box-shadow:0 12px 32px #0006}
#creator-published-menu details li{flex-wrap:wrap;gap:2px}
#creator-published-menu details li>a{flex:1}
#creator-published-menu details details>ul{position:relative;width:100%;box-sizing:border-box}
#creator-published-menu .creator-menu-toggle{display:none;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 12px;color:inherit;background:color-mix(in srgb,var(--creator-nav-ink) 9%,transparent);border:1px solid color-mix(in srgb,var(--creator-nav-ink) 24%,transparent);border-radius:11px;font:inherit;cursor:pointer}
#creator-published-menu .creator-menu-toggle:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(min-width:701px){
 #creator-published-menu>ul{justify-content:flex-end}
 #creator-published-menu>ul>li:first-child{margin-inline-end:auto}
 #creator-published-menu>ul>li:first-child>a{padding-inline:10px;font-weight:850;letter-spacing:.04em}
}
@media(max-width:700px){
 #creator-published-menu{padding:8px 10px}
 #creator-published-menu>ul{justify-content:flex-start;gap:4px}
 #creator-published-menu>ul>li{position:static}
 #creator-published-menu>ul>li>details>ul{inset-inline-end:10px;inset-block-start:calc(100% + 2px)}
 #creator-published-menu a{padding:5px 10px}
 #creator-published-menu[data-creator-menu-enhanced]{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:4px}
 #creator-published-menu[data-creator-menu-enhanced]>ul{grid-area:1/1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:4px;width:100%}
 #creator-published-menu[data-creator-menu-enhanced]>ul>li:first-child{grid-column:1/-1}
 #creator-published-menu[data-creator-menu-enhanced]>ul>li:has(details){grid-column:1/-1}
 #creator-published-menu[data-creator-menu-enhanced] .creator-menu-toggle:not([hidden]){display:inline-flex;grid-area:1/2}
 #creator-published-menu[data-compact="closed"]>ul>li:not(:first-child){display:none}
 #creator-published-menu[data-creator-menu-enhanced] li:has(>details)>a{flex:1}
 #creator-published-menu[data-creator-menu-enhanced] li>details{display:contents}
 #creator-published-menu[data-creator-menu-enhanced]>ul>li>details>ul{position:static;width:100%;max-width:none;min-width:0;box-sizing:border-box;box-shadow:none}
 #creator-published-menu[data-creator-menu-enhanced]>ul>li:has(>details){flex-wrap:wrap}
}
@media(prefers-reduced-motion:no-preference){
 @keyframes creator-nav-appear{from{opacity:.55;transform:translateY(-3px)}to{opacity:1;transform:none}}
 #creator-published-menu a,#creator-published-menu summary,#creator-published-menu .creator-menu-toggle{transition:background-color .16s ease,color .16s ease}
 #creator-published-menu details[open]>ul,#creator-published-menu[data-compact="open"]>ul>li:not(:first-child){animation:creator-nav-appear .16s ease-out both}
}
#creator-published-menu[data-directory-layout]{padding:0 clamp(12px,3.3vw,44px);--creator-nav-accent:color-mix(in srgb,var(--creator-theme-accent) 76%,white);--creator-nav-rule:color-mix(in srgb,var(--creator-nav-ink) 25%,transparent);background:var(--creator-nav-bg)}
.creator-nav-frame{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px;max-width:1180px;min-height:62px;margin:auto}
#creator-published-menu .creator-nav-brand{justify-self:start;min-width:0;padding-inline:0;color:var(--creator-nav-ink);font-weight:850;font-size:clamp(15px,2.4vw,20px);letter-spacing:.045em}
#creator-published-menu .creator-nav-quick,#creator-published-menu .creator-nav-tools{display:flex;align-items:center;justify-content:flex-end;gap:6px}
#creator-published-menu[data-directory-layout] :is(a,summary){gap:8px;border:1px solid transparent;border-radius:8px;padding:0 12px}
#creator-published-menu[data-directory-layout] :is(.creator-nav-quick,.creator-nav-tools) a:not(.creator-nav-accent)[aria-current]{background:color-mix(in srgb,var(--creator-nav-ink) 13%,transparent);border-color:var(--creator-nav-rule)}
#creator-published-menu[data-directory-layout] .creator-nav-accent{background:var(--creator-nav-accent);color:#220e1b;font-weight:850}
#creator-published-menu[data-directory-layout] .creator-nav-accent:is(:hover,[aria-current]){background:color-mix(in srgb,var(--creator-nav-accent) 72%,white)}
#creator-published-menu .creator-nav-tools>.creator-nav-mobile{display:none}
#creator-published-menu .creator-nav-more>summary{margin:0;border-color:var(--creator-nav-rule)}
.creator-nav-icon{width:17px;height:17px;flex:none}
.creator-nav-toggle-icon{width:15px;display:grid;gap:4px}
.creator-nav-toggle-icon i{display:block;width:100%;height:2px;background:currentColor;border-radius:1px}
.creator-nav-more[open] i:first-child{transform:translateY(3px) rotate(45deg)}
.creator-nav-more[open] i:last-child{transform:translateY(-3px) rotate(-45deg)}
.creator-nav-tools{position:relative}
#creator-nav-directory{position:absolute;top:calc(100% + 9px);right:0;width:min(360px,calc(100vw - 24px));padding:6px;max-height:min(65vh,430px);overflow:auto;overscroll-behavior:contain;border:1px solid var(--creator-nav-rule);border-radius:13px;background:var(--creator-nav-bg);box-shadow:0 18px 50px #0009;box-sizing:border-box}
#creator-nav-directory ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
#creator-nav-directory li:last-child:nth-child(odd){grid-column:1/-1}
#creator-nav-directory li>a{width:100%;overflow-wrap:anywhere}
#creator-published-menu .creator-nav-more:has([aria-current])>summary{border-color:var(--creator-nav-accent)}
@media(max-width:1000px){
 .creator-nav-frame{grid-template-columns:minmax(0,1fr) auto;min-height:54px;gap:4px}
 #creator-published-menu .creator-nav-quick{display:none}
 #creator-published-menu .creator-nav-tools>.creator-nav-mobile{display:inline-flex}
 #creator-published-menu[data-directory-layout] :is(a,summary){gap:5px;padding-inline:8px}
 #creator-published-menu[data-directory-layout] .creator-nav-brand{padding-inline:0}
}
@media(max-width:425px){#creator-published-menu .creator-nav-mobile svg{display:none}}
#creator-published-menu[data-directory-layout]~main .visual-schedule{--agenda-accent:color-mix(in srgb,var(--creator-theme-accent) 76%,white);--agenda-panel:color-mix(in srgb,var(--creator-theme-bg) 91%,var(--creator-theme-accent));--agenda-border:color-mix(in srgb,var(--creator-theme-bg) 56%,var(--creator-theme-accent));background:var(--creator-theme-bg);color:var(--creator-theme-ink);width:100%;max-width:1180px;margin:0 auto;border-radius:16px;box-shadow:none;padding:clamp(10px,2.4vw,25px)}
#creator-published-menu[data-directory-layout]~main .sanci-week-day{background:var(--agenda-panel);border-color:var(--agenda-border);min-height:100px}
#creator-published-menu[data-directory-layout]~main .sanci-week-day.is-today{border-color:var(--agenda-accent);box-shadow:inset 0 2px var(--agenda-accent)}
#creator-published-menu[data-directory-layout]~main .sanci-week-calendar button{background:var(--agenda-panel);border-color:var(--agenda-border);color:inherit}
#creator-published-menu[data-directory-layout]~main .sanci-week-calendar button[aria-pressed=true]{color:#210919;background:var(--agenda-accent);border-color:var(--agenda-accent)}
#creator-published-menu[data-directory-layout]~main .sanci-week-calendar button:focus-visible{outline:2px solid var(--agenda-accent);outline-offset:2px}
@media(max-width:600px){
 #creator-published-menu[data-directory-layout]~main .sanci-week-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
 #creator-published-menu[data-directory-layout]~main .sanci-week-day{padding:7px;min-height:55px}
 #creator-published-menu[data-directory-layout]~main .sanci-week-day-header{display:grid;gap:2px;justify-content:center;text-align:center;padding:0;border:0}
 #creator-published-menu[data-directory-layout]~main .sanci-week-day-header strong{font-size:15px}
 #creator-published-menu[data-directory-layout]~main .sanci-week-day-empty{display:none}
}
@media(prefers-reduced-motion:no-preference){
 .creator-nav-more[open]>nav{animation:creator-nav-appear .16s ease-out both}
 .creator-nav-toggle-icon i{transition:transform .16s ease}
}
</style>`;
}
