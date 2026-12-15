import type {Env} from '../types/env';
export const footerKey=(siteId:string)=>'navigation-footer:'+siteId;
export type FooterTree={schemaVersion:1;items:unknown[]};
export type FooterSnapshot={draft:FooterTree;published:FooterTree;revision:number;publishedRevision:number};
export const emptyFooter=():FooterSnapshot=>({draft:{schemaVersion:1,items:[]},published:{schemaVersion:1,items:[]},revision:1,publishedRevision:1});
export async function readFooter(env:Env,siteId:string):Promise<{raw:string|null;snapshot:FooterSnapshot|null}>{
 const row=await env.DB.prepare('SELECT value_json FROM site_settings WHERE key=?').bind(footerKey(siteId)).first<{value_json:string}>();
 if(!row)return {raw:null,snapshot:emptyFooter()};
 try{
  const v=JSON.parse(row.value_json);
  if(!Number.isSafeInteger(v.revision)||v.revision<1||!Number.isSafeInteger(v.publishedRevision)||v.publishedRevision<1||v.publishedRevision>v.revision||
     v.draft?.schemaVersion!==1||!Array.isArray(v.draft.items)||v.published?.schemaVersion!==1||!Array.isArray(v.published.items))return {raw:row.value_json,snapshot:null};
  return {raw:row.value_json,snapshot:v};
 }catch{return {raw:row.value_json,snapshot:null};}
}

// Both draft and published footer targets guard page lifecycle writes. The
// fixed alias is the same pages row being changed, never client-supplied SQL.
export const footerPageReferenceSql=`EXISTS(SELECT 1 FROM site_settings f JOIN json_tree(CASE WHEN json_valid(f.value_json) THEN f.value_json ELSE '{}' END) j WHERE f.key=('navigation-footer:' || pages.site_id) AND j.key='pageId' AND j.type='text' AND j.value=pages.id)`;
