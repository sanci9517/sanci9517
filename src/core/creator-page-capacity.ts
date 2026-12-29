/** Operator-only one-page, short-lived test capacity lease. Existing default and owner/session fences remain authoritative. */
export const CREATOR_PAGE_LIMIT=10;
export const CREATOR_TEST_PAGE_LIMIT=11;
export const CREATOR_TEST_PAGE_CAPACITY_MAX_SECONDS=3600;
export const creatorTestPageCapacityKey=(siteId:string)=>`creator_page_capacity_test:${siteId}`;

type Sql={sql:string;args:string[]};
// No creator settings API accepts this reserved key. A malformed, expired or
// wrong-owner operator record is equivalent to absent. SQL evaluates the lease
// and the total (including archived rows) in the same INSERT transaction.
export function creatorPageLimitExpression(siteId:string,ownerId:string):Sql{
 return {sql:`CASE WHEN EXISTS(SELECT 1 FROM site_settings capacity WHERE capacity.key=? AND CASE WHEN json_valid(capacity.value_json) THEN
 json_type(capacity.value_json)='object' AND (SELECT count(*) FROM json_each(capacity.value_json))=5
 AND json_extract(capacity.value_json,'$.siteId')=? AND json_extract(capacity.value_json,'$.ownerId')=?
 AND json_type(capacity.value_json,'$.limit')='integer' AND json_extract(capacity.value_json,'$.limit')=${CREATOR_TEST_PAGE_LIMIT}
 AND json_type(capacity.value_json,'$.issuedAt')='integer' AND json_type(capacity.value_json,'$.expiresAt')='integer'
 AND json_extract(capacity.value_json,'$.issuedAt')<=unixepoch('now')
 AND json_extract(capacity.value_json,'$.expiresAt')>unixepoch('now')
 AND json_extract(capacity.value_json,'$.expiresAt')-json_extract(capacity.value_json,'$.issuedAt') BETWEEN 1 AND ${CREATOR_TEST_PAGE_CAPACITY_MAX_SECONDS}
 ELSE 0 END) THEN ${CREATOR_TEST_PAGE_LIMIT} ELSE ${CREATOR_PAGE_LIMIT} END`,args:[creatorTestPageCapacityKey(siteId),siteId,ownerId]};
}
export function creatorPageCapacityFence(siteId:string,ownerId:string):Sql{
 const limit=creatorPageLimitExpression(siteId,ownerId);
 return {sql:`(SELECT count(*) FROM pages WHERE site_id=?)<(${limit.sql})`,args:[siteId,...limit.args]};
}
export async function readCreatorPageLimit(db:D1Database,siteId:string,ownerId:string):Promise<number>{
 const limit=creatorPageLimitExpression(siteId,ownerId);
 const row=await db.prepare(`SELECT (${limit.sql}) AS page_limit`).bind(...limit.args).first<{page_limit:number}>();
 return row?.page_limit===CREATOR_TEST_PAGE_LIMIT?CREATOR_TEST_PAGE_LIMIT:CREATOR_PAGE_LIMIT;
}
export const creatorPageLimitMessage=(limit:number)=>`Elérted a webhely ${limit} oldalas keretét. Az archivált oldalak is beleszámítanak.`;
