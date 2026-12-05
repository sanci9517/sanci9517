export type SanciBrandRoute = Readonly<{key:string;path:string;slug:string}>;
export const SANCI_SITE_ID:'site-default';
export const SANCI_SITE_SHELL_SLUG:'sanci-site-shell';
export const SANCI_BRAND_ROUTES:readonly SanciBrandRoute[];
export function sanciRouteForPath(path:unknown):SanciBrandRoute|null;
export function sanciRouteForSlug(slug:unknown):SanciBrandRoute|null;
export function sanciRouteForTemplate(templateId:unknown):SanciBrandRoute|null;
export function sanciPageRoute(page:unknown,siteId:string):SanciBrandRoute|null;
export function isSanciSiteShell(page:unknown,siteId:string):boolean;
