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
 const response=await creatorRender(env,url.origin,slug,{...row,slug:'',title:'',description:'',updated_at:'',content_json:''},false,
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
  const menu=render(payload.data.items);
  return menu?'<nav id="creator-published-menu" aria-label="Webhely menüje"><button type="button" class="creator-menu-toggle" aria-controls="creator-menu-links" aria-expanded="false" hidden>Menü <span aria-hidden="true">☰</span></button>'+menu.replace('<ul>','<ul id="creator-menu-links">')+'</nav><script defer src="/assets/creator-public-menu.js?v=20261215-motion-v1"></script>':'';
 }catch{return '';}
}
