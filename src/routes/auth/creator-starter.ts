import {creatorRender} from './creator-editor';
import type {PageRow} from '../public/pages';
import type {Env} from '../../types/env';
import {validateDraftStructure} from '../../core/editor-validation';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {resolvePublishedPageRedirect} from '../../core/page-redirects';
import {publicNavigationRoute} from '../public/navigation';

type Starter={siteId:string;activePageId:string;pages:Record<string,{rootId:string;nodes:Record<string,{
 type:string;children:string[];props:{text:string};visibility:Record<string,boolean>}>}>};

// A deliberately narrow projection. Never turn a complex page, hidden
// element, rich text or arbitrary HTML into a public starter page.
export function starterHeading(doc:Starter,site:string,id:string){
 if(doc?.siteId!==site||doc.activePageId!==id||validateDraftStructure(doc,id))return null;
 const page=doc.pages[id],root=page.nodes[page.rootId];
 if(Object.keys(page.nodes).length!==2||root.children.length!==1)return null;
 const title=page.nodes[root.children[0]];
 if(title?.type!=='heading'||typeof title.props?.text!=='string'||title.props.text.length>120)return null;
 if([root,title].some(n=>['desktop','tablet','mobile'].some(k=>n.visibility?.[k]!==true)))return null;
 return title;
}

export async function publishedStarter(request:Request,env:Env,siteId:string,slug:string,pageSlug='kezdolap'){
 const url=new URL(request.url);
 if(siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.protocol!=='https:'||
    !['GET','HEAD'].includes(request.method))return null;
 const readPublished=(target:string)=>env.DB.prepare(`SELECT p.id,p.site_id,p.published_content_json,p.published_slug,p.published_title,p.published_description,p.published_at,p.sort_order FROM sites s JOIN pages p ON p.site_id=s.id
   JOIN editor_revisions r ON r.page_id=p.id AND r.id=p.published_revision_id
   WHERE s.slug=? AND s.id GLOB 'creator_*' AND s.status='active' AND p.archived_at IS NULL
   AND p.is_published=1 AND p.published_slug=? AND p.published_content_json IS NOT NULL
   AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=s.id AND a.action='creator.register')`)
  .bind(slug,target).first<Pick<PageRow,'id'|'published_slug'|'published_title'|'published_description'|'published_at'|'sort_order'>&{site_id:string;published_content_json:string}>();
 const row=await readPublished(pageSlug);
 if(!row){
  if(pageSlug==='kezdolap')return null;
  const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=sites.id AND a.action='creator.register')").bind(slug).first<{id:string}>();
  if(!site)return null;
  const target=await resolvePublishedPageRedirect(env,pageSlug,site.id);
  if(!target||target==='kezdolap'||target.length>48||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(target))return null;
  const published=await readPublished(target);if(!published||published.site_id!==site.id)return null;
  return new Response(null,{status:308,headers:{Location:new URL('/'+slug+'/'+target,url.origin).toString(),'Cache-Control':'no-store'}});
 }
 const title=starterHeading(JSON.parse(row.published_content_json),row.site_id,row.id);
 const text=title?.props.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const response=await creatorRender(env,url.origin,slug,row.site_id,{...row,slug:'',title:'',description:'',updated_at:'',content_json:''},false,
   text?`<noscript><h1>${text}</h1></noscript>`:'',await publishedMenu(env,row.site_id,slug,row.published_slug||pageSlug));
 return request.method==='HEAD'?new Response(null,response):response;
}

type PublishedMenuItem={type:string;href:string;label:string;children:PublishedMenuItem[]};
const escapeMenu=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
async function publishedMenu(env:Env,site:string,slug:string,pageSlug:string){
 try{
  const response=await publicNavigationRoute(env,site,slug);
  if(!response.ok)return '';
  const payload=await response.json<{data:{items:PublishedMenuItem[]}}>();
  let count=0;
  const render=(nodes:PublishedMenuItem[],depth=1):string=>{
   if(!Array.isArray(nodes)||depth>5)return '';
   const html=nodes.map(item=>{
    if(++count>100||!item||typeof item.href!=='string'||typeof item.label!=='string')return '';
    if(item.type==='page'){
     if(item.href!=='/'+slug&&!item.href.startsWith('/'+slug+'/'))return '';
    }else if(item.type==='external'){
     const url=new URL(item.href);if(url.protocol!=='https:'||url.username||url.password)return '';
    }else return '';
    const current=item.type==='page'&&item.href===(pageSlug==='kezdolap'?'/'+slug:'/'+slug+'/'+pageSlug);
    const childMenu=render(item.children,depth+1),label=escapeMenu(item.label);
    const link='<a href="'+escapeMenu(item.href)+'"'+(current?' aria-current="page"':'')+(item.type==='external'?' rel="noopener noreferrer"':'')+'>'+label+'</a>';
    const disclosure=childMenu?'<details><summary aria-label="'+label+' almenüje"><span aria-hidden="true">⌄</span></summary>'+childMenu+'</details>':'';
    return '<li>'+link+disclosure+'</li>';
   }).join('');
   return html?'<ul>'+html+'</ul>':'';
  };
  // The storefront header follows the SANCI quick-links and single directory pattern
  // when the authored menu actually lists a homepage and an Adásrend destination.
  // Never synthesize a destination or promote an external link into the shortcuts.
  const pathFor=(name:string)=>'/'+slug+'/'+name;
  const publishedItems=(Array.isArray(payload.data.items)?payload.data.items:[]).slice(0,100);
  const local=(item:PublishedMenuItem,url:string)=>item?.type==='page'&&item.href===url&&typeof item.label==='string';
  const home=publishedItems.find(item=>local(item,'/'+slug));
  const order=['adasrend','twitch','youtube','tiktok','shop'];
  const shortcuts=order.flatMap(key=>{
   const item=publishedItems.find(entry=>local(entry,pathFor(key)));
   return item?[{item,key}]:[];
  });
  const calendar=shortcuts.find(({key})=>key==='adasrend');
  if(home&&calendar){
   const icons=new Map([['adasrend','calendar'],['twitch','twitch'],['youtube','youtube'],['tiktok','tiktok'],['shop','shop'],['kozosseg','team'],['fortnite','game'],['naplo','book'],['rolam','user'],['kapcsolat','mail']]);
   const hrefNow=pageSlug==='kezdolap'?'/'+slug:pathFor(pageSlug);
   const itemLink=(item:PublishedMenuItem,icon:string|undefined,css='')=>'<a href="'+escapeMenu(item.href)+'"'+(css?' class="'+css+'"':'')+
    (item.type==='page'&&item.href===hrefNow?' aria-current="page"':'')+(item.type==='external'?' rel="noopener noreferrer"':'')+'>'+
    (icon?'<svg class="creator-nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><use href="/assets/sanci-v3/nav-icons.svg#'+icon+'"></use></svg>':'')+'<span>'+escapeMenu(item.label)+'</span></a>';
   const remaining: string[]=[];
   const seen=new Set<string>();
   function add(item:PublishedMenuItem,depth:number){
    if(depth>5||++count>100||!item||typeof item.href!=='string'||typeof item.label!=='string')return;
    if(item.type==='page'&&(item.href==='/'+slug||item.href.startsWith('/'+slug+'/'))){
     if(item.href!=='/'+slug&&!seen.has(item.href)){
      const key=item.href.slice(slug.length+2);
      seen.add(item.href);
      remaining.push('<li>'+itemLink(item,icons.get(key),key==='adasrend'?'creator-nav-accent':'')+'</li>');
     }
    }else if(item.type==='external'){
     let url:URL;try{url=new URL(item.href)}catch{return}
     if(url.protocol!=='https:'||url.username||url.password)return;
     if(!seen.has(item.href)){seen.add(item.href);remaining.push('<li>'+itemLink(item,undefined)+'</li>')}
    }else return;
    if(Array.isArray(item.children))item.children.forEach(child=>add(child,depth+1));
   }
   for(const key of ['adasrend','shop','twitch','youtube','tiktok']){
    const shortcut=shortcuts.find(entry=>entry.key===key);
    if(shortcut){seen.add(shortcut.item.href);remaining.push('<li>'+itemLink(shortcut.item,icons.get(key),key==='adasrend'?'creator-nav-accent':'')+'</li>')}
   }
   publishedItems.forEach(item=>add(item,1));
   return '<header id="creator-published-menu" data-directory-layout><div class="creator-nav-frame">'+itemLink(home,undefined,'creator-nav-brand')+
    '<nav class="creator-nav-quick" aria-label="Gyorselérés">'+shortcuts.map(({item,key})=>itemLink(item,icons.get(key),key==='adasrend'?'creator-nav-accent':'')).join('')+'</nav>'+
    '<div class="creator-nav-tools">'+itemLink(calendar.item,icons.get('adasrend'),'creator-nav-mobile creator-nav-accent')+
    (shortcuts.find(({key})=>key==='shop')?itemLink(shortcuts.find(({key})=>key==='shop')!.item,icons.get('shop'),'creator-nav-mobile'):'')+
    '<details class="creator-nav-more"><summary aria-controls="creator-nav-directory"><span class="creator-nav-toggle-icon" aria-hidden="true"><i></i><i></i></span>Menü</summary><nav id="creator-nav-directory" aria-label="Oldalak és csatornák"><ul>'+remaining.join('')+
    '</ul></nav></details></div></div></header><script defer src="/assets/creator-public-menu.js?v=20261215-directory-v1"></script>';
  }
  const menu=render(payload.data.items);
  return menu?'<nav id="creator-published-menu" aria-label="Webhely menüje"><button type="button" class="creator-menu-toggle" aria-controls="creator-menu-links" aria-expanded="false" hidden>Menü <span aria-hidden="true">☰</span></button>'+menu.replace('<ul>','<ul id="creator-menu-links">')+'</nav><script defer src="/assets/creator-public-menu.js?v=20261215-directory-v1"></script>':'';
 }catch{return '';}
}
