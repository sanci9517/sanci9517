export const SITE_MOTION_POLICIES:Readonly<Record<string,string>>;
export function siteMotionPolicy(tokens:unknown):'static'|'system'|'subtle'|'adaptive';
export function authorReducedMotion(root:unknown):boolean;
export function effectiveReducedMotion(root:unknown,query:unknown):boolean;
export function siteMotionFactor(root:unknown):0.5|1;

export function visitorMotionPolicy(tokens:unknown,environment?:unknown):'static'|'system'|'subtle';
export function visitorMotionTokens<T>(tokens:T,environment?:unknown):T;
