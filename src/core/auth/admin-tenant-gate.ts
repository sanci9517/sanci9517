import type { Env } from "../../types/env";
import {isDraftPreviewRequested} from "../draft-preview";
import { requireSiteGrant, type SiteRole } from "./site-access";

/**
 * Transitional enforcement at the central Worker ingress.
 *
 * Only enable SITE_MEMBERSHIP_ENFORCEMENT after 0026 has been installed and
 * existing first-tenant sessions/users have been verified. Secondary admin
 * routes require an independent explicit allowlist at ingress; this gate
 * does NOT make them available on its own.
 *
 * No role or site identity comes from a client-controlled X-Site-ID header.
 */
export function requiredSiteRole(pathname: string, url: URL): SiteRole | null {
  if (pathname === "/admin") return "viewer";
  if (["/admin/integrations","/admin/twitch","/admin/youtube","/admin/design","/admin/community"].includes(pathname)) return "admin";
  if (pathname === "/admin/chatbot" || pathname.startsWith("/api/admin/chatbot/")) return "admin";
  if (pathname === "/admin/editor" || pathname === "/admin/pages" || pathname === "/admin/media" || pathname === "/admin/schedule" || pathname === "/admin/forms") return "editor";
  if (pathname.startsWith("/api/admin/")) {
    if (["/api/admin/youtube-public-counter","/api/admin/twitch-public-counters","/api/admin/settings","/api/admin/presentation","/api/admin/community-participation","/api/admin/managed-bot-operator/connect"].includes(pathname)) return "admin";
    return "editor";
  }
  if (pathname === "/api/integrations" || pathname.startsWith("/api/integrations/")) return "admin";
  if (isDraftPreviewRequested(url) &&
      (["/","/index.html","/visual-page.html","/api/public/pages","/api/public/presentation"].includes(pathname) || pathname.startsWith("/p/"))) {
    return "editor";
  }
  return null;
}

export async function enforceAdminTenantGate(
  request: Request,
  env: Env,
  siteId: string,
  pathname: string
): Promise<Response | null> {
  if (env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled") return null;
  const required = requiredSiteRole(pathname, new URL(request.url));
  if (!required) return null;
  const granted = await requireSiteGrant(request, env, siteId, required);
  if (granted instanceof Response) {
    // Keep the browser's existing login redirect behavior for HTML Admin pages.
    if (granted.status === 401 && (pathname === "/admin" || pathname === "/admin/editor" || pathname === "/admin/pages" || pathname === "/admin/media" || pathname === "/admin/schedule" || pathname === "/admin/integrations" || pathname === "/admin/twitch" || pathname === "/admin/youtube" || pathname === "/admin/chatbot" || pathname === "/admin/forms" || pathname === "/admin/design" || pathname === "/admin/community")) {
      return Response.redirect(new URL("/admin/login", request.url).toString(), 302);
    }
    return granted;
  }
  return null;
}
