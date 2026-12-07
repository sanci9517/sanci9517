/** Legacy first tenant, not a platform owner or a fallback for new hosts. */
export const DEFAULT_SITE_ID = "site-default";

export type SiteContext = {
  siteId: string;
};

export function isSiteId(siteId:unknown):siteId is string {
  return typeof siteId==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(siteId);
}

export function validateSiteId(siteId: unknown): string {
  if (typeof siteId !== "string" || !isSiteId(siteId.trim())) {
    throw new Error("SITE_CONTEXT_INVALID");
  }
  return siteId.trim();
}

/** Legacy feature/scheduler context only; HTTP tenant routes must use the
 * resolved request host. Do not call this as a missing-tenant fallback. */
export function getCanonicalSiteContext(): SiteContext {
  return { siteId: validateSiteId(DEFAULT_SITE_ID) };
}
