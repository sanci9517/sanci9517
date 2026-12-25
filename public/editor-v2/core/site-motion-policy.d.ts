export const SITE_MOTION_POLICIES:Readonly<Record<string,string>>;
export function siteMotionPolicy(tokens:unknown):'static'|'system'|'subtle';
export function authorReducedMotion(root:unknown):boolean;
export function effectiveReducedMotion(root:unknown,query:unknown):boolean;
export function siteMotionFactor(root:unknown):0.5|1;
