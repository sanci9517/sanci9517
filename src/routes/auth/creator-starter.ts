import type {Env} from '../../types/env';
import {validateDraftStructure} from '../../core/editor-validation';
import {DEFAULT_SITE_ID} from '../../core/site-context';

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

export async function publishedStarter(request:Request,env:Env,siteId:string,slug:string){
 const url=new URL(request.url);
 if(siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.protocol!=='https:'||
    !['GET','HEAD'].includes(request.method))return null;
 const row=await env.DB.prepare(`SELECT p.id,p.site_id,p.published_content_json FROM sites s JOIN pages p ON p.site_id=s.id
   JOIN editor_revisions r ON r.page_id=p.id AND r.id=p.published_revision_id
   WHERE s.slug=? AND s.id GLOB 'creator_*' AND s.status='active' AND p.archived_at IS NULL
   AND p.is_published=1 AND p.published_slug='kezdolap' AND p.published_content_json IS NOT NULL
   AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=s.id AND a.action='creator.register')`)
  .bind(slug).first<{id:string;site_id:string;published_content_json:string}>();
 if(!row)return null;
 const title=starterHeading(JSON.parse(row.published_content_json),row.site_id,row.id);
 if(!title)return null;
 const text=title.props.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 return new Response(request.method==='HEAD'?null:`<!doctype html><html lang="hu"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${text}</title><style>body{display:grid;place-items:center;min-height:100svh;margin:0;background:#101627;color:#eff4ff;font:1rem system-ui}h1{font-size:clamp(2rem,6vw,5rem);max-width:90vw;overflow-wrap:anywhere;text-align:center}</style><h1>${text}</h1></html>`,{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
 }});
}
