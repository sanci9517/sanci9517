// Local, view-only page list filtering. Never changes the canonical list,
// publication metadata, active page, or the order used by server mutations.
export const PAGE_FILTERS=Object.freeze(['all','active','published','pending','draft','archived']);
const normalize=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim();
const queryTerms=value=>normalize(String(value??'').slice(0,160)).split(/\s+/u).filter(Boolean);
const text=value=>typeof value==='string'?value:'';
function matchStatus(row,status,archived){
 if(status==='all')return true;
 if(archived)return status==='archived';
 if(status==='active')return true;
 if(status==='published')return row?.isPublished===true;
 if(status==='pending')return row?.isPublished===true&&row?.hasUnpublishedChanges===true;
 if(status==='draft')return row?.isPublished!==true;
 return false;
}
export function filterPageCatalog(active,archived,{query='',status='all',currentId=null}={}){
 const activeRows=Array.isArray(active)?active:[],archivedRows=Array.isArray(archived)?archived:[];
 const terms=queryTerms(query),kind=PAGE_FILTERS.includes(status)?status:'all';
 const parents=new Map(activeRows.map(row=>[row.id,row]));
 // Search across both explicitly observed draft/live routing metadata and the
 // immediate parent name. No document bodies or private external content.
 const matches=(row,isArchived)=>{
  if(!matchStatus(row,kind,isArchived))return false;
  if(!terms.length)return true;
  const parent=parents.get(row.parentPageId);
  const fields=[row.title,row.slug,row.publishedSlug,row.draftPublicRoute,row.publishedPublicRoute,
   row.slug?'/p/'+row.slug:'',row.publishedSlug?'/p/'+row.publishedSlug:'',parent?.title,parent?.slug];
  if(row.draftSiteShell===true||row.publishedSiteShell===true)fields.push('globális keret');
  const searchable=normalize(fields.map(text).join(' '));
  return terms.every(term=>searchable.includes(term));
 };
 const visibleActive=activeRows.filter(row=>matches(row,false)),visibleArchived=archivedRows.filter(row=>matches(row,true));
 const isFiltered=terms.length>0||kind!=='all';
 return {active:visibleActive,archived:visibleArchived,total:activeRows.length+archivedRows.length,
  visible:visibleActive.length+visibleArchived.length,isFiltered,
  currentHidden:currentId!==null&&activeRows.some(row=>row.id===currentId)&&!visibleActive.some(row=>row.id===currentId),
  // Only an unfiltered full list is an unambiguous reorder context.
  reorderAllowed:!isFiltered};
}
