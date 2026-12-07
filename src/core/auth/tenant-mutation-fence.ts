import {DEFAULT_SITE_ID} from "../site-context";

/** Preserve the explicitly legacy first-site contract. The newly enabled
 * tenant surface always rechecks active local membership inside the write. */
export function tenantMutationFence(siteId:string,userId:string,role:"admin"|"editor",membershipEnforced=false){
 if(siteId===DEFAULT_SITE_ID&&!membershipEnforced)return {sql:"1=1",args:[] as string[]};
 return {sql:`EXISTS(SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id JOIN users u ON u.id=m.user_id
   WHERE m.site_id=? AND m.user_id=? AND m.role ${role==='admin'?"='admin'":"IN ('admin','editor')"} AND m.status='active' AND s.status='active' AND u.is_active=1)`,
 args:[siteId,userId]};
}
