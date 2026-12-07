import {DEFAULT_SITE_ID} from "./site-context";

/**
 * Migration-stage route eligibility, NOT authorization. The Worker resolves
 * the site from a verified domain, then this allowlist and the tenant grant
 * gate both apply. No wildcard API/prefix grants; a new route is denied to a
 * non-default site until its storage, UI, auth and negative tests are proven.
 * SITE_TENANT_ADMIN_ENABLED is independent from provisioning a tenant.
 */
type Flags={SITE_TENANT_ADMIN_ENABLED?:string;SITE_MEMBERSHIP_ENFORCEMENT?:string;SITE_SCOPED_SETTINGS_ENABLED?:string};
const BOOTSTRAP_SAFE=new Map<string,readonly string[]>([
 ["/admin/login",["GET"]],["/admin",["GET"]],
 ["/api/auth/login",["POST"]],["/api/auth/logout",["POST"]],["/api/auth/session",["GET"]],
 ["/api/admin/settings",["GET","PUT"]],
 ["/api/admin/schedule",["GET","POST","PUT","DELETE"]],
 ["/api/admin/schedule/media",["PUT"]],
 ["/api/admin/link-report",["GET"]]
]);
export function isTenantAdministrationSurface(pathname:string,previewSurface=false):boolean{
 return pathname.startsWith("/api/admin/")||pathname.startsWith("/api/auth/")||
  pathname==="/api/integrations"||pathname.startsWith("/api/integrations/")||
  pathname.startsWith("/admin")||previewSurface;
}
export function tenantAdministrationAllowed(env:Flags,siteId:string,pathname:string,method:string,previewSurface=false):boolean{
 if(siteId===DEFAULT_SITE_ID)return true;
 if(!isTenantAdministrationSurface(pathname,previewSurface))return true;
 if(env.SITE_TENANT_ADMIN_ENABLED!=="enabled"||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||env.SITE_SCOPED_SETTINGS_ENABLED!=="enabled")return false;
 // Draft preview and broader editor/provider routes are independently gated;
 // no alternate path, query parameter or client role can enable them.
 return !previewSurface&&!!BOOTSTRAP_SAFE.get(pathname)?.includes(method);
}
