import {normalizePageViewTransition} from '../../public/editor-v2/core/page-view-transition.js';
const PUBLIC_SCOPE=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export function publishedCreatorTransitionHead(value:unknown,scope:string,hasNavigation:boolean,draft:boolean):string{
 if(draft||!hasNavigation||typeof scope!=='string'||scope.length>48||!PUBLIC_SCOPE.test(scope))return '';
 try{if(normalizePageViewTransition(value)!=='nav-fade')return '';}catch{return '';}
 return `<meta name="creator-page-transition-scope" content="${scope}"><style>@view-transition{navigation:auto}:root{view-transition-name:none}#creator-published-menu{view-transition-name:creator-public-nav}::view-transition-old(creator-public-nav),::view-transition-new(creator-public-nav){animation-duration:180ms;animation-timing-function:ease-in-out}@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}#creator-published-menu{view-transition-name:none}}</style><script src="/assets/page-view-transition.js?v=20261225-creator-transition-v1"></script>`;
}
