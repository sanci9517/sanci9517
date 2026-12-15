import type {Env} from '../../types/env';
import {publicNavigationRoute} from '../public/navigation';
type Link={type:string;href:string;label:string;children:Link[]};
const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export async function renderCreatorFooter(env:Env,siteId:string,slug:string,pageSlug:string){
 const response=await publicNavigationRoute(env,siteId,slug,'footer');
 if(!response.ok)return '';
 const {data}=await response.json<{data:{items:Link[]}}>();
 let count=0;
 const walk=(items:Link[],depth=1):string=>{
  if(!Array.isArray(items)||depth>4)return '';
  const html=items.map(item=>{
   if(!item||++count>100||typeof item.href!=='string'||typeof item.label!=='string')return '';
   if(item.type==='page'){if(item.href!=='/'+slug&&!item.href.startsWith('/'+slug+'/'))return '';}
   else if(item.type==='external'){try{const u=new URL(item.href);if(u.protocol!=='https:'||u.username||u.password)return '';}catch{return '';}}
   else return '';
   const current=item.type==='page'&&item.href===('/'+slug+(pageSlug==='kezdolap'?'':'/'+pageSlug));
   return '<li><a href="'+esc(item.href)+'"'+(current?' aria-current="page"':'')+(item.type==='external'?' rel="noopener noreferrer"':'')+'>'+esc(item.label)+'</a>'+walk(item.children,depth+1)+'</li>';
  }).join('');
  return html?'<ul>'+html+'</ul>':'';
 };
 const links=walk(data.items);
 return links?'<footer id="creator-published-footer" style="padding:24px clamp(12px,4vw,36px);background:var(--creator-theme-bg,#141118);color:var(--creator-theme-ink,#F9EAF3);border-top:1px solid currentColor;font:inherit"><nav aria-label="Lábléc navigáció" style="max-width:1180px;margin:auto"><style>#creator-published-footer ul{display:flex;flex-wrap:wrap;gap:8px 20px;list-style:none;padding:0;margin:0}#creator-published-footer li{min-width:0;max-width:100%;overflow-wrap:anywhere}#creator-published-footer li ul{padding:0 12px;flex-direction:column}#creator-published-footer a{color:inherit;display:inline-flex;align-items:center;min-height:44px;text-decoration:underline}#creator-published-footer a:focus-visible{outline:2px solid currentColor;outline-offset:2px}</style>'+links+'</nav></footer>':'';
}
