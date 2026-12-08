import { DEFAULT_SITE_ID,isSiteId } from "./site-context";
import type { Env } from "../types/env";

export type ResolvedSite = { siteId: string; siteName: string };
const bootstrapHost = "sanci9517-streamer-brand.sandor-bogadi95.workers.dev";
// Request-local result, never a cross-request routing cache. This lets a
// legacy downstream identity read hash a new tenant-bound session against
// the same trusted host resolution without a duplicate D1 query.
const resolved=new WeakMap<Request,{env:Env;site:ResolvedSite}>();
export function resolvedRequestSite(request:Request,env:Env):ResolvedSite|null{
  const prior=resolved.get(request);return prior?.env===env?prior.site:null;
}

// Site IDs come from deployed bindings, never request headers. Every
// ordinary binding also needs a verified D1 domain record. The original
// workers.dev bootstrap alias is the one backward-compatible exception;
// an explicitly conflicting deployment binding must NOT fall back to it.
// Returning this deployment-only candidate is not host authentication.
// A caller must still check active site and verified persisted domain,
// atomically with an effect when there is a race against reassignment.
export function requestHostSiteBinding(request:Request,env:Pick<Env,"SITE_HOST_BINDINGS">):{hostname:string;siteId:string;requiresVerifiedDomain:boolean}|null {
  const url=new URL(request.url),hostname=url.hostname.toLowerCase();
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!hostname||hostname.endsWith('.'))return null;
  let bindings: Record<string, unknown>;
  try {
    const raw: unknown = JSON.parse(env.SITE_HOST_BINDINGS || "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    bindings = raw as Record<string, unknown>;
  } catch { return null; }
  if (hostname === bootstrapHost&&!Object.hasOwn(bindings,hostname))
    return {hostname,siteId:DEFAULT_SITE_ID,requiresVerifiedDomain:false};
  const siteId=Object.hasOwn(bindings,hostname)?bindings[hostname]:null;
  if(!isSiteId(siteId)||hostname===bootstrapHost&&siteId!==DEFAULT_SITE_ID)return null;
  return {hostname,siteId,requiresVerifiedDomain:true};
}

export async function resolveRequestSite(request: Request, env: Env): Promise<ResolvedSite | null> {
  resolved.delete(request);
  const binding=requestHostSiteBinding(request,env);
  if(!binding)return null;
  const {hostname,siteId,requiresVerifiedDomain}=binding;
  let row:ResolvedSite|null;
  if (!requiresVerifiedDomain) {
    row=await env.DB.prepare("SELECT id AS siteId,name AS siteName FROM sites WHERE id=? AND status='active' LIMIT 1")
      .bind(siteId).first<ResolvedSite>();
  }else{
    row=await env.DB.prepare(`
      SELECT s.id AS siteId,s.name AS siteName FROM site_domains d
      JOIN sites s ON s.id=d.site_id
      WHERE d.hostname=? AND d.site_id=? AND d.status='verified'
        AND d.verified_at IS NOT NULL AND s.status='active' LIMIT 1
    `).bind(hostname, siteId).first<ResolvedSite>();
  }
  if(!row||row.siteId!==siteId||typeof row.siteName!=='string'||!row.siteName.trim())return null;
  const site=Object.freeze({siteId:row.siteId,siteName:row.siteName});resolved.set(request,{env,site});return site;
}
