// SQL candidate predicate shared by the media usage, public delivery,
// atomic archival and future retention guards. Inputs are code-owned SQL
// identifiers/expressions only; never interpolate request input here.
const COLUMNS=new Set([
 'content_json','published_content_json',
 'p.content_json','p.published_content_json',
 'er.document_json','r.document_json','t.template_json','c.component_json','h.snapshot_json'
]);
const ASSET_EXPRESSIONS=new Set(['?','m.id','media.id']);

export function mediaReferenceSql(column,assetExpression){
 if(!COLUMNS.has(column)||!ASSET_EXPRESSIONS.has(assetExpression))throw new TypeError('Invalid media reference SQL expression');
 const raw=`instr(lower(COALESCE(${column},'')),lower(${assetExpression}))>0`;
 const decoded=`EXISTS (SELECT 1 FROM json_tree(CASE WHEN json_valid(${column}) THEN ${column} ELSE 'null' END) AS media_ref_json
   WHERE media_ref_json.type='text' AND instr(lower(media_ref_json.value),lower(${assetExpression}))>0)`;
 const escaped=`instr(COALESCE(${column},''),char(92)||'u')>0`;
 // A malformed JSON document cannot be decoded to determine whether its
 // escaped text refers to an asset. Return it as a candidate for every asset
 // in the owning site: usage scanning then marks the inventory incomplete,
 // and archive/retention predicates fail closed. Valid JSON keeps the exact
 // decoded-reference match, while malformed documents without escapes retain
 // the legacy raw-ID behavior.
 return `(${raw} OR (${escaped} AND (NOT json_valid(${column}) OR ${decoded})))`;
}

// Library payloads contain draft documents, detached block clipboard snapshots,
// and immutable versions. Conservatively protect any candidate ID/URL and
// every malformed same-site snapshot (including legacy component rows).
const LIBRARY_COLUMNS=new Set(['t.template_json','c.component_json','h.snapshot_json']);
export function mediaLibraryReferenceSql(column,assetExpression){
 if(!LIBRARY_COLUMNS.has(column))throw new TypeError('Invalid library media reference SQL expression');
 return `(NOT json_valid(${column}) OR ${mediaReferenceSql(column,assetExpression)})`;
}

// Correlate on the target media row and include ALL library scopes (including
// private/archived templates and old component revisions). No row-level
// data is returned by this guard. The two permitted aliases are code-owned.
export function mediaLibraryArchiveGuard(alias){
 if(alias!=='m'&&alias!=='media')throw new TypeError('Invalid media archive alias');
 const asset=`${alias}.id`;
 return ` AND NOT EXISTS(SELECT 1 FROM editor_templates t WHERE t.site_id=${alias}.site_id AND ${mediaLibraryReferenceSql('t.template_json',asset)})
 AND NOT EXISTS(SELECT 1 FROM editor_components c WHERE c.site_id=${alias}.site_id AND ${mediaLibraryReferenceSql('c.component_json',asset)})
 AND NOT EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=${alias}.site_id AND ${mediaLibraryReferenceSql('h.snapshot_json',asset)})`;
}
